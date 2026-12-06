import type { Karte } from '../../karte';

/**
 * Vulkangipfel 2 — Die Drehkreuze: Zwei Basaltmauern quer über den Grat, in
 * jeder ein Tor, in dem sich ein Steinkreuz dreht — und links und rechts vom
 * Grat die Lava.
 *
 * Die Tore stehen in Mauern, nicht über Lava: Im ersten Entwurf führten sie
 * über zwei Lavaströme, und ein Kreuz, das den Ball zur Seite schlägt, schlug
 * ihn dort in die Lava — selbst der beste Bot lag im Mittel vier Schläge über
 * Par. Jetzt prallt man zurück auf den Grat; gefährlich ist der Abpraller, der
 * schräg zur Kante läuft. Die Kreuze drehen sich langsam (2 Grad je Takt): Mit
 * 3 und mehr fand auch der beste Bot das Fenster nicht mehr zuverlässig (im
 * Mittel 4,6 bis 6 Schläge statt 2,8).
 *
 *   y  0 bis  7,4 ─ der Lochplatz; das Loch bei (9,5, 3,5)
 *   y  7,4 bis  8,6 ─ die obere Mauer, das Tor links (x 2,5 bis 7,5), das
 *          Kreuz bei (5, 8)
 *   y  8,6 bis 13,4 ─ die Mitte
 *   y 13,4 bis 14,6 ─ die untere Mauer, das Tor in der Mitte (x 4,5 bis 9,5),
 *          das Kreuz bei (7, 14)
 *   y  0 bis 18 ─ links (x unter 1,5) und rechts (x über 12,5) die Lava
 *   y 18 bis 26 ─ der Startplatz; Abschlag bei y 22
 *
 * Sicher: vor das erste Tor legen, im Takt hindurch, vor das zweite legen, im
 * Takt hindurch, putten.
 * Mutig: durch beide Tore in einem Schlag.
 *
 * Kisten: links am Start, links in der Mitte und rechts am Loch.
 */
export const bahn: Karte = {
  id: 'neu-vulkangipfel-2-drehkreuze',
  name: 'Die Drehkreuze',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 26,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 105,
  abschlaege: [
    [6.4, 22],
    [7.6, 22],
    [6.4, 23.2],
    [7.6, 23.2],
  ],
  loch: [9.5, 3.5],
  waende: [
    { x: 1.5, y: 13.4, w: 3, h: 1.2 },
    { x: 9.5, y: 13.4, w: 3, h: 1.2 },
    { x: 1.5, y: 7.4, w: 1, h: 1.2 },
    { x: 7.5, y: 7.4, w: 5, h: 1.2 },
  ],
  zonen: [
    // Die Lava: alles zwischen den Basaltwegen (aus den Wegen errechnet).
    { art: 'wasser', x: 0, y: 0, w: 1.5, h: 18 },
    { art: 'wasser', x: 12.5, y: 0, w: 1.5, h: 18 },
    { art: 'drehkreuz', x: 7, y: 14, laenge: 3.6, gradJeTakt: 2, phase: 0 },
    { art: 'drehkreuz', x: 5, y: 8, laenge: 3.6, gradJeTakt: 2, phase: 90 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 1.5, h: 18, hoch: -1.5 },
    { art: 'plateau', x: 12.5, y: 0, w: 1.5, h: 18, hoch: -1.5 },
  ],
  kisten: [
    [2.8, 22.5],
    [4, 11],
    [11.5, 5],
  ],
  dekor: 'wueste',
  kurs: 'vulkangipfel',
  thema: 'Vulkangipfel',
  beschreibung: 'Zwei Mauern quer über den Grat, in jeder ein Tor mit einem drehenden Steinkreuz — und links und rechts die Lava.',
  tags: ['drehkreuz', 'mauer', 'lava'],
};
