/**
 * Was mit jemandem geschieht, den die Hand hat: tragen, zappeln, entwischen, ins Glas.
 *
 * NOCH LEER (Aufgabe Fangen). Übernimmt von alien-hand.ts, sobald alien.traegt auf einen Menschen zeigt und dessen zustand
 *   'zappelt' ist.
 *
 * Aktionen: { art: 'zappeln' } von dem, der in der Hand ist. Im Glas liefert es false, dann bekommt es glas.ts.
 * Schreibt: Ort der getragenen Figur (sie hängt an alien.hand), zappeln, faenge, endgueltig, imGlas, imGlasSeit,
 *   Glas.insassen, alien.traegt (leeren).
 * - Losgelassen über einem Glas: imGlas, zustand 'im_glas', faenge + 1, beim letzten Leben endgueltig.
 * - Losgelassen daneben, zu lange getragen oder geblendet: fallenLassen() aus bewegung.ts.
 * - Gefangen heißt: verliertAlles() aus welt.ts, an Ort und Stelle.
 * Meldet: entwischt (mit Grund), imGlas, endgueltig. Zahlen: TRAGEN, GLASWERTE.leben. Orte: GLAESER, GLASMASS.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const fangen: RegelteilFabrik = () => {
  return {
    name: 'fangen',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
