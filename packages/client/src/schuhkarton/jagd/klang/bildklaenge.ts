/**
 * Klänge, die kein Vorfall des Servers auslöst, sondern eine Bewegung im Bild: Griffe beim Klettern, der Aufprall nach dem Wurf, die
 * Gartentüren. Die Schritte stehen in schritte.ts, die Sabotagefilme in filmklaenge.ts. Hier stehen die gerechneten Fassungen; ist
 * die Tonspur geladen, klingen stattdessen die Aufnahmen aus echt.ts.
 */
import { streue, zisch } from '../../klang/schicht';
import { klack, plumps, ruckeln } from './bausteine';
import type { Klang } from './rezepte';

export const BILDNAMEN = ['klettern', 'klettern_holz', 'klettern_stoff', 'aufprall', 'tuer_auf', 'tuer_zu'] as const;
export type Bildname = (typeof BILDNAMEN)[number];

/** So lange (s) schwingt ein Flügel (DAUER in modelle/gartentueren.ts): Erst dann schlägt er zu. */
const TUERWEG = 0.38;

export const BILDKLAENGE: Record<Bildname, Klang> = {
  // Ein Griff ins Laub: Es raschelt, und ein Ästchen knackt. An Möbeln folgen sie bis zu siebenmal je Sekunde.
  klettern: {
    stufe: 'mittel', wichtig: 2, pause: 0.08, reicht: 26,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.22, laut: 1, huelle: ruckeln(r, 0.22, 4, 0.2), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1900], [0.22, 3000]] } },
      klack(streue(r, 700, 0.15), 0.03 + r() * 0.08, 0.6, 0.04),
    ],
  },
  // Die Hand fasst um die Kante, der Fuß stemmt sich dagegen.
  klettern_holz: {
    stufe: 'mittel', wichtig: 2, pause: 0.08, reicht: 26,
    baue: (r) => { const h = streue(r, 420, 0.1); return [klack(h, 0, 1, 0.07), klack(h * 0.8, 0.055, 0.7, 0.08), zisch('bandpass', 1300, 900, 0.9, 0.14, 0.5, 0.02)]; },
  },
  klettern_stoff: {
    stufe: 'mittel', wichtig: 2, pause: 0.08, reicht: 26,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.2, laut: 1, huelle: ruckeln(r, 0.2, 3, 0.3), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 1200], [0.2, 1700]] } }, ...plumps(streue(r, 230, 0.08), 0.09, 0.5),
    ],
  },
  // Rücklings auf den Boden, und dann rutscht es noch ein Stück.
  aufprall: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    baue: (r) => [
      ...plumps(streue(r, 220, 0.08), 0.18, 1),
      { quelle: 'rauschen', ab: 0.06, dauer: 0.4, laut: 0.55, huelle: ruckeln(r, 0.4, 5).map(([t, w]) => [t, w * (1 - t * 1.6)] as const), filter: { art: 'bandpass', q: 1, bahn: [[0, 1500], [0.4, 800]] } },
    ],
  },
  // Das Schloss springt auf, die Angel ächzt, und der Flügel stößt an.
  tuer_auf: {
    stufe: 'mittel', wichtig: 3, pause: 0.3,
    baue: (r) => { const h = streue(r, 300, 0.06); return [
      klack(h * 2, 0, 0.8, 0.05), { quelle: 'rauschen', ab: 0.06, dauer: 0.36, laut: 0.8, huelle: ruckeln(r, 0.36, 5), filter: { art: 'bandpass', q: 2, bahn: [[0, 1100], [0.36, 800]] } }, ...plumps(h, 0.16, 0.8, 0.42),
    ]; },
  },
  tuer_zu: {
    stufe: 'mittel', wichtig: 3, pause: 0.3,
    baue: (r) => { const h = streue(r, 260, 0.06); return [
      { quelle: 'rauschen', ab: 0, dauer: 0.34, laut: 0.45, huelle: ruckeln(r, 0.34, 5), filter: { art: 'bandpass', q: 2, bahn: [[0, 800], [0.34, 1000]] } }, ...plumps(h, 0.2, 1, TUERWEG), klack(h * 2.2, TUERWEG + 0.02, 0.7, 0.06),
    ]; },
  },
};
