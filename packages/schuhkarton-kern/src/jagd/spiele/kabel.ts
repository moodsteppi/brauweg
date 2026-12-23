/**
 * Das Licht ist aus: vier Kabel in den passenden Stecker ziehen. Farbe UND Form gehören fest zusammen, deshalb geht es auch,
 * ohne Farben zu unterscheiden.
 */
import { ziehe } from '../../zufall.js';
import type { KabelAufgabe, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { kabel: Z } = SPIEL;

export const kabel: Spiel<KabelAufgabe, Extract<SpielZug, { spiel: 'kabel' }>> = {
  neu(zufall) {
    const formen = ziehe(Z.formen, Z.formen.length, zufall);
    const enden = ziehe(Z.farben, Z.farben.length, zufall).map((farbe, i) => ({ farbe, form: formen[i]! }));
    return { art: 'kabel', kabel: enden, stecker: ziehe(enden, enden.length, zufall), verbunden: enden.map(() => null) };
  },
  zug(a, zug) {
    const ende = a.kabel[zug.kabel], stecker = a.stecker[zug.stecker];
    if (!ende || !stecker || a.verbunden[zug.kabel] !== null || a.verbunden.includes(zug.stecker)) return 'nichts';
    if (ende.farbe !== stecker.farbe || ende.form !== stecker.form) return 'falsch';
    a.verbunden[zug.kabel] = zug.stecker;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.verbunden.every((v) => v !== null),
};
