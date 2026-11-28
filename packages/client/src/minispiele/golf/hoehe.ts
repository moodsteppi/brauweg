/**
 * Die Höhe einer Bahn: aus den Höhenteilen der `Karte` wird die Bodenhöhe an
 * jedem Ort und ihr Gefälle (Golf neu, docs/GOLF-NEU-PLAN.md, Abschnitt 2).
 *
 * **Reine Rechnungen, und nur mit den vier Grundrechenarten.** Diese Datei
 * gehört zum Gleichschritt: Alle Geräte müssen an derselben Stelle auf
 * dieselbe Zahl kommen. `+ − × ÷` und `Math.sqrt` sind in IEEE 754 genau
 * festgelegt; `Math.sin`, `Math.exp` und Verwandte sind es nicht und dürfen
 * hier nicht vorkommen. Das Hügelprofil ist deshalb ein Polynom.
 *
 * **Eine Bahn ohne Höhenteile ist überall 0.** Dann rechnet die Physik
 * genau wie vor Golf neu — die alten 60 Bahnen merken von alledem nichts.
 *
 * Das Modell ist ein Höhenfeld (eine Höhe je Ort, keine Überhänge):
 *  - **Plateau** und **Rampe** sind Rechtecke. Liegen mehrere übereinander,
 *    gilt das in der Liste ZULETZT genannte — so setzt man eine Rampe an ein
 *    Plateau, ohne die Kanten auf den Punkt genau rechnen zu müssen.
 *  - **Hügel** und **Mulde** sind runde Beulen, die sich zur Rechteckhöhe
 *    ADDIEREN. Am Rand laufen sie mit Höhe und Gefälle 0 aus, es gibt dort
 *    also keinen Knick.
 *  - Eine **Brücke** ist ein schmales Plateau mit Rampen; darunter ist kein
 *    zweiter Weg. Eine **Schanze** ist eine Rampe, hinter deren hoher Kante
 *    nichts steht: Dort ist eine Stufe, und der Ball fliegt.
 */

import type { Hoehenteil, Karte, Rampe } from './karte';

/** Einheitsvektor der Steigrichtung einer Rampe (Bahn-y wächst nach Süden). */
function steigrichtung(nach: Rampe['nach']): [number, number] {
  if (nach === 'n') return [0, -1];
  if (nach === 's') return [0, 1];
  if (nach === 'o') return [1, 0];
  return [-1, 0];
}

function imRechteck(t: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean {
  return x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
}

/** Höhe einer Rampe am Ort: von `von` an der Eintrittskante gerade auf `bis` an der Kante in Richtung `nach`. */
function rampenhoehe(t: Rampe, x: number, y: number): number {
  let anteil: number;
  if (t.nach === 'n') anteil = (t.y + t.h - y) / t.h;
  else if (t.nach === 's') anteil = (y - t.y) / t.h;
  else if (t.nach === 'o') anteil = (x - t.x) / t.w;
  else anteil = (t.x + t.w - x) / t.w;
  return t.von + (t.bis - t.von) * anteil;
}

/**
 * Bodenhöhe am Ort `(x, y)` in Einheiten. Ohne Höhenteile 0.
 *
 * Nimmt die Teile und nicht die Karte, damit die Physik sie einmal je Takt
 * herausgreift und nicht für jeden Ball neu nachschlägt.
 */
export function bodenhoehe(teile: readonly Hoehenteil[] | undefined, x: number, y: number): number {
  if (teile === undefined || teile.length === 0) return 0;
  let grund = 0;
  let beulen = 0;
  for (let i = 0; i < teile.length; i += 1) {
    const t = teile[i];
    if (t.art === 'plateau') {
      if (imRechteck(t, x, y)) grund = t.hoch;
    } else if (t.art === 'rampe') {
      if (imRechteck(t, x, y)) grund = rampenhoehe(t, x, y);
    } else {
      const dx = x - t.x;
      const dy = y - t.y;
      const q = (dx * dx + dy * dy) / (t.r * t.r);
      if (q < 1) {
        const k = 1 - q;
        beulen += t.hoch * k * k;
      }
    }
  }
  return grund + beulen;
}

/**
 * Gefälle am Ort: `[dh/dx, dh/dy]`. Der Ball wird ENTGEGEN diesem Vektor
 * beschleunigt (bergab). Auf einem Plateau und außerhalb aller Teile `[0, 0]`.
 *
 * An der Kante zwischen zwei Rechteckteilen springt die Höhe; das Gefälle
 * dort ist das des Teils, in dem der Ort liegt. Die Stufe selbst ist Sache
 * der Physik (siehe `stufe`).
 */
export function gefaelle(teile: readonly Hoehenteil[] | undefined, x: number, y: number, ziel: [number, number]): [number, number] {
  ziel[0] = 0;
  ziel[1] = 0;
  if (teile === undefined || teile.length === 0) return ziel;
  let gx = 0;
  let gy = 0;
  let bx = 0;
  let by = 0;
  for (let i = 0; i < teile.length; i += 1) {
    const t = teile[i];
    if (t.art === 'plateau') {
      if (imRechteck(t, x, y)) {
        gx = 0;
        gy = 0;
      }
    } else if (t.art === 'rampe') {
      if (imRechteck(t, x, y)) {
        const [rx, ry] = steigrichtung(t.nach);
        const lang = t.nach === 'n' || t.nach === 's' ? t.h : t.w;
        const steigung = (t.bis - t.von) / lang;
        gx = rx * steigung;
        gy = ry * steigung;
      }
    } else {
      const dx = x - t.x;
      const dy = y - t.y;
      const r2 = t.r * t.r;
      const q = (dx * dx + dy * dy) / r2;
      if (q < 1) {
        // h = hoch·(1 − q)², q = d²/r²  →  dh/dx = −4·hoch·(1 − q)·dx/r²
        const f = (-4 * t.hoch * (1 - q)) / r2;
        bx += f * dx;
        by += f * dy;
      }
    }
  }
  ziel[0] = gx + bx;
  ziel[1] = gy + by;
  return ziel;
}

/** Hat die Bahn überhaupt Höhe? Ohne sie rechnet die Physik den alten, flachen Weg. */
export function hatHoehe(karte: Pick<Karte, 'hoehen'>): boolean {
  return karte.hoehen !== undefined && karte.hoehen.length > 0;
}

/** Größte und kleinste Bodenhöhe der Bahn, grob abgetastet — für Kamera und Bühne, nicht für die Physik. */
export function hoehenspanne(karte: Pick<Karte, 'hoehen' | 'breite' | 'hoehe'>): { tief: number; hoch: number } {
  let tief = 0;
  let hoch = 0;
  if (!hatHoehe(karte)) return { tief, hoch };
  const schritt = 0.5;
  for (let y = 0; y <= karte.hoehe; y += schritt) {
    for (let x = 0; x <= karte.breite; x += schritt) {
      const h = bodenhoehe(karte.hoehen, x, y);
      if (h < tief) tief = h;
      if (h > hoch) hoch = h;
    }
  }
  return { tief, hoch };
}
