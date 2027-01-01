/**
 * Unter dem Haus: Wer hinunterklettert, sieht die Erde aufgeschnitten wie in einem Ameisenkasten und darin sein Tunnelnetz, sonst nichts.
 * Das Haus darüber ist dann weg (`szene.ts`): Unten ist man sicher, aber blind.
 *
 * Boden, Wände und Schnittfläche sind EIN Netz mit einem eigenen Stoff. Ob ein Bildpunkt Tunnel oder Erde ist, rechnet er aus dem
 * Abstand zu den Strecken im Kern: So gehen Kreuzungen und Biegungen ohne Naht ineinander über, und Bild und Regel haben dieselbe Form.
 * Jedes Netz ist etwas anderes (GANGARTEN): Lüftungsschacht, Holzstollen, Erdloch, gemauerter Kanal. Was darin steht, baut `gangschmuck.ts`.
 * Aus jedem Loch fällt Licht. Hängt die Hand des Alien darüber, wird es rot; daran sieht man von unten, wo man besser nicht hinausklettert.
 */
import { AdditiveBlending, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';

import { TIEFE, TUNNELNETZE, netzpunkte } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { DurchgangSicht, Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN, MENSCH, TUNNELWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Bauart } from '../../modelle/schnittstellen';
import { Bastler, Stoffsatz, wuerfel } from '../../modelle/stil-haus';
import { NETZFARBEN } from './formen';
import { NISCHE, schmuecke } from './gangschmuck';
import { baueGrabung, type Grabstelle } from './grabung';
import { GANGARTEN, type Gangart } from './loecher';

/** So weit steht die Erdwand von der Mitte weg: so weit wie jemand laufen kann, seine Schultern und eine Handbreit. */
const WEIT = TUNNELWERTE.halb + MENSCH.radius + 0.12;
/** Hier ist die Erde abgeschnitten. Höher, und die vordere Wand verdeckte die Figur. */
export const SCHNITTHOEHE = -1.05;
/** So heißen die vier Arten im Stoff der Wände (uGang). */
const ART: Record<Gangart, number> = { schacht: 0, stollen: 1, loch: 2, kanal: 3 };
const STRECKEN = Math.max(...TUNNELNETZE.map((n) => n.strecken.length)), LOCHZAHL = Math.max(...TUNNELNETZE.map((n) => n.loecher.length));
/** So nah (waagerecht, m) muss die Hand über einem Loch hängen, damit sein Licht warnt. */
export const LAUERT = 4.5;

/** Das wievielte Loch ist das erste in diesem Netz? */
const ERSTES = TUNNELNETZE.map((_, nr) => TUNNELNETZE.slice(0, nr).reduce((s, n) => s + n.loecher.length, 0));

export interface Tunnelbild {
  netz: number; figur: Punkt; zeit: number;
  /** Wo die Hand des Alien ist; null, solange es weg ist. */
  hand: Punkt | null;
  /** Die Schallwelle, solange sie läuft: Mitte und wie weit sie schon ist. */
  welle: (Punkt & { weite: number }) | null;
  /** Auf welchen Löchern etwas liegt (gezählt wie in LOECHER): Dort fällt kein Licht herunter. */
  zu?: ReadonlySet<number>;
  /** Wie weit am Ende des einen Gangs gegraben ist. */
  grabung?: DurchgangSicht;
}
export interface Tunnelmodell { gruppe: Group; stelle(b: Tunnelbild | null): void; aktualisieren(dt: number): void; entsorgen(): void }

function form(nr: number): BufferGeometry {
  const n = TUNNELNETZE[nr]!, alle = netzpunkte(n), ort: number[] = [], art: number[] = [], index: number[] = [];
  const viereck = (e: readonly (readonly [number, number, number])[], a: number): void => { const i = ort.length / 3; for (const p of e) { ort.push(...p); art.push(a); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const flach = (x0: number, x1: number, z0: number, z1: number, y: number, a: number): void => viereck([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], a);
  const xs = alle.map((p) => p.x), zs = alle.map((p) => p.z);
  flach(-90, 160, -90, 140, SCHNITTHOEHE, 0);
  flach(Math.min(...xs) - 2, Math.max(...xs) + 2, Math.min(...zs) - 2, Math.max(...zs) + 2, -TIEFE - 0.02, 1);
  for (const [i, j] of n.strecken) {
    const a = alle[i]!, b = alle[j]!, l = Math.hypot(b.x - a.x, b.z - a.z), nx = (-(b.z - a.z) / l) * WEIT, nz = ((b.x - a.x) / l) * WEIT;
    for (const s of [1, -1]) viereck([[a.x + s * nx, -TIEFE - 0.02, a.z + s * nz], [b.x + s * nx, -TIEFE - 0.02, b.z + s * nz], [b.x + s * nx, SCHNITTHOEHE, b.z + s * nz], [a.x + s * nx, SCHNITTHOEHE, a.z + s * nz]], 2);
  }
  // Um jedes Ende und jede Biegung ein runder Kessel, und die Nische; was davon in einem Tunnel stünde, lässt der Stoff weg.
  for (const p of [...alle.map((e) => ({ ...e, r: WEIT })), ...(nr === NISCHE.netz ? [NISCHE] : [])]) for (let i = 0; i < 20; i++) {
    const [u, v] = [i, i + 1].map((w) => [p.x + Math.cos((w / 20) * 2 * Math.PI) * p.r, p.z + Math.sin((w / 20) * 2 * Math.PI) * p.r] as const);
    viereck([[u![0], -TIEFE - 0.02, u![1]], [v![0], -TIEFE - 0.02, v![1]], [v![0], SCHNITTHOEHE, v![1]], [u![0], SCHNITTHOEHE, u![1]]], 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setAttribute('aArt', new Float32BufferAttribute(art, 1));
  g.setIndex(index);
  return g;
}

const G = (n: number): string => n.toFixed(3);
const ERDE = /* glsl */ `
uniform vec4 uStrecken[${STRECKEN}]; uniform vec4 uLoch[${LOCHZAHL}]; uniform vec2 uFigur; uniform vec3 uFarbe; uniform vec4 uWelle; uniform float uZeit; uniform float uGang; uniform vec3 uNische;
varying vec3 vOrt; varying float vArt;
float wuerfel(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float korn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1.0, 0.0)), f.x), mix(wuerfel(i + vec2(0.0, 1.0)), wuerfel(i + 1.0), f.x), f.y); }
// Wie weit neben der Mitte des nächsten Gangs, wie weit an ihm entlang und auf welcher Seite.
vec3 lauf(vec2 p) {
  vec3 b = vec3(1e3, 0.0, 0.0);
  for (int i = 0; i < ${STRECKEN}; i++) {
    vec2 a = uStrecken[i].xy, r = uStrecken[i].zw - a, q = p - a;
    float l = max(length(r), 1e-3), t = dot(q, r) / l, d = length(q - r * clamp(t / l, 0.0, 1.0));
    if (d < b.x) b = vec3(d, t + float(i) * 7.3, dot(q, vec2(-r.y, r.x)) / l);
  }
  return b;
}
// Abstand zur nächsten von vielen Linien, je w Meter eine.
float raster(float x, float w) { return abs(fract(x / w + 0.5) - 0.5) * w; }
float strich(float ab, float dick, float px) { return 1.0 - smoothstep(dick, dick + px, ab); }
vec3 ziegel(float l, float y, float lang, float hoch, float px) {
  float reihe = floor(y / hoch), x = l + mod(reihe, 2.0) * lang * 0.5, ton = wuerfel(vec2(floor(x / lang), reihe));
  vec3 f = mix(vec3(0.33, 0.13, 0.09), vec3(0.52, 0.24, 0.17), ton);
  return mix(f, vec3(0.13, 0.1, 0.09), max(strich(raster(x, lang), 0.014, px), strich(raster(y, hoch), 0.014, px)));
}
void main() {
  vec2 p = vOrt.xz;
  vec3 g = lauf(p), farbe;
  // Die Nische gehört zum Gang dazu; ihr Rand ist so weit weg wie seiner.
  float d = min(g.x, length(p - uNische.xy) - uNische.z + ${G(WEIT)}), l = g.y, s = g.z, k = fwidth(d) + 1e-4, px = min(length(fwidth(vOrt)), 0.05) + 1e-4, hell = 0.0;
  bool schacht = uGang < 0.5, stollen = uGang > 0.5 && uGang < 1.5, kanal = uGang > 2.5;
  if (vArt < 0.5) {
    if (d < ${G(WEIT)}) discard;
    float n = korn(p * 0.7) * 0.6 + korn(p * 2.3) * 0.4, rand = d - ${G(WEIT)};
    if (schacht) {
      // Zwischen den Decken: Dämmwolle, darin die Balken, auf denen der Boden liegt. Um den Schacht ein blanker Falz.
      farbe = mix(vec3(0.05, 0.062, 0.075), vec3(0.07, 0.088, 0.105), step(0.5, fract(n * 3.0 + p.x * 0.35)));
      float balken = raster(p.x + 1.1, 4.4);
      farbe = mix(farbe, vec3(0.13, 0.085, 0.055) * (0.8 + 0.3 * step(0.5, fract(p.y * 0.23 + korn(vec2(p.x * 7.0, p.y * 0.5))))), strich(balken, 0.3, px));
      farbe = mix(farbe, vec3(0.015), strich(abs(balken - 0.32), 0.03, px));
      farbe = mix(vec3(0.62, 0.7, 0.74), farbe, smoothstep(0.12, 0.12 + px, rand));
      farbe = mix(vec3(0.28, 0.34, 0.38), farbe, smoothstep(0.03, 0.03 + px, rand));
      farbe = mix(farbe, vec3(0.02), strich(abs(rand - 0.14), 0.02, px));
    } else {
      // Aufgeschnittene Erde: Schichten, Steine, und am Rand des Grabens eine helle Kante; im Stollen aus Bohlen, im Kanal aus Ziegeln.
      farbe = mix(vec3(0.075, 0.045, 0.036), vec3(0.115, 0.07, 0.052), step(0.5, n));
      vec2 zelle = floor(p / 1.9), im = fract(p / 1.9) - 0.5 - (vec2(wuerfel(zelle), wuerfel(zelle + 9.0)) - 0.5) * 0.6;
      float stein = length(im) - 0.05 - 0.09 * wuerfel(zelle + 3.0);
      if (wuerfel(zelle + 5.0) > 0.55 && rand > 0.5) farbe = mix(farbe, stein < -0.02 ? vec3(0.24, 0.2, 0.17) : vec3(0.02), 1.0 - smoothstep(0.0, 0.012, stein));
      float breit = kanal ? 0.34 : stollen ? 0.14 : 0.22;
      vec3 kante = kanal ? ziegel(l, rand - 0.02, 0.21, 0.16, px) * 1.25 : stollen ? vec3(0.5, 0.33, 0.18) * (0.85 + 0.3 * wuerfel(vec2(floor(l / 1.7), 2.0))) : vec3(0.33, 0.2, 0.13) * (0.85 + 0.3 * korn(p * 5.0));
      farbe = mix(kante, farbe, smoothstep(breit, breit + 0.03, rand + (kanal || stollen ? 0.0 : (korn(p * 3.0) - 0.5) * 0.14)));
      if (stollen) farbe = mix(farbe, vec3(0.03), strich(raster(l, 1.7), 0.02, px) * step(rand, breit));
      farbe = mix(vec3(0.02, 0.015, 0.02), farbe, smoothstep(0.03, 0.03 + k, rand));
    }
    hell = 0.55;
  } else if (vArt < 1.5) {
    if (d > ${G(WEIT + 0.06)}) discard;
    if (schacht) {
      // Blech: matt gebürstet, alle zweieinhalb Meter ein Falz mit Nieten, längs ein Streifen Glanz.
      float naht = raster(l, 2.4);
      farbe = vec3(0.34, 0.4, 0.44) + (korn(vec2(l * 0.7, s * 22.0)) - 0.5) * 0.05 + 0.13 * strich(abs(s + 0.28), 0.05, 0.2);
      farbe = mix(farbe, vec3(0.47, 0.54, 0.58), strich(naht, 0.13, px));
      farbe = mix(farbe, vec3(0.05, 0.06, 0.07), max(strich(naht, 0.012, px), strich(abs(naht - 0.14), 0.012, px)));
      farbe = mix(farbe, vec3(0.1, 0.12, 0.13), strich(length(vec2(naht - 0.075, raster(s, 0.24))), 0.022, px));
    } else if (kanal) {
      // Links und rechts ein gemauerter Steg, in der Mitte läuft das Wasser.
      float ab = abs(s + 0.05 * sin(l * 0.9));
      farbe = ziegel(l, s + 5.0, 0.46, 0.2, px) * 0.95;
      vec3 wasser = mix(vec3(0.035, 0.16, 0.18), vec3(0.06, 0.27, 0.28), korn(vec2(l * 0.8 - uZeit * 0.9, s * 4.0)));
      wasser = mix(wasser, vec3(0.36, 0.62, 0.6), smoothstep(0.76, 0.8, korn(vec2(l * 1.7 - uZeit * 1.5, s * 9.0))));
      if (g.x < 0.36) farbe = mix(mix(wasser, vec3(0.44, 0.66, 0.62), strich(abs(ab - 0.25), 0.016, px) * step(0.4, korn(vec2(l * 2.0 - uZeit, 3.0)))), mix(vec3(0.02), vec3(0.5, 0.42, 0.36), step(0.3, ab)), smoothstep(0.27, 0.27 + px, ab));
    } else {
      // Der Boden, in der Mitte hell getreten.
      farbe = mix(vec3(0.42, 0.27, 0.17), vec3(0.27, 0.165, 0.105), smoothstep(0.25, 0.6, d + (korn(p * 3.0) - 0.5) * 0.3));
      if (korn(p * 6.5) > 0.83) farbe *= 0.72;
      if (stollen && d < 0.62) {
        // Schwellen und zwei Schienen, wie in einem Bergwerk.
        float quer = raster(l, 0.8), schiene = abs(abs(s) - 0.33);
        farbe = mix(farbe, vec3(0.02), strich(quer, 0.13, px) * strich(abs(s), 0.52, px));
        farbe = mix(farbe, vec3(0.47, 0.31, 0.18) * (0.8 + 0.35 * wuerfel(vec2(floor(l / 0.8 + 0.5), 1.0))), strich(quer, 0.105, px) * strich(abs(s), 0.495, px));
        farbe = mix(farbe, vec3(0.03), strich(schiene, 0.045, px));
        farbe = mix(farbe, vec3(0.6, 0.62, 0.64), strich(schiene, 0.024, px));
      }
    }
    farbe *= 1.0 - 0.45 * smoothstep(0.7, ${G(WEIT)}, d);
    hell = 0.62;
  } else {
    if (d < ${G(WEIT - 0.03)}) discard;
    // Die Wand, und obenan ein Streifen in der Farbe des Netzes.
    float y = vOrt.y + ${G(TIEFE)}, h = ${G(SCHNITTHOEHE + TIEFE)}, an = p.x * 0.9 + p.y * 1.1;
    if (schacht) {
      float naht = raster(l, 2.4);
      farbe = vec3(0.4, 0.47, 0.51) + (korn(vec2(l * 0.8, y * 18.0)) - 0.5) * 0.05;
      farbe = mix(farbe, vec3(0.52, 0.6, 0.64), strich(naht, 0.13, px));
      farbe = mix(farbe, vec3(0.05, 0.06, 0.07), max(strich(naht, 0.012, px), strich(abs(naht - 0.14), 0.012, px)));
      farbe = mix(farbe, vec3(0.1, 0.12, 0.13), strich(length(vec2(naht - 0.075, raster(y, 0.22))), 0.022, px));
    } else if (stollen) {
      float brett = floor(an / 0.3);
      farbe = vec3(0.36, 0.235, 0.135) * (0.72 + 0.5 * wuerfel(vec2(brett, 4.0))) * (0.9 + 0.2 * step(0.5, fract(an * 9.0 + korn(vec2(an * 6.0, y * 2.0)))));
      farbe = mix(farbe, vec3(0.03, 0.02, 0.015), strich(raster(an, 0.3), 0.012, px));
      farbe = mix(farbe, vec3(0.06), strich(length(vec2(raster(an + 0.15, 0.3), raster(y - 0.14, 0.62))), 0.018, px));
    } else if (kanal) {
      farbe = ziegel(an, y, 0.46, 0.19, px);
      farbe = mix(farbe, vec3(0.14, 0.24, 0.1), smoothstep(0.5, 0.62, korn(vec2(an * 1.6, y * 3.0)) + 0.35 - y * 0.8));
    } else {
      farbe = mix(vec3(0.2, 0.12, 0.08), vec3(0.27, 0.165, 0.11), step(0.5, fract(y * 2.4 + korn(vec2(an, y * 2.0)) * 0.5)));
      // Wurzeln hängen von oben herein.
      float w = floor(an / 0.7), mitte = (w + 0.5 + (wuerfel(vec2(w, 6.0)) - 0.5) * 0.5) * 0.7 + 0.05 * sin(y * 9.0 + w), tief = 0.25 + 0.7 * wuerfel(vec2(w, 7.0));
      float dick = 0.035 * clamp((y - h + tief) / tief, 0.0, 1.0);
      if (y > h - tief) { farbe = mix(farbe, vec3(0.03), strich(abs(an - mitte), dick + 0.016, px)); farbe = mix(farbe, vec3(0.5, 0.36, 0.24), strich(abs(an - mitte), dick, px)); }
    }
    if (!(uGang > 1.5 && uGang < 2.5)) {
      if (y > h - 0.16) farbe = uFarbe;
      farbe = mix(farbe, vec3(0.02, 0.015, 0.02), strich(abs(y - h + 0.16), 0.014, px));
    }
    hell = 0.5 + 0.3 * y / h;
  }
  // Man trägt selbst etwas Licht mit sich, und aus jedem Loch fällt welches.
  hell += 0.62 * (1.0 - smoothstep(1.0, 7.5, length(p - uFigur)));
  vec3 licht = vec3(hell);
  for (int i = 0; i < ${LOCHZAHL}; i++) { if (uLoch[i].w < 0.5) continue; float a = 1.0 - smoothstep(0.4, 3.6, length(p - uLoch[i].xy)); licht += a * a * mix(vec3(0.95, 0.8, 0.5), vec3(1.5, 0.12, 0.06), uLoch[i].z); }
  farbe *= licht;
  // Horcht das Alien, läuft das Beben als Ring durch die Erde.
  if (uWelle.w > 0.0) {
    float f = uWelle.z - length(p - uWelle.xy) + (korn(p * 2.0) - 0.5) * 0.7;
    float ring = step(0.0, f) * step(f, 0.9) + 0.6 * step(1.7, f) * step(f, 2.2) + 0.35 * step(3.0, f) * step(f, 3.3);
    farbe = mix(farbe, vec3(0.78, 0.42, 0.06), ring * uWelle.w);
  }
  gl_FragColor = vec4(farbe, 1.0);
  #include <colorspace_fragment>
}`;

export function baueTunnel({ guete }: Bauart): Tunnelmodell {
  const gruppe = new Group(), fein = guete === 'hoch', z = wuerfel(23), satz = new Stoffsatz(guete);
  gruppe.name = 'tunnel';
  gruppe.visible = false;
  const u = {
    uStrecken: { value: Array.from({ length: STRECKEN }, () => new Vector4()) }, uLoch: { value: Array.from({ length: LOCHZAHL }, () => new Vector4()) },
    uFigur: { value: new Vector2() }, uFarbe: { value: new Color() }, uWelle: { value: new Vector4() }, uZeit: { value: 0 }, uGang: { value: 0 }, uNische: { value: new Vector3() },
  };
  const erde = new ShaderMaterial({ side: DoubleSide, uniforms: u, vertexShader: 'attribute float aArt; varying vec3 vOrt; varying float vArt;\nvoid main() { vOrt = position; vArt = aArt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: ERDE });
  const schein = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: AdditiveBlending, uniforms: { uRot: { value: 0 }, uZeit: u.uZeit },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vB;\nvoid main() { vUv = uv; vN = normalMatrix * normal; vec4 o = modelViewMatrix * vec4(position, 1.0); vB = -o.xyz; gl_Position = projectionMatrix * o; }',
    fragmentShader: /* glsl */ `
      uniform float uRot; uniform float uZeit; varying vec2 vUv; varying vec3 vN; varying vec3 vB;
      void main() {
        // Zum Rand hin wird der Strahl dünn, sonst sähe er aus wie ein Rohr.
        float dicht = pow(abs(dot(normalize(vN), normalize(vB))), 1.6) * (0.16 + 0.2 * vUv.y) * (1.0 + uRot * 0.6 * sin(uZeit * 9.0));
        gl_FragColor = vec4(mix(vec3(1.0, 0.82, 0.5), vec3(1.0, 0.1, 0.05), uRot), dicht);
        #include <colorspace_fragment>
      }`,
  });
  const kegel = new CylinderGeometry(0.62, 0.95, TIEFE + 1.4, fein ? 24 : 14, 1, true);

  let grabstelle: Grabstelle | null = null;
  const netze = TUNNELNETZE.map((n, nr) => {
    const teil = new Group(), geometrie = form(nr), alle = netzpunkte(n), k = new Bastler(), b = k.gelenk('fest');
    const netz = new Mesh(geometrie, erde);
    netz.frustumCulled = false;
    teil.add(netz);
    const strahlen = n.loecher.map((l) => {
      const m = new Mesh(kegel, schein.clone());
      m.material.uniforms.uZeit = u.uZeit;
      m.position.set(l.x, (1.4 - TIEFE) / 2, l.z);
      m.renderOrder = 4;
      teil.add(m);
      return m;
    });
    const luefter = schmuecke(k, b, nr, alle, WEIT, SCHNITTHOEHE, fein, z);
    if (n.sackgasse) grabstelle = baueGrabung(k, b, WEIT, SCHNITTHOEHE, wuerfel(59));
    const bau = k.fertig(teil, guete, 0, satz);
    teil.visible = false;
    gruppe.add(teil);
    return { n, teil, geometrie, strahlen, bau, luefter };
  });
  let da = -1;
  return {
    gruppe,
    stelle(b) {
      gruppe.visible = b !== null;
      if (!b) return;
      const { n, strahlen } = netze[b.netz]!, alle = netzpunkte(n);
      if (da !== b.netz) {
        netze.forEach((e, i) => { e.teil.visible = i === b.netz; });
        da = b.netz;
        u.uStrecken.value.forEach((w, i) => { const [p, q] = (n.strecken[i] ?? n.strecken[0]!).map((e) => alle[e]!) as [Punkt, Punkt]; w.set(p.x, p.z, q.x, q.z); });
        u.uFarbe.value.set(NETZFARBEN[b.netz]!);
        u.uGang.value = ART[GANGARTEN[b.netz]!];
        if (b.netz === NISCHE.netz) u.uNische.value.set(NISCHE.x, NISCHE.z, NISCHE.r); else u.uNische.value.set(0, 0, -1e3);
      }
      u.uLoch.value.forEach((w, i) => {
        const l = n.loecher[i], zu = b.zu?.has(ERSTES[b.netz]! + i) === true, rot = l && b.hand && Math.hypot(b.hand.x - l.x, b.hand.z - l.z) < LAUERT ? 1 : 0;
        w.set(l?.x ?? 0, l?.z ?? 0, l ? w.z + (rot - w.z) * 0.15 : 0, l && !zu ? 1 : 0);
        if (l) { strahlen[i]!.material.uniforms.uRot!.value = w.z; strahlen[i]!.visible = !zu; }
      });
      if (n.sackgasse) grabstelle?.stelle(b.grabung, b.zeit);
      u.uFigur.value.set(b.figur.x, b.figur.z);
      if (b.welle) u.uWelle.value.set(b.welle.x, b.welle.z, b.welle.weite, 1 - 0.4 * Math.min(1, b.welle.weite / HORCHEN.weite)); else u.uWelle.value.w = 0;
    },
    aktualisieren(dt) { u.uZeit.value += dt; satz.uniformen.uZeit.value += dt; netze[da]?.luefter.forEach((l) => l(u.uZeit.value)); },
    entsorgen() {
      for (const e of netze) { e.geometrie.dispose(); e.bau.entsorgen(); for (const s of e.strahlen) s.material.dispose(); }
      kegel.dispose(); erde.dispose(); schein.dispose(); satz.entsorgen();
    },
  };
}
