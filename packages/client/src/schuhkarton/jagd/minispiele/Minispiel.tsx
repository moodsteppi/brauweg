/**
 * Was das Alien repariert, auf dem Gerät. Hinein geht `sicht.alien.pflicht` samt Serverzeit, heraus ein Aufruf je Zug; keine
 * eigene Verbindung, keine eigene Wertung. Gespielt wird im Haus selbst: Das Spiel baut sein Kaputtes als Werkfeld an die Station (werkfeld/) und gibt es
 * der Szene mit `haenge`. Darüber liegt nur eine durchsichtige Fläche für den Finger und eine schmale Leiste mit Satz, Punkten und „Weggehen“. Braucht einen
 * Elternteil mit `.sk`, der genauso groß ist wie das Bild vom Haus:
 *
 *   <Minispiel pflicht={sicht.alien.pflicht} pannen={sicht.alien.pannen} zeit={sicht.zeit} fliegt={fliegt} guete={guete} haenge={haenge} tu={tu} />
 *
 * `geht`  die Kamera fliegt hin (`fliegt`); dort liegt schon, was kaputt ist. Ist sie da, kommt die Leiste, und das Haus ringsum wird dunkler
 * `weg`   das Spiel; gute Züge und Fehler spürt man sofort, die Sicht korrigiert (zugbuch.ts). Wer genug hat, geht weg
 * `kommt` kurz das Ergebnis; die Kamera fliegt schon heim, und was man repariert hat, bleibt heil liegen
 *
 * Wichtig für den Einbau: `pflicht` je Sicht als neues Objekt hereingeben und nicht zwischenspeichern, daran hängt die Korrektur.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode, type RefObject } from 'react';

import type { Aktion, OffeneAufgabe, Panne, PflichtSicht, PflichtStufe, SpielArt, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { spielFertig, type Urteil } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import { WAFFE, WEG, istWaffenspiel } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle } from '../../oberflaeche/fuehlbar';
import type { Guete } from '../../modelle/stil-haus';
import { Funken, type Funke } from '../werkfeld/Funken';
import { durchblick, istHoch } from '../werkfeld/lage';
import { Werkfeld } from '../werkfeld/werkfeld';
import { Buecher } from './Buecher';
import { empfangePad, RANG } from '../eingabe/padquelle';
import { Kreuzbild } from '../oberflaeche/Bilder';
import { Patzer, type Ruf } from '../oberflaeche/Patzer';
import { Zeichen } from '../oberflaeche/Zeichen';
import { Annahme, MITTE, jetzt, useBilder, useHochkant, type Offenteil, type Ort, type Spielteil, type Werkstatt } from './Buehne';
import { Fernseher } from './Fernseher';
import { Fliege } from './Fliege';
import { Heizung } from './Heizung';
import { Kabel } from './Kabel';
import { Katze } from './Katze';
import { Kessel } from './Kessel';
import { Lampe } from './Lampe';
import { Motor } from './Motor';
import { Muell } from './Muell';
import { Planet } from './Planet';
import { Rohr } from './Rohr';
import { Schalter } from './Schalter';
import { Socken } from './Socken';
import { Suppe } from './Suppe';
import { Teller } from './Teller';
import { Wanne } from './Wanne';
import { Waffe } from './Waffe';
import { Spieluhr, Vorausbuch, istOffen, type Stand } from './vorausbuch';
import { Zugbuch, fortschritt, type Regung } from './zugbuch';
import './minispiele.css';

type Eigen = NonNullable<PflichtSicht['eigen']>;

/** Der Rahmen reicht jedem Spiel nur die eigene Aufgabe; das weiß der Übersetzer hier nicht mehr. */
const SPIEL_TEIL = {
  kessel: Kessel, fliege: Fliege, suppe: Suppe, kabel: Kabel, socken: Socken, rohr: Rohr, muell: Muell, katze: Katze, teller: Teller, buecher: Buecher, lampe: Lampe, schalter: Schalter, fernseher: Fernseher, motor: Motor, wanne: Wanne, heizung: Heizung, planet: Planet,
  // Die dreizehn Ausgänge macht es mit einer Waffe zu; welche es ist, weiß das Werkfeld.
  magnet: Waffe, frost: Waffe, nagler: Waffe, schweiss: Waffe, schaum: Waffe, netz: Waffe, pfropfen: Waffe, schwerkraft: Waffe, harpune: Waffe, kaugummi: Waffe, harz: Waffe, dornen: Waffe, biber: Waffe, algen: Waffe, faden: Waffe,
} as unknown as Record<SpielArt, ComponentType<Spielteil<SpielSicht> & Offenteil<OffeneAufgabe>>>;

/** Was groß dasteht, wenn ein Zug danebenging. Wo nichts schiefgehen kann, wird es nie gebraucht. */
const RUF: Readonly<Record<SpielArt, Ruf>> = {
  kessel: 'daneben', fliege: 'verfehlt', suppe: 'schnell', kabel: 'passtNicht', socken: 'passtNicht', rohr: 'daneben', muell: 'falscheTonne', katze: 'daneben', teller: 'frueh', buecher: 'verfehlt', lampe: 'daneben', schalter: 'daneben', fernseher: 'daneben', motor: 'frueh', wanne: 'daneben', heizung: 'daneben', planet: 'daneben',
  magnet: 'daneben', frost: 'daneben', nagler: 'daneben', schweiss: 'daneben', schaum: 'daneben', netz: 'daneben', pfropfen: 'daneben', schwerkraft: 'daneben', harpune: 'daneben', kaugummi: 'passtNicht', harz: 'daneben', dornen: 'daneben', biber: 'daneben', algen: 'daneben', faden: 'daneben',
};
/** Und wenn es ohne Zug geschah: Der Becher lief über, ein Teller fiel. */
const VERPASST: Partial<Record<SpielArt, Ruf>> = { kessel: 'spaet', teller: 'spaet', kaugummi: 'spaet' };

export interface MinispielVorgabe {
  pflicht: PflichtSicht | null | undefined;
  /** `sicht.alien.pannen` derselben Sicht. */
  pannen: readonly Panne[];
  /** `sicht.zeit` derselben Sicht. */
  zeit: number;
  /** Die Kamera ist noch unterwegs dorthin (anflug.ts): Bis sie da ist, fehlt die Leiste, und kein Finger zählt, auch wenn das Spiel schon läuft. */
  fliegt?: boolean;
  /** Das wievielte Alien repariert (`AlienSicht.nr`). */
  alien?: number;
  /** Wie fein gebaut wird; am besten so wie das Haus. */
  guete?: Guete;
  /** Bekommt das Werkfeld, sobald es steht, und null, wenn es wieder weg ist. Muss über alle Aufrufe dieselbe Funktion bleiben. */
  haenge?(w: Werkfeld | null): void;
  tu(a: Extract<Aktion, { art: 'spiel' | 'aufhoeren' }>): void;
}

export function Minispiel({ pflicht, pannen, zeit, fliegt = false, alien = 0, guete = 'niedrig', haenge, tu }: MinispielVorgabe): ReactNode {
  // Ohne `eigen` ist es die Sicht eines Menschen: Der erfährt nicht, was das Alien gerade tut.
  if (!pflicht?.eigen) return null;
  return <Reparatur key={pflicht.spiel} alien={alien} guete={guete} haenge={haenge} fliegt={fliegt} stufe={pflicht.stufe} spiel={pflicht.spiel} kaputt={pannen.some((p) => p.spiel === pflicht.spiel)} eigen={pflicht.eigen} zeit={zeit} tu={tu} />;
}

/** Wie weit eine Stufe beim ersten Blick schon war. Danach zählen die Bewegungen selbst weiter, sonst ruckten sie mit jeder Sicht. */
const versatz = (sekunden: number): CSSProperties => ({ '--skm-seit': `${-Math.max(0, sekunden).toFixed(2)}s` }) as CSSProperties;

/** So breit ist das Bild je Höhe. Bis es gemessen ist, eines wie auf dem Handy. */
export function useSeiten(flaeche: RefObject<HTMLDivElement | null>): number {
  const hoch = useHochkant(), [gemessen, setze] = useState<number | null>(null);
  useLayoutEffect(() => {
    const miss = (): void => { const r = flaeche.current!.getBoundingClientRect(); setze(r.width > 0 && r.height > 0 ? r.width / r.height : null); };
    miss();
    if (typeof ResizeObserver === 'undefined') return;
    const w = new ResizeObserver(miss);
    w.observe(flaeche.current!);
    return () => w.disconnect();
  }, [hoch]);
  return gemessen ?? (hoch ? 390 / 844 : 844 / 390);
}
/** So lange ruckt das Feld nach einem Fehler, und so weit (Sekunden, Einheiten). */
const RUCK = { dauer: 0.4, weit: 9 } as const;

function Reparatur({ stufe, spiel, kaputt, eigen, zeit, fliegt, alien, guete, haenge, tu }: { alien: number; guete: Guete; haenge: MinispielVorgabe['haenge']; fliegt: boolean; stufe: PflichtStufe; spiel: SpielArt; kaputt: boolean; eigen: Eigen; zeit: number; tu: MinispielVorgabe['tu'] }): ReactNode {
  const [, zeichneNeu] = useState(0);
  const [angefangen, faengtAn] = useState(false);
  /** Ist es eine Panne (oder ein offener Ausgang) oder nur das vor dem Anpfiff? Der erste Blick zählt: Mit dem letzten guten Zug ist sie behoben und steht in keiner Sicht mehr. */
  const waffe = istWaffenspiel(spiel), [panne] = useState(kaputt || waffe);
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
  /** Solange die Kamera heimfliegt, bleibt der letzte stehen. */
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
    // Den Korb setzt jedes Bild ohnehin, und ein Strahl brennt zwanzigmal je Sekunde; ein gedrehtes Rohr soll man sofort sehen.
    if (urteil !== 'nichts' && zug.spiel !== 'buecher' && !(waffe && urteil === 'weiter')) zeige(urteil === 'gut' ? 'gut' : urteil === 'falsch' ? 'fehler' : null, wo, nach);
    return urteil;
  }, [buch, zeige]);
  const schau = useCallback((wo: Ort): Regung => {
    const regung = buch instanceof Vorausbuch ? buch.schau(jetzt()) : null;
    if (regung) zeige(regung, wo, 0, VERPASST[spiel]);
    return regung;
  }, [buch, zeige]);
  const flaeche = useRef<HTMLDivElement>(null), seiten = useSeiten(flaeche), hoch = istHoch(seiten);
  const werk = useMemo(() => new Werkfeld(spiel, hoch, guete, alien), [spiel, hoch, guete, alien]);
  useEffect(() => { haenge?.(werk); return () => { haenge?.(null); werk.entsorgen(); }; }, [werk, haenge]);
  const [sanft] = useState(() => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false), ruckt = useRef(-1);
  useLayoutEffect(() => { if (fehlerNr > 0 && !sanft) ruckt.current = jetzt(); }, [fehlerNr]);
  useBilder((um) => {
    werk.zeit(um);
    if (ruckt.current < 0) return;
    const t = (um - ruckt.current) / RUCK.dauer, k = Math.max(0, 1 - t) * RUCK.weit;
    werk.ruecke(Math.sin(t * 21) * k, Math.cos(t * 17) * k * 0.3);
    if (t >= 1) ruckt.current = -1;
  });

  /** Wann die Leiste kommt: mit der Ankunft. Nur die erste zählt; auf dem Heimflug bleibt sie, bis das Ergebnis gelesen ist. Wer später zuschaltet und nichts zu fliegen hat, sieht sie gleich. */
  const ab = useRef<string | null>(null), [ohneFlug] = useState(!fliegt);
  if (!fliegt) ab.current ??= !ohneFlug ? '0s' : stufe === 'geht' ? `${-Math.max(0, zeit - eigen.seit).toFixed(2)}s` : '-9s';
  const zu = ab.current === null;
  const annahme = useMemo((): Werkstatt => ({ offen: offen && !zu, beginnt: () => faengtAn(true), feld: werk.lage.feld, werk, blick: durchblick(spiel, seiten), seiten, sanft }), [offen, zu, werk, seiten, sanft]);

  // Vor dem Anpfiff gibt es nichts, wohin es könnte.
  const kannWeg = offen && panne, darfWeg = kannWeg && (waffe || zeit - eigen.seit >= WEG.aufhoeren), gehWeg = (): void => { fuehle('druck'); tuJetzt.current({ art: 'aufhoeren' }); }, wegJetzt = useRef<(() => void) | null>(null);
  wegJetzt.current = darfWeg ? gehWeg : null;
  useEffect(() => {
    const ab = new AbortController();
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyQ' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) wegJetzt.current?.(); }, { signal: ab.signal });
    // Auch solange die Kamera noch fliegt, gehört der Controller dem Spiel: Sonst schlüge A im Haus noch einmal zu.
    const abPad = empfangePad({ rang: RANG.kleinesSpiel, bild: (p) => { if (p.neu.has('nein')) wegJetzt.current?.(); } });
    return () => { ab.abort(); abPad(); };
  }, []);

  const Teil = SPIEL_TEIL[spiel];
  const satz = t(`schuhkarton.minispiel.${fertig ? (panne ? `heil.${spiel}` : 'geschafft') : stufe !== 'kommt' ? `satz.${spiel}` : waffe ? 'bleibtOffen' : panne ? 'bleibtKaputt' : 'liegenlassen'}`);
  const wozu = fertig || stufe === 'kommt' ? null : t(`schuhkarton.minispiel.${panne ? `panne.${spiel}` : 'vorher'}`);
  return (
    <div ref={flaeche} className="skm" data-stufe={stufe} data-spiel={spiel} data-zu={zu || undefined} style={{ ...stil, '--skm-ab': ab.current ?? undefined } as CSSProperties}>
      <Annahme.Provider value={annahme}>
        <Teil aufgabe={aufgabe} punkte={punkte} unterwegs={unterwegs} gesperrt={gesperrt} fertig={fertig} hoch={hoch} vormachen={!zu && !angefangen && !fertig && stufe !== 'kommt'} melde={melde} fehler={fehler} stand={stand} ziehe={ziehe} schau={schau} />
        <Funken funken={funken} />
      </Annahme.Provider>
      <div className="skm-leiste">
        <div className="skm-warnrand" data-an={gesperrt || undefined} data-fehler={fehlerNr || undefined} />
        <div className="skm-kopf" data-fertig={fertig || undefined}>
          <div>{wozu && <small>{wozu}</small>}<p role="status">{satz}</p></div>
          {anzahl > 0 && <span className="skm-punkte" aria-hidden="true">{Array.from({ length: anzahl }, (_, i) => <i key={i} data-an={i < punkte || undefined} />)}</span>}
          {stufe !== 'kommt' && <span className="skm-zeit" aria-hidden="true"><i data-laeuft={stufe === 'weg' || undefined} data-steht={fertig || undefined} style={{ animationDuration: `${waffe ? WAFFE.hoechstens : panne ? WEG.hoechstens : WEG.vorsprungHoechstens}s` }} /></span>}
        </div>
        <Patzer ruf={ruf} />
        {/* Ab wann der Knopf da ist, sagt minispiele.css (WEG.aufhoeren); mit einer Waffe gleich. */}
        {kannWeg && <button type="button" className="skm-weg" data-gleich={waffe || undefined} {...beimDruck(gehWeg)}><Kreuzbild /><b>{t('schuhkarton.minispiel.weggehen')}</b><Zeichen griff="abbrechen" /></button>}
      </div>
    </div>
  );
}
const NICHTS: Zugbuch['unterwegs'] = [];
