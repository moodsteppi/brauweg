import type { Karte } from '../../karte';

/**
 * Wolkeninseln 1 — Der erste Sprung: über die Schanze quer über die Wolken
 * auf die Lochinsel, oder rechts über den schmalen Steg.
 *
 * Zwischen den Inseln liegt nichts als Wolken, 1,5 E tiefer. Wer hineinfällt,
 * bekommt einen Strafschlag und spielt von der Stelle davor noch einmal —
 * dieselbe Regel wie beim Wasser, das hier als Wolkendecke gemalt ist.
 *
 *   y  0 bis 13 ─ die Lochinsel; das Loch bei (5, 4)
 *   y 13 bis 19 ─ die Wolkenkluft, rechts der Steg (x 10,5 bis 12,5)
 *   y 19 bis 21,5 ─ die Schanze (x 4,5 bis 7,5), 0,8 E hoch an der Kante
 *   y 21,5 bis 26 ─ die Startinsel; Abschlag bei y 23,5
 *
 * Sicher: rechts über den Steg, dann zum Loch.
 * Abkürzung: mit drei Vierteln Kraft gerade über die Schanze — der Sprung trägt
 * über die Kluft, und es bleibt ein Putt.
 *
 * Kisten: links auf der Startinsel, rechts oben und links auf der Lochinsel.
 */
export const bahn: Karte = {
  id: 'neu-wolkeninseln-1-absprung',
  name: 'Der erste Sprung',
  schwierigkeit: 3,
  breite: 14,
  hoehe: 26,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [5.4, 23.5],
    [6.6, 23.5],
    [5.4, 24.7],
    [6.6, 24.7],
  ],
  loch: [5, 4],
  waende: [],
  zonen: [
    { art: 'wasser', x: 0, y: 14, w: 10.5, h: 5 },
    { art: 'wasser', x: 12.5, y: 14, w: 1.5, h: 5 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 14, w: 10.5, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 12.5, y: 14, w: 1.5, h: 5, hoch: -1.5 },
    { art: 'rampe', x: 4.5, y: 19, w: 3, h: 2.5, nach: 'n', von: 0, bis: 1 },
  ],
  kisten: [
    [2, 22.5],
    [11.5, 4],
    [2, 9],
  ],
  dekor: 'wiese',
  kurs: 'wolkeninseln',
  thema: 'Wolkeninseln',
  beschreibung: 'Über die Schanze quer über die Wolken auf die Lochinsel — oder vorsichtig rechts über den schmalen Steg.',
  tags: ['schanze', 'insel', 'steg'],
};
