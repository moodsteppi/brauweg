/**
 * Wasser, Glas und Luft in Tropfstadt: der Kanal, das gläserne Stück der Wasserleitung mit dem, was hindurchströmt, die Strahlen aus dem undichten Abfluss und alles, was tropft und schwebt.
 * Zwei Netze mit eigenen Programmen; gerechnet wird auf der Grafikkarte, hier ändert sich danach nichts mehr. Wie weit das Wasser in der Leitung schon geflossen ist, steht in
 * `uFluss`: Der Hahn oben geht auf und zu, also darf man es nicht aus der Uhr rechnen, sonst spränge es dabei.
 */
import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';

import { ABFLUSS, BAUCH, KANAL, KANALWASSER, PFLASTER, STEINPLATZ, WASSERWERK } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { wuerfel } from '../../../modelle/stil-haus';
import { PUNKT_GLSL, type Stadtuniformen } from './stoff';

type P3 = readonly [number, number, number];
const A = ABFLUSS, W = WASSERWERK, P = PFLASTER;
/** Zwei Muffen am Abfluss sind undicht: Von dort spritzt es im Bogen, und wo es ankommt, steht ein Becher (zierde.ts). */
export const LECKS: readonly { von: P3; nach: P3 }[] = [[-0.62, 1.94, 0.86], [-2.5, 1.94, 0.74], [0.35, 0.94, 0.62]].map(([w, y, weit]) => {
  const c = Math.cos(w!), s = Math.sin(w!); return { von: [A.x + c * (A.r + 0.01), y!, A.z + s * (A.r + 0.01)], nach: [A.x + c * weit!, P + 0.16, A.z + s * weit!] };
});
/** Hier tropft es vom Bauch, bis auf `bis`: in Becher, auf Dächer und auf aufgespannte Planen. */
export const TROPFT: readonly { x: number; z: number; bis: number; faengt: 'becher' | 'plane' | null }[] = [
  { x: -0.52, z: 3.55, bis: P + 0.14, faengt: 'becher' }, { x: 0.52, z: 2.72, bis: P + 0.14, faengt: 'becher' }, { x: 1.62, z: 3.5, bis: P + 0.14, faengt: 'becher' }, { x: 8.42, z: 3.98, bis: P + 0.14, faengt: 'becher' }, { x: 6.98, z: 3.62, bis: P + 0.14, faengt: 'becher' },
  { x: 1.15, z: 3.3, bis: 2.27, faengt: 'plane' }, { x: 3.0, z: 4.0, bis: 2.27, faengt: 'plane' }, { x: 8.15, z: 3.42, bis: 2.27, faengt: 'plane' }, { x: 9.75, z: 3.42, bis: 2.27, faengt: 'plane' },
  { x: 4.6, z: 3.95, bis: P, faengt: null }, { x: -1.1, z: 1.5, bis: P + 1.25, faengt: null }, { x: 7.4, z: 4.15, bis: P + 1.15, faengt: null }, { x: 8.7, z: 2.05, bis: KANALWASSER, faengt: null }, { x: 3.3, z: 2.05, bis: KANALWASSER, faengt: null },
];
/** So dick ist das Glas `x` neben seiner Mitte, als halbe Höhe. */
const BIRNE: readonly (readonly [number, number])[] = [[-0.66, 0.31], [-0.6, 0.44], [-0.52, 0.52], [-0.4, 0.58], [-0.2, W.hoch], [0, W.hoch], [0.2, W.hoch], [0.4, 0.58], [0.52, 0.52], [0.6, 0.44], [0.66, 0.31]];

/** Sammelt Flächen: je Ecke der Ort, wohin sie schaut, dazu quer und längs in Metern, Tempo und Art (0 Kanal, 1 Strahl, 2 Glas vorn, 3 das Wasser hinten im Glas). */
class Streifen {
  readonly ort: number[] = []; readonly hin: number[] = []; readonly fluss: number[] = []; readonly index: number[] = [];
  viereck(e: readonly [P3, P3, P3, P3], uv: readonly (readonly [number, number])[], tempo: number, art: number, hin: readonly P3[] = []): void {
    const n = this.ort.length / 3;
    e.forEach((p, i) => { this.ort.push(...p); this.hin.push(...(hin[i] ?? [0, 1, 0])); this.fluss.push(uv[i]![0], uv[i]![1], tempo, art); });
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
const wurf = (a: P3, b: P3, hoch: number, teile: number): P3[] => Array.from({ length: teile + 1 }, (_, i): P3 => { const t = i / teile; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t * t + hoch * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; });

function wassernetz(u: Stadtuniformen, fein: boolean): Mesh {
  const s = new Streifen(), K = KANAL, y = KANALWASSER;
  s.viereck([[K.x0, y, K.z1], [K.x1, y, K.z1], [K.x1, y, K.z0], [K.x0, y, K.z0]], [[1, -K.x0], [1, -K.x1], [-1, -K.x1], [-1, -K.x0]], 0.55, 0);
  for (const l of LECKS) s.strahl(wurf(l.von, l.nach, 0.02, 5), (t) => 0.016 + 0.018 * t, 3);
  // Das Glas zuletzt, und zweimal: erst die Hälfte hinter dem Rad, satt wie tiefes Wasser, dann die davor, fast klar. So steht das Rad mitten im Wasser und ist doch gut zu sehen.
  const n = fein ? 24 : 16, q = W.tief / W.hoch, ecke = (i: number, j: number): P3 => { const [x, r] = BIRNE[i]!, w = (j / n) * 2 * Math.PI; return [W.x + x, W.y + Math.cos(w) * r, W.z + Math.sin(w) * r * q]; };
  const schaut = (i: number, j: number): P3 => { const vor = BIRNE[Math.max(0, i - 1)]!, nach = BIRNE[Math.min(BIRNE.length - 1, i + 1)]!, w = (j / n) * 2 * Math.PI, a = -(nach[1] - vor[1]) / (nach[0] - vor[0]), l = Math.hypot(a, Math.cos(w), Math.sin(w) / q); return [a / l, Math.cos(w) / l, Math.sin(w) / q / l]; };
  for (const art of [3, 2]) for (let i = 0; i + 1 < BIRNE.length; i++) for (let j = 0; j < n; j++) { const e = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]] as const; s.viereck(e.map(([a, b]) => ecke(a, b)) as unknown as readonly [P3, P3, P3, P3], e.map(([a, b]) => [BIRNE[a]![0], (b / n) * 2 * Math.PI] as const), 1, art, e.map(([a, b]) => schaut(a, b))); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(s.ort, 3)); g.setAttribute('normal', new Float32BufferAttribute(s.hin, 3)); g.setAttribute('aFluss', new Float32BufferAttribute(s.fluss, 4)); g.setIndex(s.index);
  const netz = new Mesh(g, new ShaderMaterial({
    uniforms: { ...u }, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aFluss;
      varying vec4 vFluss;
      varying vec3 vOrt, vHin;
      void main() { vOrt = position; vHin = normal; vFluss = aFluss; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `${PUNKT_GLSL}
      uniform float uFluss, uStrom;
      varying vec4 vFluss;
      varying vec3 vHin;
      float w2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(w2(i), w2(i + vec2(1.0, 0.0)), f.x), mix(w2(i + vec2(0.0, 1.0)), w2(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        sieb(0.0);
        vec3 farbe; float deckt;
        if (vFluss.w > 1.5) {
          // Glas, bis oben voll Wasser: am Rand sieht man es, in der Mitte sieht man hindurch.
          bool hinten = vFluss.w > 2.5;
          vec3 hin = normalize(uAuge - vOrt), n = normalize(vHin);
          float schraeg = dot(hin, n) * (hinten ? -1.0 : 1.0);
          if (schraeg < 0.0) discard;
          float rand = 1.0 - schraeg, um = vFluss.y;
          vec4 l = raumlicht(vOrt + n * 0.25);
          // Was strömt, zieht Fäden; unten, wo es auf die Schaufeln drückt, die meisten.
          float faden = rausch(vec2((vFluss.x + uFluss * 1.6) * 3.2, um * 5.0)) * 0.6 + rausch(vec2((vFluss.x + uFluss * 2.1) * 7.0, um * 11.0)) * 0.4, stark = smoothstep(0.56, 0.78, faden) * (0.25 + 0.75 * uStrom) * (0.45 + 0.55 * smoothstep(0.2, -0.8, n.y));
          vec3 wasser = mix(vec3(0.05, 0.36, 0.56), vec3(0.2, 0.66, 0.82), 0.5 + 0.5 * n.y) * (0.7 + 0.35 * min(1.0, dot(l, vec4(0.3)))) * (0.75 + 0.25 * uHell);
          farbe = mix(wasser, vec3(0.86, 0.98, 1.0), stark * (hinten ? 0.6 : 1.0)); deckt = hinten ? 0.78 : 0.16 + 0.34 * stark;
          if (!hinten) {
          // Zwei Glanzstreifen auf jeder Seite, oben, wo das Licht herkommt, und an den Enden schmaler.
          float a = abs(abs(um - 3.14159) - 2.25), glanz = smoothstep(0.17, 0.1, a) * smoothstep(0.5, 0.42, abs(vFluss.x + 0.04)) + smoothstep(0.045, 0.02, abs(a - 0.29)) * smoothstep(0.34, 0.27, abs(vFluss.x - 0.06));
          farbe = mix(farbe, vec3(1.0), 0.9 * glanz); deckt = max(deckt, 0.72 * glanz);
          // Der Rand: erst hell, ganz außen ein Tuschestrich wie um alles andere.
          float hell = smoothstep(0.5, 0.86, rand); farbe = mix(farbe, vec3(0.8, 0.97, 1.0), hell * 0.7); deckt = max(deckt, 0.62 * hell);
          float strich = smoothstep(0.9, 0.95, rand); farbe = mix(farbe, vec3(0.1, 0.13, 0.22), strich); deckt = max(deckt, 0.9 * strich);
          }
        } else if (vFluss.w < 0.5) {
          vec2 p = vec2(vFluss.x * 1.7, vFluss.y * 1.25 - uZeit * vFluss.z);
          float a = rausch(p * 1.6 + vec2(0.0, 0.3 * uZeit)), b = rausch(p * 3.1 - vec2(1.7, 0.2 * uZeit)), welle = a * 0.65 + b * 0.35;
          // Die Laternen spiegeln sich als lange, zittrige Bahnen.
          vec4 l = raumlicht(vOrt + vec3((a - 0.5) * 0.7, 0.8, (b - 0.5) * 0.7));
          farbe = vec3(0.05, 0.16, 0.24) + vec3(0.09, 0.3, 0.32) * welle + l.rgb * uHell * vec3(0.55, 0.62, 0.7) * smoothstep(0.4, 0.75, welle) + vec3(0.5, 0.75, 0.9) * l.a * 0.35;
          farbe += vec3(0.5, 0.75, 0.78) * smoothstep(0.035, 0.0, abs(welle - 0.56)) * (0.35 + dot(l, vec4(0.25)));
          deckt = 0.82;
        } else {
          vec2 p = vec2(vFluss.x * 1.6, vFluss.y * 4.0 - uZeit * vFluss.z * 2.0);
          float a = rausch(p * vec2(1.4, 1.1)), rand = 1.0 - smoothstep(0.45, 1.0, abs(vFluss.x) + (a - 0.5) * 0.5);
          vec4 l = raumlicht(vOrt);
          farbe = vec3(0.45, 0.72, 0.82) * (0.45 + l.a * 0.8) + l.rgb * uHell * 0.35 + vec3(0.35) * smoothstep(0.6, 0.8, a);
          deckt = rand * (0.5 + 0.4 * smoothstep(0.45, 0.7, a));
        }
        gl_FragColor = vec4(dunst(farbe), deckt);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  netz.renderOrder = 2;
  return netz;
}

/** Staub im Licht, fallende Tropfen, Blasen im Glas, Funken um den Stein, Seifenblasen dort, wo es bis zum Wannenrand hinaufgeht: je Teilchen ein Viereck, das zur Kamera schaut. */
function luft(u: Stadtuniformen, fein: boolean): Mesh {
  const z = wuerfel(77), art: number[] = [], wuerfe: number[] = [];
  for (const [nr, viele] of [[0, 34], [2, 44], [3, 18], [4, 14]] as const) for (let i = 0; i < (fein ? viele : viele * 0.5); i++) { art.push(nr); wuerfe.push(z(), z(), z(), z()); }
  for (const t of TROPFT) for (let i = 0; i < (t.faengt || fein ? 1 : 0); i++) { art.push(1); wuerfe.push(t.x, t.z, t.bis, z()); }
  // Rund um den Flansch, wo der Abfluss aus dem Bauch kommt, hört es nie auf.
  for (let i = 0; i < (fein ? 12 : 6); i++) { const w = z() * 6.283, r = A.r + 0.1 + z() * 0.22; art.push(1); wuerfe.push(A.x + Math.cos(w) * r, A.z + Math.sin(w) * r, P, z()); }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aArt', new InstancedBufferAttribute(new Float32Array(art), 1)); g.setAttribute('aWurf', new InstancedBufferAttribute(new Float32Array(wuerfe), 4));
  g.instanceCount = art.length;
  const v = (...n: number[]): string => `vec3(${n.map((w) => w.toFixed(3)).join(', ')})`, f = (n: number): string => n.toFixed(3);
  const netz = new Mesh(g, new ShaderMaterial({
    uniforms: { ...u }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uZeit, uHell, uFluss, uStrom;
      attribute float aArt; attribute vec4 aWurf;
      varying vec2 vU; varying vec4 vFarbe; varying float vArt;
      void main() {
        vec4 w = aWurf; vec3 p; float g = 0.02, lang = 1.0; vec4 f = vec4(1.0);
        float a = w.x * 6.2832;
        if (aArt < 0.5) {
          p = vec3(mix(-2.2, 11.2, w.x), 0.5 + mod(w.w * 4.0 + uZeit * 0.05 * (w.z + 0.3), 4.0), mix(0.95, 5.5, w.y)) + vec3(sin(uZeit * 0.31 + a), 0.0, cos(uZeit * 0.27 + a)) * 0.2;
          g = 0.007 + 0.008 * w.z; f = vec4(0.8, 0.95, 1.0, 0.4 + 0.3 * sin(uZeit * (0.6 + w.z) + a));
        } else if (aArt < 1.5) {
          // Anfangs hängt der Tropfen noch, dann fällt er, und wo er aufkommt, blitzt es kurz.
          float s = fract(uZeit * (0.32 + 0.2 * w.w) + w.w * 7.0), fall = clamp((s - 0.5) / 0.3, 0.0, 1.0), da = step(fall, 0.999);
          p = vec3(w.x, mix(${f(BAUCH.y - 0.03)}, w.z + 0.02, fall * fall), w.y);
          g = da > 0.5 ? 0.02 * min(1.0, s * 3.0) : 0.05 * smoothstep(0.8, 0.86, s) * (1.0 - smoothstep(0.86, 0.95, s)); lang = 1.0 + 4.0 * fall * da; f = vec4(0.6, 0.9, 1.0, da > 0.5 ? 0.95 : 0.5);
        } else if (aArt < 2.5) {
          // Blasen im Glas: Sie kommen von rechts, weichen dem Rad vorn und hinten aus und werden zur Enge hin wieder in die Mitte gedrückt.
          float s = fract(w.w + uFluss * (0.55 + 0.45 * w.z)), x = 0.62 - 1.24 * s, dick = sqrt(max(0.0, 1.0 - pow(abs(x) / 0.72, 3.0))), hoch = (w.x * 2.0 - 1.0) * 0.86;
          p = ${v(W.x, W.y, W.z)} + vec3(x, hoch * dick * ${f(W.hoch * 0.9)} + sin(uZeit * 3.0 + a) * 0.015, (w.y < 0.5 ? -1.0 : 1.0) * mix(0.04, 0.19 + 0.12 * fract(w.y * 7.0), dick) * sqrt(1.0 - hoch * hoch));
          g = (0.009 + 0.016 * w.z * w.z) * (0.75 + 0.5 * uStrom); f = vec4(0.8, 0.98, 1.0, (0.55 + 0.45 * uStrom) * smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.92, 1.0, s)) * step(w.x + w.w, 0.75 + 1.5 * uStrom));
        } else if (aArt < 3.5) {
          float s = fract(uZeit * (0.12 + 0.12 * w.z) + w.w), r = 0.22 + 0.3 * w.y;
          p = ${v(STEINPLATZ.x, 1.0, STEINPLATZ.z)} + vec3(cos(a + s * 5.0) * r, s * 1.5, sin(a + s * 5.0) * r);
          g = 0.013 + 0.01 * w.z; f = vec4(0.49, 1.0, 0.82, sin(s * 3.1416) * uHell);
        } else {
          float s = fract(uZeit * (0.05 + 0.04 * w.z) + w.w);
          p = (w.x < 0.5 ? vec3(-1.75, 1.8 + s * 2.8, mix(2.4, 4.3, w.y)) : vec3(10.95, 0.6 + s * 4.0, mix(1.4, 5.2, w.y))) + vec3(sin(uZeit * 0.7 + a) * 0.16, 0.0, cos(uZeit * 0.6 + a) * 0.2);
          g = 0.03 + 0.04 * w.z; f = vec4(0.75, 0.9, 1.0, 0.55 * smoothstep(0.0, 0.1, s) * (1.0 - smoothstep(0.92, 1.0, s)));
        }
        vU = position.xy; vFarbe = f; vArt = aArt;
        vec4 q = modelViewMatrix * vec4(p, 1.0);
        q.xy += position.xy * g * vec2(1.0, lang);
        gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vU; varying vec4 vFarbe; varying float vArt;
      void main() {
        float r = length(vU); bool blase = vArt > 3.5 || (vArt > 1.5 && vArt < 2.5);
        float k = blase ? smoothstep(1.0, 0.9, r) * (0.14 + 0.8 * smoothstep(0.62, 0.92, r)) + smoothstep(0.3, 0.0, length(vU - vec2(-0.4, 0.42))) : pow(max(0.0, 1.0 - r), 1.4) * 1.5;
        gl_FragColor = vec4(vFarbe.rgb * k * vFarbe.a, 1.0);
      }`,
  }));
  // Vor dem Glas gemalt, also liegt dessen Glanz darüber.
  netz.renderOrder = 1;
  return netz;
}

export function baueWasser(u: Stadtuniformen, fein: boolean): { netze: Mesh[]; entsorgen(): void } {
  const netze = [wassernetz(u, fein), luft(u, fein)];
  for (const n of netze) { n.frustumCulled = false; n.raycast = () => {}; }
  return { netze, entsorgen() { for (const n of netze) { n.geometry.dispose(); (n.material as ShaderMaterial).dispose(); } } };
}
