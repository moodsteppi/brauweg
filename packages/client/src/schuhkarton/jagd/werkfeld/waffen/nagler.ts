/** Plasma-Nagler über der Bodenluke, von oben: Der Deckel liegt lose auf dem Loch und dreht sich hin und her. An der Ecke, die dran ist, leuchtet ein Ring. */
import { deckelwinkel, eckenort } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/nagler';
import type { NaglerAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../../farben';
import type { Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { pocht } from '../regung';
import { aufFeld, prallt, QUADRAT, strahle, unterwegs, zeige, type Waffenbau } from './gemeinsam';

const ECKEN = [0, 1, 2, 3] as const, GRAD = 180 / Math.PI;
const halb = SPIEL.nagler.ecke + 0.1;
interface Teile { deckel: Teil; naegel: Teil[]; ring: Teil; fliegt: Teil; faellt: Teil; spur: Teil }

export const naglerbau: Waffenbau<NaglerAufgabe, Teile> = {
  weise: 'schuss', flug: 0.13, fenster: QUADRAT,
  richtig: (a, zeit) => (a.drin < a.reihe.length ? eckenort(a, a.reihe[a.drin]!, zeit) : null),
  baue(m, f) {
    const cx = f.x + f.b / 2, cy = f.y + f.h / 2, s = f.b, h = halb * s;
    m.stueck(() => {
      // Ein Stück Dielenboden mit dem Loch; die Leiter darin sagt, dass es hinabgeht.
      m.pappe(eckig(f.x - 34, f.y - 16, f.b + 68, f.h + 40, 8), { farbe: FARBE.papier, muster: 'dielen' }, { z: 1, dick: 3 });
      m.pappe(eckig(cx - h * 0.98, cy - h * 0.98, h * 1.96, h * 1.96, 6), '#7a5230', { z: 3, dick: 3 });
      m.blatt(eckig(cx - h * 0.86, cy - h * 0.86, h * 1.72, h * 1.72), '#241d20', 3.6, 1.4);
      for (const x of [-0.24, 0.24]) m.strich(`M${cx + x * s} ${cy - h * 0.8}V${cy + h * 0.8}`, '#8d6a45', 9, 4);
      for (let i = 0; i < 6; i++) m.strich(`M${cx - 0.24 * s} ${cy + (i - 2.5) * 0.12 * s}H${cx + 0.24 * s}`, '#a9835a', 7, 4.2);
    });
    const nagel = (): void => { m.rund(0, 0, 0, [[0, 0], [12, 0], [12, 4], [8, 8], [0, 9]], { farbe: '#ffb03a', licht: [0.5, 0.8] }, { ecken: 12 }); m.schein(0, 0, 10, 26, 26, '#ff8f3a', 0.7); };
    return {
      deckel: m.teil('deckel', () => {
        m.schatten(10, 14, 0, h * 1.08, h * 1.08, 0.5, 'kasten');
        for (let i = 0; i < 5; i++) m.pappe(eckig(-h + (i * 2 * h) / 5 + 1, -h, (2 * h) / 5 - 2, 2 * h, 4), { farbe: i % 2 ? '#c2604f' : '#cf7260', muster: 'dielen' }, { z: 14, dick: 10 });
        for (const y of [-0.52, 0.52]) m.pappe(eckig(-h * 0.94, y * h - 15, h * 1.88, 30, 5), { farbe: FARBE.senf, muster: 'dielen' }, { z: 21, dick: 7 });
        // Ecken aus Blech, in die der Nagel soll.
        for (const x of [-1, 1]) for (const y of [-1, 1]) { const ex = x * SPIEL.nagler.ecke * s, ey = y * SPIEL.nagler.ecke * s; m.pappe(eckig(ex - 23, ey - 23, 46, 46, 9), '#b7c5ca', { z: 25, dick: 5 }); m.blatt(oval(ex, ey, 7), '#3d3843', 25.6); }
      }),
      naegel: m.teile('nagel', ECKEN, nagel), fliegt: m.teil('fliegt', nagel), faellt: m.teil('faellt', nagel),
      ring: m.teil('ring', () => { m.strich(oval(0, 0, 32), FARBE.tinte, 12, 0); m.strich(oval(0, 0, 32), { farbe: '#ffd76a', licht: [0.5, 0.5] }, 7, 1); }),
      spur: m.teil('spur', () => m.schlauch('M0 0V-10', 5, { farbe: '#ff8f3a', licht: [0.9, 1], linie: 0 }, { ecken: 6 })),
    };
  },
  male({ deckel, naegel, ring, fliegt, faellt, spur }, { a, zeit, t, schuss, muendung, fertig, sanft }, f) {
    const cx = f.x + f.b / 2, cy = f.y + f.h / 2;
    if (!a) { deckel.setze(cx, cy, { z: 8 }); for (const e of [...naegel, ring, fliegt, faellt, spur]) e.weg(); return; }
    const w = deckelwinkel(a, zeit) * GRAD, luft = 8 * (1 - a.drin / 4);
    deckel.setze(cx, cy, { z: luft, dreh: w });
    const inDerLuft = schuss !== null && schuss.k < 1;
    for (const nr of ECKEN) {
      const platz = a.reihe.indexOf(nr), o = aufFeld(f, eckenort(a, nr, zeit));
      if (platz < a.drin && !(inDerLuft && schuss.trifft && platz === schuss.nr)) naegel[nr]!.setze(o.x, o.y, { z: 25 + luft }); else naegel[nr]!.weg();
    }
    const dran = a.reihe[a.drin];
    if (dran === undefined || fertig) ring.weg(); else { const o = aufFeld(f, eckenort(a, dran, zeit)); ring.setze(o.x, o.y, { z: 30 + luft, s: sanft ? 1 : pocht(t, 0.1) }); }
    if (inDerLuft) {
      const auf = { ...aufFeld(f, schuss.trifft ? eckenort(a, a.reihe[schuss.nr]!, zeit) : schuss.ziel), z: 34 }, p = unterwegs(muendung, auf, schuss.k), hinten = unterwegs(muendung, auf, Math.max(0, schuss.k - 0.35)), r = zeige(muendung, auf);
      fliegt.setze(p.x, p.y, { z: p.z, dreh: r.dreh });
      strahle(spur, hinten, p, 1.2);
    } else { fliegt.weg(); spur.weg(); }
    if (schuss && !schuss.trifft) prallt(faellt, aufFeld(f, schuss.ziel), schuss.seit - naglerbau.flug, sanft, 36); else faellt.weg();
  },
};
