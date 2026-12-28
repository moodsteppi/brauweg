import type { HebelAufgabe, KnackZug } from '../typen.js';
import { GLASWERTE } from '../werte.js';
import type { Knackspiel } from './index.js';

export const hebel: Knackspiel<HebelAufgabe, Extract<KnackZug, { spiel: 'hebel' }>> = {
  neu: () => ({ art: 'hebel', dran: null, zuege: 0 }),
  zug(a, { seite }) {
    // Zweimal dieselbe Seite: Der Hebel rutscht ab.
    if (a.dran !== null && a.dran !== seite) { a.dran = null; return 'falsch'; }
    a.dran = seite === 'links' ? 'rechts' : 'links';
    a.zuege++;
    return 'gut';
  },
  anteil: (a) => a.zuege / GLASWERTE.zuege,
};
