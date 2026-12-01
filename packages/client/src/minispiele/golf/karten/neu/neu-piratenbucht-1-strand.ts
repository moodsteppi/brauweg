import type { Karte } from '../../karte';

/**
 * Piratenbucht 1 — Mitten im Weg liegt eine Düne: drüber mit Schwung oder
 * außen herum.
 *
 * Der Hügel als Hindernis: Wer genau über die Kuppe spielt, kommt gerade
 * hinüber; wer daneben liegt, den lenkt der Hang zur Seite ab. Hinter der
 * Düne liegt der Strand — ein Streifen Sand über die ganze Breite, der jeden
 * Ball bremst, der zu schnell herunterkommt.
 *
 *   y  3 ─ das Loch rechts bei (9,5, 3), hinter dem Sand
 *   y  5,5 bis 8 ─ der Strand: Sand von Bande zu Bande
 *   y 13 ─ die Kuppe der Düne bei (7, 13): 1,1 E hoch, läuft im Umkreis von
 *          5 E aus. Links und rechts bleibt je ein flacher Gang von 2 E.
 *   y 21 ─ Abschlag
 *
 * Sicher: flach durch einen der Gänge am Dünenfuß entlang, dann durch den
 * Sand zum Loch.
 * Abkürzung: mit zwei Dritteln Kraft gerade über die Kuppe — der Ball bleibt
 * im Sand kurz vor dem Loch liegen.
 *
 * Kisten: in beiden Gängen neben der Düne und links oben hinter dem Sand.
 */
export const bahn: Karte = {
  id: 'neu-piratenbucht-1-strand',
  name: 'Der Strand',
  schwierigkeit: 2,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 7,
  zeitLimitS: 75,
  abschlaege: [
    [7, 21],
    [5.8, 21],
    [8.2, 21],
    [7, 22.2],
  ],
  loch: [9.5, 3],
  waende: [],
  zonen: [
    { art: 'sand', x: 0, y: 5.5, w: 14, h: 2.5 },
  ],
  hoehen: [{ art: 'huegel', x: 7, y: 13, r: 5, hoch: 1.1 }],
  kisten: [
    [1.3, 13],
    [12.7, 13],
    [3.5, 3],
  ],
  dekor: 'wueste',
  kurs: 'piratenbucht',
  thema: 'Piratenbucht',
  beschreibung: 'Mitten im Weg liegt die Düne: drüber mit Schwung oder außen durch den Sand.',
  tags: ['huegel', 'sand'],
};
