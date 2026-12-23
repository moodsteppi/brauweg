/**
 * Tragen, Ziehen, Stapeln und was Möbel von selbst tun.
 *
 * Aufgabe: Kleines trägt eine Figur, Mittleres zieht eine langsam, Schweres ziehen zwei (oder eine, wenn ein
 * Teppich darunter liegt). Ein Ball rollt weiter. Gezogenes folgt der Figur und stößt an Wänden an.
 *
 * Aktionen: { art: 'benutzen', ziel? } hebt Kleines auf oder setzt es ab, schaltet Fernseher und Wecker;
 *   { art: 'halten', an, ziel? } beginnt und beendet das Ziehen. Wird zuletzt gefragt, siehe HANDELN in runde.ts.
 * Schreibt: Moebel.x/y/z, zustand 'gezogen', gezogenVon, getragenVon, auf, an; Mensch.zieht, traegt.
 *   Die Figur selbst bewegt runde.ts (menschBewegen), das Tempo dabei rechnet tempoVon in bewegung.ts.
 * Hilfen: verschieben() in bewegung.ts, umfeldFuer(..., ohne) und grundflaeche() in haus.ts, loslassen() in welt.ts.
 * Geräusche: ziehen (auf Teppich leiser), fallen, ball, wecker, fernseher über k.geraeusch.
 * Zahlen: MOEBEL, MENSCH.reichweite, LAERM.teppich.
 * Nicht hier: Greifen durch das Alien (alien-hand.ts), Turm (turm.ts), Rutschen beim Kippen (kippen.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const moebel: RegelteilFabrik = () => ({
  name: 'moebel',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
