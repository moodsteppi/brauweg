/**
 * Die Stammkanone am Damm: drei Reihen Äste, von unten nach oben, und in jeder treibt eine Lücke mit dem Wasser hin und her. Der Stamm ist eine Weile unterwegs, also zielt man nicht
 * auf die Lücke, sondern dorthin, wo sie gleich sein wird.
 */
import type { BiberAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, kreislauf, zwischen, type Feldort, type Schuss } from './gemeinsam.js';

const { biber: Z } = SPIEL, EPS = 1e-6;

/** Wo die Lücke dieser Reihe um diese Zeit ist. */
export const lueckenort = ({ ab, reihen }: Pick<BiberAufgabe, 'ab' | 'reihen'>, nr: number, zeit: number): Feldort =>
  ({ x: MITTE.x + Z.ausschlag * Math.sin(kreislauf({ ab, start: reihen[nr]!.start }, reihen[nr]!.takt, zeit)), y: Z.hoch[nr]! });

export const biber: Spiel<BiberAufgabe, Schuss<'biber'>> = {
  neu: (zufall, zeit) => ({ art: 'biber', ab: zeit, reihen: Z.hoch.map(() => ({ takt: zwischen(zufall, Z.takt), start: zufall() })), fest: 0, landet: null }),
  zug(a, schuss, zeit) {
    if (a.fest >= a.reihen.length) return 'nichts';
    if (entfernt(schuss, lueckenort(a, a.fest, zeit + Z.flug)) > Z.trifft) return 'falsch';
    a.fest++;
    a.landet = zeit + Z.flug;
    return 'gut';
  },
  // Wie bei der Harpune: Zu ist er erst, wenn auch der letzte Stamm sitzt.
  schritt(a, zeit) { if (a.landet !== null && zeit >= a.landet - EPS) a.landet = null; return 'nichts'; },
  fertig: (a) => a.fest >= a.reihen.length && a.landet === null,
};
