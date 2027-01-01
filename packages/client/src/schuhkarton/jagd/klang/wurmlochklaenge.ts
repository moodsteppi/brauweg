/** Das Wurmloch am kleinen Planeten: der Sternring, der falsch sitzt, das Loch, das aufreißt, und der Lichtfaden, der es wieder zuzieht. Alles gerechnet; es hängt am Bild (modelle/planet/wurmloch.ts). */
import { beben, bogen, perk, streue, zisch, type Schicht, type Zufall } from '../../klang/schicht';
import { schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const WURMLOCHNAMEN = ['ring_summt', 'wurmloch_auf', 'faden_naeht'] as const;
export type Wurmlochklangname = (typeof WURMLOCHNAMEN)[number];

const ton = (r: Zufall, hz: number, dauer: number, laut: number, rate: number, tief: number): Schicht => ({ quelle: 'triangle', ab: 0, dauer, laut, hoehe: beben([[0, streue(r, hz, 0.01)], [dauer, hz * 0.96]], rate, tief), huelle: bogen(dauer, 0.03, 0.25) });
export const WURMLOCHKLAENGE: Record<Wurmlochklangname, Klang> = {
  // Zwei Töne dicht nebeneinander reiben sich, und die Scheibe klirrt mit.
  ring_summt: {
    stufe: 'mittel', wichtig: 4, pause: 0.3,
    baue: (r) => [
      ton(r, 392, 0.6, 0.9, 31, 0.03), ton(r, 415, 0.6, 0.8, 27, 0.03),
      { quelle: 'sawtooth', ab: 0, dauer: 0.5, laut: 0.35, hoehe: [[0, 196], [0.5, 185]], huelle: bogen(0.5, 0.02, 0.2), filter: { art: 'bandpass', q: 2, bahn: [[0, 1500], [0.5, 900]] } },
    ],
  },
  // Es schluckt erst Luft und öffnet sich dann mit einem tiefen Ton, über dem Sterne klingeln.
  wurmloch_auf: {
    stufe: 'laut', wichtig: 5, pause: 1.5,
    baue: (r) => {
      const wann = [0.3, 0.42, 0.57, 0.74, 0.95] as const;
      return [
        { quelle: 'rauschen', ab: 0, dauer: 1.5, laut: 0.9, huelle: [[0, 0], [0.28, 0.9], [0.4, 0.55], [1.5, 0]], filter: { art: 'bandpass', q: 1.1, bahn: [[0, 2400], [0.3, 800], [1.5, 420]] } },
        { quelle: 'triangle', ab: 0.24, dauer: 1.4, laut: 1, hoehe: beben([[0, 330], [0.25, 220], [1.4, 196]], 6, 0.03), huelle: bogen(1.4, 0.04, 0.9) },
        { quelle: 'sine', ab: 0.24, dauer: 1.2, laut: 0.55, hoehe: wann.flatMap((t, i) => { const f = streue(r, [1568, 1319, 1175, 988, 784][i]!, 0.01); return [[t - 0.24, f], [t - 0.16, f]] as const; }), huelle: schlaege(wann.map((t) => [t - 0.24, 0.9] as const), 0.16, 1.2) },
      ];
    },
  },
  // Fünfmal zieht der Faden durch, dann schnurrt alles zusammen.
  faden_naeht: {
    stufe: 'mittel', wichtig: 4, pause: 1,
    baue: (r) => {
      const wann = [0, 0.13, 0.26, 0.39, 0.52], dauer = 0.72;
      return [
        { quelle: 'rauschen', ab: 0, dauer, laut: 0.9, huelle: schlaege(wann.map((t) => [t, 0.9] as const), 0.09, dauer), filter: { art: 'bandpass', q: 2.2, bahn: wann.flatMap((t) => [[t, 3100], [t + 0.09, 1700]] as const) } },
        { quelle: 'triangle', ab: 0, dauer, laut: 0.7, hoehe: wann.flatMap((t, i) => { const f = streue(r, 880 - i * 70, 0.02); return [[t, f], [t + 0.09, f * 0.8]] as const; }), huelle: schlaege(wann.map((t) => [t, 0.8] as const), 0.1, dauer) },
        perk('triangle', 620, 190, 0.3, 0.9, 0.66), zisch('bandpass', 1600, 500, 0.9, 0.25, 0.6, 0.66),
      ];
    },
  },
};
