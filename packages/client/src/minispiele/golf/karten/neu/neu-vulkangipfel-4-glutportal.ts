import type { Karte } from '../../karte';

/**
 * Vulkangipfel 4 — Das Glutportal: Der lange Weg führt links in Serpentinen um
 * die Lava. Rechts steht auf einer einzelnen Säule ein Portal, das den Ball
 * direkt auf den Lochplatz wirft — wenn er die Säule erreicht.
 *
 * Das Portal wirkt nur in eine Richtung (ein Tor ohne Gegenstück): Der Ball
 * kommt bei (6,2, 2,5) mit demselben Schwung heraus, prallt oben an der Bande
 * ab — und wer zu fest war, rollt zurück über die Kante in die Lava.
 *
 *   y  0 bis  5 ─ der Lochplatz (x 5 bis 14); das Loch bei (11, 2,5)
 *   y  5 bis  8,6 ─ der Steg hinauf (x 7,2 bis 9)
 *   y  7 bis 12 ─ der Absatz links (x 0,5 bis 6) mit einem Felsbrocken; nach
 *          rechts ein Knick (y 8,6 bis 10,4) bis unter den Steg
 *   y 12 bis 22 ─ links der lange Steg (x 1 bis 2,8)
 *   y 16 bis 19,5 ─ rechts die Säule (x 9,5 bis 13,5) mit dem unteren Tor bei
 *          (11,5, 17,4); hinauf führt ein kurzer Steg (x 10,7 bis 12,3)
 *   y 22 bis 28 ─ der Startplatz
 *
 * Sicher: links den langen Steg hinauf, über den Absatz und den Knick, den
 * Steg hinauf, putten.
 * Abkürzung: rechts den kurzen Steg hinauf ins Tor — ein Schlag und ein Putt.
 *
 * Kisten: rechts am Start, links auf dem Absatz und oben rechts am Loch.
 */
export const bahn: Karte = {
  id: 'neu-vulkangipfel-4-glutportal',
  name: 'Das Glutportal',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 28,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 120,
  abschlaege: [
    [5.4, 24.5],
    [6.6, 24.5],
    [5.4, 25.7],
    [6.6, 25.7],
  ],
  loch: [11, 2.5],
  waende: [],
  zonen: [
    // Die Lava: alles zwischen den Basaltwegen (aus den Wegen errechnet).
    { art: 'wasser', x: 0, y: 0, w: 5, h: 5 },
    { art: 'wasser', x: 0, y: 5, w: 7.2, h: 2 },
    { art: 'wasser', x: 9, y: 5, w: 5, h: 5.4 },
    { art: 'wasser', x: 0, y: 7, w: 0.5, h: 5 },
    { art: 'wasser', x: 6, y: 7, w: 1.2, h: 1.6 },
    { art: 'wasser', x: 6, y: 10.4, w: 8, h: 1.6 },
    { art: 'wasser', x: 0, y: 12, w: 1, h: 10 },
    { art: 'wasser', x: 2.8, y: 12, w: 11.2, h: 4 },
    { art: 'wasser', x: 2.8, y: 16, w: 6.7, h: 3.5 },
    { art: 'wasser', x: 13.5, y: 16, w: 0.5, h: 3.5 },
    { art: 'wasser', x: 2.8, y: 19.5, w: 7.9, h: 2.5 },
    { art: 'wasser', x: 12.3, y: 19.5, w: 1.7, h: 2.5 },
    { art: 'portal', x: 11.5, y: 17.4, r: 0.8, ziel: { x: 6.2, y: 2.5 }, paar: 0 },
    { art: 'bumper', x: 3.4, y: 9.2, r: 0.6 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 5, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 5, w: 7.2, h: 2, hoch: -1.5 },
    { art: 'plateau', x: 9, y: 5, w: 5, h: 5.4, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 7, w: 0.5, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 6, y: 7, w: 1.2, h: 1.6, hoch: -1.5 },
    { art: 'plateau', x: 6, y: 10.4, w: 8, h: 1.6, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 12, w: 1, h: 10, hoch: -1.5 },
    { art: 'plateau', x: 2.8, y: 12, w: 11.2, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 2.8, y: 16, w: 6.7, h: 3.5, hoch: -1.5 },
    { art: 'plateau', x: 13.5, y: 16, w: 0.5, h: 3.5, hoch: -1.5 },
    { art: 'plateau', x: 2.8, y: 19.5, w: 7.9, h: 2.5, hoch: -1.5 },
    { art: 'plateau', x: 12.3, y: 19.5, w: 1.7, h: 2.5, hoch: -1.5 },
  ],
  kisten: [
    [9, 24.5],
    [2, 10.8],
    [13, 1.2],
  ],
  dekor: 'wueste',
  kurs: 'vulkangipfel',
  thema: 'Vulkangipfel',
  beschreibung: 'Links führt der lange Weg in Serpentinen um die Lava, rechts wirft ein Portal den Ball direkt auf den Lochplatz — wenn er die Säule erreicht.',
  tags: ['portal', 'steg', 'lava'],
};
