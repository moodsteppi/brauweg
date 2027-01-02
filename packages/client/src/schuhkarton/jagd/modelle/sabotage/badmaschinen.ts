/** Die beiden Räder, an denen Menschen etwas anstellen: das am Wasserhahn und das am Heizkessel, samt allem, was sich an ihm rührt. Wo es gerade steht, rechnet badablauf.ts. */
import { Matrix4 } from 'three';

import { HAHN, HEIZUNG, KESSEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';

import { FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { heizkoerpergelenk } from '../badmoebel';
import { kreis, type Abteil, type Haus } from '../formen';
import { kesselgelenk } from '../heizraum';
import { dampfstrahl, hahnwinkel, heizkoerperbeben, kesselbeben, kesseldruck, KESSELTEILE, klopfort, letzterSchlag, PLATZT, ROT, steigrohrbeben, ventildeckel, ventilwinkel } from './badablauf';
import type { Maschine } from './maschinen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
/** Im Strahl aus dem Überdruckventil und an jedem der beiden Flansche. */
const STRAHL = 7, PUFF = 2;

/** Ein rotes Rad mit fünf Speichen, wie an einem Schiff. Wer daran dreht, steht davor, also auf der Seite von +z. */
function speichenrad(k: Bastler): void {
  // Um seine Nabe gebaut.
  const n = 5, rot = papp('#d9493a', 1.5);
  k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.11, -0.1], [0.13, 0.05], [0.08, 0.1], [0, 0.1]], 10, papp('#e9bb3c', 1.2)));
  for (let i = 0; i < n; i++) { const w = (i / n) * 2 * Math.PI; k.schlauch([[Math.cos(w) * 0.08, Math.sin(w) * 0.08, 0], [Math.cos(w) * 0.33, Math.sin(w) * 0.33, 0.02], [Math.cos(w) * 0.44, Math.sin(w) * 0.44, 0.04]], (t) => 0.035 + 0.035 * t, 6, rot); }
  k.schlauch(Array.from({ length: 17 }, (_, i): [number, number, number] => { const w = (i / 16) * 2 * Math.PI; return [Math.cos(w) * 0.31, Math.sin(w) * 0.31, 0.02]; }), 0.05, 6, rot);
  k.bei(lage(0, 0, 0.106), () => k.blatt(kreis(0.05, 8), { farbe: '#d9493a' }));
}
/** Es sitzt links an der Armatur, und davor auf dem Sims steht man. */
export function baueWannenhahn({ k, fest }: Abteil): Maschine {
  const { griff: g } = HAHN, rad = k.gelenk('sabotage-hahn-rad'), da = lage(g.x, g.y, g.z, -R), m = new Matrix4();
  k.an(fest, () => k.bei(lage(g.x + 0.04, g.y, g.z, 0, 0, -R), () => k.drehkoerper([[0.16, 0], [0.12, 0.08], [0.12, 0.3], [0.2, 0.42]], 10, papp('#bccbd0'))));
  k.an(rad, () => speichenrad(k));
  return {
    bones: [rad],
    saeulen: [[rad, { x: g.x, z: g.z, weit: 0.7, oben: g.y + 0.6 }]],
    stelle(t, uhr, kaputt) {
      const bebt = kaputt ? 0.012 : 0;
      rad.matrix.copy(da).multiply(lage(bebt * Math.sin(uhr * 53), bebt * Math.sin(uhr * 61), 0)).multiply(m.makeRotationZ(-hahnwinkel(t, kaputt, uhr)));
    },
  };
}

const BLECH = papp('#8fa3a8'), MESSING = papp('#e0a93a', 1.4);
/** Der Druckmesser: Sein Bogen läuft von links unten oben herum nach rechts unten. */
const BOGEN = { von: Math.PI * 1.2, weit: Math.PI * 1.4 } as const, aufBogen = (d: number): number => BOGEN.von - BOGEN.weit * d;
function zifferblatt(k: Bastler, r: number): void {
  k.bei(lage(0, 0, -0.09, 0, R), () => k.drehkoerper([[r + 0.02, 0], [r + 0.07, 0.04], [r + 0.07, 0.12], [r + 0.01, 0.15]], 20, MESSING));
  k.blatt(kreis(r + 0.02, 24), { farbe: '#fbf4e0', muster: 'papier', linie: 1.2 }, [], 0);
  const ring = (a: number, b: number, farbe: string): void => {
    const n = Math.max(2, Math.round((b - a) * 12)), w = Array.from({ length: n + 1 }, (_, i) => aufBogen(a + ((b - a) * i) / n));
    k.blatt([...w.map((v): P2 => [Math.cos(v) * r * 0.68, Math.sin(v) * r * 0.68]), ...w.reverse().map((v): P2 => [Math.cos(v) * r * 0.92, Math.sin(v) * r * 0.92])], { farbe, linie: 0.8 }, [], 0.012);
  };
  ring(0, 0.48, '#7dbd63'); ring(0.48, ROT, '#f0c04c'); ring(ROT, 1, '#d9493a');
}
/** Eine Wolke aus drei Ballen. */
const wolke = (k: Bastler, i: number): void => { for (const [x, y, z, r] of [[0, 0, 0, 0.3], [0.24, -0.06, 0.08, 0.2], [-0.2, 0.1, 0.06, 0.22]] as const) k.bei(lage(x, y, z), () => k.kugel(r, 7, { farbe: i % 2 ? '#ffffff' : '#edf3f4', muster: 'papier', linie: 1 })); };

/** Alles, was sich am Heizkessel rührt: Rad, Druckmesser, Überdruckventil, Dampf und die beiden Steigrohre neben der Tür. Der Kessel selbst (heizraum.ts) bebt mit, und im Bad ruckt der Heizkörper. */
export function baueKesselventil({ k, fest }: Abteil, h: Haus): Maschine {
  const leib = kesselgelenk(k), rippen = heizkoerpergelenk(h.badezimmer.k);
  const { rad: g } = KESSEL, { uhr: u, ventil: v, flansche, rohre } = KESSELTEILE, g0 = (n: string) => k.gelenk(`sabotage-heizung-${n}`);
  const rad = g0('rad'), messer = g0('uhr'), zeiger = g0('zeiger'), hals = g0('ventil'), deckel = g0('deckel'), steig = rohre.map((_, i) => g0(`rohr-${i}`));
  const strahl = Array.from({ length: STRAHL }, (_, i) => g0(`dampf-${i}`)), puffs = flansche.flatMap((_, f) => Array.from({ length: PUFF }, (__, i) => g0(`flansch-${f}-${i}`)));
  k.an(rad, () => { k.bei(lage(0, 0, -0.16, 0, R), () => k.drehkoerper([[0.15, -0.12], [0.1, -0.04], [0.07, 0.1]], 10, BLECH)); speichenrad(k); });
  k.an(messer, () => {
    zifferblatt(k, u.r);
    // Auf einem Rohrstück über dem Rad; es steckt im Kessel.
    k.schlauch([[0, -u.r - 0.02, -0.04], [0, -u.r - 0.14, -0.06], [0, -u.r - 0.22, -0.3]], 0.05, 7, BLECH);
  });
  k.an(zeiger, () => { k.platte([[-0.022, -0.07], [0.022, -0.07], [0.012, u.r * 0.84], [0, u.r * 0.9], [-0.012, u.r * 0.84]], 0.012, { farbe: FARBE.tinte, linie: 0.6 }, { farbe: FARBE.tinte }, { farbe: FARBE.tinte, linie: 0 }); k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.045, 0], [0.04, 0.03], [0, 0.035]], 10, MESSING)); });
  k.an(hals, () => {
    k.drehkoerper([[0.3, -0.12], [0.3, 0.04], [0.17, 0.1], [0.15, 0.3], [0.2, 0.34], [0.2, 0.4], [0.13, 0.4]], 14, MESSING);
    for (let i = 0; i < 6; i++) { const w = (i / 6) * 2 * Math.PI; k.bei(lage(Math.cos(w) * 0.245, 0.05, Math.sin(w) * 0.245), () => k.drehkoerper([[0.03, 0], [0.03, 0.035], [0, 0.04]], 6, BLECH)); }
  });
  // Um seine linke Kante gebaut: Daran kippt er hoch.
  k.an(deckel, () => k.bei(lage(0.2, 0, 0), () => { k.drehkoerper([[0, 0], [0.22, 0], [0.22, 0.05], [0.14, 0.13], [0, 0.15]], 14, papp('#d9493a', 1.5)); k.bei(lage(0, 0.15, 0), () => k.kugel(0.055, 8, MESSING)); }));
  for (const [i, b] of steig.entries()) k.an(b, () => { k.schlauch([[0, 0, 0], [0, 3.3, 0], [0, 3.55, -0.06], [0, 3.62, -0.24]], 0.1, 8, papp(i ? '#6f94ad' : '#c9654a', 1.5)); for (const y of [0.75, 2.35]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.1, -0.08], [0.15, -0.07], [0.15, 0.07], [0.1, 0.08]], 10, BLECH)); });
  k.an(fest, () => {
    // Die Schellen halten die Rohre an der Wand, sind aber ein wenig zu weit: Darum klopft es.
    for (const { x, z } of rohre) for (const y of [1.5, 3]) k.bei(lage(x, y, z), () => { k.schlauch([[-0.17, 0, -0.21], [-0.17, 0, 0.04], [0, 0, 0.17], [0.17, 0, 0.04], [0.17, 0, -0.21]], 0.03, 5, papp('#5f6b70', 1)); });
    for (const f of flansche) k.bei(lage(f.x, f.y, f.z, 0, 0, 0.75), () => { k.drehkoerper([[0.1, -0.16], [0.1, 0], [0.19, 0], [0.19, 0.07], [0.1, 0.07], [0.1, 0.16], [0, 0.17]], 10, BLECH); });
  });
  for (const [i, w] of [...strahl, ...puffs].entries()) k.an(w, () => wolke(k, i));

  const m = new Matrix4(), bebt = new Matrix4(), halter = lage(g.x, g.y, g.z, -R), blatt = lage(u.x, u.y, u.z, -R, -0.12), sitz = lage(v.x, v.y, v.z), kante = lage(-0.2, 0.4, 0);
  const saeule = { x: KESSEL.x0, z: (KESSEL.z0 + KESSEL.z1) / 2, weit: 2.6, oben: 3.2 }, wolkig = { ...saeule, weit: 3.4, oben: 6.5 };
  /** Seit wann der Druck wieder stimmt: So lange fällt der Zeiger zurück. */
  let gut = -9, dampft = false;
  return {
    bones: [leib, rippen, rad, messer, zeiger, hals, deckel, ...steig, ...strahl, ...puffs],
    saeulen: [[rippen, { x: (HEIZUNG.x0 + HEIZUNG.x1) / 2, z: 53, weit: 4, oben: HEIZUNG.hoch + 0.4 }], ...[leib, rad, messer, zeiger, hals, deckel].map((b) => [b, saeule] as const), ...steig.map((b, i) => [b, { ...rohre[i]!, weit: 0.5, oben: 3.9 }] as const), ...[...strahl, ...puffs].map((b) => [b, wolkig] as const)],
    weg: () => (dampft ? [] : [...strahl, ...puffs]),
    stelle(t, uhr, kaputt) {
      // Wer vorher loslässt, hat nichts verstellt: Dann fällt der Zeiger von dort zurück, wo er war, und nicht vom Anschlag.
      if (kaputt || t >= PLATZT) gut = uhr;
      const d = kesseldruck(t, kaputt, uhr - gut), b = kesselbeben(t, uhr, kaputt), dampf = dampfstrahl(t, kaputt), schlag = kaputt || t > 0 ? letzterSchlag(t) : null;
      dampft = dampf > 0.01;
      // Der Kessel rollt um seine Mitte, und alles, was auf ihm sitzt, mit.
      const mx = (KESSEL.x0 + KESSEL.x1) / 2, my = KESSEL.hoch / 2;
      bebt.copy(lage(mx + b.x, my + b.y, b.z, 0, 0, b.rollt)).multiply(lage(-mx, -my, 0));
      leib.matrix.copy(bebt);
      rippen.matrix.copy(lage(kaputt || t > 0 ? heizkoerperbeben(t, uhr) : 0, 0, 0));
      rad.matrix.copy(bebt).multiply(halter).multiply(m.makeRotationZ(-(kaputt && t <= 0 ? 5 : ventilwinkel(t))));
      messer.matrix.copy(bebt).multiply(blatt);
      // Im Roten zittert er, sonst atmet er nur.
      const zittert = d > ROT ? 0.02 * Math.sin(uhr * 43) + 0.012 * Math.sin(uhr * 71) : 0.006 * Math.sin(uhr * 2.3);
      zeiger.matrix.copy(messer.matrix).multiply(lage(0, 0, 0.03, 0, 0, aufBogen(Math.min(1, d + zittert)) - R));
      hals.matrix.copy(bebt).multiply(sitz);
      const l = ventildeckel(t, uhr, kaputt), zu = !kaputt && t <= 0;
      deckel.matrix.copy(hals.matrix).multiply(kante).multiply(lage(0, zu ? 0 : l.hoch, 0, 0, 0, zu ? 0 : l.kippt));
      for (const [i, s] of steig.entries()) { const r = kaputt || t > 0 ? steigrohrbeben(t, i as 0 | 1) : 0, { x, z } = rohre[i]!; s.matrix.copy(lage(x + 0.055 * r * Math.sin(uhr * 64), 0, z + 0.035 * r * Math.abs(Math.sin(uhr * 52)), 0, 0, 0.012 * r * Math.sin(uhr * 58))); }
      for (const [i, w] of strahl.entries()) {
        // Senkrecht hinauf, oben geht er auf wie ein Pilz.
        const a = (uhr * 1.5 + i / STRAHL) % 1, gross = dampf * Math.min(1, a * 9) * (0.45 + 1.5 * a) * (1 - a ** 4);
        w.matrix.copy(hals.matrix).multiply(lage(Math.sin(i * 2.4) * a * a * 0.75, 0.5 + a * (1.1 + 1.5 * dampf), Math.cos(i * 2.4) * a * a * 0.75, a * 2 + i)).multiply(m.makeScale(gross, gross, gross));
      }
      for (const [i, w] of puffs.entries()) {
        // Abwechselnd aus dem einen und dem anderen Flansch, bei jedem Schlag ein Wölkchen schräg in den Raum.
        const f = Math.floor(i / PUFF), dran = schlag !== null && (schlag.nr + klopfort(schlag.nr)) % 2 === f, a = dran ? (schlag.seit - (i % PUFF) * 0.14) / 1.1 : -1;
        if (a <= 0 || a >= 1) { w.matrix.makeScale(0, 0, 0); continue; }
        const gross = 0.75 * Math.min(1, a * 7) * (0.5 + 0.7 * a) * (1 - a ** 3), { x, y, z } = flansche[f]!;
        w.matrix.copy(lage(x - 0.15 - 0.75 * Math.sqrt(a), y + 0.15 + 0.8 * a, z + 0.16 * Math.sin(i * 3 + a * 4), a * 2 + i)).multiply(m.makeScale(gross, gross, gross));
      }
    },
  };
}
