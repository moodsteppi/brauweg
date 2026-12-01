import type { Karte } from '../../karte';

/**
 * Piratenbucht 3 — Die Fassreihe auf dem Lagerpodest hat genau eine Lücke.
 *
 * Sechs Fässer (Prellpilze) stehen quer über das Podest. Wer eines trifft,
 * wird zurückgeschleudert und rollt die Auffahrt wieder herunter. Die Lücke
 * ist 1,9 E breit und liegt genau vor dem Abschlag.
 *
 *   y  4,5 ─ das Loch rechts oben bei (10, 4,5)
 *   y  8,5 bis 10,5 ─ Abfahrt vom Podest
 *   y 10,5 bis 13,5 ─ das Podest, 0,5 E hoch (x 0 bis 10,5), darauf bei y 12
 *          die Fässer; die Lücke liegt bei x 5,25
 *   y 13,5 bis 15,5 ─ Auffahrt
 *   rechts (x 10,5 bis 14) ─ der ebene Gang am Podest vorbei
 *   y 20,6 ─ Abschlag, vor der Lücke
 *
 * Sicher: nach rechts vor den Gang legen, eben am Podest vorbei, putten.
 * Abkürzung: mit gut halber Kraft gerade durch die Lücke — dahinter bleibt
 * ein Putt quer zum Loch.
 *
 * Kisten: rechts vor dem Gang und links hinter dem Podest.
 */
export const bahn: Karte = {
  id: 'neu-piratenbucht-3-fasslager',
  name: 'Das Fasslager',
  schwierigkeit: 3,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 75,
  abschlaege: [
    [4.75, 20.6],
    [5.75, 20.6],
    [4.75, 21.7],
    [5.75, 21.7],
  ],
  loch: [10, 4.5],
  waende: [],
  zonen: [
    { art: 'bumper', x: 0.75, y: 12, r: 0.6 },
    { art: 'bumper', x: 2.2, y: 12, r: 0.6 },
    { art: 'bumper', x: 3.7, y: 12, r: 0.6 },
    { art: 'bumper', x: 6.8, y: 12, r: 0.6 },
    { art: 'bumper', x: 8.3, y: 12, r: 0.6 },
    { art: 'bumper', x: 9.8, y: 12, r: 0.6 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 10.5, w: 10.5, h: 3, hoch: 0.5 },
    { art: 'rampe', x: 0, y: 13.5, w: 10.5, h: 2, nach: 'n', von: 0, bis: 0.5 },
    { art: 'rampe', x: 0, y: 8.5, w: 10.5, h: 2, nach: 's', von: 0, bis: 0.5 },
  ],
  kisten: [
    [12.3, 17],
    [2.5, 5.5],
  ],
  dekor: 'wueste',
  kurs: 'piratenbucht',
  thema: 'Piratenbucht',
  beschreibung: 'Die Fassreihe auf dem Lagerpodest hat genau eine Lücke. Wer sie nicht trifft, fliegt zurück.',
  tags: ['bumper', 'rampe', 'luecke'],
};
