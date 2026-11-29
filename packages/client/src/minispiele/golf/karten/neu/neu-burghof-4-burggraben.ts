import type { Karte } from '../../karte';

/**
 * Burghof 4 — Der Graben trennt Abschlag und Loch: außen über den Steg oder
 * mit Anlauf über die Schanze springen.
 *
 * Die erste Schanze. Sie steht genau vor dem Abschlag; wer sie nimmt, muss
 * fest schlagen. Ein halber Schlag fällt hinter der Kante ins Wasser, ein
 * zaghafter rollt die Schanze nur wieder herunter.
 *
 *   y  4,5 ─ das Loch links bei (4, 4,5), neben der Flugbahn der Schanze
 *   y 10,5 bis 14 ─ der Graben: 3,5 E breit, 0,5 E tief, voll Wasser, von
 *          der linken Bande bis x 11. Rechts (x 11 bis 14) bleibt der Steg.
 *   y 14 bis 17 ─ die Schanze (x 5,5 bis 8,5, 1 E auf 3 E). Der Graben
 *          beginnt genau an ihrer Kante: Wer abhebt, ist in der Luft, und
 *          Wasser wirkt nur am Boden (bis zum 29.11.2026 lag hier 1 E Rasen
 *          dazwischen, weil das Wasser den Ball sonst schon an der Kante fing).
 *   y 21 ─ Abschlag, vor der Schanze
 *
 * Sicher: nach rechts vor den Steg legen, hinüber, zum Loch putten.
 * Abkürzung: mit vier Fünfteln Kraft gerade über die Schanze — der Ball
 * landet hinter dem Graben, und es bleibt ein kurzer Putt.
 *
 * Kisten: links vor dem Graben (ein Abstecher nur für die Kiste), hinter dem
 * Steg und rechts oben, wo der Sprung ausrollt.
 */
export const bahn: Karte = {
  id: 'neu-burghof-4-burggraben',
  name: 'Der Burggraben',
  schwierigkeit: 2,
  breite: 14,
  hoehe: 24,
  par: 3,
  schlagLimit: 7,
  zeitLimitS: 75,
  abschlaege: [
    [6.4, 20.6],
    [7.6, 20.6],
    [6.4, 21.8],
    [7.6, 21.8],
  ],
  loch: [4, 4.5],
  waende: [],
  zonen: [{ art: 'wasser', x: 0, y: 10.5, w: 11, h: 3.5 }],
  hoehen: [
    { art: 'plateau', x: 0, y: 10.5, w: 11, h: 3.5, hoch: -0.5 },
    { art: 'rampe', x: 5.5, y: 14, w: 3, h: 3, nach: 'n', von: 0, bis: 1 },
  ],
  kisten: [
    [2.5, 16.5],
    [12.5, 7],
    [10, 4],
  ],
  dekor: 'wiese',
  kurs: 'burghof',
  thema: 'Burghof',
  beschreibung: 'Über die Schanze springen oder außen über den Steg — der Graben verzeiht keinen halben Schlag.',
  tags: ['schanze', 'wasser', 'steg'],
};
