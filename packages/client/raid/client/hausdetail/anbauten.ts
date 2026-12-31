// Anbauten an den aufgewerteten Häusern: Dachrinnen, Fallrohre, Gesimse, Eckquader, Sockelleiste, Hausnummern, Klingeln, Briefkästen,
// Leuchten, Vordächer, Balkone, Kellerfenster und Kleinkram. Alles ist feste Geometrie im gemeinsamen Bauer, ausgerichtet am
// Fensterraster (raster.ts). Vor dem Setzen wird geprüft, ob an der Stelle wirklich Außenwand ist: Die Häuser stehen Wand an Wand,
// und Wandstücke können über anderen weiterlaufen.
import type { Teil, TeilUmfeld } from './index.ts';
import type { Bauer } from './bauer.ts';
import { imDetail } from './gebiet.ts';
import { abschnitte, aufWand, geschossHoehe, h21, oeffnungen, type Oeffnung, type Wand } from './raster.ts';
import { ANTHRAZIT, BETON, EDELSTAHL, MESSING, SANDSTEIN, WEISS, ZINK, type Farbe } from './stil.ts';
import { tuerFuss } from './tueren.ts';

const fr = (x: number) => x - Math.floor(x), klemm = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mal = (f: Farbe, k: number): Farbe => [f[0] * k, f[1] * k, f[2] * k];
const misch = (a: Farbe, b: Farbe, t: number): Farbe => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DUNKEL: Farbe = [0.03, 0.032, 0.035], GUSS: Farbe = [0.13, 0.13, 0.135], EMAILLE: Farbe = [0.012, 0.035, 0.14], KNOPF: Farbe = [0.75, 0.74, 0.7], MILCHGLAS: Farbe = [0.46, 0.53, 0.52];
/** Putzfarben der Hausabschnitte (PUTZ_P im Fassaden-Shader) */
const PUTZ: Farbe[] = [[0.93, 0.89, 0.8], [0.94, 0.93, 0.9], [0.9, 0.66, 0.55], [0.94, 0.76, 0.56], [0.95, 0.88, 0.62], [0.88, 0.72, 0.45], [0.86, 0.66, 0.64], [0.74, 0.8, 0.68], [0.85, 0.76, 0.62], [0.8, 0.8, 0.78], [0.92, 0.84, 0.72], [0.7, 0.4, 0.32]];

// ---------------------------------------------------------------------------------------------------------------------------------
// Umgebung: alle Wände der geladenen Kacheln in einem groben Gitter, damit nichts in Nachbarhäuser ragt
// ---------------------------------------------------------------------------------------------------------------------------------
const ZELLE = 12, gitter = new Map<number, Wand[]>(), jeKachel = new Map<string, Wand[]>(), fuss = new WeakMap<Wand, number>();
/** gebackene Teile an normalen Häusern (Balkone Art 49, Traufgesimse 35, Rohre 22, …): je Dreieck neun Zahlen Datenkoordinaten und die Art */
const gebacken = new Map<number, { p: Float32Array; art: Uint8Array; je: number[] }[]>();
let haeuser: TeilUmfeld['haeuser'] | null = null, gelaende: TeilUmfeld['hoehe'] = () => 0;
function zellen(w: Wand, rand: number, f: (k: number) => void) {
  const x1 = w.x0 + w.ux * w.L, y1 = w.y0 + w.uy * w.L, z = (a: number) => Math.floor(a / ZELLE);
  for (let i = z(Math.min(w.x0, x1) - rand); i <= z(Math.max(w.x0, x1) + rand); i++) for (let j = z(Math.min(w.y0, y1) - rand); j <= z(Math.max(w.y0, y1) + rand); j++) f(i * 100003 + j);
}
function kachelWeg(name: string) {
  for (const w of jeKachel.get(name) ?? []) zellen(w, 0, (k) => { const l = gitter.get(k), i = l?.indexOf(w) ?? -1; if (i >= 0) l!.splice(i, 1); if (l && !l.length) gitter.delete(k); });
  jeKachel.delete(name);
  for (const [k, l] of gebacken) { const r = l.filter((q) => (q as { von?: string }).von !== name); if (!r.length) gebacken.delete(k); else if (r.length !== l.length) gebacken.set(k, r); }
}
function gebackenLesen(name: string, f: Record<string, ArrayLike<number>>) {
  const ix = f.widx, P = f.wpos, A = f.wart, p: number[] = [], art: number[] = [], je = new Map<number, number[]>();
  for (let d = 0; d < ix.length; d += 3) {
    const a = ix[d]; if (A[a] < 15.5 || !imDetail(P[a * 3], -P[a * 3 + 2])) continue;
    const n = art.length; art.push(A[a]);
    for (let k = 0; k < 3; k++) { const i = ix[d + k] * 3; p.push(P[i], -P[i + 2], P[i + 1]); }
    // Zellen, die das Dreieck berührt (lange Gesimse gehen über mehrere)
    const x = [p[n * 9], p[n * 9 + 3], p[n * 9 + 6]], y = [p[n * 9 + 1], p[n * 9 + 4], p[n * 9 + 7]], z = (q: number) => Math.floor(q / ZELLE);
    for (let i = z(Math.min(...x)); i <= z(Math.max(...x)); i++) for (let j = z(Math.min(...y)); j <= z(Math.max(...y)); j++) { const s = i * 100003 + j; (je.get(s) ?? (je.set(s, []), je.get(s)!)).push(n); }
  }
  const pf = new Float32Array(p), af = new Uint8Array(art);
  for (const [k, l] of je) { const e = { p: pf, art: af, je: l, von: name }; const g = gebacken.get(k); if (g) g.push(e); else gebacken.set(k, [e]); }
}
function kachelNeu(name: string, waende: Wand[], f?: Record<string, ArrayLike<number>>) {
  kachelWeg(name); jeKachel.set(name, waende); if (f) gebackenLesen(name, f);
  for (const w of waende) { let m = Infinity; for (let i = 1; i < w.uv.length; i += 2) m = Math.min(m, w.uv[i]); fuss.set(w, m); zellen(w, 0, (k) => { const l = gitter.get(k); if (l) l.push(w); else gitter.set(k, [w]); }); }
}

/** Nachbarwand in den Koordinaten der eigenen Wand (u längs, a Abstand davor), v0..v1 = Höhenbereich, gleich = Kosinus der Normalen */
interface Nachbar { w: Wand; u0: number; a0: number; u1: number; a1: number; v0: number; v1: number; gleich: number }
/** Wandende: 0 frei, 1 läuft gerade weiter, 2 Innenecke, 3 Außenecke; k = Gehrung (Meter je Meter Vorsprung) */
interface Ecke { art: 0 | 1 | 2 | 3; k: number; w?: Wand }
type Art = 0 | 1 | 2; // 0 Altbau, 1 Nachkriegsblock, 2 modern

class Lage {
  readonly art: Art; readonly nb: Nachbar[] = []; readonly unten: number; readonly offs: Oeffnung[];
  /** schon vergebene Flächen der Wand: u0, u1, v0, v1 */
  readonly belegt: number[][] = [];
  /** gemalte Plakatgruppen (wie im Shader): daneben ausweichen, wenn es geht */
  readonly plakate: number[][] = [];
  /** gebackene Dreiecke dicht vor der Wand: u0, u1, v0, v1, a0, a1, Art */
  readonly davor: number[][] = [];
  /** Höhen gebackener Gesimse, die an den Nachbarwänden um die Ecke sitzen: [links, rechts] */
  private umEck: [number[], number[]] = [[], []];
  private gruende: number[] = [];
  constructor(readonly w: Wand) {
    this.art = w.modern ? 2 : w.block ? 1 : 0; this.unten = fuss.get(w) ?? 0; this.offs = oeffnungen(w);
    const da = new Set<Wand>([w]);
    zellen(w, 4, (k) => { for (const o of gitter.get(k) ?? []) if (!da.has(o)) {
      da.add(o);
      const lx = o.x0 - w.x0, ly = o.y0 - w.y0, u0 = lx * w.ux + ly * w.uy, a0 = lx * w.nx + ly * w.ny;
      const u1 = u0 + (o.ux * w.ux + o.uy * w.uy) * o.L, a1 = a0 + (o.ux * w.nx + o.uy * w.ny) * o.L;
      if (Math.max(u0, u1) < -4 || Math.min(u0, u1) > w.L + 4 || Math.max(a0, a1) < -0.5 || Math.min(a0, a1) > 4) continue;
      const dz = o.z0 - w.z0;
      this.nb.push({ w: o, u0, a0, u1, a1, v0: dz + (fuss.get(o) ?? 0), v1: dz + o.hoch, gleich: o.nx * w.nx + o.ny * w.ny });
    } });
    if (!w.neben) for (const q of abschnitte(w)) if (fr(q.s * 59.1) < 0.14) for (let c = 0; c * 2.6 < q.L; c++) if (h21(c, q.s * 37) < 0.5) this.plakate.push([q.u0 + c * 2.6 + 0.05, q.u0 + c * 2.6 + 2.5, 1.0, 1.75]);
    const schon = new Set<number>(), quellen: Float32Array[] = [];
    zellen(w, 1, (k) => { for (const g of gebacken.get(k) ?? []) {
      let nr = quellen.indexOf(g.p); if (nr < 0) nr = quellen.push(g.p) - 1;
      for (const d of g.je) {
        if (schon.has(nr * 1e6 + d)) continue; schon.add(nr * 1e6 + d);
        const q = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity, g.art[d]];
        for (let i = d * 9; i < d * 9 + 9; i += 3) { const dx = g.p[i] - w.x0, dy = g.p[i + 1] - w.y0, u = dx * w.ux + dy * w.uy, a = dx * w.nx + dy * w.ny, v = g.p[i + 2] - w.z0;
          q[0] = Math.min(q[0], u); q[1] = Math.max(q[1], u); q[2] = Math.min(q[2], v); q[3] = Math.max(q[3], v); q[4] = Math.min(q[4], a); q[5] = Math.max(q[5], a); }
        if (q[6] === 35 && q[5] < 0.35 && q[4] < -0.3) { if (q[0] > w.L - 0.05 && q[1] > w.L + 0.25 && q[0] < w.L + 0.5) this.umEck[1].push(q[3]); else if (q[1] < 0.05 && q[0] < -0.25 && q[1] > -0.5) this.umEck[0].push(q[3]); }
        if (q[4] > -0.15 && q[5] > 0.02 && q[5] < 1.9 && q[1] > -0.05 && q[0] < w.L + 0.05) this.davor.push(q);
      }
    } });
    for (let i = 0; i <= 4; i++) this.gruende.push(gelaende(w.x0 + (w.ux * w.L * i) / 4 + w.nx * 0.15, w.y0 + (w.uy * w.L * i) / 4 + w.ny * 0.15) - w.z0);
    for (const o of this.offs) if (o.art !== 'tuerBild') { const r = o.b / 2 + (o.laeden ? o.b / 2 + 0.16 : 0.26); this.belegt.push([o.u - r, o.u + r, o.v - 0.28, o.v + o.h + 0.28]); }
  }
  /** Geländehöhe über dem Wandfuß (aus fünf Stützstellen) */
  boden(u: number) { const t = klemm((u / this.w.L) * 4, 0, 3.999), i = Math.floor(t); return this.gruende[i] + (this.gruende[i + 1] - this.gruende[i]) * (t - i); }
  /** freie Tiefe vor dem Wandpunkt bis 4 m; 0 = dort steht ein anderes Haus */
  luft(u: number, v: number) {
    let best = 4, innen = false;
    for (const n of this.nb) {
      if (v < n.v0 || v > n.v1 || Math.abs(n.u1 - n.u0) < 1e-3) continue;
      const t = (u - n.u0) / (n.u1 - n.u0); if (t < 0 || t > 1) continue;
      const a = n.a0 + (n.a1 - n.a0) * t; if (a < (n.gleich < 0 ? -0.35 : 0.03)) continue;
      if (a < best) { best = a; innen = n.gleich > 0; }
    }
    return innen ? 0 : Math.max(0, best);
  }
  /** Ragt keine andere Wand in den Kasten vor der Wand? */
  frei(u0: number, u1: number, v0: number, v1: number, tief: number) {
    for (const n of this.nb) {
      if (n.v1 < v0 + 0.05 || n.v0 > v1 - 0.05) continue;
      const ab = n.gleich < -0.5 ? -0.35 : 0.04, da = n.a1 - n.a0; let t0 = 0, t1 = 1;
      if (Math.abs(da) < 1e-4) { if (n.a0 < ab || n.a0 > tief) continue; }
      else { const p = (ab - n.a0) / da, q = (tief - n.a0) / da; t0 = Math.max(0, Math.min(p, q)); t1 = Math.min(1, Math.max(p, q)); if (t0 >= t1) continue; }
      const x = n.u0 + (n.u1 - n.u0) * t0, y = n.u0 + (n.u1 - n.u0) * t1;
      if (Math.max(x, y) > u0 && Math.min(x, y) < u1) return false;
    }
    return true;
  }
  /** wie weit gebackene Teile in diesem Wandstück vorstehen (0 = keine) */
  vor(u0: number, u1: number, v0: number, v1: number, ab = 0) { let m = 0; for (const q of this.davor) if (q[1] > u0 && q[0] < u1 && q[3] > v0 && q[2] < v1 && q[4] >= ab) m = Math.max(m, q[5]); return m; }
  /** Hat die Wand um die Ecke auch ein gebackenes Traufgesims? Sonst passt die Gehrung nicht */
  gesimsUmEck(ende: 0 | 1, v: number) { return this.umEck[ende].some((q) => Math.abs(q - v) < 0.4); }
  /** Fläche der Wand noch nicht vergeben, auf der Wand und mindestens 1 m freie Luft davor */
  platz(u0: number, u1: number, v0: number, v1: number, auchPlakat = true) {
    if (u0 < 0.08 || u1 > this.w.L - 0.08 || v0 < this.boden((u0 + u1) / 2) + 0.05) return false;
    for (const q of this.belegt) if (u1 > q[0] && u0 < q[1] && v1 > q[2] && v0 < q[3]) return false;
    if (!auchPlakat) for (const q of this.plakate) if (u1 > q[0] && u0 < q[1] && v1 > q[2] && v0 < q[3]) return false;
    if (this.vor(u0, u1, v0, v1)) return false;
    return aufWand(this.w, u0, v1) && aufWand(this.w, u1, v1) && aufWand(this.w, (u0 + u1) / 2, v0) && this.luft((u0 + u1) / 2, (v0 + v1) / 2) >= 1;
  }
  belege(u0: number, u1: number, v0: number, v1: number) { this.belegt.push([u0, u1, v0, v1]); }
  /** Was kommt am Wandende (0 = links bei u 0, 1 = bei u L) in Höhe v? Reihenhaus vor Innenecke vor Außenecke */
  ecke(ende: 0 | 1, v: number): Ecke {
    const uE = ende ? this.w.L : 0, r = ende ? 1 : -1; let e: Ecke = { art: 0, k: 0 };
    for (const n of this.nb) {
      if (v < n.v0 - 0.05 || v > n.v1 + 0.05) continue;
      const vorn = Math.hypot(n.u0 - uE, n.a0) < 0.08; if (!vorn && Math.hypot(n.u1 - uE, n.a1) >= 0.08) continue;
      const du = (vorn ? n.u1 - n.u0 : n.u0 - n.u1) * r, da = vorn ? n.a1 - n.a0 : n.a0 - n.a1, l = Math.hypot(du, da); if (l < 0.02 || n.gleich < -0.97) continue;
      const art = Math.abs(da) < 0.06 * l ? (du > 0 && n.gleich > 0.9 ? 1 : 0) : da > 0 ? 2 : 3; if (!art) continue;
      // Hauswände schauen nach außen: bei einer Außenecke zeigt die Nachbarnormale vom Haus weg, sonst gehört sie zum Nachbarhaus
      const nu = (n.w.nx * this.w.ux + n.w.ny * this.w.uy) * r; if ((art === 3 && nu < 0.05) || (art === 2 && nu > -0.05)) continue;
      if (!e.art || art < e.art) e = { art: art as 1 | 2 | 3, k: Math.min(1.6, Math.sqrt(Math.max(0, 1 - n.gleich) / (1.0001 + n.gleich))) * (art === 2 ? -1 : art === 3 ? 1 : 0), w: n.w };
    }
    return e;
  }
  /** Bereiche längs der Wand, in denen es sie in Höhe v gibt (Giebel werden nach oben schmaler) */
  breite(v: number): [number, number][] {
    const t = this.w.uv, st: [number, number][] = [];
    for (let i = 0; i < t.length; i += 6) {
      let a = Infinity, b = -Infinity;
      for (let k = 0; k < 6; k += 2) { const u = t[i + k], q = t[i + k + 1], x = t[i + (k + 2) % 6], y = t[i + (k + 3) % 6];
        if ((q - v) * (y - v) <= 0 && Math.abs(q - y) > 1e-5) { const s = u + (x - u) * (v - q) / (y - q); a = Math.min(a, s); b = Math.max(b, s); } }
      if (b - a > 1e-3) st.push([a, b]);
    }
    return vereint(st);
  }
  /** waagerechte Oberkanten, über denen die Wand aufhört und das Dach beginnt */
  traufen(): { u0: number; u1: number; v: number }[] {
    const t = this.w.uv, je = new Map<number, [number, number][]>(), aus: { u0: number; u1: number; v: number }[] = [];
    for (let i = 0; i < t.length; i += 6) for (let k = 0; k < 3; k++) {
      const a = i + k * 2, b = i + ((k + 1) % 3) * 2, c = i + ((k + 2) % 3) * 2;
      if (Math.abs(t[a + 1] - t[b + 1]) > 0.03 || t[c + 1] > t[a + 1] - 0.02 || t[a + 1] < 1.8) continue;
      const v = Math.round(t[a + 1] * 20) / 20; (je.get(v) ?? (je.set(v, []), je.get(v)!)).push([Math.min(t[a], t[b]), Math.max(t[a], t[b])]);
    }
    for (const [v, l] of je) for (const [a, b] of vereint(l)) {
      if (b - a < 0.25) continue;
      const n = Math.max(1, Math.round((b - a) / 0.6)), gut = (u: number) => {
        if (aufWand(this.w, u, v + 0.12) || this.luft(u, v - 0.1) < 0.45 || this.luft(u, v + 0.1) < 0.45) return false;
        for (const q of this.nb) if (q.gleich > 0.9 && Math.abs(q.a0) < 0.07 && Math.abs(q.a1) < 0.07) { const x = (u - q.u0) / (q.u1 - q.u0) * q.w.L; if (x > 0 && x < q.w.L && aufWand(q.w, x, v + 0.12 + this.w.z0 - q.w.z0)) return false; }
        return true;
      };
      let s = -1;
      for (let i = 0; i <= n; i++) { const g = i < n && gut(a + ((i + 0.5) / n) * (b - a)); if (g && s < 0) s = i; else if (!g && s >= 0) { aus.push({ u0: a + (s / n) * (b - a), u1: a + (i / n) * (b - a), v }); s = -1; } }
    }
    return aus;
  }
}
function vereint(l: [number, number][]) {
  l.sort((a, b) => a[0] - b[0]); const aus: [number, number][] = [];
  for (const [a, b] of l) { const z = aus[aus.length - 1]; if (z && a <= z[1] + 0.02) z[1] = Math.max(z[1], b); else aus.push([a, b]); }
  return aus;
}
/** Bereiche abzüglich gesperrter Stücke */
function ohne(l: [number, number][], weg: [number, number][]) {
  let aus = l;
  for (const [a, b] of weg) aus = aus.flatMap(([x, y]): [number, number][] => (b <= x || a >= y ? [[x, y]] : ([[x, a], [b, y]] as [number, number][]).filter((q) => q[1] - q[0] > 0.05)));
  return aus;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Zeichenhilfen in Wandkoordinaten (u, v, a)
// ---------------------------------------------------------------------------------------------------------------------------------
type P3 = [number, number, number];
class Stift {
  /** +1: u läuft von vorn gesehen nach rechts */
  readonly r: number;
  constructor(readonly w: Wand, readonly b: Bauer) { this.r = w.ux * w.ny - w.uy * w.nx < 0 ? 1 : -1; }
  p(u: number, v: number, a: number) { const w = this.w; return [w.x0 + w.ux * u + w.nx * a, w.y0 + w.uy * u + w.ny * a, w.z0 + v]; }
  /** Viereck, von außen gesehen gegen den Uhrzeigersinn, wenn u nach rechts läuft */
  vier(a: P3, b: P3, c: P3, d: P3, f: Farbe, rau = 0.8, metall = 0) {
    // fallen zwei Ecken zusammen, so drehen, dass die erste eigene Nachbarn hat (sonst liefert der Bauer eine Nullnormale)
    const eins = (x: P3, y: P3) => Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 1e-5;
    if (eins(a, b)) [a, b, c, d] = [c, d, a, b]; else if (eins(b, c)) [a, b, c, d] = this.r > 0 ? [a, b, c, d] : [b, c, d, a]; else if (eins(c, d) || eins(a, d)) [a, b, c, d] = this.r > 0 ? (eins(a, d) ? [b, c, d, a] : [a, b, c, d]) : (eins(c, d) ? [b, c, d, a] : [c, d, a, b]);
    const A = this.p(...a), B = this.p(...b), C = this.p(...c), D = this.p(...d);
    if (this.r > 0) this.b.viereck(A, B, C, D, f, rau, metall); else this.b.viereck(D, C, B, A, f, rau, metall);
  }
  feld(u0: number, u1: number, v0: number, v1: number, a: number, f: Farbe, rau = 0.8, metall = 0) { this.vier([u0, v0, a], [u1, v0, a], [u1, v1, a], [u0, v1, a], f, rau, metall); }
  kasten(u0: number, u1: number, v0: number, v1: number, a0: number, a1: number, f: Farbe, rau = 0.8, metall = 0, weg = 'r') { this.b.quader(this.w, u0, u1, v0, v1, a0, a1, f, rau, metall, weg); }
  rohr(a: P3, b: P3, r: number, f: Farbe, rau = 0.45, metall = 0.25, ecken = 6) { this.b.rohr(this.p(...a), this.p(...b), r, f, rau, metall, ecken); }
  /** Leiste mit Querschnitt pkt (Abstand a, Höhe v; von unten über vorn nach oben) von u0 bis u1; k0/k1 = Gehrung an den Enden, deckel = Enden schließen */
  leiste(pkt: [number, number][], u0: number, u1: number, k0: number, k1: number, deckel0: boolean, deckel1: boolean, f: Farbe | Farbe[], rau = 0.85, metall = 0) {
    const far = (i: number) => (Array.isArray(f[0]) ? (f as Farbe[])[Math.min(i, f.length - 1)] : (f as Farbe));
    const mitte = (u0 + u1) / 2, A = pkt.map(([a, v]): P3 => [Math.min(mitte, u0 - k0 * a), v, a]), B = pkt.map(([a, v]): P3 => [Math.max(mitte, u1 + k1 * a), v, a]), n = pkt.length;
    for (let i = 0; i + 1 < n; i++) if (B[i][0] - A[i][0] + B[i + 1][0] - A[i + 1][0] > 1e-4) this.vier(A[i], B[i], B[i + 1], A[i + 1], far(i), rau, metall);
    if (!deckel0 && !deckel1) return;
    // Deckel als Fächer; springt der Querschnitt zurück, als Streifen bis zur Wand
    let rund = true; for (let i = 0; i < n; i++) { const [x, y, z] = [pkt[i], pkt[(i + 1) % n], pkt[(i + 2) % n]]; if ((y[0] - x[0]) * (z[1] - y[1]) - (y[1] - x[1]) * (z[0] - y[0]) < -1e-7) rund = false; }
    const f0 = far(0), P = (q: P3[], i: number, a = pkt[i][0]): P3 => [q[i][0], pkt[i][1], a];
    if (rund) for (let i = 1; i + 1 < n; i += 2) { const z = Math.min(i + 2, n - 1);
      if (deckel1) this.vier(B[i], B[0], B[z], B[i + 1], f0, rau, metall);
      if (deckel0) this.vier(A[i], A[i + 1], A[z], A[0], f0, rau, metall); }
    else for (let i = 0; i + 1 < n; i++) if (pkt[i + 1][1] - pkt[i][1] > 1e-3) {
      if (deckel1) this.vier(P(B, i, 0), P(B, i + 1, 0), B[i + 1], B[i], f0, rau, metall);
      if (deckel0) this.vier(A[i], A[i + 1], P(A, i + 1, 0), P(A, i, 0), f0, rau, metall); }
  }
  /** flacher Strich zwischen zwei Punkten */
  strich(u0: number, v0: number, u1: number, v1: number, d: number, a: number, f: Farbe, rau = 0.5) {
    const l = Math.hypot(u1 - u0, v1 - v0) || 1, x = ((u1 - u0) / l) * d / 2, y = ((v1 - v0) / l) * d / 2;
    this.vier([u0 - x + y, v0 - y - x, a], [u1 + x + y, v1 + y - x, a], [u1 + x - y, v1 + y + x, a], [u0 - x - y, v0 - y + x, a], f, rau);
  }
}

/** Ziffern als Strichzüge im Einheitskasten */
const ZIFFER: number[][][] = [
  [[0.25, 0, 0.75, 0, 1, 0.22, 1, 0.78, 0.75, 1, 0.25, 1, 0, 0.78, 0, 0.22, 0.25, 0]], [[0.15, 0.76, 0.6, 1, 0.6, 0]], [[0, 0.8, 0.25, 1, 0.75, 1, 1, 0.8, 1, 0.6, 0, 0, 1, 0]],
  [[0, 1, 1, 1, 0.45, 0.6, 0.8, 0.58, 1, 0.42, 1, 0.18, 0.75, 0, 0.2, 0, 0, 0.14]], [[0.72, 0, 0.72, 1, 0, 0.3, 1, 0.3]], [[0.95, 1, 0.12, 1, 0.06, 0.55, 0.7, 0.6, 1, 0.42, 1, 0.18, 0.75, 0, 0.2, 0, 0, 0.14]],
  [[0.85, 1, 0.3, 0.75, 0, 0.36, 0, 0.18, 0.25, 0, 0.75, 0, 1, 0.18, 1, 0.38, 0.75, 0.56, 0.1, 0.5]], [[0, 1, 1, 1, 0.35, 0]],
  [[0.25, 0.54, 0, 0.7, 0, 0.85, 0.25, 1, 0.75, 1, 1, 0.85, 1, 0.7, 0.75, 0.54, 0.25, 0.54, 0, 0.36, 0, 0.16, 0.25, 0, 0.75, 0, 1, 0.16, 1, 0.36, 0.75, 0.54]],
  [[0.15, 0, 0.7, 0.25, 1, 0.64, 1, 0.82, 0.75, 1, 0.25, 1, 0, 0.82, 0, 0.62, 0.25, 0.44, 0.9, 0.5]],
];
function zahlMalen(z: Stift, n: number, uM: number, v: number, h: number, a: number, f: Farbe) {
  const s = String(n), b = h * 0.52, l = h * 0.24, ganz = s.length * b + (s.length - 1) * l;
  for (let i = 0; i < s.length; i++) for (const zug of ZIFFER[+s[i]]) for (let k = 0; k + 3 < zug.length; k += 2) {
    const x = -ganz / 2 + i * (b + l);
    z.strich(uM + z.r * (x + zug[k] * b), v + zug[k + 1] * h, uM + z.r * (x + zug[k + 2] * b), v + zug[k + 3] * h, h * 0.15, a, f);
  }
}

/** Hausnummer 1..60: läuft längs der Straße hoch, gegenüberliegende Seiten gerade/ungerade; geeicht, damit der Brauweg 16 stimmt */
function hausnummer(w: Wand, u: number, haus = -1) {
  let x = w.x0 + w.ux * u, y = w.y0 + w.uy * u, nx = w.nx, ny = w.ny;
  // gehört die Wand zu einem begehbaren Haus, gilt dessen echte Tür – sonst hätte die Hintertür eine andere Nummer
  const h = haus >= 0 ? haus : haeuser?.bei(x - nx * 0.6, y - ny * 0.6) ?? -1;
  if (h >= 0 && haeuser) { const t = haeuser.tuerVon(h); if (Math.abs(t.nx * nx + t.ny * ny) > 0.8) { x = t.x; y = t.y; nx = -t.nx; ny = -t.ny; } }
  const seite = nx * 0.9828 + ny * 0.1846 < 0, r = seite ? 1 : -1; // Front nach Westen: gerade
  const lauf = (-ny * r * (x + 767.7) + nx * r * (y + 154.7)) / 13;
  const k = ((Math.round(lauf) + 7) % 30 + 30) % 30;
  return 2 * k + (seite ? 2 : 1);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Balkone (auch von fensterteile.ts gefragt: vor einem Balkon kein Brüstungsgitter am Fenster)
// ---------------------------------------------------------------------------------------------------------------------------------
interface Balkon { u0: number; u1: number; v: number; o: Oeffnung[] }
const balkonPlan = new WeakMap<Wand, Balkon[]>(), gebackeneBalkone = new WeakMap<Wand, number[][]>();
function balkone(l: Lage): Balkon[] {
  const w = l.w, da = balkonPlan.get(w); if (da) return da;
  const aus: Balkon[] = [], alte = l.davor.filter((q) => q[6] === 49 && q[5] > 0.7 && q[2] > 2.2 && q[5] - q[4] < 0.03 && q[3] - q[2] > 0.6 && q[1] - q[0] > 1.5); balkonPlan.set(w, aus);
  // An vielen Blocks hängen schon gebackene Balkone (je Brüstung zwei Dreiecke mit gleichem Umriss)
  if (alte.length) { 
    const je = new Map<string, number[]>();
    for (const q of alte) { const k = `${Math.round(q[0] + q[1])},${Math.round(q[2] * 3)}`, x = je.get(k); if (!x || x[5] < q[5]) je.set(k, q); }
    gebackeneBalkone.set(w, [...je.values()]); return aus;
  }
  // Balkone hängen an der Sonnenseite: Süden bis Westen
  if (!w.block || w.laden || w.L < 6 || w.hoch < 5 || l.unten > 0.5 || fr(w.s * 19.7) > 0.62 || w.nx * -0.6 + w.ny * -0.8 < 0.15) return aus;
  const g = geschossHoehe(w, w.s), os = l.offs.filter((o) => o.stock > 0 && o.art === 'fenster');
  const spalten = [...new Set(os.map((o) => o.spalte))].sort((a, b) => a - b); if (spalten.length < 2) return aus;
  const takt = spalten.length > 5 ? 3 : 2, ab = Math.floor(fr(w.s * 31.9) * takt);
  const tuer = [...w.tueren.map((t) => t.u), ...l.offs.filter((o) => o.art === 'tuerBild').map((o) => o.u)];
  for (const sp of spalten) {
    if (sp % takt !== ab) continue;
    for (const o of os) {
      if (o.spalte !== sp) continue;
      const hb = Math.max(o.b / 2 + 0.22, Math.min(1.35, o.b / 2 + 0.55)), u0 = o.u - hb, u1 = o.u + hb, v = o.stock * g;
      if (tuer.some((t) => Math.abs(t - o.u) < hb + 1) || u0 < 0.25 || u1 > w.L - 0.25 || v - Math.max(l.boden(u0), l.boden(u1)) < 2.45 || v + 2.2 > w.hoch + 0.3) continue;
      if (!l.frei(u0 - 0.15, u1 + 0.15, v - 0.3, v + 1.4, 3) || l.luft(o.u, v + 0.5) < 3) continue;
      aus.push({ u0, u1, v, o: [o] });
    }
  }
  return aus;
}
/** steht vor diesem Fenster ein Balkon? */
export function balkonAn(w: Wand, o: Oeffnung): boolean {
  if (o.stock < 1) return false;
  let p = balkonPlan.get(w); if (!p) p = balkone(new Lage(w));
  if (gebackeneBalkone.get(w)?.some((q) => q[0] < o.u + o.b / 2 && q[1] > o.u - o.b / 2 && q[2] < o.v + 0.2 && q[3] > o.v - 0.6)) return true;
  return p.some((q) => q.o.some((x) => x.spalte === o.spalte && x.stock === o.stock));
}
/** Die gebackenen Balkone sind glatte Kästen: Handlauf, Plattenstöße und Abtropfblech dazu */
function balkonSchmuck(z: Stift, l: Lage, q: number[]) {
  const [u0, u1, v0, v1, , a] = q, f = l.art === 2 ? ANTHRAZIT : fr(l.w.s * 77.7) < 0.5 ? mal(ZINK, 0.8) : [0.16, 0.16, 0.17] as Farbe, d = 0.12;
  z.kasten(u0 - 0.018, u1 + 0.018, v1 - 0.012, v1 + 0.04, a - d, a + 0.018, f, 0.5, 0, 'u');
  for (const [x, y] of [[u0 - 0.018, u0 + d], [u1 - d, u1 + 0.018]]) z.kasten(x, y, v1 - 0.012, v1 + 0.04, 0, a - d, f, 0.5, 0, 'ru');
  z.kasten(u0 - 0.014, u1 + 0.014, v0 - 0.03, v0 + 0.012, a, a + 0.014, mal(ZINK, 0.9), 0.5); for (const [x, y] of [[u0 - 0.014, u0], [u1, u1 + 0.014]]) z.kasten(x, y, v0 - 0.03, v0 + 0.012, 0.02, a, mal(ZINK, 0.9), 0.5, 0, 'r');
  z.leiste([[0, v0 - 0.166], [a + 0.002, v0 - 0.166]], u0, u1, 0, 0, false, false, mal(BETON, 1.25), 0.95); // Unterseite: deckt den schrägen Streifen des gebackenen Kastens ab
  const n = Math.max(2, Math.round((u1 - u0) / 1.1));
  for (let i = 1; i < n; i++) { const u = u0 + ((u1 - u0) * i) / n; z.feld(u - 0.007, u + 0.007, v0 + 0.012, v1 - 0.012, a + 0.003, DUNKEL, 0.9); }
  for (const u of [u0 + 0.1, u1 - 0.1]) for (const v of [v0 + 0.16, v1 - 0.12]) z.kasten(u - 0.014, u + 0.014, v - 0.014, v + 0.014, a, a + 0.008, mal(ZINK, 0.8), 0.4, 0, 'r'); // Schrauben
}
function balkonBauen(z: Stift, l: Lage, q: Balkon) {
  const { u0, u1, v } = q, T = 1.2, modern = l.art === 2, s = l.w.s, bs = fr(s * 41.3), o = v - 0.02, plan = fr(s * 77.7);
  z.leiste([[0, o - 0.17], [T, o - 0.15], [T, o], [0, o + 0.01]], u0, u1, 0, 0, true, true, [mal(BETON, 1.25), mal(BETON, 1.4), mal(BETON, 0.9)], 0.9);
  if (!modern) z.kasten(u0 - 0.005, u1 + 0.005, o - 0.035, o + 0.012, T - 0.02, T + 0.02, ZINK, 0.5, 0.2); // Abtropfblech
  const h = o + 1.0, st = modern ? ANTHRAZIT : plan < 0.5 ? ZINK : mal(WEISS, 0.8), I = 0.05;
  // Handlauf und Eckpfosten
  z.kasten(u0 + I - 0.02, u1 - I + 0.02, h - 0.04, h, T - I - 0.025, T - I + 0.025, st, 0.45, 0.2, '');
  for (const u of [u0 + I, u1 - I]) {
    z.kasten(u - 0.02, u + 0.02, h - 0.04, h, 0, T - I, st, 0.45, 0.2, 'r');
    z.kasten(u - 0.02, u + 0.02, o, h - 0.04, T - I - 0.02, T - I + 0.02, st, 0.45, 0.2, 'uo');
  }
  if (modern ? plan < 0.55 : plan < 0.6) {
    // Brüstung aus Platten: Block farbig wie das gemalte Brüstungsband, modern Milchglas
    const f: Farbe = modern ? MILCHGLAS : bs < 0.22 ? [0.5, 0.57, 0.61] : bs < 0.42 ? [0.72, 0.61, 0.42] : [0.6, 0.58, 0.53], rau = modern ? 0.15 : 0.75, d = modern ? 0.014 : 0.03, vu = o + 0.09, vo = h - 0.09, a = T - I;
    const n = Math.max(1, Math.round((u1 - u0) / 1.1)), feld = (u1 - u0 - 2 * I - 0.04) / n;
    for (let i = 0; i < n; i++) z.kasten(u0 + I + 0.03 + i * feld, u0 + I + 0.01 + (i + 1) * feld, vu, vo, a - d / 2, a + d / 2, f, rau, 0, '');
    for (const u of [u0 + I, u1 - I]) z.kasten(u - d / 2, u + d / 2, vu, vo, 0.06, a - 0.03, f, rau, 0, '');
  } else {
    // Stabgeländer: dreikantige Stäbe, weil man sie auch von innen und unten sieht
    const stab = (u: number, a: number) => z.rohr([u, o + 0.08, a], [u, h - 0.03, a], 0.011, st, 0.5, 0.2, 3), n = Math.round((u1 - u0 - 2 * I) / 0.13), m = Math.round((T - I) / 0.14);
    for (let i = 1; i < n; i++) stab(u0 + I + ((u1 - u0 - 2 * I) * i) / n, T - I);
    for (let i = 0; i < m; i++) for (const u of [u0 + I, u1 - I]) stab(u, 0.04 + ((T - I - 0.04) * i) / m);
    z.kasten(u0 + I, u1 - I, o + 0.06, o + 0.09, T - I - 0.012, T - I + 0.012, st, 0.5, 0.2, '');
    for (const u of [u0 + I, u1 - I]) z.kasten(u - 0.012, u + 0.012, o + 0.06, o + 0.09, 0, T - I, st, 0.5, 0.2, 'r');
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Wandschmuck: Sockelleiste, Gesimse, Eckquader
// ---------------------------------------------------------------------------------------------------------------------------------
interface Teilstueck { u0: number; L: number; s: number; nr: number }
/** Putzfarbe eines Hausabschnitts ohne Rauschen, wie im Shader */
const putzFarbe = (w: Wand, q: Teilstueck): Farbe => mal(q.nr ? PUTZ[Math.floor(fr(q.s * 37.3) * 12)] : w.farbe, 0.96);
/** Enden einer Leiste: geht sie am Nachbarn weiter (gleiches Haus), bekommt sie eine Gehrung, sonst einen Deckel */
function enden(l: Lage, a: number, b: number, v: number, weiter: (o: Wand) => boolean): [number, number, boolean, boolean] {
  const e = ([0, 1] as const).map((i) => ((i ? Math.abs(b - l.w.L) : Math.abs(a)) < 0.03 ? l.ecke(i, v) : { art: 0, k: 0 } as Ecke));
  const an = e.map((q) => !!q.w && weiter(q.w));
  return [an[0] ? e[0].k : 0, an[1] ? e[1].k : 0, !an[0] && e[0].art !== 2, !an[1] && e[1].art !== 2];
}
function schmuck(z: Stift, l: Lage, q: Teilstueck, tuerU: { u: number; hb: number }[]) {
  const w = l.w, s = q.s, g = geschossHoehe(w, s), putz = putzFarbe(w, q), a0 = q.u0, a1 = q.u0 + q.L;
  if (w.fw || w.neben) return;
  const zu = (l2: [number, number][]) => l2.map(([a, b]): [number, number] => [Math.max(a, a0), Math.min(b, a1)]).filter(([a, b]) => b - a > 0.1);
  const offen = (l2: [number, number][], v: number) => l2.filter(([a, b]) => l.luft((a + b) / 2, v) > 0.3);
  // Sockel: nur die Abdeckleiste, die Fläche darunter malt der Wand-Shader (Absprache mit „wand“)
  if (!w.laden && !w.rasterF && l.unten < 0.1) {
    const weg: [number, number][] = [...tuerU.map((t): [number, number] => [t.u - t.hb - 0.08, t.u + t.hb + 0.08]), ...l.offs.filter((o) => o.v - 0.2 < 0.6 && o.stock === 0 && o.art !== 'tuerBild').map((o): [number, number] => [o.u - o.b / 2 - 0.15, o.u + o.b / 2 + 0.15])];
    const f: Farbe = w.modern ? [0.3, 0.31, 0.32] : fr(s * 9.1) >= 0.5 ? [0.62, 0.42, 0.36] : [0.5, 0.45, 0.4], t = w.modern ? 0.016 : 0.03, gleich = (o: Wand) => !o.fw && !o.neben && !o.laden && !o.rasterF && o.s === w.s;
    for (const [a, b] of offen(ohne(zu(l.breite(0.5)), weg), 0.5)) {
      if (l.boden((a + b) / 2) > 0.46) continue;
      const [k0, k1, d0, d1] = enden(l, a, b, 0.5, gleich);
      z.leiste(w.modern ? [[0, 0.53], [t, 0.53], [t, 0.555], [0, 0.56]] : [[0, 0.46], [t, 0.475], [t, 0.53], [0, 0.56]], a, b, k0, k1, d0, d1, mal(f, w.modern ? 1 : 1.02), 0.88);
    }
  }
  // Stockwerksgesimse, dort wo der Shader sie malt. Beim Block verdeckt sie meist das Brüstungsband
  if (!w.modern && !w.rasterF && (fr(s * 5.3) > 0.35 || w.ziegel) && !(w.block && fr(s * 41.3) < 0.7)) {
    const hell = (putz[0] + putz[1] + putz[2]) / 3 > 0.72, f: Farbe = w.ziegel ? [0.86, 0.8, 0.68] : hell ? [putz[0] * 0.93, putz[1] * 0.91, putz[2] * 0.86] : misch(putz, [0.94, 0.91, 0.85], 0.55);
    for (let n = w.laden ? 2 : 1; n * g + 0.24 < w.hoch - 0.6; n++) {
      const v = n * g; if (v < l.unten) continue;
      for (const [a, b] of offen(zu(l.breite(v + 0.2)), v + 0.1)) {
        if (l.vor(a + 0.1, b - 0.1, v, v + 0.24)) continue;
        const [k0, k1, d0, d1] = enden(l, a, b, v + 0.1, (o) => !o.fw && !o.neben && o.s === w.s && o.L > 0.3);
        z.leiste([[0, v + 0.03], [0.022, v + 0.05], [0.022, v + 0.165], [0.045, v + 0.185], [0.045, v + 0.225], [0, v + 0.24]], a, b, k0, k1, d0, d1, [mal(f, 0.85), f, mal(f, 0.9), mal(f, 1.06), f], 0.85);
      }
    }
  }
  // Eckquader im Wechsel lang/kurz
  if (!w.ziegel && !w.rasterF && !w.block && !w.foto && fr(s * 37.9) < 0.45 && q.L > 4) {
    const sand = fr(s * 41.7) < 0.5;
    for (const ende of [0, 1] as const) {
      const rand = Math.abs(ende ? a1 - w.L : a0) < 0.01;
      for (let n = 0; 0.55 + n * 0.42 < w.hoch; n++) {
        const v0 = 0.55 + n * 0.42 + 0.03, v1 = v0 + 0.375, b = (n % 2 ? 0.38 : 0.62) - 0.045, vm = (v0 + v1) / 2;
        const a = ende ? a1 - b : a0, e = ende ? a1 : a0 + b; if (v1 < l.unten || v1 < l.boden(a) + 0.1) continue;
        if (v1 > w.hoch - 0.2 || !aufWand(w, a + 0.02, v1) || !aufWand(w, e - 0.02, v1) || !aufWand(w, a + 0.02, v0) || l.luft((a + e) / 2, vm) < 0.3 || l.vor(a + 0.02, e - 0.02, v0, v1)) continue;
        if (tuerU.some((t) => e > t.u - t.hb - 0.32 && a < t.u + t.hb + 0.32)) continue;
        const [k0, k1, d0, d1] = rand ? enden(l, a, e, vm, (o) => o.s === w.s && !o.fw && !o.neben && o.L > 4) : [0, 0, true, true];
        const dunkel = 0.6 + 0.4 * klemm(v0 / 1.4, 0, 1), f = mal(sand ? [0.66, 0.58, 0.48] : misch(putz, [0.95, 0.93, 0.88], 0.5), (0.9 + 0.12 * h21(n + ende * 7.3, s * 91)) * (sand ? 1 : dunkel));
        // oben nur dort eine Fläche, wo man draufsehen kann
        const pkt: [number, number][] = [[0, v0], [0.024, v0 + 0.012], [0.024, v1 - 0.012], [0, v1]]; if (v0 > 2.6) pkt.pop();
        z.leiste(pkt, a, e, k0, k1, d0, d1, f, 0.86);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Dachrinnen und Fallrohre
// ---------------------------------------------------------------------------------------------------------------------------------
/** Hat das Haus ein geneigtes Dach? Am Block/Modernbau nur, wenn an einem Wandende ein Giebel steht, sonst Flachdach mit Blechkante */
const geneigt = (l: Lage, v: number) => (!l.w.block && !l.w.neben && !l.w.rasterF) || ([0, 1] as const).some((e) => { const q = l.ecke(e, v - 0.3); return !!q.w && q.w.giebel; });
function dachkante(z: Stift, l: Lage, tuerU: { u: number; hb: number }[]) {
  const w = l.w, alt = l.art === 0, f = l.art === 2 ? ANTHRAZIT : l.art === 1 && fr(w.s * 13.1) < 0.4 ? mal(WEISS, 0.85) : ZINK, met = 0;
  if (w.giebel) return;
  // aR/vR = Mitte und Oberkante der Rinne, vU = Unterkante des Gesimses davor (dort biegt das Fallrohr aus)
  const kanten = l.traufen().map((k) => ({ ...k, ...gebackenesGesims(l, k), aR: 0, vR: k.v }));
  for (const q of kanten) {
    const { u0, u1, v, tief, vo, vu, kasten: alteRinne } = q, dach = geneigt(l, v);
    let [k0, k1, d0, d1] = enden(l, u0, u1, v - 0.05, (o) => !o.giebel && Math.abs(o.z0 + o.hoch - w.z0 - v) < 0.12 && o.neben === w.neben);
    if (k0 > 0 && l.gesimsUmEck(0, v) !== tief > 0.2) { k0 = 0; d0 = true; } if (k1 > 0 && l.gesimsUmEck(1, v) !== tief > 0.2) { k1 = 0; d1 = true; }
    if (tief > 0.2) {
      // Das gebackene Gesims endet stumpf an der Hausecke und ist zwischen den Stufen von unten offen: eigenes Profil mit Gehrung darüberziehen
      const st = Math.min(vu + 0.18, vo - 0.1), t = tief + 0.004, f: Farbe = [0.88, 0.81, 0.68];
      z.leiste([[0, vu - 0.06], [0.05, vu - 0.045], [0.07, vu - 0.006], [0.166, vu - 0.004], [0.166, st - 0.05], [0.225, st - 0.004], [t, st - 0.004], [t, vo]], u0, u1, k0, k1, d0, d1, [mal(f, 0.9), mal(f, 0.95), f, f, mal(f, 0.95), f, f], 0.82);
    }
    if (!dach) {
      const a = tief > 0.2 ? tief : 0, o = tief > 0.2 ? vo : v, h = a ? 0.07 : 0.17;
      z.leiste([[a, o - h], [a + 0.03, o - h], [a + 0.03, o + 0.025], [a ? 0 : -0.12, o + 0.03]], u0, u1, k0, k1, d0, d1, w.neben ? mal(ZINK, 0.7) : l.art === 2 ? ANTHRAZIT : ZINK, 0.5, met);
      continue;
    }
    if (w.neben) continue;
    if (alteRinne) {
      // hier hängt schon ein gebackener Rinnenkasten: als Kastenrinne ummanteln
      q.aR = tief / 2 + 0.03; z.leiste([[0, vu - 0.015], [tief + 0.012, vu - 0.015], [tief + 0.012, vo + 0.025], [tief - 0.012, vo + 0.025], [0, vo + 0.008]], u0, u1, k0, k1, d0, d1, [f, f, f, DUNKEL], 0.5, met);
      continue;
    }
    // Traufgesims, davor die Rinne
    const gs = v > 4 && alt ? misch(putzFarbe(w, { u0: 0, L: w.L, s: w.s, nr: 0 }), [0.94, 0.91, 0.85], 0.6) : WEISS, a = tief > 0.2 ? tief : alt ? 0.08 : 0.05, o = tief > 0.2 ? vo - 0.02 : v;
    if (tief <= 0.2) {
      if (alt) z.leiste([[0, v - 0.19], [0.045, v - 0.17], [0.045, v - 0.1], [a, v - 0.075], [a, v]], u0, u1, k0, k1, d0, d1, [mal(gs, 0.8), mal(gs, 0.92), mal(gs, 0.85), gs], 0.85);
      else z.leiste([[0, v - 0.16], [a, v - 0.16], [a, v]], u0, u1, k0, k1, d0, d1, mal(w.modern ? ANTHRAZIT : WEISS, 0.9), 0.7);
    }
    q.aR = a + 0.06; q.vR = o;
    if (l.art === 2) z.leiste([[a, o - 0.12], [a + 0.12, o - 0.12], [a + 0.12, o - 0.005], [a + 0.1, o - 0.005], [a, o - 0.03]], u0, u1, k0, k1, d0, d1, [f, f, f, DUNKEL], 0.45, met);
    else {
      const r = 0.06, am = a + r, vm = o - 0.015, pkt: [number, number][] = [];
      for (let i = 0; i <= 5; i++) { const p = Math.PI * (1 + i / 5); pkt.push([am + r * Math.cos(p), vm + r * Math.sin(p)]); }
      pkt.push([am + r - 0.012, vm + 0.004], [a, vm - 0.012]);
      z.leiste(pkt, u0, u1, k0, k1, d0, d1, [f, f, f, f, f, f, DUNKEL], 0.5, met);
      // Rinnenhalter
      const n = Math.max(1, Math.round((u1 - u0) / 1.4)), R = r + 0.005;
      if (u1 - u0 > 0.8) for (let i = 0; i < n; i++) {
        const u = u0 + ((i + 0.5) / n) * (u1 - u0);
        for (let k = 1; k < 5; k++) { const p = Math.PI * (1 + k / 5), t = Math.PI * (1 + (k + 1) / 5), A: [number, number] = [am + R * Math.cos(p), vm + R * Math.sin(p)], B: [number, number] = [am + R * Math.cos(t), vm + R * Math.sin(t)];
          z.vier([u - 0.014, A[1], A[0]], [u + 0.014, A[1], A[0]], [u + 0.014, B[1], B[0]], [u - 0.014, B[1], B[0]], mal(f, 0.7), 0.5, met); }
      }
    }
  }
  if (w.neben || l.unten > 0.3) return;
  // Fallrohre: genau vor den gemalten an den Abschnittsgrenzen, sonst eins am Wandende (lieber in der Innenecke), wenn keins gebacken ist
  const orte: number[] = [], ab = abschnitte(w), kanteBei = (u: number) => kanten.find((k) => u > k.u0 - 0.02 && u < k.u1 + 0.02);
  for (const q of ab) if (q.nr) orte.push(q.u0 + 0.145);
  if (!orte.length && w.L > 3.5 && !l.davor.some((q) => q[6] === 22 && q[5] < 0.3 && q[3] - q[2] > 2)) {
    const e = [l.ecke(0, 1.5), l.ecke(1, 1.5)], links = e[0].art === 2 ? true : e[1].art === 2 ? false : fr(w.s * 53.9) < 0.5;
    for (const o of links ? [0, 1] : [1, 0]) { const u = o ? w.L - 0.16 : 0.16; if (rohrPasst(u)) { orte.push(u); break; } }
  }
  function rohrPasst(u: number) {
    const k = kanteBei(u); if (!k || tuerU.some((t) => Math.abs(t.u - u) < t.hb + 0.42)) return false;
    return !l.vor(u - 0.07, u + 0.07, l.boden(u) + 0.1, k.vu - 0.1) && l.frei(u - 0.06, u + 0.06, l.boden(u), k.vu, 0.14) && l.luft(u, 1.5) > 0.3 && l.luft(u, k.v - 0.4) > 0.3 && !l.offs.some((o) => Math.abs(o.u - u) < o.b / 2 + 0.12);
  }
  for (const u of orte) if (rohrPasst(u)) {
    const { v, vu, vR, aR } = kanteBei(u)!, A = 0.075, g = l.boden(u) - 0.06, st = Math.max(g + 0.3, l.boden(u) + 0.95), flach = !aR, oben = flach ? vu - 0.45 : vu - (aR > 0.25 ? 0.24 : 0.16);
    if (flach && fr(w.s * 71.3) < 0.4) continue; // viele Flachdächer entwässern innen
    z.rohr([u, g, A], [u, st, A], 0.054, GUSS, 0.7, 0, 6); z.rohr([u, st - 0.05, A], [u, st + 0.015, A], 0.062, GUSS, 0.7, 0, 6);
    z.rohr([u, st, A], [u, oben, A], 0.043, f, 0.5, met, 6);
    if (flach) z.kasten(u - 0.13, u + 0.13, oben - 0.02, oben + 0.2, 0, 0.2, f, 0.5, met, 'r'); // Wasserfangkasten
    else { const h = Math.min(vR - 0.05, vu + 0.03); z.rohr([u, oben - 0.02, A], [u, h, aR], 0.043, f, 0.5, met, 6); if (vR - h > 0.1) z.rohr([u, h - 0.02, aR], [u, vR - 0.05, aR], 0.043, f, 0.5, met, 6); }
    // Schellen
    const n = Math.max(1, Math.round((oben - st) / 2.1));
    for (let i = 0; i <= n; i++) { const h = Math.min(oben - 0.05, st + 0.25 + ((oben - st - 0.3) * i) / n); z.kasten(u - 0.054, u + 0.054, h - 0.018, h + 0.018, 0, A + 0.05, mal(f, 0.72), 0.5, met); }
    l.belege(u - 0.12, u + 0.12, -9, 99);
  }
}
/** Gesims (Art 35 …, 0,30 m vor) oder Rinnenkasten (Art 49, 0,15 m vor), das schon in der Kachel an dieser Traufe hängt */
function gebackenesGesims(l: Lage, k: { u0: number; u1: number; v: number }) {
  let tief = 0, vo = k.v, vu = k.v - 0.19; const m = (k.u0 + k.u1) / 2;
  for (const q of l.davor) if (q[0] < m + 0.2 && q[1] > m - 0.2 && q[3] > k.v - 0.3 && q[2] < k.v + 0.25 && q[3] - q[2] < 0.6 && q[5] > 0.1 && q[5] < 0.75 && q[1] - q[0] > Math.min(1, (k.u1 - k.u0) * 0.7)) {
    if (!tief) { vo = -99; vu = 99; } tief = Math.max(tief, q[5]); vo = Math.max(vo, q[3]); vu = Math.min(vu, q[2]);
  }
  return { tief, vo, vu, kasten: tief > 0 && tief <= 0.2 };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Haustür: Hausnummer, Klingeln, Briefkästen, Leuchte, Vordach
// ---------------------------------------------------------------------------------------------------------------------------------
interface Eingang { u: number; hb: number; echt: boolean; f: number; haus: number }
function eingaenge(l: Lage): Eingang[] {
  const w = l.w;
  return [...w.tueren.map((t) => ({ u: t.u, hb: t.hb, echt: true, haus: t.haus, f: haeuser ? haeuser.boden[t.haus] - w.z0 : 0 })),
    ...l.offs.filter((o) => o.art === 'tuerBild').map((o) => ({ u: o.u, hb: o.b / 2, echt: false, haus: -1, f: tuerFuss(w, o.u, gelaende) }))];
}
function ausstattung(z: Stift, l: Lage, t: Eingang) {
  const w = l.w, art = l.art, s = w.s, wuerfel = (k: number) => h21(Math.round(w.x0 * 4) * 0.37 + t.u * 3.1 + k, Math.round(w.y0 * 4) * 0.53 + k * 7.7);
  if (l.luft(t.u, t.f + 1.2) < 1.2 || l.boden(t.u) > t.f + 0.6) return;
  l.belege(t.u - t.hb - 0.38, t.u + t.hb + 0.38, -9, t.f + 2.84);
  vordach(z, l, t, wuerfel(1));
  const g = geschossHoehe(w, s), wohn = klemm(Math.round((w.hoch / g) * (w.L > 13 ? 2 : 1) * (art ? 1.3 : 0.8)), 1, art ? 12 : 6);
  const lieber = wuerfel(2) < 0.5 ? 1 : -1, rand = t.hb + 0.42;
  // freie Breite je Seite ab der Türzone
  const weite = (r: number, plakat: boolean) => { let b = 0; while (b < 1.7) { const x = t.u + r * (rand + b), y = x + r * 0.05; if (!l.platz(Math.min(x, y), Math.max(x, y), t.f + 1.0, t.f + 1.9, plakat)) break; b += 0.05; } return b; };
  let wA = weite(lieber, false), wB = weite(-lieber, false); if (Math.max(wA, wB) < 0.3 && l.plakate.length) { wA = weite(lieber, true); wB = weite(-lieber, true); }
  const r = wA >= Math.min(0.75, wB) ? lieber : -lieber, frei = r === lieber ? wA : wB, frei2 = r === lieber ? wB : wA;
  // Kasten an der gewählten Seite: d = Abstand von der Türzone
  const K = (d: number, b: number, seite = r): [number, number] => (seite > 0 ? [t.u + rand + d, t.u + rand + d + b] : [t.u - rand - d - b, t.u - rand - d]);
  if (frei < 0.2) { if (frei2 < 0.2) return; }
  // Hausnummer
  const nr = hausnummer(w, t.u, t.haus), zwei = nr > 9;
  if (frei >= (zwei ? 0.24 : 0.2)) {
    const v = t.f + 1.7;
    if (art === 2) { const b = zwei ? 0.24 : 0.12, [a, e] = K(0, b); zahlMalen(z, nr, (a + e) / 2, v, 0.17, 0.018, mal(EDELSTAHL, wuerfel(3) < 0.5 ? 1 : 0.25)); }
    else {
      const b = zwei ? 0.22 : 0.18, [a, e] = K(0, b), weiss = art === 1 && wuerfel(3) < 0.6, schild = weiss ? WEISS : EMAILLE, schrift: Farbe = weiss ? [0.03, 0.03, 0.035] : [0.82, 0.82, 0.78];
      z.kasten(a, e, v, v + 0.17, 0, 0.012, schrift, 0.35);
      z.feld(a + 0.01, e - 0.01, v + 0.01, v + 0.16, 0.0135, schild, 0.3);
      zahlMalen(z, nr, (a + e) / 2, v + 0.04, 0.09, 0.015, schrift);
    }
  }
  if (w.laden && t.echt) return; // Ladentür: keine Klingelanlage
  // Klingeltableau mit Sprechgitter
  const sp = wohn > 5 ? 2 : 1, zeilen = Math.ceil(wohn / sp), bT = sp === 2 ? 0.2 : 0.13, hT = 0.1 + zeilen * 0.042; let naechst = 0;
  if (frei >= bT) {
    const [a, e] = K(0.02, bT), v = t.f + 1.52 - hT, f = art === 0 ? mal(MESSING, 0.8) : art === 1 ? mal(EDELSTAHL, 0.95) : mal(EDELSTAHL, 0.8);
    z.kasten(a, e, v, v + hT, 0, 0.02, f, 0.35, 0.3);
    for (let i = 0; i < 3; i++) z.feld(a + 0.03, e - 0.03, v + hT - 0.03 - i * 0.017, v + hT - 0.022 - i * 0.017, 0.0215, DUNKEL, 0.6);
    for (let i = 0; i < wohn; i++) {
      const c = i % sp, y = v + 0.012 + Math.floor(i / sp) * 0.042, x = a + 0.012 + c * 0.094, x0 = z.r > 0 ? x : x;
      z.feld(x0, x0 + 0.058, y, y + 0.026, 0.0215, h21(i, s * 31) < 0.8 ? [0.72, 0.71, 0.66] : [0.4, 0.38, 0.33], 0.5);
      z.kasten(x0 + 0.066, x0 + 0.088, y + 0.002, y + 0.024, 0.02, 0.027, art === 0 ? KNOPF : DUNKEL, 0.4);
    }
    naechst = 0.02 + bT + 0.1;
  }
  // Briefkästen: auf derselben Seite, wenn Platz ist, sonst gegenüber
  const rest = frei - naechst, seite = rest >= 0.3 ? r : frei2 >= 0.3 ? -r : 0, d0 = seite === r ? naechst : 0.02, da = seite === r ? rest : frei2 - 0.04;
  if (seite && wuerfel(4) < 0.85) {
    if (art === 0) {
      const n = Math.min(wohn, wohn > 3 ? 4 : wohn, Math.floor(da / 0.29) * 2), sp2 = Math.min(Math.ceil(n / (n > 2 ? 2 : 1)), Math.floor(da / 0.29));
      for (let i = 0; i < n; i++) {
        const [a, e] = K(d0 + (i % sp2) * 0.29, 0.25, seite), v = t.f + 1.32 - 0.34 - (sp2 > 0 ? Math.floor(i / sp2) : 0) * 0.38, c = h21(i * 3.1 + 1, s * 77), f: Farbe = c < 0.35 ? [0.5, 0.5, 0.48] : c < 0.6 ? [0.07, 0.13, 0.09] : c < 0.8 ? [0.11, 0.11, 0.12] : [0.66, 0.65, 0.6];
        z.leiste([[0, v], [0.085, v], [0.085, v + 0.27], [0, v + 0.32]], a, e, 0, 0, true, true, [f, f, mal(f, 1.1)], 0.55, 0.1);
        z.kasten(a - 0.006, e + 0.006, v + 0.235, v + 0.275, 0.05, 0.096, mal(f, 0.85), 0.5, 0.1); // Klappe
        z.feld(a + 0.07, e - 0.07, v + 0.15, v + 0.18, 0.0865, [0.7, 0.69, 0.64], 0.6);
      }
    } else {
      const sp2 = klemm(Math.ceil(wohn / 5), 1, Math.floor(da / 0.3)), ze = Math.min(6, Math.ceil(wohn / sp2)), [a, e] = K(d0, sp2 * 0.3 + 0.02, seite), v1 = t.f + 1.62, v0 = v1 - ze * 0.125 - 0.02, f = art === 1 ? mal(EDELSTAHL, 0.85) : ANTHRAZIT;
      z.kasten(a, e, v0, v1, 0, 0.13, mal(f, 0.75), 0.45, 0.2);
      for (let i = 0; i < sp2 * ze; i++) {
        const x = a + 0.012 + (i % sp2) * 0.3, y = v0 + 0.012 + Math.floor(i / sp2) * 0.125;
        z.feld(x, x + 0.286, y, y + 0.113, 0.134, f, 0.4, 0.2); z.feld(x + 0.02, x + 0.266, y + 0.07, y + 0.098, 0.136, mal(f, 0.55), 0.5);
        z.feld(x + 0.02, x + 0.1, y + 0.02, y + 0.044, 0.136, [0.72, 0.71, 0.67], 0.6);
      }
    }
  }
  // Leuchte: gegenüber den Klingeln, sonst über der Hausnummer
  const gegen = frei2 >= 0.18, [la, le] = gegen ? K(0.0, 0.16, -r) : K(0.03, 0.16), lv = t.f + (gegen ? 1.95 : 2.02), lm = (la + le) / 2;
  if (l.platz(la, le, lv, lv + 0.3) && wuerfel(5) < 0.9) {
    if (art === 0) {
      // Wandlaterne: Rückplatte, Arm, Gehäuse mit Milchglas, Hut
      z.kasten(lm - 0.03, lm + 0.03, lv + 0.02, lv + 0.2, 0, 0.012, GUSS, 0.6); z.kasten(lm - 0.01, lm + 0.01, lv + 0.2, lv + 0.22, 0, 0.12, GUSS, 0.6);
      z.kasten(lm - 0.045, lm + 0.045, lv, lv + 0.15, 0.07, 0.16, [0.6, 0.57, 0.47], 0.2, 0, 'o'); z.kasten(lm - 0.05, lm + 0.05, lv - 0.012, lv + 0.006, 0.065, 0.165, GUSS, 0.6, 0, '');
      for (const [x, y] of [[-0.047, 0.165], [0.047, 0.165], [-0.047, 0.065], [0.047, 0.065]]) z.kasten(lm + x - 0.006, lm + x + 0.006, lv, lv + 0.15, y - 0.006, y + 0.006, GUSS, 0.6, 0, 'uor'); z.leiste([[0.05, lv + 0.15], [0.18, lv + 0.15], [0.115, lv + 0.215]], lm - 0.06, lm + 0.06, 0, 0, true, true, GUSS, 0.5);
      z.leiste([[0.115, lv + 0.215], [0.05, lv + 0.15]], lm - 0.06, lm + 0.06, 0, 0, false, false, GUSS, 0.5);
    } else if (art === 1) { z.kasten(lm - 0.08, lm + 0.08, lv, lv + 0.24, 0, 0.02, GUSS, 0.6); z.kasten(lm - 0.065, lm + 0.065, lv + 0.015, lv + 0.225, 0.02, 0.09, [0.7, 0.68, 0.6], 0.3); }
    else { z.kasten(lm - 0.045, lm + 0.045, lv, lv + 0.2, 0.03, 0.11, ANTHRAZIT, 0.5); z.kasten(lm - 0.03, lm + 0.03, lv + 0.07, lv + 0.13, 0, 0.03, ANTHRAZIT, 0.5, 0, 'rv'); z.kasten(lm - 0.035, lm + 0.035, lv - 0.004, lv, 0.04, 0.1, [0.75, 0.73, 0.65], 0.4, 0, 'ro'); }
    l.belege(la, le, lv, lv + 0.3);
  }
}
function vordach(z: Stift, l: Lage, t: Eingang, wurf: number) {
  const w = l.w, art = l.art; if (w.laden || wurf > (art ? 0.75 : 0.34)) return;
  const hb = t.hb + (art === 1 ? 0.55 : art === 2 ? 0.4 : 0.52), u0 = t.u - hb, u1 = t.u + hb, tief = art === 1 ? 0.95 : art === 2 ? 0.9 : 0.72;
  const v = t.f + (art || t.echt ? 2.86 : 3.02), dick = art ? 0.2 : 0.36;
  // nicht vor das Fenster darüber, nicht in Nachbarn, nicht über das Wandende
  if (u0 < 0.05 || u1 > w.L - 0.05 || v + dick > w.hoch - 0.2 || l.vor(u0, u1, v - 0.4, v + dick) || !l.frei(u0 - 0.05, u1 + 0.05, v - 0.4, v + dick, tief + 0.3) || l.luft(t.u, v) < tief + 0.4) return;
  if (l.offs.some((o) => o.stock > 0 && Math.abs(o.u - t.u) < o.b / 2 + hb && o.v - 0.21 < v + dick)) return;
  if (art === 1) {
    z.leiste([[0, v], [tief, v + 0.02], [tief, v + 0.14], [0, v + 0.17]], u0, u1, 0, 0, true, true, [mal(BETON, 1.3), mal(BETON, 1.15), mal(BETON, 0.75)], 0.92);
    z.kasten(u0 - 0.006, u1 + 0.006, v + 0.115, v + 0.155, tief - 0.03, tief + 0.012, ZINK, 0.5, 0.2);
  } else if (art === 2) {
    z.leiste([[0, v + 0.075], [tief, v + 0.045], [tief, v + 0.063], [0, v + 0.093]], u0, u1, 0, 0, true, true, MILCHGLAS, 0.12);
    for (const u of [u0 + 0.12, u1 - 0.12]) z.leiste([[0, v - 0.09], [0.08, v - 0.05], [tief - 0.06, v + 0.03], [tief - 0.06, v + 0.047], [0, v + 0.075]], u - 0.012, u + 0.012, 0, 0, true, true, mal(EDELSTAHL, 0.7), 0.4, 0.2);
    z.kasten(u0, u1, v + 0.04, v + 0.1, 0, 0.03, mal(EDELSTAHL, 0.7), 0.4, 0.2);
  } else {
    const holz: Farbe = [0.2, 0.13, 0.085], dach: Farbe = fr(w.s * 3.9) < 0.5 ? mal(ZINK, 0.75) : [0.27, 0.11, 0.075];
    z.leiste([[0, v + 0.24], [tief, v + 0.03], [tief, v + 0.075], [0, v + 0.3]], u0, u1, 0, 0, true, true, [holz, dach, dach], 0.75);
    z.leiste([[tief - 0.015, v - 0.02], [tief + 0.01, v - 0.02], [tief + 0.01, v + 0.03]], u0, u1, 0, 0, false, false, holz, 0.8);
    for (const u of [u0 + 0.05, u1 - 0.05]) {
      z.kasten(u - 0.03, u + 0.03, v - 0.4, v + 0.2, 0, 0.05, holz, 0.8); z.kasten(u - 0.03, u + 0.03, v - 0.02, v + 0.04, 0.05, tief - 0.015, holz, 0.8);
      z.rohr([u, v - 0.33, 0.04], [u, v - 0.01, tief * 0.72], 0.032, holz, 0.8, 0, 4);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Kleinteile: Kellerfenster, Lüftung, Gaskasten, Wasserhahn, Kabelkanal, Satellitenschüssel
// ---------------------------------------------------------------------------------------------------------------------------------
function kleinteile(z: Stift, l: Lage, ein: Eingang[]) {
  const w = l.w, s = w.s, art = l.art, wuerfel = (k: number, m = 0) => h21(Math.round(w.x0 * 4) * 0.37 + k * 5.3, Math.round(w.y0 * 4) * 0.53 + m * 3.7 + k);
  if (w.fw || w.neben || w.laden || w.rasterF || w.L < 3 || l.unten > 0.1) return;
  const unten = l.offs.filter((o) => o.stock === 0 && o.art === 'fenster');
  // Kellerfenster unter den Erdgeschossfenstern, mit Gitterrost auf dem Lichtschacht
  if (art < 2 && fr(s * 27.7) < 0.6) for (const o of unten) {
    const g = l.boden(o.u), hb = 0.34; if (o.v < 0.8 || g > 0.1 || g < -0.35 || (o.spalte + Math.floor(s * 9)) % 2 || l.luft(o.u, 0.3) < 1 || l.vor(o.u - 0.4, o.u + 0.4, 0, 0.6) || ein.some((t) => Math.abs(t.u - o.u) < t.hb + 1)) continue;
    const v0 = Math.max(0.1, g + 0.1), v1 = 0.44; if (v1 - v0 < 0.2) continue;
    z.feld(o.u - hb, o.u + hb, v0, v1, 0.004, DUNKEL, 0.25);
    const f: Farbe = fr(s * 88.8) < 0.5 ? [0.62, 0.61, 0.58] : [0.2, 0.2, 0.21];
    for (const [a, b, c, d] of [[-hb, hb, v0, v0 + 0.035], [-hb, hb, v1 - 0.035, v1], [-hb, -hb + 0.035, v0, v1], [hb - 0.035, hb, v0, v1], [-0.015, 0.015, v0, v1]]) z.kasten(o.u + a, o.u + b, c, d, 0, 0.014, f, 0.6, 0, 'rlnu');
    // Rost: dunkler Schacht, Rahmen und Stäbe, dem Gelände folgend
    const h = (u: number, a: number) => gelaende(w.x0 + w.ux * u + w.nx * a, w.y0 + w.uy * u + w.ny * a) - w.z0 + 0.018, A = 0.42, U = 0.45;
    const boden = (a: number, b: number, c: number, d: number, hoch: number, f2: Farbe) => z.vier([o.u + a, h(o.u + a, d) + hoch, d], [o.u + b, h(o.u + b, d) + hoch, d], [o.u + b, h(o.u + b, c) + hoch, c], [o.u + a, h(o.u + a, c) + hoch, c], f2, 0.6, 0.1);
    boden(-U, U, 0.02, A, 0, DUNKEL); boden(-U, U, A - 0.03, A, 0.012, mal(ZINK, 0.7)); boden(-U, -U + 0.03, 0.02, A, 0.012, mal(ZINK, 0.7)); boden(U - 0.03, U, 0.02, A, 0.012, mal(ZINK, 0.7));
    for (let i = 1; i < 12; i++) boden(-U + (i / 12) * 2 * U - 0.007, -U + (i / 12) * 2 * U + 0.007, 0.02, A - 0.02, 0.01, mal(ZINK, 0.6));
  }
  // Lüftungsgitter in der Fensterbrüstung (Gas-Außenwandgeräte), selten, untereinander in einer Achse
  if (art < 2) for (const o of l.offs) {
    if (o.art !== 'fenster' || wuerfel(11, o.spalte) > 0.13 || o.v - o.stock * geschossHoehe(w, o.s) < 0.85) continue;
    const u = o.u + 0.12, v = o.v - 0.62; if (l.luft(u, v) < 1 || v < l.boden(u) + 0.3 || balkonAn(w, o) || l.vor(u - 0.1, u + 0.1, v, v + 0.16) || (o.stock === 0 && v < 0.6)) continue;
    const f: Farbe = art ? [0.55, 0.55, 0.54] : [0.66, 0.64, 0.58];
    z.kasten(u - 0.11, u + 0.11, v, v + 0.16, 0, 0.022, f, 0.55, 0.1);
    for (let i = 0; i < 4; i++) z.feld(u - 0.09, u + 0.09, v + 0.018 + i * 0.034, v + 0.034 + i * 0.034, 0.0235, mal(f, 0.25), 0.7);
  }
  // Hausanschluss Gas: Kasten nahe am Wandende, nur an Wänden mit Haustür
  const suche = (b: number, v0: number, v1: number, von: number) => { for (let i = 0; i < 24; i++) { const d = 0.35 + i * 0.1, u = von ? w.L - d - b : d; if (d + b > w.L * 0.45) return -1; if (l.platz(u, u + b, v0, v1)) return u; } return -1; };
  if (ein.length && wuerfel(21) < 0.4) {
    const e = wuerfel(22) < 0.5 ? 1 : 0, g = Math.max(0, l.boden(e ? w.L - 0.6 : 0.6)), u = suche(0.36, g + 0.32, g + 0.8, e);
    if (u >= 0) {
      const v = g + 0.32, f: Farbe = [0.52, 0.51, 0.46]; l.belege(u, u + 0.36, g, v + 0.48);
      z.kasten(u, u + 0.36, v, v + 0.46, 0, 0.17, f, 0.6); z.feld(u + 0.025, u + 0.335, v + 0.025, v + 0.435, 0.173, mal(f, 1.12), 0.55);
      z.feld(u + 0.12, u + 0.24, v + 0.31, v + 0.37, 0.175, [0.6, 0.47, 0.06], 0.6); z.feld(u + 0.29, u + 0.315, v + 0.2, v + 0.25, 0.175, DUNKEL, 0.5);
      z.rohr([u + 0.1, g - 0.05, 0.07], [u + 0.1, v, 0.07], 0.022, [0.5, 0.4, 0.07], 0.6, 0, 5);
    }
  }
  // Außenwasserhahn am Altbau und Block
  if (art < 2 && wuerfel(31) < 0.22) {
    const e = wuerfel(32) < 0.5 ? 1 : 0, g = l.boden(e ? w.L - 0.6 : 0.6), u = suche(0.12, g + 0.6, g + 0.8, e);
    if (u >= 0) {
      const m = u + 0.06, v = g + 0.7, f = mal(MESSING, 0.7); l.belege(u, u + 0.12, v - 0.1, v + 0.1);
      z.kasten(m - 0.03, m + 0.03, v - 0.03, v + 0.03, 0, 0.012, f, 0.4, 0.2); z.rohr([m, v, 0], [m, v, 0.09], 0.012, f, 0.4, 0.2, 5); z.rohr([m, v + 0.01, 0.085], [m, v - 0.06, 0.1], 0.012, f, 0.4, 0.2, 5);
      z.kasten(m - 0.035, m + 0.035, v + 0.022, v + 0.034, 0.045, 0.06, [0.35, 0.05, 0.04], 0.5, 0, '');
    }
  }
  // Kabelkanal am Wandende bis unter die Traufe
  if (!w.giebel && wuerfel(41) < (art === 1 ? 0.3 : 0.12)) {
    const e = wuerfel(42) < 0.5 ? 1 : 0, u = e ? w.L - 0.42 : 0.38, g = l.boden(u), oben = w.hoch - 0.35;
    if (oben > 3 && l.platz(u, u + 0.045, Math.max(0.62, g + 0.3), oben) && l.frei(u, u + 0.05, 0.6, oben, 0.1) && !(fr(s * 37.9) < 0.45 && !art)) { z.kasten(u, u + 0.045, Math.max(0.6, g + 0.1), oben, 0, 0.028, art ? [0.6, 0.6, 0.58] : [0.5, 0.48, 0.44], 0.65, 0, 'ru'); l.belege(u - 0.05, u + 0.1, 0, oben); }
  }
  // Satellitenschüssel neben einem Fenster der Südseite, Blick nach Südsüdost (Astra)
  if (art === 1 && w.ny < -0.25) for (const o of l.offs) {
    if (o.stock < 1 || o.art !== 'fenster' || wuerfel(51 + o.stock, o.spalte) > 0.07 || balkonAn(w, o)) continue;
    const u = o.u + (o.b / 2 + 0.42), v = o.v + 0.5; if (u > w.L - 0.75 || l.vor(u - 0.2, u + 0.65, v - 0.4, v + 0.5) || !l.frei(u - 0.2, u + 0.65, v - 0.4, v + 0.5, 1.2)) continue;
    schuessel(z, w, u, v);
  }
}
function schuessel(z: Stift, w: Wand, u: number, v: number) {
  // Richtung 170° (fast Süd), 30° nach oben, in Wandkoordinaten
  const dx = 0.17 * 0.866, dy = -0.985 * 0.866, d: P3 = [dx * w.ux + dy * w.uy, 0.5, dx * w.nx + dy * w.ny], R = 0.34, m: P3 = [u + 0.22, v + 0.1, 0.42];
  const l = Math.hypot(d[0], d[2]), e: P3 = [d[2] / l, 0, -d[0] / l], h: P3 = [-d[0] * d[1] / l, l, -d[2] * d[1] / l]; // e seitlich, h aufwärts in der Schüsselebene
  const pt = (k: number, r: number, t: number): P3 => { const c = Math.cos((k * Math.PI) / 4) * r, q = Math.sin((k * Math.PI) / 4) * r; return [m[0] + e[0] * c + h[0] * q + d[0] * t, m[1] + e[1] * c + h[1] * q + d[1] * t, m[2] + e[2] * c + h[2] * q + d[2] * t]; };
  const f: Farbe = [0.62, 0.62, 0.6];
  for (let k = 0; k < 8; k += 2) { const a = pt(k, R, 0), b = pt(k + 1, R, 0), c = pt(k + 2, R, 0), t = pt(0, 0, -0.07); z.vier(t, a, b, c, f, 0.5); z.vier(t, c, b, a, mal(f, 0.7), 0.5); }
  z.rohr([u + 0.05, v - 0.12, 0], [u + 0.05, v - 0.12, 0.34], 0.018, ZINK, 0.5, 0.2, 5); z.rohr([u + 0.05, v - 0.13, 0.33], [m[0] - d[0] * 0.08, m[1] - d[1] * 0.08, m[2] - d[2] * 0.08], 0.018, ZINK, 0.5, 0.2, 5);
  const kopf: P3 = [m[0] + d[0] * 0.33 - h[0] * 0.12, m[1] + d[1] * 0.33 - h[1] * 0.12, m[2] + d[2] * 0.33 - h[2] * 0.12];
  z.rohr(pt(6, R, 0), kopf, 0.01, ZINK, 0.5, 0.2, 4); z.rohr(kopf, [kopf[0] - d[0] * 0.09, kopf[1] - d[1] * 0.09, kopf[2] - d[2] * 0.09], 0.028, [0.45, 0.45, 0.44], 0.5, 0, 6);
}

export function anbautenTeil(u: TeilUmfeld): Teil | null {
  haeuser = u.haeuser; gelaende = u.hoehe;
  return {
    kachelNeu, kachelWeg,
    wand(w, b) {
      if (w.L < 0.3) return;
      const l = new Lage(w), z = new Stift(w, b), ein = eingaenge(l);
      dachkante(z, l, ein);
      if (w.neben || w.L < 0.6) return;
      for (const q of abschnitte(w)) schmuck(z, l, q, ein);
      for (const t of ein) ausstattung(z, l, t);
      for (const q of balkone(l)) balkonBauen(z, l, q);
      for (const q of gebackeneBalkone.get(w) ?? []) balkonSchmuck(z, l, q);
      kleinteile(z, l, ein);
    },
  };
}
