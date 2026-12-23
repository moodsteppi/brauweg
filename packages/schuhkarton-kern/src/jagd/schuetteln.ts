/**
 * Den Karton schütteln: Wer klettert, fällt, und niemand kann springen.
 *
 * NOCH LEER (Aufgabe Alien). Aktionen: { art: 'schuetteln' }, wenn schuettelPause 0 ist.
 * Schreibt: alien.schuettelt (erst 'ankuendigung', dann 'laeuft', dann null) und alien.schuettelPause (zählt hier
 *   herunter).
 * Die Wirkung steht schon in der Bewegung: Solange die Stufe 'laeuft', löst menschSchritt() jeden von der Leiter und
 *   sperrt den Sprung.
 * Meldet: schuettelnAngekuendigt, geschuettelt. Zahlen: SCHUETTELN.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const schuetteln: RegelteilFabrik = () => {
  return {
    name: 'schuetteln',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
