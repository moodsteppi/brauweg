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

/**
 * Weihnachtsmarkt 2 — Der Adventsplatz (seit dem 15.12.2026, Rohbau).
 *
 * Robins Wunsch zu Tag 1 der Serie: „eine neue Golf Map im Weihnachtsmarkt
 * Style mit Lichterketten, Adventskränzen". Die Lichterketten und die Kränze
 * auf den Masten kommen vom Kurs (`advent` in kurse3d.ts), die Bahn selbst
 * trägt den größten Kranz: **vier Kerzen im Ring** mitten auf dem Platz,
 * innen glatt wie die Eisbahn.
 *
 *   y  0 bis 7,8 ─ vor dem Weihnachtsbaum; Loch bei (7, 3,4), links und
 *                  rechts je ein Schneehaufen
 *   y  7,8       ─ zwei Budenreihen, dazwischen eine Gasse (x 5,2 bis 8,8)
 *   y  9 bis 19  ─ der Adventskranz: vier Kerzen (Bumper) bei 12, 3, 6 und
 *                  9 Uhr um (7, 14), innen Eis; die Bühne legt den Tannenring
 *                  darunter (`adventskranz` in zonen3d.tsx)
 *   y 22,5       ─ Abschlag
 *
 * Gerade durch geht nicht: Die Kerze bei 6 Uhr steht genau im Weg. Sicher
 * ist links oder rechts am Kranz vorbei und dann schräg in die Gasse; wer
 * mutig ist, spielt zwischen zwei Kerzen durch den Kranz — das Eis trägt den
 * Ball bis an die Gasse.
 *
 * Kisten: links und rechts am Kranz, vor dem Loch.
 */
export const WEIHNACHTSMARKT_2: Karte = {
  id: 'probe-weihnachtsmarkt-2-adventsplatz',
  name: 'Der Adventsplatz',
  schwierigkeit: 2,
  breite: 14,
  hoehe: 26,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [6.4, 22.5],
    [7.6, 22.5],
    [6.4, 23.7],
    [7.6, 23.7],
  ],
  loch: [7, 3.4],
  waende: [
    // Die Budenreihen links und rechts der Gasse.
    { x: 0, y: 7.8, w: 5.2, h: 0.8 },
    { x: 8.8, y: 7.8, w: 5.2, h: 0.8 },
  ],
  zonen: [
    // Innen im Kranz glattes Eis.
    { art: 'eis', x: 5.4, y: 12.4, w: 3.2, h: 3.2 },
    // Der Kranz: vier Kugeln im Ring um (8, 14).
    { art: 'bumper', x: 7, y: 11.6, r: 0.6 },
    { art: 'bumper', x: 9.4, y: 14, r: 0.6 },
    { art: 'bumper', x: 7, y: 16.4, r: 0.6 },
    { art: 'bumper', x: 4.6, y: 14, r: 0.6 },
    // Schneehaufen links und rechts vor dem Baum.
    { art: 'sand', x: 2.8, y: 3.6, r: 1.3 },
    { art: 'sand', x: 11.2, y: 4.2, r: 1.3 },
    // Und zwei kleine am Eingang, damit der weite Schlag zur Seite nicht geschenkt ist.
    { art: 'sand', x: 2.6, y: 19.6, r: 1 },
    { art: 'sand', x: 11.4, y: 19.6, r: 1 },
  ],
  kisten: [
    [2, 14],
    [12, 14],
    [7, 6],
  ],
  dekor: 'eis',
  kurs: 'weihnachtsmarkt',
  thema: 'Weihnachtsmarkt',
  beschreibung: 'Am Adventskranz vorbei oder mitten hindurch, dann durch die Budengasse zum Weihnachtsbaum.',
  tags: ['eis', 'bumper', 'gasse'],
};
