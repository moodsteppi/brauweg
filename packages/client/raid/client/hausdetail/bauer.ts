// Sammelt Quader in Wandkoordinaten (u längs, v hoch, a = Abstand vor der Wand, negativ = in der Wand) zu einer Geometrie. Alle festen
// Teile an den Häusern gehen durch diesen Bauer und dasselbe Material, damit je Feld nur ein Zeichenaufruf entsteht.
import * as THREE from 'three';
import { LATERNEN_GLSL, laternenUniforms } from '../laternen.ts';
import type { Wand } from './raster.ts';
import type { Farbe } from './stil.ts';

export class Bauer {
  private p: number[] = []; private n: number[] = []; private f: number[] = []; private s: number[] = []; private i: number[] = [];
  get leer() { return this.i.length === 0; }

  /** Viereck aus vier Punkten (Weltkoordinaten der Daten: x Ost, y Nord, z hoch), von vorn gegen den Uhrzeigersinn */
  viereck(a: number[], b: number[], c: number[], d: number[], farbe: Farbe, rau = 0.8, metall = 0) {
    // Normale aus den beiden Diagonalen: stimmt auch, wenn das Viereck zum Dreieck zusammenfällt (zwei gleiche Ecken)
    const ex = c[0] - a[0], ey = c[1] - a[1], ez = c[2] - a[2], gx = d[0] - b[0], gy = d[1] - b[1], gz = d[2] - b[2];
    let nx = ey * gz - ez * gy, ny = ez * gx - ex * gz, nz = ex * gy - ey * gx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const o = this.p.length / 3;
    this.p.push(a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1], d[0], d[2], -d[1]);
    for (let k = 0; k < 4; k++) { this.n.push(nx, nz, -ny); this.f.push(farbe[0], farbe[1], farbe[2]); this.s.push(rau, metall); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** Quader an der Wand; weg = Seiten, die niemand sieht: 'r' Rückseite (Standard), 'u' unten, 'o' oben, 'l'/'n' Seiten bei u0/u1 */
  quader(w: Wand, u0: number, u1: number, v0: number, v1: number, a0: number, a1: number, farbe: Farbe, rau = 0.8, metall = 0, weg = 'r') {
    const P = (u: number, v: number, a: number) => [w.x0 + w.ux * u + w.nx * a, w.y0 + w.uy * u + w.ny * a, w.z0 + v];
    const V = (a: number[], b: number[], c: number[], d: number[]) => (rechts ? this.viereck(a, b, c, d, farbe, rau, metall) : this.viereck(d, c, b, a, farbe, rau, metall));
    // u läuft je nach Wand rechts- oder linksherum: Umlaufsinn anpassen, sonst zeigen die Flächen nach innen
    const rechts = w.ux * w.ny - w.uy * w.nx < 0;
    V(P(u0, v0, a1), P(u1, v0, a1), P(u1, v1, a1), P(u0, v1, a1));
    if (!weg.includes('r')) V(P(u1, v0, a0), P(u0, v0, a0), P(u0, v1, a0), P(u1, v1, a0));
    if (!weg.includes('l')) V(P(u0, v0, a0), P(u0, v0, a1), P(u0, v1, a1), P(u0, v1, a0));
    if (!weg.includes('n')) V(P(u1, v0, a1), P(u1, v0, a0), P(u1, v1, a0), P(u1, v1, a1));
    if (!weg.includes('o')) V(P(u0, v1, a1), P(u1, v1, a1), P(u1, v1, a0), P(u0, v1, a0));
    if (!weg.includes('u')) V(P(u0, v0, a0), P(u1, v0, a0), P(u1, v0, a1), P(u0, v0, a1));
  }
  /** Rohr zwischen zwei Datenpunkten */
  rohr(a: number[], b: number[], r: number, farbe: Farbe, rau = 0.45, metall = 0.6, ecken = 8) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), q = Math.abs(d.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const e = new THREE.Vector3().crossVectors(d, q).normalize(), g = new THREE.Vector3().crossVectors(d, e), o = this.p.length / 3;
    for (let k = 0; k <= ecken; k++) {
      const w = (k / ecken) * Math.PI * 2, x = e.x * Math.cos(w) + g.x * Math.sin(w), y = e.y * Math.cos(w) + g.y * Math.sin(w), z = e.z * Math.cos(w) + g.z * Math.sin(w);
      for (const s of [a, b]) { this.p.push(s[0] + x * r, s[2] + z * r, -(s[1] + y * r)); this.n.push(x, z, -y); this.f.push(...farbe); this.s.push(rau, metall); }
      if (k) { const c = o + k * 2; this.i.push(c - 2, c, c - 1, c, c + 1, c - 1); }
    }
  }
  geometrie(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.f, 3)); g.setAttribute('stoff', new THREE.Float32BufferAttribute(this.s, 2));
    g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}

let mat: THREE.MeshStandardMaterial | null = null;
/** Nachtanteil für die Spiegelung im Glas; index.ts setzt hier das gemeinsame Objekt ein */
export const TEIL_NACHT = { wert: { value: 0 } };
/** GLSL für alle Materialien aus Vertexfarbe + stoff: leichtes Korn nach Weltlage (sonst wirken Zargen und Bänke wie Plastik) und Glas.
 *  metall ≥ 2 = Glas: dunkel, glatt, spiegelt einen gerechneten Himmel (die Umgebungskarte ist dafür zu schwach) */
export function teilShader(sh: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }) {
  sh.uniforms.uTeilNacht = TEIL_NACHT.wert; laternenUniforms(sh.uniforms);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 stoff; varying vec2 vStoff; varying vec3 vTeilW, vTeilN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStoff = stoff;')
    .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 tw = vec4(transformed, 1.0); vec3 tn = objectNormal;
#ifdef USE_INSTANCING
  tw = instanceMatrix * tw; tn = mat3(instanceMatrix) * tn;
#endif
  vTeilW = (modelMatrix * tw).xyz; vTeilN = mat3(modelMatrix) * tn; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vStoff; varying vec3 vTeilW, vTeilN; uniform float uTeilNacht;${LATERNEN_GLSL}
float tkH(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float tkR(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(tkH(i), tkH(i + vec3(1, 0, 0)), f.x), mix(tkH(i + vec3(0, 1, 0)), tkH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(tkH(i + vec3(0, 0, 1)), tkH(i + vec3(1, 0, 1)), f.x), mix(tkH(i + vec3(0, 1, 1)), tkH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
    .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vStoff.x; vec3 teilGlanz = vec3(0.0);
{ float weg = length(vTeilW - cameraPosition), korn = tkR(vTeilW * 6.0) * 0.6 + mix(tkR(vTeilW * 47.0), 0.5, smoothstep(6.0, 14.0, weg)) * 0.4;
  if (vStoff.y > 1.5) {
    vec3 n = normalize(vTeilN), V = normalize(cameraPosition - vTeilW); if (dot(n, V) < 0.0) n = -n;
    vec3 r = reflect(-V, n); float fresnel = 0.05 + 0.95 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    vec3 himmel = mix(vec3(0.1, 0.105, 0.1), mix(vec3(0.75, 0.82, 0.9), vec3(0.24, 0.4, 0.68), clamp(r.y * 1.6, 0.0, 1.0)), smoothstep(0.02, 0.16, r.y));
    teilGlanz = himmel * (fresnel + 0.05) * mix(1.0, 0.05, uTeilNacht); roughnessFactor = 0.06 + 0.1 * korn;
  } else { diffuseColor.rgb *= 0.92 + 0.16 * korn; roughnessFactor = clamp(roughnessFactor * (0.9 + 0.2 * korn), 0.05, 1.0); } }`)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStoff.y > 1.5 ? 0.0 : vStoff.y;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n// Laternenlicht wie in der Fassade (stadt.ts), sonst stehen Türen, Eckquader und Rohre nachts schwarz vor der hellen Wand\ntotalEmissiveRadiance += teilGlanz + diffuseColor.rgb * laternenlicht(vTeilW);');
}
/** gemeinsames Material: Vertexfarbe, Rauheit und Metall je Ecke */
export function teilMaterial() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  mat.onBeforeCompile = teilShader;
  mat.customProgramCacheKey = () => 'hausdetail-teile';
  return mat;
}
