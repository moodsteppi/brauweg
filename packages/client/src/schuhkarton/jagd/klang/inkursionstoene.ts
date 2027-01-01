/**
 * Woraus die Inkursion klingt und wann: eine zweite Erde reißt den Raum am kleinen Planeten auf, Raketen fliegen hinüber, sie schlagen ein, und zuletzt stoßen beide zusammen.
 * Alles hier sind reine Zahlen, selbst gerechnet wie rezepte.ts, ohne jede Aufnahme. Gespielt wird es von inkursionsklang.ts.
 *
 * Alles hängt an einer Zahl `u` von 0 bis 1: 0 bis 0,15 der Riss, 0,15 bis 0,7 Raketen und Einschläge, ab 0,7 der Zusammenstoß. Wer das Bild baut, setzt es auf `INKURSIONSPLAN`.
 */
import { perk, zisch, type Bahn, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';
import { kruemel, ruckeln, schlaege } from './bausteine';

export const INKURSIONSTOENE = ['riss', 'rakete1', 'rakete2', 'rakete3', 'einschlag1', 'einschlag2', 'einschlag3', 'zusammenstoss', 'heil', 'grollen'] as const;
export type Inkursionston = (typeof INKURSIONSTOENE)[number];

/** `spanne`: über so viel von `u` läuft er rückwärts, wenn die Zeit zurückgedreht wird. Vorwärts klingt er immer in seinem eigenen Tempo, gleich wie lange der Film dauert. */
export interface Einsatz { ton: Exclude<Inkursionston, 'heil' | 'grollen'>; um: number; spanne: number; laut: number }
/** So viel `u` fliegt eine Rakete, bis sie einschlägt. */
export const RAKETENFLUG = 0.09;
/** Wann eine Rakete startet. Jede schlägt `RAKETENFLUG` später ein, erst klein, zuletzt schwer. */
export const RAKETENSTARTS = [0.16, 0.23, 0.3, 0.37, 0.44, 0.51, 0.58] as const;
export const ZUSAMMENSTOSS = 0.7;
export const INKURSIONSPLAN: readonly Einsatz[] = [
  { ton: 'riss', um: 0.002, spanne: 0.14, laut: 1 },
  ...RAKETENSTARTS.flatMap((um, i): Einsatz[] => [
    { ton: (['rakete1', 'rakete2', 'rakete3'] as const)[i % 3]!, um, spanne: 0.08, laut: 0.85 + 0.15 * (i / 6) },
    { ton: i < 2 ? 'einschlag1' : i < 5 ? 'einschlag2' : 'einschlag3', um: um + RAKETENFLUG, spanne: 0.07, laut: 0.8 + 0.2 * (i / 6) },
  ]),
  { ton: 'zusammenstoss', um: ZUSAMMENSTOSS, spanne: 0.3, laut: 1 },
];
/** Wie laut das Grollen darunter ist: Es kommt mit dem Riss, wächst mit jedem Einschlag und brodelt nach dem Zusammenstoß weiter. */
export const grollstaerke = (u: number): number => (u <= 0 ? 0 : Math.min(1, 0.45 * Math.min(1, u / 0.12) + 0.55 * Math.min(1, Math.max(0, (u - 0.15) / 0.55))));

/** `hall`: [Sekunden, dumpf bis (Hz), Anteil]. `lang`: so lang ist der fertige Klang samt Nachhall, `zurueck`: so viel davon läuft rückwärts. */
export interface Tonbau { baue(r: Zufall): Rezept; hall: readonly [number, number, number]; lang: number; zurueck: number }

const gleit = (quelle: Schicht['quelle'], hoehe: Bahn, huelle: Bahn, laut: number, ab = 0, filter?: Schicht['filter']): Schicht => ({ quelle, ab, dauer: huelle.at(-1)![0], laut, hoehe, huelle, filter });
const wehen = (art: BiquadFilterType, bahn: Bahn, q: number, huelle: Bahn, laut: number, ab = 0): Schicht => ({ quelle: 'rauschen', ab, dauer: huelle.at(-1)![0], laut, huelle, filter: { art, q, bahn } });

/** Zünden, davonziehen, hinüber. `hoch`: Kleine pfeifen heller. */
const rakete = (r: Zufall, hoch: number, dauer: number, pfeift: number): Rezept => [
  zisch('lowpass', 2600 * hoch, 400, 0.8, 0.16, 1.1), perk('triangle', 190 * hoch, 70, 0.22, 0.9),
  wehen('bandpass', [[0, 420 * hoch], [dauer * 0.35, 1900 * hoch], [dauer, 620 * hoch]], 0.9, [[0, 0], [0.07, 1], [dauer * 0.45, 0.75], [dauer, 0]], 1),
  wehen('highpass', [[0, 3200], [dauer, 5200]], 0.7, ruckeln(r, dauer * 0.8, 12, 0.45).map(([t, w]) => [t, w * (1 - t / dauer)] as const), 0.28, 0.03),
  gleit('triangle', [[0, 120 * hoch], [dauer * 0.4, 165 * hoch], [dauer, 88 * hoch]], [[0, 0], [0.05, 1], [dauer, 0]], 0.5),
  // Das Pfeifen fällt, weil sie sich entfernt.
  gleit('sine', [[0, 700 * hoch], [dauer * 0.25, 1500 * hoch], [dauer, 780 * hoch]], [[0, 0], [dauer * 0.25, 1], [dauer, 0]], pfeift),
];
/** Ein Schlag in den Boden, was davon nachrollt und was wieder herunterfällt. Je schwerer, desto tiefer und länger. */
const einschlag = (r: Zufall, tief: number, wucht: number, rollt: number, brocken: number): Rezept => [
  zisch('bandpass', 3000, 700, 0.7, 0.07, 0.9), perk('sine', tief * 3.2, tief, rollt * 0.8, wucht), perk('triangle', tief * 5.5, tief * 2.1, rollt * 0.4, 0.75 * wucht),
  zisch('lowpass', 1500, 140, 0.8, rollt, 1.2, 0, 0.004),
  wehen('lowpass', [[0, 420], [rollt, 130]], 1, ruckeln(r, rollt, Math.round(rollt * 7), 0.4).map(([t, w]) => [t, w * (1 - t / (rollt * 1.05))] as const), 0.9 * wucht, 0.05),
  { quelle: 'rauschen', ab: 0.14, dauer: rollt, laut: 0.55, huelle: schlaege(kruemel(r, rollt, brocken), 0.05, rollt), filter: { art: 'bandpass', q: 2.2, bahn: [[0, 1700], [rollt, 800]] } },
];

export const INKURSIONSBAU: Record<Inkursionston, Tonbau> = {
  // Etwas Straffes gibt nach: erst ein Knistern, dann reißt es der Länge nach auf, und dahinter ist es sehr groß.
  riss: {
    hall: [1.6, 2400, 0.75], lang: 3.2, zurueck: 3.2,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.6, laut: 0.8, huelle: schlaege([...Array(11)].map((_, i) => [0.52 * (i / 11) ** 0.7 + r() * 0.01, 0.25 + 0.07 * i] as const), 0.03, 0.6), filter: { art: 'bandpass', q: 2.5, bahn: [[0, 2200], [0.6, 3400]] } },
      wehen('bandpass', [[0, 500], [0.7, 3600], [1.5, 900]], 1.3, ruckeln(r, 1.5, 26, 0.3), 1.2, 0.3),
      wehen('highpass', [[0, 2600], [1.1, 6000]], 0.8, ruckeln(r, 1.1, 34, 0.15), 0.4, 0.4),
      gleit('sawtooth', [[0, 92], [0.6, 410], [1.5, 61]], [[0, 0], [0.55, 1], [1.5, 0]], 0.5, 0.3, { art: 'bandpass', q: 1.6, bahn: [[0, 260], [0.6, 1500], [1.5, 300]] }),
      gleit('sawtooth', [[0, 97], [0.6, 436], [1.5, 57]], [[0, 0], [0.55, 1], [1.5, 0]], 0.45, 0.32, { art: 'bandpass', q: 1.6, bahn: [[0, 260], [0.6, 1500], [1.5, 300]] }),
      perk('sine', 130, 38, 1.7, 1, 0.85), perk('triangle', 260, 92, 0.9, 0.5, 0.85),
    ],
  },
  rakete1: { hall: [0.7, 1800, 0.3], lang: 1.6, zurueck: 1.6, baue: (r) => rakete(r, 1.3, 1.1, 0.18) },
  rakete2: { hall: [0.7, 1800, 0.3], lang: 1.8, zurueck: 1.8, baue: (r) => rakete(r, 1, 1.3, 0.13) },
  rakete3: { hall: [0.8, 1600, 0.35], lang: 2.1, zurueck: 2.1, baue: (r) => rakete(r, 0.78, 1.55, 0.08) },
  einschlag1: { hall: [0.7, 1400, 0.3], lang: 1.3, zurueck: 1.3, baue: (r) => einschlag(r, 88, 0.8, 0.5, 6) },
  einschlag2: { hall: [1.1, 1200, 0.45], lang: 2, zurueck: 2, baue: (r) => einschlag(r, 62, 1, 0.95, 11) },
  einschlag3: { hall: [1.8, 1000, 0.6], lang: 3, zurueck: 3, baue: (r) => einschlag(r, 46, 1.25, 1.5, 18) },
  // Der erste Stoß, das Ineinanderschieben und ein zweiter, noch tieferer; danach nur noch Hall, der lange nicht aufhört.
  zusammenstoss: {
    hall: [7, 700, 1.1], lang: 9, zurueck: 4.2,
    baue: (r) => [
      ...einschlag(r, 40, 1.5, 2.2, 26),
      ...[0, 0.55].map((ab, i) => perk('sine', i ? 92 : 120, i ? 27 : 33, i ? 3.4 : 2.4, 1.3, ab)),
      // Ohne diese Obertöne bliebe am Handy vom Tiefsten nichts übrig.
      ...[0, 0.55].map((ab, i) => gleit('sawtooth', [[0, i ? 176 : 210], [2.2, i ? 61 : 74]], [[0, 0], [0.01, 1], [2.2, 0]], 0.9, ab, { art: 'lowpass', q: 1.2, bahn: [[0, 2400], [2.2, 320]] })),
      wehen('bandpass', [[0, 420], [0.8, 950], [2.6, 300]], 1.4, ruckeln(r, 2.6, 15, 0.35).map(([t, w]) => [t, w * (1 - t / 2.8)] as const), 1.5, 0.3),
      zisch('lowpass', 2200, 120, 0.7, 1.6, 1.3, 0.55, 0.006),
    ],
  },
  // Wieder heil: ein heller Ton mit Oktave und Quinte darüber, der aufspringt und gleich verklingt.
  heil: {
    hall: [0.8, 6000, 0.25], lang: 1.3, zurueck: 0,
    baue: () => [perk('triangle', 1046.5, 1046.5, 0.22, 0.6), perk('sine', 1568, 1568, 0.75, 1, 0.09), perk('sine', 3136, 3136, 0.5, 0.35, 0.09), perk('sine', 2093, 2093, 0.9, 0.5, 0.16), perk('sine', 4186, 4186, 0.3, 0.12, 0.16)],
  },
  // Es brodelt: ein dunkles Rauschen, das atmet, und darin steigen zähe Blasen auf. `lang` ist die Schleife; was übersteht, geht beim Bauen in ihren Anfang über.
  grollen: {
    hall: [0.9, 600, 0.3], lang: 6, zurueck: 0,
    baue: (r) => [
      wehen('lowpass', [[0, 190], [1.7, 300], [3.4, 170], [5.1, 280], [7, 200]], 1.2, [[0, 1], [1.2, 0.6], [2.3, 0.95], [3.9, 0.55], [5.2, 0.9], [6, 0.75], [7, 0]], 1.4),
      gleit('triangle', [[0, 47], [2.5, 54], [5, 44], [7, 47]], [[0, 0.8], [3, 1], [6.9, 0.8], [7, 0]], 0.5),
      gleit('sawtooth', [[0, 94.5], [2.5, 108.6], [5, 88.4], [7, 94.5]], [[0, 0.8], [3, 1], [6.9, 0.8], [7, 0]], 0.4, 0, { art: 'lowpass', q: 1, bahn: [[0, 480], [3, 700], [7, 480]] }),
      ...[...Array(22)].map((_, i) => { const h = 150 + 210 * r(), d = 0.09 + 0.12 * r(); return gleit('sine', [[0, h], [d, h * (1.6 + r() * 0.7)]], [[0, 0], [d * 0.5, 1], [d, 0]], 0.35 + 0.45 * r(), 0.1 + i * 0.3 + r() * 0.15); }),
    ],
  },
};
/** So viel (s) der Schleife steht am Ende noch einmal über und blendet in ihren Anfang: Sonst hörte man die Naht. */
export const NAHT = 0.9;
/** Was rückwärts läuft, blendet über diesen Teil ein: Sein Ende ist der Nachhall, und der darf nicht mittendrin anspringen. */
export const ANSAUGEN = 0.25;
export const weicherRand = (wert: number): number => bogenstueck(Math.min(1, Math.max(0, wert)));
const bogenstueck = (w: number): number => w * w * (3 - 2 * w);
