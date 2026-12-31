/**
 * Wasser, Licht und Luft in Tropfstadt: der Kanal, die Rinne, was auf das Rad stürzt, der Brunnen, die Lichtsäule unter dem Abfluss und alles, was darin schwebt. Drei Netze mit eigenen
 * Programmen; gerechnet wird auf der Grafikkarte aus der Uhr, hier ändert sich danach nichts mehr.
 */
import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';

import { ABFLUSS, BRUNNEN, KANAL, KANALWASSER, PFLASTER, RINNE, STEINPLATZ, WASSERRAD } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { wuerfel } from '../../../modelle/stil-haus';
import { PUNKT_GLSL, type Stadtuniformen } from './stoff';

type P3 = readonly [number, number, number];
/** Sammelt Streifen: je Ecke der Ort, quer und längs in Metern, Tempo und Art (0 Fläche, 1 Strahl). */
class Streifen {
  readonly ort: number[] = []; readonly fluss: number[] = []; readonly index: number[] = [];
  viereck(e: readonly [P3, P3, P3, P3], uv: readonly (readonly [number, number])[], tempo: number, art: number): void {
    const n = this.ort.length / 3;
    e.forEach((p, i) => { this.ort.push(...p); this.fluss.push(uv[i]![0], uv[i]![1], tempo, art); });
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** Band entlang einer Bahn, zweimal über Kreuz, damit es von überall Breite hat. */
  strahl(bahn: readonly P3[], breite: (t: number) => number, tempo: number): void {
    for (const quer of [[1, 0], [0, 1]] as const) {
      let weit = 0;
      for (let i = 0; i + 1 < bahn.length; i++) {
        const a = bahn[i]!, b = bahn[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), ba = breite(i / (bahn.length - 1)), bb = breite((i + 1) / (bahn.length - 1));
        this.viereck([[a[0] - quer[0] * ba, a[1], a[2] - quer[1] * ba], [a[0] + quer[0] * ba, a[1], a[2] + quer[1] * ba], [b[0] + quer[0] * bb, b[1], b[2] + quer[1] * bb], [b[0] - quer[0] * bb, b[1], b[2] - quer[1] * bb]], [[-1, weit], [1, weit], [1, weit + l], [-1, weit + l]], tempo, 1);
        weit += l;
      }
    }
  }
}
/** Wurfbahn von `a` nach `b`. */
const wurf = (a: P3, b: P3, hoch: number, teile: number): P3[] => Array.from({ length: teile + 1 }, (_, i): P3 => { const t = i / teile; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + hoch * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; });

function wassernetz(u: Stadtuniformen, fein: boolean): Mesh {
  const s = new Streifen(), K = KANAL, y = KANALWASSER, flach = (x0: number, x1: number): void => s.viereck([[x0, y, K.z1], [x1, y, K.z1], [x1, y, K.z0], [x0, y, K.z0]], [[1, -x0], [1, -x1], [-1, -x1], [-1, -x0]], 0.55, 0);
  flach(K.x0, K.x1);
  // Im Becken steht es und kräuselt sich um die Säule.
  const n = 20;
  for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map((j) => (j / n) * 2 * Math.PI) as [number, number], r = BRUNNEN.r - 0.24, p = (w: number, q: number): P3 => [BRUNNEN.x + Math.cos(w) * q, BRUNNEN.y - 0.1, BRUNNEN.z + Math.sin(w) * q]; s.viereck([p(a, r), p(a, 0.2), p(b, 0.2), p(b, r)], [[a * 2, 1.1], [a * 2, 0], [b * 2, 0], [b * 2, 1.1]], -0.3, 0); }
  // Aus der Dichtung in die Rinne, die Rinne hinab, auf das Rad, und von den Schaufeln in den Kanal.
  const { von, nach } = RINNE, l = Math.hypot(nach.x - von.x, nach.z - von.z), dx = (nach.x - von.x) / l, dz = (nach.z - von.z) / l, q = 0.17;
  s.strahl([[von.x, ABFLUSS.y - 0.35, von.z], [von.x, 7.6, von.z], [von.x, von.y + 0.02, von.z]], (t) => 0.1 + 0.05 * t, 5.5);
  s.viereck([[von.x - dz * q, von.y + 0.03, von.z + dx * q], [von.x + dz * q, von.y + 0.03, von.z - dx * q], [nach.x + dz * q, nach.y + 0.03, nach.z - dx * q], [nach.x - dz * q, nach.y + 0.03, nach.z + dx * q]], [[-1, 0], [1, 0], [1, l], [-1, l]], 2.6, 0);
  s.strahl(wurf([nach.x, nach.y + 0.02, nach.z], [nach.x + 0.62, WASSERRAD.y + 1.1, nach.z], 0.1, 4), () => 0.22, 3.4);
  s.strahl([[WASSERRAD.x + 1.62, WASSERRAD.y + 0.7, WASSERRAD.z], [WASSERRAD.x + 1.74, WASSERRAD.y - 0.4, WASSERRAD.z], [WASSERRAD.x + 1.5, 0.15, WASSERRAD.z]], (t) => 0.2 + 0.16 * t, 4.2);
  // Der Brunnen: aus der Schale fünf Bögen, oben ein kleiner Schirm.
  const m = fein ? 7 : 5;
  for (let i = 0; i < m; i++) { const w = (i / m) * 2 * Math.PI, c = Math.cos(w), d = Math.sin(w); s.strahl(wurf([BRUNNEN.x + c * 0.52, 1.74, BRUNNEN.z + d * 0.52], [BRUNNEN.x + c * 0.92, BRUNNEN.y - 0.1, BRUNNEN.z + d * 0.92], 0.1, 4), (t) => 0.05 + 0.04 * t, 2.6); s.strahl(wurf([BRUNNEN.x + c * 0.03, 2.44, BRUNNEN.z + d * 0.03], [BRUNNEN.x + Math.cos(w + 0.4) * 0.44, 1.74, BRUNNEN.z + Math.sin(w + 0.4) * 0.44], 0.3, 4), () => 0.028, 2.4); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(s.ort, 3)); g.setAttribute('aFluss', new Float32BufferAttribute(s.fluss, 4)); g.setIndex(s.index);
  const netz = new Mesh(g, new ShaderMaterial({
    uniforms: { ...u }, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aFluss;
      varying vec4 vFluss;
      varying vec3 vOrt;
      void main() { vOrt = position; vFluss = aFluss; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `${PUNKT_GLSL}
      varying vec4 vFluss;
      float w2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(w2(i), w2(i + vec2(1.0, 0.0)), f.x), mix(w2(i + vec2(0.0, 1.0)), w2(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        sieb(0.0);
        float t = uZeit * (0.8 + 0.35 * uHell);
        vec3 farbe; float deckt;
        if (vFluss.w < 0.5) {
          vec2 p = vec2(vFluss.x * 1.7, vFluss.y * 1.25 - t * vFluss.z);
          float a = rausch(p * 1.6 + vec2(0.0, 0.3 * t)), b = rausch(p * 3.1 - vec2(1.7, 0.2 * t)), welle = a * 0.65 + b * 0.35;
          // Die Laternen spiegeln sich als lange, zittrige Bahnen.
          vec4 l = raumlicht(vOrt + vec3((a - 0.5) * 1.4, 1.1, (b - 0.5) * 1.4));
          farbe = vec3(0.05, 0.16, 0.24) + vec3(0.09, 0.3, 0.32) * welle + l.rgb * uHell * vec3(0.55, 0.62, 0.7) * smoothstep(0.4, 0.75, welle) + vec3(0.5, 0.75, 0.9) * l.a * 0.35;
          farbe += vec3(0.5, 0.75, 0.78) * smoothstep(0.035, 0.0, abs(welle - 0.56)) * (0.35 + dot(l, vec4(0.25)));
          deckt = 0.82;
        } else {
          vec2 p = vec2(vFluss.x * 1.6, vFluss.y * 1.6 - t * vFluss.z);
          float a = rausch(p * vec2(2.2, 1.1)), rand = 1.0 - smoothstep(0.45, 1.0, abs(vFluss.x) + (a - 0.5) * 0.5);
          vec4 l = raumlicht(vOrt);
          farbe = vec3(0.45, 0.72, 0.82) * (0.45 + l.a * 0.8) + l.rgb * uHell * 0.35 + vec3(0.35) * smoothstep(0.6, 0.8, a);
          deckt = rand * (0.42 + 0.4 * smoothstep(0.45, 0.7, a));
        }
        gl_FragColor = vec4(dunst(farbe), deckt);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  netz.renderOrder = 2;
  return netz;
}

/** Das Tageslicht, das durch den Abfluss fällt: ein Kegel, an den Rändern weich, mit Streifen vom Sieb. */
function lichtsaeule(u: Stadtuniformen): Mesh {
  const n = 28, ort: number[] = [], uv: number[] = [], index: number[] = [], unten = PFLASTER, oben = ABFLUSS.y - 0.3;
  for (const [y, r] of [[oben, 1.75], [unten, 3.3]] as const) for (let i = 0; i <= n; i++) { const w = (i / n) * 2 * Math.PI; ort.push(ABFLUSS.x + Math.cos(w) * r, y, ABFLUSS.z + Math.sin(w) * r); uv.push(i / n, y === oben ? 1 : 0); }
  for (let i = 0; i < n; i++) index.push(i, i + 1, i + n + 2, i, i + n + 2, i + n + 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const netz = new Mesh(g, new ShaderMaterial({
    uniforms: { ...u }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vU; varying vec3 vOrt;
      void main() { vU = uv; vOrt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uAuge; uniform float uZeit, uDa;
      varying vec2 vU; varying vec3 vOrt;
      void main() {
        // Wie schräg man durch die Säule schaut: am Rand dünn, in der Mitte dick.
        vec2 m = vOrt.xz - vec2(${ABFLUSS.x.toFixed(2)}, ${ABFLUSS.z.toFixed(2)}), b = normalize(vOrt.xz - uAuge.xz);
        float dick = abs(dot(normalize(m), b)), innen = smoothstep(2.0, 5.5, length(uAuge.xz - vec2(${ABFLUSS.x.toFixed(2)}, ${ABFLUSS.z.toFixed(2)})));
        float streif = 0.72 + 0.28 * sin(vU.x * 37.7 + sin(uZeit * 0.23) * 2.0) * sin(vU.x * 18.8 - uZeit * 0.11);
        float k = pow(dick, 1.6) * streif * mix(0.05, 0.3, vU.y * vU.y) * smoothstep(0.0, 0.12, vU.y) * mix(0.35, 1.0, innen) * uDa;
        gl_FragColor = vec4(vec3(0.72, 0.9, 1.0) * k, 1.0);
      }`,
  }));
  netz.renderOrder = 4;
  return netz;
}

/** Staub im Licht, fallende Tropfen, Spritzer am Rad, Funken um den Stein, Seifenblasen vom Teehaus: je Teilchen ein Viereck, das zur Kamera schaut. */
function luft(u: Stadtuniformen, fein: boolean): Mesh {
  const z = wuerfel(77), art: number[] = [], wuerfe: number[] = [];
  for (const [nr, viele] of [[0, 46], [1, 26], [2, 26], [3, 22], [4, 16]] as const) for (let i = 0; i < (fein ? viele : viele * 0.5); i++) { art.push(nr); wuerfe.push(z(), z(), z(), z()); }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aArt', new InstancedBufferAttribute(new Float32Array(art), 1)); g.setAttribute('aWurf', new InstancedBufferAttribute(new Float32Array(wuerfe), 4));
  g.instanceCount = art.length;
  const v = (...n: number[]): string => `vec3(${n.map((w) => w.toFixed(3)).join(', ')})`;
  const netz = new Mesh(g, new ShaderMaterial({
    uniforms: { ...u }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uZeit, uHell;
      attribute float aArt; attribute vec4 aWurf;
      varying vec2 vU; varying vec4 vFarbe; varying float vArt;
      void main() {
        vec4 w = aWurf; vec3 p; float g = 0.02, lang = 1.0; vec4 f = vec4(1.0);
        float a = w.x * 6.2832;
        if (aArt < 0.5) {
          float r = sqrt(w.y) * 2.6, t = uZeit * (0.05 + 0.06 * w.z);
          p = ${v(ABFLUSS.x, 0, ABFLUSS.z)} + vec3(cos(a + t) * r, 0.6 + mod(w.w * 9.0 + uZeit * 0.12 * (w.z - 0.4), 9.0), sin(a + t * 1.3) * r);
          g = 0.014 + 0.016 * w.z; f = vec4(0.8, 0.95, 1.0, 0.5 + 0.4 * sin(uZeit * (0.6 + w.z) + a));
        } else if (aArt < 1.5) {
          // Vom Ring fällt es in den Brunnen und daneben: anfangs hängt der Tropfen noch.
          float s = fract(uZeit * (0.22 + 0.2 * w.z) + w.w), fall = max(0.0, s - 0.35) / 0.65;
          p = ${v(ABFLUSS.x, 0, ABFLUSS.z)} + vec3(cos(a) * 2.05, ${(ABFLUSS.y - 0.44).toFixed(2)} - fall * fall * ${(ABFLUSS.y - 0.44 - PFLASTER).toFixed(2)}, sin(a) * 2.05);
          g = 0.03 * min(1.0, s * 4.0); lang = 1.0 + 5.0 * fall; f = vec4(0.6, 0.9, 1.0, 0.95);
        } else if (aArt < 2.5) {
          float s = fract(uZeit * (0.9 + 0.5 * w.z) + w.w);
          vec3 von = w.y < 0.5 ? ${v(WASSERRAD.x + 0.75, WASSERRAD.y + 1.35, WASSERRAD.z)} : ${v(WASSERRAD.x + 1.5, 0.2, WASSERRAD.z)};
          p = von + vec3(cos(a) * s * 0.9, s * (1.5 + w.z) - s * s * 2.6, sin(a) * s * 0.7);
          g = 0.035 * (1.0 - 0.6 * s); f = vec4(0.7, 0.95, 1.0, 0.8 * (1.0 - s));
        } else if (aArt < 3.5) {
          float s = fract(uZeit * (0.1 + 0.1 * w.z) + w.w), r = 0.75 + 0.7 * w.y;
          p = ${v(STEINPLATZ.x, 1.8, STEINPLATZ.z)} + vec3(cos(a + s * 5.0) * r, s * 3.6, sin(a + s * 5.0) * r);
          g = 0.03 + 0.02 * w.z; f = vec4(0.49, 1.0, 0.82, sin(s * 3.1416) * uHell);
        } else {
          float s = fract(uZeit * (0.05 + 0.04 * w.z) + w.w);
          p = vec3(mix(-7.0, 12.0, w.x), 2.0 + s * 6.0, mix(-6.4, 6.4, w.y)) + vec3(sin(uZeit * 0.7 + a) * 0.35, 0.0, cos(uZeit * 0.6 + a) * 0.35);
          g = 0.06 + 0.07 * w.z; f = vec4(0.75, 0.9, 1.0, 0.55 * smoothstep(0.0, 0.1, s) * (1.0 - smoothstep(0.92, 1.0, s)));
        }
        vU = position.xy; vFarbe = f; vArt = aArt;
        vec4 q = modelViewMatrix * vec4(p, 1.0);
        q.xy += position.xy * g * vec2(1.0, lang);
        gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDa;
      varying vec2 vU; varying vec4 vFarbe; varying float vArt;
      void main() {
        float r = length(vU), k = vArt > 3.5 ? smoothstep(1.0, 0.92, r) * (0.12 + 0.75 * smoothstep(0.72, 0.95, r)) + smoothstep(0.24, 0.0, length(vU - vec2(-0.4, 0.42))) : pow(max(0.0, 1.0 - r), 1.4) * 1.5;
        gl_FragColor = vec4(vFarbe.rgb * k * vFarbe.a * uDa, 1.0);
      }`,
  }));
  netz.renderOrder = 5;
  return netz;
}

export function baueWasser(u: Stadtuniformen, fein: boolean): { netze: Mesh[]; entsorgen(): void } {
  const netze = [wassernetz(u, fein), lichtsaeule(u), luft(u, fein)];
  for (const n of netze) { n.frustumCulled = false; n.raycast = () => {}; }
  return { netze, entsorgen() { for (const n of netze) { n.geometry.dispose(); (n.material as ShaderMaterial).dispose(); } } };
}
