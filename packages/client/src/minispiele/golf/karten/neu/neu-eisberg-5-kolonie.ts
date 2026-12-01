import type { Karte } from '../../karte';

/**
 * Eisberg 5 — Die Pinguine tauchen durchs Eisloch nach oben. Der Ball kann
 * das auch, wenn er es trifft.
 *
 * Das Loch liegt auf dem Brutfelsen, 1,5 E über dem Eis. Hinauf führt links
 * eine lange Rampe — oder das Eisloch (ein Portal) mitten auf der Eisfläche:
 * Wer hineinrollt, taucht oben auf dem Felsen wieder auf, mit demselben
 * Tempo und in derselben Richtung. Links und rechts des Eislochs ist offenes
 * Wasser.
 *
 *   y  0 bis  9 ─ der Brutfelsen über die ganze Breite; das Loch links bei
 *          (4,5, 4,5), das obere Eisloch rechts bei (10,5, 6,5)
 *   y  9 bis 15 ─ links die Rampe hinauf (x 0,5 bis 4)
 *   y 10,5 bis 18 ─ rechts die Eisfläche (x 6,5 bis 13,5), darauf bei y 13,5
 *          das untere Eisloch, flankiert von zwei Wasserlöchern
 *   y 23 ─ Abschlag
 *
 * Sicher: nach links vor die Rampe legen, hinauf, putten.
 * Abkürzung: schräg nach rechts aufs Eisloch zielen. Auf dem Eis bremst
 * nichts mehr, es zählt nur die Richtung; wer zu fest kommt, prallt oben an
 * der Bande ab, rollt zurück ins obere Eisloch und taucht wieder hinunter.
 *
 * Kisten: links vor der Rampe, rechts unten vor der Eisfläche und oben rechts
 * auf dem Felsen.
 */
export const bahn: Karte = {
  id: 'neu-eisberg-5-kolonie',
  name: 'Die Kolonie',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 26,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [7, 23],
    [5.8, 23],
    [8.2, 23],
    [7, 24.2],
  ],
  loch: [4.5, 4.5],
  waende: [],
  zonen: [
    { art: 'eis', x: 6.5, y: 10.5, w: 7, h: 7.5 },
    { art: 'wasser', x: 8.5, y: 13.5, r: 0.9 },
    { art: 'wasser', x: 12.5, y: 13.5, r: 0.9 },
    { art: 'portal', x: 10.5, y: 13.5, r: 0.8, ziel: { x: 10.5, y: 6.5 }, paar: 0 },
    { art: 'portal', x: 10.5, y: 6.5, r: 0.8, ziel: { x: 10.5, y: 13.5 }, paar: 0 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 14, h: 9, hoch: 1.5 },
    { art: 'rampe', x: 0.5, y: 9, w: 3.5, h: 6, nach: 'n', von: 0, bis: 1.5 },
  ],
  kisten: [
    [2.2, 20],
    [12.3, 21],
    [12, 3],
  ],
  dekor: 'eis',
  kurs: 'eisberg',
  thema: 'Eisberg',
  beschreibung: 'Die Pinguine tauchen durchs Eisloch nach oben. Der Ball kann das auch — wenn er es trifft.',
  tags: ['portal', 'eis', 'plateau'],
};
