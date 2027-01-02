/**
 * Die Quallen vor dem Filter: durchscheinende Glocken, die pumpen, mit Fransen, Armen und langen Fäden. Ein Netz für alle; wo jede ist, sagt der Kern (beckenleben.ts). Berührt sie jemand, zucken
 * Blitze aus ihr heraus.
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';

import { QUALLENFELD } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { quallenlage } from '@brauweg/schuhkarton-kern/jagd/beckenleben';

import { WASSER_GLSL, type Wasseruniformen } from './stoff';

const FARBEN = [['#ff7ac8', '#ffe0f6'], ['#7ad8ff', '#e0fbff'], ['#b58aff', '#f0e2ff'], ['#ff9f7a', '#ffeadb'], ['#7affc8', '#e2fff2'], ['#ff8ae0', '#ffe2fb'], ['#8aa8ff', '#e6ecff']] as const;
/** Halbe Breite der Glocke (m). Die Fäden hängen dreimal so tief. */
export const GLOCKE = 0.44;
const TEIL = { glocke: 0, innen: 1, faden: 2, arm: 3, blitz: 4 } as const;

const VERTEX = /* glsl */ `
  attribute vec2 aTeil; attribute vec2 aQuer; attribute vec3 aOrt; attribute vec3 aFarbe, aHell; attribute vec3 aWie;
  varying vec3 vOrt, vFarbe, vHell, vNorm; varying float vTeil, vLang, vZuckt; varying vec2 vQuer;
  ${WASSER_GLSL}
  void main() {
    // aWie: wann sie pumpt, wie groß sie ist, wann sie zuletzt zugeschlagen hat.
    float takt = fract(uUhr * 0.55 + aWie.x), zieht = takt < 0.3 ? sin(takt / 0.3 * 3.1416) : 0.0, t = aTeil.y, r = ${GLOCKE.toFixed(2)} * aWie.y; vZuckt = uUhr - aWie.z;
    vec3 p = position; vTeil = aTeil.x; vLang = t; vQuer = aQuer; vec3 n = normal;
    if (aTeil.x < 1.5) { float rand = 1.0 - clamp(p.y, 0.0, 1.0); p.xz *= 1.0 - 0.24 * zieht * rand; p.y *= 1.0 + 0.2 * zieht; p.y += 0.05 * rand * sin(atan(p.z, p.x) * 8.0 + uUhr * 2.0) * step(p.y, 0.1); }
    else if (aTeil.x < 3.5) {
      float spaet = fract(uUhr * 0.55 + aWie.x - t * 0.35), z2 = spaet < 0.3 ? sin(spaet / 0.3 * 3.1416) : 0.0; p.xz *= 1.0 - 0.26 * z2 * (1.0 - t * 0.5);
      p.x += sin(t * 5.0 - uUhr * 1.5 + aWie.x * 9.0 + aQuer.y * 2.0) * 0.28 * t; p.z += cos(t * 4.2 - uUhr * 1.2 + aQuer.y * 3.0) * 0.28 * t; p.y += 0.25 * z2 * t;
      // Flach wie ein Band, zur Kamera gedreht.
      vec3 welt = aOrt + p * r, zur = normalize(cameraPosition - welt); p += normalize(cross(vec3(0.0, 1.0, 0.0), zur)) * aQuer.x * (aTeil.x > 2.5 ? 0.16 * (1.0 - t * 0.7) * (1.0 + 0.4 * sin(t * 26.0 + uUhr)) : 0.03 * (1.0 - t * 0.6));
    } else {
      // Blitze: gezackte Strahlen in alle Richtungen, dreimal je Sekunde neu gewürfelt.
      float w = floor(uUhr * 14.0) + aQuer.y * 7.0, an = step(0.0, vZuckt) * step(vZuckt, 0.75); vec3 d = normalize(vec3(w2(vec2(w, 1.0)) - 0.5, w2(vec2(w, 2.0)) - 0.6, w2(vec2(w, 3.0)) - 0.5)), s = normalize(cross(d, vec3(0.3, 1.0, 0.2)));
      float j = floor(t * 5.0 + 0.5); vec3 welt = d * (0.6 + t * 2.0) + s * (w2(vec2(j, w)) - 0.5) * 0.7 * step(0.5, j), zur = normalize(cameraPosition - aOrt); p = (welt + normalize(cross(d, zur)) * aQuer.x * 0.09 * (1.0 - t * 0.7)) * an;
    }
    float neigt = 0.16 * sin(uUhr * 0.5 + aWie.x * 12.0); p.xy = mat2(cos(neigt), sin(neigt), -sin(neigt), cos(neigt)) * p.xy;
    vOrt = aOrt + p * r; vNorm = n; vFarbe = aFarbe; vHell = aHell;
    gl_Position = projectionMatrix * viewMatrix * vec4(vOrt, 1.0);
  }`;
const FRAGMENT = /* glsl */ `
  varying vec3 vOrt, vFarbe, vHell, vNorm; varying float vTeil, vLang, vZuckt; varying vec2 vQuer;
  ${WASSER_GLSL}
  void main() {
    vec4 c; float an = step(0.0, vZuckt) * step(vZuckt, 0.75) * (0.5 + 0.5 * step(0.5, fract(vZuckt * 11.0))), puls = 0.85 + 0.15 * sin(uUhr * 2.0 + vOrt.x * 3.0);
    if (vTeil < 1.5) {
      float rand = 1.0 - abs(dot(normalize(vNorm), normalize(cameraPosition - vOrt))), rippe = smoothstep(0.1, 0.04, abs(fract(vQuer.x * 8.0) - 0.5)), saum = smoothstep(0.12, 0.05, vQuer.y);
      c = vTeil < 0.5 ? vec4(mix(vFarbe, vHell, max(rippe * 0.6, smoothstep(0.55, 0.8, rand))), 0.34 + 0.5 * smoothstep(0.45, 0.95, rand) + 0.2 * rippe + 0.35 * saum) : vec4(vHell, 0.55);
      // Ein Kleeblatt in der Glocke, wie bei echten.
      if (vTeil < 0.5) { float k = abs(sin(vQuer.x * 12.566)); c = mix(c, vec4(vHell, 0.9), smoothstep(0.06, 0.03, abs(vQuer.y - 0.62 - 0.2 * k)) * 0.8); }
      if (rand > 0.93) c = vec4(vFarbe * 0.35, 0.85);
    } else if (vTeil < 2.5) c = vec4(mix(vHell, vFarbe, vLang), 0.75 * (1.0 - vLang * 0.75));
    else if (vTeil < 3.5) c = vec4(mix(vHell, vFarbe, 0.3 + 0.5 * abs(vQuer.x)), 0.6 * (1.0 - vLang * 0.7));
    else c = vec4(mix(vec3(1.0, 1.0, 0.86), vec3(0.55, 0.95, 1.0), vLang), 0.95);
    c.rgb = mix(c.rgb * puls, vec3(1.0), an * 0.6); c.a = min(1.0, c.a + an * 0.25);
    // Sie leuchten: Das Wasser nimmt ihnen weniger weg als allem anderen.
    float t = wassertrueb(vOrt) * 0.55; c.rgb = mix(c.rgb, pow(wasserton(vOrt), vec3(1.0 / 2.2)), t); c.a *= 1.0 - t * 0.4;
    // Dicht vor der Kamera löst sie sich auf, sonst hinge das halbe Bild voller Fäden.
    c.a *= smoothstep(0.5, 1.5, distance(cameraPosition, vOrt));
    gl_FragColor = c;
  }`;

function form(fein: boolean): BufferGeometry {
  const ort: number[] = [], norm: number[] = [], teil: number[] = [], quer: number[] = [], index: number[] = [];
  const e = (p: readonly number[], n: readonly number[], a: number, t: number, u: number, v: number): number => { ort.push(...p); norm.push(...n); teil.push(a, t); quer.push(u, v); return ort.length / 3 - 1; };
  const N = fein ? 16 : 10, M = fein ? 6 : 4;
  for (const [a, profil] of [[TEIL.innen, (t: number) => [0.82 * Math.cos(t * 1.45), 0.05 + 0.5 * Math.sin(t * 1.57)]], [TEIL.glocke, (t: number) => [Math.cos(t * 1.57) ** 0.75 * (t < 0.06 ? 0.93 : 1), 0.86 * Math.sin(t * 1.57)]]] as const) {
    if (a === TEIL.innen && !fein) continue;
    const reihen = Array.from({ length: M + 1 }, (_, j) => { const t = j / M, [r, y] = profil(t) as [number, number]; return Array.from({ length: N + 1 }, (_, i) => { const w = (i / N) * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w), q = Math.hypot(r, y) || 1; return e([c * r, y, s * r], [(c * r) / q, y / q, (s * r) / q], a, t, i / N, t); }); });
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) index.push(reihen[j]![i]!, reihen[j + 1]![i]!, reihen[j + 1]![i + 1]!, reihen[j]![i]!, reihen[j + 1]![i + 1]!, reihen[j]![i + 1]!);
  }
  const band = (a: number, teile: number, nr: number, p: (t: number) => readonly number[]): void => { let vor: number[] | null = null; for (let j = 0; j <= teile; j++) { const t = j / teile, q = [-1, 1].map((s) => e(p(t), [0, 1, 0], a, t, s, nr)); if (vor) index.push(vor[0]!, vor[1]!, q[1]!, vor[0]!, q[1]!, q[0]!); vor = q; } };
  for (let i = 0, n = fein ? 11 : 6; i < n; i++) { const w = (i / n) * 2 * Math.PI, l = 1.9 + 1.3 * Math.abs(Math.sin(i * 2.7)); band(TEIL.faden, fein ? 8 : 5, i, (t) => [Math.cos(w) * 0.92, -t * l, Math.sin(w) * 0.92]); }
  for (let i = 0, n = fein ? 5 : 3; i < n; i++) { const w = (i / n) * 2 * Math.PI + 0.4; band(TEIL.arm, fein ? 9 : 6, i, (t) => [Math.cos(w) * 0.24, 0.25 - t * 2.1, Math.sin(w) * 0.24]); }
  for (let i = 0; i < 6; i++) band(TEIL.blitz, 5, i, () => [0, 0, 0]);
  const g = new BufferGeometry(); for (const [n, w, je] of [['position', ort, 3], ['normal', norm, 3], ['aTeil', teil, 2], ['aQuer', quer, 2]] as const) g.setAttribute(n, new Float32BufferAttribute(w, je)); g.setIndex(index);
  return g;
}

export interface Quallenbild { netz: Mesh; stelle(zeit: number): void; /** Diese eben hat jemanden erwischt. */ blitze(nr: number): void; entsorgen(): void }
export function baueQuallen(u: Wasseruniformen, fein: boolean): Quallenbild {
  const eins = form(fein), g = new InstancedBufferGeometry(), n = QUALLENFELD.anzahl, f = new Color(), ort = new InstancedBufferAttribute(new Float32Array(n * 3), 3), wie = new InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => [(i * 0.618) % 1, 0.9 + 0.35 * ((i * 0.37) % 1), -99]).flat()), 3);
  g.index = eins.index; for (const a of ['position', 'normal', 'aTeil', 'aQuer']) g.setAttribute(a, eins.getAttribute(a)); g.instanceCount = n; g.setAttribute('aOrt', ort); g.setAttribute('aWie', wie);
  for (const [j, name] of ['aFarbe', 'aHell'].entries()) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => { f.set(FARBEN[i % FARBEN.length]![j]!).convertLinearToSRGB(); return [f.r, f.g, f.b]; }).flat()), 3));
  const stoff = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: u }), netz = new Mesh(g, stoff);
  netz.name = 'aquariumquallen'; netz.renderOrder = 1.5; netz.frustumCulled = false; netz.raycast = () => {};
  return {
    netz,
    stelle(zeit) { for (let i = 0; i < n; i++) { const p = quallenlage(i, zeit); ort.setXYZ(i, p.x, p.y, p.z); } ort.needsUpdate = true; },
    blitze(nr) { wie.setZ(nr, u.uUhr.value); wie.needsUpdate = true; },
    entsorgen() { g.dispose(); eins.dispose(); stoff.dispose(); netz.removeFromParent(); },
  };
}
