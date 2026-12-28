/** Die Katze hat Hunger: drei Fischchen mit der Schleuder in den Napf. Nur die Richtung zählt; nach einem Treffer steht der Napf woanders. */
import type { KatzeAufgabe, Napf, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { katze: Z } = SPIEL;

/** Irgendwo zwischen -streut und streut, aber mindestens `weg` vom letzten: Sonst schießt man einfach noch einmal dorthin. */
function winkel(zufall: () => number, alt: number | undefined): number {
  const links = alt === undefined ? 2 * Z.streut : Math.max(0, alt - Z.weg + Z.streut), rechts = alt === undefined ? 0 : Math.max(0, Z.streut - alt - Z.weg);
  const w = zufall() * (links + rechts);
  return w < links ? w - Z.streut : alt! + Z.weg + w - links;
}

export const katze: Spiel<KatzeAufgabe, Extract<SpielZug, { spiel: 'katze' }>> = {
  neu(zufall) {
    const naepfe: Napf[] = [];
    while (naepfe.length < Z.treffer) naepfe.push({ winkel: winkel(zufall, naepfe.at(-1)?.winkel), weite: Z.weite.von + zufall() * (Z.weite.bis - Z.weite.von) });
    return { art: 'katze', naepfe, treffer: 0 };
  },
  zug(a, zug) {
    const napf = a.naepfe[a.treffer];
    if (!napf) return 'nichts';
    if (Math.abs(zug.winkel - napf.winkel) > Z.trifft) return 'falsch';
    a.treffer++;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.treffer >= a.naepfe.length,
};
