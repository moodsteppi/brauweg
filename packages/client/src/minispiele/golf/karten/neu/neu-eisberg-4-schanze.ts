import type { Karte } from '../../karte';

/**
 * Eisberg 4 — Vom Turm die Anlaufspur hinunter und über den Schanzentisch:
 * Der Schwung kommt von allein, das Maß nicht.
 *
 * Der Abschlag liegt oben auf dem Turm, 3 E über dem Auslauf. Die Anlaufspur
 * ist vereist; wer hineinrollt, wird von selbst schnell und springt am
 * Schanzentisch ab. Unter dem Tisch liegt ein Teich. Ein bloßes Antippen
 * springt zu kurz und landet darin, ein Schlag mit voller Kraft prallt hinten
 * an der Bande ab und rollt zurück hinein.
 *
 *   y  3,5 ─ das Loch links bei (4, 3,5), neben dem Auslauf
 *   y  7,5 bis 11 ─ der Teich (x 3 bis 11); links und rechts bleibt ein Gang
 *   y 12 bis 14 ─ der Schanzentisch (x 5 bis 9), 0,9 E hoch an der Kante
 *   y 14 bis 22 ─ die Anlaufspur, vereist
 *   x 11 bis 14, y 13 bis 22 ─ die Treppe: eine lange Rampe ohne Sprung
 *   y 22 bis 28 ─ der Turm
 *   y 24,4 ─ Abschlag
 *
 * Sicher: nach rechts die Treppe hinunterrollen lassen, durch den Gang am
 * Teich vorbei, putten.
 * Abkürzung: mit knapp halber Kraft in die Anlaufspur — der Sprung trägt
 * über den Teich bis kurz vor die hintere Bande.
 *
 * Kisten: links unten neben der Anlaufspur und links und rechts im Auslauf.
 */
export const bahn: Karte = {
  id: 'neu-eisberg-4-schanze',
  name: 'Die Schanze',
  schwierigkeit: 4,
  breite: 14,
  hoehe: 28,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [6.4, 24.4],
    [7.6, 24.4],
    [6.4, 25.6],
    [7.6, 25.6],
  ],
  loch: [4, 3.5],
  waende: [],
  zonen: [
    { art: 'wasser', x: 3, y: 7.5, w: 8, h: 3.5 },
    { art: 'eis', x: 5, y: 12, w: 4, h: 10 },
  ],
  hoehen: [
    { art: 'plateau', x: 3, y: 7.5, w: 8, h: 3.5, hoch: -0.5 },
    { art: 'plateau', x: 0, y: 22, w: 14, h: 6, hoch: 3 },
    { art: 'rampe', x: 5, y: 14, w: 4, h: 8, nach: 's', von: 0.2, bis: 3 },
    { art: 'rampe', x: 5, y: 12, w: 4, h: 2, nach: 'n', von: 0.2, bis: 0.9 },
    { art: 'rampe', x: 11, y: 13, w: 3, h: 9, nach: 's', von: 0, bis: 3 },
  ],
  kisten: [
    [2, 16],
    [11, 5],
    [2, 6],
  ],
  dekor: 'eis',
  kurs: 'eisberg',
  thema: 'Eisberg',
  beschreibung: 'Vom Turm die Anlaufspur hinunter und über den Schanzentisch: Der Schwung kommt von allein, das Maß nicht.',
  tags: ['schanze', 'wasser', 'gefaelle'],
};
