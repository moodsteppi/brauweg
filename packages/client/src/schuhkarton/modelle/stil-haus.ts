/**
 * Bastelkasten für das Haus und alles darin: Farben, gemalte Muster, Werkstoffe und der `Bastler`, der alles
 * in drei Netze legt.
 *
 * Warum drei Netze: Wände, Möbel, Türen, Bilder und Tassen wären einzeln weit über hundert
 * Zeichenaufrufe, am Handy sind für das GANZE Bild sechzig erlaubt. So sind es je Bastler drei:
 *   1. Flächen, mit Farbe an den Ecken und einem Muster aus einer Texturreihe,
 *   2. Tuschelinien, 3. weiche Flecken (Kontaktschatten, Lampenschein).
 * Bewegliche Teile hängen starr an Knochen, damit sie trotzdem im selben Netz bleiben. Was gerade nicht da ist (die Trümmer eines
 * heilen Tischs, die hohe Wand in der Sicht des Alien), nimmt `Fertig.verstecke` ganz aus der Dreiecksliste, es kostet dann nichts.
 */
import {
  AddEquation, BackSide, Bone, Box3, BufferGeometry, Color, CustomBlending, DataArrayTexture, DataTexture, DoubleSide, Float32BufferAttribute,
  LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshToonMaterial, OneFactor, OneMinusSrcAlphaFactor, Quaternion,
  Int16BufferAttribute, RedFormat, RepeatWrapping, SRGBColorSpace, ShaderMaterial, ShapeUtils, Skeleton, SkinnedMesh, Uint16BufferAttribute, Uint8BufferAttribute, Vector2,
  Sphere, Vector3, type Frustum, type Material, type Object3D, type WebGLRenderer,
} from 'three';

export type Guete = 'hoch' | 'niedrig';

export const FARBE = {
  papier: '#efe6d2', tinte: '#2d2a32', blaugrau: '#5f97a8', blattgruen: '#a9cf8f',
  terrakotta: '#c2604f', senf: '#dba63c', pflaume: '#7a3358', creme: '#fbf7ec',
  // Stufen für Pappe, Holz und Klebeband; alles Übrige kommt aus den acht Grundfarben.
  pappe: '#cda06c', pappeHell: '#dcb684', pappeTief: '#a87b4e', holz: '#dfb981', holzTief: '#b98a55',
  band: '#ecd9a2', weiss: '#ffffff', loch: '#3a2c2a', lampe: '#ffd08a', laub: '#6f9f63', laubTief: '#527f55',
} as const;

/** Fester Zufall: Das Haus soll schief gebastelt sein, aber auf jedem Gerät gleich schief. */
export function wuerfel(start: number): () => number {
  let a = start >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const klemme = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const mische = (a: number, b: number, t: number): number => a + (b - a) * t;

// ---------------------------------------------------------------- Muster

type Maler = (c: CanvasRenderingContext2D, z: () => number) => void;

const strich = (c: CanvasRenderingContext2D, farbe: string, breite: number, ...p: number[]): void => {
  c.strokeStyle = farbe;
  c.lineWidth = breite;
  c.beginPath();
  c.moveTo(p[0]!, p[1]!);
  if (p.length === 8) c.bezierCurveTo(p[2]!, p[3]!, p[4]!, p[5]!, p[6]!, p[7]!);
  else for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.stroke();
};
const rund = (c: CanvasRenderingContext2D, farbe: string, x: number, y: number, rx: number, ry = rx, dreh = 0): void => {
  c.fillStyle = farbe;
  c.beginPath();
  c.ellipse(x, y, rx, ry, dreh, 0, 7);
  c.fill();
};
const stern = (c: CanvasRenderingContext2D, farbe: string, x: number, y: number, r: number, dreh: number): void => {
  c.fillStyle = farbe;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const w = dreh + (i * Math.PI) / 5, l = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.sin(w) * l, y - Math.cos(w) * l);
  }
  c.fill();
};
/** Schräge Buntstiftstriche über die ganze Kachel. */
const schraffur = (c: CanvasRenderingContext2D, z: () => number, farbe: string, zahl: number, breite: number): void => {
  for (let i = 0; i < zahl; i++) {
    const x = (i + z() * 0.7) / zahl, y = z(), l = 0.22 + z() * 0.3;
    c.globalAlpha = 0.25 + z() * 0.45;
    strich(c, farbe, breite * (0.6 + z() * 0.7), x, y, x + l * 0.62, y - l);
  }
  c.globalAlpha = 1;
};
/** Wo zwei Bahnen Tapete aneinanderstoßen: eine Kante mit Licht daneben, an zwei Stellen steht sie ein wenig ab. */
const naht = (c: CanvasRenderingContext2D, x: number, dunkel: string, hell: string): void => {
  strich(c, dunkel, 0.0028, x, -0.02, x, 1.02); strich(c, hell, 0.0024, x + 0.004, -0.02, x + 0.004, 1.02);
  for (const y of [0.31, 0.78]) { c.fillStyle = dunkel; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.013, y + 0.022); c.lineTo(x, y + 0.05); c.fill(); }
};
const maserung = (c: CanvasRenderingContext2D, z: () => number, farbe: string, zahl: number, breite: number): void => {
  for (let i = 0; i < zahl; i++) {
    const x = z(), y = (i + z()) / zahl, l = 0.25 + z() * 0.6, h = (z() - 0.5) * 0.03;
    c.globalAlpha = 0.12 + z() * 0.3;
    strich(c, farbe, breite * (0.5 + z()), x, y, x + l * 0.3, y + h, x + l * 0.7, y - h, x + l, y);
  }
  c.globalAlpha = 1;
};

/**
 * Jede Schicht ist eine Kachel. Weiße Schichten färbt die Eckenfarbe ein, bunte stehen auf Weiß.
 * `kachel` ist ihre Kantenlänge in Metern; `bild` heißt: einmal ganz über die Fläche, ohne Wiederholung.
 */
const SCHICHTEN: readonly { name: string; kachel: number; grund: string; bild?: true; male: Maler }[] = [
  { name: 'papier', kachel: 2, grund: '#ffffff', male(c, z) { schraffur(c, z, '#cfc6b4', 26, 0.003); } },
  { name: 'dielen', kachel: 2.4, grund: '#ffffff', male(c, z) {
    maserung(c, z, '#8a5a2c', 44, 0.006);
    for (let i = 0; i < 3; i++) { const x = z(), y = z(); for (let r = 3; r > 0; r--) { c.globalAlpha = 0.25; rund(c, '#9a6a3a', x, y, 0.014 * r, 0.006 * r); } }
    c.globalAlpha = 1;
  } },
  { name: 'pappe', kachel: 1.2, grund: '#ffffff', male(c, z) {
    for (let i = 0; i < 20; i++) { c.globalAlpha = 0.16; strich(c, '#7a5230', 0.012, i / 20, -0.01, i / 20, 1.01); }
    for (let i = 0; i < 60; i++) { c.globalAlpha = 0.3; rund(c, z() < 0.5 ? '#8b6238' : '#fff6e0', z(), z(), 0.004 + z() * 0.005); }
    c.globalAlpha = 1;
  } },
  { name: 'welle', kachel: 0.3, grund: '#c79a66', male(c) {
    c.fillStyle = '#8f6539'; c.fillRect(0, 0, 1, 1);
    c.strokeStyle = '#e6c596'; c.lineWidth = 0.13; c.beginPath();
    for (let i = -2; i <= 26; i++) c.lineTo(i / 24, 0.25 + Math.sin((i / 24) * Math.PI * 4) * 0.13);
    c.stroke();
    c.beginPath();
    for (let i = -2; i <= 26; i++) c.lineTo(i / 24, 0.75 + Math.sin((i / 24) * Math.PI * 4) * 0.13);
    c.stroke();
    for (const y of [0, 0.5, 1]) strich(c, '#e6c596', 0.09, -0.1, y, 1.1, y);
  } },
  { name: 'stift', kachel: 1, grund: '#ffffff', male(c, z) { schraffur(c, z, '#8d8478', 46, 0.02); schraffur(c, z, '#ffffff', 20, 0.016); } },
  // Tapeten des Alien: Ein Mensch reicht einer Blume gerade bis zum Blatt.
  { name: 'wohnen', kachel: 5.2, grund: '#c9dcb4', male(c, z) {
    for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#c9dcb4' : '#bcd3a5'; c.fillRect(i / 4, 0, 0.25, 1); }
    for (let i = 0; i < 4; i++) strich(c, '#e6efd6', 0.006, i / 4, 0, i / 4, 1);
    schraffur(c, z, '#a5c08f', 40, 0.004);
    naht(c, 0.004, '#93ae7e', '#dfe9cd');
    for (const [x, y, t] of [[0.125, 0.24, 0], [0.375, 0.74, 1], [0.625, 0.24, 2], [0.875, 0.74, 0]] as const) {
      strich(c, '#6d9a63', 0.009, x, y + 0.17, x - 0.02, y + 0.08, x + 0.02, y, x, y - 0.07);
      rund(c, '#7fae70', x - 0.045, y + 0.06, 0.045, 0.018, 0.7); rund(c, '#7fae70', x + 0.045, y + 0.1, 0.045, 0.018, -0.7);
      const farbe = ['#c2604f', '#dba63c', '#fbf7ec'][t]!;
      for (let i = 0; i < 6; i++) { const w = (i / 6) * 6.283; rund(c, farbe, x + Math.cos(w) * 0.035, y - 0.09 + Math.sin(w) * 0.035, 0.024); }
      rund(c, t === 1 ? '#7a3358' : '#dba63c', x, y - 0.09, 0.02);
    }
  } },
  { name: 'schlafen', kachel: 5.6, grund: '#7fabb9', male(c, z) {
    schraffur(c, z, '#6c9aaa', 70, 0.006);
    naht(c, 0.004, '#5f8d9d', '#a3c6d0'); naht(c, 0.44, '#6896a5', '#97bdc8');
    for (const [x, y, r, g] of [[0.2, 0.2, 0.05, 1], [0.7, 0.36, 0.07, 0], [0.34, 0.68, 0.07, 0], [0.84, 0.84, 0.05, 1], [0.52, 0.06, 0.02, 0], [0.06, 0.5, 0.02, 1], [0.6, 0.6, 0.02, 1], [0.92, 0.1, 0.02, 0], [0.14, 0.88, 0.02, 0]] as const) {
      stern(c, g ? '#fbf7ec' : '#ecc76c', x, y, r, z() * 0.8 - 0.4);
    }
    rund(c, '#fbf7ec', 0.5, 0.88, 0.055); rund(c, '#7fabb9', 0.525, 0.87, 0.048);
  } },
  { name: 'kueche', kachel: 4.4, grund: '#f7e9c4', male(c, z) {
    c.fillStyle = '#eccb80';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) c.fillRect(i / 4, j / 4, 0.25, 0.25);
    schraffur(c, z, '#dba63c', 40, 0.004);
    // Zwei Kacheln haben einen Sprung, an einer Ecke fehlt ein Stück.
    strich(c, '#c08f3e', 0.0035, 0.52, 0.02, 0.57, 0.09, 0.6, 0.11, 0.62, 0.21); strich(c, '#c08f3e', 0.003, 0.57, 0.09, 0.54, 0.15); strich(c, '#c9a35a', 0.003, 0.02, 0.6, 0.09, 0.66, 0.11, 0.73);
    c.fillStyle = '#cfa65a'; c.beginPath(); for (const [x, y] of [[0.25, 0.75], [0.285, 0.75], [0.272, 0.768], [0.25, 0.782]] as const) c.lineTo(x, y); c.fill();
    for (let i = 0; i < 4; i++) { c.globalAlpha = 0.6; strich(c, '#fffaf0', 0.008, i / 4, -0.1, i / 4, 1.1); strich(c, '#fffaf0', 0.008, -0.1, i / 4, 1.1, i / 4); }
    c.globalAlpha = 1;
    for (const [x, y] of [[0.375, 0.375], [0.875, 0.875]] as const) {
      // Kirschen.
      strich(c, '#527f55', 0.007, x - 0.035, y + 0.03, x, y - 0.06); strich(c, '#527f55', 0.007, x + 0.035, y + 0.045, x, y - 0.06);
      rund(c, '#6f9f63', x + 0.03, y - 0.062, 0.03, 0.013, -0.4);
      rund(c, '#c2604f', x - 0.036, y + 0.045, 0.03); rund(c, '#c2604f', x + 0.036, y + 0.06, 0.03);
      rund(c, '#f0b7a8', x - 0.045, y + 0.036, 0.007); rund(c, '#f0b7a8', x + 0.027, y + 0.051, 0.007);
    }
  } },
  { name: 'flur', kachel: 4.8, grund: '#dcb8a6', male(c, z) {
    for (let i = 0; i < 6; i += 2) { c.fillStyle = '#d5ad9a'; c.fillRect(i / 6, 0, 1 / 6, 1); }
    schraffur(c, z, '#c99f8c', 50, 0.004);
    for (let i = 0; i < 6; i++) strich(c, '#efd9cb', 0.006, i / 6, 0, i / 6, 1);
    naht(c, 0.337, '#bb907d', '#ecd3c4');
    // Schlüssel und Schirme, immer abwechselnd.
    for (const [x, y] of [[1 / 12, 0.22], [7 / 12, 0.72]] as const) {
      rund(c, '#f6ead9', x, y - 0.05, 0.03); rund(c, '#d5ad9a', x, y - 0.05, 0.014);
      strich(c, '#f6ead9', 0.013, x, y - 0.02, x, y + 0.08, x + 0.03, y + 0.08); strich(c, '#f6ead9', 0.013, x, y + 0.05, x + 0.022, y + 0.05);
    }
    for (const [x, y] of [[5 / 12, 0.24], [11 / 12, 0.74]] as const) {
      c.fillStyle = '#a4586a'; c.beginPath(); c.arc(x, y, 0.06, Math.PI, 0); c.fill();
      strich(c, '#7d3f50', 0.008, x, y - 0.07, x, y + 0.06, x + 0.012, y + 0.072, x + 0.024, y + 0.06);
    }
  } },
  // Die Haut eines Bruchsteins, fast weiß: Die Farbe bringt jeder Stein selbst mit (jagd/modelle/steinwand.ts). Poren, Kratzer und Schraffur mit der Feder, wie überall.
  { name: 'garage', kachel: 3.2, grund: '#f4f2f8', male(c, z) {
    for (let i = 0; i < 9; i++) { c.globalAlpha = 0.05 + z() * 0.06; c.fillStyle = i % 3 ? '#6d6488' : '#ffffff'; c.beginPath(); c.ellipse(z(), z(), 0.05 + z() * 0.12, 0.03 + z() * 0.07, z() * 3, 0, 7); c.fill(); }
    // Schraffur in Büscheln, immer schräg von rechts oben.
    for (let i = 0; i < 44; i++) {
      const x = z(), y = z(), n = 5 + Math.floor(z() * 8), l = 0.025 + z() * 0.055, w = 0.95 + z() * 0.3;
      c.globalAlpha = 0.24 + z() * 0.26;
      for (let j = 0; j < n; j++) { const a = x + j * 0.0085, b = y + j * 0.003 + z() * 0.006, m = l * (0.6 + z() * 0.5); strich(c, '#514766', 0.0019, a, b, a - Math.cos(w) * m, b + Math.sin(w) * m); }
    }
    // Kratzer, dunkel mit hellem Grat daneben, und Haarrisse.
    for (let i = 0; i < 20; i++) { const x = z(), y = z(), w = z() * 3.1, l = 0.03 + z() * 0.1, a = Math.cos(w) * l, b = Math.sin(w) * l; c.globalAlpha = 0.34; strich(c, '#5b5270', 0.0022, x, y, x + a * 0.5 + 0.004, y + b * 0.5, x + a, y + b); c.globalAlpha = 0.8; strich(c, '#ffffff', 0.0018, x + 0.0025, y + 0.003, x + a * 0.5 + 0.0065, y + b * 0.5 + 0.003, x + a, y + b + 0.003); }
    for (let i = 0; i < 7; i++) { let x = z(), y = z(); const p = [x, y], w = z() * 6.28; for (let j = 0; j < 6; j++) { x += Math.cos(w) * 0.022 + (z() - 0.5) * 0.026; y += Math.sin(w) * 0.022 + (z() - 0.5) * 0.026; p.push(x, y); } c.globalAlpha = 0.5; strich(c, '#463d5a', 0.0024, ...p); }
    // Abgeplatzte Stellen: oben dunkel, unten eine helle Kante.
    for (let i = 0; i < 12; i++) {
      const x = z(), y = z(), r = 0.008 + z() * 0.016, rand = Array.from({ length: 7 }, (_, j) => { const w = (j / 7) * 6.283, d = r * (0.65 + z() * 0.6); return [x + Math.cos(w) * d * 1.4, y + Math.sin(w) * d] as const; });
      for (const [farbe, deckt, o] of [['#ffffff', 0.9, 0.004], ['#8b81a3', 0.55, 0], ['#5b5270', 0.35, -0.002]] as const) { c.globalAlpha = deckt; c.fillStyle = farbe; c.beginPath(); for (const [px, py] of rand) c.lineTo(px, py + o); c.fill(); }
    }
    for (let i = 0; i < 150; i++) { const x = z(), y = z(), r = 0.0012 + z() * z() * 0.0045; c.globalAlpha = 0.75; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + r * 0.5, y + r * 0.8, r, 0, 7); c.fill(); c.globalAlpha = 0.55; c.fillStyle = '#4f4664'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  } },
  // Die Mauer im Garten.
  { name: 'ziegel', kachel: 1.6, grund: '#e9cdb6', male(c, z) {
    const toene = ['#c2604f', '#b9564a', '#cc6d58', '#b55f4c'];
    for (let j = 0; j < 6; j++) for (let i = -1; i < 4; i++) {
      c.fillStyle = toene[(i * 5 + j * 3 + 20) % 4]!;
      c.fillRect((i + (j % 2) * 0.5) / 4 + 0.008, j / 6 + 0.012, 0.25 - 0.016, 1 / 6 - 0.024);
    }
    schraffur(c, z, '#a2473b', 26, 0.006);
  } },
  { name: 'flausch', kachel: 2.6, grund: '#ffffff', male(c, z) {
    for (let i = 0; i < 90; i++) { const x = z(), y = z(), l = 0.02 + z() * 0.02; c.globalAlpha = 0.22; strich(c, z() < 0.5 ? '#5b5048' : '#ffffff', 0.008, x, y, x + l, y - l, x + 2 * l, y - l, x + 3 * l, y); }
    c.globalAlpha = 1;
  } },
  { name: 'karo', kachel: 3, grund: '#fbf4e6', male(c, z) {
    c.globalAlpha = 0.55; c.fillStyle = '#c2604f';
    for (let i = 0; i < 2; i++) { c.fillRect(i / 2, 0, 0.25, 1); c.fillRect(0, i / 2, 1, 0.25); }
    c.globalAlpha = 1;
    schraffur(c, z, '#fbf4e6', 30, 0.004);
  } },
  { name: 'band', kachel: 0.6, grund: '#ffffff', male(c, z) {
    for (let i = 0; i < 9; i++) { c.globalAlpha = 0.35; strich(c, z() < 0.5 ? '#c9b27a' : '#ffffff', 0.03, z(), -0.05, z(), 1.05); }
    c.globalAlpha = 1;
  } },
  { name: 'stoff', kachel: 0.5, grund: '#ffffff', male(c) {
    for (let i = 0; i < 12; i++) { c.globalAlpha = 0.2; strich(c, '#5b5048', 0.03, i / 12, -0.1, i / 12, 1.1); strich(c, '#5b5048', 0.03, -0.1, i / 12, 1.1, i / 12); }
    c.globalAlpha = 1;
  } },
  { name: 'tischholz', kachel: 13, grund: '#ffffff', male(c, z) { maserung(c, z, '#8a5426', 60, 0.004); maserung(c, z, '#fff3dc', 24, 0.005); } },
  // Kinderzeichnung des Aliens: es selbst, riesig, mit zwei Menschen an der Hand.
  { name: 'wirDrei', kachel: 1, grund: '#fbf7ec', bild: true, male(c, z) {
    c.save(); c.beginPath(); c.rect(0, 0.78, 1, 0.22); c.clip(); schraffur(c, z, '#7fae70', 60, 0.03); schraffur(c, z, '#7fae70', 60, 0.03); c.restore();
    rund(c, '#9a4f74', 0.5, 0.36, 0.2, 0.17); c.fillStyle = '#dba63c'; c.fillRect(0.38, 0.5, 0.24, 0.3);
    strich(c, '#9a4f74', 0.025, 0.42, 0.22, 0.36, 0.08); strich(c, '#9a4f74', 0.025, 0.58, 0.22, 0.64, 0.08);
    rund(c, '#dba63c', 0.36, 0.07, 0.03); rund(c, '#dba63c', 0.64, 0.07, 0.03);
    rund(c, '#fbf7ec', 0.42, 0.35, 0.06); rund(c, '#fbf7ec', 0.58, 0.35, 0.06); rund(c, '#2d2a32', 0.43, 0.37, 0.026); rund(c, '#2d2a32', 0.57, 0.37, 0.026);
    strich(c, '#2d2a32', 0.014, 0.44, 0.45, 0.47, 0.49, 0.53, 0.49, 0.56, 0.45);
    for (const [x, f] of [[0.17, '#5f97a8'], [0.83, '#c2604f']] as const) {
      rund(c, '#f0c9a0', x, 0.6, 0.05); strich(c, f, 0.045, x, 0.67, x, 0.78);
      strich(c, '#2d2a32', 0.014, x, 0.78, x - 0.04, 0.88); strich(c, '#2d2a32', 0.014, x, 0.78, x + 0.04, 0.88);
      strich(c, f, 0.02, x, 0.7, x < 0.5 ? 0.38 : 0.62, 0.62);
    }
  } },
  { name: 'herz', kachel: 1, grund: '#fbf7ec', bild: true, male(c, z) {
    c.save(); c.beginPath(); c.moveTo(0.5, 0.82); c.bezierCurveTo(0.02, 0.5, 0.2, 0.12, 0.5, 0.34); c.bezierCurveTo(0.8, 0.12, 0.98, 0.5, 0.5, 0.82); c.clip();
    c.fillStyle = '#dc8d80'; c.fillRect(0, 0, 1, 1); schraffur(c, z, '#b04c3d', 60, 0.03); c.restore();
    strich(c, '#2d2a32', 0.012, 0.5, 0.82, 0.02, 0.5, 0.2, 0.12, 0.5, 0.34); strich(c, '#2d2a32', 0.012, 0.5, 0.82, 0.98, 0.5, 0.8, 0.12, 0.5, 0.34);
  } },
  { name: 'heftseite', kachel: 1, grund: '#fbf7ec', bild: true, male(c) {
    for (let i = 1; i < 12; i++) strich(c, '#a9c6d0', 0.006, 0, i / 12, 1, i / 12);
    strich(c, '#d98a7c', 0.007, 0.14, 0, 0.14, 1);
    // Bauplan des Hauses, so wie das Alien es sich vorgestellt hat.
    c.lineJoin = 'round';
    strich(c, '#5f97a8', 0.013, 0.26, 0.78, 0.26, 0.5, 0.88, 0.49, 0.88, 0.79, 0.26, 0.78);
    strich(c, '#5f97a8', 0.011, 0.47, 0.5, 0.47, 0.78); strich(c, '#5f97a8', 0.011, 0.68, 0.5, 0.68, 0.78);
    for (const x of [0.33, 0.54, 0.75]) strich(c, '#c2604f', 0.01, x, 0.58, x + 0.07, 0.58, x + 0.07, 0.65, x, 0.65, x, 0.57);
    strich(c, '#c2604f', 0.012, 0.36, 0.36, 0.42, 0.14, 0.7, 0.14, 0.78, 0.34);
    strich(c, '#c2604f', 0.012, 0.72, 0.31, 0.78, 0.35, 0.8, 0.28);
  } },
  // Die Fliesen im Bad: hell glasiert, dazwischen farbige und vier mit Bildern.
  { name: 'bad', kachel: 5.6, grund: '#a9c9c4', male(c, z) {
    const n = 8, toene = ['#e8f3ee', '#dcece6', '#f1f8f3', '#d3e6e0'], bunt = new Map([[9, '#8fcfc9'], [18, '#f2b9a6'], [27, '#8fcfc9'], [36, '#f5d98c'], [45, '#8fcfc9'], [54, '#f2b9a6'], [63, '#8fcfc9'], [0, '#f5d98c'], [21, '#c3b3dc'], [42, '#c3b3dc']]);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / n, y = j / n, f = 0.004;
      c.fillStyle = bunt.get(j * n + i) ?? toene[Math.floor(z() * 4)]!;
      c.fillRect(x + f, y + f, 1 / n - 2 * f, 1 / n - 2 * f);
      // Ein Glanz oben links in jeder Kachel.
      c.globalAlpha = 0.75; strich(c, '#ffffff', 0.006, x + 0.022, y + 0.05, x + 0.024, y + 0.026, x + 0.05, y + 0.022); c.globalAlpha = 1;
    }
    const mitte = (i: number, j: number): readonly [number, number] => [(i + 0.5) / n, (j + 0.5) / n];
    for (const [i, j, farbe] of [[2, 5, '#e8743b'], [6, 1, '#4a9aa3']] as const) {
      const [x, y] = mitte(i, j);
      // Ein Fisch.
      rund(c, farbe, x + 0.006, y, 0.032, 0.02); c.fillStyle = farbe; c.beginPath(); c.moveTo(x - 0.02, y); c.lineTo(x - 0.045, y - 0.022); c.lineTo(x - 0.045, y + 0.022); c.fill(); rund(c, '#2d2a32', x + 0.02, y - 0.005, 0.0045);
    }
    for (const [i, j] of [[4, 7], [1, 3]] as const) { const [x, y] = mitte(i, j); stern(c, '#dba63c', x, y, 0.04, i); }
    { const [x, y] = mitte(5, 3); for (const [a, b, r] of [[0, 0.012, 0.024], [-0.026, -0.022, 0.012], [0.024, -0.026, 0.009]] as const) { rund(c, '#7fbfc6', x + a, y + b, r); rund(c, '#e9f8f6', x + a, y + b, r * 0.74); } }
    // Zwei haben einen Sprung.
    strich(c, '#8fb0aa', 0.003, 0.13, 0.76, 0.16, 0.79, 0.17, 0.83, 0.2, 0.87); strich(c, '#8fb0aa', 0.003, 0.76, 0.51, 0.8, 0.55, 0.81, 0.6);
  } },
];
export type Muster = 'papier' | 'dielen' | 'pappe' | 'welle' | 'stift' | 'wohnen' | 'schlafen' | 'kueche' | 'flur' | 'garage' | 'ziegel' | 'flausch' | 'karo' | 'band' | 'stoff' | 'tischholz' | 'wirDrei' | 'herz' | 'heftseite' | 'bad';
const SCHICHT = new Map(SCHICHTEN.map((s, i) => [s.name, { nummer: i, kachel: s.kachel, bild: s.bild === true }]));

function maleMuster(guete: Guete): DataArrayTexture {
  const n = guete === 'hoch' ? 512 : 256;
  const daten = new Uint8Array(n * n * 4 * SCHICHTEN.length).fill(255);
  const leinwand = document.createElement('canvas');
  leinwand.width = leinwand.height = n;
  // Ohne Zeichenfläche (Testumgebung) bleiben die Muster weiß, das Modell steht trotzdem.
  const c = leinwand.getContext('2d', { willReadFrequently: true });
  if (c) {
    c.lineCap = 'round';
    SCHICHTEN.forEach((s, i) => {
      c.setTransform(n, 0, 0, n, 0, 0);
      c.fillStyle = s.grund;
      c.fillRect(0, 0, 1, 1);
      // Neunmal versetzt mit demselben Zufall: So geht jeder Strich über die Kachelkante nahtlos weiter.
      for (let k = 0; k < (s.bild || s.name === 'wohnen' || s.name === 'kueche' || s.name === 'welle' || s.name === 'karo' || s.name === 'ziegel' || s.name === 'bad' ? 1 : 9); k++) {
        const dx = k === 0 ? 0 : ((k % 3) - 1), dy = k === 0 ? 0 : Math.floor(k / 3) - 1;
        if (k > 0 && dx === 0 && dy === 0) continue;
        c.setTransform(n, 0, 0, n, dx * n, dy * n);
        s.male(c, wuerfel(100 + i));
      }
      daten.set(c.getImageData(0, 0, n, n).data, i * n * n * 4);
    });
  }
  const t = new DataArrayTexture(daten, n, n, SCHICHTEN.length);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = guete === 'hoch' ? 8 : 2;
  t.needsUpdate = true;
  return t;
}

/** Alle Modelle teilen sich die Muster; das letzte räumt sie weg. */
const lager = new Map<Guete, { bild: DataArrayTexture; nutzer: number }>();
function hole(guete: Guete): DataArrayTexture {
  let e = lager.get(guete);
  if (!e) lager.set(guete, (e = { bild: maleMuster(guete), nutzer: 0 }));
  e.nutzer++;
  return e.bild;
}
function gibZurueck(guete: Guete): void {
  const e = lager.get(guete);
  if (e && --e.nutzer === 0) { e.bild.dispose(); lager.delete(guete); }
}

// ---------------------------------------------------------------- Werkstoffe

export interface Uniformen {
  /** 0 = Nacht, 1 = Tag. */
  uTag: { value: number };
  uZeit: { value: number };
}

/** Drei weiche Stufen statt eines glatten Verlaufs: flacher Zeichentrick, aber ohne Flimmerkante. */
function stufen(): DataTexture {
  const n = 64, d = new Uint8Array(n);
  const weich = (x: number, a: number, b: number): number => { const t = klemme((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const l = (i / (n - 1)) * 2 - 1;
    d[i] = Math.round(255 * (0.3 + 0.38 * weich(l, -0.02, 0.12) + 0.32 * weich(l, 0.42, 0.6)));
  }
  const t = new DataTexture(d, n, 1, RedFormat);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

function flaechenstoff(muster: DataArrayTexture, verlauf: DataTexture, u: Uniformen): MeshToonMaterial {
  // Beidseitig, weil die Menschenkamera Wände mit ihrer Nahebene aufschneidet: So sieht man Pappe statt eines
  // Lochs. Schatten wirft trotzdem nur die Rückseite, sonst sprenkeln die Flächen sich selbst.
  const m = new MeshToonMaterial({ vertexColors: true, gradientMap: verlauf, side: DoubleSide, shadowSide: BackSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uMuster: { value: muster } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${STUECK_GLSL}\nattribute float aMuster;\nattribute vec2 aLicht;\nvarying vec3 vMuster;\nvarying vec2 vEigen;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ ${LAGE_GLSL} }\nvMuster = vec3(uv, aMuster);\nvEigen = aLicht;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${RUECKSEITE_GLSL}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uMuster;\nuniform float uTag;\nvarying vec3 vMuster;\nvarying vec2 vEigen;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= texture(uMuster, vec3(vMuster.xy, floor(vMuster.z + 0.5))).rgb;')
      // Nachts ein kühler Grundschein: Am Handy in heller Umgebung ginge das Zimmer sonst im Schwarz unter.
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (mix(vEigen.y, vEigen.x, uTag) + (1.0 - uTag) * vec3(0.075, 0.095, 0.16));');
  };
  m.customProgramCacheKey = () => 'schuhkarton-haus-flaeche';
  return m;
}

/**
 * Wo etwas steht oder lehnt, berühren sich zwei Flächen, seine und die von Boden oder Wand. Löst sich vor der Kamera auf, was davor ist, sieht man beide zugleich, eine
 * davon von hinten. Die weicht deshalb zurück, sonst flackerten sie: senkrecht zu sich selbst um 0,5 mm und je Meter Abstand 0,05 mm mehr. Weiter darf es nicht sein, denn
 * manches Blatt sieht man immer von hinten, und es liegt nur 3 mm über seinem Grund. Verschoben wird am Blick entlang (der Umriss bleibt), aber höchstens 5 mm: Wo eine
 * runde Fläche gerade wegkippt, geriete sie sonst hinter die Wand dahinter.
 */
const RUECKSEITE_GLSL = /* glsl */ `
  float hinten = dot(normalize(transformedNormal), mvPosition.xyz), fernab = length(mvPosition.xyz);
  if (hinten > 0.0) gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 + min((0.0005 + 0.00005 * fernab) / hinten, 0.005 / fernab)), 1.0);`;

/** So viele Meter ist der größte Wert, den Ort und halbes Maß eines Gegenstands haben können; gepackt sind sie in 16 und 8 Bit. */
export const STUECKORT = 96, STUECKMASS = 12.75;
/**
 * Jede Ecke kennt den Gegenstand, zu dem sie gehört: seine Mitte, sein halbes Maß und ob er für sich steht. Damit lässt jagd/freiblick.ts
 * ihn im Ganzen verschwinden, statt ihn dort durchzuschneiden, wo er in etwas hineinragt. Die vierte Zahl von `aHalb` ist die Nummer des Schilds,
 * zu dem sie gehört (0: keines, siehe `Bastler.schild`). Ohne den freien Blick rechnet hier niemand damit.
 */
const STUECK_GLSL = /* glsl */ `
  attribute vec4 aStueck;
  attribute vec4 aHalb;
  mat4 stueckLage = mat4(1.0);
  // Wie sehr eine Ecke am Umriss liegt: 1 für Striche, sonst wie weit ihre Fläche von der Kamera wegzeigt.
  float stueckRand = 1.0;`;
const LAGE_GLSL = /* glsl */ `
  mat4 lage = modelViewMatrix;
  #ifdef USE_SKINNING
    lage = modelViewMatrix * bindMatrixInverse * getBoneMatrix(skinIndex.x) * bindMatrix;
  #endif
  stueckLage = lage;`;

/**
 * Tuschelinien. Kanten sind Bänder, die sich zur Kamera drehen; runde Körper bekommen eine leicht
 * aufgeblasene Rückseite. Beides steckt in einem Netz: Die Bänder liegen auf dem Schirm immer
 * gegen den Uhrzeiger, die Rückseiten sind schon beim Bauen umgedreht.
 */
function linienstoff(u: Uniformen): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTag: u.uTag },
    vertexColors: true,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      ${STUECK_GLSL}
      attribute vec3 aEnde;
      attribute vec2 aSeite;
      varying vec3 vFarbe;
      void main() {
        ${LAGE_GLSL}
        vFarbe = color;
        vec4 p = lage * vec4(position, 1.0);
        float breite = clamp(-p.z * 0.002, 0.01, 0.045) * aSeite.y;
        if (aSeite.x == 0.0) {
          vec3 n = normalize(mat3(lage) * aEnde);
          stueckRand = 1.0 - abs(dot(n, normalize(p.xyz)));
          p.xyz += n * breite;
        } else {
          vec4 q = lage * vec4(aEnde, 1.0);
          // Kanten, die hinter die Kamera laufen, an der Nahebene kappen; sonst klappen sie um.
          float nah = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
          if (p.z > -nah && q.z < -nah) p = mix(p, q, (p.z + nah) / (p.z - q.z));
          else if (q.z > -nah && p.z < -nah) q = mix(q, p, (q.z + nah) / (q.z - p.z));
          vec2 weg = q.xy / -q.z - p.xy / -p.z;
          float l = length(weg);
          vec2 r = l > 1e-6 ? weg / l : vec2(1.0, 0.0);
          p.xy += (vec2(-r.y, r.x) * aSeite.x - r * 0.5) * breite * 0.62;
          // Ein Hauch zur Kamera hin, sonst flimmert die halbe Linie in der Fläche. Gemessen am Abstand, nicht an der Tiefe: Was seitlich
          // an der Nahebene endet, rückte sonst um halbe Meter vor und schiene durch die nächste Wand.
          p.xyz *= 1.0 - min(0.2, 0.012 / max(0.05, length(p.xyz)) + 0.0012);
        }
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTag;
      varying vec3 vFarbe;
      void main() {
        gl_FragColor = vec4(vFarbe * mix(0.34, 1.0, uTag), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Formen der weichen Flecken; die Zahl steht so im Shader. */
export const FLECK = { rund: 0, kasten: 1, fenster: 2, schein: 3, kante: 4, dampf: 5 } as const;

function fleckenstoff(u: Uniformen): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTag: u.uTag, uZeit: u.uZeit },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // Vormultipliziert: Schatten decken (Alpha), Licht kommt nur dazu (Alpha 0). So reicht ein Aufruf für beides.
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      ${STUECK_GLSL}
      attribute vec2 aLicht;
      attribute vec3 aMass;
      varying vec2 vOrt;
      varying vec2 vLicht;
      varying vec3 vMass;
      varying vec3 vFarbe;
      void main() {
        ${LAGE_GLSL}
        vOrt = uv; vLicht = aLicht; vMass = aMass; vFarbe = color;
        vec4 p = lage * vec4(position, 1.0);
        p.xyz *= 1.0 - min(0.1, 0.006 / max(0.05, -p.z) + 0.0004);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTag;
      uniform float uZeit;
      varying vec2 vOrt;
      varying vec2 vLicht;
      varying vec3 vMass;
      varying vec3 vFarbe;
      void main() {
        float k = mix(vLicht.y, vLicht.x, uTag);
        float form = floor(vMass.z + 0.5);
        float r = length(vOrt), deckt = 0.0, hell = 0.0;
        if (form < 0.5) deckt = 1.0 - smoothstep(0.35, 1.0, r);
        else if (form < 1.5) {
          float weich = min(1.1, min(vMass.x, vMass.y));
          float d = length(max(abs(vOrt) * vMass.xy - (vMass.xy - weich), 0.0)) / weich;
          deckt = pow(1.0 - min(1.0, d), 1.6);
        } else if (form < 2.5) {
          vec2 a = abs(vOrt);
          vec2 rand = 1.0 - smoothstep(vec2(0.86), vec2(1.0), a);
          vec2 kreuz = smoothstep(vec2(0.03), vec2(0.12), a);
          hell = rand.x * rand.y * kreuz.x * kreuz.y;
        } else if (form < 3.5) hell = pow(max(0.0, 1.0 - r), 1.8);
        else if (form < 4.5) deckt = pow(0.5 - 0.5 * vOrt.y, 2.2);
        else {
          float h = vOrt.y * 0.5 + 0.5;
          float x = vOrt.x + sin(h * 5.0 - uZeit * 1.3) * 0.34 * h;
          deckt = (1.0 - smoothstep(0.08, 0.42, abs(x))) * smoothstep(0.0, 0.2, h) * (1.0 - smoothstep(0.35, 1.0, h));
        }
        // Erst umrechnen, dann gewichten: Die Grafikkarte mischt in Bildschirmwerten, sonst wird jeder Hauch grell.
        gl_FragColor = vec4(vFarbe, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * (deckt + hell) * k, deckt * k);
      }`,
  });
}

// ---------------------------------------------------------------- Bastler

export interface Anstrich {
  farbe?: string;
  muster?: Muster;
  /** Stärke der Tuschelinie, 0 = keine. */
  linie?: number;
  linienfarbe?: string;
  /** Eigenlicht bei Tag und bei Nacht. */
  licht?: readonly [number, number];
  /** Muster um 90° drehen. */
  quer?: boolean;
  /** So viel größer als sonst ist das Muster: Dielen und Stoff des Alien. */
  gross?: number;
}
export type P2 = readonly [number, number];

const farben = new Map<string, Color>();
const alsFarbe = (hex: string): Color => {
  let c = farben.get(hex);
  if (!c) farben.set(hex, (c = new Color(hex)));
  return c;
};

/** Lage aus Ort und Drehung (Bogenmaß, erst y, dann x, dann z). */
export function lage(x: number, y: number, z: number, dy = 0, dx = 0, dz = 0): Matrix4 {
  const m = new Matrix4().makeRotationY(dy);
  if (dx) m.multiply(new Matrix4().makeRotationX(dx));
  if (dz) m.multiply(new Matrix4().makeRotationZ(dz));
  return m.setPosition(x, y, z);
}
/** Lage auf waagerechtem Grund: Zeichenebene nach oben, ihr „oben“ zeigt nach hinten (−z). */
export const amBoden = (x: number, y: number, z: number, dreh = 0): Matrix4 => lage(x, y, z, dreh, -Math.PI / 2);

/** Viereck, von Hand geschnitten: jede Ecke ein wenig daneben. */
export function schnitt(x0: number, y0: number, x1: number, y1: number, z: () => number, w = 0.03): P2[] {
  const d = (): number => (z() - 0.5) * 2 * w;
  return [[x0 + d(), y0 + d()], [x1 + d(), y0 + d()], [x1 + d(), y1 + d()], [x0 + d(), y1 + d()]];
}

class Topf {
  readonly ort: number[] = [];
  readonly farbe: number[] = [];
  readonly knochen: number[] = [];
  /** Zu welchem Gegenstand die Ecke gehört. */
  readonly stueck: number[] = [];
  index: number[] = [];
  readonly mehr: Record<string, { groesse: number; werte: number[] }> = {};
  constructor(...felder: [string, number][]) { for (const [n, g] of felder) this.mehr[n] = { groesse: g, werte: [] }; }
  get zahl(): number { return this.ort.length / 3; }
  geometrie(beweglich: boolean, { ort, halb }: Stueckmass): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.ort, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.farbe, 3));
    for (const [n, f] of Object.entries(this.mehr)) g.setAttribute(n, new Float32BufferAttribute(f.werte, f.groesse));
    const mitte = new Int16Array(this.zahl * 4), weite = new Uint8Array(this.zahl * 4);
    this.stueck.forEach((nr, k) => { for (let e = 0; e < 4; e++) { mitte[k * 4 + e] = ort[nr * 4 + e]!; weite[k * 4 + e] = halb[nr * 4 + e]!; } });
    g.setAttribute('aStueck', new Int16BufferAttribute(mitte, 4, true));
    g.setAttribute('aHalb', new Uint8BufferAttribute(weite, 4, true));
    if (beweglich) {
      const n = this.zahl, i = new Uint16Array(n * 4), w = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) { i[k * 4] = this.knochen[k]!; w[k * 4] = 1; }
      g.setAttribute('skinIndex', new Uint16BufferAttribute(i, 4));
      g.setAttribute('skinWeight', new Float32BufferAttribute(w, 4));
    }
    g.setIndex(this.index);
    return g;
  }
}

/** Mitte und halbes Maß je Gegenstand, vier Zahlen je Nummer und schon gepackt; die vierte der Mitte sagt, ob er für sich steht, die vierte des Maßes, zu welchem Schild er gehört. */
interface Stueckmass { ort: Int16Array; halb: Uint8Array }
function vermiss(toepfe: readonly Topf[], fuerSich: readonly boolean[], schild: readonly number[]): Stueckmass {
  const n = fuerSich.length, min = new Float32Array(n * 3).fill(Infinity), max = new Float32Array(n * 3).fill(-Infinity), ort = new Int16Array(n * 4), halb = new Uint8Array(n * 4);
  for (const t of toepfe) t.stueck.forEach((nr, i) => { for (let e = 0; e < 3; e++) { const w = t.ort[i * 3 + e]!, k = nr * 3 + e; if (w < min[k]!) min[k] = w; if (w > max[k]!) max[k] = w; } });
  for (let nr = 0; nr < n; nr++) {
    // Was weiter draußen liegt oder größer ist, als sich packen lässt, gilt nicht als Gegenstand: Seine Mitte wäre falsch. Dort kommt auch keine Figur hin.
    let passt = true;
    for (let e = 0; e < 3; e++) { const a = min[nr * 3 + e]!, b = max[nr * 3 + e]!; passt &&= Math.abs(a + b) / 2 <= STUECKORT && (b - a) / 2 <= STUECKMASS; ort[nr * 4 + e] = Math.round((klemme((a + b) / 2 / STUECKORT, -1, 1) || 0) * 32767); halb[nr * 4 + e] = Math.round((klemme((b - a) / 2 / STUECKMASS) || 0) * 255); }
    ort[nr * 4 + 3] = fuerSich[nr] && passt ? 32767 : 0;
    halb[nr * 4 + 3] = schild[nr]!;
  }
  return { ort, halb };
}

export class Bastler {
  private readonly flaechen = new Topf(['normal', 3], ['uv', 2], ['aMuster', 1], ['aLicht', 2]);
  private readonly linien = new Topf(['aEnde', 3], ['aSeite', 2]);
  private readonly flecken = new Topf(['uv', 2], ['aLicht', 2], ['aMass', 3]);
  private readonly knochen: Bone[] = [];
  get gelenke(): readonly Bone[] { return this.knochen; }
  private hier = new Matrix4();
  private jetzt = 0;
  /** Je Gegenstand, ob er für sich steht. Der letzte ist der, an dem gerade gebaut wird, solange `offen` ist. */
  private readonly stuecke: boolean[] = [];
  /** Und die Nummer seines Schilds, 0 heißt: Er gehört zu keinem. */
  private readonly schilder: number[] = [];
  private schildNr = 0;
  private offen = false;

  /** Neues bewegliches Teil. Was danach unter `an` gebaut wird, steht in seinen eigenen Maßen. */
  gelenk(name: string): Bone {
    const b = new Bone();
    b.name = name;
    // Die Lagen schreibt das Haus selbst als Matrix.
    b.matrixAutoUpdate = false;
    this.knochen.push(b);
    return b;
  }
  an(b: Bone, bau: () => void): void {
    const vorher = this.jetzt;
    this.jetzt = this.knochen.indexOf(b);
    bau();
    this.jetzt = vorher;
  }
  bei(m: Matrix4, bau: () => void): void {
    const vorher = this.hier;
    this.hier = vorher.clone().multiply(m);
    bau();
    this.hier = vorher;
  }

  /**
   * Was `bau` baut, ist EIN Gegenstand, der für sich steht: ein Möbel, ein Busch, ein Ball. Steht er zwischen Kamera und Figur, wird er im
   * Ganzen durchscheinend, und mit einer Wand, an der er steht, verschwindet er nicht zur Hälfte. Alles muss in denselben Maßen gebaut
   * sein, also an einem Gelenk oder an solchen, die im Haus stehen, wo sie gebaut sind. Ohne `stueck` gilt jedes Blatt und jeder Quader für sich
   * und gehört zu der Wand oder dem Boden, wo seine Mitte liegt.
   */
  stueck(bau: () => void): void { this.eines(bau, true); }
  /**
   * Was `bau` baut, gehört zu einem Schild: Steht jemand dahinter, den man sehen darf, gibt es im Ganzen den Blick frei, egal wo er steht (`Freiblick.schilder`).
   * `nummer` erfährt, wo es hängt, und sagt, das wievielte es ist, ab 1.
   */
  schild(nummer: (wo: Matrix4) => number, bau: () => void): void {
    const vorher = this.schildNr;
    this.schildNr = nummer(this.hier);
    try { bau(); } finally { this.schildNr = vorher; }
  }
  /** Was `bau` baut, gehört im Ganzen zu der Wand oder dem Boden, wo seine Mitte liegt: das Mauerwerk mit seinen Fugen. Für sich steht es nicht, es geht mit seiner Wand. */
  zusammen(bau: () => void): void { this.eines(bau); }
  private eines(bau: () => void, fuerSich = false): void {
    if (this.offen) { bau(); return; }
    this.offen = true;
    this.stuecke.push(fuerSich);
    this.schilder.push(this.schildNr);
    try { bau(); } finally { this.offen = false; }
  }

  private ecke(p: Vector3, n: Vector3, u: number, v: number, a: Anstrich, ton: Color): number {
    const t = this.flaechen, s = SCHICHT.get(a.muster ?? 'papier')!;
    t.ort.push(p.x, p.y, p.z);
    t.farbe.push(ton.r, ton.g, ton.b);
    t.knochen.push(this.jetzt);
    t.stueck.push(this.stuecke.length - 1);
    t.mehr.normal!.werte.push(n.x, n.y, n.z);
    const kachel = s.kachel * (a.gross ?? 1);
    if (s.bild) t.mehr.uv!.werte.push(u, 1 - v);
    else if (a.quer) t.mehr.uv!.werte.push(v / kachel, u / kachel);
    // Gemalt wird von oben nach unten, gebaut von unten nach oben; ohne das Minus stünden die Blumen kopf.
    else t.mehr.uv!.werte.push(u / kachel, -v / kachel);
    t.mehr.aMuster!.werte.push(s.nummer);
    t.mehr.aLicht!.werte.push(a.licht?.[0] ?? 0, a.licht?.[1] ?? 0);
    return t.zahl - 1;
  }
  private punkt(x: number, y: number, z: number): Vector3 { return new Vector3(x, y, z).applyMatrix4(this.hier); }
  private richtung(x: number, y: number, z: number): Vector3 { return new Vector3(x, y, z).transformDirection(this.hier); }

  /** Kante als Tuscheband. */
  linie(a: readonly [number, number, number], b: readonly [number, number, number], breite = 1, farbe: string = FARBE.tinte): void { this.eines(() => this.striche(a, b, breite, farbe)); }
  private striche(a: readonly [number, number, number], b: readonly [number, number, number], breite: number, farbe: string): void {
    const t = this.linien, p = this.punkt(...a), q = this.punkt(...b), c = alsFarbe(farbe), n = t.zahl;
    for (const [v, w, s] of [[p, q, 1], [p, q, -1], [q, p, 1], [q, p, -1]] as const) {
      t.ort.push(v.x, v.y, v.z);
      t.farbe.push(c.r, c.g, c.b);
      t.knochen.push(this.jetzt);
      t.stueck.push(this.stuecke.length - 1);
      t.mehr.aEnde!.werte.push(w.x, w.y, w.z);
      t.mehr.aSeite!.werte.push(s, breite);
    }
    t.index.push(n + 1, n + 2, n + 3, n + 1, n + 3, n);
  }
  /** Buntstiftzug in der Zeichenebene (z = 0). */
  zug(punkte: readonly P2[], farbe: string, breite = 1.6, z = 0.006, zu = false): void {
    this.eines(() => { for (let i = 0; i < punkte.length - (zu ? 0 : 1); i++) {
      const a = punkte[i]!, b = punkte[(i + 1) % punkte.length]!;
      this.linie([a[0], a[1], z], [b[0], b[1], z], breite, farbe);
    } });
  }
  bogen(x: number, y: number, r: number, farbe: string, breite = 1.6, von = 0, bis = Math.PI * 2, teile = 12): void {
    this.zug(Array.from({ length: teile + 1 }, (_, i): P2 => {
      const w = von + ((bis - von) * i) / teile;
      return [x + Math.cos(w) * r, y + Math.sin(w) * r];
    }), farbe, breite);
  }

  /** Flaches Stück Papier in der Zeichenebene, Vorderseite nach +z. Umriss gegen den Uhrzeiger. */
  blatt(umriss: readonly P2[], a: Anstrich = {}, loecher: readonly (readonly P2[])[] = [], z = 0, umgedreht = false): void { this.eines(() => this.papier(umriss, a, loecher, z, umgedreht)); }
  private papier(umriss: readonly P2[], a: Anstrich, loecher: readonly (readonly P2[])[], z: number, umgedreht: boolean): void {
    const ton = alsFarbe(a.farbe ?? FARBE.weiss), n = this.richtung(0, 0, umgedreht ? -1 : 1);
    const alle = [...umriss, ...loecher.flat()];
    let [x0, y0, b, h] = [0, 0, 1, 1];
    if (SCHICHT.get(a.muster ?? 'papier')!.bild) {
      x0 = Math.min(...umriss.map((p) => p[0])); y0 = Math.min(...umriss.map((p) => p[1]));
      b = Math.max(...umriss.map((p) => p[0])) - x0; h = Math.max(...umriss.map((p) => p[1])) - y0;
    }
    const nr = alle.map(([x, y]) => this.ecke(this.punkt(x, y, z), n, (x - x0) / b, (y - y0) / h, a, ton));
    const alsV = (l: readonly P2[]): Vector2[] => l.map(([x, y]) => new Vector2(x, y));
    for (const [i, j, k] of ShapeUtils.triangulateShape(alsV(umriss), loecher.map(alsV)) as [number, number, number][]) {
      // Die Zerlegung hält sich nicht an unsere Umlaufrichtung, also je Dreieck nachsehen.
      const [p, q, r] = [alle[i]!, alle[j]!, alle[k]!];
      const links = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0;
      if (links !== umgedreht) this.flaechen.index.push(nr[i]!, nr[j]!, nr[k]!); else this.flaechen.index.push(nr[i]!, nr[k]!, nr[j]!);
    }
    const linie = a.linie ?? 0;
    if (linie > 0) for (const ring of [umriss, ...loecher]) this.zug(ring, a.linienfarbe ?? FARBE.tinte, linie, z, true);
  }

  /**
   * Ein freies ebenes Vieleck im Raum, nach außen gewölbt und gegen den Uhrzeiger, mit einer Normale für alles: daraus sind gebrochene Steine und Blätter. `licht` macht die
   * Farbe je Ecke heller oder dunkler, `versatz` rückt das Muster, sonst sähe man auf jedem Stein dieselbe Stelle davon.
   */
  facette(ecken: readonly (readonly [number, number, number])[], a: Anstrich, licht: readonly number[] | number = 1, versatz: P2 = [0, 0]): void { this.eines(() => this.vieleck(ecken, a, licht, versatz)); }
  private vieleck(ecken: readonly (readonly [number, number, number])[], a: Anstrich, licht: readonly number[] | number, [du, dv]: P2): void {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < ecken.length; i++) { const p = ecken[i]!, q = ecken[(i + 1) % ecken.length]!; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); }
    const n = this.richtung(nx, ny, nz), farbe = alsFarbe(a.farbe ?? FARBE.weiss);
    const nr = ecken.map(([x, y, z], i) => this.ecke(this.punkt(x, y, z), n, x + z + du, y + z + dv, a, farbe.clone().multiplyScalar(typeof licht === 'number' ? licht : licht[i]!)));
    for (let i = 1; i + 1 < nr.length; i++) this.flaechen.index.push(nr[0]!, nr[i]!, nr[i + 1]!);
  }

  /** Ausgeschnittene Pappe: Vorderseite bei z = 0, Rückseite bei −dicke, dazwischen die Schnittkante. */
  platte(umriss: readonly P2[], dicke: number, vorn: Anstrich, hinten: Anstrich, rand: Anstrich, loecher: readonly (readonly P2[])[] = []): void { this.eines(() => this.pappe(umriss, dicke, vorn, hinten, rand, loecher)); }
  private pappe(umriss: readonly P2[], dicke: number, vorn: Anstrich, hinten: Anstrich, rand: Anstrich, loecher: readonly (readonly P2[])[]): void {
    this.blatt(umriss, vorn, loecher);
    this.blatt(umriss, hinten, loecher, -dicke, true);
    const ton = alsFarbe(rand.farbe ?? FARBE.weiss), linie = rand.linie ?? 0;
    for (const [nr, ring] of [umriss, ...loecher].entries()) {
      const flaeche = ShapeUtils.area(ring.map(([x, y]) => new Vector2(x, y)));
      // Außen gegen, in Löchern mit dem Uhrzeiger: Dann zeigt die Kante immer ins Freie.
      const r = flaeche > 0 === (nr === 0) ? ring : [...ring].reverse();
      for (let i = 0; i < r.length; i++) {
        const [ax, ay] = r[i]!, [bx, by] = r[(i + 1) % r.length]!;
        const l = Math.hypot(bx - ax, by - ay), n = this.richtung((by - ay) / l, -(bx - ax) / l, 0);
        const e = [[ax, ay, 0, 0], [ax, ay, -dicke, 0], [bx, by, -dicke, l], [bx, by, 0, l]].map(([x, y, z, u]) =>
          this.ecke(this.punkt(x!, y!, z!), n, u!, -z!, rand, ton));
        this.flaechen.index.push(e[0]!, e[1]!, e[2]!, e[0]!, e[2]!, e[3]!);
        if (linie > 0) this.linie([ax, ay, 0], [ax, ay, -dicke], linie, rand.linienfarbe ?? FARBE.tinte);
      }
    }
  }

  /** Quader, der mit seiner Rückseite (−z) an etwas anliegt: Leiste, Schublade, Bilderrahmen. Hinten ist nichts, und nur vorn sind Kanten; das ist die Hälfte der Dreiecke. */
  brett(b: number, h: number, t: number, a: Anstrich = {}): void { this.quader(b, h, t, a, 0, undefined, true); }
  /** Quader: x und z mittig, y ab Unterkante. `schief` verzieht die Ecken wie bei Handarbeit. */
  quader(b: number, h: number, t: number, a: Anstrich = {}, schief = 0, z: () => number = () => 0.5, anliegend = false): void { this.eines(() => this.klotz(b, h, t, a, schief, z, anliegend)); }
  private klotz(b: number, h: number, t: number, a: Anstrich, schief: number, z: () => number, anliegend: boolean): void {
    const d = (): number => (z() - 0.5) * 2 * schief;
    const e = [0, 1, 2, 3, 4, 5, 6, 7].map((i): [number, number, number] => [(i & 1 ? b : -b) / 2 + d(), (i & 2 ? h : 0) + (i & 2 ? d() : 0), (i & 4 ? t : -t) / 2 + d()]);
    const seiten: [number, number, number, number, number, number, number, number, number][] = [
      [4, 5, 7, 6, 0, 0, 1, b, h], [1, 0, 2, 3, 0, 0, -1, b, h], [5, 1, 3, 7, 1, 0, 0, t, h],
      [0, 4, 6, 2, -1, 0, 0, t, h], [6, 7, 3, 2, 0, 1, 0, b, t], [0, 1, 5, 4, 0, -1, 0, b, t],
    ];
    const ton = alsFarbe(a.farbe ?? FARBE.weiss), linie = a.linie ?? 1;
    for (const [i, j, k, l, nx, ny, nz, u, v] of seiten) {
      if (anliegend && nz < 0) continue;
      const n = this.richtung(nx, ny, nz);
      const nr = ([[i, 0, 0], [j, u, 0], [k, u, v], [l, 0, v]] as const).map(([q, uu, vv]) => this.ecke(this.punkt(...e[q]!), n, uu, vv, a, ton));
      this.flaechen.index.push(nr[0]!, nr[1]!, nr[2]!, nr[0]!, nr[2]!, nr[3]!);
    }
    if (linie > 0) {
      for (const [p, q] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const) {
        if (anliegend && p < 4) continue;
        this.linie(e[p]!, e[q]!, linie, a.linienfarbe ?? FARBE.tinte);
      }
    }
  }

  /** Netz aus Ringen, geschlossen in der Spalte. Normalen aus den Nachbarn, Knicke je nach `hart`. */
  private ringe(ringe: readonly (readonly Vector3[])[], a: Anstrich, hart: number): void { this.eines(() => this.netz(ringe, a, hart)); }
  private netz(ringe: readonly (readonly Vector3[])[], a: Anstrich, hart: number): void {
    const n = ringe[0]!.length, m = ringe.length, ton = alsFarbe(a.farbe ?? FARBE.weiss);
    // Flächennormale je Viereck; entartete Vierecke an den Polen bekommen die des Nachbarn über die Mittelung.
    const fn = Array.from({ length: m - 1 }, (_, i) => Array.from({ length: n }, (_, j) => {
      const p = ringe[i]![j]!, q = ringe[i]![(j + 1) % n]!, r = ringe[i + 1]![(j + 1) % n]!, s = ringe[i + 1]![j]!;
      return new Vector3().subVectors(r, p).cross(new Vector3().subVectors(s, q)).normalize();
    }));
    const eckn = (i: number, j: number, vi: number, vj: number): Vector3 => {
      const eigen = fn[i]![j]!, s = new Vector3();
      for (const ii of [vi - 1, vi]) for (const jj of [vj - 1, vj]) {
        const f = fn[ii]?.[(jj + n) % n];
        if (f && f.dot(eigen) > hart) s.add(f);
      }
      return s.lengthSq() > 0 ? s.normalize() : eigen;
    };
    let v = 0;
    for (let i = 0; i < m - 1; i++) {
      const dv = ringe[i]![0]!.distanceTo(ringe[i + 1]![0]!);
      let u = 0;
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n, [p, q, r, s] = [ringe[i]![j]!, ringe[i]![k]!, ringe[i + 1]![k]!, ringe[i + 1]![j]!];
        const du = Math.max(p.distanceTo(q), r.distanceTo(s));
        const nr = [
          this.ecke(p, eckn(i, j, i, j), u, v, a, ton), this.ecke(q, eckn(i, j, i, j + 1), u + du, v, a, ton),
          this.ecke(r, eckn(i, j, i + 1, j + 1), u + du, v + dv, a, ton), this.ecke(s, eckn(i, j, i + 1, j), u, v + dv, a, ton),
        ];
        if (p.distanceToSquared(q) > 1e-10) this.flaechen.index.push(nr[0]!, nr[1]!, nr[2]!);
        if (r.distanceToSquared(s) > 1e-10) this.flaechen.index.push(nr[0]!, nr[2]!, nr[3]!);
        u += du;
      }
      v += dv;
    }
    const linie = a.linie ?? 1;
    if (linie <= 0) return;
    // Hülle für den Umriss: geteilte Ecken mit gemittelter Normale, damit sie nirgends aufreißt.
    const t = this.linien, basis = t.zahl, c = alsFarbe(a.linienfarbe ?? FARBE.tinte);
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
      const s = new Vector3();
      for (const ii of [i - 1, i]) for (const jj of [j - 1, j]) { const f = fn[ii]?.[(jj + n) % n]; if (f) s.add(f); }
      if (s.lengthSq() < 1e-8) s.set(0, 1, 0);
      const p = ringe[i]![j]!;
      t.ort.push(p.x, p.y, p.z);
      t.farbe.push(c.r, c.g, c.b);
      t.knochen.push(this.jetzt);
      t.stueck.push(this.stuecke.length - 1);
      t.mehr.aEnde!.werte.push(s.x, s.y, s.z);
      t.mehr.aSeite!.werte.push(0, linie);
    }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, p = basis + i * n + j, q = basis + i * n + k, r = q + n, s = p + n;
      t.index.push(p, r, q, p, s, r);
    }
  }

  /** Drehkörper um die y-Achse. Profil von unten außen nach oben: [Radius, Höhe]. */
  drehkoerper(profil: readonly P2[], ecken: number, a: Anstrich = {}, hart = 0.72): void {
    this.ringe(profil.map(([r, y]) => Array.from({ length: ecken }, (_, j) => {
      const w = -(j / ecken) * Math.PI * 2;
      return this.punkt(Math.cos(w) * r, y, Math.sin(w) * r);
    })), a, hart);
  }
  kugel(r: number, ecken: number, a: Anstrich = {}, ry = r): void {
    const n = Math.max(4, Math.round(ecken * 0.6));
    this.drehkoerper(Array.from({ length: n + 1 }, (_, i): P2 => {
      const w = -Math.PI / 2 + (i / n) * Math.PI;
      return [Math.max(0, Math.cos(w)) * r, Math.sin(w) * ry];
    }), ecken, a, -1);
  }
  /** Gepolstertes: ein Umriss (gegen den Uhrzeiger, von oben gesehen, oben ist −z), je Stufe um seine Mitte vergrößert und in dieser Höhe. */
  polster(umriss: readonly P2[], stufen: readonly (readonly [anteil: number, y: number])[], a: Anstrich = {}, hart = 0.2): void {
    this.ringe(stufen.map(([g, y]) => umriss.map(([x, z]) => this.punkt(x * g, y, -z * g))), a, hart);
  }
  /** Haut über freie Querschnitte, etwa für einen Schuh. Jeder Ring hat gleich viele Punkte und läuft gleich herum: vom ersten zum letzten geschaut mit dem Uhrzeiger. */
  haut(ringe: readonly (readonly (readonly [number, number, number])[])[], a: Anstrich = {}, hart = 0.3): void { this.ringe(ringe.map((r) => r.map((q) => this.punkt(...q))), a, hart); }
  /** Schlauch entlang einer Punktreihe; der Radius darf sich ändern. */
  schlauch(punkte: readonly (readonly [number, number, number])[], radius: number | ((t: number) => number), ecken: number, a: Anstrich = {}): void {
    const p = punkte.map((q) => this.punkt(...q)), dreh = new Quaternion(), hoch = new Vector3(0, 1, 0);
    let alt = hoch.clone();
    const ringe = p.map((q, i) => {
      const r = new Vector3().subVectors(p[Math.min(p.length - 1, i + 1)]!, p[Math.max(0, i - 1)]!).normalize();
      dreh.premultiply(new Quaternion().setFromUnitVectors(alt, r));
      alt = r;
      const w = typeof radius === 'number' ? radius : radius(i / (p.length - 1));
      return Array.from({ length: ecken }, (_, j) => {
        const g = -(j / ecken) * Math.PI * 2;
        return new Vector3(Math.cos(g) * w, 0, Math.sin(g) * w).applyQuaternion(dreh).add(q);
      });
    });
    this.ringe([ringe[0]!.map(() => p[0]!), ...ringe, ringe[0]!.map(() => p[p.length - 1]!)], a, 0.3);
  }

  /** Klebestreifen mit gezackten Enden, in der Zeichenebene um (x, y). */
  streifen(x: number, y: number, laenge: number, breite: number, dreh: number, z = 0.012, farbe: string = FARBE.band): void {
    this.bei(new Matrix4().makeRotationZ(dreh).setPosition(x, y, 0), () => {
      const l = laenge / 2, b = breite / 2, k = breite * 0.14;
      this.blatt([[-l, -b], [l, -b], [l - k, -b / 3], [l + k, b / 3], [l, b], [-l, b], [-l + k, b / 3], [-l - k, -b / 3]], { farbe, muster: 'band', linie: 0.55, linienfarbe: FARBE.pappeTief }, [], z);
    });
  }

  /** Weicher Fleck in der Zeichenebene, `b` und `h` sind halbe Maße. */
  fleck(form: number, b: number, h: number, farbe: string, tag: number, nacht: number, schub = 0): void { this.eines(() => this.hauch(form, b, h, farbe, tag, nacht, schub)); }
  private hauch(form: number, b: number, h: number, farbe: string, tag: number, nacht: number, schub: number): void {
    const t = this.flecken, c = alsFarbe(farbe), n = t.zahl;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const p = this.punkt(u * b + v * schub, v * h, 0);
      t.ort.push(p.x, p.y, p.z);
      t.farbe.push(c.r, c.g, c.b);
      t.knochen.push(this.jetzt);
      t.stueck.push(this.stuecke.length - 1);
      t.mehr.uv!.werte.push(u, v);
      t.mehr.aLicht!.werte.push(tag, nacht);
      t.mehr.aMass!.werte.push(b, h, form);
    }
    t.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  /**
   * Alles in drei Netze. Mit Gelenken hängen sie an einem gemeinsamen Skelett. `ohneBis` lässt alle Tuschebänder bis zu
   * dieser Breite weg: Am Handy sind sie schmaler als ein Bildpunkt und kosten trotzdem zwei Dreiecke je Strich.
   * `satz`: Mehrere Bastler können sich die Werkstoffe teilen; wer ihn mitbringt, entsorgt ihn auch.
   * `ortsfest`: Gelenke, die nichts verschieben, höchstens in der Höhe stauchen. Was daran hängt, lässt `siehe` stückweise weg, wenn es
   * nicht im Bild ist. `bereiche`: Gelenke, die sich bewegen, aber nie aus dieser Säule heraus; für sie gilt dasselbe.
   */
  fertig(eltern: Object3D, guete: Guete, ohneBis = 0, satz?: Stoffsatz, ortsfest: Iterable<Bone> = [], bereiche: Iterable<readonly [Bone, Saeule]> = []): Fertig {
    if (ohneBis > 0) {
      const { index, mehr } = this.linien, seite = mehr.aSeite!.werte;
      this.linien.index = index.filter((_, i) => { const e = index[i - (i % 3)]! * 2; return seite[e] === 0 || seite[e + 1]! > ohneBis; });
    }
    const beweglich = this.knochen.length > 0, eigen = satz ? null : new Stoffsatz(guete), { stoffe, uniformen } = satz ?? eigen!;
    const toepfe = [this.flaechen, this.linien, this.flecken], mass = vermiss(toepfe, this.stuecke, this.schilder), geometrien = toepfe.map((t) => t.geometrie(beweglich, mass));
    // Die Teile stehen schon in den Maßen ihres Gelenks, also ist jede Bindelage die Einheit.
    const skelett = beweglich ? new Skeleton(this.knochen, this.knochen.map(() => new Matrix4())) : null;
    if (skelett) eltern.add(...this.knochen);
    // Durchscheinendes mit zwei Seiten malt three sonst in zwei Gängen und sucht dafür je Bild zweimal das Programm neu. Flache Flecken brauchen das nicht, und der zweite Abschnitt (`rest`) käme nur einmal.
    for (const s of stoffe as readonly (Material | undefined)[]) if (s?.transparent) s.forceSinglePass = true;
    const netze = geometrien.map((g, i) => {
      const m = skelett ? new SkinnedMesh(g, stoffe[i]) : new Mesh(g, stoffe[i]);
      if (skelett) (m as SkinnedMesh).bind(skelett, new Matrix4());
      m.name = ['flaechen', 'linien', 'flecken'][i]!;
      m.castShadow = m.receiveShadow = i === 0;
      // Die Hülle eines wachsenden Hauses stimmt nie; und Tipps rechnet die Szene selbst gegen den Boden.
      m.frustumCulled = false;
      m.raycast = () => {};
      eltern.add(m);
      return m;
    });
    // Linien nach den Flächen: Verdeckte Tusche muss die Grafikkarte dann gar nicht erst malen.
    netze[1]!.renderOrder = 1;
    const nummer = new Map(this.knochen.map((b, i) => [b, i])), alsNummern = (l: Iterable<Bone>): Set<number> => new Set([...l].map((b) => nummer.get(b)!));
    const fest = alsNummern(ortsfest), raum = new Map([...bereiche].map(([b, s]) => [nummer.get(b)!, s])), listen = toepfe.map((t, i) => new Dreiecksliste(t, geometrien[i]!, fest, raum, i === 0 && guete === 'hoch'));
    const [flaechen] = listen;
    netze.forEach((m, i) => { m.onAfterRender = (maler) => { listen[i]!.rest(maler); }; });
    netze[0]!.onBeforeShadow = () => { flaechen!.zeige(true); };
    netze[0]!.onAfterShadow = (maler) => { flaechen!.rest(maler as unknown as WebGLRenderer); flaechen!.zeige(false); };
    let weg = false, vorher = '', nicht: ReadonlySet<number> = new Set(), ohne: ReadonlySet<number> = new Set(), weit: ReadonlySet<number> = new Set();
    return {
      netze, uniformen,
      verstecke(teile, schattenlos = [], fern = []) {
        nicht = alsNummern(teile); ohne = alsNummern(schattenlos); weit = alsNummern(fern);
        const jetzt = [nicht, ohne, weit].map((l) => [...l].join()).join('|');
        if (jetzt === vorher) return;
        vorher = jetzt;
        for (const l of listen) l.ordne(nicht, ohne, weit);
      },
      siehe(blick) { for (const l of listen) if (l.siehe(blick)) l.ordne(nicht, ohne, weit); },
      entsorgen() {
        if (weg) return;
        weg = true;
        for (const g of geometrien) g.dispose();
        skelett?.dispose();
        eigen?.entsorgen();
      },
    };
  }
}

/** Kantenlänge der Stücke, in die Ortsfestes zerfällt. Kleinere sparen mehr Dreiecke, müssen aber öfter neu sortiert werden. */
const STUECK = 6;
/** Unten und oben getrennt: Hinter der Pappe des Schuhkartons schaut von einem großen Möbel nur der obere Teil hervor. */
const GESCHOSS = 3;
/** So viel mehr als das Bild gilt als sichtbar, und so weit reicht ein Schatten von außen hinein. */
const RESERVE = 0.6, SCHATTENWEIT = 4;
/** Kürzere Striche sind von weitem nur noch ein paar Bildpunkte lang und kosten doch zwei Dreiecke. */
const KURZ = 0.3;
interface Stueck { b: number; von: number; bis: number; kurz: boolean; kugel: Sphere | null; saeule: Saeule | null; /** 0 gar nicht, 1 nur sein Schatten, 2 Bild und Schatten, 3 nur Bild. */ da: 0 | 1 | 2 | 3 }
/** Abschnitte der Dreiecksliste, die gezeichnet werden: ab welcher Stelle und wie viele Ecken. */
class Abschnitte {
  mal = 0;
  private readonly ab: Int32Array;
  private readonly zahl: Int32Array;
  /** Dasselbe in Byte, wie es die Grafikkarte will. */
  private readonly byte: Int32Array;
  constructor(hoechstens: number, private readonly breite: number) { this.ab = new Int32Array(hoechstens); this.zahl = new Int32Array(hoechstens); this.byte = new Int32Array(hoechstens); }
  leere(): void { this.mal = 0; }
  nimm(von: number, bis: number): void {
    const n = this.mal;
    if (n && this.ab[n - 1]! + this.zahl[n - 1]! === von) { this.zahl[n - 1]! += bis - von; return; }
    this.ab[n] = von; this.byte[n] = von * this.breite; this.zahl[n] = bis - von; this.mal++;
  }
  /** Den ersten zeichnet three selbst. */
  setze(g: BufferGeometry): void { if (this.mal) g.setDrawRange(this.ab[0]!, this.zahl[0]!); else g.setDrawRange(0, 0); }
  /** Und gleich danach, solange noch alles eingestellt ist, den Rest in einem einzigen Aufruf. */
  rest(maler: WebGLRenderer): void {
    const mal = this.mal - 1;
    if (mal < 1) return;
    const gl = maler.getContext(), art = this.breite === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, viele = maler.extensions.get('WEBGL_multi_draw') as { multiDrawElementsWEBGL(modus: number, zahl: Int32Array, zahlAb: number, art: number, ab: Int32Array, abAb: number, mal: number): void } | null;
    if (viele) viele.multiDrawElementsWEBGL(gl.TRIANGLES, this.zahl, 1, art, this.byte, 1, mal);
    else for (let i = 1; i <= mal; i++) gl.drawElements(gl.TRIANGLES, this.zahl[i]!, art, this.byte[i]!);
    let n = 0;
    for (let i = 1; i <= mal; i++) n += this.zahl[i]!;
    maler.info.update(n, gl.TRIANGLES, 1);
  }
  *stellen(): Iterable<number> { for (let i = 0; i < this.mal; i++) for (let j = 0; j < this.zahl[i]!; j++) yield this.ab[i]! + j; }
}
/** Spalten und Zeilen ineinander verzahnt: Was im Haus beieinanderliegt, liegt dann auch in der Liste beieinander und ist mit wenigen Abschnitten gesagt. */
function verzahnt(x: number, z: number): number {
  let n = 0;
  for (let i = 0; i < 8; i++) n |= (((x + 128) >> i) & 1) << (2 * i) | (((z + 128) >> i) & 1) << (2 * i + 1);
  return n;
}
const LISTEN = new WeakMap<BufferGeometry, Dreiecksliste>();
/** Welche Ecken von dieser Geometrie gerade ins Bild kommen, je drei ein Dreieck. Für Proben; `drawRange` allein sagt nur den ersten Abschnitt. */
export function gezeichneteEcken(g: BufferGeometry): number[] {
  // Ohne Eckenliste kommen die Ecken der Reihe nach.
  const index = g.index, l = LISTEN.get(g), alle = index?.count ?? g.getAttribute('position').count;
  return l ? l.ecken() : Array.from({ length: Math.min(alle - g.drawRange.start, g.drawRange.count) }, (_, i) => index ? index.getX(g.drawRange.start + i) : g.drawRange.start + i);
}
/**
 * Die Dreiecke eines Netzes nach Gelenken und Orten, damit sich ganze Teile herausnehmen lassen. Die Liste selbst geht nur einmal zur Grafikkarte und
 * bleibt, wie sie ist; was im Bild ist, sagen Abschnitte darin. Früher wurde sie bei jeder Drehung der Kamera neu geschrieben und ganz
 * hochgeladen, im Durchgang vom Bad zur Garage fünf Megabyte je Bild: Daran ruckelte es auf Handys.
 */
class Dreiecksliste {
  private readonly stuecke: Stueck[] = [];
  private readonly bild: Abschnitte;
  private readonly schatten: Abschnitte;
  private jetzt: Abschnitte;
  constructor(t: Topf, private readonly g: BufferGeometry, ortsfest: ReadonlySet<number>, bereiche: ReadonlyMap<number, Saeule>, private readonly wirft: boolean) {
    const seite = t.mehr.aSeite?.werte, ende = t.mehr.aEnde?.werte, gruppen = new Map<string, { b: number; kurz: boolean; platz: number; index: number[]; kiste: Box3 | null }>(), p = [new Vector3(), new Vector3(), new Vector3()], kiste = new Box3();
    for (let i = 0; i < t.index.length; i += 3) {
      const drei = [t.index[i]!, t.index[i + 1]!, t.index[i + 2]!], b = t.knochen[drei[0]!]!;
      let wo = `${b}`, um: Box3 | null = null, platz = -1;
      if (ortsfest.has(b)) {
        kiste.setFromPoints(p.map((v, j) => v.fromArray(t.ort, drei[j]! * 3)));
        // Was größer ist als ein Stück, Wände und Böden, bleibt immer da: Es sind wenige Dreiecke.
        if (kiste.max.x - kiste.min.x < STUECK && kiste.max.z - kiste.min.z < STUECK) {
          const x = Math.floor((kiste.min.x + kiste.max.x) / 2 / STUECK), z = Math.floor((kiste.min.z + kiste.max.z) / 2 / STUECK), auf = kiste.max.y > GESCHOSS ? 1 : 0;
          um = kiste; wo += `,${x},${z},${auf}`; platz = verzahnt(x, z) * 2 + auf;
        }
      }
      const e0 = drei[0]! * 3, kurz = !!seite && !!ende && seite[drei[0]! * 2] !== 0 && Math.hypot(t.ort[e0]! - ende[e0]!, t.ort[e0 + 1]! - ende[e0 + 1]!, t.ort[e0 + 2]! - ende[e0 + 2]!) < KURZ;
      if (kurz) wo += 'k';
      let e = gruppen.get(wo);
      if (!e) gruppen.set(wo, (e = { b, kurz, platz, index: [], kiste: um && new Box3() }));
      e.index.push(...drei);
      if (um) e.kiste!.union(um);
    }
    const liste = g.index!.array as Uint16Array | Uint32Array;
    let n = 0;
    for (const { b, kurz, index, kiste: k } of [...gruppen.values()].sort((a, b) => +a.kurz - +b.kurz || a.platz - b.platz)) {
      liste.set(index, n);
      // Gestauchtes rutscht zum Boden; der gehört deshalb immer dazu.
      if (k) k.min.y = Math.min(0, k.min.y);
      const saeule = k ? { x: (k.min.x + k.max.x) / 2, z: (k.min.z + k.max.z) / 2, weit: Math.hypot(k.max.x - k.min.x, k.max.z - k.min.z) / 2 + RESERVE, oben: k.max.y + 0.1 } : bereiche.get(b) ?? null;
      const kugel = k ? k.getBoundingSphere(new Sphere()) : saeule && new Sphere(new Vector3(saeule.x, saeule.oben / 2, saeule.z), Math.hypot(saeule.weit, saeule.oben / 2));
      this.stuecke.push({ b, kurz, von: n, bis: n += index.length, kugel, saeule, da: 2 });
    }
    this.jetzt = this.bild = new Abschnitte(this.stuecke.length, liste.BYTES_PER_ELEMENT);
    this.schatten = new Abschnitte(this.stuecke.length, liste.BYTES_PER_ELEMENT);
    LISTEN.set(g, this);
    this.ordne(new Set(), new Set(), new Set());
  }
  /** Stellt fest, was im Bild ist. Liefert, ob sich daran etwas geändert hat. */
  siehe({ blick, frei, nah }: Blick): boolean {
    let neu = false;
    for (const s of this.stuecke) if (s.kugel) {
      const r = s.kugel.radius, dicht = nah(s.kugel), offen = !(s.kurz && !dicht) && frei(s.saeule!), wirft = this.wirft && dicht;
      s.kugel.radius = r + RESERVE;
      let da: Stueck['da'] = offen && blick.intersectsSphere(s.kugel) ? (wirft ? 2 : 3) : 0;
      if (da === 0 && offen && wirft) { s.kugel.radius = r + SCHATTENWEIT; if (blick.intersectsSphere(s.kugel)) da = 1; }
      s.kugel.radius = r;
      if (da !== s.da) { s.da = da; neu = true; }
    }
    return neu;
  }
  ordne(nicht: ReadonlySet<number>, schattenlos: ReadonlySet<number>, fern: ReadonlySet<number>): void {
    this.bild.leere(); this.schatten.leere();
    for (const { b, kurz, von, bis, da } of this.stuecke) {
      if (da === 0 || nicht.has(b) || (kurz && fern.has(b))) continue;
      if (da !== 1) this.bild.nimm(von, bis);
      if (da !== 3 && !schattenlos.has(b)) this.schatten.nimm(von, bis);
    }
    this.zeige(false);
  }
  zeige(schatten: boolean): void { this.jetzt = schatten ? this.schatten : this.bild; this.jetzt.setze(this.g); }
  rest(maler: WebGLRenderer): void { this.jetzt.rest(maler); }
  ecken(): number[] { return Array.from(this.jetzt.stellen(), (i) => this.g.index!.getX(i)); }
}

/** Die drei Werkstoffe samt Mustern. */
export class Stoffsatz {
  readonly uniformen: Uniformen = { uTag: { value: 1 }, uZeit: { value: 0 } };
  readonly stoffe: readonly Material[];
  private readonly verlauf = stufen();
  private weg = false;
  constructor(private readonly guete: Guete) {
    this.stoffe = [flaechenstoff(hole(guete), this.verlauf, this.uniformen), linienstoff(this.uniformen), fleckenstoff(this.uniformen)];
  }
  entsorgen(): void {
    if (this.weg) return;
    this.weg = true;
    for (const s of this.stoffe) s.dispose();
    this.verlauf.dispose();
    gibZurueck(this.guete);
  }
}

/** Ein Teil des Hauses, wie es im Grundriss steht, und wie hoch es ragt. */
export interface Saeule { x: number; z: number; weit: number; oben: number }
/** `frei`: Verdeckt es keine Wand? `nah`: So nah, dass man seinen Schatten und die kurzen Striche vermisste? */
export interface Blick { blick: Frustum; frei: (s: Saeule) => boolean; nah: (k: Sphere) => boolean }
export interface Fertig {
  netze: Mesh[];
  uniformen: Uniformen;
  /** Was an diesen Gelenken hängt, wird gar nicht erst gezeichnet; was an `schattenlos` hängt, wirft keinen Schatten; `fern` steht ohne seine kurzen Striche da. Nur bei Änderung rufen. */
  verstecke: (teile: Iterable<Bone>, schattenlos?: Iterable<Bone>, fern?: Iterable<Bone>) => void;
  /** Lässt weg, was an ortsfesten Gelenken oder solchen mit Bereich hängt und von hier aus nicht zu sehen ist. */
  siehe: (blick: Blick) => void;
  entsorgen: () => void;
}
/** Für Modelle mit eigenen Werkstoffen: dieselben Muster. Wer sie holt, gibt sie auch zurück. */
export const musterbild = { hole, gibZurueck };
