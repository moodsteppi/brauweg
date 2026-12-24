/**
 * Den Karton schütteln: Wer klettert, fällt, und niemand kann springen.
 *
 * Aktionen: { art: 'schuetteln' }, wenn schuettelPause 0 und die Hand frei ist: Beide Hände liegen dabei am Rand, bis zum Ende
 *   greift und klopft sie nicht.
 * Schreibt: alien.schuettelt (erst 'ankuendigung', dann 'laeuft', dann null) und alien.schuettelPause (ab dem Drücken).
 * Die Wirkung steht in der Bewegung: Solange die Stufe 'laeuft', löst menschSchritt() jeden von der Leiter und sperrt den
 *   Sprung.
 * Meldet: schuettelnAngekuendigt, geschuettelt. Geblendet lässt es den Karton los. Zahlen: SCHUETTELN.
 */
import { handFrei, istUm, zaehle } from './alien-hand.js';
import { istGeblendet } from './sicht.js';
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';
import { SCHUETTELN } from './werte.js';

export const schuetteln: RegelteilFabrik = () => {
  return {
    name: 'schuetteln',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, a = welt.alien;
      a.schuettelPause = zaehle(a.schuettelPause, dt);
      if (istGeblendet(welt)) a.schuettelt = null;
      if (!a.schuettelt) return;
      if (a.schuettelt.stufe === 'laeuft') {
        if (istUm(welt, a.schuettelt.seit, SCHUETTELN.dauer)) a.schuettelt = null;
      } else if (istUm(welt, a.schuettelt.seit, SCHUETTELN.ankuendigung)) {
        a.schuettelt = { stufe: 'laeuft', seit: welt.zeit };
        k.melde({ art: 'geschuettelt' });
      }
    },
    handeln(k: Kontext, _sitz: number, aktion: Aktion): boolean {
      const { welt } = k, a = welt.alien;
      if (aktion.art !== 'schuetteln' || a.schuettelPause > 0 || !handFrei(welt)) return false;
      a.schuettelt = { stufe: 'ankuendigung', seit: welt.zeit };
      a.schuettelPause = SCHUETTELN.pause;
      k.melde({ art: 'schuettelnAngekuendigt' });
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
