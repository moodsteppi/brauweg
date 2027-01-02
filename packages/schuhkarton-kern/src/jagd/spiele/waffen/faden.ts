/**
 * Das Nadelgewehr am Wurmloch: Am Rand vom Strudel kreisen fünf Ösen, und das Alien näht ihn mit einem Lichtfaden zu, immer hinüber in die übernächste. Nach fünf Stichen ist der Faden ein Stern und das Loch
 * zu. Die Nadel ist eine Weile unterwegs, also zielt man dorthin, wo die Öse gleich ist; in einer anderen hält der Faden nicht.
 */
import type { FadenAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, kreislauf, zwischen, type Feldort, type Schuss } from './gemeinsam.js';

const { faden: Z } = SPIEL, EPS = 1e-6;

/** In welche Öse der nächste Stich gehört, wenn schon so viele sitzen: jede zweite, zweimal herum. */
export const oeseNach = (naht: number): number => (2 * naht) % Z.oesen;
/** Wo diese Öse um diese Zeit ist. Die nullte fängt oben an, wenn `start` null ist. */
export function oesenort({ ab, start, takt }: Pick<FadenAufgabe, 'ab' | 'start' | 'takt'>, nr: number, zeit: number): Feldort {
  const w = kreislauf({ ab, start }, takt, zeit) + (nr / Z.oesen) * 2 * Math.PI;
  return { x: MITTE.x + Z.radius * Math.sin(w), y: MITTE.y - Z.radius * Math.cos(w) };
}

export const faden: Spiel<FadenAufgabe, Schuss<'faden'>> = {
  neu: (zufall, zeit) => ({ art: 'faden', ab: zeit, takt: (zufall() < 0.5 ? -1 : 1) * zwischen(zufall, Z.takt), start: zufall(), naht: 0, landet: null }),
  zug(a, schuss, zeit) {
    if (a.naht >= Z.oesen) return 'nichts';
    if (entfernt(schuss, oesenort(a, oeseNach(a.naht), zeit + Z.flug)) > Z.trifft) return 'falsch';
    a.naht++;
    a.landet = zeit + Z.flug;
    return 'gut';
  },
  // Zu ist er erst, wenn auch der letzte Stich sitzt.
  schritt(a, zeit) { if (a.landet !== null && zeit >= a.landet - EPS) a.landet = null; return 'nichts'; },
  fertig: (a) => a.naht >= Z.oesen && a.landet === null,
};
