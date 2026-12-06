import type { Karte } from '../../karte';

/**
 * Vulkangipfel 5 — Die Glutschanze: Gerade vor dem Abschlag steht die steilste
 * Schanze des Kurses, und dahinter liegen neun Einheiten Lava bis zum
 * Aschefeld. Wer sich nicht traut, nimmt rechts den Obsidiansteg.
 *
 *   y  0 bis  5 ─ der Lochplatz (x 1 bis 13); das Loch bei (8, 2,5)
 *   y  5 bis  8 ─ zwei Stege hinauf: links vom Aschefeld (x 4,7 bis 6,3),
 *          rechts von der Säule (x 11 bis 12,6)
 *   y  8 bis 12,5 ─ links das Aschefeld (x 3 bis 8): Sand, der den Sprung fängt
 *   y  8 bis 13 ─ rechts die Säule (x 10 bis 13,5)
 *   y 13 bis 21 ─ rechts der Obsidiansteg (x 11,5 bis 13,5), glatt wie Eis
 *   y 21 bis 23,5 ─ die Schanze (x 4 bis 7), 1,25 E hoch an der Kante
 *   y 21 bis 27 ─ der Startplatz
 *
 * Sicher: rechts sanft über den Obsidian auf die Säule, den Steg hinauf,
 * putten.
 * Abkürzung: mit viel Kraft über die Schanze ins Aschefeld.
 *
 * Kisten: rechts am Start, auf der Säule und links am Loch.
 */
export const bahn: Karte = {
  id: 'neu-vulkangipfel-5-glutschanze',
  name: 'Die Glutschanze',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 27,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 105,
  abschlaege: [
    [4.9, 24.6],
    [6.1, 24.6],
    [4.9, 25.6],
    [6.1, 25.6],
  ],
  loch: [8, 2.5],
  waende: [],
  zonen: [
    // Die Lava: alles zwischen den Basaltwegen (aus den Wegen errechnet).
    { art: 'wasser', x: 0, y: 0, w: 1, h: 5 },
    { art: 'wasser', x: 13, y: 0, w: 1, h: 5 },
    { art: 'wasser', x: 0, y: 5, w: 4.7, h: 3 },
    { art: 'wasser', x: 6.3, y: 5, w: 4.7, h: 3 },
    { art: 'wasser', x: 12.6, y: 5, w: 1.4, h: 3 },
    { art: 'wasser', x: 0, y: 8, w: 3, h: 4.5 },
    { art: 'wasser', x: 8, y: 8, w: 2, h: 4.5 },
    { art: 'wasser', x: 13.5, y: 8, w: 0.5, h: 13 },
    { art: 'wasser', x: 0, y: 12.5, w: 10, h: 0.5 },
    { art: 'wasser', x: 0, y: 13, w: 11.5, h: 8 },
    { art: 'eis', x: 11.5, y: 13, w: 2, h: 8 },
    { art: 'sand', x: 3, y: 8, w: 5, h: 4.5 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 1, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 13, y: 0, w: 1, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 5, w: 4.7, h: 3, hoch: -1.5 },
    { art: 'plateau', x: 6.3, y: 5, w: 4.7, h: 3, hoch: -1.5 },
    { art: 'plateau', x: 12.6, y: 5, w: 1.4, h: 3, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 8, w: 3, h: 4.5, hoch: -1.5 },
    { art: 'plateau', x: 8, y: 8, w: 2, h: 4.5, hoch: -1.5 },
    { art: 'plateau', x: 13.5, y: 8, w: 0.5, h: 13, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 12.5, w: 10, h: 0.5, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 13, w: 11.5, h: 8, hoch: -1.5 },
    { art: 'rampe', x: 4, y: 21, w: 3, h: 2.5, nach: 'n', von: 0, bis: 1.25 },
  ],
  kisten: [
    [10, 23.5],
    [11.7, 10.5],
    [2.5, 2.5],
  ],
  dekor: 'wueste',
  kurs: 'vulkangipfel',
  thema: 'Vulkangipfel',
  beschreibung: 'Die steilste Schanze des Kurses und dahinter neun Einheiten Lava — wer sich nicht traut, nimmt den glatten Obsidiansteg.',
  tags: ['schanze', 'eis', 'sand', 'lava'],
};
