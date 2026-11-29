import type { Karte } from '../../karte';

/**
 * Eisberg 6 — In Serpentinen zum Gipfel: Rampe, Kehre, Querung, Kehre, Rampe.
 *
 * Die längste Bahn der neuen Kurse. Zwei Rampen führen in zwei Stufen 2,4 E
 * hinauf; dazwischen liegt eine Terrasse, die man von rechts nach links
 * queren muss. In beiden Kehren steht eine schräge Bande, die den Ball um die
 * Ecke lenkt. Die Terrasse hat nach vorn keine Kante: Wer dort zu weit nach
 * unten gerät, fällt zurück an den Start.
 *
 *   y  0 bis  4,5 ─ der Gipfel über die ganze Breite (rechts bis y 9), 2,4 E
 *          hoch; das Loch links bei (4,5, 1,8)
 *   y  4,5 bis  9 ─ links die zweite Rampe (x 0 bis 6, 1,2 auf 2,4 E)
 *   y  9 bis 13 ─ die Terrasse, 1,2 E hoch; rechts und links die schrägen
 *          Banden, in der Mitte ein Streifen Eis
 *   y 13 bis 18 ─ rechts die erste Rampe (x 8 bis 14), links von ihr ein
 *          Geländer
 *   y 20,6 ─ Abschlag, vor der ersten Rampe
 *
 * Sicher: mit gut halber Kraft auf die Terrasse, quer hinüber vor die zweite
 * Rampe, hinauf, putten.
 * Abkürzung: mit vier Fünfteln Kraft gerade die erste Rampe hinauf — die
 * Bande lenkt den Ball über das Eis bis vor die zweite Rampe, und der Gipfel
 * ist mit dem nächsten Schlag erreicht.
 *
 * Kisten: unten links am Start, auf der Terrasse vor der zweiten Rampe und
 * oben rechts auf dem Gipfel.
 */
export const bahn: Karte = {
  id: 'neu-eisberg-6-gipfel',
  name: 'Der Gipfel',
  schwierigkeit: 5,
  breite: 14,
  hoehe: 24,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 105,
  abschlaege: [
    [10.4, 20.6],
    [11.6, 20.6],
    [10.4, 21.8],
    [11.6, 21.8],
  ],
  loch: [4.5, 1.8],
  waende: [
    // Die Bande der ersten Kehre: Sie lenkt den Ball von der Rampe nach links über die Terrasse.
    { ax: 13.5, ay: 12.5, bx: 10, by: 9, dicke: 0.6 },
    // Die Bande der zweiten Kehre: von der Terrasse nach oben in die zweite Rampe.
    { ax: 0, ay: 9.2, bx: 3.8, by: 13, dicke: 0.6 },
    // Geländer an der ersten Rampe. Ohne es fiele ein schiefer Ball links herunter in die Ecke unter der Terrasse.
    { x: 7.6, y: 13, w: 0.4, h: 5 },
    // Geländer am Gipfelrand über der ersten Kehre: Hinter deren Bande läge ein Ball sonst in einer Grube ohne Ausgang.
    { x: 10, y: 8.6, w: 4, h: 0.4 },
  ],
  zonen: [{ art: 'eis', x: 6.5, y: 9, w: 3, h: 4 }],
  hoehen: [
    { art: 'plateau', x: 0, y: 0, w: 14, h: 4.5, hoch: 2.4 },
    { art: 'plateau', x: 6, y: 4.5, w: 8, h: 4.5, hoch: 2.4 },
    { art: 'plateau', x: 0, y: 9, w: 14, h: 4, hoch: 1.2 },
    { art: 'rampe', x: 8, y: 13, w: 6, h: 5, nach: 'n', von: 0, bis: 1.2 },
    { art: 'rampe', x: 0, y: 4.5, w: 6, h: 4.5, nach: 'n', von: 1.2, bis: 2.4 },
  ],
  kisten: [
    [3, 20],
    [5, 11.3],
    [11, 3],
  ],
  dekor: 'eis',
  kurs: 'eisberg',
  thema: 'Eisberg',
  beschreibung: 'In Serpentinen zum Gipfel: Rampe, Eisfeld, Rampe. Wer Schwung und Bande trifft, schafft zwei Kehren auf einmal.',
  tags: ['rampe', 'plateau', 'eis', 'bande'],
};
