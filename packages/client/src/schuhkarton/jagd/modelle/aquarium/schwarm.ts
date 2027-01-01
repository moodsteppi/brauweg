/**
 * Die kleinen Fische. Sie bilden wirklich einen Schwarm: Jeder hält Abstand zu den nächsten, schwimmt in ihre Richtung und bleibt bei ihnen; dazu weicht er Fels und Wänden aus, und vor allem,
 * was groß ist und sich nähert, stiebt er davon. Gerechnet wird auf dem Gerät und nur, solange man sie sieht: Sie sind reine Zierde.
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';

import { RIFFHOEHLE, RIFFSIMS, WRACK } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Uniformen } from '../../../modelle/stil-haus';
import type { Zufall } from '../formen';
import { WASSER } from './mass';
import { WASSER_GLSL, type Wasseruniformen } from './stoff';

/** Drei Schwärme, jeder mit eigenem Kleid: Rücken, Bauch, Streif. `um` wandert der Punkt, dem er folgt. */
const ARTEN = [
  { zahl: 34, gross: 0.3, farben: ['#2f6fa8', '#bff4ff', '#6dffe6'], um: { x: 56.5, y: 6.4, z: 60.6, rx: 6.2, ry: 1.7, rz: 1.5 }, takt: 0.021, tempo: 1.5 },
  { zahl: 22, gross: 0.42, farben: ['#c9406f', '#ffd9c9', '#ffe07a'], um: { x: 55.6, y: 2.9, z: 60.3, rx: 5.5, ry: 0.9, rz: 1.1 }, takt: -0.016, tempo: 1.2 },
  { zahl: 16, gross: 0.24, farben: ['#7b4fc0', '#e6d2ff', '#9dff9a'], um: { x: 52.5, y: 9.2, z: 60.9, rx: 3.6, ry: 1.0, rz: 1.6 }, takt: 0.03, tempo: 1.35 },
] as const;
/** Abstand, den sie halten; so weit sehen sie einander; so nah darf Großes kommen. */
const ABSTAND = 0.42, SICHT = 1.5, SCHEU = 1.9;
const FELS = [{ x0: RIFFHOEHLE.x0 - 1, x1: RIFFHOEHLE.x1, y1: RIFFHOEHLE.dach, z0: RIFFHOEHLE.z0, z1: 65 }, { x0: RIFFSIMS.x0 - 1, x1: RIFFSIMS.x1, y1: RIFFSIMS.hoehe, z0: RIFFSIMS.z0, z1: 65 }, { x0: WRACK.x - 1.4, x1: WRACK.x + 1.4, y1: WRACK.hoehe, z0: WRACK.z - 1.4, z1: WRACK.z + 1.4 }] as const;

/** Die Rechnung allein, ohne Bild: für die Prüfung. */
export class Schwarm {
  readonly zahl: number; readonly art: Uint8Array; readonly x: Float32Array; readonly v: Float32Array;
  private readonly phase = new Float32Array(3);
  constructor(w: Zufall, teil = 1) {
    const je = ARTEN.map((a) => Math.round(a.zahl * teil)); this.zahl = je.reduce((a, b) => a + b, 0);
    this.art = new Uint8Array(this.zahl); this.x = new Float32Array(this.zahl * 3); this.v = new Float32Array(this.zahl * 3);
    let i = 0;
    for (const [nr, n] of je.entries()) { const { um } = ARTEN[nr]!; for (let j = 0; j < n; j++, i++) { this.art[i] = nr; this.x.set([um.x + (w() - 0.5) * 2, um.y + (w() - 0.5), um.z + (w() - 0.5) * 1.4], i * 3); this.v.set([w() - 0.5, 0, w() - 0.5], i * 3); } }
  }
  schritt(dt: number, zeit: number, grosse: readonly Punkt3[]): void {
    const { x, v, art, zahl } = this, W = WASSER;
    for (let i = 0; i < zahl; i++) {
      const a = ARTEN[art[i]!]!, k = i * 3, px = x[k]!, py = x[k + 1]!, pz = x[k + 2]!; let ax = 0, ay = 0, az = 0, mx = 0, my = 0, mz = 0, rx = 0, ry = 0, rz = 0, n = 0;
      for (let j = 0; j < zahl; j++) {
        if (j === i || art[j] !== art[i]) continue;
        const q = j * 3, dx = x[q]! - px, dy = x[q + 1]! - py, dz = x[q + 2]! - pz, d = dx * dx + dy * dy + dz * dz;
        if (d > SICHT * SICHT) continue;
        n++; mx += dx; my += dy; mz += dz; rx += v[q]!; ry += v[q + 1]!; rz += v[q + 2]!;
        if (d < ABSTAND * ABSTAND) { const e = (ABSTAND - Math.sqrt(d)) / (Math.sqrt(d) + 0.02); ax -= dx * e * 9; ay -= dy * e * 9; az -= dz * e * 9; }
      }
      if (n) { ax += (mx / n) * 0.9 + (rx / n - v[k]!) * 1.7; ay += (my / n) * 0.9 + (ry / n - v[k + 1]!) * 1.7; az += (mz / n) * 0.9 + (rz / n - v[k + 2]!) * 1.7; }
      const w = zeit * a.takt * 2 * Math.PI, zx = a.um.x + Math.cos(w) * a.um.rx - px, zy = a.um.y + Math.sin(w * 2.3) * a.um.ry - py, zz = a.um.z + Math.sin(w * 1.6) * a.um.rz - pz, zl = Math.hypot(zx, zy, zz) + 0.01;
      const zieht = Math.min(1.5, zl * 0.55); ax += (zx / zl) * zieht; ay += (zy / zl) * zieht; az += (zz / zl) * zieht;
      // Jeder hat ein wenig seinen eigenen Kopf.
      ax += 0.5 * Math.sin(zeit * 0.9 + i * 2.1); ay += 0.25 * Math.sin(zeit * 1.3 + i * 1.3); az += 0.5 * Math.cos(zeit * 0.8 + i * 1.7);
      let eilt = 1;
      for (const g of grosse) { const dx = px - g.x, dy = py - g.y, dz = pz - g.z, d = Math.hypot(dx, dy, dz); if (d < SCHEU) { const s = (1 - d / SCHEU) * 22 / (d + 0.1); ax += dx * s; ay += dy * s; az += dz * s; eilt = Math.max(eilt, 1 + 2.2 * (1 - d / SCHEU)); } }
      const wand = (ab: number): number => (ab < 0.7 ? (0.7 - ab) * 14 : 0);
      ax += wand(px - W.x0) - wand(W.x1 - px); ay += wand(py - 0.3) - wand(W.y1 - 0.2 - py); az += wand(pz - W.z0) - wand(W.z1 - pz);
      for (const f of FELS) { if (px > f.x0 - 0.5 && px < f.x1 + 0.5 && pz > f.z0 - 0.5 && pz < f.z1 + 0.5 && py < f.y1 + 0.5) { const o = f.y1 + 0.5 - py, r = f.x1 + 0.5 - px, h = pz - f.z0 + 0.5, m = Math.min(o, r, h); if (m === o) ay += o * 16; else if (m === r) ax += r * 16; else az -= h * 16; } }
      // Steil hinauf schwimmt niemand gern.
      ay -= v[k + 1]! * 0.9;
      const hoechstens = a.tempo * eilt; let nx = v[k]! + ax * dt, ny = v[k + 1]! + ay * dt, nz = v[k + 2]! + az * dt; const l = Math.hypot(nx, ny, nz) + 1e-5, soll = Math.max(a.tempo * 0.5, Math.min(hoechstens, l)) / l;
      nx *= soll; ny *= soll; nz *= soll; v[k] = nx; v[k + 1] = ny; v[k + 2] = nz;
    }
    for (let i = 0; i < zahl * 3; i += 3) { x[i] = Math.min(W.x1 - 0.12, Math.max(W.x0 + 0.12, x[i]! + v[i]! * dt)); x[i + 1] = Math.min(W.y1 - 0.15, Math.max(0.25, x[i + 1]! + v[i + 1]! * dt)); x[i + 2] = Math.min(W.z1 - 0.12, Math.max(W.z0 + 0.12, x[i + 2]! + v[i + 2]! * dt)); }
    void this.phase;
  }
}

const VERTEX = /* glsl */ `
  attribute vec3 aOrt, aNach, aRuecken, aBauch, aStreif; attribute vec2 aWie; attribute float aTeil;
  varying vec3 vOrt, vLok, vRuecken, vBauch, vStreif; varying float vTeil;
  ${WASSER_GLSL}
  void main() {
    vec3 p = position; float hinten = 0.5 - p.z, schlag = uUhr * (6.0 + 3.0 * length(aNach)) + aWie.x;
    p.x += sin(schlag - hinten * 3.2) * 0.13 * hinten * hinten * 1.6;
    vec3 f = normalize(aNach + vec3(0.0, 0.0, 1e-4)), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), o = cross(f, r);
    vLok = position; vTeil = aTeil; vRuecken = aRuecken; vBauch = aBauch; vStreif = aStreif;
    vOrt = aOrt + (r * p.x + o * p.y + f * p.z) * aWie.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(vOrt, 1.0);
  }`;
const FRAGMENT = /* glsl */ `
  uniform float uTag;
  varying vec3 vOrt, vLok, vRuecken, vBauch, vStreif; varying float vTeil;
  ${WASSER_GLSL}
  void main() {
    vec3 c = mix(vBauch, vRuecken, smoothstep(-0.06, -0.02, vLok.y)); float leuchtet = 0.0;
    if (vTeil < 0.5) { float s = smoothstep(0.03, 0.02, abs(vLok.y - 0.015)) * step(-0.3, vLok.z) * step(vLok.z, 0.2); c = mix(c, vStreif, s); leuchtet = s; }
    else c = mix(vStreif, vRuecken, 0.35);
    vec2 a = vec2(vLok.z - 0.3, vLok.y - 0.04); float d = length(a);
    if (vTeil < 0.5) { if (d < 0.07) c = vec3(1.0, 0.98, 0.92); if (d < 0.04) c = vec3(0.03, 0.02, 0.06); }
    c *= mix(0.5, 1.0, uTag) * (0.82 + 0.3 * smoothstep(-0.1, 0.1, vLok.y)); c += vStreif * leuchtet * 0.5 + c * lichtnetz(vOrt.xz * 1.3, 0.08) * 0.4;
    c = mix(c, wasserton(vOrt), wassertrueb(vOrt) * (1.0 - leuchtet * 0.5));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;
/** Ein Fisch von der Länge 1, nach +z: ein Körper aus acht Seiten, Schwanz und Rückenflosse. */
function form(): BufferGeometry {
  const ort: number[] = [], teil: number[] = [], index: number[] = [], e = (x: number, y: number, z: number, t = 0): number => { ort.push(x, y, z); teil.push(t); return ort.length / 3 - 1; };
  const nase = e(0, 0, 0.5), wurzel = e(0, 0, -0.32), ring = (z: number, b: number, h: number): number[] => [[1, 0], [0.7, 0.75], [0, 1], [-0.7, 0.75], [-1, 0], [-0.7, -0.75], [0, -1], [0.7, -0.75]].map(([x, y]) => e(x! * b, y! * h, z)), v = ring(0.28, 0.07, 0.13), m = ring(0.02, 0.085, 0.185);
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; index.push(nase, v[i]!, v[j]!, v[i]!, m[i]!, m[j]!, v[i]!, m[j]!, v[j]!, m[i]!, wurzel, m[j]!); }
  const [a, b, c, d] = [e(0, 0, -0.28, 1), e(0, 0.2, -0.52, 1), e(0, 0, -0.42, 1), e(0, -0.2, -0.52, 1)], [f, g, h] = [e(0, 0.17, 0.1, 1), e(0, 0.3, -0.1, 1), e(0, 0.12, -0.14, 1)];
  index.push(a, b, c, a, c, d, f, g, h);
  const q = new BufferGeometry(); q.setAttribute('position', new Float32BufferAttribute(ort, 3)); q.setAttribute('aTeil', new Float32BufferAttribute(teil, 1)); q.setIndex(index);
  return q;
}

export interface Schwarmbild { netz: Mesh; schritt(dt: number, zeit: number, grosse: readonly Punkt3[]): void; entsorgen(): void }
export function baueSchwarm(u: Wasseruniformen, haus: Pick<Uniformen, 'uTag'>, w: Zufall, fein: boolean): Schwarmbild {
  const s = new Schwarm(w, fein ? 1 : 0.45), eins = form(), g = new InstancedBufferGeometry(), f = new Color(), farbe = (i: number): number[] => Array.from(s.art).flatMap((a) => { f.set(ARTEN[a]!.farben[i]!); return [f.r, f.g, f.b]; });
  g.index = eins.index; g.attributes.position = eins.getAttribute('position'); g.setAttribute('aTeil', eins.getAttribute('aTeil')); g.instanceCount = s.zahl;
  const ort = new InstancedBufferAttribute(new Float32Array(s.x), 3), nach = new InstancedBufferAttribute(new Float32Array(s.v), 3);
  g.setAttribute('aOrt', ort); g.setAttribute('aNach', nach);
  for (const [i, n] of ['aRuecken', 'aBauch', 'aStreif'].entries()) g.setAttribute(n, new InstancedBufferAttribute(new Float32Array(farbe(i)), 3));
  g.setAttribute('aWie', new InstancedBufferAttribute(new Float32Array(Array.from(s.art).flatMap((a, i) => [i * 1.9, ARTEN[a]!.gross * (0.85 + 0.3 * w())])), 2));
  const stoff = new ShaderMaterial({ side: DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...u, uTag: haus.uTag } }), netz = new Mesh(g, stoff);
  netz.name = 'aquariumschwarm'; netz.frustumCulled = false; netz.raycast = () => {};
  return {
    netz,
    schritt(dt, zeit, grosse) {
      const n = Math.max(1, Math.min(3, Math.ceil(dt / 0.034))); for (let i = 0; i < n; i++) s.schritt(Math.min(dt, 0.1) / n, zeit, grosse);
      (ort.array as Float32Array).set(s.x); ort.needsUpdate = true;
      // Weich nachgezogen: Im Gedränge zuckte sonst die Richtung.
      const r = nach.array as Float32Array, z = 1 - Math.exp(-dt * 7); for (let i = 0; i < r.length; i++) r[i]! += (s.v[i]! - r[i]!) * z; nach.needsUpdate = true;
    },
    entsorgen() { g.dispose(); eins.dispose(); stoff.dispose(); netz.removeFromParent(); },
  };
}
