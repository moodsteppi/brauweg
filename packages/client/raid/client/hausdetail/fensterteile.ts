// Plastische Teile an den Fenstern: Fensterbänke, Klappläden, Rollladenkästen, Verdachungen, Blumenkästen, Geländer vor bodentiefen Fenstern.
// Lage aus raster.ts; Zufall aus denselben Samen wie im Shader (fenster.ts), damit Geometrie und Gemaltes zusammenpassen.
import type { Teil, TeilUmfeld } from './index.ts';
import { oeffnungen, aufWand, h21, type Oeffnung, type Wand } from './raster.ts';
import type { Bauer } from './bauer.ts';
import { ladenFarbe, EDELSTAHL, ANTHRAZIT, type Farbe } from './stil.ts';
import { balkonAn } from './anbauten.ts';

const fr = (x: number) => x - Math.floor(x);
const mal = (f: Farbe, k: number): Farbe => [f[0] * k, f[1] * k, f[2] * k];
const mix = (a: Farbe, b: Farbe, k: number): Farbe => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
type P3 = [number, number, number];
/** Putzfarben der Hausabschnitte, gleich wie PUTZ_P im Shader (stadt.ts) */
const PUTZ: Farbe[] = [[0.93, 0.89, 0.8], [0.94, 0.93, 0.9], [0.9, 0.66, 0.55], [0.94, 0.76, 0.56], [0.95, 0.88, 0.62], [0.88, 0.72, 0.45],
  [0.86, 0.66, 0.64], [0.74, 0.8, 0.68], [0.85, 0.76, 0.62], [0.8, 0.8, 0.78], [0.92, 0.84, 0.72], [0.7, 0.4, 0.32]];
const STEIN: Farbe = [0.62, 0.585, 0.52], BLECH: Farbe = [0.5, 0.51, 0.52], EISEN: Farbe = [0.05, 0.05, 0.052];

/** Zeichner für eine Wand: alles in (u, v, a), Umlaufsinn passend zur Laufrichtung von u */
class Zeichner {
  private rechts: boolean;
  constructor(private w: Wand, private b: Bauer) { this.rechts = w.ux * w.ny - w.uy * w.nx < 0; }
  private p(q: P3) { const { w } = this; return [w.x0 + w.ux * q[0] + w.nx * q[2], w.y0 + w.uy * q[0] + w.ny * q[2], w.z0 + q[1]]; }
  /** Viereck, von vorn (Blick auf die Wand, u nach rechts) gegen den Uhrzeigersinn */
  fl(a: P3, b: P3, c: P3, d: P3, f: Farbe, rau = 0.8, metall = 0) {
    // Zum Dreieck zusammengefallen (Giebelspitzen, Leistenenden): so drehen, dass die Normale nicht aus einer Nullkante kommt – sonst wird die Fläche schwarz
    const gleich = (p: P3, q: P3) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-4;
    if (gleich(a, b)) [a, b, c, d] = [c, d, a, b]; else if (gleich(a, d)) [a, b, c, d] = [b, c, d, a];
    // viereck() rechnet mit a, b, d; bei der anderen Laufrichtung mit d, c, a
    if (!this.rechts && (gleich(d, c) || gleich(d, a))) [a, b, c, d] = gleich(d, c) ? [b, c, d, a] : [c, d, a, b];
    const [x, y, z, t] = [this.p(a), this.p(b), this.p(c), this.p(d)];
    if (this.rechts) this.b.viereck(x, y, z, t, f, rau, metall); else this.b.viereck(t, z, y, x, f, rau, metall);
  }
  /** Leiste mit Querschnitt pkt = [Abstand vor der Wand, Höhe] von oben an der Wand bis unten an der Wand, mit Stirnseiten */
  profil(u0: number, u1: number, pkt: [number, number][], f: Farbe | Farbe[], rau = 0.8, metall = 0, stirn = true) {
    for (let i = 0; i + 1 < pkt.length; i++) {
      const [a, v] = pkt[i], [c, w] = pkt[i + 1], fa = Array.isArray(f[0]) ? (f as Farbe[])[i] : (f as Farbe);
      this.fl([u0, w, c], [u1, w, c], [u1, v, a], [u0, v, a], fa, rau, metall);
      if (!stirn || v - w < 1e-3 || a + c < 1e-3) continue;
      this.fl([u0, w, 0], [u0, w, c], [u0, v, a], [u0, v, 0], fa, rau, metall); this.fl([u1, w, c], [u1, w, 0], [u1, v, 0], [u1, v, a], fa, rau, metall);
    }
  }
  /** Quader ohne Rückseite; weg wie im Bauer */
  q(u0: number, u1: number, v0: number, v1: number, a0: number, a1: number, f: Farbe, rau = 0.8, metall = 0, weg = 'r') { this.b.quader(this.w, u0, u1, v0, v1, a0, a1, f, rau, metall, weg); }
}

/** Klappladen: Band am Fensterrand (u = angel), r = +1 nach rechts weg vom Fenster; auf = wie weit er von der Wand absteht (rad), haengt = Schieflage */
function laden(z: Zeichner, angel: number, r: number, v0: number, v1: number, B: number, f: Farbe, auf: number, haengt: number) {
  const c = Math.cos(auf), si = Math.sin(auf), H = v1 - v0;
  // (x längs des Ladens ab Angel, y hoch, t Dicke) → Wand; hängt er schief, dreht er um das obere Band
  const P = (x: number, y: number, t: number): P3 => { const yy = y - x * haengt + 0, a = 0.012 + x * si + t * c; return [angel + r * (x * c - t * si + (H - y) * haengt * 0.25), v0 + yy, a]; };
  const F = (x0: number, x1: number, y0: number, y1: number, t0: number, t1: number, g: Farbe) => { // Fläche mit Neigung t0 (unten) → t1 (oben)
    const a = P(x0, y0, t0), b = P(x1, y0, t0), d = P(x1, y1, t1), e = P(x0, y1, t1); if (r > 0) z.fl(a, b, d, e, g, 0.72); else z.fl(b, a, e, d, g, 0.72); };
  const S = (x: number, y0: number, y1: number, nach: number, g: Farbe, t0 = 0, t1 = 0.034) => { // Schmalseite senkrecht, nach = Blickrichtung längs x
    const a = P(x, y0, t0), b = P(x, y0, t1), d = P(x, y1, t1), e = P(x, y1, t0); if (r * nach > 0) z.fl(b, a, e, d, g, 0.75); else z.fl(a, b, d, e, g, 0.75); };
  const W = (x0: number, x1: number, y: number, nach: number, g: Farbe, t0 = 0, t1 = 0.034) => { // Schmalseite waagerecht
    const a = P(x0, y, t0), b = P(x1, y, t0), d = P(x1, y, t1), e = P(x0, y, t1); if ((r > 0) === (nach > 0)) z.fl(e, d, b, a, g, 0.75); else z.fl(a, b, d, e, g, 0.75); };
  const R = 0.055, T = 0.034, m = H * 0.46, dunkel = mal(f, 0.32), kante = mal(f, 0.86);
  // Rahmenhölzer
  F(0, R, 0, H, T, T, f); F(B - R, B, 0, H, T, T, f);
  for (const [y0, y1] of [[0, R * 1.3], [m, m + R * 1.1], [H - R, H]]) F(R, B - R, y0, y1, T, T, mal(f, 0.97));
  S(0, 0, H, -1, kante); S(B, 0, H, 1, kante); W(0, B, H, 1, mal(f, 1.06)); W(0, B, 0, -1, kante);
  if (auf > 0.12) F(B, 0, 0, H, 0, 0, dunkel); // Rückseite nur, wenn er weit absteht
  // Lamellen: schräge Bretter, dazwischen dunkel (eine Platte dahinter statt echter Lücken)
  for (const [y0, y1] of [[R * 1.3, m], [m + R * 1.1, H - R]]) {
    F(R, B - R, y0, y1, 0.008, 0.008, dunkel);
    const n = Math.max(3, Math.round((y1 - y0) / 0.082)), h = (y1 - y0) / n;
    for (let i = 0; i < n; i++) F(R, B - R, y0 + i * h, y0 + (i + 0.8) * h, 0.03, 0.011, mal(f, 0.9 + 0.12 * h21(i * 3 + y0 * 50, angel * 7)));
  }
  // Ladenbänder, mitgestrichen und angerostet
  const eisen = mix(mal(f, 0.42), EISEN, 0.35);
  for (const y of [H * 0.13, H * 0.84]) { F(-0.035, B * 0.62, y - 0.013, y + 0.013, T + 0.005, T + 0.005, eisen); W(-0.035, B * 0.62, y + 0.013, 1, eisen, T, T + 0.005); }
}

/** Gebogene Verdachung über einem Segmentbogenfenster (Stichbogen wie im Shader: 0,16 m) */
function bogenGesims(z: Zeichner, u: number, bh: number, v: number, bw: number, f: Farbe) {
  const bogen = (x: number) => v + 0.16 * Math.max(0, 1 - (x / (bh + 0.1)) ** 2) + 0.1, n = 8;
  const x = Array.from({ length: n + 1 }, (_, i) => -bw + (2 * bw * i) / n);
  for (let i = 0; i < n; i++) {
    const a = u + x[i], b = u + x[i + 1], p = bogen(x[i]), q = bogen(x[i + 1]);
    z.fl([a, p, 0.035], [b, q, 0.035], [b, q + 0.12, 0.05], [a, p + 0.12, 0.05], mal(f, 0.94));
    z.fl([a, p + 0.12, 0.05], [b, q + 0.12, 0.05], [b, q + 0.17, 0.11], [a, p + 0.17, 0.11], mal(f, 0.9));
    z.fl([a, p + 0.17, 0.11], [b, q + 0.17, 0.11], [b, q + 0.22, 0.11], [a, p + 0.22, 0.11], f);
    z.fl([a, p + 0.22, 0.11], [b, q + 0.22, 0.11], [b, q + 0.235, 0], [a, p + 0.235, 0], mal(f, 0.95));
    z.fl([a, p, 0], [b, q, 0], [b, q, 0.035], [a, p, 0.035], mal(f, 0.9));
  }
  for (const s of [-1, 1]) { const e = u + s * bw, p = bogen(bw); z.q(e - 0.012, e + 0.012, p, p + 0.22, 0, 0.1, mal(f, 0.95), 0.85); }
}

function verdachung(z: Zeichner, w: Wand, o: Oeffnung) {
  const s = o.s, bh = o.b / 2, barock = !w.foto && fr(s * 97.3) < 0.25;
  const gz = o.ft >= 0.55 && o.ft < 0.8, fasche = !w.ziegel && !w.foto && fr(s * 29.3) < 0.65 && fr(s * 17.1) < 0.55;
  if (!(gz || fasche) || o.stock < 1) return;
  const nur = fasche && !gz, y0 = o.v + o.h + 0.09 + (nur ? 0.15 : 0.03), bw = bh + (nur ? 0.3 : 0.22);
  const passt = (oben: number) => (w.giebel || w.traufH <= 2.5 || oben < w.traufH - 0.2) && aufWand(w, o.u - bw, oben) && aufWand(w, o.u + bw, oben);
  if (!passt(y0 + 0.24)) return;
  const haus = Math.abs(s - w.s) > 1e-6 ? PUTZ[Math.floor(fr(s * 37.3) * 12)] : w.farbe;
  const hell: Farbe = w.ziegel ? [0.86, 0.8, 0.68] : mix(mal(haus, 0.97), [0.95, 0.92, 0.86], 0.45);
  if (barock && gz) { bogenGesims(z, o.u, bh, o.v + o.h, bw, hell); return; }
  // Gesims: Kehle, Hängeplatte, Deckprofil mit Gefälle
  z.profil(o.u - bw, o.u + bw, [[0, y0 + 0.215], [0.13, y0 + 0.195], [0.13, y0 + 0.14], [0.115, y0 + 0.125], [0.05, y0 + 0.07], [0.04, y0], [0, y0]], [mal(hell, 0.95), hell, mal(hell, 0.8), mal(hell, 0.92), hell, mal(hell, 0.8)], 0.85);
  if (o.stock !== 1) return;
  if (gz) for (const r of [-1, 1]) { // Konsolen
    const m = o.u + r * (bw - 0.07); z.profil(m - 0.045, m + 0.045, [[0.1, y0 + 0.07], [0.09, y0 - 0.02], [0.035, y0 - 0.13], [0, y0 - 0.17]], hell, 0.85);
  }
  const giebel = gz || fr(s * 5.1) < 0.5, yg = y0 + 0.21, gh = 0.41;
  if (!giebel || !passt(yg + gh + 0.05)) return;
  const n = fr(s * 7.3) < 0.5 ? 10 : 2, rund = n > 2;
  const rand = Array.from({ length: n + 1 }, (_, i): [number, number] => { const k = (i / n) * 2 - 1, w1 = (k * Math.PI) / 2; return rund ? [bw * Math.sin(w1), gh * Math.cos(w1)] : [bw * k, gh * (1 - Math.abs(k))]; });
  for (let i = 0; i < n; i++) {
    const [x0, y1] = rand[i], [x1, y2] = rand[i + 1], k = 0.82, g = rund ? 0.8 : 0.72, A: P3 = [o.u + x0, yg + y1, 0.13], B: P3 = [o.u + x1, yg + y2, 0.13], C: P3 = [o.u + x1 * k, yg + y2 * g, 0.13], D: P3 = [o.u + x0 * k, yg + y1 * g, 0.13];
    const t = (q: P3, a: number): P3 => [q[0], q[1], a];
    z.fl(D, C, B, A, hell, 0.85); // Stirn des Giebelprofils
    z.fl(A, B, t(B, 0), t(A, 0), mal(hell, 0.95), 0.85); // oben
    z.fl(t(D, 0.03), t(C, 0.03), C, D, mal(hell, 0.8), 0.85); // Untersicht
    z.fl([D[0], yg, 0.03], [C[0], yg, 0.03], t(C, 0.03), t(D, 0.03), mal(hell, 0.9), 0.88); // Giebelfeld
  }
}

/** Geländer oder Glasbrüstung vor bodentiefen Fenstern (Edelstahl); Glas selbst zeichnet der Shader in der Öffnung */
function gelaender(z: Zeichner, o: Oeffnung, glas: boolean, f: Farbe, metall: number) {
  const l = o.u - o.b / 2 - 0.05, r = o.u + o.b / 2 + 0.05, v = o.v + 0.02, h = o.v + 0.95;
  z.q(l, r, h - 0.035, h, 0.03, 0.075, f, 0.35, metall, ''); z.q(l, r, v, v + 0.03, 0.035, 0.065, f, 0.35, metall, '');
  for (const u of [l, r]) { z.q(u - 0.02, u + 0.02, v, h - 0.035, 0.035, 0.07, f, 0.35, metall, 'rou'); for (const y of [v + 0.05, h - 0.12]) z.q(u - 0.03, u + 0.03, y, y + 0.06, 0, 0.035, mal(f, 0.8), 0.4, metall, 'r'); }
  if (glas) { for (const k of [0.33, 0.67]) for (const y of [v + 0.03, h - 0.075]) z.q(l + (r - l) * k - 0.025, l + (r - l) * k + 0.025, y, y + 0.04, 0.035, 0.066, f, 0.35, metall, 'r'); return; }
  const n = Math.round((r - l) / 0.115);
  for (let i = 1; i < n; i++) { const u = l + ((r - l) * i) / n; z.q(u - 0.006, u + 0.006, v + 0.03, h - 0.035, 0.044, 0.056, f, 0.35, metall, 'rou'); }
}

function blumenkasten(z: Zeichner, o: Oeffnung, zufall: number, tief: number) {
  const hb = o.b * (0.3 + 0.12 * zufall), u = o.u, v = o.v - 0.105, f: Farbe = zufall < 0.5 ? [0.3, 0.15, 0.09] : zufall < 0.8 ? [0.2, 0.2, 0.19] : [0.16, 0.2, 0.14];
  z.profil(u - hb, u + hb, [[0.02, v + 0.17], [tief, v + 0.17], [tief, v + 0.15], [tief - 0.012, v + 0.148], [tief - 0.03, v + 0.005]], [[0.09, 0.065, 0.045], f, mal(f, 0.7), f], 0.85);
  const n = Math.round(hb * 26);
  for (let i = 0; i < n; i++) { // vertrocknete Stängel und hängende Triebe: schmale Vierecke, je ein Knick
    const a = h21(i * 7 + 3, zufall * 90), b = h21(i * 5 + 1, zufall * 70 + 9), x = u - hb + 0.04 + (2 * hb - 0.08) * ((i + a * 0.8) / n), t = 0.04 + (tief - 0.07) * b, h = 0.1 + 0.2 * a, nei = (b - 0.5) * 0.24, br = 0.007 + 0.016 * b;
    const g: Farbe = a < 0.5 ? [0.27, 0.2, 0.1] : a < 0.85 ? [0.36, 0.28, 0.15] : [0.17, 0.17, 0.075], y = v + 0.16, m: P3 = [x + nei * 0.5, y + h * 0.7, t + 0.02];
    z.fl([x - 0.004, y, t], [x + 0.004, y, t], [m[0] + br, m[1], m[2]], [m[0] - br, m[1], m[2]], g, 0.95);
    const ab = b > 0.45 ? -h * 0.9 : h * 0.45; // manche Triebe hängen über den Rand
    if (ab < 0) z.fl([m[0] + nei - 0.003, m[1] + ab, tief + 0.02], [m[0] + nei + 0.003, m[1] + ab, tief + 0.02], [m[0] + br, m[1], m[2]], [m[0] - br, m[1], m[2]], mal(g, 0.9), 0.95);
    else z.fl([m[0] - br, m[1], m[2]], [m[0] + br, m[1], m[2]], [m[0] + nei + 0.002, m[1] + ab, t + 0.03], [m[0] + nei - 0.002, m[1] + ab, t + 0.03], g, 0.95);
  }
}

export const fensterTeil = (_u: TeilUmfeld): Teil | null => ({
  wand(w: Wand, b: Bauer) {
    const alle = oeffnungen(w); if (!alle.length) return;
    const z = new Zeichner(w, b), art = w.modern ? 2 : w.block ? 1 : 0;
    for (const o of alle) {
      if (o.art !== 'fenster') continue;
      const s = o.s, bh = o.b / 2, fa = o.spalte * 3 + o.stock * 41, fb = s * 255; // Samen je Fenster wie fid im Shader
      const h1 = h21(fa + 50.5, fb + 50.5), h2 = h21(fa + 57.5, fb + 57.5);
      // --- Fensterbank: Altbau Stein mit Tropfkante, sonst abgekantetes Blech
      const l = o.u - bh - 0.14, r = o.u + bh + 0.14, v = o.v;
      if (v < 0.3) { /* bodentief im Erdgeschoss: Schwelle statt Bank */ }
      else if (art === 0) z.profil(l, r, [[0, v - 0.113], [0.1, v - 0.13], [0.118, v - 0.143], [0.118, v - 0.182], [0.098, v - 0.186], [0.09, v - 0.202], [0, v - 0.202]], [mal(STEIN, 1.04), mal(STEIN, 1.06), STEIN, mal(STEIN, 0.5), mal(STEIN, 0.75), mal(STEIN, 0.6)], 0.86);
      else { // vor bodentiefen Fenstern endet die Öffnung im Shader schon 8 cm unter dem Rahmen (Geschossgrenze)
        const f = art === 2 ? ANTHRAZIT : BLECH, y = v + (w.modern && fr(s * 61.3) < 0.4 ? 0.04 : 0); z.profil(l - 0.005, r + 0.005, [[0, y - 0.112], [0.1, y - 0.13], [0.1, y - 0.168], [0.088, y - 0.168], [0, y - 0.16]], [f, mal(f, 0.95), mal(f, 0.6), mal(f, 0.4)], 0.68, 0.12); }
      // --- Klappläden: die meisten liegen an der Wand, einzelne stehen ab (oben) oder hängen schief
      if (o.laeden) {
        // schmaler, wenn die Fenster eng stehen (abstand wie im Shader), sonst überlappen die Läden der Nachbarn
        const f = ladenFarbe(s), alt = 0.9 + 0.15 * h1, LB = Math.min(bh, (2.5 + fr(s * 7.3) * 1.2) / 2 - bh - 0.115); let k = 0;
        for (const r1 of [-1, 1]) { const q = h21(fa + 63.5 + r1, fb + 11.5), frei = o.stock > 0; laden(z, o.u + r1 * (bh + 0.1), r1, v - 0.05, v + o.h + 0.05, LB, mal(f, alt), q < 0.12 && frei ? 0.1 + q * 2.2 : 0.012 + 0.012 * q, q > 0.93 ? 0.035 * r1 * (k++ ? -1 : 1) * r1 : 0); }
      }
      if (art === 0) verdachung(z, w, o);
      // --- Rollladenkasten als Vorbau mit Führungsschienen: ein Drittel der Nachkriegsblöcke, je Haus einheitlich
      if (art === 1 && h21(s * 255 + 5, 31) < 0.36) {
        const f: Farbe = h21(s * 255 + 9, 7) < 0.6 ? [0.72, 0.71, 0.68] : [0.4, 0.4, 0.39], y = v + o.h + 0.085;
        z.profil(l + 0.02, r - 0.02, [[0, y + 0.2], [0.075, y + 0.19], [0.1, y + 0.16], [0.1, y + 0.012], [0.085, y], [0, y]], [f, f, f, mal(f, 0.8), mal(f, 0.45)], 0.5, 0.15);
        for (const e of [-1, 1]) { const m = o.u + e * (bh + 0.105); z.q(m - 0.018, m + 0.018, v - 0.12, y, 0, 0.03, mal(f, 0.95), 0.5, 0.15, 'rou'); }
      }
      // --- bodentief: Geländer oder Glasbrüstung, wenn kein Kämpfer die Brüstung bildet (gleiche Auswahl wie im Shader) und kein Balkon davor hängt
      if (w.modern && fr(s * 61.3) < 0.4 && o.stock > 0 && fr(s * 27.7) >= 0.5 && !balkonAn(w, o)) gelaender(z, o, fr(s * 27.7) >= 0.75, fr(s * 83.3) < 0.6 ? EDELSTAHL : ANTHRAZIT, fr(s * 83.3) < 0.6 ? 0.7 : 0.2);
      else if (!w.modern && h2 < (o.stock ? 0.07 : 0.05) && o.b > 0.9 && !balkonAn(w, o)) blumenkasten(z, o, h1, o.stock ? 0.2 : 0.17);
    }
  },
});
