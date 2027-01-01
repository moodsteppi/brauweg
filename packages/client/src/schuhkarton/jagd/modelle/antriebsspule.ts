/**
 * Die Rutsche in der Garage: ein ausgemusterter Antrieb vom Raumschiff. In der Mitte ein hoher Glaskern, gesprungen und mit Klebeband geflickt, darum eine Spule aus
 * Blech, offen wie eine halbe Röhre. In ihr rutscht man von der Klappe in der Wand bis dahin, wo das Blech abgerissen ist. Der Weg (RUTSCHBAHN) kommt aus dem Kern.
 * Von oben ist das Gerät wie jedes hohe Möbel gekappt: Was höher ist als `GEKAPPT`, hängt an `oben` und ist für das Alien weg, sonst griffe es hindurch.
 */
import { Matrix4, type Bone } from 'three';

import { RUTSCHBAHN, RUTSCHE_MASS as RUTSCHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGE_MASS as GARAGE, ortImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, lage, mische, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { kasten, kreis, type Haus } from './formen';

type P3 = readonly [number, number, number];
const R = Math.PI / 2, G = GARAGE, C = RUTSCHE.mitte, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const BLECH = papp('#a9bac0', 1.3), RAND = papp('#d98f3f', 1.2), KUPFER = papp('#c97b4a', 1.2), STAHL = papp('#8f99a5'), TIEF = papp('#5f5873'), GLAS: Anstrich = { farbe: '#8adfd0', muster: 'stift', linie: 1.4, licht: [0.1, 0.34] };
const NEON = '#7df0d2', GEKAPPT = 2.9;
/** Halbe Röhre: Halbmesser innen und außen, und wo die Wülste daran sitzen. */
const RINNE = { innen: 0.76, aussen: 0.86, wulst: 0.81 } as const;
const KERN = { r: 0.8, unten: 1.25, oben: 6.75 } as const;
/** Auf dem Kreis um die Mitte, gezählt wie auf der Bahn: 0 ist Westen, dann über Süden nach Osten. */
const um = (w: number, r: number, y: number): P3 => [-Math.cos(w) * r, y, Math.sin(w) * r];
/** Mit dem Gesicht nach außen. */
const aussen = (w: number, r: number, y: number): Matrix4 => lage(-Math.cos(w) * r, y, Math.sin(w) * r, w - R);

interface Schnitt { p: Punkt3; vor: P3; quer: P3; hoch: P3 }
function schnitte(): Schnitt[] {
  // Im geraden Stück genügt ein Punkt je Meter, in der Spule stehen sie dicht genug.
  const weg = RUTSCHBAHN.map(ortImPlan).filter((p) => p.z >= G.z0);
  return weg.map((p, i): Schnitt => {
    const a = weg[Math.max(0, i - 1)]!, b = weg[Math.min(weg.length - 1, i + 1)]!, t = [b.x - a.x, b.y - a.y, b.z - a.z] as const, l = Math.hypot(...t), q = Math.hypot(t[0], t[2]);
    return { p, vor: [t[0] / l, t[1] / l, t[2] / l], quer: [t[2] / q, 0, -t[0] / q], hoch: [(t[1] / l) * -(t[0] / q), q / l, (t[1] / l) * -(t[2] / q)] };
  });
}
const an = ({ p, vor, quer, hoch }: Schnitt, s: number, h: number, v = 0): P3 => [p.x + quer[0] * s + hoch[0] * h + vor[0] * v, p.y + hoch[1] * h + vor[1] * v, p.z + quer[2] * s + hoch[2] * h + vor[2] * v];
const BOGEN = Array.from({ length: 9 }, (_, i) => (i / 8) * Math.PI);
const ring = (c: Schnitt, vor: (i: number) => number = () => 0): P3[] => [
  ...BOGEN.map((w, i) => an(c, -Math.cos(w) * RINNE.aussen, RINNE.innen - Math.sin(w) * RINNE.aussen, vor(i))),
  ...[...BOGEN.entries()].reverse().map(([i, w]) => an(c, -Math.cos(w) * RINNE.innen, RINNE.innen - Math.sin(w) * RINNE.innen, vor(i))),
];
/** Wie weit das Blech am abgerissenen Ende je Stelle noch reicht. */
const RISS = [0.5, 0.12, 0.34, -0.05, 0.22, 0.02, 0.42, 0.16, 0.6] as const;

export function baueSpule(h: Haus): void {
  const { k, fest, oben, boden } = h.garage, alle = schnitte(), ab = alle.findIndex((c, i) => i > 4 && c.p.y < GEKAPPT);
  // Kein eigener Gegenstand (`k.stueck`): Ein Kasten um das alles stünde fast immer im Blick, und das Gerät wäre dauernd weg. Wann es durchscheint, sagt freiblick.ts.
  const rinne = (l: readonly Schnitt[], ende: boolean): void => {
    k.haut(l.map((c, i) => ring(c, ende && i === l.length - 1 ? (j) => RISS[j]! : undefined)), BLECH);
    for (const s of [-1, 1]) k.schlauch(l.map((c, i) => an(c, s * RINNE.wulst, RINNE.innen, ende && i === l.length - 1 ? (s < 0 ? 0.45 : 0.55) : 0)), 0.09, 6, RAND);
    // Nähte, und in der Mitte die Kratzer von allen, die schon gerutscht sind.
    for (const [i, c] of l.entries()) {
      if (i % 4 === 2) for (let j = 0; j < 8; j++) k.linie(an(c, -Math.cos(BOGEN[j]!) * 0.752, RINNE.innen - Math.sin(BOGEN[j]!) * 0.752), an(c, -Math.cos(BOGEN[j + 1]!) * 0.752, RINNE.innen - Math.sin(BOGEN[j + 1]!) * 0.752), 1.6, '#6f7f86');
      const n = l[i + 1];
      if (n) for (const s of i % 2 ? [-0.16, 0.2] : [0.04]) k.linie(an(c, s, 0.024), an(n, s * 0.8, 0.024), 2.4, '#d5e0e2');
    }
  };
  k.an(oben, () => { rinne(alle.slice(0, ab + 1), false); halterung(k); });
  k.an(fest, () => rinne(alle.slice(ab), true));
  k.bei(lage(C.x, 0, C.z), () => { k.an(fest, () => sockel(k)); k.an(fest, () => k.bei(lage(0, 0, 0), () => glaskern(k, KERN.unten, GEKAPPT))); k.an(oben, () => { glaskern(k, GEKAPPT, KERN.oben); kopf(k); }); });
  k.an(oben, () => streben(k, alle.slice(4, ab)));
  k.an(fest, () => { streben(k, alle.slice(ab, -3)); kabel(k); });
  k.an(boden, () => schrott(k));
}

/** Unten: eine Trommel, auf der dicke Kupferwicklungen liegen. Sie füllen, was unter dem Blech sonst leer wäre; dort stößt man an (RUTSCHENTEILE). */
function sockel(k: Bastler): void {
  k.drehkoerper([[2.62, 0], [2.66, 0.06], [2.62, 0.26], [2.5, 0.32], [0, 0.32]], 30, TIEF);
  k.drehkoerper([[1.12, 0.32], [1.12, 0.7], [0.98, 0.76], [0.98, 1.14], [1.08, 1.2], [1.08, 1.32], [0, 1.33]], 16, papp('#8d7fa6', 1.4));
  for (let i = 0; i < 10; i++) k.bei(aussen((i / 10) * 2 * Math.PI, 0.99, 0.78), () => k.quader(0.12, 0.34, 0.14, { ...STAHL, linie: 0.9 }));
  // Die Wicklungen: Wo das Blech tief liegt, hören sie auf. Die oberste ist herausgesprungen.
  const von = 0.68 * Math.PI, bis = 1.94 * Math.PI, n = 18;
  for (const [j, y] of [0.5, 0.86, 1.22].entries()) k.schlauch(Array.from({ length: n + 1 }, (_, i) => um(mische(von + j * 0.05, bis - j * 0.09, i / n), 2.42 + (j % 2) * 0.03, y)), 0.19, 6, KUPFER);
  k.schlauch(Array.from({ length: 13 }, (_, i) => { const t = i / 12, los = Math.max(0, t - 0.5) * 2; return um(mische(1.86 * Math.PI, 1.06 * Math.PI, t), 2.4 + 0.42 * los ** 2, 1.58 + 0.1 * Math.sin(t * 9) + 0.75 * los ** 1.6); }), 0.17, 6, KUPFER);
  // Klammern halten sie, eine ist verbogen und hält nichts mehr.
  for (const [w, schief] of [[0.8, 0], [1.24, 0.34], [1.7, 0]] as const) k.bei(aussen(w * Math.PI, 2.44, 0.3).multiply(lage(0, 0, 0, 0, schief * 0.6, schief)), () => { k.quader(0.34, 1.42, 0.5, STAHL); k.bei(lage(0, 1.2, 0.252), () => k.blatt(kreis(0.08, 7), { farbe: '#3b3444' })); });
  // Der Zettel und der Zeiger auf Rot hängen dort, wo man vorbeiläuft.
  k.bei(aussen(1.02 * Math.PI, 2.68, 1.02).multiply(lage(0, 0, 0, 0, 0, -0.09)), () => {
    k.blatt([[-0.62, -0.66], [0.6, -0.7], [0.66, 0.62], [-0.58, 0.7]], { farbe: '#fff4c9', muster: 'papier', linie: 1.4 });
    const rad = Array.from({ length: 32 }, (_, i): P2 => { const w = (i / 32) * 2 * Math.PI, r = i % 4 < 2 ? 0.4 : 0.3; return [Math.cos(w) * r, Math.sin(w) * r - 0.03]; });
    k.bei(lage(0, 0, 0.012), () => { k.blatt(rad, { farbe: '#8f99a5', linie: 1.4 }, [kreis(0.13, 10).map(([a, b]): P2 => [a, b - 0.03])]); k.zug([[-0.46, -0.48], [0.46, 0.42]], '#d9583f', 11, 0.02); k.zug([[-0.44, 0.42], [0.44, -0.48]], '#d9583f', 11, 0.02); });
    k.streifen(0.02, 0.68, 0.56, 0.24, 0.1, 0.03);
  });
  k.bei(aussen(1.42 * Math.PI, 2.5, 1.2), () => {
    k.quader(0.16, 1.2, 0.14, STAHL);
    k.bei(lage(0, 1.5, 0), () => { k.bei(lage(0, 0, -0.1, 0, R), () => k.drehkoerper([[0.56, 0], [0.58, 0.05], [0.58, 0.2], [0.5, 0.22], [0.5, 0.18], [0, 0.18]], 18, papp('#e8e0d0', 1.4))); k.bei(lage(0, 0, 0.1), () => { for (const [a, b, f] of [[2.5, 3.5, '#7dbd63'], [1.5, 2.4, '#e9bb3c'], [-0.4, 1.4, '#d9583f']] as const) k.bogen(0, 0, 0.36, f, 9, a, b, 7); }); });
  });
}
function glaskern(k: Bastler, von: number, bis: number): void {
  const kappt = bis === GEKAPPT;
  k.drehkoerper(kappt ? [[KERN.r, von], [KERN.r + 0.04, von + 0.7], [KERN.r, bis], [0, bis + 0.01]] : [[KERN.r, von], [KERN.r - 0.06, (von + bis) / 2], [KERN.r + 0.02, bis]], 16, GLAS, 0.4);
  // Drinnen steht noch ein Rest Licht: helle Säulen hinter dem Glas.
  for (const w of [0.55, 1.7, 2.9, 4.2, 5.4]) k.bei(aussen(w, KERN.r + 0.05, (von + bis) / 2), () => k.blatt(kasten(0.13, (bis - von) * 0.86), { farbe: '#d6fff2', licht: [0.3, 0.7] }));
  if (kappt) { k.bei(aussen(Math.PI * 1.1, KERN.r + 0.055, 2.2), () => k.zug([[-0.3, 0.6], [-0.08, 0.34], [-0.2, 0.1], [0.14, -0.2], [0.02, -0.5]], FARBE.tinte, 5)); return; }
  // Der Sprung läuft um den halben Kern, und an einer Stelle fehlt ein Stück.
  for (const [w, y, d] of [[Math.PI * 1.02, 4.7, 0.2], [Math.PI * 0.5, 5.2, -0.4], [Math.PI * 1.6, 3.9, 0.7]] as const) k.bei(aussen(w, KERN.r + 0.03, y).multiply(lage(0, 0, 0, 0, 0, d)), () => {
    k.zug([[-0.2, 1.1], [0.1, 0.72], [-0.14, 0.4], [0.16, 0.06], [-0.06, -0.3], [0.2, -0.62], [0.06, -1]], FARBE.tinte, 6);
    k.zug([[0.16, 0.06], [0.36, 0.22]], FARBE.tinte, 4.5); k.zug([[-0.14, 0.4], [-0.36, 0.26]], FARBE.tinte, 4.5); k.zug([[-0.06, -0.3], [-0.34, -0.46]], FARBE.tinte, 4.5);
  });
  k.bei(aussen(Math.PI * 1.02, KERN.r + 0.045, 4.72), () => { k.blatt([[-0.2, -0.2], [0.08, -0.3], [0.26, -0.02], [0.1, 0.26], [-0.16, 0.18]], { farbe: '#20413f', linie: 1.6 }); k.streifen(0.02, 0.62, 1.0, 0.26, 0.5, 0.02); k.streifen(-0.02, -0.52, 1.0, 0.26, -0.4, 0.02); });
}
/** Oben der Deckel, schief, mit Kühlrippen und einem Draht, der einmal ordentlich um den Kern lief. */
function kopf(k: Bastler): void {
  k.bei(lage(0, KERN.oben, 0, 0.4, 0.07, 0.05), () => { k.drehkoerper([[1.02, -0.06], [1.2, 0.04], [1.2, 0.3], [1.0, 0.4], [1.0, 0.56], [0.62, 0.72], [0, 0.76]], 16, papp('#8d7fa6', 1.4)); for (let i = 0; i < 4; i++) k.bei(lage(0, 0, 0, i * R), () => k.bei(lage(0, 0.06, 1.2), () => k.quader(0.3, 0.2, 0.12, STAHL))); });
  const draht = (von: number, bis: number, y0: number, y1: number, ab: number): void => { const n = 22; k.schlauch(Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return um(mische(von, bis, t), 0.95 + ab * Math.max(0, t - 0.86) * 5, mische(y0, y1, t)); }), 0.055, 5, KUPFER); };
  draht(0.3, 0.3 + 3.1 * Math.PI, KERN.oben - 0.1, 5.5, 0.6);
  draht(1.2, 1.2 - 2.2 * Math.PI, GEKAPPT + 0.06, 3.9, 0.7);
}
/** Streben vom Kern zum Blech; dort, wo es vom Kern aus gesehen gerade vorbeiläuft. */
function streben(k: Bastler, l: readonly Schnitt[]): void {
  for (const [i, { p }] of l.entries()) if (i % 5 === 2) {
    const w = Math.atan2(p.z - C.z, C.x - p.x);
    k.bei(lage(C.x, 0, C.z), () => { k.bei(aussen(w, 1.4, p.y - 0.28), () => k.quader(0.2, 0.16, 1.5, STAHL)); k.schlauch([um(w, 0.78, p.y - 0.95), um(w, 1.7, p.y - 0.24)], 0.07, 5, STAHL); });
  }
}
/** Womit es an der Wand hängt: eine Schelle hält noch, die andere ist abgerissen. */
function halterung(k: Bastler): void {
  const y = 5.55, x = RUTSCHE.x;
  k.bei(lage(G.x0 + 0.06, y - 0.5, 48.7, R), () => { k.brett(0.9, 1.1, 0.12, STAHL); for (const [a, b] of [[-0.3, 0.2], [0.3, 0.2], [-0.3, 0.9], [0.3, 0.9]] as const) k.bei(lage(a, b, 0.07), () => k.blatt(kreis(0.08, 6), { farbe: '#3b3444' })); });
  k.schlauch([[G.x0 + 0.1, y - 0.1, 48.7], [x - 0.5, y + 0.1, 48.7], [x + 0.1, y + 0.62, 48.72]], 0.1, 6, STAHL);
  k.bei(lage(G.x0 + 0.06, y - 1.1, 51.4, R, 0, 0.5), () => { k.brett(0.9, 1.1, 0.12, STAHL); k.bei(lage(0.3, 0.9, 0.07), () => k.blatt(kreis(0.1, 6), { farbe: '#3b3444' })); });
  k.schlauch([[G.x0 + 0.1, y - 0.75, 51.4], [G.x0 + 0.5, y - 0.7, 51.5], [G.x0 + 0.62, y - 1.1, 51.7], [G.x0 + 0.4, y - 1.6, 51.75]], 0.09, 6, STAHL);
  // Hier geht es los: Das erste Stück greift mit einem Kragen in die Klappe.
  k.bei(lage(x, 6.7 + RINNE.innen, G.z0 + 0.08, 0, 0.16), () => k.schlauch(BOGEN.map((w): P3 => [-Math.cos(w) * 0.9, -Math.sin(w) * 0.9, 0]), 0.12, 6, RAND));
}
/** Zwischen den Punkten rund, damit ein Kabel kein Draht ist. */
function rund(p: readonly P3[]): P3[] {
  const glatt = (a: number, b: number, c: number, d: number, t: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), je = 3;
  return [...p.slice(0, -1).flatMap((b, i) => { const a = p[Math.max(0, i - 1)]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!; return Array.from({ length: je }, (_, j): P3 => [0, 1, 2].map((n) => glatt(a[n]!, b[n]!, c[n]!, d[n]!, j / je)) as unknown as P3); }), p[p.length - 1]!];
}
/** Kabel, die einmal zum Raumschiff führten. Eines liegt noch dort, die anderen hängen heraus. */
function kabel(k: Bastler): void {
  const { x, z } = C, l = (p: readonly P3[], farbe: string): void => k.schlauch(rund(p), 0.075, 6, papp(farbe, 0.9));
  l([[x - 0.6, 0.2, z + 2.5], [x - 0.4, 0.08, z + 3.1], [x + 0.6, 0.08, z + 4.1], [x + 2.0, 0.08, z + 4.6], [x + 3.1, 0.08, z + 4.7], [x + 3.7, 0.5, z + 4.9], [x + 3.9, 1.75, z + 5]], '#6fd6d0');
  l([[x - 0.9, 0.2, z + 2.4], [x - 0.9, 0.08, z + 3.2], [x - 0.2, 0.08, z + 4.3], [x + 0.9, 0.08, z + 4.7], [x + 1.4, 0.08, z + 5.4], [x + 1.1, 0.3, z + 5.8]], '#e58fb4');
  l([[x + 2.5, 0.24, z - 0.7], [x + 3, 0.08, z - 0.9], [x + 3.3, 0.08, z - 0.4], [x + 3.1, 0.08, z + 0.2]], '#ffd23f');
}
/** Was abgefallen ist: eine Platte, Schrauben, Ruß und eine Pfütze. */
function schrott(k: Bastler): void {
  k.bei(amBoden(C.x, 0.024, C.z), () => { k.fleck(FLECK.rund, 3.7, 3.7, '#2a2438', 0.4, 0.4); k.fleck(FLECK.schein, 4.4, 4.4, NEON, 0.03, 0.22); });
  k.bei(amBoden(42.9, 0.024, 55.4), () => k.fleck(FLECK.rund, 1.3, 0.8, '#2a2438', 0.4, 0.4));
  k.bei(amBoden(39.5, 0.07, 54.3, 0.7), () => { k.platte([[-0.8, -0.5], [0.7, -0.56], [0.86, 0.3], [0.5, 0.54], [-0.74, 0.5]], 0.06, papp('#a9bac0', 1.3), STAHL, STAHL); for (const [a, b] of [[-0.6, -0.34], [0.56, -0.38], [-0.56, 0.34]] as const) k.bei(lage(a, b, 0.008), () => k.blatt(kreis(0.08, 6), { farbe: '#3b3444' })); k.bei(lage(0, 0, 0.01), () => k.zug([[-0.3, -0.06], [0, 0.1], [0.24, -0.02]], '#6f7f86', 3)); });
  for (const [x, z, w] of [[37.4, 54.7, 0.4], [39.5, 55.6, 2], [43.3, 52.3, 1.1], [40.3, 57.2, 2.7], [37.3, 56.5, 0]] as const) k.bei(lage(x, 0.09, z, w, 0, R), () => { k.drehkoerper([[0.06, -0.2], [0.06, 0.06], [0.14, 0.06], [0.14, 0.16], [0, 0.17]], 6, STAHL); });
  k.bei(amBoden(43.2, 0.018, 50.9), () => { const p = Array.from({ length: 14 }, (_, i): P2 => { const w = (i / 14) * 2 * Math.PI, r = 0.5 + 0.09 * Math.sin(w * 3 + 1); return [Math.cos(w) * r, Math.sin(w) * r * 0.76]; }); k.blatt(p, { farbe: '#59c9b8', licht: [0.12, 0.4] }); k.bogen(-0.1, 0.06, 0.2, '#d6fff2', 3, 1.8, 3.6, 5); });
}

/** Alle so viele Sekunden springt irgendwo ein Funke über; so lange sieht man ihn. */
const FUNKE = { alle: 3.4, da: 0.16, orte: [[Math.PI * 1.02, 1, 4.7], [Math.PI * 1.06, 2.86, 2.32], [Math.PI * 0.4, 1, 5.6]] as readonly P3[] } as const;
/** Ein Licht, das seinen Takt nicht hält, aber in jeder Bildrate denselben. */
const glimmt = (t: number): number => 0.55 + 0.25 * Math.sin(t * 2.3) + 0.2 * Math.sin(t * 7.1 + Math.sin(t * 1.3) * 2) - (t % 4.3 < 0.12 || (t % 6.1 > 3 && t % 6.1 < 3.09) ? 0.5 : 0);
export class Spulenleben {
  private readonly schein: Bone;
  private readonly funke: Bone;
  private readonly zeiger: Bone;
  constructor(h: Haus, private readonly sanft: boolean) {
    const { k } = h.garage;
    this.schein = k.gelenk('spulenschein');
    // Steht um den Kern herum; größer und kleiner wird er, nicht heller, das kann ein Gelenk nicht.
    k.an(this.schein, () => { for (const w of [0.1, 1.15, 2.2]) k.bei(lage(0, 0, 0, w), () => k.fleck(FLECK.schein, 1.9, 2.6, NEON, 0.12, 0.34)); });
    this.funke = k.gelenk('spulenfunke');
    k.an(this.funke, () => { k.blatt(Array.from({ length: 14 }, (_, i): P2 => { const w = (i / 14) * 2 * Math.PI, r = i % 2 ? 0.1 : i % 4 ? 0.3 : 0.44; return [Math.cos(w) * r, Math.sin(w) * r]; }), { farbe: '#fffbe0', linie: 1, licht: [1, 1] }); k.fleck(FLECK.schein, 0.9, 0.9, '#bffcec', 0.6, 0.9); });
    this.zeiger = k.gelenk('spulenzeiger');
    k.an(this.zeiger, () => { k.blatt([[-0.03, -0.08], [0.03, -0.08], [0.02, 0.42], [-0.02, 0.42]], { farbe: '#d9583f', linie: 1 }); k.blatt(kreis(0.06, 7), { farbe: FARBE.tinte }, [], 0.004); });
    this.stelle(0, 1);
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const b of [this.schein, this.funke, this.zeiger]) yield [b, { x: C.x, z: C.z, weit: 3.2, oben: 7.6 }]; }
  /** `hoch`: wie weit das, was nur Menschen sehen, aufgeklappt ist. */
  stelle(t: number, hoch: number): void {
    const ruhig = this.sanft, g = ruhig ? 0.55 : glimmt(t), da = lage(C.x, 0, C.z), y = mische(1.9, 4.4, hoch);
    this.schein.matrix.copy(da).multiply(lage(0, y, 0)).multiply(new Matrix4().makeScale(0.7 + 0.4 * g, 0.5 + 0.5 * hoch, 0.7 + 0.4 * g));
    const nr = Math.floor(t / FUNKE.alle), u = t % FUNKE.alle, [w, r, fy] = FUNKE.orte[(nr * 2 + (nr >> 2)) % FUNKE.orte.length]!, an = !ruhig && (u < FUNKE.da || (u > 0.24 && u < 0.3)) && (hoch > 0.5 || fy < GEKAPPT);
    if (an) this.funke.matrix.copy(da).multiply(aussen(w, r, fy)).multiply(lage(0, 0, 0.05, 0, 0, nr * 1.7 + (u > 0.2 ? 0.5 : 0))); else this.funke.matrix.makeScale(0, 0, 0);
    // Weit im roten Feld, und er zittert.
    this.zeiger.matrix.copy(da).multiply(aussen(1.42 * Math.PI, 2.5, 2.7)).multiply(lage(0, 0, 0.13, 0, 0, -1.15 + (ruhig ? 0 : 0.07 * Math.sin(t * 19) * (0.4 + g))));
  }
}
