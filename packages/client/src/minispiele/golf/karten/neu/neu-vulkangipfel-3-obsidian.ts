import type { Karte } from '../../karte';

/**
 * Vulkangipfel 3 — Die Obsidianbrücke: Über die Lava führt nur eine Brücke aus
 * glattem schwarzem Glas, und dahinter wartet ein schmaler Absatz.
 *
 * Auf dem Obsidian bremst nichts (die Zone `eis`): Wer zu fest schlägt, rutscht
 * über den Absatz hinaus in die Lava dahinter. Vom Absatz führt eine Rampe auf
 * den Kraterrand, 1,5 E hoch.
 *
 *   y  0 bis  6 ─ der Kraterrand (x 1 bis 13), 1,5 E hoch; das Loch bei (4, 2,5)
 *   y  6 bis 10 ─ die Rampe hinauf (x 9 bis 11,5)
 *   y 10 bis 14 ─ der Absatz (x 2 bis 12), links ein Felsbrocken, der prallt
 *   y 14 bis 22 ─ die Obsidianbrücke (x 5,5 bis 8,5)
 *   y 22 bis 28 ─ der Startplatz
 *
 * Sicher: sanft über die Brücke, auf dem Absatz vor die Rampe, hinauf, putten.
 * Mutig: von der Brücke gleich schräg die Rampe hinauf.
 *
 * Kisten: links am Start, links auf dem Absatz und rechts auf dem Kraterrand.
 */
export const bahn: Karte = {
  id: 'neu-vulkangipfel-3-obsidian',
  name: 'Die Obsidianbrücke',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 28,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 120,
  abschlaege: [
    [6.4, 24.5],
    [7.6, 24.5],
    [6.4, 25.7],
    [7.6, 25.7],
  ],
  loch: [4, 2.5],
  waende: [],
  zonen: [
    // Die Lava: alles zwischen den Basaltwegen (aus den Wegen errechnet).
    { art: 'wasser', x: 0, y: 0, w: 1, h: 6 },
    { art: 'wasser', x: 13, y: 0, w: 1, h: 6 },
    { art: 'wasser', x: 0, y: 6, w: 9, h: 4 },
    { art: 'wasser', x: 11.5, y: 6, w: 2.5, h: 4 },
    { art: 'wasser', x: 0, y: 10, w: 2, h: 4 },
    { art: 'wasser', x: 12, y: 10, w: 2, h: 4 },
    { art: 'wasser', x: 0, y: 14, w: 5.5, h: 8 },
    { art: 'wasser', x: 8.5, y: 14, w: 5.5, h: 8 },
    { art: 'eis', x: 5.5, y: 14, w: 3, h: 8 },
    { art: 'bumper', x: 5, y: 11.8, r: 0.6 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 1, h: 6, hoch: -1.5 },
    { art: 'plateau', x: 13, y: 0, w: 1, h: 6, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 6, w: 9, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 11.5, y: 6, w: 2.5, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 10, w: 2, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 12, y: 10, w: 2, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 14, w: 5.5, h: 8, hoch: -1.5 },
    { art: 'plateau', x: 8.5, y: 14, w: 5.5, h: 8, hoch: -1.5 },
    { art: 'plateau', x: 1, y: 0, w: 12, h: 6, hoch: 1.5 },
    { art: 'rampe', x: 9, y: 6, w: 2.5, h: 4, nach: 'n', von: 0, bis: 1.5 },
  ],
  kisten: [
    [2.5, 25],
    [3.5, 12.5],
    [11, 2.5],
  ],
  dekor: 'wueste',
  kurs: 'vulkangipfel',
  thema: 'Vulkangipfel',
  beschreibung: 'Über die Lava führt nur eine Brücke aus glattem Obsidian — und dahinter ein schmaler Absatz, über den man leicht hinausrutscht.',
  tags: ['eis', 'steg', 'rampe', 'lava'],
};
