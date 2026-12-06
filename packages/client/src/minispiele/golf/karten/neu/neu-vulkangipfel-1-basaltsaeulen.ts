import type { Karte } from '../../karte';

/**
 * Vulkangipfel 1 — Die Basaltsäulen: Von Säule zu Säule über die Lava, auf
 * Stegen kaum breiter als drei Bälle — oder rechts mit einem Satz über die
 * Schanze.
 *
 * Die Lava ist Wasser mit anderem Bild: Strafschlag, und der Ball liegt wieder
 * dort, wo er geschlagen wurde. Sie füllt alles zwischen den Basaltwegen, 1,5 E
 * tiefer. Die beiden linken Stege liegen gegeneinander versetzt: Wer auf der
 * Säule dazwischen nicht anhält, rollt geradeaus in die Lava.
 *
 *   y  0 bis  8 ─ der Lochplatz (x 1 bis 13); das Loch bei (7, 3,5)
 *   y  8 bis 12 ─ zwei Stege hinauf: links (x 4,3 bis 6,3), rechts (x 9,5 bis
 *          11,5)
 *   y 12 bis 17 ─ zwei Säulen: links (x 1 bis 6,5), rechts (x 8 bis 13) mit
 *          einem Aschefeld oben, das den Sprung fängt
 *   y 17 bis 21 ─ der Steg links (x 2,6 bis 4,6)
 *   y 21 bis 23,5 ─ rechts die breite Schanze (x 7,5 bis 12,5), genau vor dem
 *          Abschlag
 *   y 21 bis 27 ─ der Startplatz
 *
 * Sicher: nach links vor den Steg legen, hinauf, auf der linken Säule
 * anhalten, schräg den zweiten Steg hinauf. Wer die Linie trifft, rollt von der
 * Säule bis ans Loch.
 * Abkürzung: geradeaus über die Schanze ins Aschefeld, den rechten Steg
 * hinauf, putten.
 *
 * Kisten: links am Start, auf der linken Säule und rechts auf dem Lochplatz.
 */
export const bahn: Karte = {
  id: 'neu-vulkangipfel-1-basaltsaeulen',
  name: 'Die Basaltsäulen',
  schwierigkeit: 4,
  breite: 14,
  hoehe: 27,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 105,
  abschlaege: [
    [9.4, 24.6],
    [10.6, 24.6],
    [9.4, 25.6],
    [10.6, 25.6],
  ],
  loch: [7, 3.5],
  waende: [],
  zonen: [
    // Die Lava: alles zwischen den Basaltwegen (aus den Wegen errechnet).
    { art: 'wasser', x: 0, y: 0, w: 1, h: 8 },
    { art: 'wasser', x: 13, y: 0, w: 1, h: 8 },
    { art: 'wasser', x: 0, y: 8, w: 4.3, h: 4 },
    { art: 'wasser', x: 6.3, y: 8, w: 3.2, h: 4 },
    { art: 'wasser', x: 11.5, y: 8, w: 2.5, h: 4 },
    { art: 'wasser', x: 0, y: 12, w: 1, h: 5 },
    { art: 'wasser', x: 6.5, y: 12, w: 1.5, h: 5 },
    { art: 'wasser', x: 13, y: 12, w: 1, h: 5 },
    { art: 'wasser', x: 0, y: 17, w: 2.6, h: 4 },
    { art: 'wasser', x: 4.6, y: 17, w: 9.4, h: 4 },
    { art: 'sand', x: 8, y: 12, w: 5, h: 2.5 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 1, h: 8, hoch: -1.5 },
    { art: 'plateau', x: 13, y: 0, w: 1, h: 8, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 8, w: 4.3, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 6.3, y: 8, w: 3.2, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 11.5, y: 8, w: 2.5, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 12, w: 1, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 6.5, y: 12, w: 1.5, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 13, y: 12, w: 1, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 17, w: 2.6, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 4.6, y: 17, w: 9.4, h: 4, hoch: -1.5 },
    { art: 'rampe', x: 7.5, y: 21, w: 5, h: 2.5, nach: 'n', von: 0, bis: 1 },
  ],
  kisten: [
    [3, 25],
    [3.5, 14.5],
    [11.5, 2.5],
  ],
  dekor: 'wueste',
  kurs: 'vulkangipfel',
  thema: 'Vulkangipfel',
  beschreibung: 'Von Säule zu Säule über die Lava, auf Stegen kaum breiter als drei Bälle — oder mit einem Satz über die Schanze.',
  tags: ['steg', 'schanze', 'lava'],
};
