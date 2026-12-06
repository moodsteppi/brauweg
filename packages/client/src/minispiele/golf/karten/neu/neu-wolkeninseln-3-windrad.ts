import type { Karte } from '../../karte';

/**
 * Wolkeninseln 3 — Das Windrad: Die Flügel drehen sich genau vor dem Steg
 * zur Lochinsel. Wer im falschen Augenblick kommt, fliegt in die Wolken.
 *
 *   y  0 bis  5 ─ die Lochinsel; das Loch bei (7, 2,5)
 *   y  5 bis  9 ─ der obere Steg in der Mitte (x 5,5 bis 8,5)
 *   y  9 bis 15 ─ die Mittelinsel; das Windrad bei (7, 10,8)
 *   y 15 bis 19 ─ die untere Kluft, links der Steg (x 1 bis 3)
 *   y 19 bis 21,5 ─ die Schanze in der Mitte (x 5,5 bis 8,5)
 *   y 19 bis 26 ─ die Startinsel; Abschlag bei y 23
 *
 * Sicher: links über den Steg, auf der Mittelinsel vor das Windrad legen,
 * im richtigen Takt hindurch.
 * Abkürzung: gerade über die Schanze auf die Mittelinsel.
 *
 * Kisten: rechts auf der Startinsel, links auf der Mittelinsel und rechts
 * auf der Lochinsel.
 */
export const bahn: Karte = {
  id: 'neu-wolkeninseln-3-windrad',
  name: 'Das Windrad',
  schwierigkeit: 4,
  breite: 14,
  hoehe: 26,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [6.4, 23],
    [7.6, 23],
    [6.4, 24.2],
    [7.6, 24.2],
  ],
  loch: [7, 2.5],
  waende: [],
  zonen: [
    { art: 'wasser', x: 0, y: 15, w: 1, h: 4 },
    { art: 'wasser', x: 3, y: 15, w: 11, h: 4 },
    { art: 'wasser', x: 0, y: 5, w: 5.5, h: 4 },
    { art: 'wasser', x: 8.5, y: 5, w: 5.5, h: 4 },
    { art: 'drehkreuz', x: 7, y: 10.8, laenge: 3.6, gradJeTakt: 3, phase: 0 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 15, w: 1, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 3, y: 15, w: 11, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 5, w: 5.5, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 8.5, y: 5, w: 5.5, h: 4, hoch: -1.5 },
    { art: 'rampe', x: 5.5, y: 19, w: 3, h: 2.5, nach: 'n', von: 0, bis: 1 },
  ],
  kisten: [
    [11.5, 23.5],
    [2.5, 12.5],
    [11.5, 2.5],
  ],
  dekor: 'wiese',
  kurs: 'wolkeninseln',
  thema: 'Wolkeninseln',
  beschreibung: 'Die Flügel des Windrads drehen sich genau vor dem Steg zur Lochinsel: Wer im falschen Takt kommt, fliegt in die Wolken.',
  tags: ['drehkreuz', 'steg', 'schanze'],
};
