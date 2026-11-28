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
import type { Kulisse } from './Umgebung';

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

/** Türme an den Enden der Tormauer. */
export const BURGTOR_TUERME: readonly { x: number; y: number }[] = [
  // Etwas neben der Durchfahrt (x 5 bis 7), damit der Turm nicht in die Öffnung ragt.
  { x: 4.2, y: 11.5 },
  { x: 7.8, y: 11.5 },
];

/**
 * Die Kulisse des Burghofs: steht nur im Bild, die Physik kennt sie nicht.
 *
 * Alles liegt AUSSERHALB der Bahn (x 0 bis 12, y 0 bis 22), und zwar dicht
 * daran: Nach der ersten Probe (flache Bilder am Rand, kahle Mauer in der
 * Ferne) wollte Robin „nähere Sachen" und mehr Leben. Hinter dem Loch steht
 * das Torhaus mit Mauer als Blickfang, links und rechts Häuser, Markt und
 * Brunnen, hinter dem Abschlag Bäume. Der Blick vom Abschlag zum Loch geht
 * nach Norden (kleines y).
 *
 * `dreh` in Grad um die Hochachse; 0 heißt, das Modell schaut nach Süden
 * (zur Kamera am Abschlag).
 */
export const BURGTOR_KULISSE: Kulisse = {
  teile: [
    // Norden, hinter dem Loch: Torhaus, links und rechts Mauer.
    { modell: 'torhaus', x: 6, y: -7.2, hoehe: 7.5 },
    { modell: 'mauerstueck', x: -4.5, y: -7.4, hoehe: 9 },
    { modell: 'mauerstueck', x: 16.5, y: -7.4, hoehe: 9 },
    { modell: 'baum', x: -3.2, y: -4.6, hoehe: 4.6, dreh: 40 },
    { modell: 'baum', x: 15.6, y: -4.4, hoehe: 5.2, dreh: 200 },
    // Westen
    { modell: 'fachwerkhaus', x: -7.6, y: 4.2, hoehe: 6, dreh: 80 },
    { modell: 'marktstand', x: -5.4, y: 10.8, hoehe: 3, dreh: 90 },
    { modell: 'faesser', x: -4.4, y: 14.4, hoehe: 1.5, dreh: 30 },
    { modell: 'baum', x: -8, y: 17.5, hoehe: 5.6, dreh: 120 },
    { modell: 'laterne', x: -2.4, y: 1.2, hoehe: 2.9 },
    { modell: 'laterne', x: -2.4, y: 20.8, hoehe: 2.9 },
    { modell: 'busch', x: -2.7, y: 17.4, hoehe: 1.1, dreh: 70 },
    // Osten
    { modell: 'fachwerkhaus', x: 20.2, y: 15.2, hoehe: 6.4, dreh: -95 },
    { modell: 'brunnen', x: 16.6, y: 8.2, hoehe: 2.8, dreh: -20 },
    { modell: 'heuwagen', x: 17.4, y: 2.2, hoehe: 2, dreh: -60 },
    { modell: 'baum', x: 21.5, y: 5.5, hoehe: 5, dreh: 300 },
    { modell: 'laterne', x: 14.4, y: 1.2, hoehe: 2.9 },
    { modell: 'laterne', x: 14.4, y: 20.8, hoehe: 2.9 },
    { modell: 'busch', x: 14.8, y: 12.6, hoehe: 1.1, dreh: 200 },
    { modell: 'faesser', x: 15.2, y: 19, hoehe: 1.4, dreh: -140 },
    // Süden, hinter dem Abschlag
    { modell: 'baum', x: 0.5, y: 28.5, hoehe: 5.4, dreh: 10 },
    { modell: 'baum', x: 12.5, y: 29.5, hoehe: 4.8, dreh: 250 },
    { modell: 'busch', x: 3.2, y: 24.8, hoehe: 1, dreh: 20 },
    { modell: 'busch', x: 9.4, y: 24.9, hoehe: 1.2, dreh: 160 },
  ],
  zuschauer: [
    { x: -1.5, y: 4.6, dreh: 75 },
    { x: -1.7, y: 5.9, dreh: 100 },
    { x: -1.5, y: 9, dreh: 90 },
    { x: 13.6, y: 3.4, dreh: -80 },
    { x: 13.5, y: 4.7, dreh: -100 },
    { x: 13.6, y: 15.6, dreh: -90 },
    { x: 4.6, y: -1.7, dreh: 0 },
    { x: 9.8, y: -1.6, dreh: -15 },
  ],
  fahnen: [
    { x: -2.2, y: -2.2, farbe: '#2f5fc4' },
    { x: 14.2, y: -2.2, farbe: '#2f5fc4' },
    { x: -2.2, y: 24.2, farbe: '#d9a12a' },
    { x: 14.2, y: 24.2, farbe: '#d9a12a' },
    { x: -2.2, y: 11, farbe: '#c8322b' },
    { x: 14.2, y: 11, farbe: '#c8322b' },
  ],
  // Wimpelketten rund um den Platz, von Mast zu Mast.
  wimpel: [
    { von: [-2.2, -2.2], nach: [-2.2, 11] },
    { von: [-2.2, 11], nach: [-2.2, 24.2] },
    { von: [14.2, -2.2], nach: [14.2, 11] },
    { von: [14.2, 11], nach: [14.2, 24.2] },
  ],
};
