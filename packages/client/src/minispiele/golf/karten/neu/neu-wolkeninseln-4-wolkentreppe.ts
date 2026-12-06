import type { Karte } from '../../karte';

/**
 * Wolkeninseln 4 — Die Wolkentreppe: drei Inseln übereinander, verbunden
 * durch zwei schmale, steigende Stege — oder rechts mit einem Satz von der
 * Schanze.
 *
 * Die beiden Stege liegen gegeneinander versetzt: Lägen sie übereinander,
 * rollte ein fester Schlag beide hinauf bis auf den Gipfel (so war der erste
 * Entwurf, der Bot brauchte zwei Schläge). Die Schanze liegt mit Absicht
 * nicht zwischen den Stegen — wer quer über die Mittelinsel spielt, rollte
 * sonst seitlich über ihren Hang und würde über die Kante gelenkt.
 *
 *   y  0 bis  7 ─ die Gipfelinsel, 2,4 E hoch; das Loch bei (8, 3)
 *   y  7 bis 11 ─ die obere Kluft, in der Mitte der steigende Steg (x 6 bis 8)
 *   y 11 bis 18 ─ die Mittelinsel, 1,2 E hoch; rechts an ihrer Oberkante die
 *          Schanze (x 10,5 bis 13,5), 2,6 E hoch an der Kante
 *   y 18 bis 22 ─ die untere Kluft, links der steigende Steg (x 2 bis 4)
 *   y 22 bis 28 ─ die Startinsel; Abschlag bei y 24,5
 *
 * Sicher: links den Steg hinauf, auf der Mittelinsel vor den zweiten Steg
 * legen, hinauf, putten.
 * Abkürzung: auf der Mittelinsel nach rechts und über die Schanze auf die
 * Gipfelinsel.
 *
 * Kisten: rechts auf der Startinsel, in der Mitte der Mittelinsel, rechts
 * auf dem Gipfel.
 */
export const bahn: Karte = {
  id: 'neu-wolkeninseln-4-wolkentreppe',
  name: 'Die Wolkentreppe',
  schwierigkeit: 4,
  breite: 14,
  hoehe: 28,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 105,
  abschlaege: [
    [2.4, 24.5],
    [3.6, 24.5],
    [2.4, 25.7],
    [3.6, 25.7],
  ],
  loch: [8, 3],
  waende: [],
  zonen: [
    { art: 'wasser', x: 0, y: 18, w: 2, h: 4 },
    { art: 'wasser', x: 4, y: 18, w: 10, h: 4 },
    { art: 'wasser', x: 0, y: 7, w: 6, h: 4 },
    { art: 'wasser', x: 8, y: 7, w: 6, h: 4 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 14, h: 7, hoch: 2.4 },
    { art: 'plateau', x: 0, y: 11, w: 14, h: 7, hoch: 1.2 },
    { art: 'plateau', x: 0, y: 18, w: 2, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 4, y: 18, w: 10, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 7, w: 6, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 8, y: 7, w: 6, h: 4, hoch: -1.5 },
    { art: 'rampe', x: 2, y: 18, w: 2, h: 4, nach: 'n', von: 0, bis: 1.2 },
    { art: 'rampe', x: 6, y: 7, w: 2, h: 4, nach: 'n', von: 1.2, bis: 2.4 },
    { art: 'rampe', x: 10.5, y: 11, w: 3, h: 3, nach: 'n', von: 1.2, bis: 2.6 },
  ],
  kisten: [
    [11, 25],
    [7, 15.5],
    [12, 3],
  ],
  dekor: 'wiese',
  kurs: 'wolkeninseln',
  thema: 'Wolkeninseln',
  beschreibung: 'Drei Inseln übereinander und dazwischen schmale, steigende Stege — oder ein Satz von der Schanze bis auf den Gipfel.',
  tags: ['rampe', 'steg', 'schanze', 'plateau'],
};
