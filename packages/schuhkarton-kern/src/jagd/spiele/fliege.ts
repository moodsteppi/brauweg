/** Eine Fliege nervt: fünfmal treffen, nach jedem Treffer ist sie schneller. Danebenschlagen ist ein Fehler. */
import type { FliegeAufgabe, SpielZug } from '../typen.js';
import { DT, SPIEL, WEG } from '../werte.js';
import type { Spiel } from './index.js';

const { fliege: Z } = SPIEL;
const KREIS = 2 * Math.PI;

/** Wo sie in diesem Augenblick ist, im Feld von 0 bis 1. Ist sie erledigt, liegt sie, wo die letzte Runde begann. */
export function fliegeOrt(a: FliegeAufgabe, zeit: number): { x: number; y: number } {
  const flug = a.fluege[Math.min(a.treffer, a.fluege.length - 1)]!;
  const t = a.treffer < a.fluege.length ? Math.max(0, zeit - a.seit) : 0;
  return {
    x: 0.5 + Z.ausschlag * Math.sin(KREIS * (flug.tempoX * t + flug.startX)),
    y: 0.5 + Z.ausschlag * Math.sin(KREIS * (flug.tempoY * t + flug.startY)),
  };
}

export const fliege: Spiel<FliegeAufgabe, Extract<SpielZug, { spiel: 'fliege' }>> = {
  neu: (zufall, zeit) => ({
    art: 'fliege',
    fluege: Array.from({ length: Z.treffer }, (_, i) => {
      const tempo = (): number => (Z.tempo.von + zufall() * (Z.tempo.bis - Z.tempo.von)) * Z.schneller ** i * (zufall() < 0.5 ? -1 : 1);
      return { tempoX: tempo(), tempoY: tempo(), startX: zufall(), startY: zufall() };
    }),
    treffer: 0,
    seit: zeit,
  }),
  zug(a, zug, zeit) {
    if (a.treffer >= a.fluege.length) return 'nichts';
    // Der Schlag war unterwegs: Getroffen ist sie, wenn sie irgendwann in dieser Zeit dort war. In Schritten eines Takts bleibt
    // zwischen zwei Prüfungen nichts aus, denn so schnell fliegt sie nicht aus dem Umkreis.
    for (let zurueck = 0; zurueck <= WEG.leitung + 1e-9; zurueck += DT) {
      if (zeit - zurueck < a.seit - 1e-9) break;
      const ort = fliegeOrt(a, zeit - zurueck);
      if (Math.hypot(zug.x - ort.x, zug.y - ort.y) > Z.umkreis) continue;
      a.treffer++;
      a.seit = zeit;
      return 'gut';
    }
    return 'falsch';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.treffer >= a.fluege.length,
};
