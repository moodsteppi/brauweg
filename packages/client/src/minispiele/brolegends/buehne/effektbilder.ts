/**
 * BroLegends, Bühne: die Bögen mit Effektbildern (19.12.2026, mit Higgsfield erzeugt) und was in welchem Feld liegt.
 *
 * Jeder Bogen ist ein Raster gleich großer Felder, zeilenweise von links oben. Ein Bogen bleibt ein Bild, damit
 * alle Teilchen einer Mischart in einem Zeichenaufruf bleiben; `feld()` gibt den Ausschnitt in Texturkoordinaten
 * (v von unten gezählt, wie three.js es bei `flipY` erwartet).
 *
 * - `funken`: Leuchtteilchen auf Schwarz — additiv mischen, die Helligkeit ist die Deckkraft.
 * - `stuecke`: gemalte Brocken mit durchsichtigem Grund — normal mischen. `feder` und `frostfleck` haben beim
 *   Freistellen Ränder verloren; besser weglassen.
 * - `siegel`: Runensiegel auf Schwarz, von oben gesehen — additiv auf den Boden legen. Eins je Element, eins für
 *   Beschwörungen, ein leerer Warnring und ein Stern.
 * - `wesen`: kleine Wesen mit durchsichtigem Grund, von der Seite gemalt — als Bildtafeln, die zur Kamera schauen.
 *   Je zwei Flügelstellungen für Möwe und Fledermaus zum Wechseln.
 *
 * Einzelbilder daneben: `wappen-blau`, `wappen-rot` (Wappen der Teams, 256 px), `stahl` (bereifter Stahl, 256 px),
 * `rinde` (Rinde mit grünen Rissen, 512 px). Alle über `effektUrl(name)` aus bilder.ts.
 */

export const BOGEN = {
  funken: { teile: 4, felder: ['glimmen', 'stern', 'funkenstern', 'ring', 'blitz', 'blitzring', 'flamme', 'glut', 'schneeflocke', 'eissplitter', 'froststern', 'blattwirbel', 'schattenwisch', 'seelenkugel', 'lichtstreif', 'heilung'] },
  stuecke: { teile: 4, felder: ['rauch', 'schneewolke', 'staub', 'steinsplitter', 'holzsplitter', 'blatt', 'feder', 'wasser', 'eisbrocken', 'lava', 'riss', 'brandfleck', 'frostfleck', 'wurzel', 'schneeball', 'stein'] },
  siegel: { teile: 3, felder: ['eis', 'feuer', 'blitz', 'tier', 'erde', 'dunkel', 'beschwoerung', 'warnring', 'stern'] },
  wesen: { teile: 3, felder: ['moewe-auf', 'moewe-ab', 'moewe-sturz', 'fledermaus-auf', 'fledermaus-ab', 'wolke', 'irrlicht', 'irrlicht-offen', 'kugelblitz'] },
} as const;

export type Bogenname = keyof typeof BOGEN;

/** Der Ausschnitt eines Felds: linke untere Ecke (u, v) und Kantenlänge, alles in 0–1. `null`, wenn es das Feld nicht gibt. */
export function feld(bogen: Bogenname, name: string): { u: number; v: number; kante: number } | null {
  const b = BOGEN[bogen];
  const i = (b.felder as readonly string[]).indexOf(name);
  if (i < 0) return null;
  const kante = 1 / b.teile;
  return { u: (i % b.teile) * kante, v: 1 - (Math.floor(i / b.teile) + 1) * kante, kante };
}

/** Die Nummer eines Felds im Bogen `funken`: So wählt ein Teilchen der Art `gemalt` sein Bild (`feld` in buehne/vorrat.ts). */
export const funke = (name: (typeof BOGEN.funken.felder)[number]): number => BOGEN.funken.felder.indexOf(name);
