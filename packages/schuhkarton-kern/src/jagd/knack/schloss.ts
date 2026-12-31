import type { KnackZug, SchlossAufgabe } from '../typen.js';
import { DT, KNACK } from '../werte.js';
import type { Knackspiel } from './index.js';

const { schloss: Z } = KNACK;
/** Ein Zeiger, der gerade aus dem Grünen läuft, zählt noch so lange. Der Server rundet das Drücken auf seinen Takt. */
const NACHSICHT = DT;

/** Wo der Zeiger zu dieser Zeit steht, 0 bis 1. */
export function zeigerOrt(a: SchlossAufgabe, zeit: number): number {
  const w = ((Math.max(0, zeit - a.seit) * a.tempo) % 2 + 2) % 2;
  return w <= 1 ? w : 2 - w;
}
/** Das grüne Feld, das gerade dran ist. */
export function gruen(a: SchlossAufgabe): { von: number; bis: number } {
  const von = a.felder[Math.min(a.treffer, a.felder.length - 1)]!;
  return { von, bis: von + Z.breite };
}

/** Das nächste Feld liegt nie so nah am alten, dass ein zweiter Tipper gleich noch einmal trifft. */
function feld(zufall: () => number, alt: number | undefined): number {
  const weg = Z.breite * 1.2;
  // Was links und rechts vom alten Feld samt Abstand übrig ist, am Stück ausgelost.
  const links = alt === undefined ? 1 - Z.breite : Math.max(0, alt - weg), rechts = alt === undefined ? 0 : Math.max(0, 1 - Z.breite - alt - weg);
  const w = zufall() * (links + rechts);
  return w < links ? w : alt! + weg + w - links;
}

export const schloss: Knackspiel<SchlossAufgabe, Extract<KnackZug, { spiel: 'schloss' }>> = {
  neu(zufall, zeit) {
    const felder: number[] = [];
    while (felder.length < Z.treffer) felder.push(feld(zufall, felder.at(-1)));
    return { art: 'schloss', seit: zeit, tempo: Z.tempo.von + zufall() * (Z.tempo.bis - Z.tempo.von), felder, treffer: 0 };
  },
  zug(a, _zug, um) {
    const { von, bis } = gruen(a), trifft = [um, um - NACHSICHT].some((t) => { const z = zeigerOrt(a, t); return z >= von && z <= bis; });
    if (!trifft) return 'falsch';
    a.treffer++;
    return 'gut';
  },
  anteil: (a) => a.treffer / a.felder.length,
};
