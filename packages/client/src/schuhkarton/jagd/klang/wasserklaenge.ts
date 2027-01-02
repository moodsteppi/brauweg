/**
 * Im großen Aquarium: das Hinein und Hinaus durch die Wasserhaut, das leise Blubbern der eigenen Luftblase, der Griff an die Flosse, die Qualle und die Druckwelle, wenn die Faust die
 * Scheibe trifft. Alles ist gerechnet, aus denselben Bausteinen wie der Rest, keine Aufnahme.
 *
 * Wer darin schwimmt, hört das Haus nur noch dumpf (`unterWasser` in klang.ts). Was hier steht, ist schon so gebaut, wie es unter Wasser klingt, und geht daran vorbei (`klar`).
 */
import { beben, bogen, perk, schlag, streue, type Schicht, type Zufall } from '../../klang/schicht';
import { klack, plumps, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const WASSERNAMEN = ['wasser_hinein', 'wasser_hinaus', 'wasser_blubbert', 'fisch_gepackt', 'fisch_los', 'qualle_schlaegt', 'druckwelle'] as const;
export type Wassername = (typeof WASSERNAMEN)[number];

/** Eine Luftblase: Ihr Ton rutscht nach oben, je kleiner, desto heller. */
const blase = (hz: number, ab: number, laut: number, dauer = 0.08): Schicht => perk('sine', hz, hz * 1.85, dauer, laut, ab);
const blasen = (r: Zufall, von: number, bis: number, n: number, hz: number, laut: number): Schicht[] =>
  Array.from({ length: n }, (_, i) => blase(streue(r, hz, 0.45), von + ((i + r() * 0.8) / n) * (bis - von), laut * (0.55 + r() * 0.45), 0.06 + r() * 0.06));
/** So lange reicht ein Blubbern; danach reiht sich das nächste an (`dauerklaenge` in anschluss.ts). */
const BLUBBERT = 2.2;

export const WASSERKLAENGE: Record<Wassername, Klang> = {
  // Die Haut schmatzt, alles kippt ins Dumpfe, und die Blase ploppt auf.
  wasser_hinein: {
    stufe: 'mittel', wichtig: 4, pause: 0.25, klar: true,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.5, laut: 0.9, huelle: [[0, 0], [0.02, 1], [0.16, 0.6], [0.5, 0]], filter: { art: 'lowpass', q: 1.2, bahn: [[0, 4200], [0.14, 900], [0.5, 320]] } },
      ...plumps(streue(r, 104, 0.06), 0.24, 0.8, 0.02), blase(streue(r, 300, 0.06), 0.2, 1, 0.14), ...blasen(r, 0.26, 0.78, 6, 560, 0.5),
    ],
  },
  // Andersherum: Erst platzt die Blase, dann wird es hell, und es tropft nach.
  wasser_hinaus: {
    stufe: 'mittel', wichtig: 4, pause: 0.25, klar: true,
    baue: (r) => [
      klack(streue(r, 900, 0.05), 0, 0.7, 0.05), { quelle: 'rauschen', ab: 0.01, dauer: 0.46, laut: 0.9, huelle: [[0, 0], [0.05, 1], [0.2, 0.5], [0.46, 0]], filter: { art: 'bandpass', q: 0.7, bahn: [[0, 500], [0.12, 2400], [0.46, 3400]] } },
      ...[0.34, 0.52, 0.79].map((ab) => perk('sine', streue(r, 1250, 0.2), 700, 0.06, 0.45, ab)),
    ],
  },
  // Man selbst: zwei, drei Blasen, die aufsteigen, und darunter das Rauschen in den Ohren.
  wasser_blubbert: {
    stufe: 'leise', wichtig: 1, pause: BLUBBERT - 0.3, klar: true,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: BLUBBERT, laut: 0.5, huelle: bogen(BLUBBERT, 0.35, 0.35), filter: { art: 'lowpass', q: 0.7, bahn: [[0, 260], [BLUBBERT / 2, streue(r, 420, 0.15)], [BLUBBERT, 260]] } },
      ...blasen(r, 0.3 + r() * 0.5, 1.5 + r() * 0.4, 4, 430, 0.9),
    ],
  },
  // Die Flosse quietscht wie nasses Gummi, dann zieht es an.
  fisch_gepackt: {
    stufe: 'mittel', wichtig: 4, pause: 0.15, klar: true,
    baue: (r) => { const h = streue(r, 250, 0.06); return [
      { quelle: 'triangle', ab: 0, dauer: 0.24, laut: 0.9, hoehe: beben([[0, h], [0.1, h * 1.9], [0.24, h * 1.5]], 26, 0.04), huelle: bogen(0.24, 0.015, 0.1) },
      { quelle: 'rauschen', ab: 0.12, dauer: 0.5, laut: 0.7, huelle: bogen(0.5, 0.18, 0.28), filter: { art: 'bandpass', q: 1, bahn: [[0, 300], [0.2, 900], [0.5, 420]] } }, ...blasen(r, 0.2, 0.55, 4, 480, 0.5),
    ]; },
  },
  fisch_los: {
    stufe: 'leise', wichtig: 3, pause: 0.15, klar: true,
    baue: (r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.34, laut: 0.8, huelle: bogen(0.34, 0.04, 0.26), filter: { art: 'bandpass', q: 1, bahn: [[0, 860], [0.34, 300]] } }, blase(streue(r, 230, 0.08), 0.02, 0.8, 0.13), ...blasen(r, 0.1, 0.34, 3, 520, 0.5)],
  },
  // Ein Schlag, der knattert, aber rund: Wasser lässt das Helle nicht durch. Zuletzt entweicht allen die Luft.
  qualle_schlaegt: {
    stufe: 'laut', wichtig: 5, pause: 0.3, klar: true,
    baue: (r) => {
      const h = streue(r, 96, 0.05), knattert: [number, number][] = [];
      for (let t = 0.02; t < 0.62; t += 0.024 + 0.035 * r()) knattert.push([t, 0.55 + 0.45 * r()]);
      return [
        perk('triangle', 520, 110, 0.2, 1), { quelle: 'sawtooth', ab: 0, dauer: 0.66, laut: 0.9, hoehe: beben([[0, h * 1.6], [0.08, h], [0.66, h * 0.82]], 41, 0.11), huelle: [[0, 0], [0.006, 1], [0.46, 0.7], [0.66, 0]], filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1900], [0.3, 1100], [0.66, 700]] } },
        { quelle: 'rauschen', ab: 0, dauer: 0.68, laut: 0.7, huelle: schlaege(knattert, 0.024, 0.68), filter: { art: 'bandpass', q: 1.1, bahn: [[0, 2300], [0.68, 1500]] } }, ...blasen(r, 0.5, 0.95, 5, 380, 0.5),
      ];
    },
  },
  // Die Faust auf der Scheibe: dumpf wie ein Gong unter der Bettdecke, und dann rollt es vorbei.
  druckwelle: {
    stufe: 'laut', wichtig: 5, pause: 0.3, klar: true,
    baue: (r) => { const h = streue(r, 74, 0.04); return [
      ...plumps(h * 1.3, 0.3, 1), { quelle: 'triangle', ab: 0, dauer: 0.42, laut: 1, hoehe: [[0, h * 4.6], [0.42, h * 3.9]], huelle: schlag(0.42) },
      { quelle: 'rauschen', ab: 0.05, dauer: 0.85, laut: 0.9, huelle: [[0, 0], [0.16, 1], [0.85, 0]], filter: { art: 'lowpass', q: 1.4, bahn: [[0, 500], [0.2, 1700], [0.85, 420]] } }, ...blasen(r, 0.42, 0.9, 4, 420, 0.5),
    ]; },
  },
};
