/** Ein Rohrbruch: sechs Stücke richtig drehen, bis das Wasser vom Hahn zum Ausguss läuft. Es füllt sofort, was verbunden ist. */
import type { Himmel, RohrAufgabe, Rohrstueck, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { rohr: Z } = SPIEL;
/** Wege durch das Feld als Folge von Stellen [Spalte, Zeile]; links hinein, rechts hinaus. Jeder hat zwei gerade Stücke und vier Bögen. */
const WEGE: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2], [2, 1]],
  [[0, 1], [0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
  [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1]],
];
export const ROHRE = WEGE[0]!.length;
const gerade = ({ ein, aus }: Rohrstueck): boolean => (ein + 2) % 4 === aus;
/** Passt es so, wie es liegt? Ein gerades Stück darf auch auf dem Kopf stehen. */
export const passt = (t: Rohrstueck): boolean => t.dreh === 0 || (gerade(t) && t.dreh === 2);

function teileFuer(weg: readonly (readonly [number, number])[], kopf: boolean): Rohrstueck[] {
  const orte = weg.map(([s, z]) => [s, kopf ? 2 - z : z] as const);
  const nach = ([a, b]: readonly [number, number], [c, d]: readonly [number, number]): Himmel => (c > a ? 1 : c < a ? 3 : d > b ? 2 : 0);
  return orte.map((o, i) => ({
    spalte: o[0], zeile: o[1], ein: i === 0 ? 3 : nach(o, orte[i - 1]!), aus: i === orte.length - 1 ? 1 : nach(o, orte[i + 1]!), dreh: 0,
  }));
}
const fuelle = (a: RohrAufgabe): number => { while (a.voll < a.teile.length && passt(a.teile[a.voll]!)) a.voll++; return a.voll; };

export const rohr: Spiel<RohrAufgabe, Extract<SpielZug, { spiel: 'rohr' }>> = {
  neu(zufall) {
    const teile = teileFuer(WEGE[Math.floor(zufall() * WEGE.length)]!, zufall() < 0.5);
    // Kein Stück liegt schon richtig. Was darüber hinaus fehlt, verteilt sich auf die Bögen, höchstens zwei je Stück.
    const fehlt = teile.map(() => 1), boegen = teile.flatMap((t, i) => (gerade(t) ? [] : [i, i]));
    for (let rest = Z.drehungen.von + Math.floor(zufall() * (Z.drehungen.bis - Z.drehungen.von + 1)) - teile.length; rest > 0; rest--) fehlt[boegen.splice(Math.floor(zufall() * boegen.length), 1)[0]!]!++;
    teile.forEach((t, i) => { t.dreh = 4 - fehlt[i]!; });
    return { art: 'rohr', teile, voll: 0 };
  },
  zug(a, { teil }) {
    const t = a.teile[teil];
    if (!t || teil < a.voll) return 'nichts';
    t.dreh = (t.dreh + 1) % 4;
    const vorher = a.voll;
    return fuelle(a) > vorher ? 'gut' : 'weiter';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.voll >= a.teile.length,
};
