/**
 * Bäume, Büsche, Felsen und Grasbüschel. Alles instanziert, je Art und
 * Detailstufe ein Topf; sichtbar wird nur, was im Bild liegt. Wind biegt
 * Kronen und Gras im Vertex-Shader, nach oben hin stärker.
 *
 * Kronen (seit 29.11.2026, Bewertung Prio 9): Vorher war jede Krone ein
 * großer, hart facettierter Ikosaeder — neben den gemalten Gebäuden sah der
 * Wald aus wie aus einer früheren Ausbaustufe. Jetzt besteht eine Krone aus
 * mehreren Büscheln, deren Normalen zur Kronenmitte zeigen (weich, wie eine
 * Wolke beleuchtet), mit Farbverlauf von unten dunkel nach oben warm,
 * Unterseiten-Schatten und Blattrauschen im Shader. Nadelbäume sind gezackte
 * Etagen mit dunkler Unterseite. Jeder Baum bekommt eine eigene Höhe.
 * Im Feinschliff (29.11.2026) hat die volle Detailstufe mehr, kleinere
 * Büschel aus feineren Kugeln und noch weichere Normalen: In der Nahaufnahme
 * waren am Umriss der großen Büschel die Facetten noch zu sehen.
 *
 * Waldrand: Am Rand eines Waldes stehen kleine Büsche (Unterholz), und unter
 * jedem Baum liegt ein weicher Bodenschatten (ein Topf flacher Scheiben, ein
 * Draw Call). So steht der Wald auf dem Boden, statt darauf zu kleben.
 */

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { Bauer } from './geometrie';
import { CHUNK, hoeheAn, kachelZahl, kachelnVon } from './gelaende';
import { Instanzen, hash01, kugelSichtbar, schreibeMatrix } from './instanzen';
import { patche, type Gemeinsam } from './shader';
import { zufallsquelle } from './testwelt';
import type { Bild, Teil } from './typen';
import { BAUM, BODEN, type Qualitaet, type WeltDaten } from './welt';

/** Wind: Ausschlag wächst mit der Höhe im Modell; Phase aus dem Ort der Instanz. Blätter zittern dazu leicht. */
const WIND = /* glsl */ `
vKrone = aTeil;
vNy = objectNormal.y;
#ifdef USE_INSTANCING
{
  vec2 ort = instanceMatrix[3].xz;
  float hoch = max(position.y - 0.12, 0.0);
  float b = hoch * hoch * 0.9;
  float wind = length(uWind);
  float t = uZeit * (1.4 + wind * 0.4);
  float s = sin(t + ort.x * 0.37 + ort.y * 0.21) * 0.6 + sin(t * 2.3 + ort.x * 1.1) * 0.25;
  float boe = texture(uRausch, ort * 0.01 + uZeit * 0.02).r;
  vec2 d = normalize(uWind + 1e-4) * (0.25 + boe * 0.6) * wind;
  transformed.xz += (d * 0.1 + vec2(s, s * 0.6) * 0.035 * (0.5 + wind)) * b;
  if (aTeil >= 0.0) transformed += normal * sin(uZeit * 6.0 + position.x * 23.0 + position.z * 19.0 + ort.x) * 0.006 * (0.4 + wind);
}
#endif
`;

const BAUM_KOPF = /* glsl */ `
attribute float aTeil;
varying float vKrone;
varying float vNy;
`;

/**
 * Kronen im Fragment: Unterseiten dunkel (der Schatten im Blattwerk), oben warm, und ein feines
 * Rauschen in Weltkoordinaten, das die glatte Fläche in Blattbüschel bricht. `vKrone` < 0 = Stamm
 * oder Fels (unberührt).
 */
const BAUM_FARBE = /* glsl */ `
if (vKrone >= 0.0) {
  diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(-0.75, 0.35, vNy));
  // Büschelgröße etwa ein Zehntel Feld: grob genug, dass die Mipmaps es nicht zu Grau mitteln.
  vec2 bq = vWelt.xz + vWelt.y * vec2(0.71, -0.53);
  float blatt = texture(uRausch, bq * 0.42).g * 0.65 + texture(uRausch, bq * 0.23 + 0.37).b * 0.35;
  blatt = smoothstep(0.3, 0.72, blatt);
  diffuseColor.rgb *= 0.7 + 0.48 * blatt;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.08, 0.82), smoothstep(0.6, 1.0, vKrone) * smoothstep(0.0, 0.6, vNy) * blatt * 0.45);
}
`;

const GRAS_WIND = /* glsl */ `
#ifdef USE_INSTANCING
{
  vec2 ort = instanceMatrix[3].xz;
  float b = position.y * position.y * 6.0;
  float t = uZeit * 2.2;
  float s = sin(t + ort.x * 0.9 + ort.y * 0.7) + texture(uRausch, ort * 0.03 + uZeit * 0.05).r - 0.5;
  transformed.xz += normalize(uWind + 1e-4) * s * 0.03 * b;
}
#endif
`;

/** Bodenschatten: weiche dunkle Scheibe, nach außen auslaufend, in der Ferne ausgeblendet. */
const SCHATTEN_V = /* glsl */ `
varying vec2 vUv;
varying float vFern;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vFern = 1.0 - smoothstep(60.0, 110.0, length(w.xyz - cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const SCHATTEN_F = /* glsl */ `
varying vec2 vUv;
varying float vFern;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.15, 1.0, r)) * 0.4 * vFern;
  if (a < 0.004) discard;
  gl_FragColor = vec4(0.03, 0.06, 0.02, a);
}
`;

type Art = 'laub' | 'nadel' | 'birke' | 'palme' | 'busch' | 'fels' | 'gras';

// ---------------------------------------------------------------------------
// Baumformen
// ---------------------------------------------------------------------------

/** Indizierte Einheitskugel (Ikosaeder) je Detailstufe, einmal gebaut. */
const _kugeln = new Map<number, { p: Float32Array; i: number[] }>();
function einheitskugel(detail: number): { p: Float32Array; i: number[] } {
  let k = _kugeln.get(detail);
  if (k) return k;
  const roh = new THREE.IcosahedronGeometry(1, detail);
  roh.deleteAttribute('normal');
  roh.deleteAttribute('uv');
  const g = mergeVertices(roh, 1e-4);
  k = { p: new Float32Array(g.getAttribute('position').array), i: Array.from(g.index!.array) };
  roh.dispose();
  g.dispose();
  _kugeln.set(detail, k);
  return k;
}

interface Bueschel {
  x: number;
  y: number;
  z: number;
  r: number;
  sy: number;
  farbe: string;
  detail: number;
}

/** Sammelt eine Baumform: weich schattierte Stämme und Kronen, indiziert. `aTeil` = Höhe in der Krone (0..1), −1 = Stamm. */
class Baumbau {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  teil: number[] = [];
  idx: number[] = [];

  /** Leicht konischer, weich schattierter Stamm, unten dunkler. */
  stamm(r0: number, r1: number, h: number, seg: number, farbe: string, neigung = 0): void {
    const c = new THREE.Color(farbe);
    const basis = this.pos.length / 3;
    for (let j = 0; j <= 1; j++) {
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const r = j ? r1 : r0;
        this.pos.push(Math.cos(a) * r + neigung * j * h, j * h, Math.sin(a) * r);
        this.nor.push(Math.cos(a), 0.15, Math.sin(a));
        const f = j ? 1 : 0.7;
        this.col.push(c.r * f, c.g * f, c.b * f);
        this.teil.push(-1);
      }
    }
    for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg;
      this.idx.push(basis + i, basis + seg + i, basis + i1, basis + i1, basis + seg + i, basis + seg + i1);
    }
  }

  /**
   * Krone aus Büscheln. Die Normalen zeigen überwiegend von der Kronenmitte weg: So wird die
   * ganze Krone wie eine weiche Wolke beleuchtet, und die Facetten verschwinden.
   */
  krone(teile: Bueschel[], zufall: () => number, ruck = 0.16, weich = 0.5): void {
    let minY = Infinity;
    let maxY = -Infinity;
    let mx = 0;
    let my = 0;
    let mz = 0;
    let gewicht = 0;
    for (const t of teile) {
      minY = Math.min(minY, t.y - t.r * t.sy);
      maxY = Math.max(maxY, t.y + t.r * t.sy);
      const g = t.r ** 3;
      mx += t.x * g;
      my += t.y * g;
      mz += t.z * g;
      gewicht += g;
    }
    mx /= gewicht;
    my /= gewicht;
    mz /= gewicht;
    const c = new THREE.Color();
    const n = new THREE.Vector3();
    const rad = new THREE.Vector3();
    for (const t of teile) {
      const k = einheitskugel(t.detail);
      const basis = this.pos.length / 3;
      c.set(t.farbe);
      for (let i = 0; i < k.p.length; i += 3) {
        const s = 1 + (zufall() - 0.5) * 2 * ruck;
        const x = t.x + k.p[i] * t.r * s;
        const y = t.y + k.p[i + 1] * t.r * s * t.sy;
        const z = t.z + k.p[i + 2] * t.r * s;
        this.pos.push(x, y, z);
        n.set(k.p[i], k.p[i + 1] / t.sy, k.p[i + 2]).normalize();
        rad.set(x - mx, (y - my) * 0.8, z - mz).normalize();
        n.lerp(rad, weich).normalize();
        this.nor.push(n.x, n.y, n.z);
        const h = Math.max(0, Math.min(1, (y - minY) / Math.max(1e-3, maxY - minY)));
        const f = 0.56 + 0.46 * Math.pow(h, 0.85);
        this.col.push(c.r * f, c.g * f, c.b * f * (0.96 + 0.08 * (1 - h)));
        this.teil.push(h);
      }
      for (const i of k.i) this.idx.push(basis + i);
    }
  }

  /**
   * Nadelbaum-Etage: gezackter Kegel (Spitzen und Kerben wechseln) mit weichen Normalen und
   * einer dunklen Unterseite, die leicht nach innen hochgezogen ist.
   */
  etage(y: number, r: number, h: number, seg: number, farbe: string, h0: number, h1: number, dreh: number): void {
    const c = new THREE.Color(farbe);
    const basis = this.pos.length / 3;
    const steil = Math.atan2(r, h);
    for (let i = 0; i < seg * 2; i++) {
      const a = (i / (seg * 2)) * Math.PI * 2 + dreh;
      const rr = i % 2 ? r * 0.78 : r;
      const yy = y + (i % 2 ? 0.03 : -0.02);
      this.pos.push(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      this.nor.push(Math.cos(a) * Math.cos(steil), Math.sin(steil), Math.sin(a) * Math.cos(steil));
      const f = 0.66 + 0.46 * h0;
      this.col.push(c.r * f, c.g * f, c.b * f);
      this.teil.push(h0);
    }
    // Spitze
    const spitze = this.pos.length / 3;
    this.pos.push(0, y + h, 0);
    this.nor.push(0, 1, 0);
    const fs = 0.66 + 0.46 * h1;
    this.col.push(c.r * fs, c.g * fs, c.b * fs);
    this.teil.push(h1);
    // Unterseite: Mitte etwas höher (das Dunkel unter den Ästen)
    const unten = this.pos.length / 3;
    this.pos.push(0, y + h * 0.25, 0);
    this.nor.push(0, -1, 0);
    this.col.push(c.r * 0.45, c.g * 0.45, c.b * 0.45);
    this.teil.push(0);
    const n = seg * 2;
    for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % n;
      this.idx.push(basis + i1, basis + i, spitze);
      this.idx.push(basis + i, basis + i1, unten);
    }
  }

  geometrie(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aTeil', new THREE.Float32BufferAttribute(this.teil, 1));
    g.setAttribute('aGlanz', new THREE.Float32BufferAttribute(new Float32Array(this.teil.length), 1));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Ältere Bauer-Formen (Palme, Fels, Gras) bekommen `aTeil` = −1: kein Kronen-Shading. */
function ohneKrone(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const t = g.getAttribute('aTeil') as THREE.BufferAttribute;
  (t.array as Float32Array).fill(-1);
  return g;
}

function baumGeometrie(art: Art, lod: number, saat: number): THREE.BufferGeometry {
  const z = zufallsquelle(saat);
  const stamm = '#6b4a2f';
  const nah = lod === 0;
  if (art === 'laub') {
    const t = new Baumbau();
    t.stamm(0.06, 0.035, 0.5, nah ? 6 : 4, stamm, 0.01);
    t.krone(
      nah
        ? // Neun kleinere Büschel statt fünf großer (29.11.2026): Die Nahaufnahme zeigte an den großen
          // Kugeln noch Facetten am Umriss. Kleinere Büschel geben einen weicheren, wolkigen Rand.
          [
            { x: 0, y: 0.66, z: 0, r: 0.27, sy: 0.92, farbe: '#4e8a32', detail: 1 },
            { x: 0.19, y: 0.57, z: 0.07, r: 0.17, sy: 0.9, farbe: '#5a9838', detail: 1 },
            { x: -0.17, y: 0.57, z: -0.07, r: 0.17, sy: 0.9, farbe: '#467f2d', detail: 1 },
            { x: 0.05, y: 0.54, z: 0.19, r: 0.16, sy: 0.9, farbe: '#4e8a32', detail: 1 },
            { x: -0.06, y: 0.55, z: -0.19, r: 0.15, sy: 0.9, farbe: '#528d34', detail: 1 },
            { x: 0.03, y: 0.88, z: -0.02, r: 0.16, sy: 1, farbe: '#62a03c', detail: 1 },
            { x: 0.15, y: 0.77, z: -0.1, r: 0.12, sy: 1, farbe: '#5c9a3a', detail: 0 },
            { x: -0.14, y: 0.78, z: 0.1, r: 0.12, sy: 1, farbe: '#58963a', detail: 0 },
            { x: -0.2, y: 0.66, z: 0.12, r: 0.11, sy: 0.9, farbe: '#4a8530', detail: 0 },
          ]
        : [
            { x: 0, y: 0.64, z: 0, r: 0.34, sy: 0.95, farbe: '#4e8a32', detail: 0 },
            { x: 0.06, y: 0.86, z: -0.03, r: 0.2, sy: 1, farbe: '#5f9c3a', detail: 0 },
          ],
      z,
      nah ? 0.06 : 0.08,
      // Nah weicher: Die Normalen folgen stärker der Kronenmitte, die Büschelkanten verschwinden im Licht.
      nah ? 0.74 : 0.5,
    );
    return t.geometrie();
  }
  if (art === 'nadel') {
    const t = new Baumbau();
    t.stamm(0.05, 0.03, 0.34, nah ? 5 : 4, '#5d4029');
    const stufen = nah ? 4 : 2;
    for (let i = 0; i < stufen; i++) {
      const k = i / stufen;
      const r = (nah ? 0.38 : 0.36) * (1 - k * 0.72);
      const y = 0.2 + k * (nah ? 0.78 : 0.62);
      const h = (nah ? 0.42 : 0.6) * (1 - k * 0.25);
      t.etage(y, r, h, nah ? 7 : 4, i % 2 ? '#2f6038' : '#376c3f', k, Math.min(1, k + 0.4), i * 0.5);
    }
    return t.geometrie();
  }
  if (art === 'birke') {
    const t = new Baumbau();
    t.stamm(0.04, 0.025, 0.7, nah ? 5 : 4, '#e6e0d2');
    t.krone(
      nah
        ? [
            { x: 0, y: 0.8, z: 0, r: 0.18, sy: 1.45, farbe: '#7cae40', detail: 1 },
            { x: 0.1, y: 0.63, z: 0.06, r: 0.13, sy: 1.3, farbe: '#88b84a', detail: 1 },
            { x: -0.09, y: 0.68, z: -0.05, r: 0.13, sy: 1.35, farbe: '#72a33a', detail: 1 },
            { x: 0.02, y: 0.98, z: 0.03, r: 0.1, sy: 1.3, farbe: '#86b648', detail: 0 },
            { x: -0.03, y: 0.6, z: 0.11, r: 0.1, sy: 1.3, farbe: '#78aa3e', detail: 0 },
          ]
        : [{ x: 0, y: 0.76, z: 0, r: 0.24, sy: 1.4, farbe: '#7cae40', detail: 0 }],
      z,
      nah ? 0.06 : 0.1,
      nah ? 0.72 : 0.5,
    );
    return t.geometrie();
  }
  if (art === 'busch') {
    const t = new Baumbau();
    t.krone(
      nah
        ? [
            { x: 0, y: 0.13, z: 0, r: 0.18, sy: 0.75, farbe: '#4a8434', detail: 1 },
            { x: 0.14, y: 0.09, z: 0.06, r: 0.12, sy: 0.8, farbe: '#56923a', detail: 0 },
            { x: -0.12, y: 0.08, z: -0.07, r: 0.11, sy: 0.8, farbe: '#417a2e', detail: 0 },
            { x: -0.02, y: 0.08, z: 0.14, r: 0.11, sy: 0.8, farbe: '#4f8a36', detail: 0 },
          ]
        : [{ x: 0, y: 0.12, z: 0, r: 0.22, sy: 0.75, farbe: '#4a8434', detail: 0 }],
      z,
      nah ? 0.08 : 0.14,
      nah ? 0.7 : 0.55,
    );
    return t.geometrie();
  }

  const b = new Bauer();
  if (art === 'palme') {
    // Gebogener Stamm aus Stücken, oben ein Fächer aus Wedeln.
    let x = 0;
    let y = 0;
    const n = lod === 0 ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const nx = x + 0.035 * (i + 1) * 0.6;
      b.mit(x, y, 0, 0, () => b.zylinder(0, 0, 0, 0.05 - i * 0.004, 0.2, 5, i % 2 ? '#8a6a44' : '#7a5c3a', 0.045 - i * 0.004), 1, 0, -0.12 - i * 0.03);
      x = nx;
      y += 0.19;
    }
    const wedel = lod === 0 ? 7 : 5;
    for (let i = 0; i < wedel; i++) {
      const a = (i / wedel) * Math.PI * 2;
      b.mit(x, y, 0, a, () => {
        b.dreieck([0, 0, -0.06], [0.55, -0.2, 0], [0, 0.02, 0.06], i % 2 ? '#4f9a3a' : '#5fae44');
        b.dreieck([0, 0.02, 0.06], [0.55, -0.2, 0], [0, 0, -0.06], '#3f7a2e');
      });
    }
  } else if (art === 'fels') {
    b.klumpen(0, 0.05, 0, 0.3, '#8e897e', z, 0.3, lod === 0 ? 1 : 0, 0.6, 0.6);
    if (lod === 0) b.klumpen(0.22, 0.02, 0.12, 0.16, '#7f7a70', z, 0.3, 0, 0.6, 0.6);
  } else if (art === 'gras') {
    // Ein Büschel aus sieben schmalen Halmen.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + z() * 0.6;
      const h = 0.09 + z() * 0.06;
      const r = 0.035 + z() * 0.03;
      const f = z() < 0.5 ? '#8cbb4e' : '#a3c85e';
      b.mit(Math.cos(a) * r, 0, Math.sin(a) * r, a, () => {
        b.dreieck([-0.018, 0, 0], [0.018, 0, 0], [0.04, h, 0.01], f);
        b.dreieck([0.018, 0, 0], [-0.018, 0, 0], [0.04, h, 0.01], '#76a843');
      });
    }
  }
  if (art !== 'gras') b.verdecke(0.3, 0.35);
  return ohneKrone(b.geometrie());
}

interface Eintrag {
  x: number;
  y: number;
  z: number;
  dreh: number;
  s: number;
  /** Höhenfaktor (Bäume verschieden hoch). */
  sy: number;
  r: number;
  g: number;
  b: number;
  /** Feld, auf dem der Eintrag wurzelt (für `ausblenden`). */
  fx: number;
  fy: number;
}

const ARTEN: Art[] = ['laub', 'nadel', 'birke', 'palme', 'busch', 'fels'];
const AUS_BAUM: Record<number, Art> = { [BAUM.laub]: 'laub', [BAUM.nadel]: 'nadel', [BAUM.birke]: 'birke', [BAUM.palme]: 'palme', [BAUM.busch]: 'busch' };
const KAP: Record<Art, number> = { laub: 9000, nadel: 6000, birke: 3000, palme: 800, busch: 5000, fels: 3000, gras: 6000 };
/**
 * Ab diesem Abstand zur Kamera die einfache Form. Die volle Krone hat weich gerundete Büschel und
 * kostet gut das Doppelte; sie lohnt nur, wo man die Rundung sieht (vorher 42/30/20 bei flachen Kronen).
 */
const LOD_WEIT: Record<Qualitaet, number> = { hoch: 26, mittel: 20, niedrig: 12 };
/** Grasbüschel nur bis hier (nur „hoch“). */
const GRAS_WEIT = 26;
/** Bodenschatten bis hier (nicht bei „niedrig“). */
const SCHATTEN_WEIT = 110;

/** Rechteck, auf dem nichts wachsen soll (Stellfläche der Bauvorschau). */
export interface Ausblendung {
  x: number;
  y: number;
  groesse: number;
}

export class Vegetation implements Teil {
  readonly objekt = new THREE.Group();
  private stoff: THREE.MeshLambertMaterial;
  private grasStoff: THREE.MeshLambertMaterial;
  private schattenStoff: THREE.ShaderMaterial;
  private toepfe = new Map<string, Instanzen>();
  private bodenschatten: Instanzen;
  /** Je Kachel und Art die Einträge. */
  private kacheln: Map<Art, Eintrag[]>[] = [];
  private kx = 0;
  /** Töpfe neu füllen (Kamera bewegt oder Karte geändert); sonst bleiben sie wie im letzten Bild. */
  private neuFuellen = true;
  private letzteKamera = new THREE.Matrix4();
  private letzteStufe = '';
  private welt: WeltDaten;
  private m = new Float32Array(16);
  private grasZiel = { x: -999, z: -999 };
  private gras: Eintrag[] = [];
  /** Gebäudebelegung, mit der `gras` gestreut wurde (siehe `belegung`). */
  private grasBelegung = 0;
  private aus: Ausblendung | null = null;
  private ausSchluessel = '';

  constructor(welt: WeltDaten, g: Gemeinsam) {
    this.welt = welt;
    this.objekt.name = 'vegetation';
    this.stoff = patche(new THREE.MeshLambertMaterial({ vertexColors: true }), g, {
      name: 'brosiedler-baum',
      vertexKopf: BAUM_KOPF,
      vertexForm: WIND,
      fragmentKopf: 'varying float vKrone; varying float vNy;',
      fragmentFarbe: BAUM_FARBE,
    });
    this.grasStoff = patche(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), g, { name: 'brosiedler-gras', vertexForm: GRAS_WIND });
    for (const art of [...ARTEN, 'gras' as Art]) {
      for (let lod = 0; lod < 2; lod++) {
        if (art === 'gras' && lod > 0) continue;
        const geo = baumGeometrie(art, lod, 17 + ARTEN.indexOf(art) * 31);
        const t = new Instanzen(geo, art === 'gras' ? this.grasStoff : this.stoff, KAP[art], true);
        // Büsche sind zu klein für die Schattenkarte; unter ihnen liegt der Bodenschatten.
        t.mesh.castShadow = art !== 'gras' && art !== 'fels' && art !== 'busch';
        t.mesh.receiveShadow = true;
        this.toepfe.set(`${art}-${lod}`, t);
        this.objekt.add(t.mesh);
      }
    }
    this.schattenStoff = new THREE.ShaderMaterial({
      vertexShader: SCHATTEN_V,
      fragmentShader: SCHATTEN_F,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const scheibe = new THREE.PlaneGeometry(1, 1);
    scheibe.rotateX(-Math.PI / 2);
    this.bodenschatten = new Instanzen(scheibe, this.schattenStoff, KAP.laub + KAP.nadel);
    this.bodenschatten.mesh.renderOrder = 1;
    this.objekt.add(this.bodenschatten.mesh);
    this.baue(welt);
  }

  /** Bäume und Gras auf diesem Rechteck nicht zeichnen (Bauvorschau), null = alles zeigen. */
  ausblenden(a: Ausblendung | null): void {
    const k = a ? `${a.x}|${a.y}|${a.groesse}` : '';
    if (k === this.ausSchluessel) return;
    this.ausSchluessel = k;
    this.aus = a ? { ...a } : null;
    this.neuFuellen = true;
  }

  private ausgeblendet(fx: number, fy: number): boolean {
    const a = this.aus;
    return !!a && fx >= a.x && fx < a.x + a.groesse && fy >= a.y && fy < a.y + a.groesse;
  }

  private baue(w: WeltDaten): void {
    this.welt = w;
    this.grasZiel = { x: -999, z: -999 };
    const [nx, ny] = kachelZahl(w);
    this.kx = nx;
    this.kacheln = Array.from({ length: nx * ny }, () => new Map<Art, Eintrag[]>());
    for (let k = 0; k < nx * ny; k++) this.baueKachel(w, k);
    this.neuFuellen = true;
  }

  /** Teil-Update: nur die Kacheln mit geänderten Feldern neu bestücken (mit Rand: das Unterholz hängt an den Nachbarn). */
  karteGeaendert(w: WeltDaten, felder: number[] | null): void {
    if (!felder || kachelZahl(w)[0] !== this.kx) {
      this.baue(w);
      return;
    }
    this.welt = w;
    for (const k of kachelnVon(w, felder, 1)) this.baueKachel(w, k);
    this.neuFuellen = true;
    // Gras neu streuen: Es stünde sonst auf der frisch gezogenen Straße und an der alten Höhe.
    this.grasZiel = { x: -999, z: -999 };
  }

  /**
   * Fingerabdruck der Gebäudebelegung (Lage und Größe). Gebäude kommen ohne `version` in jedem
   * Bild neu; ändert sich die Belegung, muss das Gras darunter weg (oder auf dem Abriss neu wachsen).
   */
  private static belegung(w: WeltDaten): number {
    let h = w.gebaeude.length | 0;
    for (const g of w.gebaeude) h = (Math.imul(h, 31) + Math.imul(g.x + 1, 73856093) + Math.imul(g.y + 1, 19349663) + g.groesse) | 0;
    return h;
  }

  private baueKachel(w: WeltDaten, k: number): void {
    const karte = new Map<Art, Eintrag[]>();
    this.kacheln[k] = karte;
    const farbe = new THREE.Color();
    const kx = k % this.kx;
    const ky = (k - kx) / this.kx;
    const x0 = kx * CHUNK;
    const y0 = ky * CHUNK;
    const liste = (art: Art) => {
      let l = karte.get(art);
      if (!l) karte.set(art, (l = []));
      return l;
    };
    // Offenes Land, auf dem Unterholz stehen darf: kein Wasser, kein Baum, keine Straße, nicht Strand/Fels.
    const offen = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= w.breite || y >= w.hoehe) return false;
      const f = y * w.breite + x;
      const bo = w.boden[f];
      return !w.baum[f] && !w.strasse[f] && bo !== BODEN.wasser && bo !== BODEN.strand && bo !== BODEN.fels && bo !== BODEN.berg;
    };
    for (let y = y0; y < Math.min(w.hoehe, y0 + CHUNK); y++) {
      for (let x = x0; x < Math.min(w.breite, x0 + CHUNK); x++) {
        const f = y * w.breite + x;
        const baum = w.baum[f];
        const bo = w.boden[f];
        const h1 = hash01(x, y);
        const h2 = hash01(y + 1013, x + 7);
        const h3 = hash01(x * 7 + 3, y * 11 + 5);
        let art: Art | null = baum ? (AUS_BAUM[baum] ?? 'laub') : null;
        // Felsbrocken auf Fels und Bergen, ein paar am Strand.
        if (!art && !w.strasse[f]) {
          if ((bo === BODEN.fels && h1 < 0.22) || (bo === BODEN.berg && h1 < 0.08) || (bo === BODEN.strand && h1 < 0.012)) art = 'fels';
        }
        if (!art) continue;
        const px = x + 0.5 + (h1 - 0.5) * 0.5;
        const pz = y + 0.5 + (h2 - 0.5) * 0.5;
        const py = hoeheAn(w, px, pz);
        if (py < 0.05 && art !== 'fels') continue;
        const groesse = art === 'fels' ? 0.6 + h2 * 1.2 : art === 'busch' ? 0.8 + h1 * 0.6 : 0.85 + h2 * 0.5;
        // Verschiedene Höhen: Laub und Nadel streuen stärker (junge und alte Bäume nebeneinander).
        const sy = art === 'fels' ? 1 : art === 'laub' || art === 'nadel' ? 0.82 + h3 * 0.42 : 0.9 + h3 * 0.2;
        // Farbschwankung je Baum: etwas heller/dunkler, mal gelblicher.
        const v = 0.86 + h1 * 0.26;
        farbe.setRGB(v * (0.95 + h2 * 0.12), v, v * (0.9 + h1 * 0.1));
        liste(art).push({ x: px, y: py - 0.03, z: pz, dreh: h2 * Math.PI * 2, s: groesse, sy, r: farbe.r, g: farbe.g, b: farbe.b, fx: x, fy: y });
        if (art === 'fels') continue;
        // Dichter Wald: ein zweiter, kleinerer (jüngerer) Baum im selben Feld.
        if (art !== 'busch' && art !== 'palme' && hash01(x * 3 + 1, y * 5 + 2) < 0.35) {
          const qx = x + 0.5 - (h1 - 0.5) * 0.6;
          const qz = y + 0.5 - (h2 - 0.5) * 0.6 + 0.2;
          liste(art).push({ x: qx, y: hoeheAn(w, qx, qz) - 0.03, z: qz, dreh: h1 * 6.28, s: groesse * 0.72, sy: 0.85 + h1 * 0.3, r: farbe.r * 0.95, g: farbe.g, b: farbe.b * 0.95, fx: x, fy: y });
        }
        // Waldrand: Unterholz auf der offenen Seite, damit der Wald nicht wie eine Wand beginnt.
        if (art === 'laub' || art === 'nadel' || art === 'birke') {
          const seiten: [number, number][] = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ];
          for (let s = 0; s < 4; s++) {
            const [dx, dy] = seiten[s];
            if (!offen(x + dx, y + dy)) continue;
            const hs = hash01(x * 13 + s * 7, y * 17 + s);
            if (hs > 0.6) continue;
            // Genau an der Grenze, nicht verstreut auf der Wiese davor.
            const quer = (hash01(x + s * 31, y * 3) - 0.5) * 0.7;
            const bx = x + 0.5 + dx * (0.42 + hs * 0.2) + dy * quer;
            const bz = y + 0.5 + dy * (0.42 + hs * 0.2) + dx * quer;
            const by = hoeheAn(w, bx, bz);
            if (by < 0.05) continue;
            const vb = 0.72 + hs * 0.3;
            liste('busch').push({ x: bx, y: by - 0.02, z: bz, dreh: hs * 6.28, s: 0.6 + hs * 0.5, sy: 0.8 + hs * 0.5, r: vb * 0.95, g: vb, b: vb * 0.85, fx: x, fy: y });
          }
        }
      }
    }
  }

  aktualisiere(b: Bild): void {
    const belegung = Vegetation.belegung(b.welt);
    if (belegung !== this.grasBelegung) {
      this.grasBelegung = belegung;
      this.grasZiel = { x: -999, z: -999 };
      this.neuFuellen = true;
    }
    // Bäume stehen still (Wind macht der Shader): Nur neu sortieren, wenn sich die Kamera bewegt hat.
    const m = b.kamera.matrixWorld;
    if (!this.neuFuellen && this.letzteStufe === b.qualitaet && m.equals(this.letzteKamera)) return;
    this.neuFuellen = false;
    this.letzteKamera.copy(m);
    this.letzteStufe = b.qualitaet;
    const zaehler = new Map<string, number>();
    for (const k of this.toepfe.keys()) zaehler.set(k, 0);
    const weit = LOD_WEIT[b.qualitaet];
    const cx = b.kameraPos.x;
    const cy = b.kameraPos.y;
    const cz = b.kameraPos.z;
    const ny = this.kacheln.length / this.kx;
    // Größere Abstände: Büsche und Felsen fallen zuerst weg.
    const buschWeit = b.qualitaet === 'niedrig' ? 50 : 110;
    const schatten = b.qualitaet !== 'niedrig';
    let nSchatten = 0;
    for (let ky = 0; ky < ny; ky++) {
      for (let kx = 0; kx < this.kx; kx++) {
        const mx = (kx + 0.5) * CHUNK;
        const mz = (ky + 0.5) * CHUNK;
        if (!kugelSichtbar(b.frustum, mx, 2, mz, CHUNK * 0.75 + 4)) continue;
        const karte = this.kacheln[ky * this.kx + kx];
        for (const [art, liste] of karte) {
          for (const e of liste) {
            const r = e.s * 0.9;
            if (!kugelSichtbar(b.frustum, e.x, e.y + 0.5, e.z, r + 1.5)) continue;
            if (this.aus && this.ausgeblendet(e.fx, e.fy)) continue;
            const d = Math.hypot(e.x - cx, e.y - cy, e.z - cz);
            if ((art === 'busch' || art === 'fels') && d > buschWeit) continue;
            const lod = d < weit ? 0 : 1;
            const key = `${art}-${lod}`;
            const t = this.toepfe.get(key)!;
            const i = zaehler.get(key)!;
            schreibeMatrix(this.m, 0, e.x, e.y, e.z, e.dreh, e.s, e.s * e.sy);
            if (t.setze(i, this.m, 0, 0, 0, 0, 0, e.r, e.g, e.b)) zaehler.set(key, i + 1);
            if (schatten && art !== 'fels' && d < SCHATTEN_WEIT) {
              // Unter Bäumen breiter als unter Büschen; die Scheibe liegt knapp über dem Boden.
              const breite = e.s * (art === 'busch' ? 0.8 : art === 'birke' ? 0.85 : 1.15);
              schreibeMatrix(this.m, 0, e.x, e.y + 0.06, e.z, 0, breite, 1);
              if (this.bodenschatten.setze(nSchatten, this.m, 0, 0, 0, 0, 0)) nSchatten++;
            }
          }
        }
      }
    }
    this.bodenschatten.schliesse(nSchatten);
    // Grasbüschel nah an der Kamera, nur bei „hoch“.
    const grasTopf = this.toepfe.get('gras-0')!;
    let ng = 0;
    if (b.qualitaet === 'hoch' && b.abstand < 30) {
      if (Math.hypot(b.ziel.x - this.grasZiel.x, b.ziel.z - this.grasZiel.z) > 3) this.streueGras(b.ziel.x, b.ziel.z);
      for (const e of this.gras) {
        if (!kugelSichtbar(b.frustum, e.x, e.y, e.z, 0.4)) continue;
        if (this.aus && this.ausgeblendet(e.fx, e.fy)) continue;
        schreibeMatrix(this.m, 0, e.x, e.y, e.z, e.dreh, e.s);
        if (grasTopf.setze(ng, this.m, 0, 0, 0, 0, 0, e.r, e.g, e.b)) ng++;
      }
    }
    zaehler.set('gras-0', ng);
    for (const [k, t] of this.toepfe) t.schliesse(zaehler.get(k) ?? 0);
  }

  /** Gras auf Wiesen rund um das Blickziel — fest je Feld, damit es nicht springt. */
  private streueGras(x0: number, z0: number): void {
    this.grasZiel = { x: x0, z: z0 };
    const w = this.welt;
    this.gras = [];
    const r = GRAS_WEIT;
    const belegt = new Uint8Array(w.breite * w.hoehe);
    for (const g of w.gebaeude) for (let j = g.y; j < g.y + g.groesse; j++) for (let i = g.x; i < g.x + g.groesse; i++) belegt[j * w.breite + i] = 1;
    for (let y = Math.max(0, Math.floor(z0 - r)); y < Math.min(w.hoehe, z0 + r); y++) {
      for (let x = Math.max(0, Math.floor(x0 - r)); x < Math.min(w.breite, x0 + r); x++) {
        const f = y * w.breite + x;
        const bo = w.boden[f];
        if ((bo !== BODEN.wiese && bo !== BODEN.huegel && bo !== BODEN.waldboden) || w.strasse[f]) continue;
        if (belegt[f]) continue;
        for (let k = 0; k < 3; k++) {
          const h1 = hash01(x * 7 + k, y * 13 + 3);
          if (h1 > 0.75) continue;
          const h2 = hash01(y * 5 + k * 11, x * 3 + 1);
          const px = x + h1 * 1.33;
          const pz = y + h2;
          const v = 0.85 + h2 * 0.3;
          this.gras.push({ x: px, y: hoeheAn(w, px, pz) - 0.01, z: pz, dreh: h1 * 6.28, s: 0.6 + h2 * 0.5, sy: 1, r: v, g: v, b: v * 0.9, fx: x, fy: y });
        }
      }
    }
  }

  entsorge(): void {
    // `entsorge` gibt die Hülle samt geteilter Puffer frei; die Quellgeometrie war nie auf der GPU.
    for (const t of this.toepfe.values()) t.entsorge();
    this.bodenschatten.entsorge();
    this.stoff.dispose();
    this.grasStoff.dispose();
    this.schattenStoff.dispose();
  }
}
