/** Fünf Dominosteine vor dem Tellerregal im Wohnzimmer, jeder größer als der davor, und die vier Teller, die am Ende herunterkommen. Nach einer Weile steht alles wieder. */
import { Matrix4, type Bone } from 'three';

import { MASCHINEN } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, klemme, lage, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { HOLZ, kasten, kreis, type Abteil } from '../formen';
import { AUFSTEHEN, REGAL, regalruck, steinwinkel, TELLER, tellerlage, tellerUnten, zeiten, DOMINO } from './ablauf';
import type { Maschine } from './maschinen';

const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const { domino: D } = MASCHINEN, GLASUR = ['#4f86a8', FARBE.laub, FARBE.pflaume, FARBE.senf] as const;
/** Die Augen je Hälfte, oben und unten: Der Reihe nach wird es mehr. */
const AUGEN = [[1, 1], [2, 1], [3, 2], [4, 3], [6, 5]] as const;
const MUSTER: Readonly<Record<number, readonly P2[]>> = {
  1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
};

export function baueDomino({ k, boden }: Abteil): Maschine {
  const steine = D.steine.map((_, i) => k.gelenk(`sabotage-stein-${i}`)), regal = k.gelenk('sabotage-regal'), teller = TELLER.map((_, i) => k.gelenk(`sabotage-teller-${i}`)), scherben = k.gelenk('sabotage-scherben');
  D.steine.forEach((s, i) => k.an(steine[i]!, () => {
    // Die Drehachse ist die untere Kante im Norden; der Stein steht südlich davon.
    const ecke = Math.min(s.b, s.h) * 0.12, w = s.b / 2, um: P2[] = [[-w + ecke, 0], [w - ecke, 0], [w, ecke], [w, s.h - ecke], [w - ecke, s.h], [-w + ecke, s.h], [-w, s.h - ecke], [-w, ecke]];
    const elfenbein = papp('#fbf3df', 1.7), rand = papp('#5a3f3a', 1.3);
    k.bei(lage(0, 0, s.t), () => k.platte(um, s.t, elfenbein, papp('#5a3f3a', 1.7), rand));
    // Augen und Strich vorn, wo man anschiebt, und hinten nur ein Rahmen.
    k.bei(lage(0, 0, s.t + 0.006), () => {
      k.blatt(kasten(s.b * 0.78, s.h * 0.018).map(([a, b]): P2 => [a, b + s.h / 2]), { farbe: FARBE.tinte });
      for (const [halb, zahl] of AUGEN[i]!.entries()) for (const [a, b] of MUSTER[zahl]!) k.bei(lage(a * s.b * 0.25, s.h * (halb ? 0.26 : 0.75) + b * s.b * 0.25, 0), () => k.blatt(kreis(s.b * 0.095, 10), { farbe: FARBE.tinte }));
    });
    k.bei(lage(0, 0, -0.004, Math.PI), () => k.zug([[-w * 0.7, s.h * 0.1], [w * 0.7, s.h * 0.1], [w * 0.7, s.h * 0.9], [-w * 0.7, s.h * 0.9]], FARBE.senf, 1.6, 0.004, true));
  }));
  k.an(regal, () => { for (const y of [3.9, 6]) k.bei(lage(0, y, 0), () => k.quader(REGAL.b, 0.2, 0.5, { ...HOLZ, linie: 1.3 })); for (const y of [3.9, 6]) for (const s of [-1, 1]) k.linie([s * 0.88, y, 0.2], [s * 0.88, y - 0.5, -0.2], 2.4); });
  teller.forEach((b, i) => k.an(b, () => { const p = papp(FARBE.creme); k.platte(kreis(REGAL.r, 16), 0.08, p, p, p); k.blatt(kreis(0.39, 14), { farbe: GLASUR[i]!, linie: 1.1 }, [], 0.008); k.blatt(kreis(0.21, 12), { farbe: FARBE.creme, linie: 1 }, [], 0.016); }));
  k.an(scherben, () => TELLER.forEach((_, i) => {
    const l = tellerlage(i, tellerUnten(i));
    for (let j = 0; j < 5; j++) {
      const w = j * 1.31 + i * 0.7, r = 0.16 + 0.34 * ((j * 0.618) % 1);
      k.bei(amBoden(l.x + Math.cos(w) * r, 0.05 + 0.008 * j, l.z + Math.sin(w) * r, w * 2.2), () => { const a = papp(j % 2 ? GLASUR[i]! : FARBE.creme, 1.1); k.platte([[-0.2, -0.13], [0.21, -0.09], [0.05, 0.2]], 0.045, a, a, a); });
    }
  }));
  // Eine Kreidelinie, damit man sieht, wohin es geht.
  k.an(boden, () => k.bei(amBoden(D.x, 0.03, 26.4), () => { for (const s of [-1, 1]) k.zug(Array.from({ length: 8 }, (_, i): P2 => [s * (0.42 + 0.075 * i), -3.4 + i * 0.86]), '#fffdf4', 2.4); }));

  const gross = new Matrix4(), hinten = D.brett.z - 0.25, { trifft } = zeiten(DOMINO);
  return {
    bones: [...steine, regal, ...teller, scherben],
    saeulen: [...D.steine.map((s, i): [Bone, { x: number; z: number; weit: number; oben: number }] => [steine[i]!, { x: D.x, z: s.z - s.h * 0.2, weit: s.h * 0.6 + 0.8, oben: s.h + 0.2 }]), [regal, { x: REGAL.x, z: hinten, weit: 1.4, oben: 6.6 }], ...teller.map((b): [Bone, { x: number; z: number; weit: number; oben: number }] => [b, { x: 20.4, z: 24.6, weit: 2.9, oben: 7.6 }]), [scherben, { x: 21, z: 24.7, weit: 2, oben: 0.4 }]],
    weg: (t) => [...teller.filter((_, i) => !tellerlage(i, t).da), ...(t < tellerUnten(0) || t > AUFSTEHEN + 0.1 ? [scherben] : [])],
    flach: (t) => [regal, ...(t > trifft ? [] : teller)],
    stelle(t, _uhr, _kaputt, hoch) {
      const w = steinwinkel(t), ruck = regalruck(t), schief = klemme((t - trifft) / 0.12) * (1 - klemme((t - AUFSTEHEN) / 0.6));
      steine.forEach((b, i) => b.matrix.copy(lage(D.x, 0, D.steine[i]!.z, 0, -w[i]!)));
      regal.matrix.makeScale(1, hoch, 1).multiply(lage(REGAL.x, -ruck, hinten, 0, -0.1 * schief, -0.05 * schief));
      teller.forEach((b, i) => { const l = tellerlage(i, t); if (l.da) b.matrix.makeScale(1, t > trifft ? 1 : hoch, 1).multiply(lage(l.x, l.y, l.z, 0, l.neigung, l.rolle)).multiply(gross.makeScale(l.gross, l.gross, l.gross)); });
    },
  };
}
