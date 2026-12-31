/** Schlichtes Zielbild für die drei Waffen aus dem Wildgarten, bis jede ihren eigenen Aufbau hat: eine Platte und ein Ring dort, wohin man schießen muss. Damit lassen sie sich schon spielen. */
import type { Waffenaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../../farben';
import type { Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { aufFeld, QUADRAT, type Feldort, type Waffenbau } from './gemeinsam';

export const schlicht = <A extends Waffenaufgabe>(richtig: (a: A, zeit: number) => Feldort | null): Waffenbau<A, { ring: Teil }> => ({
  weise: 'schuss', flug: 0.3, fenster: QUADRAT, richtig,
  baue(m, f) {
    m.stueck(() => m.pappe(eckig(f.x - 20, f.y - 16, f.b + 40, f.h + 40, 10), { farbe: '#7f9a62', muster: 'kueche' }, { z: 1, dick: 3 }));
    return { ring: m.teil('ring', () => { m.strich(oval(0, 0, 34), FARBE.tinte, 9, 0); m.strich(oval(0, 0, 34), { farbe: '#fff6cf', licht: [0.5, 0.5] }, 5, 1); }) };
  },
  male({ ring }, { a, zeit }, f) {
    const p = a && richtig(a, zeit);
    if (!p) { ring.weg(); return; }
    const o = aufFeld(f, p);
    ring.setze(o.x, o.y, { z: 20 });
  },
});
