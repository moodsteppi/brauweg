import type { Karte } from '../../karte';

/**
 * Wolkeninseln 6 — Der Himmelsgipfel: Das Loch liegt auf der höchsten Insel,
 * und dorthin führt nur ein schmaler Steg. Ein Wolkentor spart den
 * unteren Steg — und schickt jeden zurück, der es von oben trifft.
 *
 *   y  0 bis  5 ─ die Gipfelinsel (x 0 bis 9), 2 E hoch; das Loch bei (5, 2,5)
 *   y  5 bis  9 ─ links der steigende Steg (x 2 bis 4), sonst Wolken
 *   y  9 bis 17 ─ die Mittelinsel mit dem Pilz; rechts das obere
 *          Wolkentor bei (11,5, 12,5)
 *   y 17 bis 22 ─ die Kluft, links der Steg (x 1,5 bis 3)
 *   y 22 bis 28 ─ die Startinsel, rechts das untere Wolkentor bei (11,5, 24,5)
 *
 * Sicher: links über den Steg, auf der Mittelinsel am Pilz vorbei vor den
 * steigenden Steg, hinauf, putten.
 * Abkürzung: mit einem Hauch Kraft ins untere Wolkentor — der Ball kommt
 * oben auf der Mittelinsel heraus. Wer es von dort aus trifft, landet wieder
 * am Start.
 *
 * Kisten: links auf der Startinsel, links auf der Mittelinsel, links auf dem
 * Gipfel.
 */
export const bahn: Karte = {
  id: 'neu-wolkeninseln-6-himmelsgipfel',
  name: 'Der Himmelsgipfel',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 28,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 105,
  abschlaege: [
    [6.4, 24.5],
    [7.6, 24.5],
    [6.4, 25.7],
    [7.6, 25.7],
  ],
  loch: [5, 2.5],
  waende: [],
  zonen: [
    { art: 'wasser', x: 0, y: 17, w: 1.5, h: 5 },
    { art: 'wasser', x: 3, y: 17, w: 11, h: 5 },
    { art: 'wasser', x: 0, y: 5, w: 2, h: 4 },
    { art: 'wasser', x: 4, y: 5, w: 10, h: 4 },
    { art: 'wasser', x: 9, y: 0, w: 5, h: 5 },
    { art: 'bumper', x: 2.75, y: 13.8, r: 0.6 },
    { art: 'portal', x: 11.5, y: 24.5, r: 0.8, ziel: { x: 11.5, y: 12.5 }, paar: 0 },
    { art: 'portal', x: 11.5, y: 12.5, r: 0.8, ziel: { x: 11.5, y: 24.5 }, paar: 0 },
  ],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 9, h: 5, hoch: 2 },
    { art: 'plateau', x: 0, y: 17, w: 1.5, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 3, y: 17, w: 11, h: 5, hoch: -1.5 },
    { art: 'plateau', x: 0, y: 5, w: 2, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 4, y: 5, w: 10, h: 4, hoch: -1.5 },
    { art: 'plateau', x: 9, y: 0, w: 5, h: 5, hoch: -1.5 },
    { art: 'rampe', x: 2, y: 5, w: 2, h: 4, nach: 'n', von: 0, bis: 2 },
  ],
  kisten: [
    [2.5, 25],
    [6, 15],
    [1.5, 1.5],
  ],
  dekor: 'wiese',
  kurs: 'wolkeninseln',
  thema: 'Wolkeninseln',
  beschreibung: 'Nur ein schmaler Steg führt auf den Gipfel. Das Wolkentor spart den halben Weg — und schickt jeden zurück, der es von oben trifft.',
  tags: ['steg', 'portal', 'bumper', 'rampe'],
};
