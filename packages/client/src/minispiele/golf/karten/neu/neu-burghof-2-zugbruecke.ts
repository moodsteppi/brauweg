import type { Karte } from '../../karte';

/**
 * Burghof 2 — Über den Burggraben führt nur die Zugbrücke, und die ist gewölbt.
 *
 * Die erste Bahn mit Höhe: eine sanfte Auffahrt, ein Stück eben, eine
 * Abfahrt. Wer zu zaghaft schlägt, rollt die Auffahrt wieder hinunter; wer
 * schief schlägt, fällt von der Brücke in den Graben.
 *
 *   y  3,8 ─ das Loch rechts oben bei (10,3, 3,8)
 *   y  7,5 bis  9,5 ─ Abfahrt von der Brücke (x 3,5 bis 8,5)
 *   y  9,5 bis 12,5 ─ der Graben: 3 E breit, 0,5 E tief, voll Wasser —
 *          links und rechts der Brücke bis an die Bande. Rechts reicht er
 *          neben der Abfahrt weiter bis y 7,5: Wasser wirkt nur am Boden, und
 *          seit dem 29.11.2026 fliegt ein Ball, der an der rechten Kante von
 *          der Brücke fällt, über die Ecke des Grabens — mit dem kurzen
 *          Graben lochte der beste Bot so vom Abschlag aus gerade ein.
 *   y 12,5 bis 14,5 ─ Auffahrt (0,5 E auf 2 E)
 *   y 19 ─ Abschlag
 *
 * Sicher: gerade über die Brücke (sie ist 5 E breit), dann zum Loch putten.
 * Abkürzung: schräg über die Brücke, dicht an ihrer rechten Kante entlang —
 * dann bleibt nur ein kurzer Putt. Die gerade Linie zum Loch gibt es nicht:
 * Sie führt über die Kante hinaus.
 *
 * Kisten: links vor dem Graben und links hinter ihm, beide abseits der
 * Linie zum Loch.
 */
export const bahn: Karte = {
  id: 'neu-burghof-2-zugbruecke',
  name: 'Die Zugbrücke',
  schwierigkeit: 1,
  breite: 12,
  hoehe: 22,
  par: 3,
  schlagLimit: 7,
  zeitLimitS: 60,
  abschlaege: [
    [6, 19],
    [4.8, 19],
    [7.2, 19],
    [6, 20.2],
  ],
  loch: [10.3, 3.8],
  waende: [],
  zonen: [
    { art: 'wasser', x: 0, y: 9.5, w: 3.5, h: 3 },
    { art: 'wasser', x: 8.5, y: 7.5, w: 3.5, h: 5 },
  ],
  hoehen: [
    // Der Graben, links und rechts der Brücke.
    { art: 'plateau', x: 0, y: 9.5, w: 3.5, h: 3, hoch: -0.5 },
    { art: 'plateau', x: 8.5, y: 7.5, w: 3.5, h: 5, hoch: -0.5 },
    // Die Brücke: hinauf, hinüber, hinunter.
    { art: 'rampe', x: 3.5, y: 12.5, w: 5, h: 2, nach: 'n', von: 0, bis: 0.5 },
    { art: 'plateau', x: 3.5, y: 9.5, w: 5, h: 3, hoch: 0.5 },
    { art: 'rampe', x: 3.5, y: 7.5, w: 5, h: 2, nach: 's', von: 0, bis: 0.5 },
  ],
  kisten: [
    [2.2, 16],
    [2.5, 5],
  ],
  dekor: 'wiese',
  kurs: 'burghof',
  thema: 'Burghof',
  beschreibung: 'Über die gewölbte Zugbrücke — links und rechts wartet der Graben.',
  tags: ['bruecke', 'wasser', 'rampe'],
};
