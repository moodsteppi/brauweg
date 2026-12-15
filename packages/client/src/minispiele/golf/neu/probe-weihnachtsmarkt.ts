import type { Karte } from '../karte';

/**
 * Weihnachtsmarkt 1 — Die Glühweingasse (seit dem 15.12.2026, Rohbau).
 *
 * Gewünscht als Map für Golf (Robin, Feature-Serie „Was wünscht ihr euch?"),
 * Tag 1 der Serie: Die erste Bahn steht und ist spielbar, aber nur in der
 * Probe (`/probe/golf-neu?bahn=weihnachtsmarkt`), noch nicht am Tisch.
 * Erst wenn der Kurs seine sechs Bahnen hat, zieht er ins Modul
 * (`NEUE_KURSE` in packages/game-golf) und in die Kursliste.
 *
 * Ein Zickzack durch den Markt:
 *
 *   y  0 bis 8,3 ─ der Platz am Weihnachtsbaum; das Loch bei (10,5, 4),
 *                  davor zwei Christbaumkugeln (Bumper), rechts ein Schneehaufen
 *   y  8,3       ─ die Budenreihe links (x 0 bis 6), offen nach rechts
 *   y  8,3 bis 15,2 ─ links die Eisbahn (x 0,5 bis 4,5): wer hier zu fest
 *                  spielt, rutscht bis an die Buden
 *   y 15,2       ─ die Budenreihe rechts (x 4,5 bis 14), offen nach links
 *   y 15,2 bis 28 ─ der Eingang; Abschlag bei y 25
 *
 * Sicher: links um die Buden, über die Eisbahn nach rechts, dann zum Loch.
 * Abkürzung: Gibt es keine — wer über die Eisbahn mit Bande spielt, spart
 * sich aber einen Schlag.
 *
 * Kisten: am Eingang links, auf der Eisbahn, neben dem Schneehaufen.
 */
export const WEIHNACHTSMARKT_1: Karte = {
  id: 'probe-weihnachtsmarkt-1-gluehweingasse',
  name: 'Die Glühweingasse',
  schwierigkeit: 2,
  breite: 14,
  hoehe: 28,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [8.4, 25],
    [9.6, 25],
    [8.4, 26.2],
    [9.6, 26.2],
  ],
  loch: [10.5, 4],
  waende: [
    // Budenreihe rechts: Der Weg geht links an ihr vorbei.
    { x: 4.5, y: 15.2, w: 9.5, h: 0.8 },
    // Budenreihe links: Hinter der Eisbahn muss der Ball nach rechts.
    { x: 0, y: 8.3, w: 6, h: 0.8 },
  ],
  zonen: [
    { art: 'eis', x: 0.5, y: 9.4, w: 4, h: 5.6 },
    { art: 'bumper', x: 8.6, y: 6.2, r: 0.55 },
    { art: 'bumper', x: 12.2, y: 6.8, r: 0.55 },
    { art: 'sand', x: 12, y: 11.4, r: 1.3 },
  ],
  kisten: [
    [1.6, 22],
    [2.5, 12],
    [9.5, 11.8],
  ],
  dekor: 'eis',
  kurs: 'weihnachtsmarkt',
  thema: 'Weihnachtsmarkt',
  beschreibung: 'Links um die Buden, über die Eisbahn und zwischen den Christbaumkugeln durch zum Weihnachtsbaum.',
  tags: ['eis', 'bumper', 'zickzack'],
};
