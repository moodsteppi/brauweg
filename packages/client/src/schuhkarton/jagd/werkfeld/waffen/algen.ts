/**
 * Algenwerfer am Filter. PLATZHALTER, damit alles übersetzt und sich spielen lässt: Zu sehen sind nur die fünf Schlitze auf dem Rad und was schon zugewachsen ist. Das richtige Bild baut
 * die Sitzung für Flucht und Waffe; die Regeln stehen im Kern (spiele/waffen/algen.ts).
 */
import { schlitzort, vorhaltAlgen } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/algen';
import type { AlgenAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Teil } from '../modell';
import { oval } from '../pfad';
import { aufFeld, QUADRAT, type Waffenbau } from './gemeinsam';

const SCHLITZE = Array.from({ length: SPIEL.algen.schlitze }, (_, i) => i);
interface Teile { offen: Teil[]; zu: Teil[] }

export const algenbau: Waffenbau<AlgenAufgabe, Teile> = {
  weise: 'schuss', flug: 0.2, fenster: QUADRAT,
  richtig: (a, zeit) => { const nr = a.zu.indexOf(false); return nr < 0 ? null : vorhaltAlgen(schlitzort(a, nr, zeit)); },
  baue: (m, f) => ({
    offen: m.teile('offen', SCHLITZE, () => m.strich(oval(0, 0, f.b * 0.08), '#26323a', 7, 2)),
    zu: m.teile('zu', SCHLITZE, () => m.kugel(0, 0, 6, f.b * 0.08, { farbe: '#5fa35a' }, { ecken: 12 })),
  }),
  male({ offen, zu }, { a, zeit }, f) {
    for (const i of SCHLITZE) {
      const p = a && aufFeld(f, schlitzort(a, i, zeit));
      if (p && !a.zu[i]) offen[i]!.setze(p.x, p.y, { z: 20 }); else offen[i]!.weg();
      if (p && a.zu[i]) zu[i]!.setze(p.x, p.y, { z: 20 }); else zu[i]!.weg();
    }
  },
};
