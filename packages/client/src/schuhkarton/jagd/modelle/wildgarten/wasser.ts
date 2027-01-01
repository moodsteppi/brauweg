/**
 * Das Wasser im Wildgarten. Man sieht bis auf den Grund; darauf laufen Lichtlinien, an der Oberfläche ziehen Striche in Laufrichtung, und an Steinen, Ufer und Inselspitze
 * schäumt es. Vor dem Damm wird es langsam und glatt, dahinter ist nur ein Rinnsal, bis er offen ist (`uDamm`): Dann schießt es hindurch, und der Spiegel davor sinkt.
 *
 * Wie weit das Wasser an einer Stelle schon geflossen ist, steht fest an jeder Ecke (`aLauf`), einmal für den geschlossenen und einmal für den offenen Damm: Wo es langsam
 * fließt, liegen die Zahlen dichter. So darf es überall verschieden schnell sein, ohne dass sich die Striche mit der Zeit verzerren.
 */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';

import { DAMM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import type { Guete } from '../../../modelle/stil-haus';
import { FLAECHE } from './feld';
import { BIS_ZUM_DAMM, flussort, HINDERT, klemme, SPIEGEL, uferabstand, weich } from './fluss';
import { FELD_GLSL, FUESSE, RAUSCH_GLSL, ton, zahl, type Gartenuniformen } from './stoff';

const SCHRITT = 0.42;
/** So lang staut es sich vor dem Damm. */
const STAU = 9;
/** Tempo in m/s: im Fluss, dicht vor dem Damm, und wenn er offen ist. */
const TEMPO = { sonst: 0.75, stau: 0.13, offen: 2.3 } as const;
/** Der Weg des Wassers in Sekunden statt in Metern. */
function laufzeit(rechts: boolean, weg: number, offen: boolean): number {
  if (!rechts) return weg / TEMPO.sonst;
  const ab = BIS_ZUM_DAMM - STAU, vor = Math.min(weg, ab);
  let t = vor / TEMPO.sonst;
  for (let s = ab; s < weg; s += 0.25) { const k = weich(ab, BIS_ZUM_DAMM - 1, s); t += Math.min(0.25, weg - s) / (TEMPO.sonst + ((offen ? TEMPO.offen : TEMPO.stau) - TEMPO.sonst) * k); }
  return t;
}
/** So viel schäumt es hier: rund um alles, was im Weg steht, und als Fahne dahinter. */
function schaum(x: number, z: number, rx: number, rz: number): number {
  let s = 0;
  for (const h of HINDERT) {
    const dx = x - h.x, dz = z - h.z, l = dx * rx + dz * rz, q = Math.abs(rz * dx - rx * dz), r = Math.hypot(dx, dz);
    s = Math.max(s, weich(h.r + 0.42, h.r + 0.05, r), l > 0 ? 0.8 * weich(h.r * 1.1, h.r * 0.35, q) * weich(3.2, 0.4, l) : 0);
  }
  return s;
}

function form(): BufferGeometry {
  const F = FLAECHE, ort: number[] = [], lauf: number[] = [], art: number[] = [], index: number[] = [], nr = new Map<number, number>(), nx = Math.ceil((20 - F.x0) / SCHRITT), nz = Math.ceil((F.z1 - 49) / SCHRITT);
  const ecke = (i: number, j: number): number => {
    const k = i * 1000 + j, da = nr.get(k);
    if (da !== undefined) return da;
    const x = F.x0 + i * SCHRITT, z = 49 + j * SCHRITT, o = flussort(x, z), rechts = o.arm === 'rechts', { weg, rx, rz } = o.stelle;
    ort.push(x, SPIEGEL, z);
    lauf.push(laufzeit(rechts, weg, false), laufzeit(rechts, weg, true), o.quer, rechts ? weich(BIS_ZUM_DAMM - STAU, BIS_ZUM_DAMM - 1.5, weg) : 0);
    art.push(schaum(x, z, rx, rz), rechts ? klemme((z - DAMM.z) / 0.3) : 0, rechts ? weich(BIS_ZUM_DAMM - 1.5, BIS_ZUM_DAMM - 0.4, weg) : 0);
    nr.set(k, ort.length / 3 - 1);
    return ort.length / 3 - 1;
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if ([0, 1].every((a) => [0, 1].every((b) => uferabstand(F.x0 + (i + a) * SCHRITT, 49 + (j + b) * SCHRITT) > 0.14))) continue;
    const [p, q, r, s] = [ecke(i, j), ecke(i + 1, j), ecke(i + 1, j + 1), ecke(i, j + 1)];
    index.push(p, s, r, p, r, q);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3)); g.setAttribute('aLauf', new Float32BufferAttribute(lauf, 4)); g.setAttribute('aArt', new Float32BufferAttribute(art, 3)); g.setIndex(index);
  return g;
}

/** So weit sinkt der gestaute Spiegel, wenn der Damm offen ist, und so viel höher steht er davor; dahinter liegt das Rinnsal tiefer. */
const PEGEL = { stau: 0.07, offen: -0.23, rinnsal: -0.33 } as const;
export const PEGEL_GLSL = /* glsl */ `
float pegel(float stau, float dahinter) { return mix(mix(${zahl(PEGEL.stau)}, ${zahl(PEGEL.offen)}, uDamm) * stau, mix(${zahl(PEGEL.rinnsal)}, ${zahl(PEGEL.offen - 0.06)}, uDamm), dahinter); }`;
/** So hoch steht das Wasser an dieser Stelle, für alles, was darauf schwimmt. */
export function pegelBei(x: number, z: number, damm: number): number {
  const o = flussort(x, z);
  if (o.arm !== 'rechts') return SPIEGEL;
  const stau = weich(BIS_ZUM_DAMM - STAU, BIS_ZUM_DAMM - 1.5, o.stelle.weg), hinten = klemme((z - DAMM.z) / 0.3), a = (PEGEL.stau + (PEGEL.offen - PEGEL.stau) * damm) * stau, b = PEGEL.rinnsal + (PEGEL.offen - 0.06 - PEGEL.rinnsal) * damm;
  return SPIEGEL + a + (b - a) * hinten;
}

const MALT = /* glsl */ `
uniform float uUhr, uDamm, uWind;
uniform vec4 uFuesse[${FUESSE}];
varying vec4 vLauf; varying vec3 vArt; varying vec3 vOrt; varying vec3 vBlick;
${FELD_GLSL}
${RAUSCH_GLSL}
vec4 wasser() {
  vec2 p = vOrt.xz;
  float u = feld(p).r, wackelt = (rausch(p * 1.3 + uUhr * 0.25) - 0.5) * 0.14, rand = u + wackelt, px = max(fwidth(p.x), fwidth(p.y));
  // Hinter dem geschlossenen Damm rinnt es nur in der Mitte.
  float eng = vArt.y * (1.0 - uDamm); rand += eng * 0.85;
  if (rand > 0.05) discard;
  float zeit = mix(vLauf.x, vLauf.y, uDamm) - uUhr, ruhig = vLauf.w * (1.0 - uDamm), wild = vLauf.w * uDamm, tief = smoothstep(-0.1, -1.1, rand);
  vec3 c = mix(${ton('#8fd6cf')}, ${ton('#2f8fa8')}, tief); float a = mix(0.36, 0.62, tief);
  c = mix(c, ${ton('#3f8f9a')}, ruhig * 0.55); a += ruhig * 0.1;
  // Breite Bänder, wie mit dem Pinsel gezogen: Daran sieht man, wohin es fließt.
  float faden = rausch(vec2(zeit * 0.62, vLauf.z * 1.9 + 11.0)) * 0.6 + rausch(vec2(zeit * 1.35, vLauf.z * 3.9)) * 0.4;
  float band = smoothstep(0.56, 0.6, faden) * (1.0 - 0.75 * ruhig); c = mix(c, ${ton('#b9ece4')}, band * 0.5); a += band * 0.1;
  float dunkel = smoothstep(0.38, 0.33, faden); c = mix(c, ${ton('#257d98')}, dunkel * 0.45);
  // Das Netz aus Licht am Grund.
  float n1 = rausch(p * 1.25 + vec2(uUhr * 0.16, zeit * 0.25)), n2 = rausch(p * 1.25 + vec2(7.3 - uUhr * 0.13, 3.1 + zeit * 0.2)), netz = smoothstep(0.045 + px, 0.012, abs(n1 - n2));
  c = mix(c, ${ton('#f4fff2')}, netz * 0.55 * (1.0 - 0.5 * tief)); a += netz * 0.16;
  // Weiße Striche obenauf.
  float s1 = rausch(vec2(zeit * 1.1 + 31.0, vLauf.z * 6.5)), s2 = rausch(vec2(zeit * 0.4, vLauf.z * 2.1 + 5.0)), strich = smoothstep(0.71 - 0.2 * wild, 0.75 - 0.2 * wild, s1) * smoothstep(0.42, 0.52, s2) * (1.0 - ruhig);
  // Schaum: am Ufer ein Saum, an Steinen ein Kranz, vor dem Damm eine Kante aus Blasen.
  float blasen = rausch(vec2(zeit * 2.6, vLauf.z * 5.5) + 3.0) * 0.55 + rausch(p * 7.0 + uUhr * 0.5) * 0.45;
  float saum = smoothstep(-0.19, -0.03, rand + (rausch(vec2(zeit * 0.9, 2.0) + p * 0.8) - 0.5) * 0.16), am = vArt.x + vArt.z * (1.0 - vArt.y) * (0.75 - 0.3 * uDamm) + wild * 0.3 + vArt.y * uDamm * 0.12;
  float sch = max(step(0.38, saum * (0.45 + 0.75 * blasen)), smoothstep(1.02, 1.08, am + blasen * 0.95)); sch = max(sch, strich);
  // Ringe um jeden, der darin watet.
  for (int i = 0; i < ${FUESSE}; i++) { vec4 f = uFuesse[i]; if (f.w <= 0.0) continue; float d = distance(p, f.xy); if (d > 1.5) continue; float w = fract(d * 1.6 - uUhr * (0.7 + 1.1 * f.z)); sch = max(sch, smoothstep(0.17, 0.1, abs(w - 0.5)) * smoothstep(1.35, 0.35, d) * (0.55 + 0.45 * f.z)); sch = max(sch, smoothstep(0.4, 0.34, d + 0.06 * sin(uUhr * 7.0 + p.x * 9.0)) * 0.8); }
  c = mix(c, ${ton('#fdfffb')}, sch); a = mix(a, 0.94, sch);
  // Wo man flach darüberschaut, spiegelt sich der Himmel; ab und zu blitzt es.
  float flach = 1.0 - abs(normalize(vBlick).y); c = mix(c, ${ton('#d5eef0')}, 0.55 * flach * flach * (1.0 - sch)); a += 0.2 * flach * flach;
  { vec2 z = floor(p / 0.9); vec2 d = fract(p / 0.9) - 0.5 - (w22(z) - 0.5) * 0.6; float an = pow(max(0.0, sin(uUhr * 1.7 + w2(z) * 40.0)), 14.0) * step(0.55, w2(z + 8.0)); float st = max(smoothstep(0.03, 0.0, abs(d.x)) * smoothstep(0.17, 0.0, abs(d.y)), smoothstep(0.03, 0.0, abs(d.y)) * smoothstep(0.17, 0.0, abs(d.x))); c = mix(c, vec3(1.0), st * an); a = max(a, st * an); }
  // Tusche dort, wo Wasser an Land stößt.
  float tinte = smoothstep(0.03 + px, 0.012, abs(rand - 0.02)); c = mix(c, ${ton('#2c6f86')}, tinte * 0.7); a = max(a, tinte * 0.7);
  return vec4(c, min(a, 0.96));
}`;

export function baueWasser(u: Gartenuniformen, _guete: Guete): { netz: Mesh; entsorgen(): void } {
  const stoff = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  // Der freie Blick lässt es stehen, wenn es zwischen Kamera und Figur liegt (freiblick.ts): Um jemanden herum, der darin watet, fehlte es sonst.
  stoff.name = 'flusswasser';
  stoff.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aLauf;\nattribute vec3 aArt;\nuniform float uDamm;\nvarying vec4 vLauf;\nvarying vec3 vArt;\nvarying vec3 vOrt;\nvarying vec3 vBlick;\n${PEGEL_GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLauf = aLauf; vArt = aArt;\ntransformed.y += pegel(aLauf.w, aArt.y);\nvOrt = transformed; vBlick = cameraPosition - transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${MALT}`).replace('#include <map_fragment>', 'diffuseColor = wasser();');
  };
  stoff.customProgramCacheKey = () => 'schuhkarton-flusswasser';
  const netz = new Mesh(form(), stoff);
  netz.name = 'flusswasser';
  netz.raycast = () => {};
  return { netz, entsorgen() { netz.geometry.dispose(); stoff.dispose(); } };
}
