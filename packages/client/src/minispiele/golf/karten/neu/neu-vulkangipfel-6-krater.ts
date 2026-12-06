import type { Karte } from '../../karte';

/**
 * Vulkangipfel 6 — Der Krater: Das Loch liegt auf dem höchsten und kleinsten
 * Gipfel, 2,4 E über allem, und hinauf führt nur eine schmale Rampe. Mitten auf
 * dem Kraterboden dreht sich ein Steinkreuz.
 *
 * Das Kreuz steht nicht am Fuß der Rampe (so war der erste Entwurf): Dort
 * schlug es jeden Ball von der schmalen Rampe in die Lava, und auch der beste
 * Bot kam in zehn Schlägen nicht hinauf. Mitten auf dem Boden prallt man ab und
 * bleibt liegen.
 *
 *   y  0,5 bis 5 ─ der Gipfel (x 4,5 bis 9,5), 2,4 E hoch; das Loch bei (7, 2,5)
 *   y  5 bis 11 ─ die Rampe hinauf (x 5,7 bis 8,3)
 *   y 11 bis 17 ─ der Kraterboden (x 1 bis 13) mit zwei Felsbrocken; das Kreuz
 *          bei (7, 14) zwischen Steg und Rampe
 *   y 17 bis 23 ─ der Steg (x 5,8 bis 8,2), genau vor dem Abschlag
 *   y 23 bis 28 ─ der Startplatz
 *
 * Eine Abkürzung gibt es hier nicht: Den Steg, das Kreuz und die Rampe muss
 * jeder schaffen. Mutig ist, wer vom Steg aus gleich im Takt durch das Kreuz
 * bis an den Fuß der Rampe spielt.
 *
 * Kisten: links am Start, links und rechts auf dem Kraterboden.
 */
export const bahn: Karte = {
  id: 'neu-vulkangipfel-6-krater',
  name: 'Der Krater',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 28,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 120,
  abschlaege: [
    [6.4, 25.2],
    [7.6, 25.2],
    [6.4, 26.4],
    [7.6, 26.4],
  ],
  loch: [7, 2.5],
  waende: [],
  zonen: [
    // Die Lava: alles zwischen den Basaltwegen (aus den Wegen errechnet).
    { art: 'wasser', x: 0, y: 0, w: 14, h: 0.5 },
    { art: 'wasser', x: 0, y: 0.5, w: 4.5, h: 4.5 },
    { art: 'wasser', x: 9.5, y: 0.5, w: 4.5, h: 4.5 },
    { art: 'wasser', x: 0, y: 5, w: 5.7, h: 6 },
    { art: 'wasser', x: 8.3, y: 5, w: 5.7, h: 6 },
    { art: 'wasser', x: 0, y: 11, w: 1, h: 6 },
    { art: 'wasser', x: 13, y: 11, w: 1, h: 6 },
    { art: 'wasser', x: 0, y: 17, w: 5.8, h: 6 },
    { art: 'wasser', x: 8.2, y: 17, w: 5.8, h: 6 },
    { art: 'drehkreuz', x: 7, y: 14, laenge: 3, gradJeTakt: 3, phase: 45 },
    { art: 'bumper', x: 3.5, y: 12.5, r: 0.6 },
    { art: 'bumper', x: 10.5, y: 12.5, r: 0.6 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 14, h: 0.5, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 0.5, w: 4.5, h: 4.5, hoch: -1.5 },
    { art: 'plateau', x: 9.5, y: 0.5, w: 4.5, h: 4.5, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 5, w: 5.7, h: 6, hoch: -1.5 },
    { art: 'plateau', x: 8.3, y: 5, w: 5.7, h: 6, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 11, w: 1, h: 6, hoch: -1.5 },
    { art: 'plateau', x: 13, y: 11, w: 1, h: 6, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 17, w: 5.8, h: 6, hoch: -1.5 },
    { art: 'plateau', x: 8.2, y: 17, w: 5.8, h: 6, hoch: -1.5 },
    { art: 'plateau', x: 4.5, y: 0.5, w: 5, h: 4.5, hoch: 2.4 },
    { art: 'rampe', x: 5.7, y: 5, w: 2.6, h: 6, nach: 'n', von: 0, bis: 2.4 },
  ],
  kisten: [
    [2.5, 25.5],
    [2.5, 15.5],
    [11.5, 15.5],
  ],
  dekor: 'wueste',
  kurs: 'vulkangipfel',
  thema: 'Vulkangipfel',
  beschreibung: 'Das Loch liegt auf dem höchsten, kleinsten Gipfel. Hinauf führt eine schmale Rampe, und davor dreht sich ein Steinkreuz.',
  tags: ['rampe', 'drehkreuz', 'bumper', 'lava'],
};
