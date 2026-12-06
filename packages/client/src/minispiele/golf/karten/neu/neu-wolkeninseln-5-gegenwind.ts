import type { Karte } from '../../karte';

/**
 * Wolkeninseln 5 — Der Gegenwind: Auf dem langen Steg blasen zwei Böen den
 * Ball zurück zum Start. Wer zu zaghaft schlägt, rollt rückwärts, wer
 * nachdrückt, muss genau auf dem Steg bleiben. Rechts wartet ein Aufwind,
 * der den Ball verschluckt und auf der Lochinsel wieder ausspuckt.
 *
 * Der Wind sind zwei Beschleuniger auf dem Steg, nicht der Bahnwind
 * (`karte.wind`): Den zeigt die Anzeige von Golf neu nicht an, und ein
 * unsichtbarer Wind wäre kein Hindernis, sondern Willkür. Und er bläst
 * entgegen, nicht quer: Quer über einen Steg ohne Geländer fand der Bot
 * keinen Schlag mehr (er probiert nur ±4 Grad) und fiel zehnmal hinein.
 *
 *   y  0 bis  6 ─ die Lochinsel; das Loch bei (5, 3), der Auswurf des
 *          Aufwinds bei (10, 3,5)
 *   y  6 bis 20 ─ links der lange Steg (x 1 bis 5), darauf die zwei Böen
 *          (y 8 bis 11 und 15 bis 18); rechts die Kluft
 *   y 20 bis 26 ─ die Startinsel, rechts der Aufwind bei (11, 21,8)
 *
 * Sicher: in zwei, drei festen Schlägen den Steg hinauf.
 * Abkürzung: mit wenig Kraft in den Aufwind rollen.
 *
 * Kisten: links auf der Startinsel, auf dem Steg zwischen den Böen und
 * rechts auf der Lochinsel.
 */
export const bahn: Karte = {
  id: 'neu-wolkeninseln-5-gegenwind',
  name: 'Der Gegenwind',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 26,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 105,
  abschlaege: [
    [5.4, 23.5],
    [6.6, 23.5],
    [5.4, 24.7],
    [6.6, 24.7],
  ],
  loch: [5, 3],
  waende: [],
  zonen: [
    { art: 'wasser', x: 5, y: 6, w: 9, h: 14 },
    { art: 'wasser', x: 0, y: 6, w: 1, h: 14 },
    { art: 'beschleuniger', x: 1, y: 15, w: 4, h: 3, rx: 0, ry: 1, staerke: 12 },
    { art: 'beschleuniger', x: 1, y: 8, w: 4, h: 3, rx: 0, ry: 1, staerke: 12 },
    { art: 'strudel', x: 11, y: 21.8, r: 1.4, staerke: 14, ziel: { x: 10, y: 3.5 } },
  ],
  hoehen: [
    { art: 'plateau', x: 5, y: 6, w: 9, h: 14, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 6, w: 1, h: 14, hoch: -1.5 },
  ],
  kisten: [
    [2, 23],
    [2.5, 12.5],
    [12, 2],
  ],
  dekor: 'wiese',
  kurs: 'wolkeninseln',
  thema: 'Wolkeninseln',
  beschreibung: 'Auf dem langen Steg bläst der Wind den Ball zurück — oder man lässt sich vom Aufwind bis auf die Lochinsel tragen.',
  tags: ['steg', 'beschleuniger', 'strudel'],
};
