// Formen der Haustüren: Türblätter, Drücker und das feste Portal (Gewände, Rahmen, Oberlicht, Stufe). Dieselbe Bauanleitung liefert die
// bewegten Blätter (tueren.ts, instanziert) und die geschlossenen Türen nicht begehbarer Häuser (fest im gemeinsamen Bauer).
import * as THREE from 'three';
import type { Bauer } from './bauer.ts';
import type { Wand } from './raster.ts';
import { BETON, EDELSTAHL, GUMMI, MESSING, SANDSTEIN, ZINK, tuerFarbe, type Farbe } from './stil.ts';
import { INNEN_HIMMEL, INNEN_STREU } from '../moebelbild.ts';
import { LATERNEN_GLSL, laternenUniforms } from '../laternen.ts';

const fr = (x: number) => x - Math.floor(x);
export const BLATT = { ALT_LICHT: 0, ALT_VOLL: 1, ALT_ZWEI: 2, BLOCK_DRAHT: 3, BLOCK_FELDER: 4, MOD_STREIFEN: 5, MOD_LISENEN: 6, LADEN_METALL: 7, LADEN_HOLZ: 8 } as const;
/** Nennmaß der instanzierten Blätter (Breite, Höhe); die paar Zentimeter Unterschied je Haus gleicht die Instanzmatrix aus */
export const NENN: [number, number][] = [[1.064, 2.14], [1.064, 2.14], [0.531, 2.14], [1.064, 2.14], [1.064, 2.14], [1.064, 2.14], [1.064, 2.14], [0.931, 2.1], [0.931, 2.1]];
const ALU: Farbe = [0.62, 0.62, 0.61];
/** Blattdicke; so viel schmaler als die Rohöffnung ist das lichte Maß je Seite (Rahmen) */
export const DICKE = 0.045, RAHMEN = 0.065;

export interface TuerStil { blatt: number; zwei: boolean; farbe: Farbe; griff: Farbe; hausart: 'alt' | 'fw' | 'block' | 'modern' | 'laden'; /** Drücker außen (sonst Stange) */ druecker: boolean }
/** Tür eines Hauses. r = Haus-Zufall 0..1, b = Rohbreite; echt = begehbar (freie Wahl), sonst passend zur gemalten Tür */
export function tuerStil(w: Wand, s: number, r: number, b: number, echt: boolean): TuerStil {
  const gemalt = tuerFarbe(s), laden = b > 1.7, modern = w.modern, block = w.block || w.rasterF;
  if (laden) {
    const holz = !block && fr(r * 5.3) < 0.45;
    const farbe: Farbe = holz ? gemalt : fr(r * 9.7) < 0.5 ? ANTHRAZIT_HELL : fr(r * 9.7) < 0.8 ? [0.4, 0.41, 0.42] : gemalt;
    return { blatt: holz ? BLATT.LADEN_HOLZ : BLATT.LADEN_METALL, zwei: true, farbe, griff: holz ? MESSING : EDELSTAHL, hausart: 'laden', druecker: false };
  }
  if (modern) return { blatt: fr(r * 7.1) < 0.55 ? BLATT.MOD_STREIFEN : BLATT.MOD_LISENEN, zwei: false, farbe: echt && fr(r * 3.7) < 0.6 ? ANTHRAZIT_HELL : gemalt, griff: EDELSTAHL, hausart: 'modern', druecker: false };
  if (block) return { blatt: fr(r * 7.1) < 0.5 ? BLATT.BLOCK_DRAHT : BLATT.BLOCK_FELDER, zwei: false, farbe: echt && fr(r * 3.7) < 0.5 ? [0.46, 0.47, 0.48] : gemalt, griff: ALU, hausart: 'block', druecker: true };
  const zwei = echt ? fr(r * 7.1) < 0.35 : b > 1.3;
  return { blatt: zwei ? BLATT.ALT_ZWEI : fr(r * 11.3) < 0.58 ? BLATT.ALT_LICHT : BLATT.ALT_VOLL, zwei, farbe: gemalt, griff: MESSING, hausart: w.fw ? 'fw' : 'alt', druecker: true };
}

// ---------- Werkzeug: Flächen in einem örtlichen System (u, v, t) ----------
/** örtliches System auf der Wand: Ursprung bei (u, v, a), dir −1 = u läuft rückwärts */
export const ort = (w: Wand, u: number, v: number, a: number, dir = 1): Wand => ({ x0: w.x0 + w.ux * u + w.nx * a, y0: w.y0 + w.uy * u + w.ny * a, z0: w.z0 + v, ux: w.ux * dir, uy: w.uy * dir, nx: w.nx, ny: w.ny }) as unknown as Wand;
/** Systeme in Geometrie-Koordinaten für die instanzierten Teile: x = ±u, y = v, z = Abstand. Zwei Hände statt gespiegelter Instanzen,
 *  weil die Umgebungsverdeckung (GTAO) gespiegelte Flächen für Rückseiten hält und schwarz färbt */
export const LOKAL = { x0: 0, y0: 0, z0: 0, ux: 1, uy: 0, nx: 0, ny: -1 } as unknown as Wand, LOKAL_LINKS = { ...LOKAL, ux: -1 } as Wand;

const punkt = (w: Wand, u: number, v: number, a: number) => [w.x0 + w.ux * u + w.nx * a, w.y0 + w.uy * u + w.ny * a, w.z0 + v];
type P3 = [number, number, number];
/** Viereck, von außen gesehen gegen den Uhrzeigersinn, wenn u nach rechts läuft */
function viereck(b: Bauer, w: Wand, p: P3[], farbe: Farbe, rau: number, metall: number) {
  const q = p.map((e) => punkt(w, ...e));
  if (w.ux * w.ny - w.uy * w.nx < 0) b.viereck(q[0], q[1], q[2], q[3], farbe, rau, metall); else b.viereck(q[3], q[2], q[1], q[0], farbe, rau, metall);
}
const mal = (f: Farbe, k: number): Farbe => [f[0] * k, f[1] * k, f[2] * k];
/** schräger Kranz von einem Rechteck (Tiefe a) zum innen liegenden (Rand e, Tiefe a2): Fasen, Kassetten, Glasleisten */
function kranz(b: Bauer, w: Wand, [u0, u1, v0, v1]: number[], a: number, e: number, a2: number, farbe: Farbe, rau: number, metall: number) {
  // obere Schrägen liegen im Schatten des Randes, untere fangen Licht: leicht vorgetönt, weil es keine Umgebungsverdeckung gibt
  const tief = a2 < a;
  viereck(b, w, [[u0, v0, a], [u1, v0, a], [u1 - e, v0 + e, a2], [u0 + e, v0 + e, a2]], mal(farbe, tief ? 1.05 : 0.86), rau, metall);
  viereck(b, w, [[u1, v0, a], [u1, v1, a], [u1 - e, v1 - e, a2], [u1 - e, v0 + e, a2]], mal(farbe, 0.92), rau, metall);
  viereck(b, w, [[u1, v1, a], [u0, v1, a], [u0 + e, v1 - e, a2], [u1 - e, v1 - e, a2]], mal(farbe, tief ? 0.72 : 1.05), rau, metall);
  viereck(b, w, [[u0, v1, a], [u0, v0, a], [u0 + e, v0 + e, a2], [u0 + e, v1 - e, a2]], mal(farbe, 0.92), rau, metall);
}
const platte = (b: Bauer, w: Wand, [u0, u1, v0, v1]: number[], a: number, farbe: Farbe, rau: number, metall: number) => viereck(b, w, [[u0, v0, a], [u1, v0, a], [u1, v1, a], [u0, v1, a]], farbe, rau, metall);
/** runde Scheibe mit Rand (n gerade) */
function scheibe(b: Bauer, w: Wand, u: number, v: number, a: number, r: number, farbe: Farbe, rau: number, metall: number, dick = 0, n = 10) {
  const p = Array.from({ length: n }, (_, k): P3 => [u + Math.cos((k / n) * Math.PI * 2) * r, v + Math.sin((k / n) * Math.PI * 2) * r, a]);
  for (let k = 1; k < n - 1; k += 2) viereck(b, w, [p[0], p[k], p[k + 1], p[k + 2]], farbe, rau, metall);
  if (dick) for (let k = 0; k < n; k++) { const q = p[(k + 1) % n], o = p[k]; viereck(b, w, [[o[0], o[1], a - dick], [q[0], q[1], a - dick], q, o], farbe, rau, metall); }
}
const stange = (b: Bauer, w: Wand, p: P3, q: P3, r: number, farbe: Farbe, rau = 0.3, metall = 0.85, ecken = 8) => b.rohr(punkt(w, ...p), punkt(w, ...q), r, farbe, rau, metall, ecken);

// ---------- Türblatt ----------
/** Werkstoffe des Blatts. Instanziert: Farbe mit rot < 0 heißt „Farbe der Instanz“ (grün = Helligkeit), metall −1 Holz, 2/3/4 Glas klar/Draht/Struktur */
interface Stoffe { lack: (k: number) => Farbe; griff: (k: number) => Farbe; holz: number; glas: (art: number) => number }
const merk = (k: number): Farbe => [-1, k, 0];
/** Drücker: Farbe kommt je Instanz; Blatt: Lack je Instanz, Beschläge fest nach Blattart */
export const instanzStoffe = (art = -1): Stoffe => ({ lack: merk, griff: art < 0 ? merk : (k) => mal(beschlag(art), k), holz: -1, glas: (a) => a });
const beschlag = (art: number): Farbe => (art <= 2 || art === BLATT.LADEN_HOLZ ? MESSING : art <= 4 ? ALU : EDELSTAHL);
/** Glas im gemeinsamen Material (bauer.ts): metall 2 gilt dort als spiegelndes Glas */
export const GLAS_FEST = 1;
export const FEST = (f: Farbe, g: Farbe): Stoffe => ({ lack: (k) => mal(f, k), griff: (k) => mal(g, k * 1.1), holz: 0, glas: (a) => a * GLAS_FEST });
const ZARGE: Farbe = [0.115, 0.12, 0.126], ANTHRAZIT_HELL: Farbe = [0.15, 0.156, 0.163], GLAS: Farbe = [0.035, 0.042, 0.048], DUNKEL: Farbe = [0.02, 0.02, 0.022], STAHL: Farbe = [0.5, 0.51, 0.52];
export const SCHLOSS_V = 1.05;

/** Seite des Blatts: rechnet u immer ab Band (0) bis Schlosskante (B); innen liegt das System gespiegelt */
class Seite {
  constructor(readonly b: Bauer, readonly w: Wand, readonly B: number, readonly innen: boolean, readonly m: Stoffe) {}
  private r([u0, u1, v0, v1]: number[]) { return this.innen ? [this.B - u1, this.B - u0, v0, v1] : [u0, u1, v0, v1]; }
  u(u: number) { return this.innen ? this.B - u : u; }
  platte(r: number[], a: number, f: Farbe, rau: number, me: number) { platte(this.b, this.w, this.r(r), a, f, rau, me); }
  kranz(r: number[], a: number, e: number, a2: number, f: Farbe, rau: number, me: number) { kranz(this.b, this.w, this.r(r), a, e, a2, f, rau, me); }
  kasten(r: number[], a0: number, a1: number, f: Farbe, rau: number, me: number, weg = 'r') { const q = this.r(r); this.b.quader(this.w, q[0], q[1], q[2], q[3], a0, a1, f, rau, me, weg); }
  scheibe(u: number, v: number, a: number, r: number, f: Farbe, rau: number, me: number, dick = 0, n = 10) { scheibe(this.b, this.w, this.u(u), v, a, r, f, rau, me, dick, n); }
  stange(p: P3, q: P3, r: number, f: Farbe, rau = 0.3, me = 0.85, n = 8) { stange(this.b, this.w, [this.u(p[0]), p[1], p[2]], [this.u(q[0]), q[1], q[2]], r, f, rau, me, n); }
  /** Kassette: Profilleiste, Nut, abgeplattete Füllung */
  kassette(r: number[], rau = 0.5) {
    const L = this.m.lack, h = this.m.holz, q = (e: number) => [r[0] + e, r[1] - e, r[2] + e, r[3] - e], d = Math.min(0.035, (r[1] - r[0]) * 0.16);
    this.kranz(r, 0, 0.013, -0.013, L(0.95), rau, h);
    this.kranz(q(0.013), -0.013, 0.012, -0.013, L(0.66), rau, h);
    this.kranz(q(0.025), -0.013, d, -0.003, L(0.98), rau, h);
    this.platte(q(0.025 + d), -0.003, L(1.06), rau, h);
  }
  /** Glasfeld mit Leisten; sprossen = [Spalten, Zeilen] */
  glasfeld(r: number[], art: number, tief: number, sp: [number, number], sb: number, stoff: number, k = 0.95, rau = 0.5) {
    const e = 0.012, [u0, u1, v0, v1] = [r[0] + e, r[1] - e, r[2] + e, r[3] - e];
    this.kranz(r, 0, e, -tief, this.m.lack(k), rau, stoff);
    this.platte([u0, u1, v0, v1], -tief, GLAS, 0.07, this.m.glas(art + (this.innen && this.m.holz < 0 ? 10 : 0)));
    for (let i = 1; i < sp[0]; i++) { const u = u0 + ((u1 - u0) * i) / sp[0]; this.kasten([u - sb / 2, u + sb / 2, v0, v1], -tief, -0.002, this.m.lack(k), rau, stoff, 'rou'); }
    for (let i = 1; i < sp[1]; i++) { const v = v0 + ((v1 - v0) * i) / sp[1]; this.kasten([u0, u1, v - sb / 2, v + sb / 2], -tief, -0.003, this.m.lack(k), rau, stoff, 'rln'); }
  }
  /** Rahmenhölzer rund um die Felder: alles, was nicht Feld ist, liegt in der Blattfläche (Streifen je Reihe) */
  rahmen(felder: number[][], H: number, rau: number, stoff: number, k = 1) {
    const L = this.m.lack, vs = [...new Set([0, H, ...felder.flatMap((f) => [f[2], f[3]])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < vs.length; i++) {
      const v0 = vs[i], v1 = vs[i + 1], m = (v0 + v1) / 2, reihe = felder.filter((f) => f[2] < m && f[3] > m).sort((a, b) => a[0] - b[0]);
      let u = 0; for (const f of [...reihe, [this.B, this.B]]) { if (f[0] - u > 1e-4) this.platte([u, f[0], v0, v1], 0, L(k * (reihe.length ? 1 : 0.97)), rau, stoff); u = f[1]; }
    }
  }
  /** Langschild mit Zylinder und Schlüsselloch */
  schild(u: number, breit = 0.021) {
    const g = this.m.griff;
    this.kasten([u - breit, u + breit, 0.93, 1.13], 0, 0.004, g(0.9), 0.36, 0.8);
    this.scheibe(u, 0.975, 0.011, 0.012, STAHL, 0.3, 0.9, 0.008); this.kasten([u - 0.0015, u + 0.0015, 0.966, 0.984], 0.011, 0.0113, DUNKEL, 0.8, 0, 'rouln');
  }
  /** senkrechte Griffstange auf Abstandshaltern */
  griffstange(u: number, v0: number, v1: number, r = 0.015) {
    const g = this.m.griff;
    this.stange([u, v0, 0.058], [u, v1, 0.058], r, g(1), 0.28, 0.85, 10);
    for (const v of [v0, v1]) this.scheibeQuer(u, v, 0.058, r, g(0.8), v === v1);
    for (const v of [v0 + 0.1, v1 - 0.1]) { this.stange([u, v, 0], [u, v, 0.05], 0.008, g(0.85)); this.scheibe(u, v, 0.004, 0.02, g(0.8), 0.35, 0.8, 0.004); }
  }
  /** Endkappe einer senkrechten Stange */
  private scheibeQuer(u: number, v: number, a: number, r: number, f: Farbe, oben: boolean) {
    const c = r * 0.7, p: P3[] = [[u - c, v, a - c], [u + c, v, a - c], [u + c, v, a + c], [u - c, v, a + c]].map((q) => [this.u(q[0]), q[1], q[2]] as P3);
    viereck(this.b, this.w, oben ? p.reverse() : p, f, 0.35, 0.8);
  }
}

/** Türblatt: w = System mit u = 0 am Band, t = 0 auf der Innenseite; beide = auch die Raumseite */
export function blatt(b: Bauer, w: Wand, art: number, B: number, H: number, m: Stoffe, beide: boolean) {
  const holz = art <= 2 || art === BLATT.LADEN_HOLZ, stoff = holz ? m.holz : 0.35, rau = holz ? 0.52 : art === 5 || art === 6 ? 0.42 : 0.4, L = m.lack;
  // Schmalseiten (Falz)
  for (const [p, q] of [[[0, 0], [B, 0]], [[B, 0], [B, H]], [[B, H], [0, H]], [[0, H], [0, 0]]]) viereck(b, w, [[p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], DICKE], [p[0], p[1], DICKE]], L(0.8), rau, stoff);
  const seiten = [new Seite(b, ort(w, 0, 0, DICKE), B, false, m)];
  if (beide) { const i = ort(w, B, 0, 0, -1); i.nx = -w.nx; i.ny = -w.ny; seiten.push(new Seite(b, i, B, true, m)); }
  for (const s of seiten) {
    const g = m.griff, innen = s.innen;
    if (beide) s.platte([0.005, B - 0.005, 0.005, H - 0.005], -DICKE / 2, L(0.7), rau, stoff); // Kern: sonst blitzt in Haarrissen zwischen den Flächen das Licht der anderen Seite durch
    if (art === BLATT.ALT_LICHT) {
      const st = 0.115, mi = B / 2, felder = [[st, mi - 0.04, 0.24, 0.86], [mi + 0.04, B - st, 0.24, 0.86], [st, B - st, 1.17, H - 0.12]];
      s.rahmen(felder, H, rau, stoff); s.kassette(felder[0]); s.kassette(felder[1]); s.glasfeld(felder[2], 2, 0.016, [2, 3], 0.024, stoff);
      s.kasten([st + 0.01, B - st - 0.01, 1.125, 1.155], 0, 0.014, L(1.02), rau, stoff); // Sohlbank unter der Scheibe
    } else if (art === BLATT.ALT_VOLL) {
      const st = 0.115, mi = B / 2, felder: number[][] = [];
      for (const [v0, v1] of [[0.24, 0.82], [0.96, 1.5], [1.62, H - 0.12]]) felder.push([st, mi - 0.04, v0, v1], [mi + 0.04, B - st, v0, v1]);
      s.rahmen(felder, H, rau, stoff); for (const f of felder) s.kassette(f);
      s.scheibe(mi, 1.56, 0.005, 0.014, g(0.9), 0.35, 0.8, 0.005); s.scheibe(mi, 1.56, 0.0055, 0.008, DUNKEL, 0.1, 0); // Spion
      if (!innen) { s.kasten([mi - 0.14, mi + 0.14, 0.862, 0.918], 0, 0.006, g(0.85), 0.4, 0.8); s.kasten([mi - 0.115, mi + 0.115, 0.874, 0.906], 0.006, 0.009, g(1), 0.34, 0.8); } // Briefschlitz
    } else if (art === BLATT.ALT_ZWEI) {
      const st = 0.085, felder = [[st, B - st, 0.24, 0.76], [st, B - st, 0.86, 1.0], [st, B - st, 1.17, H - 0.12]];
      s.rahmen(felder, H, rau, stoff); s.kassette(felder[0]); s.kassette(felder[1]); s.glasfeld(felder[2], 2, 0.016, [1, 3], 0.024, stoff);
      s.kasten([B - 0.024, B + 0.002, 0.05, H - 0.02], 0, 0.013, L(1.04), rau, stoff); // Schlagleiste
      s.kasten([B - 0.034, B + 0.002, H - 0.1, H - 0.02], 0, 0.02, L(1.0), rau, stoff); s.kasten([B - 0.034, B + 0.002, 0.05, 0.24], 0, 0.02, L(1.0), rau, stoff);
    } else if (art === BLATT.BLOCK_DRAHT) {
      const st = 0.09, felder = [[st, B - st, 0.2, 0.9], [st, B - st, 1.2, H - 0.1]];
      s.rahmen(felder, H, rau, stoff); s.glasfeld(felder[1], 3, 0.014, [1, 1], 0.02, stoff);
      s.kranz(felder[0], 0, 0.012, -0.012, L(0.8), rau, stoff); const n = 9, u0 = st + 0.012, br = (B - 2 * st - 0.024) / n; // Rippenblech
      for (let i = 0; i < n; i++) { const a = u0 + i * br; s.platte([a, a + br * 0.3, 0.212, 0.888], -0.012, L(0.62), rau, stoff); s.kasten([a + br * 0.3, a + br, 0.212, 0.888], -0.012, -0.004, L(1.02), rau, stoff, 'rou'); }
      s.kasten([0.012, B - 0.012, 0.02, 0.19], 0, 0.002, ZINK, 0.42, 0.7);
    } else if (art === BLATT.BLOCK_FELDER) {
      const st = 0.1, n = 5, v0 = 0.2, hf = (H - 0.1 - v0 + 0.05) / n, felder = Array.from({ length: n }, (_, i) => [st, B - st, v0 + i * hf, v0 + (i + 1) * hf - 0.05]);
      s.rahmen(felder, H, rau, stoff); for (const f of felder) s.glasfeld(f, 4, 0.013, [1, 1], 0.02, stoff);
      s.kasten([0.012, B - 0.012, 0.02, 0.185], 0, 0.002, ZINK, 0.42, 0.7);
    } else if (art === BLATT.MOD_STREIFEN) {
      const f = [B - 0.33, B - 0.22, 0.24, H - 0.22];
      s.rahmen([f], H, rau, stoff); s.glasfeld(f, 2, 0.01, [1, 1], 0.02, stoff, 0.7);
      for (const [a, c, d, e] of [[f[0] - 0.008, f[0], f[2] - 0.008, f[3] + 0.008], [f[1], f[1] + 0.008, f[2] - 0.008, f[3] + 0.008], [f[0], f[1], f[2] - 0.008, f[2]], [f[0], f[1], f[3], f[3] + 0.008]]) s.kasten([a, c, d, e], 0, 0.003, EDELSTAHL, 0.32, 0.85);
      if (!innen) s.kasten([0.01, B - 0.01, 0.015, 0.12], 0, 0.0025, EDELSTAHL, 0.36, 0.8);
    } else if (art === BLATT.MOD_LISENEN) {
      const felder = [0, 1, 2].map((i) => [B - 0.42, B - 0.22, 0.98 + i * 0.32, 1.18 + i * 0.32]);
      s.rahmen(felder, H, rau, stoff); for (const f of felder) s.glasfeld(f, 2, 0.01, [1, 1], 0.02, stoff, 0.7);
      for (let i = 0; i < 5; i++) { const v = 0.3 + i * 0.4; s.kasten([0.02, i > 1 && i < 5 ? B - 0.45 : B - 0.02, v, v + 0.008], 0, 0.002, EDELSTAHL, 0.32, 0.85, 'rln'); }
    } else if (art === BLATT.LADEN_METALL) {
      const f = [0.065, B - 0.065, 0.14, H - 0.08];
      s.rahmen([f], H, rau, stoff); s.glasfeld(f, 2, 0.014, [1, 1], 0.02, stoff);
      for (let i = 0; i < 9; i++) { const u = 0.14 + (i * (B - 0.3)) / 9; s.platte([u, u + 0.045, 1.47, 1.5], -0.0135, [0.34, 0.36, 0.37], 0.8, 0); } // Laufschutz-Streifen auf der Scheibe
      s.kasten([0.01, B - 0.01, 0.02, 0.13], 0, 0.002, ZINK, 0.42, 0.7);
    } else {
      const st = 0.1, felder = [[st, B - st, 0.2, 0.68], [st, B - st, 0.8, H - 0.11]];
      s.rahmen(felder, H, rau, stoff); s.kassette(felder[0]); s.glasfeld(felder[1], 2, 0.016, [1, 1], 0.024, stoff);
      s.kasten([st + 0.012, B - st - 0.012, 1.64, 1.664], -0.016, -0.002, L(0.95), rau, stoff, 'rln');
    }
    // Beschläge
    if (art === BLATT.ALT_ZWEI) s.schild(B - 0.052, 0.018); else if (art <= 4) s.schild(B - 0.056);
    else if (art === BLATT.MOD_STREIFEN || art === BLATT.MOD_LISENEN) {
      if (innen) s.schild(B - 0.056); else { s.griffstange(B - 0.11, 0.5, art === BLATT.MOD_STREIFEN ? 1.75 : 1.45); s.scheibe(B - 0.045, 0.98, 0.006, 0.02, g(0.9), 0.3, 0.85, 0.006); s.kasten([B - 0.0465, B - 0.0435, 0.971, 0.989], 0.006, 0.0063, DUNKEL, 0.8, 0, 'rouln'); }
    } else { s.griffstange(B - 0.034, 0.78, 1.42, 0.013); s.scheibe(B - 0.034, 0.62, 0.006, 0.013, STAHL, 0.3, 0.85, 0.006); }
    if (holz && !innen) { // Wetterschenkel
      viereck(b, s.w, [[s.u(0.01), 0.03, 0.026], [s.u(B - 0.01), 0.03, 0.026], [s.u(B - 0.01), 0.085, 0.002], [s.u(0.01), 0.085, 0.002]], L(1.05), rau, stoff);
      viereck(b, s.w, [[s.u(0.01), 0.03, 0], [s.u(B - 0.01), 0.03, 0], [s.u(B - 0.01), 0.03, 0.026], [s.u(0.01), 0.03, 0.026]], L(0.5), rau, stoff);
    }
    if (innen) {
      for (const v of art >= 3 && art <= 6 ? [0.22, 1.02, H - 0.22] : [0.24, H - 0.24]) { // Bänder
        s.stange([0.0, v - 0.055, 0.007], [0.0, v + 0.055, 0.007], 0.0085, g(0.8), 0.4, 0.75, 6); s.kasten([0.006, 0.05, v - 0.045, v + 0.045], 0, 0.003, g(0.75), 0.42, 0.75);
      }
      if (art !== BLATT.ALT_ZWEI && art !== BLATT.ALT_VOLL) { // Türschließer mit Arm
        const v = H - 0.07;
        s.kasten([0.13, 0.36, v - 0.03, v + 0.03], 0, 0.045, STAHL, 0.45, 0.6);
        s.stange([0.27, v + 0.03, 0.026], [0.27, v + 0.05, 0.026], 0.012, STAHL); s.kasten([0.27, 0.47, v + 0.042, v + 0.052], 0.016, 0.036, STAHL, 0.45, 0.6, '');
      }
    }
  }
}
/** Drücker in seiner Drehachse: Hals, Griff zum Band hin, Rückbug (u zur Schlosskante, t aus dem Blatt) */
export function drueckerForm(b: Bauer, w: Wand, m: Stoffe) {
  const g = m.griff;
  scheibe(b, w, 0, 0, 0.008, 0.017, g(0.85), 0.35, 0.8, 0.008);
  stange(b, w, [0, 0, 0], [0, 0, 0.046], 0.0085, g(0.95), 0.3, 0.85, 7); stange(b, w, [0.0085, 0, 0.046], [-0.112, 0, 0.046], 0.0085, g(1), 0.28, 0.85, 7);
  stange(b, w, [-0.112, 0, 0.0545], [-0.112, 0, 0.018], 0.0085, g(0.95), 0.3, 0.85, 7); scheibe(b, w, 0, 0, 0.0545, 0.0085, g(1), 0.3, 0.85, 0, 8);
}

// ---------- Portal ----------
export interface PortalMass { /** Mitte, Unterkante (Türboden), Rohbreite halb, Rohhöhe */ u: number; v: number; hb: number; h: number; /** Außenseite des Blatts */ aBlatt: number; echt: boolean; r: number; /** Türboden über Gelände davor, Gelände 0,6 m davor relativ dazu */ stufe: number; /** höchste Kante, die noch auf der Wand liegt (über Türboden) */ oben: number; matte: boolean }
/** Gewände, Rahmen, Kämpfer, Oberlicht, Sturz, Schwelle und Stufe einer Tür. Bei echten Türen steckt darin der Türrahmen aus dem
 *  Innenraum (stadt.ts, flaeche 3: ±0,16 m vor und hinter der Wand) und verschwindet vollständig. */
export function portal(b: Bauer, w: Wand, m: PortalMass, st: TuerStil) {
  const c = ort(w, m.u, m.v, 0), hl = m.hb - RAHMEN, art = st.hausart, vorn = 0.178, hinten = m.echt ? -0.176 : 0, H = m.h - 0.015;
  const ton = 0.92 + 0.16 * fr(m.r * 17.3), alt = art === 'alt', holz = alt || art === 'fw' || st.blatt === BLATT.LADEN_HOLZ;
  const stein: Farbe = alt ? mal(SANDSTEIN, ton) : art === 'block' ? mal(BETON, 1.15 * ton) : art === 'fw' ? [0.2, 0.13, 0.085] : art === 'laden' ? (holz ? mal(st.farbe, 0.92) : st.farbe) : ZARGE;
  const gRau = alt ? 0.88 : art === 'block' ? 0.92 : holz ? 0.55 : 0.42, gMet = art === 'modern' || (art === 'laden' && !holz) ? 0.35 : 0;
  const rF = art === 'modern' ? ZARGE : st.farbe, rRau = holz ? 0.52 : 0.4, rMet = holz ? 0 : 0.35;
  const br = alt ? (m.echt ? 0.22 : 0.27) : art === 'block' ? 0.2 : 0.175, fase = alt ? 0.03 : art === 'block' ? 0.012 : 0.006;
  // Oberlicht über dem Kämpfer: nur als Fläche vor der Wand (dort ist kein Loch), wirkt durch das 18 cm tiefe Gewände trotzdem tief
  const kOben = m.h + 0.105, dach = Math.min(m.oben, 2.84), frei = dach - (alt ? 0.24 : 0.17), voll = frei - kOben > 0.15 && art !== 'laden' && art !== 'fw', oben = voll ? frei : kOben, sturz = voll ? dach : Math.min(m.oben, oben + (art === 'laden' ? 0.12 : 0.14));
  const innenA = m.echt ? -0.055 : 0;

  for (const s of [-1, 1]) {
    const q = ort(w, m.u + s * hl, m.v, 0, s), unten = -Math.max(0, m.stufe) - 0.1;
    // Gewändeschenkel, bei Sandstein aus einzelnen Quadern mit Fugen
    const n = alt ? 4 : 1, h0 = alt ? 0.42 : unten;
    if (alt) {
      b.quader(q, 0.004, br - 0.004, unten, oben, 0, vorn - 0.007, mal(stein, 0.55), 0.95, 0);
      b.quader(q, -0.0, br + 0.012, unten, h0 - 0.005, 0, vorn + 0.008, mal(stein, 0.86), gRau, 0); // Sockelstein
    }
    for (let i = 0; i < n; i++) {
      const v0 = alt ? h0 + ((oben - h0) * i) / n + 0.004 : h0, v1 = alt ? h0 + ((oben - h0) * (i + 1)) / n - 0.004 : oben, f = mal(stein, alt ? 0.94 + 0.12 * fr(m.r * 31.7 + i * 0.37 + s * 0.21) : 1);
      viereck(b, q, [[fase, v0, vorn], [br, v0, vorn], [br, v1, vorn], [fase, v1, vorn]], f, gRau, gMet);
      viereck(b, q, [[0, v0, vorn - fase], [fase, v0, vorn], [fase, v1, vorn], [0, v1, vorn - fase]], mal(f, 1.04), gRau, gMet);
      viereck(b, q, [[0, v0, 0], [0, v0, vorn - fase], [0, v1, vorn - fase], [0, v1, 0]], mal(f, 0.84), gRau, gMet);
      viereck(b, q, [[br, v0, vorn], [br, v0, 0], [br, v1, 0], [br, v1, vorn]], mal(f, 0.94), gRau, gMet);
    }
    if (m.echt) viereck(b, q, [[0, -0.02, innenA], [0, -0.02, 0], [0, H, 0], [0, H, innenA]], mal(stein, 0.7), gRau, gMet); // Leibung in der Öffnung; darüber ist die Wand zu
    // Anschlag mit Dichtung vor dem Blatt, dahinter (nur echte Türen) der Blendrahmen in den Raum
    b.quader(q, -0.032, 0, 0, H, m.aBlatt + 0.002, m.aBlatt + 0.043, mal(rF, 0.9), rRau, rMet, 'rnuo');
    b.quader(q, -0.037, -0.032, 0, H, m.aBlatt + 0.002, m.aBlatt + 0.012, GUMMI, 0.9, 0, 'rnuo');
    if (m.echt) b.quader(q, 0, 0.18, -0.02, m.h + 0.105, hinten, innenA, mal(rF, 0.95), rRau, rMet, 'u');
  }
  // Kämpfer (verdeckt den Sturz des Innenrahmens), Anschlag oben
  const kA = voll ? 0.168 : vorn - 0.004, kU = m.echt ? Math.max(hl, 0.712 + (m.hb - 0.6)) : hl;
  b.quader(c, -hl, hl, H, kOben, innenA, kA, mal(rF, 1), rRau, rMet, voll ? 'rln' : 'rlno');
  if (m.echt) b.quader(c, -kU, kU, H, kOben, hinten, innenA, mal(rF, 0.95), rRau, rMet, '');
  b.quader(c, -hl, hl, H - 0.032, H, m.aBlatt + 0.002, m.aBlatt + 0.043, mal(rF, 0.85), rRau, rMet, 'rlno');
  if (voll && alt) { b.quader(c, -hl, hl, m.h + 0.02, m.h + 0.05, kA, kA + 0.012, mal(rF, 1.05), rRau, rMet, 'rln'); }

  if (voll) { // Oberlicht
    const v0 = kOben, v1 = oben, l = 0.03, a = 0.03, gl = FEST(st.farbe, st.griff).glas(2);
    if ((art === 'modern' && fr(m.r * 23.1) < 0.35) || (art === 'block' && fr(m.r * 23.1) < 0.4)) { // geschlossene Kopfplatte
      platte(b, c, [-hl, hl, v0, v1], 0.05, art === 'modern' ? mal(rF, 1.1) : mal(st.farbe, 0.9), 0.45, 0.3);
      b.quader(c, -hl, hl, v0, v0 + 0.012, 0.05, 0.062, mal(rF, 0.6), 0.5, 0.3, 'rln');
    } else {
      platte(b, c, [-hl + l, hl - l, v0 + l, v1 - l], a, GLAS, 0.07, gl);
      for (const r of [[-hl, hl, v0, v0 + l], [-hl, hl, v1 - l, v1], [-hl, -hl + l, v0 + l, v1 - l], [hl - l, hl, v0 + l, v1 - l]]) b.quader(c, r[0], r[1], r[2], r[3], a, a + 0.03, mal(rF, 0.95), rRau, rMet);
      if (alt) { // Fächersprossen
        const rx = hl - l - 0.02, ry = v1 - v0 - 2 * l - 0.015, y0 = v0 + l, p = (k: number, f: number): P3 => [Math.cos(k * Math.PI) * rx * f, y0 + Math.sin(k * Math.PI) * ry * f, 0], sp = (A: P3, B: P3, br2: number) => {
          const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, ox = (-dy / L) * br2 / 2, oy = (dx / L) * br2 / 2, t = a + 0.02;
          viereck(b, c, [[A[0] - ox, A[1] - oy, t], [B[0] - ox, B[1] - oy, t], [B[0] + ox, B[1] + oy, t], [A[0] + ox, A[1] + oy, t]], rF, rRau, rMet);
          viereck(b, c, [[A[0] - ox, A[1] - oy, a], [B[0] - ox, B[1] - oy, a], [B[0] - ox, B[1] - oy, t], [A[0] - ox, A[1] - oy, t]], mal(rF, 0.7), rRau, rMet);
          viereck(b, c, [[A[0] + ox, A[1] + oy, t], [B[0] + ox, B[1] + oy, t], [B[0] + ox, B[1] + oy, a], [A[0] + ox, A[1] + oy, a]], mal(rF, 0.95), rRau, rMet);
        };
        for (let i = 1; i < 6; i++) sp(p(i / 6, 0.3), p(i / 6, 1), 0.016);
        for (let i = 0; i < 8; i++) { sp(p(i / 8, 1), p((i + 1) / 8, 1), 0.018); if (i % 2 === 0) sp(p(i / 8, 0.3), p((i + 2) / 8, 0.3), 0.018); }
      } else b.quader(c, -0.012, 0.012, v0 + l, v1 - l, a, a + 0.026, mal(rF, 0.95), rRau, rMet, 'rou');
    }
  }
  if (art === 'laden' && m.echt && m.h > 2.3) { // Oberlicht in der hohen Ladenöffnung, in der Ebene des Blatts
    const v0 = 2.125, v1 = H, a = m.aBlatt - 0.03;
    platte(b, c, [-hl, hl, v0 + 0.05, v1], a, GLAS, 0.07, 2 * GLAS_FEST);
    viereck(b, c, [[hl, v0 + 0.05, a - 0.006], [-hl, v0 + 0.05, a - 0.006], [-hl, v1, a - 0.006], [hl, v1, a - 0.006]], [0.3, 0.34, 0.37], 0.2, 0);
    b.quader(c, -hl, hl, v0, v0 + 0.055, m.aBlatt - 0.05, m.aBlatt + 0.03, mal(rF, 0.95), rRau, rMet, 'ln'); b.quader(c, -0.02, 0.02, v0 + 0.055, v1, m.aBlatt - 0.05, m.aBlatt + 0.02, mal(rF, 0.95), rRau, rMet, 'ou');
  }
  // Sturz und Kopfplatte
  const sB = hl + br + (alt ? 0.012 : 0);
  if (sturz > oben + 0.02) {
    b.quader(c, -sB, sB, oben + (alt ? 0.004 : 0), sturz - 0.035, 0, vorn, stein, gRau, gMet);
    b.quader(c, -sB - 0.012, sB + 0.012, sturz - 0.035, sturz, 0, 0.19, mal(stein, 1.06), gRau, gMet);
    if (alt) viereck(b, c, [[-0.062, oben - 0.012, 0.19], [0.062, oben - 0.012, 0.19], [0.09, sturz - 0.035, 0.19], [-0.09, sturz - 0.035, 0.19]], mal(stein, 1.1), gRau, 0);
    if (alt) for (const s of [-1, 1]) viereck(b, ort(c, 0, 0, 0, s), [[0.062, oben - 0.012, 0.19], [0.062, oben - 0.012, 0.16], [0.09, sturz - 0.035, 0.16], [0.09, sturz - 0.035, 0.19]], mal(stein, 0.85), gRau, 0);
  }
  // gemaltes Gewände des Shaders abdecken (bis hb + 0,2 und 3,0 m über dem Wandfuß)
  if (!m.echt) { const f: Farbe = alt ? mal(stein, 0.97) : art === 'block' ? mal(BETON, 1.25) : [0.3, 0.31, 0.32], x = m.hb + 0.21; b.quader(c, -x, x, -m.v - 0.02, Math.min(m.oben, 3.01 - m.v), 0, 0.015, f, 0.85, 0); }

  // Schwelle, Setzstufe und Tritt
  const sF: Farbe = art === 'modern' || art === 'laden' ? mal(BETON, 0.95) : art === 'block' ? mal(BETON, 0.85) : mal(SANDSTEIN, 0.78 * ton), kopf = hl + br;
  b.quader(c, -hl, hl, -0.02, 0.012, m.echt ? -0.19 : 0, 0.192, art === 'alt' ? mal(sF, 0.95) : [0.4, 0.41, 0.42], 0.6, art === 'alt' ? 0 : 0.5, 'lnu');
  if (m.stufe > 0.035) {
    const n = m.stufe > 0.42 ? 3 : m.stufe > 0.21 ? 2 : 1, tritt = Math.min(kopf + 0.04, m.hb + 0.3);
    for (let i = 0; i < n; i++) { // i = 0 oberste Stufe, je Stufe eine leicht überstehende Trittkante
      const v1 = -0.012 - (m.stufe * i) / n, a = 0.42 - (n - 1 - i) * 0.1;
      b.quader(c, -tritt, tritt, -m.stufe - 0.12, v1 - 0.03, 0, a - 0.012, mal(sF, 0.82), 0.93, 0); b.quader(c, -tritt - 0.01, tritt + 0.01, v1 - 0.03, v1, 0, a, sF, 0.88, 0, 'r');
    }
  } else b.quader(c, -hl, hl, -m.stufe - 0.1, -0.02, 0, 0.186, mal(sF, 0.8), 0.9, 0, 'rlnuo');
  if (m.matte) { // Fußabstreifer: Rahmen mit Gummiprofil, liegt flach vor der Tür
    const v = -m.stufe, x = Math.min(0.36, hl * 0.7), a0 = m.stufe > 0.035 ? 0.46 : 0.24;
    b.quader(c, -x, x, v - 0.03, v + 0.012, a0, a0 + 0.36, [0.3, 0.3, 0.3], 0.5, 0.6);
    for (let i = 0; i < 7; i++) b.quader(c, -x + 0.015, x - 0.015, v, v + 0.018, a0 + 0.02 + i * 0.047, a0 + 0.054 + i * 0.047, GUMMI, 0.95, 0, 'rlnu');
  }
}

// ---------- Material der bewegten Blätter ----------
/** Vertexfarbe mit Lack-Merker, Holzmaserung, Schmutz, spiegelndes Glas; iTuer = Türmitte und Richtung ins Haus (Weltachsen x, z) */
export function blattMaterial(nacht: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.customProgramCacheKey = () => 'hausdetail-tuerblatt';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNacht = nacht; laternenUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 stoff; attribute vec4 iTuer; varying vec2 vStoff; varying vec3 vLok; varying vec3 vInnen; varying float vSaat; varying vec3 vOrt;')
      .replace('#include <color_vertex>', `#include <color_vertex>
vColor.rgb = color.r < -0.5 ? instanceColor.rgb * color.g : color.rgb;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vStoff = stoff; vLok = position; vSaat = fract(iTuer.x * 0.37 + iTuer.y * 0.21) * 40.0;
vOrt = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vInnen = vec3(dot(vOrt.xz - iTuer.xy, iTuer.zw), iTuer.zw);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNacht; varying vec2 vStoff; varying vec3 vLok; varying vec3 vInnen; varying float vSaat; varying vec3 vOrt;${LATERNEN_GLSL}
float tuH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float tuR(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(tuH(i), tuH(i + vec2(1,0)), f.x), mix(tuH(i + vec2(0,1)), tuH(i + vec2(1,1)), f.x), f.y); }
// gespiegelte Straße gegenüber wie bei den Fenstern (feSpiegel, fenster.ts), einfacher: Häuserzeile, Bäume, Himmel; wandert mit dem Blick und dem Türwinkel
vec3 tuSpiegel(float quer, float v, vec3 r) {
  float t = 19.0 / max(r.z, 0.08), w = 0.05 + 0.006 * t; vec2 q = vec2(quer, v) + r.xy * t;
  float nr = floor(q.x / 11.0), h1 = tuH(vec2(nr, 3.0)), h2 = tuH(vec2(nr, 8.0)), dach = 8.0 + 4.5 * h1 + (h2 < 0.55 ? 3.4 * (1.0 - abs(fract(q.x / 11.0) * 2.0 - 1.0)) : 0.0);
  vec3 c = mix(vec3(0.66, 0.72, 0.76), vec3(0.2, 0.36, 0.62), smoothstep(0.0, 0.62, r.y)), haus = mix(vec3(0.42, 0.36, 0.3), vec3(0.5, 0.47, 0.42), h2) * (0.5 + 0.4 * h1);
  vec2 f = abs(vec2(fract(q.x / 2.75) - 0.5, fract(q.y / 3.1) - 0.52));
  haus *= 1.0 - 0.65 * smoothstep(0.24 + w * 0.3, 0.2 - w * 0.1, f.x) * smoothstep(0.3 + w * 0.3, 0.24 - w * 0.1, f.y);
  c = mix(c, haus, smoothstep(w, -w, q.y - dach));
  c = mix(c, vec3(0.06, 0.08, 0.04), smoothstep(w * 3.0, -w * 3.0, q.y - 3.0 - 6.0 * tuR(vec2(q.x * 0.13, 5.0)) - 1.2 * tuR(vec2(q.x * 0.9, 3.0))));
  return mix(c, vec3(0.2, 0.195, 0.185), smoothstep(w, -w, q.y));
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vStoff.x;
float tuGlas = vStoff.y > 9.5 ? vStoff.y - 10.0 : vStoff.y; bool glas = vStoff.y > 1.5, holz = vStoff.y < -0.5;
vec2 tuP = vLok.xy + vSaat;
if (!glas) {
  float nah = 1.0 - smoothstep(9.0, 22.0, length(vViewPosition));
  float grob = tuR(tuP * 3.0), fein = tuR(tuP * 60.0);
  diffuseColor.rgb *= 0.9 + 0.2 * grob;
  if (holz) { // Maserung längs, Pinselstriche; unten verwittert und stellenweise bis aufs Holz abgeblättert
    float faser = tuR(vec2(tuP.x * 95.0 + 3.0 * tuR(tuP * vec2(7.0, 1.1)), tuP.y * 3.2));
    diffuseColor.rgb *= 1.0 + nah * (0.26 * faser - 0.13); roughnessFactor += nah * 0.16 * (faser - 0.4);
    float ab = smoothstep(0.66, 0.74, tuR(tuP * vec2(26.0, 9.0)) * 0.6 + tuR(tuP * 5.0) * 0.4 + 0.2 * smoothstep(0.55, 0.0, vLok.y) - 0.05);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.25, 0.2) * (0.7 + 0.5 * faser), ab * 0.75); roughnessFactor = mix(roughnessFactor, 0.9, ab);
  } else roughnessFactor += 0.1 * (fein - 0.5) * nah + 0.12 * (grob - 0.5);
  // Spritzwasser und Staub unten, Griffspuren auf Höhe des Schlosses
  float dreck = smoothstep(0.6, 0.0, vLok.y) * (0.45 + 0.55 * tuR(tuP * vec2(9.0, 5.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.15), dreck * 0.5); roughnessFactor = clamp(mix(roughnessFactor, 0.95, dreck * 0.6), 0.05, 1.0);
}`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = glas ? 0.0 : max(vStoff.y, 0.0);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
// im Haus: tief im Raum oder dem Raum zugewandt
vec3 nWelt = inverseTransformDirection(normal, viewMatrix);
float raumTiefe = max(smoothstep(0.12, 0.35, vInnen.x), smoothstep(0.1, 0.6, dot(nWelt.xz, vInnen.yz)) * step(0.08, vInnen.x));
totalEmissiveRadiance += diffuseColor.rgb * laternenlicht(vOrt) * (1.0 - raumTiefe); // Straßenlaterne, nicht ins Haus hinein
if (glas) {
  vec3 V = normalize(vViewPosition), N = normal;
  if (tuGlas > 3.5) { float r = 6.2832 * (vLok.x * 55.0 + 1.2 * tuR(tuP * 24.0)); N = normalize(N + 0.22 * vec3(cos(r), 0.5 * sin(vLok.y * 90.0 + r), 0.0) * (1.0 - smoothstep(4.0, 14.0, vViewPosition.z))); } // Strukturglas
  else N = normalize(N + 0.012 * vec3(tuR(tuP * 4.0) - 0.5, tuR(tuP * 4.0 + 9.0) - 0.5, 0.0));
  vec3 R = inverseTransformDirection(reflect(-V, N), viewMatrix);
  float F = 0.05 + 0.95 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0); vec2 nq = normalize(nWelt.xz);
  vec3 schein = tuSpiegel(dot(vOrt.xz, vec2(nq.y, -nq.x)), vLok.y, vec3(dot(R.xz, vec2(nq.y, -nq.x)), R.y, dot(R.xz, nq))) * (F * 1.7 + 0.11);
  if (tuGlas > 3.5) schein += vec3(0.05, 0.06, 0.06) * (0.6 + 0.6 * tuR(vec2(vLok.x * 90.0, vLok.y * 30.0)));
  if (vStoff.y > 9.5) { // Raumseite: bei geschlossener Tür fällt das Tageslicht durch die Scheibe
    float zu = smoothstep(0.55, 0.98, dot(nWelt.xz, vInnen.yz));
    float v = vLok.y; schein += zu * mix(vec3(0.42, 0.42, 0.38), vec3(0.62, 0.7, 0.78), smoothstep(1.2, 1.9, v)) * (0.75 + 0.35 * tuR(vec2(vLok.x * 5.0, v * 4.0) + vSaat)) * 0.8;
  }
  if (tuGlas > 2.5 && tuGlas < 3.5) { // Drahtgeflecht, geht in der Ferne in einen Grauton über
    vec2 g = vLok.xy / 0.0127, d = abs(fract(g) - 0.5), w = fwidth(g); float l = 1.0 - min(smoothstep(0.43, 0.43 - max(w.x, 0.02), d.x), smoothstep(0.43, 0.43 - max(w.y, 0.02), d.y));
    schein = mix(schein, vec3(0.16, 0.17, 0.17), mix(l * 0.75, 0.16, clamp(max(w.x, w.y) * 1.6, 0.0, 1.0)));
  }
  schein = mix(schein, vec3(0.15, 0.14, 0.12), 0.28 * smoothstep(0.5, 0.85, tuR(tuP * 2.3)) + 0.12); // Staubschleier
  totalEmissiveRadiance += schein * (1.0 - 0.94 * uNacht);
} else if (vStoff.y > 0.5) { // Beschläge: die Umgebungskarte ist fast schwarz, Metall bekäme sonst keine Spiegelung
  vec3 R = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
  totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.3, 0.29, 0.27), vec3(0.75, 0.82, 0.9), smoothstep(-0.25, 0.5, R.y)) * vStoff.y * (1.0 - 0.45 * raumTiefe) * (1.0 - 0.9 * uNacht);
} else totalEmissiveRadiance += diffuseColor.rgb * vec3(${INNEN_STREU}) * raumTiefe * (1.0 - 0.75 * uNacht);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(${INNEN_HIMMEL}), raumTiefe); reflectedLight.indirectSpecular *= 1.0 - 0.7 * raumTiefe;`);
  };
  return m;
}
