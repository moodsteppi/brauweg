import type { Karte } from '../../karte';

/**
 * Piratenbucht 2 — Der Steg führt schnurgerade über die Lagune: gerade oder
 * gar nicht.
 *
 * Eine lange, schmale Brücke. Sie liegt genau vor dem Abschlag, 3 E breit und
 * mit den Auffahrten 13 E lang; links und rechts ist Wasser. Wer sie nicht
 * wagt, nimmt den Uferweg links um die Lagune.
 *
 *   y  3,5 ─ das Loch links oben bei (3,5, 3,5): Beide Wege enden dort
 *   y  5 bis 7 ─ Abfahrt vom Steg
 *   y  7 bis 16 ─ die Lagune (0,5 E tief), der Steg darüber (x 8,7 bis 11,7,
 *          0,5 E hoch). Links bleibt der Uferweg (x 0 bis 3), auf ihm ein
 *          Stück Sand.
 *   y 16 bis 18 ─ Auffahrt
 *   y 22,4 ─ Abschlag, vor dem Steg
 *
 * Sicher: nach links an den Uferweg legen, am Wasser entlang nach oben (der
 * Sand kostet Kraft), putten.
 * Abkürzung: mit drei Vierteln Kraft gerade über den Steg, dann quer zum
 * Loch.
 *
 * Kisten: links unten am Beginn des Uferwegs, an seinem Ende und rechts oben
 * hinter dem Steg.
 */
export const bahn: Karte = {
  id: 'neu-piratenbucht-2-steg',
  name: 'Der Steg',
  schwierigkeit: 2,
  breite: 14,
  hoehe: 26,
  par: 3,
  schlagLimit: 7,
  zeitLimitS: 75,
  abschlaege: [
    [9.6, 22.4],
    [10.8, 22.4],
    [9.6, 23.6],
    [10.8, 23.6],
  ],
  loch: [3.5, 3.5],
  waende: [],
  zonen: [
    { art: 'wasser', x: 3, y: 7, w: 5.7, h: 9 },
    { art: 'wasser', x: 11.7, y: 7, w: 2.3, h: 9 },
    { art: 'sand', x: 0, y: 10, w: 3, h: 1.5 },
  ],
  hoehen: [
    { art: 'plateau', x: 3, y: 7, w: 5.7, h: 9, hoch: -0.5 },
    { art: 'plateau', x: 11.7, y: 7, w: 2.3, h: 9, hoch: -0.5 },
    { art: 'rampe', x: 8.7, y: 16, w: 3, h: 2, nach: 'n', von: 0, bis: 0.5 },
    { art: 'plateau', x: 8.7, y: 7, w: 3, h: 9, hoch: 0.5 },
    { art: 'rampe', x: 8.7, y: 5, w: 3, h: 2, nach: 's', von: 0, bis: 0.5 },
  ],
  kisten: [
    [1.5, 8],
    [12.4, 3],
    [4.5, 20],
  ],
  dekor: 'wueste',
  kurs: 'piratenbucht',
  thema: 'Piratenbucht',
  beschreibung: 'Der Steg führt schnurgerade über die Lagune — oder man nimmt den Uferweg durch den Sand.',
  tags: ['bruecke', 'wasser', 'sand'],
};
