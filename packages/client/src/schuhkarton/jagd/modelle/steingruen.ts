/**
 * Was in der Garagenwand wächst: Farn, Efeu, Gras und kleine Blüten aus den Rissen und Nischen (steinwand.ts), Moospolster auf den Kanten der Steine. Das Moos und das meiste Gras
 * gehören zur Wand; die Büschel in den Rissen hängen je an einem Gelenk und wiegen sich, als zöge es durch die Wand. Reine Zier: Niemand stößt dagegen, und für das Alien ist
 * alles mit der hohen Wand weg.
 */
import { Matrix4, type Bone } from 'three';

import { lage, wuerfel, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import type { Haus } from './formen';
import { aufWeg, laengs, RISSE, rissweg, TIEFEN, vorWand, type Himmel, type Steinplan } from './steinwand';

type P3 = readonly [number, number, number];
const FARN = ['#6f9f63', '#5f9058', '#7fae66'] as const, EFEU = ['#4f7a4f', '#5f9058', '#6b9a5e', '#87b070'] as const, GRAS = ['#8dbb78', '#7fae66', '#a3c47c'] as const, MOOS = ['#7f9f58', '#8dab62', '#6f9152'] as const;
const STIEL = '#4a6b45', HERBST = '#c9a46a', BLUETEN = ['#f6e7b0', '#e7a7b4', '#cfd8ff'] as const;
const aus = <T>(l: readonly T[], z: () => number): T => l[Math.floor(z() * l.length)]!;

/** Ein Wedel: ein gebogener Stiel, links und rechts schmale Blättchen, zur Spitze hin kürzer. `w` neigt ihn zur Seite, `vor` biegt ihn von der Wand weg, `t0` ist sein Abstand am Fuß. */
function wedel(k: Bastler, g: number, w: number, vor: number, t0: number, farbe: string, fein: boolean): void {
  const n = fein ? 7 : 4, ort = (t: number): P3 => { const a = w * (0.55 + t * 0.75), hoch = Math.sin(t * 1.9) * 0.62; return [Math.sin(a) * g * t, Math.cos(a) * g * hoch, t0 + vor * g * t * (1.25 - t * 0.35)]; };
  let alt = ort(0);
  for (let i = 1; i <= n; i++) {
    const p = ort(i / (n + 0.4)), dx = p[0] - alt[0], dy = p[1] - alt[1], l = Math.hypot(dx, dy) || 1, [ux, uy] = [dx / l, dy / l], lang = g * 0.3 * Math.sin(Math.PI * (0.16 + 0.8 * (i / (n + 1)))) , breit = (g / n) * 0.42;
    k.linie(alt, p, 1.3, STIEL);
    for (const s of [-1, 1]) {
      const qx = -uy * s, qy = ux * s, spitze: P3 = [p[0] + qx * lang + ux * lang * 0.45, p[1] + qy * lang + uy * lang * 0.45 - lang * 0.12, p[2] - lang * 0.1];
      k.facette([[p[0] - ux * breit, p[1] - uy * breit, p[2]], spitze, [p[0] + ux * breit, p[1] + uy * breit, p[2]]], { farbe, muster: 'stift' }, s > 0 ? [0.8, 1.08, 0.9] : [0.7, 0.98, 0.8]);
    }
    alt = p;
  }
  const e = ort(1);
  k.facette([[alt[0] - g * 0.03, alt[1], alt[2]], e, [alt[0] + g * 0.03, alt[1], alt[2]]], { farbe, muster: 'stift' }, 1.05);
}
function farn(k: Bastler, g: number, z: () => number, fein: boolean): void {
  const n = fein ? 6 : 4;
  // Jeder Wedel beginnt ein Stück weiter vorn als der letzte: Sonst lägen Blättchen von zweien in einer Ebene und flackerten.
  for (let i = 0; i < n; i++) wedel(k, g * (0.75 + z() * 0.45), ((i + 0.5) / n - 0.5) * 2.5 + (z() - 0.5) * 0.3, 0.2 + z() * 0.28, 0.02 + i * 0.016, aus(FARN, z), fein);
}
/** Ein Efeublatt mit fünf Zipfeln, hängt an seinem Stiel nach unten. */
const EFEUBLATT: readonly P2[] = [[0, 0.1], [-0.3, 0.2], [-0.52, -0.12], [-0.3, -0.36], [0, -0.78], [0.3, -0.36], [0.52, -0.12], [0.3, 0.2]];
const EFEUKLEIN: readonly P2[] = [[-0.3, 0.16], [-0.5, -0.14], [0, -0.76], [0.5, -0.14], [0.3, 0.16]];
function ranke(k: Bastler, lang: number, zug: number, z: () => number, fein: boolean): void {
  const n = Math.max(3, Math.round(lang / 0.3)), p: P3[] = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [zug * t + Math.sin(t * 5 + zug * 9) * 0.09, 0.1 * Math.sin(Math.min(1, t * 6) * Math.PI) - lang * t, 0.06 + 0.1 * Math.sin(Math.min(1, t * 3) * 1.57) - 0.05 * t]; });
  for (let i = 0; i < n; i++) k.linie(p[i]!, p[i + 1]!, 3 - (1.6 * i) / n, STIEL);
  for (let i = 1; i <= n; i++) for (const s of fein && i < n ? [-1, 1] : [i % 2 ? 1 : -1]) {
    const [x, y, t] = p[i]!, g = (0.25 + z() * 0.14) * (1 - (i / n) * 0.35), w = s * (0.5 + z() * 0.5), [c, d] = [Math.cos(w), Math.sin(w)], farbe = z() < 0.06 ? HERBST : aus(EFEU, z), kipp = 0.2 + z() * 0.35, mx = x + s * 0.08, my = y - 0.02;
    k.facette((fein ? EFEUBLATT : EFEUKLEIN).map(([a, b]): P3 => [mx + (a * c - b * d) * g, my + (a * d + b * c) * g, t + 0.02 + s * 0.006 + (0.2 - b) * g * kipp]), { farbe, muster: 'stift' }, (fein ? EFEUBLATT : EFEUKLEIN).map(([, b]) => 0.82 + (0.3 - b) * 0.24));
    if (fein) k.linie([mx, my, t + 0.034 + s * 0.006 + 0.2 * g * kipp], [mx + 0.62 * d * g, my - 0.62 * c * g, t + 0.034 + s * 0.006 + 0.82 * g * kipp], 0.9, '#3d5c3e');
  }
}
/** Ein paar Halme, die sich von der Wand weg neigen. */
function halme(k: Bastler, g: number, n: number, z: () => number): void {
  for (let i = 0; i < n; i++) {
    const w = ((i + 0.5) / n - 0.5) * 1.5 + (z() - 0.5) * 0.3, l = g * (0.65 + z() * 0.5), b = 0.026 + g * 0.022, x = (i / n - 0.5) * 0.22, vor = 0.1 + z() * 0.22, farbe = aus(GRAS, z), m: P3 = [x + Math.sin(w) * l * 0.5, Math.cos(w) * l * 0.62, 0.02 + vor * l * 0.4], s: P3 = [x + Math.sin(w) * l * 1.05, Math.cos(w) * l * 0.95, 0.03 + vor * l * 1.3];
    k.facette([[x - b, 0, 0], [x + b, 0, 0], [m[0] + b * 0.8, m[1], m[2]], s, [m[0] - b * 0.8, m[1], m[2]]], { farbe, muster: 'stift' }, [0.6, 0.6, 0.95, 1.12, 0.95]);
  }
}
/** Blüten an dünnen Stielen. */
function blueten(k: Bastler, g: number, n: number, z: () => number): void {
  for (let i = 0; i < n; i++) {
    const w = ((i + 0.5) / n - 0.5) * 1.3 + (z() - 0.5) * 0.3, l = g * (0.8 + z() * 0.5), x = Math.sin(w) * l, y = Math.cos(w) * l * 0.9, t = 0.16 + z() * 0.16, r = 0.075 + z() * 0.045, farbe = aus(BLUETEN, z), v = z() * 1.2;
    k.linie([0, 0, 0], [x * 0.45, y * 0.6, t * 0.7], 1.2, STIEL); k.linie([x * 0.45, y * 0.6, t * 0.7], [x, y, t], 1.1, STIEL);
    k.facette(Array.from({ length: 10 }, (_, j): P3 => { const a = v + (j / 10) * 6.283, d = j % 2 ? r * 0.5 : r; return [x + Math.cos(a) * d, y + Math.sin(a) * d, t + 0.012]; }), { farbe, linie: 0 }, 1);
    k.facette(Array.from({ length: 5 }, (_, j): P3 => { const a = (j / 5) * 6.283; return [x + Math.cos(a) * r * 0.34, y + Math.sin(a) * r * 0.34, t + 0.024]; }), { farbe: '#dba63c' }, 1);
  }
}
/** Ein Polster Moos auf der Oberkante eines Steins: ein paar runde Kissen dicht nebeneinander, die über die Vorderseite hängen. */
function moos(k: Bastler, x: number, y: number, tief: number, b: number, dreh: number, z: () => number, fein: boolean): void {
  const n = fein ? 7 : 5, kissen = fein ? 3 : 2, c = Math.cos(dreh), s = Math.sin(dreh);
  for (let j = 0; j < kissen; j++) {
    const farbe = aus(MOOS, z), r = b * (0.34 + z() * 0.2) * (j === 1 ? 1.25 : 1), u0 = (j - (kissen - 1) / 2) * b * 0.62, ort = (u: number, v: number, t: number): P3 => [x + (u0 + u) * c - v * s, y + (u0 + u) * s + v * c, t];
    const rand = Array.from({ length: n }, (_, i): P3 => { const w = (i / n) * 6.283 + j, d = r * (0.85 + z() * 0.3), v = Math.sin(w) * d * (Math.sin(w) > 0 ? 0.55 : 0.95); return ort(Math.cos(w) * d, v, -tief - (v > 0 ? 0.09 : 0.006 + j * 0.004)); }), m = ort(0, r * 0.1, -tief + r * 0.36);
    for (let i = 0; i < n; i++) { const hell = (p: P3): number => 0.86 + (0.3 * (p[1] - y)) / r; k.facette([rand[i]!, rand[(i + 1) % n]!, m], { farbe, muster: 'flausch' }, [hell(rand[i]!), hell(rand[(i + 1) % n]!), 1.1]); }
  }
}

/** Was an der Wand festsitzt: Moos auf manchen Steinen, Gras in manchen Fugen, und am Rand der Risse mehr davon. */
export function begruene(k: Bastler, himmel: Himmel, plan: Steinplan, fein: boolean): void {
  const z = wuerfel(907 + himmel.charCodeAt(0));
  for (const s of plan.steine) {
    const wurf = z(), oben = s.vorn.map((p, i) => ({ p, q: s.vorn[(i + 1) % s.vorn.length]! })).filter(({ p, q }) => p[0] - q[0] > 0.45 && Math.abs(p[1] - q[1]) < 0.35 * (p[0] - q[0])).sort((a, b) => b.p[0] - b.q[0] - (a.p[0] - a.q[0]))[0];
    // Unten ist es feuchter: Dort wächst mehr.
    const y = oben ? oben.p[1] : 0, dicht = (fein ? 0.2 : 0.1) * (1.5 - y / 13);
    if (!oben || s.glatt || wurf > dicht * 1.6) continue;
    const { p, q } = oben, t = 0.3 + z() * 0.4, x = p[0] + (q[0] - p[0]) * t, yy = p[1] + (q[1] - p[1]) * t, lang = p[0] - q[0];
    if (wurf < dicht) moos(k, x, yy, s.tiefe(x, yy), Math.min(0.42, lang * (0.22 + z() * 0.16)), Math.atan2(p[1] - q[1], p[0] - q[0]), z, fein);
    else k.bei(lage(x, yy + 0.02, -0.13), () => halme(k, 0.34 + z() * 0.22, fein ? 5 : 3, z));
  }
  RISSE[himmel].forEach((_, nr) => {
    const { punkte } = rissweg(himmel, nr), n = fein ? 5 : 2;
    for (let i = 0; i < n; i++) { const [x, y] = aufWeg(punkte, (i + 0.3 + z() * 0.5) / n); k.bei(lage(x, y, -0.16, 0, 0, (z() - 0.5) * 0.7), () => halme(k, 0.3 + z() * 0.2, fein ? 4 : 3, z)); }
  });
}

/** Ein Büschel, das sich wiegt: aus welchem Riss und wo darin, oder an welcher Stelle der Wand, und was dort wächst. */
interface Trieb { himmel: Himmel; riss?: number; u?: number; ort?: P2; farn?: number; efeu?: readonly (readonly [lang: number, zug: number])[]; blueten?: number; gras?: number }
const TRIEBE: readonly Trieb[] = [
  { himmel: 'sued', riss: 0, u: 0.2, farn: 0.95, blueten: 3 }, { himmel: 'sued', riss: 0, u: 0.56, efeu: [[1.9, 0.35], [1.4, -0.45], [0.8, 0.8]], gras: 0.5 }, { himmel: 'sued', riss: 0, u: 0.86, farn: 1.05 }, { himmel: 'sued', riss: 1, u: 0.55, efeu: [[1.5, -0.2], [1, 0.4]], blueten: 3 },
  { himmel: 'sued', ort: [58.9, 4.85], farn: 0.7, blueten: 2 },
  { himmel: 'nord', riss: 0, u: 0.3, efeu: [[1.8, 0.4], [1.2, -0.4]] }, { himmel: 'nord', riss: 0, u: 0.85, farn: 0.85 }, { himmel: 'nord', riss: 2, u: 0.75, farn: 0.95, blueten: 3 },
  { himmel: 'west', riss: 0, u: 0.42, farn: 1 }, { himmel: 'west', riss: 0, u: 0.72, efeu: [[1.5, -0.3], [1, 0.5]], blueten: 2 }, { himmel: 'west', riss: 1, u: 0.75, farn: 0.8, gras: 0.5 },
  { himmel: 'ost', riss: 0, u: 0.4, efeu: [[1.6, 0.3], [1.1, -0.35]] }, { himmel: 'ost', riss: 1, u: 0.3, farn: 0.9, blueten: 3 }, { himmel: 'ost', riss: 1, u: 0.75, farn: 0.8 },
];

export class Wandgruen {
  private readonly triebe: { bone: Bone; fuss: Matrix4; ort: { x: number; y: number; z: number }; haengt: boolean; takt: number }[];
  constructor(h: Haus, private readonly sanft: boolean, fein: boolean) {
    const { k } = h.garage;
    this.triebe = TRIEBE.map((t, i) => {
      const z = wuerfel(1201 + i * 17), bone = k.gelenk(`wandgruen-${i}`), [x, y] = t.ort ? [laengs(t.himmel, t.ort[0]), t.ort[1]] : aufWeg(rissweg(t.himmel, t.riss!).punkte, t.u!), fuss = vorWand(t.himmel).multiply(lage(x, y, -(t.ort ? TIEFEN.fuge - 0.08 : 0.14)));
      k.an(bone, () => k.stueck(() => {
        if (t.farn) farn(k, t.farn, z, fein);
        for (const [lang, zug] of t.efeu ?? []) k.bei(lage(0, 0, 0.14), () => ranke(k, lang, zug, z, fein));
        if (t.gras) halme(k, t.gras, fein ? 6 : 3, z);
        if (t.blueten) blueten(k, 0.62, fein ? t.blueten : 1, z);
      }));
      const { x: wx, y: wy, z: wz } = { x: fuss.elements[12]!, y: fuss.elements[13]!, z: fuss.elements[14]! };
      return { bone, fuss, ort: { x: wx, y: wy, z: wz }, haengt: !!t.efeu, takt: i * 2.3 };
    });
    this.stelle(0, 1);
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { bone, ort } of this.triebe) yield [bone, { x: ort.x, z: ort.z, weit: 1.6, oben: ort.y + 1.4 }]; }
  *verborgen(tief: number): Generator<Bone> { if (tief >= 0.9) for (const { bone } of this.triebe) yield bone; }
  /** Der Luftzug kommt in Böen, bei jedem ein wenig später. Hängendes pendelt weiter als ein Farn. */
  stelle(t: number, hoch: number): void {
    for (const { bone, fuss, haengt, takt } of this.triebe) {
      const boe = this.sanft ? 0 : 0.45 + 0.55 * Math.sin(t * 0.37 - takt * 0.4) ** 2, quer = boe * (haengt ? 0.05 : 0.035) * Math.sin(t * 1.7 + takt), vor = boe * (haengt ? -0.035 : 0.03) * (1 + Math.sin(t * 1.13 + takt * 1.7));
      bone.matrix.copy(fuss).multiply(lage(0, 0, 0, 0, vor, quer)).multiply(m.makeScale(hoch, hoch, hoch));
    }
  }
}
const m = new Matrix4();
