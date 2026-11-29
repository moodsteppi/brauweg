import type { Karte } from '../../karte';

/**
 * Burghof 5 — Zwei Treppen führen auf den Turm: links die breite mit Absatz,
 * geradeaus die steile, schmale Stiege.
 *
 * Das Loch liegt oben, 1,6 E über dem Hof. Die breite Treppe verzeiht fast
 * alles: Wer zu schwach schlägt, rollt nur bis zum Absatz zurück. Die Stiege
 * ist steil und nur gut 2 E breit — wer sie schief nimmt, fällt seitlich
 * herunter und steht wieder im Hof.
 *
 *   y  0 bis  9 ─ die Turmplatte, 1,6 E hoch, über die ganze Breite; das
 *          Loch links bei (4,5, 4,5)
 *   y  9 bis 13 ─ rechts die Stiege (x 9,2 bis 11,4, 1,6 E auf 4 E)
 *   y  9 bis 12 ─ links der zweite Lauf der breiten Treppe (0,8 auf 1,6 E)
 *   y 12 bis 16 ─ der Absatz, 0,8 E hoch (x 0 bis 7)
 *   y 16 bis 19,5 ─ der erste Lauf (x 0,5 bis 6,5, 0,8 E auf 3,5 E)
 *   y 21,3 ─ Abschlag, vor der Stiege
 *
 * Sicher: nach links vor die breite Treppe legen, hinauf (mit Pause auf dem
 * Absatz oder in einem Zug), putten.
 * Abkürzung: gerade und mit gut drei Vierteln Kraft die Stiege hinauf — ein
 * Schlag bis oben.
 *
 * Kisten: auf dem Absatz (der Lohn der breiten Treppe), unten rechts im Hof
 * und oben rechts auf der Turmplatte.
 */
export const bahn: Karte = {
  id: 'neu-burghof-5-turmtreppe',
  name: 'Die Turmtreppe',
  schwierigkeit: 2,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 75,
  abschlaege: [
    [9.8, 21.3],
    [10.8, 21.3],
    [9.8, 22.4],
    [10.8, 22.4],
  ],
  loch: [4.5, 4.5],
  waende: [],
  zonen: [],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 14, h: 9, hoch: 1.6 },
    // Die breite Treppe: Lauf, Absatz, Lauf.
    { art: 'plateau', x: 0, y: 12, w: 7, h: 4, hoch: 0.8 },
    { art: 'rampe', x: 0.5, y: 16, w: 6, h: 3.5, nach: 'n', von: 0, bis: 0.8 },
    { art: 'rampe', x: 0.5, y: 9, w: 6, h: 3, nach: 'n', von: 0.8, bis: 1.6 },
    // Die Stiege.
    { art: 'rampe', x: 9.2, y: 9, w: 2.2, h: 4, nach: 'n', von: 0, bis: 1.6 },
  ],
  kisten: [
    [2, 14],
    [12.6, 17],
    [11.8, 3.5],
  ],
  dekor: 'wiese',
  kurs: 'burghof',
  thema: 'Burghof',
  beschreibung: 'Die breite Treppe mit Absatz oder die steile Stiege: Beide führen auf den Turm.',
  tags: ['rampe', 'plateau', 'treppe'],
};
