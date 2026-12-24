/**
 * Bastelkasten für Arena und Schreibtisch: Farben, gemalte Muster, Werkstoffe und der `Bastler`, der alles
 * in drei Netze legt.
 *
 * Warum drei Netze: Wände, Plattformen, Klebeband, Tassen und Geschenke wären einzeln weit über hundert
 * Zeichenaufrufe, am Handy sind für das GANZE Bild sechzig erlaubt. So sind es je Modell drei:
 *   1. Flächen, mit Farbe an den Ecken und einem Muster aus einer Texturreihe,
 *   2. Tuschelinien, 3. weiche Flecken (Kontaktschatten, Mondlicht, Lampenschein).
 * Bewegliche Teile hängen starr an Knochen, damit sie trotzdem im selben Netz bleiben.
 */
import {
  AddEquation, BackSide, Bone, BufferGeometry, Color, CustomBlending, DataArrayTexture, DataTexture, DoubleSide, Float32BufferAttribute,
  Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshToonMaterial, OneFactor, OneMinusSrcAlphaFactor, Quaternion,
  RedFormat, RepeatWrapping, SRGBColorSpace, ShaderMaterial, ShapeUtils, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector2,
  Vector3, type Material,
} from 'three';

export type Guete = 'hoch' | 'niedrig';

export const FARBE = {
  papier: '#efe6d2', tinte: '#2d2a32', blaugrau: '#5f97a8', blattgruen: '#a9cf8f',
  terrakotta: '#c2604f', senf: '#dba63c', pflaume: '#7a3358', creme: '#fbf7ec',
  // Stufen für Pappe, Holz und Klebeband; alles Übrige kommt aus den acht Grundfarben.
  pappe: '#cda06c', pappeHell: '#dcb684', pappeTief: '#a87b4e', holz: '#dfb981', holzTief: '#b98a55',
  band: '#ecd9a2', weiss: '#ffffff', loch: '#3a2c2a', lampe: '#ffd08a', laub: '#6f9f63', laubTief: '#527f55',
} as const;

/** Fester Zufall: Die Schachtel soll schief gebastelt sein, aber auf jedem Gerät gleich schief. */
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
  { name: 'wohnen', kachel: 1.5, grund: '#cfe2bb', male(c, z) {
    c.fillStyle = '#c0d9a9'; c.fillRect(0, 0, 0.25, 1); c.fillRect(0.5, 0, 0.25, 1);
    schraffur(c, z, '#a9c794', 24, 0.006);
    for (const [x, y] of [[0.125, 0.2], [0.375, 0.7], [0.625, 0.2], [0.875, 0.7]] as const) {
      strich(c, '#6d9a63', 0.012, x, y + 0.1, x, y - 0.06);
      rund(c, '#7fae70', x - 0.035, y + 0.03, 0.036, 0.017, 0.7); rund(c, '#7fae70', x + 0.035, y + 0.03, 0.036, 0.017, -0.7);
      rund(c, '#c2604f', x, y - 0.075, 0.03); rund(c, '#fbf7ec', x, y - 0.075, 0.011);
    }
  } },
  { name: 'schlafen', kachel: 1.7, grund: '#7fabb9', male(c, z) {
    schraffur(c, z, '#6c9aaa', 40, 0.01);
    for (const [x, y, r, g] of [[0.2, 0.2, 0.055, 1], [0.7, 0.36, 0.075, 0], [0.34, 0.68, 0.075, 0], [0.84, 0.84, 0.055, 1], [0.52, 0.06, 0.03, 0], [0.06, 0.5, 0.03, 1], [0.6, 0.6, 0.03, 1]] as const) {
      stern(c, g ? '#fbf7ec' : '#ecc76c', x, y, r, z() * 0.8 - 0.4);
    }
  } },
  { name: 'kueche', kachel: 1.2, grund: '#f7e9c4', male(c, z) {
    c.fillStyle = '#eccb80';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) c.fillRect(i / 4, j / 4, 0.25, 0.25);
    schraffur(c, z, '#dba63c', 22, 0.006);
    for (let i = 0; i < 4; i++) { c.globalAlpha = 0.6; strich(c, '#fffaf0', 0.012, i / 4, -0.1, i / 4, 1.1); strich(c, '#fffaf0', 0.012, -0.1, i / 4, 1.1, i / 4); }
    c.globalAlpha = 1;
    rund(c, '#c2604f', 0.375, 0.375, 0.045); rund(c, '#c2604f', 0.875, 0.875, 0.045);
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
  { name: 'karo', kachel: 0.8, grund: '#fbf7ec', male(c, z) {
    c.fillStyle = '#2d2a32'; c.fillRect(0, 0, 0.5, 0.5); c.fillRect(0.5, 0.5, 0.5, 0.5);
    schraffur(c, z, '#8d8478', 14, 0.008);
  } },
  { name: 'matte', kachel: 2, grund: '#ffffff', male(c) {
    c.globalAlpha = 0.55;
    strich(c, '#ffffff', 0.02, 0, -0.1, 0, 1.1); strich(c, '#ffffff', 0.02, 1, -0.1, 1, 1.1);
    c.globalAlpha = 0.4;
    for (let i = 0; i < 4; i++) { strich(c, '#d6e4dc', 0.009, i / 4, -0.1, i / 4, 1.1); strich(c, '#d6e4dc', 0.009, -0.1, i / 4, 1.1, i / 4); }
    c.globalAlpha = 1;
  } },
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
];
export type Muster = 'papier' | 'dielen' | 'pappe' | 'welle' | 'stift' | 'wohnen' | 'schlafen' | 'kueche' | 'band' | 'stoff' | 'tischholz' | 'karo' | 'matte' | 'wirDrei' | 'herz' | 'heftseite';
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
      for (let k = 0; k < (s.bild || s.name === 'karo' || s.name === 'wohnen' || s.name === 'kueche' || s.name === 'welle' ? 1 : 9); k++) {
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

/** Haus und Tisch teilen sich die Muster; das letzte Modell räumt sie weg. */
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
      .replace('#include <common>', '#include <common>\nattribute float aMuster;\nattribute vec2 aLicht;\nvarying vec3 vMuster;\nvarying vec2 vEigen;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMuster = vec3(uv, aMuster);\nvEigen = aLicht;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uMuster;\nuniform float uTag;\nvarying vec3 vMuster;\nvarying vec2 vEigen;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= texture(uMuster, vec3(vMuster.xy, floor(vMuster.z + 0.5))).rgb;')
      // Nachts ein kühler Grundschein: Am Handy in heller Umgebung ginge das Zimmer sonst im Schwarz unter.
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (mix(vEigen.y, vEigen.x, uTag) + (1.0 - uTag) * vec3(0.075, 0.095, 0.16));');
  };
  m.customProgramCacheKey = () => 'schuhkarton-haus-flaeche';
  return m;
}

const LAGE_GLSL = /* glsl */ `
  mat4 lage = modelViewMatrix;
  #ifdef USE_SKINNING
    lage = modelViewMatrix * bindMatrixInverse * getBoneMatrix(skinIndex.x) * bindMatrix;
  #endif`;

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
      attribute vec3 aEnde;
      attribute vec2 aSeite;
      varying vec3 vFarbe;
      void main() {
        ${LAGE_GLSL}
        vFarbe = color;
        vec4 p = lage * vec4(position, 1.0);
        float breite = clamp(-p.z * 0.002, 0.01, 0.045) * aSeite.y;
        if (aSeite.x == 0.0) {
          p.xyz += normalize(mat3(lage) * aEnde) * breite;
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
          // Ein Hauch zur Kamera hin, sonst flimmert die halbe Linie in der Fläche.
          p.xyz *= 1.0 - min(0.2, 0.012 / max(0.05, -p.z) + 0.0012);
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
  index: number[] = [];
  readonly mehr: Record<string, { groesse: number; werte: number[] }> = {};
  constructor(...felder: [string, number][]) { for (const [n, g] of felder) this.mehr[n] = { groesse: g, werte: [] }; }
  get zahl(): number { return this.ort.length / 3; }
  geometrie(beweglich: boolean): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.ort, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.farbe, 3));
    for (const [n, f] of Object.entries(this.mehr)) g.setAttribute(n, new Float32BufferAttribute(f.werte, f.groesse));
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

export class Bastler {
  private readonly flaechen = new Topf(['normal', 3], ['uv', 2], ['aMuster', 1], ['aLicht', 2]);
  private readonly linien = new Topf(['aEnde', 3], ['aSeite', 2]);
  private readonly flecken = new Topf(['uv', 2], ['aLicht', 2], ['aMass', 3]);
  private readonly knochen: Bone[] = [];
  private hier = new Matrix4();
  private jetzt = 0;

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

  private ecke(p: Vector3, n: Vector3, u: number, v: number, a: Anstrich, ton: Color): number {
    const t = this.flaechen, s = SCHICHT.get(a.muster ?? 'papier')!;
    t.ort.push(p.x, p.y, p.z);
    t.farbe.push(ton.r, ton.g, ton.b);
    t.knochen.push(this.jetzt);
    t.mehr.normal!.werte.push(n.x, n.y, n.z);
    if (s.bild) t.mehr.uv!.werte.push(u, 1 - v);
    else if (a.quer) t.mehr.uv!.werte.push(v / s.kachel, u / s.kachel);
    // Gemalt wird von oben nach unten, gebaut von unten nach oben; ohne das Minus stünden die Blumen kopf.
    else t.mehr.uv!.werte.push(u / s.kachel, -v / s.kachel);
    t.mehr.aMuster!.werte.push(s.nummer);
    t.mehr.aLicht!.werte.push(a.licht?.[0] ?? 0, a.licht?.[1] ?? 0);
    return t.zahl - 1;
  }
  private punkt(x: number, y: number, z: number): Vector3 { return new Vector3(x, y, z).applyMatrix4(this.hier); }
  private richtung(x: number, y: number, z: number): Vector3 { return new Vector3(x, y, z).transformDirection(this.hier); }

  /** Kante als Tuscheband. */
  linie(a: readonly [number, number, number], b: readonly [number, number, number], breite = 1, farbe: string = FARBE.tinte): void {
    const t = this.linien, p = this.punkt(...a), q = this.punkt(...b), c = alsFarbe(farbe), n = t.zahl;
    for (const [v, w, s] of [[p, q, 1], [p, q, -1], [q, p, 1], [q, p, -1]] as const) {
      t.ort.push(v.x, v.y, v.z);
      t.farbe.push(c.r, c.g, c.b);
      t.knochen.push(this.jetzt);
      t.mehr.aEnde!.werte.push(w.x, w.y, w.z);
      t.mehr.aSeite!.werte.push(s, breite);
    }
    t.index.push(n + 1, n + 2, n + 3, n + 1, n + 3, n);
  }
  /** Buntstiftzug in der Zeichenebene (z = 0). */
  zug(punkte: readonly P2[], farbe: string, breite = 1.6, z = 0.006, zu = false): void {
    for (let i = 0; i < punkte.length - (zu ? 0 : 1); i++) {
      const a = punkte[i]!, b = punkte[(i + 1) % punkte.length]!;
      this.linie([a[0], a[1], z], [b[0], b[1], z], breite, farbe);
    }
  }
  bogen(x: number, y: number, r: number, farbe: string, breite = 1.6, von = 0, bis = Math.PI * 2, teile = 12): void {
    this.zug(Array.from({ length: teile + 1 }, (_, i): P2 => {
      const w = von + ((bis - von) * i) / teile;
      return [x + Math.cos(w) * r, y + Math.sin(w) * r];
    }), farbe, breite);
  }

  /** Flaches Stück Papier in der Zeichenebene, Vorderseite nach +z. Umriss gegen den Uhrzeiger. */
  blatt(umriss: readonly P2[], a: Anstrich = {}, loecher: readonly (readonly P2[])[] = [], z = 0, umgedreht = false): void {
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

  /** Ausgeschnittene Pappe: Vorderseite bei z = 0, Rückseite bei −dicke, dazwischen die Schnittkante. */
  platte(umriss: readonly P2[], dicke: number, vorn: Anstrich, hinten: Anstrich, rand: Anstrich, loecher: readonly (readonly P2[])[] = []): void {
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

  /** Quader: x und z mittig, y ab Unterkante. `schief` verzieht die Ecken wie bei Handarbeit. */
  quader(b: number, h: number, t: number, a: Anstrich = {}, schief = 0, z: () => number = () => 0.5): void {
    const d = (): number => (z() - 0.5) * 2 * schief;
    const e = [0, 1, 2, 3, 4, 5, 6, 7].map((i): [number, number, number] => [(i & 1 ? b : -b) / 2 + d(), (i & 2 ? h : 0) + (i & 2 ? d() : 0), (i & 4 ? t : -t) / 2 + d()]);
    const seiten: [number, number, number, number, number, number, number, number, number][] = [
      [4, 5, 7, 6, 0, 0, 1, b, h], [1, 0, 2, 3, 0, 0, -1, b, h], [5, 1, 3, 7, 1, 0, 0, t, h],
      [0, 4, 6, 2, -1, 0, 0, t, h], [6, 7, 3, 2, 0, 1, 0, b, t], [0, 1, 5, 4, 0, -1, 0, b, t],
    ];
    const ton = alsFarbe(a.farbe ?? FARBE.weiss), linie = a.linie ?? 1;
    for (const [i, j, k, l, nx, ny, nz, u, v] of seiten) {
      const n = this.richtung(nx, ny, nz);
      const nr = ([[i, 0, 0], [j, u, 0], [k, u, v], [l, 0, v]] as const).map(([q, uu, vv]) => this.ecke(this.punkt(...e[q]!), n, uu, vv, a, ton));
      this.flaechen.index.push(nr[0]!, nr[1]!, nr[2]!, nr[0]!, nr[2]!, nr[3]!);
    }
    if (linie > 0) {
      for (const [p, q] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const) {
        this.linie(e[p]!, e[q]!, linie, a.linienfarbe ?? FARBE.tinte);
      }
    }
  }

  /** Netz aus Ringen, geschlossen in der Spalte. Normalen aus den Nachbarn, Knicke je nach `hart`. */
  private ringe(ringe: readonly (readonly Vector3[])[], a: Anstrich, hart: number): void {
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
  fleck(form: number, b: number, h: number, farbe: string, tag: number, nacht: number, schub = 0): void {
    const t = this.flecken, c = alsFarbe(farbe), n = t.zahl;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const p = this.punkt(u * b + v * schub, v * h, 0);
      t.ort.push(p.x, p.y, p.z);
      t.farbe.push(c.r, c.g, c.b);
      t.knochen.push(this.jetzt);
      t.mehr.uv!.werte.push(u, v);
      t.mehr.aLicht!.werte.push(tag, nacht);
      t.mehr.aMass!.werte.push(b, h, form);
    }
    t.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  /**
   * Alles in drei Netze. Mit Gelenken hängen sie an einem gemeinsamen Skelett. `ohneBis` lässt alle Tuschebänder bis zu
   * dieser Breite weg: Am Handy sind sie schmaler als ein Bildpunkt und kosten trotzdem zwei Dreiecke je Strich.
   */
  fertig(eltern: Group, guete: Guete, ohneBis = 0): Fertig {
    if (ohneBis > 0) {
      const { index, mehr } = this.linien, seite = mehr.aSeite!.werte;
      this.linien.index = index.filter((_, i) => { const e = index[i - (i % 3)]! * 2; return seite[e] === 0 || seite[e + 1]! > ohneBis; });
    }
    const beweglich = this.knochen.length > 0;
    const uniformen: Uniformen = { uTag: { value: 1 }, uZeit: { value: 0 } };
    const muster = hole(guete), verlauf = stufen();
    const stoffe: Material[] = [flaechenstoff(muster, verlauf, uniformen), linienstoff(uniformen), fleckenstoff(uniformen)];
    const geometrien = [this.flaechen, this.linien, this.flecken].map((t) => t.geometrie(beweglich));
    // Die Teile stehen schon in den Maßen ihres Gelenks, also ist jede Bindelage die Einheit.
    const skelett = beweglich ? new Skeleton(this.knochen, this.knochen.map(() => new Matrix4())) : null;
    if (skelett) eltern.add(...this.knochen);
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
    let weg = false;
    return {
      netze, uniformen,
      entsorgen() {
        if (weg) return;
        weg = true;
        for (const g of geometrien) g.dispose();
        for (const s of stoffe) s.dispose();
        skelett?.dispose();
        verlauf.dispose();
        gibZurueck(guete);
      },
    };
  }
}

export interface Fertig {
  netze: Mesh[];
  uniformen: Uniformen;
  entsorgen: () => void;
}
