/**
 * Die Schwerkraftkanone am gegrabenen Gang: Erdbrocken ziehen im Kreis um das Loch. Der erste Schuss fängt einen, der nächste lässt ihn los, und zwar über dem Loch. Lässt man
 * ihn woanders fallen, schwebt er zurück auf seine Bahn.
 */
import type { SchwerkraftAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, kreislauf, type Feldort, type Schuss } from './gemeinsam.js';

const { schwerkraft: Z } = SPIEL;
/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-6;

/** Wo ein Brocken schwebt, den niemand hält. */
export function brockenort(a: Pick<SchwerkraftAufgabe, 'ab' | 'start' | 'weg'>, nr: number, zeit: number): Feldort {
  const w = kreislauf(a, Z.takt, zeit) + (2 * Math.PI * nr) / a.weg.length;
  return { x: MITTE.x + Z.bahn * Math.cos(w), y: MITTE.y + Z.bahn * Math.sin(w) };
}

export const schwerkraft: Spiel<SchwerkraftAufgabe, Schuss<'schwerkraft'>> = {
  neu: (zufall, zeit) => ({ art: 'schwerkraft', ab: zeit, start: zufall(), weg: Array.from({ length: Z.brocken }, () => false), haelt: null }),
  zug(a, finger, zeit) {
    const { haelt } = a;
    if (!haelt) {
      const nah = a.weg.flatMap((weg, nr) => (weg ? [] : [{ nr, weit: entfernt(finger, brockenort(a, nr, zeit)) }])).sort((p, q) => p.weit - q.weit)[0];
      if (!nah || nah.weit > Z.greift) return 'nichts';
      a.haelt = { nr: nah.nr, um: zeit };
      return 'weiter';
    }
    a.haelt = null;
    // Zu kurz gehalten oder daneben: Er fällt nicht, er schwebt nur zurück.
    if (zeit - haelt.um < Z.haelt - EPS || entfernt(finger, MITTE) > Z.loch) return 'weiter';
    a.weg[haelt.nr] = true;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.weg.every(Boolean),
};
