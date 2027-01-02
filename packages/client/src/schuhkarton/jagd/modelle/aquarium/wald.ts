/**
 * Alles, was sich im Wasser wiegt: der Wald aus langen Blättern, Gräser, Anemonen. Ein Netz für alle zusammen: ein einziger Streifen Papier, viele Male gesetzt, und jeder weiß, wie lang und breit
 * er ist, welche Farbe er hat und wann er an der Reihe ist. Gebogen wird er im Programm der Grafikkarte; wo jemand hindurchschwimmt, weicht er aus.
 */
import { Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';

import { KASTENMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { RIFFHOEHLE, RIFFSIMS, UNTERWASSERKISTEN, WASSERHAUT, WRACK } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Uniformen } from '../../../modelle/stil-haus';
import type { Zufall } from '../formen';
import { kieshoehe, WASSER, weich } from './mass';
import { WASSER_GLSL, type Wasseruniformen } from './stoff';

/** Vor so vielen Schwimmenden weicht das Grün aus. */
export const GAESTE = 8;
/** `band`: glatt und lang. `welle`: krauser Rand. `gras`: schmal. `finger`: rund wie ein Fühler, mit heller Spitze. `aal`: ein Röhrenaal, der aus dem Kies schaut und darin verschwindet, sobald jemand kommt. */
const ART = { band: 0, welle: 1, gras: 2, finger: 3, fieder: 4, aal: 5 } as const;
type Art = keyof typeof ART;
interface Halm { x: number; y: number; z: number; hoch: number; breit: number; dreh: number; neigt: number; ab: number; art: Art; unten: string; oben: string }

const VERTEX = /* glsl */ `
  attribute vec4 aOrt; attribute vec4 aForm; attribute vec2 aWie; attribute vec3 aUnten, aOben;
  uniform vec4 uGast[${GAESTE}];
  varying vec2 vFeld; varying vec3 vOrt, vUnten, vOben; varying float vArt, vLicht, vLang;
  ${WASSER_GLSL}
  void main() {
    float t = uv.y, hoch = aOrt.w * (1.0 - 0.72 * uTief * step(2.5, aOrt.w)), breit = aForm.x, c = cos(aForm.y), s = sin(aForm.y), ab = aWie.x;
    if (aWie.y > 4.5) for (int i = 0; i < ${GAESTE}; i++) if (uGast[i].w > 0.0) hoch *= smoothstep(1.2, 2.3, distance(aOrt.xyz, uGast[i].xyz));
    vec3 quer = vec3(c, 0.0, -s), vor = vec3(s, 0.0, c);
    // Die Dünung läuft durch den ganzen Wald; jeder Halm schwingt dazu ein wenig für sich. Unten ist er fest.
    float weite = min(1.0, hoch * 0.16) * t * t * (aWie.y > 4.5 ? 2.2 : 1.0), kraus = sin(t * (3.0 + hoch * 0.55) - uUhr * 1.1 + ab) * 0.5;
    vec3 o = aOrt.xyz + vec3(0.0, hoch * t * (1.0 - 0.12 * aForm.z * aForm.z * t), 0.0) + vor * aForm.z * hoch * t * t * 0.5;
    o.x += weite * (0.75 * sin(uUhr * 0.55 + aOrt.x * 0.45 + aOrt.z * 0.3) + 0.35 * kraus); o.z += weite * (0.4 * sin(uUhr * 0.42 + aOrt.x * 0.3 + 1.7) + 0.3 * sin(t * 4.0 - uUhr * 0.9 + ab * 1.7));
    for (int i = 0; i < ${GAESTE}; i++) { vec4 g = uGast[i]; if (g.w <= 0.0) continue; vec3 d = o - g.xyz; d.y *= 0.55; float l = length(d); o.xz += d.xz / max(l, 0.05) * 0.75 * smoothstep(1.25, 0.1, l) * smoothstep(0.0, 0.25, t); }
    float b = aWie.y < 0.5 ? sin(3.1416 * pow(0.1 + 0.9 * t, 0.75)) * 0.9 + 0.1 : aWie.y < 1.5 ? 0.35 + 0.65 * sin(3.1416 * pow(0.06 + 0.94 * t, 0.6)) : aWie.y < 2.5 ? 1.0 - t * 0.8 : aWie.y < 3.5 ? 0.8 + 0.5 * smoothstep(0.75, 0.95, t) : 1.0;
    // Ein Blatt dreht sich über seine Länge, sonst sähe man es von der Seite als Strich.
    float w = (aWie.y < 2.5 ? 0.9 : 0.0) * sin(t * 2.6 + ab); vec3 r = quer * cos(w) + vor * sin(w);
    if (abs(aWie.y - 3.0) < 0.5 || aWie.y > 4.5) { r = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - o)); }
    o += r * uv.x * breit * b;
    vFeld = vec2(uv.x, t); vOrt = o; vUnten = aUnten; vOben = aOben; vArt = aWie.y; vLang = hoch / breit;
    vLicht = 0.72 + 0.28 * sin(w + uv.x * 1.4 + ab) ;
    gl_Position = projectionMatrix * viewMatrix * vec4(o, 1.0);
  }`;
const FRAGMENT = /* glsl */ `
  uniform float uTag;
  varying vec2 vFeld; varying vec3 vOrt, vUnten, vOben; varying float vArt, vLicht, vLang;
  ${WASSER_GLSL}
  void main() {
    float x = abs(vFeld.x), t = vFeld.y, rand = 1.0;
    if (vArt > 0.5 && vArt < 1.5) rand = 0.86 + 0.14 * sin(t * vLang * 2.4 + vFeld.x * 2.0);
    if (vArt > 3.5 && vArt < 4.5) { float f = fract(t * vLang * 0.9 - x * 0.35); rand = f < 0.62 ? sin(3.1416 * min(1.0, 0.12 + t * 0.95)) : 0.13; }
    if ((abs(vArt - 3.0) < 0.5 || vArt > 4.5) && t > 0.93) rand = sqrt(max(0.0, 1.0 - pow((t - 0.93) / 0.07, 2.0)));
    if (x > rand) discard;
    vec3 c = mix(vUnten, vOben, smoothstep(0.05, 0.95, t)); float px = fwidth(vFeld.x);
    c *= step(0.0, vFeld.x) * 0.16 + 0.88; c *= 0.8 + 0.28 * smoothstep(0.66, 0.72, vLicht);
    if (vArt < 2.5) { c = mix(c, vOben * 1.25, smoothstep(0.09 + px, 0.05, x) * 0.55); if (vArt < 1.5) c = mix(c, vUnten * 0.8, smoothstep(0.1, 0.06, abs(fract(t * vLang * 0.7 - x * 0.6) - 0.5)) * 0.35 * step(0.12, x)); }
    if (vArt > 2.5 && vArt < 3.5) c = mix(c, vec3(1.0, 0.95, 0.86), smoothstep(0.84, 0.87, t) * 0.85);
    if (vArt > 4.5) { c = mix(vOben, vUnten, step(0.5, fract(t * 7.0)) * step(t, 0.8)); vec2 a = vec2(x - 0.45, (t - 0.9) * vLang * 0.5); if (length(a) < 0.42) c = vec3(1.0); if (length(a) < 0.24) c = vec3(0.03, 0.02, 0.06); }
    // Tusche am Rand, von weitem nicht: Dort wäre alles nur noch schwarz.
    c = mix(c, vUnten * 0.25, smoothstep(rand - 0.1 - px * 1.5, rand - 0.05, x) * smoothstep(0.5, 0.16, px) * 0.8);
    float tief = vOrt.y / WBIS.y;
    c *= mix(vec3(0.66, 0.84, 0.95), vec3(1.08, 1.12, 1.05), smoothstep(0.0, 0.95, tief)) * mix(0.5, 1.0, uTag);
    c += c * lichtnetz(vOrt.xz * 1.1 + vOrt.y * 0.4, 0.09) * (0.25 + 0.5 * tief);
    c = mix(c, wasserton(vOrt), wassertrueb(vOrt));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

const GRUEN = [['#1f6b55', '#7ccf7a'], ['#2a7a4f', '#b6dd6a'], ['#1d5d63', '#5fc9a4'], ['#3a6a3a', '#d3d868']] as const, ROT = [['#6d2150', '#ef7f9a'], ['#7a2b3c', '#ffa36b'], ['#4d2a78', '#c98af0']] as const;
/** Die Büschel: wo, wie hoch, wie viele, wie breit, welche Art und aus welchem Farbtopf. */
interface Bueschel { x: number; z: number; y?: number; r: number; hoch: number; n: number; breit: number; art: Art; rot?: boolean }
export const WALD: readonly Bueschel[] = [
  // Der Wald: an der Südwand zwischen Riff und Wrack, an der Ostwand und in der Ecke links an der Scheibe. Die Mitte bleibt zum Schwimmen frei.
  { x: 53.1, z: 63.3, r: 0.5, hoch: 8.6, n: 9, breit: 0.34, art: 'band' }, { x: 54.3, z: 63.6, r: 0.4, hoch: 9.8, n: 8, breit: 0.38, art: 'welle' }, { x: 55.2, z: 63.55, r: 0.35, hoch: 6.6, n: 7, breit: 0.3, art: 'band', rot: true },
  { x: 58.3, z: 63.6, r: 0.4, hoch: 7.4, n: 8, breit: 0.32, art: 'welle', rot: true }, { x: 59.3, z: 63.55, r: 0.35, hoch: 5.4, n: 7, breit: 0.28, art: 'band' }, { x: 63.55, z: 60.7, r: 0.4, hoch: 9.4, n: 10, breit: 0.36, art: 'band' }, { x: 63.5, z: 59.6, r: 0.4, hoch: 7.2, n: 8, breit: 0.34, art: 'welle' },
  { x: 47.8, z: 58.6, r: 0.4, hoch: 7.8, n: 8, breit: 0.32, art: 'band' }, { x: 48.5, z: 58.25, r: 0.3, hoch: 4.6, n: 7, breit: 0.26, art: 'welle', rot: true }, { x: 63.3, z: 62.9, r: 0.35, hoch: 4.4, n: 7, breit: 0.28, art: 'fieder', rot: true },
  // Mittleres und Kleines.
  { x: 55.8, z: 58.3, r: 0.35, hoch: 1.9, n: 8, breit: 0.16, art: 'fieder' }, { x: 53.4, z: 58.3, r: 0.4, hoch: 1.3, n: 9, breit: 0.12, art: 'gras' }, { x: 60.4, z: 58.25, r: 0.45, hoch: 2.4, n: 9, breit: 0.2, art: 'fieder', rot: true }, { x: 61.7, z: 58.3, r: 0.4, hoch: 1.5, n: 10, breit: 0.13, art: 'gras' },
  { x: 57.4, z: 63.6, r: 0.4, hoch: 2.3, n: 7, breit: 0.2, art: 'fieder' }, { x: 62.2, z: 63.5, r: 0.5, hoch: 2.8, n: 9, breit: 0.2, art: 'gras' }, { x: 52.5, z: 60.4, r: 0.3, hoch: 1.1, n: 7, breit: 0.11, art: 'gras' }, { x: 50.3, z: 59.5, r: 0.5, hoch: 0.9, n: 9, breit: 0.1, art: 'gras' }, { x: 48.9, z: 59.6, r: 0.3, hoch: 1.5, n: 6, breit: 0.16, art: 'fieder', rot: true },
  // Auf dem Riff.
  { x: 47.7, z: 63.5, y: RIFFSIMS.hoehe, r: 0.25, hoch: 3.4, n: 7, breit: 0.24, art: 'band', rot: true }, { x: 50.2, z: 63.5, y: RIFFSIMS.hoehe, r: 0.22, hoch: 1.1, n: 7, breit: 0.11, art: 'gras' }, { x: 51.6, z: 63.5, y: RIFFHOEHLE.dach, r: 0.22, hoch: 2.3, n: 7, breit: 0.2, art: 'fieder' }, { x: 47.6, z: 60.9, y: RIFFHOEHLE.dach, r: 0.2, hoch: 1.5, n: 6, breit: 0.14, art: 'gras' },
];
/** Anemonen: ein Kranz aus Fühlern. Ihr Fuß steht in grund und korallen. */
export const ANEMONEN: readonly { x: number; y?: number; z: number; r: number; hoch: number; n: number; unten: string; oben: string }[] = [
  { x: 51.35, y: RIFFHOEHLE.dach, z: 61.1, r: 0.34, hoch: 0.62, n: 30, unten: '#8a2f78', oben: '#ff8fc4' }, { x: 49.5, y: RIFFSIMS.hoehe, z: 61.75, r: 0.26, hoch: 0.5, n: 24, unten: '#2f6f8a', oben: '#8ff0e0' }, { x: 62.6, z: 62.55, r: 0.42, hoch: 0.75, n: 36, unten: '#a04a2a', oben: '#ffc766' }, { x: 53.0, z: 59.1, r: 0.3, hoch: 0.5, n: 26, unten: '#4a3a9a', oben: '#b6a2ff' }, { x: 58.9, z: 60.9, r: 0.26, hoch: 0.45, n: 22, unten: '#2a7a5a', oben: '#a8f09a' },
];

/** So weit um eine Kiste wächst nichts: neben ihr nicht, und hinter ihr nicht, wohin der Deckel klappt. */
const KISTENPLATZ = { x: KASTENMASS.b / 2 + 0.15, z: KASTENMASS.t / 2 + 0.3 };

export function halme(w: Zufall, fein: boolean): Halm[] {
  const aus: Halm[] = [];
  for (const b of WALD) {
    const n = fein ? b.n : Math.ceil(b.n * 0.62), topf = b.rot ? ROT : GRUEN, farbe = Math.floor(w() * topf.length);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, r = b.r * Math.sqrt((i + 0.5) / n), x = Math.min(WASSER.x1 - 0.12, Math.max(WASSER.x0 + 0.1, b.x + Math.cos(a) * r)), z = Math.min(WASSER.z1 - 0.14, Math.max(WASSER.z0 + 0.1, b.z + Math.sin(a) * r)), [unten, oben] = topf[(farbe + (i % 3 === 2 ? 1 : 0)) % topf.length]!;
      aus.push({ x, y: (b.y ?? kieshoehe(x, z)) - 0.04, z, hoch: Math.min(b.hoch * (0.62 + 0.38 * w()), WASSER.y1 - (b.y ?? 0) - 0.5), breit: b.breit * (0.8 + 0.4 * w()) * 0.5, dreh: w() * 6.28, neigt: 0.1 + 0.25 * w(), ab: w() * 6.28, art: b.art, unten, oben });
    }
  }
  for (const e of ANEMONEN) for (let i = 0, n = fein ? e.n : Math.ceil(e.n * 0.44); i < n; i++) { const a = i * 2.39996, q = Math.sqrt((i + 0.5) / n), x = e.x + Math.sin(a) * e.r * q * 0.7, z = e.z + Math.cos(a) * e.r * q * 0.7; aus.push({ x, y: (e.y ?? kieshoehe(e.x, e.z)) + 0.14 - 0.08 * q, z, hoch: e.hoch * (0.8 + 0.3 * w()) * (1.05 - 0.25 * q), breit: 0.034 * (fein ? 1 : 1.5), dreh: a, neigt: 1.5 * q, ab: w() * 6.28, art: 'finger', unten: e.unten, oben: e.oben }); }
  // Die Röhrenaale: eine ganze Kolonie mitten im Kies, alle schauen in dieselbe Richtung, in die Strömung.
  for (let i = 0, n = fein ? 15 : 9; i < n; i++) { const a = i * 2.39996, q = Math.sqrt((i + 0.5) / n), x = 60.3 + Math.cos(a) * q * 1.3, z = 60.2 + Math.sin(a) * q * 0.7; aus.push({ x, y: kieshoehe(x, z) - 0.04, z, hoch: 0.4 + 0.4 * w(), breit: 0.045, dreh: 0, neigt: 0.35 + 0.2 * w(), ab: w() * 6.28, art: 'aal', unten: i % 2 ? '#b0563f' : '#4f5fb0', oben: i % 2 ? '#ffe6c2' : '#d9f0ff' }); }
  // Ein Rasen, wo der Kies ansteigt: kurze Halme ohne eigenen Platz in der Liste.
  for (let i = 0, n = fein ? 180 : 50; i < n; i++) {
    const x = WASSER.x0 + 0.15 + w() * 16.4, z = WASSER.z0 + 0.12 + w() * 5.8, h = kieshoehe(x, z);
    if (h < 0.1 || (x < RIFFHOEHLE.x1 + 0.2 && z > RIFFHOEHLE.z0 - 0.1) || Math.hypot(x - WRACK.x, z - WRACK.z) < WRACK.r + 0.1 || (x > WASSERHAUT.unten.x0 - 0.3 && x < WASSERHAUT.unten.x1 + 0.3 && z < 59.4)) continue;
    const [unten, oben] = GRUEN[i % 4]!; aus.push({ x, y: h - 0.03, z, hoch: (0.25 + 0.55 * w()) * weich(0.05, 0.2, h), breit: 0.03 + 0.025 * w(), dreh: w() * 6.28, neigt: 0.3 + w() * 0.5, ab: w() * 6.28, art: 'gras', unten, oben });
  }
  // Was mitten aus einer Kiste wüchse, rückt neben sie.
  for (const h of aus) for (const k of UNTERWASSERKISTEN) if (Math.abs(h.y - k.y) < 0.5 && Math.abs(h.x - k.x) < KISTENPLATZ.x && Math.abs(h.z - k.z) < KISTENPLATZ.z) h.x = k.x + (h.x < k.x ? -KISTENPLATZ.x : KISTENPLATZ.x);
  return aus;
}

export interface Aquariumwald { netz: Mesh; gaeste(orte: readonly Punkt3[]): void; entsorgen(): void }
export function baueWald(u: Wasseruniformen, haus: Pick<Uniformen, 'uTag'>, w: Zufall, fein: boolean): Aquariumwald {
  const liste = halme(w, fein), g = new InstancedBufferGeometry(), blatt = new PlaneGeometry(1, 1, 1, fein ? 7 : 5), uv = blatt.getAttribute('uv'), gast = Array.from({ length: GAESTE }, () => new Vector4()), f = new Color();
  // Quer von −1 bis 1, längs von 0 bis 1.
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2 - 1);
  g.setIndex(blatt.index); g.setAttribute('position', blatt.getAttribute('position')); g.setAttribute('uv', uv); g.instanceCount = liste.length;
  const feld = (name: string, je: number, werte: (h: Halm) => readonly number[]): void => { g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(liste.flatMap(werte)), je)); }, farbe = (c: string): number[] => { f.set(c); return [f.r, f.g, f.b]; };
  feld('aOrt', 4, (h) => [h.x, h.y, h.z, h.hoch]); feld('aForm', 4, (h) => [h.breit, h.dreh, h.neigt, 0]); feld('aWie', 2, (h) => [h.ab, ART[h.art]]); feld('aUnten', 3, (h) => farbe(h.unten)); feld('aOben', 3, (h) => farbe(h.oben));
  const stoff = new ShaderMaterial({ side: DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...u, uTag: haus.uTag, uGast: { value: gast } } });
  const netz = new Mesh(g, stoff);
  netz.name = 'aquariumwald'; netz.frustumCulled = false; netz.raycast = () => {};
  return {
    netz,
    gaeste(orte) { gast.forEach((v, i) => { const o = orte[i]; if (o) v.set(o.x, o.y + 0.5, o.z, 1); else v.w = 0; }); },
    entsorgen() { g.dispose(); blatt.dispose(); stoff.dispose(); netz.removeFromParent(); },
  };
}
