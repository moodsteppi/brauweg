/** Die Waschmaschine ist fertig: neun Socken, vier Paare antippen, eine bleibt übrig. Farbe und Muster gehören fest zusammen. */
import { ziehe } from '../../zufall.js';
import type { SockenAufgabe, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { socken: Z } = SPIEL;

export const socken: Spiel<SockenAufgabe, Extract<SpielZug, { spiel: 'socken' }>> = {
  neu(zufall) {
    const muster = ziehe(Z.muster, Z.muster.length, zufall);
    const sorten = ziehe(Z.farben, Z.farben.length, zufall).map((farbe, i) => ({ farbe, muster: muster[i]! }));
    // Von jeder Sorte zwei, von der letzten nur eine.
    const alle = [...sorten, ...sorten].slice(0, Z.anzahl);
    return { art: 'socken', socken: ziehe(alle, alle.length, zufall), weg: alle.map(() => false) };
  },
  zug(a, zug) {
    const eine = a.socken[zug.a], andere = a.socken[zug.b];
    if (!eine || !andere || zug.a === zug.b || a.weg[zug.a] || a.weg[zug.b]) return 'nichts';
    if (eine.farbe !== andere.farbe || eine.muster !== andere.muster) return 'falsch';
    a.weg[zug.a] = a.weg[zug.b] = true;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.weg.filter((w) => !w).length < 2,
};
