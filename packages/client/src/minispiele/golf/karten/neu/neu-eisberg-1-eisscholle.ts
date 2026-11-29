import type { Karte } from '../../karte';

/**
 * Eisberg 1 — Auf der Scholle bremst nichts: Schwung für die Rampe dahinter,
 * oder der Ball rutscht bis zum Abschlag zurück.
 *
 * Die erste Eisfläche. Ein Ball verliert auf ihr kaum Tempo — genau richtig
 * für die Rampe zum Loch, die gleich dahinter beginnt. Wer aber zu schwach
 * oder viel zu fest schlägt, rollt die Rampe wieder herunter und gleitet
 * über die ganze Scholle zurück.
 *
 *   y  0 bis  5 ─ das Podest mit dem Loch, 0,75 E hoch; das Loch links bei
 *          (3,5, 2,5)
 *   y  5 bis  8 ─ die Rampe hinauf (x 4,5 bis 9,5)
 *   y  9,5 bis 16 ─ die Eisscholle (x 3 bis 11); links und rechts von ihr
 *          je 3 E Schnee
 *   y 21 ─ Abschlag
 *
 * Sicher: außen durch den Schnee bis vor die Rampe legen, dann ein kurzer
 * Schlag hinauf und ein Putt.
 * Abkürzung: mit zwei Dritteln bis drei Vierteln Kraft gerade über die
 * Scholle und die Rampe hinauf.
 *
 * Kisten: links und rechts neben der Scholle im Schnee und rechts oben auf
 * dem Podest.
 */
export const bahn: Karte = {
  id: 'neu-eisberg-1-eisscholle',
  name: 'Die Eisscholle',
  schwierigkeit: 3,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 7,
  zeitLimitS: 75,
  abschlaege: [
    [7, 21],
    [5.8, 21],
    [8.2, 21],
    [7, 22.2],
  ],
  loch: [3.5, 2.5],
  waende: [],
  zonen: [{ art: 'eis', x: 3, y: 9.5, w: 8, h: 6.5 }],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 14, h: 5, hoch: 0.75 },
    { art: 'rampe', x: 4.5, y: 5, w: 5, h: 3, nach: 'n', von: 0, bis: 0.75 },
  ],
  kisten: [
    [1.5, 13],
    [12.5, 13],
    [11, 2.5],
  ],
  dekor: 'eis',
  kurs: 'eisberg',
  thema: 'Eisberg',
  beschreibung: 'Auf der Scholle bremst nichts: Schwung für die Rampe dahinter — oder bis zum Abschlag zurück.',
  tags: ['eis', 'rampe', 'plateau'],
};
