// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/moebelbild.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Möbel zeichnen: jedes Stück aus mehreren Quadern mit Farbe je Ecke, ein Netz je Haus.
// Gebaut nur für Häuser in der Nähe, weiter weg wieder abgebaut.
import { ausstattung } from './innendeko.ts';
import { Stift, barhocker, fensterDahinter, flasche, form, kennstueck, kleidungsstueck, ladenart, type Ladenart } from './moebelformen.ts';
import * as THREE from 'three';
import { KAT, type Haeuser, type Kasten } from '../../../raid-kern/src/haeuser.ts';
import { imLaternenlicht } from './laternen.ts';

type Farbe = [number, number, number];
const hex = (h: number): Farbe => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const HOLZ = [0x8a6240, 0x6b4a30, 0xb08a60, 0x4a3524, 0xc9a77c, 0x5d4636, 0x9b7653, 0x3c2a1e].map(hex);
const STOFF = [0x6d7b8c, 0x8c5a4a, 0x4f6b52, 0x7a6a8c, 0xa08a6a, 0x3f4a5c, 0x9c4f4f, 0x58606a].map(hex);
const WEISS = hex(0xe8e6e0), GRAU = hex(0x9a9c9e), DUNKEL = hex(0x2a2c2e), METALL = hex(0xb8bcc0), GLAS = hex(0x9fc4d4), SCHWARZ = hex(0x151617);
/** Tapetentöne wie im Innenwand-Shader (stadt.ts) */
const TAPETE = [[0.62, 0.56, 0.44], [0.5, 0.56, 0.48], [0.6, 0.52, 0.48], [0.46, 0.5, 0.56], [0.66, 0.62, 0.52], [0.58, 0.58, 0.56]]
  .map(([r, g, b]) => hex((Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255)));
/** Kühlware: Milch, Joghurt, Käse, Wurst, Flaschen */
const KUEHLWARE = [0xf4f4f0, 0xe8eef6, 0xf2e6a0, 0xd84a3a, 0x3a7bd8, 0x48a858, 0xf0c8c0, 0xc89070].map(hex);
/** Krustenfarben: hell bis dunkel gebacken */
const KRUSTE = [0xb8783a, 0xa0622c, 0xc88c48, 0x8a5224, 0xd8a458].map(hex);
/** Brotlaib: vier Lagen nach Ellipsenprofil (Wölbung), Länge l längs, Breite bb, Höhe hh; Kruste oben etwas heller */
type Wulst = (a: number, c: number, w: number, t: number, z0: number, h: number, f: Farbe) => void;
function laib(W: Wulst, a: number, c: number, l: number, bb: number, z0: number, hh: number, f: Farbe) { W(a, c, l, bb, z0, hh, f); }
const WARE = [0xd84a3a, 0x3a7bd8, 0xe8c040, 0x48a858, 0xe88a30, 0xf0f0e8, 0x8a4ab8, 0x30a0a0, 0xc05080, 0x7a5a3a].map(hex);

/** Tapetenton wie im Innenwand-Shader (stadt.ts): wahl = fract(s·13,7 + kat·0,31), Schwellen 0,2/0,4/0,55/0,7/0,85 → Index in TAPETE */
function tapetenWahl(s: number, kat: number) {
  const w = (s * 13.7 + kat * 0.31) % 1;
  return w < 0.2 ? 0 : w < 0.4 ? 1 : w < 0.55 ? 2 : w < 0.7 ? 3 : w < 0.85 ? 4 : 5;
}

/** Muster der Trennwand wie an den Außenwänden desselben Hauses (stadt.ts): 2 Tapete, 3 Streifentapete (nur Wohnungen), 4 Fliesen bis 1,4 m */
export function trennwandMuster(kat: number, stil?: number) {
  if (kat === KAT.WOHNUNG) return stil !== undefined && ((stil / 255) * 5.3) % 1 > 0.5 ? 3 : 2;
  return kat === KAT.GASTRO || kat === KAT.BAECKER || kat === KAT.ARZT || kat === KAT.APOTHEKE ? 4 : 2;
}

/** Unter dieser Dicke (m) zeichnet quader die schmalen Stirnflächen nicht: Papier, Etiketten, Bildlagen – man sieht sie aus keinem Winkel */
const HAUCH = 0.005;
/** Kleinteile unter dieser Größe (m) fehlen in der groben Stufe: Griffe, Knöpfe, Etiketten, Splitter – auf Entfernung unter einem Pixel */
const KLEIN = 0.08;

export class Bauer {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  /** je Ecke Lage auf der Fläche in m (längs der Faser, quer) und halbe Flächenmaße – für Maserung und Kanten im Shader; 0 = keine */
  fl: number[] = [];
  /** Fußbodenhöhe des Hauses: Wandmuster zählen ihre Höhe von hier */
  boden = 0;
  /** grob (23.12.): Stufe für Häuser weiter weg – Körper als Quader, Drehteile und Wülste mit weniger Ecken, Kleinteile weg.
   *  Gleicher Bauweg wie fein (gleiche Zufallszüge), nur die Grundformen sparen; Möbelumriss und -höhe bleiben */
  constructor(readonly grob = false) {}
  /** Quader in Daten-Koordinaten: Mitte (x,y), Richtung (ux,uy), Breite w, Tiefe t, z0..z1 */
  /** muster 1 = Lochwand (Shader stanzt ein 2,5-cm-Lochraster mit Plattenfugen, keine Zusatzdreiecke),
   *  2/3/4 = Trennwand wie die Außenwände in stadt.ts: Tapete, Streifentapete, Fliesen bis 1,4 m */
  quader(x: number, y: number, ux: number, uy: number, w: number, t: number, z0: number, z1: number, c: Farbe, hell = 1, muster = 0) {
    if (this.grob && Math.max(w, t, z1 - z0) < KLEIN) return;
    const px = -uy, py = ux, hw = w / 2, ht = t / 2, flach = z1 - z0 < HAUCH;
    const P = (a: number, b: number, z: number) => [x + ux * a * hw + px * b * ht, y + uy * a * hw + py * b * ht, z];
    // Windung je Fläche gegen den Uhrzeigersinn von außen (Three: Vorderseite). Die vier Seitenflächen waren bis 11.12. falsch
    // herum gewickelt: man sah bei allen Möbelquadern die Innenseiten der hinteren Flächen (am Türsturz als helle Streifen sichtbar)
    const seite = (p: number[][], n: number[], k = 1, dreh = true) => {
      const b = this.pos.length / 3;
      const l1 = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]) / 2, l2 = Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]) / 2;
      for (const [q, r] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (muster > 1) this.fl.push(q * l1 + (z0 + z1) / 2 - this.boden, r * l2, -0.45, muster - 2); else if (muster) this.fl.push(q * l1, r * l2, -0.25, 0); else if (l1 >= l2) this.fl.push(q * l1, r * l2, l1, l2); else this.fl.push(r * l2, q * l1, l2, l1);
      for (const q of p) { this.pos.push(q[0], q[2], -q[1]); this.nor.push(n[0], n[2], -n[1]); this.col.push(c[0] * hell * k, c[1] * hell * k, c[2] * hell * k); }
      if (dreh) this.idx.push(b, b + 2, b + 1, b, b + 3, b + 2); else this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    // Flächen, die schmaler als HAUCH sind (Stirnseiten von Papier, Etiketten, Bildlagen), fallen weg: 23.12., je Blatt 10 → 4–6 Dreiecke
    if (w >= HAUCH && t >= HAUCH) seite([P(-1, -1, z1), P(1, -1, z1), P(1, 1, z1), P(-1, 1, z1)], [0, 0, 1], 1.05, false);
    if (w >= HAUCH && !flach) seite([P(-1, -1, z0), P(-1, -1, z1), P(1, -1, z1), P(1, -1, z0)], [-px, -py, 0]);
    if (w >= HAUCH && !flach) seite([P(1, 1, z0), P(1, 1, z1), P(-1, 1, z1), P(-1, 1, z0)], [px, py, 0]);
    if (t >= HAUCH && !flach) seite([P(-1, 1, z0), P(-1, 1, z1), P(-1, -1, z1), P(-1, -1, z0)], [-ux, -uy, 0], 0.92);
    if (t >= HAUCH && !flach) seite([P(1, -1, z0), P(1, -1, z1), P(1, 1, z1), P(1, 1, z0)], [ux, uy, 0], 0.92);
  }
  /** Körper mit gebrochenen Kanten: gleiche 24 Ecken wie ein Quader, die Fasen liegen zwischen den Flächennormalen und wirken dadurch rund.
   *  bauch wölbt die Oberseite, stoff schaltet im Shader Gewebe statt Holz ein. Eine Unterseite gibt es nicht (sieht man nie) */
  koerper(x: number, y: number, ux: number, uy: number, w: number, t: number, z0: number, z1: number, c: Farbe, hell = 1, r = 0.012, bauch = 0, stoff = false) {
    // grob: Fase und Wölbung sieht man auf Entfernung nicht – Quader (10 statt 30 Dreiecke), Helligkeit wie die Seiten des Körpers
    if (this.grob) { this.quader(x, y, ux, uy, w, t, z0, z1 + bauch * 0.5, c, hell * 0.97); return; }
    // fein: winzige Teile (Griffe, Leisten unter 3 cm in zwei Richtungen) als Quader – die Fase wäre dort kleiner als ein Pixel
    if (r <= 0.006 && [w, t, z1 - z0].filter((d) => d < 0.03).length >= 2) { this.quader(x, y, ux, uy, w, t, z0, z1, c, hell); return; }
    const hw = w / 2, ht = t / 2, hz = (z1 - z0) / 2, mz = (z0 + z1) / 2, basis = this.pos.length / 3, saat = (Math.abs(x * 7.3 + y * 3.1 + z0) * 10) % 50;
    r = Math.min(r, hw * 0.48, ht * 0.48, hz * 0.48);
    const ecke = (a: number, b: number, q: number, na: number, nb: number, nq: number, k: number, u: number, v: number, l1: number, l2: number) => {
      this.pos.push(x + ux * a - uy * b, mz + q, -(y + uy * a + ux * b)); this.nor.push(ux * na - uy * nb, nq, -(uy * na + ux * nb));
      this.col.push(c[0] * k, c[1] * k, c[2] * k);
      if (stoff) this.fl.push(u, v, -1, saat); else if (l1 >= l2) this.fl.push(u, v, l1, l2); else this.fl.push(v, u, l2, l1);
    };
    const kipp = bauch > 0 ? 0.3 : 0, nk = Math.hypot(kipp, kipp, 1);
    for (let i = 0; i < 8; i++) {
      const sa = i & 4 ? 1 : -1, sb = i & 2 ? 1 : -1, sz = i & 1 ? 1 : -1, unten = stoff && sz < 0 ? 0.78 : 1;
      ecke(sa * hw, sb * (ht - r), sz * (hz - r), sa, 0, 0, hell * 0.92 * unten, sb * ht, sz * hz, ht, hz);
      ecke(sa * (hw - r), sb * ht, sz * (hz - r), 0, sb, 0, hell * unten, sa * hw, sz * hz, hw, hz);
      ecke(sa * (hw - r), sb * (ht - r), sz * hz, (sa * kipp) / nk, (sb * kipp) / nk, sz / nk, hell * 1.05 * unten, sa * hw, sb * ht, hw, ht);
    }
    const I = (sa: number, sb: number, sz: number, ax: number) => basis + ((sa > 0 ? 4 : 0) + (sb > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + ax;
    // d = −1/+1: Umlaufsinn, damit die Vorderseite außen liegt
    const drei = (a: number, b: number, e: number, d: number) => { if (d > 0) this.idx.push(a, b, e); else this.idx.push(a, e, b); };
    const vier = (a: number, b: number, e: number, f: number, d: number) => { drei(a, b, e, d); drei(a, e, f, d); };
    for (const v of [-1, 1]) {
      vier(I(v, -1, -1, 0), I(v, 1, -1, 0), I(v, 1, 1, 0), I(v, -1, 1, 0), v);
      vier(I(-1, v, -1, 1), I(-1, v, 1, 1), I(1, v, 1, 1), I(1, v, -1, 1), v);
      for (const u of [-1, 1]) {
        vier(I(u, v, -1, 0), I(u, v, -1, 1), I(u, v, 1, 1), I(u, v, 1, 0), u * v); // senkrechte Kanten
        drei(I(u, v, 1, 0), I(u, v, 1, 1), I(u, v, 1, 2), u * v);                  // obere Ecken
      }
      vier(I(v, -1, 1, 0), I(v, 1, 1, 0), I(v, 1, 1, 2), I(v, -1, 1, 2), v);       // obere Kanten
      vier(I(-1, v, 1, 1), I(-1, v, 1, 2), I(1, v, 1, 2), I(1, v, 1, 1), v);
    }
    if (bauch > 0) {
      const m = this.pos.length / 3; ecke(0, 0, hz + bauch, 0, 0, 1, hell * 1.1, 0, 0, hw, ht);
      drei(m, I(-1, -1, 1, 2), I(1, -1, 1, 2), 1); drei(m, I(1, -1, 1, 2), I(1, 1, 1, 2), 1); drei(m, I(1, 1, 1, 2), I(-1, 1, 1, 2), 1); drei(m, I(-1, 1, 1, 2), I(-1, -1, 1, 2), 1);
    } else vier(I(-1, -1, 1, 2), I(1, -1, 1, 2), I(1, 1, 1, 2), I(-1, 1, 1, 2), 1);
  }
  /** Drehteil um die Senkrechte: Profil [Radius, Höhe über z] von unten nach oben, oben geschlossen */
  dreh(x: number, y: number, z: number, profil: [number, number][], c: Farbe, hell = 1, n = 8) {
    if (this.grob) { // grob: halbe Eckenzahl (mind. 4), Knäufe und Füßchen unter KLEIN fallen weg
      let rm = 0; for (const [r] of profil) rm = Math.max(rm, r);
      if (rm * 2 < KLEIN && profil[profil.length - 1][1] - profil[0][1] < KLEIN) return;
      n = Math.max(4, Math.round(n / 2));
    }
    const basis = this.pos.length / 3, m = profil.length;
    for (let i = 0; i < m; i++) {
      const [r, h] = profil[i], v = profil[Math.max(0, i - 1)], q = profil[Math.min(m - 1, i + 1)], dr = q[0] - v[0], dh = q[1] - v[1], l = Math.hypot(dr, dh) || 1;
      for (let j = 0; j <= n; j++) { const w = (j / n) * Math.PI * 2, k = Math.cos(w), s = Math.sin(w); this.pos.push(x + k * r, z + h, -(y + s * r)); this.nor.push((k * dh) / l, -dr / l, (-s * dh) / l); this.col.push(c[0] * hell, c[1] * hell, c[2] * hell); this.fl.push(0, 0, 0, 0); }
    }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a = basis + i * (n + 1) + j, b = a + n + 1; this.idx.push(a, a + 1, b + 1, a, b + 1, b); }
    const [r, h] = profil[m - 1], d = this.pos.length / 3;
    for (let j = 0; j < n; j++) { const w = (j / n) * Math.PI * 2; this.pos.push(x + Math.cos(w) * r, z + h, -(y + Math.sin(w) * r)); this.nor.push(0, 1, 0); this.col.push(c[0] * hell * 1.05, c[1] * hell * 1.05, c[2] * hell * 1.05); this.fl.push(0, 0, 0, 0); }
    for (let j = 1; j < n - 1; j++) this.idx.push(d, d + j, d + j + 1);
  }
  /** alles ab Ecke „ab“ um 90° in Richtung (dx, dy) umwerfen, Drehachse am Boden durch (x, y, z) */
  kippen(ab: number, x: number, y: number, z: number, dx: number, dy: number) {
    const P = this.pos, N = this.nor;
    for (let i = ab * 3; i < P.length; i += 3) {
      const rx = P[i] - x, ry = -P[i + 2] - y, d = rx * dx + ry * dy, h = P[i + 1] - z;
      P[i] += dx * (h - d); P[i + 2] -= dy * (h - d); P[i + 1] = z - d;
      const nd = N[i] * dx - N[i + 2] * dy, nz = N[i + 1];
      N[i] += dx * (nz - nd); N[i + 2] -= dy * (nz - nd); N[i + 1] = -nd;
    }
  }
  /** Halbes Ellipsoid (Brotlaib, Brötchen): Mitte (x,y), Richtung (ux,uy), Länge w, Breite t, Boden z0, Höhe h; 6×4 Segmente */
  wulst(x: number, y: number, ux: number, uy: number, w: number, t: number, z0: number, h: number, c: Farbe, hell = 1, kerben = false, mehl = 0, nl = 6, nq = 4) {
    // grob: 4×2 statt 6×4 Felder (16 statt 48 Dreiecke); die Einschnitte der Laibe liegen dann auf Ring 2 (Mitte), Mehl bleibt
    const NL = this.grob ? 4 : nl, NQ = this.grob ? 2 : nq, px = -uy, py = ux, hw = w / 2, ht = t / 2, b = this.pos.length / 3;
    for (let i = 0; i < (NL + 1) * (NQ + 1) * 4; i++) this.fl.push(0);
    for (let i = 0; i <= NL; i++) {
      const phi = -Math.PI / 2 + (Math.PI * i) / NL, sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= NQ; j++) {
        const th = (Math.PI * j) / NQ, ct = Math.cos(th), st = Math.sin(th);
        const a = hw * sp, q = ht * cp * ct, z = z0 + h * cp * st;
        let nx = sp / hw, nq = (cp * ct) / ht, nz = (cp * st) / h;
        const nl = Math.hypot(nx, nq, nz) || 1; nx /= nl; nq /= nl; nz /= nl;
        const wx = x + ux * a + px * q, wy = y + uy * a + py * q;
        this.pos.push(wx, z, -wy);
        this.nor.push(ux * nx + px * nq, nz, -(uy * nx + py * nq));
        const k = hell * (0.85 + 0.2 * st); // Kruste oben heller
        // zwei Einschnitte: oben auf den Ringen 2 und 4 aufgerissene helle Krume, Ring 3 dazwischen bleibt Kruste
        if (kerben && !this.grob && (i === 2 || i === 4) && j >= 1 && j <= 3) this.col.push(0.9 * hell, 0.78 * hell, 0.55 * hell);
        else if (mehl > 0) { const m = mehl * st * st * st; this.col.push((c[0] * k) * (1 - m) + 0.9 * m, (c[1] * k) * (1 - m) + 0.87 * m, (c[2] * k) * (1 - m) + 0.82 * m); } // Mehlstaub oben
        else this.col.push(c[0] * k, c[1] * k, c[2] * k);
      }
    }
    for (let i = 0; i < NL; i++) for (let j = 0; j < NQ; j++) {
      const p0 = b + i * (NQ + 1) + j, p1 = p0 + NQ + 1;
      this.idx.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1); // außen gegen den Uhrzeigersinn (vorher falsch herum: man sah nur die Innenseite der hinteren Hälfte)
    }
  }
  /** Netz aus m Ringen zu je n Punkten (Stoffbahnen, Figuren, Rohre): P = x, y, z je Punkt, Ringe von unten nach oben und gegen den
   *  Uhrzeigersinn; K = Helligkeit je Punkt (Faltentäler dunkler). Normalen aus den Nachbarn, dadurch weich */
  netz(P: number[], K: number[], m: number, n: number, c: Farbe, hell = 1, stoff = false) {
    const basis = this.pos.length / 3, saat = (Math.abs(P[0] * 7.3 + P[1] * 3.1 + P[2]) * 10) % 50;
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
      const q = (i * n + j) * 3, l = (i * n + (j + n - 1) % n) * 3, r = (i * n + (j + 1) % n) * 3, u = (Math.max(0, i - 1) * n + j) * 3, o = (Math.min(m - 1, i + 1) * n + j) * 3;
      const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[o] - P[u], by = P[o + 1] - P[u + 1], bz = P[o + 2] - P[u + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const ln = Math.hypot(nx, ny, nz);
      if (ln > 1e-12) { nx /= ln; ny /= ln; nz /= ln; } else { nx = 0; ny = 0; nz = 1; }
      const k = hell * K[i * n + j];
      this.pos.push(P[q], P[q + 2], -P[q + 1]); this.nor.push(nx, nz, -ny); this.col.push(c[0] * k, c[1] * k, c[2] * k);
      if (stoff) this.fl.push(P[q] + P[q + 1], P[q + 2], -1, saat); else this.fl.push(0, 0, 0, 0);
    }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a = basis + i * n + j, b = basis + i * n + (j + 1) % n; this.idx.push(a, b, b + n, a, b + n, a + n); }
  }
  /** Glassplitter: unregelmäßiges flaches Dreieck, Normale leicht verkippt (glitzert je nach Blickwinkel), Glasfarbe (Shader erkennt sie) */
  splitter(x: number, y: number, z: number, gr: number, w: number, kipp: [number, number]) {
    if (this.grob) return;
    const b = this.pos.length / 3;
    for (let i = 0; i < 12; i++) this.fl.push(0);
    for (let i = 0; i < 3; i++) {
      const a = w + (i * 2 * Math.PI) / 3 + (i === 1 ? 0.5 : -0.2) * (kipp[0] + 0.5), r = gr * (i === 0 ? 1.0 : 0.35 + 0.3 * Math.abs(kipp[1]));
      this.pos.push(x + Math.cos(a) * r, z, -(y + Math.sin(a) * r));
      const nx = kipp[0] * 0.35, ny = kipp[1] * 0.35, nl = Math.hypot(nx, ny, 1);
      this.nor.push(nx / nl, 1 / nl, -ny / nl);
      this.col.push(SPLITTER[0], SPLITTER[1], SPLITTER[2]);
    }
    this.idx.push(b, b + 1, b + 2); // gegen den Uhrzeigersinn von oben = Vorderseite
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    while (this.fl.length < (this.pos.length / 3) * 4) this.fl.push(0);
    g.setAttribute('flaeche', new THREE.Float32BufferAttribute(this.fl, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** Ware je Ladenart: Farben und Maße (Breite, Höhe in m) – damit man ohne Schild sieht, was für ein Laden es ist */
interface Sortiment { farben: Farbe[]; b: [number, number]; h: [number, number]; tief: number; stapel?: boolean }
const SORTIMENT: Record<string, Sortiment> = {
  supermarkt: { farben: WARE, b: [0.08, 0.3], h: [0.12, 0.34], tief: 0.42 },
  elektronik: { farben: [0x1a1b1d, 0x26292d, 0x34383d, 0xdcdcdc, 0x1d3f7a, 0x8a8f96].map(hex), b: [0.25, 0.55], h: [0.2, 0.38], tief: 0.6 },
  baecker: { farben: [0xb8783a, 0xa0622c, 0xc88c48, 0x8a5224, 0xd8a458, 0x9a5a2a].map(hex), // Krustentöne (vorher blasse Sortimentsfarben)
    b: [0.18, 0.34], h: [0.07, 0.13], tief: 0.5 },
  apotheke: { farben: [0xf2f2f0, 0xe2eaf2, 0xd6e6d6, 0xf2dcdc, 0xffffff, 0xd8e4ec].map(hex), b: [0.05, 0.12], h: [0.08, 0.16], tief: 0.35 },
  kleidung: { farben: STOFF, b: [0.3, 0.42], h: [0.05, 0.09], tief: 0.6, stapel: true },
  flaschen: { farben: [0x2f5a2a, 0x5a3412, 0xc8d8c8, 0x1e3a24, 0x8a5a1a, 0xd8c070].map(hex), b: [0.06, 0.09], h: [0.26, 0.34], tief: 0.3 },
  friseur: { farben: [0xf4f4f4, 0x1a1a1a, 0xe880a8, 0x30a0a0, 0xd8b040, 0x9060c0].map(hex), b: [0.05, 0.09], h: [0.14, 0.24], tief: 0.3 },
  ordner: { farben: [0x1d3f7a, 0x1a1a1a, 0x8a8f96, 0xa02a2a, 0x2a6a3a, 0xd8d0c0].map(hex), b: [0.06, 0.08], h: [0.3, 0.32], tief: 0.85 },
  buecher: { farben: [...HOLZ, ...STOFF, ...WARE.slice(0, 4)], b: [0.03, 0.07], h: [0.2, 0.3], tief: 0.8 },
};
function sortiment(kat: number): Sortiment {
  switch (kat) {
    case KAT.SUPERMARKT: return SORTIMENT.supermarkt;
    case KAT.ELEKTRONIK: return SORTIMENT.elektronik;
    case KAT.BAECKER: return SORTIMENT.baecker;
    case KAT.APOTHEKE: return SORTIMENT.apotheke;
    case KAT.KLEIDUNG: return SORTIMENT.kleidung;
    case KAT.GASTRO: case KAT.KNEIPE: case KAT.RATSKELLER: case KAT.WIRTSHAUS: case KAT.THEATER: return SORTIMENT.flaschen;
    case KAT.FRISEUR: return SORTIMENT.friseur;
    case KAT.BANK: case KAT.BUERO: case KAT.ARZT: case KAT.ZENTRALE: return SORTIMENT.ordner;
    case KAT.SCHULE: case KAT.BIBLIOTHEK: return SORTIMENT.buecher;
    case KAT.WOHNUNG: return SORTIMENT.buecher;
    default: return SORTIMENT.supermarkt;
  }
}
/** Anteil leerer Fächer: geplündert */
const LUECKE = 0.42;

function zufallAus(saat: number) { let s = (saat * 48271) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** Ein Möbelstück aus Quadern. (x,y) Mitte, u Breitenrichtung, p = nach vorn (vom Wandrücken weg) */
/** umlauf: Drehsinn des Hausrings (+1 gegen den Uhrzeiger) – Wandmöbel stehen mit der Vorderseite auf c = umlauf (haeuser.ts, „nach innen“) */
function stueck(b: Bauer, k: Kasten, z: number, zufall: () => number, kat: number, kunde?: [number, number], tapete?: number, umlauf?: number, sorte = 0, haus?: { hs: Haeuser; h: number; kaesten: Kasten[] }, laden?: Ladenart) {
  if (kat === KAT.LADEN && sorte === 4 && k.art === 'regal') return; // Fahrradladen: dort steht ein Rad (raeder.ts, haupt.ts)
  const { x, y, ux, uy, w, t, h } = k;
  const px = -uy, py = ux;
  // Kundenseite (zur Ladentür) entlang der Tiefe: +1/−1; Personal steht auf der anderen Seite (Geldlade, Bildschirme)
  const ks = kunde ? Math.sign((kunde[0] - x) * px + (kunde[1] - y) * py) || 1 : 1, ps = -ks;
  if (haus && laden) kennstueck(b, haus.hs, haus.h, k, laden, umlauf ?? 1, ks); // 23.12.: eigenes Stück je Ladenart, zieht nicht am Hauszufall
  if (haus && form(b, haus.hs, haus.h, k, haus.kaesten, kat, umlauf ?? 1, ks)) return;
  const at = (a: number, c: number) => [x + ux * a + px * c, y + uy * a + py * c];
  const Q = (a: number, c: number, ww: number, tt: number, z0: number, z1: number, f: Farbe, hell = 1, muster = 0) => { const [qx, qy] = at(a, c); b.quader(qx, qy, ux, uy, ww, tt, z + z0, z + z1, f, hell, muster); };
  // Körper mit gebrochenen Kanten (23.12. für Regalrahmen, Kühlregal, Vitrine – vorher alles scharfkantige Quader)
  const K = (a: number, c: number, ww: number, tt: number, z0: number, z1: number, f: Farbe, hell = 1, r = 0.012) => { const [qx, qy] = at(a, c); b.koerper(qx, qy, ux, uy, ww, tt, z + z0, z + z1, f, hell, r); };
  const S = new Stift(b, x, y, z, ux, uy);
  const W: Wulst = (a, c, ww, tt, z0, hh, f) => {
    // Laibe (nicht Brötchen): zwei helle Einschnitte quer über den Rücken (Eckfarben der Ringe bei -½ und +½ der Länge)
    // Mehlstaub auf etwa jedem dritten Laib, nach Lage gestreut (nicht aus dem Zufallsstrom, Beute-Folge bleibt gleich)
    const [qx, qy] = at(a, c), hm = Math.abs(Math.sin(qx * 12.9898 + qy * 78.233) * 43758.5453) % 1;
    b.wulst(qx, qy, ux, uy, ww, tt, z + z0, hh, f, 1, ww > 0.11 && hh > 0.06, hm < 0.35 ? 0.4 + hm : 0);
  };
  // Wirtshaus (Junkernschänke): Tische, Stühle, Schränke aus dunkler Eiche wie Dielen und Vertäfelung (vorher helles Kiefernholz)
  const holz = kat === KAT.WIRTSHAUS ? hex(0x4a3020) : HOLZ[k.v % HOLZ.length], stoff = STOFF[k.v % STOFF.length];
  switch (k.art) {
    case 'regal': case 'gondel': {
      const gondel = k.art === 'gondel';
      // Gastro/Kneipe/Ratskeller: Wandregal als Rückbar (dunkles Holz, Spiegelrückwand, Flaschen mit Hals) – vorher Quader wie Bücher
      const bar = !gondel && (kat === KAT.THEATER || kat === KAT.GASTRO || kat === KAT.KNEIPE || kat === KAT.RATSKELLER || kat === KAT.WIRTSHAUS);
      const rahmen = gondel ? GRAU : bar ? HOLZ[(k.v + 5) % HOLZ.length].map((c) => c * 0.55) as Farbe : k.v % 2 && kat !== KAT.APOTHEKE ? holz : WEISS; // Apotheke immer weiß
      // Rückwand: Gondel mittig, Wandregal als dünne Platte auf der Wandseite (bis 11.12. ein voller Quader über die ganze Tiefe,
      // der nur wegen der falsch gewickelten Seitenflächen offen aussah)
      // 23.12.: Wandregal vor einem Fenster ohne Rückwand (und ohne Barspiegel) – das Fenster scheint zwischen den Böden durch, statt hinter einer Platte zu verschwinden
      const offen = !gondel && umlauf !== undefined && !!haus && fensterDahinter(haus.hs, haus.h, k, true);
      const loch = gondel || kat === KAT.SUPERMARKT && !k.lager ? 1 : 0; // Ladenregale: Lochwand statt glatter grauer Platte
      if (gondel) { Q(0, 0, w, 0.06, 0, h, rahmen, 1, loch); if (kat === KAT.SUPERMARKT && !k.lager) K(0, 0, Math.min(w - 0.2, 1.2), 0.03, h, h + 0.16, (k.v + Math.round(x + y)) % 3 ? hex(0xc8302a) : hex(0x2a6ab0), 1.05, 0.008); } // Kopfschild über der Gondel
      else if (offen) Q(0, -umlauf! * (t / 2 - 0.012), w, 0.024, h - 0.14, h - 0.03, rahmen, 0.85); // nur eine Blende oben
      else Q(0, umlauf === undefined ? 0 : -umlauf * (t / 2 - 0.012), w, umlauf === undefined ? 0.03 : 0.024, 0, h, rahmen, 0.85, loch);
      if (bar && umlauf !== undefined && !offen) Q(0, -umlauf * (t / 2 - 0.03), w - 0.1, 0.008, 0.45, h - 0.08, hex(0x7d8c94), 1.25); // Spiegel hinter den Flaschen
      if (gondel) Q(0, 0, w, t, h - 0.03, h, rahmen); else K(0, 0, w, t, h - 0.03, h, rahmen, 1, 0.008); // Deckplatte
      // Elektronik (13.12.): Flachbildfernseher an der Wand über dem Wandregal – Halter, schwarzer Rahmen, dunkles Glas; jeder dritte fehlt
      // (nur der Halter bleibt), jeder vierte gesprungen (helle Risslinien); Zufallsfolge unberührt (Lage aus k.v)
      if (kat === KAT.ELEKTRONIK && !gondel && umlauf !== undefined && h <= 2.1 && w > 0.9 && k.blind) { // nur an fensterlosen Wänden (vorher vor dem Schaufenster)
        const wand = -umlauf * (t / 2 - 0.012), tw = Math.min(w - 0.2, 1.2), th = tw * 0.56, z0 = h + 0.14, m = (k.v + Math.floor(Math.abs(k.x * 3.7 + k.y * 5.3))) % 12; // 13.12.: Lage einmischen – v ist je Haus gleich, sonst alle Fernseher eines Ladens gleich
        Q(0, wand + umlauf * 0.03, 0.2, 0.04, z0 + th * 0.3, z0 + th * 0.7, METALL);
        if (m % 3 !== 0) {
          Q(0, wand + umlauf * 0.06, tw, 0.035, z0, z0 + th, SCHWARZ);
          Q(0, wand + umlauf * 0.079, tw - 0.04, 0.004, z0 + 0.02, z0 + th - 0.02, m % 2 ? hex(0x1c2733) : hex(0x202a30), 1.4);
          if (m % 4 === 1) { // Sternbruch (13.12. neu): Einschlag versetzt, 5–7 Strahlen in Zufallswinkeln, 6–14 Glieder, dazu Ringstücke
            const hz = (n: number) => { const s = Math.sin(n * 12.9898 + k.x * 78.233 + k.y * 37.719) * 43758.5453; return s - Math.floor(s); };
            const cx = (hz(1) - 0.5) * tw * 0.5, cz = z0 + th * (0.3 + hz(2) * 0.25), c = wand + umlauf * 0.082, R = hex(0x8a949c);
            Q(cx, c, 0.035, 0.002, cz - 0.018, cz + 0.018, hex(0xb8c0c6), 1.2);
            const anz = 5 + Math.floor(hz(3) * 3);
            for (let s = 0; s < anz; s++) {
              let px = cx, pz = cz, w2 = ((s + hz(10 + s) * 0.7) / anz) * Math.PI * 2;
              const n = 6 + Math.floor(hz(20 + s) * 9);
              for (let i = 0; i < n; i++) {
                w2 += (hz(30 + s * 16 + i) - 0.5) * 0.6;
                const nx = px + Math.cos(w2) * 0.03, nz = pz + Math.sin(w2) * 0.03;
                if (Math.abs(nx) > tw / 2 - 0.03 || nz < z0 + 0.03 || nz > z0 + th - 0.03) break;
                Q((px + nx) / 2, c, Math.max(0.004, Math.abs(nx - px)), 0.002, Math.min(pz, nz) - 0.002, Math.max(pz, nz) + 0.002, R, 1.2);
                px = nx; pz = nz;
              }
              // Ringstück zwischen diesem und dem nächsten Strahl (Spinnennetz), nur bei manchen
              if (hz(50 + s) < 0.6) { const r = 0.05 + hz(60 + s) * 0.04, wa = w2; Q(cx + Math.cos(wa) * r, c, 0.035, 0.002, cz + Math.sin(wa) * r - 0.002, cz + Math.sin(wa) * r + 0.002, R, 1.2); }
            }
          }
        }
      }
      for (const sa of [-1, 1]) if (gondel) Q(sa * (w / 2 - 0.02), 0, 0.04, t, 0, h, rahmen); else K(sa * (w / 2 - 0.02), 0, 0.04, t, 0, h - 0.03, rahmen, 1, 0.008);
      // Apotheke: unten Schubladenschrank (Generalalphabet) bis 0,92 m, Fronten nur auf der Raumseite (Wandseite unsichtbar), mit Griff
      // und Namensschildchen; geplündert: ein Viertel herausgezogen, einzelne liegen davor am Boden. Darüber Sichtwahl-Böden.
      const apo = kat === KAT.APOTHEKE && !gondel, unten = apo ? 0.92 : 0;
      if (apo) {
        Q(0, 0, w - 0.06, t, 0, unten, WEISS, 0.95);
        const sp = Math.max(2, Math.round((w - 0.1) / 0.32)), sw = (w - 0.1) / sp, zeilen = 4, zh = (unten - 0.1) / zeilen;
        for (const seite of [-1, 1]) for (let i = 0; i < sp; i++) for (let j = 0; j < zeilen; j++) {
          const a = -w / 2 + 0.05 + sw * (i + 0.5), z0 = 0.08 + j * zh, raus = zufall() < 0.25 ? 0.12 + zufall() * 0.2 : 0;
          const c = seite * (t / 2 + raus / 2 + 0.005);
          if (umlauf !== undefined && seite !== umlauf) continue; // Wandseite: nichts bauen (Zufall trotzdem gezogen, Bild sonst gleich)
          if (raus) { // herausgezogene Lade: Boden und Seiten sichtbar, leer
            Q(a, seite * (t / 2 + raus / 2 - 0.01), sw - 0.05, raus, z0 + 0.01, z0 + 0.02, WEISS, 0.8);
            for (const s2 of [-1, 1]) Q(a + s2 * (sw / 2 - 0.035), seite * (t / 2 + raus / 2 - 0.01), 0.01, raus, z0 + 0.01, z0 + zh - 0.04, WEISS, 0.85);
          }
          Q(a, c + seite * raus / 2, sw - 0.02, 0.012, z0, z0 + zh - 0.02, WEISS, 1.08);
          Q(a, c + seite * (raus / 2 + 0.012), 0.08, 0.012, z0 + zh * 0.55, z0 + zh * 0.55 + 0.018, METALL);
          Q(a, c + seite * (raus / 2 + 0.008), 0.1, 0.006, z0 + zh * 0.25, z0 + zh * 0.25 + 0.035, hex(0xe8e2c8));
        }
        for (let n = Math.floor(zufall() * 3); n > 0; n--) { // Lade liegt umgedreht vor dem Schrank
          const a = (zufall() - 0.5) * w * 0.8, seite = umlauf ?? (zufall() < 0.5 ? -1 : 1), d2 = t / 2 + 0.3 + zufall() * 0.5;
          if (umlauf !== undefined) zufall();
          Q(a, seite * d2, sw - 0.04, 0.3, 0, 0.1, WEISS, 0.9);
        }
      }
      const boeden = Math.max(3, Math.floor((h - unten) / 0.42));
      for (let i = 0; i < boeden; i++) {
        const zb = unten + 0.08 + (i * (h - unten - 0.15)) / (boeden - 1);
        if (gondel) Q(0, 0, w - 0.06, t, zb, zb + 0.03, rahmen); else K(0, 0, w - 0.06, t - 0.01, zb, zb + 0.03, rahmen, 1, 0.006);
        if (kat === KAT.SUPERMARKT && !k.lager) for (const sg of gondel ? [-1, 1] : [umlauf ?? 1]) { Q(0, sg * (t / 2 + 0.004), w - 0.08, 0.008, zb - 0.012, zb + 0.032, WEISS, 1.05); for (let a = -w / 2 + 0.2; a < w / 2 - 0.1; a += 0.31) Q(a, sg * (t / 2 + 0.009), 0.07, 0.003, zb - 0.006, zb + 0.026, (Math.round(a * 10) + i) % 4 ? hex(0xf0e6b0) : hex(0xd03a2a)); }
        if (i === boeden - 1) continue;
        // Ware je Ladenart (Gondel beidseitig, Wandregal nur zur Raumseite – Zufall wird für beide Seiten gezogen); geplündert: ganze Abschnitte leer
        const so = sortiment(kat);
        for (const seite of [-1, 1]) {
          const weg = !gondel && umlauf !== undefined && seite !== umlauf;
          let a = -w / 2 + 0.08;
          while (a < w / 2 - 0.12) {
            const bw = so.b[0] + zufall() * (so.b[1] - so.b[0]), bh = so.h[0] + zufall() * (so.h[1] - so.h[0]);
            // leerer Abschnitt; im Lager (Gondel im sonstigen Laden, 13.12.) nur jede dritte Lücke – Lager wirkt sonst leergeräumt
            if (zufall() < (kat === KAT.SUPERMARKT && !k.lager ? 0.17 : LUECKE) && !((k.lager || gondel && kat !== KAT.SUPERMARKT && kat !== KAT.BIBLIOTHEK) && Math.floor(a * 7 + i) % 3 !== 0)) { a += bw * (2 + zufall() * 4); continue; }
            const f = so.farben[Math.floor(zufall() * so.farben.length)];
            if (weg) { if (kat !== KAT.BAECKER && so.stapel) zufall(); a += bw + (kat === KAT.BAECKER ? 0.02 : 0.005); continue; }
            if (kat === KAT.BAECKER) { laib(W, a + bw / 2, seite * t * 0.25, bw - 0.02, Math.min(t * so.tief, 0.14), zb + 0.03, Math.max(bh, 0.09), f); a += bw + 0.02; continue; } // Brotregal: Laibe
            if (bar) { flasche(new Stift(b, x, y, z, ux, uy), a + bw / 2, seite * t * 0.25, zb + 0.03, Math.min(t * so.tief, bw - 0.01) / 2, bh, f); a += bw + 0.005; continue; }
            if (kat === KAT.ELEKTRONIK && i >= boeden - 3 && bw > 0.36) { // Elektronik oben: Flachbildschirme auf Fuß statt Kartons
              const c0 = seite * t * 0.1, sh = Math.min(bw * 0.58, 0.36), z0 = zb + 0.06;
              Q(a + bw / 2, c0, 0.16, 0.12, zb + 0.03, z0, SCHWARZ); Q(a + bw / 2, c0, 0.04, 0.03, z0, z0 + 0.06, SCHWARZ);
              Q(a + bw / 2, c0, bw - 0.03, 0.03, z0 + 0.05, z0 + 0.05 + sh, SCHWARZ);
              Q(a + bw / 2, c0 + seite * 0.017, bw - 0.06, 0.004, z0 + 0.065, z0 + 0.035 + sh, f === SORTIMENT.elektronik.farben[4] ? hex(0x2a4a7a) : hex(0x1c2733), 1.4);
              a += bw + 0.005; continue;
            }
            if (k.lager || gondel && kat !== KAT.SUPERMARKT && kat !== KAT.BIBLIOTHEK) { // Lager großer Läden (13.12.): Gondeln und Wandregale im Lagerraum – braune Kartons mit Klebeband und Etikett
              const KARTON = [0x9a7448, 0xa8825a, 0x8a6a42, 0xb89468].map(hex), fi = Math.max(0, so.farben.indexOf(f)), kh = Math.max(0.22, bh), c0 = seite * t * 0.22;
              Q(a + bw / 2, c0, bw - 0.015, t * 0.42, zb + 0.03, zb + 0.03 + kh, KARTON[fi % KARTON.length], 1.0);
              Q(a + bw / 2, c0, 0.05, t * 0.43, zb + 0.03 + kh - 0.003, zb + 0.03 + kh + 0.002, hex(0xc8b490), 1.05);
              Q(a + bw / 2 - bw * 0.2, c0 + seite * t * 0.212, 0.08, 0.003, zb + 0.03 + kh * 0.45, zb + 0.03 + kh * 0.45 + 0.05, hex(0xe8e4da));
              a += bw + 0.005; continue;
            }
            if (kat === KAT.LADEN && (tapete !== undefined || sorte > 0)) {
              // Sonstige Läden je Haus eigenes Sortiment (11.12.; Wahl über die Tapete des Hauses, Zufallsfolge unverändert):
              // Schuhe paarweise, Bücher als Rückenreihe, Vasen/Deko; vorher überall dieselben bunten Kartons
              const fi = Math.max(0, so.farben.indexOf(f)), c0 = seite * t * 0.2, z0 = zb + 0.03, art = sorte > 0 ? sorte - 1 : tapete! % 3; // 13.12.: Sorte aus dem OSM-Ladentyp, sonst Tapete
              if (art === 0) {
                const LEDER = [0x3a2418, 0x6a4024, 0x1a1a1c, 0x9a6a3a, 0xd8d2c8, 0x7a1e22].map(hex), fl = LEDER[fi % LEDER.length];
                for (const dx of bw > 0.18 ? [-0.055, 0.055] : [0]) {
                  Q(a + bw / 2 + dx, c0, 0.09, 0.27, z0, z0 + 0.025, hex(0x2a2826));
                  Q(a + bw / 2 + dx, c0 - seite * 0.04, 0.085, 0.18, z0 + 0.025, z0 + 0.1, fl, 1.1);
                  Q(a + bw / 2 + dx, c0 + seite * 0.07, 0.075, 0.1, z0 + 0.025, z0 + 0.06, fl, 1.1);
                }
              } else if (art === 1) {
                const BUCH = [0x7a1e22, 0x1d3f7a, 0x2a5a32, 0xd8c8a0, 0x1a1a1c, 0xb8862a, 0x5a2a5a, 0xe8e4da].map(hex);
                const n = Math.max(1, Math.floor(bw / 0.045));
                for (let j = 0; j < n; j++) Q(a + (j + 0.5) * (bw / n), c0, bw / n - 0.004, Math.min(t * 0.6, 0.22), z0, z0 + 0.19 + ((j * 7 + fi) % 5) * 0.022, BUCH[(fi + j * 3) % BUCH.length], 1.05);
              } else if (art === 4) {
                // Optiker (13.12.): Brillen nebeneinander auf dem Boden – zwei Gläser im Rahmen, Steg, Bügel nach hinten
                const RAHMEN = [0x1a1a1c, 0x5a3a24, 0x9a9890, 0x7a1e22, 0x1d3f7a, 0xc8a060].map(hex);
                const np = Math.max(1, Math.floor(bw / 0.13)); // dicht an dicht wie beim Optiker (vorher 1–2 je Fach, Regale wirkten leer)
                for (let j = 0; j < np; j++) {
                  const dx = (j + 0.5) * (bw / np) - bw / 2, fr = RAHMEN[(fi + j * 3) % RAHMEN.length], m = a + bw / 2 + dx;
                  for (const s of [-0.03, 0.03]) { Q(m + s, c0, 0.05, 0.008, z0 + 0.025, z0 + 0.06, fr, 1.1); Q(m + s, c0, 0.036, 0.004, z0 + 0.03, z0 + 0.055, hex(0xb8d0d8), 1.3); }
                  Q(m, c0, 0.012, 0.008, z0 + 0.048, z0 + 0.056, fr);
                  for (const s of [-0.054, 0.054]) Q(m + s, c0 + seite * 0.06, 0.006, 0.12, z0 + 0.045, z0 + 0.053, fr);
                  Q(m, c0 + seite * 0.02, 0.1, 0.08, z0, z0 + 0.02, hex(0xe8e4da)); // Auflage
                }
              } else if (art === 6) {
                // Spielzeug (13.12.): bunte Kartons mit Sichtfenster, dazwischen Bälle und Teddys
                const BUNT = [0xd8303a, 0x1d6ad8, 0xe8c830, 0x2a9a4a, 0xe86a20, 0x8a4ad0].map(hex), fs = BUNT[fi % BUNT.length], wahl = (fi + Math.round(a * 10)) % 4;
                if (wahl === 0) { W(a + bw / 2, c0, 0.13, 0.13, z0, 0.13, BUNT[(fi + 2) % BUNT.length]); }
                else if (wahl === 1) { const tb = hex(0x9a6a3a); W(a + bw / 2, c0, 0.14, 0.11, z0, 0.12, tb); W(a + bw / 2, c0, 0.1, 0.09, z0 + 0.1, 0.09, tb); for (const s of [-0.04, 0.04]) W(a + bw / 2 + s, c0, 0.035, 0.03, z0 + 0.17, 0.035, tb); }
                else { const kb = Math.min(bw - 0.02, 0.24), kh = 0.12 + Math.min(bh, 0.3) * 0.6; Q(a + bw / 2, c0, kb, Math.min(t * 0.6, 0.16), z0, z0 + kh, fs, 1.1); Q(a + bw / 2, c0 - seite * Math.min(t * 0.3, 0.081), kb * 0.6, 0.003, z0 + kh * 0.3, z0 + kh * 0.8, hex(0xd8e8f0), 1.3); }
              } else if (art === 5) {
                // Blumenladen (13.12.): Topfpflanzen – Tontopf, Blattwerk, Blütenkopf
                const BLUETE = [0xd8304a, 0xf2e8d0, 0xe8b830, 0xc860a8, 0x8a5ad0, 0xf08a40].map(hex), fb = BLUETE[fi % BLUETE.length];
                const tb = Math.min(bw - 0.02, 0.14), ph = 0.1 + Math.min(bh, 0.3) * 0.5;
                Q(a + bw / 2, c0, tb, tb, z0, z0 + 0.1, hex(0xb0603a), 1.05);
                // drei Blattbüschel versetzt, darüber 4 kleine Blüten statt einer Kappe (erste Fassung wirkte wie Pilze)
                for (let j = 0; j < 3; j++) { const wj = j * 2.1 + fi; W(a + bw / 2 + Math.cos(wj) * tb * 0.25, c0 + Math.sin(wj) * tb * 0.2, tb * 0.55, tb * 0.5, z0 + 0.08, ph * (0.5 + j * 0.12), hex([0x3a6a2a, 0x2f5a24, 0x4a7a32][j])); }
                for (let j = 0; j < 4; j++) { const wj = j * 1.57 + fi * 0.7; W(a + bw / 2 + Math.cos(wj) * tb * 0.28, c0 + Math.sin(wj) * tb * 0.22, 0.045, 0.045, z0 + 0.06 + ph * (0.55 + (j % 2) * 0.12), 0.04, fb); }
              } else {
                const DEKO = [0xe8dcc8, 0x8ab0a8, 0xc87a5a, 0xf2f0ea, 0x4a6a8a, 0xd8b860].map(hex), fd = DEKO[fi % DEKO.length];
                const vb = Math.min(bw - 0.02, 0.15), vh = 0.12 + bh * 0.6;
                Q(a + bw / 2, c0, vb, vb, z0, z0 + vh * 0.75, fd, 1.15);
                Q(a + bw / 2, c0, vb * 0.75, vb * 0.75, z0 + vh * 0.75, z0 + vh * 0.85, fd, 1.15);
                Q(a + bw / 2, c0, vb * 0.45, vb * 0.45, z0 + vh * 0.85, z0 + vh, fd, 1.15);
              }
              a += bw + 0.005; continue;
            }
            const lagen = so.stapel ? 1 + Math.floor(zufall() * 4) : 1;
            if (so === SORTIMENT.buecher) { // Bücher (23.12.): Rücken mal vor, mal zurück, jedes zweite mit hellem Band oder Titelschild auf dem Rücken
              const q = Math.abs(Math.sin(a * 91.7 + zb * 13.3 + x * 3.1 + y * 7.7) * 43758.5) % 1, zh = Math.min(bh, 0.36), vor = (q - 0.5) * 0.03, cb = seite * (t * 0.25 + (t * so.tief) / 2 + vor);
              Q(a + bw / 2, seite * (t * 0.25 + vor), bw - 0.01, t * so.tief, zb + 0.03, zb + 0.03 + zh, f);
              if (q < 0.5) Q(a + bw / 2, cb + seite * 0.001, bw - 0.016, 0.002, zb + 0.03 + zh * (q < 0.25 ? 0.72 : 0.12), zb + 0.03 + zh * (q < 0.25 ? 0.8 : 0.2), q < 0.12 ? hex(0xc8a040) : hex(0xe8e0cc), 1.1);
            } else if (so.stapel) for (let l = 0; l < lagen && zb + 0.03 + l * bh < zb + 0.38; l++) S.P(a + bw / 2 + ((l * 7 + i) % 3 - 1) * 0.008, seite * t * 0.22, bw - 0.03, t * 0.5, zb + 0.031 + l * bh, zb + 0.03 + Math.min((l + 1) * bh, 0.36), f, 1.05 - l * 0.05, 0.024, 0.006); // gefaltet: runde Bruchkante, Stoff
            else for (let l = 0; l < lagen; l++) Q(a + bw / 2, seite * t * 0.25, bw - 0.01, t * so.tief, zb + 0.03 + l * bh, zb + 0.03 + Math.min((l + 1) * bh, 0.36), f, 1 - l * 0.04);
            a += bw + 0.005;
          }
        }
      }
      break;
    }
    case 'kuehl': {
      // offenes Kühlregal: Sockel, Dach mit Lichtleiste, Seitenwände, Mittelwand, Böden mit Kühlware (geplündert: Lücken),
      // Glastüren nur als Rahmen (Material ist undurchsichtig)
      // 23.12.: Sockel, Dach und Wangen mit gerundeten Kanten, dunkle Sockelblende, Preisleisten an den Böden, Ware als Flaschen,
      // Becher und Packungen (Form nach Lage, nicht aus dem Zufallsstrom) – vorher nur Quader
      K(0, 0, w, t - 0.04, 0.03, 0.15, METALL, 0.95, 0.02); Q(0, 0, w - 0.04, t - 0.1, 0, 0.03, SCHWARZ);
      K(0, 0, w, t, h - 0.15, h, METALL, 1, 0.035); Q(0, 0, w - 0.1, t - 0.1, h - 0.17, h - 0.15, WEISS, 1.6);
      for (const a of [-1, 1]) K(a * (w / 2 - 0.025), 0, 0.05, t, 0.15, h - 0.15, METALL, 0.97, 0.015);
      Q(0, 0, w - 0.08, 0.03, 0.15, h - 0.15, DUNKEL);
      const boeden = 4, bh = (h - 0.3) / boeden;
      for (let i = 0; i < boeden; i++) {
        const zb = 0.15 + i * bh;
        Q(0, 0, w - 0.08, t - 0.04, zb, zb + 0.02, METALL);
        for (const seite of [-1, 1]) if ((umlauf === undefined || seite === umlauf) && i > 0) Q(0, seite * (t / 2 - 0.025), w - 0.1, 0.006, zb - 0.012, zb + 0.028, WEISS, 1.05); // Preisleiste
        for (const seite of [-1, 1]) {
          const weg = umlauf !== undefined && seite !== umlauf; // Wandseite unsichtbar
          let a = -w / 2 + 0.06;
          while (a < w / 2 - 0.1) {
            const kw = 0.07 + zufall() * 0.08;
            if (zufall() < LUECKE) { a += kw * (2 + zufall() * 4); continue; }
            const f = KUEHLWARE[Math.floor(zufall() * KUEHLWARE.length)], kh = Math.min(bh - 0.06, 0.1 + zufall() * 0.18);
            if (!weg) {
              const q = Math.abs(Math.sin(a * 57.3 + zb * 21.7 + x * 3.1 + y * 7.7) * 43758.5) % 1, ac = a + kw / 2, cc = seite * t * 0.22, z0 = zb + 0.02, r = Math.min(kw - 0.008, 0.09) / 2;
              if (kh > 0.19 && q < 0.4) { // Flasche (Milch, Saft), sechseckig
                S.D(ac, cc, [[r, z0], [r, z0 + kh * 0.62], [r * 0.45, z0 + kh * 0.84], [r * 0.42, z0 + kh]], f, 1.1, 6);
              } else if (kh < 0.17 && q < 0.55) { // Becher (Joghurt), sechseckig, nach unten schmaler
                S.D(ac, cc, [[r * 0.78, z0], [r, z0 + Math.min(kh, 0.1)]], f, 1.1, 6);
              } else { // Packung mit Giebel (Milchkarton) bzw. Schale
                Q(ac, cc, kw - 0.008, t * 0.36, z0, z0 + kh * 0.9, f, 1.1);
                if (kh > 0.15) Q(ac, cc, kw - 0.012, 0.012, z0 + kh * 0.9, z0 + kh, f, 1.0);
              }
            }
            a += kw + 0.004;
          }
        }
      }
      for (const seite of [-1, 1]) if (umlauf === undefined || seite === umlauf) for (let i = 0; i <= 4; i++) K(-w / 2 + 0.02 + (i * (w - 0.04)) / 4, seite * (t / 2 - 0.015), 0.04, 0.03, 0.15, h - 0.15, METALL, 1, 0.01); // Türholme, Wandseite unsichtbar
      break;
    }
    case 'theke': case 'kasse':
      if (k.art === 'kasse') {
        Q(w * 0.25, 0, 0.35, 0.3, h, h + 0.18, SCHWARZ); Q(-w * 0.15, 0, w * 0.5, t * 0.6, h, h + 0.01, SCHWARZ);
        // geplündert: Geldlade aufgerissen und leer
        if (zufall() < 0.7) { Q(w * 0.25, ps * (t / 2 + 0.16), 0.38, 0.32, h - 0.16, h - 0.12, GRAU); for (const a of [-1, 1]) Q(w * 0.25 + a * 0.18, ps * (t / 2 + 0.16), 0.02, 0.32, h - 0.12, h - 0.04, GRAU); Q(w * 0.25, ps * (t / 2 + 0.31), 0.38, 0.02, h - 0.12, h - 0.04, GRAU); } // auf der Personalseite
      }
      else Q(w * 0.3, 0, 0.3, 0.25, h, h + 0.22, DUNKEL);
      if ((k.art === 'theke' || k.art === 'kasse') && kat === KAT.ELEKTRONIK && w > 1.0) {
        // Elektronik-Theke/Kasse (13.12.): Handy-Ständer an der Kundenkante (vor Kasse und Matte) – Sockel mit Sicherungskabel, Gerät hochkant; ausgeraubte Ständer leer
        const c0 = ks * (t / 2 - 0.07);
        for (let i = 0, a = -w / 2 + 0.15; a < w / 2 - 0.1; a += 0.22, i++) {
          Q(a, c0, 0.09, 0.09, h, h + 0.03, GRAU, 1.1);
          if ((k.v + i * 5) % 7 < 3) { Q(a + 0.03, c0 + ks * 0.05, 0.01, 0.1, h, h + 0.012, SCHWARZ); continue; } // nur Kabel
          Q(a, c0, 0.02, 0.03, h + 0.03, h + 0.09, METALL);
          Q(a, c0 - ks * 0.005, 0.075, 0.012, h + 0.08, h + 0.23, SCHWARZ);
          Q(a, c0 + ks * 0.002, 0.065, 0.002, h + 0.09, h + 0.22, hex(0x1d3f7a), 1.3);
        }
      }
      if (k.art === 'theke' && (kat === KAT.THEATER || kat === KAT.KNEIPE || kat === KAT.GASTRO || kat === KAT.RATSKELLER || kat === KAT.WIRTSHAUS) && w > 1.4) {
        // Zapfanlage (11.12.): Säule mit Querbalken, drei Hähne mit schwarzen Griffen, Tropfblech, Gläser auf der Personalseite
        const zx = -w * 0.18, zc = ps * t * 0.15;
        Q(zx, zc, 0.09, 0.09, h, h + 0.42, METALL, 1.2); Q(zx, zc, 0.5, 0.08, h + 0.36, h + 0.44, METALL, 1.2);
        for (const a of [-0.17, 0, 0.17]) {
          Q(zx + a, zc + ks * 0.06, 0.03, 0.06, h + 0.3, h + 0.36, METALL, 1.2);
          Q(zx + a, zc, 0.035, 0.035, h + 0.44, h + 0.6, SCHWARZ);
        }
        Q(zx, zc + ks * 0.08, 0.56, 0.16, h, h + 0.02, METALL, 0.9);
        for (const a of [0.12, 0.2, 0.28, 0.36]) Q(zx + a + 0.3, zc, 0.07, 0.07, h, h + 0.14, GLAS, 1.1);
        // Barhocker vor dem Tresen auf der Gästeseite (nur Bild, keine Kollision; dicht an der Front, damit sie nichts schneiden):
        // Metallfuß mit Tellerplatte und Fußring, Polster dunkel; einzelne fehlen oder liegen umgekippt (Lage aus k.v, Zufallsfolge bleibt)
        const n = Math.floor((w - 0.3) / 0.62), c0 = ks * (t / 2 + 0.24), sitz = h - 0.28;
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + 0.45 + i * 0.62, m = (k.v * 7 + i * 3) % 6;
          if (m === 0) continue;
          if (m === 1) { Q(x + 0.1, c0 + ks * 0.12, 0.05, sitz, 0.02, 0.07, METALL); Q(x + 0.1, c0 + ks * (0.12 + sitz / 2), 0.38, 0.06, 0, 0.38, SCHWARZ); continue; }
          barhocker(new Stift(b, ...(at(x, c0) as [number, number]), z, ux, uy), sitz, k.v % 2 ? hex(0x6a2a22) : hex(0x23262a));
        }
      }
      if (k.art === 'theke' && kat === KAT.BANK) {
        // Bankschalter: Trennscheibe auf dem Tresen (Metallpfosten alle ~0,8 m, Oberholm, Sprechschlitz), Scheiben teils
        // eingeschlagen (fehlen), dahinter Bildschirme; Front mit hellem Steinsockel
        Q(0, 0, w + 0.02, t + 0.02, 0, 0.12, hex(0xb8b2a6));
        const felder = Math.max(2, Math.round(w / 0.8)), fw = w / felder, oben = h + 0.95;
        for (let i = 0; i <= felder; i++) Q(-w / 2 + i * fw, 0, 0.04, 0.05, h, oben, METALL);
        Q(0, 0, w, 0.06, oben - 0.04, oben, METALL);
        for (let i = 0; i < felder; i++) {
          const a = -w / 2 + fw * (i + 0.5);
          Q(a, 0, fw - 0.04, 0.04, h, h + 0.05, METALL); // Durchreiche-Schale
          // Scheiben eingeschlagen (heile wären im Möbelmaterial undurchsichtig und wirkten wie eine dunkle Wand):
          // Reste oben und unten im Rahmen, verschieden hoch, Splitter auf dem Tresen
          const ro = 0.04 + zufall() * 0.14, ru = 0.03 + zufall() * 0.12, ab = (zufall() - 0.5) * fw * 0.4;
          Q(a, 0, fw - 0.06, 0.012, oben - 0.04 - ro, oben - 0.04, GLAS, 1.15);
          Q(a + ab * 0.5, 0, fw - 0.06 - Math.abs(ab), 0.012, h + 0.12, h + 0.12 + ru, GLAS, 1.15);
          for (let n = 0; n < 4; n++) { const [sx, sy] = at(a + (zufall() - 0.5) * fw, (zufall() - 0.5) * t * 0.8); b.splitter(sx, sy, z + h + 0.004, 0.03 + zufall() * 0.04, zufall() * 6.3, [zufall() * 2 - 1, zufall() * 2 - 1]); }
          Q(a, 0, 0.3, 0.02, h + 0.06, h + 0.12, DUNKEL); // Sprechschlitz/Durchreiche
          // Bildschirm hinter der Scheibe auf der Personalseite (Fuß + Platte)
          Q(a + 0.15, ps * t * 0.25, 0.08, 0.08, h, h + 0.12, DUNKEL); Q(a + 0.15, ps * t * 0.25, 0.46, 0.03, h + 0.12, h + 0.42, SCHWARZ);
        }
      }
      if (k.art === 'theke' && kat === KAT.BAECKER) {
        // Auslage: Scheiben eingeschlagen – nur Metallrahmen (Glas wäre im Material undurchsichtig und milchig),
        // darin ein paar übrig gebliebene Laibe und Brötchen, gestuft gewölbt statt Kästen
        const aw = w * 0.68, am = -w * 0.12, ah = h + 0.42;
        Q(am, 0, aw, t * 0.8, h, h + 0.04, METALL);
        for (const a of [-1, 1]) for (const c of [-1, 1]) Q(am + a * (aw / 2 - 0.015), c * (t * 0.39 - 0.015), 0.03, 0.03, h + 0.04, ah, METALL);
        for (const c of [-1, 1]) Q(am, c * (t * 0.39 - 0.015), aw, 0.03, ah - 0.03, ah, METALL);
        for (const a of [-1, 1]) Q(am + a * (aw / 2 - 0.015), 0, 0.03, t * 0.78, ah - 0.03, ah, METALL);
        Q(am, -t * 0.39, aw, 0.03, h + 0.04, h + 0.09, METALL);
        // Scherben der eingeschlagenen Scheiben in der Auslage und auf dem Boden davor (beide Seiten, vorn unbekannt)
        for (let n = 0; n < 10; n++) { const [sx, sy] = at(am + (zufall() - 0.5) * aw, (zufall() - 0.5) * t * 0.7); b.splitter(sx, sy, z + h + 0.045, 0.025 + zufall() * 0.04, zufall() * 6.3, [zufall() * 2 - 1, zufall() * 2 - 1]); }
        for (let n = 0; n < 12; n++) { const [sx, sy] = at(am + (zufall() - 0.5) * aw * 1.2, (zufall() < 0.5 ? -1 : 1) * (t / 2 + 0.08 + zufall() * 0.5)); b.splitter(sx, sy, z + 0.008, 0.03 + zufall() * 0.05, zufall() * 6.3, [zufall() * 2 - 1, zufall() * 2 - 1]); }
        for (let a = am - aw / 2 + 0.14; a < am + aw / 2 - 0.12; a += 0.2) {
          if (zufall() > 0.5) continue;
          const f = KRUSTE[Math.floor(zufall() * KRUSTE.length)], c = (zufall() - 0.5) * t * 0.35;
          if (zufall() < 0.6) laib(W, a, c, 0.24, 0.13, h + 0.04, 0.11, f);
          else for (const o of [-0.05, 0.05]) laib(W, a + o, c, 0.09, 0.08, h + 0.04, 0.06, f);
        }
      }
      break;
    case 'tisch': case 'schreibtisch':
      if (kat === KAT.ARZT && k.art === 'tisch') {
        // Wartezimmer (13.12.): niedriger heller Zeitschriftentisch, Zeitschriften aufgefächert, einige am Boden
        Q(0, 0, w, t, h - 0.03, h, hex(0xd8d2c4)); for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Q(a * (w / 2 - 0.04), c * (t / 2 - 0.04), 0.04, 0.04, 0, h - 0.03, METALL);
        const HEFT = [0xd8303a, 0x1d6ad8, 0xe8c830, 0xe8e4da, 0x2a9a4a, 0x8a4ad0].map(hex);
        for (let i = 0; i < 5; i++) { const a = (zufall() - 0.5) * (w - 0.3), c = (zufall() - 0.5) * (t - 0.25), q = zufall() < 0.5; Q(a, c, q ? 0.21 : 0.28, q ? 0.28 : 0.21, h + i * 0.004, h + i * 0.004 + 0.004, HEFT[i % HEFT.length], 1.05); }
        for (let i = 0; i < 2; i++) if (zufall() < 0.6) Q((zufall() - 0.5) * w * 1.6, (zufall() < 0.5 ? -1 : 1) * (t / 2 + 0.25 + zufall() * 0.3), 0.21, 0.28, 0, 0.004, HEFT[(i + 3) % HEFT.length]);
        break;
      }
      if (kat === KAT.ARZT && k.art === 'schreibtisch' && k.v % 2) {
        // Arztpraxis: jeder zweite Platz eine Untersuchungsliege (gleicher Umriss, Polster oben auf Tischhöhe, Beute liegt darauf)
        const MINT = hex(0x5e8f86);
        Q(0, 0, w * 0.5, t * 0.45, 0.04, h - 0.16, GRAU); Q(0, 0, w * 0.75, t * 0.8, 0, 0.04, METALL);
        Q(0, 0, w, t - 0.04, h - 0.16, h - 0.12, METALL);
        Q(-w * 0.1, 0, w * 0.8, t, h - 0.12, h, MINT, 1.1);
        Q(w * 0.4, 0, w * 0.2, t, h - 0.12, h + 0.16, MINT, 1.1);
        Q(-w * 0.06, 0, w * 0.82, t * 0.62, h, h + 0.006, WEISS, 1.3);
        Q(w / 2 - 0.05, 0, 0.1, t * 0.7, h + 0.16, h + 0.26, WEISS, 1.3);
        break;
      }
      Q(0, 0, w, t, h - 0.04, h, holz);
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Q(a * (w / 2 - 0.05), c * (t / 2 - 0.05), 0.05, 0.05, 0, h - 0.04, holz, 0.8);
      if (kat === KAT.ELEKTRONIK) {
        // Ausstellungstisch: aufgeklappte Laptops und Handys, ein Teil fehlt (geplündert)
        for (let a = -w / 2 + 0.3; a < w / 2 - 0.2; a += 0.5) {
          if (zufall() < 0.35) continue;
          Q(a, 0.05, 0.34, 0.24, h, h + 0.02, GRAU);
          Q(a, 0.17, 0.34, 0.015, h + 0.02, h + 0.25, SCHWARZ);
        }
        for (let a = -w / 2 + 0.2; a < w / 2; a += 0.3) if (zufall() < 0.5) Q(a, -t * 0.32, 0.08, 0.15, h, h + 0.01, SCHWARZ);
      } else if (kat === KAT.KLEIDUNG) {
        // gefaltete Stapel, teils umgeworfen
        for (let a = -w / 2 + 0.25; a < w / 2 - 0.2; a += 0.38) {
          const f = STOFF[Math.floor(zufall() * STOFF.length)], n = Math.floor(zufall() * 5);
          for (let l = 0; l < n; l++) S.P(a + (zufall() - 0.5) * 0.04, (zufall() - 0.5) * 0.15, 0.32, 0.26, h + l * 0.05, h + (l + 1) * 0.05, f, 1.05 - l * 0.03, 0.022, 0.006);
        }
      } else if (kat === KAT.LADEN) {
        // Auslagetisch passend zum Haus-Sortiment (wie die Regale): Bücherstapel, Schuhpaare oder Vasen; Lücken aus der Lage
        const hm = (n: number) => Math.abs(Math.sin(x * 12.9898 + y * 78.233 + n * 37.719) * 43758.5453) % 1, art = sorte > 0 ? sorte - 1 : (tapete ?? 0) % 3;
        const BUCH = [0x7a1e22, 0x1d3f7a, 0x2a5a32, 0xd8c8a0, 0x1a1a1c, 0xb8862a].map(hex), LEDER = [0x3a2418, 0x6a4024, 0x1a1a1c, 0x9a6a3a, 0xd8d2c8].map(hex);
        const DEKO = [0xe8dcc8, 0x8ab0a8, 0xc87a5a, 0xf2f0ea, 0x4a6a8a, 0xd8b860].map(hex);
        let n = 0;
        for (let a = -w / 2 + 0.22; a < w / 2 - 0.15; a += 0.3) for (const c of [-t * 0.22, t * 0.22]) {
          n++; if (hm(n) < 0.3) continue;
          if (art === 1) { const l = 1 + Math.floor(hm(n + 40) * 5); for (let j = 0; j < l; j++) Q(a + (hm(n + j) - 0.5) * 0.03, c, 0.2, 0.26, h + j * 0.035, h + (j + 1) * 0.035, BUCH[(n + j) % BUCH.length], 1.05); }
          else if (art === 0) { const f = LEDER[n % LEDER.length]; for (const o of [-0.05, 0.05]) { Q(a + o, c, 0.085, 0.26, h, h + 0.025, hex(0x2a2826)); Q(a + o, c - 0.04, 0.08, 0.16, h + 0.025, h + 0.1, f, 1.1); } }
          else if (art === 3) { const f = [0xd8303a, 0x1d3f7a, 0xf2f0ea, 0x1a1a1c, 0xe8b830][n % 5]; if (hm(n + 7) < 0.5) W(a, c, 0.22, 0.28, h, 0.15, hex(f)); else { Q(a, c, 0.22, 0.14, h, h + 0.08, hex(0xe8e4da)); Q(a, c + 0.071, 0.18, 0.002, h + 0.015, h + 0.065, hex(f)); } } // Fahrradladen: Helme und Schlauchkartons
          else if (art === 4) { const fr = [0x1a1a1c, 0x5a3a24, 0x9a9890, 0x7a1e22][n % 4]; for (const o of [-0.08, 0.08]) { for (const s of [-0.03, 0.03]) Q(a + o + s, c, 0.05, 0.008, h, h + 0.035, hex(fr), 1.1); for (const s of [-0.054, 0.054]) Q(a + o + s, c + 0.06, 0.006, 0.12, h, h + 0.008, hex(fr)); } }
          else if (art === 6) { const f = [0xd8303a, 0x1d6ad8, 0xe8c830, 0x2a9a4a, 0xe86a20][n % 5]; if (hm(n + 9) < 0.35) W(a, c, 0.14, 0.14, h, 0.14, hex(f)); else { const kh = 0.1 + hm(n + 11) * 0.15; Q(a, c, 0.24, 0.18, h, h + kh, hex(f), 1.1); Q(a, c - 0.091, 0.15, 0.003, h + kh * 0.25, h + kh * 0.8, hex(0xd8e8f0), 1.3); } } // Spielzeug
          else if (art === 5) { const fb = [0xd8304a, 0xf2e8d0, 0xe8b830, 0xc860a8][n % 4], ph = 0.22 + hm(n + 20) * 0.14; Q(a, c, 0.1, 0.1, h, h + 0.12, hex(0x5a6a70)); for (let j = 0; j < 3; j++) { const wj = j * 2.1 + n; W(a + Math.cos(wj) * 0.03, c + Math.sin(wj) * 0.03, 0.07, 0.07, h + 0.1, ph * (0.5 + j * 0.12), hex([0x3a6a2a, 0x2f5a24, 0x4a7a32][j])); } for (let j = 0; j < 5; j++) { const wj = j * 1.26 + n; W(a + Math.cos(wj) * 0.045, c + Math.sin(wj) * 0.045, 0.045, 0.045, h + 0.1 + ph * (0.5 + (j % 3) * 0.08), 0.045, hex(fb)); } }
          else { const f = DEKO[n % DEKO.length], vh = 0.14 + hm(n + 20) * 0.16; Q(a, c, 0.12, 0.12, h, h + vh * 0.8, f, 1.15); Q(a, c, 0.06, 0.06, h + vh * 0.8, h + vh, f, 1.15); }
        }
      }
      break;
    case 'wand':
      // Trennwand in Wohnungen: verputzt, Fußleiste
      // Farbe aus derselben Palette wie die Innenwand-Tapeten (stadt.ts), je Wohnung fest
      // (Fußleiste stand versehentlich im Kommentar und fehlte)
      {
        const tap = kat === KAT.WIRTSHAUS ? hex(0xd6ccb8) : TAPETE[tapete ?? k.v % TAPETE.length] as Farbe;
        const mu = trennwandMuster(kat, haus?.hs.stil?.[haus.h]);
        Q(0, 0, w, t, 0, h, tap, 1.6, mu); // Möbel-Material dämpft Streulicht stärker als der Wand-Shader
        if (kat === KAT.WIRTSHAUS) {
          // Wirtshaus-Stuben (11.12. abends): Eichenvertäfelung bis 1,25 m wie an den Außenwänden, Abschlussleiste, Felder
          const EICHE = hex(0x4a3020);
          Q(0, 0, w, t + 0.04, 0, 1.2, EICHE, 0.9); Q(0, 0, w, t + 0.07, 1.2, 1.27, hex(0x5c3c26), 1.0);
          for (let a = -w / 2 + 0.31; a < w / 2 - 0.2; a += 0.62) Q(a, 0, 0.04, t + 0.06, 0.12, 1.2, hex(0x3a2416), 0.9);
          break;
        }
        Q(0, 0, w, t + 0.03, 0, 0.09, hex(0x473d33), 0.8);
        // 11.12.: Trennwand war einfarbig flach – Schmutzrand über der Fußleiste, Bilder; Zufall aus der Lage (Beute-/Möbelfolge bleibt gleich)
        const hm = (n: number) => Math.abs(Math.sin(x * 12.9898 + y * 78.233 + n * 37.719) * 43758.5453) % 1;
        Q(0, 0, w - 0.01, t + 0.006, 0.09, 0.3 + hm(9) * 0.15, [tap[0] * 0.84, tap[1] * 0.82, tap[2] * 0.8], 1.6, mu);
        if (w > 1.3 && hm(1) < 0.6) {
          const seite = hm(2) < 0.5 ? 1 : -1, bw = 0.38 + hm(3) * 0.5, bh = bw * (0.65 + hm(4) * 0.55), mz = 1.5 + (hm(6) - 0.5) * 0.15;
          const a = (hm(5) - 0.5) * Math.max(0, w - bw - 0.4);
          const RAHMEN: Farbe[] = [hex(0x2a2220), hex(0x8a6a44), hex(0xd8d2c4), hex(0xb8963c)];
          const BILD: Farbe[] = [hex(0x5a7a8a), hex(0x8a6a4a), hex(0x6a8a5a), hex(0xb0a080), hex(0x7a5a6a), hex(0x3a4a5a)];
          Q(a, seite * (t / 2 + 0.012), bw, 0.024, mz - bh / 2, mz + bh / 2, RAHMEN[Math.floor(hm(7) * 4)], 1.2);
          Q(a, seite * (t / 2 + 0.026), bw - 0.07, 0.006, mz - bh / 2 + 0.035, mz + bh / 2 - 0.035, BILD[Math.floor(hm(8) * 6)], 1.3);
          // Bild mit Passepartout bei etwa jedem dritten
          if (hm(10) < 0.35) Q(a, seite * (t / 2 + 0.029), bw * 0.55, 0.004, mz - bh * 0.27, mz + bh * 0.27, BILD[Math.floor(hm(11) * 6)], 1.3);
        }
      }
      break;
    case 'stuhl': {
      {
        // Läden: Stühle um Auslagetische wirkten wie Kantine (11.12.) – gleicher Platz als Wühlkorb aus Draht mit Ware,
        // umgekippt (gleicher Zufallszug wie der Stuhl) liegt er auf der Seite und die Ware davor
        const um = zufall() < 0.3, hk = 0.62, ware = kat === KAT.KLEIDUNG ? STOFF : kat === KAT.ELEKTRONIK ? [SCHWARZ, GRAU, DUNKEL] : WARE;
        const fw = (n: number) => ware[Math.floor(Math.abs(Math.sin(k.x * 12.9898 + k.y * 78.233 + n * 37.719) * 43758.5453)) % ware.length];
        if (um) {
          Q(0, 0, w, 0.02, 0, w, METALL); Q(0, t / 2, w, 0.02, 0, w, METALL);
          for (const a of [-1, 1]) Q(a * (w / 2 - 0.01), t / 4, 0.02, t / 2, 0, w, METALL);
          if (kat === KAT.KLEIDUNG) for (let n = 0; n < 4; n++) S.N((n - 1.5) * 0.15, -t / 2 - 0.12 - (n % 2) * 0.14, 0.24, 0.2, 0, 0.08, fw(n), 1.05, n);
          else for (let n = 0; n < 4; n++) Q((n - 1.5) * 0.14, -t / 2 - 0.12 - (n % 2) * 0.12, 0.12, 0.1, 0, 0.07, fw(n), 1.05);
          break;
        }
        Q(0, 0, w, t, 0.08, 0.1, METALL);
        for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Q(a * (w / 2 - 0.01), c * (t / 2 - 0.01), 0.02, 0.02, 0, hk, METALL);
        for (const a of [-1, 1]) { Q(0, a * (t / 2 - 0.01), w, 0.02, hk - 0.02, hk, METALL); Q(a * (w / 2 - 0.01), 0, 0.02, t, hk - 0.02, hk, METALL); }
        for (const a of [-1, 1]) for (const zz of [0.25, 0.42]) { Q(0, a * (t / 2 - 0.01), w, 0.01, zz, zz + 0.01, METALL); Q(a * (w / 2 - 0.01), 0, 0.01, t, zz, zz + 0.01, METALL); }
        if (kat === KAT.KLEIDUNG) { Q(0, 0, w - 0.05, t - 0.05, 0.1, 0.4, fw(1), 0.55); for (let n = 0; n < 5; n++) S.N(((n % 3) - 1) * 0.1, (n < 3 ? -1 : 1) * 0.07, 0.24, 0.22, 0.38, 0.12 + (n % 2) * 0.06, fw(n), 1.05, n); }
        else for (let n = 0; n < 5; n++) Q(((n % 3) - 1) * 0.12, (n < 3 ? -1 : 1) * 0.08, 0.13, 0.14, 0.1, 0.1 + 0.3 + (n % 2) * 0.08, fw(n), 1.05);
        break;
      }
    }
    case 'schrank':
      {
        // Wirtshaus-Stube (11.12. abends): grüner Kachelofen statt Schrank – Unterbau bis 1,2 m (Beute liegt auf der Stufe),
        // schmalerer Aufsatz, Kranzgesims; Kachelfugen als dunkle Leisten, Sockel und Ofentür aus Gusseisen
        const KACHEL = hex(0x3f6a4e), FUGE = hex(0x24382a), GUSS = hex(0x2a2a2a), tu = t * 0.62;
        Q(0, 0, w + 0.06, t + 0.06, 0, 0.14, GUSS, 0.8);
        Q(0, 0, w, t, 0.14, 1.16, KACHEL, 1.1); Q(0, 0, w + 0.05, t + 0.05, 1.16, 1.2, KACHEL, 1.2);
        Q(0, 0, w * 0.8, tu, 1.2, h - 0.1, KACHEL, 1.1); Q(0, 0, w * 0.8 + 0.08, tu + 0.08, h - 0.1, h, KACHEL, 1.2);
        for (const sg of [-1, 1]) {
          for (let zz = 0.36; zz < 1.15; zz += 0.24) Q(0, sg * (t / 2 + 0.004), w - 0.02, 0.008, zz, zz + 0.02, FUGE, 0.9);
          for (let a = -w / 2 + 0.24; a < w / 2 - 0.1; a += 0.24) Q(a, sg * (t / 2 + 0.004), 0.02, 0.008, 0.14, 1.16, FUGE, 0.9);
          for (let zz = 1.44; zz < h - 0.12; zz += 0.24) Q(0, sg * (tu / 2 + 0.004), w * 0.8 - 0.02, 0.008, zz, zz + 0.02, FUGE, 0.9);
          for (let a = -w * 0.4 + 0.24; a < w * 0.4 - 0.1; a += 0.24) Q(a, sg * (tu / 2 + 0.004), 0.02, 0.008, 1.2, h - 0.1, FUGE, 0.9);
          Q(0, sg * (t / 2 + 0.012), 0.34, 0.02, 0.3, 0.6, GUSS, 0.8);
        }
        break;
      }
    case 'liege': {
      // Behandlungsliege (11.12.: vorher weißes Brett): Säulenfuß, mintgrünes Polster mit erhöhtem Kopfteil, Papierbahn und -rolle
      const MINT = hex(0x5e8f86);
      Q(0, 0, w * 0.55, t * 0.45, 0.04, 0.46, GRAU); Q(0, 0, w * 0.8, t * 0.8, 0, 0.04, METALL);
      Q(0, 0, w, t - 0.04, 0.46, 0.5, METALL);
      Q(-w * 0.12, 0, w * 0.76, t, 0.5, 0.62, MINT, 1.1);
      Q(w * 0.36, 0, w * 0.28, t, 0.5, 0.7, MINT, 1.1); Q(w * 0.43, 0, w * 0.14, t, 0.7, 0.8, MINT, 1.1);
      Q(-w * 0.08, 0, w * 0.82, t * 0.62, 0.62, 0.626, WEISS, 1.3);
      Q(w / 2 - 0.05, 0, 0.1, t * 0.7, 0.8, 0.9, WEISS, 1.3);
      break;
    }
    case 'vitrine':
    {
      // Sockel, darüber eingeschlagener Glaskasten: nur Metallkanten (ein Glasklotz wäre im Möbelmaterial undurchsichtig),
      // Scheibenreste unten im Rahmen, Splitter auf dem Auslageboden, wenige übrig gebliebene Stücke (Gold/Silber) auf Samt
      const zs = h * 0.55;
      // 23.12.: Sockel mit gerundeten Kanten, zurückgesetzter Fußleiste und Metallkante oben, Rahmen als runde Profile
      K(0, 0, w, t, 0.06, zs - 0.02, DUNKEL, 1, 0.02); Q(0, 0, w - 0.06, t - 0.06, 0, 0.06, SCHWARZ); K(0, 0, w + 0.01, t + 0.01, zs - 0.025, zs, METALL, 1.05, 0.008);
      Q(0, 0, w - 0.04, t - 0.04, zs, zs + 0.012, kat === KAT.JUWELIER ? hex(0x1c2a4a) : kat === KAT.MUSEUM ? hex(0x4a1820) : WEISS); // Samt bzw. Auslageboden
      for (const a of [-1, 1]) for (const c of [-1, 1]) K(a * (w / 2 - 0.012), c * (t / 2 - 0.012), 0.024, 0.024, zs, h, METALL, 1, 0.009);
      for (const c of [-1, 1]) Q(0, c * (t / 2 - 0.012), w, 0.024, h - 0.024, h, METALL);
      for (const a of [-1, 1]) Q(a * (w / 2 - 0.012), 0, 0.024, t - 0.048, h - 0.024, h, METALL);
      for (const c of [-1, 1]) if (zufall() < 0.7) Q((zufall() - 0.5) * w * 0.3, c * (t / 2 - 0.012), w * (0.4 + zufall() * 0.5), 0.01, zs, zs + 0.04 + zufall() * 0.1, GLAS, 1.15);
      for (let n = 0; n < 8; n++) { const [sx, sy] = at((zufall() - 0.5) * w * 0.9, (zufall() - 0.5) * t * 0.8); b.splitter(sx, sy, z + zs + 0.016, 0.02 + zufall() * 0.04, zufall() * 6.3, [zufall() * 2 - 1, zufall() * 2 - 1]); }
      for (let i = 0; i < 4; i++) if (zufall() < 0.45) {
        const a = -w / 2 + 0.15 + i * (w - 0.3) / 3, c = (zufall() - 0.5) * t * 0.4, f = zufall() < 0.6 ? hex(0xe0b040) : METALL;
        S.D(a, c, [[0.03, zs + 0.012], [0.008, zs + 0.032], [0.006, zs + 0.045]], DUNKEL, 1, 6); S.D(a, c, [[0.016, zs + 0.04], [0.02, zs + 0.05], [0.016, zs + 0.06]], f, 1.25, 6); // Ständer mit Ring bzw. Stück
      }
      break;
    }
    case 'stange':
      for (const a of [-1, 1]) Q(a * (w / 2 - 0.03), 0, 0.04, 0.04, 0, h, METALL);
      Q(0, 0, w, 0.03, h - 0.04, h, METALL);
      for (const a of [-1, 1]) Q(a * (w / 2 - 0.03), 0, 0.06, 0.5, 0, 0.03, METALL); // Standfüße quer
      // Kleidung auf Bügeln: Haken über der Stange, Bügel, schmalere Schulterpartie, Teil verschieden lang (Hemd/Hose/Kleid),
      // jedes Teil leicht verdreht; geplündert: Lücken auf der Stange, heruntergerissene Teile als Haufen am Boden
      for (let a = -w / 2 + 0.1; a < w / 2 - 0.1; a += 0.065 + zufall() * 0.03) {
        if (zufall() < 0.35) { a += zufall() * 0.15; continue; }
        const f = STOFF[Math.floor(zufall() * STOFF.length)], L = 0.5 + zufall() * zufall() * 0.6, dreh = (zufall() - 0.5) * 0.35;
        const du = Math.cos(dreh) * ux - Math.sin(dreh) * uy, dv = Math.sin(dreh) * ux + Math.cos(dreh) * uy, [gx, gy] = at(a, 0);
        // 23.12.: Stoffbahnen mit Falten statt Quader. Schnitt aus der Länge (keine neuen Zufallszüge: die Folge des Hauses bleibt)
        kleidungsstueck(new Stift(b, gx, gy, z, du, dv), h, L, f);
      }
      for (let n = Math.floor(zufall() * 3); n > 0; n--) {
        const f = STOFF[Math.floor(zufall() * STOFF.length)], c = (zufall() < 0.5 ? -1 : 1) * (0.35 + zufall() * 0.4);
        const ha = (zufall() - 0.5) * w * 0.8, hw = 0.35 + zufall() * 0.2, ht = 0.3 + zufall() * 0.15;
        // Kleiderhaufen: mehrere zerknüllte Teile übereinander, verdreht, verschiedene Stoffe; daneben ein ausgebreitetes
        // Oberteil (Rumpf + Ärmel) und ein Bügel. Eigener Ortszufall: die Zufallsfolge des Hauses bleibt wie vorher.
        const [hx, hy] = at(ha, c), r = zufallAus(Math.floor(Math.abs(hx * 977 + hy * 131)) + 11);
        const lage = (dx: number, dy: number) => [hx + ux * dx - uy * dy, hy + uy * dx + ux * dy] as const;
        // unten flache Stofflagen, die am Rand unter dem Knäuel hervorschauen (lesen sich als Stoff, nicht als Stein)
        for (let i = 0; i < 3; i++) {
          const wk = r() * Math.PI, [px, py] = lage((r() - 0.5) * hw * 0.9, (r() - 0.5) * ht * 0.9);
          b.quader(px, py, Math.cos(wk), Math.sin(wk), 0.32 + r() * 0.2, 0.22 + r() * 0.15, z + 0.003 + i * 0.003, z + 0.009 + i * 0.003, STOFF[Math.floor(r() * STOFF.length)], 1.0);
        }
        const teile = 4 + Math.floor(r() * 3);
        for (let i = 0; i < teile; i++) {
          const wk = r() * Math.PI, [px, py] = lage((r() - 0.5) * hw * 0.7, (r() - 0.5) * ht * 0.7);
          const fi = i === 0 ? f : STOFF[Math.floor(r() * STOFF.length)];
          new Stift(b, px, py, z, Math.cos(wk), Math.sin(wk)).N(0, 0, hw * (0.7 + r() * 0.5), ht * (0.7 + r() * 0.5), 0.006 + i * 0.016, 0.07 + r() * 0.06, fi, 0.95 + r() * 0.15, i); // zerknüllt statt brötchenrund
        }
        if (r() < 0.7) {
          const wk = r() * Math.PI * 2, eu = Math.cos(wk), ev = Math.sin(wk), [px, py] = lage((r() < 0.5 ? -1 : 1) * (hw * 0.6 + 0.15), (r() - 0.5) * 0.2);
          const fo = STOFF[Math.floor(r() * STOFF.length)];
          b.koerper(px, py, eu, ev, 0.36, 0.5, z + 0.002, z + 0.022, fo, 1.05, 0.01, 0.012, true); // Rumpf (w quer = Schulterbreite)
          for (const sg of [-1, 1]) { // Ärmel schräg nach außen
            // Schulterpunkt am Rumpfeck, Ärmel von dort schräg nach außen (Mitte 0,11 m weiter)
            const aw = Math.atan2(ev * sg, eu * sg) + sg * (0.3 + r() * 0.5), cx = Math.cos(aw), cy = Math.sin(aw);
            const sx = px + eu * sg * 0.17 - ev * 0.2, sy = py + ev * sg * 0.17 + eu * 0.2;
            b.koerper(sx + cx * 0.11, sy + cy * 0.11, cx, cy, 0.24, 0.11, z + 0.002, z + 0.018, fo, 1.0, 0.008, 0.008, true);
          }
        }
        if (r() < 0.5) { const wk = r() * Math.PI, [px, py] = lage((r() - 0.5) * 0.6, (r() < 0.5 ? -1 : 1) * (ht * 0.5 + 0.12)); b.quader(px, py, Math.cos(wk), Math.sin(wk), 0.38, 0.012, z + 0.004, z + 0.016, METALL, 0.9); }
      }
      break;
    case 'automat': {
      // Bank: Geldautomat (v 0) bzw. Kontoauszugsdrucker (v 1) an der Türwand, Vorderseite +c (haeuser.ts, Schritt 5).
      // Geplündert: Front aufgehebelt, Kassette davor, Bildschirm zerschlagen. Eigener Ortszufall (Hausfolge bleibt).
      const zufall = zufallAus(Math.floor(Math.abs(k.x * 613 + k.y * 211)) + 3), auszug = k.v === 1, br = w;
      const kopf = hex(zufall() < 0.5 ? 0xb8262a : 0x1f4e8c), geplündert = zufall() < 0.75;
      Q(0, 0, br, 0.4, 0, 1.75, hex(0x8e9296), 0.95);                      // Gehäuse
      Q(0, 0.21, br + 0.02, 0.03, 1.55, 1.75, kopf, 1.1);                    // Kopfblende in Hausfarbe
      Q(0, 0.23, br * 0.8, 0.012, 1.6, 1.7, hex(0xd4d8dc));                 // Leuchtfeld, darauf Zeichen und Schriftzeile angedeutet
      Q(-br * 0.3, 0.237, 0.07, 0.004, 1.615, 1.685, kopf); Q(br * 0.06, 0.237, br * 0.42, 0.004, 1.64, 1.66, hex(0x3a3e42));
      Q(0, 0.18, br + 0.04, 0.05, 0, 0.1, DUNKEL);                           // Sockel
      if (!auszug) {
        Q(0, 0.21, br * 0.7, 0.03, 1.18, 1.48, SCHWARZ);                     // Bildschirm
        if (geplündert) {
          // Einschlag mit Sprüngen: Strahlen als dünne waagrechte/senkrechte Linien aus Treppenstückchen, hell auf Schwarz
          const ea = (zufall() - 0.5) * br * 0.4, ez = 1.28 + zufall() * 0.12, sp = hex(0x8a9094);
          Q(ea, 0.228, 0.035, 0.004, ez - 0.017, ez + 0.017, sp, 1.2);
          for (let i = 0; i < 7; i++) {
            const w = (i / 7) * Math.PI * 2 + zufall() * 0.5, l = 0.05 + zufall() * 0.1;
            let a = ea, c = ez;
            for (let k = 0; k < 4; k++) {
              const na = Math.max(-br * 0.34, Math.min(br * 0.34, a + (Math.cos(w) * l) / 4)), nc = Math.max(1.19, Math.min(1.47, c + (Math.sin(w) * l) / 4));
              Q((a + na) / 2, 0.228, Math.abs(na - a) + 0.005, 0.004, Math.min(c, nc) - 0.0025, Math.max(c, nc) + 0.0025, sp, 1.2);
              a = na; c = nc;
            }
          }
        }
        Q(0, 0.27, br * 0.85, 0.14, 1.0, 1.04, hex(0x6c7074));                // Pult
        for (let r = 0; r < 4; r++) for (let s = 0; s < 3; s++) Q(-0.08 + s * 0.06 + br * 0.1, 0.27, 0.045, 0.035, 1.045, 1.055, r === 3 && s !== 1 ? (s ? hex(0x2e8a3a) : hex(0xb02a2a)) : hex(0xc8cccf)); // Tastenfeld
        Q(-br * 0.28, 0.225, 0.1, 0.02, 1.12, 1.14, SCHWARZ);                // Kartenschlitz
        if (geplündert) {
          // Front unter dem Pult aufgehebelt: dunkles Loch, Klappe hängt schräg davor (als verschobene Platte), Kassette am Boden
          Q(0, 0.205, br * 0.75, 0.02, 0.35, 0.92, SCHWARZ);
          Q(br * 0.08, 0.32, br * 0.7, 0.03, 0.12, 0.62, hex(0x7a7e82));
          const ka = (zufall() - 0.5) * 0.6;
          Q(ka, 0.75 + zufall() * 0.3, 0.32, 0.24, 0, 0.14, hex(0x3a3e42));
          Q(ka, 0.75, 0.2, 0.18, 0.14, 0.145, hex(0x6a6e72));
        } else Q(0, 0.225, br * 0.5, 0.02, 0.9, 0.93, SCHWARZ);              // Geldausgabe
      } else {
        Q(0, 0.21, br * 0.6, 0.03, 1.28, 1.48, SCHWARZ);                     // Bildschirm Kontoauszug
        Q(0, 0.225, br * 0.6, 0.02, 1.05, 1.08, SCHWARZ);                    // Ausgabeschlitz
        if (geplündert) for (let i = 0; i < 4; i++) {                         // Auszüge verstreut
          const a = (zufall() - 0.5) * 1.2, c = 0.4 + zufall() * 0.8, w = zufall() * Math.PI;
          const [qx, qy] = at(a, c); b.quader(qx, qy, Math.cos(w), Math.sin(w), 0.21, 0.15, z + 0.005, z + 0.009, WEISS);
        }
      }
      break;
    }
    case 'tresor': case 'spiegel': break; // 23.12.: beide aus kennstueck (moebelformen.ts)
    default:
      Q(0, 0, w, t, 0, h, holz);
  }
}

/** Geplündert: herausgerissene Ware vor den Regalen, Pappe und Zettel am Boden (nur Bild, keine Kollision) */
function pluenderspuren(b: Bauer, haeuser: Haeuser, h: number, kaesten: Kasten[], kat: number, zufall: () => number) {
  const ring = haeuser.ringVon(h), z = haeuser.boden[h];
  let cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i += 2) { cx += ring[i]; cy += ring[i + 1]; }
  cx /= ring.length / 2; cy /= ring.length / 2;
  const so = sortiment(kat);
  const liegt = (x: number, y: number, w: number, t: number, hh: number, f: Farbe) => {
    if (haeuser.bei(x, y) !== h) return;
    const a = zufall() * Math.PI * 2;
    if (kat === KAT.KLEIDUNG && f !== PAPPE && hh > 0.02) { new Stift(b, x, y, z, Math.cos(a), Math.sin(a)).N(0, 0, w, Math.max(t * 2.4, w * 0.7), 0.004, 0.09, f, 0.9, 3); return; } // Kleider liegen zerknüllt, nicht als Brett
    b.quader(x, y, Math.cos(a), Math.sin(a), w, t, z + 0.005, z + 0.005 + hh, f, 0.85);
  };
  for (const k of kaesten) {
    if ((k.art !== 'regal' && k.art !== 'gondel' && k.art !== 'kuehl') || zufall() > 0.6) continue;
    const px = -k.uy, py = k.ux;
    const seite = k.art === 'gondel' ? (zufall() < 0.5 ? -1 : 1) : Math.sign((cx - k.x) * px + (cy - k.y) * py) || 1;
    const n = 3 + Math.floor(zufall() * 6);
    for (let i = 0; i < n; i++) {
      const u = (zufall() - 0.5) * k.w, d = k.t / 2 + 0.12 + zufall() * zufall() * 1.1;
      const bw = so.b[0] + zufall() * (so.b[1] - so.b[0]), bh = so.h[0] + zufall() * (so.h[1] - so.h[0]);
      // umgekippt: liegt auf der längsten Seite
      liegt(k.x + k.ux * u + px * seite * d, k.y + k.uy * u + py * seite * d, Math.max(bw, bh), Math.min(bw, bh) * 1.2, Math.min(bw, bh) * 0.8, so.farben[Math.floor(zufall() * so.farben.length)]);
    }
  }
  // Läden: Glasscherben hinter der Tür (eingeschlagen), hell und flach, zur Raummitte hin dünner
  if (kat !== KAT.WOHNUNG) {
    const t = haeuser.tuerVon(h);
    for (let i = 0; i < 26; i++) {
      const tief = 0.3 + zufall() * zufall() * 2.6, quer = (zufall() - 0.5) * 2.4;
      const gr = 0.04 + zufall() * 0.12;
      b.splitter(t.x + t.nx * tief + t.ux * quer, t.y + t.ny * tief + t.uy * quer, haeuser.boden[h] + 0.008, gr, zufall() * Math.PI * 2, [zufall() * 2 - 1, zufall() * 2 - 1]);
    }
  }
  // Pappe und Zettel verstreut
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]); }
  const flaeche = (x1 - x0) * (y1 - y0), m = Math.min(14, 2 + Math.floor(flaeche / 25));
  for (let i = 0; i < m; i++) {
    const x = x0 + zufall() * (x1 - x0), y = y0 + zufall() * (y1 - y0);
    if (zufall() < 0.45) liegt(x, y, 0.4 + zufall() * 0.45, 0.3 + zufall() * 0.3, 0.012, PAPPE);
    else liegt(x, y, 0.21, 0.3, 0.004, zufall() < 0.7 ? WEISS : hex(0xe8e0b0));
  }
}
const PAPPE = hex(0xa07a4a);

/**
 * Wohnungs-Trennwände: zwei fluchtende Wandstücke mit ~1,1 m Lücke bilden eine Tür. Darüber ein Sturz (2,05–2,6 m, Wandton),
 * ringsum eine helle Zarge. Nur Bild (die Lücke bleibt bis 2,05 m frei, Kollision unverändert, Einrichtung/Beute unberührt).
 */
function tuerzargen(b: Bauer, kaesten: Kasten[], z: number, tapete?: number, kat = -1, stil?: number) {
  const wirt = kat === KAT.WIRTSHAUS, ws = kaesten.filter((k) => k.art === 'wand'), ZARGE = wirt ? hex(0x3a2416) : hex(0xe6e1d6);
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
    const a = ws[i], c = ws[j];
    if (Math.abs(a.ux * c.uy - a.uy * c.ux) > 0.01 || Math.abs((c.x - a.x) * -a.uy + (c.y - a.y) * a.ux) > 0.05) continue;
    const d = (c.x - a.x) * a.ux + (c.y - a.y) * a.uy, sg = Math.sign(d) || 1, luecke = Math.abs(d) - a.w / 2 - c.w / 2;
    if (luecke < 0.9 || luecke > 1.3) continue;
    const m = sg * (a.w / 2 + luecke / 2), mx = a.x + a.ux * m, my = a.y + a.uy * m, t = a.t, h = a.h;
    const Q = (u: number, ww: number, tt: number, z0: number, z1: number, f: Farbe, hell = 1) => b.quader(mx + a.ux * u, my + a.uy * u, a.ux, a.uy, ww, tt, z + z0, z + z1, f, hell);
    b.quader(mx, my, a.ux, a.uy, luecke + 0.02, t - 0.002, z + 2.05, z + h, wirt ? hex(0xd6ccb8) : TAPETE[tapete ?? a.v % TAPETE.length], 1.6, trennwandMuster(kat, stil)); // Sturz (greift 1 cm in die Wandstücke, 1 mm hinter der Wandfläche)
    for (const s of [-1, 1]) Q(s * (luecke / 2 - 0.035), 0.07, t + 0.05, 0, 2.05, ZARGE, 1.2); // Zargenpfosten
    Q(0, luecke, t + 0.05, 1.98, 2.05, ZARGE, 1.2);                             // Zargenkopf
    // Lichtschalter neben der Zarge (beide Wandseiten), Seite nach Lage
    const sl = Math.sin(mx * 3.1 + my * 7.7) > 0 ? 1 : -1;
    if (!wirt) Q(sl * (luecke / 2 + 0.18), 0.08, t + 0.014, 1.02, 1.1, hex(0xf2efe8), 1.3);
  }
}

/** Glasfarbe der Splitter: der Möbel-Shader erkennt genau diesen Ton (r < 0,93, g > 0,955, b > 0,985) und macht ihn glatt und glänzend */
const SPLITTER: Farbe = [0.88, 0.97, 1.0];

/** Streulicht in Innenräumen (Tag): Eigenleuchten-Anteil der Albedo und Dämpfung des Himmelslichts; stadt.ts nutzt dieselben Werte.
 *  11.12.: 0,14/0,42 → 0,2/0,52 – Weiß wirkte vor Fenstern grau (weißes Regal 103/255) */
export const INNEN_STREU = '0.2, 0.186, 0.157', INNEN_HIMMEL = '0.52, 0.47, 0.42';

export class Moebelbild {
  readonly gruppe = new THREE.Group();
  private gebaut = new Map<number, THREE.Mesh>();
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });

  constructor(private haeuser: Haeuser, private radius = 38, nacht: { value: number } = { value: 0 }) {
    // gleiches Streulicht wie die Innenwände, nachts gleich gedämpft (vorher konstant: Möbel streuten nachts viermal heller als die Wände)
    this.mat.emissive = new THREE.Color(0x000000);
    this.mat.onBeforeCompile = (sh) => {
      sh.uniforms.uNacht = nacht;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 flaeche; varying vec4 vFl;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFl = flaeche;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNacht; varying vec4 vFl;
float mh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float mr(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mh(i), mh(i+vec2(1,0)), f.x), mix(mh(i+vec2(0,1)), mh(i+vec2(1,1)), f.x), f.y); }`)
        // 22.12.: Holz bekommt Maserung längs der Fläche, jede Kante eine schmale abgestoßene Linie, alles leichte Gebrauchsspuren
        .replace('#include <color_fragment>', `#include <color_fragment>
if (vFl.z < -0.1 && vFl.z > -0.4) { // 23.12. Lochwand (Regalrückwände): Lochraster 2,5 cm, auf Entfernung nur leicht dunkler, Plattenfugen alle 62,5 cm
  vec2 q = vFl.xy; float px = length(fwidth(q));
  float loch = smoothstep(0.25, 0.17, length(fract(q * 40.0) - 0.5));
  diffuseColor.rgb *= mix(0.9, 1.0 - 0.62 * loch, smoothstep(0.007, 0.003, px));
  vec2 n = abs(fract(q * 1.6 + 0.5) - 0.5) / 1.6;
  diffuseColor.rgb *= 1.0 - 0.28 * smoothstep(0.004, 0.0015, min(n.x, n.y));
}
if (vFl.z < -0.4 && vFl.z > -0.5) { // 23.12. Trennwand: gleiche Muster wie die Innenwand in stadt.ts (Streifentapete 18 cm, Fliesen 20 cm bis 1,4 m), Grauschleier unten
  float v = vFl.x, u = vFl.y;
  if (vFl.w > 0.5 && vFl.w < 1.5) diffuseColor.rgb *= 0.92 + 0.08 * step(0.5, fract(u / 0.18));
  diffuseColor.rgb *= 0.9 + 0.1 * mr(vec2(u, v) * 3.0);
  diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.55, 0.8, mr(vec2(u * 0.7, v * 0.25) + 5.0)) - 0.25 * (1.0 - smoothstep(0.0, 0.7, v));
  if (vFl.w > 1.5 && v < 1.4) diffuseColor.rgb = mix(vec3(0.85), vec3(0.95), step(0.5, mod(floor(u / 0.2) + floor(v / 0.2), 2.0))) * 0.95;
}
if (vColor.r > 1.5) diffuseColor.rgb *= 1.0 - 0.7 * uNacht; // Lampen ohne Strom: nachts nur mattes Glas
if (vFl.z < -0.5) { // Polster und Bettzeug: Gewebe, weiche Falten, speckige Stellen
  vec2 q = vFl.xy; float px = length(fwidth(q)), nah = smoothstep(0.004, 0.0012, px);
  diffuseColor.rgb *= 1.0 + nah * 0.22 * (sin(q.x * 1500.0) * sin(q.y * 1500.0));
  diffuseColor.rgb *= 0.84 + 0.2 * mr(q * vec2(5.0, 9.0) + vFl.w) + 0.12 * mr(q * 26.0 + vFl.w);
}
if (vFl.z > 0.0 && vColor.r < 1.5) {
  vec2 q = vFl.xy; float saat = floor((vFl.z + vFl.w) * 61.0), px = length(fwidth(q));
  float holz = smoothstep(1.35, 1.75, vColor.r / max(vColor.b, 0.01)) * step(vColor.b, vColor.g) * step(vColor.g, vColor.r) * smoothstep(1.75, 1.5, vColor.r / max(vColor.g, 0.01)) * smoothstep(0.9, 0.86, vColor.r);
  float faser = mr(vec2(q.x * 2.2 + saat, q.y * 34.0 + 2.5 * mr(vec2(q.x * 1.3, saat)))) * 0.65 + mr(vec2(q.x * 7.0, q.y * 120.0 + saat)) * 0.35;
  diffuseColor.rgb *= mix(1.0, 0.72 + 0.5 * faser, holz * smoothstep(0.03, 0.008, px));
  diffuseColor.rgb *= 0.9 + 0.16 * mr(q * 2.6 + saat);
  float rand = min(vFl.z - abs(q.x), vFl.w - abs(q.y));
  float dick = step(0.03, vFl.w) * smoothstep(0.02, 0.006, px);
  diffuseColor.rgb *= 1.0 + dick * (0.28 * smoothstep(0.009, 0.004, rand) - 0.14 * smoothstep(0.03, 0.009, rand) * step(0.009, rand));
}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(${INNEN_STREU}) * (1.0 - 0.75 * uNacht);`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vec3(${INNEN_HIMMEL}); reflectedLight.indirectSpecular *= 0.3;`)
        // Lampen der Raumausstattung (Farbe über 1,5): tags hell gegen das Fensterlicht, nachts aus – Stromausfall (bis 23.12. nachts dreimal heller als tags)
        .replace('#include <lights_fragment_begin>', 'if (vColor.r > 1.5) totalEmissiveRadiance += vec3(1.0, 0.78, 0.5) * 0.45 * (1.0 - 0.96 * uNacht);\n#include <lights_fragment_begin>')
        // Glassplitter: glatt, dunkler Grund, Glitzern wenn die (verkippte) Fläche zur Kamera zeigt
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vColor.r < 0.93 && vColor.g > 0.955 && vColor.b > 0.985) { roughnessFactor = 0.05; diffuseColor.rgb *= 0.72; }')
        .replace('#include <emissivemap_fragment>\ntotalEmissiveRadiance', '#include <emissivemap_fragment>\nif (vColor.r < 0.93 && vColor.g > 0.955 && vColor.b > 0.985) totalEmissiveRadiance += vec3(0.55, 0.6, 0.65) * pow(abs(dot(normalize(vNormal), normalize(vViewPosition))), 6.0);\ntotalEmissiveRadiance');
    };
    // 23.12. (Karte 18d5c3a1): Laternen- und Fensterlicht auch auf Möbeln (Auslagen, Tische hinter Schaufenstern, Bänke vor dem Haus);
    // die Karte hält es an Hauswänden an, tief im Raum bleibt es aus. Hängt sich hinter das eigene onBeforeCompile
    imLaternenlicht(this.mat);
  }

  /** Abstand (m), ab dem ein Haus die grobe Stufe bekommt, und ab dem es wieder grob wird (Spanne gegen Hin und Her) */
  feinAn = 12; feinAus = 20;
  /** true = fein gebaut */
  private fein = new Map<number, boolean>();

  /** kürzester Abstand vom Punkt zum Hausumriss, 0 innen */
  private abstand(h: number, x: number, y: number) {
    if (this.haeuser.bei(x, y) === h) return 0;
    const r = this.haeuser.ringVon(h), n = r.length / 2; let d = Infinity;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = r[j * 2], ay = r[j * 2 + 1], bx = r[i * 2] - ax, by = r[i * 2 + 1] - ay, l = bx * bx + by * by || 1;
      const q = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / l));
      d = Math.min(d, Math.hypot(x - ax - bx * q, y - ay - by * q));
    }
    return d;
  }

  /** Zeit je Bild (ms) für den Möbelbau: ein volles Haus braucht 10–50 ms und stand sonst als ein einziger Ruckler im Bild.
   *  Bis feinAn Meter vom Haus das Doppelte: dort sieht man durchs Fenster, ob die Möbel schon da sind */
  budget = 4; uhr = () => performance.now();
  /** laufender Bau: ein Haus zur Zeit, über mehrere Bilder; das alte Netz bleibt stehen, bis das neue fertig ist */
  private bau?: { h: number; schritte: Generator<void, void> };

  /** Bau in Schritten: nach jedem Möbel darf unterbrochen werden. Zufallsfolge und Reihenfolge wie am Stück, das Netz ist gleich */
  private *bauen(h: number, grob: boolean): Generator<void, void> {
    const e = this.haeuser.einrichtung(h);
    const b = new Bauer(grob), zufall = zufallAus(h + 1);
    const kat = this.haeuser.art[h];
    b.boden = this.haeuser.boden[h];
    const tuer = this.haeuser.tuerVon(h);
    const st = this.haeuser.stil?.[h], ring = this.haeuser.ringVon(h);
    let fl = 0;
    for (let i = 0, j = ring.length / 2 - 1; i < ring.length / 2; j = i++) fl += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
    const laden = ladenart(kat, this.haeuser.sorte?.[h] ?? 0, st === undefined ? undefined : tapetenWahl(st / 255, kat));
    yield;
    for (const k of e.kaesten) { stueck(b, k, this.haeuser.boden[h], zufall, kat, tuer ? [tuer.x, tuer.y] : undefined, st === undefined ? undefined : tapetenWahl(st / 255, kat), fl > 0 ? 1 : -1, this.haeuser.sorte?.[h] ?? 0, { hs: this.haeuser, h, kaesten: e.kaesten }, laden); yield; }
    tuerzargen(b, e.kaesten, this.haeuser.boden[h], st === undefined ? undefined : tapetenWahl(st / 255, kat), kat, st);
    yield;
    ausstattung(b, this.haeuser, h, e.kaesten, kat, laden); yield;
    pluenderspuren(b, this.haeuser, h, e.kaesten, kat, zufall); yield;
    const alt = this.gebaut.get(h);
    if (alt) { this.gruppe.remove(alt); alt.geometry.dispose(); }
    const m = new THREE.Mesh(b.geometrie(), this.mat);
    m.receiveShadow = true;
    this.gruppe.add(m);
    this.gebaut.set(h, m); this.fein.set(h, !grob);
  }

  /** Laufenden Bau weiterführen: am Stück oder bis das Zeitbudget dieses Bildes verbraucht ist */
  private weiter(sofort: boolean, x: number, y: number) {
    const t0 = this.uhr(), b = this.bau!, zeit = this.abstand(b.h, x, y) <= this.feinAn ? this.budget * 2 : this.budget;
    do { if (b.schritte.next().done) { this.bau = undefined; return; } } while (sofort || this.uhr() - t0 < zeit);
  }

  /** So nah (m vom Umriss) darf kein Haus leer sein: ungebaut wird es sofort und am Stück gebaut (Einstieg, Ortswechsel) */
  sofortBis = 4;

  aktualisieren(x: number, y: number) {
    const nahe = new Set(this.haeuser.nahe(x, y, this.radius));
    // 21.12.: ein Haus je Bild, das nächste zuerst (vorher bis zu sieben auf einmal = bis 117 ms Standbild in engen Gassen)
    // 25.12.: auch das eine Haus nur noch scheibchenweise (budget), damit die Fahrt an vollen Läden vorbei nicht stockt
    // 23.12.: zwei Stufen – fein nur bis feinAn Meter vom Hausumriss, weiter weg grob (Wohnung Ø 12.800 → rund ein Drittel Dreiecke).
    // Reihenfolge: erst ungebaute Häuser bis feinAn, dann grob → fein für nahe, dann ferne ungebaute, zuletzt fein → grob für entfernte
    let h = -1, bd = Infinity;
    for (const k of nahe) { if (this.gebaut.has(k)) continue; const t = this.haeuser.tuerVon(k), d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; h = k; } }
    const d = h >= 0 ? this.abstand(h, x, y) : Infinity, sofort = d <= this.sofortBis;
    // ein angefangenes Haus erst fertig bauen, außer man steht schon vor einem anderen leeren oder ist längst weg
    if (this.bau && ((sofort && this.bau.h !== h) || !nahe.has(this.bau.h))) this.bau = undefined;
    if (!this.bau) {
      let auf = -1, ab = -1, da = Infinity;
      if (d > this.feinAn) for (const k of nahe) { // 25.12.: nahes grobes Haus vor fernem leeren – das ferne belegt jetzt mehrere Bilder
        const f = this.fein.get(k); if (f === undefined) continue;
        const dk = this.abstand(k, x, y);
        if (!f && dk <= this.feinAn && dk < da) { da = dk; auf = k; }
        else if (f && dk > this.feinAus && ab < 0) ab = k;
      }
      const w = auf >= 0 ? auf : h >= 0 ? h : ab;
      if (w >= 0) this.bau = { h: w, schritte: this.bauen(w, w === h ? d > this.feinAn : auf < 0) };
    }
    if (this.bau) this.weiter(sofort, x, y);
    for (const [h, m] of this.gebaut) {
      if (nahe.has(h)) continue;
      // etwas weiter weg erst abbauen, damit es am Rand nicht flackert
      const t = this.haeuser.tuerVon(h);
      if (Math.hypot(t.x - x, t.y - y) < this.radius + 25) continue;
      this.gruppe.remove(m); m.geometry.dispose(); this.gebaut.delete(h); this.fein.delete(h);
    }
  }

  get anzahl() { return this.gebaut.size; }
}
