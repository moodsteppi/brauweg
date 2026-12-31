// Was das Auto auf seine Umgebung legt, in einer Zeichnung für alle Wagen: weicher Schatten unter dem Boden, nachts der Lichtkegel auf der
// Straße und der Schein um Scheinwerfer und Rücklichter (kein echtes Licht, sonst kostet jeder Wagen Rechenzeit).
import * as THREE from 'three';
import { einheit, nurFarbe } from './stoff.ts';

const S = 20;
export class Lichtschein {
  readonly netz: THREE.Mesh; private puffer: THREE.InstancedInterleavedBuffer; private geo: THREE.InstancedBufferGeometry; private n = 0; private platz = 300;
  constructor() {
    const g = this.geo = new THREE.InstancedBufferGeometry(), p: number[] = [], t: number[] = [], idx: number[] = [];
    [[0, 0], [1, 0], [2, 1], [2, -1], [3, 1], [3, -1]].forEach(([art, s], k) => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x, y, 0); t.push(art, s); } const o = k * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('art', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(idx);
    this.puffer = new THREE.InstancedInterleavedBuffer(new Float32Array(this.platz * S), S, 1); this.puffer.setUsage(THREE.DynamicDrawUsage);
    ['iOrt', 'iDreh', 'iVorn', 'iHeck', 'iMass'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.puffer, 4, i * 4))); g.instanceCount = 0;
    this.netz = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: einheit,
      vertexShader: `attribute vec2 art; attribute vec4 iOrt, iDreh, iVorn, iHeck, iMass; varying vec2 vU; flat varying float vArt, vStark;
        vec3 q(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
        void main() { vU = position.xy; vArt = art.x; vStark = art.x < 0.5 ? iMass.z : art.x < 1.5 ? iVorn.w : art.x < 2.5 ? iVorn.w : iHeck.w; vec3 p; float an = vStark > 0.004 ? 1.0 : 0.0;
          if (art.x < 1.5) { p = art.x < 0.5 ? vec3(position.x * (iMass.x * 0.5 + 0.28), 0.03, position.y * (iMass.y * 0.5 + 0.28)) : vec3(position.x * mix(0.8, 4.6, position.y * 0.5 + 0.5), 0.05, mix(iVorn.z - 0.1, iVorn.z + 19.0, position.y * 0.5 + 0.5));
            gl_Position = projectionMatrix * viewMatrix * vec4(iOrt.xyz + q(iDreh, p) * an, 1.0); return; }
          bool vorn = art.x < 2.5; vec3 l = vorn ? iVorn.xyz : iHeck.xyz; vec3 r = q(iDreh, vec3(0.0, 0.0, vorn ? 1.0 : -1.0)), w = iOrt.xyz + q(iDreh, vec3(l.x * art.y, l.y, l.z + (vorn ? 0.04 : -0.04)));
          float zu = max(0.0, dot(normalize(cameraPosition - w), r)); vStark *= zu * zu; vec4 mv = viewMatrix * vec4(w, 1.0); mv.xy += position.xy * (vorn ? 0.55 : 0.26) * an * (1.0 + 0.012 * -mv.z); mv.z += 0.12; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vU; flat varying float vArt, vStark; 
        void main() { float r = length(vU);
          if (vArt < 0.5) { vec2 d = smoothstep(vec2(1.0), vec2(0.55), abs(vU)); gl_FragColor = vec4(0.0, 0.0, 0.0, d.x * d.y * vStark); return; }
          if (vArt < 1.5) { float l = vU.y * 0.5 + 0.5, b = abs(vU.x); float a = smoothstep(0.0, 0.10, l) * pow(1.0 - l, 1.7) * (1.0 - smoothstep(0.35, 1.0, b)) * (0.8 + 0.35 * smoothstep(0.55, 0.2, abs(b - 0.42))); gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * a * vStark * 0.42, 0.0); return; }
          float k = pow(max(0.0, 1.0 - r), 2.6) + 0.35 * pow(max(0.0, 1.0 - r), 9.0); gl_FragColor = vec4((vArt < 2.5 ? vec3(1.0, 0.92, 0.76) * 1.5 : vec3(1.0, 0.05, 0.02) * 0.9) * k * vStark, 0.0); }` }));
    this.netz.frustumCulled = false; this.netz.renderOrder = 2; this.netz.name = 'autoschein'; nurFarbe(this.netz, g, () => this.n);
  }
  leeren() { this.n = 0; }
  dazu(ort: ArrayLike<number>, vorn: readonly number[], vStark: number, heck: readonly number[], hStark: number, breit: number, lang: number, schatten: number) {
    if (this.n >= this.platz) return; const a = this.puffer.array as Float32Array, o = this.n++ * S;
    for (let i = 0; i < 8; i++) a[o + i] = ort[i]; a[o + 8] = vorn[0]; a[o + 9] = vorn[1]; a[o + 10] = vorn[2]; a[o + 11] = vStark; a[o + 12] = heck[0]; a[o + 13] = heck[1]; a[o + 14] = heck[2]; a[o + 15] = hStark; a[o + 16] = breit; a[o + 17] = lang; a[o + 18] = schatten; a[o + 19] = 0;
  }
  abschliessen() { this.geo.instanceCount = this.n; this.netz.visible = this.n > 0; if (this.n) { this.puffer.clearUpdateRanges(); this.puffer.addUpdateRange(0, this.n * S); this.puffer.needsUpdate = true; } }
}
