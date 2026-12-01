import type { Karte } from '../../karte';

/**
 * Burghof 3 — Der Wehrgang liegt quer im Weg: außen herum durch den Torweg
 * oder die Rampe hinauf und auf der anderen Seite hinunterspringen.
 *
 * Die erste Bahn mit einer Stufe: Von oben fällt der Ball einfach hinunter,
 * von unten ist dieselbe Kante eine Mauer.
 *
 *   y  4,5 ─ das Loch rechts oben bei (9,5, 4,5)
 *   y  9 ─ Nordkante des Wehrgangs: Hier springt der Ball 1 E hinunter
 *   y  9 bis 13 ─ der Wehrgang, 1 E hoch, von der linken Bande bis x 10.
 *          Dort steht der Eckturm; rechts von ihm (x 11 bis 14) bleibt der
 *          ebene Torweg.
 *   y 13 bis 17 ─ die Rampe hinauf (x 1 bis 6, 1 E auf 4 E)
 *   y 21 ─ Abschlag, vor der Rampe
 *
 * Sicher: eben durch den Torweg rechts und zurück zum Loch — drei ruhige
 * Schläge, keiner braucht Kraft.
 * Abkürzung: mit vier Fünfteln Kraft die Rampe hinauf und über den Wehrgang
 * hinweg; der Ball landet im Hof dahinter, und es bleibt ein Putt quer zum
 * Loch. Mit drei Fünfteln bleibt er oben liegen und fällt mit dem nächsten
 * Schlag schräg hinunter aufs Loch zu.
 *
 * Kisten: eine oben auf dem Wehrgang (wer sie will, bleibt oben liegen),
 * eine vor dem Torweg, eine hinter ihm.
 */
export const bahn: Karte = {
  id: 'neu-burghof-3-wehrgang',
  name: 'Der Wehrgang',
  schwierigkeit: 1,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 60,
  abschlaege: [
    [3.5, 21],
    [2.3, 21],
    [4.7, 21],
    [3.5, 22.2],
  ],
  loch: [9.5, 4.5],
  waende: [
    // Der Eckturm, an dem der Wehrgang endet. Ohne ihn fiele ein Ball dort seitlich in den Torweg.
    { x: 10, y: 9, w: 1, h: 4 },
  ],
  zonen: [],
  hoehen: [
    { art: 'plateau', x: 0, y: 9, w: 10, h: 4, hoch: 1 },
    { art: 'rampe', x: 1, y: 13, w: 5, h: 4, nach: 'n', von: 0, bis: 1 },
  ],
  kisten: [
    [7.5, 11],
    [12.5, 17],
    [3, 5.5],
  ],
  dekor: 'wiese',
  kurs: 'burghof',
  thema: 'Burghof',
  beschreibung: 'Die Rampe hinauf und vom Wehrgang springen — oder eben durch den Torweg.',
  tags: ['plateau', 'stufe', 'rampe'],
};
