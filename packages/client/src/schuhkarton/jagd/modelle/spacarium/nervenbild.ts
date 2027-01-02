/**
 * Alles, was im Spacarium leuchtet, in einem Netz und einem Zeichenaufruf: die Wesen mit Kern, Armen und Fäden, die Impulse darin, ein paar Stäubchen, der Glanz auf dem Glas und der lila Schein auf dem
 * Tisch. Alles wird zum Dunkel dahinter addiert, also muss nichts sortiert werden. Ein Arm ist ein Band, das sich immer zur Kamera dreht; wo er gerade ist, rechnet die Ecke selbst.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';

import { FUTTERTISCH, SPACARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { HALB, IMPULS, MITTE, PLANET, WESEN } from './mass';
import type { Nervennetz } from './nervennetz';

const ART = { arm: 0, stamm: 1, links: 2, rechts: 3, kern: 4, spitze: 5, staub: 6, glas: 7, schein: 8 } as const;
type Drei = readonly [number, number, number];

function netz(zahl: number, fein: boolean, z: () => number): BufferGeometry {
  const ort: number[] = [], richt: number[] = [], feld: number[] = [], mass: number[] = [], art: number[] = [], index: number[] = [];
  /** `feld`: quer über das Band und wie weit vom Kern; `mass`: welches Wesen, wie dick, und eine Zahl zum Wackeln. */
  const ecke = (a: number, p: Drei, r: Drei, u: number, v: number, w: number, dick: number, eigen: number): number => { ort.push(...p); richt.push(...r); feld.push(u, v); mass.push(w, dick, eigen); art.push(a); return art.length - 1; };
  const band = (a: number, w: number, punkte: readonly { p: Drei; r: Drei; v: number; dick: number }[], eigen: number): void => {
    let vor: [number, number] | null = null;
    for (const { p, r, v, dick } of punkte) { const da: [number, number] = [ecke(a, p, r, -1, v, w, dick, eigen), ecke(a, p, r, 1, v, w, dick, eigen)]; if (vor) index.push(vor[0], vor[1], da[1], vor[0], da[1], da[0]); vor = da; }
  };
  const tafel = (a: number, p: Drei, w: number, dick: number, eigen: number, r: Drei = [0, 0, 0]): void => { const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ecke(a, p, r, u!, v!, w, dick, eigen)); index.push(e[0]!, e[1]!, e[2]!, e[0]!, e[2]!, e[3]!); };
  const N = fein ? 7 : 5;
  for (let w = 0; w < zahl; w++) {
    /** Ein Ast: biegt sich auf seinem Weg und verzweigt sich, wie ein Nerv es tut. */
    const ast = (ab: Drei, hin: Drei, lang: number, v0: number, dick: number, tiefe: number): void => {
      const punkte: { p: Drei; r: Drei; v: number; dick: number }[] = [], krumm: Drei = [z() - 0.5, z() - 0.5, z() - 0.5], n = tiefe ? N : Math.ceil(N * 0.6), eigen = z() * 6.28; let p: Drei = ab, r = hin;
      for (let i = 0; i <= n; i++) {
        const s = i / n; punkte.push({ p, r, v: v0 + s * lang, dick: dick * (1 - 0.72 * s) });
        // Auf halbem Weg gehen Zweige ab.
        if (tiefe && (i === Math.round(n * 0.42) || i === Math.round(n * 0.72))) { const q: Drei = [r[0] + (z() - 0.5) * 1.7, r[1] + (z() - 0.5) * 1.7, r[2] + (z() - 0.5) * 1.7], l = Math.hypot(...q) || 1; ast(p, [q[0] / l, q[1] / l, q[2] / l], lang * (0.42 + z() * 0.2), v0 + s * lang, dick * (0.62 - 0.3 * s), tiefe - 1); }
        const q: Drei = [r[0] + krumm[0] * 1.5 / n, r[1] + krumm[1] * 1.5 / n, r[2] + krumm[2] * 1.5 / n], l = Math.hypot(...q); r = [q[0] / l, q[1] / l, q[2] / l]; p = [p[0] + (r[0] * lang) / n, p[1] + (r[1] * lang) / n, p[2] + (r[2] * lang) / n];
      }
      band(ART.arm, w, punkte, eigen);
    };
    const arme = fein ? 6 : 5;
    for (let i = 0; i < arme; i++) { const y = 1 - (2 * (i + 0.5)) / arme, r = Math.sqrt(1 - y * y), g = i * 2.4 + z() * 0.5, d: Drei = [Math.cos(g) * r, y, Math.sin(g) * r]; ast([d[0] * 0.05, d[1] * 0.05, d[2] * 0.05], d, 0.34 + z() * 0.14, 0.05, 0.021, 1); }
    for (const [a, n, dick] of [[ART.stamm, fein ? 9 : 6, 0.019], [ART.links, fein ? 9 : 6, 0.015], [ART.rechts, fein ? 9 : 6, 0.015]] as const) band(a, w, Array.from({ length: n + 1 }, (_, i) => ({ p: [0, 0, 0] as const, r: [0, 0, 0] as const, v: i / n, dick })), z() * 6.28);
    tafel(ART.spitze, [0, 0, 0], w, 0.085, 0); tafel(ART.spitze, [1, 0, 0], w, 0.085, 1); tafel(ART.kern, [0, 0, 0], w, 0.25, z() * 6.28);
  }
  for (let i = 0; i < (fein ? 46 : 20); i++) tafel(ART.staub, [(z() * 2 - 1) * (HALB.x - 0.1), (z() * 2 - 1) * (HALB.y - 0.1), (z() * 2 - 1) * (HALB.z - 0.08)], 0, 0.008 + z() * 0.009, z() * 6.28);
  // Glanz auf den vier Scheiben und dem Deckel. `ort` ist die Ecke selbst, `richt` zeigt nach außen.
  const X = HALB.x + 0.01, Y = HALB.y, Z = HALB.z + 0.01, scheibe = (p: readonly [Drei, Drei, Drei, Drei], r: Drei, b: number, h: number): void => { const e = p.map((q, i) => ecke(ART.glas, q, r, i === 1 || i === 2 ? b : 0, i > 1 ? h : 0, 0, b, h)); index.push(e[0]!, e[1]!, e[2]!, e[0]!, e[2]!, e[3]!); };
  for (const s of [-1, 1] as const) { scheibe([[-X * s, -Y, Z * s], [X * s, -Y, Z * s], [X * s, Y, Z * s], [-X * s, Y, Z * s]], [0, 0, s], 2 * X, 2 * Y); scheibe([[X * s, -Y, Z * s], [X * s, -Y, -Z * s], [X * s, Y, -Z * s], [X * s, Y, Z * s]], [s, 0, 0], 2 * Z, 2 * Y); }
  scheibe([[-X, Y + 0.02, Z], [X, Y + 0.02, Z], [X, Y + 0.02, -Z], [-X, Y + 0.02, -Z]], [0, 1, 0], 2 * X, 2 * Z);
  // Der Schein: auf dem Rand des Tischs davor und dahinter, und was noch bis auf den Boden fällt. `feld` läuft quer −1 bis 1 und vom Glas weg 0 bis 1.
  const F = FUTTERTISCH, S = SPACARIUM, y = F.hoehe + 0.036, /* Über den Bücherstapeln davor, deren Deckel zwei Zentimeter über den Tisch ragen: In einer Ebene mit ihnen flackerte es. */ schein = (x0: number, x1: number, h: number, nah: number, fern: number, k: number): void => { const e = ([[x0, nah, -1, 0], [x1, nah, 1, 0], [x1, fern, 1, 1], [x0, fern, -1, 1]] as const).map(([x, q, u, v]) => ecke(ART.schein, [x - MITTE.x, h - MITTE.y, q - MITTE.z], [0, 1, 0], u, v, 0, k, 0)); index.push(e[0]!, e[1]!, e[2]!, e[0]!, e[2]!, e[3]!); };
  schein(F.x0 + 0.02, F.x1 - 0.02, y, S.z0, F.z0 + 0.02, 1); schein(S.x0 - 2.2, S.x1 + 2.2, 0.05, S.z0 - 0.4, S.z0 - 3.6, 0.42);
  const g = new BufferGeometry();
  for (const [n, werte, je] of [['position', ort, 3], ['aRicht', richt, 3], ['aFeld', feld, 2], ['aMass', mass, 3], ['aArt', art, 1]] as const) g.setAttribute(n, new BufferAttribute(new Float32Array(werte), je));
  g.setIndex(index);
  return g;
}

const VIELE = WESEN.hoch;
export interface Nervenbild { netz: Mesh; stelle(n: Nervennetz): void; entsorgen(): void }
export function baueNervenbild(zahl: number, fein: boolean, z: () => number): Nervenbild {
  const je = (): { value: Float32Array } => ({ value: new Float32Array(VIELE * 4) }), uKern = je(), uGabel = je(), uEnde = je(), uEnde2 = je(), uFeuer = je(), uDreh = je(), uZeit = { value: 0 }, uGlut = { value: 0 };
  const g = netz(zahl, fein, z), stoff = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: AdditiveBlending,
    uniforms: { uKern, uGabel, uEnde, uEnde2, uFeuer, uDreh, uZeit, uGlut, uMitte: { value: new Vector3(MITTE.x, MITTE.y, MITTE.z) } },
    vertexShader: /* glsl */ `
      attribute vec3 aRicht, aMass; attribute vec2 aFeld; attribute float aArt;
      uniform vec4 uKern[${VIELE}], uGabel[${VIELE}], uEnde[${VIELE}], uEnde2[${VIELE}], uFeuer[${VIELE}], uDreh[${VIELE}]; uniform float uZeit, uGlut; uniform vec3 uMitte;
      varying vec2 vFeld; varying vec3 vMass; varying vec3 vTon; varying float vArt, vHell, vLicht, vPuls;
      const float V = ${IMPULS.toFixed(2)};
      vec3 dreh(vec3 p, vec4 w) { p = vec3(p.x, p.y * w.w - p.z * w.z, p.y * w.z + p.z * w.w); return vec3(p.x * w.y + p.z * w.x, p.y, p.z * w.y - p.x * w.x); }
      /** Ein Impuls: vorn steil, hinten ein Schweif. */
      float welle(float seit, float weg) { float d = seit * V - weg; return d < 0.0 ? exp(-d * d * 700.0) : exp(-d * 7.0); }
      /** Steht der Planet davor? */
      float frei(vec3 p, vec3 o) { vec3 m = vec3(${PLANET.x.toFixed(3)}, ${PLANET.y.toFixed(3)}, ${PLANET.z.toFixed(3)}), d = p - o; float l = length(d), t = dot(m - o, d) / l; return t > l ? 1.0 : smoothstep(${(PLANET.r * 0.94).toFixed(3)}, ${(PLANET.r * 1.06).toFixed(3)}, length(m - o - d / l * t)); }
      void main() {
        int w = int(aMass.x + 0.5); vec3 p = position, r = aRicht; float dick = aMass.y; vec2 auf = vec2(0.0);
        vFeld = aFeld; vMass = aMass; vArt = aArt; vHell = 1.0; vLicht = 0.0; vPuls = 0.0; vTon = vec3(0.62, 0.34, 1.0);
        vec3 auge = cameraPosition - uMitte; vec4 kern = uKern[w], gab = uGabel[w], feuer = uFeuer[w]; float eigen = float(w) * 1.7;
        if (aArt < 5.5) { float f = fract(float(w) * 0.382); vTon = mix(vec3(0.44, 0.26, 1.0), vec3(0.86, 0.3, 1.0), f); vLicht = kern.w; }
        if (aArt < 0.5) {
          float s = aFeld.y, s2 = s * s * 1.5; vec3 schwingt = vec3(sin(uZeit * 1.1 + aMass.z + s * 7.0), sin(uZeit * 0.9 + aMass.z * 2.0 + s * 6.0), cos(uZeit * 1.3 + aMass.z * 1.4 + s * 8.0));
          // Beim Feuern zuckt es auseinander und sinkt wieder zusammen.
          float zuckt = exp(-feuer.x * 3.0) * smoothstep(0.0, 0.1, feuer.x);
          p = p * (1.0 + 0.16 * zuckt + 0.05 * sin(uZeit * 1.4 + eigen)) + schwingt * s2 * (0.32 + 0.2 * kern.w);
          p = kern.xyz + dreh(p, uDreh[w]); r = dreh(r, uDreh[w]);
          vPuls = max(welle(feuer.x, s), welle(feuer.y, s)); vHell = 1.0 - smoothstep(0.34, 0.62, s) * 0.55;
        } else if (aArt < 3.5) {
          bool stamm = aArt < 1.5, links = aArt < 2.5; vec4 ende = links ? uEnde[w] : uEnde2[w];
          vec3 a = stamm ? kern.xyz : gab.xyz, b = stamm ? gab.xyz : ende.xyz, weg = b - a; float t = aFeld.y, l = length(weg) + 1e-4;
          // Die Zweige gehen in der Richtung weiter, in der der Stamm ankommt: So entsteht eine Gabel und kein Knick.
          vec3 zu = normalize(gab.xyz - kern.xyz + 1e-4), h = stamm ? a + weg * 0.5 - zu.yzx * l * 0.14 : a + zu * l * 0.38; float u = 1.0 - t;
          p = a * u * u + h * 2.0 * u * t + b * t * t; r = (h - a) * 2.0 * u + (b - h) * 2.0 * t;
          float bauch = u * t * l; p += vec3(sin(uZeit * 1.3 + t * 9.0 + aMass.z), cos(uZeit * 1.1 + t * 8.0 + aMass.z), sin(uZeit * 0.9 + t * 7.0 + aMass.z * 2.0)) * bauch * 0.13;
          float s = stamm ? t * l : gab.w + t * l; vPuls = max(welle(feuer.x, s), welle(feuer.y, s));
          float fest = stamm ? 1.0 : (links ? feuer.z : feuer.w); dick *= stamm ? 1.0 - 0.25 * t : 0.75 + 0.25 * fest; vHell = stamm ? 1.0 : mix(1.0 - 0.55 * t, 1.0, fest); vPuls *= mix(0.55, 1.0, fest);
        } else if (aArt < 4.5) { p = kern.xyz; auf = aFeld * dick * (1.0 + 0.3 * exp(-feuer.x * 4.0)); vPuls = exp(-feuer.x * 2.6); }
        else if (aArt < 5.5) { bool eins = position.x < 0.5; vec4 ende = eins ? uEnde[w] : uEnde2[w]; p = ende.xyz; float fest = eins ? feuer.z : feuer.w, s = gab.w + ende.w; vPuls = max(welle(feuer.x, s), welle(feuer.y, s)) * fest; vHell = 0.3 + 0.4 * fest; auf = aFeld * dick * (0.6 + 0.4 * fest + 0.9 * vPuls); }
        else if (aArt < 6.5) { p += 0.05 * vec3(sin(uZeit * 0.2 + aMass.z), sin(uZeit * 0.16 + aMass.z * 3.0), cos(uZeit * 0.13 + aMass.z * 2.0)); auf = aFeld * dick; vTon = vec3(0.75, 0.7, 1.0); vHell = 0.45 + 0.4 * sin(uZeit * 0.9 + aMass.z * 5.0); }
        else if (aArt < 7.5) { float k = dot(aRicht, auge - p); vHell = k > 0.0 ? 1.0 : 0.0; }
        else { vHell = (0.5 + 0.9 * uGlut) * aMass.y; p += normalize(auge - p) * 0.01; }
        // Am Glas hört das Leuchten auf, statt hindurchzuragen.
        vec3 rand = vec3(${HALB.x.toFixed(3)}, ${HALB.y.toFixed(3)}, ${HALB.z.toFixed(3)}) - abs(p);
        if (aArt < 6.5) vHell *= frei(p, auge) * smoothstep(-0.01, 0.07, min(rand.x, min(rand.y, rand.z)));
        vec4 ort = modelViewMatrix * vec4(p, 1.0);
        if (aArt < 3.5) {
          vec4 vor = modelViewMatrix * vec4(p + normalize(r + 1e-5) * 0.01, 1.0); vec2 q = vor.xy / vor.z - ort.xy / ort.z; q = length(q) > 1e-7 ? normalize(q) : vec2(1.0, 0.0);
          // Nie dünner als ein Punkt, dann aber blasser: Sonst flimmerte es aus der Ferne. Der Hof ist fünfmal so breit wie der Strang.
          float soll = dick * 5.0 * (1.0 + 0.5 * vPuls), b = max(soll, -ort.z * 0.0042); vHell *= mix(0.5, 1.0, soll / b); ort.xy += vec2(-q.y, q.x) * aFeld.x * b;
        } else ort.xy += auf;
        gl_Position = projectionMatrix * ort;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uZeit; varying vec2 vFeld; varying vec3 vMass, vTon; varying float vArt, vHell, vLicht, vPuls;
      void main() {
        vec3 c = vec3(0.0), weiss = vec3(1.0, 0.9, 1.0);
        if (vArt < 3.5) {
          float q = abs(vFeld.x), strang = 1.0 - smoothstep(0.15, 0.24, q), seele = 1.0 - smoothstep(0.04, 0.12, q), hof = pow(1.0 - q, 2.6);
          c = vTon * (strang * (0.72 + 0.2 * vLicht) + hof * (0.2 + 0.08 * vLicht)) + weiss * seele * 0.2 + (mix(vTon, weiss, 0.6) * strang * 0.85 + vTon * hof * 0.75) * vPuls;
        } else if (vArt < 4.5) {
          // Der Kern: ein heller Punkt, darum ein Häutchen mit weichem Rand, das sich langsam verformt.
          float r = length(vFeld), a = atan(vFeld.y, vFeld.x), rand = 0.36 + 0.03 * sin(a * 3.0 + uZeit * 0.9 + vMass.z) + 0.02 * sin(a * 5.0 - uZeit * 1.3);
          float haut = 1.0 - smoothstep(rand - 0.03, rand, r), saum = haut * smoothstep(rand - 0.13, rand - 0.04, r), kern = 1.0 - smoothstep(0.13, 0.17, length(vFeld - vec2(0.03, 0.02))), glanz = 1.0 - smoothstep(0.03, 0.055, length(vFeld - vec2(-0.03, 0.09)));
          c = vTon * (haut * 0.42 + saum * 0.55) + mix(vTon, weiss, 0.5) * kern * (0.75 + 0.3 * vLicht) + weiss * glanz * 0.5 + vTon * pow(max(0.0, 1.0 - r), 2.4) * (0.34 + 0.25 * vLicht) + (mix(vTon, weiss, 0.7) * (haut * 0.4 + kern * 0.8) + vTon * pow(max(0.0, 1.0 - r), 1.7) * 0.8) * vPuls;
        } else if (vArt < 6.5) { float r = length(vFeld); c = mix(vTon, weiss, 0.35 + 0.4 * vPuls) * (1.0 - smoothstep(0.24, 0.36, r)) + vTon * pow(max(0.0, 1.0 - r), 2.2) * (0.5 + 1.3 * vPuls); }
        else if (vArt < 7.5) { float s = (vFeld.x * 0.8 + vFeld.y * 0.6) / (vMass.y * 0.8 + vMass.z * 0.6), streif = step(0.16, s) * step(s, 0.2) + step(0.212, s) * step(s, 0.222) + step(0.7, s) * step(s, 0.72); c = vec3(0.5, 0.6, 0.9) * (0.012 + 0.07 * streif); }
        else { float quer = 1.0 - vFeld.x * vFeld.x; c = vec3(0.4, 0.14, 0.8) * 0.3 * quer * pow(1.0 - vFeld.y, 1.5); }
        // Ohne Umrechnung in den Farbraum des Bildschirms: Addiert wird dort, und sie höbe gerade das Schwache so an, dass sich alles zu Weiß summierte.
        gl_FragColor = vec4(c * vHell, 1.0);
      }`,
  }), mesh = new Mesh(g, stoff);
  mesh.name = 'spacarium-nerven'; mesh.position.set(MITTE.x, MITTE.y, MITTE.z); mesh.frustumCulled = false; mesh.renderOrder = 1.6; mesh.raycast = () => {};
  return {
    netz: mesh,
    stelle(n) {
      uZeit.value = n.zeit; uGlut.value = n.glut;
      for (const [i, w] of n.wesen.entries()) {
        const o = i * 4, [a, b] = w.enden, l = Math.hypot(w.gabel[0] - w.p[0], w.gabel[1] - w.p[1], w.gabel[2] - w.p[2]);
        uKern.value.set(w.p, o); uKern.value[o + 3] = w.wach; uGabel.value.set(w.gabel, o); uGabel.value[o + 3] = l;
        uEnde.value.set(a.p, o); uEnde.value[o + 3] = n.strecke(w, a) - l; uEnde2.value.set(b.p, o); uEnde2.value[o + 3] = n.strecke(w, b) - l;
        uFeuer.value.set([n.zeit - w.feuer[0], n.zeit - w.feuer[1], a.halt, b.halt], o); uDreh.value.set([Math.sin(w.gier), Math.cos(w.gier), Math.sin(w.neigung), Math.cos(w.neigung)], o);
      }
    },
    entsorgen() { g.dispose(); stoff.dispose(); mesh.removeFromParent(); },
  };
}
