/**
 * Der Spielzeugzug: drei Wagen im Kreis, auf jedem ein Teil.
 *
 * NOCH LEER (Aufgabe Nachschub), er steht am Bahnhof. Aufgabe: fahren, halten, neu beladen, stehen bleiben, wenn das Alien
 *   einen Wagen hebt, und die Teile auf den Wagen mitführen.
 *
 * In JEDEM Takt: erst zug.vorher = zug.strecke, dann strecke weiterzählen. Aus dem Unterschied folgt das Tempo aller, die
 *   mitfahren (zugFlaechen() in arena.ts); steht der Zug, müssen beide gleich sein. Das Fahren als reine Funktion über den
 *   Zug schreiben: Das Gerät sagt damit voraus, wo die Wagen im nächsten Takt sind.
 * Aktionen: keine eigenen. Zugreifen im Fahren macht lager.ts über Teil.wagen.
 * Schreibt: nachschub.zug, x/y/z der Teile mit `wagen`. Wagen.gehoben schreibt alien-hand.ts, hier wird es nur gelesen.
 * Meldet: nachschubAngekuendigt und nachschubDa (weg 'zug'). Orte: GLEIS, BAHNHOF, gleisOrt(), WAGENMASS. Zahlen: ZUG.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from '../typen.js';

export const zug: RegelteilFabrik = () => {
  return {
    name: 'zug',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
