/**
 * Die Minispiele des Alien hinter einem gemeinsamen Vertrag. Der Server stellt die Aufgabe und entscheidet jeden Zug; das Gerät
 * bekommt davon, was sicht.ts (`spielSicht`) hinüberschreibt: bei den fünf alten nur das Nötigste, bei den anderen die ganze Aufgabe
 * (OffeneAufgabe), damit es mit denselben Funktionen vorausrechnen kann.
 *
 * Ein Spiel kennt nur seine Aufgabe. Zugnummer, Sperre nach einem Fehler, Mindestabstand und alle Ereignisse führt pflicht.ts
 * für alle gleich. Die dreizehn, mit denen das Alien einen Ausgang zumacht, stehen in waffen/. Ein neues Spiel: SpielArt, Aufgabe, Zug und Sicht in typen.ts, Zahlen in werte.ts (SPIELE, SPIEL, STOERT), der Zug in
 * protokoll.ts, das Runden in sicht.ts, wo das Alien es spielt in arena.ts (STATIONEN), wie der Bot in bots/alien.ts, eine Datei hier. Es
 * darf keinem anderen in der Mechanik gleichen, auch nicht denen der Menschen (knack/).
 */
import type { SpielArt, Spielaufgabe, SpielZug } from '../typen.js';
import { WEG } from '../werte.js';
import { buecher } from './buecher.js';
import { fernseher } from './fernseher.js';
import { fliege } from './fliege.js';
import { heizung } from './heizung.js';
import { kabel } from './kabel.js';
import { katze } from './katze.js';
import { kessel } from './kessel.js';
import { lampe } from './lampe.js';
import { motor } from './motor.js';
import { muell } from './muell.js';
import { planet } from './planet.js';
import { rohr } from './rohr.js';
import { schalter } from './schalter.js';
import { socken } from './socken.js';
import { suppe } from './suppe.js';
import { teller } from './teller.js';
import { wanne } from './wanne.js';
import { waffenspiele } from './waffen/index.js';

/** gut: ein Schritt geschafft · weiter: angenommen, noch nichts geschafft · falsch: Fehler, sperrt kurz · nichts: ohne Wirkung. */
export type Urteil = 'gut' | 'weiter' | 'falsch' | 'nichts';

export interface Spiel<A, Z> {
  /** Eine neue Aufgabe; `zeit` ist der Spielbeginn. */
  neu(zufall: () => number, zeit: number): A;
  /** Prüft einen Zug und schreibt ihn in die Aufgabe. `zeit`: bei Zügen mit `um` der Augenblick des Fingers, sonst jetzt. */
  zug(aufgabe: A, zug: Z, zeit: number): Urteil;
  /** In jedem Takt, für alles, was ohne Zug geschieht (der Becher läuft über). */
  schritt(aufgabe: A, zeit: number): Urteil;
  fertig(aufgabe: A): boolean;
  /** Was von allein geschieht, hängt an Zügen, die noch unterwegs sein können: Der Server wartet damit KNACKEN.leitung lang. */
  spaet?: true;
}

type AlleSpiele = { [S in SpielArt]: Spiel<Extract<Spielaufgabe, { art: S }>, Extract<SpielZug, { spiel: S }>> };
const ALLE: AlleSpiele = { kessel, fliege, suppe, kabel, socken, rohr, muell, katze, teller, buecher, lampe, schalter, fernseher, motor, wanne, heizung, planet, ...waffenspiele };
/** Die Aufgabe trägt ihr Spiel im Feld `art`; welches es ist, weiß der Übersetzer hier nicht mehr. */
const spielFuer = (art: SpielArt): Spiel<Spielaufgabe, SpielZug> => ALLE[art] as unknown as Spiel<Spielaufgabe, SpielZug>;

export const neueAufgabe = (art: SpielArt, zufall: () => number, zeit: number): Spielaufgabe => spielFuer(art).neu(zufall, zeit);
/** Ein Zug für ein anderes Spiel ist ein Nachzügler und kein Fehler. */
export const spielZug = (a: Spielaufgabe, zug: SpielZug, zeit: number): Urteil => (zug.spiel === a.art ? spielFuer(a.art).zug(a, zug, zeit) : 'nichts');
/** Wartet der Server mit allem, was von allein geschieht, auf Züge von unterwegs? */
export const istSpaet = (art: SpielArt): boolean => spielFuer(art).spaet === true;
export const spielSchritt = (a: Spielaufgabe, zeit: number): Urteil => spielFuer(a.art).schritt(a, zeit);
export const spielFertig = (a: Spielaufgabe): boolean => spielFuer(a.art).fertig(a);
/** Wann ein Fehler geschah: mit dem Zug. Ein Teller und ein Buch fallen auch zwischen zwei Zügen, und eine Blase platzt von allein; bis wann sie danach stillstehen, steht in der Aufgabe. */
export const fehlerUm = (a: Spielaufgabe, um: number): number => (a.art === 'teller' ? a.ab - WEG.sperre : a.art === 'buecher' ? a.steht - WEG.sperre : a.art === 'kaugummi' && a.letzte ? a.letzte.um : um);
