/**
 * Die fünf Minispiele des Alien hinter einem gemeinsamen Vertrag. Der Server stellt die Aufgabe und entscheidet jeden Zug; das
 * Gerät bekommt davon nur, was sicht.ts (`spielSicht`) hinüberschreibt.
 *
 * Ein Spiel kennt nur seine Aufgabe. Zugnummer, Sperre nach einem Fehler, Mindestabstand und alle Ereignisse führt pflicht.ts
 * für alle gleich. Ein neues Spiel: SpielArt, Aufgabe, Zug und Sicht in typen.ts, Zahlen in werte.ts (SPIELE, SPIEL), der Zug in
 * protokoll.ts, eine Datei hier.
 */
import type { SpielArt, Spielaufgabe, SpielZug } from '../typen.js';
import { fliege } from './fliege.js';
import { kabel } from './kabel.js';
import { kessel } from './kessel.js';
import { socken } from './socken.js';
import { suppe } from './suppe.js';

/** gut: ein Schritt geschafft · weiter: angenommen, noch nichts geschafft · falsch: Fehler, sperrt kurz · nichts: ohne Wirkung. */
export type Urteil = 'gut' | 'weiter' | 'falsch' | 'nichts';

export interface Spiel<A, Z> {
  /** Eine neue Aufgabe; `zeit` ist der Spielbeginn. */
  neu(zufall: () => number, zeit: number): A;
  /** Prüft einen Zug und schreibt ihn in die Aufgabe. */
  zug(aufgabe: A, zug: Z, zeit: number): Urteil;
  /** In jedem Takt, für alles, was ohne Zug geschieht (der Becher läuft über). */
  schritt(aufgabe: A, zeit: number): Urteil;
  fertig(aufgabe: A): boolean;
}

type AlleSpiele = { [S in SpielArt]: Spiel<Extract<Spielaufgabe, { art: S }>, Extract<SpielZug, { spiel: S }>> };
const ALLE: AlleSpiele = { kessel, fliege, suppe, kabel, socken };
/** Die Aufgabe trägt ihr Spiel im Feld `art`; welches der fünf es ist, weiß der Übersetzer hier nicht mehr. */
const spielFuer = (art: SpielArt): Spiel<Spielaufgabe, SpielZug> => ALLE[art] as unknown as Spiel<Spielaufgabe, SpielZug>;

export const neueAufgabe = (art: SpielArt, zufall: () => number, zeit: number): Spielaufgabe => spielFuer(art).neu(zufall, zeit);
/** Ein Zug für ein anderes Spiel ist ein Nachzügler und kein Fehler. */
export const spielZug = (a: Spielaufgabe, zug: SpielZug, zeit: number): Urteil => (zug.spiel === a.art ? spielFuer(a.art).zug(a, zug, zeit) : 'nichts');
export const spielSchritt = (a: Spielaufgabe, zeit: number): Urteil => spielFuer(a.art).schritt(a, zeit);
export const spielFertig = (a: Spielaufgabe): boolean => spielFuer(a.art).fertig(a);
