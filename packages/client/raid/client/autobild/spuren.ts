// Reifenspuren auf der Straße: ein Ringpuffer aus Vierecken, die nach einer halben Minute verblassen.
import * as THREE from 'three';
import { einheit } from './stoff.ts';

const N = 700, DAUER = 28;
export class Spuren {
  readonly netz: THREE.Mesh;
  private pos = new Float32Array(N * 12); private dat = new Float32Array(N * 12); private i = 0; private von = 0; private schmutzig = false; private zuletzt = -1e3;
  private letzte = new Map<string, [number, number, number]>();
  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = []; for (let k = 0; k < N; k++) { const o = k * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    this.dat.fill(-1e3); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('daten', new THREE.BufferAttribute(this.dat, 3)); g.setIndex(idx);
    this.netz = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: einheit, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 daten; varying vec3 vD; varying vec3 vP; void main() { vD = daten; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uZeit; varying vec3 vD; varying vec3 vP; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() { float rand = smoothstep(1.0, 0.7, abs(vD.y)), rille = 0.72 + 0.28 * smoothstep(0.2, 0.5, abs(fract(vD.y * 2.5) - 0.5) * 2.0), alt = clamp(1.0 - (uZeit - vD.x) / ${DAUER}.0, 0.0, 1.0);
          gl_FragColor = vec4(vec3(0.012), rand * rille * alt * vD.z * (0.75 + 0.25 * h(floor(vP.xz * 60.0)))); }` }));
    this.netz.frustumCulled = false; this.netz.renderOrder = 1; this.netz.name = 'autospuren'; this.netz.visible = false;
  }
  /** Rad an der Stelle (three-Koordinaten); stark 0 setzt ab */
  rad(wer: string, x: number, y: number, z: number, stark: number, breit = 0.095) {
    const l = this.letzte.get(wer); if (stark < 0.05) { if (l) this.letzte.delete(wer); return; }
    if (!l) { this.letzte.set(wer, [x, y, z]); return; }
    const dx = x - l[0], dz = z - l[2], d = Math.hypot(dx, dz); if (d < 0.22) return; if (d > 4) { this.letzte.set(wer, [x, y, z]); return; }
    const qx = -dz / d * breit, qz = dx / d * breit, o = this.i * 12, p = this.pos, t = einheit.uZeit.value, h = 0.018;
    p.set([l[0] - qx, l[1] + h, l[2] - qz, l[0] + qx, l[1] + h, l[2] + qz, x - qx, y + h, z - qz, x + qx, y + h, z + qz], o); this.dat.set([t, -1, stark, t, 1, stark, t, -1, stark, t, 1, stark], o);
    const g = this.netz.geometry; for (const k of ['position', 'daten']) { const a = g.attributes[k] as THREE.BufferAttribute; a.addUpdateRange(o, 12); a.needsUpdate = true; }
    this.i = (this.i + 1) % N; this.letzte.set(wer, [x, y, z]); this.schmutzig = true; this.zuletzt = t;
  }
  /** nach dem Zeichnen: hochgeladene Bereiche vergessen */
  fertig() { const alt = einheit.uZeit.value - this.zuletzt; this.netz.visible = alt >= 0 && alt < DAUER; if (!this.schmutzig) return; this.schmutzig = false; this.netz.onAfterRender = () => { for (const k of ['position', 'daten']) (this.netz.geometry.attributes[k] as THREE.BufferAttribute).clearUpdateRanges(); }; }
}
