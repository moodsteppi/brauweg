/** Jemand hat den Fernseher angemacht. Hier gibt es nichts zu knobeln: einmal auf den Ausknopf, und es ist still. */
import type { FernseherAufgabe, SpielZug } from '../typen.js';
import type { Spiel } from './index.js';

export const fernseher: Spiel<FernseherAufgabe, Extract<SpielZug, { spiel: 'fernseher' }>> = {
  neu: () => ({ art: 'fernseher', an: true }),
  zug(a) {
    if (!a.an) return 'nichts';
    a.an = false;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => !a.an,
};
