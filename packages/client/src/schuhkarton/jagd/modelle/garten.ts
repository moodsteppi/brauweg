/**
 * Draußen vor der Tür: eine Wiese, in der das Gras höher steht als ein Mensch. Wer einen Ausgang schafft, landet hier und hat gewonnen.
 * Dazu, was unter den Dielen liegt: Dort sieht man die Kriechenden, sobald sich über ihnen der Boden auflöst (`freiblick.ts`).
 */
import { DURCHGAENGE, INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, lage, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, AUSSENWAND, GARTEN, GRUBE, kasten, kreis, type Abteil, type Zufall } from './formen';

/** So weit bleibt es um jeden Ausgang kurz gemäht. */
const GEMAEHT = 2.6;
const ENDEN = DURCHGAENGE.filter((d) => d.hinaus).map((d) => d.b);

export function baueGarten({ k, boden, fest }: Abteil, z: Zufall, fein: boolean): void {
  const wo = (abstand: () => number): readonly [number, number] => {
    // Rings ums Haus verteilt, je Seite nach ihrer Länge.
    const { x0, x1, z0, z1 } = INNEN, b = x1 - x0, t = z1 - z0, w = z() * 2 * (b + t), d = AUSSENWAND + abstand();
    return w < b ? [x0 + w, z0 - d] : w < 2 * b ? [x0 + w - b, z1 + d] : w < 2 * b + t ? [x0 - d, z0 + w - 2 * b] : [x1 + d, z0 + w - 2 * b - t];
  };
  const frei = (x: number, zz: number): boolean => ENDEN.every((e) => Math.hypot(x - e.x, zz - e.z) > GEMAEHT);
  k.an(boden, () => {
    const loch = alsUmriss({ x0: INNEN.x0 - 0.3, x1: INNEN.x1 + 0.3, z0: INNEN.z0 - 0.3, z1: INNEN.z1 + 0.3 });
    k.bei(amBoden(0, -0.04, 0), () => k.blatt(alsUmriss({ x0: GARTEN.x0 - 60, x1: GARTEN.x1 + 60, z0: GARTEN.z0 - 60, z1: GARTEN.z1 + 60 }), { farbe: '#9cc381', muster: 'stift', gross: 6 }, [loch]));
    const gras = ['#7fae66', '#6f9f63', '#8dbb78'];
    for (let i = 0; i < (fein ? 130 : 80); i++) {
      const [x, zz] = wo(() => 0.5 + z() ** 2 * 13);
      if (!frei(x, zz)) continue;
      // Ein Büschel aus drei Halmen, jeder ein geknicktes Blatt Papier.
      k.bei(lage(x, -0.04, zz, z() * 6.28), () => { for (let j = 0; j < 3; j++) k.bei(lage((j - 1) * 0.22, 0, (z() - 0.5) * 0.3, z() * 1.2 - 0.6, 0.12 + z() * 0.2, (j - 1) * -0.2), () => { const h = 1 + z() * 1.3; k.blatt([[-0.09, 0], [0.09, 0], [0.07, h * 0.6], [0.02, h], [-0.05, h * 0.6]], { farbe: gras[j]!, muster: 'stift' }); }); });
    }
    for (let i = 0; i < (fein ? 26 : 14); i++) {
      const [x, zz] = wo(() => 1.6 + z() * 10);
      if (!frei(x, zz)) continue;
      const h = 1.5 + z() * 1.3, farbe = [FARBE.creme, FARBE.senf, '#d98f8a', '#c2604f'][i % 4]!;
      k.bei(lage(x, 0, zz, z() * 6.28), () => {
        k.schlauch([[0, -0.05, 0], [0.06, h * 0.5, 0.03], [0, h, 0]], 0.05, 3, { farbe: FARBE.laubTief, linie: 0.9 });
        k.bei(lage(0, h, 0, 0, -1), () => {
          k.blatt(kreis(1, 14).map(([x, y], j): P2 => [x * (j % 2 ? 0.3 : 0.58), y * (j % 2 ? 0.3 : 0.58)]), { farbe, muster: 'papier', linie: 0.8 });
          k.bei(lage(0, 0, 0.01), () => k.blatt(kreis(0.19, 7), { farbe: i % 4 === 1 ? FARBE.pflaume : FARBE.senf, linie: 1 }));
        });
      });
    }
    // Von jedem Ausgang weg liegen Trittsteine, und daneben steckt eine kleine Fahne.
    for (const e of ENDEN) {
      const [dx, dz] = e.z < INNEN.z0 ? [0, -1] : e.x < INNEN.x0 ? [-1, 0] : [1, 0];
      for (let i = 0; i < 5; i++) k.bei(amBoden(e.x + dx! * (0.9 + i * 1.5) + (z() - 0.5) * 0.4, -0.01, e.z + dz! * (0.9 + i * 1.5) + (z() - 0.5) * 0.4, z() * 6), () => k.blatt(kreis(1, 9).map(([x, y]): P2 => [x * (0.5 + z() * 0.1), y * 0.44]), { farbe: '#cfc8b8', muster: 'stift', linie: 1.1 }));
      k.bei(lage(e.x + dx! * 1.6 + dz! * 1.5, 0, e.z + dz! * 1.6 + dx! * 1.5), () => {
        k.drehkoerper([[0.05, 0], [0.05, 2.1], [0, 2.12]], 5, { farbe: FARBE.creme, linie: 1 });
        k.bei(lage(0, 1.75, 0, 0.5), () => k.blatt([[0.04, -0.34], [1, 0], [0.04, 0.34]], { farbe: FARBE.laub, muster: 'stift', linie: 1.2 }));
      });
    }
  });
  k.an(fest, () => {
    // Unter den Dielen: Erde, je Gang ein heller getretener Pfad, daran Stützen und ein Rohr.
    k.bei(amBoden(0, -GRUBE - 0.06, 0), () => k.blatt(alsUmriss({ x0: INNEN.x0 - 5, x1: INNEN.x1 + 5, z0: INNEN.z0 - 5, z1: INNEN.z1 + 5 }), { farbe: '#4d3a34', muster: 'stift', gross: 3 }));
    const holz: Anstrich = { farbe: '#8d6a4b', muster: 'dielen', linie: 1.1 };
    for (const d of DURCHGAENGE.filter((g) => g.unten)) {
      const dx = d.b.x - d.a.x, dz = d.b.z - d.a.z, l = Math.hypot(dx, dz), dreh = Math.atan2(-dz, dx);
      k.bei(lage(d.a.x, -GRUBE, d.a.z, dreh), () => {
        k.bei(amBoden(l / 2, -0.03, 0), () => k.blatt(kasten(l + 1.6, 1.7), { farbe: '#8a6a55', muster: 'stift', gross: 2, linie: 1 }));
        for (let i = 0; i <= l / 4.8; i++) for (const s of [-1, 1]) k.bei(lage(i * 4.8 + 0.6, 0, s * 1.15), () => k.quader(0.24, GRUBE - 0.12, 0.24, holz));
        k.schlauch([[0, 0.5, -1], [l, 0.5, -1]], 0.1, 6, { farbe: '#8d999c', linie: 1 });
        for (let i = 0; i < l / 2; i++) k.bei(amBoden(z() * l, -0.02, (z() - 0.5) * 1.3), () => k.blatt(kreis(0.06 + z() * 0.07, 5), { farbe: '#b59a80' }));
      });
    }
  });
}
