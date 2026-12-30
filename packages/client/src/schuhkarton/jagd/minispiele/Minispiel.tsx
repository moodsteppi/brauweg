/**
 * Was das Alien repariert, auf dem Gerät. Hinein geht `sicht.alien.pflicht` samt Serverzeit, heraus ein Aufruf je Zug; keine
 * eigene Verbindung, keine eigene Wertung. Liegt über dem Haus und braucht einen Elternteil mit `.sk` und fester Fläche:
 *
 *   <Minispiel pflicht={sicht.alien.pflicht} pannen={sicht.alien.pannen} zeit={sicht.zeit} fliegt={fliegt} von={stelle} tu={tu} />
 *
 * `geht`  erst fliegt die Kamera hin (`fliegt`), dann geht die Karte aus dem Kaputten heraus auf; das Haus dahinter bleibt stehen und wird dunkel
 * `weg`   das Spiel; gute Züge und Fehler spürt man sofort, die Sicht korrigiert (zugbuch.ts). Wer genug hat, geht weg
 * `kommt` kurz das Ergebnis, dann geht die Karte dorthin zurück, und die Kamera fliegt heim
 *
 * Wichtig für den Einbau: `pflicht` je Sicht als neues Objekt hereingeben und nicht zwischenspeichern, daran hängt die Korrektur.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';

import type { Aktion, OffeneAufgabe, Panne, PflichtSicht, PflichtStufe, SpielArt, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { spielFertig, type Urteil } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { Buecher } from './Buecher';
import { empfangePad, RANG } from '../eingabe/padquelle';
import { Kreuzbild } from '../oberflaeche/Bilder';
import { Patzer, type Ruf } from '../oberflaeche/Patzer';
import { Zeichen } from '../oberflaeche/Zeichen';
import { Annahme, MITTE, ausschnitt, feldFuer, jetzt, useBilder, useHochkant, type Offenteil, type Ort, type Spielteil } from './Buehne';
import { Fliege } from './Fliege';
import { Kabel } from './Kabel';
import { Katze } from './Katze';
import { Kessel } from './Kessel';
import { Lampe } from './Lampe';
import { Muell } from './Muell';
import { Rohr } from './Rohr';
import { Schalter } from './Schalter';
import { Socken } from './Socken';
import { Suppe } from './Suppe';
import { Teller } from './Teller';
import { Spieluhr, Vorausbuch, istOffen, type Stand } from './vorausbuch';
import { Zugbuch, fortschritt, type Regung } from './zugbuch';
import './minispiele.css';

type Eigen = NonNullable<PflichtSicht['eigen']>;

/** Der Rahmen reicht jedem Spiel nur die eigene Aufgabe; das weiß der Übersetzer hier nicht mehr. */
const SPIEL_TEIL = {
  kessel: Kessel, fliege: Fliege, suppe: Suppe, kabel: Kabel, socken: Socken, rohr: Rohr, muell: Muell, katze: Katze, teller: Teller, buecher: Buecher, lampe: Lampe, schalter: Schalter,
} as unknown as Record<SpielArt, ComponentType<Spielteil<SpielSicht> & Offenteil<OffeneAufgabe>>>;

/** Was groß dasteht, wenn ein Zug danebenging. Wo nichts schiefgehen kann, wird es nie gebraucht. */
const RUF: Readonly<Record<SpielArt, Ruf>> = {
  kessel: 'daneben', fliege: 'verfehlt', suppe: 'schnell', kabel: 'passtNicht', socken: 'passtNicht', rohr: 'daneben', muell: 'falscheTonne', katze: 'daneben', teller: 'frueh', buecher: 'verfehlt', lampe: 'daneben', schalter: 'daneben',
};
/** Und wenn es ohne Zug geschah: Der Becher lief über, ein Teller fiel. */
const VERPASST: Partial<Record<SpielArt, Ruf>> = { kessel: 'spaet', teller: 'spaet' };

export interface MinispielVorgabe {
  pflicht: PflichtSicht | null | undefined;
  /** `sicht.alien.pannen` derselben Sicht. */
  pannen: readonly Panne[];
  /** `sicht.zeit` derselben Sicht. */
  zeit: number;
  /** Wo das Kaputte im Bild ist, von links oben (0) bis rechts unten (1). Dort geht die Karte auf; ohne Angabe in der Mitte. */
  von?: { x: number; y: number } | null;
  /** Die Kamera ist noch unterwegs dorthin (anflug.ts): Bis sie da ist, bleibt die Karte zu, auch wenn das Spiel schon läuft. */
  fliegt?: boolean;
  tu(a: Extract<Aktion, { art: 'spiel' | 'aufhoeren' }>): void;
}

export function Minispiel({ pflicht, pannen, zeit, von = null, fliegt = false, tu }: MinispielVorgabe): ReactNode {
  // Ohne `eigen` ist es die Sicht eines Menschen: Der erfährt nicht, was das Alien gerade tut.
  if (!pflicht?.eigen) return null;
  return <Karte key={pflicht.spiel} von={von} fliegt={fliegt} stufe={pflicht.stufe} spiel={pflicht.spiel} kaputt={pannen.some((p) => p.spiel === pflicht.spiel)} eigen={pflicht.eigen} zeit={zeit} tu={tu} />;
}

/** Wie weit eine Stufe beim ersten Blick schon war. Danach zählen die Bewegungen selbst weiter, sonst ruckten sie mit jeder Sicht. */
const versatz = (sekunden: number): CSSProperties => ({ '--skm-seit': `${-Math.max(0, sekunden).toFixed(2)}s` }) as CSSProperties;

interface Funke extends Ort { nr: number; nach: number }

function Karte({ stufe, spiel, kaputt, eigen, zeit, von, fliegt, tu }: { von: MinispielVorgabe['von']; fliegt: boolean; stufe: PflichtStufe; spiel: SpielArt; kaputt: boolean; eigen: Eigen; zeit: number; tu: MinispielVorgabe['tu'] }): ReactNode {
  const [, zeichneNeu] = useState(0);
  const [angefangen, faengtAn] = useState(false);
  /** Ist es eine Panne oder nur das vor dem Anpfiff? Der erste Blick zählt: Mit dem letzten guten Zug ist sie behoben und steht in keiner Sicht mehr. */
  const [panne] = useState(kaputt);
  const [funken, setzeFunken] = useState<readonly Funke[]>([]);
  const [fehlerNr, setzeFehlerNr] = useState(0), [ruf, setzeRuf] = useState<{ wort: Ruf; nach?: number } | null>(null);
  const tuJetzt = useRef(tu);
  useLayoutEffect(() => { tuJetzt.current = tu; });

  // Ohne `zeit` in der Liste: Nur der erste Blick auf die Stufe zählt.
  const stil = useMemo(() => versatz(zeit - eigen.seit), [stufe, eigen.seit]);
  const uhr = useMemo(() => new Spieluhr(), []);
  const buch = useMemo(() => {
    if (stufe !== 'weg') return null;
    const schicke = (nr: number, zug: SpielZug): void => tuJetzt.current({ art: 'spiel', nr, zug });
    return istOffen(spiel) ? new Vorausbuch(schicke, spiel, uhr, jetzt()) : new Zugbuch(schicke, Zugbuch.abstandFuer(spiel), jetzt());
  }, [stufe === 'weg', spiel]);
  const letzterStand = useRef<Stand | null>(null);
  /** Solange die Karte zugeht, bleibt der letzte stehen. */
  const stand = useCallback((): Stand | null => {
    const s = buch instanceof Vorausbuch ? buch.stand(jetzt()) : null;
    if (s) letzterStand.current = s;
    return letzterStand.current;
  }, [buch]);

  /**
   * Beim Weggehen kommt keine Aufgabe mehr; gezeigt wird, was zuletzt da war. Nach fünf Sekunden fällt der letzte gute Zug
   * mit dem Wechsel zu `kommt` zusammen: Seine Aufgabe sieht das Gerät nie, also gehört der Zug von unterwegs dazu. Sonst spränge
   * das letzte Kabel unter dem Wort "Geschafft" wieder heraus.
   */
  const letzte = useRef<{ aufgabe: SpielSicht | null; punkte: number; unterwegs: Zugbuch['unterwegs'] }>({ aufgabe: null, punkte: 0, unterwegs: NICHTS });
  const voraus = istOffen(spiel) ? stand()?.aufgabe ?? null : null;
  const aufgabe = voraus ?? eigen.aufgabe ?? letzte.current.aufgabe;
  const anzahl = aufgabe ? fortschritt(aufgabe).anzahl : 0;
  const unterwegs = buch?.unterwegs ?? (eigen.fertig ? letzte.current.unterwegs : NICHTS);
  const punkte = eigen.fertig ? anzahl : voraus ? fortschritt(voraus).stand : buch instanceof Zugbuch ? Math.min(anzahl, Math.max(buch.punkte, eigen.aufgabe && buch.unterwegs.length === 0 ? fortschritt(eigen.aufgabe).stand : 0)) : letzte.current.punkte;
  const fertig = eigen.fertig || (voraus ? spielFertig(voraus) : anzahl > 0 && punkte >= anzahl);
  const gesperrt = buch?.gesperrt(jetzt()) ?? false;
  const offen = stufe === 'weg' && !fertig;
  useLayoutEffect(() => { letzte.current = { aufgabe, punkte, unterwegs }; });

  const zeige = useCallback((regung: Regung, wo: Ort, nach = 0, wort: Ruf = RUF[spiel]): void => {
    if (regung === 'fehler') { setzeRuf({ wort, nach }); setzeFehlerNr((n) => n + 1); }
    if (regung === 'gut') {
      fuehle('halten');
      const nr = Math.random();
      setzeFunken((f) => [...f.slice(-3), { nr, nach, ...wo }]);
    }
    zeichneNeu((n) => n + 1);
  }, []);

  useLayoutEffect(() => {
    const um = jetzt(), leer = letzterStand.current === null;
    uhr.melde(zeit, um);
    if (!buch) return;
    const regung = buch.sicht(eigen, um, zeit);
    // Die gestellte Aufgabe soll nicht erst mit der übernächsten Sicht dastehen.
    // Einen Fehler, den hier noch niemand kommen sah, gab es ohne Zug: Der Server merkte früher, dass etwas überlief oder fiel.
    if (regung || (leer && buch instanceof Vorausbuch)) zeige(regung, MITTE, 0, VERPASST[spiel]);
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

  const alt = buch instanceof Zugbuch ? buch : null;
  const melde = useCallback((zug: SpielZug, urteil: Urteil, wo: Ort = MITTE, ziel?: number, wort?: Ruf): Regung => {
    const regung = alt?.zug(zug, urteil, jetzt(), ziel) ?? null;
    if (regung) zeige(regung, wo, 0, wort);
    return regung;
  }, [buch, zeige]);
  const fehler = useCallback((): void => { const regung = alt?.fehler(jetzt()); if (regung) zeige(regung, MITTE, 0, VERPASST[spiel]); }, [buch, zeige]);
  const ziehe = useCallback((zug: SpielZug, wo: Ort = MITTE, nach = 0): Urteil => {
    const urteil = buch instanceof Vorausbuch ? buch.zug(zug, jetzt()) : 'nichts';
    // Den Korb setzt jedes Bild ohnehin; ein gedrehtes Rohr soll man sofort sehen.
    if (urteil !== 'nichts' && zug.spiel !== 'buecher') zeige(urteil === 'gut' ? 'gut' : urteil === 'falsch' ? 'fehler' : null, wo, nach);
    return urteil;
  }, [buch, zeige]);
  const schau = useCallback((wo: Ort): Regung => {
    const regung = buch instanceof Vorausbuch ? buch.schau(jetzt()) : null;
    if (regung) zeige(regung, wo, 0, VERPASST[spiel]);
    return regung;
  }, [buch, zeige]);
  // Die Zeit lief ab, bevor es fertig war. Wer von sich aus weggeht, weiß das selbst.
  const gegangen = useRef(false), eben = useRef(stufe);
  useEffect(() => {
    if (eben.current === 'weg' && stufe === 'kommt' && !fertig && !gegangen.current) setzeRuf({ wort: 'zeitUm' });
    eben.current = stufe;
  }, [stufe]);
  const hoch = useHochkant(), feld = feldFuer(spiel, hoch);
  const annahme = useMemo(() => ({ offen, beginnt: () => faengtAn(true), feld: feldFuer(spiel, hoch) }), [offen, spiel, hoch]);

  /**
   * Wo und wann sie aufgeht. Nur der erste Blick nach dem Flug zählt: Danach steht das Haus still, und die Karte geht dorthin zurück, wo sie herkam. Ohne
   * Flug war sie schon mit der Stufe aufgegangen; wer später zuschaltet, sieht sie offen.
   */
  const auf = useRef<{ ab: string; wo: CSSProperties } | null>(null), [ohneFlug] = useState(!fliegt);
  if (!fliegt) auf.current ??= {
    ab: !ohneFlug ? '0s' : stufe === 'geht' ? `${-Math.max(0, zeit - eigen.seit).toFixed(2)}s` : '-9s',
    wo: { '--skm-x': `${Math.round(klemme(von?.x ?? 0.5) * 100)}%`, '--skm-y': `${Math.round(klemme(von?.y ?? 0.5) * 100)}%` } as CSSProperties,
  };
  const zu = auf.current === null;

  // Vor dem Anpfiff gibt es nichts, wohin es könnte.
  const kannWeg = offen && panne, darfWeg = kannWeg && zeit - eigen.seit >= WEG.aufhoeren, gehWeg = (): void => { fuehle('druck'); gegangen.current = true; tuJetzt.current({ art: 'aufhoeren' }); }, wegJetzt = useRef<(() => void) | null>(null);
  wegJetzt.current = darfWeg ? gehWeg : null;
  useEffect(() => {
    const ab = new AbortController();
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyQ' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) wegJetzt.current?.(); }, { signal: ab.signal });
    // Auch solange die Karte erst aufgeht oder schon zugeht, gehört der Controller ihr: Sonst schlüge A hinter ihr noch einmal zu.
    const abPad = empfangePad({ rang: RANG.kleinesSpiel, bild: (p) => { if (p.neu.has('nein')) wegJetzt.current?.(); } });
    return () => { ab.abort(); abPad(); };
  }, []);

  const Teil = SPIEL_TEIL[spiel];
  const satz = t(`schuhkarton.minispiel.${fertig ? (panne ? `heil.${spiel}` : 'geschafft') : stufe !== 'kommt' ? `satz.${spiel}` : panne ? 'bleibtKaputt' : 'liegenlassen'}`);
  const wozu = fertig || stufe === 'kommt' ? null : t(`schuhkarton.minispiel.${panne ? `panne.${spiel}` : 'vorher'}`);
  return (
    <div className="skm" data-stufe={stufe} data-zu={zu || undefined} style={{ ...stil, '--skm-ab': auf.current?.ab } as CSSProperties}>
      <div className="skm-schleier" />
      <div className="skm-karte" data-spiel={spiel} style={auf.current?.wo}><div className="skm-innen">
        <div className="skm-ruettel" data-fehler={fehlerNr === 0 ? undefined : fehlerNr % 2 ? 'a' : 'b'}>
          <Annahme.Provider value={annahme}>
            <Teil aufgabe={aufgabe} punkte={punkte} unterwegs={unterwegs} gesperrt={gesperrt} fertig={fertig} hoch={hoch} vormachen={!zu && !angefangen && !fertig && stufe !== 'kommt'} melde={melde} fehler={fehler} stand={stand} ziehe={ziehe} schau={schau} />
          </Annahme.Provider>
          <svg className="skm-bild skm-funken" viewBox={ausschnitt(feld)} aria-hidden="true">
            {funken.map((f) => (
              <g key={f.nr} transform={`translate(${f.x} ${f.y})`} style={{ '--skm-nach': `${f.nach}s` } as CSSProperties}>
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
        <Patzer ruf={ruf} />
        {/* Ab wann der Knopf da ist, sagt minispiele.css (WEG.aufhoeren). */}
        {kannWeg && <button type="button" className="skm-weg" {...beimDruck(gehWeg)}><Kreuzbild /><b>{t('schuhkarton.minispiel.weggehen')}</b><Zeichen griff="abbrechen" /></button>}
      </div></div>
    </div>
  );
}
const klemme = (n: number): number => Math.min(1, Math.max(0, n));
const NICHTS: Zugbuch['unterwegs'] = [];
const SCHNIPSEL = [FARBE.senf, FARBE.creme, FARBE.blattgruen, FARBE.terrakotta];
