/**
 * Die Ameisenstraße im Garten: aus Ritzen im Stamm die Rinde hinunter, über Wurzeln, auf Zweigen von Stein zu Stein über den Fluss und auf dem umgestürzten Stamm entlang zu
 * den Kekskrümeln; ein kurzer Ast führt zu einer heruntergefallenen Beere. Hin leer, zurück mit Blattstücken wie Segeln.
 *
 * Kein Film: Jede hält Abstand, bleibt stehen, wenn sie einer anderen begegnet, und wo ein Mensch auf der Straße steht, fließt sie um ihn herum und schließt sich wieder.
 */
import { Color, Group, type Camera, Frustum, Matrix4, Sphere, Vector3 } from 'three';

import { FLUSSSTAMM, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Bastler, lage, wuerfel, type Fertig, type Guete, type P2 } from '../../../modelle/stil-haus';
import { ameisenuniformen } from './ameisenstoff';
import { AMEISE, Ameisenschar } from './ameisentier';
import { LASTEN, SCHRITT, type Last } from './schwarm';

type P3 = readonly [number, number, number];
/** An der Rinde: Winkel wie BAUMLOCH.w, Höhe. `rinde` sagt, wie dick der Stamm dort ist. */
const amStamm = (w: number, y: number, dick = RIESENBAUM.r + 0.06): P3 => [RIESENBAUM.x + Math.cos(w) * (dick + 0.5 * Math.max(0, 0.6 - y)), y, RIESENBAUM.z + Math.sin(w) * (dick + 0.5 * Math.max(0, 0.6 - y))];
const S = FLUSSSTAMM, oben = S.y + 0.03;
/** So hoch liegen die Zweige über den Steinen im Fluss, und wo sie anfangen und aufhören. */
export const ZWEIGE: readonly (readonly [P3, P3])[] = [[[-0.1, 0.52, 68.75], [0.58, 0.52, 67.5]], [[0.62, 0.52, 67.3], [1.18, 0.52, 66.05]]];
export interface Strasse { name: string; punkte: readonly P3[]; ziel: 'beere' | 'kruemel'; zahl: number }
export const STRASSEN: readonly Strasse[] = [
  { name: 'fluss', ziel: 'kruemel', zahl: 170, punkte: [
    amStamm(-2.62, 2.9), amStamm(-2.5, 2.2), amStamm(-2.4, 1.5), amStamm(-2.33, 0.8), amStamm(-2.28, 0.25), [0.55, 0.03, 74.4], [0.1, 0.03, 72.6], [-0.5, 0.03, 71], [-0.42, 0.04, 69.75], [-0.3, 0.44, 69.35], ZWEIGE[0]![0], ZWEIGE[0]![1], ZWEIGE[1]![0], ZWEIGE[1]![1], [1.4, 0.44, 65.45], [1.45, 0.04, 65.05],
    [1.1, 0.03, 64.2], [0.2, 0.03, 62.9], [-1.6, 0.03, 60.9], [-3.2, 0.03, 59.4], [-4.1, 0.12, 58.1], [-4.75, 0.55, 57.72], [S.b.x - 0.25, oben, S.b.z + 0.1], [-8.4, oben, 59.06], [S.a.x + 0.35, oben, S.a.z - 0.15], [-12.2, 0.5, 60.5], [-12.75, 0.05, 60.1], [-12.9, 0.03, 59.4]] },
  { name: 'beere', ziel: 'beere', zahl: 60, punkte: [amStamm(1.95, 2.4), amStamm(1.85, 1.7), amStamm(1.72, 1), amStamm(1.66, 0.3), [3.2, 0.03, 82.2], [3.9, 0.03, 82.9], [5.1, 0.03, 83.3], [6.2, 0.03, 83.1]] },
];

/** Näher als das (m) an einem Menschen läuft keine. */
export const BOGENMASS = 0.62;
const BOGEN = BOGENMASS;
const ABSTAND = 0.15, TEMPO = 0.5;
const wurzel = Math.sqrt;

/** Eine Straße als reine Rechnung: Weg, Verkehr auf zwei Bahnen, Ausweichen. */
export class Strassenlauf {
  readonly laenge: number; readonly n: number;
  /** Je Ameise: wie weit auf dem Weg, wohin (1 hin, −1 zurück), seitlich, was sie trägt, wie lange sie noch steht. */
  readonly s: Float32Array; readonly vs: Float32Array; readonly hin: Int8Array; readonly quer: Float32Array; readonly last: Uint8Array; readonly warte: Uint16Array; readonly tempo: Float32Array;
  takt = 0;
  private readonly ab: number[] = [0]; private readonly z: () => number; private readonly bahn: [Int16Array, Int16Array];
  constructor(readonly punkte: readonly P3[], n: number, startwert: number, private readonly lasten: readonly Last[]) {
    for (let i = 1; i < punkte.length; i++) { const a = punkte[i - 1]!, b = punkte[i]!; this.ab.push(this.ab[i - 1]! + wurzel((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)); }
    this.laenge = this.ab[punkte.length - 1]!; this.n = n; this.z = wuerfel(startwert);
    this.s = new Float32Array(n); this.vs = new Float32Array(n); this.hin = new Int8Array(n); this.quer = new Float32Array(n); this.last = new Uint8Array(n); this.warte = new Uint16Array(n); this.tempo = new Float32Array(n);
    const zellen = Math.ceil(this.laenge / ABSTAND) + 2; this.bahn = [new Int16Array(zellen), new Int16Array(zellen)];
    for (let i = 0; i < n; i++) { this.hin[i] = i % 2 ? 1 : -1; this.s[i] = this.vs[i] = this.z() * this.laenge; this.quer[i] = 0.035 + this.z() * 0.07; this.tempo[i] = TEMPO * (0.82 + this.z() * 0.36); if (i % 2 === 0) this.last[i] = this.waehle(); }
  }
  private waehle(): number { return this.z() < 0.12 ? 0 : LASTEN.indexOf(this.lasten[Math.floor(this.z() * this.lasten.length)]!); }
  /** Ein Schritt. `eilt(s)`: Um so viel schneller laufen sie dort, wo ihnen jemand zu nahe kommt. */
  tick(eilt: (s: number) => number = () => 1): void {
    const { s, hin, warte, bahn } = this; this.takt++; this.vs.set(s); bahn[0].fill(-1); bahn[1].fill(-1);
    const zelle = (x: number): number => Math.max(0, Math.floor(x / ABSTAND));
    for (let i = 0; i < this.n; i++) if (s[i]! >= 0) bahn[hin[i]! > 0 ? 0 : 1][zelle(s[i]!)] = i;
    for (let i = 0; i < this.n; i++) {
      if (warte[i]! > 0) { warte[i]!--; continue; }
      const h = hin[i]!, c = zelle(s[i]!), meine = bahn[h > 0 ? 0 : 1], andere = bahn[h > 0 ? 1 : 0], vorn = meine[c + h], j = andere[c]!;
      const e = eilt(s[i]!);
      // Fühler an Fühler, aber nur, wenn hinter keiner von beiden gleich eine aufläuft.
      if (j >= 0 && e === 1 && warte[j] === 0 && this.z() < 0.018) { const d = 4 + Math.floor(this.z() * 6); warte[i] = d; warte[j] = d; continue; }
      let v = this.tempo[i]! * e * (this.last[i] ? 0.86 : 1); if (vorn !== undefined && vorn >= 0 && vorn !== i) v *= 0.3;
      s[i] = s[i]! + h * v * SCHRITT;
      if (s[i]! >= this.laenge) { s[i] = this.vs[i] = this.laenge; hin[i] = -1; warte[i] = 8 + Math.floor(this.z() * 22); this.last[i] = this.waehle(); }
      else if (s[i]! <= 0) { s[i] = this.vs[i] = 0; hin[i] = 1; this.last[i] = 0; warte[i] = 6 + Math.floor(this.z() * 40); }
    }
  }
  /** Ort und Richtung auf dem Weg, `quer` in Metern nach rechts (sechs Zahlen). */
  ort(s: number, quer: number, aus: number[]): void {
    const p = this.punkte, ab = this.ab; let i = 1; while (i < p.length - 1 && s > ab[i]!) i++;
    const a = p[i - 1]!, b = p[i]!, l = ab[i]! - ab[i - 1]!, t = Math.max(0, Math.min(1, (s - ab[i - 1]!) / l)), v = p[Math.max(0, i - 2)]!, n = p[Math.min(p.length - 1, i + 1)]!, t2 = t * t, t3 = t2 * t;
    // Weich durch die Punkte, damit an keinem eine Ecke ist.
    for (let e = 0; e < 3; e++) { const ma = (b[e]! - v[e]!) / 2, mb = (n[e]! - a[e]!) / 2; aus[e] = (2 * t3 - 3 * t2 + 1) * a[e]! + (t3 - 2 * t2 + t) * ma + (-2 * t3 + 3 * t2) * b[e]! + (t3 - t2) * mb; aus[e + 3] = (6 * t2 - 6 * t) * a[e]! + (3 * t2 - 4 * t + 1) * ma + (-6 * t2 + 6 * t) * b[e]! + (3 * t2 - 2 * t) * mb; }
    const q = wurzel(aus[3]! ** 2 + aus[4]! ** 2 + aus[5]! ** 2) || 1; aus[3] = aus[3]! / q; aus[4] = aus[4]! / q; aus[5] = aus[5]! / q;
    const f = wurzel(aus[3]! ** 2 + aus[5]! ** 2);
    if (f > 0.5) { aus[0] = aus[0]! - (aus[5]! / f) * quer; aus[2] = aus[2]! + (aus[3]! / f) * quer; } else { const w = Math.atan2(aus[2]! - RIESENBAUM.z, aus[0]! - RIESENBAUM.x); aus[0] = aus[0]! - Math.sin(w) * quer; aus[2] = aus[2]! + Math.cos(w) * quer; }
  }
}
/** Weicht einem Fuß aus: Näher als `r` kommt nichts, und weiter draußen rückt alles ein wenig, so bleibt die Straße geschlossen. `kraft` 0 bis 1 blendet es ein. */
export function weicheAus(x: number, z: number, hx: number, hz: number, seite: number, kraft: number, r = BOGEN): readonly [number, number] {
  let dx = x - hx, dz = z - hz; const d = wurzel(dx * dx + dz * dz), weit = r * 2.1;
  if (d >= weit || kraft <= 0) return [x, z];
  if (d < 1e-3) { dx = seite; dz = 0; }
  const l = wurzel(dx * dx + dz * dz), neu = r + (d / weit) * (weit - r), f = (d + (neu - d) * kraft) / l;
  return [hx + dx * f, hz + dz * f];
}

export interface Ameisenstrassen { gruppe: Group; stelle(b: { zeit: number; kamera: Camera; menschen: readonly Punkt3[] } | null, dt: number): void; /** So nah ist die nächste Straße (m). */ naehe(): number; entsorgen(): void }
export function baueStrassen({ guete }: { guete: Guete }): Ameisenstrassen {
  const fein = guete === 'hoch', gruppe = new Group(), u = ameisenuniformen(), z = wuerfel(515); gruppe.name = 'ameisenstrasse';
  const laeufe = STRASSEN.map((e, i) => new Strassenlauf(e.punkte, fein ? e.zahl : Math.round(e.zahl * 0.7), 90 + i, e.ziel === 'beere' ? ['blatt', 'honig', 'honig', 'bluete'] : ['blatt', 'blatt', 'blatt', 'kruemel', 'kruemel', 'bluete']));
  const schar = new Ameisenschar(gruppe, u, 260, fein, true), anzug = [new Color('#ffb52e'), new Color('#6fd06a'), new Color('#ff8a4a')];

  // Was dazugehört: Ritzen im Stamm mit Licht dahinter, Zweige über den Fluss, Krümel und Beere.
  const k = new Bastler(), holz = { farbe: '#8a5a38', muster: 'dielen', linie: 0.9 } as const;
  for (const { punkte } of STRASSEN) { const [x, y, q] = punkte[0]!, w = Math.atan2(x - RIESENBAUM.x, q - RIESENBAUM.z); k.stueck(() => k.bei(lage(x, y, q, w), () => { const r: P2[] = [[-0.05, -0.2], [0.03, -0.24], [0.1, -0.05], [0.07, 0.12], [0.02, 0.32], [-0.04, 0.16], [-0.11, 0.02]]; k.blatt(r.map(([a, b]): P2 => [a * 0.95, b * 1.2]), { farbe: '#5a3424', linie: 1 }); k.blatt(r.map(([a, b]): P2 => [a * 0.5, b]), { farbe: '#ffb040', licht: [0.7, 0.7] }, [], 0.012); })); }
  for (const [a, b] of ZWEIGE) k.stueck(() => { const m: P3 = [(a[0] + b[0]) / 2 + 0.05, (a[1] + b[1]) / 2 + 0.06, (a[2] + b[2]) / 2]; k.schlauch([[a[0], a[1] - 0.09, a[2]], [m[0], m[1] - 0.09, m[2]], [b[0], b[1] - 0.09, b[2]]], (t) => 0.085 - 0.02 * t, fein ? 8 : 6, holz); k.schlauch([[m[0], m[1] - 0.08, m[2]], [m[0] + 0.25, m[1] + 0.08, m[2] - 0.2], [m[0] + 0.36, m[1] + 0.2, m[2] - 0.22]], (t) => 0.035 - 0.02 * t, 5, holz); });
  const beere = STRASSEN[1]!.punkte[STRASSEN[1]!.punkte.length - 1]!, krumen = STRASSEN[0]!.punkte[STRASSEN[0]!.punkte.length - 1]!;
  k.stueck(() => k.bei(lage(beere[0] + 0.42, 0.27, beere[2] - 0.03, 0.4, 0.5), () => {
    // Eine Himbeere, aus lauter kleinen Kugeln.
    k.kugel(0.26, 9, { farbe: '#a81f48', linie: 1 }, 0.3);
    for (let i = 0; i < (fein ? 34 : 20); i++) { const h = 1 - (2 * (i + 0.5)) / (fein ? 34 : 20), w = i * 2.39996, r = Math.sqrt(1 - h * h); if (h > 0.86) continue; k.bei(lage(Math.sin(w) * r * 0.25, h * 0.29, Math.cos(w) * r * 0.25), () => k.kugel(0.075, fein ? 7 : 6, { farbe: i % 3 ? '#d8325c' : '#e84a70', linie: 0.7 })); }
    for (let i = 0; i < 6; i++) k.bei(lage(0, 0.29, 0, i * 1.047, -1.0), () => k.blatt([[-0.045, 0], [0.045, 0], [0.02, 0.17], [0, 0.2], [-0.02, 0.17]], { farbe: '#6fae4a', muster: 'stift', linie: 0.8 })); k.schlauch([[0, 0.28, 0], [0.02, 0.4, 0.02], [0.08, 0.5, 0.02]], 0.02, 5, { farbe: '#6fae4a', linie: 0.7 });
  }));
  k.stueck(() => { for (let i = 0; i < 9; i++) { const w = i * 2.4, d = 0.1 + i * 0.055, g = 0.24 - i * 0.018; k.bei(lage(krumen[0] - 0.18 + Math.sin(w) * d, 0, krumen[2] - 0.42 + Math.cos(w) * d * 0.8, w, (z() - 0.5) * 0.5, (z() - 0.5) * 0.4), () => { k.quader(g, g * 0.62, g * 0.8, { farbe: i % 2 ? '#d9a05a' : '#e6b36c', muster: 'pappe', linie: 0.9 }, g * 0.14, z); if (i < 5) k.bei(lage(g * 0.12, g * 0.6, 0), () => k.kugel(g * 0.17, 6, { farbe: '#5a2f22', linie: 0.7 })); }); } });
  const zubehoer: Fertig = k.fertig(gruppe, guete, fein ? 0 : 0.8);

  const wege = laeufe.map((l) => { const o: number[] = [], r: P3[] = []; for (let s = 0; s <= l.laenge; s += 0.5) { l.ort(s, 0, o); r.push([o[0]!, o[1]!, o[2]!]); } return r; });
  /** Je Mensch, wie sehr die Straße ihm schon ausweicht: Sie öffnet sich und schließt sich in einer halben Sekunde. */
  const fuesse: { x: number; z: number; y: number; kraft: number; da: boolean }[] = [];
  const auge = new Vector3(), kegel = new Frustum(), m = new Matrix4(), kugel = new Sphere(new Vector3(), 0.4), o: number[] = [0, 0, 0, 0, 0, 0], gang = new Float32Array(400);
  let nah = Infinity, zuletzt = -1;
  return {
    gruppe, naehe: () => nah,
    stelle(b, dt) {
      if (!b) { gruppe.visible = false; return; }
      b.kamera.getWorldPosition(auge); nah = Infinity;
      for (const w of wege) for (const p of w) nah = Math.min(nah, Math.hypot(p[0] - auge.x, p[1] - auge.y, p[2] - auge.z));
      gruppe.visible = nah < (fein ? 18 : 13); if (!gruppe.visible) return;
      for (const f of fuesse) f.da = false;
      b.menschen.forEach((p, i) => { const f = (fuesse[i] ??= { x: p.x, z: p.z, y: p.y, kraft: 0, da: true }); if (Math.hypot(f.x - p.x, f.z - p.z) > 1) f.kraft = 0; Object.assign(f, { x: p.x, z: p.z, y: p.y, da: true }); });
      for (const f of fuesse) f.kraft = Math.max(0, Math.min(1, f.kraft + (f.da ? dt : -dt) * 2.4));
      // Wer lange weg war, findet eine Straße in vollem Betrieb vor; nachgerechnet wird nur ein kurzes Stück.
      const soll = Math.floor(b.zeit / SCHRITT), schritte = zuletzt < 0 ? 60 : Math.max(0, Math.min(60, soll - zuletzt)); zuletzt = soll;
      const zwischen = b.zeit / SCHRITT - soll;
      b.kamera.updateMatrixWorld(); kegel.setFromProjectionMatrix(m.multiplyMatrices(b.kamera.projectionMatrix, b.kamera.matrixWorldInverse));
      u.uZeit.value = b.zeit; u.uAuge.value.copy(auge); schar.beginne();
      laeufe.forEach((l, nr) => {
        const weg = wege[nr]!, eilt = (s: number): number => { const p = weg[Math.min(weg.length - 1, Math.round(s * 2))]!; for (const f of fuesse) if (f.kraft > 0 && Math.abs(f.x - p[0]) < 1 && Math.abs(f.z - p[2]) < 1 && Math.abs(f.y - p[1]) < 1) return 1.3; return 1; };
        for (let i = 0; i < schritte; i++) l.tick(eilt);
        for (let i = 0; i < l.n; i++) {
          const s = l.vs[i]! + (l.s[i]! - l.vs[i]!) * zwischen, h = l.hin[i]!, steht = l.s[i] === l.vs[i];
          // Verschwunden, solange sie in der Ritze ist.
          if (s <= 0.02 && steht) continue;
          l.ort(s, h * l.quer[i]!, o); let [x, y, zz, fx, fy, fz] = o as [number, number, number, number, number, number]; fx *= h; fy *= h; fz *= h;
          for (const f of fuesse) if (f.kraft > 0 && Math.abs(f.y - y) < 1) { const seite = i % 3 ? h : -h, [ax, az] = weicheAus(x + (o[5]! * seite) * 0.12, zz - (o[3]! * seite) * 0.12, f.x, f.z, seite, f.kraft); if (Math.hypot(ax - f.x, az - f.z) < BOGEN * 2.1) { x = ax; zz = az; const d = Math.hypot(x - f.x, zz - f.z) || 1, nx = (x - f.x) / d, nz = (zz - f.z) / d, in2 = fx * nx + fz * nz, g = f.kraft * Math.max(0, 1 - (d - BOGEN) / BOGEN); fx -= nx * in2 * g; fz -= nz * in2 * g; } }
          kugel.center.set(x, y, zz); if (!kegel.intersectsSphere(kugel)) continue;
          const c = anzug[(i * 7 + nr) % 3]!, kletternd = Math.hypot(fx, fz) < 0.55, w = Math.atan2(zz - RIESENBAUM.z, x - RIESENBAUM.x), ox = kletternd ? Math.cos(w) : -fy * fx, oy = kletternd ? 0.1 : Math.max(0.1, Math.hypot(fx, fz)), oz = kletternd ? Math.sin(w) : -fy * fz, gross = AMEISE * (0.9 + ((i * 13) % 7) * 0.05), id = nr * 170 + i;
          gang[id] = (gang[id]! + (steht ? 0 : dt * 13)) % (Math.PI * 200);
          schar.setze(x, y, zz, gross, fx, fy, fz, gang[id]!, ox, oy, oz, l.warte[i]! > 0 ? 0.9 : 0, false, c, steht ? 0 : 1); schar.trage(l.last[i]!, x, y, zz, gross, fx, fy, fz, gang[id]!, ox, oy, oz);
        }
      });
      schar.fertig();
    },
    entsorgen() { schar.entsorgen(); zubehoer.entsorgen(); },
  };
}
