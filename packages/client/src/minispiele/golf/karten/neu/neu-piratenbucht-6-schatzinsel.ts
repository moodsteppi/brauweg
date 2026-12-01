import type { Karte } from '../../karte';

/**
 * Piratenbucht 6 — Das Loch liegt auf einer Insel: außen über den Damm oder
 * durch den Mahlstrom, der den Ball verschluckt und drüben ausspuckt.
 *
 * Der Mahlstrom (ein Strudel mit Auswurf) liegt am Ende einer Landzunge, die
 * genau vor dem Abschlag in die Lagune ragt. Wer mit dem richtigen Tempo
 * hineinrollt, den zieht er ein und legt ihn auf der Insel ab. Wer zu fest
 * schlägt, rollt hindurch und ins Wasser.
 *
 *   y  2 bis 8,5 ─ die Insel (x 3,5 bis 10), 0,4 E hoch; das Loch bei (6, 5),
 *          der Auswurf des Mahlstroms bei (8,2, 6,5)
 *   y  4 bis 7 ─ die kurze Rampe vom Damm auf die Insel (x 10 bis 11), über
 *          den schmalen Kanal zwischen beiden
 *   x 11 bis 14 ─ der Damm an der rechten Bande entlang, mit einem Stück Sand
 *   y  9,5 bis 15 ─ die Landzunge (x 5 bis 9) mit dem Mahlstrom bei
 *          (7, 11,25)
 *   y 15 ─ das Ufer; davor ist alles Land
 *   y 22 ─ Abschlag, vor der Landzunge
 *
 * Sicher: nach rechts an den Damm legen, den Damm hinauf, über die Rampe auf
 * die Insel, putten.
 * Abkürzung: mit halber Kraft gerade in den Mahlstrom, dann ein Putt.
 *
 * Kisten: auf dem Damm, links am Ufer und in der Ecke der Insel.
 */
export const bahn: Karte = {
  id: 'neu-piratenbucht-6-schatzinsel',
  name: 'Die Schatzinsel',
  schwierigkeit: 4,
  breite: 14,
  hoehe: 26,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 105,
  abschlaege: [
    [6.55, 22],
    [7.45, 22],
    [6.55, 23.2],
    [7.45, 23.2],
  ],
  loch: [6, 5],
  waende: [],
  zonen: [
    // Die Lagune, in Stücken um Insel und Landzunge herum.
    { art: 'wasser', x: 0, y: 0, w: 11, h: 2 },
    { art: 'wasser', x: 0, y: 2, w: 3.5, h: 13 },
    { art: 'wasser', x: 3.5, y: 8.5, w: 7.5, h: 1 },
    { art: 'wasser', x: 3.5, y: 9.5, w: 1.5, h: 5.5 },
    { art: 'wasser', x: 9, y: 9.5, w: 2, h: 5.5 },
    // Der Kanal zwischen Insel und Damm, von der Rampe unterbrochen.
    { art: 'wasser', x: 10, y: 2, w: 1, h: 2 },
    { art: 'wasser', x: 10, y: 7, w: 1, h: 1.5 },
    { art: 'strudel', x: 7, y: 11.25, r: 1.5, staerke: 14, ziel: { x: 8.2, y: 6.5 } },
    { art: 'sand', x: 11, y: 10, w: 3, h: 2 },
  ],
  hoehen: [
    { art: 'plateau', x: 3.5, y: 2, w: 6.5, h: 6.5, hoch: 0.4 },
    { art: 'rampe', x: 10, y: 4, w: 1, h: 3, nach: 'w', von: 0, bis: 0.4 },
  ],
  kisten: [
    [12.5, 13],
    [2.5, 19],
    [4.8, 3.2],
  ],
  dekor: 'wueste',
  kurs: 'piratenbucht',
  thema: 'Piratenbucht',
  beschreibung: 'Zur Insel führt der Damm außen herum — oder der Mahlstrom, der den Ball verschluckt und drüben ausspuckt.',
  tags: ['strudel', 'wasser', 'insel'],
};
