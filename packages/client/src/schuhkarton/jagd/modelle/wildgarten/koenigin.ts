/**
 * Das Wahrzeichen der Ameisen: die Statue einer menschlichen Königin, mitten auf dem Platz. Sie steht aufrecht, das Kinn gehoben, in der einen Hand das Zepter, die andere in
 * der Hüfte, und schaut hinauf durch das Harz zu dem, der oben steht. Eine erfundene Figur.
 *
 * Geformt wird mit `Plastik`: Häute über Ringen von Punkten, mit Farbe je Ecke, dazu die aufgeblasene Rückseite als Tusche. Das Gesicht ist gemalt (`maleGesicht`) und liegt
 * auf einem Kopf, der Nase, Lippen und Augenhöhlen wirklich hat. Die Krone leuchtet: Ihr Licht steckt im gebackenen Licht der Stadt, ihr Puls in `uKrone`.
 */
import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Vector3, type Material } from 'three';

import { STATUE, trittHoehe } from './ameisengrund';
import { LICHT_GLSL, SCHLUSS, type Ameisenuniformen } from './ameisenstoff';

type P3 = readonly [number, number, number];
type Farbe = string | ((i: number, j: number, p: Vector3) => Color);
const PAPIER = 0, STIFT = 4;
const farben = new Map<string, Color>(), hex = (f: string): Color => { let c = farben.get(f); if (!c) farben.set(f, (c = new Color(f))); return c; };
const klemme = (w: number, a = 0, b = 1): number => Math.max(a, Math.min(b, w)), sanft = (a: number, b: number, x: number): number => { const t = klemme((x - a) / (b - a)); return t * t * (3 - 2 * t); }, misch = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Weich durch Stützwerte: [Stelle, Wert], nach Stelle geordnet. */
const kurve = (punkte: readonly (readonly [number, number])[], x: number): number => {
  if (x <= punkte[0]![0]) return punkte[0]![1];
  for (let i = 1; i < punkte.length; i++) if (x <= punkte[i]![0]) {
    const [a, fa] = punkte[i - 1]!, [b, fb] = punkte[i]!, h = b - a, t = (x - a) / h, v = punkte[i - 2] ?? punkte[i - 1]!, n = punkte[i + 1] ?? punkte[i]!, ma = ((fb - v[1]) / (b - v[0] || 1)) * h, mb = ((n[1] - fa) / (n[0] - a || 1)) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * fa + (t3 - 2 * t2 + t) * ma + (-2 * t3 + 3 * t2) * fb + (t3 - t2) * mb;
  }
  return punkte[punkte.length - 1]![1];
};
const bahn = (p: readonly P3[], t: number): P3 => { const n = p.length - 1; return [0, 1, 2].map((e) => kurve(p.map((q, i) => [i / n, q[e]!] as const), t)) as unknown as P3; };

class Plastik {
  private readonly o: number[] = []; private readonly n: number[] = []; private readonly f: number[] = []; private readonly uv: number[] = []; private readonly m: number[] = []; private readonly l: number[] = []; private readonly index: number[] = [];
  private readonly lo: number[] = []; private readonly le: number[] = []; private readonly ls: number[] = []; private readonly lf: number[] = []; private readonly li: number[] = [];
  lage = new Matrix4();
  bei(m: Matrix4, bau: () => void): void { const war = this.lage; this.lage = war.clone().multiply(m); bau(); this.lage = war; }
  /** Haut über Ringe gleich vieler Punkte, rundum geschlossen; von unten nach oben und dort gegen den Uhrzeiger, von oben gesehen. `strich` 0: ohne Tusche. */
  haut(ringe: readonly (readonly P3[])[], farbe: Farbe, { licht = 0, strich = 1, muster = PAPIER, offen = false, tinte = '#24141f' }: { licht?: number; strich?: number; muster?: number; offen?: boolean; tinte?: string } = {}): void {
    const reihen = ringe.length, je = ringe[0]!.length, p = ringe.map((r) => r.map((q) => new Vector3(...q).applyMatrix4(this.lage))), ab = this.o.length / 3, u = new Vector3(), v = new Vector3(), norm = new Vector3(), lab = this.lo.length / 3;
    for (let i = 0; i < reihen; i++) for (let j = 0; j < je; j++) {
      const l = offen && j === 0 ? j : (j + je - 1) % je, r = offen && j === je - 1 ? j : (j + 1) % je;
      // An einem Pol fallen die Nachbarn zusammen; dann zählt der Ring daneben.
      u.subVectors(p[i]![r]!, p[i]![l]!); if (u.lengthSq() < 1e-9) { const q = i === 0 ? 1 : i - 1; u.subVectors(p[q]![r]!, p[q]![l]!); }
      v.subVectors(p[Math.min(reihen - 1, i + 1)]![j]!, p[Math.max(0, i - 1)]![j]!); if (i === 0 || i === reihen - 1) { const q = p[i === 0 ? 1 : i - 1]!; if (q[0]!.distanceToSquared(q[je >> 1]!) > 1e-9 && p[i]![0]!.distanceToSquared(p[i]![je >> 1]!) < 1e-9) { const mitte = p[i]![0]!; norm.subVectors(p[i]![0]!, new Vector3().addVectors(q[0]!, q[je >> 1]!).multiplyScalar(0.5)); if (norm.lengthSq() > 1e-10) { this.punkt(mitte, norm.normalize(), farbe, i, j, licht, muster, strich, tinte); continue; } } }
      norm.crossVectors(u, v).normalize(); if (norm.lengthSq() < 0.5) norm.set(0, 1, 0);
      this.punkt(p[i]![j]!, norm, farbe, i, j, licht, muster, strich, tinte);
    }
    for (let i = 0; i + 1 < reihen; i++) for (let j = 0; j < (offen ? je - 1 : je); j++) {
      const a = ab + i * je + j, b = ab + i * je + ((j + 1) % je), c = b + je, d = a + je; this.index.push(a, b, c, a, c, d);
      if (strich) { const q = lab - ab; this.li.push(a + q, c + q, b + q, a + q, d + q, c + q); }
    }
  }
  private punkt(p: Vector3, n: Vector3, farbe: Farbe, i: number, j: number, licht: number, muster: number, strich: number, tinte: string): void {
    const c = typeof farbe === 'string' ? hex(farbe) : farbe(i, j, p);
    this.o.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.f.push(c.r, c.g, c.b); this.uv.push(Math.atan2(p.x, p.z) * 2.2, p.y * 3.4); this.m.push(muster); this.l.push(licht, 0);
    if (strich) { const t = hex(tinte); this.lo.push(p.x, p.y, p.z); this.le.push(n.x, n.y, n.z); this.ls.push(0, strich); this.lf.push(t.r, t.g, t.b); }
  }
  /** Schlauch entlang einer Bahn; `form(t)`: halbe Breite und halbe Dicke, `quer`: wohin die Breite zeigt. */
  strang(punkte: readonly P3[], teile: number, ecken: number, form: (t: number) => readonly [number, number], quer: P3, farbe: Farbe, wahl: Parameters<Plastik['haut']>[2] = {}, rille: (t: number, w: number) => number = () => 1): void {
    const ringe: P3[][] = [], q = new Vector3(...quer), r = new Vector3(), a = new Vector3(), b = new Vector3();
    const mitte = (t: number): Vector3 => new Vector3(...bahn(punkte, t));
    ringe.push(Array.from({ length: ecken }, () => bahn(punkte, 0)));
    for (let i = 0; i <= teile; i++) {
      const t = i / teile, m = mitte(t), [breit, dick] = form(t); r.subVectors(mitte(Math.min(1, t + 0.02)), mitte(Math.max(0, t - 0.02))).normalize(); a.copy(q).addScaledVector(r, -q.dot(r)).normalize(); b.crossVectors(r, a);
      ringe.push(Array.from({ length: ecken }, (_, j): P3 => { const w = (j / ecken) * 2 * Math.PI, g = rille(t, w), c = Math.cos(w) * breit * g, s = Math.sin(w) * dick * g; return [m.x + a.x * c + b.x * s, m.y + a.y * c + b.y * s, m.z + a.z * c + b.z * s]; }));
    }
    ringe.push(Array.from({ length: ecken }, () => bahn(punkte, 1)));
    this.haut(ringe, farbe, wahl);
  }
  kugel(m: P3, r: P3, ecken: number, reihen: number, farbe: Farbe, wahl: Parameters<Plastik['haut']>[2] = {}): void {
    this.haut(Array.from({ length: reihen + 1 }, (_, i) => { const w = -Math.PI / 2 + (i / reihen) * Math.PI, c = Math.max(0, Math.cos(w)); return Array.from({ length: ecken }, (__, j): P3 => { const a = (j / ecken) * 2 * Math.PI; return [m[0] + Math.sin(a) * c * r[0], m[1] + Math.sin(w) * r[1], m[2] + Math.cos(a) * c * r[2]]; }); }), farbe, wahl);
  }
  /** Drehkörper: [Halbmesser, Höhe] von unten nach oben. Spitze Kanten entstehen aus doppelten Stufen. */
  dreh(profil: readonly (readonly [number, number])[], ecken: number, farbe: Farbe, wahl: Parameters<Plastik['haut']>[2] = {}): void { this.haut(profil.map(([r, y]) => Array.from({ length: ecken }, (_, j): P3 => { const a = (j / ecken) * 2 * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; })), farbe, wahl); }
  /** Eine ausgeschnittene Platte mit Dicke, vorn bei z = 0. Umriss gegen den Uhrzeiger. */
  platte(umriss: readonly (readonly [number, number])[], dick: number, farbe: Farbe, wahl: Parameters<Plastik['haut']>[2] = {}): void {
    const mx = umriss.reduce((s, p) => s + p[0], 0) / umriss.length, my = umriss.reduce((s, p) => s + p[1], 0) / umriss.length, ring = (g: number, z: number): P3[] => umriss.map(([x, y]) => [mx + (x - mx) * g, my + (y - my) * g, z]);
    this.haut([ring(0, -dick), ring(0.98, -dick), ring(1, -dick * 0.8), ring(1, -dick * 0.2), ring(0.92, 0), ring(0, 0)], farbe, wahl);
  }
  get dreiecke(): number { return this.index.length / 3; }
  netze(flaechen: Material, linien: Material): Mesh[] {
    const g = new BufferGeometry(), l = new BufferGeometry();
    for (const [n, w, k] of [['position', this.o, 3], ['normal', this.n, 3], ['color', this.f, 3], ['uv', this.uv, 2], ['aMuster', this.m, 1], ['aLicht', this.l, 2]] as const) g.setAttribute(n, new Float32BufferAttribute(w, k));
    for (const [n, w, k] of [['position', this.lo, 3], ['aEnde', this.le, 3], ['aSeite', this.ls, 2], ['color', this.lf, 3]] as const) l.setAttribute(n, new Float32BufferAttribute(w, k));
    g.setIndex(this.index); l.setIndex(this.li);
    const a = new Mesh(g, flaechen), b = new Mesh(l, linien); a.name = 'koenigin'; b.name = 'linien'; b.renderOrder = 1;
    return [a, b];
  }
}

// ---------------------------------------------------------------- Der Kopf

/** Halbe Höhe und halbe Breite. Alles am Kopf zählt von seiner Mitte aus. */
const KH = 0.205, KB = 0.148;
/** Umriss von vorn (Breite) und von der Seite (vorn, hinten), über die Höhe von −1 (Kinn) bis 1 (Scheitel). */
const BREIT = [[-1, 0], [-0.96, 0.2], [-0.85, 0.33], [-0.66, 0.54], [-0.42, 0.755], [-0.12, 0.93], [0.12, 0.985], [0.4, 0.97], [0.66, 0.83], [0.86, 0.56], [0.96, 0.3], [1, 0]] as const;
const VORN = [[-1, 0.42], [-0.96, 0.66], [-0.85, 0.77], [-0.66, 0.8], [-0.42, 0.845], [-0.12, 0.87], [0.2, 0.895], [0.5, 0.88], [0.74, 0.72], [0.9, 0.46], [1, 0]] as const;
const HINTEN = [[-1, -0.1], [-0.85, 0.0], [-0.6, 0.34], [-0.3, 0.72], [0, 0.95], [0.35, 1.04], [0.66, 0.9], [0.88, 0.56], [1, 0]] as const;
const huegel = (x: number, y: number, mx: number, my: number, bx: number, by: number): number => Math.exp(-(((x - mx) / bx) ** 2) - ((y - my) / by) ** 2);
/** Ein Punkt auf der Haut: Höhe −1 bis 1, Winkel von vorn (0) über ihre linke Seite. `dicker` ist der Abstand darüber, für Haar und Krone. */
function haupt(h: number, w: number, dicker = 0): P3 {
  const s = Math.sin(w), c = Math.cos(w), b = kurve(BREIT, h), tief = c > 0 ? kurve(VORN, h) : kurve(HINTEN, h);
  // Vorn etwas flacher als eine Ellipse: ein Gesicht, keine Kugel.
  const flach = c > 0 ? Math.pow(c, 0.82) : c, x = s * b;
  let z = flach * tief;
  if (c > 0) {
    const ax = Math.abs(x);
    z += 0.115 * huegel(x, h, 0, -0.17, 0.085, 0.085) + 0.075 * huegel(x, h, 0, -0.02, 0.07, 0.16) + 0.02 * huegel(ax, h, 0.085, -0.2, 0.06, 0.06);
    z -= 0.06 * huegel(ax, h, 0.36, 0.07, 0.2, 0.12);
    z += 0.035 * huegel(ax, h, 0.52, -0.2, 0.24, 0.2) + 0.03 * huegel(x, h, 0, -0.5, 0.2, 0.07) - 0.012 * huegel(x, h, 0, -0.62, 0.2, 0.05) + 0.045 * huegel(x, h, 0, -0.86, 0.22, 0.14);
  }
  const g = 1 + dicker;
  return [x * KB * g, h * KH * (h > 0 ? 1 + dicker * 0.72 : 1), z * KB * 1.08 * (c > 0 ? g : 1 + dicker * 1.15)];
}
/** Vom Haaransatz: Bis zu diesem Winkel ist auf dieser Höhe Gesicht. */
const gesichtsrand = (h: number): number => (h > 0.62 ? 0 : kurve([[-1, 1.3], [-0.5, 1.24], [0, 1.18], [0.3, 1.02], [0.48, 0.72], [0.57, 0.4], [0.62, 0]], h));

/** Das gemalte Gesicht. Gezeichnet wird in Kopfmaßen: x von −1 bis 1, y von −1 (Kinn) bis 1 (Scheitel). */
export function maleGesicht(c: CanvasRenderingContext2D, n: number): void {
  c.setTransform(n / 2, 0, 0, -n / 2, n / 2, n / 2);
  const haut = '#f0bf9c'; c.fillStyle = haut; c.fillRect(-1, -1, 2, 2);
  const hauch = (x: number, y: number, r: number, farbe: string, ry = r): void => { c.save(); c.translate(x, y); c.scale(1, ry / r); const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, farbe); g.addColorStop(1, farbe.slice(0, 7) + '00'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore(); };
  // Licht auf Stirn, Nase und Kinn, Wärme auf den Wangen, Schatten an Schläfen und Kiefer.
  hauch(0, 0.42, 0.6, '#ffdcbc99', 0.3); hauch(0.56, -0.24, 0.32, '#e8806688', 0.22); hauch(-0.56, -0.24, 0.32, '#e8806688', 0.22); hauch(0, -0.8, 0.22, '#ffdcbc66', 0.12);
  hauch(0.95, -0.1, 0.34, '#b8705a66', 0.9); hauch(-0.95, -0.1, 0.34, '#b8705a66', 0.9); hauch(0, -1.02, 0.7, '#b8705a77', 0.16);
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1);
    const schelm = s > 0 ? 0.022 : 0;
    // Lidschatten in Bronze, bis unter die Braue.
    hauch(0.4, 0.13, 0.27, '#a8573f77', 0.15); hauch(0.5, 0.1, 0.17, '#7a3a3466', 0.09);
    // Das Auge: Mandel, außen etwas höher als innen. Oben schneidet das Lid die Iris an, daher der schelmische Blick.
    const auge = new Path2D('M 0.185 0.005 C 0.24 0.105 0.36 0.15 0.46 0.125 C 0.54 0.105 0.59 0.07 0.625 0.05 C 0.57 -0.03 0.48 -0.07 0.38 -0.065 C 0.29 -0.06 0.23 -0.035 0.185 0.005 Z');
    c.fillStyle = '#fff8ee'; c.fill(auge);
    c.save(); c.clip(auge);
    hauch(0.4, 0.13, 0.24, '#8a5f5a88', 0.06);
    // Beide Augen schauen gleich weit: ein Hauch nach oben, zum Betrachter.
    const ix = 0.4 - s * 0.008, iy = 0.034;
    c.fillStyle = '#2a120e'; c.beginPath(); c.ellipse(ix, iy, 0.112, 0.114, 0, 0, 7); c.fill();
    const g = c.createRadialGradient(ix, iy - 0.045, 0.01, ix, iy, 0.1); g.addColorStop(0, '#a4602f'); g.addColorStop(0.55, '#5d2d1a'); g.addColorStop(1, '#30150f'); c.fillStyle = g; c.beginPath(); c.ellipse(ix, iy, 0.096, 0.098, 0, 0, 7); c.fill();
    c.fillStyle = '#120708'; c.beginPath(); c.ellipse(ix, iy + 0.004, 0.047, 0.05, 0, 0, 7); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(ix + s * 0.036, iy + 0.042, 0.026, 0.028, 0, 0, 7); c.fill(); c.globalAlpha = 0.75; c.beginPath(); c.ellipse(ix - s * 0.036, iy - 0.042, 0.013, 0.013, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    c.restore();
    // Oberer Lidstrich, zum Rand hin kräftiger und mit einem Schwung hinaus; drei Wimpern.
    c.fillStyle = '#1d0c12'; c.fill(new Path2D('M 0.175 -0.003 C 0.235 0.115 0.355 0.168 0.465 0.143 C 0.55 0.122 0.61 0.1 0.71 0.142 C 0.67 0.09 0.645 0.06 0.625 0.04 C 0.585 0.075 0.535 0.098 0.46 0.115 C 0.36 0.132 0.25 0.09 0.175 -0.003 Z'));
    c.strokeStyle = '#1d0c12'; c.lineWidth = 0.014; for (const [a, b, d, e] of [[0.5, 0.135, 0.56, 0.192], [0.56, 0.12, 0.635, 0.17], [0.43, 0.147, 0.465, 0.2]] as const) { c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo((a + d) / 2 + 0.018, (b + e) / 2 - 0.004, d, e); c.stroke(); }
    c.strokeStyle = '#6e3230'; c.lineWidth = 0.012; c.stroke(new Path2D('M 0.265 -0.045 C 0.36 -0.085 0.5 -0.075 0.612 0.03'));
    c.strokeStyle = '#8a4336'; c.lineWidth = 0.013; c.stroke(new Path2D('M 0.225 0.115 C 0.31 0.198 0.45 0.215 0.565 0.168'));
    // Braue: kräftig und gerade, innen eckig, außen spitz.
    c.save(); c.translate(0, schelm - 0.012); c.fillStyle = '#2a1518'; c.fill(new Path2D('M 0.135 0.262 C 0.15 0.31 0.16 0.335 0.175 0.345 C 0.31 0.362 0.45 0.385 0.55 0.385 C 0.64 0.372 0.7 0.325 0.745 0.262 C 0.67 0.305 0.6 0.32 0.53 0.318 C 0.4 0.312 0.26 0.28 0.135 0.262 Z'));
    c.strokeStyle = '#4d2a26'; c.lineWidth = 0.008; for (let i = 0; i < 7; i++) { const x = 0.18 + i * 0.06; c.beginPath(); c.moveTo(x, 0.29 + i * 0.006); c.lineTo(x + 0.055, 0.335 + i * 0.006); c.stroke(); }
    c.restore();
    // Nasenflügel und Nasenloch.
    c.strokeStyle = '#b4684f'; c.lineWidth = 0.016; c.stroke(new Path2D('M 0.125 -0.21 C 0.15 -0.245 0.135 -0.285 0.1 -0.285')); c.fillStyle = '#8f4537'; c.beginPath(); c.ellipse(0.06, -0.288, 0.032, 0.013, 0.3, 0, 7); c.fill();
    c.restore();
  }
  hauch(0.1, 0.08, 0.1, '#c67c6044', 0.3); hauch(0, -0.15, 0.06, '#fff0dcbb', 0.05); hauch(-0.015, 0.05, 0.035, '#fff0dc88', 0.2);
  // Der Mund lächelt geschlossen, links im Bild ein klein wenig höher.
  c.fillStyle = '#c4464a'; c.fill(new Path2D('M -0.3 -0.455 C -0.2 -0.452 -0.1 -0.408 -0.045 -0.408 C -0.02 -0.408 -0.01 -0.42 0 -0.42 C 0.01 -0.42 0.02 -0.408 0.045 -0.408 C 0.1 -0.408 0.19 -0.455 0.275 -0.47 C 0.19 -0.485 0.09 -0.5 0 -0.5 C -0.1 -0.5 -0.2 -0.483 -0.3 -0.455 Z'));
  c.fillStyle = '#dc6a62'; c.fill(new Path2D('M -0.28 -0.463 C -0.17 -0.49 -0.08 -0.502 0 -0.502 C 0.08 -0.502 0.17 -0.492 0.255 -0.474 C 0.17 -0.56 0.09 -0.595 0 -0.595 C -0.1 -0.595 -0.19 -0.553 -0.28 -0.463 Z'));
  hauch(-0.03, -0.548, 0.1, '#ffc4b0cc', 0.026);
  c.strokeStyle = '#6d1f2a'; c.lineWidth = 0.017; c.stroke(new Path2D('M -0.325 -0.437 C -0.2 -0.478 -0.09 -0.503 0 -0.5 C 0.09 -0.503 0.19 -0.488 0.295 -0.456'));
  c.lineWidth = 0.011; c.strokeStyle = '#c4705a'; c.stroke(new Path2D('M -0.365 -0.39 C -0.345 -0.42 -0.345 -0.45 -0.36 -0.478')); c.stroke(new Path2D('M 0.33 -0.415 C 0.315 -0.44 0.315 -0.465 0.325 -0.488'));
  hauch(0, -0.68, 0.16, '#b8705a66', 0.03);
}
function gesichtsbild(fein: boolean): CanvasTexture {
  const n = fein ? 1024 : 512, l = document.createElement('canvas'); l.width = l.height = n;
  // In der Prüfumgebung gibt es keine Zeichenfläche; das Modell steht trotzdem.
  const c = l.getContext('2d'); if (c && 'Path2D' in globalThis) maleGesicht(c, n);
  const t = new CanvasTexture(l); t.colorSpace = SRGBColorSpace; t.anisotropy = fein ? 8 : 4;
  return t;
}

// ---------------------------------------------------------------- Der Mantel

/** Der Mantel als Rechnung: Halbmesser auf dieser Höhe in diese Richtung (0 vorn). Danach klettern auch die Ameisen. */
const SAUM = [[0, 0.44], [0.05, 0.405], [0.25, 0.335], [0.55, 0.265], [0.85, 0.215], [1.0, 0.19], [1.13, 0.142], [1.2, 0.138], [1.32, 0.17], [1.42, 0.186], [1.52, 0.19], [1.58, 0.15], [1.63, 0.09]] as const;
const FLACH = [[0, 1], [0.6, 0.95], [1.0, 0.82], [1.18, 0.8], [1.4, 0.82], [1.52, 0.6], [1.63, 0.85]] as const;
const SCHULTER = [[0, 1], [1.0, 1], [1.32, 1.02], [1.48, 1.22], [1.55, 1.24], [1.63, 1]] as const;
function mantel(y: number, w: number): P3 {
  const falten = 0.075 * (1 - sanft(0.55, 1.12, y)) + 0.012, r = kurve(SAUM, y) * (1 + falten * Math.cos(w * 11 + Math.sin(y * 3) * 0.8) + falten * 0.5 * Math.cos(w * 7 + 1 - y * 1.5));
  // Hinten wird aus dem Saum die Schleppe.
  const hinten = Math.max(0, -Math.cos(w)) ** 2 * (1 - sanft(0, 0.8, y)) * 0.1;
  return [Math.sin(w) * r * kurve(SCHULTER, y) + 0.022 * Math.sin(y * 3.1), y, Math.cos(w) * r * kurve(FLACH, y) + (Math.abs(y - 1.36) < 0.2 ? 0.03 * (1 - Math.abs(y - 1.36) / 0.2) * Math.max(0, Math.cos(w)) : 0) - hinten];
}
/** Unter der Taille klafft der Mantel vorn auf und zeigt das Kleid. */
const klafft = (y: number): number => 0.62 * (1 - sanft(0.1, 1.04, y));

export const SOCKELHOEHE = 0.5;
const KOPF: P3 = [0, 1.885, 0.022], KIPPT = -0.4;
/** So viel größer als in ihren eigenen Maßen steht sie da: Man soll sie von oben auf den ersten Blick sehen. */
export const GROSS = 1.2;

export interface Koenigin {
  gruppe: Group;
  /** Wo eine Ameise beim Klettern ist: `t` 0 bis 1 hinauf, um die Krone und wieder hinunter; schreibt Ort, Richtung und „oben“ (neun Zahlen, örtlich in der Stadt). */
  klettere(t: number, nr: number, aus: number[]): void;
  entsorgen(): void;
}
export function baueKoenigin(u: Ameisenuniformen, stoffe: { flaechen: Material; linien: Material }, fein: boolean): Koenigin {
  const k = new Plastik(), viel = fein ? 1 : 0.58, e = (n: number): number => Math.max(5, Math.round(n * viel)), t1 = new Color();
  const LEDER = '#5c2f42', LEDER_HELL = '#8e4a58', GOLD = '#ffc54a', GOLD_TIEF = '#d8902a', WOLLE = '#fff0d2', WOLLE_TIEF = '#e3c79c', HAUT = '#f0bf9c', HAAR = '#35202a', HAAR_HELL = '#5c3138', KUPFER = '#d8642c';

  // Der Sockel: drei runde Stufen aus hellem Harzstein mit goldenen Bändern.
  k.bei(new Matrix4().makeTranslation(0, -SOCKELHOEHE, 0), () => {
    k.dreh([[0.6, -0.03], [0.6, 0.1], [0.585, 0.115], [0.5, 0.118]], e(36), '#e9d3ae', { muster: STIFT }); k.dreh([[0.5, 0.11], [0.5, 0.25], [0.485, 0.265], [0.4, 0.268]], e(36), '#dcbf98', { muster: STIFT });
    k.dreh([[0.41, 0.26], [0.375, 0.3], [0.375, 0.42], [0.42, 0.455], [0.42, 0.49], [0.405, 0.5], [0, 0.5]], e(36), '#f0dcb8', { muster: STIFT });
    k.dreh([[0.505, 0.165], [0.512, 0.18], [0.512, 0.2], [0.505, 0.215]], e(36), GOLD, { licht: 0.28, strich: 0.6 }); k.dreh([[0.38, 0.345], [0.388, 0.355], [0.388, 0.37], [0.38, 0.38]], e(36), GOLD, { licht: 0.28, strich: 0.6 });
  });

  // Mantel und Kleid. An der Kante, wo er aufklafft, läuft eine goldene Borte.
  const hoehen = [0, 0.03, 0.055, 0.12, 0.22, 0.34, 0.48, 0.62, 0.76, 0.9, 1.0, 1.08, 1.13, 1.17, 1.22, 1.29, 1.36, 1.42, 1.48, 1.53, 1.57, 1.6, 1.63], rund = e(64);
  const ring = (y: number, d = 0): P3[] => Array.from({ length: rund }, (_, j) => { const w = (j / rund) * 2 * Math.PI, [x, h, z] = mantel(y, w), auf = klafft(y), q = Math.abs(w > Math.PI ? w - 2 * Math.PI : w), g = q < auf ? 0.93 : q < auf + 0.12 ? 1.03 : 1; return [x * (g + d), h, z * (g + d)]; });
  k.haut(hoehen.map((y) => ring(y)), (i, j) => {
    const y = hoehen[i]!, w = (j / rund) * 2 * Math.PI, q = Math.abs(w > Math.PI ? w - 2 * Math.PI : w), auf = klafft(y);
    if (y < 1.0 && q < auf) return t1.set(y < 0.04 ? GOLD : '#fbe6c2').lerp(hex('#e2a878'), 0.55 * (0.5 - 0.5 * Math.cos(w * 11 + Math.sin(y * 3) * 0.8)));
    if (y < 1.04 && q < auf + 0.13) return t1.set(GOLD);
    if (y < 0.045) return t1.set(GOLD);
    return t1.set(LEDER).lerp(hex(LEDER_HELL), 0.5 + 0.5 * Math.cos(w * 11 + Math.sin(y * 3) * 0.8));
  }, { muster: STIFT, strich: 1.3 });
  // Die Schleppe: über den Rand des Sockels und die Stufen hinunter, nach hinten und zur Seite.
  const schleppe: P3[] = [[0.02, 1.02, -0.13], [0.04, 0.6, -0.27], [0.08, 0.22, -0.4], [0.14, 0.015, -0.47], [0.2, -0.1, -0.53], [0.28, -0.24, -0.56], [0.36, -0.39, -0.62], [0.44, -0.47, -0.74], [0.5, -0.485, -0.86]];
  k.strang(schleppe, fein ? 22 : 14, e(26), (t) => [0.1 + 0.3 * sanft(0, 0.75, t), 0.03 + 0.025 * t], [1, 0, 0.35], (i, j) => (i > (fein ? 20 : 12) ? t1.set(GOLD) : t1.set(LEDER).lerp(hex(LEDER_HELL), 0.5 + 0.5 * Math.cos(j * 1.5))), { muster: STIFT, strich: 1.3 }, (t, w) => 1 + 0.14 * t * Math.cos(w * 9));
  // Gürtel, Knopfleiste, Knöpfe.
  k.haut([1.13, 1.14, 1.185, 1.195].map((y, i) => ring(y, i === 0 || i === 3 ? 0.02 : 0.07)), GOLD_TIEF, { licht: 0.12 });
  k.bei(new Matrix4().makeTranslation(0.02, 1.162, mantel(1.16, 0)[2] + 0.035), () => k.platte([[-0.042, -0.032], [0.042, -0.032], [0.055, 0], [0.042, 0.032], [-0.042, 0.032], [-0.055, 0]], 0.03, GOLD, { licht: 0.3 }));
  for (const y of [1.05, 1.27, 1.35, 1.43]) { const [x, , z] = mantel(y, 0); k.kugel([x, y, z + 0.012], [0.021, 0.021, 0.014], e(10), 5, GOLD, { licht: 0.35, strich: 0.8 }); }
  for (const y of [0.32, 0.46, 0.6, 0.74]) for (const s of [-1, 1]) { const [x, , z] = mantel(y, s * (klafft(y) + 0.24)); k.kugel([x * 1.02, y, z * 1.02], [0.019, 0.019, 0.015], e(8), 4, GOLD, { licht: 0.35, strich: 0.8 }); }

  // Der Strickkragen: dick, hochgeschlossen, mit Zöpfen.
  const masche = (j: number, i: number): Color => t1.set(WOLLE).lerp(hex(WOLLE_TIEF), (j + (i >> 1)) % 3 === 0 ? 0.75 : 0.08), kr = e(54);
  const kragen = (reihen: readonly (readonly [number, number])[], cz: number, rx: number, rz: number): void => k.haut(reihen.map(([d, y], i) => Array.from({ length: kr }, (_, j): P3 => { const w = (j / kr) * 2 * Math.PI, zopf = 1 + 0.045 * Math.cos(w * (kr / 3) + (i % 2) * Math.PI); return [Math.sin(w) * (rx + d) * zopf, y - 0.035 * Math.max(0, Math.cos(w)) * (y < 1.66 ? 1 : 0.4), cz + Math.cos(w) * (rz + d) * zopf]; })), (i, j) => masche(j, i), { strich: 1.1 });
  kragen([[0.0, 1.5], [0.075, 1.51], [0.105, 1.545], [0.1, 1.585], [0.06, 1.61], [0.02, 1.615]], 0.012, 0.115, 0.075);
  kragen([[0.0, 1.585], [0.055, 1.59], [0.075, 1.625], [0.068, 1.665], [0.04, 1.69], [0.0, 1.685], [-0.02, 1.64]], 0.016, 0.085, 0.07);

  // Arme. Rechts (im Bild links) am Zepter, links in die Hüfte gestützt.
  const aermel = (p: readonly P3[], quer: P3): void => k.strang(p, fein ? 14 : 9, e(16), (t) => { const d = misch(0.082, 0.055, t) + 0.012 * Math.sin(t * Math.PI); return [d, d]; }, quer, (i, j) => t1.set(LEDER).lerp(hex(LEDER_HELL), 0.4 + 0.4 * Math.cos(j * 0.8 + i)), { muster: STIFT, strich: 1.2 }, (t, w) => 1 + 0.045 * Math.sin(t * 34) * (t > 0.3 && t < 0.75 ? 1 : 0.35) * (0.6 + 0.4 * Math.cos(w)));
  const stulpe = (a: P3, b: P3): void => k.strang([a, b], 5, e(18), (t) => { const d = 0.062 + 0.012 * Math.sin(t * Math.PI); return [d, d]; }, [0, 0.3, 1], (i, j) => masche(j, i), { strich: 1 }, (_, w) => 1 + 0.05 * Math.cos(w * 6));
  const ZX = -0.47, ZZ = 0.27, GRIFF = 1.24;
  aermel([[-0.18, 1.5, 0], [-0.3, 1.38, -0.03], [-0.4, 1.2, 0], [-0.44, 1.17, 0.12], [-0.46, 1.215, 0.2]], [0, 0, 1]);
  stulpe([-0.45, 1.185, 0.15], [-0.465, 1.225, 0.225]);
  aermel([[0.18, 1.5, 0], [0.32, 1.4, -0.05], [0.44, 1.23, -0.08], [0.38, 1.13, 0.0], [0.27, 1.085, 0.07]], [0, 0, 1]);
  stulpe([0.33, 1.105, 0.03], [0.255, 1.08, 0.085]);
  // Hände: vier Finger und ein Daumen. Um das Zepter geschlossen, auf der Hüfte flach.
  k.kugel([ZX + 0.012, GRIFF, ZZ - 0.03], [0.036, 0.048, 0.034], e(10), 6, HAUT);
  for (let i = 0; i < 4; i++) { const y = GRIFF + 0.036 - i * 0.025; k.strang([[ZX + 0.036, y, ZZ - 0.02], [ZX + 0.034, y, ZZ + 0.024], [ZX - 0.004, y - 0.002, ZZ + 0.038], [ZX - 0.034, y - 0.004, ZZ + 0.014]], 6, e(7), (t) => [0.0145 * (1 - 0.25 * t), 0.0145 * (1 - 0.25 * t)], [0, 1, 0], HAUT, { strich: 0.7 }); }
  k.strang([[ZX - 0.02, GRIFF + 0.02, ZZ - 0.035], [ZX - 0.036, GRIFF + 0.045, ZZ - 0.005], [ZX - 0.02, GRIFF + 0.06, ZZ + 0.026]], 5, e(7), (t) => [0.0165 * (1 - 0.2 * t), 0.0165 * (1 - 0.2 * t)], [0, 1, 0], HAUT, { strich: 0.7 });
  k.kugel([0.205, 1.075, 0.115], [0.045, 0.034, 0.024], e(10), 6, HAUT);
  for (let i = 0; i < 4; i++) k.strang([[0.185, 1.092 - i * 0.021, 0.125], [0.145, 1.088 - i * 0.024, 0.152], [0.1, 1.078 - i * 0.026, 0.168 - i * 0.002]], 5, e(7), (t) => [0.0135 * (1 - 0.3 * t), 0.0125 * (1 - 0.3 * t)], [0, 1, 0], HAUT, { strich: 0.7 });
  // Das Zepter: ein Stab mit goldenen Ringen, oben zwei Ameisenfühler um einen leuchtenden Harztropfen.
  k.strang([[ZX, 0.0, ZZ], [ZX, 1, ZZ], [ZX, 1.86, ZZ]], 4, e(9), () => [0.0145, 0.0145], [1, 0, 0], '#8a4a2c');
  for (const y of [0.03, 0.95, 1.12, 1.4, 1.8]) k.bei(new Matrix4().makeTranslation(ZX, y, ZZ), () => k.dreh([[0.012, -0.018], [0.026, -0.012], [0.026, 0.012], [0.012, 0.018]], e(12), GOLD, { licht: 0.3, strich: 0.8 }));
  k.bei(new Matrix4().makeTranslation(ZX, 1.86, ZZ), () => {
    k.dreh([[0.014, 0], [0.05, 0.03], [0.042, 0.055], [0.02, 0.05]], e(14), GOLD, { licht: 0.4 });
    k.dreh([[0.02, 0.05], [0.05, 0.085], [0.052, 0.12], [0.03, 0.17], [0, 0.215]], e(12), '#7ff3e0', { licht: 0.75, tinte: '#1c5a58' });
    for (const s of [-1, 1]) k.strang([[s * 0.03, 0.04, 0], [s * 0.1, 0.08, 0], [s * 0.115, 0.18, 0], [s * 0.06, 0.26, 0], [s * 0.075, 0.3, 0]], 10, e(7), (t) => [0.013 * (1 - 0.6 * t), 0.013 * (1 - 0.6 * t)], [0, 0, 1], GOLD, { licht: 0.4, strich: 0.8 });
  });

  // Hals. Der Kopf hat ein eigenes Netz mit dem gemalten Gesicht; Haar und Krone gehen mit seiner Neigung mit.
  k.strang([[0, 1.55, 0], [0, 1.66, 0.012], [0, 1.77, 0.03]], 4, e(14), () => [0.06, 0.058], [1, 0, 0], HAUT, { strich: 0.8 });
  const kopflage = new Matrix4().makeRotationX(KIPPT).setPosition(...KOPF), haarfarbe = (t: number, streif: number): Color => t1.set(HAAR).lerp(hex(HAAR_HELL), 0.6 * streif).lerp(hex(KUPFER), sanft(0.42, 0.98, t) * (0.72 + 0.28 * streif));
  k.bei(kopflage, () => {
    // Die Kappe aus Haar: Wo das Gesicht ist, taucht sie unter die Haut. Der Scheitel sitzt etwas neben der Mitte, von dort fallen die Strähnen.
    const reihen = fein ? 26 : 18, je = e(60);
    k.haut(Array.from({ length: reihen + 1 }, (_, i) => { const h = misch(-0.62, 1, i / reihen); return Array.from({ length: je }, (__, j) => { const w = (j / je) * 2 * Math.PI, q = Math.abs(w > Math.PI ? w - 2 * Math.PI : w), da = sanft(-0.04, 0.16, q - gesichtsrand(h)), str = 0.012 * Math.cos(w * 15 + h * 3); return haupt(h, w, misch(-0.09, 0.115 + str, da)); }); }), (i, j) => haarfarbe(0, 0.5 + 0.5 * Math.cos((j / je) * 2 * Math.PI * 15 + (i / reihen) * 5)), { strich: 1.2 });
  });
  const lage = (p: P3): P3 => { const v = new Vector3(...p).applyMatrix4(kopflage); return [v.x, v.y, v.z]; };
  // Langes, glattes Haar über beide Schultern bis zur Brust, je Seite vier Strähnen; hinten eine breite Bahn.
  const straehne = (p: readonly P3[], breit: number, dick: number, quer: P3, nr: number, kupfer = 1): void => k.strang(p, fein ? 20 : 12, e(16), (t) => { const g = (0.55 + 0.45 * sanft(0, 0.2, t)) * (1 - 0.86 * sanft(0.72, 1, t)); return [breit * g, dick * g]; }, quer, (i, j) => haarfarbe((i / (fein ? 21 : 13)) * kupfer, 0.5 + 0.5 * Math.cos(j * 2.4 + nr)), { strich: 1.1 }, (_, w) => 1 + 0.07 * Math.cos(w * 6 + nr));
  for (const s of [-1, 1]) {
    straehne([lage([s * 0.02, 0.166, 0.125]), lage([s * 0.088, 0.118, 0.142]), lage([s * 0.137, 0.04, 0.112]), lage([s * 0.149, -0.06, 0.09]), lage([s * 0.15, -0.17, 0.075]), [s * 0.162, 1.6, 0.13], [s * 0.15, 1.48, 0.2]], 0.034, 0.022, [s, 0, -0.6], 0.4, 0.42);
    straehne([lage([s * 0.085, 0.15, 0.075]), lage([s * 0.158, 0.04, 0.062]), lage([s * 0.165, -0.12, 0.05]), [s * 0.185, 1.62, 0.115], [s * 0.165, 1.49, 0.185], [s * 0.135, 1.36, 0.205], [s * 0.115, 1.22, 0.2], [s * 0.13, 1.13, 0.2]], 0.052, 0.034, [s, 0, 0.35], 1);
    straehne([lage([s * 0.13, 0.13, 0.02]), lage([s * 0.185, 0, 0.015]), lage([s * 0.19, -0.14, 0.0]), [s * 0.23, 1.61, 0.075], [s * 0.225, 1.48, 0.145], [s * 0.2, 1.34, 0.175], [s * 0.185, 1.2, 0.17], [s * 0.21, 1.1, 0.18]], 0.055, 0.036, [s, 0, 0.5], 2.4);
    straehne([lage([s * 0.12, 0.1, -0.06]), lage([s * 0.185, -0.05, -0.05]), [s * 0.215, 1.7, -0.02], [s * 0.262, 1.58, 0.02], [s * 0.272, 1.45, 0.075], [s * 0.255, 1.3, 0.1], [s * 0.265, 1.2, 0.1]], 0.055, 0.04, [s * 0.4, 0, 1], 3.7);
  }
  straehne([lage([0, 0.12, -0.13]), lage([0, -0.06, -0.175]), [0, 1.62, -0.17], [0, 1.45, -0.185], [0, 1.25, -0.19], [0, 1.05, -0.2]], 0.19, 0.055, [1, 0, 0], 5);

  // Die Krone.
  k.bei(kopflage, () => {
    const je = e(44), band = (h: number, d: number): P3[] => Array.from({ length: je }, (_, j) => haupt(h + 0.05 * Math.cos((j / je) * 2 * Math.PI), (j / je) * 2 * Math.PI, d)), gold = { licht: 0.62, tinte: '#7a3a10', strich: 1 };
    k.haut([band(0.46, 0.125), band(0.46, 0.165), band(0.49, 0.185), band(0.68, 0.21), band(0.71, 0.19), band(0.71, 0.13)], GOLD, gold);
    for (const h of [0.51, 0.66]) k.haut([band(h - 0.02, 0.17), band(h - 0.012, 0.212), band(h + 0.012, 0.212), band(h + 0.02, 0.17)], '#fff0a8', { ...gold, strich: 0 });
    // Vorn die fünfeckige Platte mit zwei kurzen Spitzen.
    const [, y0, z0] = haupt(0.66, 0, 0.2);
    k.bei(new Matrix4().makeRotationX(-0.24).setPosition(0, y0 - 0.05, z0 + 0.03), () => {
      k.platte([[-0.05, 0.012], [0, -0.028], [0.05, 0.012], [0.062, 0.098], [-0.062, 0.098]], 0.026, GOLD, gold);
      for (const s of [-1, 1]) k.platte([[s * 0.034 - 0.022, 0.09], [s * 0.034 + 0.022, 0.09], [s * 0.044, 0.165]], 0.022, '#ffdf7a', gold);
      k.bei(new Matrix4().makeTranslation(0, 0.045, 0.004), () => k.platte([[-0.022, 0], [0, -0.03], [0.022, 0], [0, 0.03]], 0.012, '#ff7a4a', { licht: 0.75, tinte: '#7a2010', strich: 0.7 }));
    });
    // Links und rechts die großen Hörner: hinaus, dann im Schwung nach oben und mit der Spitze wieder etwas zueinander.
    for (const s of [-1, 1]) {
      k.strang([[s * 0.14, 0.1, 0.03], [s * 0.235, 0.105, 0.045], [s * 0.335, 0.165, 0.045], [s * 0.375, 0.29, 0.03], [s * 0.345, 0.42, 0.01], [s * 0.29, 0.52, 0]], fein ? 22 : 13, e(14), (t) => { const d = 0.056 * (1 - t) ** 0.8 + 0.004; return [d, d]; }, [0, 0, 1], (i) => t1.set(GOLD).lerp(hex(i % 3 === 0 ? GOLD_TIEF : '#ffe28a'), i % 3 === 0 ? 0.6 : 0.35), gold, (t) => 1 + 0.07 * Math.cos(t * 44));
      k.kugel([s * 0.15, 0.1, 0.03], [0.05, 0.058, 0.058], e(12), 7, '#ffdf7a', gold);
    }
  });

  // ------------------------------------------------------------ Zusammensetzen
  const gruppe = new Group(); gruppe.name = 'statue';
  gruppe.position.set(STATUE.x, trittHoehe(STATUE.x, STATUE.z) + SOCKELHOEHE * GROSS, STATUE.z); gruppe.scale.setScalar(GROSS);
  const leib = k.netze(stoffe.flaechen, stoffe.linien);

  // Der Kopf mit dem gemalten Gesicht.
  const kopf = new BufferGeometry(), kr1 = fein ? 40 : 28, kj = fein ? 48 : 32, po: number[] = [], pn: number[] = [], pu: number[] = [], pi: number[] = [];
  const am = (h: number, w: number): Vector3 => new Vector3(...haupt(klemme(h, -1, 1), w));
  for (let i = 0; i <= kr1; i++) for (let j = 0; j <= kj; j++) {
    const h = -Math.cos((i / kr1) * Math.PI), w = (j / kj) * 2 * Math.PI, p = am(h, w), a = am(h, w + 0.03).sub(am(h, w - 0.03)), b = am(h + 0.012, w).sub(am(h - 0.012, w)), n = a.cross(b);
    if (n.lengthSq() < 1e-14) n.set(0, h, 0.001); n.normalize();
    p.applyMatrix4(kopflage); n.transformDirection(kopflage); po.push(p.x, p.y, p.z); pn.push(n.x, n.y, n.z);
    const roh = haupt(h, w), vorn = Math.cos(w) > -0.05; pu.push(vorn ? 0.5 + roh[0] / KB / 2 : 0.02, vorn ? 0.5 + roh[1] / KH / 2 : 0.5);
    if (i < kr1 && j < kj) { const q = i * (kj + 1) + j; pi.push(q, q + 1, q + kj + 2, q, q + kj + 2, q + kj + 1); }
  }
  kopf.setAttribute('position', new Float32BufferAttribute(po, 3)); kopf.setAttribute('normal', new Float32BufferAttribute(pn, 3)); kopf.setAttribute('uv', new Float32BufferAttribute(pu, 2)); kopf.setIndex(pi);
  const bild = gesichtsbild(fein), sockel = gruppe.position;
  const antlitz = new Mesh(kopf, new ShaderMaterial({
    uniforms: { ...u, uBild: { value: bild }, uWo: { value: sockel } }, side: DoubleSide,
    vertexShader: /* glsl */ `uniform vec3 uWo; varying vec3 vOrt, vNorm; varying vec2 vUv; void main() { vOrt = position * ${GROSS.toFixed(3)} + uWo; vNorm = normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `${LICHT_GLSL}
      uniform sampler2D uBild; varying vec3 vOrt, vNorm; varying vec2 vUv;
      void main() {
        vec3 n = normalize(vNorm), farbe = texture2D(uBild, vUv).rgb;
        // Ein Gesicht verträgt keine harten Stufen: weiches Licht von oben links, golden von der Krone, dazu ein warmer Widerschein von unten.
        float hell = 0.80 + 0.17 * dot(n, normalize(vec3(-0.35, 0.65, 0.75))) + 0.05 * uKrone * max(0.0, n.y), rand = 1.0 - max(0.0, dot(n, normalize(uAuge - vOrt)));
        vec3 aus = farbe * hell * vec3(1.0, 0.965, 0.92) + farbe * vec3(0.14, 0.07, 0.02) * uKrone * max(0.0, n.y + 0.2) + vec3(0.9, 0.5, 0.25) * pow(rand, 3.0) * 0.16;
        gl_FragColor = vec4(aus, 1.0);${SCHLUSS}
      }`,
  }));
  antlitz.name = 'antlitz';

  // Der Schein der Krone: ein Hof, der immer zur Kamera schaut, mit sachten Strahlen.
  const krone = new Vector3(0, 0.27, 0.0).applyMatrix4(kopflage);
  const schein = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { ...u, uMitte: { value: krone } }, transparent: true, depthWrite: false, depthTest: true, blending: 2,
    vertexShader: /* glsl */ `uniform vec3 uMitte; varying vec2 vF; void main() { vF = position.xy; vec4 o = modelViewMatrix * vec4(uMitte, 1.0); o.xy += position.xy * 1.15; o.xyz *= 1.0 - 0.1 / max(1.0, -o.z); gl_Position = projectionMatrix * o; }`,
    fragmentShader: /* glsl */ `uniform float uKrone, uZeit; varying vec2 vF;
      void main() { float r = length(vF), w = atan(vF.y, vF.x), strahl = 0.75 + 0.25 * sin(w * 9.0 + uZeit * 0.35) * sin(w * 5.0 - uZeit * 0.22); float k = pow(max(0.0, 1.0 - r), 2.4) * strahl * 0.32 * (0.35 + 0.65 * uKrone); gl_FragColor = vec4(vec3(1.0, 0.74, 0.3) * k, 1.0); }`,
  }));
  schein.name = 'kronenschein'; schein.renderOrder = 1;
  gruppe.add(...leib, antlitz, schein);

  // Der Weg der Kletterinnen: im Bogen den Mantel hinauf, hinten über das Haar, zweimal um den Reif, und zurück.
  const versetzt = new Vector3(), n = new Vector3(), v = new Vector3();
  const stelle = (t: number, nr: number, p: Vector3): void => {
    const hoch = t < 0.3 ? t / 0.3 : t > 0.7 ? (1 - t) / 0.3 : 1, seite = nr % 2 ? 1 : -1;
    if (hoch < 0.72) { const f = hoch / 0.72, y = misch(0.0, 1.5, f), w = seite * (0.9 + (nr % 5) * 0.12 + 1.75 * f), [x, h, z] = mantel(y, w); p.set(x * 1.015, h, z * 1.015); }
    else if (hoch < 1) { const f = (hoch - 0.72) / 0.28, a = mantel(1.5, seite * (2.65 + (nr % 5) * 0.12)), b = haupt(0.74, seite * 2.6, 0.17), q = lage(b); p.set(misch(a[0], q[0], f) * (1 + 0.5 * Math.sin(f * Math.PI)), misch(a[1], q[1], f), misch(a[2], q[2], f) - 0.16 * Math.sin(f * Math.PI)); }
    else { const w = seite * (2.6 + ((t - 0.3) / 0.4) * 4 * Math.PI); p.set(...lage(haupt(0.74, w, 0.17))); }
  };
  return {
    gruppe,
    klettere(t, nr, aus) {
      stelle(klemme(t, 0, 1), nr, versetzt); const x = versetzt.x, y = versetzt.y, z = versetzt.z; stelle(klemme(t + 0.004, 0, 1), nr, v); v.set(v.x - x, v.y - y, v.z - z); if (v.lengthSq() < 1e-10) v.set(0, 1, 0);
      n.set(x, y > 1.6 ? 0.03 : 0.02, z - 0.01).normalize();
      aus[0] = x * GROSS + sockel.x; aus[1] = y * GROSS + sockel.y; aus[2] = z * GROSS + sockel.z; aus[3] = v.x; aus[4] = v.y; aus[5] = v.z; aus[6] = n.x; aus[7] = n.y; aus[8] = n.z;
    },
    entsorgen() { for (const m of [...leib, antlitz, schein]) m.geometry.dispose(); (antlitz.material as Material).dispose(); (schein.material as Material).dispose(); bild.dispose(); },
  };
}
