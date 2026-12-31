// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/moebelformen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Möbel mit echten Formen (22.12., Robin: Innenräume „detailreicher“): gebrochene Kanten, Polster, gedrechselte Beine statt Quader.
// Nur Bild – Umriss und Höhe bleiben die der Kollisionskästen aus haeuser.ts, Beuteplätze passen unverändert.
import { KAT, type Haeuser, type Kasten } from '../../../raid-kern/src/haeuser.ts';
import type { Bauer } from './moebelbild.ts';

type Farbe = [number, number, number];
const F = (n: number): Farbe => [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
const HOLZ = [0x8a6240, 0x6b4a30, 0xb08a60, 0x5d4636, 0xc9a77c, 0x74502f, 0x9b7653, 0x4a3524].map(F);
const SOFA = [0x6d7b8c, 0x8c5a4a, 0x4f6b52, 0x7a6a8c, 0xa08a6a, 0x3f4a5c, 0x9c4f4f, 0x58606a, 0x6a4a32, 0x33302e].map(F);
const KISSEN = [0xd8b060, 0xb85a3c, 0x4a7a86, 0xd8cdb8, 0x7a8a5a, 0x9a4a5a].map(F), DECKE = [0x5e7288, 0x8a4f48, 0x5f7a5c, 0xb09a72, 0x6f5f86, 0x9aa0a4].map(F);
const LACK = [0xe6e2d8, 0xc8d0cc, 0x7d8f86, 0xd8c8a8].map(F);
const WEISS = F(0xe8e6e0), LAKEN = F(0xe4e0d6), METALL = F(0xb8bcc0), CHROM = F(0x9ba1a6), DUNKEL = F(0x2a2c2e), SCHWARZ = F(0x17181a), GUSS = F(0x26282a), MESSING = F(0xb8944c), DUNKELHEIT = F(0x0e0d0c);
const BUERO_SITZ = [0x2b3038, 0x3a4a5e, 0x4a3030, 0x2e4038].map(F);
const mal = (f: Farbe, k: number): Farbe => [f[0] * k, f[1] * k, f[2] * k];
export const istLokal = (kat: number) => kat === KAT.GASTRO || kat === KAT.KNEIPE || kat === KAT.BAECKER || kat === KAT.WIRTSHAUS || kat === KAT.RATSKELLER || kat === KAT.THEATER;
/** Zufall aus der Lage: überall gleich, zieht nicht an der Zufallsfolge des Hauses */
const lage = (x: number, y: number, n: number) => Math.abs(Math.sin(x * 12.9898 + y * 78.233 + n * 37.719) * 43758.5453) % 1;

/** Zeichenhilfe in Möbel-Koordinaten: a entlang der Breite, c entlang der Tiefe */
export class Stift {
  constructor(readonly b: Bauer, readonly x: number, readonly y: number, readonly z: number, readonly ux: number, readonly uy: number) {}
  o(a: number, c: number): [number, number] { return [this.x + this.ux * a - this.uy * c, this.y + this.uy * a + this.ux * c]; }
  /** Körper mit gebrochenen, weich schattierten Kanten (Radius r) */
  K(a: number, c: number, w: number, t: number, z0: number, z1: number, f: Farbe, hell = 1, r = 0.012) { const [x, y] = this.o(a, c); this.b.koerper(x, y, this.ux, this.uy, w, t, this.z + z0, this.z + z1, f, hell, r, 0, false); }
  /** Polster: große Rundung, gewölbte Oberseite, Stoff im Shader */
  P(a: number, c: number, w: number, t: number, z0: number, z1: number, f: Farbe, hell = 1, r = 0.05, bauch = 0.02) { const [x, y] = this.o(a, c); this.b.koerper(x, y, this.ux, this.uy, w, t, this.z + z0, this.z + z1, f, hell, r, bauch, true); }
  /** flacher Quader für Fugen, Schlitze, Papier */
  Q(a: number, c: number, w: number, t: number, z0: number, z1: number, f: Farbe, hell = 1) { const [x, y] = this.o(a, c); this.b.quader(x, y, this.ux, this.uy, w, t, this.z + z0, this.z + z1, f, hell); }
  /** Drehteil: Profil aus [Radius, Höhe] von unten nach oben */
  D(a: number, c: number, profil: [number, number][], f: Farbe, hell = 1, n = 8) { const [x, y] = this.o(a, c); this.b.dreh(x, y, this.z, profil, f, hell, n); }
  /** Bahn: weicher Körper aus waagrechten Ovalen von unten nach oben, je Ring [a, c, Höhe, Halbmaß a, Halbmaß c, Falten 0..0,6]; oben geschlossen.
   *  Falten = jeder zweite Punkt nach innen und dunkler (n gerade). grob: halbe Ecken, keine Falten */
  B(ringe: number[][], f: Farbe, hell = 1, n = 8, stoff = false) {
    const g = this.b.grob; if (g) { n = Math.max(4, n >> 1); if (ringe.length > 3) ringe = ringe.filter((_, i) => i % 2 === 0 || i === ringe.length - 1); }
    const P: number[] = [], K: number[] = [], l = ringe[ringe.length - 1], alle = [...ringe, [l[0], l[1], l[2] + Math.min(l[3], l[4]) * 0.3, l[3] * 0.05, l[4] * 0.05]];
    for (const [a, c, h, ra, rc, fa = 0] of alle) for (let j = 0; j < n; j++) {
      const v = g || !fa ? 0 : j % 2 ? -fa : fa, w = (j / n) * Math.PI * 2, [x, y] = this.o(a + Math.cos(w) * ra * (1 + v), c + Math.sin(w) * rc * (1 + v * Math.min(1, ra / rc)));
      P.push(x, y, this.z + h); K.push(1 + v * 0.55);
    }
    this.b.netz(P, K, alle.length, n, f, hell, stoff);
  }
  /** Rohr entlang von Punkten [a, c, Höhe]; r fest oder je Punkt, beide Enden geschlossen. quer = Richtung quer zum Verlauf (Normale der Biegeebene) */
  R(punkte: number[][], r: number | number[], f: Farbe, hell = 1, n = 6, quer: number[] = [0, 1, 0], kuppe = 0.15) {
    let rad = typeof r === 'number' ? punkte.map(() => r) : r;
    if (this.b.grob) { n = Math.max(3, n >> 1); if (punkte.length > 4) { const an = (_: unknown, i: number) => i % 2 === 0 || i === punkte.length - 1; rad = rad.filter(an); punkte = punkte.filter(an); } }
    const P: number[] = [], K: number[] = [], m = punkte.length;
    const ring = (i: number, k: number, vor: number) => {
      const p = punkte[i], u = punkte[Math.max(0, i - 1)], o = punkte[Math.min(m - 1, i + 1)];
      let tx = o[0] - u[0], ty = o[1] - u[1], tz = o[2] - u[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let ex = quer[1] * tz - quer[2] * ty, ey = quer[2] * tx - quer[0] * tz, ez = quer[0] * ty - quer[1] * tx; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
      const fx = ty * ez - tz * ey, fy = tz * ex - tx * ez, fz = tx * ey - ty * ex;
      for (let j = 0; j < n; j++) { const w = (j / n) * Math.PI * 2, c = Math.cos(w) * rad[i] * k, s = Math.sin(w) * rad[i] * k, [x, y] = this.o(p[0] + tx * vor + ex * c + fx * s, p[1] + ty * vor + ey * c + fy * s); P.push(x, y, this.z + p[2] + tz * vor + ez * c + fz * s); K.push(1); }
    };
    ring(0, 0.05, -rad[0] * kuppe); for (let i = 0; i < m; i++) ring(i, 1, 0); ring(m - 1, 0.05, rad[m - 1] * kuppe);
    this.b.netz(P, K, m + 2, n, f, hell);
  }
  /** Knäuel: zerknüllter Stoff, Halbkugel mit verschobenen Punkten (Zufall aus der Lage) */
  N(a: number, c: number, w: number, t: number, z0: number, h: number, f: Farbe, hell = 1, saat = 0) {
    const g = this.b.grob, n = g ? 5 : 9, [mx, my] = this.o(a, c), P: number[] = [], K: number[] = [], hoehen = g ? [0, 0.75, 1] : [0, 0.45, 0.8, 1], breiten = g ? [1, 0.65, 0.05] : [1, 0.92, 0.6, 0.08];
    for (let i = 0; i < hoehen.length; i++) for (let j = 0; j < n; j++) {
      const q = lage(mx, my, saat * 53 + i * 11 + j), v = (j / n) * Math.PI * 2, r = breiten[i] * (0.72 + 0.5 * q), [x, y] = this.o(a + Math.cos(v) * w * 0.5 * r, c + Math.sin(v) * t * 0.5 * r);
      P.push(x, y, this.z + z0 + h * hoehen[i] * (i ? (i === hoehen.length - 1 ? 0.95 : 0.7) + (i === hoehen.length - 1 ? 0.15 : 0.45) * lage(my, mx, saat * 31 + i * 7 + j) : 1)); K.push(0.68 + 0.5 * q);
    }
    this.b.netz(P, K, hoehen.length, n, f, hell, true);
  }
  /** Kugel oder Ei: Mitte (a, c, h), Halbmaße */
  E(a: number, c: number, h: number, ra: number, rc: number, rh: number, f: Farbe, hell = 1, n = 8) {
    if (n >= 12) { this.B(Array.from({ length: 9 }, (_, i) => { const w = ((i + 0.6) / 9.2 - 0.5) * Math.PI; return [a, c, h + rh * Math.sin(w), ra * Math.cos(w), rc * Math.cos(w)]; }), f, hell, n); return; } // große Kugeln (Globus, Teddy) rund
    this.B([[a, c, h - rh * 0.98, ra * 0.2, rc * 0.2], [a, c, h - rh * 0.6, ra * 0.8, rc * 0.8], [a, c, h, ra, rc], [a, c, h + rh * 0.6, ra * 0.8, rc * 0.8], [a, c, h + rh * 0.93, ra * 0.36, rc * 0.36]], f, hell, n);
  }
  /** gleiche Hilfe, um w gedreht und nach (a, c) verschoben */
  neu(a: number, c: number, w: number) { const [x, y] = this.o(a, c), k = Math.cos(w), s = Math.sin(w); return new Stift(this.b, x, y, this.z, this.ux * k - this.uy * s, this.uy * k + this.ux * s); }
}

/** Fenster hinter einem Wandmöbel? Gleiches Raster wie der Wand-Shader (stadt.ts). streng: Möbel ohne Außenwand dahinter zählen nicht */
export function fensterDahinter(hs: Haeuser, h: number, k: Kasten, streng = false) {
  const r = hs.ringVon(h), n = r.length / 2, stil = hs.stil ? hs.stil[h] / 255 : 0.5, abstand = 2.5 + ((stil * 7.3) % 1) * 1.2, fb = 1.05 + ((stil * 3.1) % 1) * 0.35;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = r[i * 2], ay = r[i * 2 + 1], l = Math.hypot(r[j * 2] - ax, r[j * 2 + 1] - ay) || 1, ux = (r[j * 2] - ax) / l, uy = (r[j * 2 + 1] - ay) / l;
    const u = (k.x - ax) * ux + (k.y - ay) * uy, d = Math.abs(-(k.x - ax) * uy + (k.y - ay) * ux);
    if (Math.abs(ux * k.ux + uy * k.uy) < 0.99 || d > k.t / 2 + 0.1 || u < 0 || u > l) continue;
    if (l <= 2.2) return false;
    const zahl = Math.max(1, Math.floor((l - 1.4) / abstand)), off = (l - zahl * abstand) / 2;
    for (let q = 0; q < zahl; q++) if (Math.abs(off + (q + 0.5) * abstand - u) < (fb + k.w) / 2 + 0.05) return true;
    return false;
  }
  return !streng;
}

/** Stuhl, Lehne bei c = +t/2. art: 0 Sprossen, 1 geformtes Brett, 2 gepolstert */
function stuhl(s: Stift, w: number, h: number, f: Farbe, art: number, polster: Farbe) {
  const bein = (a: number, c: number, hoch: number) => s.D(a, c, [[0.013, 0], [0.021, hoch]], f, 0.85, 6), q = w / 2 - 0.03;
  bein(-q, -q, 0.42); bein(q, -q, 0.42);
  for (const a of [-q, q]) { s.K(a, q, 0.036, 0.036, 0, h - 0.02, f, 0.9, 0.008); s.Q(a, 0, 0.018, w - 0.08, 0.2, 0.225, f, 0.8); }
  s.Q(0, -q, w - 0.08, 0.018, 0.27, 0.295, f, 0.8);
  if (art === 2) { s.K(0, 0, w, w, 0.4, 0.43, f, 0.9, 0.01); s.P(0, -0.01, w - 0.02, w - 0.04, 0.42, 0.475, polster, 1, 0.022, 0.012); s.P(0, q - 0.005, w - 0.05, 0.065, 0.56, h, polster, 1, 0.028, 0.006); return; }
  s.K(0, -0.005, w, w, 0.425, 0.46, f, 1.05, 0.012);
  s.K(0, q, w - 0.02, 0.026, h - 0.1, h, f, 1.05, 0.01);
  if (art === 1) s.K(0, q, w - 0.08, 0.018, 0.62, h - 0.12, f, 1, 0.006);
  else { for (let i = -1; i <= 1; i++) s.Q(i * (w - 0.1) / 3.4, q, 0.028, 0.014, 0.6, h - 0.09, f, 0.95); s.Q(0, q, w - 0.06, 0.018, 0.57, 0.6, f, 0.95); }
}
/** Bürostuhl: Fünfsternfuß mit Rollen, Gasfeder, Polster; Lehne bei +c */
function buerostuhl(s: Stift, w: number, h: number, f: Farbe) {
  for (let i = 0; i < 5; i++) { const n = s.neu(0, 0, (i * Math.PI * 2) / 5 + 0.3); n.K(0.13, 0, 0.26, 0.035, 0.06, 0.095, GUSS, 1.2, 0.01); n.D(0.25, 0, [[0.018, 0], [0.026, 0.026], [0.018, 0.055]], SCHWARZ, 1, 6); }
  s.D(0, 0, [[0.032, 0.07], [0.032, 0.24], [0.018, 0.25], [0.018, 0.41]], GUSS, 1.3, 8);
  s.K(0, 0, 0.24, 0.24, 0.4, 0.43, GUSS); s.P(0, -0.02, w - 0.04, w - 0.06, 0.42, 0.5, f, 1, 0.03, 0.015);
  s.K(0, w / 2 - 0.05, 0.06, 0.025, 0.42, 0.7, GUSS); s.P(0, w / 2 - 0.05, w - 0.1, 0.075, 0.58, h, f, 1, 0.032, 0.006);
  for (const a of [-1, 1]) { s.Q(a * (w / 2 - 0.02), 0.02, 0.025, 0.035, 0.45, 0.66, GUSS); s.K(a * (w / 2 - 0.02), -0.01, 0.055, 0.25, 0.65, 0.68, SCHWARZ, 1, 0.012); }
}
/** Barhocker mit Teller, Säule, Fußring und Polstersitz */
export function barhocker(s: Stift, sitz: number, f: Farbe) {
  s.D(0, 0, [[0.19, 0], [0.19, 0.012], [0.06, 0.035], [0.024, 0.06], [0.024, sitz - 0.02]], CHROM, 0.9, 12);
  s.D(0, 0, [[0.024, 0.28], [0.15, 0.285], [0.15, 0.305], [0.024, 0.31]], CHROM, 0.85, 12);
  s.D(0, 0, [[0.12, sitz - 0.03], [0.185, sitz - 0.01], [0.195, sitz + 0.03], [0.17, sitz + 0.062], [0.08, sitz + 0.074]], f, 1, 12);
}
/** Flasche, sechsseitig: weniger Ecken als vorher vier Quader */
export function flasche(s: Stift, a: number, c: number, z0: number, r: number, h: number, f: Farbe, kapsel: Farbe = MESSING) {
  s.D(a, c, [[r * 0.92, z0], [r, z0 + h * 0.05], [r, z0 + h * 0.56], [r * 0.38, z0 + h * 0.72], [r * 0.34, z0 + h * 0.94]], f, 1.15, 6);
  s.D(a, c, [[r * 0.42, z0 + h * 0.92], [r * 0.4, z0 + h]], kapsel, 1, 6);
}
const glas = (s: Stift, a: number, c: number, z0: number) => s.D(a, c, [[0.026, z0], [0.036, z0 + 0.12]], F(0x9fc4d4), 1.05, 8);
const griff = (s: Stift, a: number, c: number, z: number, lang: number, hoch: boolean) => hoch ? s.K(a, c, 0.014, 0.022, z - lang / 2, z + lang / 2, CHROM, 1, 0.005) : s.K(a, c, lang, 0.022, z - 0.007, z + 0.007, CHROM, 1, 0.005);

/** Baut das Möbel, wenn es hier eine Form hat. vorn: +1/−1 = Raumseite (c), haus: Hausnummer (gleiche Machart je Haus) */
export function form(b: Bauer, hs: Haeuser, h: number, k: Kasten, kaesten: Kasten[], kat: number, vorn: number, ks: number): boolean {
  const { w, t } = k, hoch = k.h, z = hs.boden[h], hz = (n: number) => lage(k.x, k.y, n), haus = (n: number) => lage(hs.ringVon(h)[0], hs.ringVon(h)[1], n), wahl = <T,>(l: T[], q: number) => l[Math.floor(q * l.length) % l.length];
  let s = new Stift(b, k.x, k.y, z, k.ux, k.uy);
  const wirt = kat === KAT.WIRTSHAUS || kat === KAT.RATSKELLER, lokal = istLokal(kat), wohnt = kat === KAT.WOHNUNG;
  const holz = wirt ? F(0x4a3020) : kat === KAT.KNEIPE ? wahl([HOLZ[1], HOLZ[7], HOLZ[5]], haus(1)) : wohnt ? wahl(HOLZ, haus(1) * 0.7 + hz(1) * 0.3) : wahl(HOLZ, haus(1)), amt = kat === KAT.BUERO || kat === KAT.ZENTRALE || kat === KAT.ARZT || kat === KAT.BANK || kat === KAT.SCHULE;
  switch (k.art) {
    case 'sofa': {
      if (kat === KAT.KNEIPE || wirt || kat === KAT.THEATER || kat === KAT.MUSEUM) {
        // Wandbank: Holzkasten mit Füllungen, Lederpolster, hohe geknöpfte Lehne an der Wand
        const h2 = mal(holz, 0.8), leder = wahl([F(0x6a2a22), F(0x2e4a36), F(0x5a3a22)], haus(2)), felder = 3;
        s.K(0, 0, w, t, 0.06, 0.4, h2, 1, 0.012); s.Q(0, vorn * -0.02, w - 0.06, t - 0.08, 0, 0.06, SCHWARZ);
        for (let i = 0; i < felder; i++) s.K(((i + 0.5) / felder - 0.5) * w, vorn * t / 2, w / felder - 0.1, 0.02, 0.12, 0.34, h2, 1.2, 0.009);
        s.P(0, vorn * 0.05, w - 0.02, t - 0.12, 0.38, 0.49, leder, 1.05, 0.04, 0.015);
        if (kat === KAT.MUSEUM) return true;
        s.K(0, -vorn * (t / 2 - 0.035), w, 0.06, 0.4, 1.2, h2, 1, 0.01); s.K(0, -vorn * (t / 2 - 0.05), w + 0.03, 0.12, 1.19, 1.235, h2, 1.15, 0.014);
        for (let i = 0; i < felder; i++) { const a = ((i + 0.5) / felder - 0.5) * (w - 0.04); s.P(a, -vorn * (t / 2 - 0.1), (w - 0.04) / felder - 0.012, 0.1, 0.5, 1.1, leder, 1, 0.04, 0.004); for (const q of [-0.14, 0.14]) s.D(a + q, -vorn * (t / 2 - 0.152), [[0.012, 0.86], [0.012, 0.88]], mal(leder, 0.7), 1, 6); }
        return true;
      }
      // Sofa: Holzfüße, gepolsterter Rahmen, Sitz- und Rückenkissen, runde Armlehnen, Zierkissen; Rücken zur Wand (vorher in jedem zweiten Haus zum Raum)
      const f = kat === KAT.FRISEUR || kat === KAT.BANK ? wahl([F(0x33302e), F(0x5a3a26), F(0x7d8086)], haus(3)) : wahl(SOFA, hz(2)), arm = 0.15 + hz(3) * 0.07, n = hz(4) < 0.6 ? 2 : 3, inn = w - arm * 2, rund = 0.045 + hz(5) * 0.03;
      for (const a of [-1, 1]) for (const c of [-1, 1]) s.D(a * (w / 2 - 0.09), c * (t / 2 - 0.09), [[0.016, 0], [0.026, 0.12]], HOLZ[1], 0.9, 6);
      s.P(0, 0, w - 0.02, t - 0.02, 0.1, 0.32, f, 0.88, 0.03, 0);
      s.P(0, -vorn * (t / 2 - 0.09), w - 0.04, 0.17, 0.2, hoch - 0.02, f, 0.92, 0.06, 0.01);
      for (const a of [-1, 1]) s.P(a * (w / 2 - arm / 2), 0.01 * vorn, arm, t - 0.02, 0.14, 0.6, f, 0.96, rund, 0.012);
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n - 0.5) * inn, bw = inn / n - 0.008, o = (hz(10 + i) - 0.5) * 0.02;
        s.P(a, vorn * 0.075, bw, t - 0.25, 0.31, 0.46 + o, f, 1.06, 0.045, 0.028);
        s.P(a + o, -vorn * (t / 2 - 0.235), bw - 0.02, 0.16, 0.44, hoch + 0.03 + o, f, 1.02, 0.065, 0.012);
      }
      for (const a of [-1, 1]) if (hz(6 + a) < 0.7) s.neu(a * (inn / 2 - 0.19), -vorn * (t / 2 - 0.36), a * vorn * 0.35).P(0, 0, 0.36, 0.13, 0.47, 0.8, wahl(KISSEN, hz(8 + a)), 1, 0.055, 0.01);
      if (hz(9) < 0.35) { const a = (hz(12) - 0.5) * inn * 0.5, d = wahl(DECKE, hz(13)); s.P(a, vorn * 0.08, 0.5, t - 0.2, 0.47, 0.505, d, 1, 0.012, 0.004); s.P(a, vorn * (t / 2 + 0.004), 0.5, 0.03, 0.2, 0.5, d, 0.95, 0.012, 0); }
      return true;
    }
    case 'bett': {
      const f = wahl(DECKE, hz(2)), weich = hz(3) < 0.4, kopf = weich ? wahl(SOFA, hz(4)) : holz;
      for (const a of [-1, 1]) for (const c of [-1, 1]) s.K(a * (w / 2 - 0.05), c * (t / 2 - 0.05), 0.07, 0.07, 0, 0.2, holz, 0.8, 0.01);
      s.K(0, 0, w, t, 0.16, 0.32, holz, 1, 0.014);
      if (weich) s.P(-w / 2 + 0.03, 0, 0.11, t + 0.02, 0.1, 1.02, kopf, 1, 0.04, 0.01);
      else { for (const c of [-1, 1]) s.K(-w / 2 + 0.03, c * (t / 2 - 0.03), 0.07, 0.07, 0, 1.0, holz, 0.95, 0.012); s.K(-w / 2 + 0.03, 0, 0.04, t - 0.08, 0.36, 0.92, holz, 1, 0.01); s.K(-w / 2 + 0.03, 0, 0.055, t - 0.3, 0.46, 0.82, holz, 1.12, 0.012); }
      s.P(0.02, 0, w - 0.08, t - 0.05, 0.28, 0.47, LAKEN, 0.98, 0.05, 0.006);
      for (const c of [-1, 1]) s.neu(-w / 2 + 0.32, c * t * 0.235, (hz(5 + c) - 0.5) * 0.35).P(0, 0, 0.36, t * 0.4, 0.46, 0.6, WEISS, 1.04, 0.06, 0.03);
      // Decke: glatt gezogen oder zurückgeschlagen und verrutscht, hängt zur Raumseite über
      const zer = hz(8) < 0.5, da = zer ? 0.3 : 0.18, dl = w - 0.42 - (da - 0.18) * 2, d = s.neu(da, 0, zer ? (hz(9) - 0.5) * 0.14 : 0);
      d.P(0, vorn * 0.01, dl, t + 0.02, 0.45, 0.555, f, 1, 0.045, 0.03); d.P(-dl / 2 + 0.12, vorn * 0.01, 0.26, t + 0.03, 0.5, 0.585, LAKEN, 1, 0.035, 0.012);
      d.P(0.04, vorn * (t / 2 + 0.005), dl - 0.12, 0.045, 0.24, 0.52, f, 0.94, 0.02, 0);
      if (zer) d.P(dl * 0.12, -vorn * 0.1, dl * 0.45, t * 0.5, 0.5, 0.63, f, 1.03, 0.06, 0.035);
      return true;
    }
    case 'schrank': {
      if (kat === KAT.WIRTSHAUS && k.v % 3 === 0) return false; // Kachelofen
      // 23.12.: vor einem Fenster (über die Hälfte aller Wohnungsschränke) offenes Regal ohne Rückwand statt geschlossenem Schrank –
      // das Fenster bleibt sichtbar. Umriss, Kollision und Beutehöhe (Boden mit Oberkante auf 1,2 m, Arzt 1,0 m) bleiben
      if (hoch >= 1.2 && fensterDahinter(hs, h, k, true)) {
        const weiss = amt && haus(4) < 0.7, f = weiss ? wahl([F(0xc4c8ca), F(0xb0b6b8), F(0xd6d2c8)], haus(5)) : wohnt && hz(4) < 0.3 ? wahl(LACK, hz(5)) : holz;
        const beute = kat === KAT.ARZT ? 1.0 : 1.2, boeden = [0.07, beute < 1.1 ? 0.5 : 0.64, beute, Math.min(hoch - 0.4, beute + 0.42)];
        s.Q(0, 0, w - 0.06, t - 0.06, 0, 0.05, SCHWARZ);
        for (const a of [-1, 1]) s.K(a * (w / 2 - 0.015), 0, 0.03, t, 0, hoch - 0.03, f, 0.95, 0.006);
        s.K(0, 0, w + 0.02, t + 0.01, hoch - 0.03, hoch, f, 1.06, 0.008);
        s.Q(0, -vorn * (t / 2 - 0.02), w - 0.04, 0.02, hoch - 0.13, hoch - 0.03, f, 0.9); // Blende oben hinten, hält die Seiten
        boeden.forEach((q, i) => {
          s.K(0, 0, w - 0.03, t - 0.02, q - 0.025, q, f, 1.02, 0.005);
          if (q === beute) return; // Beuteboden bleibt frei
          const r = hz(30 + i), seite = r < 0.5 ? -1 : 1, bw = (w - 0.1) * (0.35 + hz(31 + i) * 0.25), a = seite * ((w - 0.06) / 2 - bw / 2 - 0.02);
          if (amt) { // Ordner, Rücken zum Raum
            const n = Math.max(2, Math.floor(bw / 0.075));
            for (let j = 0; j < n; j++) s.Q(a - bw / 2 + (j + 0.5) * (bw / n), 0, bw / n - 0.006, Math.min(t - 0.08, 0.28), q, q + 0.3, wahl([F(0x2a4a8a), F(0x8a2a2a), F(0x2a6a3a), F(0x1a1a1c), F(0xc8b040)], hz(40 + i) + j * 0.37), 1);
          } else if (r < 0.3 || r > 0.8) { // Bücherreihe
            const n = Math.max(2, Math.floor(bw / 0.04));
            for (let j = 0; j < n; j++) s.Q(a - bw / 2 + (j + 0.5) * (bw / n), 0, bw / n - 0.004, Math.min(t * 0.6, 0.2), q, q + 0.18 + ((j * 7 + i) % 4) * 0.025, wahl([F(0x7a1e22), F(0x1d3f7a), F(0x2a5a32), F(0xd8c8a0), F(0x1a1a1c), F(0xb8862a)], hz(50 + i) + j * 0.29), 1.05);
          } else { // gefaltete Wäsche, zwei Stapel
            for (const d of [-0.25, 0.25]) for (let j = 0; j < 3; j++) s.P(a + d * bw, 0, bw * 0.42, t * 0.6, q + j * 0.06, q + j * 0.06 + 0.055, wahl(DECKE, hz(60 + i + j)), 1, 0.02, 0.004);
          }
        });
        return true;
      }
      const weiss = amt && haus(4) < 0.7, f = weiss ? wahl([F(0xc4c8ca), F(0xb0b6b8), F(0xd6d2c8)], haus(5)) : wohnt && hz(4) < 0.3 ? wahl(LACK, hz(5)) : holz, c = vorn * (t / 2 - 0.012), auf = hz(6) < 0.35 ? (hz(7) < 0.5 ? -1 : 1) : 0;
      s.Q(0, -vorn * 0.02, w - 0.06, t - 0.06, 0, 0.07, SCHWARZ);
      s.K(0, -vorn * 0.012, w, t - 0.024, 0.06, hoch - 0.05, f, 0.92, 0.01);
      s.K(0, 0, w + 0.05, t + 0.03, hoch - 0.055, hoch, f, 1.08, 0.018);
      for (const a of [-1, 1]) {
        const bw = w / 2 - 0.012, z0 = 0.085, z1 = hoch - 0.075, m = a * w / 4;
        if (a === auf) { // Tür steht offen: dunkles Inneres mit Böden, Türblatt am äußeren Scharnier
          s.Q(m, vorn * (t / 2 - 0.02), bw - 0.03, 0.02, z0 + 0.02, z1 - 0.02, DUNKELHEIT);
          for (const q of [0.55, 1.05, 1.5]) { s.Q(m, c, bw - 0.03, 0.03, q, q + 0.025, f, 0.8); if (hz(20 + q * 7) < 0.7) s.P(m + (hz(22 + q) - 0.5) * 0.1, vorn * (t / 2 - 0.015), bw * 0.6, 0.05, q + 0.025, q + 0.12 + hz(23 + q) * 0.1, wahl(DECKE, hz(24 + q)), 0.75, 0.018, 0.008); }
        }
        const d = a === auf ? s.neu(a * (w / 2 - 0.01), vorn * t / 2, -a * vorn * 1.15).neu(-a * bw / 2, 0, 0) : s.neu(m, vorn * t / 2, 0);
        d.K(0, 0, bw, 0.026, z0, z1, f, 1.04, 0.008);
        if (!weiss) for (const [q0, q1] of [[z0 + 0.08, hoch * 0.42], [hoch * 0.42 + 0.07, z1 - 0.08]]) { d.Q(0, vorn * 0.0135, bw - 0.14, 0.003, q0, q1, f, 0.62); d.K(0, vorn * 0.014, bw - 0.18, 0.014, q0 + 0.02, q1 - 0.02, f, 1.1, 0.007); }
        else for (let i = 0; i < 3; i++) d.Q(0, vorn * 0.014, bw * 0.5, 0.003, z1 - 0.12 - i * 0.03, z1 - 0.11 - i * 0.03, SCHWARZ, 1);
        griff(d, -a * (bw / 2 - 0.045), vorn * 0.026, hoch * 0.5, weiss ? 0.1 : 0.14, true);
      }
      return true;
    }
    case 'kommode': {
      const f = hz(4) < 0.35 ? wahl(LACK, hz(5)) : holz, spalten = 2, zeilen = 3, zh = (hoch - 0.17) / zeilen;
      for (const a of [-1, 1]) for (const c of [-1, 1]) s.D(a * (w / 2 - 0.07), c * (t / 2 - 0.07), [[0.018, 0], [0.03, 0.12]], f, 0.8, 6);
      s.K(0, -vorn * 0.01, w - 0.02, t - 0.02, 0.1, hoch - 0.03, f, 0.88, 0.01); s.K(0, 0, w + 0.03, t + 0.02, hoch - 0.035, hoch, f, 1.08, 0.014);
      for (let i = 0; i < zeilen; i++) for (let j = 0; j < spalten; j++) {
        const bw = (w - 0.05) / spalten - 0.012, a = ((j + 0.5) / spalten - 0.5) * (w - 0.05), z0 = 0.12 + i * zh, raus = hz(30 + i * 2 + j) < 0.16 ? 0.12 + hz(40 + i) * 0.12 : 0, c = vorn * (t / 2 + raus);
        if (raus) { s.Q(a, vorn * (t / 2 + raus / 2), bw - 0.03, raus, z0 + 0.02, z0 + zh - 0.05, f, 0.6); s.Q(a, vorn * (t / 2 + raus / 2), bw - 0.06, raus - 0.01, z0 + zh - 0.055, z0 + zh - 0.045, wahl(DECKE, hz(44 + i)), 0.7); }
        s.K(a, c, bw, 0.024, z0, z0 + zh - 0.012, f, 1.05, 0.008);
        for (const q of [-1, 1]) s.D(a + q * bw * 0.24, c + vorn * 0.02, [[0.004, z0 + zh / 2 - 0.02], [0.015, z0 + zh / 2], [0.004, z0 + zh / 2 + 0.018]], MESSING, 1, 5);
      }
      return true;
    }
    case 'fernseher': {
      const f = hz(4) < 0.4 ? wahl(LACK, hz(5)) : holz, b2 = Math.min(w * 0.86, 1.2), zf = 0.5, th = b2 * 0.56, kaputt = hz(6) < 0.5;
      for (const a of [-1, 1]) for (const c of [-1, 1]) s.D(a * (w / 2 - 0.1), c * (t / 2 - 0.07), [[0.014, 0], [0.024, 0.13]], HOLZ[1], 0.9, 6);
      s.K(0, 0, w, t, 0.12, 0.45, f, 0.95, 0.012);
      for (let i = 0; i < 3; i++) { const a = (i - 1) * (w / 3 - 0.008); if (i === 1) { s.Q(a, vorn * t / 2, w / 3 - 0.05, 0.004, 0.16, 0.41, DUNKELHEIT); s.Q(a, vorn * (t / 2 - 0.002), w / 3 - 0.05, 0.012, 0.28, 0.295, f); s.K(a, vorn * (t / 2 - 0.004), 0.26, 0.02, 0.17, 0.215, SCHWARZ, 1.3, 0.004); } else { s.K(a, vorn * t / 2, w / 3 - 0.03, 0.022, 0.145, 0.425, f, 1.07, 0.007); griff(s, a, vorn * (t / 2 + 0.02), 0.39, 0.12, false); } }
      s.K(0, 0, b2 * 0.4, 0.2, 0.45, 0.465, SCHWARZ, 1.2, 0.006); s.Q(0, 0, 0.09, 0.03, 0.46, zf + 0.06, SCHWARZ, 1.2);
      s.K(0, 0, b2, 0.045, zf + 0.02, zf + 0.02 + th, SCHWARZ, 1, 0.01); s.Q(0, vorn * 0.024, b2 - 0.03, 0.003, zf + 0.04, zf + th, kaputt ? F(0x0c0d0f) : F(0x1c2430), 1.3);
      if (kaputt) for (let i = 0; i < 7; i++) b.splitter(k.x + k.ux * (hz(20 + i) - 0.5) * b2 - k.uy * vorn * (t / 2 - 0.08 + hz(30 + i) * 0.5), k.y + k.uy * (hz(20 + i) - 0.5) * b2 + k.ux * vorn * (t / 2 - 0.08 + hz(30 + i) * 0.5), z + (hz(30 + i) < 0.16 ? 0.455 : 0.006), 0.02 + hz(40 + i) * 0.04, i, [hz(50 + i) * 2 - 1, hz(60 + i) * 2 - 1]);
      return true;
    }
    case 'kueche': {
      const insel = t > 0.7, profi = !wohnt, front = profi ? F(0xa4a9ad) : wahl([WEISS, F(0xd6cfbe), F(0x7f9088), F(0x4e6272), HOLZ[4]], haus(6)), platte = profi ? CHROM : wahl([DUNKEL, HOLZ[2], F(0x8a8780), HOLZ[6]], haus(7)), n = Math.round(w / 0.6), bw = w / n;
      s.Q(0, insel ? 0 : -vorn * 0.03, w - 0.02, t - 0.08, 0, 0.1, SCHWARZ); s.Q(0, insel ? 0 : -vorn * 0.012, w, t - (insel ? 0.05 : 0.024), 0.1, 0.86, front, 0.85);
      s.K(0, 0, w + 0.01, t + 0.025, 0.86, 0.9, platte, 1, 0.009);
      const herd = insel ? -1 : Math.min(n - 1, 1 + Math.floor(hz(3) * 2)), spuele = insel ? -1 : herd === n - 1 ? 0 : n - 1;
      for (const sg of insel ? [1, -1] : [vorn]) for (let i = 0; i < n; i++) {
        const a = (i + 0.5 - n / 2) * bw, c = sg * (t / 2 - (insel ? 0.012 : 0));
        if (i === herd) { s.K(a, c, bw - 0.012, 0.024, 0.12, 0.84, SCHWARZ, 1.3, 0.006); s.Q(a, c + sg * 0.013, bw - 0.14, 0.002, 0.28, 0.6, F(0x2c3138), 1.2); griff(s, a, c + sg * 0.03, 0.67, bw - 0.12, false); for (let q = 0; q < 4; q++) s.D(a - 0.15 + q * 0.1, c + sg * 0.02, [[0.004, 0.75], [0.016, 0.757], [0.016, 0.783], [0.004, 0.79]], CHROM, 1, 6); continue; }
        if (hz(20 + i) < 0.12) { s.Q(a, c, bw - 0.02, 0.004, 0.12, 0.84, DUNKELHEIT); continue; } // Front fehlt
        s.K(a, c, bw - 0.01, 0.022, 0.12, 0.66, front, 1.03, 0.007); s.K(a, c, bw - 0.01, 0.022, 0.67, 0.845, front, 1.03, 0.007);
        griff(s, a, c + sg * 0.022, 0.77, 0.16, false); griff(s, a, c + sg * 0.022, 0.61, 0.16, false);
      }
      if (herd >= 0) { const a = (herd + 0.5 - n / 2) * bw; s.Q(a, 0, bw - 0.06, t - 0.12, 0.9, 0.906, SCHWARZ); for (const [p, q, r] of [[-0.13, -0.11, 0.09], [0.13, -0.11, 0.07], [-0.13, 0.13, 0.07], [0.13, 0.13, 0.09]]) s.D(a + p, q, [[r, 0.9065], [r - 0.012, 0.909]], F(0x3a3e44), 1.1, 12); if (hz(5) < 0.6) { const p = a - 0.13, q = vorn * 0.13 * (hz(6) < 0.5 ? 1 : -1); s.D(p, q, [[0.1, 0.91], [0.105, 1.02], [0.11, 1.025]], profi ? CHROM : wahl([F(0x8a3a30), CHROM, F(0x3a4a5a)], hz(7)), 1, 12); s.K(p + 0.16, q, 0.12, 0.022, 0.99, 1.01, SCHWARZ, 1, 0.006); } }
      if (spuele >= 0) { const a = (spuele + 0.5 - n / 2) * bw; s.K(a, 0, bw - 0.08, t - 0.16, 0.897, 0.908, CHROM, 0.95, 0.005); s.Q(a, vorn * 0.03, bw - 0.18, t - 0.29, 0.9085, 0.9095, F(0x4a4f54)); s.D(a, -vorn * (t / 2 - 0.11), [[0.022, 0.9], [0.014, 0.93], [0.012, 1.12]], CHROM, 1.05, 8); s.K(a, -vorn * (t / 2 - 0.19), 0.02, 0.18, 1.1, 1.122, CHROM, 1.05, 0.006); }
      if (insel) { for (let i = 0; i < 2; i++) if (hz(30 + i) < 0.7) s.D((hz(32 + i) - 0.5) * w * 0.7, (hz(34 + i) - 0.5) * t * 0.5, [[0.05, 0.9], [0.13, 0.955], [0.135, 0.96]], CHROM, 1, 12); s.K((hz(36) - 0.5) * w * 0.5, 0, 0.34, 0.22, 0.9, 0.922, HOLZ[4], 1.05, 0.006); return true; }
      const cw = -vorn * (t / 2 - 0.004); // Fliesenspiegel, darüber Hängeschränke – nur wo kein Fenster ist
      s.Q(0, cw, w, 0.012, 0.9, fensterDahinter(hs, h, k) ? 0.98 : 1.42, F(0xdcdcd4), 1.05);
      if (fensterDahinter(hs, h, k)) return true;
      for (let i = 0; i < 4; i++) s.Q(0, cw + vorn * 0.0065, w, 0.002, 1.02 + i * 0.12, 1.025 + i * 0.12, F(0x9a9a92)); for (let a = -w / 2 + 0.15; a < w / 2; a += 0.15) s.Q(a, cw + vorn * 0.0065, 0.005, 0.002, 0.9, 1.42, F(0x9a9a92));
      const ot = 0.34, oc = -vorn * (t / 2 - ot / 2);
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5 - n / 2) * bw;
        if (i === herd) { s.K(a, oc + vorn * 0.04, bw - 0.02, ot + 0.08, 1.52, 1.6, CHROM, 0.95, 0.01); s.K(a, oc - vorn * 0.05, 0.24, 0.22, 1.59, 2.2, CHROM, 0.9, 0.008); continue; }
        s.Q(a, oc, bw, ot, 1.46, 2.16, front, 0.9);
        if (hz(50 + i) < 0.18) { s.Q(a, oc + vorn * (ot / 2 + 0.001), bw - 0.05, 0.004, 1.49, 2.13, DUNKELHEIT); s.Q(a, oc + vorn * ot / 2, bw - 0.05, 0.012, 1.8, 1.82, front, 0.9); for (let q = 0; q < 3; q++) s.D(a - 0.14 + q * 0.13, oc + vorn * (ot / 2 - 0.005), [[0.03, 1.82], [0.045, 1.92]], wahl([WEISS, F(0x7a9aa6), F(0xc88a5a)], hz(55 + q)), 1, 8); continue; }
        s.K(a, oc + vorn * ot / 2, bw - 0.01, 0.022, 1.465, 2.155, front, 1.04, 0.007); griff(s, a, oc + vorn * (ot / 2 + 0.022), 1.52, 0.16, false);
      }
      return true;
    }
    case 'stuhl': case 'hocker': {
      if (k.art === 'hocker') { barhocker(s, hoch - 0.07, wahl([F(0x6a2a22), F(0x23262a), F(0x5a3a22)], haus(8))); return true; }
      if (kat === KAT.LADEN || kat === KAT.ELEKTRONIK || kat === KAT.KLEIDUNG) return false; // Wühlkorb
      // Lehne vom Tisch weg (vorher zeigten alle Stühle in dieselbe Richtung), an der Wand Lehne zur Wand
      let tisch: Kasten | null = null, d = 1.7;
      for (const o of kaesten) if (o.art === 'tisch' || o.art === 'schreibtisch') { const q = Math.hypot(o.x - k.x, o.y - k.y); if (q < d) { d = q; tisch = o; } }
      let vx = k.uy * vorn, vy = -k.ux * vorn; // Richtung zur Wand
      if (tisch) { const p = (k.x - tisch.x) * k.ux + (k.y - tisch.y) * k.uy, q = -(k.x - tisch.x) * k.uy + (k.y - tisch.y) * k.ux; if (Math.abs(q) / tisch.t > Math.abs(p) / tisch.w) { vx = -k.uy * Math.sign(q); vy = k.ux * Math.sign(q); } else { vx = k.ux * Math.sign(p); vy = k.uy * Math.sign(p); } }
      const schief = tisch ? (hz(2) - 0.5) * 0.5 : (hz(2) - 0.5) * 0.08, co = Math.cos(schief), si = Math.sin(schief);
      s = new Stift(b, k.x, k.y, z, vy * co - -vx * si, -vx * co + vy * si);
      const anfang = b.pos.length / 3, buero = amt && kat !== KAT.SCHULE && tisch?.art === 'schreibtisch';
      if (buero) buerostuhl(s, w, hoch, wahl(BUERO_SITZ, haus(9))); else stuhl(s, w, hoch, holz, wohnt ? Math.floor(haus(10) * 3) : kat === KAT.ARZT ? 2 : wirt || kat === KAT.KNEIPE ? Math.floor(haus(10) * 2) : Math.floor(haus(10) * 3), wahl(kat === KAT.ARZT ? BUERO_SITZ : [F(0x6a2a22), F(0x7a7466), F(0x2f4438), F(0x34465a)], haus(11)));
      if (tisch && hz(3) < (wohnt ? 0.1 : 0.22)) b.kippen(anfang, s.x - s.uy * w / 2, s.y + s.ux * w / 2, z, -s.uy, s.ux); // geplündert: nach hinten umgeworfen
      return true;
    }
    case 'tisch': {
      if (kat === KAT.ARZT || kat === KAT.LADEN || kat === KAT.ELEKTRONIK || kat === KAT.KLEIDUNG) return false;
      const rund = lokal && !wirt && Math.abs(w - t) < 0.01 && haus(12) < 0.5, o = hoch;
      if (lokal && !wirt) { // Gastro: Gussfuß mit Säule, runde oder eckige Platte
        for (const a of w > 1.2 ? [-w / 2 + 0.35, w / 2 - 0.35] : [0]) s.D(a, 0, [[0.21, 0], [0.205, 0.015], [0.07, 0.05], [0.032, 0.09], [0.03, o - 0.12], [0.1, o - 0.045]], GUSS, 1.2, 10);
        if (rund) s.D(0, 0, [[w / 2 - 0.02, o - 0.042], [w / 2, o - 0.032], [w / 2, o - 0.01], [w / 2 - 0.012, o]], holz, 1, 18); else s.K(0, 0, w, t, o - 0.042, o, holz, 1.02, 0.012);
      } else if (kat === KAT.SCHULE) {
        for (const a of [-1, 1]) { s.K(a * (w / 2 - 0.08), 0, 0.03, t - 0.06, 0, 0.03, METALL, 0.8, 0.008); s.Q(a * (w / 2 - 0.08), 0, 0.03, 0.05, 0.03, o - 0.03, METALL, 0.85); } s.Q(0, 0, w - 0.16, 0.02, 0.35, 0.4, METALL, 0.8); s.K(0, 0, w, t, o - 0.028, o, F(0xc8b48a), 1.05, 0.009);
      } else {
        for (const a of [-1, 1]) for (const c of [-1, 1]) if (wirt) s.K(a * (w / 2 - 0.09), c * (t / 2 - 0.09), 0.08, 0.08, 0, o - 0.05, holz, 0.9, 0.012); else s.D(a * (w / 2 - 0.08), c * (t / 2 - 0.08), [[0.018, 0], [0.034, o - 0.12], [0.034, o - 0.04]], holz, 0.9, 8);
        for (const c of [-1, 1]) s.Q(0, c * (t / 2 - 0.09), w - 0.2, 0.022, o - 0.13, o - 0.04, holz, 0.85); for (const a of [-1, 1]) s.Q(a * (w / 2 - 0.09), 0, 0.022, t - 0.2, o - 0.13, o - 0.04, holz, 0.85);
        s.K(0, 0, w, t, o - 0.045, o, holz, 1.03, 0.014);
      }
      if (lokal) for (let i = 0; i < 4; i++) { if (hz(10 + i) > 0.55) continue; const r = Math.min(w, t) * 0.34, a = (hz(14 + i) - 0.5) * (w - t + r * 1.4), c = (hz(18 + i) - 0.5) * r * 1.6; if (i === 0) { flasche(s, a, c, o, 0.036, 0.27, wahl([F(0x2f5a2a), F(0x5a3412), F(0x1e3a24)], hz(22))); } else if (i === 1) s.D(a, c, [[0.055, o], [0.1, o + 0.014], [0.105, o + 0.018]], WEISS, 1, 12); else glas(s, a, c, o); }
      else if (wohnt) { if (hz(10) < 0.5) { const a = (hz(11) - 0.5) * 0.3; s.D(a, 0, [[0.05, o], [0.13, o + 0.06], [0.145, o + 0.085], [0.135, o + 0.083]], wahl([F(0xd8cdb8), F(0x4a7a86), F(0xb06a48)], hz(12)), 1, 12); for (let i = 0; i < 3; i++) b.wulst(k.x + k.ux * a + Math.cos(i * 2.1) * 0.05, k.y + k.uy * a + Math.sin(i * 2.1) * 0.05, 1, 0, 0.075, 0.075, z + o + 0.055, 0.07, wahl([F(0xb03a2a), F(0x8aa040), F(0xd88a2a)], hz(13))); } for (let i = 0; i < 3; i++) if (hz(24 + i) < 0.5) { const a = (i - 1) * w * 0.33, c = (hz(27 + i) < 0.5 ? -1 : 1) * t * 0.28; s.D(a, c, [[0.07, o], [0.115, o + 0.015], [0.12, o + 0.02]], WEISS, 1, 12); s.D(a + 0.17, c * 0.8, [[0.03, o], [0.038, o + 0.085]], wahl(KISSEN, hz(28 + i)), 1, 8); } }
      return true;
    }
    case 'schreibtisch': {
      if (kat === KAT.ARZT && k.v % 2) return false; // Untersuchungsliege
      // Sitzplatz ist bei +c (haeuser.ts stellt den Stuhl dorthin): Bildschirm hinten, Tastatur vorn – stand vorher andersherum
      const platte = wahl([F(0xcfc8ba), HOLZ[4], HOLZ[2], F(0xb8b4aa)], haus(13)), ct = hz(2) < 0.5 ? -1 : 1, o = hoch;
      for (const a of [-1, 1]) { s.K(a * (w / 2 - 0.07), 0, 0.05, t - 0.06, 0, 0.03, METALL, 0.85, 0.01); s.K(a * (w / 2 - 0.07), -0.05, 0.05, 0.09, 0.02, o - 0.03, METALL, 0.85, 0.012); }
      s.Q(0, -t / 2 + 0.08, w - 0.2, 0.016, 0.3, o - 0.04, METALL, 0.9); s.K(0, 0, w, t, o - 0.03, o, platte, 1.03, 0.01);
      s.K(ct * (w / 2 - 0.31), 0.02, 0.4, t - 0.2, 0.05, 0.58, F(0xaeb2b4), 0.95, 0.01); // Rollcontainer
      for (let i = 0; i < 3; i++) { const r = hz(5 + i) < 0.25 ? 0.14 : 0; if (r) s.Q(ct * (w / 2 - 0.31), t / 2 - 0.08 + r / 2, 0.33, r, 0.1 + i * 0.165, 0.2 + i * 0.165, METALL, 0.7); s.K(ct * (w / 2 - 0.31), t / 2 - 0.075 + r, 0.385, 0.02, 0.07 + i * 0.168, 0.228 + i * 0.168, F(0xaeb2b4), 1.06, 0.006); griff(s, ct * (w / 2 - 0.31), t / 2 - 0.055 + r, 0.2 + i * 0.168, 0.12, false); }
      const mo = s.neu(-ct * 0.12, -t * 0.18, (hz(9) - 0.5) * 0.4);
      if (hz(8) < 0.2) { const an = b.pos.length / 3; mo.K(0, 0, 0.56, 0.035, o + 0.02, o + 0.36, SCHWARZ, 1.1, 0.01); mo.Q(0, 0.019, 0.53, 0.002, o + 0.04, o + 0.34, F(0x232c36), 1.2); b.kippen(an, mo.x, mo.y, z + o, mo.uy, -mo.ux); } // umgestoßen
      else { mo.K(0, -0.02, 0.24, 0.17, o, o + 0.014, SCHWARZ, 1.2, 0.006); mo.Q(0, -0.03, 0.045, 0.025, o + 0.01, o + 0.2, SCHWARZ, 1.2); mo.K(0, 0, 0.56, 0.035, o + 0.1, o + 0.44, SCHWARZ, 1.1, 0.01); mo.Q(0, 0.019, 0.53, 0.002, o + 0.12, o + 0.425, F(0x232c36), 1.3); }
      const ta = s.neu(-ct * 0.12, t * 0.2, (hz(10) - 0.5) * 0.2); ta.K(0, 0, 0.44, 0.14, o, o + 0.018, DUNKEL, 1.1, 0.006); for (let i = 0; i < 4; i++) ta.Q(0, -0.045 + i * 0.03, 0.41, 0.02, o + 0.018, o + 0.022, F(0x4a4e52)); ta.K(0.3, 0.01, 0.055, 0.09, o, o + 0.026, SCHWARZ, 1.2, 0.012);
      for (let i = 0; i < 3; i++) s.neu(ct * (w / 2 - 0.3) + (hz(12 + i) - 0.5) * 0.2, (hz(15 + i) - 0.5) * 0.3, hz(18 + i) - 0.5).Q(0, 0, 0.21, 0.297, o + i * 0.003, o + i * 0.003 + 0.0025, WEISS, 1.02 - i * 0.03);
      if (hz(22) < 0.6) s.D(-ct * (w / 2 - 0.16), 0.05, [[0.036, o], [0.041, o + 0.095]], wahl(KISSEN, hz(23)), 1, 8);
      return true;
    }
    case 'theke': case 'kasse': {
      // Korpus mit Füllungen zur Kundenseite, Sockel zurückgesetzt, überstehende Platte; Aufbauten (Zapfanlage, Auslage, Schalter) kommen aus moebelbild.ts
      const kasse = k.art === 'kasse', f = kasse ? wahl([F(0x8e9498), F(0xb8b0a0), F(0x6a747a)], haus(14)) : kat === KAT.APOTHEKE || kat === KAT.ARZT ? F(0xdcdad2) : mal(holz, 0.95), platte = kasse ? DUNKEL : kat === KAT.BAECKER ? F(0xb8b2a6) : wahl([HOLZ[7], HOLZ[1], F(0x3a3632)], haus(15)), n = Math.max(2, Math.round(w / 0.6)), bw = (w - 0.06) / n;
      s.Q(0, 0, w - 0.08, t - 0.1, 0, 0.1, SCHWARZ); s.K(0, 0, w, t, 0.1, hoch - 0.045, f, 0.92, 0.012); s.K(0, ks * 0.03, w + 0.1, t + 0.12, hoch - 0.05, hoch, platte, 1.05, 0.016);
      for (let i = 0; i < n; i++) { const a = (i + 0.5 - n / 2) * bw; s.Q(a, ks * (t / 2 + 0.001), bw - 0.07, 0.003, 0.17, hoch - 0.13, f, 0.6); s.K(a, ks * (t / 2 + 0.002), bw - 0.11, 0.018, 0.19, hoch - 0.15, f, 1.08, 0.008); s.Q(a, -ks * (t / 2 + 0.001), bw - 0.05, 0.003, 0.16, hoch - 0.12, DUNKELHEIT, 1.4); }
      if (lokal && !kasse && kat !== KAT.BAECKER) { s.K(0, ks * (t / 2 + 0.13), w - 0.1, 0.028, 0.17, 0.198, MESSING, 1.1, 0.012); for (const a of [-1, 0, 1]) s.K(a * (w / 2 - 0.12), ks * (t / 2 + 0.07), 0.022, 0.14, 0.17, 0.195, MESSING, 1, 0.006); }
      return false; // Rest zeichnet moebelbild.ts
    }
    case 'friseurstuhl': {
      const leder = wahl([F(0x1d1d1f), F(0x5a241e), F(0x3a3f46)], haus(16)), d = s.neu(0, 0, (hz(2) - 0.5) * 1.2);
      d.D(0, 0, [[0.27, 0], [0.265, 0.02], [0.08, 0.05], [0.05, 0.09], [0.05, 0.3], [0.032, 0.31], [0.032, 0.43]], CHROM, 0.95, 14);
      d.K(0, 0, 0.44, 0.44, 0.41, 0.45, GUSS, 1, 0.012); d.P(0, -0.02, 0.5, 0.5, 0.44, 0.57, leder, 1.1, 0.045, 0.02); d.P(0, 0.24, 0.48, 0.12, 0.54, hoch - 0.05, leder, 1.1, 0.05, 0.01); d.P(0, 0.25, 0.26, 0.09, hoch - 0.06, hoch + 0.12, leder, 1.05, 0.035, 0.008);
      for (const a of [-1, 1]) { d.K(a * 0.28, 0.02, 0.035, 0.4, 0.48, 0.51, CHROM, 1, 0.01); d.Q(a * 0.28, -0.12, 0.025, 0.025, 0.5, 0.67, CHROM); d.P(a * 0.28, 0, 0.075, 0.38, 0.66, 0.72, leder, 1.05, 0.025, 0.006); }
      for (const a of [-1, 1]) d.Q(a * 0.13, -0.3, 0.022, 0.14, 0.38, 0.405, CHROM); d.K(0, -0.37, 0.38, 0.13, 0.16, 0.185, CHROM, 1, 0.01); d.Q(0, -0.35, 0.03, 0.025, 0.18, 0.42, CHROM);
      return true;
    }
    default: return false;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// 23.12.: Eigene Stücke je Ladenart – woran man den Laden ohne Schild erkennt. Alles nur Bild: Kollision und Beuteplätze (haeuser.ts)
// bleiben, Zufall kommt aus der Lage, die Zufallsfolge des Hauses rührt hier nichts an. Beute auf Theken liegt mittig (c = 0) bis ±0,3 der
// Breite, deshalb stehen Aufbauten an den Enden, an der Kundenkante oder hängen über Kopf.

export type Ladenart = 'supermarkt' | 'apotheke' | 'arzt' | 'gastro' | 'kneipe' | 'stube' | 'kleidung' | 'elektronik' | 'juwelier' | 'bank' | 'friseur' | 'baecker' | 'schuhe' | 'buecher' | 'deko' | 'rad' | 'optik' | 'blumen' | 'spiel';
/** Ladenart aus Hausart und Sorte (OSM-Ladentyp, sonst Tapete – gleiche Wahl wie das Sortiment in moebelbild.ts) */
export function ladenart(kat: number, sorte: number, tapete?: number): Ladenart | undefined {
  switch (kat) {
    case KAT.SUPERMARKT: return 'supermarkt'; case KAT.APOTHEKE: return 'apotheke'; case KAT.ARZT: return 'arzt'; case KAT.GASTRO: return 'gastro'; case KAT.KNEIPE: return 'kneipe';
    case KAT.WIRTSHAUS: case KAT.RATSKELLER: return 'stube'; case KAT.KLEIDUNG: return 'kleidung'; case KAT.ELEKTRONIK: return 'elektronik'; case KAT.JUWELIER: return 'juwelier';
    case KAT.BANK: return 'bank'; case KAT.FRISEUR: return 'friseur'; case KAT.BAECKER: return 'baecker';
    case KAT.LADEN: return (['schuhe', 'buecher', 'deko', 'rad', 'optik', 'blumen', 'spiel'] as const)[sorte > 0 ? sorte - 1 : (tapete ?? 0) % 3];
    default: return undefined;
  }
}
/** Häuser mit Stammtisch */
export const istStube = (kat: number) => kat === KAT.KNEIPE || kat === KAT.WIRTSHAUS || kat === KAT.RATSKELLER;
/** Freistehende Stücke an der Wand: Platzbedarf (m), ab welcher Höhe Möbel stören, höchstens wie viele je Haus */
export const WANDSTUECK: Partial<Record<Ladenart, { breit: number; tief: number; von: number; zahl: number }>> = {
  supermarkt: { breit: 1.55, tief: 0.55, von: 0, zahl: 1 }, apotheke: { breit: 0.5, tief: 0.5, von: 0, zahl: 1 }, arzt: { breit: 0.6, tief: 0.45, von: 0, zahl: 1 }, kneipe: { breit: 0.8, tief: 0.1, von: 1.0, zahl: 1 },
  kleidung: { breit: 0.7, tief: 0.55, von: 0, zahl: 3 }, elektronik: { breit: 1.9, tief: 0.45, von: 0, zahl: 1 }, bank: { breit: 1.0, tief: 0.1, von: 1.2, zahl: 1 }, friseur: { breit: 0.65, tief: 0.75, von: 0, zahl: 2 },
  schuhe: { breit: 0.9, tief: 0.5, von: 0, zahl: 1 }, buecher: { breit: 0.6, tief: 0.55, von: 0, zahl: 1 }, deko: { breit: 0.9, tief: 0.45, von: 0, zahl: 2 }, optik: { breit: 0.6, tief: 0.08, von: 1.0, zahl: 1 },
  blumen: { breit: 1.5, tief: 0.55, von: 0, zahl: 2 }, spiel: { breit: 0.8, tief: 0.7, von: 0, zahl: 1 },
};

const ROT = F(0xc8302a), GOLD = F(0xe0b040), LEDER = [0x6a4024, 0x3a2418, 0x7a1e22, 0x9a6a3a].map(F), HAUT = F(0xe2d2bc), KNOCHEN = F(0xe6dec8), ZINK = F(0x9aa2a6);
const MODE = [0x9c4f4f, 0x3f4a5c, 0x4f6b52, 0xb08a4a, 0x7a6a8c, 0x2c2e33].map(F);

/** 5×5-Pixelbuchstaben, je Zeile 5 Bit (links = höchstes) */
const PIXEL: Record<string, number[]> = { S: [15, 16, 14, 1, 30], T: [31, 4, 4, 4, 4], A: [14, 17, 31, 17, 17], M: [17, 27, 21, 17, 17], I: [14, 4, 4, 4, 14], C: [15, 16, 16, 16, 15], H: [17, 17, 31, 17, 17], E: [31, 16, 30, 16, 31], F: [31, 16, 30, 16, 16], P: [30, 17, 30, 16, 16], O: [14, 17, 17, 17, 14], Z: [31, 2, 4, 8, 31], L: [16, 16, 16, 16, 31], D: [30, 17, 17, 17, 30], N: [17, 25, 21, 19, 17], '1': [4, 12, 4, 4, 14], '2': [30, 1, 14, 16, 31], '3': [30, 1, 14, 1, 30], '€': [7, 30, 8, 30, 7] };
/** Schrift aus dünnen Plättchen, Mitte (a, z), Breite über alles; seite +1 = lesbar von +c, −1 = von −c. Nur in der feinen Stufe */
export function pixelschrift(s: Stift, text: string, a: number, c: number, z: number, breite: number, seite: number, f: Farbe, hell = 1) {
  if (s.b.grob) return;
  const p = breite / (text.length * 6 - 1);
  for (let i = 0; i < text.length; i++) for (let r = 0; r < 5; r++) {
    const bits = PIXEL[text[i]]?.[r] ?? 0;
    for (let q = 0; q < 5; q++) { if (!(bits >> (4 - q) & 1)) continue; let e = q; while (e < 4 && bits >> (3 - e) & 1) e++; const m = (i * 6 + (q + e + 1) / 2) * p - breite / 2; s.Q(a - seite * m, c, (e - q + 1) * p, 0.002, z + (1.5 - r) * p, z + (2.5 - r) * p, f, hell); q = e; }
  }
}
/** Punkte auf einem Kreis (Ebene quer zu c) */
const kreis = (a: number, c: number, z: number, r: number, n: number, von = 0, bis = Math.PI * 2) => Array.from({ length: n + 1 }, (_, i) => { const w = von + ((bis - von) * i) / n; return [a + Math.cos(w) * r, c, z + Math.sin(w) * r]; });
/** Runde Scheibe, Fläche nach ±c */
const scheibe = (s: Stift, a: number, c: number, z: number, r: number, dick: number, f: Farbe, hell = 1, n = 14) => s.R([[a, c - dick / 2, z], [a, c + dick / 2, z]], r, f, hell, n, [0, 0, 1], 0.004);

/** Kleidungsstück am Bügel (Stange entlang a, Schultern entlang c): Stoffbahnen mit Falten. L = Länge: kurz Hemd, mittel Hose, lang Kleid */
export function kleidungsstueck(s: Stift, h: number, L: number, f: Farbe) {
  const u = h - 0.14 - L;
  s.R([[0, 0.02, h + 0.035], [0, -0.012, h + 0.045], [0, -0.012, h - 0.05]], 0.004, METALL, 1, 4, [1, 0, 0]); // Haken
  if (L < 0.68) { // Hemd: Schulterschräge, gebogene Ärmel
    s.B([[0.004, 0, u, 0.032, 0.2, 0.42], [-0.004, 0, u + L * 0.45, 0.028, 0.18, 0.34], [0, 0, h - 0.19, 0.027, 0.18, 0.15], [0, 0, h - 0.115, 0.022, 0.165], [0, 0, h - 0.072, 0.014, 0.05]], f, 1.05, 14, true);
    for (const v of [-1, 1]) s.B([[0.018, v * 0.225, h - 0.15 - L * 0.85, 0.022, 0.034, 0.2], [0.012, v * 0.245, h - 0.15 - L * 0.42, 0.027, 0.042, 0.25], [0, v * 0.2, h - 0.17, 0.024, 0.042], [0, v * 0.15, h - 0.105, 0.012, 0.03]], f, 0.92, 6, true);
  } else if (L < 0.9) { // Hose: Bund, zwei Beine mit Bügelfalte
    s.R([[0, -0.19, h - 0.1], [0, 0.19, h - 0.1]], 0.008, METALL, 0.9, 5, [1, 0, 0]);
    for (const v of [-1, 1]) s.B([[0.004 * v, v * 0.1, u, 0.03, 0.078, 0.3], [0, v * 0.095, u + L * 0.4, 0.028, 0.08, 0.36], [0, v * 0.085, h - 0.14 - L * 0.22, 0.032, 0.092, 0.2]], f, v > 0 ? 1.03 : 0.96, 8, true);
    s.B([[0, 0, h - 0.14 - L * 0.28, 0.036, 0.172, 0.2], [0, 0, h - 0.13, 0.03, 0.155, 0.12], [0, 0, h - 0.1, 0.028, 0.155]], f, 1.05, 12, true);
  } else { // Kleid: weiter Rock, Taille, Träger
    s.B([[0.006, 0, u, 0.05, 0.25, 0.55], [-0.004, 0, u + L * 0.3, 0.042, 0.2, 0.5], [0, 0, h - 0.14 - L * 0.4, 0.024, 0.125, 0.28], [0, 0, h - 0.24, 0.032, 0.16, 0.1], [0, 0, h - 0.115, 0.018, 0.15], [0, 0, h - 0.072, 0.012, 0.05]], f, 1.05, 16, true);
  }
}

/** Schaufensterpuppe, Blick nach +c; kleid = Rock, sonst Hemd und Hose */
function puppe(s: Stift, f: Farbe, g: Farbe, kleid: boolean) {
  s.D(0, 0, [[0.19, 0], [0.19, 0.015], [0.05, 0.03]], CHROM, 0.9, 14);
  for (const v of [-1, 1]) {
    s.B([[v * 0.1, 0.05, 0.035, 0.035, 0.1], [v * 0.1, 0.03, 0.08, 0.036, 0.07], [v * 0.1, 0, 0.16, 0.034, 0.04], [v * 0.1, -0.01, 0.34, 0.05, 0.055], [v * 0.095, 0, 0.52, 0.048, 0.05], [v * 0.09, 0, 0.86, 0.085, 0.09]], HAUT, 1, 8);
    s.B([[v * 0.27, 0.1 - v * 0.03, 0.8, 0.018, 0.035], [v * 0.265, 0.07, 0.9, 0.03, 0.03], [v * 0.25, 0.01, 1.08, 0.036, 0.038], [v * 0.205, 0, 1.32, 0.045, 0.048], [v * 0.16, 0, 1.42, 0.04, 0.05]], HAUT, 1, 7);
    if (!kleid) { s.B([[v * 0.1, 0, 0.1, 0.07, 0.09, 0.2], [v * 0.1, 0, 0.45, 0.075, 0.085, 0.14], [v * 0.09, 0, 0.88, 0.098, 0.115, 0.06]], g, 1, 10, true); s.B([[v * 0.262, 0.03, 0.98, 0.045, 0.05, 0.16], [v * 0.235, 0.005, 1.15, 0.052, 0.056, 0.14], [v * 0.19, 0, 1.36, 0.06, 0.065]], f, 0.94, 8, true); }
  }
  if (kleid) s.B([[0, 0, 0.5, 0.29, 0.25, 0.18], [0, 0, 0.75, 0.24, 0.2, 0.14], [0, 0, 0.98, 0.16, 0.125, 0.06], [0, 0, 1.08, 0.132, 0.1], [0, 0.01, 1.28, 0.172, 0.125], [0, 0, 1.41, 0.17, 0.09]], f, 1.05, 20, true);
  else s.B([[0, 0, 0.82, 0.19, 0.135, 0.1], [0, 0, 1.05, 0.165, 0.12, 0.07], [0, 0.005, 1.28, 0.185, 0.128], [0, 0, 1.4, 0.18, 0.095], [0, 0, 1.45, 0.08, 0.07]], f, 1.05, 14, true);
  s.B([[0, 0, 1.38, 0.1, 0.07], [0, 0, 1.46, 0.052, 0.05], [0, 0.005, 1.54, 0.046, 0.048]], HAUT, 1, 8);
  s.B([[0, 0.02, 1.53, 0.04, 0.05], [0, 0.02, 1.58, 0.066, 0.082], [0, 0.01, 1.67, 0.078, 0.098], [0, 0, 1.74, 0.062, 0.08], [0, 0, 1.775, 0.028, 0.036]], HAUT, 1.04, 10);
}
/** Schneiderbüste mit Hemd, Schultern entlang a */
function bueste(s: Stift, z0: number, f: Farbe) {
  s.D(0, 0, [[0.11, z0], [0.11, z0 + 0.012], [0.02, z0 + 0.03], [0.018, z0 + 0.12]], F(0x4a3020), 1, 10);
  s.B([[0, 0, z0 + 0.1, 0.16, 0.105, 0.12], [0, 0, z0 + 0.28, 0.135, 0.095, 0.08], [0, 0.01, z0 + 0.47, 0.17, 0.12], [0, 0, z0 + 0.6, 0.165, 0.085], [0, 0, z0 + 0.65, 0.06, 0.055]], f, 1.05, 14, true);
  s.B([[0, 0, z0 + 0.64, 0.05, 0.048], [0, 0, z0 + 0.72, 0.045, 0.044]], HAUT, 1, 8); s.D(0, 0, [[0.03, z0 + 0.72], [0.034, z0 + 0.735], [0.014, z0 + 0.76]], F(0x4a3020), 1, 8);
}
/** Stiefel, Spitze nach +a, Höhe gr */
function stiefel(s: Stift, a: number, c: number, z0: number, gr: number, f: Farbe) {
  s.B([[a + 0.12 * gr, c, z0 + 0.03 * gr, 0.34 * gr, 0.13 * gr], [a + 0.13 * gr, c, z0 + 0.12 * gr, 0.35 * gr, 0.135 * gr], [a + 0.08 * gr, c, z0 + 0.22 * gr, 0.27 * gr, 0.125 * gr], [a - 0.05 * gr, c, z0 + 0.32 * gr, 0.15 * gr, 0.115 * gr], [a - 0.08 * gr, c, z0 + 0.5 * gr, 0.13 * gr, 0.115 * gr], [a - 0.08 * gr, c, z0 + 0.95 * gr, 0.17 * gr, 0.15 * gr]], f, 1.1, 12);
  s.B([[a + 0.12 * gr, c, z0, 0.36 * gr, 0.145 * gr], [a + 0.12 * gr, c, z0 + 0.035 * gr, 0.36 * gr, 0.145 * gr]], F(0x1c1410), 1, 12); s.B([[a - 0.08 * gr, c, z0 + 0.88 * gr, 0.18 * gr, 0.16 * gr], [a - 0.08 * gr, c, z0 + 0.96 * gr, 0.185 * gr, 0.165 * gr]], F(0xd8c090), 1, 12);
}
/** Brezel hochkant in der Ebene a/z, halbe Breite g */
function brezel(s: Stift, a: number, z: number, g: number) {
  const H = [[0.42, -0.6], [0.24, -0.34], [0.03, -0.02], [-0.2, 0.34], [-0.48, 0.6], [-0.78, 0.56], [-0.97, 0.22], [-0.88, -0.24], [-0.58, -0.6], [-0.26, -0.76], [0, -0.8]], halb = [0.07, 0.085, 0.1, 0.105, 0.11, 0.12, 0.13, 0.14, 0.155, 0.17, 0.175];
  const alle = [...H, ...H.slice(0, -1).reverse().map(([x, y]) => [-x, y])], p: number[][] = [], r: number[] = [], hr = [...halb, ...halb.slice(0, -1).reverse()];
  for (let i = 0; i < alle.length - 1; i++) { // Zwischenpunkte (Catmull-Rom), Arme am Kreuz vor bzw. hinter einander
    const q = (k: number) => alle[Math.max(0, Math.min(alle.length - 1, k))];
    for (const t of [0, 0.5]) { const [A, B, C, D] = [q(i - 1), q(i), q(i + 1), q(i + 2)], k = (n: number) => 0.5 * (2 * B[n] + (C[n] - A[n]) * t + (2 * A[n] - 5 * B[n] + 4 * C[n] - D[n]) * t * t + (3 * B[n] - A[n] - 3 * C[n] + D[n]) * t * t * t), l = i + t, vor = l < 4 ? 0.09 : l > 16 ? -0.09 : 0; p.push([a + k(0) * g, vor * g, z + k(1) * g]); r.push((hr[i] * (1 - t) + hr[i + 1] * t) * g); }
  }
  p.push([a + alle[alle.length - 1][0] * g, -0.09 * g, z + alle[alle.length - 1][1] * g]); r.push(0.07 * g);
  s.R(p, r, F(0xa8622a), 1.15, 8);
  if (!s.b.grob) for (let i = 9; i < 32; i++) for (const v of [-1, 1]) s.Q(p[i][0], v * (r[i] * 0.93), 0.016, 0.014, p[i][2] - 0.008 + ((i * 7) % 3 - 1) * 0.012, p[i][2] + 0.008 + ((i * 7) % 3 - 1) * 0.012, WEISS, 1.3); // Salz
}
/** Halsbüste mit Goldkette und Anhänger, Blick nach +c */
function halsbueste(s: Stift, z0: number, g: number, stein: Farbe) {
  s.B([[0, 0, z0, 0.11 * g, 0.06 * g], [0, 0, z0 + 0.03 * g, 0.12 * g, 0.065 * g], [0, 0, z0 + 0.13 * g, 0.125 * g, 0.06 * g], [0, -0.01 * g, z0 + 0.19 * g, 0.055 * g, 0.045 * g], [0, -0.01 * g, z0 + 0.3 * g, 0.045 * g, 0.042 * g]], F(0x24262e), 1.2, 12);
  const v = 0.066 * g; s.R([[-0.055 * g, 0.02 * g, z0 + 0.19 * g], [-0.05 * g, v * 0.9, z0 + 0.14 * g], [-0.028 * g, v, z0 + 0.09 * g], [0, v, z0 + 0.07 * g], [0.028 * g, v, z0 + 0.09 * g], [0.05 * g, v * 0.9, z0 + 0.14 * g], [0.055 * g, 0.02 * g, z0 + 0.19 * g]], 0.006 * g, GOLD, 1.4, 5);
  s.E(0, v, z0 + 0.052 * g, 0.014 * g, 0.009 * g, 0.018 * g, stein, 1.4, 6);
}

/** Stück an Theke, Kasse, Tisch, Vitrine, Tresor und Spiegel. vorn = Raumseite der Wandmöbel, ks = Kundenseite der Theke (±1) */
export function kennstueck(b: Bauer, hs: Haeuser, h: number, k: Kasten, laden: Ladenart, vorn: number, ks: number) {
  const { w, t } = k, o = k.h, z = hs.boden[h], hoch = hs.hoehe[h], hz = (n: number) => lage(k.x, k.y, n), wahl = <T,>(l: T[], q: number) => l[Math.floor(q * l.length) % l.length];
  const s = new Stift(b, k.x, k.y, z, k.ux, k.uy);
  /** gleiche Hilfe, aber +c zeigt zur Seite v (Kunde bzw. Raum) */
  const zu = (a: number, c: number, v: number) => s.neu(a, c, v > 0 ? 0 : Math.PI);
  if (k.art === 'tresor') { // Panzertür mit Drehrad, Bolzen, Scharnieren; vorn zur Raumseite
    const d = zu(0, 0, vorn), T = F(0x4a4f54), v = t / 2;
    d.K(0, 0, w, t - 0.04, 0, o, F(0x33373b), 1.1, 0.03); d.K(0, v - 0.02, w - 0.08, 0.05, 0.06, o - 0.06, F(0x24272a), 1, 0.012); d.K(0, v + 0.02, w - 0.2, 0.06, 0.13, o - 0.13, T, 1.25, 0.02);
    for (const q of [0.35, o - 0.35]) d.D(-w / 2 + 0.09, v + 0.03, [[0.035, q - 0.12], [0.035, q + 0.12]], METALL, 1, 8);
    for (let i = 0; i < 4; i++) d.K(w / 2 - 0.085, v + 0.03, 0.07, 0.035, 0.35 + i * (o - 0.75) / 3, 0.4 + i * (o - 0.75) / 3, METALL, 1.2, 0.01);
    const m = o * 0.52; d.R([[0, v + 0.04, m], [0, v + 0.13, m]], 0.035, METALL, 1.2, 10, [0, 0, 1]); d.R(kreis(0, v + 0.12, m, 0.19, 18), 0.016, METALL, 1.3, 6);
    for (let i = 0; i < 5; i++) { const q = (i * Math.PI * 2) / 5 + 0.4; d.R([[0, v + 0.12, m], [Math.cos(q) * 0.24, v + 0.12, m + Math.sin(q) * 0.24]], 0.011, METALL, 1.2, 5); d.E(Math.cos(q) * 0.24, v + 0.12, m + Math.sin(q) * 0.24, 0.02, 0.02, 0.02, SCHWARZ, 1.3, 6); }
    scheibe(d, 0.02, v + 0.06, m + 0.4, 0.075, 0.03, SCHWARZ, 1.2); scheibe(d, 0.02, v + 0.08, m + 0.4, 0.05, 0.02, METALL, 1.2); d.Q(0.02, v + 0.0915, 0.008, 0.003, m + 0.41, m + 0.445, ROT); return;
  }
  if (k.art === 'spiegel') { // Frisierplatz: Rahmenspiegel mit Lampenreihe, Waschbecken, Flaschen und Föhn
    const d = zu(0, 0, vorn), r = -t / 2;
    d.K(0, 0, w, t, 0.74, 0.8, WEISS, 1, 0.012); d.K(0, r + 0.12, w - 0.1, 0.2, 0.35, 0.74, F(0x6b4a30), 1, 0.012); d.K(0, r + 0.02, w, 0.04, 0.9, 1.95, F(0x2a2422), 1, 0.012); d.Q(0, r + 0.0425, w - 0.1, 0.004, 0.95, 1.9, F(0xb8ccd6), 1.35);
    for (const a of [-1, 1]) for (let i = 0; i < 4; i++) d.E(a * (w / 2 - 0.025), r + 0.05, 1.05 + i * 0.25, 0.025, 0.02, 0.025, F(0xf2ead0), 1.3, 6);
    d.D(0, 0.03, [[0.1, 0.8], [0.19, 0.84], [0.2, 0.85], [0.17, 0.85], [0.06, 0.815]], WEISS, 1.2, 14); d.R([[0, r + 0.08, 0.8], [0, r + 0.08, 1.0], [0, r + 0.13, 1.03], [0, r + 0.2, 1.0]], 0.012, CHROM, 1.2, 6, [1, 0, 0]);
    for (let i = 0; i < 3; i++) if (hz(i + 2) < 0.7) d.D(-w / 2 + 0.07 + i * 0.065, r + 0.1, [[0.024, 0.8], [0.024, 0.95], [0.01, 0.97], [0.01, 1.0]], [F(0xe880a8), F(0x30a0a0), F(0xd8b040)][i], 1.1, 8);
    d.R([[w / 2 - 0.2, 0.08, 0.835], [w / 2 - 0.05, 0.12, 0.835]], [0.035, 0.022], SCHWARZ, 1.4, 8, [0, 0, 1]); d.R([[w / 2 - 0.17, 0.09, 0.835], [w / 2 - 0.13, -0.02, 0.82]], 0.014, SCHWARZ, 1.4, 5, [0, 0, 1]); return;
  }
  if (laden === 'juwelier' && k.art === 'vitrine') { const zs = o * 0.55 + 0.012; for (const v of [-1, 1]) if (hz(4 + v) < 0.75) halsbueste(zu(v * (w / 2 - 0.16), 0, o > 1.3 ? vorn : hz(9) < 0.5 ? 1 : -1), zs, o > 1.3 ? 1.3 : 1.1, wahl([ROT, F(0x2a6ad0), F(0x2a9a5a)], hz(6 + v))); return; }
  if (laden === 'kleidung' && k.art === 'tisch') { if (hz(3) < 0.75) bueste(s.neu(w / 2 - 0.15, 0, hz(5) < 0.5 ? Math.PI / 2 : -Math.PI / 2), o, wahl(MODE, hz(4))); return; }
  if (laden === 'schuhe' && k.art === 'tisch') { stiefel(s, w / 2 - 0.2, 0.16, o, 0.36, wahl(LEDER, hz(4))); stiefel(s, w / 2 - 0.2, -0.04, o, 0.36, wahl(LEDER, hz(4))); return; }
  if (k.art !== 'theke' && k.art !== 'kasse') return;
  const d = zu(0, 0, ks), kante = t / 2, frei = hoch - 2.02; // d: +c = Kunde
  /** Aufhängung bis zur Decke */
  const haengt = (a: number, breit: number, ab: number) => { for (const v of [-1, 1]) s.Q(a + v * breit, 0, 0.008, 0.008, ab, hoch, SCHWARZ); };
  switch (laden) {
    case 'supermarkt': { // Kassenband mit Rand, Warentrenner und liegengebliebener Ware, Kassennummer am Mast, Zigaretten-/Kaugummiständer
      const bm = -w * 0.15 * 1, bl = w * 0.5;
      for (const c of [-1, 1]) s.K(bm, c * (t * 0.3 + 0.015), bl + 0.06, 0.03, o, o + 0.035, CHROM, 1.1, 0.01); for (const a of [-1, 1]) s.R([[bm + a * bl / 2, -t * 0.3, o + 0.012], [bm + a * bl / 2, t * 0.3, o + 0.012]], 0.018, METALL, 1.1, 8, [0, 0, 1]);
      s.R([[bm - bl * 0.12, -t * 0.27, o + 0.035], [bm - bl * 0.12, t * 0.27, o + 0.035]], 0.024, ROT, 1.2, 3, [0, 0, 1]);
      d.D(-ks * (bm - bl * 0.32) * -1, kante * 0.38, [[0.035, o + 0.01], [0.035, o + 0.11]], F(0xd8b040), 1.1, 10); s.K(bm + bl * 0.34, ks * kante * 0.35, 0.08, 0.05, o + 0.01, o + 0.16, F(0x3a7bd8), 1.1, 0.006);
      const m = -w / 2 + 0.07, zl = Math.min(hoch - 0.35, o + 1.15); s.R([[m, -ks * (kante - 0.06), o], [m, -ks * (kante - 0.06), zl]], 0.018, CHROM, 1, 6); s.K(m, -ks * (kante - 0.06), 0.3, 0.12, zl, zl + 0.3, F(0xf4f0e4), 1.25, 0.02);
      const nr = '123'[Math.floor(hz(2) * 3)]; for (const v of [-1, 1]) pixelschrift(s, nr, m, -ks * (kante - 0.06) + v * 0.0615, zl + 0.15, 0.17, v, ROT, 1.2);
      break;
    }
    case 'apotheke': { // grünes Kreuz über der Theke (schlicht, kein Verbandszeichen), Mörser mit Stößel am Thekenende
      const g = Math.min(0.32, frei / 2 - 0.02); if (g > 0.14) { const m = 2.03 + g, a = -w * 0.12, KR = F(0x1f9a4a); haengt(a, 0.05, m + g); for (const [ww, hh, dt] of [[g, g * 0.34, 0.1], [g * 0.34, g, 0.1]]) { s.K(a, 0, ww * 2 + 0.05, dt - 0.02, m - hh - 0.025, m + hh + 0.025, WEISS, 1.1, 0.012); s.K(a, 0, ww * 2, dt, m - hh, m + hh, KR, 1.25, 0.01); } }
      const e = w / 2 - 0.17; s.D(-e, ks * 0.05, [[0.075, o], [0.08, o + 0.02], [0.05, o + 0.04], [0.095, o + 0.1], [0.115, o + 0.19], [0.105, o + 0.19], [0.06, o + 0.1]], F(0xe8e4da), 1.15, 14); s.R([[-e, ks * 0.05, o + 0.09], [-e + 0.12, ks * 0.05, o + 0.3]], [0.028, 0.018], F(0xd8d2c4), 1.1, 7); s.E(-e + 0.125, ks * 0.05, o + 0.31, 0.026, 0.026, 0.026, F(0xd8d2c4), 1.1, 7);
      break;
    }
    case 'juwelier': for (const v of [-1, 1]) halsbueste(zu(v * (w / 2 - 0.17), ks * 0.04, ks), o, 1.35, v > 0 ? ROT : F(0x2a6ad0)); break;
    case 'baecker': { // große Brezel zwischen den Thekenlampen, Korb mit Stangenbroten am Thekenende
      const g = Math.min(0.36, frei / 1.45), a = w / 6; if (g > 0.15) { const m = 2.04 + g * 0.97; haengt(a, g * 0.6, m + g * 0.55); brezel(s, a, m, g); }
      const e = w / 2 - 0.17; s.B([[e, 0, o, 0.11, 0.11], [e, 0, o + 0.13, 0.14, 0.14, 0.05], [e, 0, o + 0.26, 0.15, 0.15, 0.05]], F(0xb08a50), 1.05, 12);
      for (let i = 0; i < 6; i++) { const q = i * 1.05 + hz(3), c = Math.cos(q), q2 = Math.sin(q); s.R([[e + c * 0.04, q2 * 0.04, o + 0.2], [e + c * 0.1, q2 * 0.1, o + 0.5], [e + c * 0.13, q2 * 0.13, o + 0.66]], [0.034, 0.036, 0.018], wahl([F(0xc88c48), F(0xb8783a), F(0xd8a458)], hz(5 + i)), 1.1, 6, [-q2, c, 0]); }
      break;
    }
    case 'gastro': { // Siebträgermaschine am Thekenende: Chromkasten, zwei Brühgruppen, Tassen obenauf
      if (w < 2.4) break; const a = w / 2 - 0.27, e = zu(a, 0, -ks);
      e.K(0, -0.05, 0.46, 0.34, o + 0.05, o + 0.44, CHROM, 1.25, 0.03); e.K(0, 0.02, 0.44, 0.5, o + 0.012, o + 0.06, METALL, 1, 0.012); e.K(0, 0.08, 0.46, 0.14, o + 0.28, o + 0.42, ROT, 1.05, 0.025); e.K(0, -0.05, 0.44, 0.32, o + 0.44, o + 0.455, METALL, 1.2, 0.005);
      for (const v of [-1, 1]) { e.D(v * 0.11, 0.1, [[0.032, o + 0.2], [0.038, o + 0.28]], CHROM, 1.1, 10); e.R([[v * 0.11, 0.1, o + 0.2], [v * 0.11, 0.26, o + 0.185]], [0.014, 0.017], SCHWARZ, 1.4, 6, [1, 0, 0]); e.D(v * 0.11, 0.1, [[0.022, o + 0.062], [0.033, o + 0.11]], WEISS, 1.2, 10); e.R([[v * 0.2, 0.16, o + 0.34], [v * 0.205, 0.19, o + 0.16]], 0.006, METALL, 1.2, 4, [1, 0, 0]); }
      for (let i = 0; i < 8; i++) if (hz(20 + i) < 0.75) e.D(-0.16 + (i % 4) * 0.105, -0.12 + (i >> 2) * 0.11, [[0.022, o + 0.455], [0.034, o + 0.505]], WEISS, 1.15, 8); scheibe(e, 0, 0.152, o + 0.35, 0.03, 0.006, WEISS, 1.2, 10);
      break;
    }
    case 'stube': { // Bierfass mit Hahn am Thekenende, Boden zum Gast; Zapfanlage steht am anderen Ende
      const e = d.neu(ks * (w / 2 - 0.2), 0.02, 0), m = o + 0.24, E = F(0x8a5a30); for (const c of [-0.13, 0.13]) e.K(0, c, 0.3, 0.05, o, o + 0.1, F(0x4a3020), 1, 0.01);
      e.R([[0, -0.24, m], [0, -0.12, m], [0, 0, m], [0, 0.12, m], [0, 0.24, m]], [0.145, 0.175, 0.185, 0.175, 0.145], E, 1.1, 14, [0, 0, 1]); for (const [c, r] of [[-0.2, 0.162], [-0.09, 0.184], [0.09, 0.184], [0.2, 0.162]]) e.R([[0, c - 0.014, m], [0, c + 0.014, m]], r, GUSS, 1.4, 14, [0, 0, 1]);
      e.R([[0, 0.24, m - 0.08], [0, 0.33, m - 0.08]], 0.014, MESSING, 1.2, 6, [0, 0, 1]); e.R([[0, 0.31, m - 0.08], [0, 0.31, m - 0.14]], 0.011, MESSING, 1.2, 6, [1, 0, 0]); e.R([[-0.03, 0.3, m - 0.05], [0.03, 0.3, m - 0.05]], 0.009, MESSING, 1.2, 5, [0, 0, 1]); break;
    }
    case 'bank': { // Sparschwein und Münzstapel auf dem Schalter
      const e = d.neu(w / 2 - 0.2, kante * 0.4, -0.5), R = F(0xe08a9a), m = o + 0.13; e.E(0, 0, m, 0.14, 0.1, 0.095, R, 1.15, 12); e.R([[0.12, 0, m + 0.005], [0.165, 0, m + 0.005]], [0.04, 0.036], R, 1.2, 8, [0, 0, 1]);
      for (const c of [-1, 1]) { for (const a of [-0.07, 0.07]) e.D(a, c * 0.05, [[0.02, o], [0.026, o + 0.07]], R, 1, 6); e.B([[0.08, c * 0.05, m + 0.06, 0.025, 0.02], [0.095, c * 0.055, m + 0.12, 0.006, 0.006]], R, 1.05, 5); e.E(0.125, c * 0.045, m + 0.035, 0.009, 0.009, 0.009, SCHWARZ, 1, 5); }
      e.Q(0, 0, 0.05, 0.008, m + 0.093, m + 0.0985, SCHWARZ); for (let i = 0; i < 3; i++) e.D(-0.2 - (i % 2) * 0.06, -0.03 + i * 0.05, [[0.022, o], [0.022, o + 0.03 + hz(i) * 0.05]], GOLD, 1.2, 9); break;
    }
    case 'schuhe': { const g = Math.min(0.62, frei - 0.05); if (g > 0.25) { const m = 2.04; haengt(-0.06, 0.03, m + g * 0.9); stiefel(s, 0, 0, m, g, LEDER[0]); } break; }
    case 'buecher': { // aufgeschlagenes Buch über der Kasse
      const g = Math.min(0.5, frei - 0.05); if (g > 0.22) { const m = 2.05; haengt(0, g * 0.5, m + g); for (const v of [-1, 1]) { const e = s.neu(v * g * 0.4, 0, v * 0.35); e.K(0, 0, g * 0.86, 0.02, m, m + g, F(0x8a2026), 1.1, 0.006); for (const c of [-1, 1]) { e.K(v * -0.01, c * 0.022, g * 0.78, 0.03, m + 0.025, m + g - 0.025, F(0xece4d0), 1.1, 0.01); for (let i = 0; i < 6; i++) e.Q(v * -0.01, c * 0.0385, g * (i === 5 ? 0.35 : 0.6), 0.002, m + g * (0.8 - i * 0.12), m + g * (0.8 - i * 0.12) + 0.014, F(0x4a4640)); } } } break;
    }
    case 'optik': { // große Brille über der Kasse
      const g = Math.min(0.24, frei / 2 - 0.02); if (g > 0.1) { const m = 2.04 + g, B2 = F(0x1a1a1c); haengt(0, g * 1.25, m + g); for (const v of [-1, 1]) { s.R(kreis(v * g * 1.25, 0, m, g, 18), g * 0.12, B2, 1.5, 6); scheibe(s, v * g * 1.25, 0, m, g * 0.92, 0.008, F(0x7fa8b8), 1.2, 16); s.R([[v * g * 2.25, 0, m + g * 0.3], [v * g * 2.3, -ks * 0.25, m + g * 0.3], [v * g * 2.25, -ks * 0.42, m + g * 0.1]], g * 0.09, B2, 1.5, 5, [1, 0, 0]); } s.R(kreis(0, 0, m - 0.02, g * 0.32, 6, Math.PI, 0), g * 0.1, B2, 1.5, 6); } break;
    }
    case 'spiel': { const FARBE = [F(0xd8303a), F(0x1d6ad8), F(0xe8c830), F(0x2a9a4a)], e = -w / 2 + 0.2; for (let i = 0; i < 6; i++) { const r = i < 3 ? 0 : i < 5 ? 1 : 2, q = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0, n = s.neu(e, ks * (kante - 0.14) + q * 0.115 * -ks, (hz(i) - 0.5) * 0.3); n.K(0, 0, 0.1, 0.1, o + r * 0.1, o + r * 0.1 + 0.1, FARBE[i % 4], 1.15, 0.01); } break; }
    default: break;
  }
}

/** Freistehendes Stück: Wandpunkt bei (0, 0), +c in den Raum. nr zählt die Stücke im Haus */
export function wandstueck(s: Stift, laden: Ladenart, nr: number, hoch: number) {
  const b = s.b, hz = (n: number) => lage(s.x, s.y, n), wahl = <T,>(l: T[], q: number) => l[Math.floor(q * l.length) % l.length];
  switch (laden) {
    case 'kleidung': puppe(s.neu(0, 0.28, (hz(1) - 0.5) * 0.5), wahl(MODE, hz(2)), wahl(MODE, hz(3) * 0.5 + 0.5), nr % 2 === 0); break;
    case 'supermarkt': { // drei ineinandergeschobene Einkaufswagen, Drahtkorb
      const D = F(0xa8b0b6); for (let i = 0; i < 3; i++) { const e = s.neu(-0.24 + i * 0.24, 0.3, 0), v = i === 2 ? 1 : 0;
        for (const c of [-1, 1]) { for (const a of [-0.36, 0.36]) scheibe(e, a, c * 0.2, 0.055, 0.055, 0.03, SCHWARZ, 1.2, 8); e.R([[-0.44, c * 0.24, 1.0], [-0.38, c * 0.23, 0.5], [-0.36, c * 0.22, 0.14], [0.36, c * 0.18, 0.12]], 0.013, D, 1.1, 5); e.K(0.0, c * 0.24, 0.84, 0.018, 0.9, 0.92, D, 1.15, 0.005); e.K(0.02, c * 0.215, 0.78, 0.014, 0.5, 0.515, D, 1.1, 0.004); e.K(0.01, c * 0.23, 0.8, 0.008, 0.7, 0.708, D, 1.05, 0.003); if (!b.grob) for (let j = 0; j < (v ? 13 : 6); j++) e.Q((v ? -0.36 : -0.4) + j * 0.062, c * 0.228, 0.007, 0.007, 0.505, 0.9, D, 1.05); }
        e.Q(0.02, 0, 0.78, 0.42, 0.5, 0.508, D, 0.8); if (v) { e.K(0.415, 0, 0.018, 0.48, 0.9, 0.92, D, 1.15, 0.005); if (!b.grob) for (let j = 0; j < 8; j++) e.Q(0.405, -0.2 + j * 0.057, 0.007, 0.007, 0.505, 0.9, D, 1.05); }
        e.R([[-0.45, -0.26, 1.01], [-0.45, 0.26, 1.01]], 0.019, ROT, 1.2, 7, [0, 0, 1]); } break;
    }
    case 'arzt': { // Lehrskelett am Ständer
      const K = KNOCHEN, c = 0.26; s.D(0, c - 0.02, [[0.2, 0], [0.19, 0.02], [0.02, 0.035]], SCHWARZ, 1.3, 12); s.R([[0, c - 0.08, 0.03], [0, c - 0.08, 1.72], [0, c, 1.76]], 0.011, CHROM, 1, 5, [1, 0, 0]);
      s.B([[0, c + 0.045, 1.5, 0.03, 0.02], [0, c + 0.04, 1.55, 0.045, 0.045], [0, c + 0.015, 1.61, 0.068, 0.082], [0, c, 1.68, 0.072, 0.092], [0, c - 0.005, 1.735, 0.045, 0.06]], K, 1.1, 10); for (const v of [-1, 1]) s.E(v * 0.028, c + 0.088, 1.608, 0.018, 0.012, 0.019, SCHWARZ, 0.6, 6); s.E(0, c + 0.094, 1.578, 0.008, 0.006, 0.012, SCHWARZ, 0.6, 5); s.Q(0, c + 0.074, 0.05, 0.006, 1.532, 1.54, SCHWARZ, 0.7);
      s.R([[0, c, 1.52], [0, c - 0.02, 1.38], [0, c - 0.045, 1.2], [0, c - 0.01, 1.05], [0, c - 0.01, 0.92]], 0.02, K, 0.95, 6, [1, 0, 0]); s.K(0, c + 0.075, 0.03, 0.012, 1.18, 1.38, K, 1.05, 0.005);
      for (let i = 0; i < 6; i++) { const q = 1.38 - i * 0.045, r = 0.1 + Math.min(i, 3) * 0.013; for (const v of [-1, 1]) s.R([[0, c - 0.04, q + 0.02], [v * r * 0.8, c - 0.04, q + 0.015], [v * r, c + 0.01, q], [v * r * 0.75, c + 0.06, q - 0.02], [v * 0.012, c + 0.075, q - 0.02]], 0.0085, K, 1, 5, [0, 0, 1]); }
      s.B([[0, c, 0.84, 0.05, 0.04], [0, c, 0.89, 0.12, 0.05], [0, c, 0.97, 0.14, 0.06]], K, 1, 10);
      for (const v of [-1, 1]) { s.R([[0, c + 0.05, 1.41], [v * 0.17, c, 1.43]], 0.011, K, 1, 5); s.R([[v * 0.18, c, 1.42], [v * 0.19, c, 1.38], [v * 0.2, c, 1.17], [v * 0.205, c, 1.13], [v * 0.21, c + 0.02, 0.9], [v * 0.21, c + 0.025, 0.86]], [0.025, 0.014, 0.013, 0.02, 0.012, 0.018], K, 1, 6); s.B([[v * 0.21, c + 0.03, 0.7, 0.012, 0.01], [v * 0.21, c + 0.03, 0.78, 0.028, 0.012], [v * 0.21, c + 0.025, 0.85, 0.02, 0.012]], K, 1, 6);
        s.R([[v * 0.085, c, 0.9], [v * 0.1, c, 0.86], [v * 0.09, c, 0.55], [v * 0.088, c, 0.5], [v * 0.088, c, 0.45], [v * 0.085, c, 0.16], [v * 0.085, c, 0.12]], [0.028, 0.018, 0.016, 0.028, 0.02, 0.014, 0.02], K, 1, 6); s.K(v * 0.09, c + 0.05, 0.05, 0.17, 0.075, 0.105, K, 1, 0.01); }
      break;
    }
    case 'apotheke': { // Personenwaage mit Säule und rundem Zifferblatt
      s.K(0, 0.26, 0.38, 0.44, 0, 0.09, WEISS, 1.05, 0.02); s.Q(0, 0.3, 0.3, 0.3, 0.09, 0.096, SCHWARZ, 1.2); s.K(0, 0.12, 0.15, 0.11, 0.09, 1.3, WEISS, 1.1, 0.025); scheibe(s, 0, 0.12, 1.48, 0.21, 0.13, WEISS, 1.1, 18); scheibe(s, 0, 0.19, 1.48, 0.19, 0.012, CHROM, 1.1, 18); scheibe(s, 0, 0.196, 1.48, 0.17, 0.012, F(0xf6f2e6), 1.25, 18);
      if (!b.grob) for (let i = 0; i < 12; i++) { const q = (i * Math.PI) / 6; s.Q(Math.cos(q) * 0.14, 0.2045, 0.012, 0.002, 1.48 + Math.sin(q) * 0.14 - 0.006, 1.48 + Math.sin(q) * 0.14 + 0.006, SCHWARZ); } s.R([[0, 0.206, 1.48], [0.07, 0.206, 1.57]], [0.008, 0.003], ROT, 1.2, 4); break;
    }
    case 'kneipe': { // Dartscheibe mit Pfeilen
      const m = 1.72; scheibe(s, 0, 0.02, m, 0.32, 0.04, F(0x1a1614), 1.1, 22); s.R(kreis(0, 0.043, m, 0.305, 20), 0.012, F(0x3a2a1c), 1, 5);
      if (b.grob) { scheibe(s, 0, 0.044, m, 0.23, 0.008, F(0xb8a880), 1, 12); break; }
      for (let i = 0; i < 20; i++) { const w0 = ((i - 0.5) * Math.PI) / 10, w1 = ((i + 0.5) * Math.PI) / 10, f1 = i % 2 ? F(0xe0d2aa) : F(0x141414), f2 = i % 2 ? F(0x1f8a44) : ROT;
        const feld = (r0: number, r1: number, f: Farbe) => { const P: number[] = []; for (const r of [r0, r1]) for (const [v, c] of [[w0, 0.04], [w0, 0.046], [w1, 0.046], [w1, 0.04]]) { const [x, y] = s.o(Math.cos(v) * r, c); P.push(x, y, s.z + m + Math.sin(v) * r); } b.netz(P, [1, 1.1, 1.1, 1, 1, 1.1, 1.1, 1], 2, 4, f, 1.15); };
        feld(0.022, 0.12, f1); feld(0.12, 0.134, f2); feld(0.134, 0.21, f1); feld(0.21, 0.226, f2); }
      scheibe(s, 0, 0.0445, m, 0.024, 0.008, F(0x1f8a44), 1.2, 10); scheibe(s, 0, 0.047, m, 0.011, 0.008, ROT, 1.3, 8);
      for (let i = 0; i < 3; i++) { const a = (hz(i) - 0.5) * 0.3, q = m + (hz(i + 5) - 0.5) * 0.3; s.R([[a, 0.045, q], [a, 0.1, q + 0.006]], 0.005, METALL, 1.2, 4, [0, 0, 1]); s.R([[a, 0.1, q + 0.006], [a, 0.15, q + 0.012]], [0.004, 0.014], i ? ROT : F(0x2a5fa8), 1.2, 4, [0, 0, 1]); } break;
    }
    case 'elektronik': { // Großbildschirm auf Lowboard zwischen zwei Standboxen
      s.K(0, 0.22, 1.2, 0.38, 0.06, 0.42, F(0x24262a), 1.2, 0.015); for (const a of [-0.3, 0.3]) s.K(a, 0.412, 0.56, 0.012, 0.1, 0.38, F(0x3a3d42), 1.1, 0.005); s.K(0, 0.2, 0.36, 0.2, 0.42, 0.435, SCHWARZ, 1.3, 0.005); s.K(0, 0.18, 1.18, 0.04, 0.48, 1.16, SCHWARZ, 1.2, 0.01); s.Q(0, 0.2015, 1.12, 0.003, 0.51, 1.13, F(0x20303e), 1.4);
      if (!b.grob) { const ea = (hz(1) - 0.5) * 0.6, eh = 0.75 + hz(2) * 0.2; for (let i = 0; i < 7; i++) { const q = i * 0.9 + hz(i + 3) * 0.5, l = 0.12 + hz(i + 9) * 0.12; s.R([[ea, 0.205, eh], [ea + Math.cos(q) * l * 0.5, 0.205, eh + Math.sin(q + 0.2) * l * 0.5], [ea + Math.cos(q + 0.15) * l, 0.205, eh + Math.sin(q) * l]], [0.004, 0.0025, 0.001], F(0x9aa4aa), 1.3, 3); } }
      for (const v of [-1, 1]) { s.K(v * 0.78, 0.2, 0.25, 0.3, 0.03, 1.12, F(0x1c1a19), 1.3, 0.015); s.K(v * 0.78, 0.2, 0.3, 0.34, 0, 0.03, SCHWARZ, 1.3, 0.008); for (const [q, r] of [[0.32, 0.1], [0.58, 0.1], [0.82, 0.065], [0.98, 0.035]]) { s.R(kreis(v * 0.78, 0.352, q, r, 14), 0.009, METALL, 1.2, 5); s.R([[v * 0.78, 0.35, q], [v * 0.78, 0.354, q], [v * 0.78, 0.358, q]], [r, r, r * 0.35], F(0x4a4c50), 1.2, 14, [0, 0, 1]); s.E(v * 0.78, 0.36, q, r * 0.3, 0.012, r * 0.3, SCHWARZ, 1.4, 8); } } break;
    }
    case 'bank': { // Kurstafel: Zeichen für Geld und Zahlenreihen
      s.K(0, 0.025, 0.96, 0.05, 1.35, 2.1, F(0x1d2a3a), 1.1, 0.012); pixelschrift(s, '€', -0.28, 0.052, 1.75, 0.26, 1, GOLD, 1.3); s.K(-0.28, 0.0505, 0.36, 0.002, 1.5, 1.98, F(0x26364a), 1.1, 0.001);
      for (let i = 0; i < 6; i++) { s.Q(0.32, 0.052, 0.16, 0.003, 1.95 - i * 0.09, 1.98 - i * 0.09, F(0xd8dce0), 1.1); s.Q(0.05, 0.052, 0.12 + hz(i) * 0.1, 0.003, 1.95 - i * 0.09, 1.98 - i * 0.09, hz(i + 9) < 0.5 ? F(0x3ac060) : ROT, 1.2); } break;
    }
    case 'friseur': { // Trockenhaube am Ständer mit Sessel; dahinter an der Wand die gestreifte Barbierstange
      if (nr === 1) { const q = 0.09; s.K(0, 0.03, 0.1, 0.06, 1.28, 2.02, CHROM, 1, 0.01); s.D(0, q, [[0.07, 1.28], [0.075, 1.33], [0.06, 1.35], [0.06, 1.95], [0.075, 1.97], [0.07, 2.02]], F(0xf2efe8), 1.2, 14); s.E(0, q, 2.05, 0.055, 0.055, 0.05, CHROM, 1.2, 10); s.E(0, q, 1.25, 0.05, 0.05, 0.04, CHROM, 1.2, 10);
        for (const [v, f] of [[0, ROT], [Math.PI, F(0x2a55a8)]] as [number, Farbe][]) s.R(Array.from({ length: 29 }, (_, i) => { const u = v + (i / 28) * Math.PI * 4; return [Math.cos(u) * 0.053, q + Math.sin(u) * 0.053, 1.38 + (i / 28) * 0.54]; }), 0.02, f, 1.2, 5, [0, 0, 1]); break; }
      const f = wahl([F(0x8a2f3a), F(0x2f6a6a), F(0x3a3f46)], hz(1)); s.D(0, 0.42, [[0.24, 0], [0.235, 0.02], [0.05, 0.05], [0.04, 0.38]], CHROM, 1, 12); s.P(0, 0.44, 0.5, 0.48, 0.38, 0.5, f, 1.1, 0.05, 0.02); s.P(0, 0.2, 0.48, 0.12, 0.46, 0.98, f, 1.1, 0.05, 0.01); for (const v of [-1, 1]) { s.P(v * 0.27, 0.42, 0.07, 0.4, 0.58, 0.65, f, 1, 0.025, 0.006); s.Q(v * 0.27, 0.42, 0.025, 0.025, 0.45, 0.58, CHROM); }
      s.R([[0, 0.08, 0.02], [0, 0.08, 1.5], [0, 0.12, 1.62], [0, 0.24, 1.66]], 0.018, CHROM, 1.1, 7, [1, 0, 0]); s.D(0, 0.08, [[0.13, 0], [0.12, 0.02], [0.02, 0.035]], CHROM, 0.9, 10);
      s.B([[0, 0.36, 1.2, 0.2, 0.21], [0, 0.36, 1.24, 0.215, 0.225], [0, 0.35, 1.4, 0.21, 0.22], [0, 0.34, 1.54, 0.16, 0.17], [0, 0.32, 1.62, 0.07, 0.08]], F(0xe6ded0), 1.15, 16); s.B([[0, 0.36, 1.225, 0.222, 0.232], [0, 0.36, 1.255, 0.222, 0.232]], CHROM, 1.2, 16); s.K(0.14, 0.52, 0.05, 0.03, 1.32, 1.4, SCHWARZ, 1.4, 0.008); break;
    }
    case 'schuhe': { // Anprobe: Hocker mit Schrägspiegel, Stapel Schuhkartons
      s.P(-0.2, 0.26, 0.44, 0.4, 0.34, 0.46, wahl(LEDER, hz(1)), 1.15, 0.04, 0.02); for (const a of [-1, 1]) for (const c of [-1, 1]) s.D(-0.2 + a * 0.17, 0.26 + c * 0.15, [[0.014, 0], [0.022, 0.35]], F(0x4a3020), 1, 6);
      const KT = [F(0xd86a28), F(0xf0ece0), F(0x2a3f6a), F(0x9a1f28)]; for (let i = 0; i < 7; i++) { const e = s.neu(0.25 + (hz(i) - 0.5) * 0.04, 0.2, (hz(i + 9) - 0.5) * 0.16), q = i * 0.125, f = wahl(KT, hz(i + 20)); e.K(0, 0, 0.32, 0.2, q, q + 0.09, f, 0.95, 0.005); e.K(0, 0, 0.335, 0.215, q + 0.085, q + 0.122, f, 1.1, 0.005); e.Q(0.08, 0.1015, 0.09, 0.003, q + 0.02, q + 0.07, WEISS, 1.1); } break;
    }
    case 'buecher': { // Standglobus
      const m = 0.92, c = 0.28; s.D(0, c, [[0.2, 0], [0.19, 0.03], [0.05, 0.07], [0.03, 0.2], [0.045, 0.34], [0.03, 0.5], [0.05, 0.6]], F(0x5a3520), 1.1, 12); s.R(kreis(0, c, m, 0.29, 14, -Math.PI * 0.5, Math.PI * 0.5), 0.013, MESSING, 1.2, 6); s.E(0, c, m, 0.255, 0.255, 0.255, F(0x3f7f9a), 1.15, 18);
      if (!b.grob) for (let i = 0; i < 9; i++) { const q = hz(i) * 6.28, u = (hz(i + 10) - 0.4) * 1.5, r = 0.215, x = Math.cos(u) * Math.cos(q), y = Math.cos(u) * Math.sin(q), v = Math.sin(u); s.E(x * r, c + y * r, m + v * r, 0.05 + hz(i + 20) * 0.03, 0.05 + hz(i + 30) * 0.03, 0.05 + hz(i + 40) * 0.035, wahl([F(0xa9b060), F(0xc2a468), F(0x7d9a52)], hz(i + 50)), 1.1, 7); } break;
    }
    case 'deko': { // Bodenvasen mit Pampasgras, Stumpenkerzen
      for (const [a, g, f, i] of [[-0.2, 1, F(0xd8cfc0), 0], [0.2, 0.68, F(0x4f7a80), 1]] as [number, number, Farbe, number][]) { const q = 0.24; s.D(a, q, [[0.09 * g, 0], [0.17 * g, 0.16 * g], [0.18 * g, 0.3 * g], [0.1 * g, 0.52 * g], [0.06 * g, 0.62 * g], [0.085 * g, 0.7 * g], [0.06 * g, 0.7 * g]], f, 1.15, 14);
        for (let j = 0; j < 5; j++) { const v = j * 1.26 + i, r = 0.09 + hz(j + i * 7) * 0.07, l = 0.55 + hz(j + 11 + i * 7) * 0.3, cx = Math.cos(v), cy = Math.sin(v) * 0.7; s.R([[a, q, 0.6 * g], [a + cx * r * 0.5, q + cy * r * 0.5, 0.6 * g + l * 0.5], [a + cx * r, q + cy * r, 0.6 * g + l]], 0.004, F(0xb09a68), 1, 3, [-Math.sin(v), Math.cos(v), 0.01]); s.B([[a + cx * r * 0.7, q + cy * r * 0.7, 0.6 * g + l * 0.66, 0.015, 0.015], [a + cx * r, q + cy * r, 0.6 * g + l * 0.9, 0.042, 0.042, 0.25], [a + cx * r * 1.3, q + cy * r * 1.3, 0.6 * g + l * 1.2, 0.01, 0.01]], F(0xd8c49a), 1.1, 6, true); } }
      for (let i = 0; i < 3; i++) s.D(-0.02 + i * 0.11, 0.42, [[0.045, 0], [0.045, 0.1 + i * 0.06]], F(0xeee2c8), 1.1, 10); break;
    }
    case 'optik': { // Sehtafel
      s.K(0, 0.015, 0.52, 0.03, 1.15, 2.02, F(0x3a3d40), 1, 0.008); s.Q(0, 0.032, 0.47, 0.004, 1.175, 1.995, F(0xf8f6ee), 1.35);
      const Z = ['E', 'FP', 'TOZ', 'LPED', 'PECFD', 'EDFCZP']; let q = 1.86; Z.forEach((t, i) => { const g = [0.19, 0.13, 0.095, 0.07, 0.052, 0.04][i]; pixelschrift(s, t, 0, 0.0355, q, g * (t.length * 6 - 1) / 5, 1, SCHWARZ); q -= g * 0.5 + ([0.13, 0.095, 0.07, 0.052, 0.04, 0][i]) * 0.5 + 0.03; }); s.Q(0, 0.0355, 0.4, 0.002, 1.25, 1.262, ROT); break;
    }
    case 'blumen': { // Stufenbank mit Zinkeimern voller Sträuße
      const HO = F(0x8a6a48); for (const [c, q] of [[0.15, 0.34], [0.4, 0.14]]) { s.K(0, c, 1.44, 0.26, q - 0.03, q, HO, 1, 0.006); for (const a of [-0.68, 0.68]) s.Q(a, c, 0.04, 0.22, 0, q - 0.03, HO, 0.8); }
      const BL = [F(0xd8304a), F(0xf2e8d0), F(0xe8b830), F(0xc860a8), F(0x8a5ad0), F(0xf08a40)]; for (let i = 0; i < 7; i++) { const v = i < 4, a = v ? -0.54 + i * 0.36 : -0.36 + (i - 4) * 0.36, c = v ? 0.15 : 0.4, q = v ? 0.34 : 0.14; s.D(a, c, [[0.085, q], [0.115, q + 0.24], [0.12, q + 0.25], [0.1, q + 0.25]], ZINK, 1.05, 10); if (hz(i + 60) < 0.12) continue;
        const f = BL[(i + Math.floor(hz(1) * 6)) % 6]; s.N(a, c, 0.3, 0.28, q + 0.22, 0.17, F(0x3a6a2a), 1, i); for (let j = 0; j < 9; j++) { const u = j * 2.4, r = 0.035 + 0.04 * Math.sqrt(j); s.E(a + Math.cos(u) * r, c + Math.sin(u) * r, q + 0.42 + 0.06 * (1 - j / 9) + hz(i * 9 + j) * 0.03, 0.036, 0.036, 0.03, f, 1 + hz(j + i) * 0.3, 6); } } break;
    }
    case 'spiel': { // Riesenteddy
      const f = wahl([F(0xa87444), F(0xc89a62), F(0x7a5232)], hz(1)), g = F(0xe0c49a), c = 0.3; s.E(0, c, 0.3, 0.24, 0.2, 0.29, f, 1, 14); s.E(0, c + 0.07, 0.28, 0.16, 0.145, 0.2, g, 1.02, 12); s.E(0, c + 0.02, 0.73, 0.19, 0.17, 0.17, f, 1.05, 14); s.E(0, c + 0.17, 0.69, 0.08, 0.06, 0.062, g, 1.05, 10); s.E(0, c + 0.225, 0.715, 0.028, 0.018, 0.02, SCHWARZ, 1.3, 8);
      for (const v of [-1, 1]) { s.E(v * 0.145, c, 0.88, 0.065, 0.035, 0.065, f, 1, 10); s.E(v * 0.145, c + 0.02, 0.88, 0.04, 0.025, 0.04, g, 1, 8); s.E(v * 0.07, c + 0.165, 0.77, 0.018, 0.014, 0.02, SCHWARZ, 1.4, 6); s.R([[v * 0.17, c + 0.02, 0.5], [v * 0.27, c + 0.08, 0.38], [v * 0.26, c + 0.17, 0.27]], [0.075, 0.08, 0.07], f, 0.97, 9, [0.3, 1, 0]); s.R([[v * 0.13, c + 0.05, 0.1], [v * 0.2, c + 0.22, 0.1], [v * 0.22, c + 0.32, 0.12]], [0.1, 0.095, 0.09], f, 0.95, 10, [0, 0, 1]); s.R([[v * 0.22, c + 0.33, 0.12], [v * 0.223, c + 0.34, 0.12]], 0.065, g, 1.05, 9, [0, 0, 1]); s.B([[v * 0.06, c + 0.16, 0.5, 0.02, 0.02], [v * 0.08, c + 0.17, 0.53, 0.06, 0.025], [v * 0.08, c + 0.17, 0.58, 0.06, 0.02]], ROT, 1.15, 6, true); } break;
    }
    default: break;
  }
  void hoch;
}
