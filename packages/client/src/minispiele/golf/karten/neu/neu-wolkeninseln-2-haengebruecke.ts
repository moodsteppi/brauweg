import type { Karte } from '../../karte';

/**
 * Wolkeninseln 2 — Die Hängebrücke: ein schmaler Steg ohne Geländer, in der
 * Mitte eine Insel mit einem Pilz, der jeden zu geraden Ball zurückwirft.
 *
 *   y  0 bis  7 ─ die Lochinsel; das Loch bei (7, 3)
 *   y  7 bis 12 ─ der obere Steg (x 6,25 bis 7,75)
 *   y 12 bis 16 ─ die Mittelinsel (x 3 bis 12,5), der Pilz bei (7, 14),
 *          rechts ein Sandbeet
 *   y 16 bis 20 ─ der untere Steg
 *   y 20 bis 22,5 ─ rechts die Schanze (x 9,5 bis 12,5)
 *   y 20 bis 26 ─ die Startinsel; Abschlag rechts bei y 23,5, genau vor der
 *          Schanze
 *
 * Sicher: schräg nach links auf den unteren Steg, hinauf bis vor den Pilz,
 * an ihm vorbei auf den oberen Steg, putten.
 * Abkürzung: mit gut halber Kraft gerade über die Schanze ins Sandbeet der
 * Mittelinsel — der Steg bleibt einem erspart, der Pilz nicht.
 *
 * Kisten: links auf der Startinsel und links und rechts auf der Lochinsel.
 */
export const bahn: Karte = {
  id: 'neu-wolkeninseln-2-haengebruecke',
  name: 'Die Hängebrücke',
  schwierigkeit: 4,
  breite: 14,
  hoehe: 26,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 105,
  abschlaege: [
    [10.4, 23.5],
    [11.6, 23.5],
    [10.4, 24.7],
    [11.6, 24.7],
  ],
  loch: [7, 3],
  waende: [],
  zonen: [
    { art: 'wasser', x: 0, y: 16, w: 6.25, h: 4 },
    { art: 'wasser', x: 7.75, y: 16, w: 6.25, h: 4 },
    { art: 'wasser', x: 0, y: 12, w: 3, h: 4 },
    { art: 'wasser', x: 12.5, y: 12, w: 1.5, h: 4 },
    { art: 'wasser', x: 0, y: 7, w: 6.25, h: 5 },
    { art: 'wasser', x: 7.75, y: 7, w: 6.25, h: 5 },
    { art: 'bumper', x: 7, y: 14, r: 0.6 },
    { art: 'sand', x: 9.5, y: 12, w: 3, h: 4 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 16, w: 6.25, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 7.75, y: 16, w: 6.25, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 12, w: 3, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 12.5, y: 12, w: 1.5, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 7, w: 6.25, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 7.75, y: 7, w: 6.25, h: 5, hoch: -1.5 },
    { art: 'rampe', x: 9.5, y: 20, w: 3, h: 2.5, nach: 'n', von: 0, bis: 1 },
  ],
  kisten: [
    [3, 23.5],
    [11.5, 3.5],
    [2.5, 3.5],
  ],
  dekor: 'wiese',
  kurs: 'wolkeninseln',
  thema: 'Wolkeninseln',
  beschreibung: 'Ein schmaler Steg ohne Geländer, und in der Mitte wirft ein Pilz jeden zu geraden Ball zurück.',
  tags: ['steg', 'bumper', 'schanze'],
};
