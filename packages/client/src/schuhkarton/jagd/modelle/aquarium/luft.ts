/**
 * Alles Durchsichtige am Aquarium in einem Netz, also einem Aufruf: die beiden Scheiben, die zwei Wasserhäute, der Wasserspiegel von unten, Lichtstrahlen, Blasen und was sonst im Wasser treibt.
 * Jede Ecke sagt, was sie ist (`aArt`); bewegt wird allein im Programm der Grafikkarte.
 *
 * Gezeichnet wird in der Reihenfolge, in der es gebaut ist: erst was im Wasser ist, dann Scheiben und Häute. Steht die Kamera im Becken, färben die Scheiben den Raum dahinter genau so, wie das
 * Wasser bis zu ihnen es täte.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector4 } from 'three';

import { BECKEN, DECKEL, WASSERHAUT } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { kieshoehe, WASSER } from './mass';
import { WASSER_GLSL, type Wasseruniformen } from './stoff';

const ART = { scheibe: 0, haut: 1, spiegel: 2, strahl: 3, blase: 4, schwebt: 5, schub: 6, tropfen: 7, rand: 8 } as const;
/** So viele Ringe laufen höchstens zugleich über die Wasserhäute, und so viele Schübe Blasen gibt es (beim Hineingehen, aus der Truhe, unter der Hand). */
export const RINGE = 6, SCHUEBE = 8;
/** So viele Platscher sind zugleich zu sehen. */
const PLATSCHER = 2;
/** Der Umriss vom Deckel fürs Alien liegt knapp darüber: In derselben Höhe stritte er mit dem Blech. */
const RANDHOCH = DECKEL.hoehe + 0.04;
const HAUT_Z = BECKEN.z0 + BECKEN.glas / 2;

const VERTEX = /* glsl */ `
  attribute float aArt; attribute vec2 aFeld; attribute vec2 aMass; attribute vec3 aZiel; attribute vec3 aTon;
  uniform vec4 uRing[${RINGE}]; uniform vec4 uBeule[2]; uniform vec4 uSchub[${SCHUEBE}]; uniform vec4 uPlatsch[${PLATSCHER}];
  varying float vArt, vHell; varying vec2 vFeld, vMass; varying vec3 vOrt, vTon;
  ${WASSER_GLSL}
  void main() {
    vArt = aArt; vFeld = aFeld; vMass = aMass; vTon = aTon; vHell = 1.0;
    vec3 o = position; vec2 heraus = vec2(0.0);
    if (aArt > 0.5 && aArt < 1.5) {
      // Die Haut wölbt sich von selbst ein wenig und dorthin, wo jemand hindurchwill.
      vec2 rand = smoothstep(vec2(0.0), vec2(0.35), min(aFeld, aMass - aFeld)); float fest = rand.x * smoothstep(0.0, 0.3, aMass.y - aFeld.y);
      float z = 0.05 * sin(uUhr * 1.3 + o.x * 2.0) * sin(uUhr * 0.9 + o.y * 2.6);
      for (int i = 0; i < 2; i++) { vec4 b = uBeule[i]; vec2 d = o.xy - b.xy; z += b.z * exp(-dot(d, d) * 2.6); }
      for (int i = 0; i < ${RINGE}; i++) { vec4 r = uRing[i]; float alt = uUhr - r.z, d = distance(o.xy, r.xy); if (alt < 1.6 && alt > 0.0) z += 0.13 * r.w * sin(d * 11.0 - alt * 15.0) * exp(-alt * 2.4) * smoothstep(alt * 2.6 + 0.3, alt * 2.0, d); }
      o.z += z * fest; vHell = z;
    } else if (aArt > 3.5 && aArt < 4.5) {
      // aZiel: wie hoch sie steigt, wann sie dran ist, wie schnell.
      float p = fract(uUhr * aZiel.z + aZiel.y), r = aMass.x * (0.7 + 0.6 * p);
      o.y += p * aZiel.x; o.x += 0.11 * sin(p * 17.0 + aZiel.y * 40.0) * (0.3 + p); o.z += 0.08 * cos(p * 13.0 + aZiel.y * 23.0);
      heraus = aFeld * r * vec2(1.0 + 0.12 * sin(uUhr * 7.0 + aZiel.y * 50.0), 1.0) * smoothstep(0.0, 0.04, p) * smoothstep(1.0, 0.985, p);
    } else if (aArt > 4.5 && aArt < 5.5) {
      float s = aMass.y; o += aZiel * vec3(sin(uUhr * 0.17 + s), sin(uUhr * 0.23 + s * 2.3), cos(uUhr * 0.19 + s * 1.7)); vHell = 0.5 + 0.5 * sin(uUhr * 0.8 + s * 5.0); heraus = aFeld * aMass.x;
    } else if (aArt > 6.5 && aArt < 7.5) {
      // Ein Tropfen vom Platscher: aZiel.x sagt, von welchem; die inneren fliegen hoch, die äußeren weit.
      vec4 q = uPlatsch[int(aZiel.x + 0.5)]; float alt = uUhr - q.w, a = aZiel.z * 2.4, aussen = aZiel.y; vec3 v = vec3(sin(a) * (0.5 + 1.1 * aussen), 4.3 - 2.0 * aussen, cos(a) * (0.5 + 1.1 * aussen));
      o = q.xyz + v * alt - vec3(0.0, 6.0 * alt * alt, 0.0); heraus = aFeld * aMass.x * vec2(0.8, 1.25) * step(0.0, alt) * step(alt, 1.2) * step(q.y - 0.05, o.y);
    } else if (aArt > 5.5 && aArt < 6.5) {
      // Ein Schub: aZiel.x sagt, welcher; er stiebt auseinander und steigt dann.
      vec4 q = uSchub[int(aZiel.x + 0.5)]; float alt = uUhr - q.w, p = alt / (1.3 + aZiel.y), s = aZiel.z; vec3 weg = vec3(sin(s * 7.1), cos(s * 3.7) * 0.5, cos(s * 5.3));
      o = q.xyz + weg * (1.0 - exp(-alt * 5.0)) * (0.25 + 0.3 * aZiel.y) + vec3(0.06 * sin(alt * 6.0 + s), alt * (0.55 + 0.6 * aZiel.y) + alt * alt * 0.35, 0.05 * cos(alt * 5.0 + s));
      heraus = aFeld * aMass.x * step(0.0, alt) * step(p, 1.0) * (1.0 - p * p) * step(o.y, WBIS.y - 0.05);
    }
    vOrt = o;
    vec4 ort = viewMatrix * vec4(o, 1.0); ort.xy += heraus;
    gl_Position = projectionMatrix * ort;
  }`;
const FRAGMENT = /* glsl */ `
  uniform float uFein; uniform vec4 uRing[${RINGE}]; uniform vec4 uPlatsch[${PLATSCHER}];
  varying float vArt, vHell; varying vec2 vFeld, vMass; varying vec3 vOrt, vTon;
  ${WASSER_GLSL}
  // Alles hier rechnet in Bildschirmwerten wie die Grafikkarte beim Mischen; nur der Wasserton kommt aus dem anderen Raum.
  vec3 schirm(vec3 c) { return pow(c, vec3(1.0 / 2.2)); }
  void main() {
    vec4 c; bool drin = cameraPosition.x > WVON.x && cameraPosition.z > WVON.z && cameraPosition.x < WBIS.x && cameraPosition.z < WBIS.z && cameraPosition.y < WBIS.y;
    vec3 blick = normalize(cameraPosition - vOrt);
    if (vArt < 0.5) {
      float flach = 1.0 - abs(vMass.x > 7.0 ? blick.z : blick.x), schraeg = (vFeld.x * 0.8 + vFeld.y * 0.6);
      float streif = smoothstep(0.02, 0.0, abs(fract(schraeg / 7.3) - 0.3) - 0.035) + smoothstep(0.012, 0.0, abs(fract(schraeg / 7.3) - 0.37) - 0.01);
      if (drin) { float t = wassertrueb(vOrt); c = vec4(schirm(wasserton(vOrt)), 0.14 + 0.86 * t); c = mix(c, vec4(0.85, 1.0, 1.0, max(c.a, 0.32)), streif * 0.3); }
      else {
        c = vec4(0.42, 0.86, 0.93, 0.07 + 0.3 * flach * flach * flach);
        c = mix(c, vec4(1.0, 1.0, 1.0, 0.2), streif);
        if (uFein > 0.5) c = mix(c, vec4(0.88, 1.0, 0.98, 0.26), 0.4 * lichtnetz(vFeld * 0.75, 0.05) * smoothstep(2.0, 10.0, vOrt.y));
      }
      float auf = WBIS.y - vOrt.y; if (auf < 0.0) c = vec4(0.8, 0.95, 1.0, 0.05); else if (auf < 0.07) c = vec4(0.93, 1.0, 1.0, 0.85); else if (auf < 0.1) c = vec4(0.1, 0.3, 0.45, 0.5);
      // Für das Alien sind die Wände unten: Glanz ohne Scheibe hinge in der Luft.
      c.a *= 1.0 - 0.9 * uTief;
    } else if (vArt < 1.5) {
      // Schimmert wie eine Seifenblase, am Rand hell, mit Glanz auf jeder Welle.
      vec2 rand = min(vFeld, vMass - vFeld); float ecke = vFeld.y - (vMass.y - 0.55), x = (vFeld.x / vMass.x - 0.5) * 2.0;
      if (ecke > 0.0 && ecke / 0.6 > sqrt(max(0.0, 1.0 - x * x))) discard;
      float s = wrausch(vOrt.xy * 1.7 + vec2(uUhr * 0.25, -uUhr * 0.18)) + vHell * 2.0, band = fract(s * 2.2 + uUhr * 0.05);
      vec3 farbe = 0.62 + 0.38 * cos(6.283 * (band + vec3(0.0, 0.33, 0.62)));
      float welle = smoothstep(0.02, 0.09, abs(vHell)), saum = smoothstep(0.32, 0.0, min(rand.x, ecke > 0.0 ? 0.6 * (sqrt(max(0.0, 1.0 - x * x)) - ecke / 0.6) : 1.0));
      float fliesst = smoothstep(0.62, 0.7, wrausch(vec2(vOrt.x * 7.0, vOrt.y * 1.1 + uUhr * 1.6)));
      c = vec4(mix(vec3(0.5, 0.95, 1.0), farbe, 0.55), 0.3 + 0.24 * saum + 0.14 * welle); c = mix(c, vec4(1.0, 1.0, 1.0, 0.72), max(fliesst * 0.45, lichtnetz(vOrt.xy * 1.9, 0.07) * 0.6));
      for (int i = 0; i < ${RINGE}; i++) { float alt = uUhr - uRing[i].z, d = distance(vOrt.xy, uRing[i].xy); if (alt > 0.0 && alt < 1.5) { float k = smoothstep(0.1, 0.03, abs(d - alt * 1.25)) + 0.6 * smoothstep(0.07, 0.02, abs(d - alt * 0.8)); c = mix(c, vec4(1.0, 1.0, 1.0, 0.95), min(1.0, k) * uRing[i].w * (1.0 - alt / 1.5)); } }
      if (drin) { float t = wassertrueb(vOrt); c = mix(c, vec4(schirm(wasserton(vOrt)), max(c.a, t)), t * 0.7); }
    } else if (vArt < 2.5) {
      // Der Spiegel von unten: silbern und hell, steil darüber ein Fenster in den Raum, flach davon weg nur Glanz.
      float n = lichtnetz(vOrt.xz * 0.95, 0.1), g = wrausch(vOrt.xz * vec2(1.3, 3.1) + uUhr * 0.4), steil = smoothstep(0.55, 0.85, abs(blick.y));
      c = vec4(mix(vec3(0.33, 0.78, 0.84), vec3(0.95, 1.0, 1.0), max(n * 0.9, smoothstep(0.62, 0.7, g) * 0.7)), mix(0.92, 0.6, steil));
      bool drueber = cameraPosition.y > WBIS.y;
      if (drin) { float t = wassertrueb(vOrt) * 0.75; c.rgb = mix(c.rgb, schirm(wasserton(vOrt)) * 1.15, t); }
      else if (drueber) {
        // Von oben: ein klares Becken mit Wellen. Steil schaut man hinein, flach spiegelt sich die Lampe; auf den Kämmen blitzt es.
        vec2 p = vOrt.xz; float w1 = wrausch(p * 1.1 + vec2(uUhr * 0.5, uUhr * 0.2)), w2b = wrausch(p * 2.3 - vec2(uUhr * 0.35, -uUhr * 0.45)), welle = w1 * 0.65 + w2b * 0.35, flach = 1.0 - abs(blick.y);
        c = vec4(mix(vec3(0.13, 0.6, 0.7), vec3(0.5, 0.92, 0.94), smoothstep(0.35, 0.68, welle)), 0.3 + 0.45 * flach * flach);
        c = mix(c, vec4(0.96, 1.0, 1.0, 0.85), max(lichtnetz(p * 1.2, 0.05) * 0.5, smoothstep(0.7, 0.74, welle)));
        float rohr = smoothstep(0.16, 0.04, abs(vOrt.z - 62.9 + (welle - 0.5) * 1.1)); c = mix(c, vec4(1.0, 1.0, 0.97, 0.9), rohr * 0.55);
      } else c.a *= 0.25;
      // Wo jemand hineinsprang, laufen Ringe nach außen, und in der Mitte schäumt es.
      for (int i = 0; i < ${PLATSCHER}; i++) { float alt = uUhr - uPlatsch[i].w; if (alt < 0.0 || alt > 2.4) continue; float d = distance(vOrt.xz, uPlatsch[i].xz), weg = 1.0 - alt / 2.4, ring = smoothstep(0.16, 0.04, abs(d - alt * 1.9)) + 0.7 * smoothstep(0.12, 0.03, abs(d - alt * 1.25)), schaum = smoothstep(0.75 + alt * 0.5, 0.1, d) * step(0.42, wrausch(vOrt.xz * 6.0 + alt * 2.0)); c = mix(c, vec4(1.0, 1.0, 1.0, 0.95), min(1.0, ring + schaum) * weg); }
      c.a *= 1.0 - smoothstep(0.0, 0.25, uTief);
    } else if (vArt < 3.5) {
      float x = vFeld.x, y = vFeld.y, s = 0.5 + 0.5 * sin(uUhr * 0.33 + vMass.y * 3.0) * sin(uUhr * 0.21 + vMass.y * 7.0), nah = smoothstep(0.6, 2.6, distance(cameraPosition, vOrt));
      c = vec4(vTon, 0.2 * s * nah * pow(1.0 - y, 0.8) * (1.0 - x * x) * (0.7 + 0.3 * sin(x * 7.0 + uUhr * 0.5 + vMass.y)) * (1.0 - uTief));
    } else if (vArt > 7.5) {
      // Nur für das Alien: der Umriss vom Deckel, sonst stünde dort jemand in der Luft.
      c = vec4(0.79, 0.86, 0.93, 0.75 * smoothstep(0.5, 1.0, uTief));
    } else if (vArt < 4.5 || vArt > 5.5) {
      float r = length(vFeld); if (r > 1.0) discard;
      c = r > 0.8 ? vec4(0.1, 0.36, 0.52, 0.7) : vec4(0.8, 0.98, 1.0, r > 0.58 ? 0.6 : 0.2);
      if (length(vFeld - vec2(-0.32, 0.34)) < 0.2) c = vec4(1.0);
      if (vArt > 6.5) c = mix(c, vec4(0.72, 0.95, 1.0, 0.95), step(r, 0.8) * 0.5);
      c.a *= 1.0 - wassertrueb(vOrt) * 0.8;
    } else { float r = length(vFeld); if (r > 1.0) discard; c = vec4(vTon, (1.0 - r) * (0.25 + 0.5 * vHell) * (1.0 - wassertrueb(vOrt))); }
    if (c.a < 0.004) discard;
    gl_FragColor = c;
  }`;

type Drei = readonly [number, number, number];
type Zwei = readonly [number, number];
/** Hier kommen immer Blasen herauf: aus dem Kies, aus dem Wrack, aus dem Filter und aus der Höhle. */
const QUELLEN: readonly (readonly [x: number, y: number, z: number, tempo: number])[] = [[54.9, 0.1, 59.4, 0.09], [57.3, 1.3, 62.3, 0.1], [62.7, 0.2, 61.2, 0.085], [61.6, 7.9, 63.3, 0.3], [52.3, 1.7, 62.0, 0.1], [53.4, 0.1, 62.9, 0.08]];

function form(fein: boolean): BufferGeometry {
  const ort: number[] = [], art: number[] = [], feld: number[] = [], mass: number[] = [], ziel: number[] = [], ton: number[] = [], index: number[] = [], f = new Color();
  const ecke = (p: Drei, a: number, u: Zwei, m: Zwei, z: Drei, farbe: string): number => { f.set(farbe).convertLinearToSRGB(); ort.push(...p); art.push(a); feld.push(...u); mass.push(...m); ziel.push(...z); ton.push(f.r, f.g, f.b); return ort.length / 3 - 1; };
  const viereck = (a: number, p: readonly [Drei, Drei, Drei, Drei], u: readonly [Zwei, Zwei, Zwei, Zwei], m: Zwei, farbe = '#ffffff', z: Drei = [0, 0, 0]): void => { const i = p.map((q, j) => ecke(q, a, u[j]!, m, z, farbe)); index.push(i[0]!, i[1]!, i[2]!, i[0]!, i[2]!, i[3]!); };
  const RUNDUM: readonly [Zwei, Zwei, Zwei, Zwei] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const punkt = (a: number, p: Drei, m: Zwei, z: Drei, farbe = '#ffffff'): void => viereck(a, [p, p, p, p], RUNDUM, m, farbe, z);
  const W = WASSER, z0 = HAUT_Z, x0 = BECKEN.x0 + BECKEN.glas / 2, u = WASSERHAUT.unten, o = WASSERHAUT.oben;

  viereck(ART.spiegel, [[W.x0, W.y1, W.z1 - 0.06], [W.x1 - 0.06, W.y1, W.z1 - 0.06], [W.x1 - 0.06, W.y1, W.z0], [W.x0, W.y1, W.z0]], RUNDUM, [1, 1]);
  for (const [x, z, b, s, t] of ([[49.3, 59.3, 0.9, 0.9, 0.3], [53.2, 61.9, 1.3, 1.4, 0.5], [56.2, 60.2, 0.8, 1.1, -0.3], [58.9, 62.4, 1.5, 1.6, 0.4], [61.7, 60.6, 0.9, 1.2, 0.2], [51.9, 59.1, 0.6, 1.0, 0.1], [60.4, 59.2, 0.7, 1.5, -0.2]] as const).slice(0, fein ? 7 : 4)) viereck(ART.strahl, [[x - b * 0.5, W.y1 - 0.02, z], [x + b * 0.5, W.y1 - 0.02, z], [x + b * 1.4 - s, 0.35, z + t], [x - b * 1.4 - s, 0.35, z + t]], [[-1, 0], [1, 0], [1, 1], [-1, 1]], [1, x], '#dffcff');
  for (const [i, [x, y, z, tempo]] of QUELLEN.entries()) for (let j = 0, n = fein ? 12 : 6; j < n; j++) punkt(ART.blase, [x + 0.07 * Math.sin(j * 2.1), y, z + 0.05 * Math.cos(j * 3.3)], [0.035 + 0.05 * ((j * 7 + i * 3) % 5) / 4, 0], [W.y1 - y - 0.05, j / n + i * 0.13 + 0.05 * Math.sin(j * 5), tempo]);
  for (let i = 0, n = fein ? 70 : 26; i < n; i++) { const x = W.x0 + 0.5 + ((i * 3.77) % 15.6), z = W.z0 + 0.5 + ((i * 1.93) % 5.1); punkt(ART.schwebt, [x, kieshoehe(x, z) + 0.6 + ((i * 2.31) % 9.6), z], [0.022 + 0.02 * ((i * 5) % 4) / 3, i * 1.7], [0.5, 0.4, 0.4], i % 3 ? '#d8fff2' : '#ffe9c8'); }
  for (let s = 0; s < SCHUEBE; s++) for (let j = 0, n = fein ? 12 : 7; j < n; j++) punkt(ART.schub, [W.x0, 1, W.z0], [0.03 + 0.055 * ((j * 3) % 5) / 4, 0], [s, (j * 0.37) % 1, j * 1.31 + s]);

  for (let s = 0; s < PLATSCHER; s++) for (let j = 0, n = fein ? 14 : 8; j < n; j++) punkt(ART.tropfen, [W.x0, 1, W.z0], [0.035 + 0.05 * ((j * 3) % 4) / 3, 0], [s, ((j * 5) % 9) / 9, j + s * 0.4]);
  const flach = (a: number, b: number, c: number, d: number): void => viereck(ART.rand, [[a, RANDHOCH, d], [b, RANDHOCH, d], [b, RANDHOCH, c], [a, RANDHOCH, c]], RUNDUM, [1, 1]), K = DECKEL.luke, e = 0.16;
  for (const [q, s] of [[BECKEN, 1], [K, -1]] as const) { flach(q.x0, q.x1, q.z0, q.z0 + e * s); flach(q.x0, q.x1, q.z1 - e * s, q.z1); flach(q.x0, q.x0 + e * s, q.z0, q.z1); flach(q.x1 - e * s, q.x1, q.z0, q.z1); }

  const scheibe = (a: Zwei, b: Zwei, y0: number, y1: number, ab: number): void => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); viereck(ART.scheibe, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [[ab, y0], [ab + l, y0], [ab + l, y1], [ab, y1]], [b[1] === a[1] ? 10 : 1, 1]); };
  // Die Nordscheibe in Feldern um die beiden Öffnungen herum; die Zählung läuft durch, sonst brächen die Glanzstreifen an jeder Kante ab.
  const nord = (a: number, b: number, y0: number, y1: number): void => scheibe([a, z0], [b, z0], y0, y1, a), D = DECKEL.hoehe - DECKEL.dicke;
  nord(x0, o.x0, 0.28, D); nord(o.x0, o.x1, 0.28, o.y0); nord(o.x0, o.x1, o.y1, D); nord(o.x1, u.x0, 0.28, D); nord(u.x0, u.x1, u.y1, D); nord(u.x1, BECKEN.x1, 0.28, D);
  scheibe([x0, BECKEN.z1], [x0, z0], 0.28, D, 3);
  for (const h of [u, o]) { const nx = fein ? 14 : 8, ny = fein ? 15 : 9, b = h.x1 - h.x0, t = h.y1 - h.y0, reihe: number[][] = []; for (let j = 0; j <= ny; j++) reihe.push(Array.from({ length: nx + 1 }, (_, i) => ecke([h.x0 + (b * i) / nx, h.y0 + (t * j) / ny, z0], ART.haut, [(b * i) / nx, (t * j) / ny], [b, t], [0, 0, 0], '#ffffff'))); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) index.push(reihe[j]![i]!, reihe[j]![i + 1]!, reihe[j + 1]![i + 1]!, reihe[j]![i]!, reihe[j + 1]![i + 1]!, reihe[j + 1]![i]!); }

  const g = new BufferGeometry();
  for (const [name, werte, je] of [['position', ort, 3], ['aArt', art, 1], ['aFeld', feld, 2], ['aMass', mass, 2], ['aZiel', ziel, 3], ['aTon', ton, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(werte), je));
  g.setIndex(index);
  return g;
}

export interface Aquariumluft {
  netz: Mesh;
  /** Ein Ring läuft von hier über die Wasserhaut. */
  ring(x: number, y: number, staerke: number): void;
  /** Ein Schub Blasen. */
  schub(ort: Punkt3): void;
  /** Jemand springt von oben hinein. */
  platsch(ort: Punkt3): void;
  /** So weit drückt jemand die untere (0) oder obere (1) Haut ein; `weit` in Metern, nach innen positiv. */
  beule(nr: 0 | 1, x: number, y: number, weit: number): void;
  neu(): void;
  entsorgen(): void;
}
export function baueAquariumluft(u: Wasseruniformen, fein: boolean): Aquariumluft {
  const ringe = Array.from({ length: RINGE }, () => new Vector4(0, 0, -99, 0)), beulen = [new Vector4(), new Vector4()], platscher = Array.from({ length: PLATSCHER }, () => new Vector4(0, 0, 0, -99)), schuebe = Array.from({ length: SCHUEBE }, () => new Vector4(0, 0, 0, -99));
  const stoff = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...u, uFein: { value: Number(fein) }, uRing: { value: ringe }, uBeule: { value: beulen }, uSchub: { value: schuebe }, uPlatsch: { value: platscher } } });
  // Der freie Blick lässt es stehen, wenn es zwischen Kamera und Figur liegt (freiblick.ts): Durch Wasser und Glas sieht man ja hindurch.
  stoff.name = 'aquariumwasser';
  const netz = new Mesh(form(fein), stoff);
  netz.name = 'aquariumluft'; netz.renderOrder = 1.6; netz.frustumCulled = false; netz.raycast = () => {};
  let r = 0, s = 0, t = 0;
  return {
    netz,
    ring(x, y, staerke) { ringe[r++ % RINGE]!.set(x, y, u.uUhr.value, staerke); },
    schub({ x, y, z }) { schuebe[s++ % SCHUEBE]!.set(x, y, z, u.uUhr.value); },
    platsch({ x, z }) { platscher[t++ % PLATSCHER]!.set(x, WASSER.y1, z, u.uUhr.value); },
    beule(nr, x, y, weit) { beulen[nr]!.set(x, y, weit, 0); },
    neu() { for (const v of ringe) v.z = -99; for (const v of platscher) v.w = -99; for (const v of schuebe) v.w = -99; },
    entsorgen() { netz.geometry.dispose(); stoff.dispose(); netz.removeFromParent(); },
  };
}
