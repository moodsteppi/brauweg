// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/stadt.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Stadt aus gebackenen Kacheln: Gebäude (Fassaden-Shader), Dächer und Boden mit Luftbild + Bodenkarte.
// Kacheln werden um die Kamera nachgeladen und wieder freigegeben.
import { bodenDetail } from './bodendetail.ts';
import * as THREE from 'three';
import { auspacken, grkEntpacken } from '../../../raid-kern/src/kachelformat.ts';
import { Leitung, rang } from './kachelladen.ts';
import type { Kulissenautos } from './kulissenautos.ts';
import type { Truemmer } from './rammen/truemmer.ts';
import { KACHEL, RASTER, kachelName, hoeheVon, type Gelaende } from '../../../raid-kern/src/welt.ts';
import { WAHRZEICHEN_GLSL, WAHRZEICHEN_GRUPPEN, wahrzeichenGruppe, wahrzeichenStil } from './wahrzeichenstil.ts';
import { UEBERGANGSFARBEN } from './uebergangsfarben.ts';
import { HAUSLICHT_GLSL, LATERNEN_GLSL, WANDLICHT_GLSL, fensterFinden, hausLichtUniforms, obenFinden, kachelLicht, kachelLichtWeg, lampenFinden, laternenUniforms, waendeFinden } from './laternen.ts';
import { schilderLaden, schilderMesh } from './schilder.ts';
import { fahnenLaden, fahnenMesh } from './fahnen.ts';
import { INNEN_STREU, INNEN_HIMMEL } from './moebelbild.ts';
import { SCHATTEN_EBENE, FERN_EBENE } from '../grafik/schatten.ts';
import * as R from '../grafik/relief.ts';
export { SCHATTEN_EBENE };
import { DETAIL_KOPF, DETAIL_WAND, DETAIL_FENSTER, detailUniforms } from './hausdetail/shader.ts';
import type { Hausdetail } from './hausdetail/index.ts';
/**
 * Nur in brauweg (23.12.2026): Ordner der Stadtkacheln mit Fassung im Namen. Die Kacheln seit dem 23.12. (GRK2) kann älterer Code
 * nicht lesen, und Bilder hält der Browser bis zu einer Stunde vor – unter dem alten Namen träfen neuer Code und alte Kacheln
 * aufeinander. Ändern sich Format oder Inhalt wieder, bekommt der Ordner eine neue Nummer (3: Bauformen, 36 Kacheln neu gebacken;
 * 4: Weender Straße und Markt nach Foto, 3_5, 3_6 und 3_7 neu gebacken; 5: Barfüßerstraße, Theaterstraße und Carré nach Foto,
 * 119 Kacheln neu gebacken).
 */
const KACHELORDNER = 'kacheln5';
const SCHATTEN_STELLVERTRETER = typeof location === 'undefined' || !location.search.includes('ohneschattenstellvertreter');

/** hausdetail: aufgewertete Häuser (hausdetail/index.ts) */
export interface StadtOptionen { radius: number; fein: number; schatten: boolean; kulisse?: Kulissenautos; hausdetail?: Hausdetail; truemmer?: () => Truemmer | undefined; /** Kacheln gleichzeitig in Arbeit (3) */ zugleich?: number }

const texLader = new THREE.TextureLoader();
function ladeTex(url: string, farbe = true, nah = false): Promise<THREE.Texture> {
  return new Promise((ok, fehl) => texLader.load(url, (t) => {
    if (farbe) t.colorSpace = THREE.SRGBColorSpace;
    if (nah) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
    else t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    ok(t);
  }, undefined, fehl));
}

// ---------------------------------------------------------------------------
// Fassaden: Fenster, Türen, Fachwerk, Läden aus Wandkoordinaten (u längs, v hoch, L Wandlänge)
// ---------------------------------------------------------------------------
/** Zeit für bewegte Teile der Fassaden (Fahnen wehen), wird in der Spielschleife hochgezählt */
export const FASSADEN_ZEIT = { value: 0 };
// 12.12.: zwei Fassungen. Der Wahrzeichen-Teil (~88 KB GLSL) ließ den D3D11-Übersetzer (FXC) unter Windows minutenlang hängen –
// bei Robin weißes Bild bzw. Absturz beim Laden (Testbrowser: ohne den Teil 5 s statt Absturz nach ~100 s). Normale Häuser bekommen
// jetzt ein schlankes Programm, nur die Dreiecke der Wahrzeichen (art > 15) das große; die Kacheln teilen die Wände in zwei Gruppen.
/** Rauschtabelle für den Fassaden-Shader: Texel (x, y) = h21(x, y) wie im Shader, wiederholt, bilinear */
let rauschTex: THREE.DataTexture | null = null;
function rauschTabelle() {
  if (rauschTex) return rauschTex;
  const n = 256, d = new Uint8Array(n * n), fr = (x: number) => x - Math.floor(x);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let px = fr(x * 0.1031), py = fr(y * 0.103);
    const k = px * (py + 33.33) + py * (px + 33.33); px += k; py += k;
    d[y * n + x] = Math.round(fr((px + py) * px) * 255);
  }
  rauschTex = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  rauschTex.wrapS = rauschTex.wrapT = THREE.RepeatWrapping;
  rauschTex.magFilter = rauschTex.minFilter = THREE.LinearFilter;
  rauschTex.generateMipmaps = false; rauschTex.needsUpdate = true;
  return rauschTex;
}
/** 22.12.: offene Fenster der Verstecke in Fassade und Innenwand (versteckbild.ts setzt sie): A = Mitte x, y, z und halbe Breite,
 *  B = Richtung nach innen (x, z), halbe Höhe */
export const WANDLOCH = { zahl: { value: 0 }, a: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, b: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) } };
const LOCH_KOPF = 'uniform int uLochN; uniform vec4 uLochA[6]; uniform vec4 uLochB[6];';
const lochGlsl = (p: string) => `#include <clipping_planes_fragment>
for (int li = 0; li < 6; li++) { if (li >= uLochN) break; vec3 ld = ${p} - uLochA[li].xyz;
  if (abs(ld.y) < uLochB[li].z && abs(dot(ld.xz, uLochB[li].xy)) < 0.4 && abs(dot(ld.xz, vec2(-uLochB[li].y, uLochB[li].x))) < uLochA[li].w) discard; }`;
const lochUniforms = (u: Record<string, { value: unknown }>) => { u.uLochN = WANDLOCH.zahl; u.uLochA = WANDLOCH.a; u.uLochB = WANDLOCH.b; };
const PARALLEL = Math.max(1, Math.min(4, Math.floor(((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) / 3)));
/** Geländehöhen (gelaende.json, 25-m-Raster) für die Fassaden: Tags und Plakate sitzen über dem Boden vor der Wand, nicht über dem tiefsten Hauspunkt */
const GELAENDE_KARTE = { hoehen: { value: null as THREE.DataTexture | null }, raster: { value: new THREE.Vector4(0, 0, 25, 2) } };
function gelaendeKarte(g: Gelaende) {
  const t = GELAENDE_KARTE.hoehen.value = new THREE.DataTexture(new Float32Array(g.h), g.n, g.n, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true;
  GELAENDE_KARTE.raster.value.set(g.e0, g.n0, g.zelle, g.n);
}
/** wz: 0 = normale Häuser (ohne Wahrzeichen-Code), 1–4 = Wahrzeichen-Gruppe (siehe wahrzeichenGruppe) */
/** Echte Haustüren einer Kachel aus den gebackenen Türrahmen (backen.ts: je Tür zwei Pfosten, Sturz, Schwelle als Quader mit art % 4 = 3).
 *  x/z Mitte in Weltmaßen, (ux, uz) entlang der Wand, halbe lichte Breite, Oberkante der Öffnung und Fußboden dahinter. */
export interface EchteTuer { x: number; z: number; ux: number; uz: number; hb: number; oben: number; boden: number }
const QUADER = 30; // 5 Seiten zu 2 Dreiecken
export function tuerenAusRahmen(art: ArrayLike<number>, pos: ArrayLike<number>, idx: ArrayLike<number>): EchteTuer[] {
  const ecken: number[] = []; for (let d = 0; d < idx.length; d += 3) if (art[idx[d]] % 4 === 3) ecken.push(idx[d], idx[d + 1], idx[d + 2]);
  const kasten = (q: number) => {
    const m = [0, 0], y = [Infinity, -Infinity], orte = new Map<string, [number, number]>();
    for (let e = q; e < q + QUADER; e++) { const i = ecken[e] * 3; y[0] = Math.min(y[0], pos[i + 1]); y[1] = Math.max(y[1], pos[i + 1]); orte.set(`${pos[i].toFixed(2)},${pos[i + 2].toFixed(2)}`, [pos[i], pos[i + 2]]); }
    for (const [x, z] of orte.values()) { m[0] += x / orte.size; m[1] += z / orte.size; }
    return { x: m[0], z: m[1], y0: y[0], y1: y[1] };
  };
  const aus: EchteTuer[] = [];
  for (let q = 0; q + 4 * QUADER <= ecken.length;) {
    const [a, b, sturz, schwelle] = [0, 1, 2, 3].map((k) => kasten(q + k * QUADER)), lang = Math.hypot(b.x - a.x, b.z - a.z);
    const mitte = (k: { x: number; z: number }) => Math.hypot(k.x - (a.x + b.x) / 2, k.z - (a.z + b.z) / 2) < 0.05;
    if (lang > 0.8 && lang < 3 && Math.abs(a.y1 - b.y1) < 0.03 && Math.abs(sturz.y1 - sturz.y0 - 0.1) < 0.03 && mitte(sturz) && mitte(schwelle) && schwelle.y1 < sturz.y0 - 1) {
      aus.push({ x: sturz.x, z: sturz.z, ux: (b.x - a.x) / lang, uz: (b.z - a.z) / lang, hb: lang / 2, oben: sturz.y0, boden: schwelle.y1 }); q += 4 * QUADER;
    } else q += QUADER;
  }
  return aus;
}
/** Je Wandecke die echten Türen ihrer Wand in cm: u der ersten und zweiten Tür (gleich, wenn nur eine), halbe Breite, Fußboden über dem
 *  Wandfuß. Halbe Breite 0 = keine Tür. null, wenn keine Wand der Kachel betroffen ist (dann spart sich die Kachel das Attribut). */
export function tuerLagen(tueren: readonly EchteTuer[], pos: ArrayLike<number>, nor: ArrayLike<number>, fass: ArrayLike<number>, art: ArrayLike<number>): Int16Array | null {
  let aus: Int16Array | null = null;
  if (tueren.length) for (let i = 0; i < pos.length; i += 3) {
    if (art[i / 3] > 15.5 || Math.abs(nor[i + 1]) > 0.1) continue;
    const nx = nor[i], nz = nor[i + 2], L = fass[i + 2] % 5000, fuss = pos[i + 1] - fass[i + 1];
    for (const t of tueren) {
      const dx = t.x - pos[i], dz = t.z - pos[i + 2], weit = dx * nx + dz * nz;
      if (weit > 0.12 || weit < -0.3 || Math.abs(t.ux * nz - t.uz * nx) < 0.98) continue; // nicht in dieser Wandebene (Erdgeschossplatten stehen bis 20 cm vor)
      const u = fass[i] + dx * nz - dz * nx; // u läuft im Shader entlang (n.z, −n.x), siehe vWand
      if (u < t.hb || u > L - t.hb || t.oben < fuss + 1 || t.boden > fuss + 3) continue;
      aus ??= new Int16Array((pos.length / 3) * 4);
      const o = (i / 3) * 4, c = Math.round(u * 100);
      if (!aus[o + 2]) { aus[o] = aus[o + 1] = c; aus[o + 2] = Math.round(t.hb * 100); aus[o + 3] = Math.max(0, Math.round((t.boden - fuss) * 100)); }
      else aus[o + 1] = c;
    }
  }
  return aus;
}

// Kerzenlicht im aufgewerteten Fenster nach derselben Hausauswahl wie überall (der Baustein selbst ließ in jedem Haus 7 % der Fenster brennen)
const KERZE_ALT = 'float kerze = step(0.93, licht) * uNacht;';
/** Glas an Wahrzeichen und Fotohäusern: dieselbe Hausauswahl wie überall (vorher leuchtete dort nachts jede fünfte bis zweite Scheibe) */
export const WAHRZEICHEN_NACHT = `
if (rau < 0.3 && uNacht > 0.0) leuchten = hausAn(vStil.w) ? hausSchein(vStil.w) * min(1.0, leuchten.r * 1.6) : vec3(0.0);`;
/** Fotohäuser: brennt im Haus etwas, dann hinter gut der Hälfte der Scheiben (vorher ein Fünftel, dafür in jedem Haus) */
export const SCHEIBE_ALT = 'step(0.8, h21(floor(vec2(gu * 0.4, sohle)) + s * 31.0))';
const SCHEIBE_NEU = 'step(0.45, h21(floor(vec2(gu * 0.4, sohle)) + s * 31.0))';

// Endzeit an gewöhnlichen Häusern (Fotohäuser und Wahrzeichen bleiben sauber): jedes Haus verschieden stark, fleckig statt überall.
// Brandhäuser: jedes siebte, darin einzelne ausgebrannte Fenster mit Rußfahne darüber; dort brennt nachts nie Licht.
const BRAND_FENSTER = `
    if (brandHaus && spalte) {
      for (int k = 0; k < 2; k++) { // eigenes Geschoss und das darunter: die Fahne reicht ins nächste
        float st = stock - float(k); if (st < 0.0 || h21(vec2(iu * 5.1 + st * 3.7, s * 29.0)) < 0.58) continue;
        if (k == 0 && drin) { farbe = vec3(0.012, 0.011, 0.010) + 0.03 * step(abs(ruG), 0.03) * step(0.5, h21(vec2(iu, st + s))); rau = 0.96; leuchten = vec3(0.0); dMat = 0; }
        float hoch = v - st * geschoss - sohle - hh, q = abs(ru) + 0.35 * (rauschen(vec2(u * 1.7, v * 0.9 + s * 9.0)) - 0.5);
        russ = max(russ, smoothstep(b * 0.62 + 0.45 + 0.1 * hoch, b * 0.35, q) * smoothstep(-0.7, 0.05, hoch) * smoothstep(3.4, 0.2, hoch));
      }
      if (rahmen && !drin && h21(vec2(iu * 5.1 + stock * 3.7, s * 29.0)) >= 0.58) russ = max(russ, 0.75);
    }`;
const ENDZEIT_WAND = `
  float glasW = dMat == 10 ? 1.0 : 0.0;
  if (!foto && !fwFoto && !fwFarbe && !amt) {
    float dreck = 0.45 + 0.55 * fract(vStil.w * 255.0 * 0.381966 + 0.2), hochT = traufH > 2.5 ? smoothstep(traufH * 0.25, traufH, v) : 0.4;
    float gross = rauschen(vec2(wu * 0.31 + s * 40.0, v * 0.24 + s * 7.0)), fahne = rauschen(vec2(wu * 2.3 + s * 11.0, v * 0.13)), fein = rauschen(vec2(wu * 6.0, v * 1.1));
    float m = 0.9 * smoothstep(0.46, 0.80, gross) + 1.0 * smoothstep(0.44, 0.78, fahne) * (0.25 + 0.75 * hochT) + 0.6 * smoothstep(1.5, 0.0, v + 1.1 * gross);
    m = clamp(m * (0.75 + 0.5 * fein) * dreck, 0.0, 1.0) * (1.0 - 0.65 * glasW);
    farbe *= mix(vec3(1.0), vec3(0.33, 0.29, 0.235), m); rau = mix(rau, 0.95, m * 0.8);
  }
  farbe = mix(farbe, vec3(0.022, 0.020, 0.018), clamp(russ, 0.0, 1.0) * 0.92); rau = mix(rau, 0.96, russ);
  // Verdeckung: unter der Traufe und am Wandfuß kommt weniger Himmel an (Traufhöhe ist ganzzahlig gespeichert, daher + 0,5)
  farbe *= (traufH > 2.5 && !giebelW ? 1.0 - 0.45 * smoothstep(1.5, 0.1, traufH + 0.5 - v) : 1.0) * (1.0 - 0.3 * exp(-max(v, 0.0) * 2.2));`;
export const FENSTER_DETAIL = DETAIL_FENSTER.replace(KERZE_ALT, 'float kerze = licht > 0.45 && hausAn(vStil.w) ? uNacht * dot(hausSchein(vStil.w), vec3(0.6, 0.6, 0.0)) : 0.0;')
  .replace('fen, tag * 1.15, 0.0);', 'fen, tag * 1.15, kerze * 1.4);');

export function fassadenMaterial(nacht: { value: number }, wz = 0, detail = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  m.customProgramCacheKey = () => `fass-${wz}${detail ? '-hausdetail' : ''}`;
  m.onBeforeCompile = (sh) => {
    if (!wz) { sh.uniforms.uUeber = { value: UEBERGANGSFARBEN }; sh.uniforms.uGelH = GELAENDE_KARTE.hoehen; sh.uniforms.uGelR = GELAENDE_KARTE.raster; }
    sh.uniforms.uNacht = nacht; sh.uniforms.tRausch = { value: rauschTabelle() }; sh.uniforms.tRelief = { value: R.reliefTafel() }; lochUniforms(sh.uniforms); laternenUniforms(sh.uniforms); hausLichtUniforms(sh.uniforms, FASSADEN_ZEIT); if (detail) detailUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', (detail ? '#include <common>\nattribute vec4 loch; varying vec4 vLoch;' : wz ? '#include <common>' : '#include <common>\nattribute vec4 tuer; varying vec4 vTuer;') + '\nattribute vec3 fass; attribute vec4 stil; attribute float art;\nvarying vec3 vFass; varying vec4 vStil; varying float vArt; varying vec3 vHausW;' + (wz ? '' : '\nflat varying vec3 vWand; // Lage von u = 0 auf der Weltachse längs der Wand, Wandnormale x/z'))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFass = fass; vStil = stil; vArt = art;' + (detail ? ' vLoch = loch;' : wz ? '' : ' vTuer = tuer * 0.01;'))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvHausW = (modelMatrix * vec4(transformed, 1.0)).xyz;' + (wz ? '' : '\n{ vec2 wn = normalize(normal.xz + vec2(0.0, 1e-9)); vWand = vec3(abs(wn.y) >= abs(wn.x) ? vHausW.x - wn.y * fass.x : vHausW.z + wn.x * fass.x, wn); }'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', lochGlsl('vHausW'))
      .replace('#include <common>', `#include <common>
${LOCH_KOPF}${LATERNEN_GLSL}${WANDLICHT_GLSL}${HAUSLICHT_GLSL}
uniform float uNacht; uniform sampler2D tRelief;${wz ? '' : ` uniform vec3 uUeber[${UEBERGANGSFARBEN.length}];`}
varying vec3 vFass; varying vec4 vStil; varying float vArt; varying vec3 vHausW;${wz || detail ? '' : ' varying vec4 vTuer;'}${wz ? '' : `
flat varying vec3 vWand; uniform highp sampler2D uGelH; uniform vec4 uGelR;
float gelHoehe(vec2 w) { // wie hoeheVon (welt.ts), ohne Wall
  vec2 q = vec2(w.x - uGelR.x, -w.y - uGelR.y) / uGelR.z; ivec2 i = clamp(ivec2(floor(q)), ivec2(0), ivec2(int(uGelR.w) - 2)); q = clamp(q - vec2(i), 0.0, 1.0);
  return mix(mix(texelFetch(uGelH, i, 0).r, texelFetch(uGelH, i + ivec2(1, 0), 0).r, q.x), mix(texelFetch(uGelH, i + ivec2(0, 1), 0).r, texelFetch(uGelH, i + ivec2(1), 0).r, q.x), q.y);
}
float strecke(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0.0, 1.0)); }`}
uniform sampler2D tRausch;
float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
// 12.12.: Rauschen aus einer 256²-Tabelle (Texel = h21 des Gitterpunkts) statt vier h21 je Aufruf – bei ~140 Aufrufen halbiert das die
// Übersetzungszeit unter FXC. Die Glättung (smoothstep) passiert vor dem bilinearen Filtern, also gleiches Rauschen, Periode 256.
float rauschen(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return textureLod(tRausch, (i + f + 0.5) / 256.0, 0.0).r; }
${WAHRZEICHEN_GLSL}
${detail ? DETAIL_KOPF : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
vec3 leuchten = vec3(0.0); ${R.FASSADE_VORHER}
// hausdetail: Werkstoff (0 keiner, 1 Putz, 2 Backstein, 3 Naturstein, 4 Holz, 5 Beton/Platte, 6 Metall, 10 Glas, 11 Fensterrahmen) und
// Normale im Wandsystem (x längs u, y hoch, z nach außen), wirkt in <normal_fragment_maps>
int dMat = 1; vec3 dN = vec3(0.0, 0.0, 1.0), dT = vec3(1.0, 0.0, 0.0), dB = vec3(0.0, 1.0, 0.0), dA = vec3(0.0, 0.0, 1.0);
{
  float u = vFass.x, v = vFass.y, L = mod(vFass.z, 5000.0), s = vStil.w; bool giebelW = mod(vFass.z, 10000.0) > 4999.0; // Giebelwand ohne waagerechte Traufe
  float traufH = floor(vFass.z / 10000.0); // 12.12.: Traufhöhe über Boden in m (0 = unbekannt, z. B. Wahrzeichen)
  // 12.12. abends (Robin: Standardhäuser detaillierter, offen „Fenster ohne echte Tiefe“): Blickrichtung in Fassadenkoordinaten.
  // Gradienten von u/v aus den Bildschirmableitungen (vor jeder Verzweigung), dann Versatz je Meter Tiefe hinter der Wand
  vec3 dpx = dFdx(vHausW), dpy = dFdy(vHausW);
  vec3 nF = cross(dpx, dpy), Vw = normalize(cameraPosition - vHausW);
  nF = normalize(dot(nF, Vw) < 0.0 ? -nF : nF);
  vec3 dpyP = cross(dpy, nF), dpxP = cross(nF, dpx);
  float detF = dot(dpx, dpyP);
  vec3 gU = (dpyP * dFdx(vFass.x) + dpxP * dFdy(vFass.x)) / detF, gV = (dpyP * dFdx(vFass.y) + dpxP * dFdy(vFass.y)) / detF;
  float cosV = max(0.3, dot(Vw, nF));
  float parU = clamp(-dot(gU, Vw) / cosV, -3.0, 3.0), parV = clamp(-dot(gV, Vw) / cosV, -3.0, 3.0);
  if (abs(detF) < 1e-12) { parU = 0.0; parV = 0.0; }
  else { dT = gU / max(length(gU), 1e-6); dB = gV / max(length(gV), 1e-6); dA = nF; }
${detail ? `  { // hausdetail: Achsen aus der Wandnormale statt aus den Bildschirmableitungen – die rauschten, Fensterkanten fransten und Glanz grieselte
    vec3 dn = vNormal * mat3(viewMatrix); dn = normalize(vec3(dn.x, 0.0, dn.z)); if (dot(dn, dA) < 0.0) dn = -dn;
    vec3 dt = vec3(dn.z, 0.0, -dn.x); dT = dot(dt, dT) < 0.0 ? -dt : dt; dB = vec3(0.0, 1.0, 0.0); dA = dn; nF = dn;
    cosV = max(0.3, dot(Vw, nF)); parU = clamp(-dot(dT, Vw) / cosV, -3.0, 3.0); parV = clamp(-dot(dB, Vw) / cosV, -3.0, 3.0);
  }` : ''}
  float art = floor(vArt + 0.5);
  vec3 farbe = vec3(0.5); float rau = 0.92;
  if (art > 15.5) {
${wz > 0 ? wahrzeichenStil(wz).replace(SCHEIBE_ALT, SCHEIBE_NEU) + WAHRZEICHEN_NACHT : `farbe = art == 49.0 || art == 50.0 || art == 51.0 || art == 67.0 || art == 68.0 || art == 90.0 ? vStil.rgb : uUeber[int(min(art, ${UEBERGANGSFARBEN.length - 1}.0))];`}
  } else { //HAUS
  bool fw = mod(art, 2.0) > 0.5, laden = mod(floor(art / 2.0), 2.0) > 0.5, neben = mod(floor(art / 4.0), 2.0) > 0.5; bool echt = mod(floor(art / 8.0), 2.0) > 0.5;
  // 12.12. spät: Epoche aus OSM-Baujahr (backen.ts, niedrigstes Bit von Rot/Grün): 2 = 1945–1989 schlicht, 3 = ab 1990 modern
  float epo = mod(floor(vStil.r * 255.0 + 0.5), 2.0) + 2.0 * mod(floor(vStil.g * 255.0 + 0.5), 2.0);
  // 12.12. abends (Fotos strasse_*.jpg: schmale Häuser, jedes anders; bei uns oft 20–40 m lange LoD2-Blöcke mit einem Stil): lange
  // Putzwände (über 14 m) in Hausabschnitte von ~9 m teilen – je Abschnitt eigener Stil-Samen (Fenstertakt, Fensterform, Schmuck,
  // Läden) und eigene Putzfarbe, dazwischen Fuge und Fallrohr; Abschnitt 0 bleibt wie bisher. Gleiche Rechnung im Backen
  // (backen.ts, Verdachungen). Nicht Fachwerk, Nebengebäude, Blöcke (Traufe > 13,5 m), Raster, Backstein
  float segI = 0.0, russ = 0.0; bool brandHaus = false;
  // 22.12.: Haus nach der Fotoserie (backen.ts, haeuser_foto.ts) – Farbe und Schmuck stehen fest, nichts wird dazugewürfelt
  bool foto = !fw && !neben && s <= 0.998 && vStil.b >= 0.02 && epo > 0.5 && epo < 1.5;
  float fotoArt = foto ? mod(floor(vStil.b * 255.0 + 0.5), 4.0) : -1.0; // 0 schlicht, 1 Klappläden, 2 Gesimse, 3 Sandstein
  bool zerlegt = !fw && !neben && L > 14.0 && traufH <= 13.5 && s <= 0.998 && vStil.b >= 0.02 && epo < 0.5;
  if (zerlegt) {
    float segN = floor(L / 9.0 + 0.5), segL = L / segN;
    segI = min(segN - 1.0, floor(u / segL));
    u -= segI * segL; L = segL;
    if (segI > 0.5) s = min(254.0, floor(fract(s + segI * 0.6180339) * 255.0 + 0.5)) / 255.0;
  }
  // Fachwerk: gleiche Abschnitte, aber nur Farbe (Balken, Gefach) und ein Eckständer an der Grenze – Raster bleibt, damit
  // Schwellen und Knaggen aus dem Backen passen
  bool fwFoto = fw && !neben && vStil.r < 0.02; // Haus mit Farben vom Foto (backen.ts FACHWERK_FOTO)
  bool fwGiebel = fwFoto && vStil.r > 0.012; // Rathausgiebel: helles Gefach, graubraunes Holz, keine Fensterreihe
  float fwNr = floor(vStil.r * 255.0 + 0.5); // 6 … 20: Fachwerk mit Balken- und Gefachfarbe vom Foto
  bool fwFarbe = fw && !neben && fwNr > 5.5 && fwNr < 21.0;
  const vec3 HOLZ_P[8] = vec3[8](vec3(0.27, 0.06, 0.055), vec3(0.2, 0.095, 0.07), vec3(0.22, 0.145, 0.095), vec3(0.082, 0.077, 0.076), vec3(0.36, 0.36, 0.34), vec3(0.1, 0.155, 0.12), vec3(0.19, 0.24, 0.31), vec3(0.17, 0.31, 0.4));
  const vec3 GEFACH_P[8] = vec3[8](vec3(0.92, 0.91, 0.88), vec3(0.88, 0.82, 0.68), vec3(0.88, 0.76, 0.48), vec3(0.87, 0.73, 0.69), vec3(0.74, 0.75, 0.74), vec3(0.67, 0.75, 0.63), vec3(0.72, 0.52, 0.31), vec3(0.56, 0.24, 0.19));
  brandHaus = !foto && !fwFoto && !fwFarbe && !neben && s <= 0.998 && fract(s * 83.7) < 0.15 && !hausAn(vStil.w);
  float segFw = 0.0, segUfw = u, segLfw = L;
  if (fw && !neben && L > 14.0 && !fwFarbe) { float nfw = floor(L / 9.0 + 0.5); segLfw = L / nfw; segFw = min(nfw - 1.0, floor(u / segLfw)); segUfw = u - segFw * segLfw; }
  const vec3 PUTZ_P[12] = vec3[12](vec3(0.93, 0.89, 0.8), vec3(0.94, 0.93, 0.9), vec3(0.9, 0.66, 0.55), vec3(0.94, 0.76, 0.56), vec3(0.95, 0.88, 0.62), vec3(0.88, 0.72, 0.45),
    vec3(0.86, 0.66, 0.64), vec3(0.74, 0.8, 0.68), vec3(0.85, 0.76, 0.62), vec3(0.8, 0.8, 0.78), vec3(0.92, 0.84, 0.72), vec3(0.7, 0.4, 0.32));
  vec3 hausF = segI > 0.5 ? PUTZ_P[int(floor(fract(s * 37.3) * 12.0))] : vStil.rgb;
  // Rauschen aus der Weltlage statt u: läuft über Facettenkanten runder Bauten ohne Streifen
  float wu = (vHausW.x - vHausW.z) * 0.7071;
  vec3 putz = hausF * (0.86 + 0.11 * (rauschen(vec2(vHausW.x, v) * 1.3) + rauschen(vec2(vHausW.z, v) * 1.3))) * (0.94 + 0.03 * (rauschen(vec2(vHausW.x, v) * 7.0) + rauschen(vec2(vHausW.z, v) * 7.0)));
  putz *= mix(0.6, 1.0, smoothstep(0.0, 1.4, v));
  putz *= 1.0 - 0.12 * smoothstep(0.6, 1.0, rauschen(vec2(wu * 0.4, v * 0.15 + s * 9.0))); // Regenschlieren
  farbe = putz; rau = 0.92;
  // Backstein (Merker: Blau der Hausfarbe = 0, aus OSM building:material=brick): Läuferverband 0,25 x 0,075 m, helle Fugen
  bool ziegel = vStil.b < 0.02;
  if (ziegel) {
    float zr = floor(v / 0.075), zu = (u + mod(zr, 2.0) * 0.125) / 0.25, zs = floor(zu);
    float fuge = max(step(fract(v / 0.075), 0.14), step(fract(zu), 0.05));
    vec3 stein = vec3(vStil.r, vStil.g, vStil.g * mix(0.78, 0.5, smoothstep(0.5, 0.72, vStil.g / vStil.r))) * (0.82 + 0.3 * h21(vec2(zs, zr) + s * 31.0));
    farbe = mix(stein, vec3(0.5, 0.46, 0.41), fuge) * mix(0.7, 1.0, smoothstep(0.0, 1.4, v)); rau = 0.88; dMat = 2; // 22.12.: Fugen dunkler, die Wand war aus der Ferne rosa
  }
  // 12.12. (Foto strasse_barfuesser.jpg, Mitte): Gründerzeit-Häuser aus Sandsteinquadern (rötlich oder gelblich), feine Fugen
  // 12.12.: hohe Blöcke (Traufe über 13,5 m, aus dem Backen) = Nachkriegsbauten: schlicht, liegende Fenster, Brüstungsbänder
  bool block = (traufH > 13.5 || epo > 1.5) && !foto && !fw && !neben && !ziegel && s <= 0.998;
  // ab 1990: glatter Putz oder Fassadenplatten, große Fenster ohne Sprossen, dunkle Rahmen, teils bodentief mit Glasbrüstung
  bool modern = block && epo > 2.5, bodentief = modern && fract(s * 61.3) < 0.4, platten = modern && fract(s * 47.1) < 0.5;
  bool sandstein = foto ? fotoArt > 2.5 : !ziegel && !fw && !neben && !block && fract(s * 71.7) < 0.12 && s < 0.998;
  if (sandstein) {
    float zr = floor(v / 0.38), zu = (u + mod(zr, 2.0) * 0.45) / 0.9, zs = floor(zu);
    vec3 st = hausF; // eigene Hausfarbe (teils aus Fotos gemessen) bleibt, nur als Quaderwerk
    putz = st * (0.88 + 0.14 * h21(vec2(zs, zr) + s * 17.0)) * (0.92 + 0.1 * rauschen(vec2(u, v) * 5.0));
    farbe = putz * ((fract(v / 0.38) < 0.04 || fract(zu) < 0.015) ? 0.8 : 1.0); rau = 0.85; dMat = 3;
  }
  float geschoss = 3.0 + s * 0.5;
  // 12.12. früh: Stilwert 255 = Rasterfassade eines Nachkriegs-Geschäftshauses (Foto marktplatz.jpg rechts): helle Steinpfeiler im
  // 1,4-m-Takt, durchgehende Brüstungsbänder, dazwischen breite dunkle Fenster mit Mittelpfosten; Erdgeschoss bleibt Laden
  bool rasterF = s > 0.998 && !fw && !neben;
  if (rasterF) geschoss = 3.4;
  bool amt = rasterF && epo > 0.5 && epo < 1.5; // öffentliche Bauten aus dem Backen: vier Spielarten der Rasterfassade
  float amtV = fract(floor(vStil.b * 255.0 + 0.5) * 0.137);
  if (amt && traufH > 2.5) geschoss = traufH / max(1.0, floor(traufH / 3.6 + 0.35));
  if (block && traufH > 2.5) geschoss = traufH / max(1.0, floor(traufH / 2.85 + 0.35)); // Erker u. Ä. ohne Traufe (0): Standardgeschoss // ganze Geschosse bis zur Traufe (2,7–3,1 m)
  float abstand = 2.5 + fract(s * 7.3) * 1.2;
  float fb = 1.05 + fract(s * 3.1) * 0.35, fh = 1.45 + fract(s * 5.7) * 0.25;
  // 22.12.: Fachwerk-Obergeschosse – Fenster sitzen genau zwischen zwei Ständern (vorher eigenes Raster quer darüber), jedes zweite
  // Feld oder zwei von drei, nie im Strebenfeld am Hausende. Knaggen und Schwellen aus dem Backen liegen auf demselben Raster
  float fwK = 0.0, fwRu = 0.0; bool fwFen = false;
  if (fw && !fwFoto && !neben) {
    float fk = u / 1.25 + s - 0.075; fwK = floor(fk); fwRu = (fract(fk) - 0.5) * 1.25;
    float mitte = (fwK + 0.575 - s) * 1.25, ms = segUfw - u + mitte, per = fract(s * 23.7) < 0.45 ? 3.0 : 2.0, mm = mod(fwK + floor(fract(s * 31.1) * per), per);
    fwFen = ms > (segLfw > 5.5 ? 1.35 : 0.6) && ms < segLfw - (segLfw > 5.5 ? 1.35 : 0.6) && (per < 2.5 ? mm < 0.5 : mm > 0.5);
  }
  if (fw) {
    float fv = fract(v / geschoss);
    float balkenH = step(fv, 0.06) + step(0.94, fv);
    float staender = step(fract(u / 1.25 + s), 0.15) + step(abs(fv - 0.3), 0.028);
    if (!fwFoto && !neben && v > geschoss && fv > 0.4) staender += step(abs(fv - (fwFen ? 0.79 : 0.62)), 0.024); // Sturz- und Zwischenriegel
    // 12.12. (Foto strasse_langegeismar.jpg): statt Zickzack durch jedes Feld ruhige Gefache – Andreaskreuz oder Fußstrebe nur in
    // einzelnen Brüstungsfeldern, an den Hausenden je eine lange Strebe über das ganze Geschoss
    float fb2 = u / 1.25 + s, bu = fract(fb2), bt = clamp((fv - 0.06) / 0.24, 0.0, 1.0);
    float hb = h21(vec2(floor(fb2), floor(v / geschoss) + s * 13.0));
    float streb = 0.0;
    if (fv > 0.06 && fv < 0.3) {
      if (hb < 0.3) streb = step(abs(bu - 0.1 - bt * 0.8), 0.05) + step(abs(bu - 0.9 + bt * 0.8), 0.05);
      else if (hb < 0.5) streb = step(abs(bu - 0.1 - bt * 0.8), 0.05);
    }
    if ((segUfw < 1.25 || segUfw > segLfw - 1.25) && fv > 0.06 && fv < 0.94) {
      float lt = (fv - 0.06) / 0.88, lu = segUfw < 1.25 ? segUfw / 1.25 : (segLfw - segUfw) / 1.25;
      streb += step(abs(lu - 0.12 - lt * 0.76), 0.06);
    }
    float balken = clamp(balkenH + staender + streb, 0.0, 1.0);
    float gt = fract(s * 5.3 + segFw * 0.29);
    vec3 gefachF = fwFarbe ? GEFACH_P[int(floor(vStil.g * 127.5 + 0.5))] : fwFoto ? vec3(0.92, 0.9, 0.85) : segFw < 0.5 ? vec3(0.9, 0.86, 0.78) : gt < 0.4 ? vec3(0.92, 0.9, 0.84) : gt < 0.6 ? vec3(0.92, 0.84, 0.62) : gt < 0.8 ? vec3(0.9, 0.77, 0.71) : vec3(0.82, 0.83, 0.8);
    vec3 gefach = gefachF * (0.9 + 0.1 * rauschen(vec2(u, v) * 3.0));
    if (segFw > 0.5 && segUfw < 0.24) balken = 1.0; // Eckständer an der Hausgrenze
    float ht = fract(fract(s * 17.3) + segFw * 0.381);
    vec3 holz = (fwFarbe ? HOLZ_P[int((fwNr - 5.5) * 0.5)] : fwGiebel ? vec3(0.27, 0.21, 0.165) : fwFoto ? vec3(0.235, 0.058, 0.058) : ht < 0.3 ? vec3(0.27, 0.085, 0.07) : ht < 0.6 ? vec3(0.22, 0.145, 0.095) : ht < 0.82 ? vec3(0.13, 0.12, 0.115) : vec3(0.35, 0.32, 0.275)) * (0.8 + 0.3 * rauschen(vec2(u * 6.0, v)));
    farbe = mix(gefach, holz, balken); dMat = balken > 0.5 ? 4 : 1;
  }
  if (!fw && !neben) {
    // Sockel aus Sandstein/Naturstein, Stockwerksgesims als feines Band
    if (v < 0.55) { farbe = mix(vec3(0.5, 0.45, 0.4), vec3(0.62, 0.42, 0.36), step(0.5, fract(s * 9.1))) * (0.85 + 0.2 * rauschen(vec2(u, v) * 3.0)); rau = 0.9; dMat = 3; }
    if (modern && v < 0.55) { farbe = vec3(0.24, 0.25, 0.26) * (0.9 + 0.1 * rauschen(vec2(u, v) * 3.0)); dMat = 5; }
    float gv = mod(v, geschoss);
    // 11.12.: Foto weender.jpg – Gesimsbänder hell und kräftig (vorher 0,16 m in Putzfarbe, aus Straßenentfernung unsichtbar)
    vec3 gesimsF = ziegel ? vec3(0.86, 0.8, 0.68) : (dot(putz, vec3(0.33)) > 0.72 ? putz * vec3(0.93, 0.91, 0.86) : mix(putz, vec3(0.94, 0.91, 0.85), 0.55));
    if (!modern && v > geschoss * 0.9 && (fract(s * 5.3) > 0.35 || ziegel) && gv < 0.24) farbe = gesimsF * (gv < 0.06 ? 0.62 : gv > 0.2 ? 1.1 : 1.0); // Backstein: Sandsteingesims
  }
  // 12.12. (Robin: Standardhäuser detaillierter; Fotos strasse_*.jpg): Eckquaderung an Putzhäusern (Läufer/Binder im Wechsel,
  // Sandstein oder hellerer Putz) und genutetes Erdgeschoss (Bossenputz) an Häusern ohne Laden
  if (!fw && !neben && !ziegel && !rasterF && !block && !foto && v > 0.55) {
    if (fract(s * 37.9) < 0.45) {
      float lage = floor((v - 0.55) / 0.42), lv = fract((v - 0.55) / 0.42), qb = mod(lage, 2.0) < 0.5 ? 0.62 : 0.38;
      float ue = min(u, L - u);
      if (ue < qb && L > 4.0) {
        vec3 qf = fract(s * 41.7) < 0.5 ? vec3(0.66, 0.58, 0.48) : mix(putz, vec3(0.95, 0.93, 0.88), 0.5);
        farbe = qf * (0.9 + 0.12 * rauschen(vec2(u, v) * 4.0)) * ((lv < 0.07 || ue > qb - 0.04) ? 0.62 : 1.0); rau = 0.85; dMat = 3;
      }
    }
    if (!laden && fract(s * 19.3) < 0.3 && v < geschoss - 0.3 && v > 0.55) {
      float nv = fract((v - 0.55) / 0.36);
      if (nv < 0.08) farbe *= 0.7;
    }
  }
  // 12.12. (Foto strasse_rote.jpg; verlassene Stadt): Plakate und Graffiti unten an freien Wandstücken.
  // 23.12. (Bild tags.jpg): vorher alle 2,6 m ab Wandanfang – Fenster, Türen und die Wandkante schnitten 9 von 10 Tags ab, am selben
  // Haus stand dreimal dasselbe. Jetzt steht zuerst der freie Pfeiler zwischen zwei Fensterachsen (oder am Wandende) fest, gerechnet wie
  // im Fensterraster unten und dort mit der größten Breite (Läden, Fasche, Bank, Gewände), dann wird das Tag hineingepasst oder entfällt.
  // Höchstens ein Tag je Haus und Straßenseite: Zielpunkte alle 64 m auf der Weltachse längs der Wand, Versatz je Haus und Richtung.
  // Was der Shader nicht sieht (ein Nachbarbau verdeckt ein Stück der Wand), zählt tags.test.ts über die ganze Stadt; mit der Zahl 356 ist es
  // null. Nach neuem Backen kann eine andere nötig sein – der Test sucht sie (TAG_SUCHE). Änderungen hier dort nachziehen
  float mPix = max(length(dpx), length(dpy)); // Meter je Bildpunkt
  if (!neben && !laden && v > 0.6 && v < 2.75 && mPix < 0.12) {
    bool plakH = fract(s * 59.1) < 0.14;
    float hausS = floor(vStil.w * 255.0 + 0.5), L0 = mod(vFass.z, 5000.0);
    bool quer = abs(vWand.z) >= abs(vWand.y); float laengs = quer ? vWand.z : -vWand.y, seite = (quer ? 0.0 : 2.0) + (laengs > 0.0 ? 1.0 : 0.0);
    float versatz = h21(vec2(hausS + 1.0, seite * 7.0 + 356.0)), k = floor((vWand.x + laengs * vFass.x) / 64.0 - versatz + 0.5);
    float ziel = plakH ? u : ((k + versatz) * 64.0 - vWand.x) / laengs - segI * L;
    if (plakH || (L0 > 6.01 && (L0 < 60.8 || mod(k, 4.0) < 0.5) && ziel > 0.0 && ziel < L && abs(u - ziel) < 4.6)) {
      float pa = ${detail ? '!fw && !ziegel && !rasterF && !block && !foto && fract(s * 37.9) < 0.45 ? 0.66 : 0.46' : '0.36'}, pe = L - pa, pi = 0.0; // freier Pfeiler von pa bis pe; an den Enden Platz für Fallrohre, bei hausdetail auch für Eckquader und Kabelkanal
      if (L > 2.2 && !fwGiebel) {
        float bM = amt ? abstand - 0.55 : modern ? min(abstand - 0.5, abstand * (0.6 + 0.22 * fract(s * 3.1))) : block ? 1.45 + fract(s * 3.1) * 0.5 : fb * 1.18;
        bool ladenH = !fw && !ziegel && !rasterF && !block && (foto ? fotoArt == 1.0 : fract(s * 43.1) < 0.33);
        float hw = max(bM * 0.5 + 0.24, ladenH ? bM + 0.1 : 0.0) + 0.05, zahl = max(1.0, floor((L - 1.4) / abstand)), off = (L - zahl * abstand) * 0.5;
        const float tuerR = ${detail ? '2.15' : '1.0'}; // Haustür; hausdetail hängt Hausnummer, Klingeln und Briefkästen daneben
        pi = clamp(floor((ziel - off) / abstand + 0.5), 0.0, zahl);
        if (pi > 0.5) pa = max(pa, off + (pi - 0.5) * abstand + (abs(pi - 0.5 - zahl * 0.5) < 0.6 ? max(hw, tuerR) : hw)); // mittlere Achsen: gemalte oder echte Haustür
        if (pi < zahl - 0.5) pe = min(pe, off + (pi + 0.5) * abstand - (abs(pi + 0.5 - zahl * 0.5) < 0.6 ? max(hw, tuerR) : hw));
        if (zerlegt) { // die echte Haustür (backen.ts) sitzt auf dem Raster der ganzen Wand, nicht des Abschnitts: in der Mitte oder (gerade Achsenzahl) links oder rechts davon
          float tm = L0 * 0.5 - segI * L, tr = tuerR + (2.5 + fract(vStil.w * 7.3) * 1.2) * 0.5;
          if (tm + tr > pa && tm - tr < pe) { if (tm > (pa + pe) * 0.5) pe = tm - tr; else pa = tm + tr; }
        }
      }
      vec2 tw = vec2(vWand.z, -vWand.y); float fussH = vHausW.y - v; // Wandrichtung in der Welt, Höhe von v = 0
      if (plakH) {
        // Plakatgruppen nur an wenigen Häusern (22.12.: vorher fast jedes zweite mit bunten Streifen am Sockel; das dichte Band aus
        // strasse_rote.jpg ist dort gebaut): Hochformat 0,42 × 0,6 m, meist schwarz-weiß, Bildfeld, Zeilen verschiedener Länge, Risse
        float zahlP = min(4.0, floor((pe - pa + 0.047) / 0.47)), pu = u - (pa + pe) * 0.5 + zahlP * 0.235 - 0.0235, nr = floor(pu / 0.47), px = fract(pu / 0.47) / 0.9;
        if (nr >= 0.0 && nr < zahlP && px < 1.0 && h21(vec2(pi, s * 37.0)) < 0.6) {
          float hp = h21(vec2(nr + pi * 5.0, s * 11.0)), hang = max(0.0, gelHoehe(vHausW.xz + tw * (0.2115 - px * 0.423)) - fussH);
          float py = (v - 1.05 - hp * 0.06 - hang) / 0.6;
          float riss = rauschen(vec2(u * 5.0, v * 5.0) + hp * 19.0) + 0.25 * rauschen(vec2(u, v) * 23.0);
          if (hp < 0.86 && hang < 0.8 && py > 0.0 && py < 1.0 && riss > (hp > 0.6 ? 0.55 : 0.3)) {
            float art2 = fract(hp * 7.7);
            vec3 grundP = art2 < 0.5 ? vec3(0.74, 0.72, 0.66) : art2 < 0.7 ? vec3(0.1, 0.1, 0.11) : art2 < 0.85 ? vec3(0.42, 0.13, 0.11) : vec3(0.16, 0.27, 0.24);
            vec3 druck = art2 < 0.5 ? vec3(0.13) : vec3(0.7, 0.68, 0.62);
            farbe = grundP;
            bool kopf = py > 0.8 && py < 0.92 && px > 0.08 && px < 0.92 && h21(vec2(floor(px * 13.0), hp * 40.0)) > 0.22;
            float zl = floor(py / 0.055); bool zeile = py < 0.27 && py > 0.05 && fract(py / 0.055) < 0.5 && px > 0.1 && px < 0.35 + 0.6 * h21(vec2(zl, hp * 9.0));
            if (kopf || zeile) farbe = druck;
            if (py > 0.33 && py < 0.75 && px > 0.08 && px < 0.92) farbe = mix(grundP, mix(druck, vec3(0.42, 0.2, 0.15), step(0.7, fract(hp * 23.0))), 0.35 + 0.5 * smoothstep(0.35, 0.65, rauschen(vec2(px * 3.0, py * 3.5) + hp * 31.0)));
            farbe *= 0.8 + 0.25 * rauschen(vec2(u, v) * 9.0); rau = 0.85; dMat = 0;
          }
        }
      } else {
        // Tag: 3–5 verbundene, schräge Schnörkel in einem Zug (keine lesbaren Buchstaben), darunter ein Schwung; so breit, wie der Pfeiler frei ist
        float hz = h21(vec2(hausS + k * 3.0 + 200.0, seite * 5.0 + segI * 11.0 + 1.0)), frei = pe - pa - 0.08;
        float n = min(3.0 + floor(hz * 3.0), floor(frei / 0.17 - 0.4)), cw = min(frei / (n + 0.4), 0.24 + 0.1 * fract(hz * 17.0)), breit = cw * (n + 0.4) + 0.08, hh = cw * 1.6;
        float x = u - pa - (frei + 0.08 - breit) * fract(hz * 29.0);
        if (n > 2.5 && x > 0.0 && x < breit) {
          float hang = max(0.0, max(gelHoehe(vHausW.xz - tw * x), gelHoehe(vHausW.xz + tw * (breit - x))) - fussH), y = v - 1.3 - hang; // am Hang vom Boden davor aus
          if (hang < 0.8 && 1.34 + hang + hh < traufH - 0.5 && y > -0.42 && y < hh + 0.04) { // nicht an Mauern und Garagen, die niedriger sind als das Tag (Traufe steht gerundet in fass.z)
            float dick = (0.004 + cw * 0.055) * (0.85 + 0.3 * sin(x * 7.0 + hz * 50.0)), hs = hz * 31.0, d = 9.0;
            float bx = (x - 0.04 - y * 0.25) / cw + 0.06 * sin(y / hh * 6.3 + hz * 40.0), c = clamp(floor(bx), 0.0, n - 1.0);
            vec2 m = vec2(cw, hh), p = vec2(bx - c, y / hh) * m;
            float r1 = h21(vec2(c + 1.0, hs)), r2 = h21(vec2(c + 1.0, hs + 3.0)), r3 = h21(vec2(c + 1.0, hs + 7.0)), j0 = h21(vec2(c, hs + 11.0)), j1 = h21(vec2(c + 1.0, hs + 11.0));
            vec2 A = vec2(c < 0.5 ? 0.14 : 0.0, j0 < 0.5 ? 0.06 + j0 * 0.4 : 0.35 + j0 * 0.5) * m, E = vec2(c > n - 1.5 ? 0.86 : 1.0, j1 < 0.5 ? 0.06 + j1 * 0.4 : 0.35 + j1 * 0.5) * m;
            vec2 B = vec2(0.2 + 0.25 * r2, r1 < 0.5 ? 0.97 - 0.2 * r2 : 0.03 + 0.2 * r2) * m, C = vec2(0.5 + 0.28 * r3, r1 < 0.5 ? 0.03 + 0.3 * r3 : 0.97 - 0.3 * r3) * m;
            d = min(min(strecke(p, A, B), strecke(p, B, C)), strecke(p, C, E));
            if (r2 > 0.6) d = min(d, abs(length(p - vec2(0.5, 0.3 + 0.4 * r3) * m) - 0.3 * cw)); // Schlaufe
            else if (r2 < 0.3) d = min(d, strecke(p, vec2(0.2, 0.45) * m, vec2(0.85, 0.55) * m)); // Querstrich
            float zug = -0.12 + 0.03 * sin(x * 4.0 + hz * 9.0) + 0.09 * (x / breit - 0.5);
            d = min(d, max(abs(y - zug), abs(x - breit * 0.5) - breit * 0.5 + 0.06) + dick * 0.3);
            float weich = max(0.008, mPix * 0.7), deck = (1.0 - smoothstep(dick - weich * 0.4, dick + weich, d)) * min(1.0, 2.5 * dick / mPix);
            if (mPix < 0.012) { // nur nah: Sprühnebel und drei dünne Läufer
              deck = max(deck, 0.3 * exp(-max(d - dick, 0.0) * 60.0) * step(0.5, h21(floor(vec2(x, v) * 280.0))));
              for (float j = 0.0; j < 2.5; j++) {
                float xl = 0.1 + (breit - 0.2) * (j + h21(vec2(j, hs + 17.0))) / 3.0, ab = -0.12 + 0.03 * sin(xl * 4.0 + hz * 9.0) + 0.09 * (xl / breit - 0.5) - y, lang = 0.06 + 0.17 * h21(vec2(j, hs + 23.0));
                if (ab > 0.0 && ab < lang) deck = max(deck, (1.0 - smoothstep(0.0025, 0.0055 + mPix * 0.4, abs(x - xl))) * (1.0 - 0.6 * ab / lang));
              }
            }
            float gf = fract(hz * 13.0);
            farbe = mix(farbe, gf < 0.4 ? vec3(0.05) : gf < 0.6 ? vec3(0.6, 0.08, 0.1) : gf < 0.8 ? vec3(0.1, 0.25, 0.6) : dot(hausF, vec3(0.33)) > 0.4 ? vec3(0.2, 0.07, 0.24) : vec3(0.7, 0.7, 0.72), deck * 0.94); rau = mix(rau, 0.6, deck);
          }
        }
      }
    }
  }
  if (rasterF && v > geschoss) {
    // Nachkriegs-Bürohaus am Markt (Foto 13.12.): beigegraue Steinplatten, je Achse ein vertieftes Feld mit dunkler Brüstungsplatte
    // unten und Fenster mit weißem Rahmen und Kippflügel oben darüber, breite Pfeiler dazwischen
    float achse = amt && amtV > 0.6 ? 2.1 : 1.4, pfb = amt ? (amtV < 0.3 ? 0.12 : amtV > 0.6 ? 0.3 : 0.42) : 0.42;
    float ru = fract(u / achse) * achse, rv = mod(v, geschoss);
    // 22.12.: am Foto marktplatz.jpg gemessen (Stein 85–100, im Spiel waren es 69–74)
    vec3 stein = vec3(0.47, 0.46, 0.445) * (0.9 + 0.12 * rauschen(vec2(u, v) * 2.0));
    if (amt) stein = vStil.rgb * (0.88 + 0.14 * rauschen(vec2(u, v) * 1.6)) * (0.94 + 0.08 * rauschen(vec2(u * 0.5, v * 0.12) + 5.0));
    // Plattenfugen
    if (fract(v / 0.8) < 0.025 || fract(u / 0.7) < 0.02) stein *= 0.86;
    farbe = stein; rau = 0.85; dMat = 5;
    bool pfeiler = ru < pfb || u < 0.5 || u > L - 0.5;
    float oben = geschoss - 0.42;
    if (!pfeiler && rv > 0.24 && rv < oben) {
      float fu = ru - pfb, fb = achse - pfb;  // Feldbreite
      if (rv < 1.06) {
        farbe = vec3(0.12, 0.13, 0.14) * (0.9 + 0.15 * rauschen(vec2(u, v) * 5.0)); rau = 0.5;  // dunkle Brüstungsplatte
        if (amt) farbe = (amtV < 0.3 ? stein * 1.12 : amtV < 0.45 ? vec3(0.2, 0.27, 0.34) : amtV < 0.6 ? vec3(0.36, 0.27, 0.13) : amtV < 0.8 ? stein * 0.8 : vec3(0.5, 0.5, 0.48)) * (0.94 + 0.1 * rauschen(vec2(u, v) * 3.0));
      } else {
        float gy = (rv - 1.06) / (oben - 1.06);
        // 20.12.: Glas dunkler und matter – im Foto tiefe dunkle Fensterbänder, vorher spiegelte es den Himmel hellgrau
        farbe = mix(vec3(0.05, 0.065, 0.08), vec3(0.17, 0.2, 0.24), gy) + 0.03 * h21(vec2(floor(u / achse), floor(v / geschoss)));
        rau = 0.32; dMat = 10;
        // Rasterbauten: kein Strom, nachts dunkel
        // weißer Rahmen und Kippflügel oben (Foto: kein Mittelpfosten)
        float r = 0.055;
        if (fu < r || fu > fb - r || rv < 1.06 + r || rv > oben - r || abs(rv - (oben - 0.42)) < 0.03) { farbe = vec3(0.62, 0.62, 0.6); rau = 0.6; leuchten = vec3(0.0); dMat = 11; }
      }
      // Laibung: Schatten links und oben im vertieften Feld
      if (fu < 0.09 || rv > oben - 0.08) farbe *= 0.5; // 20.12.: breiter (vorher 0,035) – das Feld wirkt tiefer
    } else if (!pfeiler && rv <= 0.24) farbe = stein * (rv < 0.04 ? 0.72 : 0.97);  // Gesimsband zwischen den Geschossen
    if (pfeiler) farbe = stein * (ru > pfb - 0.03 && ru < pfb ? 0.8 : 1.0);
  }
  if (!neben && L > 2.2 && !fwGiebel && !(rasterF && v > geschoss)) {
    float rand = 0.7;
    bool dichtF = fwFoto && v > geschoss; // Foto: Obergeschosse mit dichter Fensterreihe (drei auf 4,5 m)
    if (dichtF) { abstand = 1.35; rand = 0.2; }
    float zahl = max(1.0, floor((L - 2.0 * rand) / abstand));
    float off = (L - zahl * abstand) * 0.5;
    float fu = (u - off) / abstand;
    float iu = floor(fu), ru = (fract(fu) - 0.5) * abstand;
    float stock = floor(v / geschoss), rv = v - stock * geschoss;
    bool unten = stock < 0.5;
    float b = fb, hh = fh, sohle = 0.95;
    if (dichtF) { b = 1.02; hh = 1.75; sohle = 1.0; }
    // Fenstertyp je Haus: Kreuz, modern (eine Teilung, breiter), Gründerzeit (hoch, Verdachung), sechsteilig
    float ft = foto ? (fotoArt > 1.5 ? 0.6 : fract(s * 13.7) * 0.55) : fract(s * 13.7);
    if (!fw && ft >= 0.35 && ft < 0.55) b *= 1.18;
    if (!fw && ft >= 0.55 && ft < 0.8) { hh *= 1.14; b *= 0.92; }
    if (block && !(unten && laden)) { b = 1.45 + fract(s * 3.1) * 0.5; hh = 1.38; sohle = 0.9; }
    if (modern && !(unten && laden)) { b = min(abstand - 0.5, abstand * (0.6 + 0.22 * fract(s * 3.1))); sohle = bodentief ? 0.08 : 0.6; hh = geschoss - sohle - 0.42; }
    if (amt) { b = abstand - 0.55; hh = min(1.75, geschoss - 1.35); sohle = 0.95; }
    if (unten && laden) { b = abstand * 0.84; hh = 2.5; sohle = 0.3; }
    bool spalte = iu >= 0.0 && iu < zahl;
${detail ? '    bool dEcht = vLoch.w > 0.0; float dMitte = vFass.x - ru; // echte Haustür in dieser Wand: kein aufgemaltes Fenster darüber, keine zweite Tür daneben (raster.ts rechnet gleich)\n    if (unten && dEcht && min(abs(dMitte - vLoch.x), abs(dMitte - vLoch.y)) < vLoch.z + 0.9) spalte = false;' : `    bool dEcht = ${wz ? 'false' : 'vTuer.z > 0.0'}; // 23.12.: auch außerhalb des Detailgebiets – kein gemaltes Gewände neben der echten Haustür, kein halbes Fenster dahinter
${wz ? '' : `    if (unten && !laden && dEcht) {
      if (min(abs(vFass.x - ru - vTuer.x), abs(vFass.x - ru - vTuer.y)) < vTuer.z + b * 0.5 + 0.25) spalte = false;
      sohle += clamp(vTuer.w - 0.15, 0.0, max(0.0, geschoss - sohle - hh - 0.3)); // Haus am Hang: Fenster auf Höhe des Fußbodens hinter der Tür, soweit das Geschoss reicht
    }`}`}
    if (fw && !fwFoto && !unten) { spalte = fwFen; iu = fwK; ru = fwRu; b = 0.92; sohle = geschoss * 0.328 + 0.09; hh = geschoss * 0.766 - sohle - 0.09; }
    // 22.12.: oberste Reihe unter gerader Traufe niedriger, oder weg, wenn kein Platz ist (vorher vom Dach angeschnitten)
    if (!block && !rasterF && !giebelW && traufH > 2.5 && stock > 0.5) {
      float platz = traufH - 0.42 - stock * geschoss - sohle;
      if (platz < 0.62) spalte = false; else hh = min(hh, platz);
    }
    // Block: Fensterreihe, die nicht mehr ganz unter die Traufe passt, weglassen (sonst angeschnittene Schlitze, runde16/block_v1.jpg)
    if (block && traufH > 2.5 && stock * geschoss + sohle + hh + 0.1 > traufH + 0.5) spalte = false;
    bool drin = spalte && abs(ru) < b * 0.5 && rv > sohle && rv < sohle + hh;
    bool rahmen = spalte && abs(ru) < b * 0.5 + 0.09 && rv > sohle - 0.12 && rv < sohle + hh + 0.09;
    // 12.12. (Foto strasse_barfuesser.jpg): Ladenzonen je Haus verschieden – Rundbögen zwischen Sandsteinpfeilern (Gründerzeit),
    // gestrichene Holzfront mit Pilastern und Gesimsbrett (Altstadt), sonst die moderne dunkle Schaufensterzone wie bisher
    // 12.12. (Foto strasse_rote.jpg): Barockfenster mit Segmentbogen oben (jedes vierte Putzhaus, nicht Läden/Fachwerk/Raster)
    if (!fw && !rasterF && !block && !(unten && laden) && fract(s * 97.3) < 0.25 && spalte && abs(ru) < b * 0.5 + 0.1) {
      float stich = 0.16 * (1.0 - pow(ru / (b * 0.5 + 0.1), 2.0));
      drin = drin || (spalte && abs(ru) < b * 0.5 && rv >= sohle + hh && rv < sohle + hh + stich - 0.02);
      rahmen = rahmen || (rv >= sohle + hh && rv < sohle + hh + stich + 0.09);
    }
    float lz = fract(s * 53.3);
    bool bogenL = unten && laden && !fw && !rasterF && !block && lz < 0.3, holzL = unten && laden && !rasterF && !block && lz >= 0.3 && lz < 0.55;
    if (bogenL) {
      float rb = b * 0.5, oben = sohle + hh - rb + sqrt(max(0.0, rb * rb - ru * ru));
      drin = drin && rv < oben;
      rahmen = spalte && abs(ru) < rb + 0.09 && rv > sohle - 0.12 && rv < oben + 0.09 && !drin;
      if (!drin && !rahmen && v < sohle + hh + 0.35) {
        farbe = vec3(0.66, 0.57, 0.46) * (0.88 + 0.16 * rauschen(vec2(u, v) * 3.0)); rau = 0.85; dMat = 3; // Sandsteinpfeiler und Bogenzwickel
        if (abs(ru) < 0.12 && spalte && rv > oben + 0.05 && rv < oben + 0.4) farbe *= 1.12; // Schlussstein
        if (fract((v - sohle) / 0.5) < 0.06) farbe *= 0.75; // Lagerfugen der Pfeiler
      }
    }
    bool bank = spalte && abs(ru) < b * 0.5 + 0.14 && rv > sohle - 0.2 && rv < sohle - 0.06 && !(unten && laden);
    bool tuerHier = unten && !laden && abs(iu - floor(zahl * 0.5)) < 0.5 && s > 0.25 && !dEcht;
    if (tuerHier) {
      // 12.12. (Fotos strasse_*.jpg): Haustür mit Sandsteingewände, Oberlicht mit Sprossenfächer, Kassetten; zweiflüglig bei jedem
      // zweiten Haus; Farbe je Haus (Eiche dunkel, Tannengrün, Taubenblau, Ochsenblut, Cremeweiß)
      drin = false; bank = false; rahmen = false;
      float tb = fract(s * 47.3) < 0.5 ? 0.6 : 0.75, tf = fract(s * 89.1);
      vec3 tuerF = tf < 0.35 ? vec3(0.22, 0.15, 0.1) : tf < 0.55 ? vec3(0.08, 0.2, 0.13) : tf < 0.7 ? vec3(0.2, 0.27, 0.33) : tf < 0.85 ? vec3(0.3, 0.08, 0.07) : vec3(0.82, 0.8, 0.74);
      if (abs(ru) < tb + 0.2 && rv < 3.0) { // Gewände
        farbe = vec3(0.68, 0.6, 0.5) * (0.88 + 0.15 * rauschen(vec2(u, v) * 4.0)) * ((abs(ru) > tb + 0.17 || rv > 2.97) ? 0.7 : 1.0); rau = 0.85; dMat = 3;
        if (abs(ru) < 0.14 && rv > 2.82) farbe *= 1.12; // Schlussstein
      }
      if (abs(ru) < tb && rv < 2.25) {
        float qx = abs(ru) < 0.03 && tb > 0.65 ? -1.0 : fract((tb > 0.65 ? abs(ru) : ru + tb) / (tb > 0.65 ? tb : tb * 2.0));
        float qy = rv / 2.25;
        bool kass = qx > 0.14 && qx < 0.86 && ((qy > 0.08 && qy < 0.42) || (qy > 0.5 && qy < 0.92));
        bool kassK = kass && (qx < 0.2 || qx > 0.8 || abs(qy - 0.08) < 0.03 || abs(qy - 0.42) < 0.03 || abs(qy - 0.5) < 0.03 || abs(qy - 0.92) < 0.03);
        farbe = tuerF * (qx < 0.0 ? 0.5 : kassK ? 0.7 : kass ? 1.08 : 1.0) * (0.92 + 0.12 * h21(vec2(iu, s * 50.0))); rau = 0.5; dMat = 4;
        if (abs(abs(ru) - (tb > 0.65 ? 0.12 : tb - 0.14)) < 0.035 && abs(rv - 1.08) < 0.035) farbe = vec3(0.72, 0.6, 0.3); // Knauf
      } else if (abs(ru) < tb && rv < 2.78 && rv > 2.25) { // Oberlicht mit Fächersprossen
        float oy = rv - 2.25, ang = atan(oy, ru) / 3.14159;
        bool spr = oy < 0.05 || abs(fract(ang * 5.0) - 0.5) > 0.44 || abs(ru) > tb - 0.05 || oy > 0.49;
        farbe = spr ? tuerF : mix(vec3(0.05, 0.06, 0.07), vec3(0.2, 0.23, 0.27), oy / 0.53); rau = spr ? 0.5 : 0.08; dMat = spr ? 4 : 10;
      }
    }
    if (unten && laden && rv > 2.95 && rv < 3.5 && spalte && abs(ru) < b * 0.5) { // Schildtafel über dem Laden: ausgeblichen, ohne Namen (echte Namen kommen als eigene Schilder)
      float sf = h21(vec2(s * 31.0, 2.0));
      vec3 grund = echt ? vec3(0.16, 0.16, 0.17) : sf < 0.25 ? vec3(0.14, 0.24, 0.18) : sf < 0.5 ? vec3(0.4, 0.15, 0.14) : sf < 0.75 ? vec3(0.17, 0.2, 0.31) : vec3(0.62, 0.59, 0.53);
      farbe = grund * (0.82 + 0.36 * rauschen(vec2(u * 3.0, rv * 3.0))); rau = 0.6;
      if (rv < 3.0 || rv > 3.45 || abs(ru) > b * 0.5 - 0.05) farbe = echt ? vec3(0.3) : grund * 0.55;
      dMat = 4;
      leuchten = farbe * 0.06 * uNacht;
    }
    // 12.12.: Lisenen – flache Wandstreifen zwischen den Fensterachsen in den Obergeschossen (ein Fünftel der Putzhäuser)
    if (!fw && !ziegel && !rasterF && !unten && fract(s * 83.1) < 0.2 && zahl > 1.5 && spalte) {
      float lx = abs(abs(ru) - abstand * 0.5);
      if (lx < 0.2) { farbe = mix(putz, vec3(0.95, 0.93, 0.88), 0.35) * (lx > 0.17 ? 0.72 : 1.0); dMat = sandstein ? 3 : 1; }
    }
    // 12.12.: Nachkriegsblock – durchgehendes Brüstungsband unter den Fenstern (Platten pastell/sand oder Waschbeton), Fugen alle 1,25 m
    // modern: Plattenfugen (1,25 m × Geschoss) oder glatter Putz mit feiner Geschossfuge
    if (modern && v > 0.55 && !drin && !rahmen) {
      float pu = fract(u / 1.25), pv = mod(v, geschoss);
      if (platten && (pu < 0.012 || pv < 0.025)) farbe *= 0.72;
      else if (!platten && pv < 0.015) farbe *= 0.85;
      if (platten) dMat = 5;
      if (platten) farbe *= 0.96 + 0.06 * h21(vec2(floor(u / 1.25), floor(v / geschoss)) + s * 7.0);
    }
    if (block && !modern && !unten && !drin && !rahmen) {
      float bs = fract(s * 41.3);
      if (bs < 0.7 && rv > sohle - 0.95 && rv < sohle - 0.04) {
        vec3 pf = bs < 0.22 ? vec3(0.55, 0.62, 0.66) : bs < 0.42 ? vec3(0.8, 0.68, 0.46) : mix(putz, vec3(0.62, 0.58, 0.52), 0.55) * (0.9 + 0.2 * h21(floor(vec2(u, v) * 45.0)) * smoothstep(0.03, 0.008, fwidth(u) + fwidth(v)));
        bool kante = rv < sohle - 0.91 || rv > sohle - 0.08 || fract(u / 1.25) < 0.012;
        farbe = pf * (kante ? 0.72 : 1.0) * (0.92 + 0.08 * rauschen(vec2(u, v) * 2.0)); rau = bs < 0.42 ? 0.5 : 0.95; dMat = 5;
      }
    }
    // 11.12.: Foto weender.jpg – Gründerzeit-Putzfassaden mit hellen Faschen um die Fenster und Brüstungsfeldern darunter
    // (vorher glatte Wand mit Rahmen); je Haus per Hash, nicht bei Fachwerk, Backstein und Läden im Erdgeschoss
    if (!fw && !ziegel && !block && !amt && !(unten && laden) && !tuerHier && spalte && fract(s * 29.3) < 0.65 && !rahmen) {
      float fa = 0.15;
      bool fasche = abs(ru) < b * 0.5 + 0.09 + fa && rv > sohle - 0.12 - 0.03 && rv < sohle + hh + 0.09 + fa;
      if (fasche) {
        // helle Putzhäuser: Fasche etwas dunkler/wärmer statt heller, damit sie sich abhebt
        vec3 hellP = dot(putz, vec3(0.33)) > 0.72 ? putz * vec3(0.9, 0.87, 0.8) : mix(putz, vec3(0.94, 0.91, 0.85), 0.7);
        farbe = hellP * ((abs(ru) > b * 0.5 + 0.09 + fa - 0.03 || rv > sohle + hh + 0.09 + fa - 0.03) ? 0.74 : 1.0); rau = 0.85; dMat = sandstein ? 3 : 1;
      }
      // Brüstungsfeld unter dem Fenster (nur Gründerzeit-Fenstertyp und jedes zweite übrige Haus)
      if ((ft >= 0.55 && ft < 0.8 || fract(s * 31.7) < 0.4) && !unten && abs(ru) < b * 0.5 && rv > sohle - 0.78 && rv < sohle - 0.26) {
        bool kante = abs(ru) > b * 0.5 - 0.04 || rv < sohle - 0.74 || rv > sohle - 0.3;
        farbe = kante ? putz * 0.8 : mix(putz, vec3(0.93, 0.9, 0.84), 0.3); rau = 0.85;
      }
    }
    if (bank && !tuerHier) { farbe = vec3(0.72, 0.7, 0.66); rau = 0.7; dMat = 3; }
    // 12.12. (Foto strasse_rote.jpg): Bettlaken aus einzelnen Fenstern der Obergeschosse, mit Falten (ohne Schrift: die war unleserlich)
    if (!unten && spalte && fract(s * 61.7) < 0.4 && h21(vec2(iu + s * 3.0, stock * 7.0 + s * 11.0)) < 0.08) {
      float th = h21(vec2(iu, stock + s * 5.0)), L = 1.0 + 0.7 * th, bw2 = b * 0.5 + 0.18;
      float unterK = sohle - L + 0.06 * sin(ru * 9.0 + th * 20.0);
      if (abs(ru) < bw2 && rv < sohle + 0.02 && rv > unterK) {
        vec3 tuch = th < 0.5 ? vec3(0.86, 0.85, 0.8) : th < 0.7 ? vec3(0.55, 0.6, 0.66) : th < 0.85 ? vec3(0.62, 0.1, 0.1) : vec3(0.85, 0.55, 0.62);
        farbe = tuch * (0.74 + 0.26 * pow(abs(sin(ru * 7.0 + th * 31.0 + rv * 1.5)), 0.6)) * (rv > sohle - 0.06 ? 0.7 : 1.0);
        rau = 0.95; dMat = 0;
      }
    }
    // Gründerzeit-Verdachung über dem Fenster. 12.12. (runde14/weender_cmp.jpg, Foto: Fenster der Gründerzeithäuser mit
    // vorkragenden Gesimsen, im ersten Obergeschoss oft Dreiecksgiebel): Gesims mit Schattenkante darunter und hellem Deckprofil,
    // im 1. OG des Gründerzeit-Fenstertyps ein Dreiecksgiebel; gerade Gesimse auch bei gut der Hälfte der Häuser mit Faschen
    bool gzF = !fw && !block && ft >= 0.55 && ft < 0.8;
    bool faschF = !fw && !ziegel && !block && !foto && fract(s * 29.3) < 0.65 && fract(s * 17.1) < 0.55;
    if ((gzF || faschF) && !unten && spalte) {
      float y0 = sohle + hh + 0.09 + (faschF && !gzF ? 0.15 : 0.03), bw = b * 0.5 + (faschF && !gzF ? 0.3 : 0.22);
      vec3 hellV = ziegel ? vec3(0.86, 0.8, 0.68) : mix(putz, vec3(0.95, 0.92, 0.86), 0.45);
      if (abs(ru) < bw && rv > y0 && rv < y0 + 0.2) {
        float q = rv - y0;
        farbe = hellV * (q < 0.05 ? 0.5 : q < 0.09 ? 0.82 : q > 0.16 ? 1.12 : 1.0); rau = 0.85; dMat = sandstein ? 3 : 1;
      }
      // Dreiecksgiebel über dem Gesims (1. OG, Gründerzeit-Fenstertyp); jedes zweite Haus Segmentbogen
      float gh = 0.42, yg = y0 + 0.2;
      if ((gzF || fract(s * 5.1) < 0.5) && stock > 0.5 && stock < 1.5 && rv > yg && rv < yg + gh) {
        float q = (rv - yg) / gh;
        bool bogen = fract(s * 7.3) < 0.5;
        float rand = bogen ? bw * sqrt(max(0.0, 1.0 - q * q)) : bw * (1.0 - q);
        if (abs(ru) < rand) {
          bool kante = abs(ru) > rand - 0.07 || rv < yg + 0.03;
          farbe = hellV * (kante ? 1.12 : 0.9); rau = 0.85;
          if (!kante && abs(ru) > rand - 0.12) farbe = hellV * 0.62; // Schattenfuge unter dem Giebelprofil
        }
      }
    }
    float rt = fract(s * 23.7);
    // 11.12.: Foto weender.jpg – Gründerzeitfenster fast durchweg weiß gerahmt; braun/grün seltener (vorher 16/16 %, wirkte billig)
    vec3 rahmenF = rt < 0.82 ? vec3(0.92, 0.92, 0.9) : rt < 0.91 ? vec3(0.1, 0.27, 0.17) : vec3(0.3, 0.19, 0.12);
    if (block) rahmenF = rt < 0.55 ? vec3(0.6, 0.61, 0.62) : rt < 0.8 ? vec3(0.92, 0.92, 0.9) : vec3(0.28, 0.2, 0.13); // Alu, weiß, Holz dunkel
    if (amt) rahmenF = vec3(0.62, 0.62, 0.6);
    if (modern) rahmenF = rt < 0.7 ? vec3(0.17, 0.18, 0.19) : rt < 0.9 ? vec3(0.9, 0.9, 0.88) : vec3(0.42, 0.3, 0.2); // Anthrazit, weiß, Holz
    // 12.12. (Robin: Standardhäuser detaillierter; Fotos strasse_*.jpg): Fenster sitzen in einer Laibung – statt eines dicken
    // weißen Rahmens auf der Wand ein schattierter Putzrand (oben im Schatten des Sturzes, Seiten abgestuft), der Rahmen innen schmal
    // Fenstertiefe 0,16 m: Glas, Sprossen und Blendrahmen liegen hinter der Wand und verschieben sich mit dem Blick; sichtbar nur in
    // der Maueröffnung (rahmen), der Rest der Öffnung ist Laibung. Nicht Fachwerk, Läden, Raster, Barockbögen
    float ruG = ru, rvG = rv;
    bool barockF = !fw && !rasterF && !block && !foto && !(unten && laden) && fract(s * 97.3) < 0.25;
    if (!fw && !(unten && laden) && !rasterF && !barockF && rahmen) {
      ruG = ru + parU * 0.16; rvG = rv + parV * 0.16;
      drin = spalte && abs(ruG) < b * 0.5 && rvG > sohle && rvG < sohle + hh;
    }
    bool laibung = rahmen && !drin && !fw && !(laden && unten);
    // Fachwerk: Fenster im Foto meist weiß gerahmt (vorher braun – Fenster verschwanden im Balkenwerk)
    // Holzladenfront: Farbe je Haus (Ochsenblut, Tannengrün, Taubenblau, Schwarz), Pilaster zwischen den Fenstern, Gesimsbrett oben
    vec3 holzF = lz < 0.37 ? vec3(0.22, 0.065, 0.055) : lz < 0.44 ? vec3(0.07, 0.16, 0.11) : lz < 0.5 ? vec3(0.13, 0.19, 0.25) : vec3(0.07);
    if (holzL && !drin && v < sohle + hh + 0.5 && (spalte || u > 0.3)) {
      farbe = holzF * (0.85 + 0.2 * rauschen(vec2(u * 4.0, v))); rau = 0.55; dMat = 4;
      if (v > sohle + hh + 0.12 && v < sohle + hh + 0.2) farbe = holzF * 0.55; // Schattenfuge unter dem Gesimsbrett
      if (v > sohle + hh + 0.38) farbe = holzF * 1.25;                         // Gesimsbrett
      if (abs(abs(ru) - b * 0.5 - 0.18) < 0.03 && v < sohle + hh) farbe = holzF * 1.3; // Pilasterkante
    }
    if (rahmen && !drin) { farbe = (laden && unten) ? (holzL ? holzF * 1.15 : bogenL ? vec3(0.2, 0.19, 0.18) : vec3(0.12, 0.12, 0.13)) : fw ? (fwFoto ? vec3(0.05, vStil.g, vStil.b) : rt < 0.7 ? vec3(0.9, 0.89, 0.86) : vec3(0.3, 0.2, 0.13)) : rahmenF; rau = 0.5; dMat = 11; }
    if (laibung) {
      dMat = ziegel ? 2 : 1;
      float sturz = smoothstep(sohle + hh - 0.02, sohle + hh + 0.09, rv);
      farbe = (ziegel ? vec3(0.62, 0.55, 0.48) : putz) * (ru < 0.0 ? 0.62 : 0.8) * (1.0 - 0.4 * sturz); rau = 0.9;
    }
    // Klappläden (Barock-/Bürgerhäuser, Foto strasse_rote.jpg): je Haus ein Drittel, aufgeklappt neben dem Fenster, Lamellen
    bool tuerSpalte = tuerHier;
    bool laeden = !fw && !ziegel && !rasterF && !block && !(unten && laden) && !tuerSpalte && (foto ? fotoArt == 1.0 : fract(s * 43.1) < 0.33) && abstand > b * 1.5 + 0.35;
    if (laeden && spalte && rv > sohle - 0.05 && rv < sohle + hh + 0.05) {
      float aus = abs(ru) - (b * 0.5 + 0.1);
      if (aus > 0.0 && aus < b * 0.5) {
        float lt = fract(s * 61.3);
        vec3 lf = lt < 0.5 ? vec3(0.09, 0.24, 0.15) : lt < 0.75 ? vec3(0.36, 0.38, 0.37) : lt < 0.9 ? vec3(0.3, 0.17, 0.1) : vec3(0.72, 0.7, 0.64);
        float lam = fract((rv - sohle) / 0.07);
        bool kante = aus < 0.04 || aus > b * 0.5 - 0.04 || rv < sohle || rv > sohle + hh;
        farbe = lf * (kante ? 0.75 : (lam < 0.35 ? 0.7 : 1.0)) * (0.9 + 0.15 * h21(vec2(iu + stock * 7.0, s))); rau = 0.7; dMat = 4;
        if (aus > b * 0.5 - 0.02) farbe = putz * 0.55; // Schattenkante zur Wand
      }
    }
    if (drin) {
      float ru = ruG, rv = rvG; // Glasebene (Fenstertiefe, siehe oben)
      float licht = h21(vec2(iu + stock * 17.0, s * 91.0));
      float sprosse = step(abs(ru), 0.03) + step(abs(rv - sohle - hh * 0.62), 0.03);
      if (!fw && ft >= 0.35 && ft < 0.55) sprosse = step(abs(ru), 0.025);
      else if (!fw && ft >= 0.55 && ft < 0.8) sprosse = step(abs(ru), 0.03) + step(abs(rv - sohle - hh * 0.74), 0.03);
      else if (!fw && ft >= 0.8) sprosse = step(abs(ru), 0.03) + step(abs(rv - sohle - hh * 0.36), 0.025) + step(abs(rv - sohle - hh * 0.68), 0.025);
      if (modern && !(laden && unten)) {
        sprosse = b > 1.7 ? step(abs(ru), 0.025) : 0.0;
        if (bodentief) sprosse += step(abs(rv - sohle - 0.92), 0.025); // Handlauf der Glasbrüstung
      }
      vec3 glas = mix(vec3(0.04, 0.05, 0.07), vec3(0.2, 0.24, 0.29), smoothstep(sohle, sohle + hh, rv));
      if (bodentief && rv < sohle + 0.92) glas = mix(glas, vec3(0.32, 0.38, 0.4), 0.35); // Glasbrüstung leicht getönt
      glas += vec3(0.12, 0.1, 0.07) * step(0.8, licht);
      if (laden && unten) {
        // Auslage: helles Ladeninneres, Regalböden, Waren als farbige Blöcke, Spiegelung oben
        float ry = rv - sohle;
        vec3 innen = vec3(0.3, 0.27, 0.22) * (0.8 + 0.3 * smoothstep(0.0, hh, ry));
        // 11.12.: aus der Nähe lasen sich die Waren als große Pastellkacheln (runde10/wd_fas_nah.png) – kleinere Stücke mit
        // eigener Höhe je Stück, Lücken dazwischen, dunkleres Ladeninneres, kräftigere Spiegelung
        float regal = 0.38 + 0.2 * fract(s * 41.0), breit = 0.12 + 0.16 * fract(s * 57.0);
        float boden = fract(ry / regal);
        vec2 q = floor(vec2(ru / breit + iu * 7.0, ry / regal));
        vec3 ware = vec3(h21(q + s), h21(q + 3.1), h21(q + 7.7));
        ware = mix(vec3(dot(ware, vec3(0.33))), ware, 0.7) * 0.6;
        float hoehe = 0.3 + 0.45 * h21(q + 5.9), fx = fract(ru / breit);
        float da = step(0.3, h21(q + 1.3)) * step(boden, hoehe) * step(0.18, fx) * step(fx, 0.9) * step(ry, hh * 0.8);
        ware *= 0.75 + 0.35 * smoothstep(0.0, hoehe, boden); // oben heller (Licht von oben)
        // Modeladen: Figuren statt Regale
        if (fract(s * 71.0) < 0.3) {
          float fx = fract(ru / 1.1 + 0.5) - 0.5, fy = ry - 0.2;
          bool fig = (abs(fx) < 0.16 - fy * 0.02 && fy > 0.0 && fy < 1.55) || length(vec2(fx, fy - 1.7)) < 0.12;
          da = fig ? 1.0 : 0.0; ware = mix(vec3(0.15), vec3(h21(floor(vec2(ru / 1.1, 3.0)) + s), 0.4, 0.5), 0.6) * 0.8;
        }
        glas = mix(innen, ware, da);
        if (boden > 0.94 && ry < hh * 0.82 && fract(s * 71.0) >= 0.3) glas = vec3(0.5, 0.48, 0.44);
        glas *= 0.6;
        glas = mix(glas, vec3(0.42, 0.47, 0.52), 0.6 * smoothstep(hh * 0.3, hh, ry) + 0.12 + 0.08 * step(0.5, fract((ru + ry * 0.6) / 1.7)));
        if (hausAn(vStil.w)) leuchten = hausSchein(vStil.w) * uNacht * (0.06 + 0.7 * glas) * mix(1.0, 0.5, ry / hh);
      }
      farbe = mix(glas, rahmenF, clamp(sprosse, 0.0, 1.0) * ((laden && unten) ? 0.0 : 1.0));
      rau = 0.06; dMat = sprosse > 0.5 && !(laden && unten) ? 11 : 10;
      // schmaler Blendrahmen innen in der Laibung (zur Laibung oben dunkler)
      if (!fw && !(laden && unten) && (abs(ru) > b * 0.5 - 0.06 || rv < sohle + 0.06 || rv > sohle + hh - 0.06)) { farbe = rahmenF * (rv > sohle + hh - 0.06 ? 0.7 : 1.0); rau = 0.5; dMat = 11; }
      if (!(laden && unten)) {
        // verlassene Stadt: Rollläden halb unten, einzelne Fenster mit Brettern vernagelt
        float wz = h21(vec2(iu * 3.7 + stock * 11.0, s * 53.0));
        float runter = h21(vec2(iu + stock * 5.0, s * 17.0));
        if (!fw && wz < 0.22 && rv > sohle + hh * (1.0 - runter * 0.9)) {
          farbe = mix(vec3(0.62, 0.6, 0.56), vec3(0.45, 0.43, 0.4), step(0.5, fract((rv - sohle) / 0.06))) * (0.85 + 0.15 * runter); rau = 0.6; dMat = 6;
        } else if (wz > 0.965 && !fwFoto) {
          float brett = fract((rv - sohle) / 0.32 + ru * 0.15 * sign(fract(wz * 40.0) - 0.5));
          farbe = brett < 0.82 ? vec3(0.42, 0.32, 0.2) * (0.8 + 0.3 * h21(vec2(floor((rv - sohle) / 0.32), wz))) : glas * 0.5; rau = 0.8; dMat = 4;
        }
      }
      // Strom ist weg: nur hier und da Kerzenlicht
      if (!(laden && unten) && dMat == 10 && licht > 0.45 && hausAn(vStil.w)) leuchten = hausSchein(vStil.w) * uNacht * (0.25 + 0.6 * smoothstep(sohle + hh, sohle, rv)) * (0.55 + 0.45 * licht);
    }
${detail ? FENSTER_DETAIL : ''}${BRAND_FENSTER}
  }
  // Hausgrenze zwischen den Abschnitten: dunkle Fuge, daneben ein graues Fallrohr mit Schellen (ab 0,3 m über dem Boden)
  if (zerlegt && segI > 0.5) {
    if (u < 0.05) { farbe = putz * 0.5; rau = 0.95; }
    else if (u > 0.1 && u < 0.19 && v > 0.3) { farbe = vec3(0.47, 0.48, 0.49) * (u < 0.13 ? 0.8 : u > 0.17 ? 0.75 : 1.05) * (fract(v / 2.0) < 0.03 ? 0.7 : 1.0); rau = 0.45; dMat = 6; }
  }
  // 20.12. Nacht (Abwurf-Clip, runde26/kasten/strahl.png: 2,5-m-Würfel in rosa Putz wirkte wie ein Platzhalter): niedrige Nebengebäude
  // (Traufe unter 3,1 m – ganzzahlig gespeichert, also unter 4 m: Trafohäuschen, Kioske, Fertiggaragen, Hofanbauten) als Beton: Putzfarbe zu Grau gezogen, Plattenfugen, Schmutz unten;
  // schmale Wände (unter 4,5 m) bekommen oben mittig ein Lüftungsgitter
  if (neben && traufH > 0.5 && traufH < 3.1) {
    vec3 beton = mix(vec3(dot(putz, vec3(0.33))), putz, 0.25) * vec3(1.0, 0.99, 0.96);
    float platte = (fract(u / 1.25) < 0.012 || abs(v - traufH * 0.5) < 0.012) ? 0.78 : 1.0;
    farbe = beton * platte * mix(0.72, 1.0, smoothstep(0.0, 0.7, v)) * (0.93 + 0.1 * rauschen(vec2(u, v) * 2.2)); rau = 0.95; dMat = 5;
    if (L < 4.5 && abs(u - L * 0.5) < 0.42 && v > traufH - 0.95 && v < traufH - 0.35) {
      float lam = fract((v - traufH + 0.95) / 0.075);
      farbe = vec3(0.32, 0.33, 0.33) * (lam < 0.45 ? 0.55 : 1.0) * ((abs(u - L * 0.5) > 0.38 || v < traufH - 0.91 || v > traufH - 0.39) ? 0.7 : 1.0); rau = 0.6; dMat = 6;
    }
  }
${detail ? DETAIL_WAND : ''}${ENDZEIT_WAND}
  //HAUSENDE
  }
  diffuseColor.rgb = farbe;
  roughnessFactor = rau;
${R.FASSADE_ENDE}
}`)
      .replace('#include <normal_fragment_maps>', detail ? '#include <normal_fragment_maps>' : R.FASSADE_NORMALE) // hausdetail bringt eigene Normalen mit
      // nachts spiegelt Glas die Tagesumgebung nicht mit: vorher standen in jedem zweiten dunklen Fenster helle Bäume und Himmel
      .replace('#include <lights_fragment_end>', R.glasSpiegelt('glasig') + '\nreflectedLight.indirectSpecular *= 1.0 - 0.93 * uNacht * glasig;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += leuchten + diffuseColor.rgb * wandlicht(vHausW) * (1.0 - 0.8 * glasig);');
    if (detail) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix) * (dT * dN.x + dB * dN.y + dA * max(dN.z, 0.05)));');
    // 23.12. (`kalthaenger.cjs`): Wahrzeichen-Programme ohne den Normalhaus-Code (Art immer über 15) – beim ersten Zeichnen stand das
    // Bild je Programm 1–2,5 s, weil der Treiber alles mitübersetzte
    if (wz > 0) sh.fragmentShader = sh.fragmentShader.replace(/\/\/HAUS\n[\s\S]*\/\/HAUSENDE\n/, '\n');
  };
  return m;
}

// ---------------------------------------------------------------------------
// Innenräume: Boden je Ladenart, Wände mit Fenstern am Fassadenraster, Decke mit Lampen
// art: Bits 0-1 Fläche (0 Boden, 1 Wand, 2 Decke, 3 Rahmen), Bit 2 Laden, ab Bit 3 Kategorie
// ---------------------------------------------------------------------------
export function innenMaterial(nacht: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNacht = nacht; lochUniforms(sh.uniforms); hausLichtUniforms(sh.uniforms, FASSADEN_ZEIT);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 fass; attribute vec4 stil; attribute float art;
varying vec3 vFass; varying vec4 vStil; varying float vArt; varying vec3 vInW; varying vec3 vInN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFass = fass; vStil = stil; vArt = art;
vInW = (modelMatrix * vec4(transformed, 1.0)).xyz; vInN = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', lochGlsl('vInW'))
      .replace('#include <common>', `#include <common>
${LOCH_KOPF}${HAUSLICHT_GLSL}
uniform float uNacht;
varying vec3 vFass; varying vec4 vStil; varying float vArt; varying vec3 vInW; varying vec3 vInN;
float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rauschen(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
// 12.12. Nacht: Blick durchs Innenfenster nach draußen (vorher nur hellgrauer Verlauf, runde11/gotmar_block2.png): Strahl von der
// Kamera durch das Fenster bis zu einer gedachten Gegenfassade 11–19 m entfernt – Pflaster/Fahrbahn unten, Putzfassaden mit
// Fenstern und Läden, darüber Himmel; verschiebt sich mit dem Blickwinkel (Parallaxe), kostet keine Geometrie
vec3 aussenBlick(float vBoden) {
  vec3 V = normalize(vInW - cameraPosition);
  vec3 n = normalize(vInN);
  float aus = max(dot(V, -n), 0.03);
  vec3 tq = normalize(vec3(n.z, 0.0, -n.x));
  float seed = h21(floor(vInW.xz * 0.05) + 3.0);
  float D = 11.0 + 8.0 * seed;
  float t = D / aus;
  vec3 P = vInW + V * t;
  float hoch = P.y - (vInW.y - vBoden), quer = dot(P, tq);
  vec3 himmel = mix(vec3(0.74, 0.8, 0.86), vec3(0.46, 0.6, 0.78), clamp(V.y * 2.0, 0.0, 1.0));
  vec3 c;
  if (V.y < -0.001 && -vBoden / V.y < t) {
    vec3 G = vInW + V * (-vBoden / V.y);
    vec2 g = vec2(dot(G, tq), dot(G, -n));
    float dd = dot(G - vInW, -n);
    c = (dd > 3.2 && dd < D - 3.2) ? vec3(0.33, 0.34, 0.35) * (0.9 + 0.1 * rauschen(g * 3.0)) : vec3(0.55, 0.54, 0.52) * (0.85 + 0.15 * rauschen(g * 2.0));
  } else {
    // 23.12.: Häuserzeile statt eines gleichen Rasters – je Haus eigene Breite (5–13 m), Farbe, Geschosshöhe, Achsen, Trauf- oder
    // Giebelseite, Fachwerk oder Putz, Laden oder Haustür im Erdgeschoss. Weiter erfunden, nicht die wirkliche Nachbarschaft.
    float hz = floor(quer / 9.0);
    if (quer < 9.0 * hz + 4.0 * h21(vec2(hz, 11.0) + seed) - 2.0) hz -= 1.0;
    else if (quer > 9.0 * hz + 7.0 + 4.0 * h21(vec2(hz + 1.0, 11.0) + seed)) hz += 1.0;
    float x0 = 9.0 * hz + 4.0 * h21(vec2(hz, 11.0) + seed) - 2.0, x1 = 9.0 * hz + 7.0 + 4.0 * h21(vec2(hz + 1.0, 11.0) + seed), br = x1 - x0, lx = quer - x0;
    float h1 = h21(vec2(hz, 2.0) + seed), h2 = h21(vec2(hz, 5.0) + seed), h3 = h21(vec2(hz, 7.0) + seed), h4 = h21(vec2(hz, 13.0) + seed);
    float gh = 2.9 + 0.6 * h2, hh = gh * (2.0 + floor(h3 * 3.0)) + 0.4, first = 2.6 + 1.6 * h4;
    bool giebel = h2 < 0.35 && br < 9.5, fwH = h1 > 0.62;
    float oben = giebel ? hh + first * 1.25 * (1.0 - abs(lx / br * 2.0 - 1.0)) : hh;
    vec3 ziegelF = mix(vec3(0.46, 0.24, 0.18), vec3(0.34, 0.28, 0.27), step(0.7, h3));
    if (hoch > oben) c = !giebel && hoch < hh + first ? ziegelF * (0.9 + 0.16 * step(0.5, fract(hoch / 0.5))) : himmel;
    else {
      c = h1 < 0.2 ? vec3(0.8, 0.7, 0.5) : h1 < 0.4 ? vec3(0.78, 0.62, 0.56) : h1 < 0.52 ? vec3(0.62, 0.38, 0.3) : vec3(0.84, 0.8, 0.72);
      c *= 0.9 + 0.1 * rauschen(vec2(quer, hoch));
      float ax = br / max(2.0, floor(br / (1.9 + 0.8 * h4))), ix = floor(lx / ax), fx = abs(fract(lx / ax) - 0.5) * ax, st = floor(hoch / gh), fy = hoch - st * gh, je = h21(vec2(ix + hz * 17.0, st) + seed);
      if (fwH && st > 0.5 && (fy < 0.24 || abs(fy - 0.95) < 0.07 || ax * 0.5 - fx < 0.1 || abs(fx - 0.62) < 0.07)) c = h4 < 0.4 ? vec3(0.4, 0.17, 0.13) : vec3(0.22, 0.17, 0.14);
      if (st > 0.5 && fx < 0.55 && fy > 0.95 && fy < 2.35 && hoch < oben - 0.5) {
        bool holz = fx > 0.47 || fx < 0.03 || fy < 1.03 || fy > 2.27 || abs(fy - 1.85) < 0.03;
        vec3 glas = je < 0.25 ? vec3(0.6, 0.57, 0.52) : vec3(0.15, 0.17, 0.2) + 0.12 * (fy - 0.95); // Vorhang oder dunkle Scheibe
        c = holz ? vec3(0.86, 0.85, 0.82) : mix(glas, vec3(0.95, 0.75, 0.42), uNacht * step(0.5, je) * step(0.84, h21(vec2(hz, 23.0) + seed)));
      } else if (st < 0.5) {
        if (h3 > 0.45) { // Laden: Schaufenster zwischen Pfeilern, Schildband darüber
          if (fy > 2.45 && fy < 2.8 && lx > 0.5 && br - lx > 0.5) c = h4 < 0.33 ? vec3(0.2, 0.3, 0.25) : h4 < 0.66 ? vec3(0.45, 0.2, 0.18) : vec3(0.25, 0.28, 0.36);
          else if (fy > 0.35 && fy < 2.4 && ax * 0.5 - fx > 0.18) c = mix(vec3(0.17, 0.19, 0.21), vec3(0.34, 0.33, 0.3), je) * (0.8 + 0.2 * fy);
        } else if (abs(ix - floor(br / ax * 0.5)) < 0.5) { if (fx < 0.6 && fy < 2.35) c = h4 < 0.5 ? vec3(0.27, 0.19, 0.13) : vec3(0.2, 0.3, 0.26); }
        else if (fx < 0.5 && fy > 0.95 && fy < 2.3) c = fx > 0.43 || fy < 1.03 || fx < 0.03 ? vec3(0.86, 0.85, 0.82) : vec3(0.16, 0.18, 0.2);
      }
      if (!giebel && hh - hoch < 0.3) c *= 0.7;
      if (min(lx, br - lx) < 0.06) c *= 0.7; // Fuge zum Nachbarhaus
    }
  }
  c = mix(c, himmel, 0.22);
  return mix(c, c * vec3(0.1, 0.12, 0.2), uNacht);
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
vec3 leuchten = vec3(0.0);
{
  float a = floor(vArt + 0.5);
  float flaeche = mod(a, 4.0);
  bool laden = mod(floor(a / 4.0), 2.0) > 0.5;
  float kat = floor(a / 8.0);
  float s = vStil.w;
  vec3 farbe = vStil.rgb; float rau = 0.85;
  vec2 w = vFass.xy;
  // Kein Strom: Deckenlampen sind aus. Nur in den Häusern, deren Fenster auch außen leuchten, brennt je 7-m-Feld ein Licht
  float stilH = min(s, 254.0 / 255.0); bool an = uNacht > 0.01 && hausAn(stilH); vec3 schein = an ? hausSchein(stilH) * uNacht : vec3(0.0);
  if (flaeche < 0.5) { // Boden
    if (kat < 0.5) { // Parkett
      vec2 p = w / vec2(0.12, 0.9); p.y += h21(vec2(floor(p.x), 3.0));
      vec2 f = fract(p);
      vec3 holz = mix(vec3(0.42, 0.28, 0.16), vec3(0.58, 0.4, 0.24), h21(floor(p))) * (0.85 + 0.25 * rauschen(vec2(w.x * 30.0, w.y * 2.0)));
      farbe = holz * (1.0 - 0.4 * step(min(f.x, f.y), 0.04)); rau = 0.55;
      if (s > 0.6) { farbe = mix(vec3(0.6, 0.6, 0.58), vec3(0.75, 0.74, 0.7), rauschen(w * 2.0)); rau = 0.7; } // Teppich/Laminat
    } else if (kat == 4.0 || kat == 5.0 || kat == 13.0) { // Gastro: Fliesen schräg
      vec2 p = vec2(w.x + w.y, w.x - w.y) / 0.42; vec2 f = fract(p);
      farbe = mix(vec3(0.15, 0.13, 0.12), vec3(0.72, 0.66, 0.58), mod(floor(p.x) + floor(p.y), 2.0)) * (1.0 - 0.3 * step(min(f.x, f.y), 0.03)); rau = 0.35;
    } else if (kat == 16.0) { // Wirtshaus (Junkernschänke): breite dunkle Eichendielen, ausgetreten
      vec2 p = w / vec2(0.26, 2.4); p.y += h21(vec2(floor(p.x), 7.0)); vec2 f = fract(p);
      farbe = mix(vec3(0.26, 0.17, 0.1), vec3(0.36, 0.24, 0.14), h21(floor(p))) * (0.85 + 0.25 * rauschen(vec2(w.x * 22.0, w.y * 1.5)));
      farbe *= 1.0 - 0.5 * step(f.x, 0.035) - 0.3 * step(f.y, 0.01); rau = 0.6;
    } else if (kat == 14.0) { // Ratskeller: große unregelmäßige Sandsteinplatten
      vec2 p = w / vec2(0.9, 0.6); p.x += 0.5 * mod(floor(p.y), 2.0); vec2 f = fract(p);
      farbe = mix(vec3(0.46, 0.36, 0.3), vec3(0.6, 0.5, 0.42), h21(floor(p))) * (0.85 + 0.25 * rauschen(w * 2.0)) * (1.0 - 0.45 * step(min(f.x, f.y), 0.03)); rau = 0.8;
    } else if (kat == 8.0) { // Juwelier: dunkler polierter Marmor mit hellen Adern, große Platten, sehr glatt
      vec2 p = w / 1.0; vec2 f = fract(p); vec2 q = w * 1.3 + h21(floor(p)) * 7.0;
      float ader = smoothstep(0.022, 0.0, abs(rauschen(q) + 0.5 * rauschen(q * 2.7) - 0.75)) * (0.5 + 0.5 * rauschen(q * 0.6));
      farbe = mix(vec3(0.12, 0.12, 0.13), vec3(0.2, 0.19, 0.2), rauschen(w * 0.8 + h21(floor(p)))) + vec3(0.26, 0.25, 0.24) * ader;
      farbe *= 1.0 - 0.4 * step(min(f.x, f.y), 0.006); rau = 0.12;
    } else if (kat == 9.0) { // Bank: heller Naturstein
      vec2 p = w / 0.8; vec2 f = fract(p);
      farbe = vec3(0.55, 0.53, 0.5) * (0.8 + 0.3 * rauschen(w * 1.5)) * (1.0 - 0.3 * step(min(f.x, f.y), 0.015)); rau = 0.2;
    } else if (kat == 6.0) { // Mode: Teppichboden, warmgrau mit feinem Flor und Laufspuren
      farbe = mix(vec3(0.44, 0.4, 0.37), vec3(0.52, 0.48, 0.44), rauschen(w * 6.0)) * (0.9 + 0.1 * rauschen(w * 40.0)); rau = 0.95;
    } else if (kat == 7.0) { // Elektronik: große anthrazitfarbene Feinsteinfliesen
      vec2 p = w / 1.2; vec2 f = fract(p);
      farbe = vec3(0.24, 0.25, 0.26) * (0.9 + 0.15 * h21(floor(p))) * (1.0 - 0.35 * step(min(f.x, f.y), 0.01)); rau = 0.3;
    } else if (kat == 10.0) { // Friseur: schwarz-weißes Schachbrett, glänzend
      vec2 p = w / 0.33; vec2 f = fract(p);
      farbe = mix(vec3(0.1, 0.1, 0.11), vec3(0.86, 0.85, 0.82), mod(floor(p.x) + floor(p.y), 2.0)) * (1.0 - 0.25 * step(min(f.x, f.y), 0.02)); rau = 0.25;
    } else if (kat == 2.0) { // Apotheke: warmer cremefarbener Vinylboden in Bahnen, kaum Fugen
      vec2 p = w / vec2(2.0, 0.5); vec2 f = fract(p);
      farbe = mix(vec3(0.74, 0.69, 0.6), vec3(0.8, 0.75, 0.66), rauschen(w * 3.0)) * (1.0 - 0.08 * step(f.x, 0.006)); rau = 0.45;
    } else if (kat == 3.0) { // Arzt: graublaues Linoleum ohne Fugen, leicht gesprenkelt
      farbe = mix(vec3(0.5, 0.56, 0.6), vec3(0.58, 0.63, 0.66), rauschen(w * 8.0)) * (0.94 + 0.08 * h21(floor(w * 40.0))); rau = 0.5;
    } else if (kat == 1.0) { // Supermarkt: große graue Feinsteinfliesen mit Sprenkeln, Laufbahn abgetreten
      vec2 p = w / 0.6; vec2 f = fract(p);
      farbe = vec3(0.66, 0.65, 0.62) * (0.92 + 0.1 * h21(floor(p))) * (0.9 + 0.14 * step(0.85, h21(floor(w * 60.0)))) * (1.0 - 0.3 * step(min(f.x, f.y), 0.015)); rau = 0.35;
    } else if (kat == 11.0) { // sonstige Läden (13.12.): Belag nach Ladensorte (Rotkanal ×20, siehe backen.ts), unbekannt nach Stilwert
      float so = floor(vStil.r * 255.0 / 20.0 + 0.5);
      if (so < 0.5) so = s < 0.35 ? 0.0 : s < 0.6 ? 6.0 : s < 0.8 ? 3.0 : 2.0;
      if (so == 2.0 || so == 1.0) { // Buch/Leder: dunkle, geölte Dielen
        vec2 p = w / vec2(0.2, 1.8); p.y += h21(vec2(floor(p.x), 5.0)); vec2 f = fract(p);
        farbe = mix(vec3(0.3, 0.19, 0.11), vec3(0.42, 0.28, 0.16), h21(floor(p))) * (0.85 + 0.25 * rauschen(vec2(w.x * 26.0, w.y * 1.8)));
        farbe *= 1.0 - 0.45 * step(f.x, 0.04) - 0.25 * step(f.y, 0.012); rau = 0.5;
      } else if (so == 3.0 || so == 7.0) { // Deko/Spielzeug: helle Eiche, diagonal versetzt verlegt (kein echtes Fischgrät)
        vec2 r = vec2(w.x + w.y, w.y - w.x) * 0.7071 / 0.09; float reihe = floor(r.x / 6.0);
        vec2 p = vec2(r.x, r.y + mod(reihe, 2.0) * 3.0) / vec2(6.0, 1.0); vec2 f = fract(p);
        farbe = mix(vec3(0.62, 0.48, 0.32), vec3(0.74, 0.6, 0.42), h21(floor(p) + reihe)) * (0.9 + 0.18 * rauschen(vec2(w.x * 18.0, w.y * 18.0)));
        farbe *= 1.0 - 0.35 * step(min(f.x, f.y), 0.05); rau = 0.5;
        if (so == 7.0) { float tf = h21(floor(w / 1.2)); farbe = mix(farbe, tf > 0.93 ? vec3(0.85, 0.3, 0.22) : vec3(0.2, 0.42, 0.85), 0.8 * step(0.84, tf)); } // Spielteppich-Felder blau/rot
      } else if (so == 4.0) { // Fahrradladen: versiegelter Industrieestrich, Reifenspuren
        farbe = mix(vec3(0.44, 0.45, 0.46), vec3(0.52, 0.53, 0.53), rauschen(w * 1.3)) * (0.94 + 0.08 * rauschen(w * 25.0));
        farbe *= 1.0 - 0.18 * smoothstep(0.03, 0.0, abs(fract(w.x / 4.0 + 0.3 * sin(w.y * 0.5)) - 0.5)); rau = 0.35;
      } else if (so == 6.0) { // Blumen (und ein Teil der unbekannten): Terrakottafliesen
        vec2 p = w / 0.3; vec2 f = fract(p);
        farbe = mix(vec3(0.6, 0.33, 0.22), vec3(0.7, 0.42, 0.28), h21(floor(p))) * (0.88 + 0.16 * rauschen(w * 6.0)) * (1.0 - 0.4 * step(min(f.x, f.y), 0.05)); rau = 0.7;
      } else { // Optiker und Rest: helle Ladenfliesen
        vec2 p = w / 0.6; vec2 f = fract(p);
        farbe = vec3(0.78, 0.78, 0.76) * (0.9 + 0.12 * h21(floor(p))) * (1.0 - 0.25 * step(min(f.x, f.y), 0.02)); rau = 0.3;
      }
    } else { // helle Ladenfliesen
      vec2 p = w / 0.6; vec2 f = fract(p);
      farbe = vec3(0.78, 0.78, 0.76) * (0.9 + 0.12 * h21(floor(p))) * (1.0 - 0.25 * step(min(f.x, f.y), 0.02)); rau = 0.3;
    }
    farbe *= 0.85 + 0.15 * rauschen(w * 0.4);
    // Dreck, Scherben, getrocknete Flecken
    farbe *= 1.0 - 0.4 * smoothstep(0.62, 0.85, rauschen(w * 0.8 + s * 3.0));
    farbe = mix(farbe, vec3(0.2, 0.06, 0.05), 0.6 * step(0.93, rauschen(w * 0.45 + 40.0 + s)));
  } else if (flaeche < 1.5) { // Wand
    float u = vFass.x, v = vFass.y, L = vFass.z;
    // Tapeten/Putz: eigene Farbtöne, nicht die Fassade
    float wahl = fract(s * 13.7 + kat * 0.31);
    vec3 tapete = wahl < 0.2 ? vec3(0.62, 0.56, 0.44) : wahl < 0.4 ? vec3(0.5, 0.56, 0.48) : wahl < 0.55 ? vec3(0.6, 0.52, 0.48)
      : wahl < 0.7 ? vec3(0.46, 0.5, 0.56) : wahl < 0.85 ? vec3(0.66, 0.62, 0.52) : vec3(0.58, 0.58, 0.56);
    if (kat < 0.5 && fract(s * 5.3) > 0.5) tapete *= 0.92 + 0.08 * step(0.5, fract(u / 0.18)); // Streifentapete
    if (kat == 14.0) tapete = vec3(0.8, 0.76, 0.68); // Ratskeller: gekalkt
    if (kat == 16.0) tapete = vec3(0.84, 0.8, 0.72); // Wirtshaus: gekalkt über dunkler Vertäfelung (unten)
    farbe = tapete * (0.9 + 0.1 * rauschen(vec2(u, v) * 3.0));
    // Schmutz: Wasserflecken von oben, Grauschleier unten, ein paar Schrammen
    float fleck = smoothstep(0.55, 0.8, rauschen(vec2(u * 0.7, v * 0.25) + s * 9.0));
    farbe *= 1.0 - 0.35 * fleck - 0.25 * (1.0 - smoothstep(0.0, 0.7, v));
    if (kat == 16.0 && v < 1.3) {
      // Wirtshaus: dunkle Eichenvertäfelung bis Brusthöhe – Felder mit Rahmen, oben Abschlussleiste
      float fu = fract(u / 0.62), fv = (v - 0.12) / 1.0;
      vec3 eiche = vec3(0.28, 0.18, 0.1) * (0.85 + 0.2 * rauschen(vec2(u * 18.0, v * 2.0)));
      bool rahmen = fu < 0.1 || fu > 0.9 || fv < 0.08 || fv > 0.9 || v < 0.12;
      farbe = rahmen ? eiche * 0.82 : eiche * (fu < 0.16 || fv < 0.16 ? 1.18 : 1.0);
      if (v > 1.2) farbe = eiche * (v > 1.26 ? 1.25 : 0.7);
    }
    if (laden && kat > 0.5 && v < 1.4 && (kat == 4.0 || kat == 13.0 || kat == 3.0 || kat == 2.0)) farbe = mix(vec3(0.85), vec3(0.95), step(0.5, mod(floor(u / 0.2) + floor(v / 0.2), 2.0))) * 0.95;
    if (v < 0.09) { farbe = vec3(0.28, 0.24, 0.2); rau = 0.5; } // Fußleiste
    // Fenster am gleichen Raster wie außen
    float abstand = 2.5 + fract(s * 7.3) * 1.2;
    float fb = 1.05 + fract(s * 3.1) * 0.35, fh = 1.45 + fract(s * 5.7) * 0.25;
    if (L > 2.2) {
      float zahl = max(1.0, floor((L - 1.4) / abstand));
      float off = (L - zahl * abstand) * 0.5;
      float fu = (u - off) / abstand;
      float iu = floor(fu), ru = (fract(fu) - 0.5) * abstand;
      float b = fb, hh = fh, sohle = 0.95;
      if (laden && kat != 14.0 && kat != 16.0) { b = abstand * 0.84; hh = 2.5; sohle = 0.3; } // Ratskeller: kleine Fenster statt Schaufenster
      if (kat == 16.0) { b = min(1.15, abstand * 0.6); hh = 1.85; sohle = 1.32; } // Wirtshaus (11.12. abends): hohe Sprossenfenster über der Vertäfelung wie außen, keine Schaufenster
      bool spalte = iu >= 0.0 && iu < zahl;
      bool tuerSpalte = !laden && abs(iu - floor(zahl * 0.5)) < 0.5 && s > 0.25;
      if (spalte && !tuerSpalte && abs(ru) < b * 0.5 + 0.08 && v > sohle - 0.1 && v < sohle + hh + 0.08) {
        farbe = kat == 16.0 ? vec3(0.3, 0.19, 0.12) : vec3(0.9, 0.9, 0.88); rau = 0.5;
        if (abs(ru) < b * 0.5 && v > sohle && v < sohle + hh) {
          float sprosse = laden ? 0.0 : step(abs(ru), 0.03) + step(abs(v - sohle - hh * 0.62), 0.03);
          // Wirtshaus: Kreuzstock + kleine Scheiben (Foto: Sprossen je ~0,3 m)
          if (kat == 16.0) sprosse = step(abs(ru), 0.035) + step(abs(fract(ru / (b * 0.25) + 0.5) - 0.5) * b * 0.25, 0.018) + step(abs(fract((v - sohle) / (hh / 6.0)) - 0.5) * hh / 6.0, 0.018) + step(abs(v - sohle - hh * 0.66), 0.035);
          vec3 hell = aussenBlick(v);
          farbe = mix(hell * 0.3, kat == 16.0 ? vec3(0.32, 0.2, 0.13) : vec3(0.9), clamp(sprosse, 0.0, 1.0)); rau = 0.1;
          leuchten = hell * (1.0 - clamp(sprosse, 0.0, 1.0)) * 0.6;
        }
      }
    }
  } else if (flaeche < 2.5) { // Decke
    farbe = vec3(0.8, 0.79, 0.75) * (0.95 + 0.05 * rauschen(w)) * (1.0 - 0.16 * smoothstep(0.62, 0.9, rauschen(w * 0.45 + s * 5.0)));
    if (kat == 16.0 || ((kat == 4.0 || kat == 5.0) && s < 0.6)) {
      // Wirtshaus und ein Teil der Lokale: Balkendecke – dunkle Deckenbalken alle 0,9 m, dazwischen gekalkter Putz; Lampen als warme Kugeln zwischen den Balken
      float bf = fract(w.x / 0.9);
      farbe = vec3(0.8, 0.76, 0.68) * (0.9 + 0.1 * rauschen(w * 2.0));
      if (bf < 0.24) farbe = vec3(0.24, 0.15, 0.08) * (0.8 + 0.3 * rauschen(vec2(w.x * 3.0, w.y * 12.0))) * (bf < 0.03 || bf > 0.21 ? 0.7 : 1.0);
      vec2 pl = vec2(fract(w.x / 1.8) - 0.75, fract(w.y / 2.6) - 0.5) * vec2(1.8, 2.6);
      if (length(pl) < 0.16) { farbe = vec3(1.0, 0.86, 0.62); leuchten = schein * step(max(mod(floor(w.x / 1.8), 4.0), mod(floor(w.y / 2.6), 3.0)), 0.5) * 1.2; }
      rau = 0.8;
    } else {
    if (laden) { // abgehängte Rasterdecke: Platten 60 cm, dünne Schienen, einzelne Platten verfärbt
      vec2 r = abs(fract(w / 0.6) - 0.5);
      farbe *= 0.93 + 0.1 * h21(floor(w / 0.6) + s);
      if (max(r.x, r.y) > 0.478) farbe = vec3(0.74, 0.73, 0.7);
    }
    vec2 p = w / (laden ? 2.4 : 3.2); vec2 f = fract(p) - 0.5;
    float lampe = laden ? step(abs(f.x), 0.22) * step(abs(f.y), 0.06) : step(length(f), 0.07);
    if (lampe > 0.5) { farbe = vec3(1.0); leuchten = schein * step(max(mod(floor(p.x), 3.0), mod(floor(p.y), 3.0)), 0.5) * 1.3; }
    }
  } else { // Türrahmen und Schwelle
    farbe = laden ? vec3(0.16, 0.17, 0.18) : vec3(0.35, 0.24, 0.15); rau = 0.5;
  }
  diffuseColor.rgb = farbe;
  roughnessFactor = rau;
  // Licht, das von Fenstern und Lampen im Raum herumstreut (statt echter Lichter)
  // Decke: bekommt kein Sonnenlicht ab, nur das vom Boden zurückgeworfene (22.12. heller, war dunkelgrau)
  leuchten += farbe * vec3(${INNEN_STREU}) * (flaeche > 1.5 && flaeche < 2.5 ? 1.9 : 1.0) * (1.0 - 0.87 * uNacht);
  if (an) { // Schein im Raum: Boden und Decke hell um das Licht, Wände gleichmäßig
    vec2 feld = laden ? vec2(7.2) : vec2(9.6), mitte = laden ? vec2(1.2) : vec2(1.6);
    if (kat == 16.0 || ((kat == 4.0 || kat == 5.0) && s < 0.6)) { feld = vec2(7.2, 7.8); mitte = vec2(1.35, 1.3); }
    vec2 zu = mod(w - mitte + feld * 0.5, feld) - feld * 0.5;
    leuchten += farbe * schein * (flaeche < 0.5 || (flaeche > 1.5 && flaeche < 2.5) ? 0.03 + 0.24 / (1.0 + dot(zu, zu) * 0.55) : 0.10);
  }
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += leuchten;`)
      // drinnen kommt kaum Himmelslicht an: Umgebungslicht dämpfen, warm färben
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= vec3(${INNEN_HIMMEL}); reflectedLight.indirectSpecular *= 0.3;`);
  };
  return m;
}

// ---------------------------------------------------------------------------
// Boden: Luftbild aus der Ferne, nah Asphalt, Pflaster, Gehwegplatten, Gras nach der Bodenkarte
// ---------------------------------------------------------------------------
/** Nässe der Fahrbahn 0..1 (nachts: Pfützen glänzen im Mond- und Feuerlicht) – haupt.ts setzt es aus dem Nachtanteil */
export const BODEN_NASS = { value: 0 };
/** Regennässe auf Pflaster, Platten und Schotter 0..1 (wetter.ts), nur am Tag: nachts höbe sich davor niemand mehr ab; bei 0 sieht der Boden aus wie ohne Wetter */
export const BODEN_REGEN = { value: 0 };
function bodenMaterial(luft: THREE.Texture, karte: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map: luft, roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tRausch = { value: rauschTabelle() }; sh.uniforms.uKarte = { value: karte }; sh.uniforms.uNass = BODEN_NASS; sh.uniforms.uRegenNass = BODEN_REGEN; sh.uniforms.tRelief = { value: R.reliefTafel() }; laternenUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWelt;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWelt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
${R.RELIEF_KOPF}
uniform sampler2D uKarte, tRausch; uniform float uNass, uRegenNass; varying vec3 vWelt;${LATERNEN_GLSL}
float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rauschen(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return 0.5 * rauschen(p) + 0.3 * rauschen(p * 2.7) + 0.2 * rauschen(p * 7.1); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * laternenlicht(vWelt);')
      .replace('#include <map_fragment>', `#include <map_fragment>
float bodenRau = 0.95, bodenAnteil = 0.0, bodenFilm = 0.0; ${R.BODEN_VORHER}
{
  vec2 w = vec2(vWelt.x, -vWelt.z);
  float dist = length(vWelt - cameraPosition);
  vec2 wack = vec2(rauschen(w * 0.9), rauschen(w * 0.9 + 17.0)) - 0.5;
  float klasse = mod(floor(texture2D(uKarte, vMapUv + wack * (0.9 / 512.0)).r * 255.0 + 0.5), 16.0);
  {
    // Kante Asphalt/Gehweg: Fahrbahnanteil aus den vier Nachbarpixeln bilinear, scharf bei 0,5 (genau am Bordstein)
    vec2 tp = vMapUv * 512.0 - 0.5, tf = fract(tp), tb = (floor(tp) + 0.5) / 512.0;
    vec4 r4 = floor(vec4(texture2D(uKarte, tb).r, texture2D(uKarte, tb + vec2(1.0 / 512.0, 0.0)).r,
      texture2D(uKarte, tb + vec2(0.0, 1.0 / 512.0)).r, texture2D(uKarte, tb + vec2(1.0 / 512.0)).r) * 255.0 + 0.5);
    vec4 k4 = mod(r4, 16.0), a4 = floor(r4 / 16.0) / 15.0;
    // Seit 10.12. spät nicht nur gegen Gehweg: auch Inseln aus Platten/Gras/leeren Pixeln zwischen zwei Fahrbahnen
    // (Bürgerstraße) hatten 0,5-m-Treppen. Nur wo eine Fahrbahn nah ist (Anteil > 0), damit Asphaltflächen nicht ausfransen.
    // Die Maske entscheidet auch ohne Asphalt im 2x2-Block: an flachen Kanten weicht die 1x-gezeichnete Klasse 1–2 px
    // von der 4x-Maske ab, dort lagen Gehwegpixel mit vollem Fahrbahnanteil zwischen Gehwegpixeln (Treppen in Läufen).
    // Nur Gehweg (2), Gras (4), Platten (11) und leere Pixel (0); Klinker, Parkplatz, Pflaster bleiben wie gezeichnet.
    if (k4.x == k4.y && k4.y == k4.z && k4.z == k4.w) klasse = k4.x; // 22.12.: der verrauschte Griff traf sonst Pixel außerhalb des Blocks
    float andere = k4.x != 1.0 ? k4.x : k4.y != 1.0 ? k4.y : k4.z != 1.0 ? k4.z : k4.w;
    bool weich = andere == 0.0 || andere == 2.0 || andere == 4.0 || andere == 11.0 || andere == 13.0 || andere == 5.0 || andere == 14.0; // 5/14 Pflaster seit 22.12. (Einmündungen der Asphaltgassen); 13 Bahnhofsplatz seit 11.12. abends (Fahrgassen über den Platz waren treppig)
    if (weich && max(max(a4.x, a4.y), max(a4.z, a4.w)) > 0.0 && (klasse == 1.0 || klasse == andere)) {
      float a = mix(mix(a4.x, a4.y, tf.x), mix(a4.z, a4.w, tf.x), tf.y);
      klasse = a > 0.5 ? 1.0 : andere;
    }
    // 11.12.: Kanten zwischen Flächenklassen (Rasen/Pflaster/Platten/leer, Wilhelmsplatz, Theaterplatz) waren 0,5-m-Treppen der
    // Karte – liegen im 2x2-Block genau zwei Klassen (ohne Asphalt), entscheidet deren bilinearer Anteil mit leichtem Rauschen:
    // schräge und runde Kanten statt Stufen. Asphaltkanten bleiben wie oben über den Fahrbahnanteil entschieden.
    // Auch drei oder vier Klassen (Rasen, schmaler Plattenstreifen, Pflaster): es gewinnt die Klasse mit dem größten Anteil.
    // (11.12. abends: Parkplatz 7 gehört jetzt dazu – Kante Bahnhofsplatz/Parkplatz war treppig; nur echte Fahrbahn 1 bleibt außen vor)
    bool asph = any(equal(k4, vec4(1.0)));
    if (!asph && klasse != 1.0 && !(k4.x == k4.y && k4.y == k4.z && k4.z == k4.w)) {
      vec2 tn = clamp(tf + (vec2(rauschen(w * 2.5), rauschen(w * 2.5 + 9.0)) - 0.5) * 0.3, 0.0, 1.0);
      vec4 bil = vec4((1.0 - tn.x) * (1.0 - tn.y), tn.x * (1.0 - tn.y), (1.0 - tn.x) * tn.y, tn.x * tn.y);
      float bestW = -1.0;
      for (int ci = 0; ci < 4; ci++) {
        float c = ci == 0 ? k4.x : ci == 1 ? k4.y : ci == 2 ? k4.z : k4.w;
        float wc = dot(bil, vec4(equal(k4, vec4(c))));
        if (wc > bestW) { bestW = wc; klasse = c; }
      }
    }
  }
  vec3 luft = diffuseColor.rgb;
  vec3 d = luft; float anteil = 0.0; float rau = 0.95;
  float nahN = 1.0 - smoothstep(6.0, 26.0, dist); // Fugenrelief der Platten
  if (klasse == 1.0 || klasse == 7.0) { // Asphalt
    d = vec3(0.16, 0.16, 0.17) * (0.8 + 0.4 * fbm(w * 3.0)) + 0.03 * h21(floor(w * 40.0));
    if (klasse == 7.0) d = mix(d, vec3(0.8), step(abs(fract(w.x / 2.6) - 0.5), 0.03) * step(fract(w.y / 5.0), 0.9));
    anteil = 0.86; rau = 0.82; kornMass = 1.0;
    // nass (13.12., Nachtstimmung): dunkler, in Pfützen fast spiegelnd
    if (uNass > 0.0) {
      float pf = smoothstep(0.52, 0.68, fbm(w * 0.21 + 3.7));
      d *= 1.0 - uNass * (0.18 + 0.3 * pf);
      rau = mix(rau, mix(0.42, 0.06, pf), uNass); kornMass *= 1.0 - uNass * pf * 0.95; // Wasser liegt glatt über dem Korn
    }
  } else if (klasse == 2.0) { // Gehwegplatten 40 x 40
    vec2 p = w / 0.4; vec2 f = fract(p);
    float fuge = step(min(f.x, f.y), 0.05);
    d = vec3(0.56, 0.54, 0.5) * (0.85 + 0.25 * h21(floor(p))) * (1.0 - 0.45 * fuge);
    anteil = 0.86; rau = 0.8; kornMass = 0.5; neig = steinNeigung(fract(p - 0.025) - 0.5, 0.05, floor(p), 0.035) * nahN;
  } else if (klasse == 14.0) { // Reihenpflaster der Fußgängerzonen
    // 11.12. abends, Foto weender.jpg (Ausschnitt runde11/weender_foto_pfl2.jpg): gerade Reihen ~11 cm, Steine 9-16 cm lang mit
    // versetzten Stoßfugen, gesprenkelter Granit; Fugenbild wie beim Bogenpflaster ab ~5 m ausgeblendet
    // 12.12. Nacht: Gehrichtung aus dem Grünkanal (1..16 → Winkel in 11,25°-Schritten), Reihen quer dazu; 0 = Weltachse wie vorher
    float rc = floor(texture2D(uKarte, vMapUv).g * 255.0 / 15.0 + 0.5);
    float rw = rc > 0.5 ? (rc - 1.0) * 0.19635 : 1.5708;
    vec2 rt = vec2(cos(rw), sin(rw)), wr = vec2(dot(w, vec2(rt.y, -rt.x)), dot(w, rt));
    float ry = floor(wr.y / 0.11), lang = 0.1 + 0.05 * h21(vec2(ry, 2.0));
    vec2 p = vec2((wr.x + h21(vec2(ry, 7.0)) * 0.3) / lang, wr.y / 0.11);
    vec2 f = fract(p) - 0.5;
    float nahS = 1.0 - smoothstep(4.0, 11.0, dist);
    float stein = mix(0.84, smoothstep(0.5, 0.4 + 0.05 * h21(floor(p) + 9.1), max(abs(f.x), abs(f.y))), nahS);
    float sh = h21(floor(p)), st = h21(floor(p) + 5.3);
    vec3 sf = st < 0.6 ? vec3(0.53, 0.555, 0.61) : vec3(0.49, 0.51, 0.56);
    float korn = h21(floor(w * 65.0)), korn2 = h21(floor(w * 140.0) + 3.1);
    sf *= 0.8 + 0.24 * korn + 0.16 * step(0.88, korn2) - 0.12 * step(korn2, 0.14);
    d = mix(vec3(0.22, 0.22, 0.22), sf * (0.88 + 0.2 * sh), stein);
    anteil = 0.88; rau = 0.66; kornMass = 0.7;
    vec2 ng = steinNeigung(f, 0.2, floor(p), 0.2) * nahS; neig = ng.x * vec2(rt.y, -rt.x) + ng.y * rt;
  } else if (klasse == 3.0) { // Altstadtpflaster
    if (w.x > -152.0 && w.x < -119.0 && w.y > 460.0 && w.y < 524.0) {
      // 12.12. Nacht, Foto rathaus_gaenseliesel.jpg (runde12/markt_boden_foto.jpg): der Markt hat kein Bogenpflaster, sondern gerades
      // Reihenpflaster aus ~12-cm-Granit in großen Feldern (~6 m), eingefasst von dunklen Bändern (~0,4 m)
      vec2 fq = fract((w - vec2(-150.0, 462.0)) / 6.0) * 6.0;
      float band = step(min(min(fq.x, 6.0 - fq.x), min(fq.y, 6.0 - fq.y)), 0.2);
      float ry = floor(w.y / 0.12);
      vec2 p = vec2((w.x + h21(vec2(ry, 7.0)) * 0.3) / (0.11 + 0.04 * h21(vec2(ry, 2.0))), w.y / 0.12);
      vec2 f = fract(p) - 0.5;
      float nahS = 1.0 - smoothstep(4.0, 11.0, dist);
      float stein = mix(0.84, smoothstep(0.5, 0.38 + 0.06 * h21(floor(p) + 9.1), max(abs(f.x), abs(f.y))), nahS);
      float sh = h21(floor(p)), st = h21(floor(p) + 5.3);
      vec3 sf = st < 0.55 ? vec3(0.55, 0.575, 0.63) : vec3(0.5, 0.52, 0.575);
      float korn = h21(floor(w * 65.0)), korn2 = h21(floor(w * 140.0) + 3.1);
      sf *= 0.82 + 0.22 * korn + 0.12 * step(0.86, korn2) - 0.1 * step(korn2, 0.12);
      // 12.12. früh (runde13/marktplatz_cmp.jpg): Bänder im Foto nur gut ein Drittel dunkler als die Felder, im Spiel lief neben der
      // Abnahmekamera ein fast schwarzer Streifen – Ton angehoben
      if (band > 0.5) sf = vec3(0.34, 0.35, 0.375) * (0.85 + 0.2 * korn);
      d = mix(vec3(0.22, 0.22, 0.22), sf * (0.88 + 0.2 * sh), stein);
      anteil = 0.88; rau = 0.66; kornMass = 0.7; neig = steinNeigung(f, 0.2, floor(p), 0.2) * nahS;
    } else {
    // 11.12. abends: Segmentbogenpflaster aus ~9-cm-Granitwürfeln (Foto weender.jpg: Bögen ~1,8 m breit), vorher 20×15-cm-Rechtecke
    // im Läuferverband. Fugenbild ab ~5 m ausgeblendet (bis 11 m) (sonst Moiré), dort bleibt nur der mittlere Ton mit Stein-Helligkeit
    float sa = fract(w.x / 1.8) - 0.5, sb = floor(w.x / 1.8);
    vec2 p = vec2(w.x / 0.095, (w.y - 1.3 * sa * sa) / 0.095);
    p.x += 0.5 * step(1.0, mod(floor(p.y), 2.0));
    vec2 f = fract(p) - 0.5;
    float nahS = 1.0 - smoothstep(4.0, 11.0, dist);
    float stein = mix(0.84, smoothstep(0.5, 0.36 + 0.06 * h21(floor(p) + 9.1), max(abs(f.x), abs(f.y))), nahS);
    float sh = h21(floor(p) + sb * 17.0), st = h21(floor(p) + 5.3 + sb * 3.0);
    // 11.12.: Foto Weender/Markt zeigt neutral graues Granitpflaster mit Körnung (gemessen 171/167/166 in der Sonne),
    // vorher beige (176/165/149); Körnung als feines Korn je ~1,5 cm, Fugen dunkel
    // Sonne und Luftbild-Anteil wärmen; Steine daher leicht kühl angesetzt (Ergebnis im Bild ~neutral)
    vec3 sf = st < 0.5 ? vec3(0.55, 0.58, 0.645) : st < 0.88 ? vec3(0.505, 0.53, 0.59) : vec3(0.6, 0.6, 0.63);
    float korn = h21(floor(w * 65.0)), korn2 = h21(floor(w * 140.0) + 3.1);
    sf *= 0.82 + 0.22 * korn + 0.12 * step(0.86, korn2) - 0.1 * step(korn2, 0.12);
    d = mix(vec3(0.24, 0.24, 0.24), sf * (0.86 + 0.24 * sh), stein);
    anteil = 0.88; rau = 0.66; kornMass = 0.7; neig = steinNeigung(f, 0.22, floor(p), 0.22) * nahS;
    }
  } else if (klasse == 13.0) { // Bahnhofsplatz: große Betonplatten 0,8 m, warm hell (Foto bahnhof_front 195/173/153)
    vec2 p = w / 0.8; vec2 f = fract(p);
    float fuge = step(min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), 0.012);
    float st = h21(floor(p));
    d = vec3(0.6, 0.49, 0.42) * (0.9 + 0.14 * st + 0.05 * rauschen(w * 0.4)) * (1.0 - 0.3 * fuge);
    d *= 1.0 - 0.06 * smoothstep(0.6, 0.9, h21(floor(w * 9.0))); // Abrieb, Flecken
    anteil = 0.92; rau = 0.75; kornMass = 0.45; neig = steinNeigung(f - 0.5, 0.02, floor(p), 0.025) * nahN;
  } else if (klasse == 12.0) { // Klinker im Fischgrät (Johanniskirchhof, Foto: rötlich-violett 154/139/147)
    vec2 q = w / 0.1; float diag = floor((q.x + q.y) / 2.0), lauf = mod(diag, 2.0);
    vec2 p = lauf < 0.5 ? vec2(floor(q.x / 2.0), floor(q.y)) : vec2(floor(q.x), floor(q.y / 2.0));
    vec2 f = lauf < 0.5 ? vec2(fract(q.x / 2.0), fract(q.y)) : vec2(fract(q.x), fract(q.y / 2.0));
    float fuge = step(min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), 0.06);
    float st = h21(p + lauf * 7.1);
    vec3 sf = st < 0.55 ? vec3(0.64, 0.45, 0.46) : st < 0.85 ? vec3(0.58, 0.48, 0.53) : vec3(0.7, 0.52, 0.47); // Nordseite liegt im Kirchenschatten, deshalb heller als gemessen
    d = mix(sf * (0.85 + 0.25 * h21(p + 3.3)), vec3(0.46, 0.42, 0.41), fuge);
    anteil = 0.9; rau = 0.72; kornMass = 0.6; neig = steinNeigung(f - 0.5, 0.12, p, 0.1) * (1.0 - smoothstep(4.0, 14.0, dist));
  } else if (klasse == 4.0 || klasse == 10.0) { // Gras
    // 12.12. spät (Robin: „Parkanlagen sehen noch sehr low aus“, runde23/park_v0): vorher eine glatte grüne Fläche halb im Luftbild.
    // Jetzt Rasen in Schichten: große Flecken (dicht/dünn, trocken-gelblich, satt-dunkel), Büschel, einzelne Halme als feine
    // Längsstriche (mit dem Abstand ausgeblendet, sonst Flimmern), Klee und Gänseblümchen, Trampelstellen mit Erde
    float gross = fbm(w * 0.07), mittel = fbm(w * 0.45 + 3.0), buesch = rauschen(w * 2.3);
    vec3 satt = vec3(0.13, 0.22, 0.06), hell = vec3(0.30, 0.38, 0.12), trocken = vec3(0.42, 0.40, 0.18);
    d = mix(satt, hell, smoothstep(0.25, 0.8, mittel));
    d = mix(d, trocken, smoothstep(0.58, 0.82, gross) * 0.55);
    d *= 0.82 + 0.3 * buesch;
    float nahG = 1.0 - smoothstep(6.0, 26.0, dist);
    if (nahG > 0.0) {
      // Halme: schmale Striche quer zur zufälligen Wuchsrichtung je Büschel
      vec2 hz = floor(w * 3.0); float wr = h21(hz) * 6.283;
      vec2 r = mat2(cos(wr), -sin(wr), sin(wr), cos(wr)) * (w * 3.0);
      float halm = h21(vec2(floor(r.x * 9.0), hz.y + 7.0));
      d *= mix(1.0, 0.72 + 0.5 * halm, nahG * 0.8);
      // Gänseblümchen und Klee (selten, in Nestern)
      vec2 bz = floor(w * 7.0); float nest = smoothstep(0.62, 0.8, rauschen(w * 0.35 + 9.0));
      float bl = step(0.985 - nest * 0.04, h21(bz + 1.7)) * step(length(fract(w * 7.0) - 0.5), 0.17);
      d = mix(d, vec3(0.92, 0.9, 0.82), bl * nahG);
      float klee = smoothstep(0.7, 0.85, rauschen(w * 1.1 + 31.0)) * step(0.5, h21(floor(w * 14.0)));
      d = mix(d, vec3(0.11, 0.25, 0.07), klee * 0.6 * nahG);
    }
    // ausgetretene Stellen: Erde schimmert durch
    float tritt = smoothstep(0.72, 0.86, rauschen(w * 0.18 + 51.0)) * smoothstep(0.45, 0.75, rauschen(w * 1.6));
    d = mix(d, vec3(0.28, 0.22, 0.15) * (0.8 + 0.3 * rauschen(w * 5.0)), tritt * 0.7);
    anteil = mix(0.72, 0.92, nahG);
    rau = 0.92;
  } else if (klasse == 5.0) {
    d = mix(vec3(0.08, 0.14, 0.05), vec3(0.18, 0.22, 0.08), fbm(w * 0.8)); anteil = 0.45;
  } else if (klasse == 6.0) {
    d = vec3(0.05, 0.09, 0.09) + 0.03 * fbm(w * 0.5 + vec2(0.0, 0.0)); anteil = 0.6; rau = 0.08;
  } else if (klasse == 8.0) {
    d = vec3(0.45, 0.4, 0.32) * (0.75 + 0.4 * h21(floor(w * 12.0))); anteil = 0.6;
  } else if (klasse == 9.0) {
    d = vec3(0.3, 0.28, 0.26) * (0.7 + 0.5 * h21(floor(w * 14.0))); anteil = 0.6;
  } else { // Höfe, Plätze, Einfahrten: Betonplatten
    vec2 p = w / vec2(1.0, 0.5); p.x += 0.5 * step(1.0, mod(floor(p.y), 2.0)); vec2 f = fract(p);
    float fuge = step(min(f.x, f.y), 0.03);
    d = vec3(0.47, 0.45, 0.42) * (0.88 + 0.2 * h21(floor(p))) * (1.0 - 0.35 * fuge); anteil = 0.55; kornMass = 0.8; neig = steinNeigung(fract(p - 0.015) - 0.5, 0.03, floor(p), 0.03) * nahN;
    // grün im Luftbild: Wiese, Hof mit Rasen (nicht unter Straßenbäumen, Klasse 11). 11.12. abends: weich statt hart
    // umgeschaltet – vorher scharfkantige, flache Grünflecken auf Plätzen (Theaterplatz, runde11/theater_gruen_zoom.jpg)
    if (klasse != 11.0) {
      float gr = smoothstep(1.04, 1.16, luft.g / max(luft.r, 0.01)) * smoothstep(1.02, 1.12, luft.g / max(luft.b, 0.01));
      // fbm nur wo grün und nah genug, dass die Details noch zählen (ab 220 m ist anteil 0). A/B 11.12. 23:55 mit Median-Probe:
      // Zweig an = Handy Markt 5,3 ms, aus = 4,3 ms; zweites fbm durch ein einfaches Rauschen ersetzt
      if (gr > 0.001 && dist < 220.0) {
        float fb = fbm(w * 0.9);
        gr *= smoothstep(0.25, 0.65, fb + gr * 0.5);
        // 12.12. (runde16/neben_v1.jpg: weicher, unscharfer Grünfleck auf den Platten): am Rand wächst das Gras zuerst in den
        // Fugen, dann deckt es; Halmkörnung aus einem Pixel-Hash (kein weiteres fbm)
        float grF = clamp(gr * 1.7 - 0.55 + fuge * 0.9, 0.0, 1.0);
        float halm = h21(floor(w * 38.0));
        vec3 gras = mix(vec3(0.15, 0.24, 0.08), vec3(0.31, 0.37, 0.13), rauschen(w * 1.3)) * (0.78 + 0.4 * halm);
        d = mix(d, gras, grF); anteil = mix(0.55, 0.62, grF); neig *= 1.0 - grF;
      }
    }
    // 11.12. abends: auf OSM-Plattenflächen (Theaterplatz) schlug das Grün der Baumkronen im Luftbild als Moosflecken durch
    // (runde11/rg_theater.png) – dort Luftbild nur noch als Helligkeit, Platten deckender
    if (klasse == 11.0) { luft = mix(luft, vec3(dot(luft, vec3(0.3, 0.59, 0.11))), 0.85); anteil = 0.75; }
  }
  if (uRegenNass > 0.0 && klasse != 1.0 && klasse != 7.0 && klasse != 4.0 && klasse != 10.0 && klasse != 5.0 && klasse != 6.0) { // Regen auf Stein; Asphalt macht uNass, Gras bleibt matt
    // nasser Stein ist deutlich dunkler, in flachen Senken steht ein Film und spiegelt den Himmel (bodenFilm, unten bei den Lichtern)
    float film = smoothstep(0.45, 0.75, rauschen(w * 0.4 + 5.0));
    d *= 1.0 - (0.5 + 0.2 * film) * uRegenNass; rau = mix(rau, 0.36, uRegenNass); neig *= 1.0 - (0.5 + 0.3 * film) * uRegenNass; bodenFilm = (0.15 + 0.85 * film) * uRegenNass;
  }
  if (klasse != 4.0 && klasse != 10.0 && klasse != 5.0 && klasse != 6.0) { // seit Wochen fegt niemand: Staub, Asche und dunkle Flecken in großen Schlieren
    vec2 fq = w * 0.17 + 23.0, fi = floor(fq); fq -= fi; // Rauschtabelle wie an den Fassaden: ein Zugriff statt vier Hashes, der Boden füllt das halbe Bild
    float fl = textureLod(tRausch, (fi + fq * fq * (3.0 - 2.0 * fq) + 0.5) / 256.0, 0.0).r * 0.65 + wack.x * 0.35 + 0.175, asche = smoothstep(0.52, 0.78, fl), staub = smoothstep(0.46, 0.22, fl);
    d *= mix(vec3(1.0), vec3(0.50, 0.47, 0.43), asche * 0.85); d = mix(d, vec3(0.40, 0.36, 0.30), staub * 0.4); rau = mix(rau, 0.95, max(asche, staub) * 0.5 * (1.0 - max(uNass, uRegenNass)));
  }
  anteil *= 1.0 - smoothstep(60.0, 220.0, dist);
  // Luftbild-Helligkeit (Schatten der Bäume, Flecken) etwas auf die Details übertragen
  float hl = dot(luft, vec3(0.3, 0.59, 0.11));
  // 11.12. abends: nah übernehmen die Echtzeitschatten – eingebrannte Luftbild-Schatten lagen dort als dunkle, ausgefranste
  // Plattenflecken ohne Bezug zur Sonne (Groner Straße, runde11/rg_groner.png). Bis ~12 m fast nur Detailfarbe, ab ~45 m wie bisher.
  float nahL = (klasse == 4.0 || klasse == 10.0 || klasse == 5.0 || klasse == 6.0) ? 0.0 : 1.0 - smoothstep(12.0, 45.0, dist);
  d *= mix(1.0, clamp(hl * 2.2, 0.55, 1.25), 0.28 * (1.0 - 0.85 * nahL));
  anteil = mix(anteil, max(anteil, 0.95), nahL);
  diffuseColor.rgb = mix(luft, d, anteil);
  bodenRau = rau; bodenAnteil = anteil;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, bodenRau, bodenAnteil);')
      .replace('#include <normal_fragment_maps>', R.BODEN_NORMALE)
      .replace('#include <lights_fragment_end>', R.glasSpiegelt('(1.0 - smoothstep(0.08, 0.3, bodenRau)) * bodenAnteil') + `
#ifdef USE_FOG // Regenfilm: flach gesehen spiegelt er den Dunst über den Dächern, von oben sieht man den dunklen Stein; gedeckelt, sonst sieht die Ferne beschneit aus
if (bodenFilm > 0.0) { float fl = 1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), f2 = fl * fl; reflectedLight.indirectSpecular += fogColor * (0.8 * bodenFilm * min(0.4, f2 * f2 * fl)); }
#endif`);
    bodenDetail(sh); // Risse, Schlaglöcher, Fugen mit Tiefe
  };
  return m;
}

// ---------------------------------------------------------------------------
// Dächer: Farbe aus dem Luftbild (kräftiger), auf geneigten Flächen Ziegelreihen entlang der Neigung
// ---------------------------------------------------------------------------
/** Abstand (m, in der Dachfläche gemessen) jeder Dachecke zu First (x) und bis zu zwei Graten (y, z) ihrer Fläche; OHNE_FIRST = keiner.
 *  Über ein ebenes Vieleck ist der Abstand linear, der Shader bekommt ihn also ohne eigene Geometrie genau. First und Grat sind Kanten, die
 *  zwei geneigte Flächen mit denselben Endpunkten teilen und an denen das Dach nach außen knickt – Kehlen, Traufen und Ortgänge bleiben frei. */
export const OHNE_FIRST = 99;
export function firstAbstaende(pos: ArrayLike<number>, nor: ArrayLike<number>, idx: ArrayLike<number>): Float32Array {
  const zahl = pos.length / 3, aus = new Float32Array(zahl * 3).fill(OHNE_FIRST);
  // Vielecke: Dreiecke, die Ecken teilen (jede Dachfläche hat im Paket eigene Ecken)
  const kopf = Int32Array.from({ length: zahl }, (_, i) => i);
  const wurzel = (i: number) => { while (kopf[i] !== i) i = kopf[i] = kopf[kopf[i]]; return i; };
  const innen = new Map<number, number>();
  for (let d = 0; d < idx.length; d += 3) for (let k = 0; k < 3; k++) {
    const a = idx[d + k], b = idx[d + (k + 1) % 3], s = Math.min(a, b) * zahl + Math.max(a, b);
    kopf[wurzel(a)] = wurzel(b); innen.set(s, (innen.get(s) ?? 0) + 1);
  }
  const ecken = new Map<number, number[]>();
  for (let i = 0; i < zahl; i++) { const w = wurzel(i), l = ecken.get(w); if (l) l.push(i); else ecken.set(w, [i]); }
  // Randkanten nach ihren Endpunkten (cm) ablegen
  const ort = (i: number) => `${Math.round(pos[i * 3] * 100)},${Math.round(pos[i * 3 + 1] * 100)},${Math.round(pos[i * 3 + 2] * 100)}`;
  const rand = new Map<string, [number, number][]>();
  for (const [s, n] of innen) if (n === 1) {
    const a = Math.floor(s / zahl), b = s % zahl, ny = Math.abs(nor[a * 3 + 1]);
    if (ny > 0.96 || ny < 0.2) continue; // flach oder fast senkrecht: keine Firstziegel
    const pa = ort(a), pb = ort(b), e = pa < pb ? `${pa}|${pb}` : `${pb}|${pa}`, l = rand.get(e);
    if (l) l.push([a, b]); else rand.set(e, [[a, b]]);
  }
  const belegt = new Map<number, number>(); // je Vieleck: Bit 0 First, Bit 1 und 2 Grate
  for (const l of rand.values()) {
    if (l.length !== 2 || wurzel(l[0][0]) === wurzel(l[1][0])) continue;
    for (let seite = 0; seite < 2; seite++) {
      const [a, b] = l[seite], w = wurzel(a), nachbar = ecken.get(wurzel(l[1 - seite][0]))!, eigene = ecken.get(w)!;
      const sign = nor[a * 3 + 1] < 0 ? -1 : 1, n = [nor[a * 3] * sign, nor[a * 3 + 1] * sign, nor[a * 3 + 2] * sign];
      const p = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]], t = [pos[b * 3] - p[0], pos[b * 3 + 1] - p[1], pos[b * 3 + 2] - p[2]], lang = Math.hypot(t[0], t[1], t[2]);
      if (lang < 0.6) continue;
      // Kehle oder ebene Fortsetzung: der Nachbar liegt nicht unter der eigenen Ebene
      let tief = 0; for (const i of nachbar) tief = Math.min(tief, n[0] * (pos[i * 3] - p[0]) + n[1] * (pos[i * 3 + 1] - p[1]) + n[2] * (pos[i * 3 + 2] - p[2]));
      if (tief > -0.15) continue;
      const m = [(n[1] * t[2] - n[2] * t[1]) / lang, (n[2] * t[0] - n[0] * t[2]) / lang, (n[0] * t[1] - n[1] * t[0]) / lang];
      const ab = eigene.map((i) => m[0] * (pos[i * 3] - p[0]) + m[1] * (pos[i * 3 + 1] - p[1]) + m[2] * (pos[i * 3 + 2] - p[2]));
      if (Math.min(...ab) < -0.05 && Math.max(...ab) > 0.05) continue; // Fläche reicht über die Kante hinaus: die Gerade liefe quer durchs Dach
      const platz = belegt.get(w) ?? 0, k = Math.abs(t[1]) / lang < 0.1 ? (platz & 1 ? -1 : 0) : !(platz & 2) ? 1 : !(platz & 4) ? 2 : -1;
      if (k < 0) continue;
      belegt.set(w, platz | (1 << k));
      eigene.forEach((i, q) => { aus[i * 3 + k] = Math.abs(ab[q]); });
    }
  }
  return aus;
}
function dachMaterial(luft: THREE.Texture | null) {
  const m = new THREE.MeshStandardMaterial({ map: luft ?? undefined, color: luft ? 0xffffff : 0x8a6a5a, roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 first; varying vec3 vDachW; varying vec3 vDachN; varying vec3 vFirst;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFirst = first; vDachW = (modelMatrix * vec4(transformed, 1.0)).xyz; vDachN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vDachW; varying vec3 vDachN; varying vec3 vFirst;
float dh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
${R.DACH_VORHER}
{
  vec3 n = normalize(vDachN); if (n.y < 0.0) n = -n;
  float steil = 1.0 - smoothstep(0.91, 0.965, n.y); // Ziegel bis ~24° Neigung, Kies/Bitumen erst unter ~15°
  vec3 c = diffuseColor.rgb;
#ifdef USE_MAP
  // 11.12.: Dächer von oben (runde10/dach_luft.png) wirkten verwaschen lachsfarben mit eingebrannten Schatten und Gauben des
  // Luftbilds. Für geneigte Dächer Farbton und Helligkeit aus einer stark gemittelten Stufe (ganze Dachfläche), Schatten
  // gedeckelt; vom Pixel nur ein Rest Detail.
  vec3 cb = texture2D(map, vMapUv, 4.0).rgb;
  float gbl = dot(cb, vec3(0.3, 0.59, 0.11));
  vec3 ton = cb / max(gbl, 0.02);
  float hell = clamp(gbl, 0.17, 0.34);
  vec3 flaeche = ton * hell;
  // rötliche Dächer satter Richtung Tonziegel, graue bleiben grau (Schiefer, Betonstein)
  float rot = smoothstep(1.05, 1.3, ton.r) * smoothstep(1.0, 0.85, ton.b);
  // 23.12. (Rote Straße, strasse_rote.jpg): in der Sonne leuchteten die Dächer orange – dunklerer, braunroter Ton, Helligkeit des Luftbilds gedämpft
  flaeche = mix(flaeche, vec3(0.262, 0.112, 0.082) * mix(1.0, hell / 0.26, 0.7) * vec3(1.0, 0.9 + 0.2 * (ton.g - 0.9), 1.0), rot * 0.8);
  float gpx = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(c, flaeche * clamp(0.85 + 0.3 * (gpx - gbl) / max(gbl, 0.05), 0.75, 1.15), 0.8);
#endif
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  // Ziegel: Luftbildfarbe kräftiger und wärmer
  vec3 ziegel = clamp(mix(vec3(g), c, 1.12) * vec3(1.02, 0.98, 0.95), 0.0, 1.0);
  vec2 ab = normalize(n.xz + 1e-5);
  vec2 quer = vec2(-ab.y, ab.x);
  float s = dot(vDachW.xz, ab) / max(0.3, n.y), q = dot(vDachW.xz, quer);
  // 23.12. (Junkernschänke): Hohlpfannen statt Biberschwanz – 21 cm breit, 31 cm sichtbar, ohne Versatz, die Wülste laufen vom First zur
  // Traufe durch. Wülste und Reihen blenden nach ihrer Größe im Bild aus, nicht nach fester Entfernung (sonst Griesel in der Ferne).
  float reihe = floor(s / 0.31), fr = fract(s / 0.31), qq = q / 0.21, fq = fract(qq);
  float nahQ = 1.0 - smoothstep(0.22, 0.6, fwidth(q) / 0.21), nahS = 1.0 - smoothstep(0.22, 0.6, fwidth(s) / 0.31);
  float stein = mix(0.5, dh(vec2(floor(qq), reihe)), nahQ * nahS);
  float wulst = 0.5 - 0.5 * cos(fq * 6.2832); // 0 Mulde, 1 Scheitel
  float inMulde = mix(0.86, mix(0.6, 1.08, wulst) * (1.0 - 0.3 * smoothstep(0.1, 0.0, abs(fq - 0.84))), nahQ); // dunkle Mulde, Kante der übergreifenden Krempe
  float inReihe = mix(0.93, mix(0.58, 1.0, smoothstep(0.0, 0.16, fr + 0.05 * wulst)) * mix(0.93, 1.05, fr), nahS); // Schatten unter der oberen Pfanne
  vec3 dachF = ziegel * (0.94 + 0.24 * (stein - 0.5)) * inMulde * inReihe * 1.14;
  // 12.12. (Foto strasse_rote.jpg): Dachflächenfenster, dünn gestreut (Raster 2,6 × 3,4 m, ~14 % der Felder), Glas spiegelt Himmel
  vec2 dz = vec2(q / 2.6, s / 3.4), di = floor(dz), df = fract(dz);
  if (dh(di + 17.3) < 0.14 && df.x > 0.36 && df.x < 0.64 && df.y > 0.3 && df.y < 0.6) {
    bool glas = df.x > 0.38 && df.x < 0.62 && df.y > 0.32 && df.y < 0.58;
    dachF = glas ? mix(vec3(0.1, 0.12, 0.15), vec3(0.42, 0.48, 0.56), smoothstep(0.32, 0.58, df.y)) : vec3(0.2, 0.2, 0.21);
    dachGlas = glas ? 1.0 : 0.0;
  }
  // 23.12.: First- und Gratziegel (halbrund, 0,36 m lang, je Seite 0,15 m breit, Schattenkante darunter); Abstand aus firstAbstaende
  float fk = min(vFirst.x, min(vFirst.y, vFirst.z)), fkW = max(fwidth(fk), 1e-4), fkNah = 1.0 - smoothstep(0.1, 0.4, fkW);
  float kappe = (1.0 - smoothstep(0.15 - fkW * 0.5, 0.15 + fkW * 0.5, fk)) * mix(0.35, 1.0, fkNah);
  if (fk < 0.7) {
    float fl = (vFirst.x <= fk ? q : vDachW.y * 1.75) / 0.36, stoss = abs(fract(fl) - 0.5) * 2.0;
    vec3 kf = ziegel * vec3(0.8, 0.76, 0.75) * (0.88 + 0.24 * dh(vec2(floor(fl), 7.0))) * mix(1.0, mix(1.0, 0.55, smoothstep(0.84, 0.95, stoss)), fkNah);
    dachF *= 1.0 - 0.45 * fkNah * (1.0 - smoothstep(0.15, 0.24, fk));
    dachF = mix(dachF, kf, kappe); dachGlas *= 1.0 - kappe;
  }
  // 12.12. (runde16/dach_sky.png: Flachdächer als verschmierter Luftbildfleck): flach = Kies oder Bitumenbahnen in der
  // Luftbild-Helligkeit, Bahnenfugen alle 1 m, vereinzelt Lichtkuppeln (hell, rund) im 4-m-Raster
  vec3 flachF = c;
  {
    float gF = clamp(dot(c, vec3(0.3, 0.59, 0.11)), 0.22, 0.55);
    vec2 fw2 = vDachW.xz;
    bool kies = dh(floor(fw2 / 30.0) + 5.1) < 0.5;
    flachF = kies ? vec3(0.62, 0.6, 0.56) * gF * 1.6 * (0.82 + 0.3 * dh(floor(fw2 * 18.0)))
                  : vec3(0.3, 0.3, 0.31) * gF * 2.0 * (fract(fw2.x) < 0.03 ? 0.75 : 1.0) * (0.94 + 0.08 * dh(floor(fw2 * 4.0)));
    vec2 kz = fw2 / 4.0, ki = floor(kz), kf = fract(kz) - 0.5;
    if (dh(ki + 9.7) < 0.07 && length(kf) < 0.14) flachF = mix(vec3(0.78, 0.8, 0.82), vec3(0.95), smoothstep(0.14, 0.0, length(kf)));
    flachF = mix(flachF, c, smoothstep(60.0, 160.0, length(vDachW - cameraPosition)) * 0.7);
  }
  dachGlas *= steil;
  diffuseColor.rgb = mix(flachF, dachF, steil);
${R.DACH_ENDE}
  dachN += vec3(quer.x, 0.0, quer.y) * sin((fq - 0.5) * 6.2832) * 0.3 * steil * (1.0 - dachGlas) * (1.0 - smoothstep(20.0, 70.0, length(vDachW - cameraPosition))); // Wulst kräftiger als beim flachen Ziegel
  dachN *= mix(0.2, 1.0, nahQ);
  if (kappe > 0.0) { // Rundung der Kappe: am Scheitel nach oben, am Rand nach außen geneigt
    vec3 px = dFdx(vDachW), py = dFdy(vDachW), r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1);
    vec3 weg = abs(det) > 1e-9 ? (r1 * dFdx(fk) + r2 * dFdy(fk)) / det : vec3(0.0);
    dachN = mix(dachN, weg * mix(-0.45, 0.8, clamp(fk / 0.15, 0.0, 1.0)), kappe * steil * fkNah);
  }
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.07, dachGlas);')
      .replace('#include <normal_fragment_maps>', R.DACH_NORMALE)
      .replace('#include <lights_fragment_end>', R.glasSpiegelt('dachGlas'));
  };
  m.customProgramCacheKey = () => 'dach8';
  return m;
}

interface Kachel {
  i: number; j: number; gruppe: THREE.Group; stufe: 'klein' | 'gross'; luft?: THREE.Texture;
  boden?: THREE.Mesh; daecher?: THREE.Mesh; schilder?: THREE.Mesh; fahnen?: THREE.Mesh; laedt: boolean;
  /** Bodenkarte (Klassen) für klasseBei – Bild der Textur, auf der CPU erst bei Bedarf ausgelesen */
  karte?: THREE.Texture; klassen?: Uint8Array;
  /** Straßenlaternen (laternen.ts): x, Höhe, z je Lampe */
  lampen?: number[];
}

export class Stadt {
  readonly gruppe = new THREE.Group();
  private kacheln = new Map<string, Kachel>();
  private laufend = 0;
  /** alle Abrufe der Kacheln: Stillstand statt fester Uhr, siehe kachelladen.ts */
  readonly leitung: Leitung;
  /** Kacheln, die gerade in Sichtweite sein sollen, mit Abstand (für den Ladebildschirm) */
  private gewuenscht: { name: string; i: number; j: number; d: number }[] = [];
  /** gescheitertes Nachladen erst ab dieser Zeit wieder versuchen */
  private wiederAb = new Map<string, number>();
  /** so oft fehlte einer Kachel schon ein Bild */
  private fehlte = new Map<string, number>();
  readonly nacht = { value: 0 };
  private wandMats = [...Array.from({ length: WAHRZEICHEN_GRUPPEN + 1 }, (_, g) => fassadenMaterial(this.nacht, g)), fassadenMaterial(this.nacht, 0, true)]; // letzte Gruppe: hausdetail
  private innenMat = innenMaterial(this.nacht);

  constructor(private gel: Gelaende, private opt: StadtOptionen) { this.leitung = new Leitung((opt.zugleich ?? 3) * 2); gelaendeKarte(gel); }

  hoehe = (x: number, y: number) => hoeheVon(this.gel, x, y);

  /** Bodenklasse wie im Boden-Shader (4/10 Gras, 1 Fahrbahn, 2 Gehweg …), -1 wenn die Kachel (noch) keine Karte hat.
   *  Für Grasbüschel und Sträucher (rasen.ts); die Karte wird je Kachel einmal per Canvas ausgelesen (~2 ms). */
  klasseBei(x: number, y: number): number {
    const i = Math.floor((x - RASTER.x0) / KACHEL), j = Math.floor((y - RASTER.y0) / KACHEL);
    if (i < 0 || j < 0 || i >= RASTER.nx || j >= RASTER.ny) return 0; // außerhalb der Karte kommt nie eine (rasen.ts setzte am Westrand endlos neu)
    const k = this.kacheln.get(kachelName(i, j));
    if (!k?.karte) return -1;
    if (!k.klassen) {
      const bild = k.karte.image as CanvasImageSource & { width: number; height: number };
      if (!bild?.width) return -1;
      const c = document.createElement('canvas'); c.width = bild.width; c.height = bild.height;
      const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(bild, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height);
      for (let q = 0; q < a.length; q++) a[q] = d[q * 4] % 16;
      k.klassen = a;
    }
    const n = Math.round(Math.sqrt(k.klassen.length));
    const fx = (x - RASTER.x0 - i * KACHEL) / KACHEL, fy = (y - RASTER.y0 - j * KACHEL) / KACHEL;
    return k.klassen[Math.min(n - 1, Math.floor((1 - fy) * n)) * n + Math.min(n - 1, Math.floor(fx * n))];
  }

  /** Kamera in Datenkoordinaten (x Ost, y Nord); mit Blickrichtung kommen die Kacheln vor einem zuerst */
  aktualisieren(x: number, y: number, gier?: number) {
    const r = this.opt.radius;
    const wunsch: { i: number; j: number; d: number; rang: number }[] = [];
    for (let i = 0; i < RASTER.nx; i++) for (let j = 0; j < RASTER.ny; j++) {
      const cx = RASTER.x0 + (i + 0.5) * KACHEL, cy = RASTER.y0 + (j + 0.5) * KACHEL;
      const d = Math.max(0, Math.hypot(cx - x, cy - y) - KACHEL * 0.7);
      if (d < r) wunsch.push({ i, j, d, rang: rang(cx - x, cy - y, d, gier) });
    }
    wunsch.sort((a, b) => a.rang - b.rang);
    this.gewuenscht = wunsch.map((w) => ({ name: kachelName(w.i, w.j), i: w.i, j: w.j, d: w.d }));
    this.nachlegen();
    for (const [name, k] of this.kacheln) {
      if (k.laedt) continue;
      const cx = RASTER.x0 + (k.i + 0.5) * KACHEL, cy = RASTER.y0 + (k.j + 0.5) * KACHEL;
      if (Math.hypot(cx - x, cy - y) - KACHEL * 0.7 > r + 200) {
        this.gruppe.remove(k.gruppe);
        this.opt.truemmer?.()?.kachelWeg(name);
        k.gruppe.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        k.luft?.dispose(); (k.boden?.material as THREE.Material | undefined)?.dispose(); (k.daecher?.material as THREE.Material | undefined)?.dispose();
        if (k.schilder) { const sm = k.schilder.material as THREE.MeshStandardMaterial; sm.map?.dispose(); sm.dispose(); }
        if (k.fahnen) { const fm = k.fahnen.material as THREE.MeshStandardMaterial; fm.map?.dispose(); fm.dispose(); }
        this.kacheln.delete(name); kachelLichtWeg(name); this.opt.hausdetail?.kachelWeg(name);
      }
    }
  }

  /** freie Ladeplätze füllen – auch gleich, wenn eine Kachel fertig ist, statt bis zum nächsten Rundgang zu warten */
  private nachlegen() {
    const jetzt = performance.now(), zugleich = this.opt.zugleich ?? 3;
    for (const w of this.gewuenscht) {
      if (this.laufend >= zugleich) return;
      if ((this.wiederAb.get(w.name) ?? 0) > jetzt) continue;
      const k = this.kacheln.get(w.name);
      if (!k) void this.laden(w.i, w.j, w.d < this.opt.fein ? 'gross' : 'klein');
      else if (!k.laedt && k.stufe === 'klein' && w.d < this.opt.fein) void this.verfeinern(k);
    }
  }

  /** Schilder nachts leuchten lassen (einmal je Bild aufrufen) */
  schilderLicht() {
    const n = this.nacht.value * 0.55;
    for (const k of this.kacheln.values()) if (k.schilder) (k.schilder.material as THREE.MeshStandardMaterial).emissiveIntensity = n;
  }

  /** alle bisher gebrauchten Fassaden-Programme übersetzt und umgeschaltet */
  get fassadenFertig() { return this.freigegeben && !this.schlange.length && !this.gruppeInArbeit.size; }
  /** zählt hoch, wenn Kacheln mit Laternen dazukommen */
  lampenStand = 0;
  get lampen() { return [...this.kacheln.values()].map((k) => k.lampen ?? []); }
  get geladen() { return [...this.kacheln.values()].filter((k) => !k.laedt).length; }
  get ladend() { return this.laufend; }
  /** Kacheln in Sichtweite: wie viele es sind und wie viele davon fertig sind (`bis`: nur die mit höchstens diesem Abstand) */
  inSicht(bis = Infinity) {
    let da = 0, gesamt = 0;
    for (const w of this.gewuenscht) if (w.d <= bis) { gesamt++; const k = this.kacheln.get(w.name); if (k && !k.laedt) da++; }
    return { da, gesamt, offen: gesamt - da };
  }

  // 12.12.: Fassaden-Programme werden im Hintergrund übersetzt (KHR_parallel_shader_compile), nie beim Zeichnen – sonst blockiert
  // FXC unter Windows die Seite (bei Robin bis ~100 s, weißes Bild). Wahrzeichen einer noch nicht übersetzten Gruppe zeigen so lange
  // den schlichten Haus-Stil (Material 0) und schalten um, sobald ihr Programm bereit ist. ?aufnahme: sofort echt (Proben).
  private gruppeFertig = new Set<number>();
  private gruppeInArbeit = new Set<number>();
  private gruppeWartet: { geo: THREE.BufferGeometry; gruppe: { materialIndex?: number }; g: number }[] = [];
  private uebersetzer: { renderer: THREE.WebGLRenderer; kamera: THREE.Camera; szene: THREE.Scene } | null = null;
  private readonly sofort = typeof location !== 'undefined' && new URLSearchParams(location.search).has('aufnahme');

  // 23.12. (`fassadenzeit.cjs`): nacheinander und erst nach dem Laden standen die Wahrzeichen beim ersten Besuch noch 53 s ohne Farben da.
  // Jetzt gleich nach dem Haus-Programm und mehrere zugleich, aber nie alle Kerne: sonst wartet jedes andere neue Material dahinter (12.12.: 8 s Standbild)
  private freigegeben = false;
  private schlange: number[] = [];
  /** öffentlich: Battle Royale (br/haupt.ts) ruft es nach dem Laden selbst; doppelt ist harmlos (Abgleich 23.12.) */
  wahrzeichenFreigeben() { this.freigegeben = true; this.naechsteGruppe(); }
  private naechsteGruppe() {
    while (this.freigegeben && this.gruppeInArbeit.size < PARALLEL) {
      const g = this.schlange.shift(); if (g === undefined) return;
      void this.uebersetzen(g).then(() => this.naechsteGruppe());
    }
  }
  private vormerken(g: number) {
    if (g === 0) { void this.uebersetzen(0); return; }
    if (!this.gruppeFertig.has(g) && !this.schlange.includes(g)) this.schlange.push(g);
    this.naechsteGruppe();
  }

  private uebersetzen(g: number): Promise<unknown> {
    if (this.gruppeFertig.has(g) || this.gruppeInArbeit.has(g) || !this.uebersetzer) return Promise.resolve();
    this.gruppeInArbeit.add(g);
    const { renderer, kamera, szene } = this.uebersetzer;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9).fill(1), 3));
    geo.setAttribute('fass', new THREE.BufferAttribute(new Float32Array(9), 3));
    geo.setAttribute('stil', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
    geo.setAttribute('art', new THREE.BufferAttribute(new Float32Array(3), 1, false));
    const m = new THREE.Mesh(geo, this.wandMats[g]);
    m.castShadow = m.receiveShadow = this.opt.schatten;
    const wurzel = new THREE.Group(); wurzel.add(m);
    const t0 = performance.now();
    // 21.12. (`notizen/glzeiten.cjs`, staging): compileAsync gibt nach 15 s auf – das große Wahrzeichen-Programm braucht unter
    // D3D11/FXC länger; umgeschaltet wurde trotzdem, und das erste Zeichnen wartete den Rest ab (13 s Standbild 15 s nach dem Laden).
    // Jetzt erst umschalten, wenn das Programm wirklich fertig ist – so lange bleibt der schlichte Haus-Stil.
    const fertig = () => new Promise<void>((ok) => {
      const p = (renderer.properties.get(this.wandMats[g]) as { currentProgram?: { isReady(): boolean } }).currentProgram;
      if (!p || p.isReady()) { ok(); return; }
      const warte = () => { if (p.isReady()) ok(); else setTimeout(warte, 100); };
      setTimeout(warte, 100);
    });
    return renderer.compileAsync(wurzel, kamera, szene).then(fertig).then(() => {
      // einmal (flächenlos) mitzeichnen: der Treiber übersetzt erst beim ersten Zeichnen zu Ende – so noch hinter dem Ladebildschirm
      m.frustumCulled = false; m.castShadow = false; this.gruppe.add(wurzel);
      let bilder = 0; m.onAfterRender = () => { if (bilder++ === 1) requestAnimationFrame(() => { this.gruppe.remove(wurzel); geo.dispose(); }); };
      this.gruppeInArbeit.delete(g); this.gruppeFertig.add(g);
      console.info('Fassaden-Programm', g, 'bereit nach', Math.round(performance.now() - t0), 'ms');
      this.gruppeWartet = this.gruppeWartet.filter((w) => { if (w.g !== g) return true; w.gruppe.materialIndex = g; return false; });
    });
  }

  /** Beim Laden: Haus-Programm und alles, was schon in der Szene ist (Figur, Zombies, Himmel …), im Hintergrund übersetzen.
   *  Die Wahrzeichen-Gruppen folgen nach wahrzeichenFreigeben() einzeln. */
  vorbereiten(renderer: THREE.WebGLRenderer, kamera: THREE.Camera, szene: THREE.Scene): Promise<unknown> {
    this.uebersetzer = { renderer, kamera, szene };
    for (const w of this.gruppeWartet) if (!this.schlange.includes(w.g)) this.schlange.push(w.g);
    // Fassaden dabei nur mit dem Haus-Material: compile() nimmt sonst jedes Material der Liste, also alle Wahrzeichen-Gruppen auf einmal
    const fassaden: THREE.Mesh[] = [];
    this.gruppe.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === this.wandMats) fassaden.push(o as THREE.Mesh); });
    for (const m of fassaden) m.material = this.wandMats[0];
    const rest = renderer.compileAsync(szene, kamera);
    for (const m of fassaden) m.material = this.wandMats;
    const alle = Promise.all([this.uebersetzen(0), rest]); void alle.then(() => this.wahrzeichenFreigeben());
    return alle;
  }

  private async verfeinern(k: Kachel) {
    k.laedt = true; this.laufend++;
    try {
      const t = await this.bild(`${KACHELORDNER}/${k.i}_${k.j}.jpg`);
      if (!t) throw new Error('Luftbild fehlt');
      const alt = k.luft;
      k.luft = t; k.stufe = 'gross';
      for (const m of [k.boden, k.daecher]) if (m) { (m.material as THREE.MeshStandardMaterial).map = t; (m.material as THREE.Material).needsUpdate = true; }
      alt?.dispose();
      if (!k.schilder) {
        await schilderLaden();
        const sm = schilderMesh(kachelName(k.i, k.j));
        if (sm) { sm.receiveShadow = this.opt.schatten; k.schilder = sm; k.gruppe.add(sm); }
      }
      if (!k.fahnen) this.fahnenDazu(k);
    } catch (e) { // bleibt bei der kleinen Stufe und versucht es später (vorher hing der Ladeplatz für immer, wenn das Bild nie kam)
      console.warn('Kachel', k.i, k.j, 'bleibt grob:', String(e));
      this.wiederAb.set(kachelName(k.i, k.j), performance.now() + 15000);
    } finally { k.laedt = false; this.laufend--; this.nachlegen(); }
  }

  private async bild(url: string, farbe = true, nah = false, frisch = false): Promise<THREE.Texture | null> {
    const b = await this.leitung.holen(url, { frisch });
    if (!b) return null;
    const adresse = URL.createObjectURL(new Blob([b]));
    try { return await ladeTex(adresse, farbe, nah); } finally { URL.revokeObjectURL(adresse); }
  }

  /** 21.12.: Fassadenfahnen mit Ladennamen (fahnen.ts) – wie die Schilder nur in der großen Stufe */
  private async fahnenDazu(k: { i: number; j: number; gruppe: THREE.Group; fahnen?: THREE.Mesh }) {
    if (k.fahnen) return;
    await Promise.race([fahnenLaden(), new Promise((ok) => setTimeout(ok, 5000))]);
    const fm = fahnenMesh(kachelName(k.i, k.j));
    if (fm) { fm.castShadow = fm.receiveShadow = this.opt.schatten; k.fahnen = fm; k.gruppe.add(fm); }
  }

  private async laden(i: number, j: number, stufe: 'klein' | 'gross') {
    const name = kachelName(i, j);
    const k: Kachel = { i, j, gruppe: new THREE.Group(), stufe, laedt: true };
    this.kacheln.set(name, k);
    this.laufend++;
    try {
      // 23.12.: jede Datei für sich, mit eigenem Neuversuch bei Stillstand (kachelladen.ts) – vorher warf eine feste Uhr nach 6 s die ganze
      // Kachel weg, auf langsamen Leitungen und schwachen Rechnern immer wieder. Kleine Dateien zuerst, damit der Boden früh da ist
      const basis = `${KACHELORDNER}/${name}`;
      let teile: [ArrayBuffer | null, THREE.Texture | null, THREE.Texture | null];
      try {
        const frisch = this.wiederAb.has(name); // schon einmal gescheitert: nichts mehr aus dem Zwischenspeicher
        const karte = this.bild(`${basis}_boden.png`, false, true, frisch), luft = this.bild(`${basis}${stufe === 'klein' ? '_klein' : ''}.jpg`, true, false, frisch);
        const haeuser = this.leitung.holen(`${basis}.grk`, { frisch }).then((b) => (b ? grkEntpacken(b) : null)); // Randkacheln ohne Häuser haben keine Datei
        const e = await Promise.allSettled([haeuser, luft, karte] as const), schief = e.find((q) => q.status === 'rejected');
        if (schief) { for (const q of e.slice(1)) if (q.status === 'fulfilled') (q.value as THREE.Texture | null)?.dispose(); throw schief.reason; }
        teile = e.map((q) => (q as PromiseFulfilledResult<unknown>).value) as typeof teile;
        // jede Kachel hat Luftbild und Bodenkarte: fehlt eins, antwortete der Server gerade falsch (Neustart) → später noch einmal, statt für
        // immer ein Loch zu lassen (21.12.). Nach drei Anläufen nehmen wir es hin, dann fehlt die Datei wirklich
        const fehlt = this.fehlte.get(name) ?? 0;
        if ((!teile[1] || !teile[2]) && fehlt < 3) { this.fehlte.set(name, fehlt + 1); teile[1]?.dispose(); teile[2]?.dispose(); throw new Error('Bild fehlt'); }
      } catch (e) {
        console.warn('Kachel', name, 'kommt später:', String(e));
        this.wiederAb.set(name, performance.now() + 2000);
        if (this.kacheln.get(name) === k) this.kacheln.delete(name);
        return;
      }
      const [puffer, luft, karte] = teile;
      const x0 = RASTER.x0 + i * KACHEL, y0 = RASTER.y0 + j * KACHEL;
      if (luft) k.luft = luft;
      // Boden
      // Kacheln mit Stadtwall feiner (Böschung 9 m, Krone 8 m – bei 5 m Rasterschritt wäre der Wall ein Zickzack-Buckel)
      const mitWall = this.gel.wall?.some((f) => f.x0 < x0 + KACHEL && f.x0 + f.nx * f.z > x0 && f.y0 < y0 + KACHEL && f.y0 + f.ny * f.z > y0);
      const n = mitWall ? (stufe === 'gross' ? 126 : 76) : 51, schritt = KACHEL / (n - 1);
      const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx: number[] = [];
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        const x = x0 + a * schritt, y = y0 + b * schritt, q = b * n + a;
        pos[q * 3] = x; pos[q * 3 + 1] = this.hoehe(x, y); pos[q * 3 + 2] = -y;
        uv[q * 2] = a / (n - 1); uv[q * 2 + 1] = b / (n - 1);
      }
      for (let b = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++) {
        const q = b * n + a;
        idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      bg.setIndex(idx); bg.computeVertexNormals();
      // 22.12.: Rand 0,4 m nach unten gezogen – durch haarfeine Risse zwischen zwei Kacheln blitzte der Himmel als weiße Punktlinie auf
      // der Straße (x = 0), neben dem feineren Raster am Stadtwall klafften sie. Randnormalen aus dem Gelände, sonst Lichtkante
      {
        const nor = bg.getAttribute('normal').array as Float32Array, rand: number[] = [];
        for (let a = 0; a < n - 1; a++) rand.push(a); for (let b = 0; b < n - 1; b++) rand.push(b * n + n - 1);
        for (let a = n - 1; a > 0; a--) rand.push((n - 1) * n + a); for (let b = n - 1; b > 0; b--) rand.push(b * n);
        const m = rand.length, N = n * n, pos2 = new Float32Array((N + m) * 3), uv2 = new Float32Array((N + m) * 2), nor2 = new Float32Array((N + m) * 3);
        rand.forEach((q) => {
          const x = pos[q * 3], y = -pos[q * 3 + 2], gx = (this.hoehe(x + 2, y) - this.hoehe(x - 2, y)) / 4, gy = (this.hoehe(x, y + 2) - this.hoehe(x, y - 2)) / 4, l = Math.hypot(gx, gy, 1);
          nor[q * 3] = -gx / l; nor[q * 3 + 1] = 1 / l; nor[q * 3 + 2] = gy / l;
        });
        pos2.set(pos); uv2.set(uv); nor2.set(nor);
        rand.forEach((q, r) => {
          const o = N + r, r2 = (r + 1) % m;
          pos2.set([pos[q * 3], pos[q * 3 + 1] - 0.4, pos[q * 3 + 2]], o * 3); uv2.set([uv[q * 2], uv[q * 2 + 1]], o * 2); nor2.set([nor[q * 3], nor[q * 3 + 1], nor[q * 3 + 2]], o * 3);
          idx.push(q, o, rand[r2], rand[r2], o, N + r2);
        });
        bg.setAttribute('position', new THREE.BufferAttribute(pos2, 3)); bg.setAttribute('uv', new THREE.BufferAttribute(uv2, 2)); bg.setAttribute('normal', new THREE.BufferAttribute(nor2, 3)); bg.setIndex(idx);
      }
      if (karte) k.karte = karte;
      if (luft && karte) {
        k.boden = new THREE.Mesh(bg, bodenMaterial(luft, karte));
        k.boden.receiveShadow = true;
        k.gruppe.add(k.boden);
      }
      if (puffer) {
        const p = auspacken(puffer);
        const f = this.opt.kulisse ? this.opt.kulisse.raus(p.felder) : p.felder; // ohne die eingebackenen Autos (kulissenautos.ts)
        // Wände
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.BufferAttribute(f.wpos, 3));
        wg.setAttribute('normal', new THREE.BufferAttribute(f.wnor, 3));
        wg.setAttribute('fass', new THREE.BufferAttribute(f.wfass, 3));
        wg.setAttribute('stil', new THREE.BufferAttribute(f.wstil, 4, true));
        wg.setAttribute('art', new THREE.BufferAttribute(f.wart, 1, false));
        // Dreiecke nach Programm sortieren: 0 normale Häuser, 1–4 Wahrzeichen-Gruppen (je ein kleines Programm, nur wo gebraucht)
        const idx = f.widx as Uint32Array | Uint16Array, wart = f.wart as ArrayLike<number>;
        const detail = this.opt.hausdetail?.kachelNeu(name, f as unknown as Record<string, ArrayLike<number>>), DETAIL = WAHRZEICHEN_GRUPPEN + 1;
        // echte Haustüren für das gewöhnliche Fassadenprogramm (das Detailgebiet hat dafür loch)
        const tuer = f.ipos?.length ? tuerLagen(tuerenAusRahmen(f.iart as ArrayLike<number>, f.ipos as ArrayLike<number>, f.iidx as ArrayLike<number>), f.wpos as ArrayLike<number>, f.wnor as ArrayLike<number>, f.wfass as ArrayLike<number>, wart) : null;
        if (tuer) wg.setAttribute('tuer', new THREE.BufferAttribute(tuer, 4));
        if (detail) wg.setAttribute('loch', new THREE.BufferAttribute(detail.loch, 4));
        const gruppeVon = (d: number) => { const a = wart[idx[d]]; return a > 15.5 ? wahrzeichenGruppe(a) : detail && this.opt.hausdetail!.shader && detail.dreieck[d / 3] >= 0 ? DETAIL : 0; };
        const zahl = new Array(DETAIL + 1).fill(0);
        for (let d = 0; d < idx.length; d += 3) zahl[gruppeVon(d)] += 3;
        const ab = zahl.map((_, g) => zahl.slice(0, g).reduce((x, y) => x + y, 0)), pos = [...ab];
        const neu = new (idx.constructor as Uint32ArrayConstructor)(idx.length);
        for (let d = 0; d < idx.length; d += 3) { const g = gruppeVon(d); const q = pos[g]; neu[q] = idx[d]; neu[q + 1] = idx[d + 1]; neu[q + 2] = idx[d + 2]; pos[g] += 3; }
        wg.setIndex(new THREE.BufferAttribute(neu, 1));
        for (let g = 0; g <= DETAIL; g++) if (zahl[g]) {
          const echt = this.sofort || this.gruppeFertig.has(g);
          wg.addGroup(ab[g], zahl[g], echt ? g : 0);
          if (!echt) { this.gruppeWartet.push({ geo: wg, gruppe: wg.groups[wg.groups.length - 1], g }); if (this.uebersetzer) this.vormerken(g); }
        }
        wg.computeBoundingSphere();
        k.lampen = lampenFinden(wart, f.wpos as ArrayLike<number>, [42, 52]); this.lampenStand++;
        // 23.12.: Hauswände halten das Laternenlicht auf, beleuchtete Erdgeschosse werfen Licht vor ihre Fenster (laternen.ts)
        const licht = f.ipos && f.ipos.length ? fensterFinden(f.iart as ArrayLike<number>, f.ipos as ArrayLike<number>, f.inor as ArrayLike<number>, f.ifass as ArrayLike<number>, f.iidx as ArrayLike<number>, f.istil as ArrayLike<number>) : [];
        licht.push(...obenFinden(f.wart as ArrayLike<number>, f.wpos as ArrayLike<number>, f.wnor as ArrayLike<number>, f.wfass as ArrayLike<number>, f.wstil as ArrayLike<number>, idx, licht));
        kachelLicht(name, waendeFinden(f.wpos as ArrayLike<number>, idx, (x, z) => this.hoehe(x, -z)), licht);
        const waende = new THREE.Mesh(wg, this.wandMats);
        waende.castShadow = waende.receiveShadow = this.opt.schatten;
        k.gruppe.add(waende); this.opt.truemmer?.()?.kachelNeu(name, waende, x0, y0, KACHEL); // Straßenmöbel zum Umfahren
        // 20.12. (Draw Calls = Haupt-CPU-Kosten, `notizen/callsjegruppe.cjs`: Schattenpass 149 von 445 am PC-Markt): die Wände haben je
        // Kachel mehrere Materialgruppen, der Schattenpass zeichnete jede einzeln – obwohl er mit eigenem Tiefenmaterial rendert.
        // Stellvertreter ohne Gruppen, teilt Lage- und Indexpuffer (kein Speicher extra), liegt nur auf der Schatten-Ebene.
        if (this.opt.schatten && SCHATTEN_STELLVERTRETER) {
          waende.castShadow = false;
          const sg = new THREE.BufferGeometry();
          sg.setAttribute('position', wg.getAttribute('position')); sg.setIndex(wg.index); sg.boundingSphere = wg.boundingSphere;
          const sm = new THREE.Mesh(sg, this.wandMats[0]);
          sm.castShadow = true; sm.layers.set(SCHATTEN_EBENE); sm.layers.enable(FERN_EBENE); sm.name = 'schattenwand';
          k.gruppe.add(sm);
        }
        // Innenräume (Erdgeschosse der begehbaren Häuser)
        if (f.ipos && f.ipos.length) {
          const ig = new THREE.BufferGeometry();
          ig.setAttribute('position', new THREE.BufferAttribute(f.ipos, 3));
          ig.setAttribute('normal', new THREE.BufferAttribute(f.inor, 3));
          ig.setAttribute('fass', new THREE.BufferAttribute(f.ifass, 3));
          ig.setAttribute('stil', new THREE.BufferAttribute(f.istil, 4, true));
          ig.setAttribute('art', new THREE.BufferAttribute(f.iart, 1, false));
          ig.setIndex(new THREE.BufferAttribute(f.iidx, 1));
          ig.computeBoundingSphere();
          const innen = new THREE.Mesh(ig, this.innenMat);
          innen.receiveShadow = this.opt.schatten;
          k.gruppe.add(innen);
        }
        // Dächer mit Luftbild
        const dg = new THREE.BufferGeometry();
        dg.setAttribute('position', new THREE.BufferAttribute(f.dpos, 3));
        dg.setAttribute('normal', new THREE.BufferAttribute(f.dnor, 3));
        dg.setAttribute('first', new THREE.BufferAttribute(firstAbstaende(f.dpos as ArrayLike<number>, f.dnor as ArrayLike<number>, f.didx as ArrayLike<number>), 3));
        const duv = new Float32Array((f.dpos.length / 3) * 2);
        for (let q = 0; q < f.dpos.length / 3; q++) {
          duv[q * 2] = (f.dpos[q * 3] - x0) / KACHEL; duv[q * 2 + 1] = (-f.dpos[q * 3 + 2] - y0) / KACHEL;
        }
        dg.setAttribute('uv', new THREE.BufferAttribute(duv, 2));
        dg.setIndex(new THREE.BufferAttribute(f.didx, 1));
        dg.computeBoundingSphere();
        k.daecher = new THREE.Mesh(dg, dachMaterial(luft));
        k.daecher.castShadow = k.daecher.receiveShadow = this.opt.schatten; k.daecher.layers.enable(FERN_EBENE);
        k.gruppe.add(k.daecher);
        // echte Ladenschilder nur in der Nähe (große Stufe)
        if (stufe === 'gross') {
          await Promise.race([schilderLaden(), new Promise((ok) => setTimeout(ok, 5000))]);
          const sm = schilderMesh(name);
          if (sm) { sm.receiveShadow = this.opt.schatten; k.schilder = sm; k.gruppe.add(sm); }
          await this.fahnenDazu(k);
        }
      }
      this.gruppe.add(k.gruppe);
    } finally {
      k.laedt = false; this.laufend--; this.nachlegen();
    }
  }
}
