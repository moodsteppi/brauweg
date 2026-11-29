import type { Karte } from '../../karte';

/**
 * Eisberg 3 — Das Loch liegt unten in der Spalte: hinunterrutschen oder oben
 * am Rand entlang und hineinfallen lassen.
 *
 * Vor dem Abschlag führt eine Rampe in die Spalte hinab, 1,2 E tief. Ihr
 * Boden ist blankes Eis: Schon ein Antippen trägt den Ball bis in die Höhle
 * an ihrem Ende. Dort liegt das Loch seitlich, und geradeaus wartet ein
 * Schmelzwassertümpel auf jeden, der anschiebt statt antippt.
 *
 *   y  3 bis  9 ─ die Höhle (x 2 bis 12), 1,2 E tief; das Loch links bei
 *          (3,5, 6), der Tümpel an ihrer Rückwand (x 5,5 bis 8,5)
 *   y  9 bis 20 ─ die Spalte (x 5 bis 9), von y 11 an Eis
 *   y 20 bis 23 ─ die Rampe hinunter
 *   ringsum ─ der Rand auf Bahnnull: Von ihm fällt der Ball überall in die
 *          Spalte oder die Höhle, hinauf geht es nur über die Rampe
 *   y 23,7 ─ Abschlag
 *
 * Sicher: antippen, hinunterrutschen lassen, aus der Höhlenmitte zum Loch
 * putten.
 * Abkürzung: mit vier Fünfteln Kraft links oben am Rand entlang — der Ball
 * fällt über die Kante in die Höhle und bleibt neben dem Loch liegen.
 *
 * Kisten: links und rechts oben auf dem Rand und unten rechts in der Höhle.
 */
export const bahn: Karte = {
  id: 'neu-eisberg-3-gletscherspalte',
  name: 'Die Gletscherspalte',
  schwierigkeit: 4,
  breite: 14,
  hoehe: 26,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [6.4, 23.7],
    [7.6, 23.7],
    [6.4, 24.7],
    [7.6, 24.7],
  ],
  loch: [3.5, 6],
  waende: [],
  zonen: [
    { art: 'eis', x: 5, y: 11, w: 4, h: 9 },
    { art: 'wasser', x: 5.5, y: 3, w: 3, h: 1.3 },
  ],
  hoehen: [
    { art: 'plateau', x: 2, y: 3, w: 10, h: 6, hoch: -1.2 },
    { art: 'plateau', x: 5, y: 9, w: 4, h: 11, hoch: -1.2 },
    { art: 'rampe', x: 5, y: 20, w: 4, h: 3, nach: 's', von: -1.2, bis: 0 },
  ],
  kisten: [
    [11.5, 15],
    [2, 17],
    [10.5, 6],
  ],
  dekor: 'eis',
  kurs: 'eisberg',
  thema: 'Eisberg',
  beschreibung: 'Das Loch liegt unten in der Spalte: hinunterrutschen — oder oben am Rand entlang und hineinfallen lassen.',
  tags: ['eis', 'graben', 'stufe'],
};
