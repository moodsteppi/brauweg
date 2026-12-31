/**
 * Der Netzwerfer unter dem Oberlicht: Vier Haken, zwei Leuchtfäden über Kreuz. Jeder Schuss fliegt im Bogen; je weiter, desto tiefer sinkt er, und durch das offene Fenster
 * weht es ihn zur Seite. Gezeigt wird nur der Anfang des Bogens, den Rest schätzt man.
 */
import type { NetzAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, zwischen, type Feldort, type Schuss } from './gemeinsam.js';

const { netz: Z } = SPIEL;

/** Haken 0 ist links oben, dann im Uhrzeigersinn. */
export const hakenort = (nr: number): Feldort => ({ x: MITTE.x + (nr === 0 || nr === 3 ? -1 : 1) * Z.haken.x, y: MITTE.y + (nr < 2 ? -1 : 1) * Z.haken.y });
/** Wo der Faden auf dem Weg zu einer gezielten Stelle ist; `t` von 0 (an der Waffe) bis 1 (angekommen). */
export function fadenort({ wind }: Pick<NetzAufgabe, 'wind'>, ziel: Feldort, t: number): Feldort {
  const weit = entfernt(ziel, Z.ab) * t;
  return { x: Z.ab.x + (ziel.x - Z.ab.x) * t + wind * weit * t, y: Z.ab.y + (ziel.y - Z.ab.y) * t + Z.sinkt * weit * weit };
}
/** Wohin man zielen muss, damit er hier ankommt. Ein paar Näherungen reichen auf Bruchteile eines Hakens. */
export function vorhalt(a: Pick<NetzAufgabe, 'wind'>, haken: Feldort): Feldort {
  let ziel = haken;
  for (let i = 0; i < 6; i++) { const da = fadenort(a, ziel, 1); ziel = { x: ziel.x + haken.x - da.x, y: ziel.y + haken.y - da.y }; }
  return ziel;
}

export const netz: Spiel<NetzAufgabe, Schuss<'netz'>> = {
  neu(zufall) {
    const wind = (zufall() < 0.5 ? -1 : 1) * zwischen(zufall, Z.wind), erst = zufall() < 0.5, um = zufall() < 0.5, eins = erst ? [0, 2] : [1, 3], zwei = erst ? [1, 3] : [0, 2];
    return { art: 'netz', wind, reihe: [...(um ? eins.reverse() : eins), ...(um ? zwei : zwei.reverse())], fest: 0 };
  },
  zug(a, schuss) {
    const nr = a.reihe[a.fest];
    if (nr === undefined) return 'nichts';
    if (entfernt(fadenort(a, schuss, 1), hakenort(nr)) > Z.trifft) return 'falsch';
    a.fest++;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.fest >= a.reihe.length,
};
