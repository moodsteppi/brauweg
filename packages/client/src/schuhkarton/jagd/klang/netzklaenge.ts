/** Das Lasernetz im Spinnentunnel: Es summt leise, zischt, wenn man einen Faden streift, und wer hindurchkommt, den hört man durch die Luft sausen. Alles gerechnet, aus denselben Bausteinen wie der Rest. */
import { beben, bogen, perk, streue, zisch } from '../../klang/schicht';
import { klack, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const NETZNAMEN = ['netz_summt', 'netz_saust', 'netz_zischt'] as const;
export type Netzname = (typeof NETZNAMEN)[number];
const SUMMT = 1.9;

export const NETZKLAENGE: Record<Netzname, Klang> = {
  // Zwei Fäden, knapp gegeneinander verstimmt: Sie schweben. Reiht sich mit sich selbst aneinander (`dauerklaenge` in anschluss.ts).
  netz_summt: {
    stufe: 'leise', wichtig: 1, pause: 1.5, reicht: 9,
    baue: (r) => { const h = streue(r, 196, 0.01); return [
      { quelle: 'sawtooth', ab: 0, dauer: SUMMT, laut: 0.5, hoehe: beben([[0, h], [SUMMT, h]], 5, 0.006), huelle: bogen(SUMMT, 0.4, 0.45), filter: { art: 'bandpass', q: 2.2, bahn: [[0, 820], [SUMMT / 2, 1180], [SUMMT, 820]] } },
      { quelle: 'triangle', ab: 0, dauer: SUMMT, laut: 0.55, hoehe: [[0, h * 2.012], [SUMMT, h * 2.012]], huelle: bogen(SUMMT, 0.4, 0.45) },
    ]; },
  },
  // Ein Schwung durch die Luft, mit einem Glitzern obenauf.
  netz_saust: {
    stufe: 'mittel', wichtig: 3, pause: 0.08, reicht: 12,
    baue: (r) => { const h = streue(r, 760, 0.06); return [
      { quelle: 'rauschen', ab: 0, dauer: 0.42, laut: 1, huelle: bogen(0.42, 0.16, 0.22), filter: { art: 'bandpass', q: 1.5, bahn: [[0, h * 0.7], [0.2, h * 2.9], [0.42, h * 0.9]] } },
      perk('sine', h * 1.5, h * 2.4, 0.2, 0.28, 0.1),
    ]; },
  },
  // Bzzt: Es schlägt über, knattert und riecht nach verbranntem Fell.
  netz_zischt: {
    stufe: 'laut', wichtig: 5, pause: 0.12,
    baue: (r) => {
      const h = streue(r, 128, 0.05), knattert: [number, number][] = [];
      for (let t = 0.01; t < 0.4; t += 0.018 + 0.03 * r()) knattert.push([t, 0.5 + 0.5 * r()]);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 0.36, laut: 0.9, hoehe: beben([[0, h * 1.5], [0.06, h], [0.36, h * 0.8]], 47, 0.09), huelle: [[0, 0], [0.005, 1], [0.24, 0.7], [0.36, 0]], filter: { art: 'bandpass', q: 0.9, bahn: [[0, 2600], [0.36, 1100]] } },
        { quelle: 'rauschen', ab: 0, dauer: 0.44, laut: 0.8, huelle: schlaege(knattert, 0.02, 0.44), filter: { art: 'highpass', q: 0.8, bahn: [[0, 2400], [0.44, 3600]] } },
        zisch('highpass', 3400, 2200, 0.7, 0.12, 0.7), klack(1500, 0, 0.6, 0.04),
      ];
    },
  },
};
