/**
 * Draußen auf dem Schreibtisch: rennen, sich decken, gefangen werden.
 *
 * Aufgabe: Wer auf dem Tisch ist (Mensch.ort 'tisch', in JEDER Phase möglich) und die Kante erreicht, ist
 * entkommen. Das Alien fängt mit dem Becher; Gefangene sitzen wieder im Haus, und ihr Weg ist zu.
 *
 * Aktion: { art: 'becher', x, z, unten } vom Alien, nur wach.
 * Schreibt: alien.becher, alien.haelt (nur Art 'becher'), Mensch.ort über entkommen() und insHaus() (welt.ts),
 *   zustand 'gefangen', welt.wege (Turm zurücksetzen, Tunnel.zu) für den benutzten Weg.
 * Hilfen: TISCH und DECKUNG in haus.ts; laufen() hält die Figur um ihren Halbmesser innerhalb der Kante,
 *   die Prüfung muss also bei TISCH.x0 + MENSCH.radius anschlagen.
 * Meldet: gefangen, entkommen. Zahlen: ALIEN.becherRadius, ALIEN.becherPause.
 * Nicht hier: wann die Phase 'tischflucht' beginnt und endet (phasen.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const tischflucht: RegelteilFabrik = () => ({
  name: 'tischflucht',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
