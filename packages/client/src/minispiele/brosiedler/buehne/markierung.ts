/**
 * Hervorhebungen: das Feld unter dem Finger, das gewählte Gebäude (Rahmen am
 * Boden und ein weicher Lichtschein nach oben) und die Bauvorschau.
 * Alle Flächen schmiegen sich ans Gelände.
 *
 * Bauvorschau (seit 29.11.2026, Bewertung Prio 1): Vorher stand ein grünes
 * bzw. rotes Drahtgitter-Hologramm über einer Fläche mit Raster, und das
 * Einflussgebiet zeichnete jedes Feld mit Rand. Beides verschmolz mit Bäumen
 * und Raster, Baukörper, Stellfläche und Straßenanschluss waren kaum zu
 * trennen. Jetzt:
 *
 * - das echte Modell mit seiner Textur, halb durchsichtig, leicht grün/rot
 *   getönt (Tiefe vorab geschrieben, damit nur die vordere Haut zu sehen ist),
 * - die Stellfläche mit klarer Kante und schwacher Füllung,
 * - ein Raster nur im Umfeld von drei Feldern, nach außen ausblendend,
 * - ein eigenes Zeichen für den Straßenanschluss (Pfeil zum Eingang),
 * - Reichweite als dünne Kontur mit schwacher Füllung,
 * - das Einflussgebiet nur mit seiner Außenkante.
 *
 * Bäume auf der Stellfläche blendet `Vegetation.ausblenden` aus.
 */

import * as THREE from 'three';

import type { GeistModell } from './gebaeude';
import { hoeheAn } from './gelaende';
import { GLSL_GEMEINSAM, type Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import type { Auswahl, Bauvorschau, Feldmarkierung, Reichweite, StrassenVorschau, WeltDaten } from './welt';

const FLAECHE_V = /* glsl */ `
varying vec2 vUv;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/** Rahmen + Füllung (Feld unter dem Finger, gewähltes Gebäude); pulsiert leicht. */
const FLAECHE_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
uniform float uZellen;
uniform float uFuellung;
varying vec2 vUv;
void main() {
  vec2 d = min(vUv, 1.0 - vUv);
  float rand = 1.0 - smoothstep(0.0, 0.05 / max(1.0, uZellen * 0.6), min(d.x, d.y));
  float puls = 0.75 + 0.25 * sin(uZeit * 4.0);
  float a = rand * puls + uFuellung * (0.55 + 0.45 * puls);
  gl_FragColor = vec4(uFarbe * (1.2 + rand), clamp(a, 0.0, 1.0) * 0.9);
}
`;

/**
 * Stellfläche der Bauvorschau: kräftige, scharfe Kante (feste Breite in Feldern), schwache
 * Füllung, die Feldgrenzen innen nur angedeutet. Kantenbreite über `fwidth`, damit sie in jeder
 * Entfernung gleich klar bleibt.
 */
const GRUND_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
uniform float uZellen;
varying vec2 vUv;
void main() {
  vec2 f = vUv * uZellen;
  vec2 d2 = min(f, uZellen - f);
  float d = min(d2.x, d2.y);
  float fw = max(fwidth(d), 1e-4);
  float kante = 1.0 - smoothstep(0.08, 0.08 + fw * 1.5, d);
  float saum = (1.0 - smoothstep(0.0, 0.45, d)) * 0.16;
  vec2 z = abs(fract(f + 0.5) - 0.5);
  float zfw = max(fwidth(f.x), 1e-4);
  float zellen = (1.0 - smoothstep(0.015, 0.015 + zfw * 1.5, min(z.x, z.y))) * step(0.2, d);
  float puls = 0.9 + 0.1 * sin(uZeit * 3.5);
  float a = kante + saum + 0.12 + zellen * 0.16;
  vec3 c = mix(uFarbe, vec3(1.0), kante * 0.2);
  gl_FragColor = vec4(c * (1.0 + kante * 0.5), clamp(a * mix(puls, 1.0, kante), 0.0, 1.0));
}
`;

/**
 * Raster im Umfeld: feine helle Linien, nur außerhalb der Stellfläche, nach außen auslaufend.
 * `uUmfeld` ist der Rand in Feldern, die Stellfläche liegt in [uUmfeld, uUmfeld + uGroesse].
 */
const UMFELD_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform float uUmfeld;
uniform float uGroesse;
varying vec2 vUv;
void main() {
  float n = uGroesse + 2.0 * uUmfeld;
  vec2 f = vec2(vUv.x, 1.0 - vUv.y) * n;
  vec2 q = max(vec2(uUmfeld) - f, f - vec2(uUmfeld + uGroesse));
  float aussen = length(max(q, 0.0));
  if (max(q.x, q.y) < 0.0) discard;
  vec2 z = abs(fract(f + 0.5) - 0.5);
  float fw = max(fwidth(f.x), 1e-4);
  float linie = 1.0 - smoothstep(0.012, 0.012 + fw * 1.5, min(z.x, z.y));
  float a = linie * 0.3 * (1.0 - smoothstep(uUmfeld * 0.2, uUmfeld, aussen)) * (1.0 - 0.45 * uNacht);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(1.0, 0.97, 0.88), a);
}
`;

/**
 * Anschlussfeld: runder Rahmen und ein Pfeil zum Eingang. `uVerbunden` = 1: goldenes, gefülltes
 * Zeichen. 0: gestrichelter weißer Rahmen und hohler Pfeil („Straße hierher“).
 */
const ANSCHLUSS_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec2 uRichtung;
uniform float uVerbunden;
varying vec2 vUv;
float pfeil(vec2 p) {
  // Winkel: Spitze bei +y, Schenkel bis y = -0,2. Abstand zur Mittellinie der Schenkel.
  vec2 q = vec2(abs(p.x), p.y);
  vec2 a = vec2(0.0, 0.26);
  vec2 b = vec2(0.24, 0.02);
  vec2 pa = q - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) - 0.5;
  // In Pfeilrichtung drehen (uRichtung zeigt in Feldkoordinaten x/z zum Gebäude).
  vec2 r = normalize(uRichtung);
  vec2 lp = vec2(p.x * r.y - p.y * r.x, p.x * r.x + p.y * r.y);
  float ring = length(p);
  float fw = max(fwidth(ring), 1e-4);
  float rahmen = 1.0 - smoothstep(0.035, 0.035 + fw * 1.5, abs(ring - 0.4));
  float winkel = atan(p.y, p.x);
  float strich = mix(step(0.0, sin(winkel * 10.0 + uZeit * 2.0)), 1.0, uVerbunden);
  float wPfeil = pfeil(lp - vec2(0.0, -0.06));
  float pf = 1.0 - smoothstep(0.055, 0.055 + fw * 1.5, wPfeil);
  float wPfeil2 = pfeil(lp - vec2(0.0, -0.2));
  float pf2 = (1.0 - smoothstep(0.045, 0.045 + fw * 1.5, wPfeil2)) * uVerbunden;
  float innen = (1.0 - smoothstep(0.38, 0.4, ring)) * mix(0.12, 0.34, uVerbunden);
  float puls = 0.82 + 0.18 * sin(uZeit * 4.0);
  vec3 farbe = mix(vec3(1.0, 0.98, 0.94), vec3(1.0, 0.82, 0.36), uVerbunden);
  vec3 dunkel = vec3(0.12, 0.09, 0.05);
  float a = max(max(rahmen * strich, pf), pf2) * puls;
  vec3 c = mix(dunkel, farbe, step(0.001, a));
  float alpha = max(a, innen);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(c * (1.0 + a * 0.3), clamp(alpha, 0.0, 1.0));
}
`;

const SCHEIN_V = /* glsl */ `
varying float vH;
void main() {
  vH = uv.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const SCHEIN_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
varying float vH;
void main() {
  float a = (1.0 - vH) * (1.0 - vH) * (0.32 + 0.08 * sin(uZeit * 3.0));
  gl_FragColor = vec4(uFarbe * a, 1.0);
}
`;

/**
 * Der Geist: das echte Modell mit seiner Textur (sonst den Eckfarben des Ersatzhauses), einfach
 * beleuchtet, leicht zur Ampelfarbe getönt, mit einem Saum in derselben Farbe. Halb durchsichtig,
 * aber nur die vordere Haut (siehe `geistTiefe`).
 */
const GEIST_V = /* glsl */ `
#include <common>
varying vec3 vN;
varying vec3 vSicht;
varying vec2 vUv;
varying vec3 vFarbe;
#ifdef FARBE
attribute vec3 color;
#endif
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vSicht = normalize(cameraPosition - w.xyz);
  vUv = uv;
  #ifdef FARBE
  vFarbe = color;
  #else
  vFarbe = vec3(0.8);
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
/** Tiefenhaut des Geists: derselbe Vertex-Shader wie die Hülle, sonst weicht die Tiefe ab, und die Hülle fällt durch. */
const GEIST_TIEFE_F = /* glsl */ `
void main() {
  gl_FragColor = vec4(0.0);
}
`;
const GEIST_F = /* glsl */ `
#include <common>
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
uniform sampler2D uKarte;
varying vec3 vN;
varying vec3 vSicht;
varying vec2 vUv;
varying vec3 vFarbe;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  #ifdef KARTE
  vec3 basis = texture2D(uKarte, vUv).rgb;
  #else
  vec3 basis = vFarbe;
  #endif
  float licht = 0.62 + 0.5 * max(dot(n, normalize(vec3(0.4, 0.9, 0.3))), 0.0);
  float saum = pow(1.0 - abs(dot(n, normalize(vSicht))), 2.5);
  // Nachts nicht im Dunkeln verschwinden: Der Geist trägt sein eigenes Licht.
  vec3 c = mix(basis * licht, uFarbe, 0.28) + uFarbe * saum * 0.55;
  c *= 1.0 + uNacht * 0.1;
  float a = 0.66 + saum * 0.28;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Felder als Kacheln (je 2 × 2 Vierecke, ans Gelände geschmiegt), uv 0..1 je Feld. `aRand`: Außenkanten (links, rechts, oben, unten). */
function felderGeometrie(w: WeltDaten, felder: readonly number[], hoch: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const rnd: number[] = [];
  const idx: number[] = [];
  const n = 2;
  const menge = new Set(felder);
  for (const f of felder) {
    const fx = f % w.breite;
    const fy = (f - fx) / w.breite;
    const basis = pos.length / 3;
    const l = fx > 0 && menge.has(f - 1) ? 0 : 1;
    const r = fx < w.breite - 1 && menge.has(f + 1) ? 0 : 1;
    const o = menge.has(f - w.breite) ? 0 : 1;
    const u = menge.has(f + w.breite) ? 0 : 1;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = fx + i / n;
        const z = fy + j / n;
        pos.push(x, Math.max(0.02, hoeheAn(w, x, z)) + hoch, z);
        uv.push(i / n, j / n);
        rnd.push(l, r, o, u);
      }
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = basis + j * (n + 1) + i;
        idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aRand', new THREE.Float32BufferAttribute(rnd, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Scheibe mit Radius r um (cx, cz), ans Gelände geschmiegt; uv = Ort relativ zur Mitte / r. */
function scheibeGeometrie(w: WeltDaten, cx: number, cz: number, r: number): THREE.BufferGeometry {
  const ringe = Math.max(4, Math.round(r / 1.5));
  const seg = Math.max(32, Math.round(r * 6));
  const pos: number[] = [cx, Math.max(0.02, hoeheAn(w, cx, cz)) + 0.06, cz];
  const uv: number[] = [0, 0];
  const idx: number[] = [];
  for (let k = 1; k <= ringe; k++) {
    const rr = (k / ringe) * r;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr;
      const z = cz + Math.sin(a) * rr;
      pos.push(x, Math.max(0.02, hoeheAn(w, x, z)) + 0.06, z);
      uv.push((Math.cos(a) * rr) / r, (Math.sin(a) * rr) / r);
    }
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let k = 1; k < ringe; k++) {
    const a0 = 1 + (k - 1) * seg;
    const b0 = 1 + k * seg;
    for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg;
      idx.push(a0 + i, a0 + i1, b0 + i, a0 + i1, b0 + i1, b0 + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Straße beim Ziehen: jedes Feld einzeln mit Rand (man soll gesperrte Felder einzeln sehen). */
const STRASSE_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
uniform float uAlpha;
uniform float uRand;
varying vec2 vUv;
void main() {
  vec2 d = min(vUv, 1.0 - vUv);
  float kante = 1.0 - smoothstep(0.0, 0.08, min(d.x, d.y));
  float puls = 0.8 + 0.2 * sin(uZeit * 4.0);
  float a = uAlpha * puls + kante * uRand;
  gl_FragColor = vec4(uFarbe * (1.0 + kante * 0.6), clamp(a, 0.0, 0.95));
}
`;

/** Gebiet (Einfluss, Ziele): schwache Füllung, Kante nur am Außenrand des Gebiets — kein Raster. */
const GEBIET_V = /* glsl */ `
attribute vec4 aRand;
varying vec2 vUv;
varying vec4 vRand;
void main() {
  vUv = uv;
  vRand = aRand;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const GEBIET_F = /* glsl */ `
uniform vec3 uFarbe;
uniform float uAlpha;
varying vec2 vUv;
varying vec4 vRand;
void main() {
  float d = 1.0;
  if (vRand.x > 0.5) d = min(d, vUv.x);
  if (vRand.y > 0.5) d = min(d, 1.0 - vUv.x);
  if (vRand.z > 0.5) d = min(d, vUv.y);
  if (vRand.w > 0.5) d = min(d, 1.0 - vUv.y);
  float fw = max(fwidth(vUv.x), 1e-4);
  float kante = 1.0 - smoothstep(0.05, 0.05 + fw * 1.5, d);
  float saum = (1.0 - smoothstep(0.0, 0.6, d)) * 0.12;
  float a = uAlpha + saum + kante * 0.6;
  gl_FragColor = vec4(uFarbe * (1.0 + kante * 0.3), clamp(a, 0.0, 0.9));
}
`;

/** Reichweite: dünne, scharfe Kontur (feste Breite in Feldern) und schwache Füllung. */
const KREIS_F = /* glsl */ `
uniform vec3 uFarbe;
uniform float uRadius;
varying vec2 vUv;
void main() {
  float r = length(vUv) * uRadius;
  float e = uRadius - r;
  float fw = max(fwidth(r), 1e-4);
  float linie = 1.0 - smoothstep(0.06, 0.06 + fw * 1.5, abs(e - 0.08));
  float innen = smoothstep(-0.02, 0.02, e);
  float fuell = innen * (0.06 + 0.07 * (1.0 - smoothstep(0.0, 1.2, e)));
  float a = max(fuell, linie * 0.85);
  gl_FragColor = vec4(uFarbe * (1.0 + linie * 0.35), a);
}
`;

/** Ein Gitter der Größe n × n Felder, das dem Gelände folgt. */
function schmiege(geo: THREE.PlaneGeometry, w: WeltDaten, x: number, y: number, bx: number, by: number, hoch = 0.035): void {
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i);
    const v = 1 - uv.getY(i);
    const wx = x + u * bx;
    const wz = y + v * by;
    p.setXYZ(i, wx, Math.max(0.02, hoeheAn(w, wx, wz)) + hoch, wz);
  }
  p.needsUpdate = true;
  geo.computeBoundingSphere();
}

/** So viele Felder um die Stellfläche zeigt das Raster. */
const UMFELD = 3;

/** Front des Gebäudes (Eingang) bei Drehung d: 0 = +Z, 1 = +X, 2 = −Z, 3 = −X (wie `schreibeMatrix`). */
export function eingangsRichtung(drehung: number): [number, number] {
  const d = ((Math.round(drehung) % 4) + 4) % 4;
  return [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ][d] as [number, number];
}

/**
 * Anschlussfeld, wenn die Oberfläche keins vorgibt: eine Straße am Rand der Grundfläche (ohne
 * Ecken), die dem Feld vor dem Eingang am nächsten liegt; ohne Straße das Feld vor dem Eingang.
 * Liefert auch die Pfeilrichtung (zum Gebäude) und ob dort eine Straße liegt.
 */
export function anschlussFeld(
  w: Pick<WeltDaten, 'breite' | 'hoehe' | 'strasse'>,
  v: Pick<Bauvorschau, 'x' | 'y' | 'groesse' | 'drehung'>,
): { feld: [number, number]; richtung: [number, number]; strasse: boolean } | null {
  const n = v.groesse;
  const [ex, ez] = eingangsRichtung(v.drehung);
  // Feld vor der Mitte der Vorderseite; bei gerader Größe liegt die Mitte zwischen zwei Feldern: das linke/obere.
  const mitte = Math.floor((n - 1) / 2);
  const vorne: [number, number] = [ex ? v.x + (ex > 0 ? n : -1) : v.x + mitte, ez ? v.y + (ez > 0 ? n : -1) : v.y + mitte];
  const rand: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    rand.push([v.x + i, v.y - 1, 0, 1], [v.x + i, v.y + n, 0, -1], [v.x - 1, v.y + i, 1, 0], [v.x + n, v.y + i, -1, 0]);
  }
  let best: [number, number, number, number] | null = null;
  let bestD = Infinity;
  for (const r of rand) {
    if (r[0] < 0 || r[1] < 0 || r[0] >= w.breite || r[1] >= w.hoehe) continue;
    if (!w.strasse[r[1] * w.breite + r[0]]) continue;
    const d = Math.hypot(r[0] - vorne[0], r[1] - vorne[1]);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  if (best) return { feld: [best[0], best[1]], richtung: [best[2], best[3]], strasse: true };
  if (vorne[0] < 0 || vorne[1] < 0 || vorne[0] >= w.breite || vorne[1] >= w.hoehe) return null;
  return { feld: vorne, richtung: [0 - ex || 0, 0 - ez || 0], strasse: false };
}

export class Markierung implements Teil {
  readonly objekt = new THREE.Group();
  private feld: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private rahmen: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private schein: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private grund: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private umfeld: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private anschluss: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private geist = new THREE.Group();
  /** Je Teilnetz des Geists ein Stoff (eigene Textur); die Texturen gehören den Gebäuden. */
  private geistStoffe: THREE.ShaderMaterial[] = [];
  /** Schreibt nur die Tiefe des Geists, damit seine Rückseiten nicht durchscheinen. */
  private geistTiefe: THREE.ShaderMaterial;
  private geistFarbe = new THREE.Color('#5dff7a');
  private g: Gemeinsam;
  private auswahl: Auswahl | null = null;
  private vorschau: Bauvorschau | null = null;
  private strassen: StrassenVorschau | null = null;
  private reichweite: Reichweite | null = null;
  private felder: Feldmarkierung | null = null;
  private strassenMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private felderMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private kreis: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private schluesselStrasse = '';
  private schluesselFelder = '';
  private schluesselKreis = '';
  private schluessel = '';
  /**
   * Zählt nur, wenn sich Höhen geändert haben. Die Flächen schmiegen sich ans
   * Gelände und müssen dann neu; an `welt.version` gehängt, baute jeder
   * gefällte Baum (alle paar Sekunden) Einflussfeld, Kreis und Geist neu.
   */
  private hoehenStand = 0;
  /** Zählt bei jeder Kartenänderung (eine neue Straße kann den Anschluss ändern). */
  private kartenStand = 0;
  /** Erste Geometrie des gezeigten Geists: Kommt das echte Modell nach, wird neu gebaut. */
  private geistQuelle: THREE.BufferGeometry | null = null;
  private geistArt = '';
  /** Liefert die Geometrie eines Gebäudes für den Geist (von `Gebaeude`). */
  modellFuer: ((art: string) => GeistModell) | null = null;

  constructor(g: Gemeinsam) {
    this.g = g;
    this.objekt.name = 'markierung';
    const stoff = (fragment: string, uniforms: Record<string, { value: unknown }>, vertex = FLAECHE_V) =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        uniforms: { ...g, ...uniforms },
      });
    const flaeche = (farbe: string, zellen: number, fuellung: number) => stoff(FLAECHE_F, { uFarbe: { value: new THREE.Color(farbe) }, uZellen: { value: zellen }, uFuellung: { value: fuellung } });
    this.feld = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), flaeche('#fff2c0', 1, 0.12));
    this.rahmen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8), flaeche('#ffd36a', 1, 0.08));
    this.grund = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8), stoff(GRUND_F, { uFarbe: { value: new THREE.Color('#5dff7a') }, uZellen: { value: 2 } }));
    this.umfeld = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 16, 16), stoff(UMFELD_F, { uUmfeld: { value: UMFELD }, uGroesse: { value: 2 } }));
    this.anschluss = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 2, 2), stoff(ANSCHLUSS_F, { uRichtung: { value: new THREE.Vector2(0, -1) }, uVerbunden: { value: 0 } }));
    this.schein = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 24, 1, true),
      new THREE.ShaderMaterial({
        vertexShader: SCHEIN_V,
        fragmentShader: SCHEIN_F,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { ...g, uFarbe: { value: new THREE.Color('#ffd36a') } },
      }),
    );
    this.schein.geometry.translate(0, 0.5, 0);
    // Ein Hauch nach hinten versetzt (polygonOffset): Die Hülle muss die Tiefe nur erreichen, nicht exakt treffen.
    // Mit einem MeshBasicMaterial rechneten beide Shader die Tiefe minimal anders, und die Kapelle verschwand ganz.
    this.geistTiefe = new THREE.ShaderMaterial({
      vertexShader: GEIST_V,
      fragmentShader: GEIST_TIEFE_F,
      colorWrite: false,
      depthWrite: true,
      transparent: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 4,
    });
    for (const m of [this.feld, this.rahmen, this.grund, this.umfeld, this.anschluss, this.schein]) {
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.visible = false;
    }
    // Über der Stellfläche, damit Pfeil und Rahmen nicht im Füllton verschwinden.
    this.anschluss.renderOrder = 7;
    this.geist.visible = false;
    const kachelStoff = (farbe: string, alpha: number, rand: number) => stoff(STRASSE_F, { uFarbe: { value: new THREE.Color(farbe) }, uAlpha: { value: alpha }, uRand: { value: rand } });
    this.strassenMesh = new THREE.Mesh(new THREE.BufferGeometry(), kachelStoff('#e8d7b0', 0.55, 0.25));
    this.felderMesh = new THREE.Mesh(new THREE.BufferGeometry(), stoff(GEBIET_F, { uFarbe: { value: new THREE.Color('#6db8ff') }, uAlpha: { value: 0.1 } }, GEBIET_V));
    this.kreis = new THREE.Mesh(new THREE.BufferGeometry(), stoff(KREIS_F, { uFarbe: { value: new THREE.Color('#ffd36a') }, uRadius: { value: 1 } }));
    for (const m of [this.strassenMesh, this.felderMesh, this.kreis]) {
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.visible = false;
    }
    // Die Reichweite liegt unter der Stellfläche, das Gebiet ganz unten.
    this.felderMesh.renderOrder = 5;
    this.objekt.add(this.feld, this.rahmen, this.grund, this.umfeld, this.anschluss, this.schein, this.geist, this.strassenMesh, this.felderMesh, this.kreis);
  }

  karteGeaendert(_w: WeltDaten, _felder: number[] | null, hoehen: boolean): void {
    this.kartenStand++;
    if (hoehen) this.hoehenStand++;
  }

  setze(auswahl: Auswahl | null, vorschau: Bauvorschau | null, strassen: StrassenVorschau | null = null, reichweite: Reichweite | null = null, felder: Feldmarkierung | null = null): void {
    this.auswahl = auswahl;
    this.vorschau = vorschau;
    this.strassen = strassen;
    this.reichweite = reichweite;
    this.felder = felder;
  }

  /** Straßenvorschau, Felder und Reichweite: Geometrie nur neu, wenn sich der Inhalt ändert. */
  private ergaenzungen(w: WeltDaten): void {
    const sv = this.strassen;
    const ks = sv && sv.felder.length ? `${this.hoehenStand}|${sv.erlaubt}|${sv.felder.join(',')}` : '';
    if (ks !== this.schluesselStrasse) {
      this.schluesselStrasse = ks;
      this.strassenMesh.geometry.dispose();
      this.strassenMesh.geometry = sv && ks ? felderGeometrie(w, sv.felder, 0.05) : new THREE.BufferGeometry();
      (this.strassenMesh.material.uniforms.uFarbe.value as THREE.Color).set(sv?.erlaubt === false ? '#ff6a55' : '#f2e2b8');
    }
    this.strassenMesh.visible = !!ks;
    const fm = this.felder;
    const kf = fm && fm.felder.length ? `${this.hoehenStand}|${fm.farbe ?? ''}|${fm.felder.length}|${fm.felder[0]}|${fm.felder[fm.felder.length - 1]}|${fm.felder.reduce((a, b) => (a * 31 + b) | 0, 7)}` : '';
    if (kf !== this.schluesselFelder) {
      this.schluesselFelder = kf;
      this.felderMesh.geometry.dispose();
      this.felderMesh.geometry = fm && kf ? felderGeometrie(w, fm.felder, 0.03) : new THREE.BufferGeometry();
      (this.felderMesh.material.uniforms.uFarbe.value as THREE.Color).set(fm?.farbe ?? '#6db8ff');
    }
    this.felderMesh.visible = !!kf;
    const r = this.reichweite;
    const kk = r && r.radius > 0 ? `${this.hoehenStand}|${r.x}|${r.y}|${r.radius}|${r.farbe ?? ''}` : '';
    if (kk !== this.schluesselKreis) {
      this.schluesselKreis = kk;
      this.kreis.geometry.dispose();
      this.kreis.geometry = r && kk ? scheibeGeometrie(w, r.x, r.y, r.radius) : new THREE.BufferGeometry();
      (this.kreis.material.uniforms.uFarbe.value as THREE.Color).set(r?.farbe ?? '#ffd36a');
      this.kreis.material.uniforms.uRadius.value = r?.radius ?? 1;
    }
    this.kreis.visible = !!kk;
  }

  /** Geist neu aufbauen: je Teilnetz eine Tiefenhaut und die sichtbare Hülle. */
  private baueGeist(m: GeistModell): void {
    this.geist.clear();
    for (const s of this.geistStoffe) s.dispose();
    this.geistStoffe = [];
    m.geometrien.forEach((geo, i) => {
      const karte = m.karten[i] ?? null;
      const stoff = new THREE.ShaderMaterial({
        vertexShader: GEIST_V,
        fragmentShader: GEIST_F,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        defines: karte ? { KARTE: 1 } : geo.getAttribute('color') ? { FARBE: 1 } : {},
        uniforms: { ...this.g, uFarbe: { value: this.geistFarbe }, uKarte: { value: karte } },
      });
      this.geistStoffe.push(stoff);
      const tiefe = new THREE.Mesh(geo, this.geistTiefe);
      tiefe.renderOrder = 8;
      const huelle = new THREE.Mesh(geo, stoff);
      huelle.renderOrder = 9;
      for (const x of [tiefe, huelle]) x.frustumCulled = false;
      this.geist.add(tiefe, huelle);
    });
    this.geist.userData.groesse = m.groesse;
    this.geistQuelle = m.geometrien[0] ?? null;
  }

  aktualisiere(b: Bild): void {
    const w = b.welt;
    this.ergaenzungen(w);
    const a = this.auswahl;
    const v = this.vorschau;
    const geb = a?.gebaeude != null ? w.gebaeude.find((g) => g.id === a.gebaeude) : undefined;
    // Lage und Größe des gewählten Gebäudes mit in den Schlüssel: Ein Stadtpalais wächst beim Aufstieg.
    const schluessel = JSON.stringify([a, v, this.hoehenStand, this.kartenStand, geb ? [geb.x, geb.y, geb.groesse] : null]);
    const neu = schluessel !== this.schluessel;
    this.schluessel = schluessel;
    // Feld
    if (a?.feld) {
      this.feld.visible = true;
      if (neu) schmiege(this.feld.geometry, w, a.feld[0], a.feld[1], 1, 1);
    } else this.feld.visible = false;
    // Gebäude
    if (geb) {
      this.rahmen.visible = true;
      this.schein.visible = true;
      if (neu) {
        schmiege(this.rahmen.geometry, w, geb.x - 0.15, geb.y - 0.15, geb.groesse + 0.3, geb.groesse + 0.3, 0.05);
        const cx = geb.x + geb.groesse / 2;
        const cz = geb.y + geb.groesse / 2;
        this.schein.position.set(cx, hoeheAn(w, cx, cz), cz);
        this.schein.scale.set(geb.groesse * 0.72, 1.4 + geb.groesse * 0.6, geb.groesse * 0.72);
      }
    } else {
      this.rahmen.visible = false;
      this.schein.visible = false;
    }
    if (v) this.zeigeVorschau(b, w, v, neu);
    else {
      this.grund.visible = false;
      this.umfeld.visible = false;
      this.anschluss.visible = false;
      this.geist.visible = false;
    }
  }

  private zeigeVorschau(b: Bild, w: WeltDaten, v: Bauvorschau, neu: boolean): void {
    const farbe = v.erlaubt ? '#5dff7a' : '#ff5a4a';
    (this.grund.material.uniforms.uFarbe.value as THREE.Color).set(farbe);
    this.grund.material.uniforms.uZellen.value = v.groesse;
    this.umfeld.material.uniforms.uGroesse.value = v.groesse;
    this.geistFarbe.set(v.erlaubt ? '#6dff8a' : '#ff5a4a');
    this.grund.visible = true;
    this.umfeld.visible = true;
    if (this.modellFuer) {
      const m = this.modellFuer(v.art);
      // Neu bei anderer Art und wenn das echte Modell nachgeladen wurde (vorher stand das Ersatzhaus).
      if (v.art !== this.geistArt || m.geometrien[0] !== this.geistQuelle) {
        this.baueGeist(m);
        this.geistArt = v.art;
        neu = true;
      }
    }
    if (neu) {
      schmiege(this.grund.geometry, w, v.x, v.y, v.groesse, v.groesse, 0.045);
      schmiege(this.umfeld.geometry, w, v.x - UMFELD, v.y - UMFELD, v.groesse + 2 * UMFELD, v.groesse + 2 * UMFELD, 0.04);
      // Anschluss: von der Oberfläche oder selbst gesucht (siehe `Bauvorschau.anschluss`).
      let an: { feld: [number, number]; richtung: [number, number]; strasse: boolean } | null = null;
      if (v.anschluss === undefined) an = anschlussFeld(w, v);
      else if (v.anschluss) {
        const [fx, fy] = v.anschluss;
        const cx = v.x + v.groesse / 2;
        const cz = v.y + v.groesse / 2;
        const dx = cx - (fx + 0.5);
        const dz = cz - (fy + 0.5);
        // Pfeil zur Grundfläche: entlang der größeren Achse (das Feld liegt an einer Seite).
        const richtung: [number, number] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
        an = { feld: [fx, fy], richtung, strasse: fx >= 0 && fy >= 0 && fx < w.breite && fy < w.hoehe && !!w.strasse[fy * w.breite + fx] };
      }
      this.anschluss.visible = !!an;
      if (an) {
        schmiege(this.anschluss.geometry, w, an.feld[0] + 0.05, an.feld[1] + 0.05, 0.9, 0.9, 0.07);
        (this.anschluss.material.uniforms.uRichtung.value as THREE.Vector2).set(an.richtung[0], an.richtung[1]);
        this.anschluss.material.uniforms.uVerbunden.value = (v.angeschlossen ?? an.strasse) ? 1 : 0;
      }
      const cx = v.x + v.groesse / 2;
      const cz = v.y + v.groesse / 2;
      this.geist.position.set(cx, hoeheAn(w, cx, cz), cz);
      this.geist.rotation.y = (v.drehung % 4) * (Math.PI / 2);
      this.geist.scale.setScalar(v.groesse / (this.geist.userData.groesse ?? v.groesse));
    }
    this.geist.visible = true;
    // Der Geist schwebt einen Hauch über dem Boden und atmet leicht.
    this.geist.position.y = hoeheAn(w, v.x + v.groesse / 2, v.y + v.groesse / 2) + 0.05 + Math.sin(b.zeit * 2.5) * 0.02;
  }

  entsorge(): void {
    for (const m of [this.feld, this.rahmen, this.grund, this.umfeld, this.anschluss, this.schein, this.strassenMesh, this.felderMesh, this.kreis]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    for (const s of this.geistStoffe) s.dispose();
    this.geistTiefe.dispose();
  }
}
