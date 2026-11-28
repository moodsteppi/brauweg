/**
 * Die Bahn der Stilprobe von „Golf neu" (docs/GOLF-NEU-PLAN.md, Schritt 1):
 * Burghof 1, „Das Burgtor".
 *
 * Eine Idee, nicht zehn: Eine Mauer teilt den Hof, und nur das Tor führt
 * durch. Wer das Tor mit dem ersten Schlag trifft, liegt gut; der Sandbunker
 * hinter dem Tor bestraft den, der zu gerade und zu fest spielt.
 *
 * Noch flach — die Höhe (Rampen, Brücken) kommt mit dem neuen Regelsatz in
 * Schritt 3 des Plans. Deshalb ist das hier eine ganz normale `Karte` und
 * läuft mit der heutigen Physik.
 */

import type { Karte } from '../karte';

export const BURGTOR: Karte = {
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
  dekor: 'wiese',
  thema: 'Burghof',
  beschreibung: 'Durch das Tor, am Sand vorbei.',
};

/**
 * Schmuck der Bühne: steht nur im Bild, die Physik kennt ihn nicht.
 *
 * Alles liegt AUSSERHALB der Bahn oder auf einer Wand — nie auf der
 * Spielfläche, sonst sähe der Ball durch etwas hindurchrollen.
 */
export interface Schmuck {
  /** Türme auf Wandenden (Mittelpunkt in Bahnkoordinaten). */
  tuerme: readonly { x: number; y: number }[];
  /** Flache Bilder am Rand: Kennung der Datei unter `/golf/neu/`, Ort, Höhe in Einheiten. */
  bilder: readonly { bild: string; x: number; y: number; hoehe: number }[];
}

export const BURGTOR_SCHMUCK: Schmuck = {
  tuerme: [
    { x: 4.5, y: 11.5 },
    { x: 7.5, y: 11.5 },
  ],
  bilder: [
    { bild: 'laterne', x: -1.6, y: 20.5, hoehe: 2.6 },
    { bild: 'laterne', x: 13.6, y: 20.5, hoehe: 2.6 },
    { bild: 'laterne', x: -1.6, y: 2, hoehe: 2.6 },
    { bild: 'laterne', x: 13.6, y: 2, hoehe: 2.6 },
    { bild: 'busch', x: -1.9, y: 15, hoehe: 1.5 },
    { bild: 'busch', x: 14, y: 8, hoehe: 1.5 },
    { bild: 'fass', x: 13.8, y: 14.5, hoehe: 1.3 },
    { bild: 'fass', x: -1.8, y: 7.5, hoehe: 1.3 },
    { bild: 'banner', x: 2, y: -1.8, hoehe: 2.8 },
    { bild: 'banner', x: 10, y: -1.8, hoehe: 2.8 },
    { bild: 'zuschauer', x: 13.7, y: 4.5, hoehe: 1.4 },
    { bild: 'zuschauer', x: 5, y: -1.7, hoehe: 1.4 },
    { bild: 'zuschauer', x: -1.7, y: 11.5, hoehe: 1.4 },
  ],
};
