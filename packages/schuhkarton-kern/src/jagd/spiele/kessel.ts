/**
 * Der Teekessel pfeift: dreimal eingießen. Halten füllt, im grünen Feld loslassen; daneben ist ein Fehler, und der Becher ist
 * wieder leer.
 */
import type { KesselAufgabe, SpielZug } from '../typen.js';
import { DT, SPIEL, WEG } from '../werte.js';
import type { Spiel } from './index.js';

const { kessel: Z } = SPIEL;

export const kessel: Spiel<KesselAufgabe, Extract<SpielZug, { spiel: 'kessel' }>> = {
  neu: (zufall) => ({
    art: 'kessel',
    becher: Array.from({ length: Z.becher }, () => {
      const von = Z.gruen.von + zufall() * (Z.gruen.bis - Z.gruen.von);
      return { von, bis: von + Z.breite, tempo: Z.tempo.von + zufall() * (Z.tempo.bis - Z.tempo.von) };
    }),
    voll: 0,
    haeltSeit: null,
  }),
  zug(a, zug, zeit) {
    const becher = a.becher[a.voll];
    if (!becher || zug.haelt === (a.haeltSeit !== null)) return 'nichts';
    if (zug.haelt) { a.haeltSeit = zeit; return 'weiter'; }
    const stand = (zeit - a.haeltSeit!) * becher.tempo;
    a.haeltSeit = null;
    // Das Loslassen war unterwegs: Es zählt der günstigste Füllstand dieser Zeit. Nach oben ein Takt, weil der Server das Drücken
    // und das Loslassen je auf seinen Takt rundet.
    if (stand + DT * becher.tempo < becher.von || stand - WEG.leitung * becher.tempo > becher.bis) return 'falsch';
    a.voll++;
    return 'gut';
  },
  schritt(a, zeit) {
    const becher = a.becher[a.voll];
    if (!becher || a.haeltSeit === null || (zeit - a.haeltSeit - WEG.leitung) * becher.tempo < 1) return 'nichts';
    // Übergelaufen. Damit löst sich auch ein Finger, dessen Loslassen mit der Leitung verloren ging.
    a.haeltSeit = null;
    return 'falsch';
  },
  fertig: (a) => a.voll >= a.becher.length,
};
