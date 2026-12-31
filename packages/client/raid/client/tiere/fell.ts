// Gemaltes Fell- und Federbild: 4 × 4 Kacheln, je Tierart und Farbschlag eine. Aufteilung einer Kachel in FELD (Anteile u0, v0, u1, v1):
// rumpf läuft von der Nase zum Schwanzansatz (u) und vom Rücken zum Bauch (v). Farbschläge kosten so weder Netz noch Material.
import * as THREE from 'three';
import { stufe, wuerfel } from './koerper.ts';

export type Feld = readonly [number, number, number, number];
export const FELD = { rumpf: [0.006, 0.006, 0.994, 0.4], fluegelZu: [0.006, 0.412, 0.619, 0.682], schwanz: [0.631, 0.412, 0.869, 0.682], auge: [0.881, 0.412, 0.994, 0.525], schnabel: [0.881, 0.537, 0.932, 0.604], bein: [0.943, 0.537, 0.994, 0.604],
  wachs: [0.881, 0.615, 0.932, 0.682], kralle: [0.943, 0.615, 0.994, 0.682], fluegelOffen: [0.006, 0.694, 0.494, 0.994], ohr: [0.006, 0.412, 0.244, 0.682], rute: [0.256, 0.412, 0.619, 0.682] } as const satisfies Record<string, Feld>;
/** Kacheln im Bild */
export const KACHEL = { taubeBlau: 0, taubeDunkel: 1, taubeBraun: 2, taubeHell: 3, taubeSchwarz: 4, kraehe: 5, spatz: 6, amsel: 7, maus: 8, mausKrank: 9, katzeGrau: 10, katzeSchwarz: 11, eichhorn: 12, igel: 13, fledermaus: 14, falter: 15 } as const;

type F3 = [number, number, number];
const mix = (a: F3, b: F3, t: number): F3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: F3, a = 1) => `rgba(${c.map((x) => Math.round(Math.min(255, Math.max(0, x)))).join()},${a})`;
const hex = (h: number): F3 => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

class Maler {
  zufall: () => number;
  constructor(readonly g: CanvasRenderingContext2D, private kx: number, private ky: number, readonly k: number, saat: number) { this.zufall = wuerfel(saat); }
  /** Punkt eines Feldes in Bildpunkten */
  ort(f: Feld, u: number, v: number): [number, number] { return [this.kx + (f[0] + u * (f[2] - f[0])) * this.k, this.ky + (f[1] + v * (f[3] - f[1])) * this.k]; }
  /** Feld punktweise nach Farbe (u, v) füllen, grob gerechnet und weich vergrößert */
  flaeche(f: Feld, nx: number, ny: number, farbe: (u: number, v: number) => F3) {
    const c = document.createElement('canvas'); c.width = nx; c.height = ny; const g = c.getContext('2d')!, d = g.createImageData(nx, ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = farbe((i + 0.5) / nx, (j + 0.5) / ny), o = (j * nx + i) * 4; d.data[o] = q[0]; d.data[o + 1] = q[1]; d.data[o + 2] = q[2]; d.data[o + 3] = 255; }
    g.putImageData(d, 0, 0); const [x, y] = this.ort(f, 0, 0), [x1, y1] = this.ort(f, 1, 1), r = this.k * 0.006;
    this.g.imageSmoothingQuality = 'high'; this.g.drawImage(c, x - r, y - r, x1 - x + 2 * r, y1 - y + 2 * r); // Rand mit, damit ferne Bildstufen nicht die Nachbarfarbe ziehen
  }
  /** Federn als Schuppenreihen: Schatten unter dem Rand, heller Saum, Schaft */
  federn(f: Feld, lang: number, breit: number, farbe: (u: number, v: number) => F3, saum = 0.12, schaft = 0) {
    const g = this.g, [x0, y0] = this.ort(f, 0, 0), [x1, y1] = this.ort(f, 1, 1), l = lang * this.k, b = breit * this.k;
    g.save(); g.beginPath(); g.rect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4); g.clip();
    for (let x = x1 + l, reihe = 0; x > x0 - l; x -= l * 0.5, reihe++) for (let y = y0 - b + (reihe % 2) * b * 0.5; y < y1 + b; y += b) {
      const px = x + (this.zufall() - 0.5) * l * 0.2, py = y + (this.zufall() - 0.5) * b * 0.2, u = (px - x0) / (x1 - x0), v = (py - y0) / (y1 - y0), c = farbe(Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))), t = 0.94 + this.zufall() * 0.12;
      const fx = px - l * 0.45;
      const form = (dx: number, m: number) => { g.beginPath(); g.ellipse(fx + dx, py, l * 0.62 * m, b * 0.62 * m, 0, 0, Math.PI * 2); g.fill(); };
      g.fillStyle = css(mix(c, [0, 0, 0], 0.32), 0.5); form(l * 0.07, 1.03);
      g.fillStyle = css(mix(c, [255, 255, 255], saum)); form(0, 1);
      g.fillStyle = css([c[0] * t, c[1] * t, c[2] * t]); form(-l * 0.055, 0.96);
      if (schaft) { g.strokeStyle = css(mix(c, [0, 0, 0], schaft), 0.6); g.lineWidth = Math.max(0.6, this.k * 0.0014); g.beginPath(); g.moveTo(fx - l * 0.4, py); g.lineTo(fx + l * 0.5, py); g.stroke(); }
    }
    g.restore();
  }
  /** feine Striche in Wuchsrichtung (+u) */
  striche(f: Feld, zahl: number, lang: number, farbe: (u: number, v: number, z: number) => string, schraeg = 0.25, dick = 0.0018) {
    const g = this.g; g.lineCap = 'round';
    for (let i = 0; i < zahl; i++) { const u = this.zufall(), v = this.zufall(), [x, y] = this.ort(f, u, v), l = lang * this.k * (0.6 + this.zufall() * 0.8), w = (this.zufall() - 0.5) * schraeg; g.strokeStyle = farbe(u, v, this.zufall()); g.lineWidth = Math.max(0.5, dick * this.k * (0.6 + this.zufall())); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(w) * l, y + Math.sin(w) * l); g.stroke(); }
  }
  voll(f: Feld, c: F3) { const [x, y] = this.ort(f, 0, 0), [x1, y1] = this.ort(f, 1, 1), r = this.k * 0.005; this.g.fillStyle = css(c); this.g.fillRect(x - r, y - r, x1 - x + 2 * r, y1 - y + 2 * r); }
  auge(iris: F3, ring: F3, pupille = 0.42) {
    const f = FELD.auge, [x0, y0] = this.ort(f, 0, 0), [x1, y1] = this.ort(f, 1, 1), x = (x0 + x1) / 2, y = (y0 + y1) / 2, r = (x1 - x0) * 0.46, g = this.g; this.voll(f, ring);
    const kreis = (m: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * m, 0, Math.PI * 2); g.fill(); };
    kreis(0.8, css(mix(iris, [0, 0, 0], 0.55))); kreis(0.74, css(iris)); kreis(0.56, css(mix(iris, [255, 210, 120], 0.35))); kreis(pupille, '#050505');
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(x + r * 0.16, y + r * 0.2, r * 0.1, 0, Math.PI * 2); g.fill();
  }
}

interface TaubenFarbe { kopf: number; ruecken: number; brust: number; bauch: number; schild: number; binde: number; hand: number; schwanz: number; endbinde: number; scheckung?: number; tupfen?: number; ruempf?: number; fleckig?: number }
function taube(m: Maler, f: TaubenFarbe) {
  const kopf = hex(f.kopf), rueck = hex(f.ruecken), brust = hex(f.brust), bauch = hex(f.bauch), schild = hex(f.schild), binde = hex(f.binde), hand = hex(f.hand), schw = hex(f.schwanz), end = hex(f.endbinde), rump = hex(f.ruempf ?? f.ruecken);
  const weiss: F3 = [226, 226, 222], flecken = Array.from({ length: 9 }, () => [m.zufall(), m.zufall(), 0.08 + m.zufall() * 0.14]);
  const scheck = (c: F3, u: number, v: number): F3 => { if (!f.fleckig) return c; for (const [a, b, r] of flecken) if (Math.hypot(u - a, (v - b) * 0.45) < r) return c; return weiss; };
  const rumpf = (u: number, v: number): F3 => {
    let c = mix(rueck, bauch, stufe(0.35, 0.95, v)); c = mix(c, rump, stufe(0.72, 0.84, u) * (1 - v));
    c = mix(brust, c, stufe(0.5, 0.64, u)); c = mix(kopf, c, stufe(0.36, 0.54, u)); return scheck(c, u, v);
  };
  m.flaeche(FELD.rumpf, 64, 28, rumpf); m.federn(FELD.rumpf, 0.034, 0.02, rumpf, 0.05);
  // Kopf: feine Federchen statt Schuppen
  m.striche([FELD.rumpf[0], FELD.rumpf[1], 0.3, FELD.rumpf[3]], 900, 0.012, (u, v, z) => css(mix(scheck(kopf, u * 0.3, v), z < 0.5 ? [0, 0, 0] : [255, 255, 255], 0.06 + z * 0.06), 0.5));
  // Flügelschild mit zwei Binden: über die hintere Hälfte schräg von oben hinten nach unten vorn
  const fz = (u: number, v: number): F3 => {
    let c = mix(schild, mix(schild, [0, 0, 0], 0.06), v); if (f.tupfen && u < 0.62) { const q = Math.sin(u * 62 + Math.floor(v * 7) * 2.1) * Math.sin(v * 24); if (q > 0.1) c = mix(c, binde, f.tupfen); }
    const b = u + (v - 0.5) * 0.1; if (b > 0.44 && b < 0.505 && v > 0.12) c = binde; if (b > 0.575 && b < 0.655 && v > 0.06) c = binde;
    c = mix(c, hand, stufe(0.7, 0.76, u)); return scheck(c, u, v);
  };
  m.flaeche(FELD.fluegelZu, 128, 64, fz); m.federn([FELD.fluegelZu[0], FELD.fluegelZu[1], 0.27, FELD.fluegelZu[3]], 0.032, 0.026, (u, v) => fz(u * 0.43, v), 0.1);
  { // lange Armschwingen und Handschwingen: Längslinien
    const g = m.g; for (let i = 0; i < 11; i++) { const v = 0.06 + i * 0.09, [x, y] = m.ort(FELD.fluegelZu, 0.4, v), [x1, y1] = m.ort(FELD.fluegelZu, 1, 0.3 + v * 0.45); g.strokeStyle = css([0, 0, 0], 0.28); g.lineWidth = m.k * 0.0022; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x1) / 2, y, x1, y1); g.stroke(); g.strokeStyle = css([255, 255, 255], 0.13); g.beginPath(); g.moveTo(x, y + m.k * 0.004); g.quadraticCurveTo((x + x1) / 2, y + m.k * 0.004, x1, y1 + m.k * 0.004); g.stroke(); }
  }
  const schwanz = (u: number, v: number): F3 => scheck(u > 0.76 && u < 0.95 ? end : mix(schw, [0, 0, 0], u > 0.95 ? 0.1 : 0.03 * Math.abs(Math.sin(v * 18))), u, v);
  m.flaeche(FELD.schwanz, 64, 32, schwanz); for (let i = 1; i < 6; i++) { const [x, y] = m.ort(FELD.schwanz, 0.05, i / 6), [x1] = m.ort(FELD.schwanz, 1, 0); m.g.strokeStyle = css([0, 0, 0], 0.35); m.g.lineWidth = m.k * 0.002; m.g.beginPath(); m.g.moveTo(x, y); m.g.lineTo(x1, y); m.g.stroke(); }
  offenerFluegel(m, (u, v) => { let c = mix(schild, mix(schild, [0, 0, 0], 0.1), u); if (v > 0.38 && v < 0.46 && u < 0.45) c = binde; if (v > 0.6 && v < 0.7 && u < 0.45) c = binde; if (v > 0.82) c = mix(c, hand, 0.5); return scheck(mix(c, hand, stufe(0.4, 0.62, u) * stufe(0.2, 0.4, v + u * 0.2)), u, v); }, (u, v) => mix([214, 217, 222], hand, stufe(0.62, 0.95, v + u * 0.12) * 0.75));
  m.auge([232, 96, 28], [150, 150, 152]); m.voll(FELD.schnabel, [52, 50, 54]); m.voll(FELD.bein, [158, 62, 56]); m.striche(FELD.bein, 26, 0.02, () => 'rgba(90,16,18,.55)', 0.1, 0.002); m.voll(FELD.wachs, [218, 214, 208]); m.voll(FELD.kralle, [44, 38, 38]);
}
/** Krähe, Spatz, Amsel: Farben je Feld als Funktion, Rest gemeinsam */
function vogelHaut(m: Maler, q: { rumpf: (u: number, v: number) => F3; zu: (u: number, v: number) => F3; schwinge: F3; unten: F3; schwanz: F3; schnabel: F3; bein: F3; iris: F3; ring: F3; saum: number; schuppe: number }) {
  m.flaeche(FELD.rumpf, 96, 40, q.rumpf); m.federn([0.25, FELD.rumpf[1], FELD.rumpf[2], FELD.rumpf[3]], q.schuppe, q.schuppe * 0.62, (u, v) => q.rumpf(0.247 + u * 0.753, v), q.saum * 0.6);
  m.striche([FELD.rumpf[0], FELD.rumpf[1], 0.34, FELD.rumpf[3]], 1100, 0.014, (u, v, z) => css(mix(q.rumpf(u * 0.34, v), z < 0.5 ? [0, 0, 0] : [255, 255, 255], 0.05 + z * 0.08), 0.5));
  m.flaeche(FELD.fluegelZu, 128, 64, q.zu); m.federn([FELD.fluegelZu[0], FELD.fluegelZu[1], 0.3, FELD.fluegelZu[3]], q.schuppe, q.schuppe * 0.8, (u, v) => q.zu(u * 0.48, v), q.saum);
  for (let i = 0; i < 12; i++) { const v = 0.05 + i * 0.083, [x, y] = m.ort(FELD.fluegelZu, 0.42, v), [x1, y1] = m.ort(FELD.fluegelZu, 1, 0.3 + v * 0.45); for (const [dy, f, a] of [[0, 0, 0.5], [0.005, 255, 0.1 + q.saum]] as const) { m.g.strokeStyle = css([f, f, f], a); m.g.lineWidth = m.k * 0.0026; m.g.beginPath(); m.g.moveTo(x, y + dy * m.k); m.g.quadraticCurveTo((x + x1) / 2, y + dy * m.k, x1, y1 + dy * m.k); m.g.stroke(); } }
  m.flaeche(FELD.schwanz, 32, 32, (u, v) => mix(q.schwanz, [0, 0, 0], 0.12 * Math.abs(Math.sin(v * 18)) + u * 0.1)); for (let i = 1; i < 6; i++) { const [x, y] = m.ort(FELD.schwanz, 0.05, i / 6), [x1] = m.ort(FELD.schwanz, 1, 0); m.g.strokeStyle = 'rgba(0,0,0,.45)'; m.g.lineWidth = m.k * 0.0024; m.g.beginPath(); m.g.moveTo(x, y); m.g.lineTo(x1, y); m.g.stroke(); }
  offenerFluegel(m, (u, v) => mix(q.zu(0.12 + u * 0.3, 0.3 + v * 0.5), q.schwinge, stufe(0.32, 0.5, v + u * 0.25)), (u, v) => mix(q.unten, q.schwinge, stufe(0.5, 0.95, v + u * 0.12) * 0.7));
  m.auge(q.iris, q.ring, 0.5); m.voll(FELD.schnabel, q.schnabel); m.striche(FELD.schnabel, 30, 0.02, (u, v, z) => css(z < 0.5 ? [0, 0, 0] : [255, 255, 255], 0.12), 0.1, 0.002); m.voll(FELD.bein, q.bein); m.striche(FELD.bein, 26, 0.02, () => 'rgba(0,0,0,.4)', 0.1, 0.002); m.voll(FELD.wachs, q.schnabel); m.voll(FELD.kralle, mix(q.bein, [0, 0, 0], 0.6));
}
const kraehe = (m: Maler) => { const s: F3 = [42, 43, 48], b: F3 = [54, 56, 66]; vogelHaut(m, { rumpf: (u, v) => mix(mix(s, b, stufe(0.4, 0.7, u) * (1 - v)), [33, 33, 39], stufe(0.6, 1, v)), zu: (u, v) => mix(b, [38, 39, 49], Math.min(1, stufe(0.3, 0.8, u) + v * 0.1)), schwinge: [35, 35, 42], unten: [60, 61, 68], schwanz: [36, 37, 45], schnabel: [36, 35, 38], bein: [30, 29, 31], iris: [44, 28, 20], ring: [22, 22, 24], saum: 0.13, schuppe: 0.045 }); };
const amsel = (m: Maler) => { const s: F3 = [38, 35, 35]; vogelHaut(m, { rumpf: (u, v) => mix(s, [48, 44, 42], v * 0.6), zu: () => [43, 39, 37], schwinge: [46, 41, 38], unten: [58, 54, 52], schwanz: [25, 23, 23], schnabel: [232, 146, 28], bein: [70, 50, 38], iris: [40, 26, 18], ring: [226, 150, 40], saum: 0.07, schuppe: 0.04 }); };
/** Männchen: grauer Scheitel, kastanienbrauner Nacken, helle Wange, schwarzer Latz, gestreifter Rücken, weiße Flügelbinde */
const spatz = (m: Maler) => {
  const grau: F3 = [118, 115, 110], kast: F3 = [112, 72, 48], wange: F3 = [206, 200, 188], latz: F3 = [34, 29, 27], ruecken: F3 = [132, 108, 82], bauch: F3 = [184, 177, 164], dunkel: F3 = [54, 40, 30];
  vogelHaut(m, {
    rumpf: (u, v) => {
      let kopf = v < 0.24 ? grau : v < 0.4 ? kast : wange; kopf = mix(kopf, latz, stufe(0.72, 0.8, v)); if (u < 0.13) kopf = mix(kopf, latz, stufe(0.13, 0.05, u) * stufe(0.3, 0.5, v)); if (Math.hypot((u - 0.14) * 1.6, v - 0.4) < 0.06) kopf = latz; kopf = mix(kopf, kast, stufe(0.2, 0.27, u) * (1 - stufe(0.42, 0.56, v)));
      let c = mix(ruecken, bauch, stufe(0.42, 0.58, v)); if (v < 0.42 && u < 0.8) c = mix(c, dunkel, stufe(0.35, 0.7, Math.sin(v * 58 + Math.sin(u * 9) * 0.6)) * 0.75); c = mix(c, grau, stufe(0.78, 0.86, u) * (1 - stufe(0.4, 0.55, v)));
      return mix(mix(kopf, latz, stufe(0.8, 0.88, v) * stufe(0.45, 0.38, u)), c, stufe(0.3, 0.4, u) * (1 - stufe(0.78, 0.86, v) * stufe(0.5, 0.44, u)));
    },
    zu: (u, v) => { let c = mix(kast, ruecken, stufe(0.18, 0.4, u)); if (u > 0.2 && u < 0.255) c = [226, 220, 208]; else if (u > 0.255) c = mix(c, dunkel, 0.45 + 0.35 * Math.sin(v * 40)); return c; },
    schwinge: [82, 64, 50], unten: [178, 170, 160], schwanz: [84, 68, 56], schnabel: [48, 44, 44], bein: [150, 108, 88], iris: [38, 26, 20], ring: [40, 34, 30], saum: 0.1, schuppe: 0.045,
  });
};
/** Ober- und (eine halbe Kachel daneben) Unterseite des offenen Flügels mit Schäften und Federkanten */
function offenerFluegel(m: Maler, oben: (u: number, v: number) => F3, unten: (u: number, v: number) => F3) {
  const f = FELD.fluegelOffen, f2: Feld = [f[0] + 0.5, f[1], f[2] + 0.5, f[3]];
  for (const [feld, farbe] of [[f, oben], [f2, unten]] as const) {
    m.flaeche(feld, 96, 60, farbe); m.federn([feld[0], feld[1], feld[2], feld[1] + (feld[3] - feld[1]) * 0.42], 0.026, 0.03, (u, v) => farbe(u, v * 0.42), 0.06);
    for (let i = 0; i < 20; i++) { const h = i / 19, hand = h > 0.5, w = hand ? 0.18 + ((h - 0.5) * 2) ** 0.85 * 1.06 : h * 0.3, q = hand ? 0.4 + (h - 0.5) : h * 0.8, [x, y] = m.ort(feld, q, 0.42 - (hand ? (h - 0.5) * 0.3 : 0)), l = m.k * 0.2; m.g.strokeStyle = 'rgba(0,0,0,.33)'; m.g.lineWidth = m.k * 0.0022; m.g.beginPath(); m.g.moveTo(x, y); m.g.lineTo(x + Math.sin(w) * l * 0.65, y + Math.cos(w) * l * 0.85); m.g.stroke(); }
  }
}

function maus(m: Maler, krank: number) {
  const fell = hex(krank ? 0x74745c : 0x7d7c68), bauch = hex(0x9c957a), haut = hex(0x9a6d62), wund = hex(0x5c1712), knochen = hex(0xc9bfa0), kahl = Array.from({ length: 7 + krank * 5 }, () => [0.12 + m.zufall() * 0.8, m.zufall() * 0.85, 0.035 + m.zufall() * 0.05]);
  const nackt = (u: number, v: number) => { let a = 0; for (const [x, y, r] of kahl) a = Math.max(a, 1 - stufe(r * 0.6, r, Math.hypot(u - x, (v - y) * 0.42) + (Math.sin(u * 90) + Math.sin(v * 41 + u * 60)) * 0.006)); return a; };
  const rippe = (u: number, v: number) => (u > 0.5 && u < 0.76 && v > 0.22 && v < 0.85 ? Math.max(0, Math.sin((u - v * 0.035) * 150)) * stufe(0.22, 0.38, v) * (1 - stufe(0.68, 0.85, v)) : 0);
  const rumpf = (u: number, v: number): F3 => {
    let c = mix(fell, bauch, stufe(0.55, 0.95, v)); c = mix(c, [40, 42, 30], (0.5 + 0.5 * Math.sin(u * 31 + v * 17)) * 0.25); c = mix(c, haut, stufe(0.08, 0.0, u) * 0.9);
    const n = nackt(u, v); c = mix(c, mix(haut, [120, 110, 88], 0.4), n * 0.9); const r = rippe(u, v); c = mix(c, [28, 22, 18], (1 - r) * 0.5 * (u > 0.5 && u < 0.76 && v > 0.22 && v < 0.85 ? stufe(0.22, 0.4, v) * (1 - stufe(0.7, 0.85, v)) : 0)); c = mix(c, [168, 150, 122], r * 0.42);
    return c;
  };
  m.flaeche(FELD.rumpf, 200, 72, rumpf);
  m.striche(FELD.rumpf, 5200, 0.02, (u, v, z) => { if (nackt(u, v) > 0.35) return 'rgba(0,0,0,0)'; const c = rumpf(u, v); return css(mix(c, z < 0.5 ? [26, 26, 18] : [206, 202, 172], 0.16 + z * 0.24), 0.6); }, 0.7);
  // offene Wunde mit freiliegenden Rippen
  const g = m.g, [wx, wy] = m.ort(FELD.rumpf, 0.63, 0.42), k = m.k;
  g.fillStyle = css(wund); g.beginPath(); for (let i = 0; i < 18; i++) { const w = (i / 18) * Math.PI * 2, r = k * (0.045 + m.zufall() * 0.014); g.lineTo(wx + Math.cos(w) * r, wy + Math.sin(w) * r * 0.8); } g.fill();
  for (let i = -2; i <= 2; i++) { g.strokeStyle = css(knochen); g.lineWidth = k * 0.006; g.beginPath(); g.moveTo(wx + i * k * 0.017, wy - k * 0.026); g.quadraticCurveTo(wx + i * k * 0.017 - k * 0.006, wy, wx + i * k * 0.017, wy + k * 0.026); g.stroke(); }
  // Räudeschorf, Blut an der Schnauze
  for (let i = 0; i < 90; i++) { const [x, y] = m.ort(FELD.rumpf, m.zufall(), m.zufall()); g.fillStyle = css(i % 3 ? [70, 30, 22] : [120, 104, 60], 0.5); g.beginPath(); g.arc(x, y, k * (0.001 + m.zufall() * 0.004), 0, 7); g.fill(); }
  { const [x, y] = m.ort(FELD.rumpf, 0.03, 0.75); const v = g.createRadialGradient(x, y, 0, x, y, k * 0.07); v.addColorStop(0, 'rgba(74,8,6,.85)'); v.addColorStop(1, 'rgba(74,8,6,0)'); g.fillStyle = v; g.fillRect(x - k * 0.07, y - k * 0.07, k * 0.14, k * 0.14); }
  m.flaeche(FELD.ohr, 40, 40, (u, v) => mix(mix(haut, [70, 40, 36], stufe(0.5, 1, Math.hypot(u - 0.5, v - 0.5) * 2)), wund, m.zufall() < 0.06 ? 0.6 : 0));
  m.flaeche(FELD.rute, 160, 24, (u, v) => { const r = Math.sin(u * 210) * 0.12; return mix(mix(haut, [66, 48, 44], u * 0.7 + r), wund, Math.sin(u * 17 + 2) > 0.86 ? 0.7 : 0.05 + v * 0.05); });
  m.voll(FELD.auge, [214, 226, 150]); { const f = FELD.auge, [x, y] = m.ort(f, 0.5, 0.5), r = k * 0.05, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, '#fbffd8'); q.addColorStop(0.3, '#d8ec7a'); q.addColorStop(0.75, '#8a9a3a'); q.addColorStop(1, '#2a2410'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(150,20,12,.7)'; g.lineWidth = k * 0.002; for (let i = 0; i < 9; i++) { const w = i * 0.7; g.beginPath(); g.moveTo(x + Math.cos(w) * r, y + Math.sin(w) * r); g.lineTo(x + Math.cos(w + 0.2) * r * 0.5, y + Math.sin(w + 0.2) * r * 0.5); g.stroke(); } }
  m.voll(FELD.schnabel, [196, 172, 96]); m.voll(FELD.bein, haut); m.striche(FELD.bein, 20, 0.02, () => 'rgba(60,20,16,.6)', 0.2, 0.002); m.voll(FELD.wachs, wund); m.voll(FELD.kralle, [40, 32, 24]);
}

/** links Tagpfauenauge, daneben Kohlweißling; Unterseiten eine halbe Kachel weiter */
function falter(m: Maler) {
  const teil = (x: number): Feld => [0.004 + x, 0.006, 0.246 + x, 0.49], g = m.g, fleck = (f: Feld, u: number, v: number, r: number, c: string) => { const [x, y] = m.ort(f, u, v); g.fillStyle = c; g.beginPath(); g.arc(x, y, r * m.k, 0, 7); g.fill(); };
  const A = teil(0), B = teil(0.25), U = teil(0.5), V = teil(0.75);
  m.flaeche(A, 40, 60, (u, v) => mix([146, 62, 36], [66, 44, 36], Math.max(stufe(0.72, 0.95, u), stufe(0.9, 1, v)))); fleck(A, 0.82, 0.12, 0.034, '#2a1c1c'); fleck(A, 0.8, 0.12, 0.026, '#e0c26a'); fleck(A, 0.79, 0.13, 0.017, '#5b74b8'); fleck(A, 0.42, 0.07, 0.016, '#1c1414'); fleck(A, 0.56, 0.07, 0.012, '#e8d080'); fleck(A, 0.62, 0.78, 0.036, '#cfc2a4'); fleck(A, 0.62, 0.78, 0.028, '#17131c'); fleck(A, 0.62, 0.78, 0.015, '#5f86cf');
  m.flaeche(B, 40, 60, (u, v) => (v < 0.22 && u > 0.7 ? [50, 48, 46] : mix([236, 234, 220], [214, 212, 186], u * 0.4 + v * 0.2))); fleck(B, 0.6, 0.34, 0.012, '#3a3634');
  m.flaeche(U, 40, 60, (u, v) => mix([46, 38, 36], [74, 62, 54], 0.5 + 0.5 * Math.sin(u * 24 + v * 31))); m.flaeche(V, 40, 60, (u, v) => mix([226, 224, 170], [206, 208, 150], v));
  m.voll(FELD.schwanz, [46, 38, 34]); m.voll(FELD.kralle, [30, 26, 24]);
}

export function fellBild(handy: boolean): THREE.CanvasTexture {
  const n = handy ? 1024 : 2048, k = n / 4, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!; g.fillStyle = '#777'; g.fillRect(0, 0, n, n);
  const m = (nr: number) => { const x = (nr % 4) * k, y = Math.floor(nr / 4) * k; g.save(); g.beginPath(); g.rect(x, y, k, k); g.clip(); return new Maler(g, x, y, k, 71 + nr * 977); };
  const mal = (nr: number, f: (m: Maler) => void) => { f(m(nr)); g.restore(); };
  mal(KACHEL.taubeBlau, (q) => taube(q, { kopf: 0x566273, ruecken: 0x98a3b2, brust: 0x7e8296, bauch: 0x97a1b0, schild: 0xa9b4c2, binde: 0x25272d, hand: 0x5a606a, schwanz: 0x8791a0, endbinde: 0x2c2f36, ruempf: 0xd4d9e0 }));
  mal(KACHEL.taubeDunkel, (q) => taube(q, { kopf: 0x444d5b, ruecken: 0x7f8999, brust: 0x5f6576, bauch: 0x7d8796, schild: 0x8a95a5, binde: 0x202227, hand: 0x434850, schwanz: 0x6d7785, endbinde: 0x23262c, tupfen: 0.85 }));
  mal(KACHEL.taubeBraun, (q) => taube(q, { kopf: 0x86594a, ruecken: 0xb29a8c, brust: 0x98644f, bauch: 0xb7a394, schild: 0xb99a86, binde: 0x7b3d2a, hand: 0x9c8577, schwanz: 0xb7a698, endbinde: 0xa58c7c, tupfen: 0.35 }));
  mal(KACHEL.taubeHell, (q) => taube(q, { kopf: 0x59606c, ruecken: 0x8c95a2, brust: 0x7e8492, bauch: 0x9aa2ad, schild: 0x9aa4b0, binde: 0x33363c, hand: 0x666c76, schwanz: 0x8791a0, endbinde: 0x3a3d44, fleckig: 1 }));
  mal(KACHEL.taubeSchwarz, (q) => taube(q, { kopf: 0x2f333c, ruecken: 0x40444e, brust: 0x383c46, bauch: 0x474b55, schild: 0x444851, binde: 0x2a2c32, hand: 0x34373e, schwanz: 0x3c4048, endbinde: 0x26282d }));
  mal(KACHEL.kraehe, kraehe); mal(KACHEL.amsel, amsel); mal(KACHEL.spatz, spatz);
  mal(KACHEL.falter, falter);
  mal(KACHEL.maus, (q) => maus(q, 0)); mal(KACHEL.mausKrank, (q) => maus(q, 1));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = handy ? 2 : 8; t.generateMipmaps = true; return t;
}
