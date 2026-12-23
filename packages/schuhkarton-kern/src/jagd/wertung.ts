/**
 * Über den Rand steigen und wer gewonnen hat.
 *
 * NOCH LEER (Aufgabe Fangen und Sieg). Aktionen: { art: 'tun', an: true } auf dem Sims (steht am Boden, y = RAND.y): tutAn
 *   = { art: 'rand' }, zustand 'steigt_aus'. schritt() zählt `fortschritt`, bei 1 ruft es entkommen() aus welt.ts.
 * Schreibt: Mensch.tutAn/zustand/fortschritt, welt.ergebnis. Sobald ergebnis steht, beendet runde.ts die Runde nach diesem
 *   Takt.
 * - Menschen: zahlEntkommen() >= k.zahlen.muessenEntkommen → { sieger: 'menschen', grund: 'entkommen' }.
 * - Alien: alle noch nicht Entkommenen zugleich im Glas, ab zwei Menschen → 'alleImGlas'; so viele endgültig, dass die
 *    Zahl nicht mehr zu schaffen ist → 'zuWenigUebrig'.
 * - Zeit um setzt runde.ts selbst, wenn hier nichts steht: Wer im letzten Takt entkommt, gewinnt also noch.
 * Meldet: entkommen (über welt.ts); `ende` meldet runde.ts. Zahlen: AUSSTEIGEN.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const wertung: RegelteilFabrik = () => {
  return {
    name: 'wertung',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
