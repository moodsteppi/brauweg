import type { Karte } from '../../karte';

/**
 * Piratenbucht 4 — Das Wrack liegt schief: Auf dem Deck rollt alles nach
 * Backbord, und dort fehlt die Reling.
 *
 * Das ganze Deck ist eine sanfte Schräge (3,5 %), links hoch, rechts tief. Ein
 * Ball bleibt darauf liegen, aber jeder Putt driftet nach rechts — auf 6 E
 * gut anderthalb. Am rechten Rand fällt er ins Wasser.
 *
 *   y  0 bis 13,6 ─ das Deck (x 0 bis 13), um 1 E über dem Strand; das Loch
 *          auf der hohen Seite bei (4, 4,5)
 *   x 13 bis 14 ─ Wasser entlang der tiefen Seite
 *   y 13,6 ─ die Heckreling: zwei Wände, dazwischen mündet der Laufsteg
 *   y 14 bis 18 ─ der Laufsteg hinauf (x 5,5 bis 8,5, 1 E auf 4 E)
 *   y 20,6 ─ Abschlag am Strand
 *
 * Sicher: mit zwei Dritteln Kraft den Laufsteg hinauf und oben liegen
 * bleiben, dann bergauf vorhalten und in zwei kurzen Putts zum Loch.
 * Abkürzung: den Laufsteg schräg von rechts unten nach links oben nehmen
 * und mit Schwung über das Deck — der Hang trägt den Ball in einem Bogen
 * zum Loch. Wer dabei das Ende der Reling streift, landet im Wasser.
 *
 * Kisten: zwei auf der tiefen Seite des Decks (nah am offenen Rand) und eine
 * links am Strand.
 */
export const bahn: Karte = {
  id: 'neu-piratenbucht-4-wrack',
  name: 'Das Wrack',
  schwierigkeit: 3,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [6.4, 20.6],
    [7.6, 20.6],
    [6.4, 21.8],
    [7.6, 21.8],
  ],
  loch: [4, 4.5],
  waende: [
    { x: 0, y: 13.6, w: 5.5, h: 0.4 },
    { x: 8.5, y: 13.6, w: 4.5, h: 0.4 },
  ],
  zonen: [{ art: 'wasser', x: 13, y: 0, w: 1, h: 14 }],
  hoehen: [
    { art: 'plateau', x: 13, y: 0, w: 1, h: 14, hoch: -0.5 },
    { art: 'rampe', x: 0, y: 0, w: 13, h: 14, nach: 'w', von: 0.77, bis: 1.23 },
    { art: 'rampe', x: 5.5, y: 14, w: 3, h: 4, nach: 'n', von: 0, bis: 1 },
  ],
  kisten: [
    [10.5, 8],
    [10, 2.5],
    [2.5, 18.5],
  ],
  dekor: 'wueste',
  kurs: 'piratenbucht',
  thema: 'Piratenbucht',
  beschreibung: 'Das Wrack liegt schief: Auf dem Deck rollt alles nach Backbord, und dort fehlt die Reling.',
  tags: ['schraege', 'wasser', 'rampe'],
};
