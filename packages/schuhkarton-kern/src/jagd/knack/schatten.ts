/** Dem Schloss die Hand des Alien vortäuschen: Drei Dinge aus dem Haushalt stehen vor einer Lampe, und ihre Schatten sollen in den Umriss an der Wand passen. Näher an der Lampe heißt größer. */
import type { Stelle } from '../typen.js';
import { KNACK } from '../werte.js';
import type { KnackZugMehr, SchattenAufgabe, Schattending } from './aufgaben.js';
import { einstellen } from './einstellen.js';
import type { Knackspiel } from './index.js';

const { schatten: Z } = KNACK;
const [LX, LY] = Z.lampe;
const EPS = 1e-6;

/** Wie groß und wie breit der Schatten jedes Dings je Größe 1 ist; gebraucht wird es nur, um den Daumen neben die Handfläche zu stellen. */
export const DINGMASS: Readonly<Record<Schattending, { halb: number; hoch: number }>> = { gabel: { halb: 11, hoch: 50 }, knopf: { halb: 14, hoch: 28 }, loeffel: { halb: 13, hoch: 36 }, fingerhut: { halb: 8, hoch: 20 } };

/** Finger, Handfläche, Daumen. */
export const DINGE_JE_SCHATTEN = 3;

/** Auf den Tisch geholt. */
export const dingOrt = ([x, y]: Stelle): Stelle => [Math.min(Z.tisch.x[1], Math.max(Z.tisch.x[0], x)), Math.min(Z.tisch.y[1], Math.max(Z.tisch.y[0], y))];
/** Wo der Schatten an der Wand steht, und wievielmal so groß er ist: Die Strahlen laufen von der Lampe geradeaus über das Ding zur Wand. */
export const wurf = ([x, y]: Stelle): { x: number; gross: number } => { const gross = (LY - Z.wand) / (LY - y); return { x: LX + (x - LX) * gross, gross }; };
/** Umgekehrt: Wo muss es stehen, damit sein Schatten dort so groß ist? */
export const ortFuer = (x: number, gross: number): Stelle => [LX + (x - LX) / gross, LY - (LY - Z.wand) / gross];
/** Passt der Schatten dieses Dings schon in den Umriss? */
export function sitzt({ ort, ziel }: Pick<SchattenAufgabe['dinge'][number], 'ort' | 'ziel'>): boolean {
  const hier = wurf(ort), dort = wurf(ziel);
  return Math.abs(hier.x - dort.x) <= Z.genau.quer + EPS && Math.abs(hier.gross / dort.gross - 1) <= Z.genau.gross + EPS;
}
const rund = ([x, y]: Stelle): Stelle => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];

export const schatten: Knackspiel<SchattenAufgabe, Extract<KnackZugMehr, { spiel: 'schatten' }>> = {
  neu(zufall) {
    const zwischen = (von: number, bis: number): number => von + zufall() * (bis - von), seite = zufall() < 0.5 ? -1 : 1, flaeche: Schattending = zufall() < 0.5 ? 'knopf' : 'loeffel';
    // Die Finger über der Handfläche, der Daumen daneben: nie zweimal ganz dieselbe Hand.
    const x = LX + zwischen(-72, 72), gFlaeche = zwischen(1.42, 1.72), gDaumen = zwischen(1.3, 1.75), gFinger = zwischen(1.3, 1.6);
    const ziele: [Schattending, Stelle][] = [
      ['gabel', ortFuer(x + zwischen(-3, 3), gFinger)], [flaeche, ortFuer(x, gFlaeche)],
      ['fingerhut', ortFuer(x + seite * (DINGMASS[flaeche].halb * gFlaeche + DINGMASS.fingerhut.halb * gDaumen * 0.55), gDaumen)],
    ];
    // Eines steht schon richtig: So sieht man, was gemeint ist.
    const richtig = Math.floor(zufall() * DINGE_JE_SCHATTEN);
    return {
      art: 'schatten', drinSeit: null, offen: false,
      dinge: ziele.map(([art, genau], i) => {
        const ziel = rund(dingOrt(genau));
        if (i === richtig) return { art, ziel, ort: [...ziel] as Stelle };
        // Quer weit weg und in der anderen Hälfte des Tischs: Es stimmt weder die Größe noch die Stelle.
        const weg = zwischen(Z.weg.von, Z.weg.bis), hin = zufall() < 0.5 ? -1 : 1, passt = (v: number): boolean => v > Z.tisch.x[0] && v < Z.tisch.x[1], [y0, y1] = Z.tisch.y;
        return { art, ziel, ort: rund(dingOrt([passt(ziel[0] + hin * weg) ? ziel[0] + hin * weg : ziel[0] - hin * weg, ziel[1] > (y0 + y1) / 2 ? zwischen(y0, y0 + 6) : zwischen(y1 - 5, y1)])) };
      }),
    };
  },
  ...einstellen(Z.halten, (a, { nr, ort }) => {
    const d = a.dinge[nr];
    if (!d) return false;
    const [x, y] = d.ort;
    d.ort = dingOrt(ort);
    return x !== d.ort[0] || y !== d.ort[1];
  }, (a) => a.dinge.every(sitzt)),
};
