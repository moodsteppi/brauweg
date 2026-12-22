// Rauch, Staub, Flammen, Funken und Glut der Autos: ein einziges Instanznetz mit festem Vorrat. Jeder Schwaden ist eine zur Kamera
// gedrehte Fläche, in der der Shader eine ausgefranste Kugel rechnet (Dichte aus Rauschen, Licht von der Sonnenseite) – deshalb wirkt
// er wie Volumen und nicht wie ein Bild. Farbe vormultipliziert: Rauch deckt, Feuer und Funken leuchten nur dazu.
import * as THREE from 'three';
import { einheit, HIMMEL, nurFarbe } from './stoff.ts';

export const ART = { RAUCH: 0, FEUER: 1, FUNKE: 2 };
const B = 16; // Werte je Schwaden im Puffer

export class Schwaden {
  readonly netz: THREE.Mesh;
  private n: number; private naechster = 0;
  /** x y z, vx vy vz, alter dauer, gross0 gross1, r g b deck, art drehen, boden, samen */
  private w: Float32Array; private puffer: THREE.InstancedInterleavedBuffer; private geo: THREE.InstancedBufferGeometry;
  lebend = 0;
  constructor(handy: boolean) {
    this.n = handy ? 150 : 700; this.w = new Float32Array(this.n * 18);
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.puffer = new THREE.InstancedInterleavedBuffer(new Float32Array(this.n * B), B, 1); this.puffer.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.puffer, 4, i * 4))); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...einheit },
      vertexShader: `attribute vec4 iA, iB, iC, iD; varying vec2 vU; flat varying vec4 vC, vD; varying float vBoden; varying vec3 vW; varying vec3 vR, vO;
        #include <common>
        #include <fog_pars_vertex>
        void main() {
          vU = position.xy; vC = iC; vD = iD; vec4 mv = viewMatrix * vec4(iA.xyz, 1.0); vec2 p = position.xy * iA.w;
          if (iD.x > 0.5) { // Feuer und Funken strecken sich in Flugrichtung
            vec3 v = (viewMatrix * vec4(iB.xyz, 0.0)).xyz; vec2 r = length(v.xy) > 0.01 ? normalize(v.xy) : vec2(0.0, 1.0); float l = iD.x > 1.5 ? 1.0 + length(v) * 0.9 : 1.0 + min(0.9, length(v) * 0.12);
            p = r * position.y * iA.w * l + vec2(r.y, -r.x) * position.x * iA.w * (iD.x > 1.5 ? 0.35 : 0.8);
          } else { float c = cos(iB.w), s = sin(iB.w); vU = vec2(position.x * c - position.y * s, position.x * s + position.y * c); }
          mv.xy += p; mv.z += iD.x < 1.5 ? min(iA.w * 0.7, -mv.z * 0.3) : 0.0;
          vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vO = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vW = iA.xyz + vR * p.x + vO * p.y; vBoden = vW.y - iD.y; vec4 mvPosition = mv; gl_Position = projectionMatrix * mv;
          #include <fog_vertex>
        }`,
      fragmentShader: `varying vec2 vU; flat varying vec4 vC, vD; varying float vBoden; varying vec3 vW; varying vec3 vR, vO;
        #include <common>
        #include <fog_pars_fragment>
        ${HIMMEL}
        void main() {
          float r = length(vU), art = vD.x; if (r > 1.0) discard; vec4 aus;
          if (art < 0.5) {
            // zwei Lagen Rauschen fressen den Rand an, mit dem Alter immer mehr
            float n = r3(vec3(vU * 1.7, vD.z * 31.0 + uZeit * 0.35)) * 0.62 + r3(vec3(vU * 4.3 + 7.0, vD.z * 17.0 + uZeit * 0.6)) * 0.38;
            float d = smoothstep(0.0, 0.62, (1.0 - r) - (n * 0.62 - 0.06) * (0.65 + 0.5 * vD.w)); d *= smoothstep(-0.02, 0.45, vBoden);
            vec3 nr = normalize(vec3(vU, sqrt(max(0.0, 1.0 - r * r)))); vec3 nw = normalize(vR * (vW.x * 0.0 + nr.x) + vO * nr.y + normalize(cameraPosition - vW) * nr.z); nw.y += (n - 0.5) * 0.9;
            float s = 0.5 + 0.5 * dot(normalize(nw), uSonne), h = mix(0.72, 1.0, n);
            vec3 licht = mix(vec3(0.020, 0.024, 0.032), vec3(0.36, 0.40, 0.46) * 0.72 + vec3(1.05, 0.90, 0.70) * pow(s, 1.6) * 1.0, uTag);
            float a = d * vC.a * smoothstep(0.5, 3.2, length(cameraPosition - vW)); aus = vec4(vC.rgb * licht * h * a, a);
          } else if (art < 1.5) {
            float n = r3(vec3(vU.x * 2.4, vU.y * 1.3 - uZeit * 4.5, vD.z * 40.0)) * 0.6 + r3(vec3(vU.x * 6.0, vU.y * 3.0 - uZeit * 9.0, vD.z * 23.0)) * 0.4; float zunge = 1.0 - length(vec2(vU.x * (1.15 + 0.9 * max(0.0, vU.y)), vU.y)); float k = smoothstep(0.0, 0.55, zunge * 1.25 - (n - 0.18) * 0.95);
            aus = vec4(mix(vC.rgb, vec3(1.0, 0.66, 0.24), k * k * k) * k * vC.a * 2.6, k * vC.a * 0.30);
          } else { float k = pow(1.0 - r, 1.5); aus = vec4(vC.rgb * k * vC.a * 9.0, 0.0); }
          gl_FragColor = aus;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #ifdef USE_FOG
            #ifdef FOG_EXP2
              float nebel = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
            #else
              float nebel = smoothstep(fogNear, fogFar, vFogDepth);
            #endif
            gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, nebel);
          #endif
        }`,
    });
    this.netz = new THREE.Mesh(g, m); this.netz.frustumCulled = false; this.netz.renderOrder = 4; this.netz.name = 'autoschwaden'; nurFarbe(this.netz, g, () => this.lebend);
  }
  /** neuer Schwaden (three-Koordinaten); ist der Vorrat voll, weicht der älteste */
  dazu(art: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, dauer: number, g0: number, g1: number, r: number, g: number, b: number, deck: number, boden = -1e3) {
    const o = this.naechster * 18, w = this.w; this.naechster = (this.naechster + 1) % this.n;
    w[o] = x; w[o + 1] = y; w[o + 2] = z; w[o + 3] = vx; w[o + 4] = vy; w[o + 5] = vz; w[o + 6] = 0; w[o + 7] = dauer; w[o + 8] = g0; w[o + 9] = g1; w[o + 10] = r; w[o + 11] = g; w[o + 12] = b; w[o + 13] = deck; w[o + 14] = art; w[o + 15] = Math.random() * 6.28; w[o + 16] = boden; w[o + 17] = Math.random();
  }
  schritt(dt: number) {
    const w = this.w, a = this.puffer.array as Float32Array; let n = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * 18; if (w[o + 7] <= 0) continue;
      w[o + 6] += dt; const k = w[o + 6] / w[o + 7]; if (k >= 1) { w[o + 7] = 0; continue; }
      const art = w[o + 14], br = art === 0 ? Math.exp(-dt * 2.2) : art === 1 ? Math.exp(-dt * 3) : 1;
      if (art === 0) { w[o + 3] = w[o + 3] * br + 0.35 * dt; w[o + 5] *= br; w[o + 4] = w[o + 4] * Math.exp(-dt * 0.9); } // leichter Wind aus Westen
      else if (art === 1) { w[o + 3] *= br; w[o + 4] += dt * 1.5; w[o + 5] *= br; } else { w[o + 4] -= 9.8 * dt; if (w[o + 1] < w[o + 16] + 0.02 && w[o + 4] < 0) { w[o + 4] *= -0.35; w[o + 3] *= 0.6; w[o + 5] *= 0.6; } }
      w[o] += w[o + 3] * dt; w[o + 1] += w[o + 4] * dt; w[o + 2] += w[o + 5] * dt;
      const p = n++ * B, wachs = art === 0 ? 1 - (1 - k) ** 3.6 : k, an = art === 0 ? Math.min(1, k * 9) * (1 - k) ** 1.4 : art === 1 ? 1 - k : 1 - k * k;
      a[p] = w[o]; a[p + 1] = w[o + 1]; a[p + 2] = w[o + 2]; a[p + 3] = w[o + 8] + (w[o + 9] - w[o + 8]) * wachs; a[p + 4] = w[o + 3]; a[p + 5] = w[o + 4]; a[p + 6] = w[o + 5]; a[p + 7] = w[o + 15] + w[o + 6] * (w[o + 17] - 0.5) * 0.9;
      a[p + 8] = w[o + 10]; a[p + 9] = w[o + 11]; a[p + 10] = w[o + 12]; a[p + 11] = w[o + 13] * an; a[p + 12] = art; a[p + 13] = w[o + 16]; a[p + 14] = w[o + 17]; a[p + 15] = k;
    }
    this.lebend = n; this.geo.instanceCount = n; this.netz.visible = n > 0;
    if (n) { this.puffer.clearUpdateRanges(); this.puffer.addUpdateRange(0, n * B); this.puffer.needsUpdate = true; }
  }
}
