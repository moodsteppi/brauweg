// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/laternen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 23.12.: Licht der Straßenlaternen. Statt vieler Punktlichter (jedes kostet in jedem Pixel) eine Karte von oben um den Spieler:
// je Punkt Helligkeit und Lampenhöhe, einmal gerechnet, wenn er weit genug gegangen ist. Boden, Fassaden und Figuren lesen sie im Shader.
import * as THREE from 'three';

const SEITE = 256, PUNKTE = 256, REICHT = 15, NEU_AB = 30, FENSTER_REICHT = 8, FENSTER_KRAFT = 0.11, FENSTER_FELDER = 6, ZEIT_JE_BILD = 1.5;
export const LATERNEN = { karte: { value: null as THREE.DataTexture | null }, mitte: { value: new THREE.Vector2(1e9, 1e9) }, kraft: { value: 0 } };
const daten = new Uint16Array(PUNKTE * PUNKTE * 4), hell = new Float32Array(PUNKTE * PUNKTE), hoch = new Float32Array(PUNKTE * PUNKTE), fhell = new Float32Array(PUNKTE * PUNKTE), fhoch = new Float32Array(PUNKTE * PUNKTE);
LATERNEN.karte.value = new THREE.DataTexture(daten, PUNKTE, PUNKTE, THREE.RGBAFormat, THREE.HalfFloatType);
LATERNEN.karte.value.minFilter = LATERNEN.karte.value.magFilter = THREE.LinearFilter;
LATERNEN.karte.value.needsUpdate = true;

export const LATERNEN_GLSL = /* glsl */ `
uniform sampler2D uLatKarte; uniform vec2 uLatMitte; uniform float uLatKraft;
vec3 laternenlicht(vec3 w) {
  if (uLatKraft < 0.01) return vec3(0.0);
  vec2 q = (w.xz - uLatMitte) / ${SEITE}.0;
  float rand = 1.0 - smoothstep(0.42, 0.5, max(abs(q.x), abs(q.y)));
  if (rand <= 0.0) return vec3(0.0);
  vec4 k = textureLod(uLatKarte, q + 0.5, 0.0);
  float dy = (w.y - k.g / max(k.r, 1e-4)) / 4.2;
  // 23.12.: B/A = Fensterlicht aus Erdgeschossen (Lichthöhe ~1,5 m): nach oben schnell schwächer, Fassaden darüber bleiben dunkel
  float fy = max(0.0, w.y - k.a / max(k.b, 1e-4)) / 1.6;
  return (vec3(1.0, 0.66, 0.34) * k.r / (1.0 + dy * dy) + vec3(1.0, 0.74, 0.45) * k.b / (1.0 + fy * fy * fy * fy)) * rand * uLatKraft;
}`;
/** Fassaden stehen bis auf einen Meter an der Lampe: dort lief die Wand samt Fenstern und Rahmen in eine gelbe Fläche zu. Weiche Schulter:
 *  schwaches Licht bleibt, starkes nähert sich 0,75 der Wandfarbe, das Muster der Wand bleibt lesbar */
export const WANDLICHT_GLSL = /* glsl */ `
vec3 wandlicht(vec3 w) { vec3 l = laternenlicht(w); return l / (1.0 + 1.33 * max(l.r, max(l.g, l.b))); }`;

// Die Stadt hat keinen Strom. Nachts brennt nur in jedem sechsten Haus etwas: Kerze, Notlicht oder eine flackernde Lampe. Außen am Fenster,
// innen an der Decke und im Fensterlicht auf der Straße entscheidet dieselbe Zahl: der Stilwert des Hauses (Byte 0..254, backen.ts), den
// Außen- und Innenwände gleich tragen. Der Versatz 0,41 ist gewählt, nicht gerechnet: so liegen an Markt, Weender Straße und Jacobi je zwei bis
// drei beleuchtete Häuser im Blick, nicht alle in Nebenstraßen. 255 heißt außen Raster- oder Amtsbau, dort bleibt es dunkel.
export const HAUS_LICHT_ANTEIL = 0.16;
const bruch = (x: number) => x - Math.floor(x);
/** brennt in diesem Haus nachts etwas? stil = Stilwert als Byte; dieselbe Rechnung wie hausAn im Shader (Test: laternen.test.ts) */
export const hausHatLicht = (stil: number) => stil < 254.5 && bruch(stil * 0.618034 + 0.41) < HAUS_LICHT_ANTEIL;
export const HAUSLICHT_GLSL = /* glsl */ `
uniform float uHausZeit;
bool hausAn(float stil) { float n = floor(stil * 255.0 + 0.5); return n < 254.5 && fract(n * 0.618034 + 0.41) < ${HAUS_LICHT_ANTEIL}; }
// Farbe und Helligkeit dieses Augenblicks: Hälfte Kerzen, knapp ein Drittel Notlicht, der Rest eine Lampe mit Wackelkontakt
vec3 hausSchein(float stil) {
  float n = floor(stil * 255.0 + 0.5), k = fract(n * 0.754878 + 0.3), t = uHausZeit;
  if (k < 0.5) return vec3(1.0, 0.42, 0.11) * (0.84 + 0.10 * sin(t * 6.3 + n) * sin(t * 2.7 + n * 1.7) + 0.06 * sin(t * 13.1 + n * 3.0));
  if (k < 0.8) return vec3(0.80, 0.50, 0.19) * 0.8;
  float schub = step(0.6, fract(sin(floor(t * 0.6) + n) * 437.585)), aus = step(0.5, fract(sin(floor(t * 5.0) + n * 1.3) * 437.585));
  return vec3(1.0, 0.66, 0.32) * (1.0 - 0.65 * schub * aus);
}`;
export const hausLichtUniforms = (u: Record<string, { value: unknown }>, zeit: { value: number }) => { u.uHausZeit = zeit; };

export const laternenUniforms = (u: Record<string, { value: unknown }>) => { u.uLatKarte = LATERNEN.karte; u.uLatMitte = LATERNEN.mitte; u.uLatKraft = LATERNEN.kraft; };

const fertig = new WeakSet<THREE.Material>();
/** Alle Standardmaterialien eines Modells */
export function modellImLaternenlicht(o: THREE.Object3D) {
  o.traverse((q) => { const m = (q as THREE.Mesh).material; for (const e of Array.isArray(m) ? m : m ? [m] : []) if ((e as THREE.MeshStandardMaterial).isMeshStandardMaterial) imLaternenlicht(e); });
}
/** Fertiges Standardmaterial (Figuren, Zombies, Gegenstände) auch vom Laternenlicht treffen lassen; anteil < 1 nimmt weniger davon an */
export function imLaternenlicht<T extends THREE.Material>(m: T, anteil = 1): T {
  if (fertig.has(m)) return m;
  fertig.add(m);
  const vorher = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    vorher.call(m, sh, r); laternenUniforms(sh.uniforms);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', () => '#include <common>' + LATERNEN_GLSL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * laternenlicht(cameraPosition - vViewPosition * mat3(viewMatrix)) * (0.65 + 0.35 * (normal * mat3(viewMatrix)).y)' + (anteil === 1 ? '' : ` * ${anteil.toFixed(3)}`) + ';');
  };
  m.customProgramCacheKey = () => key() + '|laterne' + (anteil === 1 ? '' : anteil);
  return m;
}

/** Lampengläser aus den Wanddaten einer Kachel: je Glas ein Punkt x, Höhe, z (dicht beieinander = eine Lampe) */
export function lampenFinden(art: ArrayLike<number>, pos: ArrayLike<number>, glas: readonly number[]): number[] {
  const zellen = new Map<string, number[]>();
  for (let i = 0; i < art.length; i++) {
    if (!glas.includes(Math.round(art[i]))) continue;
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], s = `${Math.round(x / 1.6)}|${Math.round(z / 1.6)}`, q = zellen.get(s);
    if (q) { q[0] += x; q[1] += y; q[2] += z; q[3]++; } else zellen.set(s, [x, y, z, 1]);
  }
  const aus: number[][] = [];
  for (const [x, y, z, n] of zellen.values()) {
    const l = [x / n, y / n, z / n], nah = aus.find((a) => Math.hypot(a[0] - l[0], a[2] - l[2]) < 1.9);
    if (nah) for (let k = 0; k < 3; k++) nah[k] = (nah[k] + l[k]) / 2; else aus.push(l);
  }
  return aus.flat();
}

// 23.12. (Karte e405247d/9c0d10b9): Licht ging durch Hauswände und warf keine Schatten, Fensterlicht fiel nicht auf die Straße.
// Jetzt liefert stadt.ts je Kachel die Hauswände als Strecken am Boden und Lichtpunkte vor den Fenstern beleuchteter Erdgeschosse. Beim Neurechnen der Karte
// werden die Wände in ein 0,5-m-Raster gezeichnet; jede Lampe schickt 256 Strahlen darüber und merkt sich, wo die erste Wand steht.
// Punkte dahinter bleiben dunkel (Hausschatten, Rückseiten, Höfe), die getroffene Wand selbst noch hell. Kein neuer Shader-Code.
const ZELLE = 0.5, RAND = SEITE / 2 + REICHT + 2, ZELLEN = Math.ceil((2 * RAND) / ZELLE), STRAHLEN = 256, SCHRITT = ZELLE / 2;
const wand = new Uint8Array(ZELLEN * ZELLEN), treffer = new Float32Array(STRAHLEN);
/** Hauswände (x1, z1, x2, z2 je Strecke) und Fensterlicht (siehe fensterFinden) der geladenen Kacheln */
type KachelLicht = { waende: Float32Array; fenster: number[]; kasten: number[] };
const KACHEL_LICHT = new Map<string, KachelLicht>();
let lichtStand = 0;
export function kachelLicht(name: string, waende: Float32Array, fenster: number[]) {
  const kasten = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < waende.length; i += 2) { kasten[0] = Math.min(kasten[0], waende[i]); kasten[1] = Math.min(kasten[1], waende[i + 1]); kasten[2] = Math.max(kasten[2], waende[i]); kasten[3] = Math.max(kasten[3], waende[i + 1]); }
  KACHEL_LICHT.set(name, { waende, fenster, kasten }); lichtStand++;
}
export function kachelLichtWeg(name: string) { if (KACHEL_LICHT.delete(name)) lichtStand++; }

/** senkrechte Wanddreiecke, die vom Boden mindestens 2 m hoch reichen und 0,4 m lang sind, als Strecke am Boden.
 *  Laternenmasten, Poller, Gesimse und Zierrat fallen so heraus, Arkaden (Wand beginnt oben) lassen das Licht durch. */
export function waendeFinden(pos: ArrayLike<number>, idx: ArrayLike<number>, hoehe: (x: number, z: number) => number): Float32Array {
  const aus: number[] = [], gesehen = new Set<string>();
  for (let d = 0; d < idx.length; d += 3) {
    const a = idx[d] * 3, b = idx[d + 1] * 3, c = idx[d + 2] * 3;
    const ylo = Math.min(pos[a + 1], pos[b + 1], pos[c + 1]), yhi = Math.max(pos[a + 1], pos[b + 1], pos[c + 1]);
    if (yhi - ylo < 2) continue;
    // die zwei am weitesten auseinanderliegenden Ecken (in x/z) bilden die Strecke, die dritte muss auf ihr liegen
    let p = a, q = b, r = c, l = (pos[a] - pos[b]) ** 2 + (pos[a + 2] - pos[b + 2]) ** 2;
    const l2 = (pos[a] - pos[c]) ** 2 + (pos[a + 2] - pos[c + 2]) ** 2, l3 = (pos[b] - pos[c]) ** 2 + (pos[b + 2] - pos[c + 2]) ** 2;
    if (l2 > l) { p = a; q = c; r = b; l = l2; }
    if (l3 > l) { p = b; q = c; r = a; l = l3; }
    if (l < 0.16) continue;
    const dx = pos[q] - pos[p], dz = pos[q + 2] - pos[p + 2], quer = Math.abs((pos[r] - pos[p]) * dz - (pos[r + 2] - pos[p + 2]) * dx) / Math.sqrt(l);
    if (quer > 0.08) continue;
    if (ylo - hoehe((pos[p] + pos[q]) / 2, (pos[p + 2] + pos[q + 2]) / 2) > 1.2) continue;
    const s = [pos[p], pos[p + 2], pos[q], pos[q + 2]].map((v) => Math.round(v * 10)), k = s[0] < s[2] || (s[0] === s[2] && s[1] < s[3]) ? s.join() : [s[2], s[3], s[0], s[1]].join();
    if (gesehen.has(k)) continue;
    gesehen.add(k); aus.push(pos[p], pos[p + 2], pos[q], pos[q + 2]);
  }
  return new Float32Array(aus);
}

/** Fensterlicht: In begehbaren Erdgeschossen, in denen nachts etwas brennt (hausHatLicht), fällt das Licht durch Fenster und Türen nach
 *  draußen. stil = vier Bytes je Ecke, das vierte der Stilwert des Hauses; ohne stil leuchten alle. Aus den Innenwänden (Art & 3 = 1) mit Fensterraster (Wandlänge im Fassadenfeld z > 0, Brandwände haben 0)
 *  alle 3 m ein Lichtpunkt 0,9 m vor der Außenseite, 1,5 m über dem Boden; vier von fünf brennen, unterschiedlich hell
 *  (fester Hash des Orts, auf jedem Rechner gleich). Je Punkt x, Höhe, z, Stärke, Richtung nach außen x, z. */
export function fensterFinden(art: ArrayLike<number>, pos: ArrayLike<number>, nor: ArrayLike<number>, fass: ArrayLike<number>, idx: ArrayLike<number>, stil?: ArrayLike<number>): number[] {
  const aus: number[] = [], gesehen = new Set<string>();
  for (let d = 0; d < idx.length; d += 3) {
    const a = idx[d], b = idx[d + 1], c = idx[d + 2];
    if ((Math.round(art[a]) & 3) !== 1 || fass[a * 3 + 2] < 0.5 || Math.abs(nor[a * 3 + 1]) > 0.3) continue;
    if (stil && !hausHatLicht(Math.min(254, stil[a * 4 + 3]))) continue; // innen reicht der Stilwert bis 255 (backen.ts), außen bis 254
    let p = a, q = b, l = 0;
    for (const [i, j] of [[a, b], [a, c], [b, c]]) { const m = (pos[i * 3] - pos[j * 3]) ** 2 + (pos[i * 3 + 2] - pos[j * 3 + 2]) ** 2; if (m > l) { l = m; p = i; q = j; } }
    l = Math.sqrt(l); if (l < 1.2) continue;
    const boden = Math.min(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1]), nl = Math.hypot(nor[a * 3], nor[a * 3 + 2]) || 1, nx = -nor[a * 3] / nl, nz = -nor[a * 3 + 2] / nl, n = Math.max(1, Math.round(l / 3));
    for (let t = 0; t < n; t++) {
      const f = (t + 0.5) / n, x = pos[p * 3] + (pos[q * 3] - pos[p * 3]) * f + nx * 0.9, z = pos[p * 3 + 2] + (pos[q * 3 + 2] - pos[p * 3 + 2]) * f + nz * 0.9;
      const k = `${Math.round(x)}|${Math.round(z)}`; if (gesehen.has(k)) continue; gesehen.add(k);
      const h = Math.abs(Math.sin(Math.round(x * 2) * 12.9898 + Math.round(z * 2) * 78.233) * 43758.5453) % 1;
      if (h < 0.8) aus.push(x, boden + 1.5, z, 0.6 + 0.5 * h, nx, nz);
    }
  }
  return aus;
}

/** Licht aus den Obergeschossen: vor den Außenwänden der Häuser, in denen etwas brennt, alle 4 m ein schwacher Punkt (die Fenster selbst
 *  wählt der Fassaden-Shader). `schon` = Punkte aus fensterFinden; wo einer im Umkreis von 2,5 m liegt, kommt keiner dazu. */
export function obenFinden(art: ArrayLike<number>, pos: ArrayLike<number>, nor: ArrayLike<number>, fass: ArrayLike<number>, stil: ArrayLike<number>, idx: ArrayLike<number>, schon: number[]): number[] {
  const aus: number[] = [];
  for (let d = 0; d < idx.length; d += 3) {
    const a = idx[d], b = idx[d + 1], c = idx[d + 2];
    if (art[a] > 15.5 || !hausHatLicht(stil[a * 4 + 3]) || Math.abs(nor[a * 3 + 1]) > 0.1 || fass[a * 3 + 2] % 5000 < 2.2) continue; // Wahrzeichen; Erkerwangen
    if (Math.min(fass[a * 3 + 1], fass[b * 3 + 1], fass[c * 3 + 1]) > 0.6) continue; // Wandstück beginnt nicht am Boden
    let p = a, q = b, l = 0;
    for (const [i, j] of [[a, b], [a, c], [b, c]]) { const m = (pos[i * 3] - pos[j * 3]) ** 2 + (pos[i * 3 + 2] - pos[j * 3 + 2]) ** 2; if (m > l) { l = m; p = i; q = j; } }
    l = Math.sqrt(l); if (l < 2.2) continue;
    const boden = Math.min(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1]), nl = Math.hypot(nor[a * 3], nor[a * 3 + 2]) || 1, nx = nor[a * 3] / nl, nz = nor[a * 3 + 2] / nl, n = Math.max(1, Math.round(l / 4));
    for (let t = 0; t < n; t++) {
      const f = (t + 0.5) / n, x = pos[p * 3] + (pos[q * 3] - pos[p * 3]) * f + nx * 0.9, z = pos[p * 3 + 2] + (pos[q * 3 + 2] - pos[p * 3 + 2]) * f + nz * 0.9;
      let nah = false;
      for (const w of [schon, aus]) for (let i = 0; i < w.length && !nah; i += FENSTER_FELDER) nah = (w[i] - x) ** 2 + (w[i + 2] - z) ** 2 < 6.25;
      if (!nah) aus.push(x, boden + 1.5, z, 0.45, nx, nz);
    }
  }
  return aus;
}

const ecke = new THREE.Vector2();
/** Wände einer Kachel ins Raster um ecke (Kacheln ganz außerhalb werden übersprungen – vorher lief jede Wand jeder geladenen Kachel durch) */
function wandRaster(k: KachelLicht) {
  const w = k.waende, [kx0, kz0, kx1, kz1] = k.kasten;
  if (kx1 - ecke.x < 0 || kz1 - ecke.y < 0 || kx0 - ecke.x > 2 * RAND || kz0 - ecke.y > 2 * RAND) return;
  for (let i = 0; i < w.length; i += 4) {
    const x1 = w[i] - ecke.x, z1 = w[i + 1] - ecke.y, x2 = w[i + 2] - ecke.x, z2 = w[i + 3] - ecke.y;
    if (Math.max(x1, x2) < 0 || Math.max(z1, z2) < 0 || Math.min(x1, x2) > 2 * RAND || Math.min(z1, z2) > 2 * RAND) continue;
    const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (ZELLE * 0.5)) + 1;
    for (let t = 0; t <= n; t++) {
      const a = Math.floor((x1 + ((x2 - x1) * t) / n) / ZELLE), b = Math.floor((z1 + ((z2 - z1) * t) / n) / ZELLE);
      if (a >= 0 && b >= 0 && a < ZELLEN && b < ZELLEN) wand[b * ZELLEN + a] = 1;
    }
  }
}
const istWand = (x: number, z: number) => { const a = Math.floor((x - ecke.x) / ZELLE), b = Math.floor((z - ecke.y) / ZELLE); return a >= 0 && b >= 0 && a < ZELLEN && b < ZELLEN && wand[b * ZELLEN + a] === 1; };
/** je Strahl die Entfernung der ersten Wand (Lampe direkt an einer Wand: erst hinter ihr anfangen) */
function strahlen(lx: number, lz: number, weit: number) {
  for (let s = 0; s < STRAHLEN; s++) {
    const w = (s / STRAHLEN) * Math.PI * 2, dx = Math.cos(w), dz = Math.sin(w);
    let r = SCHRITT;
    while (r < 1 && istWand(lx + dx * r, lz + dz * r)) r += SCHRITT;
    for (; r < weit; r += SCHRITT) if (istWand(lx + dx * r, lz + dz * r)) break;
    treffer[s] = r;
  }
}
/** 1 vor der ersten Wand und auf ihr, 0 ab 1,9 m dahinter (ein Kartenpunkt ist 1 m groß, die Fassade liest zwischen zwei Punkten) */
function sicht(dx: number, dz: number) {
  const r = Math.hypot(dx, dz), f = ((Math.atan2(dz, dx) / (Math.PI * 2) + 1) % 1) * STRAHLEN, s = Math.floor(f) % STRAHLEN, t = f - Math.floor(f);
  const hit = treffer[s] * (1 - t) + treffer[(s + 1) % STRAHLEN] * t;
  return Math.min(1, Math.max(0, (hit + 1.9 - r) / 1.0));
}

// 23.12. (Karte 18d5c3a1, `sprunglicht.cjs`): nach einem weiten Ortswechsel (Landung, Autofahrt, Einstieg) kam das Licht zu spät – am PC nach
// 0,6 s, mit vierfach gedrosselter CPU erst nach 11–13 s. Gründe: die neue Karte erschien erst, wenn alle ~1.300 Lichter eingetragen waren,
// je Bild nur 1,5 ms, das Wandraster lief am Stück (6–35 ms), und nachgeladene Kacheln stießen danach eine zweite volle Rechnung an.
// Jetzt: steht der Spieler außerhalb der gezeigten Karte (Sprung), wird sofort auf die neue Mitte umgestellt (das Alte verschoben übernommen),
// die nächsten Lichter zuerst gerechnet, je Bild bis 5 ms, und alle 0,1 s der Zwischenstand gezeigt. Kacheln, die während eines Sprungs
// ankommen, werden nur nachgetragen (ihre Wände ins Raster, ihre Lichter in die Reihe); die saubere Gesamtrechnung folgt danach im Hintergrund
// mit 1,5 ms je Bild, die Karte bleibt bis dahin stehen. Beim Gehen bleibt alles wie vorher.
const ZEIT_SPRUNG = 5, ZEIGEN_ALLE = 100, WEIT_WEG = SEITE * 0.3, RUHE = 1500;
let letzterStand = -1, letzterLicht = -1, gesehenStand = -1, gesehenLicht = -1, aenderung = 0, offen: number[][] | null = null, sprung = false, ausSprung = false, gezeigt = 0;
const neueMitte = new THREE.Vector2(), schmutz = [0, 0, 0, 0];
/** was in der Rechnung steckt: Kacheln (Wände im Raster) und Lichter nach Lage – beim Verfeinern meldet stadt.ts eine Kachel neu,
 *  ihre Lampen dürfen dann nicht doppelt leuchten */
const drinKachel = new Map<string, KachelLicht>(), drinLicht = new Set<number>();
const lichtSchluessel = (x: number, z: number, fenster: number) => ((Math.round(x * 4) + 40000) * 80000 + Math.round(z * 4) + 40000) * 2 + (fenster ? 1 : 0);
/** für Proben: rechnet die Karte gerade neu? */
export const laternenOffen = () => offen !== null;
/** Messwerte für Proben: ms für das Wandraster, ms je Bild beim Eintragen, Bilder bis die Karte fertig war, Lichter, Fenster, ms fürs Zeigen
 *  (Umwandeln in Halbfloats), Sprünge, nachgetragene Kacheln */
export const LICHT_ZEIT = { raster: 0, eintragen: 0, bilder: 0, lichter: 0, fenster: 0, zeigen: 0, spruenge: 0, nachgetragen: 0 };

/** Lichter einer Kachel in die Reihe (x, Höhe, z, Fensterstärke, nx, nz; Fensterstärke 0 = Laterne) */
function fensterRein(f: ArrayLike<number>, weit: number, nach = false) {
  for (let q = 0; q < f.length; q += FENSTER_FELDER) if (Math.abs(f[q] - neueMitte.x) < weit && Math.abs(f[q + 2] - neueMitte.y) < weit) {
    const s = lichtSchluessel(f[q], f[q + 2], 1); if (nach && drinLicht.has(s)) continue; drinLicht.add(s);
    offen!.push([f[q], f[q + 1], f[q + 2], f[q + 3], f[q + 4], f[q + 5]]); LICHT_ZEIT.fenster++;
  }
}
function lampenRein(l: number[], weit: number, hoehe: (x: number, z: number) => number, nach = false) {
  for (let q = 0; q < l.length; q += 3) if (Math.abs(l[q] - neueMitte.x) < weit && Math.abs(l[q + 2] - neueMitte.y) < weit) {
    const s = lichtSchluessel(l[q], l[q + 2], 0); if (nach && drinLicht.has(s)) continue; drinLicht.add(s);
    const h = l[q + 1] - hoehe(l[q], l[q + 2]);
    if (h >= 2.2 && h <= 9) { offen!.push([l[q], l[q + 1], l[q + 2], 0, 0, 0]); LICHT_ZEIT.lichter++; } // sonst Grablichter, Autoscheiben, Turmlaternen
  }
}
/** nächste Lichter (zum Spieler) ans Ende – sie werden zuerst genommen */
function ordnen(x: number, z: number) { offen!.sort((a, b) => (b[0] - x) ** 2 + (b[2] - z) ** 2 - (a[0] - x) ** 2 - (a[2] - z) ** 2); }

// Halbfloat ohne Funktionsaufruf je Wert (DataUtils.toHalfFloat kostete für die ganze Karte ~1,5 ms): alle Werte sind ≥ 0, sehr kleine
// werden 0, abgeschnitten statt gerundet (Fehler < 0,1 %)
const hellB = new Uint32Array(hell.buffer), hochB = new Uint32Array(hoch.buffer), fhellB = new Uint32Array(fhell.buffer), fhochB = new Uint32Array(fhoch.buffer);
const halb = (u: number) => (u < 0x38800000 ? 0 : u >= 0x477fe000 ? 0x7bff : (u - 0x38000000) >>> 13);
/** geänderten Ausschnitt der Rechnung in die Textur */
function zeigen() {
  const t0 = performance.now(), [a0, a1, b0, b1] = schmutz;
  for (let b = b0; b <= b1; b++) for (let i = b * PUNKTE + a0, e = b * PUNKTE + a1; i <= e; i++) {
    daten[i * 4] = halb(hellB[i]); daten[i * 4 + 1] = halb(hochB[i]); daten[i * 4 + 2] = halb(fhellB[i]); daten[i * 4 + 3] = halb(fhochB[i]);
  }
  schmutz[0] = schmutz[2] = PUNKTE; schmutz[1] = schmutz[3] = -1;
  LATERNEN.karte.value!.needsUpdate = true; gezeigt = performance.now();
  LICHT_ZEIT.zeigen = Math.max(LICHT_ZEIT.zeigen * 0.9, performance.now() - t0);
}
/** gezeigte Karte auf die neue Mitte schieben (was beide abdecken, bleibt hell, der Rest wird dunkel) */
const schieben = new Uint16Array(daten.length);
function verschieben(von: THREE.Vector2, nach: THREE.Vector2) {
  const je = SEITE / PUNKTE, da = Math.round((nach.x - von.x) / je), db = Math.round((nach.y - von.y) / je);
  schieben.fill(0);
  if (Math.abs(da) < PUNKTE && Math.abs(db) < PUNKTE) for (let b = Math.max(0, -db); b < Math.min(PUNKTE, PUNKTE - db); b++) {
    const a0 = Math.max(0, -da), a1 = Math.min(PUNKTE, PUNKTE - da);
    schieben.set(daten.subarray(((b + db) * PUNKTE + a0 + da) * 4, ((b + db) * PUNKTE + a1 + da) * 4), (b * PUNKTE + a0) * 4);
  }
  daten.set(schieben); LATERNEN.karte.value!.needsUpdate = true;
}

/** Kacheln und Lampen, die in der laufenden bzw. gezeigten Rechnung noch fehlen, nachtragen: Wände ins Raster, Lichter in die Reihe.
 *  true, wenn etwas dazukam. Entladene Kacheln bleiben bis zur Gesamtrechnung drin (sie liegen weit draußen). */
function nachtragen(x: number, z: number, lampen: () => number[][], hoehe: (x: number, z: number) => number) {
  const weit = SEITE / 2 + REICHT, vorher = offen!.length;
  for (const [name, k] of KACHEL_LICHT) if (drinKachel.get(name) !== k) { drinKachel.set(name, k); fensterRein(k.fenster, weit, true); wandRaster(k); LICHT_ZEIT.nachgetragen++; }
  for (const l of lampen()) lampenRein(l, weit, hoehe, true);
  ordnen(x, z);
  return offen!.length > vorher;
}

/** wurde eine Kachel entladen, die in der Karte liegt? Dann hilft nur die Gesamtrechnung (sonst blieben ihre Lichter und Wände stehen) */
function wegImBild() {
  for (const [name, k] of drinKachel) if (!KACHEL_LICHT.has(name)) {
    const [x0, z0, x1, z1] = k.kasten;
    if (x1 > ecke.x && z1 > ecke.y && x0 < ecke.x + 2 * RAND && z0 < ecke.y + 2 * RAND) return true;
  }
  return false;
}

/** Karte neu rechnen, wenn der Spieler weit genug weg ist oder Kacheln dazugekommen sind – auf mehrere Bilder verteilt
 *  (je Bild bis 1,5 ms Rechenzeit, nach einem Sprung bis 5 ms) */
export function laternenKarte(x: number, z: number, lampen: () => number[][], stand: number, hoehe: (x: number, z: number) => number) {
  const m = LATERNEN.mitte.value, je = SEITE / PUNKTE, weit = SEITE / 2 + REICHT, jetzt = performance.now();
  // weiter Sprung während einer Rechnung: die alte Rechnung hilft am neuen Ort nicht mehr
  if (offen && Math.max(Math.abs(x - neueMitte.x), Math.abs(z - neueMitte.y)) > WEIT_WEG) { offen = null; ausSprung = false; }
  const neu = stand !== gesehenStand || lichtStand !== gesehenLicht;
  if (neu) { gesehenStand = stand; gesehenLicht = lichtStand; aenderung = jetzt; }
  if (offen) {
    if (sprung && neu && !wegImBild()) nachtragen(x, z, lampen, hoehe); // Kacheln kommen während der Sprungrechnung an
  } else {
    if (LATERNEN.kraft.value < 0.01) return;
    const nah = Math.abs(x - m.x) < NEU_AB && Math.abs(z - m.y) < NEU_AB;
    // gezeigte Karte stammt aus einem Sprung (Rechnung = Karte): später ankommende Kacheln gleich dazurechnen statt alles neu
    if (neu && ausSprung && nah && !wegImBild()) {
      offen = []; LICHT_ZEIT.bilder = 0; sprung = true; schmutz[0] = schmutz[2] = PUNKTE; schmutz[1] = schmutz[3] = -1;
      if (!nachtragen(x, z, lampen, hoehe)) offen = null;
    }
    if (!offen) {
      // Gesamtrechnung (saubere Schatten an den Kachelgrenzen): beim Gehen wie bisher, nach einem Sprung erst, wenn 1,5 s keine Kachel mehr kam
      if (nah && ((stand === letzterStand && lichtStand === letzterLicht) || (ausSprung && jetzt - aenderung < RUHE && !wegImBild()))) return;
      letzterStand = stand; letzterLicht = lichtStand; neueMitte.set(Math.round(x / je) * je, Math.round(z / je) * je); hell.fill(0); hoch.fill(0); fhell.fill(0); fhoch.fill(0);
      sprung = ausSprung = Math.max(Math.abs(x - m.x), Math.abs(z - m.y)) > WEIT_WEG;
      offen = []; LICHT_ZEIT.bilder = 0; LICHT_ZEIT.lichter = LICHT_ZEIT.fenster = LICHT_ZEIT.nachgetragen = 0; drinKachel.clear(); drinLicht.clear();
      for (const [name, k] of KACHEL_LICHT) { fensterRein(k.fenster, weit); drinKachel.set(name, k); }
      for (const l of lampen()) lampenRein(l, weit, hoehe);
      ordnen(x, z);
      wand.fill(0); ecke.set(neueMitte.x - RAND, neueMitte.y - RAND);
      for (const k of KACHEL_LICHT.values()) wandRaster(k);
      schmutz[0] = schmutz[2] = PUNKTE; schmutz[1] = schmutz[3] = -1;
      LICHT_ZEIT.raster = performance.now() - jetzt;
      if (!sprung) return;
      LICHT_ZEIT.spruenge++;
      if (m.x < 1e8) verschieben(m, neueMitte); else { daten.fill(0); LATERNEN.karte.value!.needsUpdate = true; }
      m.copy(neueMitte); gezeigt = 0; // nach dem ersten Bild schon zeigen, was nah ist
    }
  }
  const t0 = performance.now(), frist = sprung ? ZEIT_SPRUNG : ZEIT_JE_BILD;
  LICHT_ZEIT.bilder++;
  while (offen.length && performance.now() - t0 < frist) {
    const [lx, ly, lz, fenster, nx, nz] = offen.pop()!, px = (lx - neueMitte.x) / je + PUNKTE / 2 - 0.5, pz = (lz - neueMitte.y) / je + PUNKTE / 2 - 0.5;
    const weit = fenster ? FENSTER_REICHT : REICHT, R = weit / je, h = ly - hoehe(lx, lz);
    if (!fenster) strahlen(lx, lz, weit);
    const b0 = Math.max(0, Math.ceil(pz - R)), b1 = Math.min(PUNKTE - 1, Math.floor(pz + R)), a0 = Math.max(0, Math.ceil(px - R)), a1 = Math.min(PUNKTE - 1, Math.floor(px + R));
    if (a0 > a1 || b0 > b1) continue;
    schmutz[0] = Math.min(schmutz[0], a0); schmutz[1] = Math.max(schmutz[1], a1); schmutz[2] = Math.min(schmutz[2], b0); schmutz[3] = Math.max(schmutz[3], b1);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const dx = (a - px) * je, dz = (b - pz) * je, r2 = dx * dx + dz * dz; if (r2 >= weit * weit) continue;
      // Fenster: nur vor der eigenen Wand; der Punkt liegt 0,9 m davor, die Wand selbst bekommt nur einen Rest ab. Rückweg 23.12.: vorher 70 %,
      // die Punkte liegen alle 3 m, zusammen strahlten sie ihre eigene Fassade so hell an wie die Laterne (Weender nachts 63 statt 49)
      // Laterne: bis zur ersten Wand
      const sv = fenster ? Math.min(1, Math.max(0, (dx * nx + dz * nz + 1.0) / 1.6)) : sicht(dx, dz); if (sv <= 0) continue;
      const rand = 1 - r2 / (weit * weit), k = r2 + h * h, i = b * PUNKTE + a;
      // Laterne: von oben, fällt mit dem Winkel ab; Fenster: schwach, breiter Schein über den Gehweg
      const e = (fenster ? (fenster * FENSTER_KRAFT) / (1 + r2 / 4) : (h * h * h) / (k * Math.sqrt(k))) * rand * rand * sv;
      if (fenster) { fhell[i] += e; fhoch[i] += e * ly; } else { hell[i] += e; hoch[i] += e * ly; }
    }
  }
  LICHT_ZEIT.eintragen = Math.max(LICHT_ZEIT.eintragen * 0.9, performance.now() - t0);
  if (offen.length) { if (sprung && performance.now() - gezeigt > ZEIGEN_ALLE) zeigen(); return; }
  offen = null;
  if (!sprung) { daten.fill(0); m.copy(neueMitte); } // außerhalb des geänderten Ausschnitts ist die neue Karte 0
  zeigen();
}
