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
  private o(a: number, c: number): [number, number] { return [this.x + this.ux * a - this.uy * c, this.y + this.uy * a + this.ux * c]; }
  /** Körper mit gebrochenen, weich schattierten Kanten (Radius r) */
  K(a: number, c: number, w: number, t: number, z0: number, z1: number, f: Farbe, hell = 1, r = 0.012) { const [x, y] = this.o(a, c); this.b.koerper(x, y, this.ux, this.uy, w, t, this.z + z0, this.z + z1, f, hell, r, 0, false); }
  /** Polster: große Rundung, gewölbte Oberseite, Stoff im Shader */
  P(a: number, c: number, w: number, t: number, z0: number, z1: number, f: Farbe, hell = 1, r = 0.05, bauch = 0.02) { const [x, y] = this.o(a, c); this.b.koerper(x, y, this.ux, this.uy, w, t, this.z + z0, this.z + z1, f, hell, r, bauch, true); }
  /** flacher Quader für Fugen, Schlitze, Papier */
  Q(a: number, c: number, w: number, t: number, z0: number, z1: number, f: Farbe, hell = 1) { const [x, y] = this.o(a, c); this.b.quader(x, y, this.ux, this.uy, w, t, this.z + z0, this.z + z1, f, hell); }
  /** Drehteil: Profil aus [Radius, Höhe] von unten nach oben */
  D(a: number, c: number, profil: [number, number][], f: Farbe, hell = 1, n = 8) { const [x, y] = this.o(a, c); this.b.dreh(x, y, this.z, profil, f, hell, n); }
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
