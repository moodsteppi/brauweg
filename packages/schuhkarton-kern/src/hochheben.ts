/**
 * Einen Menschen hochheben und freizappeln.
 *
 * Aufgabe: Schließt sich die Hand über einer sichtbaren Figur im Haus, hebt das Alien sie hoch, jede nur
 * einmal am Tag. Nach ALIEN.hebenDauer setzt es sie ab; Zappeln verkürzt das.
 *
 * Liest: alien.hand, alien.greift. Aktion: { art: 'zappeln' } vom Menschen.
 * Auslöser: welt.uhr.frisch bei Phase 'tag' leert alien.gehobenHeute.
 * Schreibt: alien.haelt (nur Art 'mensch'), alien.gehobenHeute; Mensch.x/y/z, zustand 'gehoben'/'zappelt',
 *   zappeln. Vorher loslassen() und versteckIn = null; abgesetzt wird auf freierPlatz() (alles welt.ts).
 * Meldet: gehoben, abgesetzt ({ frei: true }, wenn freigezappelt). Zahlen: ALIEN.hebenDauer, MENSCH.zappelSchritt.
 * Nicht hier: Fangen auf dem Tisch (tischflucht.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const hochheben: RegelteilFabrik = () => ({
  name: 'hochheben',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
