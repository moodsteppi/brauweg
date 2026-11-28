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
 *
 * Seit die Bahnen Höhe haben, steht jeder Blick auf dem Boden unter dem Ball
 * (`boden`): Liegt der Ball auf einem Plateau, hebt sich die Kamera mit. Und
 * drei Dinge sorgen dafür, dass man den Ball auch wirklich sieht:
 *  - `haltAmRand` lässt die Schrägsicht nicht in die Kulisse hinauswandern;
 *  - `sichtHoehe` hebt die Kamera über Gelände, das in der Sichtlinie liegt;
 *  - `verdeckt` sagt, welches Kulissenteil, welcher Turm und welche Mauer
 *    zwischen Kamera und Ball steht — die Bühne duckt es dann weg.
 *
 * Jede Blickfunktion schreibt auf Wunsch in einen mitgegebenen Blick (`aus`):
 * Die Bühne ruft sie in jedem Bild und legt dafür nichts neu an.
 */

import { KRAFT_MIN } from '../physik';

export type Vektor3 = [number, number, number];

export interface Blick3 {
  ort: Vektor3;
  ziel: Vektor3;
}

/** Ein leerer Blick zum Hineinschreiben. */
export function neuerBlick(): Blick3 {
  return { ort: [0, 0, 0], ziel: [0, 0, 0] };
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
/** So weit darf die Kamera in der Schrägsicht über die Bahnkante hinaus. */
export const ROLL_AUSSEN = 6.5;

/**
 * Der Blick hinter dem Ball in Schussrichtung. `kraft` zieht die Kamera beim
 * Ausholen etwas zurück; `boden` ist die Höhe, auf der der Ball liegt.
 */
export function zielBlick(ballX: number, ballY: number, winkel: number, kraft = 0, boden = 0, aus: Blick3 = neuerBlick()): Blick3 {
  const rx = Math.cos(winkel);
  const ry = Math.sin(winkel);
  const abstand = ZIEL_ABSTAND + kraft * 1.6;
  const hoehe = ZIEL_HOEHE + kraft * 0.9;
  aus.ort[0] = ballX - rx * abstand;
  aus.ort[1] = boden + hoehe;
  aus.ort[2] = ballY - ry * abstand;
  aus.ziel[0] = ballX + rx * ZIEL_VORAUS;
  aus.ziel[1] = boden + 0.2;
  aus.ziel[2] = ballY + ry * ZIEL_VORAUS;
  return aus;
}

/** Die Schrägsicht, während der Ball rollt. */
export function rollBlick(ballX: number, ballY: number, winkel: number, boden = 0, aus: Blick3 = neuerBlick()): Blick3 {
  const rx = Math.cos(winkel);
  const ry = Math.sin(winkel);
  aus.ort[0] = ballX - rx * ROLL_ABSTAND;
  aus.ort[1] = boden + ROLL_HOEHE;
  aus.ort[2] = ballY - ry * ROLL_ABSTAND;
  aus.ziel[0] = ballX + rx * 1.2;
  aus.ziel[1] = boden;
  aus.ziel[2] = ballY + ry * 1.2;
  return aus;
}

/**
 * Die ganze Bahn von oben, leicht geneigt.
 *
 * `seite` ist Breite durch Höhe des Bildes. Im Hochformat begrenzt die Breite:
 * Die Höhe der Kamera ergibt sich aus der Seite, die zuerst an den Rand stößt.
 * `gipfel` ist der höchste Punkt der Bahn — die Kamera steht um so viel höher.
 */
export function uebersichtBlick(breite: number, hoehe: number, seite: number, fovGrad: number, gipfel = 0, aus: Blick3 = neuerBlick()): Blick3 {
  const halbV = Math.tan((fovGrad * Math.PI) / 360);
  const halbH = halbV * seite;
  const rand = 1.6;
  const fuerHoehe = (hoehe / 2 + rand) / halbV;
  const fuerBreite = (breite / 2 + rand) / halbH;
  const y = Math.max(fuerHoehe, fuerBreite);
  // Ein Hauch Neigung, damit Banden und Türme als Körper zu erkennen bleiben.
  aus.ort[0] = breite / 2;
  aus.ort[1] = y + gipfel;
  aus.ort[2] = hoehe / 2 + y * 0.12;
  aus.ziel[0] = breite / 2;
  aus.ziel[1] = 0;
  aus.ziel[2] = hoehe / 2;
  return aus;
}

function klemme(wert: number, von: number, bis: number): number {
  return wert < von ? von : wert > bis ? bis : wert;
}

/**
 * Hält die Schrägsicht am Bahnrand: Der Blickpunkt bleibt auf der Bahn, und
 * die Kamera wandert höchstens `aussen` Einheiten über die Kante hinaus.
 * Ohne das steht sie bei einem Ball am Rand mitten in der Kulisse, hinter
 * Häusern und Bäumen. Schreibt in den Blick und gibt ihn zurück.
 */
export function haltAmRand(blick: Blick3, breite: number, hoehe: number, aussen = ROLL_AUSSEN): Blick3 {
  blick.ort[0] = klemme(blick.ort[0], -aussen, breite + aussen);
  blick.ort[2] = klemme(blick.ort[2], -aussen, hoehe + aussen);
  blick.ziel[0] = klemme(blick.ziel[0], 0, breite);
  blick.ziel[2] = klemme(blick.ziel[2], 0, hoehe);
  return blick;
}

/**
 * Die Höhe, die die Kamera mindestens braucht, damit zwischen ihr und dem
 * Ball kein Gelände liegt (ein Plateau, eine Rampe) und sie selbst nicht im
 * Boden steckt. `boden(x, z)` ist die Bodenhöhe der Bahn.
 *
 * Geprüft wird die Sichtlinie an zehn Stellen; nahe am Ball nicht (dort
 * verlangte jede Stufe eine Kamera im Himmel), und nie mehr als neun
 * Einheiten über dem Wunsch.
 */
export function sichtHoehe(blick: Blick3, ballX: number, ballZ: number, ballHoch: number, boden: (x: number, z: number) => number, luft = 0.45): number {
  const wunsch = blick.ort[1];
  let noetig = Math.max(wunsch, boden(blick.ort[0], blick.ort[2]) + 1.2);
  const fuss = ballHoch + 0.3;
  for (let i = 2; i <= 10; i += 1) {
    const f = i / 11;
    const x = ballX + (blick.ort[0] - ballX) * f;
    const z = ballZ + (blick.ort[2] - ballZ) * f;
    const grund = boden(x, z) + luft;
    // Die Linie vom Ball zur Kamera muss an dieser Stelle über dem Grund liegen.
    const dafuer = fuss + (grund - fuss) / f;
    if (dafuer > noetig) noetig = dafuer;
  }
  return Math.min(noetig, wunsch + 9);
}

/**
 * Steht ein Teil (ein Kreis mit dem Halbmesser `radius` um `(tx, tz)`, das bis
 * `oben` aufragt) zwischen Kamera `k` und Ball `b`?
 *
 * Auch wenn die Kamera selbst IM Kreis steht (in einer Baumkrone, in einem
 * Haus), verdeckt das Teil. Was dagegen erst am Ball oder dahinter steht,
 * verdeckt ihn nicht.
 */
export function verdeckt(kx: number, ky: number, kz: number, bx: number, by: number, bz: number, tx: number, tz: number, radius: number, oben: number): boolean {
  const dx = bx - kx;
  const dz = bz - kz;
  const lq = dx * dx + dz * dz;
  let f = lq > 1e-9 ? ((tx - kx) * dx + (tz - kz) * dz) / lq : 0;
  if (f < 0) f = 0;
  if (f > 0.97) return false;
  const px = kx + dx * f - tx;
  const pz = kz + dz * f - tz;
  if (px * px + pz * pz > radius * radius) return false;
  // Die Sichtlinie an der Stelle, an der sie dem Teil am nächsten kommt: Liegt sie darüber, schaut man über das Teil hinweg.
  const linie = ky + (by - ky) * f;
  return linie < oben + 0.15;
}

/** Bewegt `von` einen Schritt auf `nach` zu; `anteil` aus `folgeAnteil`. */
export function naehere(von: Vektor3, nach: Vektor3, anteil: number): Vektor3 {
  return [
    von[0] + (nach[0] - von[0]) * anteil,
    von[1] + (nach[1] - von[1]) * anteil,
    von[2] + (nach[2] - von[2]) * anteil,
  ];
}

/** Wie `naehere`, aber für einen ganzen Blick und ohne etwas anzulegen: `blick` rückt auf `soll` zu. */
export function fuehreNach(blick: Blick3, soll: Blick3, anteil: number): Blick3 {
  for (let i = 0; i < 3; i += 1) {
    blick.ort[i] += (soll.ort[i] - blick.ort[i]) * anteil;
    blick.ziel[i] += (soll.ziel[i] - blick.ziel[i]) * anteil;
  }
  return blick;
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
