/**
 * Wer gewonnen hat. Läuft als letzter Regelteil, sieht also alles, was in diesem Takt geschah.
 *
 * Aufgabe: welt.ergebnis setzen, sobald es feststeht:
 *   - zahlEntkommen(welt) >= k.zahlen.muessenEntkommen: Menschen, 'entkommen', sofort in jeder Phase;
 *   - Phase 'ende' ohne Ergebnis: Herzen < k.zahlen.brauchtHerzen: Menschen, 'zuWenigHerzen'; sonst Alien, 'alleVersorgt'.
 * Danach wechselt phasen.ts von selbst auf 'ende', und runde.ts meldet das Ereignis `ende`.
 *
 * Schreibt: nur welt.ergebnis. Liest: welt.menschen, welt.herzen, welt.uhr.
 * Nicht hier: Herzen ändern (herzAendern in welt.ts, gerufen von geschenke.ts und pruefen.ts).
 * Solange der Rumpf leer ist, endet die Runde nach der Uhr mit ergebnis null.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const wertung: RegelteilFabrik = () => ({
  name: 'wertung',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
