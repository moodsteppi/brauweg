/**
 * Klopfen: Wer in der Nähe steht, ist kurz benommen, auch direkt unter der Platte.
 *
 * NOCH LEER (Aufgabe Alien). Aktionen: { art: 'klopfen' }, dort, wo die Hand gerade ist, wenn klopfPause 0 ist, sie nichts
 *   trägt und nicht geblendet ist.
 * Schreibt: alien.klopft (solange die Bewegung läuft), alien.klopfPause (zählt hier herunter), Figuren über betaeuben()
 *   aus welt.ts; das löst auch von Leitern. Ein Pappdach hält einen Schlag aus und ist dann weg.
 * Meldet: geklopft, bauwerkAbgerissen (Dach). Zahlen: KLOPFEN.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const klopfen: RegelteilFabrik = () => {
  return {
    name: 'klopfen',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
