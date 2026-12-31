/** Was im Wildgarten zu hören ist und kein Vorfall der Runde auslöst: Kommt jemand den Enten zu nahe, schnattern sie (modelle/wildgarten/leben.ts). */
import { bogen, streue } from '../../klang/schicht';
import type { Klang } from './rezepte';

export const GARTENNAMEN = ['ente_schnattert'] as const;
export type Gartenname = (typeof GARTENNAMEN)[number];

export const GARTENKLAENGE: Record<Gartenname, Klang> = {
  ente_schnattert: {
    stufe: 'leise', wichtig: 1, pause: 1.2, reicht: 20,
    // Viermal quak, jedes kürzer und tiefer als das davor: nasal, also ein schmales Band um einen Ton, der abfällt.
    baue: (r) => Array.from({ length: 4 }, (_, i) => {
      const h = streue(r, 340, 0.05) * (1 - i * 0.05), dauer = 0.15 - i * 0.018;
      return { quelle: 'sawtooth' as const, ab: i * 0.185, dauer, laut: 1 - i * 0.17, hoehe: [[0, h], [0.025, h * 1.3], [dauer, h * 0.82]] as const, huelle: bogen(dauer, 0.01, 0.05), filter: { art: 'bandpass' as const, q: 3.2, bahn: [[0, 900], [0.03, 1550], [dauer, 1050]] as const } };
    }),
  },
};
