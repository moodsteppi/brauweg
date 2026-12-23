/**
 * Die Tasche des Alien: Jeder Fehlgriff und jede Befreiung kostet es ein Teil.
 *
 * NOCH LEER (Aufgabe Nachschub). Aufgabe: die Tasche füllen und bei `fehlgriff` und `befreit` ein Teil herausfallen
 *   lassen, an der Greifstelle bzw. am Glas.
 *
 * Hört in schritt() über k.ereignisseSeit(nr) zu und merkt sich die Nummer in der Fabrik; so weiß alien-hand.ts nichts von
 *   ihr.
 * Aktionen: keine.
 * Schreibt: alien.tasche. Legt das Teil mit legeTeil() in Höhe der Hand ab, lager.ts lässt es fallen.
 * Meldet: nachschubDa (weg 'tasche') über nachschubKam(). Zahlen: TASCHE. Was in der Tasche steckt, sieht nur das Alien,
 *   die Zahl alle.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from '../typen.js';

export const tasche: RegelteilFabrik = () => {
  return {
    name: 'tasche',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
