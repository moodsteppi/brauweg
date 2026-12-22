// Luft: Staub und Asche schweben um die Kamera, ab und zu treibt ein Blatt oder ein Stück Papier vorbei. Ein Aufruf, alle Bewegung im
// Eckpunktprogramm; die Teilchen wohnen in einem Kasten, der mit der Kamera wandert und an den Rändern umläuft.
import * as THREE from 'three';
import { LICHT } from './stapel.ts';

const STAUB = 230, BLAETTER = 26, PAPIER = 7;
export class Luft {
  readonly netz: THREE.Mesh; private uni = { uMenge: { value: 0 }, uTreib: { value: 0 }, uBoden: { value: 0 } };
  constructor(bild: THREE.Texture, handy: boolean) {
    const n = handy ? 60 : STAUB + BLAETTER + PAPIER, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setIndex(q.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, q.attributes[k]);
    let s = 4711; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647), keim = new Float32Array(n * 4), sorte = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { keim.set([z(), z(), z(), z()], i * 4); const st = handy ? (i < 48 ? 0 : 1) : i < STAUB ? 0 : i < STAUB + BLAETTER ? 1 : 2; sorte.set([st, st === 0 ? (i + 0.5) / (handy ? 48 : STAUB) : z()], i * 2); }
    g.setAttribute('keim', new THREE.InstancedBufferAttribute(keim, 4)); g.setAttribute('sorte', new THREE.InstancedBufferAttribute(sorte, 2)); g.instanceCount = n;
    const m = new THREE.MeshLambertMaterial({ map: bild, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uni, { uZeit: LICHT.zeit, uKam: LICHT.kamera, uHell: LICHT.hell });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 keim; attribute vec2 sorte; uniform float uZeit, uMenge, uTreib, uBoden; uniform vec3 uKam; varying vec3 vTeil; varying vec2 vF;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);') // alles gleich zur Sonne: Staub hat keine Seite
        .replace('#include <begin_vertex>', `vec3 transformed; {
  float t = uZeit, k = keim.w * 6.28; vec3 o; float gr, da;
  if (sorte.x < 0.5) { // Staub: Kasten von 14 m um die Kamera
    vec3 w = keim.xyz * 14.0 + vec3(t * (0.16 + 0.1 * keim.w) + 0.3 * sin(t * 0.31 + k), 0.12 * sin(t * 0.43 + k * 2.0) - t * 0.05 * keim.w, t * 0.09 + 0.25 * sin(t * 0.27 + k * 1.7));
    o = mod(w - uKam, 14.0) - 7.0; da = smoothstep(7.0, 5.0, length(o)) * smoothstep(0.5, 1.3, length(o)) * step(sorte.y, uMenge); gr = 0.006 + 0.011 * keim.w * keim.w;
    vec4 mv = viewMatrix * vec4(o + uKam, 1.0); mv.xy += position.xy * gr; transformed = (inverse(viewMatrix) * mv).xyz; vTeil = vec3(0.0, da * 0.75, keim.y);
  } else { // Blatt und Papier: treiben taumelnd über dem Boden
    float bs = 0.6 + 0.4 * sin(t * 0.23 + k), v = sorte.x > 1.5 ? 0.55 : 0.8; vec2 h = keim.xy * 26.0 + vec2(t * v + bs * 1.5 * sin(t * 0.5 + k), t * 0.45 * v + bs * sin(t * 0.37 + k * 3.0));
    h = mod(h - uKam.xz, 26.0) - 13.0; float hoch = 6.0 * (1.0 - fract(keim.z + t * (0.045 + 0.04 * keim.w))); hoch = max(0.05, hoch - 0.6) * (0.75 + 0.25 * sin(t * 0.8 + k));
    o = vec3(h.x + uKam.x, uBoden + hoch, h.y + uKam.z); da = smoothstep(13.0, 10.0, length(h)) * smoothstep(1.0, 2.2, distance(o, uKam)) * step(sorte.y, uTreib);
    float a = t * (1.6 + keim.w) + k, b = sin(t * 1.3 + k * 2.0) * 1.2; vec3 p = vec3(position.xy * (sorte.x > 1.5 ? vec2(0.15, 0.21) : vec2(0.085 + 0.04 * keim.w)), 0.0); p.z = -(p.x * p.x + p.y * p.y) * 5.0;
    p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz; p.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xy; p.xz = mat2(cos(k), sin(k), -sin(k), cos(k)) * p.xz; transformed = o + p * step(0.01, da); vTeil = vec3(sorte.x, da, keim.w);
  }
  vF = (keim.w < 0.5 ? vec2(897.0, 257.0) : vec2(897.0, 1.0)) / vec2(2048.0, 1024.0) + uv * vec2(254.0) / vec2(2048.0, 1024.0); }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHell; varying vec3 vTeil; varying vec2 vF;')
        .replace('#include <map_fragment>', `{ vec4 b = texture2D(map, vF); vec2 q = vMapUv - 0.5; float zeile = step(0.5, fract(vMapUv.y * 13.0)) * step(abs(q.x), 0.38) * step(abs(q.y), 0.42);
  vec4 staub = vec4(mix(vec3(0.95, 0.87, 0.68), vec3(0.5, 0.49, 0.47), step(0.72, vTeil.z)), smoothstep(0.5, 0.12, length(q))), papier = vec4(vec3(0.74, 0.71, 0.63) * (1.0 - 0.4 * zeile), 1.0);
  b = vec4(b.rgb * mix(vec3(0.95), vec3(1.5, 0.95, 0.5), step(0.35, vTeil.z)), b.a); diffuseColor = vTeil.x < 0.5 ? staub : vTeil.x > 1.5 ? papier : b; diffuseColor.a *= vTeil.y; if (diffuseColor.a < 0.01) discard; }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uHell;');
    };
    m.customProgramCacheKey = () => 'apo-luft2'; this.netz = new THREE.Mesh(g, m); this.netz.frustumCulled = false; this.netz.receiveShadow = true; this.netz.renderOrder = 3;
  }
  /** befall 0…1 am Ort; drinnen treiben keine Blätter */
  setzen(dt: number, befall: number, draussen: boolean, boden: number) {
    const k = Math.min(1, dt * 0.8), u = this.uni; u.uMenge.value += (0.3 + 0.7 * befall - u.uMenge.value) * k; u.uTreib.value += ((draussen ? 0.1 + 0.8 * befall : 0) - u.uTreib.value) * (draussen ? k : 1); u.uBoden.value += (boden - u.uBoden.value) * Math.min(1, dt * 2);
  }
}
