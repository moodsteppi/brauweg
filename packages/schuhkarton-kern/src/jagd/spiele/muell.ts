/** Der Müll quillt über: acht Stücke nach links oder rechts in die richtige Tonne schnippen. Mittendrin tauschen die Tonnen die Plätze. */
import type { Abfall, MuellAufgabe, Sorte, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { muell: Z } = SPIEL;

export const muell: Spiel<MuellAufgabe, Extract<SpielZug, { spiel: 'muell' }>> = {
  neu(zufall) {
    const stuecke: Abfall[] = [], rest: Record<Sorte, number> = { glas: Z.stuecke / 2, papier: Z.stuecke / 2 };
    while (stuecke.length < Z.stuecke) {
      const letzte = stuecke.slice(-Z.gleich), reihe = letzte.length === Z.gleich && letzte.every((s) => s.sorte === letzte[0]!.sorte) ? letzte[0]!.sorte : null;
      const sorte: Sorte = reihe ? (reihe === 'glas' ? 'papier' : 'glas') : zufall() * (rest.glas + rest.papier) < rest.glas ? 'glas' : 'papier';
      // Ist von einer Sorte nichts mehr da, kommt eben die andere noch einmal.
      rest[sorte] = Math.max(0, rest[sorte] - 1);
      stuecke.push({ sorte, form: Math.floor(zufall() * 3) });
    }
    return { art: 'muell', stuecke, getan: 0, glasLinks: zufall() < 0.5, tauschtBis: 0 };
  },
  zug(a, { seite }, um) {
    const s = a.stuecke[a.getan];
    // Solange die Tonnen wandern, weiß niemand, welche gemeint war.
    if (!s || um < a.tauschtBis) return 'nichts';
    if ((s.sorte === 'glas') !== ((seite === 'links') === a.glasLinks)) return 'falsch';
    if (++a.getan === Z.tauschNach) { a.glasLinks = !a.glasLinks; a.tauschtBis = um + Z.tausch; }
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.getan >= a.stuecke.length,
};
