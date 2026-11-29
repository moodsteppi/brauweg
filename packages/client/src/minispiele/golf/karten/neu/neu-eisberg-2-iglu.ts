import type { Karte } from '../../karte';

/**
 * Eisberg 2 — Im Iglu ist der Boden eine Kuhle: Wer durch die Tür trifft, dem
 * rollt der Ball von selbst ins Loch.
 *
 * Das Iglu ist ein Achteck aus Wänden mit zwei Öffnungen. Die Tür vorn ist
 * schmal (1,7 E) und zeigt zum Abschlag, die Öffnung hinten ist breiter
 * (2,3 E). Drinnen fällt der Boden zur Mitte hin ab, und dort liegt das Loch.
 * Wer zu fest durch die Tür kommt, rollt durch die Kuhle hindurch und hinten
 * wieder hinaus.
 *
 *   y  5,7 ─ die hintere Öffnung
 *   y  9 ─ das Loch in der Mitte des Iglus bei (7, 9); die Kuhle ist 0,5 E
 *          tief und 3 E im Umkreis
 *   y 12,3 ─ die Tür, mit zwei kurzen Pfosten verengt
 *   y 20,3 ─ Abschlag
 *
 * Sicher: am Iglu vorbei nach hinten legen und durch die breite Öffnung
 * hineinputten.
 * Abkürzung: mit halber Kraft durch die Tür — ein Schlag.
 *
 * Kisten: links und rechts neben dem Iglu und hinter ihm.
 */
export const bahn: Karte = {
  id: 'neu-eisberg-2-iglu',
  name: 'Das Iglu',
  schwierigkeit: 3,
  breite: 14,
  hoehe: 24,
  par: 2,
  schlagLimit: 6,
  zeitLimitS: 60,
  abschlaege: [
    [6.5, 20.3],
    [7.5, 20.3],
    [6.5, 21.4],
    [7.5, 21.4],
  ],
  loch: [7, 9],
  waende: [
    { ax: 10.326, ay: 10.378, bx: 8.378, by: 12.326, dicke: 0.6 },
    { ax: 5.622, ay: 12.326, bx: 3.674, by: 10.378, dicke: 0.6 },
    { ax: 3.674, ay: 10.378, bx: 3.674, by: 7.622, dicke: 0.6 },
    { ax: 3.674, ay: 7.622, bx: 5.622, by: 5.674, dicke: 0.6 },
    { ax: 8.378, ay: 5.674, bx: 10.326, by: 7.622, dicke: 0.6 },
    { ax: 10.326, ay: 7.622, bx: 10.326, by: 10.378, dicke: 0.6 },
    { x: 5.4, y: 12.05, w: 0.75, h: 0.55 },
    { x: 7.85, y: 12.05, w: 0.75, h: 0.55 },
  ],
  zonen: [],
  hoehen: [{ art: 'huegel', x: 7, y: 9, r: 3, hoch: -0.5 }],
  kisten: [
    [1.5, 9],
    [12.5, 9],
    [7, 2.2],
  ],
  dekor: 'eis',
  kurs: 'eisberg',
  thema: 'Eisberg',
  beschreibung: 'Im Iglu ist der Boden eine Kuhle: Wer durch die Tür trifft, dem rollt der Ball von selbst ins Loch.',
  tags: ['mulde', 'tor', 'waende'],
};
