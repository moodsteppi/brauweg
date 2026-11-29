import type { Karte } from '../../karte';

/**
 * Burghof 1 — Eine Mauer teilt den Hof, und nur das Tor führt hindurch.
 *
 * Der Einstieg in die neuen Bahnen und die einzige ohne Höhe: Wer hier
 * anfängt, lernt Zielen und Kraft, noch nicht den Hang. Die Geometrie ist die
 * der abgenommenen Stilprobe (`neu/probe-bahn.ts`), Wand für Wand.
 *
 *   y  4 ─ das Loch rechts oben bei (8, 4); die schräge Ecke links oben
 *          lenkt einen zu langen Ball zurück in den Hof
 *   y  7 ─ der Sandbunker liegt genau hinter dem Tor: Wer gerade und fest
 *          durchs Tor spielt, bleibt darin stecken
 *   y 11 ─ die Burgmauer, das Tor ist die Lücke x 5 bis 7
 *   y 19 ─ Abschlag
 *
 * Sicher: mit halber Kraft durchs Tor, dann am Sand vorbei putten.
 * Abkürzung: schräg von links durchs Tor zielen — die Linie geht rechts am
 * Sand vorbei bis zum Loch.
 *
 * Kisten: eine links vor der Mauer (kostet den geraden Weg zum Tor), eine
 * rechts hinter der Mauer im toten Winkel.
 */
export const bahn: Karte = {
  id: 'neu-burghof-1-burgtor',
  name: 'Das Burgtor',
  schwierigkeit: 1,
  breite: 12,
  hoehe: 22,
  par: 3,
  schlagLimit: 7,
  zeitLimitS: 60,
  abschlaege: [
    [6, 19],
    [4, 19],
    [8, 19],
    [6, 20.2],
  ],
  loch: [8, 4],
  waende: [
    // Die Burgmauer mit dem Tor in der Mitte (Durchfahrt x 5 bis 7).
    { x: 0, y: 11, w: 5, h: 1 },
    { x: 7, y: 11, w: 5, h: 1 },
    // Abgeschrägte Ecke oben links: lenkt einen zu langen Ball zum Loch.
    { ax: 0, ay: 4, bx: 4, by: 0, dicke: 0.8 },
  ],
  zonen: [{ art: 'sand', x: 5.2, y: 7.2, r: 1.5 }],
  kisten: [
    [2.2, 15],
    [10, 8.4],
  ],
  dekor: 'wiese',
  kurs: 'burghof',
  thema: 'Burghof',
  beschreibung: 'Durch das Tor, am Sand vorbei.',
  tags: ['einstieg', 'flach', 'sand'],
};
