/** Die beiden Stellen im Bad, an denen Menschen etwas anstellen: das Rad am Wasserhahn und der Regler der Heizung. Wo sie gerade stehen, rechnet badablauf.ts. */
import { Matrix4 } from 'three';

import { HAHN, HEIZUNG } from '@brauweg/schuhkarton-kern/jagd/badmoebel';

import { lage, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Abteil } from '../formen';
import { hahnwinkel, heizdruck, KLOPFORT, KLOPFT, reglerwinkel } from './badablauf';
import type { Maschine } from './maschinen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const WOLKEN = 4;

/** Ein rotes Rad mit fünf Speichen, wie an einem Schiff. Es sitzt links an der Armatur, und davor auf dem Sims steht man. */
export function baueWannenhahn({ k, fest }: Abteil): Maschine {
  const { griff: g } = HAHN, rad = k.gelenk('sabotage-hahn-rad'), da = lage(g.x, g.y, g.z, -R), m = new Matrix4();
  k.an(fest, () => k.bei(lage(g.x + 0.04, g.y, g.z, 0, 0, -R), () => k.drehkoerper([[0.16, 0], [0.12, 0.08], [0.12, 0.3], [0.2, 0.42]], 10, papp('#bccbd0'))));
  k.an(rad, () => {
    // Um seine Nabe gebaut, zur Figur hin ist +z.
    const n = 5, rot = papp('#d9493a', 1.5);
    k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.11, -0.1], [0.13, 0.05], [0.08, 0.1], [0, 0.1]], 10, papp('#e9bb3c', 1.2)));
    for (let i = 0; i < n; i++) { const w = (i / n) * 2 * Math.PI; k.schlauch([[Math.cos(w) * 0.08, Math.sin(w) * 0.08, 0], [Math.cos(w) * 0.33, Math.sin(w) * 0.33, 0.02], [Math.cos(w) * 0.44, Math.sin(w) * 0.44, 0.04]], (t) => 0.035 + 0.035 * t, 6, rot); }
    k.schlauch(Array.from({ length: 17 }, (_, i): [number, number, number] => { const w = (i / 16) * 2 * Math.PI; return [Math.cos(w) * 0.31, Math.sin(w) * 0.31, 0.02]; }), 0.05, 6, rot);
    k.bei(lage(0, 0, 0.106), () => k.blatt(kreis(0.05, 8), { farbe: '#d9493a' }));
  });
  return {
    bones: [rad],
    saeulen: [[rad, { x: g.x, z: g.z, weit: 0.7, oben: g.y + 0.6 }]],
    stelle(t, uhr, kaputt) {
      const bebt = kaputt ? 0.012 : 0;
      rad.matrix.copy(da).multiply(lage(bebt * Math.sin(uhr * 53), bebt * Math.sin(uhr * 61), 0)).multiply(m.makeRotationZ(-hahnwinkel(t, kaputt, uhr)));
    },
  };
}

/** Ein Drehknopf mit Zahlen von kalt bis viel zu heiß. Danach pufft es an den Rippen, bei jedem Klopfen eine Wolke. */
export function baueHeizregler({ k, fest }: Abteil): Maschine {
  const { regler: g } = HEIZUNG, knopf = k.gelenk('sabotage-heizung-knopf'), wolken = Array.from({ length: WOLKEN }, (_, i) => k.gelenk(`sabotage-heizung-dampf-${i}`)), da = lage(g.x, g.y, g.z, Math.PI), m = new Matrix4();
  k.an(fest, () => {
    // Das Ventil, auf dem er sitzt, und dahinter die Scheibe: ein Bogen von Blau nach Rot.
    k.bei(lage(g.x, g.y, g.z + 0.02, Math.PI), () => {
      k.bei(lage(0, 0, -0.5, 0, R), () => k.drehkoerper([[0.13, 0], [0.13, 0.3], [0.24, 0.36], [0.24, 0.46]], 10, papp('#c9a37a')));
      k.blatt(kreis(0.5, 20), { farbe: '#f6ecd6', muster: 'papier', linie: 1.4 }, [], -0.02);
      for (const [i, farbe] of ['#4f86c6', '#6fd6d0', '#f0c04c', '#f0884a', '#d9493a'].entries()) { const w = Math.PI * (1.12 - i * 0.24); k.blatt(([[w - 0.62, 0.34], [w - 0.62, 0.46], [w, 0.46], [w, 0.34]] as const).map(([a, r]): P2 => [Math.cos(a) * r, Math.sin(a) * r]), { farbe, linie: 0.8 }, [], 0.004); }
    });
  });
  k.an(knopf, () => {
    k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.3, 0], [0.31, 0.16], [0.26, 0.24], [0, 0.25]], 14, papp('#5a7f8c', 1.5)));
    for (let i = 0; i < 7; i++) { const w = (i / 7) * 2 * Math.PI; k.bei(lage(Math.cos(w) * 0.3, Math.sin(w) * 0.3, 0.1, 0, 0, w), () => k.quader(0.05, 0.08, 0.16, papp('#466570', 0.8))); }
    k.bei(lage(0, 0, 0.256), () => k.blatt([[-0.05, -0.12], [0.05, -0.12], [0.05, 0.08], [0, 0.24], [-0.05, 0.08]], { farbe: '#fbf7ec', linie: 1 }));
  });
  for (const [i, w] of wolken.entries()) k.an(w, () => { for (const [x, y, z, r] of [[0, 0, 0, 0.3], [0.24, -0.06, 0.08, 0.2], [-0.2, 0.1, 0.06, 0.22]] as const) k.bei(lage(x, y, z), () => k.kugel(r, 7, { farbe: i % 2 ? '#ffffff' : '#edf3f4', muster: 'papier', linie: 1 })); });
  const saeule = { x: g.x, z: g.z, weit: 0.8, oben: g.y + 0.7 };
  return {
    bones: [knopf, ...wolken],
    saeulen: [[knopf, saeule], ...wolken.map((w) => [w, { x: HEIZUNG.x0, z: HEIZUNG.z0 + 2, weit: 3.4, oben: 7 }] as const)],
    weg: (t) => (heizdruck(t) > 0 ? [] : wolken),
    stelle(t, uhr) {
      const p = heizdruck(t), bebt = 0.02 * p;
      knopf.matrix.copy(da).multiply(lage(bebt * Math.sin(uhr * 57), bebt * Math.sin(uhr * 71), 0)).multiply(m.makeRotationZ(1.5 - reglerwinkel(t)));
      // Vor dem ersten Schlag zischt es nur am Ventil, dann pufft es dort, wo es klopft.
      const nr = KLOPFT.filter((z) => z <= t).length - 1, ort = nr < 0 ? { x: g.x - 0.3, y: g.y + 0.5, z: g.z } : KLOPFORT[nr]!, u = nr < 0 ? 0 : t - KLOPFT[nr]!;
      for (const [i, w] of wolken.entries()) {
        if (p <= 0) { w.matrix.makeScale(0, 0, 0); continue; }
        const v = nr < 0 ? (uhr * 1.1 + i / WOLKEN) % 1 : Math.min(1, u * 0.9 + i * 0.06), gross = (nr < 0 ? 0.45 * p : 1) * Math.min(1, v * 6) * (1 - v ** 3) * (0.6 + 0.5 * v);
        w.matrix.copy(lage(ort.x - 0.2 - v * (0.7 + 0.2 * (i % 2)), ort.y + v * (1.1 + 0.3 * i), ort.z + 0.4 * Math.sin(i * 2.4) * v, v * 2 + i)).multiply(m.makeScale(gross, gross, gross));
      }
    },
  };
}
