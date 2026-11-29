/**
 * Gemeinsame Shader-Bausteine der Bühne: die Uniformen, die alle Stoffe
 * teilen (Zeit, Wind, Wolkenschatten, Nacht, Nässe), eine kachelbare
 * Rauschtextur statt teurem Rauschen im Shader, und `patche` — der eine Weg,
 * three-Stoffe (Lambert/Standard) zu erweitern, ohne Licht, Schatten und
 * Nebel selbst nachzubauen.
 */

import * as THREE from 'three';

export interface Gemeinsam {
  uZeit: { value: number };
  /** Windrichtung × Stärke in Feldern je Sekunde (für Wolken, Rauch, Bäume). */
  uWind: { value: THREE.Vector2 };
  /** 0..1: wie stark die Wolkenschatten sind (wolkig/Regen mehr). */
  uWolken: { value: number };
  /** 0 Tag … 1 Nacht: Fenster und Laternen leuchten. */
  uNacht: { value: number };
  /** 0..1: Regen macht den Boden dunkler. */
  uNass: { value: number };
  uRausch: { value: THREE.Texture };
}

export function erzeugeGemeinsam(): Gemeinsam {
  return {
    uZeit: { value: 0 },
    uWind: { value: new THREE.Vector2(0.9, 0.35) },
    uWolken: { value: 0.5 },
    uNacht: { value: 0 },
    uNass: { value: 0 },
    uRausch: { value: rauschTextur() },
  };
}

// ---------------------------------------------------------------------------
// Rauschtextur
// ---------------------------------------------------------------------------

let _rausch: THREE.DataTexture | null = null;

function h2(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Kachelbares Wertrauschen mit Periode `p` Zellen auf `n` Pixel. */
function kachelRauschen(n: number, p: number, s: number, oktaven: number): Float32Array {
  const aus = new Float32Array(n * n);
  let amp = 1;
  let summe = 0;
  for (let o = 0; o < oktaven; o++) {
    const per = p << o;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * per;
        const fy = (y / n) * per;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const tx = fx - ix;
        const ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const a = h2(ix % per, iy % per, s + o);
        const b = h2((ix + 1) % per, iy % per, s + o);
        const c = h2(ix % per, (iy + 1) % per, s + o);
        const d = h2((ix + 1) % per, (iy + 1) % per, s + o);
        aus[y * n + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    summe += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < aus.length; i++) aus[i] /= summe;
  return aus;
}

/** Kachelbares Pflaster: Abstand zur nächsten Zellgrenze (Worley F2−F1). */
function kachelSteine(n: number, zellen: number, s: number): Float32Array {
  const aus = new Float32Array(n * n);
  const pkt: number[][] = [];
  for (let j = 0; j < zellen; j++) for (let i = 0; i < zellen; i++) pkt.push([(i + 0.15 + 0.7 * h2(i, j, s)) / zellen, (j + 0.15 + 0.7 * h2(i, j, s + 1)) / zellen]);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      const ci = Math.floor(u * zellen);
      const cj = Math.floor(v * zellen);
      let f1 = 9;
      let f2 = 9;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = (ci + di + zellen) % zellen;
          const jj = (cj + dj + zellen) % zellen;
          const p = pkt[jj * zellen + ii];
          const qx = p[0] + Math.floor((ci + di) / zellen);
          const qy = p[1] + Math.floor((cj + dj) / zellen);
          const d = Math.hypot(u - qx, v - qy) * zellen;
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) f2 = d;
        }
      }
      aus[y * n + x] = Math.min(1, (f2 - f1) * 1.6);
    }
  }
  return aus;
}

/**
 * 256² RGBA, wiederholbar: R grob (8 Zellen, 4 Oktaven), G mittel
 * (32 Zellen), B fein (64 Zellen), A Pflastersteine (16 × 16).
 */
export function rauschTextur(): THREE.DataTexture {
  if (_rausch) return _rausch;
  const n = 256;
  const r = kachelRauschen(n, 8, 11, 4);
  const g = kachelRauschen(n, 32, 23, 2);
  const b = kachelRauschen(n, 64, 37, 1);
  const a = kachelSteine(n, 16, 51);
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    d[i * 4] = Math.round(r[i] * 255);
    d[i * 4 + 1] = Math.round(g[i] * 255);
    d[i * 4 + 2] = Math.round(b[i] * 255);
    d[i * 4 + 3] = Math.round(a[i] * 255);
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  _rausch = t;
  return t;
}

let _wellen: THREE.DataTexture | null = null;

/** Kachelbare Normalenkarte für Wellen (256², xyz in RGB). */
export function wellenTextur(): THREE.DataTexture {
  if (_wellen) return _wellen;
  const n = 256;
  const h = kachelRauschen(n, 16, 71, 3);
  const h2b = kachelRauschen(n, 8, 83, 2);
  for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.7 + h2b[i] * 0.3;
  const d = new Uint8Array(n * n * 4);
  const st = 7;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x - 1 + n) % n)]) * st;
      const dy = (h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x]) * st;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * n + x) * 4;
      d[i] = Math.round((-dx / l) * 127.5 + 127.5);
      d[i + 1] = Math.round((-dy / l) * 127.5 + 127.5);
      d[i + 2] = Math.round((1 / l) * 127.5 + 127.5);
      d[i + 3] = Math.round(h[y * n + x] * 255);
    }
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  _wellen = t;
  return t;
}

// ---------------------------------------------------------------------------
// GLSL
// ---------------------------------------------------------------------------

export const GLSL_GEMEINSAM = /* glsl */ `
uniform float uZeit;
uniform vec2 uWind;
uniform float uWolken;
uniform float uNacht;
uniform float uNass;
uniform sampler2D uRausch;
float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wolkenSchatten(vec2 xz) {
  vec2 p = xz * 0.006 + uWind * uZeit * 0.006;
  float n = texture(uRausch, p).r * 0.7 + texture(uRausch, p * 2.3 + 0.37).g * 0.3;
  return smoothstep(0.5, 0.72, n) * uWolken;
}
`;

export interface Patch {
  name: string;
  uniforms?: Record<string, { value: unknown }>;
  vertexKopf?: string;
  /** Nach `#include <begin_vertex>`: `transformed` ändern (Wind, Gehen). */
  vertexForm?: string;
  /** Nach `#include <project_vertex>`. `vWelt` ist dann gesetzt. */
  vertexEnde?: string;
  fragmentKopf?: string;
  /** Ersetzt die Grundfarbe nach `#include <color_fragment>`. */
  fragmentFarbe?: string;
  /** Nach `#include <normal_fragment_maps>` (Normale verbiegen). */
  fragmentNormale?: string;
  /** Nach der Lichtsumme (`#include <aomap_fragment>`): `reflectedLight` ändern. */
  fragmentLicht?: string;
  /** Nach `#include <emissivemap_fragment>`: `totalEmissiveRadiance` ändern. */
  fragmentLeuchten?: string;
  /** Wolkenschatten auf das direkte Licht (Vorgabe: ja). */
  wolken?: boolean;
}

/**
 * Erweitert einen three-Stoff. Jeder Patch bekommt `vWelt` (Weltpunkt) und
 * die gemeinsamen Uniformen. `name` trennt die Programme im Zwischenspeicher.
 */
export function patche<M extends THREE.Material>(m: M, g: Gemeinsam, p: Patch): M {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, g, p.uniforms ?? {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL_GEMEINSAM}\nvarying vec3 vWelt;\n${p.vertexKopf ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vertexForm ?? ''}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 bw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          bw = instanceMatrix * bw;
          #endif
          vWelt = (modelMatrix * bw).xyz;
        }
        ${p.vertexEnde ?? ''}`,
      );
    let f = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_GEMEINSAM}\nvarying vec3 vWelt;\n${p.fragmentKopf ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${p.fragmentFarbe ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.fragmentNormale ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${p.fragmentLeuchten ?? ''}`);
    const licht = `${p.wolken === false ? '' : 'reflectedLight.directDiffuse *= 1.0 - 0.38 * wolkenSchatten(vWelt.xz); reflectedLight.directSpecular *= 1.0 - 0.5 * wolkenSchatten(vWelt.xz);'}\n${p.fragmentLicht ?? ''}`;
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${licht}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => p.name;
  return m;
}

/** Tiefenstoff für Schatten, der dieselbe Form-Änderung kennt (Bauen, Wind). */
export function schattenStoff(g: Gemeinsam, p: Pick<Patch, 'name' | 'uniforms' | 'vertexKopf' | 'vertexForm'> & { fragmentKopf?: string; verwerfen?: string }): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, g, p.uniforms ?? {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL_GEMEINSAM}\n${p.vertexKopf ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vertexForm ?? ''}`);
    if (p.verwerfen) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${p.fragmentKopf ?? ''}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${p.verwerfen}`);
    }
  };
  m.customProgramCacheKey = () => `${p.name}-tiefe`;
  return m;
}
