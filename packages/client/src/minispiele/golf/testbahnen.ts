/**
 * Die Testbahn von „Golf neu": jedes Höhenteil einmal, dazu Kisten.
 *
 * NICHT im Katalog — `karten/index.ts` sammelt nur `karten/kNN-*.ts` ein, und
 * im Modul steht sie auch nicht. Sie ist für die Tests der Höhe und der
 * Fähigkeiten da (`physik-hoehe.test.ts`, `faehigkeit.test.ts`,
 * `bot-hoehe.test.ts`) und als Beispiel für die Bahnen der drei neuen Kurse:
 * Sie besteht `pruefeKarte`, und der beste Bot locht sie in Par plus zwei.
 *
 * Der Weg, von Süd nach Nord (y wird kleiner):
 *
 *   y 28 ─ Abschlag bei (7, 25) auf Bahnnull
 *   y 20 ─ RAMPE (x 5 bis 9) hinauf, 1 E auf 4 E
 *   y 16 ─ PLATEAU in Höhe 1 über die ganze Breite. Links und rechts der
 *          Rampe ist seine Vorderkante eine STUFE: von unten eine Bande.
 *   y 13 ─ rechts auf dem Plateau die SCHANZE (x 10 bis 13), noch einmal
 *          0,8 E hinauf — an ihrer Kante fliegt der Ball.
 *   y 10 ─ das Plateau endet: Von hier STÜRZT der Ball auf Bahnnull.
 *   y  6 ─ links ein HÜGEL, rechts eine MULDE
 *   y  4 ─ das Loch bei (7, 4)
 */

import type { Karte } from './karte';

export const TESTBAHN_HOEHE: Karte = {
  id: 'test-hoehe',
  name: 'Testbahn Höhe',
  schwierigkeit: 2,
  breite: 14,
  hoehe: 28,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 90,
  abschlaege: [
    [7, 25],
    [5.5, 25],
    [8.5, 25],
    [7, 26.2],
  ],
  loch: [7, 4],
  waende: [],
  zonen: [],
  dekor: 'wiese',
  kurs: 'burghof',
  hoehen: [
    { art: 'plateau', x: 0, y: 10, w: 14, h: 6, hoch: 1 },
    { art: 'rampe', x: 5, y: 16, w: 4, h: 4, nach: 'n', von: 0, bis: 1 },
    { art: 'rampe', x: 10, y: 10, w: 3, h: 3, nach: 'n', von: 1, bis: 1.8 },
    { art: 'huegel', x: 3, y: 6, r: 2.5, hoch: 0.6 },
    { art: 'huegel', x: 11, y: 6, r: 2.5, hoch: -0.5 },
  ],
  kisten: [
    [3, 22],
    [7, 13],
    [7, 8],
  ],
  beschreibung: 'Rampe, Plateau, Stufe, Schanze, Hügel und Mulde — jede Sorte Höhe einmal.',
};

/**
 * Dieselbe Bahn ohne Höhenteile und ohne Kisten: der flache Vergleich. An ihr
 * rechnet die Physik den alten Weg.
 */
export const TESTBAHN_FLACH: Karte = {
  ...TESTBAHN_HOEHE,
  id: 'test-flach',
  name: 'Testbahn flach',
  hoehen: undefined,
  kisten: undefined,
};
