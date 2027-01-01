/**
 * Alles Durchsichtige im Terrarienraum in einem einzigen Netz, also einem Zeichenaufruf: Scheiben und Deckel, Nebel, die Kegel der Wärmelampen, die
 * Glaskugeln und was darin glimmt. Jede Ecke sagt, was sie ist (`aArt`); bewegt wird allein im Programm der Grafikkarte, aus der Uhr.
 *
 * Gezeichnet wird in der Reihenfolge, in der es hier gebaut ist: erst was hinter den Scheiben ist, dann die Scheiben.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial } from 'three';

import { WELTBECKEN, type Welt } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { becken, beckenstand, DECKELTIEF, GLASTIEF, imStand, innen, LAMPEN, LUFT, MOOSKUGELN, WANNE } from './mass';

const ART = { glas: 0, nebel: 4, kegel: 5, kugel: 6, funke: 8 } as const;

const VERTEX = /* glsl */ `
  attribute float aArt; attribute vec2 aFeld; attribute vec2 aMass; attribute vec3 aZiel; attribute vec3 aTon;
  uniform float uZeit;
  varying float vArt; varying vec2 vFeld; varying vec2 vMass; varying vec3 vNormale; varying vec3 vBlick; varying vec3 vWelt; varying vec3 vTon; varying float vHell;
  void main() {
    vArt = aArt; vFeld = aFeld; vMass = aMass; vTon = aTon; vHell = 1.0;
    vec3 o = position; vec2 heraus = vec2(0.0);
    if (aArt == 8.0) {
      float s = aMass.y;
      o += aZiel * vec3(sin(uZeit * 0.31 + s), sin(uZeit * 0.43 + s * 2.3), cos(uZeit * 0.27 + s * 1.7));
      vHell = smoothstep(0.1, 0.75, 0.5 + 0.5 * sin(uZeit * 1.1 + s * 5.0)); heraus = aFeld * aMass.x;
    }
    vWelt = o;
    vec4 ort = modelViewMatrix * vec4(o, 1.0);
    ort.xy += heraus;
    vNormale = normalMatrix * normal; vBlick = -ort.xyz;
    gl_Position = projectionMatrix * ort;
  }`;
const FRAGMENT = /* glsl */ `
  uniform float uZeit; uniform float uFein; uniform float uOben; uniform float uSanft;
  varying float vArt; varying vec2 vFeld; varying vec2 vMass; varying vec3 vNormale; varying vec3 vBlick; varying vec3 vWelt; varying vec3 vTon; varying float vHell;
  float wuerfel(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1.0, 0.0)), f.x), mix(wuerfel(i + vec2(0.0, 1.0)), wuerfel(i + vec2(1.0, 1.0)), f.x), f.y); }
  vec4 glas(float grund, vec3 ton) {
    float flach = 1.0 - abs(dot(normalize(vNormale), normalize(vBlick)));
    vec4 c = vec4(mix(ton, vec3(0.86, 0.96, 1.0), 0.45), grund + 0.2 * flach * flach);
    float schraeg = (vFeld.x * 0.8 + vFeld.y * 0.6) / (vMass.x * 0.8 + vMass.y * 0.6);
    float streif = step(0.2, schraeg) * step(schraeg, 0.25) + step(0.268, schraeg) * step(schraeg, 0.282) + step(0.66, schraeg) * step(schraeg, 0.685);
    return mix(c, vec4(1.0, 1.0, 1.0, 0.2), streif);
  }
  void main() {
    vec4 c = vec4(0.0);
    if (vArt < 0.5) c = glas(0.045, vTon);
    else if (vArt < 4.5) {
      vec2 o = vWelt.zx * 0.9 + vWelt.y * 5.0; float n = 0.62 * rausch(o + vec2(uZeit * 0.16, uZeit * 0.05)) + 0.38 * rausch(o * 2.4 - vec2(uZeit * 0.12, 0.0));
      vec2 e = 1.0 - smoothstep(0.55, 1.0, abs(vFeld));
      c = vec4(vTon, (0.2 * smoothstep(0.4, 0.48, n) + 0.16 * smoothstep(0.54, 0.6, n)) * e.x * e.y);
    } else if (vArt < 5.5) {
      // Der Lampenschein, oben hell. Ab und zu zuckt einer, wie es alte Birnen tun.
      float y = vFeld.y, x = vFeld.x, z = uZeit + vMass.y * 17.0, zuckt = 1.0 - (1.0 - uSanft) * 0.45 * step(0.93, rausch(vec2(z * 0.35, 2.0))) * step(0.5, fract(z * 9.0));
      c = vec4(vTon, 0.34 * (1.0 - y * 0.82) * (1.0 - x * x) * zuckt * uOben * (0.75 + 0.25 * step(0.0, sin(x * 9.0))));
    } else if (vArt < 6.5) {
      vec3 n = normalize(vNormale); float rand = 1.0 - abs(dot(n, normalize(vBlick))), glanz = step(0.982, dot(n, normalize(vec3(-0.5, 0.62, 0.6)))) + step(0.996, dot(n, normalize(vec3(-0.24, 0.72, 0.65))));
      float tinte = smoothstep(0.9, 0.95, rand), da = vMass.x > 0.5 ? uOben : 1.0;
      c = vec4(mix(mix(vTon, vec3(1.0), min(1.0, glanz)), vec3(0.14, 0.12, 0.26), tinte), da * max(max(vMass.y + 0.4 * rand * rand, glanz * 0.8), tinte * 0.85));
    } else {
      float r = length(vFeld); if (r > 1.0) discard;
      c = r < 0.24 ? vec4(mix(vTon, vec3(1.0), 0.75), 0.3 + 0.7 * vHell) : vec4(vTon, vHell * 0.45 * pow(1.0 - r, 2.0));
    }
    if (c.a < 0.004) discard;
    gl_FragColor = c;
    #include <colorspace_fragment>
  }`;

type Drei = readonly [number, number, number];
type Zwei = readonly [number, number];
function netz(fein: boolean): BufferGeometry {
  const ort: number[] = [], normale: number[] = [], art: number[] = [], feld: number[] = [], mass: number[] = [], ziel: number[] = [], ton: number[] = [], index: number[] = [], f = new Color();
  /** Was zu einer der drei Welten gehört, ist groß gezeichnet und kommt hier auf ihren Tisch. */
  let steht: Welt | null = null;
  const ecke = (p: Drei, n: Drei, a: number, u: Zwei, m: Zwei, z: Drei, farbe: string): number => { f.set(farbe); ort.push(...(steht ? imStand(steht, p) : p)); normale.push(...n); art.push(a); feld.push(...u); mass.push(...m); ziel.push(...z); ton.push(f.r, f.g, f.b); return ort.length / 3 - 1; };
  const viereck = (a: number, p: readonly [Drei, Drei, Drei, Drei], n: Drei, u: readonly [Zwei, Zwei, Zwei, Zwei], m: Zwei, farbe: string, z: Drei = [0, 0, 0]): void => { const i = p.map((q, j) => ecke(q, n, a, u[j]!, m, z, farbe)); index.push(i[0]!, i[1]!, i[2]!, i[0]!, i[2]!, i[3]!); };
  const RUNDUM: readonly [Zwei, Zwei, Zwei, Zwei] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const punkt = (a: number, p: Drei, m: Zwei, z: Drei, farbe: string): void => viereck(a, [p, p, p, p], [0, 0, 1], RUNDUM, m, farbe, z);
  const liegt = (a: number, x0: number, x1: number, y: number, z0: number, z1: number, farbe: string, u: readonly [Zwei, Zwei, Zwei, Zwei] = RUNDUM, m: Zwei = [1, 1]): void => viereck(a, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], u, m, farbe);
  /** Eine stehende Scheibe zwischen zwei Stellen im Grundriss. `vFeld` zählt in Metern, nach oben ab dem Boden. */
  const scheibe = (a: number, x0: number, z0: number, x1: number, z1: number, oben: number, farbe: string): void => { const l = Math.hypot(x1 - x0, z1 - z0); viereck(a, [[x0, WANNE, z0], [x1, WANNE, z1], [x1, oben, z1], [x0, oben, z0]], [(z0 - z1) / l, 0, (x1 - x0) / l], [[0, WANNE], [l, WANNE], [l, oben], [0, oben]], [l, oben], farbe); };
  /** Auf dem Tisch stehen die Welten verkleinert. Der Spalt unter der Oberkante bleibt, sonst flackerte der Deckel in den Leisten. */
  const deckel = (q: { x0: number; x1: number; z0: number; z1: number; hoehe: number }, farbe: string): void => { const b = q.x1 - q.x0, t = q.z1 - q.z0, r = LUFT + 0.1, tief = DECKELTIEF / (steht ? beckenstand(steht).mal[1] : 1); liegt(ART.glas, q.x0 + r, q.x1 - r, q.hoehe - tief, q.z0 + r, q.z1 - r, farbe, [[0, 0], [b, 0], [b, t], [0, t]], [b, t]); };

  const e = LUFT + GLASTIEF;
  // In der Kristallhöhle und im Pilzwald schwebt Glitzern, über dem Moos liegt Nebel.
  const P = innen(becken('pilzwald')), K = innen(becken('kristalle'));
  steht = 'kristalle';
  for (let i = 0; i < (fein ? 9 : 4); i++) punkt(ART.funke, [K.x0 + 0.3 + ((i * 0.83) % 1.5), 1.2 + ((i * 0.47) % 1.2), K.z0 + 0.3 + ((i * 1.31) % 3.1)], [0.05, i * 2.3], [0.1, 0.12, 0.14], i % 2 ? '#8ff2ea' : '#f5b0ea');
  steht = 'pilzwald';
  for (let i = 0; i < (fein ? 14 : 6); i++) punkt(ART.funke, [P.x0 + 0.25 + ((i * 0.91) % 1.6), 1.1 + ((i * 0.73) % 2.5), P.z0 + 0.3 + ((i * 1.67) % 4.6)], [0.06, i * 1.9], [0.15, 0.2, 0.22], i % 3 ? '#e4ff9a' : '#9bffe0');
  for (const y of fein ? [0.98, 1.25, 1.6] : [1.1]) liegt(ART.nebel, P.x0 - 0.05, P.x1, y, P.z0 - 0.05, P.z1 + 0.05, '#dff3ea');
  // Was aus den Düsen kommt, fällt langsam auf den Deckel. Das Maß 2 heißt: Für das Alien ist es mit den Düsen weg.
  if (fein) for (const z of [58.9, 61.3]) viereck(ART.nebel, [[62.9, 5.2, z - 0.35], [63.6, 5.2, z + 0.35], [63.5, 4.3, z + 0.8], [62.2, 4.3, z - 0.8]], [0, 0, 1], RUNDUM, [2, 1], '#f0fbf6');
  steht = null;
  for (const [i, l] of LAMPEN.entries()) for (let j = 0, n = fein ? 3 : 2; j < n; j++) { const a = (j / n) * Math.PI + 0.3, c = Math.cos(a), s = Math.sin(a), o = 0.5; viereck(ART.kegel, [[l.x - c * o, l.y + 0.02, l.z - s * o], [l.x + c * o, l.y + 0.02, l.z + s * o], [l.x + c * l.weit, l.bis + 0.03, l.z + s * l.weit], [l.x - c * l.weit, l.bis + 0.03, l.z - s * l.weit]], [-s, 0, c], [[-1, 0], [1, 0], [1, 1], [-1, 1]], [1, i], l.farbe); }

  for (const { welt } of WELTBECKEN) {
    const q = becken(welt);
    steht = welt;
    const farbe = { duenen: '#ffe2b0', kristalle: '#cbbcff', pilzwald: '#b6f0cf' }[welt], x = q.x0 + e, x1 = q.x1 - LUFT, z0 = q.z0 + e, z1 = q.z1 - e;
    scheibe(ART.glas, x, z0, x1, z0, q.hoehe - 0.1, farbe); scheibe(ART.glas, x, z1, x1, z1, q.hoehe - 0.1, farbe); scheibe(ART.glas, x, z1, x, z0, q.hoehe - 0.1, farbe);
    deckel(q, farbe);
  }
  steht = null;
  /** Eine Glaskugel. `oben`: Sie hängt an der Decke, und das Alien sieht sie nicht. */
  const kugel = (x: number, y: number, z: number, r: number, farbe: string, oben: boolean, grund: number, n: number): void => {
    const m = Math.ceil(n * 0.6), nr: number[][] = [];
    for (let j = 0; j <= m; j++) { const b = -Math.PI / 2 + (j / m) * Math.PI, reihe: number[] = []; for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI, d: Drei = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)]; reihe.push(ecke([x + d[0] * r, y + d[1] * r, z + d[2] * r], d, ART.kugel, [0, 0], [oben ? 1 : 0, grund], [0, 0, 0], farbe)); } nr.push(reihe); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [nr[j]![i]!, nr[j]![i + 1]!, nr[j + 1]![i + 1]!, nr[j + 1]![i]!]; index.push(a, c, b, a, d, c); }
  };
  for (const { x, y, z, r } of MOOSKUGELN) kugel(x, y, z, r, '#c9f2e4', true, 0.08, fein ? 11 : 9);

  const g = new BufferGeometry();
  for (const [name, werte, je] of [['position', ort, 3], ['normal', normale, 3], ['aArt', art, 1], ['aFeld', feld, 2], ['aMass', mass, 2], ['aZiel', ziel, 3], ['aTon', ton, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(werte), je));
  g.setIndex(index);
  return g;
}

export interface Terrarienluft { netz: Mesh; /** `oben`: wie viel von dem da ist, was nur die Menschen sehen, 0 bis 1. */ stelle(zeit: number, oben: number): void; entsorgen(): void }
export function baueTerrarienluft(fein: boolean, sanft: boolean): Terrarienluft {
  const zeit = { value: 0 }, oben = { value: 1 }, stoff = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uZeit: zeit, uOben: oben, uFein: { value: Number(fein) }, uSanft: { value: Number(sanft) } } });
  const luft = new Mesh(netz(fein), stoff);
  luft.name = 'terrarienluft';
  luft.renderOrder = 1.5;
  // Ob der Raum im Bild ist, weiß seine Sichtgruppe; und Tipps rechnet die Szene selbst gegen den Boden.
  luft.frustumCulled = false;
  luft.raycast = () => {};
  return { netz: luft, stelle(t, o) { zeit.value = t; oben.value = o; }, entsorgen() { luft.geometry.dispose(); stoff.dispose(); luft.removeFromParent(); } };
}
