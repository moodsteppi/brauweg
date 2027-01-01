/**
 * Der Glaskasten, in dem die Kreatur wohnt. Er steht im großen Terrarium im Schacht des Felsens (biosphaere.ts). Was sich nie bewegt, gehört zum Haus (TERRARIUMBAU): Wanne, Moos, Ast, Leuchtpilze, Wassernapf und
 * Namensschild. Was sich bewegt, steht hier für sich, alles in einer Gruppe: die Scheiben mit dem Loch, das jemand hineingeschnitten hat, der Riegel, der Deckel mit dem Glöckchen, die große Klappe nach draußen,
 * die Kreatur selbst (kreatur.ts), die Blase, in der sie heimschwebt, und alles, was im großen Terrarium fließt und krabbelt (biosphaerenleben.ts).
 *
 * Wo sie ist und was sie tut, sagt kreaturfuehrung.ts. Zahlen in Metern, der Ort kommt aus dem Kern (TERRARIUM).
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Matrix4, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

import { TERRARIUM, type Moebel, type MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';
import { KLAPPE } from '@brauweg/schuhkarton-kern/jagd/biosphaere';

import type { Bauart } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, lage, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { baueBiosphaerenleben, SCHARNIER, type Biosphaerenbild } from './biosphaerenleben';
import { kasten, kreis, rundeck } from './formen';
import { baueKreatur, type Pose } from './kreatur';
import { FUSS, LOCH, NEST, SCHALE, SCHEIBE_Z } from './terrariummass';

const { x: X, z: Z, b: B, t: T, h: H } = TERRARIUM;
/** So hoch ist die Wanne; darüber fängt das Glas an. */
const WANNE = 0.36;
const DECKELDICKE = 0.12;
const R = Math.PI / 2;

const KANTE: Anstrich = { farbe: '#3b4a5e', muster: 'stift', linie: 1.4 }, MOOS: Anstrich = { farbe: '#7d9a45', muster: 'flausch', linie: 1.2 }, MOOS_HELL: Anstrich = { farbe: '#a3b95a', muster: 'flausch', linie: 1 };
const RINDE: Anstrich = { farbe: '#8a6136', muster: 'stift', linie: 1.4 };
const LEUCHTET: readonly (readonly [number, number])[] = [[0.45, 1], [0.55, 1]];

export function pilz(k: Bastler, x: number, y: number, z: number, hoch: number, r: number, farbe: string, neigt = 0): void {
  k.bei(lage(x, y, z, 0, 0, neigt), () => {
    k.schlauch([[0, 0, 0], [0.02, hoch * 0.5, 0], [0, hoch, 0]], (t) => r * (0.34 - 0.08 * t), 6, { farbe: '#f3ead6', linie: 1, licht: [0.2, 0.6] });
    k.bei(lage(0, hoch - r * 0.12, 0), () => k.drehkoerper([[0, 0], [r * 0.9, 0], [r, r * 0.16], [r * 0.82, r * 0.58], [r * 0.4, r * 0.82], [0, r * 0.88]], 10, { farbe, linie: 1.3, licht: LEUCHTET[0] }));
    for (const [w, a] of [[0.4, 0.5], [2.3, 0.6], [4.1, 0.45]] as const) k.bei(lage(Math.sin(w) * r * a, hoch + r * (0.76 - a * 0.5), Math.cos(w) * r * a), () => k.kugel(r * 0.13, 6, { farbe: '#fff6d8', linie: 0, licht: LEUCHTET[1] }, r * 0.08));
    // Der Schein am Boden ringsum.
    k.bei(amBoden(0, 0.012, 0), () => k.fleck(FLECK.schein, r * 3.4, r * 3.4, farbe, 0.16, 0.5));
  });
}
export function farn(k: Bastler, x: number, y: number, z: number, hoch: number, farbe: string, dreh = 0): void {
  k.bei(lage(x, y, z, dreh), () => { for (const [w, s] of [[-0.75, 0.8], [-0.3, 1], [0.2, 0.95], [0.7, 0.75]] as const) k.bei(lage(0, 0, 0, w * 0.8, 0, w), () => k.platte([[-0.03, 0], [0.03, 0], [0.13 * s, hoch * 0.4 * s], [0.07, hoch * 0.72 * s], [0, hoch * s], [-0.07, hoch * 0.72 * s], [-0.13 * s, hoch * 0.4 * s]], 0.02, { farbe, linie: 1.1 }, { farbe, linie: 1 }, { farbe, linie: 0 })); });
}
/** Auf dem Schild steht, wie sie heißt: MOMO, in krakeliger Handschrift. */
export function namensschild(k: Bastler, gross = 1): void {
  if (gross !== 1) { k.bei(new Matrix4().makeScale(gross, gross, 1), () => namensschild(k)); return; }
  k.brett(1.24, 0.4, 0.05, { farbe: FARBE.creme, muster: 'papier', linie: 1.4 });
  const strich = '#5c3b69', buchstabe = (x: number, m: boolean): void => k.bei(lage(x, 0.2, 0.03), () => { if (m) k.zug([[-0.1, -0.1], [-0.08, 0.1], [0, -0.03], [0.08, 0.1], [0.1, -0.1]], strich, 3.4, 0.002); else k.bogen(0, 0, 0.09, strich, 3.4, 0, 7, 12); });
  for (const [i, x] of [-0.42, -0.14, 0.14, 0.42].entries()) buchstabe(x * 0.82 - 0.1, i % 2 === 0);
  k.bei(lage(0.47, 0.2, 0.03), () => k.blatt([[0, -0.1], [0.1, 0.02], [0.08, 0.09], [0.03, 0.1], [0, 0.05], [-0.03, 0.1], [-0.08, 0.09], [-0.1, 0.02]], { farbe: '#e6547a', linie: 1 }));
  k.streifen(-0.5, 0.37, 0.3, 0.12, 0.5, 0.034);
}

export const TERRARIUMBAU: Partial<Record<MoebelArt, (k: Bastler, m: Moebel, ecken: number) => void>> = {
  /** Wanne und alles, was darin wächst. Die Scheiben, der Deckel und wer darin wohnt, kommen dazu (baueTerrarium). */
  terrarium(k, { b, t, y: h }, ecken) {
    k.quader(b, WANNE, t, KANTE);
    k.bei(lage(0, 0.05, t / 2 + 0.012, 0, -0.04), () => namensschild(k));
    // Vier Ecken und der Rahmen, auf dem der Deckel liegt.
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.bei(lage(x * (b / 2 - 0.05), WANNE, z * (t / 2 - 0.05)), () => k.quader(0.1, h - WANNE - DECKELDICKE, 0.1, KANTE));
    // Moos in Hügeln, vorn niedrig und hinten höher.
    for (const [x, z, bx, tz, hoch, hell] of [[0, 0, b - 0.24, t - 0.24, 0.09, 0], [-1.25, -0.5, 1.6, 0.95, 0.42, 1], [1.45, -0.55, 1.2, 0.9, 0.3, 0], [0.2, -0.75, 1.5, 0.6, 0.3, 1], [-1.75, 0.55, 0.7, 0.8, 0.18, 0]] as const) k.bei(lage(x, WANNE, z), () => k.polster(rundeck(bx, tz, Math.min(bx, tz) * 0.42, 4), [[1, 0], [0.97, hoch * 0.5], [0.8, hoch * 0.86], [0.4, hoch], [0, hoch]], hell ? MOOS_HELL : MOOS, 0.1));
    // Die Mulde, in der sie schläft.
    k.bei(lage(NEST.x - X, WANNE + 0.05, NEST.z - Z), () => k.polster(kreis(0.52, 12), [[1, 0], [0.98, 0.08], [0.86, 0.13], [0.7, 0.07], [0, 0.03]], { farbe: '#d8b566', muster: 'flausch', linie: 1.1 }));
    // Der Ast: links unten aus dem Moos, quer hinauf und oben fast waagerecht.
    const ast: [number, number, number][] = [[-1.75, WANNE, -0.35], [-1.35, 1.0, -0.3], [-0.6, 1.62, -0.18], [0.3, 1.84, -0.1], [1.15, 1.88, -0.08], [1.9, 2.02, -0.02]];
    k.schlauch(ast, (q) => 0.13 - 0.06 * q, 8, RINDE);
    k.schlauch([[-0.75, 1.52, -0.2], [-0.85, 1.95, 0.1], [-0.7, 2.18, 0.3]], (q) => 0.06 - 0.025 * q, 6, RINDE);
    k.schlauch([[-1.3, 1.05, -0.3], [-1.7, 1.45, -0.05], [-1.85, 1.75, 0.02]], (q) => 0.055 - 0.02 * q, 6, RINDE);
    for (const [x, y, z, w, farbe] of [[-0.7, 2.18, 0.3, 0.5, 0], [-0.86, 1.98, 0.12, -1.1, 1], [-1.85, 1.75, 0.02, 0.9, 0], [-1.72, 1.5, -0.03, -0.6, 1], [1.9, 2.02, -0.02, -1.4, 0]] as const) k.bei(lage(x, y, z, 0.3, 0, w), () => k.platte([[0, 0], [0.12, 0.1], [0.14, 0.24], [0, 0.4], [-0.12, 0.22], [-0.1, 0.08]], 0.02, { farbe: farbe ? '#6f8f3f' : '#a9557a', linie: 1.1 }, { farbe: '#5b7a35' }, { farbe: '#5b7a35', linie: 0 }));
    for (const [x, z, hoch, r, farbe, neigt] of [[-1.0, 0.45, 0.62, 0.28, '#5fe0d0', 0.05], [-0.62, 0.62, 0.34, 0.17, '#5fe0d0', -0.1], [-1.42, 0.7, 0.3, 0.15, '#ff8fc0', 0.12], [1.78, 0.35, 0.56, 0.24, '#ff8fc0', -0.06], [1.6, 0.72, 0.26, 0.13, '#5fe0d0', 0.1], [0.05, -0.62, 0.8, 0.25, '#ff8fc0', 0.04]] as const) pilz(k, x, WANNE + 0.04, z, hoch, r, farbe, neigt);
    farn(k, -1.95, WANNE, -0.7, 1.15, '#6f8f3f', 0.3); farn(k, 1.85, WANNE, -0.75, 1.3, '#5b7a35', -0.4); farn(k, 0.75, WANNE, -0.9, 0.9, '#8aa84a');
    // Der Wassernapf, mit einem Glanz darauf.
    k.bei(lage(-0.05, WANNE + 0.06, 0.62), () => { k.drehkoerper([[0, 0], [0.3, 0], [0.36, 0.13], [0.33, 0.16], [0.28, 0.1], [0, 0.09]], ecken, { farbe: '#c8566d', muster: 'stift', linie: 1.3 }); k.bei(amBoden(0, 0.125, 0), () => { k.blatt(kreis(0.29, 12), { farbe: '#7cc4dd', linie: 0.8, licht: [0.1, 0.3] }); k.zug([[-0.15, 0.05], [-0.05, 0.1], [0.06, 0.09]], FARBE.weiss, 2.4, 0.003); }); });
    // Steine.
    for (const [x, z, r] of [[-1.95, 0.2, 0.2], [1.2, 0.85, 0.13], [-0.45, 0.2, 0.12]] as const) k.bei(lage(x, WANNE + 0.05, z, x), () => k.kugel(r, 8, { farbe: '#9aa5a8', muster: 'papier', linie: 1.1 }, r * 0.7));
  },
};

/** Wie weit es offen ist (0 bis 1 oder darüber: der Deckel federt), und was davon schon geschafft ist. */
export interface Terrariumbild {
  /** Aus der Scheibe ist das Stück herausgeschnitten; der Riegel ist gezogen. */
  loch: boolean; riegel: boolean;
  deckel: number;
  /** Die Schale mit der Glöckchenkugel auf dem Deckel. Bei der Aufgabe damit steht dort eine eigene. */
  schale: boolean;
  kreatur: Pose | null;
  /** 0: keine Blase, 1: ganz um sie herum. */
  blase: number;
  /** Sie wartet auf dem Tisch, und keine Hand bekommt sie: eine goldene Hülle. `da`: 0 bis 1. `rest`: so viele Sekunden noch. */
  huelle: { da: number; rest: number } | null;
  /** Wie weit die große Klappe aufgeschwungen ist (Bogenmaß). */
  klappe: number;
}
export interface Terrariummodell { gruppe: Group; /** Der Platz auf dem Rücken der Kreatur (kreatur.ts). */ readonly sitz: Matrix4; /** Nur die Kreatur, für sich: Mit jemandem auf dem Rücken darf sie sich nicht vor ihm auflösen, alles ringsum schon. */ readonly tier: Group; /** `leben`: wo die Kamera ist und wer im großen Terrarium läuft. */ stelle(b: Terrariumbild, leben: Omit<Biosphaerenbild, 'klappe'>, dt: number, sofort?: boolean): void; entsorgen(): void }

const SCHEIBENVERTEX = /* glsl */ `
  attribute vec2 aFeld; attribute float aVorn;
  varying vec2 vFeld; varying float vVorn; varying vec3 vNormale; varying vec3 vBlick; varying vec2 vMass;
  attribute vec2 aMass;
  void main() {
    vec4 ort = modelViewMatrix * vec4(position, 1.0);
    vFeld = aFeld; vVorn = aVorn; vMass = aMass; vNormale = normalMatrix * normal; vBlick = -ort.xyz;
    gl_Position = projectionMatrix * ort;
  }`;
const SCHEIBENBILD = /* glsl */ `
  uniform float uLoch; uniform vec4 uOval;
  varying vec2 vFeld; varying float vVorn; varying vec3 vNormale; varying vec3 vBlick; varying vec2 vMass;
  void main() {
    float flach = 1.0 - abs(dot(normalize(vNormale), normalize(vBlick)));
    float deckt = 0.055 + 0.22 * flach * flach;
    vec3 farbe = vec3(0.66, 0.86, 0.9);
    // Zwei schräge Lichtstreifen, wie mit dem Lineal gezogen.
    float schraeg = vFeld.x * 0.8 + vFeld.y * 0.6, ganz = vMass.x * 0.8 + vMass.y * 0.6;
    float streif = step(0.13, schraeg / ganz) * step(schraeg / ganz, 0.2) + step(0.225, schraeg / ganz) * step(schraeg / ganz, 0.245);
    farbe = mix(farbe, vec3(1.0), streif); deckt = mix(deckt, 0.26, streif);
    if (uLoch > 0.5 && vVorn > 0.5) {
      vec2 d = (vFeld - uOval.xy) / uOval.zw;
      float w = atan(d.y, d.x), r = length(d) * (1.0 + 0.045 * cos(3.0 * w + 1.0) + 0.03 * cos(5.0 * w));
      if (r < 1.0) discard;
      float rand = (r - 1.0) * uOval.w;
      if (rand < 0.045) { farbe = mix(vec3(0.03), vec3(0.93, 0.98, 1.0), step(0.016, rand)); deckt = 0.85; }
    }
    gl_FragColor = vec4(farbe, deckt);
    #include <colorspace_fragment>
  }`;
/** Vier Scheiben in einem Netz. `aFeld`: der Ort auf der Scheibe in Metern, von unten links. */
function scheiben(): BufferGeometry {
  const unten = FUSS + WANNE, hoch = H - WANNE - DECKELDICKE, ort: number[] = [], normale: number[] = [], feld: number[] = [], vorn: number[] = [], mass: number[] = [];
  const e = 0.03, x0 = X - B / 2 + e, x1 = X + B / 2 - e, z0 = Z - T / 2 + e, z1 = Z + T / 2 - e;
  for (const [ax, az, bx, bz, nx, nz] of [[x0, z1, x1, z1, 0, 1], [x1, z1, x1, z0, 1, 0], [x1, z0, x0, z0, 0, -1], [x0, z0, x0, z1, -1, 0]] as const) {
    const lang = Math.hypot(bx - ax, bz - az);
    for (const [s, h] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
      ort.push(ax + (bx - ax) * s, unten + hoch * h, az + (bz - az) * s); normale.push(nx, 0, nz); feld.push(lang * s, hoch * h); vorn.push(nz === 1 ? 1 : 0); mass.push(lang, hoch);
    }
  }
  const g = new BufferGeometry();
  for (const [name, werte, je] of [['position', ort, 3], ['normal', normale, 3], ['aFeld', feld, 2], ['aVorn', vorn, 1], ['aMass', mass, 2]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(werte), je));
  return g;
}

/** Halbmesser der Blase, in der sie heimschwebt. */
const BLASE = 0.86;
/** So viel größer ist die Hülle auf dem Tisch. */
const HUELLE = 1.25;

export function baueTerrarium({ guete }: Bauart): Terrariummodell {
  const k = new Bastler(), gruppe = new Group(), ecken = guete === 'niedrig' ? 12 : 18;
  gruppe.name = 'terrarium';
  const deckel = k.gelenk('terrarium-deckel'), riegel = k.gelenk('terrarium-riegel'), schale = k.gelenk('terrarium-schale'), klappe = k.gelenk('terrarium-klappe'), rahmen: Anstrich = { ...KANTE, farbe: '#4d6079' };
  // Der Deckel um seine hintere Kante gebaut: Dort hängt er.
  k.an(deckel, () => k.stueck(() => k.bei(lage(0, 0, T / 2), () => {
    for (const s of [-1, 1]) { k.bei(lage(0, 0, s * (T / 2 - 0.09)), () => k.quader(B + 0.06, DECKELDICKE, 0.24, rahmen)); k.bei(lage(s * (B / 2 - 0.09), 0, 0), () => k.quader(0.24, DECKELDICKE + 0.004, T - 0.3, rahmen)); }
    // Ein Gitter, durch das man von oben hineinsieht.
    for (let i = 1; i < 10; i++) k.schlauch([[-B / 2 + (i * B) / 10, 0.07, -T / 2 + 0.15], [-B / 2 + (i * B) / 10, 0.07, T / 2 - 0.15]], 0.013, 4, { farbe: '#8fa0b2', linie: 0 });
    for (let i = 1; i < 5; i++) k.schlauch([[-B / 2 + 0.15, 0.075, -T / 2 + (i * T) / 5], [B / 2 - 0.15, 0.075, -T / 2 + (i * T) / 5]], 0.013, 4, { farbe: '#8fa0b2', linie: 0 });
  })));
  // Die Schale mit der Glöckchenkugel: Wer den Deckel schief hebt, den verrät sie.
  k.an(schale, () => k.stueck(() => {
    const r = SCHALE.r;
    k.drehkoerper([[0, 0], [r - 0.08, 0], [r, 0.06], [r, 0.19], [r - 0.06, 0.19], [r - 0.08, 0.07], [0, 0.05]], ecken, { farbe: '#c8566d', muster: 'stift', linie: 1.4 });
    k.bei(amBoden(0, 0.076, 0), () => k.bogen(0, 0, r * 0.45, '#a03f55', 2.4, 0, 7, 20));
    k.bei(lage(0.08, 0.05 + 0.13, 0.06, 0.5, -0.6), () => schelle(k, 0.13));
  }));
  k.an(riegel, () => k.stueck(() => { k.quader(0.16, 0.34, 0.09, { farbe: '#d6a545', muster: 'stift', linie: 1.2 }); k.bei(lage(0, 0.17, 0.08, 0, R), () => k.drehkoerper([[0, 0], [0.05, 0], [0.05, 0.05], [0, 0.06]], 8, { farbe: '#8c6a2a', linie: 1 })); }));
  // Die große Klappe, um ihre Oberkante gebaut: ein Rahmen aus Messing und ein Griff, den man von außen mit dem Finger hebt. Ihr Glas zeichnet biosphaerenleben.ts.
  k.an(klappe, () => k.stueck(() => {
    const b = KLAPPE.z1 - KLAPPE.z0 - 0.2, h = KLAPPE.hoch - 0.06, messing: Anstrich = { farbe: '#e6b84f', muster: 'stift', linie: 1.3 };
    for (const y of [-0.13, -h]) k.bei(lage(0, y, 0), () => k.quader(0.12, 0.12, b, messing));
    for (const z of [-1, 1]) k.bei(lage(0, -h, z * (b / 2 - 0.05)), () => k.quader(0.11, h - 0.02, 0.11, messing));
    k.schlauch([[0.05, -h + 0.32, -0.34], [0.2, -h + 0.34, -0.22], [0.2, -h + 0.34, 0.22], [0.05, -h + 0.32, 0.34]], 0.045, 7, { farbe: '#8c6a2a', linie: 1.2 });
  }));
  const eigen = new Bastler(), tier = new Group(), wesen = baueKreatur(eigen), tierfertig = eigen.fertig(tier, guete, guete === 'niedrig' ? 0.7 : 0.4), leben = baueBiosphaerenleben(guete), fertig = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.7 : 0.4);

  const glas = new Mesh(scheiben(), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, vertexShader: SCHEIBENVERTEX, fragmentShader: SCHEIBENBILD, uniforms: { uLoch: { value: 0 }, uOval: { value: [LOCH.x - (X - B / 2 + 0.03), LOCH.y - FUSS - WANNE, LOCH.rx, LOCH.ry] } } }));
  glas.name = 'terrariumglas';
  glas.renderOrder = 2;
  const blase = new Mesh(new SphereGeometry(BLASE, 20, 14), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uDa: { value: 0 }, uGold: { value: 0 }, uZeit: { value: 0 } },
    vertexShader: /* glsl */ `varying vec3 vNormale; varying vec3 vBlick; varying vec3 vOrt; void main() { vOrt = position; vec4 ort = modelViewMatrix * vec4(position, 1.0); vNormale = normalMatrix * normal; vBlick = -ort.xyz; gl_Position = projectionMatrix * ort; }`,
    fragmentShader: /* glsl */ `
      uniform float uDa; uniform float uGold; uniform float uZeit; varying vec3 vNormale; varying vec3 vBlick; varying vec3 vOrt;
      void main() {
        vec3 n = normalize(vNormale); float rand = 1.0 - abs(dot(n, normalize(vBlick)));
        float tinte = smoothstep(0.86, 0.92, rand), glanz = step(0.93, dot(n, normalize(vec3(-0.45, 0.6, 0.66))));
        vec3 farbe = mix(mix(vec3(0.45, 0.98, 0.82), vec3(1.0), glanz), vec3(0.05, 0.3, 0.27), tinte);
        float deckt = max(max(0.1 + 0.55 * rand * rand, glanz * 0.85), tinte * 0.9);
        if (uGold > 0.5) {
          // Die Hülle, in der sie wartet: gold, mit Bändern, die langsam hinaufziehen. So ist sie auch von oben auf den ersten Blick etwas anderes als die Blase, in der sie heimfliegt.
          float band = smoothstep(0.55, 0.7, sin(vOrt.y * 9.0 - uZeit * 2.6 + sin(atan(vOrt.z, vOrt.x) * 3.0) * 0.5)), ring = smoothstep(0.62, 0.7, rand) * (1.0 - smoothstep(0.78, 0.84, rand));
          farbe = mix(mix(vec3(1.0, 0.68, 0.08), vec3(1.0, 0.93, 0.55), max(glanz, max(band * 0.7, ring * 0.6))), vec3(0.45, 0.22, 0.02), tinte);
          deckt = max(max(deckt, 0.26 + 0.45 * rand * rand), max(band * 0.55, ring * 0.9));
        }
        gl_FragColor = vec4(farbe, uDa * deckt);
        #include <colorspace_fragment>
      }`,
  }));
  blase.name = 'terrariumblase';
  blase.renderOrder = 3;
  tier.name = 'kreatur';
  gruppe.add(tier, glas, blase, leben.gruppe);
  const weg = new Matrix4().makeScale(0, 0, 0), mitte = new Vector3();

  return {
    gruppe,
    sitz: wesen.sitz,
    tier,
    stelle(b, umwelt, dt, sofort = false) {
      const scharnier = lage(X, FUSS + H - DECKELDICKE, Z - T / 2);
      deckel.matrix.copy(scharnier.multiply(lage(0, 0, 0, 0, -b.deckel * 1.9)));
      schale.matrix.copy(b.schale ? lage(SCHALE.x, SCHALE.y, SCHALE.z) : weg);
      riegel.matrix.copy(b.riegel ? weg : lage(LOCH.x, FUSS + H - 0.34, SCHEIBE_Z + 0.05));
      klappe.matrix.copy(lage(SCHARNIER.x, SCHARNIER.y, SCHARNIER.z, 0, 0, b.klappe));
      leben.stelle({ ...umwelt, klappe: b.klappe });
      wesen.stelle(b.kreatur, dt, sofort);
      for (const g of [deckel, riegel, schale, klappe]) g.matrixWorldNeedsUpdate = true;
      (glas.material as ShaderMaterial).uniforms.uLoch!.value = b.loch ? 1 : 0;
      const gold = b.huelle, stark = gold ? gold.da : b.blase;
      blase.visible = stark > 0.01 && b.kreatur !== null;
      if (!blase.visible) return;
      const u = (blase.material as ShaderMaterial).uniforms;
      // In der letzten Sekunde flackert sie: Gleich ist es vorbei.
      u.uDa!.value = Math.min(1, stark) * (gold && gold.rest < 1.2 ? 0.55 + 0.45 * Math.sign(Math.sin(gold.rest * 22)) : 1);
      u.uGold!.value = gold ? 1 : 0; u.uZeit!.value = umwelt.zeit;
      mitte.set(b.kreatur!.x, b.kreatur!.y + 0.42, b.kreatur!.z);
      blase.position.copy(mitte);
      blase.scale.setScalar((0.4 + 0.6 * stark) * (gold ? HUELLE : 1));
    },
    entsorgen() {
      fertig.entsorgen();
      tierfertig.entsorgen();
      leben.entsorgen();
      for (const m of [glas, blase]) { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); }
      gruppe.removeFromParent();
    },
  };
}

/** Eine goldene Schelle: rund, mit einem Schlitz, in dem es klingelt. */
export function schelle(k: Bastler, r: number): void {
  k.kugel(r, 12, { farbe: '#f0b93a', muster: 'stift', linie: 1.4, licht: [0.2, 0.35] });
  k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[r * 1.01, -r * 0.09], [r * 1.05, 0], [r * 1.01, r * 0.09]], 14, { farbe: '#c98f22', linie: 0.8 }));
  for (const w of [0, R]) k.bei(lage(0, 0, r * 0.985, 0, 0, w), () => k.blatt(kasten(r * 0.8, r * 0.12), { farbe: FARBE.tinte, linie: 0 }));
}
