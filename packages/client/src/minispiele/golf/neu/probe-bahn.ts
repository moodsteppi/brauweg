/**
 * Die Bahn der Stilprobe von „Golf neu" (docs/GOLF-NEU-PLAN.md, Schritt 1):
 * Burghof 1, „Das Burgtor".
 *
 * Eine Idee, nicht zehn: Eine Mauer teilt den Hof, und nur das Tor führt
 * durch. Wer das Tor mit dem ersten Schlag trifft, liegt gut; der Sandbunker
 * hinter dem Tor bestraft den, der zu gerade und zu fest spielt.
 *
 * Flach, ohne Höhenteile und ohne Kisten — eine ganz normale `Karte`, die
 * genau wie vor Golf neu rechnet.
 *
 * **Kulisse und Türme stehen nicht mehr hier.** Bis zur Abnahme der
 * Stilprobe war die Umgebung dieser Bahn von Hand gesetzt (44 Teile mit
 * Koordinaten); seitdem stellt `kulisseFuer` (kulisse.ts) sie aus dem Kurs
 * der Bahn auf — für jede Bahn, nicht nur für diese. Die handgesetzte
 * Fassung war das Vorbild für Dichte und Aufbau des Generators.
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
  kurs: 'burghof',
  thema: 'Burghof',
  beschreibung: 'Durch das Tor, am Sand vorbei.',
};
