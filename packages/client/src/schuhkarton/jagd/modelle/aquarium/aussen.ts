/**
 * Was das Becken nach draußen wirft: Sein Licht liegt vor den Scheiben auf dem Zimmerboden, läuft als Netz aus Kringeln die Ostwand und die Decke entlang, und immer wieder zieht der Schatten
 * eines großen Fisches hindurch. So sieht man schon von der Küche aus, dass hier etwas lebt. Ein Netz, ein Aufruf.
 */
import { AddEquation, BufferGeometry, CustomBlending, DoubleSide, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector4 } from 'three';

import { BECKEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { WASSER_GLSL, type Wasseruniformen } from './stoff';

/** So weit reicht das Licht vor den Scheiben (m), und so hoch liegt es über dem Boden: über den hellen Flecken der Terrarien (terrarien/einrichtung.ts). */
export const LICHTWEIT = 6.5;
const WEIT = LICHTWEIT, HOCH = 0.055, B = BECKEN, T = TERRARIENRAUM;
/** Fische, deren Schatten man sieht. */
const SCHATTEN = 4;

const VERTEX = /* glsl */ `
  attribute vec3 aWie; varying vec3 vOrt, vWie;
  void main() { vOrt = position; vWie = aWie; vec4 p = modelViewMatrix * vec4(position, 1.0); p.xyz *= 1.0 - min(0.1, 0.006 / max(0.05, -p.z) + 0.0004); gl_Position = projectionMatrix * p; }`;
const FRAGMENT = /* glsl */ `
  varying vec3 vOrt, vWie; uniform vec4 uFisch[${SCHATTEN}];
  ${WASSER_GLSL}
  void main() {
    // vWie: wie weit von der Scheibe (0 bis 1), welche Fläche (0 Boden, 1 Wand, 2 Decke), längs der Scheibe.
    float ab = vWie.x, art = vWie.y; if (art > 0.5) { if (uTief > 0.02) discard; }
    vec2 p = art < 0.5 ? vOrt.xz : art < 1.5 ? vOrt.zy : vOrt.xz;
    // Die Kringel ziehen sich in die Länge, je weiter es von der Scheibe weg ist.
    float netz = lichtnetz(vec2(p.x * 0.95, p.y * (0.95 - 0.45 * ab)) + sin(uUhr * 0.13) * 0.4, 0.11 + 0.05 * ab), breit = 0.5 + 0.5 * sin(vWie.z * 2.1 + sin(uUhr * 0.21 + vWie.z * 0.7) * 1.3);
    float hell = pow(1.0 - ab, 1.5) * (art < 0.5 ? 1.0 : 0.62), balken = 0.16 + 0.16 * smoothstep(0.25, 0.8, breit);
    // Pfosten werfen Striche ins Licht.
    if (art < 0.5) for (int i = 0; i < 3; i++) { float m = i == 0 ? ${(B.x0 + 0.14).toFixed(2)} : i == 1 ? 54.4 : ${(B.x1 - 0.14).toFixed(2)}; balken *= 1.0 - 0.6 * smoothstep(0.2 + 0.25 * ab, 0.08, abs(vWie.z - m)); }
    float dunkel = 0.0;
    if (art < 0.5) for (int i = 0; i < ${SCHATTEN}; i++) { vec4 f = uFisch[i]; if (f.w <= 0.0) continue; vec2 d = vec2(vWie.z - f.x, (ab * ${WEIT.toFixed(1)} - 0.5 - f.y * 0.55) * 0.9); d.x *= 0.62; float leib = smoothstep(0.75, 0.45, length(d * vec2(1.0, 2.2))), schwanz = smoothstep(0.12, 0.0, abs(d.y) - 0.32 * clamp((-d.x * f.z - 0.55) * 1.6, 0.0, 1.0)) * step(0.5, -d.x * f.z) * step(-d.x * f.z, 0.95); dunkel = max(dunkel, max(leib, schwanz)); }
    hell *= 1.0 - 0.8 * dunkel;
    vec3 c = vec3(0.16, 0.62, 0.72) * balken + vec3(0.5, 0.95, 0.92) * netz * 0.34;
    c *= hell * (1.0 - 0.35 * uTief);
    if (c.g < 0.004) discard;
    gl_FragColor = vec4(c, 0.0);
  }`;

export interface Aussenlicht { netz: Mesh; fische(orte: readonly (Punkt3 & { winkel: number })[]): void; entsorgen(): void }
export function baueAussenlicht(u: Wasseruniformen): Aussenlicht {
  const ort: number[] = [], wie: number[] = [], index: number[] = [], fisch = Array.from({ length: SCHATTEN }, () => new Vector4());
  const viereck = (p: readonly (readonly [number, number, number])[], w: readonly (readonly [number, number, number])[]): void => { const i = ort.length / 3; for (const q of p) ort.push(...q); for (const q of w) wie.push(...q); index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const z = B.z0 - 0.02, n = z - WEIT, x = B.x0 - 0.02, w = x - WEIT, e = T.x1 - 0.03, d = MAUER.hoehe - 0.03;
  viereck([[x, HOCH, z], [e, HOCH, z], [e, HOCH, n], [x, HOCH, n]], [[0, 0, x], [0, 0, e], [1, 0, e], [1, 0, x]]);
  // Nach Westen und über Eck: zwei Dreiecksflächen, die in der Ecke dunkel auslaufen.
  viereck([[x, HOCH, T.z1 - 0.03], [x, HOCH, z], [w, HOCH, z], [w, HOCH, T.z1 - 0.03]], [[0, 0, 68], [0, 0, 62], [1, 0, 62], [1, 0, 68]]);
  viereck([[x, HOCH, z], [x, HOCH, n], [w, HOCH, n], [w, HOCH, z]], [[0, 0, 62], [1, 0, x], [1, 0, x], [1, 0, 62]]);
  viereck([[e, 0.1, z], [e, d, z], [e, d, n], [e, 0.1, n]], [[0, 1, 0], [0, 1, 9], [1, 1, 9], [1, 1, 0]]);
  viereck([[x, d, z], [x, d, n], [e, d, n], [e, d, z]], [[0, 2, x], [1, 2, x], [1, 2, e], [0, 2, e]]);
  viereck([[x, 0.1, T.z1 - 0.03], [w, 0.1, T.z1 - 0.03], [w, d, T.z1 - 0.03], [x, d, T.z1 - 0.03]], [[0, 1, 3], [1, 1, 3], [1, 1, 12], [0, 1, 12]]);
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(ort, 3)); g.setAttribute('aWie', new Float32BufferAttribute(wie, 3)); g.setIndex(index);
  // Nur Licht dazu, nie etwas abgedeckt: So stört die Reihenfolge niemanden.
  const stoff = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...u, uFisch: { value: fisch } } });
  // Ein Schein wie die im Haus: gleicher Name, und ebenso ein paar Millimeter zur Kamera gerückt (stil-haus.ts). Daran erkennt ihn auch die Flackersuche.
  const netz = new Mesh(g, stoff); netz.name = 'flecken'; netz.renderOrder = 1.2; netz.frustumCulled = false; netz.raycast = () => {};
  return {
    netz,
    fische(orte) { fisch.forEach((v, i) => { const o = orte[i]; if (o) v.set(o.x, Math.max(0, o.z - B.z0), Math.sign(Math.sin(o.winkel)) || 1, 1); else v.w = 0; }); },
    entsorgen() { g.dispose(); stoff.dispose(); netz.removeFromParent(); },
  };
}
