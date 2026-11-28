/**
 * Kamera und Zielen der 3D-Bühne — reine Rechnungen, kein three, kein DOM.
 *
 * Die Bühne legt die Bahn so in den Raum: Bahn-x ist Welt-X, Bahn-y ist
 * Welt-Z (y wächst in der Draufsicht nach unten, also zur Kamera hin), und
 * Welt-Y zeigt nach oben. Ein Winkel ist immer der Schusswinkel in
 * Bahnkoordinaten: `rx = cos`, `ry = sin`.
 *
 * Zwei Blicke (docs/GOLF-NEU-PLAN.md, „Kamera und Zielen"):
 *  - **Zielen:** hinter dem Ball in Schlagrichtung, das Ziel voraus.
 *  - **Rollen:** dieselbe Himmelsrichtung, aber höher und weiter weg, rund
 *    50° von oben. Die Richtung bleibt mit Absicht die des Schlags: Dreht die
 *    Kamera beim Loslassen in eine feste Himmelsrichtung, verliert man den
 *    Ball genau in dem Augenblick aus dem Auge, in dem er losrollt.
 */

import { KRAFT_MIN } from '../physik';

export type Vektor3 = [number, number, number];

export interface Blick3 {
  ort: Vektor3;
  ziel: Vektor3;
}

/** Abstand hinter dem Ball beim Zielen, in Einheiten. */
export const ZIEL_ABSTAND = 7.6;
/** Augenhöhe beim Zielen. */
export const ZIEL_HOEHE = 5.4;
/** So weit vor den Ball schaut die Kamera beim Zielen. */
export const ZIEL_VORAUS = 5.5;
/** Abstand und Höhe der Schrägsicht — atan(10,2 / 8,5) sind rund 50°. */
export const ROLL_ABSTAND = 8.5;
export const ROLL_HOEHE = 10.2;

/** Der Blick hinter dem Ball in Schussrichtung. `kraft` zieht die Kamera beim Ausholen etwas zurück. */
export function zielBlick(ballX: number, ballY: number, winkel: number, kraft = 0): Blick3 {
  const rx = Math.cos(winkel);
  const ry = Math.sin(winkel);
  const abstand = ZIEL_ABSTAND + kraft * 1.6;
  const hoehe = ZIEL_HOEHE + kraft * 0.9;
  return {
    ort: [ballX - rx * abstand, hoehe, ballY - ry * abstand],
    ziel: [ballX + rx * ZIEL_VORAUS, 0.2, ballY + ry * ZIEL_VORAUS],
  };
}

/** Die Schrägsicht, während der Ball rollt. */
export function rollBlick(ballX: number, ballY: number, winkel: number): Blick3 {
  const rx = Math.cos(winkel);
  const ry = Math.sin(winkel);
  return {
    ort: [ballX - rx * ROLL_ABSTAND, ROLL_HOEHE, ballY - ry * ROLL_ABSTAND],
    ziel: [ballX + rx * 1.2, 0, ballY + ry * 1.2],
  };
}

/**
 * Die ganze Bahn von oben, leicht geneigt.
 *
 * `seite` ist Breite durch Höhe des Bildes. Im Hochformat begrenzt die Breite:
 * Die Höhe der Kamera ergibt sich aus der Seite, die zuerst an den Rand stößt.
 */
export function uebersichtBlick(breite: number, hoehe: number, seite: number, fovGrad: number): Blick3 {
  const halbV = Math.tan((fovGrad * Math.PI) / 360);
  const halbH = halbV * seite;
  const rand = 1.6;
  const fuerHoehe = (hoehe / 2 + rand) / halbV;
  const fuerBreite = (breite / 2 + rand) / halbH;
  const y = Math.max(fuerHoehe, fuerBreite);
  // Ein Hauch Neigung, damit Banden und Türme als Körper zu erkennen bleiben.
  return { ort: [breite / 2, y, hoehe / 2 + y * 0.12], ziel: [breite / 2, 0, hoehe / 2] };
}

/** Bewegt `von` einen Schritt auf `nach` zu; `anteil` aus `folgeAnteil`. */
export function naehere(von: Vektor3, nach: Vektor3, anteil: number): Vektor3 {
  return [
    von[0] + (nach[0] - von[0]) * anteil,
    von[1] + (nach[1] - von[1]) * anteil,
    von[2] + (nach[2] - von[2]) * anteil,
  ];
}

/**
 * Anteil je Bild für ein weiches Nachführen, unabhängig von der Bildrate:
 * Nach `halbzeitS` Sekunden ist die Hälfte des Wegs geschafft.
 */
export function folgeAnteil(dtS: number, halbzeitS: number): number {
  if (!(dtS > 0)) return 0;
  return 1 - Math.pow(0.5, dtS / halbzeitS);
}

/* --------------------------------------------------------------------------
 * Zielen
 * ----------------------------------------------------------------------- */

/** Bogenmaß je Pixel seitlichem Zug. 320 Pixel sind gut ein Viertelkreis. */
export const DREH_JE_PIXEL = 0.0052;
/** So viele Pixel nach unten sind volle Kraft. */
export const ZUG_VOLL_PX = 230;
/** Unter dieser Strecke gilt eine Berührung als Tippen und tut nichts. */
export const ZUG_TOT_PX = 6;

export interface Zielstand {
  winkel: number;
  kraft: number;
}

/**
 * Aus dem Zug seit dem Aufsetzen wird Richtung und Kraft.
 *
 * Wie eine Schleuder, und damit wie das alte Golf: Man zieht nach unten, um
 * auszuholen, und der Ball fliegt nach vorn. Zieht man dabei nach LINKS,
 * zielt man nach RECHTS — der Schuss geht entgegen der Zugrichtung.
 *
 * Der Winkel hängt am Zug seit dem Aufsetzen und nicht am Bild: Die Kamera
 * dreht beim Zielen mit, und ein Winkel aus der Bildlage würde sich dabei
 * selbst weiterdrehen.
 */
export function zielAus(startWinkel: number, dxPx: number, dyPx: number): Zielstand {
  const winkel = startWinkel - dxPx * DREH_JE_PIXEL;
  const kraft = Math.min(1, Math.max(0, (dyPx - ZUG_TOT_PX) / ZUG_VOLL_PX));
  return { winkel, kraft };
}

/** Reicht die Kraft für einen Schlag? Dieselbe Schwelle wie in der Physik. */
export function istSchlag(kraft: number): boolean {
  return kraft >= KRAFT_MIN;
}

/** Winkel vom Ball zum Loch — die Richtung, in die man zuerst schaut. */
export function winkelZum(ballX: number, ballY: number, zielX: number, zielY: number): number {
  return Math.atan2(zielY - ballY, zielX - ballX);
}
