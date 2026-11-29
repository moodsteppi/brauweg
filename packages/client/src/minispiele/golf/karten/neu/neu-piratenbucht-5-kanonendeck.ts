import type { Karte } from '../../karte';

/**
 * Piratenbucht 5 — Die Kanone steht in einer Kuhle: Wer den Ball hineinrollen
 * lässt, den schießt sie über die Bordwand.
 *
 * Die Bordwand teilt das Deck von Bande zu Bande; nur ganz links bleibt eine
 * Pforte. Rechts liegt die Kanone (ein Sprungfeld) am Grund einer Kuhle, die
 * den Ball zu ihr hinlenkt. Der Schuss geht immer gerade nach vorn und endet
 * im Sand hinter der Wand.
 *
 *   y  2,8 ─ das Loch bei (7,5, 2,8)
 *   y  4,6 bis 10 ─ der Sand rechts, in dem der Schuss landet
 *   y 11 bis 12 ─ die Bordwand (x 2,8 bis 14), links die Pforte
 *   y 15,5 ─ die Kuhle bei (10,5, 15,5): 0,45 E tief, 2,2 E im Umkreis, in
 *          ihrer Mitte die Kanone
 *   y 21 ─ Abschlag
 *
 * Sicher: nach links durch die Pforte und im Bogen zurück zum Loch.
 * Abkürzung: den Ball in die Kuhle rollen lassen. Wer sie verfehlt, prallt
 * an der Bordwand ab; wer zu fest kommt, fliegt weiter als der Sand reicht.
 *
 * Kisten: links vor der Pforte, links hinter ihr und rechts unten neben der
 * Kuhle.
 */
export const bahn: Karte = {
  id: 'neu-piratenbucht-5-kanonendeck',
  name: 'Das Kanonendeck',
  schwierigkeit: 3,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [6, 21],
    [4.8, 21],
    [7.2, 21],
    [6, 22.2],
  ],
  loch: [7.5, 2.8],
  waende: [{ x: 2.8, y: 11, w: 11.2, h: 1 }],
  zonen: [
    { art: 'sprungfeld', x: 9.8, y: 14.8, w: 1.4, h: 1.4, rx: 0, ry: -1, weite: 8 },
    { art: 'sand', x: 8.5, y: 4.6, w: 4, h: 5.4 },
  ],
  hoehen: [{ art: 'huegel', x: 10.5, y: 15.5, r: 2.2, hoch: -0.45 }],
  kisten: [
    [1.4, 15],
    [3.5, 7],
    [12.5, 19.5],
  ],
  dekor: 'wueste',
  kurs: 'piratenbucht',
  thema: 'Piratenbucht',
  beschreibung: 'Die Kanone steht in einer Kuhle: Wer den Ball hineinrollen lässt, den schießt sie über die Bordwand.',
  tags: ['sprungfeld', 'mulde', 'sand'],
};
