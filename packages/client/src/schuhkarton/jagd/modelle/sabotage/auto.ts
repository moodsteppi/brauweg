/** Das Aufziehauto im Schlafzimmer, die Rampe aus Lineal und Radiergummis und der Kippschalter an der Wand, in den es fliegt. */
import { Matrix4, type Bone } from 'three';

import { MASCHINEN } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, lage, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Abteil } from '../formen';
import { RAUM } from '../zimmer';
import { autoLage, schalterlage } from './ablauf';
import type { Maschine } from './maschinen';

const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const R = Math.PI / 2, { auto: A } = MASCHINEN, ROT = '#d8503a', RAD = 0.24;
/** Von der Seite, die Nase nach rechts: Haube, Kabine, Heck. */
const SEITE: readonly P2[] = [[-0.84, 0.22], [0.84, 0.22], [0.86, 0.5], [0.5, 0.6], [0.24, 0.98], [-0.42, 1], [-0.62, 0.64], [-0.86, 0.6]];
const FENSTER: readonly P2[] = [[-0.5, 0.62], [0.36, 0.62], [0.17, 0.9], [-0.38, 0.92]];

export function baueAuto({ k, fest, boden, oben }: Abteil): Maschine {
  const karosse = k.gelenk('sabotage-auto'), schluessel = k.gelenk('sabotage-schluessel'), raeder = [k.gelenk('sabotage-rad-vorn'), k.gelenk('sabotage-rad-hinten')] as const, hebel = k.gelenk('sabotage-hebel');
  k.an(karosse, () => {
    // Gebaut mit der Nase nach −z, wohin es fährt.
    k.bei(lage(0.4, 0, 0, R), () => k.platte(SEITE, 0.8, papp(ROT, 1.7), papp(ROT, 1.7), papp('#e8745c', 1.4)));
    for (const s of [-1, 1] as const) k.bei(lage(s * 0.41, 0, 0, s * R), () => {
      k.blatt((s > 0 ? FENSTER : [...FENSTER].reverse()).map(([a, b]): P2 => [s * a, b]), { farbe: '#bfe0e6', linie: 1.3 }, [], 0.004);
      k.blatt(kasten(1.3, 0.09).map(([a, b]): P2 => [a, b + 0.42]), { farbe: FARBE.creme, linie: 0.9 }, [], 0.004);
      k.blatt(kreis(0.17, 12).map(([a, b]): P2 => [a + s * 0.1, b + 0.42]), { farbe: FARBE.creme, linie: 1.1 }, [], 0.01);
      // Die Startnummer.
      k.zug([[s * 0.1 - 0.05, 0.48], [s * 0.1 + 0.05, 0.48], [s * 0.1 - 0.01, 0.34]], FARBE.tinte, 1.8, 0.016);
    });
    // Vorn zwei Augen als Scheinwerfer und die Stoßstange, hinten die Schlüsselplatte.
    for (const s of [-1, 1]) k.bei(lage(s * 0.24, 0.46, -0.87), () => { k.kugel(0.12, 8, { farbe: '#fff3b8', linie: 1.2, licht: [0.5, 0.9] }); k.bei(lage(0, 0.02, -0.11), () => k.kugel(0.045, 6, { farbe: FARBE.tinte, linie: 0 })); });
    k.bei(lage(0, 0.18, -0.9), () => k.quader(1, 0.12, 0.12, papp('#c3cfd2', 1.2)));
    k.bei(lage(0, 0.44, 0.86), () => k.quader(0.34, 0.34, 0.06, papp('#c3cfd2', 1.2)));
    k.bei(lage(0, 0.99, 0.1), () => k.quader(0.18, 0.02, 0.6, { farbe: FARBE.creme, linie: 0.9 }));
  });
  k.an(schluessel, () => {
    const gold = papp(FARBE.senf, 1.4);
    k.schlauch([[0, 0, 0], [0, 0, 0.13]], 0.05, 6, gold);
    k.bei(lage(0, 0, 0.15), () => { for (const s of [-1, 1]) k.bei(lage(s * 0.19, 0, 0.03), () => k.platte(kreis(0.18, 12), 0.07, gold, gold, gold, [kreis(0.08, 8)])); });
  });
  for (const r of raeder) k.an(r, () => {
    k.bei(lage(0, 0, 0, 0, 0, R), () => k.drehkoerper([[0.05, -0.38], [0.05, 0.38]], 6, papp('#5b5560', 0.8)));
    for (const s of [-1, 1]) k.bei(lage(s * 0.42, 0, 0, s * R), () => {
      k.platte(kreis(RAD, 12), 0.14, papp('#3d3843', 1.3), papp('#3d3843'), papp('#4c4653', 1));
      k.blatt(kreis(RAD * 0.55, 10), { farbe: FARBE.creme, linie: 1.1 }, [], 0.004);
      // Ein Punkt außer der Mitte: Daran sieht man, dass es sich dreht.
      k.blatt(kreis(0.045, 6).map(([a, b]): P2 => [a + RAD * 0.33, b]), { farbe: ROT }, [], 0.01);
    });
  });

  // Die Rampe: ein Lineal, vorn auf dem Boden, hinten auf zwei Radiergummis.
  const { von, bis, hoch, b } = A.rampe, lang = Math.hypot(von - bis, hoch), steil = Math.atan2(hoch, von - bis);
  k.an(fest, () => {
    k.bei(lage(A.x, 0, bis + 0.28, 0.08), () => k.quader(b * 0.9, 0.34, 0.5, papp('#e99ab0', 1.3)));
    k.bei(lage(A.x - 0.04, 0.34, bis + 0.24, -0.14), () => k.quader(b * 0.82, 0.24, 0.42, papp('#7fb4d6', 1.3)));
  });
  k.an(boden, () => {
    k.bei(lage(A.x, 0.03, von, 0, steil - R), () => {
      const holz = papp('#e8bf6a', 1.5);
      k.bei(lage(0, 0, 0, 0), () => k.platte([[-b / 2, 0], [b / 2, 0], [b / 2, lang], [-b / 2, lang]], 0.07, holz, holz, holz));
      for (let i = 1; i < 14; i++) k.zug([[-b / 2 + 0.02, (i * lang) / 14], [-b / 2 + (i % 5 === 0 ? 0.34 : 0.2), (i * lang) / 14]], FARBE.tinte, i % 5 === 0 ? 1.6 : 1.1, 0.008);
      // Pfeile wie auf einer Rennstrecke.
      for (const y of [0.5, 1.05]) k.blatt([[-0.02, y], [0.14, y + 0.2], [0.3, y], [0.3, y + 0.14], [0.14, y + 0.34], [-0.02, y + 0.14]], { farbe: ROT, linie: 0.9 }, [], 0.012);
    });
    // Und die Startlinie davor.
    k.bei(amBoden(A.x, 0.03, A.z - 1.25), () => { for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) k.blatt(kasten(0.15, 0.15).map(([x, y]): P2 => [x + (i - 3.5) * 0.15, y + (j - 0.5) * 0.15]), { farbe: (i + j) % 2 ? FARBE.tinte : FARBE.weiss }); });
  });

  // Die Wippe des großen Schalters; die Platte dahinter ist fest.
  const wand = RAUM.schlafzimmer.z0 + 0.24;
  k.an(oben, () => k.bei(lage(A.schalter.x, A.schalter.y, wand - 0.16), () => {
    k.brett(1.2, 1.3, 0.16, papp(FARBE.creme, 1.6));
    k.bei(lage(0, 0.26, 0.16), () => k.brett(0.52, 0.8, 0.06, papp('#e9dcc0', 1.3)));
    for (const [x, y] of [[-0.44, 1.14], [0.44, 0.16]] as const) k.bei(lage(x, y, 0.165), () => { k.blatt(kreis(0.07, 8), { farbe: '#c3cfd2', linie: 1 }); k.zug([[-0.05, -0.03], [0.05, 0.03]], FARBE.tinte, 1.4); });
  }));
  k.an(hebel, () => { k.quader(0.36, 0.62, 0.14, papp(FARBE.senf, 1.4)); k.bei(lage(0, 0.46, 0.075), () => k.blatt(kasten(0.2, 0.05), { farbe: FARBE.tinte })); });

  const dach = new Matrix4().makeTranslation(0, -0.5, 0), m = new Matrix4();
  return {
    bones: [karosse, schluessel, ...raeder, hebel],
    saeulen: [[karosse, { x: A.x, z: 6.4, weit: 6.6, oben: 3.4 }], [schluessel, { x: A.x, z: 6.4, weit: 6.8, oben: 3.4 }], ...raeder.map((r): [Bone, { x: number; z: number; weit: number; oben: number }] => [r, { x: A.x, z: 6.4, weit: 6.6, oben: 3.4 }]), [hebel, { x: A.schalter.x, z: 0.4, weit: 0.8, oben: 3 }]],
    flach: () => [hebel],
    stelle(t, _uhr, kaputt, hoch) {
      const l = autoLage(t);
      // Es dreht sich um seine Mitte, nicht um die Räder; gestaucht wird es längs.
      karosse.matrix.copy(lage(l.x, l.y + 0.5, l.z, l.gier, l.neigung, l.rolle)).multiply(m.makeScale(1 + 0.1 * l.stauch, 1 + 0.14 * l.stauch, 1 - 0.3 * l.stauch)).multiply(dach);
      schluessel.matrix.copy(karosse.matrix).multiply(lage(0, 0.6, 0.9, 0, 0, l.schluessel));
      raeder.forEach((r, i) => r.matrix.copy(karosse.matrix).multiply(lage(0, RAD, i ? 0.52 : -0.52, 0, -l.rad)));
      const um = t > 0 && schalterlage(t) > 0 ? (kaputt ? schalterlage(t) : 0) : kaputt ? 1 : 0;
      // Aufgehängt an seiner Achse in der Mitte der Platte.
      hebel.matrix.makeScale(1, hoch, 1).multiply(lage(A.schalter.x, A.schalter.y + 0.66, wand + 0.06, 0, 0.42 - 0.95 * um, um > 0 ? 0.16 * um : 0)).multiply(m.makeTranslation(0, -0.31, 0.05));
    },
  };
}
