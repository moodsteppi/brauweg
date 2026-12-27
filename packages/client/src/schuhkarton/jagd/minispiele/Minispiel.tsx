/**
 * Was das Alien repariert, auf dem Gerät. Hinein geht `sicht.alien.pflicht` samt Serverzeit, heraus ein Aufruf je Zug; keine
 * eigene Verbindung, keine eigene Wertung. Liegt über dem Haus und braucht einen Elternteil mit `.sk` und fester Fläche:
 *
 *   <Minispiel pflicht={sicht.alien.pflicht} pannen={sicht.alien.pannen} zeit={sicht.zeit} tu={tu} />
 *
 * `geht`  das Bild klappt um wie eine Buchseite
 * `weg`   das Spiel; gute Züge und Fehler spürt man sofort, die Sicht korrigiert (zugbuch.ts)
 * `kommt` kurz das Ergebnis, dann klappt die Seite zurück
 *
 * Wichtig für den Einbau: `pflicht` je Sicht als neues Objekt hereingeben und nicht zwischenspeichern, daran hängt die Korrektur.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';

import type { Aktion, Panne, PflichtSicht, PflichtStufe, SpielArt, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Urteil } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { Annahme, MITTE, ausschnitt, feldFuer, jetzt, useBilder, useHochkant, type Ort, type Spielteil } from './Buehne';
import { Fliege } from './Fliege';
import { Kabel } from './Kabel';
import { Kessel } from './Kessel';
import { Socken } from './Socken';
import { Suppe } from './Suppe';
import { Zugbuch, fortschritt, type Regung } from './zugbuch';
import './minispiele.css';

type Eigen = NonNullable<PflichtSicht['eigen']>;

/** Der Rahmen reicht jedem Spiel nur die eigene Aufgabe; das weiß der Übersetzer hier nicht mehr. */
const SPIEL_TEIL = { kessel: Kessel, fliege: Fliege, suppe: Suppe, kabel: Kabel, socken: Socken } as unknown as Record<SpielArt, ComponentType<Spielteil<SpielSicht>>>;


export interface MinispielVorgabe {
  pflicht: PflichtSicht | null | undefined;
  /** `sicht.alien.pannen` derselben Sicht. */
  pannen: readonly Panne[];
  /** `sicht.zeit` derselben Sicht. */
  zeit: number;
  tu(a: Extract<Aktion, { art: 'spiel' }>): void;
}

export function Minispiel({ pflicht, pannen, zeit, tu }: MinispielVorgabe): ReactNode {
  // Ohne `eigen` ist es die Sicht eines Menschen: Der erfährt nicht, was das Alien gerade tut.
  if (!pflicht?.eigen) return null;
  return <Seite key={pflicht.spiel} stufe={pflicht.stufe} spiel={pflicht.spiel} kaputt={pannen.some((p) => p.spiel === pflicht.spiel)} eigen={pflicht.eigen} zeit={zeit} tu={tu} />;
}

/** Wie weit eine Stufe beim ersten Blick schon war. Danach zählen die Bewegungen selbst weiter, sonst ruckten sie mit jeder Sicht. */
const versatz = (sekunden: number): CSSProperties => ({ '--skm-seit': `${-Math.max(0, sekunden).toFixed(2)}s` }) as CSSProperties;

interface Funke extends Ort { nr: number }

function Seite({ stufe, spiel, kaputt, eigen, zeit, tu }: { stufe: PflichtStufe; spiel: SpielArt; kaputt: boolean; eigen: Eigen; zeit: number; tu: MinispielVorgabe['tu'] }): ReactNode {
  const [, zeichneNeu] = useState(0);
  const [angefangen, faengtAn] = useState(false);
  /** Ist es eine Panne oder nur das vor dem Anpfiff? Der erste Blick zählt: Mit dem letzten guten Zug ist sie behoben und steht in keiner Sicht mehr. */
  const [panne] = useState(kaputt);
  const [funken, setzeFunken] = useState<readonly Funke[]>([]);
  const [fehlerNr, setzeFehlerNr] = useState(0);
  const tuJetzt = useRef(tu);
  useLayoutEffect(() => { tuJetzt.current = tu; });

  // Ohne `zeit` in der Liste: Nur der erste Blick auf die Stufe zählt.
  const stil = useMemo(() => versatz(zeit - eigen.seit), [stufe, eigen.seit]);
  const buch = useMemo(
    () => (stufe === 'weg' ? new Zugbuch((nr, zug) => tuJetzt.current({ art: 'spiel', nr, zug }), Zugbuch.abstandFuer(spiel), jetzt()) : null),
    [stufe === 'weg', spiel],
  );

  /**
   * Beim Zurückklappen kommt keine Aufgabe mehr; gezeigt wird, was zuletzt da war. Nach fünf Sekunden fällt der letzte gute Zug
   * mit dem Wechsel zu `kommt` zusammen: Seine Aufgabe sieht das Gerät nie, also gehört der Zug von unterwegs dazu. Sonst spränge
   * das letzte Kabel unter dem Wort "Geschafft" wieder heraus.
   */
  const letzte = useRef<{ aufgabe: SpielSicht | null; punkte: number; unterwegs: Zugbuch['unterwegs'] }>({ aufgabe: null, punkte: 0, unterwegs: NICHTS });
  const aufgabe = eigen.aufgabe ?? letzte.current.aufgabe;
  const anzahl = aufgabe ? fortschritt(aufgabe).anzahl : 0;
  const unterwegs = buch?.unterwegs ?? (eigen.fertig ? letzte.current.unterwegs : NICHTS);
  const punkte = eigen.fertig ? anzahl : buch ? Math.min(anzahl, Math.max(buch.punkte, eigen.aufgabe && buch.unterwegs.length === 0 ? fortschritt(eigen.aufgabe).stand : 0)) : letzte.current.punkte;
  const fertig = eigen.fertig || (anzahl > 0 && punkte >= anzahl);
  const gesperrt = buch?.gesperrt(jetzt()) ?? false;
  const offen = stufe === 'weg' && !fertig;
  useLayoutEffect(() => { letzte.current = { aufgabe, punkte, unterwegs }; });

  const zeige = useCallback((regung: Regung, wo: Ort): void => {
    if (regung === 'fehler') { fuehle('gesperrt'); setzeFehlerNr((n) => n + 1); }
    if (regung === 'gut') {
      fuehle('halten');
      const nr = Math.random();
      setzeFunken((f) => [...f.slice(-3), { nr, ...wo }]);
    }
    zeichneNeu((n) => n + 1);
  }, []);

  useLayoutEffect(() => {
    if (!buch) return;
    const regung = buch.sicht(eigen, jetzt());
    if (regung) zeige(regung, MITTE);
  }, [buch, eigen, zeige]);
  useBilder((um) => buch?.schicke(um));

  // Das Ende der Sperre soll man sofort sehen, nicht erst mit der nächsten Sicht.
  const rest = buch?.rest(jetzt()) ?? 0;
  useEffect(() => {
    if (!gesperrt) return;
    const uhr = setTimeout(() => zeichneNeu((n) => n + 1), rest * 1000 + 5);
    return () => clearTimeout(uhr);
    // Ohne `rest` in der Liste: Er läuft mit jeder Sicht weiter, die Uhr steht schon.
  }, [gesperrt, fehlerNr]);
  useEffect(() => { if (fertig) fuehle('erfuellt'); }, [fertig]);

  const melde = useCallback((zug: SpielZug, urteil: Urteil, wo: Ort = MITTE, ziel?: number): Regung => {
    const regung = buch?.zug(zug, urteil, jetzt(), ziel) ?? null;
    if (regung) zeige(regung, wo);
    return regung;
  }, [buch, zeige]);
  const fehler = useCallback((): void => { const regung = buch?.fehler(jetzt()); if (regung) zeige(regung, { x: 0, y: 0 }); }, [buch, zeige]);
  const hoch = useHochkant(), feld = feldFuer(spiel, hoch);
  const annahme = useMemo(() => ({ offen, beginnt: () => faengtAn(true), feld: feldFuer(spiel, hoch) }), [offen, spiel, hoch]);

  const Teil = SPIEL_TEIL[spiel];
  const satz = t(`schuhkarton.minispiel.${fertig ? (panne ? `heil.${spiel}` : 'geschafft') : stufe !== 'kommt' ? `satz.${spiel}` : panne ? 'bleibtKaputt' : 'liegenlassen'}`);
  const wozu = fertig || stufe === 'kommt' ? null : t(`schuhkarton.minispiel.${panne ? `panne.${spiel}` : 'vorher'}`);
  return (
    <div className="skm" data-stufe={stufe} style={stil}>
      <div className="skm-schleier" />
      <div className="skm-seite" data-spiel={spiel}>
        <div className="skm-ruettel" data-fehler={fehlerNr === 0 ? undefined : fehlerNr % 2 ? 'a' : 'b'}>
          <Annahme.Provider value={annahme}>
            <Teil aufgabe={aufgabe} punkte={punkte} unterwegs={unterwegs} gesperrt={gesperrt} fertig={fertig} hoch={hoch} vormachen={!angefangen && !fertig && stufe !== 'kommt'} melde={melde} fehler={fehler} />
          </Annahme.Provider>
          <svg className="skm-bild skm-funken" viewBox={ausschnitt(feld)} aria-hidden="true">
            {funken.map((f) => (
              <g key={f.nr} transform={`translate(${f.x} ${f.y})`}>
                {Array.from({ length: 9 }, (_, i) => <g key={i} transform={`rotate(${i * 40 + 12})`}><path className="skm-schnipsel" d={i % 2 ? 'M-6 -7L7 -4L4 8L-8 5Z' : 'M0 -9L8 6L-8 6Z'} fill={SCHNIPSEL[i % SCHNIPSEL.length]} stroke={FARBE.tinte} strokeWidth="2" /></g>)}
              </g>
            ))}
          </svg>
        </div>
        <div className="skm-warnrand" data-an={gesperrt || undefined} />
        <div className="skm-kopf" data-fertig={fertig || undefined}>
          <div>{wozu && <small>{wozu}</small>}<p role="status">{satz}</p></div>
          {anzahl > 0 && <span className="skm-punkte" aria-hidden="true">{Array.from({ length: anzahl }, (_, i) => <i key={i} data-an={i < punkte || undefined} />)}</span>}
          {stufe !== 'kommt' && <span className="skm-zeit" aria-hidden="true"><i data-laeuft={stufe === 'weg' || undefined} data-steht={fertig || undefined} style={{ animationDuration: `${panne ? WEG.hoechstens : WEG.vorsprungHoechstens}s` }} /></span>}
        </div>
        {/* Nur solange geblättert wird: Liegt das Blatt, füllt das Spiel den Bildschirm bis zum Rand. Wann genau, sagt minispiele.css. */}
        {stufe !== 'weg' && <div className="skm-kante" />}
        <div className="skm-licht-seite" />
      </div>
    </div>
  );
}
const NICHTS: Zugbuch['unterwegs'] = [];
const SCHNIPSEL = [FARBE.senf, FARBE.creme, FARBE.blattgruen, FARBE.terrakotta];
