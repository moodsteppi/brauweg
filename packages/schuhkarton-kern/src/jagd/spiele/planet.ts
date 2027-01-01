/**
 * Die Zeit zurückdrehen: Um die beiden Erden steht ein Zeitring wie eine Uhr. Man zieht ihn gegen den Uhrzeigersinn, und so weit man dreht, so weit läuft alles zurück. Lässt
 * man los, hält still oder dreht falsch herum, läuft die Zeit langsam wieder vor. Ein Fehler, der sperrt, ist das nicht.
 */
import type { PlanetAufgabe, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { planet: Z } = SPIEL;
const KREIS = 2 * Math.PI;

export const planet: Spiel<PlanetAufgabe, Extract<SpielZug, { spiel: 'planet' }>> = {
  neu: (_zufall, zeit) => ({ art: 'planet', weit: 0, stand: zeit, gut: zeit, winkel: null, frei: Z.vorrat, um: zeit }),
  zug(a, zug, zeit) {
    if (planet.fertig(a)) return 'nichts';
    planet.schritt(a, zeit);
    const vorher = a.winkel;
    a.winkel = zug.winkel;
    if (vorher === null) return 'weiter';
    const weit = (zug.winkel - vorher) / KREIS, dreh = weit - Math.round(weit);
    // Nach vorn gedreht zählt nicht und bremst nicht: Die Zeit läuft dann eben von selbst vor.
    if (Math.abs(dreh) > Z.neuAngesetzt || dreh >= 0) return 'weiter';
    // Gemessen gegen die Zeit und nicht von Zug zu Zug: Eine stockende Leitung bringt mehrere im selben Takt.
    a.frei = Math.min(Z.vorrat, a.frei + Z.tempo * Math.max(0, zeit - a.um));
    a.um = Math.max(a.um, zeit);
    const zurueck = Math.min(-dreh, a.frei), vorherGanz = Math.floor(a.weit);
    if (zurueck <= 0) return 'weiter';
    a.frei -= zurueck;
    a.weit = Math.min(Z.umdrehungen, a.weit + zurueck);
    a.gut = Math.max(a.gut, zeit);
    return Math.floor(a.weit + 1e-9) > vorherGanz ? 'gut' : 'weiter';
  },
  schritt(a, zeit) {
    if (planet.fertig(a) || zeit <= a.stand) return 'nichts';
    const ab = Math.max(a.stand, a.gut + Z.pause);
    if (zeit > ab) a.weit = Math.max(0, a.weit - Z.vor * (zeit - ab));
    a.stand = zeit;
    return 'nichts';
  },
  fertig: (a) => a.weit >= Z.umdrehungen - 1e-9,
};
