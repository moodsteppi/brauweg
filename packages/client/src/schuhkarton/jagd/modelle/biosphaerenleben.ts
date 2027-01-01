/**
 * Was sich im großen Terrarium bewegt: Wasser und Wasserfall, der Tropfen in der Höhle, Nebel, Lichtstrahlen, Glühwürmchen, das beschlagene Glas, die Klappe darin und die Straße der Ameisen.
 *
 * Zwei Zeichenaufrufe für alles: Das Durchsichtige ist EIN Netz (`aArt` sagt, was ein Stück davon ist), die Ameisen sind Kopien von einer. Gerechnet wird in den Shadern; hier kommen nur Uhr, Klappe und
 * die Füße dazu, die gerade darin herumlaufen. Um sie zieht das Wasser Ringe, und die Ameisen machen einen Bogen. Von weitem fehlt aller Kleinkram, auf „niedrig“ auch Nebel, Strahlen und Tropfen am Glas.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, ShaderMaterial, SphereGeometry, Vector3, Vector4 } from 'three';

import * as KERN from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Guete } from '../../modelle/schnittstellen';
import { AMEISENGAENGE } from './biosphaere';
import { eigenmass, TROPFEN, TROPFSTELLE as TROPFSTELLE_IM_HAUS } from './terrariummass';

/** Gezeichnet wird im eigenen Maß; ins Zimmer rückt es die Gruppe. */
const { AMEISENSTRASSE, GLASHAUS, KLAPPE, SCHLUPFLOCH, TUEMPEL } = eigenmass({ ...KERN }), TROPFSTELLE = eigenmass(TROPFSTELLE_IM_HAUS), { VERSATZ } = KERN;
const G = GLASHAUS;
/** So viele Füße zugleich ziehen Ringe. */
const FUESSE = 4;
/** So nah (m) muss die Kamera sein, damit sich der Kleinkram lohnt. */
const NAH = 19;
/** Der Wasserspiegel, und wo der Fall hineinplatscht. */
const SPIEGEL = 0.17, FUSS_VOM_FALL: Punkt = { x: 14.55, z: 13.62 };
/** Um diese Kante schwingt die Klappe auf, im Haus gemessen. */
export const SCHARNIER = { x: KERN.GLASHAUS.x1 - G.wand / 2, y: KERN.VERSATZ.y + KLAPPE.hoch, z: (KERN.KLAPPE.z0 + KERN.KLAPPE.z1) / 2 } as const;

const ART = { wasser: 0, fall: 1, pfuetze: 2, nebel: 3, strahl: 4, scheibe: 5, deckel: 6, klappe: 7, wurm: 8, tropfen: 9, gang: 10 } as const;

const VERTEX = /* glsl */ `
  attribute float aArt; attribute vec2 aFeld; attribute vec2 aMass; attribute vec3 aZiel;
  uniform float uZeit; uniform float uKlappe; uniform float uNah;
  varying float vArt; varying vec2 vFeld; varying vec2 vMass; varying vec3 vNormale; varying vec3 vBlick; varying vec3 vWelt; varying float vHell;
  void main() {
    vArt = aArt; vFeld = aFeld; vMass = aMass; vHell = 1.0;
    vec3 o = position, n = normal;
    vec2 heraus = vec2(0.0);
    if (aArt == 7.0) {
      float s = sin(uKlappe), c = cos(uKlappe); vec2 q = o.xy - vec2(SX, SY);
      o.xy = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + vec2(SX, SY); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
    } else if (aArt == 8.0) {
      float s = aMass.y;
      o += aZiel * vec3(sin(uZeit * 0.31 + s), sin(uZeit * 0.47 + s * 2.3), cos(uZeit * 0.27 + s * 1.7));
      float an = 0.5 + 0.5 * sin(uZeit * 1.3 + s * 5.0); vHell = smoothstep(0.15, 0.7, an); heraus = aFeld * aMass.x;
    } else if (aArt == 9.0) {
      float p = fract(uZeit / TAKT), f = clamp((p - TRIFFT + 0.16) / 0.16, 0.0, 1.0);
      o.y = mix(o.y, aZiel.y, f * f); heraus = aFeld * aMass * smoothstep(0.1, 0.6, p) * step(p, TRIFFT);
    } else if (aArt == 10.0) {
      float p = abs(fract(uZeit * 0.09 + aMass.y) * 2.0 - 1.0); o = mix(o, aZiel, p); vHell = 0.6 + 0.4 * sin(uZeit * 13.0 + aMass.y * 40.0); heraus = aFeld * aMass.x;
    }
    vWelt = o;
    vec4 ort = modelViewMatrix * vec4(o, 1.0);
    ort.xy += heraus;
    vNormale = normalMatrix * n; vBlick = -ort.xyz;
    gl_Position = projectionMatrix * ort;
    if (uNah < 0.5 && (aArt >= 8.0 || aArt == 2.0 || aArt == 3.0)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`.replace(/\bTAKT\b/g, TROPFEN.takt.toFixed(2)).replace(/\bTRIFFT\b/g, TROPFEN.trifft.toFixed(2)).replace(/\bSX\b/g, (G.x1 - G.wand / 2).toFixed(3)).replace(/\bSY\b/g, KLAPPE.hoch.toFixed(3));
const FRAGMENT = /* glsl */ `
  uniform float uZeit; uniform float uNah; uniform float uFein; uniform vec4 uFuss[FUESSE];
  varying float vArt; varying vec2 vFeld; varying vec2 vMass; varying vec3 vNormale; varying vec3 vBlick; varying vec3 vWelt; varying float vHell;
  float wuerfel(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1.0, 0.0)), f.x), mix(wuerfel(i + vec2(0.0, 1.0)), wuerfel(i + vec2(1.0, 1.0)), f.x), f.y); }
  float ring(float d, float r, float dick) { return 1.0 - smoothstep(dick * 0.5, dick, abs(d - r)); }
  vec4 glas(float grund) {
    float flach = 1.0 - abs(dot(normalize(vNormale), normalize(vBlick)));
    vec4 c = vec4(0.70, 0.88, 0.9, grund + 0.2 * flach * flach);
    float schraeg = (vFeld.x * 0.8 + vFeld.y * 0.6) / (vMass.x * 0.8 + vMass.y * 0.6);
    float streif = step(0.16, schraeg) * step(schraeg, 0.215) + step(0.235, schraeg) * step(schraeg, 0.25) + step(0.7, schraeg) * step(schraeg, 0.73);
    c = mix(c, vec4(1.0, 1.0, 1.0, 0.2), streif);
    if (uFein > 0.5 && uNah > 0.5 && grund > 0.03) {
      // Unten beschlagen, und überall Tropfen. Ein paar laufen hinunter und ziehen eine Spur.
      float dunst = smoothstep(1.7, 0.4, vFeld.y) * (0.5 + 0.5 * rausch(vFeld * 2.3));
      c = mix(c, vec4(0.9, 0.97, 0.96, 0.26), dunst * 0.6);
      vec2 z = floor(vFeld / 0.34), in1 = fract(vFeld / 0.34) - 0.5; float w = wuerfel(z);
      vec2 m = (vec2(wuerfel(z + 3.1), wuerfel(z + 7.7)) - 0.5) * 0.55; float r = 0.05 + 0.1 * wuerfel(z + 1.3), d = length((in1 - m) * vec2(1.0, 0.85));
      if (w < 0.42) { c = mix(c, vec4(0.86, 0.97, 1.0, 0.42), step(d, r)); c = mix(c, vec4(0.16, 0.3, 0.36, 0.5), ring(d, r, 0.022)); c = mix(c, vec4(1.0, 1.0, 1.0, 0.95), step(length(in1 - m - vec2(-r, r) * 0.35), r * 0.3)); }
      float spalte = floor(vFeld.x / 0.62), sw = wuerfel(vec2(spalte, 5.0));
      if (sw < 0.4) {
        float hoch = vMass.y * (1.0 - fract(uZeit * (0.03 + 0.05 * sw) + sw * 9.0)), x = vFeld.x - (spalte + 0.3 + 0.4 * sw) * 0.62 - 0.025 * sin(vFeld.y * 5.0 + sw * 30.0), dy = vFeld.y - hoch;
        c = mix(c, vec4(0.92, 0.99, 1.0, 0.34), step(abs(x), 0.012) * step(0.0, dy) * step(dy, 1.3));
        c = mix(c, vec4(0.95, 1.0, 1.0, 0.8), step(length(vec2(x, dy * 0.7)), 0.034));
      }
    }
    return c;
  }
  void main() {
    vec4 c = vec4(0.0);
    if (vArt < 0.5) {
      float r = length(vFeld); if (r > 1.0) discard;
      vec2 o = vWelt.xz; float w = 0.0;
      for (int i = 0; i < FUESSE; i++) if (uFuss[i].z > 0.0) { float d = distance(o, uFuss[i].xy); w = max(w, step(0.55, sin(d * 15.0 - uZeit * (3.0 + 5.0 * uFuss[i].z))) * (1.0 - smoothstep(0.25 + 0.5 * uFuss[i].z, 0.5 + 0.6 * uFuss[i].z, d)) * step(0.16, d)); }
      float f = distance(o, vec2(FALLX, FALLZ)); w = max(w, step(0.62, sin(f * 13.0 - uZeit * 8.0)) * (1.0 - smoothstep(0.5, 1.15, f)));
      float schaum = step(0.5, rausch(o * 9.0 + vec2(0.0, uZeit * 2.0)) + 0.55 - f * 1.5);
      float glitzer = step(0.8, rausch(vec2(o.x * 2.4 + uZeit * 0.22, o.y * 11.0 - uZeit * 0.12)));
      vec3 blau = mix(vec3(0.30, 0.66, 0.66), vec3(0.12, 0.40, 0.46), smoothstep(1.0, 0.25, r));
      c = vec4(mix(blau, vec3(0.88, 0.98, 0.97), max(max(w * 0.75, schaum), max(glitzer * 0.42, step(0.95, r) * 0.7))), 0.84);
    } else if (vArt < 1.5) {
      float x = vFeld.x, y = vFeld.y, s = sin(x * 21.0 + 1.6 * sin(y * 5.0 - uZeit * 7.0)) + sin(x * 47.0 - y * 9.0 + uZeit * 11.0) * 0.6, rand = min(x, 1.0 - x);
      c = vec4(mix(vec3(0.42, 0.76, 0.78), vec3(0.92, 0.99, 1.0), step(0.55, s)), 0.9);
      if (rand < 0.05 + 0.03 * sin(y * 20.0 - uZeit * 12.0)) c = vec4(0.92, 0.99, 1.0, 0.95);
      if (rand < 0.012) c = vec4(0.12, 0.26, 0.32, 0.9);
    } else if (vArt < 2.5) {
      float r = length(vFeld), p = fract(uZeit / TAKT), a = fract(p - TRIFFT); if (r > 1.0) discard;
      float q = max(ring(r, a * 1.7, 0.07), ring(r, a * 1.7 - 0.28, 0.05)) * (1.0 - smoothstep(0.25, 0.6, a));
      c = vec4(mix(vec3(0.25, 0.36, 0.52), vec3(0.85, 0.97, 1.0), q), 0.55 + 0.4 * q);
    } else if (vArt < 3.5) {
      vec2 o = vWelt.xz + vWelt.y * 7.0; float n = 0.65 * rausch(o * 0.75 + vec2(uZeit * 0.11, uZeit * 0.05)) + 0.35 * rausch(o * 1.9 - vec2(uZeit * 0.09, 0.0));
      vec2 e = 1.0 - smoothstep(0.72, 1.0, abs(vFeld));
      c = vec4(0.86, 0.94, 0.9, (0.13 * smoothstep(0.42, 0.5, n) + 0.12 * smoothstep(0.56, 0.62, n)) * e.x * e.y);
    } else if (vArt < 4.5) {
      float x = vFeld.x, y = vFeld.y;
      c = vec4(1.0, 0.9, 0.66, 0.17 * (1.0 - y * 0.85) * (1.0 - x * x) * (0.55 + 0.45 * step(0.0, sin(x * 13.0 + sin(uZeit * 0.23) * 1.5))));
    } else if (vArt < 5.5) c = glas(0.045);
    else if (vArt < 6.5) c = glas(0.02);
    else if (vArt < 7.5) c = glas(0.07);
    else if (vArt < 8.5) {
      float r = length(vFeld); if (r > 1.0) discard;
      c = r < 0.2 ? vec4(1.0, 1.0, 0.8, 0.35 + 0.65 * vHell) : vec4(0.86, 0.98, 0.45, vHell * 0.42 * pow(1.0 - r, 2.0));
    } else if (vArt < 9.5) {
      vec2 o = vFeld; o.x *= 1.0 + 0.9 * smoothstep(-0.3, 1.0, o.y); float r = length(o); if (r > 1.0) discard;
      c = r > 0.76 ? vec4(0.1, 0.2, 0.32, 0.9) : vec4(mix(vec3(0.55, 0.85, 1.0), vec3(1.0), step(length(o - vec2(-0.25, -0.2)), 0.25)), 0.92);
    } else {
      vec2 o = vFeld; float d = min(min(length((o - vec2(-0.55, 0.0)) * vec2(1.6, 2.2)), length(o * vec2(2.6, 3.2))), length((o - vec2(0.5, 0.0)) * vec2(2.3, 2.7))), bein = step(abs(abs(o.x + 0.03) - 0.2 * vHell), 0.05) * step(abs(o.y), 0.62);
      if (d > 0.72 && bein < 0.5) discard;
      c = vec4(0.78, 0.36, 0.22, 1.0);
    }
    gl_FragColor = c;
    #include <colorspace_fragment>
  }`.replace(/\bTAKT\b/g, TROPFEN.takt.toFixed(2)).replace(/\bTRIFFT\b/g, TROPFEN.trifft.toFixed(2)).replace(/\bFUESSE\b/g, String(FUESSE)).replace(/\bFALLX\b/g, FUSS_VOM_FALL.x.toFixed(2)).replace(/\bFALLZ\b/g, FUSS_VOM_FALL.z.toFixed(2));
type Drei = readonly [number, number, number];
function luftnetz(fein: boolean): BufferGeometry {
  const ort: number[] = [], normale: number[] = [], art: number[] = [], feld: number[] = [], mass: number[] = [], ziel: number[] = [], index: number[] = [];
  const ecke = (p: Drei, n: Drei, a: number, f: readonly [number, number], m: readonly [number, number], z: Drei = [0, 0, 0]): void => { ort.push(...p); normale.push(...n); art.push(a); feld.push(...f); mass.push(...m); ziel.push(...z); };
  const viereck = (a: number, p: readonly [Drei, Drei, Drei, Drei], n: Drei, f: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]], m: readonly [number, number], z?: Drei): void => { const i = ort.length / 3; p.forEach((q, j) => ecke(q, n, a, f[j]!, m, z)); index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const RUNDUM = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  const liegt = (a: number, x: number, y: number, z: number, b: number, t: number): void => viereck(a, [[x - b, y, z - t], [x + b, y, z - t], [x + b, y, z + t], [x - b, y, z + t]], [0, 1, 0], RUNDUM, [b, t]);
  const punkt = (a: number, p: Drei, m: readonly [number, number], z: Drei): void => viereck(a, [p, p, p, p], [0, 0, 1], RUNDUM, m, z);

  liegt(ART.wasser, TUEMPEL.x, SPIEGEL, TUEMPEL.z, TUEMPEL.rx, TUEMPEL.rz);
  const lauf: readonly (readonly [number, number, number, number])[] = [[14.76, 1.72, 12.72, 0.2], [14.74, 1.75, 13.0, 0.24], [14.7, 1.68, 13.26, 0.25], [14.66, 1.3, 13.44, 0.25], [14.6, 0.75, 13.56, 0.27], [FUSS_VOM_FALL.x, SPIEGEL, FUSS_VOM_FALL.z, 0.32]];
  for (let i = 1; i < lauf.length; i++) { const [a, b] = [lauf[i - 1]!, lauf[i]!], u = (i - 1) / (lauf.length - 1), v = i / (lauf.length - 1); viereck(ART.fall, [[a[0] - a[3], a[1], a[2]], [a[0] + a[3], a[1], a[2]], [b[0] + b[3], b[1], b[2]], [b[0] - b[3], b[1], b[2]]], [0, 0, 1], [[0, u], [1, u], [1, v], [0, v]], [1, 1]); }
  liegt(ART.pfuetze, TROPFSTELLE.x, 0.055, TROPFSTELLE.z, 0.36, 0.29);
  // Ameisen in den Gängen hinter der Ostscheibe.
  const inDerWand = ([x, y]: readonly [number, number]): Drei => [G.x1 - 0.035, y, G.z1 - 0.2 - x];
  AMEISENGAENGE.forEach((g, i) => { for (let j = 1; j < g.length; j++) punkt(ART.gang, inDerWand(g[j - 1]!), [0.075, (i * 0.37 + j * 0.23) % 1], inDerWand(g[j]!)); });
  punkt(ART.tropfen, [TROPFSTELLE.x, 1.78, TROPFSTELLE.z], [0.045, 0.06], [0, 0.06, 0]);
  if (fein) {
    for (const y of [0.24, 0.44, 0.62]) { liegt(ART.nebel, 13.65, y, 16.4, 1.75, 4.0); liegt(ART.nebel, 8.5, y, 19.7, 3.6, 0.72); }
    // Vom Lampenschirm hinunter, drei Bahnen über Kreuz.
    for (const [o, u] of [[[[12.6, 15.4], [12.6, 17.6]], [[12.4, 13.4], [12.4, 19.6]]], [[[12.4, 16.2], [12.8, 16.2]], [[11.3, 16.6], [14.9, 16.6]]], [[[12.5, 15.6], [12.7, 17.4]], [[11.4, 18.6], [14.8, 14.4]]]] as const) viereck(ART.strahl, [[o[0][0], G.hoehe - 0.3, o[0][1]], [o[1][0], G.hoehe - 0.3, o[1][1]], [u[1][0], 0.1, u[1][1]], [u[0][0], 0.1, u[0][1]]], [0, 0, 1], [[-1, 0], [1, 0], [1, 1], [-1, 1]], [1, 1]);
  }
  for (let i = 0; i < (fein ? 16 : 7); i++) { const w = i * 2.4, r = Math.sqrt((i + 0.5) / 16); punkt(ART.wurm, i % 5 === 4 ? [7.4 + r, 1.2, 17] : [13.2 + Math.cos(w) * r * 1.6, 1.0 + (i % 4) * 0.55, 16.6 + Math.sin(w) * r * 3], [0.17, i * 1.9], i % 5 === 4 ? [0.8, 0.4, 0.7] : [0.7, 0.45, 0.9]); }

  /** Eine Scheibe zwischen zwei Stellen im Grundriss, von `unten` bis `oben`; `ab`: wie weit links von ihr die Wand anfängt. */
  const scheibe = (x0: number, z0: number, x1: number, z1: number, unten: number, oben: number, ab: number, lang: number, a: number = ART.scheibe): void => {
    const l = Math.hypot(x1 - x0, z1 - z0), n: Drei = [(z1 - z0) / -l, 0, (x1 - x0) / l];
    viereck(a, [[x0, unten, z0], [x1, unten, z1], [x1, oben, z1], [x0, oben, z0]], n, [[ab, unten], [ab + l, unten], [ab + l, oben], [ab, oben]], [lang, G.hoehe]);
  };
  const e = G.wand / 2, o = G.hoehe - 0.1, S = SCHLUPFLOCH, K = KLAPPE, bx = G.x1 - G.x0, tz = G.z1 - G.z0;
  scheibe(G.x1 - e, G.z0 + e, G.x0 + e, G.z0 + e, 0.09, o, 0, bx); scheibe(G.x0 + e, G.z0 + e, G.x0 + e, G.z1 - e, 0.09, o, 0, tz);
  scheibe(G.x0 + e, G.z1 - e, S.x0, G.z1 - e, 0.09, o, 0, bx); scheibe(S.x0, G.z1 - e, S.x1, G.z1 - e, S.hoch, o, S.x0 - G.x0, bx); scheibe(S.x1, G.z1 - e, G.x1 - e, G.z1 - e, 0.09, o, S.x1 - G.x0, bx);
  scheibe(G.x1 - e, G.z1 - e, G.x1 - e, K.z1, 0.09, o, 0, tz); scheibe(G.x1 - e, K.z1, G.x1 - e, K.z0, K.hoch, o, G.z1 - K.z1, tz); scheibe(G.x1 - e, K.z0, G.x1 - e, G.z0 + e, 0.09, o, G.z1 - K.z0, tz);
  scheibe(G.x1 - e, K.z1 - 0.12, G.x1 - e, K.z0 + 0.12, 0.08, K.hoch - 0.04, 0.4, 3.2, ART.klappe);
  viereck(ART.deckel, [[G.x0 + e, G.hoehe - 0.05, G.z1 - e], [G.x1 - e, G.hoehe - 0.05, G.z1 - e], [G.x1 - e, G.hoehe - 0.05, G.z0 + e], [G.x0 + e, G.hoehe - 0.05, G.z0 + e]], [0, 1, 0], [[0, 0], [bx, 0], [bx, tz], [0, tz]], [bx, tz]);

  const g = new BufferGeometry();
  for (const [name, werte, je] of [['position', ort, 3], ['normal', normale, 3], ['aArt', art, 1], ['aFeld', feld, 2], ['aMass', mass, 2], ['aZiel', ziel, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(werte), je));
  g.setIndex(index);
  return g;
}

/** Eine Ameise, gut unterarmlang, wenn man selbst so klein ist: drei Kugeln, sechs Beine, zwei Fühler und das Blattstück, das nur die Heimkehrenden tragen. Sie schaut nach +z. */
function ameisenkoerper(): BufferGeometry {
  const ort: number[] = [], normale: number[] = [], farbe: number[] = [], teil: number[] = [], m = new Matrix4(), c = new Color(), v = new Vector3();
  const kugel = (y: number, z: number, b: number, h: number, l: number, ton: string): void => { const g = new SphereGeometry(1, 7, 5).toNonIndexed(), p = g.getAttribute('position'); m.makeScale(b, h, l).setPosition(0, y, z); c.set(ton); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); normale.push(v.x / b, v.y / h, v.z / l); v.applyMatrix4(m); ort.push(v.x, v.y, v.z); farbe.push(c.r, c.g, c.b); teil.push(0, 0); } g.dispose(); };
  const dreieck = (a: Drei, b: Drei, d: Drei, ton: string, t: readonly [readonly [number, number], readonly [number, number], readonly [number, number]]): void => { c.set(ton); [a, b, d].forEach((p, i) => { ort.push(...p); normale.push(0, 1, 0); farbe.push(c.r, c.g, c.b); teil.push(...t[i]!); }); };
  kugel(0.075, -0.115, 0.055, 0.05, 0.08, '#5e2a20'); kugel(0.08, 0.0, 0.034, 0.034, 0.05, '#7a3628'); kugel(0.095, 0.095, 0.045, 0.042, 0.05, '#5e2a20');
  // `teil`: Bei Beinen zählt die Phase (über 1), am Blatt ist es −1. Der zweite Wert: wie weit die Stelle mitschwingt.
  for (const s of [-1, 1]) for (const [i, z] of [-0.045, 0.005, 0.05].entries()) { const p = 2 + i * 2.1 + (s > 0 ? Math.PI : 0), knie: Drei = [s * 0.075, 0.1, z * 1.5], fuss: Drei = [s * 0.13, 0.0, z * 2.4]; dreieck([s * 0.02, 0.08, z - 0.008], [s * 0.02, 0.08, z + 0.008], knie, '#3b1c17', [[p, 0], [p, 0], [p, 0.5]]); dreieck([knie[0], knie[1], knie[2] - 0.009], [knie[0], knie[1], knie[2] + 0.009], fuss, '#3b1c17', [[p, 0.5], [p, 0.5], [p, 1]]); }
  for (const s of [-1, 1]) dreieck([s * 0.018, 0.12, 0.13], [s * 0.032, 0.12, 0.125], [s * 0.06, 0.17, 0.2], '#3b1c17', [[0, 0], [0, 0], [3, 0.25]]);
  const blatt: readonly Drei[] = [[0, 0.14, 0.12], [0, 0.3, 0.17], [0.02, 0.38, 0.02], [-0.01, 0.31, -0.14], [0, 0.16, -0.05]];
  for (let i = 1; i + 1 < blatt.length; i++) dreieck(blatt[0]!, blatt[i]!, blatt[i + 1]!, i % 2 ? '#86b24a' : '#74a03f', [[-1, 0], [-1, 1], [-1, 1]]);
  const g = new BufferGeometry();
  for (const [name, werte, je] of [['position', ort, 3], ['normal', normale, 3], ['aFarbe', farbe, 3], ['aTeil', teil, 2]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(werte), je));
  return g;
}
const WEGPUNKTE = AMEISENSTRASSE.length;
/** Wie weit es bis zu jeder Stelle der Straße ist. */
const STRECKE: readonly number[] = AMEISENSTRASSE.reduce<number[]>((l, p, i) => { const a = AMEISENSTRASSE[i - 1]; l.push(a ? l[i - 1]! + Math.hypot(p.x - a.x, p.z - a.z) : 0); return l; }, []);
const AMEISENVERTEX = /* glsl */ `
  attribute vec3 aFarbe; attribute vec2 aTeil; attribute vec4 aWer;
  uniform float uZeit; uniform vec3 uWeg[WEGPUNKTE]; uniform vec4 uFuss[FUESSE];
  varying vec3 vFarbe;
  vec2 stelle(float d) {
    vec2 p = uWeg[0].xy;
    for (int i = 1; i < WEGPUNKTE; i++) if (d > uWeg[i - 1].z) p = mix(uWeg[i - 1].xy, uWeg[i].xy, clamp((d - uWeg[i - 1].z) / (uWeg[i].z - uWeg[i - 1].z), 0.0, 1.0));
    return p;
  }
  void main() {
    // aWer: Startstelle, Richtung (heimwärts mit Blatt), Tempo, Größe.
    float lang = uWeg[WEGPUNKTE - 1].z, d = mod(aWer.x + uZeit * aWer.z, lang), schreck = 0.0;
    if (aWer.y < 0.0) d = lang - d;
    vec2 a = stelle(d - 0.16), b = stelle(d + 0.16), hin = normalize(b - a + vec2(0.0001)) * aWer.y, seite = vec2(-hin.y, hin.x);
    // Jede läuft auf ihrer Seite und wackelt dabei ein wenig.
    vec2 ort = (a + b) * 0.5 + seite * (0.1 + 0.035 * sin(d * 5.0 + aWer.x * 7.0));
    for (int i = 0; i < FUESSE; i++) if (uFuss[i].z > -0.5) { vec2 v = ort - uFuss[i].xy; float w = length(v), weg = 1.0 - smoothstep(0.3, 0.95, w); ort += (v / max(w, 0.05)) * weg * 0.62; schreck = max(schreck, weg); }
    float gross = aWer.w * smoothstep(0.0, 0.3, d) * smoothstep(0.0, 0.3, lang - d), t = uZeit * (26.0 + 16.0 * schreck) * aWer.z * 2.0;
    vec3 p = position, n = normalize(normal);
    if (aTeil.x < 0.0) { if (aWer.y > 0.0) p = vec3(0.0, 0.1, 0.0); else p.x += aTeil.y * 0.03 * sin(uZeit * 5.0 + aWer.x * 9.0); }
    else if (aTeil.x > 0.0) { p.z += sin(t + aTeil.x) * 0.05 * aTeil.y; p.y += max(0.0, cos(t + aTeil.x)) * 0.03 * aTeil.y; }
    else p.y += 0.006 * sin(t * 2.0);
    p *= gross;
    vec3 welt = vec3(ort.x + p.x * hin.y + p.z * hin.x, 0.045 + p.y, ort.y - p.x * hin.x + p.z * hin.y), nw = vec3(n.x * hin.y + n.z * hin.x, n.y, -n.x * hin.x + n.z * hin.y);
    vFarbe = aFarbe * (0.62 + 0.5 * step(0.25, dot(nw, normalize(vec3(-0.35, 0.8, 0.45)))));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(welt, 1.0);
  }`.replace(/\bWEGPUNKTE\b/g, String(WEGPUNKTE)).replace(/\bFUESSE\b/g, String(FUESSE));
const AMEISENBILD = /* glsl */ `varying vec3 vFarbe; void main() { gl_FragColor = vec4(vFarbe, 1.0); 
  #include <colorspace_fragment>
  }`;

/** `fuesse`: wer gerade darin läuft, und wie schnell (0 bis 1). `klappe`: wie weit die große Klappe aufgeschwungen ist (Bogenmaß). */
export interface Biosphaerenbild { zeit: number; klappe: number; kamera: Punkt3; fuesse: readonly (Punkt & { tempo: number })[] }
export interface Biosphaerenleben { gruppe: Group; stelle(b: Biosphaerenbild): void; entsorgen(): void }

export function baueBiosphaerenleben(guete: Guete): Biosphaerenleben {
  const gruppe = new Group(), fein = guete !== 'niedrig', fuss = Array.from({ length: FUESSE }, () => new Vector4(0, 0, -1, 0)), zeit = { value: 0 }, nah = { value: 1 }, klappe = { value: 0 };
  // Der Name fängt mit „terrarium“ an, damit die Szene es nicht für einen Fleck am Boden hält und als Erstes malt.
  gruppe.name = 'terrariumleben';
  gruppe.position.set(VERSATZ.x, VERSATZ.y, VERSATZ.z);
  const luft = new Mesh(luftnetz(fein), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uZeit: zeit, uKlappe: klappe, uNah: nah, uFein: { value: Number(fein) }, uFuss: { value: fuss } } }));
  luft.name = 'terrariumluft';
  luft.renderOrder = 1.5;
  const zahl = fein ? 38 : 14, koerper = ameisenkoerper(), schar = new InstancedBufferGeometry();
  for (const name of ['position', 'normal', 'aFarbe', 'aTeil']) schar.setAttribute(name, koerper.getAttribute(name));
  const lang = STRECKE[WEGPUNKTE - 1]!, wer = new Float32Array(zahl * 4);
  for (let i = 0; i < zahl; i++) { const heim = i % 2 === 1; wer.set([(Math.floor(i / 2) / Math.ceil(zahl / 2)) * lang + (heim ? 0.2 : 0) + 0.12 * Math.sin(i * 4.3), heim ? -1 : 1, 0.34, 0.95 + 0.16 * Math.sin(i * 7.7)], i * 4); }
  schar.setAttribute('aWer', new InstancedBufferAttribute(wer, 4));
  schar.instanceCount = zahl;
  const ameisen = new Mesh(schar, new ShaderMaterial({ side: DoubleSide, vertexShader: AMEISENVERTEX, fragmentShader: AMEISENBILD, uniforms: { uZeit: zeit, uFuss: { value: fuss }, uWeg: { value: AMEISENSTRASSE.map((p, i) => new Vector3(p.x, p.z, STRECKE[i]!)) } } }));
  ameisen.name = 'terrariumameisen';
  for (const m of [luft, ameisen]) { m.frustumCulled = false; m.raycast = () => {}; gruppe.add(m); }

  return {
    gruppe,
    stelle(b) {
      zeit.value = b.zeit;
      klappe.value = b.klappe;
      nah.value = Number(Math.hypot(b.kamera.x - VERSATZ.x - (G.x0 + G.x1) / 2, b.kamera.y - VERSATZ.y, b.kamera.z - VERSATZ.z - (G.z0 + G.z1) / 2) < NAH);
      ameisen.visible = nah.value > 0;
      for (let i = 0; i < FUESSE; i++) { const f = b.fuesse[i]; if (f) fuss[i]!.set(f.x - VERSATZ.x, f.z - VERSATZ.z, 0.25 + 0.75 * f.tempo, 0); else fuss[i]!.set(0, 0, -1, 0); }
    },
    entsorgen() {
      for (const m of [luft, ameisen]) { m.geometry.dispose(); m.material.dispose(); }
      koerper.dispose();
      gruppe.removeFromParent();
    },
  };
}
