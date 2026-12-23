// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/aushang.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Aushänge und Wandschriften der Überlebenden (Tom 23.12.: „coole Teile schöner und mehr nach Göttingen und Zombies“):
// Vermisstenzettel mit Schattenriss, Bekanntmachungen der Stadt, Evakuierungspläne, Uni-Aushänge, Zettel an Haustüren und
// gesprühte Hinweise – an Hauswänden der Innenstadt (Weender Straße, Markt, Kurze Straße, Papendiek, Groner Straße) und an
// Uni-Gebäuden. Alles prozedural (Canvas), Texte und Vornamen erfunden, keine Wappen oder Logos.
//
// Platz: aus den Wanddreiecken der Kachel (dieselben Puffer, die stadt.ts zeichnet). Fenster, Türen, Klappläden und Faschen malt
// der Fassaden-Shader (stadt.ts, fassadenMaterial) – deren Erdgeschoss-Raster wird hier nachgerechnet und gesperrt. Gebautes
// (Türlöcher, Markisen, Knaggen, Erker, Laternen, Schildscheiben) prüft die Lage selbst: das Rechteck muss ganz auf Dreiecken der
// eigenen Wand liegen, und davor darf bis 0,4 m nichts anderes stehen. Schilder und Fahnen (welt/*.json) halten Abstand.
// Nachweis über alle Zettel: werkzeug/proben/aushang.cjs (zeichnet die Wand unter jedem Zettel und prüft Rauheit/Tiefe).
// Verteilung: fest, aus der Lage gehasht – gleiche Stadt, gleiche Zettel.
//
// Graffiti an Ladenfronten und gemalten Haustüren (23.12.): eigener Durchgang nach den Zetteln (graffitiPlaetze), darf über gemaltem
// Schaufensterglas liegen; die Zettel bleiben davon unberührt.
//
// Zeichnen: wie fahnen.ts je Kachel ein Mesh mit eigenem Textatlas (ein Zeichenaufruf je Kachel mit Zetteln, kein Schatten).
import * as THREE from 'three';
import { KACHEL, RASTER, kachelName } from '../../../raid-kern/src/welt.ts';
import { WANDLOCH } from './stadt.ts';
import { imLaternenlicht } from './laternen.ts';

// ---------------------------------------------------------------------------------------------------------------------------
// Daten und Typen
// ---------------------------------------------------------------------------------------------------------------------------

/** Wanddreiecke einer Kachel (Felder wpos/wnor/wfass/wstil/wart/widx aus der .grk, three-Koordinaten) */
export interface WandDaten { pos: ArrayLike<number>; nor: ArrayLike<number>; fass: ArrayLike<number>; stil: ArrayLike<number>; art: ArrayLike<number>; idx: ArrayLike<number> }
export interface SchildDaten { x: number; y: number; z: number; ux: number; uy: number; b: number; h?: number; f?: number }
export interface FahneDaten { x: number; y: number; nx: number; ny: number; zu: number; zo: number; b: number }
/** Umgebung in Datenkoordinaten (x Ost, y Nord) */
export interface Umfeld {
  strasse(x: number, y: number): string;
  imHaus(x: number, y: number): boolean;
  /** Geländehöhe draußen */
  gelaende(x: number, y: number): number;
  schilder: SchildDaten[];
  fahnen: FahneDaten[];
}
export type Sorte = 'vermisst' | 'stadt' | 'evakuierung' | 'uni' | 'tuer' | 'spray' | 'graffiti';
export interface Zettel {
  sorte: Sorte;
  /** Mitte auf der Wand (three-Koordinaten) */
  x: number; y: number; z: number;
  /** von außen gesehen nach rechts (three xz) und Wandnormale nach außen */
  rx: number; rz: number; nx: number; nz: number;
  /** Größe (m) und Drehung in der Wandebene (rad, gegen den Uhrzeigersinn) */
  b: number; h: number; kipp: number;
  /** Prüfrechteck (Hülle des gedrehten Zettels), m */
  pb: number; ph: number;
  /** Lage über anderen Zetteln (0 unten) */
  schicht: number;
  samen: number;
  strasse: string;
  wandArt: number;
  /** Wandkennung für die Probe: art/stil/fz */
  wandStil: string;
  /** Pfeilrichtung auf gesprühten Hinweisen – nur „runter“ (Keller), nie seitlich: kein falscher Ausgang */
  pfeil: '' | 'runter';
  /** Kopfzeile und Text (für Atlas, Test und Probe) */
  titel: string;
  zeilen: string[];
}

/** Straßen, an deren Häusern Zettel hängen (Tom 23.12.), und Uni-Gebäude */
export const ZIEL_STRASSEN = ['Weender Straße', 'Markt', 'Kurze Straße', 'Papendiek', 'Groner Straße'];
/** weitere Ladenstraßen: dort nur Graffiti, keine Zettel */
export const GRAFFITI_STRASSEN = ['Goethe-Allee', 'Barfüßerstraße', 'Theaterstraße', 'Prinzenstraße', 'Jüdenstraße', 'Rote Straße', 'Johannisstraße', 'Nikolaistraße', 'Burgstraße', 'Lange-Geismar-Straße', 'Kurze-Geismar-Straße'];
/** Wahrzeichen-Stile der Uni-Bauten (werkzeug/wahrzeichen.ts STIL): Auditorium, Hörsaalgebäude (Efeubeton, Sichtbeton),
 *  Paulinerkirche (Kirchkalk – nur am Papendiek, sonst sind es Stadtkirchen) */
const UNI_STIL: Record<number, string[] | null> = { 83: null, 85: null, 84: ['Platz der Göttinger Sieben'], 80: ['Papendiek'] };
/** Wand-Arten, die in Frage kommen (normale Häuser und Uni-Stile), als Nachschlagetabelle */
const ART_OK = new Uint8Array(256).map((_, a) => (a <= 15 || a in UNI_STIL ? 1 : 0));
/** grob die Innenstadt samt Campus (Datenkoordinaten); außerhalb wird nichts gesucht */
const ZONE = { x0: -470, x1: 420, y0: 170, y1: 1520 };
/** freie Wand neben Fenstern/Türen (Sicherheitsabstand zum nachgerechneten Shader-Raster, m) */
const RAND = 0.08;
/** Zettelband im Erdgeschoss (v über Hausboden) */
const BAND_U = 0.62, BAND_O = 2.35;
/** Gebautes vor der Wand: bis zu dieser Tiefe (m) darf nichts stehen */
const TIEFE = 0.4;

// ---------------------------------------------------------------------------------------------------------------------------
// Erdgeschoss-Raster des Fassaden-Shaders (stadt.ts) nachgerechnet
// ---------------------------------------------------------------------------------------------------------------------------

const f32 = Math.fround;
const fract = (x: number) => x - Math.floor(x);
/** fract(s * k) wie im Shader (float32) */
const fr = (s: number, k: number) => fract(f32(f32(s) * f32(k)));

export interface Abschnitt {
  /** u-Bereich des Hausabschnitts (zerlegte lange Wände) */
  u0: number; u1: number;
  /** freies Band (v) */
  vu: number; vo: number;
  /** gesperrte u-Bereiche (Fenster samt Rahmen, Faschen, Läden; Tür mit Gewände; Fuge/Fallrohr) */
  sperren: [number, number][];
  /** gemalte Türen: Mitte (u) und halbe Blattbreite */
  tueren: { u: number; tb: number }[];
}
export interface Raster { abschnitte: Abschnitt[]; unsicher: boolean; fenster: boolean }

/** Erdgeschoss einer normalen Hauswand (art ≤ 15) so, wie fassadenMaterial sie malt.
 *  fz = fass.z (Länge + 5000·Giebel + 10000·Traufe), stil = r, g, b, w (0–255). unsicher: eine Würfelgrenze liegt so knapp, dass
 *  float32 im Shader anders entscheiden könnte – dann lieber keine Zettel an diese Wand. */
export function erdgeschoss(fz: number, stil: ArrayLike<number>, art: number): Raster {
  const L0 = fz % 5000, traufH = Math.floor(fz / 10000);
  const fw = (art & 1) > 0, laden = (art & 2) > 0, neben = (art & 4) > 0;
  const R = stil[0], G = stil[1], B = stil[2], W = stil[3];
  let unsicher = false;
  /** x < t mit Warnung bei knappen Fällen */
  const kl = (x: number, t: number) => { if (Math.abs(x - t) < 3e-3) unsicher = true; return x < t; };
  const epo = (R % 2) + 2 * (G % 2);
  const sVoll = W <= 254, ziegel = B < 6;
  const foto = !fw && !neben && sVoll && !ziegel && epo === 1, fotoArt = foto ? B % 4 : -1;
  const zerlegt = !fw && !neben && L0 > 14 && traufH <= 13.5 && sVoll && !ziegel && epo === 0;
  const fwFoto = fw && !neben && R <= 5, fwGiebel = fwFoto && R >= 4;
  const block = (traufH > 13.5 || epo > 1.5) && !foto && !fw && !neben && !ziegel && sVoll;
  const modern = block && epo > 2.5;
  const rasterF = W === 255 && !fw && !neben;
  const amt = rasterF && epo === 1;
  if (neben) {
    // Nebengebäude/Brandwand: keine Fenster. Niedrige Betonbauten mit Lüftungsgitter oben mittig (schmale Wände)
    let vo = BAND_O;
    if (traufH > 0.5 && traufH < 3.1 && L0 < 4.5) vo = Math.min(vo, traufH - 1.0 - RAND);
    return { abschnitte: [{ u0: 0, u1: L0, vu: BAND_U, vo, sperren: [], tueren: [] }], unsicher, fenster: false };
  }
  if (L0 <= 2.2 || fwGiebel) return { abschnitte: [{ u0: 0, u1: L0, vu: BAND_U, vo: BAND_O, sperren: [], tueren: [] }], unsicher, fenster: false };
  const segN = zerlegt ? Math.floor(L0 / 9 + 0.5) : 1, segL = L0 / segN;
  const abschnitte: Abschnitt[] = [];
  for (let si = 0; si < segN; si++) {
    let s = f32(W / 255);
    if (si > 0) {
      const roh = fract(f32(s + f32(si * 0.6180339))) * 255 + 0.5;
      if (Math.abs(fract(roh) - 0.5) > 0.497) unsicher = true;
      s = f32(Math.min(254, Math.floor(roh)) / 255);
    }
    const uA = si * segL, L = segL;
    let geschoss = 3.0 + s * 0.5;
    if (rasterF) geschoss = 3.4;
    if (amt && traufH > 2.5) geschoss = traufH / Math.max(1, Math.floor(traufH / 3.6 + 0.35));
    if (block && traufH > 2.5) geschoss = traufH / Math.max(1, Math.floor(traufH / 2.85 + 0.35));
    const abstand = 2.5 + fr(s, 7.3) * 1.2, fb = 1.05 + fr(s, 3.1) * 0.35, fh = 1.45 + fr(s, 5.7) * 0.25;
    const q = (L - 1.4) / abstand;
    if (q > 0.99 && Math.abs(q - Math.round(q)) < 2e-3) unsicher = true;
    const zahl = Math.max(1, Math.floor(q)), off = (L - zahl * abstand) * 0.5;
    const ft = foto ? (fotoArt > 1.5 ? 0.6 : fr(s, 13.7) * 0.55) : fr(s, 13.7);
    const ftA = !kl(ft, 0.35) && kl(ft, 0.55), ftB = !kl(ft, 0.55) && kl(ft, 0.8);
    const bodentief = modern && kl(fr(s, 61.3), 0.4);
    // Erdgeschoss (unten)
    let b = fb;
    if (!fw && ftA) b *= 1.18;
    if (!fw && ftB) b *= 0.92;
    if (block && !laden) b = 1.45 + fr(s, 3.1) * 0.5;
    if (modern && !laden) b = Math.min(abstand - 0.5, abstand * (0.6 + 0.22 * fr(s, 3.1)));
    if (amt) b = abstand - 0.55;
    if (laden) b = abstand * 0.84;
    let hw = b * 0.5 + 0.09; // Rahmen
    if (!fw && !rasterF && !block && !laden && kl(fr(s, 97.3), 0.25)) hw = Math.max(hw, b * 0.5 + 0.19); // Barockbogen
    if (!laden) hw = Math.max(hw, b * 0.5 + 0.14); // Fensterbank
    const lz = fr(s, 53.3), holzL = laden && !rasterF && !block && !kl(lz, 0.3) && kl(lz, 0.55);
    if (holzL) hw = Math.max(hw, b * 0.5 + 0.22); // Pilasterkante der Holzfront
    const fasche = !fw && !ziegel && !block && !amt && !laden && kl(fr(s, 29.3), 0.65);
    const laedenTyp = foto ? fotoArt === 1 : kl(fr(s, 43.1), 0.33);
    const laeden = !fw && !ziegel && !rasterF && !block && !laden && laedenTyp && abstand > b * 1.5 + 0.35;
    if (!fw && !ziegel && !rasterF && !block && !laden && laedenTyp && Math.abs(abstand - (b * 1.5 + 0.35)) < 3e-3) unsicher = true;
    const tuerDa = !laden && !kl(s, 0.25);
    const tb = kl(fr(s, 47.3), 0.5) ? 0.6 : 0.75;
    const sperren: [number, number][] = [], tueren: { u: number; tb: number }[] = [];
    for (let c = 0; c < zahl; c++) {
      const mitte = uA + off + (c + 0.5) * abstand;
      let w = hw;
      const tuer = tuerDa && c === Math.floor(zahl * 0.5);
      if (tuer) { w = tb + 0.2; tueren.push({ u: mitte, tb }); }
      else {
        if (fasche) w = Math.max(w, b * 0.5 + 0.24);
        if (laeden) w = Math.max(w, b + 0.1);
      }
      sperren.push([mitte - w - RAND, mitte + w + RAND]);
    }
    if (zerlegt && si > 0) sperren.push([uA - RAND, uA + 0.19 + RAND]); // Fuge und Fallrohr
    if (zerlegt && si < segN - 1) sperren.push([uA + L - RAND, uA + L + RAND]);
    // Obergeschoss reicht ins Band: Bettlaken hängen bis 1,76 m unter die Sohle, Brüstungsfelder/-bänder bis knapp 1 m
    let sohleO = 0.95;
    if (fw && !fwFoto) sohleO = geschoss * 0.328 + 0.09;
    if (fwFoto) sohleO = 1.0;
    if (block) sohleO = 0.9;
    if (modern) sohleO = bodentief ? 0.08 : 0.6;
    if (amt) sohleO = 0.95;
    let vo = Math.min(BAND_O, geschoss + sohleO - 1.0 - RAND);
    if (kl(fr(s, 61.7), 0.4)) vo = Math.min(vo, geschoss + sohleO - 1.82 - RAND);
    abschnitte.push({ u0: uA, u1: uA + L, vu: BAND_U, vo, sperren, tueren });
  }
  return { abschnitte, unsicher, fenster: true };
}

// ---------------------------------------------------------------------------------------------------------------------------
// Wandstücke: Dreiecke derselben Wand (Ebene, Stil, Code) mit (u, v) → Weltlage
// ---------------------------------------------------------------------------------------------------------------------------

interface Wand {
  art: number; stil: number[]; fz: number;
  /** Normale nach außen (three xz), Ebenenabstand */
  nx: number; nz: number; d: number;
  /** Welt = P0 + (u - u0)·EU + (v - v0)·EV */
  p0: [number, number, number]; u0: number; v0: number; eu: [number, number, number]; ev: [number, number, number];
  /** Dreiecke in (u, v), je 6 Zahlen */
  uv: number[];
  umin: number; umax: number;
}

/** Dreiecke nach Gitterzelle (three xz) für die Prüfung „nichts davor“ – kompakt in Typed Arrays (vorher Map mit Listen: GC-Spitzen) */
class Gitter {
  private start: Int32Array; private liste: Int32Array;
  constructor(private Z: number, private i0: number, private j0: number, private n: number, private m: number, tris: number[], boxen: number[]) {
    const zahl = new Int32Array(n * m + 1);
    const zellen = (k: number, f: (c: number) => void) => {
      const a = Math.max(0, Math.floor(boxen[k * 4] / Z) - i0), b = Math.min(n - 1, Math.floor(boxen[k * 4 + 2] / Z) - i0);
      const c = Math.max(0, Math.floor(boxen[k * 4 + 1] / Z) - j0), d = Math.min(m - 1, Math.floor(boxen[k * 4 + 3] / Z) - j0);
      for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) f(i * m + j);
    };
    for (let k = 0; k < tris.length; k++) zellen(k, (c) => { zahl[c + 1]++; });
    for (let c = 0; c < n * m; c++) zahl[c + 1] += zahl[c];
    this.start = zahl.slice();
    this.liste = new Int32Array(zahl[n * m]);
    const pos = zahl.slice();
    for (let k = 0; k < tris.length; k++) zellen(k, (c) => { this.liste[pos[c]++] = tris[k]; });
  }
  bei(x0: number, z0: number, x1: number, z1: number, aus: Set<number>) {
    aus.clear();
    const a = Math.max(0, Math.floor(x0 / this.Z) - this.i0), b = Math.min(this.n - 1, Math.floor(x1 / this.Z) - this.i0);
    const c = Math.max(0, Math.floor(z0 / this.Z) - this.j0), d = Math.min(this.m - 1, Math.floor(z1 / this.Z) - this.j0);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const q = i * this.m + j; for (let k = this.start[q]; k < this.start[q + 1]; k++) aus.add(this.liste[k]); }
    return aus;
  }
}

/** Zeitbudget je Rechenschritt im Browser (ms); das Ergebnis hängt nicht davon ab, nur die Aufteilung */
export const SCHRITT_MS = { budget: 3 };

function* wandStuecke(w: WandDaten): Generator<void, Wand[], void> {
  const { pos, nor, fass, stil, art, idx } = w;
  const map = new Map<string, Wand>();
  let ts = performance.now();
  for (let t = 0; t < idx.length; t += 3) {
    if ((t % 3072) === 0 && performance.now() - ts > SCHRITT_MS.budget) { yield; ts = performance.now(); }
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ar = art[a];
    if (!ART_OK[ar]) continue;
    const nyA = nor[a * 3 + 1];
    if (nyA > 0.15 || nyA < -0.15) continue;
    const cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
    if (cx < ZONE.x0 || cx > ZONE.x1 || -cz < ZONE.y0 || -cz > ZONE.y1) continue;
    const nl = Math.sqrt(nor[a * 3] * nor[a * 3] + nor[a * 3 + 2] * nor[a * 3 + 2]) || 1, nx = nor[a * 3] / nl, nz = nor[a * 3 + 2] / nl;
    const d = nx * pos[a * 3] + nz * pos[a * 3 + 2];
    const boden = pos[a * 3 + 1] - fass[a * 3 + 1];
    const fz = fass[a * 3 + 2];
    const key = `${ar}|${stil[a * 4]},${stil[a * 4 + 1]},${stil[a * 4 + 2]},${stil[a * 4 + 3]}|${fz}|${Math.round(nx * 40)},${Math.round(nz * 40)}|${Math.round(d * 8)}|${Math.round(boden * 4)}`;
    let wand = map.get(key);
    if (!wand) {
      wand = { art: ar, stil: [stil[a * 4], stil[a * 4 + 1], stil[a * 4 + 2], stil[a * 4 + 3]], fz, nx, nz, d, p0: [0, 0, 0], u0: 0, v0: 0, eu: [0, 0, 0], ev: [0, 0, 0], uv: [], umin: Infinity, umax: -Infinity };
      wand.p0[0] = NaN;
      map.set(key, wand);
    }
    if (wand.p0[0] !== wand.p0[0]) {
      // affine Abbildung (u, v) → Welt aus diesem Dreieck
      const du1 = fass[b * 3] - fass[a * 3], dv1 = fass[b * 3 + 1] - fass[a * 3 + 1], du2 = fass[c * 3] - fass[a * 3], dv2 = fass[c * 3 + 1] - fass[a * 3 + 1];
      const det = du1 * dv2 - du2 * dv1;
      if (Math.abs(det) > 1e-4) {
        for (let k = 0; k < 3; k++) {
          const e1 = pos[b * 3 + k] - pos[a * 3 + k], e2 = pos[c * 3 + k] - pos[a * 3 + k];
          wand.eu[k] = (e1 * dv2 - e2 * dv1) / det;
          wand.ev[k] = (du1 * e2 - du2 * e1) / det;
          wand.p0[k] = pos[a * 3 + k];
        }
        wand.u0 = fass[a * 3]; wand.v0 = fass[a * 3 + 1];
      }
    }
    wand.uv.push(fass[a * 3], fass[a * 3 + 1], fass[b * 3], fass[b * 3 + 1], fass[c * 3], fass[c * 3 + 1]);
    const u0 = Math.min(fass[a * 3], fass[b * 3], fass[c * 3]), u1 = Math.max(fass[a * 3], fass[b * 3], fass[c * 3]);
    if (u0 < wand.umin) wand.umin = u0;
    if (u1 > wand.umax) wand.umax = u1;
  }
  // nur Wände mit sauberer Abbildung (u waagerecht, v senkrecht, Maßstab 1)
  return [...map.values()].filter((w) => w.p0[0] === w.p0[0] && Math.abs(Math.hypot(...w.eu) - 1) < 0.02 && Math.abs(w.eu[1]) < 0.02 && Math.abs(w.ev[1] - 1) < 0.02 && Math.hypot(w.ev[0], w.ev[2]) < 0.02);
}

const wlage = (w: Wand, u: number, v: number): [number, number, number] =>
  [w.p0[0] + (u - w.u0) * w.eu[0] + (v - w.v0) * w.ev[0], w.p0[1] + (u - w.u0) * w.eu[1] + (v - w.v0) * w.ev[1], w.p0[2] + (u - w.u0) * w.eu[2] + (v - w.v0) * w.ev[2]];

/** liegt (u, v) in einem Dreieck der Wand? */
function aufWand(w: Wand, u: number, v: number) {
  const t = w.uv;
  for (let i = 0; i < t.length; i += 6) {
    const ax = t[i], ay = t[i + 1], bx = t[i + 2], by = t[i + 3], cx = t[i + 4], cy = t[i + 5];
    const d1 = (u - bx) * (ay - by) - (ax - bx) * (v - by), d2 = (u - cx) * (by - cy) - (bx - cx) * (v - cy), d3 = (u - ax) * (cy - ay) - (cx - ax) * (v - ay);
    const neg = d1 < -1e-7 || d2 < -1e-7 || d3 < -1e-7, pos = d1 > 1e-7 || d2 > 1e-7 || d3 > 1e-7;
    if (!(neg && pos)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Texte (erfunden; Humor ja, nichts Beleidigendes)
// ---------------------------------------------------------------------------------------------------------------------------

export const VERMISST: { name: string; zeilen: string[]; riss: 'kind' | 'frau' | 'mann' | 'alt' | 'hund' | 'katze' }[] = [
  { name: 'Hanne, 8 Jahre', zeilen: ['rote Mütze, Teddy dabei', 'zuletzt: Weender Straße'], riss: 'kind' },
  { name: 'Jonas, 17', zeilen: ['Kapuzenpulli, Kopfhörer', 'hört nichts – bitte winken'], riss: 'mann' },
  { name: 'Merle, 23', zeilen: ['WG Papendiek', 'der Abwasch wartet!'], riss: 'frau' },
  { name: 'Ole, 6 Jahre', zeilen: ['blaue Gummistiefel', 'hat keine Angst. Sollte er.'], riss: 'kind' },
  { name: 'Frieda, 82', zeilen: ['wollte „nur kurz zum Bäcker“', 'seit Dienstag'], riss: 'alt' },
  { name: 'Kalle, 34', zeilen: ['Bart, Lederjacke', 'schuldet mir 20 €'], riss: 'mann' },
  { name: 'Ilse, 79', zeilen: ['geht am Rollator', 'schneller, als man denkt'], riss: 'alt' },
  { name: 'Thea, 11 Jahre', zeilen: ['gelbe Regenjacke', 'zuletzt am Gänseliesel'], riss: 'kind' },
  { name: 'Hund Bello', zeilen: ['hört auf „Sitz“', 'sonst auf nichts'], riss: 'hund' },
  { name: 'Katze Mimi', zeilen: ['grau getigert', 'beißt (schon immer)'], riss: 'katze' },
  { name: 'Lotte, 29', zeilen: ['Fahrrad, grüner Helm', 'Treffpunkt: Markt, 18 Uhr'], riss: 'frau' },
  { name: 'Bernd, 51', zeilen: ['Hausmeister Kurze Straße', 'hat die Kellerschlüssel'], riss: 'mann' },
];
export const STADT: { titel: string; zeilen: string[] }[] = [
  { titel: 'BEKANNTMACHUNG', zeilen: ['Ausgangssperre ab 20 Uhr.', 'Haustüren verriegeln.', 'Erkrankte NICHT einlassen,', 'auch wenn sie höflich klopfen.'] },
  { titel: 'BEKANNTMACHUNG', zeilen: ['Leinenpflicht gilt ab sofort', 'auch für Angehörige', 'mit Beißverhalten.'] },
  { titel: 'WICHTIGER HINWEIS', zeilen: ['Der Wochenmarkt entfällt.', 'Das Gänseliesel wird', 'bis auf Weiteres', 'nicht geküsst.'] },
  { titel: 'GESUNDHEITSAMT', zeilen: ['Leitungswasser abkochen.', 'Bisswunden sofort beim', 'Sanitätsposten melden.', 'Nicht kratzen.'] },
  { titel: 'SPERRGEBIET', zeilen: ['Die Innenstadt ist gesperrt.', 'Plündern wird geahndet.', 'Ehrlich jetzt.'] },
  { titel: 'MÜLLABFUHR', zeilen: ['Die Abfuhr entfällt.', 'Bitte nichts Untotes', 'in die Biotonne.'] },
];
export const EVAKUIERUNG: { zeilen: string[]; ueberklebt: string }[] = [
  { zeilen: ['Nur Handgepäck', 'Haustiere an die Leine', 'Nicht drängeln!'], ueberklebt: 'jetzt 19 Uhr!' },
  { zeilen: ['Hubschrauber landet am Markt', 'Ausweis mitbringen', 'Keine Erkrankten'], ueberklebt: 'pünktlich sein!!' },
  { zeilen: ['Decken und Wasser mitnehmen', 'Kinder zuerst', 'Ruhe bewahren'], ueberklebt: 'Oma kommt mit!' },
];
export const UNI: { fach: string; titel: string; zeilen: string[] }[] = [
  { fach: 'Medizinische Fakultät', titel: 'KLAUSUR ENTFÄLLT', zeilen: ['Anatomie II am 23.12.', 'Hörsaal nicht betreten –', 'die Präparate sind wach.'] },
  { fach: 'Philosophische Fakultät', titel: 'HÖRSAAL NICHT BETRETEN!', zeilen: ['Die Erstsemester', 'sind noch drin.', 'Bitte nicht füttern.'] },
  { fach: 'Seminar für Germanistik', titel: 'SEMINAR FINDET STATT', zeilen: ['„Untote in der Literatur“', 'ausnahmsweise im Freien.', 'Teilnahme auf eigene Gefahr.'] },
  { fach: 'Prüfungsamt', titel: 'ABGABEFRIST VERLÄNGERT', zeilen: ['Hausarbeiten bis Ostern.', 'Ausreden mit Zombies', 'werden nicht mehr akzeptiert.'] },
  { fach: 'Studierendenwerk', titel: 'MENSA GESCHLOSSEN', zeilen: ['Bitte keine', 'Kommilitonen anknabbern.', 'Danke.'] },
  { fach: 'Universitätsbibliothek', titel: 'RÜCKGABE NUR DURCH DEN SCHLITZ', zeilen: ['Bücher bitte einwerfen.', 'Nicht klopfen.', 'Wir machen nicht auf.'] },
];
export const TUER: string[][] = [
  ['Bitte nicht klingeln.', 'Wir sind nicht da.'],
  ['Hier wohnt niemand mehr.', 'Wirklich nicht.'],
  ['Pakete bitte beim Nachbarn –', 'falls noch einer da ist.'],
  ['Bin bei Oma.', 'Tür bleibt zu! – K.'],
  ['Keine Werbung.', 'Keine Zombies.'],
  ['Schlüssel liegt NICHT', 'unter der Matte.'],
];
export const SPRAY: { t: string; pfeil: '' | 'runter'; farbe: string }[] = [
  { t: 'NICHT IN DEN KELLER', pfeil: 'runter', farbe: '#b3141a' },
  { t: 'LIESEL LEBT ♥', pfeil: '', farbe: '#c2185b' },
  { t: 'KALLE WAR HIER', pfeil: '', farbe: '#1a1a1a' },
  { t: 'MAMA, WIR SIND AM MARKT', pfeil: '', farbe: '#1d3f8f' },
  { t: 'NICHT BEISSEN!', pfeil: '', farbe: '#1a1a1a' },
  { t: 'KELLER VOLL – NICHT ÖFFNEN', pfeil: 'runter', farbe: '#b3141a' },
  { t: 'HIER KEINE ZOMBIES (GELOGEN)', pfeil: '', farbe: '#2e6b2a' },
  { t: 'WG LEBT NOCH', pfeil: '', farbe: '#e8e6df' },
];

/** Graffiti: „zug“ hingeworfener Namenszug, „blase“ runde Buchstaben mit Umriss, „spruch“ gesprühte Blockschrift.
 *  Nur harmlose Wörter: keine Beleidigungen, keine Kürzel oder Zahlen, die für etwas anderes stehen könnten */
export type GraffitiStil = 'zug' | 'blase' | 'spruch';
export const GRAFFITI: Record<GraffitiStil, string[]> = {
  zug: ['Moin', 'Liesel', 'Kalle', 'Gänse', 'Leine', 'Merle war da', 'Hunger', 'Nix da'],
  blase: ['MOIN', 'LIESEL', 'KALLE', 'HUNGER', 'LEINE', 'GANTER', 'WACH', 'RUHE'],
  spruch: ['ALLES LEER', 'NIX MEHR DA', 'NUR NOCH SENF', 'BROT IST ALLE', 'KLOPFEN ZWECKLOS', 'HEUTE RUHETAG', 'ZUTRITT NUR LEBEND', 'BIN GLEICH ZURÜCK', 'WEGEN ZOMBIES GESCHLOSSEN'],
};
/** Lackfarben: hell und satt, damit sie auf dunklem Glas zu sehen sind (Füllung, Umriss) */
const LACK: [string, string][] = [['#ecebe4', '#1b1b1f'], ['#e9c52b', '#1c1a12'], ['#35b7b0', '#10272b'], ['#e8742a', '#2a120a'], ['#d23a86', '#2a0c1f'], ['#8cc63f', '#14250f'], ['#5aa7e0', '#0f1c33']];

// ---------------------------------------------------------------------------------------------------------------------------
// Platzwahl
// ---------------------------------------------------------------------------------------------------------------------------

/** 32-bit-Hash aus Zahlen (fest, unabhängig von Ladereihenfolge) */
function hashZ(...z: number[]) {
  let h = 2166136261;
  for (const x of z) { h = Math.imul(h ^ (Math.round(x * 100) | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); }
  return (h ^ (h >>> 15)) >>> 0;
}
function zufall(samen: number) {
  let a = samen >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const GROESSE: Record<Sorte, [number, number]> = { vermisst: [0.297, 0.42], stadt: [0.42, 0.594], evakuierung: [0.42, 0.594], uni: [0.297, 0.42], tuer: [0.21, 0.148], spray: [1.3, 0.55], graffiti: [1.8, 0.7] };

/** Rechenzeit je Schritt (ms, aufsummiert) – für Probe und Messung */
export const AUSHANG_ZEIT = { stuecke: 0, kand: 0, gitter: 0, wahl: 0 };

export interface PlatzOptionen { /** Anteil der Gruppen (1 = alle; Handy weniger, aber dieselben) */ dichte?: number }

/** Zettel einer Kachel – reine Rechnung (Node-Test und Browser) */
export function zettelPlaetze(wd: WandDaten, um: Umfeld, opt: PlatzOptionen = {}): Zettel[] {
  const g = zettelSchritte(wd, um, opt);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

/** dieselbe Rechnung in Schritten (je Schritt wenige ms): der Browser rechnet eine Kachel über mehrere Bilder verteilt */
export function* zettelSchritte(wd: WandDaten, um: Umfeld, opt: PlatzOptionen = {}): Generator<void, Zettel[], void> {
  return (yield* wandschriftSchritte(wd, um, opt, false)).zettel;
}

/** Graffiti einer Kachel (Ladenfronten, gemalte Haustüren) – reine Rechnung */
export function graffitiPlaetze(wd: WandDaten, um: Umfeld, opt: PlatzOptionen = {}): Zettel[] {
  const g = wandschriftSchritte(wd, um, opt, true);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value.graffiti;
}

/** Zettel und (wenn mitGraffiti) Graffiti in einem Durchgang. Die Zettel sind mit und ohne Graffiti dieselben. */
export function* wandschriftSchritte(wd: WandDaten, um: Umfeld, opt: PlatzOptionen, mitGraffiti: boolean): Generator<void, { zettel: Zettel[]; graffiti: Zettel[] }, void> {
  const dichte = opt.dichte ?? 1;
  let t0 = performance.now();
  const waende = yield* wandStuecke(wd);
  AUSHANG_ZEIT.stuecke += performance.now() - t0;
  yield;
  t0 = performance.now();
  // Kandidaten-Wände: draußen an einer Zielstraße
  type Kand = { w: Wand; strasse: string; uni: boolean; raster: Raster; /** Wand trägt nur Graffiti */ nurGraffiti: boolean };
  const kand: Kand[] = [];
  for (const w of waende) {
    if (performance.now() - t0 > SCHRITT_MS.budget) { AUSHANG_ZEIT.kand += performance.now() - t0; yield; t0 = performance.now(); }
    const um2 = (w.umin + w.umax) / 2, p = wlage(w, um2, 1.2);
    const ax = p[0] + w.nx * 1.5, ay = -(p[2] + w.nz * 1.5);
    if (um.imHaus(ax, ay)) continue;
    const strasse = um.strasse(ax, ay);
    let uni = false, nurGraffiti = false;
    if (w.art > 15) {
      const nur = UNI_STIL[w.art];
      if (nur && !nur.includes(strasse)) continue;
      // Wahrzeichen: stil.r = Fensterbits, g = Sohle (0,25 m). Keine Fenster oder Sohle hoch über dem Band
      if (w.stil[0] !== 0 && w.stil[1] * 0.25 < BAND_O + 0.4) continue;
      uni = true;
    } else if (!ZIEL_STRASSEN.includes(strasse)) {
      if (!mitGraffiti || (w.art & 4) || !GRAFFITI_STRASSEN.includes(strasse)) continue;
      nurGraffiti = true;
    }
    const raster: Raster = uni ? { abschnitte: [{ u0: w.umin, u1: w.umax, vu: BAND_U, vo: BAND_O, sperren: [], tueren: [] }], unsicher: false, fenster: false } : erdgeschoss(w.fz, w.stil, w.art);
    if (raster.unsicher) { // Fensterlage unklar: keine Zettel; auf Ladenfronten stört das Graffiti nicht
      if (!mitGraffiti || !(w.art & 2) || uni) continue;
      nurGraffiti = true;
    }
    kand.push({ w, strasse, uni, raster, nurGraffiti });
  }
  AUSHANG_ZEIT.kand += performance.now() - t0; t0 = performance.now();
  if (!kand.length) return { zettel: [], graffiti: [] };
  // Gitter mit allen Dreiecken nahe den Kandidaten. Vorfilter: Bitmaske (4-m-Zellen) über der Hülle der Kandidaten-Wände
  const Z = 4;
  let mx0 = Infinity, mz0 = Infinity, mx1 = -Infinity, mz1 = -Infinity;
  const huellen = kand.map((k) => {
    const a = wlage(k.w, k.w.umin, 0), b = wlage(k.w, k.w.umax, 0);
    const h = [Math.min(a[0], b[0]) - 1, Math.min(a[2], b[2]) - 1, Math.max(a[0], b[0]) + 1, Math.max(a[2], b[2]) + 1];
    mx0 = Math.min(mx0, h[0]); mz0 = Math.min(mz0, h[1]); mx1 = Math.max(mx1, h[2]); mz1 = Math.max(mz1, h[3]);
    return h;
  });
  const mi = Math.floor(mx0 / Z), mj = Math.floor(mz0 / Z), mn = Math.floor(mx1 / Z) - mi + 1, mm = Math.floor(mz1 / Z) - mj + 1;
  const maske = new Uint8Array(mn * mm);
  for (const h of huellen) for (let i = Math.floor(h[0] / Z) - mi; i <= Math.floor(h[2] / Z) - mi; i++) for (let j = Math.floor(h[1] / Z) - mj; j <= Math.floor(h[3] / Z) - mj; j++) maske[i * mm + j] = 1;
  const { pos, idx } = wd, tris: number[] = [], boxen: number[] = [];
  let ts = performance.now();
  for (let t = 0; t < idx.length; t += 3) {
    if ((t % 3072) === 0 && performance.now() - ts > SCHRITT_MS.budget) { AUSHANG_ZEIT.gitter += performance.now() - t0; yield; t0 = ts = performance.now(); }
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const xa = pos[a], xb = pos[b], xc = pos[c], za = pos[a + 2], zb = pos[b + 2], zc = pos[c + 2];
    const x0 = xa < xb ? (xa < xc ? xa : xc) : (xb < xc ? xb : xc), x1 = xa > xb ? (xa > xc ? xa : xc) : (xb > xc ? xb : xc);
    if (x1 < mx0 || x0 > mx1) continue;
    const z0 = za < zb ? (za < zc ? za : zc) : (zb < zc ? zb : zc), z1 = za > zb ? (za > zc ? za : zc) : (zb > zc ? zb : zc);
    if (z1 < mz0 || z0 > mz1) continue;
    let treffer = false;
    const i0 = Math.max(0, Math.floor(x0 / Z) - mi), i1 = Math.min(mn - 1, Math.floor(x1 / Z) - mi), j0 = Math.max(0, Math.floor(z0 / Z) - mj), j1 = Math.min(mm - 1, Math.floor(z1 / Z) - mj);
    for (let i = i0; i <= i1 && !treffer; i++) for (let j = j0; j <= j1; j++) if (maske[i * mm + j]) { treffer = true; break; }
    if (treffer) { tris.push(t); boxen.push(x0, z0, x1, z1); }
  }
  AUSHANG_ZEIT.gitter += performance.now() - t0;
  yield;
  t0 = performance.now();
  const gitter = new Gitter(Z, mi, mj, mn, mm, tris, boxen);
  AUSHANG_ZEIT.gitter += performance.now() - t0;
  yield;
  t0 = performance.now();
  const menge = new Set<number>();
  /** steht vor dem Rechteck (u, v, halbe Breite/Höhe) etwas bis TIEFE? */
  const frei = (w: Wand, u: number, v: number, hb: number, hh: number) => {
    const a = wlage(w, u - hb - 0.1, v), b = wlage(w, u + hb + 0.1, v);
    const bx0 = Math.min(a[0], b[0], a[0] + w.nx * TIEFE, b[0] + w.nx * TIEFE), bx1 = Math.max(a[0], b[0], a[0] + w.nx * TIEFE, b[0] + w.nx * TIEFE);
    const bz0 = Math.min(a[2], b[2], a[2] + w.nz * TIEFE, b[2] + w.nz * TIEFE), bz1 = Math.max(a[2], b[2], a[2] + w.nz * TIEFE, b[2] + w.nz * TIEFE);
    const p0 = wlage(w, u, v);
    const ex = w.eu[0], ez = w.eu[2];
    for (const t of gitter.bei(bx0, bz0, bx1, bz1, menge)) {
      let dmin = Infinity, dmax = -Infinity, umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
      for (let k = 0; k < 3; k++) {
        const q = idx[t + k] * 3, rx = pos[q] - p0[0], ry = pos[q + 1] - p0[1], rz = pos[q + 2] - p0[2];
        const dd = rx * w.nx + rz * w.nz, uu = rx * ex + rz * ez;
        dmin = Math.min(dmin, dd); dmax = Math.max(dmax, dd); umin = Math.min(umin, uu); umax = Math.max(umax, uu); vmin = Math.min(vmin, ry); vmax = Math.max(vmax, ry);
      }
      if (dmax < 0.02 || dmin > TIEFE) continue; // in oder hinter der Wand, oder weit davor
      if (umax < -hb - 0.05 || umin > hb + 0.05 || vmax < -hh - 0.05 || vmin > hh + 0.05) continue;
      return false;
    }
    return true;
  };
  /** ganz auf der Wand (Türlöcher, Wandende, Gelände) */
  const bedeckt = (w: Wand, u: number, v: number, hb: number, hh: number) => {
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (!aufWand(w, u - hb + (2 * hb * i) / 4, v - hh + (2 * hh * j) / 4)) return false;
    return true;
  };
  const schildFrei = (w: Wand, u: number, v: number, hb: number, hh: number) => {
    const p = wlage(w, u, v), x = p[0], y = -p[2], z = p[1];
    for (const s of um.schilder) {
      if (Math.abs(s.x - x) > 6 || Math.abs(s.y - y) > 6) continue;
      const lu = (x - s.x) * s.ux + (y - s.y) * s.uy, quer = Math.abs((x - s.x) * s.uy - (y - s.y) * s.ux);
      const sh = s.h ?? (s.f === 9 ? 0.86 : 0.55);
      if (quer < 0.8 && Math.abs(lu) < s.b / 2 + hb + 0.25 && z + hh > s.z - 0.25 && z - hh < s.z + sh + 0.25) return false;
    }
    for (const f of um.fahnen) {
      if (Math.abs(f.x - x) > 6 || Math.abs(f.y - y) > 6) continue;
      const lu = Math.abs((x - f.x) * -f.ny + (y - f.y) * f.nx), quer = Math.abs((x - f.x) * f.nx + (y - f.y) * f.ny);
      if (quer < 0.8 && lu < hb + 0.5 && z + hh > f.zu - 0.5 && z - hh < f.zo + 0.3) return false;
    }
    return true;
  };
  const aus: Zettel[] = [];
  const mitten: [number, number][] = [];
  const ok = (w: Wand, u: number, v: number, hb: number, hh: number) => {
    if (!bedeckt(w, u, v, hb, hh) || !frei(w, u, v, hb, hh) || !schildFrei(w, u, v, hb, hh)) return false;
    // Gelände: Unterkante mindestens 0,5 m über dem Boden davor
    const p = wlage(w, u, v - hh);
    return p[1] >= um.gelaende(p[0] + w.nx * 0.6, -(p[2] + w.nz * 0.6)) + 0.5;
  };
  const neu = (k: Kand, sorte: Sorte, u: number, v: number, bz: number, hz: number, kipp: number, schicht: number, samen: number, titel: string, zeilen: string[], pfeil: '' | 'runter' = ''): Zettel => {
    const w = k.w, p = wlage(w, u, v);
    // „rechts“ von außen gesehen: (nz, -nx)
    const pb = bz * Math.cos(kipp) + hz * Math.abs(Math.sin(kipp)), ph = hz * Math.cos(kipp) + bz * Math.abs(Math.sin(kipp));
    return { sorte, x: p[0], y: p[1], z: p[2], rx: w.nz, rz: -w.nx, nx: w.nx, nz: w.nz, b: bz, h: hz, kipp, pb, ph, schicht, samen, strasse: k.strasse, wandArt: w.art, wandStil: `${w.art}/${w.stil.join(',')}/${w.fz}`, pfeil, titel, zeilen };
  };
  const inhalt = (sorte: Sorte, r: () => number, k: Kand): { titel: string; zeilen: string[]; pfeil?: '' | 'runter' } => {
    const wahl = <T,>(l: T[]) => l[Math.floor(r() * l.length) % l.length];
    if (sorte === 'vermisst') { const v = wahl(VERMISST); return { titel: v.name, zeilen: [v.riss, ...v.zeilen] }; }
    if (sorte === 'stadt') { const s = wahl(STADT); return { titel: s.titel, zeilen: s.zeilen }; }
    if (sorte === 'evakuierung') { const e = wahl(EVAKUIERUNG); return { titel: 'Sammelpunkt Marktplatz, 18 Uhr', zeilen: [...e.zeilen, r() < 0.4 ? e.ueberklebt : ''] }; }
    if (sorte === 'uni') { const q = wahl(UNI); return { titel: q.titel, zeilen: [q.fach, ...q.zeilen] }; }
    if (sorte === 'tuer') { const t = wahl(TUER); return { titel: t[0], zeilen: t.slice(1) }; }
    const s = wahl(k.strasse === 'Papendiek' ? SPRAY : SPRAY.filter((x) => x.t !== 'WG LEBT NOCH'));
    return { titel: s.t, zeilen: [s.farbe], pfeil: s.pfeil };
  };
  // Wände in fester Reihenfolge
  kand.sort((a, b) => hashZ(a.w.p0[0], a.w.p0[2], a.w.fz) - hashZ(b.w.p0[0], b.w.p0[2], b.w.fz));
  for (const k of kand) {
    if (k.nurGraffiti) continue;
    const w = k.w;
    if (performance.now() - t0 > SCHRITT_MS.budget) { AUSHANG_ZEIT.wahl += performance.now() - t0; yield; t0 = performance.now(); }
    for (const ab of k.raster.abschnitte) {
      const vu = ab.vu, vo = ab.vo;
      if (vo - vu < 0.5) continue;
      // freie u-Stücke
      const grenzen: [number, number][] = [[Math.max(ab.u0, w.umin) + 0.3, Math.min(ab.u1, w.umax) - 0.3]];
      let freiU = grenzen;
      for (const [s0, s1] of ab.sperren) {
        const n: [number, number][] = [];
        for (const [a, b] of freiU) { if (s1 <= a || s0 >= b) n.push([a, b]); else { if (s0 > a) n.push([a, s0]); if (s1 < b) n.push([s1, b]); } }
        freiU = n;
      }
      for (const [a, b] of freiU) {
        const breite = b - a;
        if (breite < 0.34) continue;
        // ein Platz je angefangene 3,5 m; am Markt (Sammelpunkt) hängt es dichter, die Fotofassaden lassen dort wenig freie Wand
        const markt = k.strasse === 'Markt', n = Math.max(1, Math.floor(breite / (markt ? 1.8 : 3.5)));
        for (let i = 0; i < n; i++) {
          const ua = a + (breite * i) / n, ub = a + (breite * (i + 1)) / n, mitte = wlage(w, (ua + ub) / 2, 1.5);
          const samen = hashZ(mitte[0], mitte[2], 7);
          const r = zufall(samen);
          if (r() > (markt ? 0.95 : 0.42) * dichte) continue;
          if (mitten.some(([x, z]) => Math.hypot(x - mitte[0], z - mitte[2]) < (markt ? 1.4 : 2.6))) continue;
          // Sorte nach Ort und Platz
          const wb = ub - ua, hoch = vo - vu;
          const x = r();
          let sorte: Sorte;
          if (k.uni) sorte = x < 0.75 ? 'uni' : 'vermisst';
          else if (wb > 1.45 && hoch > 0.62 && x < 0.32) sorte = 'spray';
          else if (x < 0.42) sorte = 'vermisst';
          else if (x < 0.62) sorte = 'stadt';
          else if (x < 0.8) sorte = 'evakuierung';
          else sorte = 'vermisst';
          let [bz, hz] = GROESSE[sorte];
          if (sorte === 'spray') { bz = Math.min(wb - 0.12, 1.1 + r() * 0.6); hz = Math.min(hoch - 0.04, 0.45 + r() * 0.25); }
          if (bz > wb - 0.04 || hz > hoch - 0.04) { sorte = 'vermisst'; [bz, hz] = GROESSE.vermisst; }
          if (bz > wb - 0.04 || hz > hoch - 0.04) continue;
          const kipp = sorte === 'spray' ? (r() - 0.5) * 0.06 : (r() - 0.5) * 0.09;
          const pb = bz * Math.cos(kipp) + hz * Math.abs(Math.sin(kipp)), ph = hz * Math.cos(kipp) + bz * Math.abs(Math.sin(kipp));
          if (pb > wb - 0.02) continue;
          // Höhe: Augenhöhe, Spray tiefer (Keller-Pfeile zeigen nach unten zum Sockel)
          const vz = sorte === 'spray' ? vu + ph / 2 + 0.05 + r() * 0.3 : 1.5 + (r() - 0.5) * 0.3;
          const v = Math.min(vo - ph / 2, Math.max(vu + ph / 2, vz));
          const u = ua + pb / 2 + 0.01 + r() * Math.max(0, wb - pb - 0.02);
          if (!ok(w, u, v, pb / 2, ph / 2)) continue;
          const inh = inhalt(sorte, r, k);
          const gruppe = [neu(k, sorte, u, v, bz, hz, kipp, 0, samen, inh.titel, inh.zeilen, inh.pfeil ?? '')];
          // Nachbarzettel (teils überklebt): links oder rechts daneben, leicht versetzt
          if (sorte !== 'spray') for (let z = 1; z <= 2; z++) {
            if (r() > (z === 1 ? 0.6 : 0.35)) break;
            const s2: Sorte = k.uni ? (r() < 0.6 ? 'uni' : 'stadt') : (['vermisst', 'vermisst', 'stadt', 'evakuierung'] as Sorte[])[Math.floor(r() * 4)];
            const [b2, h2] = GROESSE[s2];
            const k2 = (r() - 0.5) * 0.12, pb2 = b2 * Math.cos(k2) + h2 * Math.abs(Math.sin(k2)), ph2 = h2 * Math.cos(k2) + b2 * Math.abs(Math.sin(k2));
            const seite = r() < 0.5 ? -1 : 1, ueber = 0.05 + r() * 0.3;
            const u2 = u + seite * (pb / 2 + pb2 / 2 - ueber * Math.min(pb, pb2)), v2 = Math.min(vo - ph2 / 2, Math.max(vu + ph2 / 2, v + (r() - 0.5) * 0.35));
            if (u2 - pb2 / 2 < ua || u2 + pb2 / 2 > ub) continue;
            if (!ok(w, u2, v2, pb2 / 2, ph2 / 2)) continue;
            let i2 = inhalt(s2, r, k);
            const gleich = (g: Zettel) => g.titel === i2.titel && g.zeilen[0] === i2.zeilen[0];
            for (let n2 = 0; n2 < 4 && gruppe.some(gleich); n2++) i2 = inhalt(s2, r, k); // nicht zweimal derselbe Zettel nebeneinander
            gruppe.push(neu(k, s2, u2, v2, b2, h2, k2, z, hashZ(samen, z), i2.titel, i2.zeilen));
          }
          aus.push(...gruppe);
          mitten.push([mitte[0], mitte[2]]);
        }
      }
      // Zettel an gemalten Haustüren (ohne Türloch: bedeckt() prüft das)
      for (const t of ab.tueren) {
        const p = wlage(w, t.u, 1.45), samen = hashZ(p[0], p[2], 11), r = zufall(samen);
        if (r() > 0.4 * dichte) continue;
        const [bz, hz] = GROESSE.tuer, kipp = (r() - 0.5) * 0.08;
        const pb = bz * Math.cos(kipp) + hz * Math.abs(Math.sin(kipp)), ph = hz * Math.cos(kipp) + bz * Math.abs(Math.sin(kipp));
        if (pb / 2 > t.tb - 0.1) continue;
        const u = t.u + (r() - 0.5) * 2 * (t.tb - 0.1 - pb / 2), v = 1.42 + r() * 0.12;
        if (!ok(w, u, v, pb / 2, ph / 2)) continue;
        const inh = inhalt('tuer', r, k);
        aus.push(neu(k, 'tuer', u, v, bz, hz, kipp, 0, samen, inh.titel, inh.zeilen));
      }
    }
  }
  // Graffiti: erst wenn alle Zettel hängen, damit deren Verteilung unverändert bleibt
  const graffiti: Zettel[] = [];
  const nahe = (l: Zettel[], q: [number, number, number], pb: number, ph: number, luftU: number, luftV: number) =>
    l.some((z) => Math.hypot(z.x - q[0], z.z - q[2]) < (z.pb + pb) / 2 + luftU && Math.abs(z.y - q[1]) < (z.ph + ph) / 2 + luftV);
  const spruehen = (k: Kand, u0: number, u1: number, tuer: boolean, samen: number, r: () => number) => {
    const w = k.w, x = r(), stil: GraffitiStil = tuer ? 'zug' : x < 0.34 ? 'zug' : x < 0.68 ? 'blase' : 'spruch';
    const texte = GRAFFITI[stil].filter((q) => !tuer || q.length <= 6);
    const ti = Math.floor(r() * texte.length), t = texte[ti], [f1, f2] = LACK[(ti + (r() < 0.5 ? 0 : 3)) % LACK.length]; // zwei Farben je Wort: spart Atlas
    const wb = u1 - u0;
    // Größe nach Text: Buchstabenhöhe wählen, Breite folgt; zu breit → Höhe zurück
    let hz = tuer ? 0.3 + r() * 0.14 : stil === 'spruch' ? 0.5 + r() * 0.25 : 0.55 + r() * 0.4;
    const jeH = stil === 'spruch' ? Math.max(1.6, t.length * 0.21) : stil === 'zug' ? Math.max(1.5, t.length * 0.44) : t.length * 0.62;
    let bz = hz * jeH; const maxB = Math.min(wb - 0.1, tuer ? 1 : 2.5);
    if (bz > maxB) { hz *= maxB / bz; bz = maxB; }
    if (hz < (tuer ? 0.16 : 0.3)) return;
    const kipp = (r() - 0.35) * (stil === 'spruch' ? 0.08 : 0.16);
    const pb = bz * Math.cos(kipp) + hz * Math.abs(Math.sin(kipp)), ph = hz * Math.cos(kipp) + bz * Math.abs(Math.sin(kipp));
    if (pb > wb - 0.04) return;
    const dv = r(), du = r();
    // Gelände fällt entlang der Front: von der gewünschten Höhe aus ein paar Lagen versuchen
    for (const [a, b] of [[0, 0], [0.25, 0.37], [0.4, 0.71], [0.12, 0.55]]) {
      const v = (tuer ? 0.72 + dv * 0.3 : 0.56 + dv * 0.5) + a + ph / 2, u = u0 + 0.02 + pb / 2 + ((du + b) % 1) * (wb - pb - 0.04);
      if (v + ph / 2 > (tuer ? 1.9 : 2.45)) continue;
      const q = wlage(w, u, v);
      if (nahe(aus, q, pb, ph, 0.05, 0.05) || nahe(graffiti, q, pb, ph, tuer ? 0.6 : 1.8, 9) || !ok(w, u, v, pb / 2 + 0.1, ph / 2)) continue; // 10 cm Luft: Türrahmen stehen über ihr Loch hinaus
      graffiti.push(neu(k, 'graffiti', u, v, bz, hz, kipp, 0, samen, t, [stil, f1, f2]));
      return;
    }
  };
  if (mitGraffiti) for (const k of kand) {
    if (k.uni || (k.w.art & 4)) continue;
    const w = k.w, laden = (w.art & 2) > 0;
    if (performance.now() - t0 > SCHRITT_MS.budget) { AUSHANG_ZEIT.wahl += performance.now() - t0; yield; t0 = performance.now(); }
    if (laden) {
      const a = w.umin + 0.3, b = w.umax - 0.3, n = Math.max(1, Math.floor((b - a) / 5));
      // Weender Straße: fast nur Fotohäuser (dort kein Graffiti), die wenigen übrigen Ladenwände darum dichter
      if (b - a > 1.1) for (let i = 0; i < n; i++) {
        const u0 = a + ((b - a) * i) / n, u1 = a + ((b - a) * (i + 1)) / n, p = wlage(w, (u0 + u1) / 2, 1.5), samen = hashZ(p[0], p[2], 23), r = zufall(samen);
        if (r() < (k.strasse === 'Weender Straße' ? 0.8 : 0.42) * dichte) spruehen(k, u0, u1, false, samen, r);
      }
    } else if (!k.raster.unsicher) for (const ab of k.raster.abschnitte) for (const t of ab.tueren) {
      const p = wlage(w, t.u, 1.1), samen = hashZ(p[0], p[2], 29), r = zufall(samen);
      if (r() < 0.25 * dichte) spruehen(k, t.u - t.tb + 0.06, t.u + t.tb - 0.06, true, samen, r);
    }
  }
  AUSHANG_ZEIT.wahl += performance.now() - t0;
  return { zettel: aus, graffiti };
}

// ---------------------------------------------------------------------------------------------------------------------------
// Atlas (Canvas): Papier verwittert, eingerissen, Klebeband; Sprühschrift mit Nebel und Läufern
// ---------------------------------------------------------------------------------------------------------------------------

const HAND = '"Segoe Print", "Bradley Hand", "Marker Felt", "Comic Sans MS", cursive';
const SANS = 'Arial, Helvetica, sans-serif';

function papierPfad(g: CanvasRenderingContext2D, w: number, h: number, r: () => number, oben: number) {
  // Ränder mit kleinen Zacken, ab und zu ein Riss; oben ggf. abgerissen (oben > 0: Rest beginnt tiefer, ausgefranst)
  const pts: [number, number][] = [];
  const kante = (x0: number, y0: number, x1: number, y1: number, zack: number) => {
    const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9));
    for (let i = 0; i < n; i++) {
      const t = i / n, nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny);
      const j = (r() * zack + (r() < 0.04 ? zack * 4 : 0));
      pts.push([x0 + (x1 - x0) * t + (nx / l) * j, y0 + (y1 - y0) * t + (ny / l) * j]);
    }
  };
  kante(0, oben, w, oben + (oben ? h * 0.08 * (r() - 0.5) : 0), oben ? 10 : 2.5);
  kante(w, oben, w, h, 2.5);
  kante(w, h, 0, h, 2.5);
  kante(0, h, 0, oben, 2.5);
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); g.closePath();
}

function altern(g: CanvasRenderingContext2D, w: number, h: number, r: () => number) {
  // Vergilbung zum Rand, Wasserflecken, Regenläufer, Knickfalten
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
  gr.addColorStop(0, 'rgba(255,250,235,0)'); gr.addColorStop(1, 'rgba(150,120,60,0.32)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) {
    const x = r() * w, y = r() * h, rr = 15 + r() * 60, f = g.createRadialGradient(x, y, rr * 0.6, x, y, rr);
    f.addColorStop(0, 'rgba(160,130,70,0.08)'); f.addColorStop(0.85, 'rgba(120,90,40,0.22)'); f.addColorStop(1, 'rgba(120,90,40,0)');
    g.fillStyle = f; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  for (let i = 0; i < 6; i++) {
    const x = r() * w, y0 = r() * h * 0.5, l = h * (0.2 + r() * 0.5), f = g.createLinearGradient(0, y0, 0, y0 + l);
    f.addColorStop(0, 'rgba(90,80,60,0)'); f.addColorStop(1, 'rgba(90,80,60,0.18)');
    g.fillStyle = f; g.fillRect(x, y0, 2 + r() * 5, l);
  }
  g.strokeStyle = 'rgba(80,70,50,0.18)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(0, h / 2 + (r() - 0.5) * 8); g.lineTo(w, h / 2 + (r() - 0.5) * 8); g.stroke();
  if (r() < 0.5) { g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2 + (r() - 0.5) * 6, h); g.stroke(); }
}

function klebeband(g: CanvasRenderingContext2D, x: number, y: number, w: number, winkel: number) {
  g.save(); g.translate(x, y); g.rotate(winkel);
  g.fillStyle = 'rgba(225,215,170,0.82)'; g.fillRect(-w / 2, -w * 0.18, w, w * 0.36);
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(-w / 2, -w * 0.18, w, w * 0.08);
  g.restore();
}

/**
 * Textbreite je Pixel Schriftgröße. Jede neue Schriftgröße kostet beim Messen rund 1 ms (am PC gemessen), Herantasten in 1-px-Schritten
 * ergab Einzelschritte bis 166 ms. Deshalb einmal in fester Größe messen, merken und umrechnen.
 */
const MESS_PX = 100;
const textBreiten = new Map<string, number>();
let messKontext: CanvasRenderingContext2D | null = null;
function breiteJePx(t: string, font: (p: number) => string, abstand = 0): number {
  const f = font(MESS_PX), schluessel = `${f}|${abstand}|${t}`;
  let b = textBreiten.get(schluessel);
  if (b === undefined) {
    const m = messKontext ??= document.createElement('canvas').getContext('2d')!;
    m.font = f; (m as { letterSpacing?: string }).letterSpacing = `${abstand * MESS_PX}px`;
    b = m.measureText(t).width / MESS_PX;
    textBreiten.set(schluessel, b);
  }
  return b;
}
/** größte ganze Schriftgröße bis px, bei der t in maxB passt (mindestens min) */
const passendePx = (t: string, maxB: number, px: number, min: number, font: (p: number) => string, abstand = 0) =>
  Math.max(Math.min(px, min), Math.min(px, Math.floor(maxB / Math.max(1e-6, breiteJePx(t, font, abstand)))));

const SPRUEH = (p: number) => `${p}px Impact, "Arial Black", ${SANS}`;
/** Schriften beim Laden einmal anfassen: die erste Nutzung kostet am PC bis zu 55 ms und soll nicht ins Spiel fallen */
function schriftenVorladen() {
  if (typeof document === 'undefined') return;
  for (const f of [SPRUEH, ZUG, BLASE, ...['', 'bold ', '900 '].map((d) => (p: number) => `${d}${p}px ${SANS}`), ...['', 'bold '].map((d) => (p: number) => `${d}${p}px ${HAND}`), ...['', 'bold '].map((d) => (p: number) => `${d}${p}px Georgia, serif`)]) breiteJePx('Göttingen – 18 ♥', f);
}

function textZeile(g: CanvasRenderingContext2D, t: string, x: number, y: number, maxB: number, px: number, font: (p: number) => string) {
  const p = passendePx(t, maxB, px, 6, font); g.font = font(p);
  g.fillText(t, x, y);
  return p;
}

/** Schattenriss: Kopf und Schultern (Kind/Frau/Mann/alt) oder Tier */
function schattenriss(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, riss: string, r: () => number) {
  g.fillStyle = '#b9b5ab'; g.fillRect(x, y, w, h);
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(0,0,0,0.15)');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.fillStyle = '#26231f';
  const cx = x + w / 2;
  if (riss === 'hund' || riss === 'katze') {
    const by = y + h * 0.62;
    g.beginPath(); g.ellipse(cx - w * 0.05, by, w * 0.3, h * 0.13, 0, 0, Math.PI * 2); g.fill(); // Leib
    for (const dx of [-0.25, -0.12, 0.1, 0.2]) g.fillRect(cx + dx * w - 4, by, 9, h * 0.24); // Beine
    g.beginPath(); g.ellipse(cx + w * 0.27, by - h * 0.16, w * 0.12, h * 0.1, 0, 0, Math.PI * 2); g.fill(); // Kopf
    if (riss === 'hund') { g.beginPath(); g.ellipse(cx + w * 0.38, by - h * 0.13, w * 0.08, h * 0.045, 0.2, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(cx + w * 0.2, by - h * 0.12, w * 0.035, h * 0.09, 0.3, 0, Math.PI * 2); g.fill(); }
    else { for (const dx of [0.2, 0.32]) { g.beginPath(); g.moveTo(cx + w * dx, by - h * 0.32); g.lineTo(cx + w * (dx - 0.05), by - h * 0.22); g.lineTo(cx + w * (dx + 0.06), by - h * 0.23); g.fill(); } }
    g.lineWidth = 7; g.strokeStyle = '#26231f'; g.beginPath(); g.moveTo(cx - w * 0.33, by - h * 0.02);
    g.quadraticCurveTo(cx - w * 0.45, by - h * (riss === 'katze' ? 0.3 : 0.15), cx - w * 0.4, by - h * (riss === 'katze' ? 0.36 : 0.2)); g.stroke();
    return;
  }
  const kind = riss === 'kind', klein = kind ? 0.78 : 1;
  const kopfR = w * 0.17 * klein, ky = y + h * (kind ? 0.42 : 0.36);
  // Schultern
  g.beginPath(); g.moveTo(x + w * (kind ? 0.18 : 0.08), y + h);
  g.bezierCurveTo(x + w * 0.12, ky + kopfR * 1.6, cx - kopfR * 1.6, ky + kopfR * 1.3, cx, ky + kopfR * 1.25);
  g.bezierCurveTo(cx + kopfR * 1.6, ky + kopfR * 1.3, x + w * 0.88, ky + kopfR * 1.6, x + w * (kind ? 0.82 : 0.92), y + h);
  g.closePath(); g.fill();
  g.fillRect(cx - kopfR * 0.45, ky + kopfR * 0.6, kopfR * 0.9, kopfR * 0.9); // Hals
  g.beginPath(); g.ellipse(cx, ky, kopfR * 0.86, kopfR, 0, 0, Math.PI * 2); g.fill(); // Kopf
  const v = r();
  if (riss === 'frau') {
    g.beginPath(); g.ellipse(cx, ky + kopfR * 0.5, kopfR * 1.15, kopfR * 1.45, 0, Math.PI * 0.95, Math.PI * 2.05); g.fill(); // lange Haare
    g.fillRect(cx - kopfR * 1.15, ky, kopfR * 0.5, kopfR * 1.9); g.fillRect(cx + kopfR * 0.65, ky, kopfR * 0.5, kopfR * 1.9);
  } else if (riss === 'kind') {
    if (v < 0.5) { g.beginPath(); g.arc(cx + kopfR * 0.95, ky - kopfR * 0.3, kopfR * 0.35, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(cx - kopfR * 0.95, ky - kopfR * 0.3, kopfR * 0.35, 0, Math.PI * 2); g.fill(); } // Zöpfe
    else { g.beginPath(); g.ellipse(cx, ky - kopfR * 0.55, kopfR * 1.0, kopfR * 0.55, 0, Math.PI, Math.PI * 2); g.fill(); g.fillRect(cx, ky - kopfR * 0.62, kopfR * 1.3, kopfR * 0.18); } // Mütze mit Schirm
  } else if (riss === 'alt') {
    g.strokeStyle = '#b9b5ab'; g.lineWidth = 3; g.beginPath(); g.arc(cx - kopfR * 0.38, ky - kopfR * 0.05, kopfR * 0.24, 0, Math.PI * 2); g.arc(cx + kopfR * 0.38, ky - kopfR * 0.05, kopfR * 0.24, 0, Math.PI * 2); g.stroke(); // Brille
    g.beginPath(); g.arc(cx, ky - kopfR * 0.85, kopfR * 0.42, 0, Math.PI * 2); g.fill(); // Dutt
  } else if (v < 0.5) {
    g.beginPath(); g.ellipse(cx, ky - kopfR * 0.35, kopfR * 1.05, kopfR * 0.8, 0, Math.PI, Math.PI * 2); g.fill(); // Kapuze/Frisur
  }
}

/** Zettel in die Atlaszelle malen (Einheit mm, Ursprung oben links) */
function malen(g: CanvasRenderingContext2D, z: Zettel, sx: number, sy: number, pw: number, ph: number) {
  const r = zufall(z.samen ^ 0x9e3779b9);
  g.save(); g.translate(sx, sy);
  if (z.sorte === 'spray') { spray(g, z, pw, ph, r); g.restore(); return; }
  if (z.sorte === 'graffiti') { graffitiMalen(g, z, pw, ph, r); g.restore(); return; }
  const mm = pw / (z.b * 1000); g.scale(mm, mm);
  const w = z.b * 1000, h = z.h * 1000;
  const abgerissen = z.sorte !== 'tuer' && z.schicht === 0 && r() < 0.15 ? h * (0.25 + r() * 0.3) : 0;
  papierPfad(g, w, h, r, abgerissen);
  g.save(); g.clip();
  const grund = z.sorte === 'stadt' ? '#ece8dc' : z.sorte === 'evakuierung' ? '#f1eee4' : z.sorte === 'uni' ? (r() < 0.5 ? '#f0f0ea' : '#e8eef2') : z.sorte === 'tuer' ? (r() < 0.5 ? '#f3e7a0' : '#eeebe2') : (r() < 0.3 ? '#f3e9b8' : '#efebe0');
  g.fillStyle = grund; g.fillRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const tinte = '#1f1d1a';
  if (z.sorte === 'vermisst') {
    g.fillStyle = r() < 0.5 ? '#a8161b' : tinte;
    textZeile(g, 'VERMISST', w / 2, 72, w - 24, 66, (p) => `900 ${p}px ${SANS}`);
    schattenriss(g, 38, 92, w - 76, 196, z.zeilen[0], r);
    g.fillStyle = tinte;
    textZeile(g, z.titel, w / 2, 322, w - 24, 34, (p) => `bold ${p}px ${SANS}`);
    const hand = r() < 0.5;
    z.zeilen.slice(1).forEach((t, i) => textZeile(g, t, w / 2, 350 + i * 22, w - 20, 19, (p) => (hand ? `${p}px ${HAND}` : `${p}px ${SANS}`)));
    // Abreißstreifen unten, teils abgerissen
    const n = 7, sw = w / n;
    g.strokeStyle = 'rgba(30,30,30,0.5)'; g.lineWidth = 1; g.setLineDash([4, 3]);
    for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(i * sw, 392); g.lineTo(i * sw, h); g.stroke(); }
    g.setLineDash([]);
    g.beginPath(); g.moveTo(0, 392); g.lineTo(w, 392); g.stroke();
    for (let i = 0; i < n; i++) {
      if (r() < 0.35) { g.save(); g.globalCompositeOperation = 'destination-out'; g.fillRect(i * sw + 1, 394, sw - 1, h); g.restore(); continue; }
      g.save(); g.translate(i * sw + sw / 2 + 3, h - 3); g.rotate(-Math.PI / 2); g.fillStyle = tinte; g.font = `8px ${SANS}`; g.textAlign = 'left'; g.fillText('Markt 18 Uhr', 0, 0); g.restore();
    }
  } else if (z.sorte === 'stadt') {
    g.fillStyle = '#1b3f73'; g.fillRect(0, 0, w, 74);
    g.fillStyle = '#f2efe6'; textZeile(g, 'STADT GÖTTINGEN', w / 2, 46, w - 30, 38, (p) => `bold ${p}px ${SANS}`);
    g.font = `15px ${SANS}`; g.fillText('Ordnungsamt · Krisenstab', w / 2, 66);
    g.fillStyle = tinte; textZeile(g, z.titel, w / 2, 140, w - 30, 46, (p) => `900 ${p}px ${SANS}`);
    g.fillRect(30, 156, w - 60, 3);
    z.zeilen.forEach((t, i) => textZeile(g, t, w / 2, 210 + i * 44, w - 40, 30, (p) => `${p}px Georgia, serif`));
    g.font = `16px ${SANS}`; g.textAlign = 'left'; g.fillText('Göttingen, 23.12.', 30, h - 34);
    // Stempel (kein Wappen)
    g.save(); g.translate(w - 90, h - 70); g.rotate(-0.25); g.strokeStyle = 'rgba(170,30,30,0.75)'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 46, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(170,30,30,0.75)'; g.textAlign = 'center'; g.font = `bold 15px ${SANS}`; g.fillText('AMTLICH', 0, 6); g.restore();
  } else if (z.sorte === 'evakuierung') {
    g.fillStyle = '#c0261d'; g.fillRect(0, 0, w, 86);
    g.fillStyle = '#fff'; textZeile(g, 'EVAKUIERUNG', w / 2, 62, w - 30, 54, (p) => `900 ${p}px ${SANS}`);
    g.fillStyle = tinte;
    textZeile(g, 'Sammelpunkt Marktplatz', w / 2, 132, w - 30, 36, (p) => `bold ${p}px ${SANS}`);
    textZeile(g, '18 Uhr', w / 2, 184, w - 30, 48, (p) => `900 ${p}px ${SANS}`);
    // Lageplan: Straßenkreuz, Rathaus, Stern am Markt
    const px = 40, py = 210, pw2 = w - 80, ph2 = 210;
    g.strokeStyle = tinte; g.lineWidth = 2; g.strokeRect(px, py, pw2, ph2);
    g.fillStyle = '#d8d4c8'; g.fillRect(px + 2, py + 2, pw2 - 4, ph2 - 4);
    g.fillStyle = '#fbfaf5'; g.fillRect(px + pw2 * 0.42, py + 2, 26, ph2 - 4); g.fillRect(px + 2, py + ph2 * 0.55, pw2 - 4, 22);
    g.fillStyle = '#8c8577'; g.fillRect(px + pw2 * 0.15, py + ph2 * 0.18, 70, 50); g.fillRect(px + pw2 * 0.62, py + ph2 * 0.7, 80, 46);
    g.fillStyle = '#c0261d'; const sx2 = px + pw2 * 0.42 + 13, sy2 = py + ph2 * 0.55 + 11;
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 9 : 22; g.lineTo(sx2 + Math.cos(a) * rr, sy2 + Math.sin(a) * rr); } g.closePath(); g.fill();
    g.fillStyle = tinte; g.font = `13px ${SANS}`; g.textAlign = 'left'; g.fillText('Rathaus', px + pw2 * 0.15, py + ph2 * 0.18 - 6); g.fillText('Weender Str.', px + pw2 * 0.42 + 30, py + 24);
    g.textAlign = 'center';
    z.zeilen.slice(0, 3).forEach((t, i) => textZeile(g, '• ' + t, w / 2, 470 + i * 32, w - 40, 24, (p) => `${p}px ${SANS}`));
    if (z.zeilen[3]) {
      // überklebt: gelber Streifen schräg über der Uhrzeit, mit Filzstift
      g.save(); g.translate(w / 2 + 20, 170); g.rotate(-0.12);
      g.fillStyle = '#f2d64b'; g.fillRect(-150, -30, 300, 56);
      g.fillStyle = '#16161a'; textZeile(g, z.zeilen[3], 0, 12, 280, 34, (p) => `bold ${p}px ${HAND}`); g.restore();
    }
  } else if (z.sorte === 'uni') {
    g.fillStyle = '#1e2f5a'; g.fillRect(0, 0, w, 10);
    g.fillStyle = tinte; g.textAlign = 'left';
    textZeile(g, 'Universität Göttingen', 20, 42, w - 40, 22, (p) => `bold ${p}px Georgia, serif`);
    textZeile(g, z.zeilen[0], 20, 66, w - 40, 15, (p) => `${p}px ${SANS}`);
    g.fillRect(20, 76, w - 40, 1.5);
    g.textAlign = 'center';
    const t = z.titel.split(' ');
    const zeilenT = t.length > 2 ? [t.slice(0, Math.ceil(t.length / 2)).join(' '), t.slice(Math.ceil(t.length / 2)).join(' ')] : [z.titel];
    zeilenT.forEach((x, i) => textZeile(g, x, w / 2, 140 + i * 44, w - 30, 40, (p) => `900 ${p}px ${SANS}`));
    z.zeilen.slice(1).forEach((x, i) => textZeile(g, x, w / 2, 250 + i * 30, w - 30, 21, (p) => `${p}px ${SANS}`));
    g.font = `13px ${SANS}`; g.fillText('Das Dekanat', w / 2, h - 30);
    if (r() < 0.45) { g.save(); g.translate(w / 2, h - 70); g.rotate(-0.08); g.fillStyle = '#b3141a'; textZeile(g, r() < 0.5 ? 'NICHT REINGEHEN!' : 'Gilt auch für Profs!', 0, 0, w - 30, 30, (p) => `bold ${p}px ${HAND}`); g.restore(); }
  } else {
    g.fillStyle = '#1b1b4a';
    textZeile(g, z.titel, w / 2, 58, w - 16, 24, (p) => `bold ${p}px ${HAND}`);
    z.zeilen.forEach((t, i) => textZeile(g, t, w / 2, 96 + i * 28, w - 16, 22, (p) => `${p}px ${HAND}`));
  }
  altern(g, w, h, r);
  g.restore(); // clip
  // Klebeband an den Ecken (nicht an der abgerissenen Kante)
  const band = Math.min(w, h) * 0.32;
  if (!abgerissen) { klebeband(g, band * 0.35, band * 0.25, band, -0.6); if (r() < 0.7) klebeband(g, w - band * 0.35, band * 0.25, band, 0.6); }
  if (r() < 0.5) klebeband(g, w - band * 0.35, h - band * 0.25, band, -0.5);
  g.restore();
}

function spray(g: CanvasRenderingContext2D, z: Zettel, pw: number, ph: number, r: () => number) {
  const farbe = z.zeilen[0] || '#1a1a1a';
  const pfeilB = z.pfeil === 'runter' ? ph * 0.55 : 0;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const worte = z.titel.split(' ');
  // Umbruch: so teilen, dass die längste Zeile möglichst kurz ist (größere, lesbare Buchstaben)
  let zeilen = [z.titel];
  if (worte.length > 2 && z.titel.length > 14) for (let i = 1, best = Infinity; i < worte.length; i++) {
    const a = worte.slice(0, i).join(' '), b = worte.slice(i).join(' '), l = Math.max(a.length, b.length);
    if (l < best) { best = l; zeilen = [a, b]; }
  }
  const bB = pw - pfeilB - 10, zh = (ph - 10) / zeilen.length;
  g.fillStyle = farbe; // kein Sprühnebel per Schatten: der Alpha-Schnitt macht ihn hart, die Buchstaben liefen zu
  zeilen.forEach((t, i) => {
    const p = passendePx(t, bB, Math.floor(zh * 0.8), 8, SPRUEH, 0.07);
    g.font = SPRUEH(p); (g as { letterSpacing?: string }).letterSpacing = `${p * 0.07}px`;
    g.fillText(t, 5 + bB / 2, 5 + zh * (i + 0.5));
    // Läufer
    const tb = breiteJePx(t, SPRUEH, 0.07) * p;
    for (let k = 0; k < 4; k++) if (r() < 0.6) { const x = 5 + bB / 2 - tb / 2 + r() * tb, y = 5 + zh * (i + 0.5) + p * 0.35; g.fillRect(x, y, Math.max(1, p * 0.05), p * (0.2 + r() * 0.5)); }
  });
  if (pfeilB) {
    // Pfeil nach unten (Keller) – nie seitlich
    const x = pw - pfeilB / 2 - 4, sw = Math.max(3, pfeilB * 0.16);
    g.fillRect(x - sw / 2, ph * 0.08, sw, ph * 0.6);
    g.beginPath(); g.moveTo(x - pfeilB * 0.42, ph * 0.6); g.lineTo(x + pfeilB * 0.42, ph * 0.6); g.lineTo(x, ph * 0.95); g.closePath(); g.fill();
  }
  (g as { letterSpacing?: string }).letterSpacing = '0px';
  // verblasst/abgewaschen: Löcher in der Farbe
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 22; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.45})`; g.beginPath(); g.arc(r() * pw, r() * ph, 1 + r() * ph * 0.025, 0, Math.PI * 2); g.fill(); }
  g.globalCompositeOperation = 'source-over';
}

const ZUG = (p: number) => `bold ${p}px "Segoe Script", "Marker Felt", "Brush Script MT", "Dancing Script", cursive`;
const BLASE = (p: number) => `900 ${p}px "Arial Rounded MT Bold", "Comic Sans MS", "Arial Black", Roboto, ${SANS}`;
/** Läufer: Lack, der unter der Schrift herabrinnt (rund auslaufend) */
function laeufer(g: CanvasRenderingContext2D, x: number, y: number, l: number, d: number) {
  g.lineWidth = d; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + l); g.stroke();
}
/** Graffiti an Ladenfronten. Harte Kanten statt Nebel: der Alpha-Schnitt kennt keine halbe Deckung */
function graffitiMalen(g: CanvasRenderingContext2D, z: Zettel, pw: number, ph: number, r: () => number) {
  const [stil, f1, f2] = z.zeilen;
  if (stil === 'spruch') { spray(g, { ...z, zeilen: [f1] }, pw, ph, r); return; }
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (stil === 'zug') {
    // Namenszug: schräge Schreibschrift, Unterstrich in einem Schwung, ein paar Tropfen
    const px = passendePx(z.titel, pw * 0.84, ph * 0.72, 6, ZUG), tb = breiteJePx(z.titel, ZUG) * px, x0 = (pw - tb) / 2, y = ph * 0.43;
    g.fillStyle = g.strokeStyle = f1; g.font = ZUG(px);
    g.lineWidth = Math.max(1, px * 0.045);
    g.fillText(z.titel, pw / 2, y); g.strokeText(z.titel, pw / 2, y); // Strich etwas fetter: Sprühkopf statt Feder
    g.lineCap = 'round'; g.lineWidth = Math.max(1.5, px * 0.075);
    g.beginPath(); g.moveTo(x0 + tb * 0.98, ph * 0.74); g.quadraticCurveTo(pw / 2, ph * 0.72, x0, ph * 0.86); g.quadraticCurveTo(x0 + tb * 0.3, ph * 0.8, x0 + tb * 0.62, ph * 0.88); g.stroke();
    for (let i = 0; i < 2; i++) laeufer(g, x0 + tb * (0.1 + 0.5 * r()), ph * 0.8, ph * (0.04 + r() * 0.1), Math.max(1, px * 0.04));
  } else {
    // runde Buchstaben, einzeln gekippt und ineinandergeschoben: Umriss, Füllung mit Farbband, Glanzstrich
    const zeichen = [...z.titel], rand = ph * 0.075, eng = 0.9;
    const bj = zeichen.map((c) => breiteJePx(c, BLASE)), summe = bj.reduce((a, b) => a + b, 0) * eng;
    const px = Math.max(6, Math.floor(Math.min(ph * 0.78, (pw - rand * 3) / summe)));
    g.font = BLASE(px);
    let x = (pw - summe * px) / 2;
    const lage = zeichen.map((c, i) => { const m = x + (bj[i] * eng * px) / 2; x += bj[i] * eng * px; return { c, x: m, y: ph * 0.5 + (r() - 0.5) * ph * 0.09, w: (r() - 0.5) * 0.22 }; });
    const je = (f: (c: string) => void) => { for (const l of lage) { g.save(); g.translate(l.x, l.y); g.rotate(l.w); f(l.c); g.restore(); } };
    g.strokeStyle = f2; g.fillStyle = f2; g.lineWidth = rand * 2;
    for (let i = 0; i < 3; i++) if (r() < 0.7) laeufer(g, lage[Math.floor(r() * lage.length)].x, ph * 0.72, ph * (0.1 + r() * 0.12), Math.max(1, ph * 0.025));
    g.lineWidth = rand * 2; je((c) => g.strokeText(c, 0, 0));
    const gr = g.createLinearGradient(0, -px * 0.4, 0, px * 0.4); gr.addColorStop(0, '#f6f3ea'); gr.addColorStop(0.42, f1); gr.addColorStop(1, f1);
    g.fillStyle = gr; je((c) => g.fillText(c, 0, 0));
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(1, px * 0.035); g.lineCap = 'round';
    je(() => { g.beginPath(); g.moveTo(-px * 0.16, -px * 0.27); g.lineTo(-px * 0.05, -px * 0.31); g.stroke(); });
  }
  g.restore();
}

// ---------------------------------------------------------------------------------------------------------------------------
// Mesh je Kachel
// ---------------------------------------------------------------------------------------------------------------------------

/** Material: Papier matt, Alpha-Schnitt für eingerissene Ränder; Wandlöcher der Verstecke (WANDLOCH) schneiden mit */
function aushangMaterial(tex: THREE.Texture, schatten: boolean) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.93, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.customProgramCacheKey = () => `aushang1-${schatten ? 1 : 0}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLochN = WANDLOCH.zahl; sh.uniforms.uLochA = WANDLOCH.a; sh.uniforms.uLochB = WANDLOCH.b;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAusW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvAusW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAusW; uniform int uLochN; uniform vec4 uLochA[6]; uniform vec4 uLochB[6];')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
for (int li = 0; li < 6; li++) { if (li >= uLochN) break; vec3 ld = vAusW - uLochA[li].xyz;
  if (abs(ld.y) < uLochB[li].z && abs(dot(ld.xz, uLochB[li].xy)) < 0.4 && abs(dot(ld.xz, vec2(-uLochB[li].y, uLochB[li].x))) < uLochA[li].w) discard; }`);
  };
  return imLaternenlicht(m); // nachts wie Wände und Figuren vom Laternenlicht getroffen
}

const istGraffito = (z: Zettel) => z.sorte === 'graffiti';
interface Zelle { z: Zettel; x: number; y: number; w: number; h: number }
/**
 * Platz im Atlas (Regal-Packen: Zeilen gleicher Höhe). Gleiche Graffiti (Art, Text, Farbe) teilen sich eine Zelle – ihr Seitenverhältnis
 * hängt nur am Text. Passt nicht alles unter die Grenze, sinkt die Auflösung der ganzen Kachel in kleinen Schritten; weggelassen wird
 * nichts (bis 23.12. brach das Packen bei 2048 px ab: am PC fehlten 47 von 92 Zetteln der Kachel 3_5).
 */
export function aushangAtlas(zettel: Zettel[], pxm: number, breite: number): { plaetze: Zelle[]; zellen: Zelle[]; hoehe: number; pxm: number } {
  const grenze = breite >= 1024 ? 3072 : 2048;
  const gruppen = new Map<string, Zettel>(), schluessel = (z: Zettel, i: number) => (istGraffito(z) ? `${z.zeilen[0]}|${z.titel}|${z.zeilen[1]}` : `${i}`);
  zettel.forEach((z, i) => { const k = schluessel(z, i), g = gruppen.get(k); if (!g || z.h > g.h) gruppen.set(k, z); });
  const sortiert = [...gruppen].sort((a, b) => b[1].h - a[1].h);
  for (let dichte = pxm; ; dichte *= 0.93) {
    const je = new Map<string, Zelle>();
    let x = 0, y = 0, zeileH = 0;
    for (const [k, z] of sortiert) {
      const d = dichte * (z.sorte === 'spray' ? 0.8 : istGraffito(z) ? (pxm > 200 ? 0.42 : 0.5) : 1);
      const w = Math.min(breite - 4, Math.max(8, Math.round(z.b * d))), h = Math.max(8, Math.round(z.h * d));
      if (x + w + 2 > breite) { x = 0; y += zeileH + 2; zeileH = 0; }
      je.set(k, { z, x, y, w, h }); x += w + 2; zeileH = Math.max(zeileH, h);
    }
    const hoehe = y + zeileH + 2;
    if (hoehe <= grenze || dichte < 20) return { plaetze: zettel.map((z, i) => ({ ...je.get(schluessel(z, i))!, z })), zellen: [...je.values()], hoehe, pxm: dichte };
  }
}

/** Atlas und Mesh für die Zettel einer Kachel. pxm: Pixel je Meter (Papier), Sprühschrift mit 80 % davon */
export function aushangMesh(zettel: Zettel[], pxm: number, breite: number, schatten: boolean): THREE.Mesh | null {
  const g = aushangMeshSchritte(zettel, pxm, breite, schatten);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

/** wie aushangMesh, aber das Malen in Zeitscheiben */
export function* aushangMeshSchritte(zettel: Zettel[], pxm: number, breite: number, schatten: boolean): Generator<void, THREE.Mesh | null, void> {
  if (!zettel.length || typeof document === 'undefined') return null;
  const { plaetze: pl, zellen, hoehe } = aushangAtlas(zettel, pxm, breite);
  const c = document.createElement('canvas'); c.width = breite; c.height = hoehe;
  const g = c.getContext('2d')!;
  let ts = performance.now();
  for (const p of zellen) {
    malen(g, p.z, p.x, p.y, p.w, p.h);
    if (performance.now() - ts > SCHRITT_MS.budget) { yield; ts = performance.now(); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const p of pl) {
    const z = p.z, ab = z.sorte === 'spray' || istGraffito(z) ? 0.006 : 0.012 + z.schicht * 0.004;
    const co = Math.cos(z.kipp), si = Math.sin(z.kipp);
    const ecken: [number, number, number, number][] = [[-1, -1, p.x, p.y + p.h], [1, -1, p.x + p.w, p.y + p.h], [1, 1, p.x + p.w, p.y], [-1, 1, p.x, p.y]];
    const n0 = pos.length / 3;
    for (const [sx, sy, tu, tv] of ecken) {
      const lx = (sx * z.b) / 2, ly = (sy * z.h) / 2, ru = lx * co - ly * si, rv = lx * si + ly * co;
      pos.push(z.x + z.rx * ru + z.nx * ab, z.y + rv, z.z + z.rz * ru + z.nz * ab);
      nor.push(z.nx, 0, z.nz);
      uv.push(tu / breite, 1 - tv / hoehe);
    }
    idx.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, aushangMaterial(tex, schatten));
  m.castShadow = false; m.receiveShadow = schatten; m.name = 'aushang';
  m.raycast = () => {}; // Zielen, Treffer und Kamera-Kollision sehen die Zettel nicht
  m.userData.zettel = zettel.filter((z) => !istGraffito(z));
  m.userData.graffiti = zettel.filter(istGraffito);
  return m;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Laufzeit: Kacheln aus stadt.gruppe abholen
// ---------------------------------------------------------------------------------------------------------------------------

interface KachelEintrag { name: string; cx: number; cy: number; mesh: THREE.Mesh | null; fertig: boolean; wand: THREE.Mesh | null }
type Arbeit = { g: THREE.Object3D; k: KachelEintrag; schritte: Generator<void, THREE.Mesh | null, void>; t: number };

/** Zettel an den Kacheln der Stadt: je Kachel ein Mesh, gebaut wenn die Kachel nah ist, höchstens eine je Aufruf */
export class Aushaenge {
  readonly gruppe = new THREE.Group();
  private kacheln = new Map<THREE.Object3D, KachelEintrag>();
  private daten: { schilder: SchildDaten[]; fahnen: FahneDaten[] } | null = null;
  private radius: number; private dichte: number; private pxm: number; private breite: number;
  /** Bauzeit je Kachel (ms, Summe der Schritte) und längster Einzelschritt – für die Probe */
  readonly bauzeit: number[] = [];
  langsterSchritt = 0;
  private arbeit: Arbeit | null = null;
  private suchZeit = 0;
  private offen = true;

  constructor(private stadtGruppe: THREE.Group, private um: Omit<Umfeld, 'schilder' | 'fahnen'>, private opt: { handy: boolean; onboard: boolean; schatten: boolean }) {
    this.gruppe.name = 'aushaenge';
    // Handy: nur nahe Kacheln, weniger Gruppen, halbe Auflösung; Onboard dazwischen
    this.radius = opt.handy ? 170 : opt.onboard ? 230 : 320;
    this.dichte = opt.handy ? 0.6 : 1;
    this.pxm = opt.handy ? 180 : opt.onboard ? 260 : 360;
    this.breite = opt.handy ? 512 : 1024;
    schriftenVorladen();
    const lade = <T,>(p: string) => fetch(p, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() as Promise<T[]> : [])).catch(() => [] as T[]);
    Promise.all([lade<SchildDaten>('welt/schilder.json'), lade<FahneDaten>('welt/fahnen.json')]).then(([schilder, fahnen]) => { this.daten = { schilder, fahnen }; });
    (globalThis as { aushaenge?: Aushaenge }).aushaenge = this;
  }

  /** jedes Bild aufrufen; Kamera in Datenkoordinaten. Rechnet höchstens einen kurzen Schritt (SCHRITT_MS) je Bild */
  aktualisieren(kx: number, ky: number, dt: number) {
    if (!this.daten) return;
    if (this.arbeit) { this.weiter(this.arbeit); return; }
    this.suchZeit -= dt;
    if (this.suchZeit > 0) return;
    this.suchZeit = 0.25;
    for (const g of this.stadtGruppe.children) {
      if (this.kacheln.has(g)) continue;
      const wand = g.children.find((m): m is THREE.Mesh => (m as THREE.Mesh).isMesh && Array.isArray((m as THREE.Mesh).material) && !!(m as THREE.Mesh).geometry.getAttribute('fass')) ?? null;
      const bs = wand?.geometry.boundingSphere;
      if (!wand || !bs || wand.geometry.getAttribute('position').count < 30) { this.kacheln.set(g, { name: '', cx: 0, cy: 0, mesh: null, fertig: true, wand: null }); continue; }
      const i = Math.floor((bs.center.x - RASTER.x0) / KACHEL), j = Math.floor((-bs.center.z - RASTER.y0) / KACHEL);
      this.kacheln.set(g, { name: kachelName(i, j), cx: RASTER.x0 + (i + 0.5) * KACHEL, cy: RASTER.y0 + (j + 0.5) * KACHEL, mesh: null, fertig: false, wand });
    }
    let bauen: KachelEintrag | null = null, bd = Infinity;
    this.offen = false;
    for (const [g, k] of this.kacheln) {
      if (!g.parent) { // Kachel entladen
        if (k.mesh) { this.gruppe.remove(k.mesh); k.mesh.geometry.dispose(); const m = k.mesh.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); }
        this.kacheln.delete(g); continue;
      }
      if (!k.wand) continue;
      const d = Math.max(Math.abs(k.cx - kx), Math.abs(k.cy - ky)) - KACHEL / 2;
      if (k.mesh) k.mesh.visible = d < this.radius;
      if (!k.fertig && d < this.radius) { this.offen = true; if (d < bd) { bd = d; bauen = k; } }
    }
    if (bauen) {
      const [g] = [...this.kacheln].find(([, k]) => k === bauen)!;
      bauen.fertig = true;
      this.arbeit = { g, k: bauen, schritte: this.bauen(bauen), t: 0 };
      this.weiter(this.arbeit);
    }
  }

  private weiter(a: Arbeit) {
    const t0 = performance.now();
    if (!a.g.parent) { this.arbeit = null; return; } // Kachel inzwischen entladen
    const r = a.schritte.next();
    const ms = performance.now() - t0;
    a.t += ms; this.langsterSchritt = Math.max(this.langsterSchritt, ms);
    if (!r.done) return;
    this.arbeit = null;
    this.bauzeit.push(a.t);
    const m = r.value;
    if (m) { m.userData.kachel = a.k.name; a.k.mesh = m; this.gruppe.add(m); }
  }

  private *bauen(k: KachelEintrag): Generator<void, THREE.Mesh | null, void> {
    const geo = k.wand!.geometry, idx = geo.index;
    if (!idx) return null;
    const wd: WandDaten = {
      pos: geo.getAttribute('position').array as ArrayLike<number>, nor: geo.getAttribute('normal').array as ArrayLike<number>,
      fass: geo.getAttribute('fass').array as ArrayLike<number>, stil: geo.getAttribute('stil').array as ArrayLike<number>,
      art: geo.getAttribute('art').array as ArrayLike<number>, idx: idx.array as ArrayLike<number>,
    };
    const { zettel, graffiti } = yield* wandschriftSchritte(wd, { ...this.um, ...this.daten! }, { dichte: this.dichte }, true);
    yield;
    return yield* aushangMeshSchritte([...zettel, ...graffiti], this.pxm, this.breite, this.opt.schatten);
  }

  /** für werkzeug/proben/aushang.cjs: Ziel, Kamera und Materialien aus dem three der Seite (einmal angelegt) */
  private werkzeug: { ziel: THREE.WebGLRenderTarget; kamera: THREE.OrthographicCamera; fremd: THREE.Material; weiss: THREE.Material; farbe: THREE.Color; strahl: THREE.Raycaster } | null = null;
  probeWerkzeug() {
    return this.werkzeug ??= {
      ziel: new THREE.WebGLRenderTarget(16, 16, { depthBuffer: true }), kamera: new THREE.OrthographicCamera(),
      fremd: new THREE.MeshBasicMaterial({ color: 0xff00ff }), weiss: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), farbe: new THREE.Color(), strahl: new THREE.Raycaster(),
    };
  }

  /** wird gerade noch gerechnet? (Probe wartet darauf) */
  get beschaeftigt() { return !!this.arbeit || this.offen; }

  /** alle gebauten Zettel (für die Probe) */
  alle(): Zettel[] {
    const aus: Zettel[] = [];
    for (const k of this.kacheln.values()) if (k.mesh) aus.push(...(k.mesh.userData.zettel as Zettel[]));
    return aus;
  }

  /** alle gebauten Graffiti – getrennt, weil sie anders als Zettel auf Schaufensterglas liegen dürfen */
  alleGraffiti(): Zettel[] {
    const aus: Zettel[] = [];
    for (const k of this.kacheln.values()) if (k.mesh) aus.push(...(k.mesh.userData.graffiti as Zettel[]));
    return aus;
  }
}
