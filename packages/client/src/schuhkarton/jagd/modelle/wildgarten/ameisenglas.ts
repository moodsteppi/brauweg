/** Alles Durchsichtige: die Röhren der Rohrpost, der Tautropfen im Aufzug, der Kessel vom Reaktor. Ein Netz, ein Aufruf; `aArt` sagt, was ein Stück davon ist. */
import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3, type Group } from 'three';

import { AUFZUG, boden, ROEHREN } from './ameisengrund';
import { MISCHT, SCHLUSS, type Ameisenuniformen } from './ameisenstoff';

const ROHR = 0, TROPFEN = 1, KESSEL = 2;
export interface Glas { /** `tropfen`: 0 unten bis 1 oben. */ stelle(tropfen: number): void; netz: Mesh; entsorgen(): void }
export function baueGlas(eltern: Group, u: Ameisenuniformen, fein: boolean): Glas {
  const teile: [BufferGeometry, number][] = [];
  for (const { punkte } of ROEHREN) teile.push([new TubeGeometry(new CatmullRomCurve3(punkte.map((p) => new Vector3(...p)), false, 'catmullrom', 0), fein ? 56 : 36, 0.115, fein ? 9 : 7), ROHR]);
  teile.push([new SphereGeometry(0.17, fein ? 18 : 12, fein ? 12 : 8).translate(AUFZUG.x, 0, AUFZUG.z), TROPFEN], [new CylinderGeometry(0.235, 0.235, 0.64, fein ? 20 : 14, 1, true).translate(2.42, boden(2.42, -0.85) + 0.46, -0.85), KESSEL]);
  const ort: number[] = [], norm: number[] = [], feld: number[] = [], art: number[] = [], index: number[] = [];
  for (const [g, a] of teile) { const ab = art.length, p = g.getAttribute('position'), n = g.getAttribute('normal'), f = g.getAttribute('uv'); for (let i = 0; i < p.count; i++) { ort.push(p.getX(i), p.getY(i), p.getZ(i)); norm.push(n.getX(i), n.getY(i), n.getZ(i)); feld.push(f.getX(i), f.getY(i)); art.push(a); } for (const i of g.index!.array) index.push(ab + i); g.dispose(); }
  const g = new BufferGeometry(); for (const [n, w, l] of [['position', ort, 3], ['normal', norm, 3], ['uv', feld, 2], ['aArt', art, 1]] as const) g.setAttribute(n, new Float32BufferAttribute(w, l)); g.setIndex(index);
  const hoehe = { value: 0 }, stoff = new ShaderMaterial({
    uniforms: { ...u, uTropfen: hoehe }, ...MISCHT, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */ `attribute float aArt; uniform float uTropfen, uZeit; varying vec3 vOrt, vNorm; varying vec2 vF; varying float vArt;
      void main() {
        vec3 p = position; vNorm = normal; vF = uv; vArt = aArt;
        if (aArt > 0.5 && aArt < 1.5) { float w = 0.05 * sin(uZeit * 3.1 + p.y * 9.0); p.xz = mix(vec2(${AUFZUG.x.toFixed(3)}, ${AUFZUG.z.toFixed(3)}), p.xz, 1.0 + w); p.y = p.y * (1.12 - w) + uTropfen; }
        vOrt = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uAuge; uniform float uZeit, uUnruhe; varying vec3 vOrt, vNorm; varying vec2 vF; varying float vArt;
      void main() {
        vec3 n = normalize(vNorm), zu = normalize(uAuge - vOrt); float k = abs(dot(n, zu)), rand = pow(1.0 - k, 2.0), glanz = smoothstep(0.9, 0.97, dot(gl_FrontFacing ? n : -n, normalize(vec3(-0.35, 0.9, 0.3))));
        vec3 farbe = vec3(0.62, 0.95, 1.0); float deckt = 0.09 + 0.62 * rand;
        if (vArt < 0.5) { float zug = smoothstep(0.86, 1.0, fract(vF.x * 7.0 - uZeit * 0.55)); farbe = mix(farbe, vec3(1.0, 0.85, 0.45), zug * 0.7); deckt += zug * 0.16; }
        else if (vArt < 1.5) { deckt = 0.16 + 0.7 * rand; farbe = mix(vec3(0.45, 0.85, 1.0), vec3(0.95, 1.0, 1.0), rand); }
        else { float voll = 0.62 + 0.035 * sin(uZeit * 1.4 + atan(vNorm.x, vNorm.z) * 3.0); if (vF.y < voll) { farbe = mix(vec3(1.0, 0.55, 0.08), vec3(1.0, 0.86, 0.4), smoothstep(voll - 0.06, voll, vF.y)); deckt = 0.34 + 0.4 * rand; vec2 z = vec2(vF.x * 14.0, vF.y * 7.0 - uZeit * 0.5), f = fract(z) - 0.5; float w = fract(sin(dot(floor(z), vec2(41.3, 289.1))) * 43758.5); if (w > 0.6) deckt += 0.35 * smoothstep(0.05, 0.0, abs(length(f) - 0.12 - 0.12 * w)); } }
        farbe = mix(farbe, vec3(1.0, 0.4, 0.3), uUnruhe * 0.35);
        deckt = max(deckt, glanz * 0.85); farbe = mix(farbe, vec3(1.0), glanz);
        gl_FragColor = vec4(farbe, min(0.92, deckt));${SCHLUSS}
      }`,
  });
  const netz = new Mesh(g, stoff); netz.name = 'ameisenglas'; netz.frustumCulled = false; netz.renderOrder = 4; netz.raycast = () => {}; eltern.add(netz);
  return { netz, stelle(t) { hoehe.value = AUFZUG.unten + 0.14 + (AUFZUG.oben - AUFZUG.unten) * t; }, entsorgen() { g.dispose(); stoff.dispose(); } };
}
