/**
 * Das Wasser im Bad: der Spiegel in der Wanne, der Strahl aus dem Hahn, was über den Rand herunterläuft, und die Pfütze davor. Alles zusammen ist EIN Netz und
 * EIN Zeichenaufruf; wo gerade keines ist, wirft der Shader es weg. Wie hoch es steht und wie weit es ist, sagt der Kern (wanne.ts), hier wird nur gemalt:
 * türkis, durchscheinend, mit gezeichneten Lichtbögen und einem Kringel um jeden, der darin schwimmt.
 */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector4 } from 'three';

import { BAD, WANNE } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { BECKEN, HAHN, PEGEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { LACHE, lacheWeit, pegelBei } from '@brauweg/schuhkarton-kern/jagd/wanne';
import { UEBERLAUF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { klemme } from '../../modelle/stil-haus';

/** So viele Kringel gibt es zugleich: sechs Schwimmer und der Strahl. */
export const KRINGEL = 7;
/** Ein Kringel: wo, und wie kräftig (0 bis 1). */
export interface Kringel { x: number; z: number; stark: number }
export interface Wasserstand { ueber: number; /** Läuft der Hahn? 0 bis 1. */ strahl: number; kringel: readonly Kringel[] }
export interface Badwasser { netz: Mesh; stelle: (w: Wasserstand, uhr: number) => void; entsorgen: () => void }

/** Woher das Wasser aus dem Hahn kommt, und wie dick der Strahl ist. */
const MUENDUNG = WANNE.rand + 1.04, STRAHL = 0.2;
/** Was ein Punkt ist: Spiegel, Pfütze, Wasserfall an der Front, Strahl. Steht im Attribut `aWas`. */
const SPIEGEL = 0, PFUETZE = 1, FALL = 2, HAHNSTRAHL = 3;
/** Knapp über den Fliesen samt dem runden Bild, aber unter den Schatten der Dinge, und knapp vor der Front. */
const AM_BODEN = 0.033, DAVOR = 0.09;

function form(): BufferGeometry {
  const ort: number[] = [], was: number[] = [], index: number[] = [];
  const feld = (n: number, m: number, art: number, p: (u: number, v: number) => readonly [number, number, number]): void => {
    const ab = was.length;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { ort.push(...p(i / n, j / m)); was.push(art); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = ab + j * (n + 1) + i, b = a + n + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const W = WANNE, mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  // Der Spiegel reicht bis an die Außenkante: Läuft sie über, steht das Wasser auch auf dem Rand.
  feld(28, 12, SPIEGEL, (u, v) => [mix(W.x0, W.x1, u), W.rand - 0.3, mix(W.z0, W.z1, v)]);
  feld(1, 1, PFUETZE, (u, v) => [mix(BAD.x0, 28.5, u), AM_BODEN, mix(BAD.z0 + 0.2, W.z0, v)]);
  feld(1, 6, FALL, (u, v) => [mix(BAD.x0, W.x1 + DAVOR, u), mix(W.rand + 0.05, 0, v), W.z0 - DAVOR * Math.sqrt(v)]);
  feld(1, 6, FALL, (u, v) => [W.x1 + DAVOR * Math.sqrt(v), mix(W.rand + 0.05, 0, v), mix(W.z0 - DAVOR, W.z1, u)]);
  // Der Strahl: `y` läuft von 0 am Wasser bis 1 an der Mündung und wird erst im Shader zur Höhe. Unten geht er auseinander.
  feld(8, 5, HAHNSTRAHL, (u, v) => { const w = u * 2 * Math.PI, r = STRAHL * (0.86 + 0.4 * v ** 3); return [HAHN.strahl.x + Math.cos(w) * r, 1 - v, HAHN.strahl.z + Math.sin(w) * r]; });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setAttribute('aWas', new Float32BufferAttribute(was, 1));
  g.setIndex(index);
  return g;
}

const zahl = (v: number): string => v.toFixed(3);
const ECKEN = /* glsl */ `
  attribute float aWas; varying float vWas; varying vec3 vWo; uniform float uPegel; uniform float uUhr;`;
const HEBT = /* glsl */ `
  vec3 transformed = vec3(position);
  if (aWas < 0.5) transformed.y = uPegel + 0.018 * sin(position.x * 1.7 + uUhr * 1.6) * sin(position.z * 1.9 - uUhr * 1.2);
  else if (aWas > 2.5) transformed.y = mix(uPegel - 0.05, ${zahl(MUENDUNG)}, position.y);
  vWas = aWas; vWo = transformed;`;
const KOPF = /* glsl */ `
  varying float vWas; varying vec3 vWo; uniform float uUhr; uniform float uPegel; uniform float uUeber; uniform float uStrahl; uniform vec4 uKringel[${KRINGEL}]; uniform vec4 uLache[${LACHE.length}];
  // Gezeichnete Lichtbögen: zwei verbogene Wellen, und nur dort, wo sie sich gerade aufheben, liegt ein Strich.
  float bad_bogen(vec2 p, float dick) {
    float a = sin(p.x * 1.5 + 1.2 * sin(p.y * 2.1 + uUhr * 0.7) + uUhr * 0.35), b = sin(p.y * 2.3 + 1.3 * sin(p.x * 1.6 - uUhr * 0.5) - uUhr * 0.3);
    float d = abs(a + b), w = fwidth(a + b) + 0.02, da = smoothstep(-0.1, 0.35, sin(p.x * 0.9 - p.y * 1.3 + uUhr * 0.2));
    return (1.0 - smoothstep(dick, dick + w, d)) * da;
  }
  float bad_rand(vec2 p) {
    vec2 m = vec2(${zahl((BECKEN.x0 + BECKEN.x1) / 2)}, ${zahl((BECKEN.z0 + BECKEN.z1) / 2)}), h = vec2(${zahl((BECKEN.x1 - BECKEN.x0) / 2 - 0.6)}, ${zahl((BECKEN.z1 - BECKEN.z0) / 2 - 0.6)}), q = abs(p - m) - h;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.6;
  }
  vec4 bad_wasser() {
    vec3 tief = vec3(0.20, 0.60, 0.70), hell = vec3(0.52, 0.85, 0.88), weiss = vec3(0.97, 1.0, 0.99), tinte = vec3(0.13, 0.30, 0.40);
    vec2 p = vWo.xz;
    if (vWas < 0.5) {
      float rand = bad_rand(p), steht = step(${zahl(WANNE.rand + 0.01)}, uPegel);
      if (rand > 0.0 && steht < 0.5) discard;
      vec3 farbe = mix(tief, hell, 0.5 + 0.35 * sin(p.x * 0.5 + 0.8 * sin(p.y * 0.9 + uUhr * 0.3)));
      float deckt = rand > 0.0 ? 0.3 : 0.66, strich = bad_bogen(p, 0.1) * 0.75;
      strich = max(strich, (1.0 - smoothstep(0.03, 0.07, abs(rand + 0.13 + 0.04 * sin(p.x * 3.0 + p.y * 2.0 + uUhr)))) * 0.9);
      for (int i = 0; i < ${KRINGEL}; i++) {
        vec4 k = uKringel[i];
        if (k.z <= 0.01) continue;
        float d = length(p - k.xy);
        for (int j = 0; j < 2; j++) { float r = fract(uUhr * 0.75 + k.w + float(j) * 0.5); strich = max(strich, (1.0 - smoothstep(0.03, 0.065, abs(d - 0.3 - r * 1.3))) * (1.0 - r) * k.z); }
      }
      return vec4(mix(farbe, weiss, strich), mix(deckt, 0.96, strich));
    }
    if (vWas < 1.5) {
      float f = 9.0;
      for (int i = 0; i < ${LACHE.length}; i++) { vec4 l = uLache[i]; if (l.z <= 0.0) continue; float d = length((p - l.xy) * l.zw); float h = clamp(0.5 + 0.5 * (f - d) / 0.16, 0.0, 1.0); f = mix(f, d, h) - 0.16 * h * (1.0 - h); }
      f += 0.035 * sin(p.x * 2.6 + 1.7 * sin(p.y * 1.9)) + 0.02 * sin(p.y * 5.1 + p.x);
      if (f > 1.0) discard;
      float w = fwidth(f), saum = smoothstep(1.0 - 2.2 * w - 0.02, 1.0 - 1.1 * w - 0.012, f), licht = max(bad_bogen(p * 0.8, 0.07) * 0.8, (1.0 - smoothstep(0.012 + w, 0.012 + 2.0 * w, abs(f - 0.9))) * step(0.0, sin(p.x * 1.4 + p.y)));
      // Blauer als in der Wanne: Der Boden ist selbst türkis.
      vec4 c = vec4(mix(vec3(0.24, 0.62, 0.90), weiss, licht), mix(0.6, 0.94, licht));
      return mix(c, vec4(tinte, 0.85), saum);
    }
    if (vWas < 2.5) {
      float quer = abs(vWo.x - ${zahl(WANNE.x1)}) < 0.12 ? p.y : p.x, ab = ${zahl(WANNE.rand)} - vWo.y, da = smoothstep(${zahl(UEBERLAUF.rand)}, ${zahl(UEBERLAUF.rand + 0.14)}, uUeber);
      // Nicht überall gleich viel: Es läuft in breiten Zungen, und darin rinnen Striche herunter.
      float zunge = sin(quer * 1.05 + 0.6) + 0.6 * sin(quer * 2.3 + 1.9) + 0.12 * sin(ab * 3.0 - uUhr * 5.0 + quer * 4.0), kante = 1.5 - 1.9 * da;
      if (da <= 0.0 || zunge < kante || ab > da * 6.0) discard;
      float rinnt = smoothstep(0.55, 0.8, sin(quer * 9.0 + 0.5 * sin(ab * 2.0 - uUhr * 6.0)) * sin(ab * 1.5 - uUhr * 7.0 + quer * 3.0)), saum = 1.0 - smoothstep(0.0, 0.16, zunge - kante);
      return vec4(mix(hell, weiss, max(rinnt, saum * 0.8)), mix(0.42, 0.9, max(rinnt, saum)));
    }
    if (uStrahl <= 0.0) discard;
    float rinnt = smoothstep(0.2, 0.6, sin(vWo.x * 34.0 + vWo.z * 21.0 + 0.8 * sin(vWo.y * 5.0 + uUhr * 16.0)));
    return vec4(mix(hell, weiss, rinnt), 0.86);
  }`;

export function baueBadwasser(): Badwasser {
  const geometrie = form(), stoff = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  const u = {
    uUhr: { value: 0 }, uPegel: { value: PEGEL.ruhe as number }, uUeber: { value: 0 }, uStrahl: { value: 0 },
    uKringel: { value: Array.from({ length: KRINGEL }, (_, i) => new Vector4(0, 0, 0, i * 0.37)) }, uLache: { value: LACHE.map((l) => new Vector4(l.x, l.z, 0, 0)) },
  };
  stoff.name = 'badwasser';
  stoff.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('void main() {', `${ECKEN}\nvoid main() {`).replace('#include <begin_vertex>', HEBT);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${KOPF}\nvoid main() {`).replace('#include <color_fragment>', 'diffuseColor = bad_wasser();');
  };
  stoff.customProgramCacheKey = () => 'badwasser';
  const netz = new Mesh(geometrie, stoff);
  netz.name = 'badwasser';
  // Der Shader verschiebt die Ecken: Was three aus ihnen rechnet, stimmte nicht. Weggelassen wird das Netz mit dem ganzen Zimmer.
  netz.frustumCulled = false;
  return {
    netz,
    stelle({ ueber, strahl, kringel }, uhr) {
      // Nach einer Stunde würden die Wellen sonst stufig.
      u.uUhr.value = uhr % 1000;
      u.uPegel.value = pegelBei(ueber);
      u.uUeber.value = ueber;
      u.uStrahl.value = strahl;
      for (const [i, k] of u.uKringel.value.entries()) { const q = kringel[i]; k.set(q?.x ?? 0, q?.z ?? 0, klemme(q?.stark ?? 0), i * 0.37); }
      for (const [i, l] of LACHE.entries()) { const w = lacheWeit(i, ueber); u.uLache.value[i]!.set(l.x, l.z, w > 0 ? 1 / (l.rx * w) : 0, w > 0 ? 1 / (l.rz * w) : 0); }
    },
    entsorgen() { geometrie.dispose(); stoff.dispose(); },
  };
}
