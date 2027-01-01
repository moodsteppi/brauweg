/**
 * Woraus die Inkursion klingt: zwei Erden beschießen sich und stoßen zusammen. Alles ist selbst gerechnet, keine Aufnahme, keine Datei; die Musik darunter ist eine eigene, ohne Melodie.
 *
 * WANN etwas klingt, steht nicht hier: Das sagen dieselben Listen, nach denen auch das Bild läuft, `TAKTE` (modelle/planet/inkursion.ts) und `TONLISTE` (modelle/planet/bodenblick-takt.ts).
 * Hier steht nur, welcher Ton zu welchem Eintrag gehört. Gespielt wird in inkursionsklang.ts.
 */
import { beben, midiHz, perk, zisch, type Bahn, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';
import { TONLISTE, type Ton } from '../modelle/planet/bodenblick-takt';
import { TAKTE, type Takt } from '../modelle/planet/inkursion';
import { klack, kruemel, ruckeln, schlaege } from './bausteine';

/** `lang`: samt Nachhall (s). `zurueck`: So viel vom Anfang läuft rückwärts. `hall`: Anteil des großen Raums, der fest hineingerechnet ist; alles andere bekommt ihn beim Spielen. `treibt`: wie stark übersteuert, für das Blech. `spitze`: so laut ist er im Ganzen (dBFS). */
export interface Tonbau { baue(r: Zufall): Rezept; lang: number; zurueck: number; spitze: number; hall?: number; treibt?: number; schleife?: true }

// ---------------------------------------------------------------- Bausteine

const gleit = (quelle: Schicht['quelle'], hoehe: Bahn, huelle: Bahn, laut: number, ab = 0, filter?: Schicht['filter']): Schicht => ({ quelle, ab, dauer: huelle.at(-1)![0], laut, hoehe, huelle, filter });
const wehen = (art: BiquadFilterType, bahn: Bahn, q: number, huelle: Bahn, laut: number, ab = 0): Schicht => ({ quelle: 'rauschen', ab, dauer: huelle.at(-1)![0], laut, huelle, filter: { art, q, bahn } });
const leiser = (b: Bahn): Bahn => { const ende = b.at(-1)![0]; return b.map(([t, w]) => [t, w * (1 - t / (ende * 1.04))] as const); };
/** Eine große, tiefe Trommel. Das Dreifache darüber hört auch ein Handy. */
const trommel = (hz: number, laut: number, ab = 0, dauer = 0.9): Schicht[] => [perk('sine', hz * 2.3, hz, dauer, laut, ab), perk('triangle', hz * 5, hz * 2.9, dauer * 0.45, laut * 0.55, ab), zisch('lowpass', 1400, 220, 0.8, 0.14, laut * 0.9, ab, 0.002)];
/** Trockenes Knacken: viele einzelne, unregelmäßig, erst dicht, dann seltener. */
const knackser = (r: Zufall, ab: number, dauer: number, n: number, hz: number, laut: number): Schicht => ({ quelle: 'rauschen', ab, dauer, laut, huelle: schlaege(kruemel(r, dauer, n), 0.028, dauer), filter: { art: 'bandpass', q: 3, bahn: [[0, hz], [dauer, hz * 0.6]] } });
/** Verstimmte Sägezähne mit einem Filter, der aufgeht: tiefes Blech. */
const blechstoss = (toene: readonly number[], dauer: number, auf: number, laut: number, ab = 0): Schicht[] => toene.flatMap((m) => [-0.07, 0.07].map((schief) => gleit('sawtooth', beben([[0, midiHz(m + schief)], [dauer, midiHz(m + schief - 0.15)]], 4.6, 0.003), [[0, 0], [0.07, 1], [dauer * 0.35, 0.7], [dauer, 0]], laut, ab, { art: 'lowpass', q: 1.3, bahn: [[0, 130], [0.35, auf], [dauer * 0.5, auf * 0.45], [dauer, 110]] })));
/** Dunkle Stimmen ohne Worte: Sägezähne durch zwei enge Filter dort, wo ein „u“ klingt. */
const chor = (toene: readonly number[], an: number, dauer: number, laut: number, ab = 0): Schicht[] => toene.flatMap((m, i) => ([[330, 1], [760, 0.5]] as const).map(([formant, wie]) => gleit('sawtooth', beben([[0, midiHz(m - 0.25)], [an, midiHz(m + 0.04 * (i % 3 - 1))], [dauer, midiHz(m)]], 4.9 + i * 0.37, 0.006), [[0, 0], [an, 1], [dauer, 0]], laut * wie, ab, { art: 'bandpass', q: 2.4, bahn: [[0, formant * 0.8], [an, formant * 1.15], [dauer, formant * 0.85]] })));

/** Zündung: trockener Knall und der Druck dahinter. */
const start = (r: Zufall, i: number): Rezept => { const h = [1, 0.84, 1.14, 0.92][i]!; return [zisch('bandpass', 3400 * h, 1500, 0.8, 0.05, 1.2), perk('triangle', 240 * h, 62 * h, 0.2, 1), perk('sine', 130 * h, 44 * h, 0.34, 0.9), zisch('lowpass', 1500 * h, 260, 0.7, 0.42, 0.9, 0.012, 0.02), knackser(r, 0.04, 0.3, 6 + i, 2300 * h, 0.5)]; };
/** Der Flug, von einer Erde zur anderen. Er steigt in der Höhe, solange er näher kommt, und fällt, sobald er vorbei ist. */
const flug = (r: Zufall, i: number): Rezept => {
  const h = [1, 1.22, 0.82, 1.08][i]!, mitte = [0.5, 0.42, 0.56, 0.47][i]!;
  return [
    wehen('bandpass', [[0, 560 * h], [mitte, 2500 * h], [1, 640 * h]], 1.1, [[0, 0], [0.08, 0.55], [mitte, 1], [1, 0]], 1.3), wehen('highpass', [[0, 3000], [1, 4200]], 0.7, leiser(ruckeln(r, 1, 17, 0.35)), 0.25),
    gleit('sawtooth', [[0, 118 * h], [mitte, 176 * h], [1, 92 * h]], [[0, 0], [0.06, 0.8], [mitte, 1], [1, 0]], 0.4, 0, { art: 'lowpass', q: 1, bahn: [[0, 500], [mitte, 1100], [1, 380]] }), gleit('sine', [[0, 820 * h], [mitte, 1350 * h], [1, 690 * h]], [[0, 0], [mitte, 1], [1, 0]], 0.14),
  ];
};
/** Einschlag: erst ein heller Riss, dann der Bass, dann Geröll. `i` 0 bis 5: immer schwerer, und darunter fällt jedes Mal die große Trommel. */
const einschlag = (r: Zufall, i: number): Rezept => {
  const tief = [66, 60, 54, 49, 44, 39][i]!, rollt = 0.7 + 0.2 * i, wucht = 0.8 + 0.12 * i;
  return [
    zisch('highpass', 3600, 2200, 0.8, 0.045, 0.8), zisch('bandpass', 2600 - 190 * i, 900, 0.8, 0.09, 1), perk('sine', tief * 2.6, tief, rollt, wucht, 0.018), ...trommel(tief * 1.25, 0.65 * wucht, 0.018, 0.5 + 0.1 * i),
    zisch('lowpass', 1300, 130, 0.8, rollt * 0.8, 1.1, 0.015, 0.006), wehen('lowpass', [[0, 480], [rollt, 150]], 1, leiser(ruckeln(r, rollt, 6 + 2 * i, 0.35)), 0.8 * wucht, 0.09), knackser(r, 0.16, rollt, 7 + 3 * i, 1500 - 110 * i, 0.6),
  ];
};
/** Donner knackt erst und rollt dann fort. */
const donner = (r: Zufall, i: number): Rezept => { const d = 2.5 + 0.35 * i; return [
  { quelle: 'rauschen', ab: 0, dauer: 0.36, laut: 1, huelle: schlaege([...Array(7)].map((_, j) => [0.045 * j + r() * 0.018, 1 - 0.1 * j] as const), 0.035, 0.36), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 2900 - 500 * i], [0.36, 800]] } },
  wehen('lowpass', [[0, 620], [0.6, 260], [d, 90]], 0.9, leiser(ruckeln(r, d, 9 + 2 * i, 0.3)), 1.5, 0.12), perk('sine', 88, 34, 1.4, 0.8, 0.14), perk('triangle', 176, 96, 0.8, 0.35, 0.14),
]; };
/** Die Druckwelle eines fernen Einschlags: tief, und zwischen den Häusern kommt sie noch ein paarmal zurück. */
const druck = (r: Zufall, i: number): Rezept => { const t = [54, 47, 42, 36][i]!, d = 1.6 + 0.3 * i; return [
  ...[0, 0.17, 0.31, 0.5].flatMap((ab, j) => [perk('sine', t * 2.2, t, d * (1 - 0.17 * j), 1.1 * 0.5 ** j, ab), zisch('lowpass', 900 - 170 * j, 130, 0.8, 0.6, 0.9 * 0.55 ** j, ab, 0.008)]),
  perk('triangle', t * 4.6, t * 2.9, 0.6, 0.55), wehen('lowpass', [[0, 360], [d, 110]], 1, leiser(ruckeln(r, d, 8 + i, 0.3)), 0.9, 0.2), ...(i > 1 ? [knackser(r, 0.3, 1.1, 12, 1200, 0.35)] : []),
]; };

// ---------------------------------------------------------------- Die Töne

const je = <K extends string>(name: K, n: number, bau: (i: number) => Tonbau): Record<string, Tonbau> => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name}${i}`, bau(i)]));
const D1 = 26, A1 = 33, D2 = 38, F2 = 41, A2 = 45, D3 = 50;

export const INKURSIONSBAU: Readonly<Record<string, Tonbau>> = {
  // Die Kruste des Raums bricht: Knacken über dem Bass, es reißt der Länge nach auf, und dahinter schwillt etwas an, das wie Stimmen klingt.
  riss: {
    lang: 5.4, zurueck: 1.9, spitze: -11, hall: 0.9,
    baue: (r) => [
      knackser(r, 0, 1.5, 34, 2600, 1.3), wehen('bandpass', [[0, 420], [0.7, 3200], [1.7, 700]], 1.3, ruckeln(r, 1.7, 24, 0.3), 1, 0.1), perk('sine', 84, 36, 2.6, 1.2), perk('triangle', 250, 118, 1.1, 0.5),
      gleit('sawtooth', [[0, 52], [2.4, 37]], [[0, 0], [1.1, 1], [4, 0]], 0.5, 0, { art: 'lowpass', q: 1, bahn: [[0, 160], [1.4, 520], [4, 140]] }), ...chor([D2, A2, D3, F2 + 12], 2.1, 4.6, 0.5, 0.2),
    ],
  },
  // Die zweite Erde schiebt sich heraus: ein einziger mächtiger Stoß aus tiefem Blech um 55 Hz.
  zweiteErde: { lang: 5.6, zurueck: 1.9, spitze: -10, hall: 0.8, treibt: 2.6, baue: () => [...blechstoss([A1, A1 + 7, A2], 3.2, 1700, 0.5), perk('sine', 110, 54, 2.6, 1), ...trommel(50, 0.9, 0, 1.4)] },
  ...je('start', 4, (i) => ({ lang: 0.55, zurueck: 0.3, spitze: -12, baue: (r) => start(r, i) })),
  ...je('flug', 4, (i) => ({ lang: 1, zurueck: 1, spitze: -19, baue: (r) => flug(r, i) })),
  ...je('einschlag', 6, (i) => ({ lang: 1.1 + 0.24 * i, zurueck: 0.7, spitze: -12 + 0.6 * i, baue: (r) => einschlag(r, i) })),
  // Gewitter in den Wolken, leise gegen alles andere.
  ...je('blitz', 3, (i) => ({ lang: 1.2, zurueck: 0.4, spitze: -25, baue: (r) => [knackser(r, 0, 0.3, 7, 2400 - 300 * i, 1), wehen('lowpass', [[0, 520], [1.1, 160]], 1, leiser(ruckeln(r, 1.1, 6 + i, 0.3)), 1, 0.06)] })),
  // Ein Becken von hinten: Alles wird in den Stoß hineingesogen.
  sog: { lang: 0.4, zurueck: 0, spitze: -18, baue: () => [wehen('highpass', [[0, 1800], [0.39, 5200]], 0.8, [[0, 0], [0.2, 0.16], [0.33, 0.5], [0.388, 1], [0.4, 0]], 1), wehen('bandpass', [[0, 240], [0.39, 1300]], 1.2, [[0, 0], [0.3, 0.45], [0.388, 1], [0.4, 0]], 0.7)] },
  // Der Erstkontakt: der größte Schlag im ganzen Spiel. Der Bass fällt von 90 auf 28 Hz, darüber Trommel, Blech und die Kruste, die wie Holz knirscht.
  beruehrung: {
    lang: 7, zurueck: 1.9, spitze: -2.4, hall: 1.2, treibt: 2.4,
    baue: (r) => [
      // Der Schlag selbst: trocken und hart, ganz vorn. Ihn trägt auch ein Handy, das vom Bass darunter nichts wiedergibt.
      zisch('bandpass', 1700, 480, 0.6, 0.3, 4.6, 0, 0.001), perk('triangle', 640, 185, 0.34, 3), perk('square', 330, 150, 0.45, 1.8, 0, { art: 'lowpass', q: 0.8, bahn: [[0, 2200], [0.45, 500]] }),
      gleit('sine', [[0, 90], [0.5, 46], [2.8, 28]], [[0, 0], [0.006, 1], [0.9, 0.7], [3.4, 0]], 1), ...trommel(38, 0.9, 0, 1.6), ...trommel(74, 0.9, 0.02, 0.9),
      // Blech eine und zwei Oktaven über dem Bass: Daraus denkt sich das Ohr den Grundton dazu.
      ...blechstoss([D2, D3], 3, 2600, 0.6, 0.01), ...blechstoss([D3 + 12], 2.4, 3000, 0.3, 0.01),
      // Gestein, das reißt: erst in großen Stücken, dann knirscht es nach.
      wehen('bandpass', [[0, 780], [0.9, 560], [2.6, 360]], 2.2, leiser(ruckeln(r, 2.6, 27, 0.1)), 2, 0.05), knackser(r, 0.08, 2.4, 30, 900, 1.9), zisch('lowpass', 1500, 110, 0.8, 2.2, 0.9, 0, 0.005),
    ],
  },
  ...je('brocken', 4, (i) => ({ lang: 1.1, zurueck: 0.5, spitze: -13, baue: (r) => { const h = [1, 0.8, 1.2, 0.9][i]!; return [klack(420 * h, 0, 1, 0.1), zisch('bandpass', 1900 * h, 600, 1.4, 0.16, 1), perk('sine', 120 * h, 52 * h, 0.5, 1), wehen('bandpass', [[0, 620 * h], [0.8, 260 * h]], 1.1, [[0, 0], [0.22, 1], [0.95, 0]], 0.9, 0.08), knackser(r, 0.05, 0.8, 9, 1700 * h, 0.7)]; } })),
  // Der weiße Kern: ein einziger Schlag, und dann wird es lange nicht still. Trümmer rieseln, und ganz oben bleibt ein einsamer Ton.
  kern: {
    lang: 8.5, zurueck: 1.5, spitze: -2.4, hall: 1, treibt: 1.5,
    baue: (r) => [
      gleit('sine', [[0, 78], [0.6, 40], [3.6, 24]], [[0, 0], [0.005, 1], [1.2, 0.7], [4.4, 0]], 2), perk('triangle', 188, 96, 1.8, 0.8), ...trommel(34, 1.4, 0, 2), zisch('lowpass', 5200, 90, 0.7, 3.6, 1.7, 0, 0.004), ...blechstoss([D1, D2], 3.6, 900, 0.35),
      { quelle: 'rauschen', ab: 0.9, dauer: 6.4, laut: 0.3, huelle: schlaege(kruemel(r, 6.4, 120), 0.035, 6.4), filter: { art: 'bandpass', q: 2.6, bahn: [[0, 3100], [6.4, 4600]] } },
      gleit('sine', beben([[0, midiHz(86)], [6.6, midiHz(86)]], 4.2, 0.003), [[0, 0], [2, 1], [4.2, 0.8], [6.6, 0]], 0.13, 1.1), gleit('sine', [[0, midiHz(93)], [6, midiHz(93)]], [[0, 0], [2.6, 1], [6, 0]], 0.035, 1.5),
    ],
  },
  // Die Welt ist wieder heil: Das Uhrwerk rastet ein, und was so lange in Moll lag, klingt rein und warm in Dur auf.
  heil: { lang: 5, zurueck: 0, spitze: -7.5, hall: 0.35, baue: () => [klack(1900, 0, 0.9, 0.04), klack(760, 0.035, 1, 0.07), zisch('bandpass', 3200, 2400, 1.2, 0.03, 0.7, 0.03), ...[D2, A2, D3, D3 + 4, D3 + 7, D3 + 12, D3 + 16].map((m, i) => gleit(i < 3 ? 'triangle' : 'sine', beben([[0, midiHz(m)], [3.8, midiHz(m)]], 3.8, 0.0016), [[0, 0], [0.09 + 0.05 * i, 1], [1.6, 0.6], [3.8, 0]], [0.55, 0.5, 0.45, 0.4, 0.32, 0.2, 0.1][i]!, 0.06 + 0.025 * i))] },
  tick0: { lang: 0.07, zurueck: 0, spitze: -11, baue: () => [klack(2500, 0, 1, 0.03), zisch('bandpass', 4200, 3600, 2, 0.014, 0.9), klack(820, 0, 0.5, 0.05)] },
  tick1: { lang: 0.07, zurueck: 0, spitze: -12, baue: () => [klack(1950, 0, 1, 0.034), zisch('bandpass', 3300, 2900, 2, 0.014, 0.9), klack(640, 0, 0.5, 0.05)] },
  // Dauernd: das Band, das glüht und pulst, das Mahlen an der Naht, und unten der Regen auf die Stadt. Was über `lang` hinausgeht, blendet in den Anfang.
  glut: {
    lang: 6, zurueck: 0, spitze: -22, schleife: true,
    baue: (r) => [
      wehen('lowpass', [[0, 170], [1, 330], [2, 170], [3, 350], [4, 170], [5, 330], [7, 170]], 1.2, [[0, 0.5], [1, 1], [2, 0.5], [3, 1], [4, 0.5], [5, 1], [6, 0.5], [7, 0]], 1.3), gleit('triangle', [[0, 37], [7, 37]], [[0, 1], [6.9, 0.9], [7, 0]], 0.6),
      gleit('sawtooth', [[0, 73.6], [7, 73.6]], [[0, 0.5], [1, 1], [2, 0.5], [3, 1], [4, 0.5], [5, 1], [6, 0.5], [7, 0]], 0.42, 0, { art: 'lowpass', q: 1, bahn: [[0, 300], [1, 560], [2, 300], [3, 560], [4, 300], [5, 560], [7, 300]] }),
      { quelle: 'rauschen', ab: 0, dauer: 7, laut: 0.35, huelle: schlaege([...Array(30)].map((_, i) => [0.05 + i * 0.23 + r() * 0.12, 0.3 + 0.7 * r()] as const), 0.03, 7), filter: { art: 'bandpass', q: 3, bahn: [[0, 1900], [7, 1500]] } },
    ],
  },
  mahlen: {
    lang: 4, zurueck: 0, spitze: -18, schleife: true,
    baue: (r) => { const zacken = ruckeln(r, 5, 62, 0.15), lang = ruckeln(r, 5, 17, 0.35); return [wehen('bandpass', [[0, 520], [2.5, 330], [5, 520]], 2.4, zacken, 1.3), wehen('lowpass', [[0, 260], [2.5, 420], [5, 260]], 1, lang, 1.5), gleit('sawtooth', [[0, 41], [2.5, 35], [5, 41]], lang, 0.9, 0, { art: 'lowpass', q: 1.2, bahn: [[0, 420], [2.5, 650], [5, 420]] }), knackser(() => r(), 0, 5, 44, 1500, 0.7)]; },
  },
  regen: {
    lang: 5, zurueck: 0, spitze: -27, schleife: true,
    baue: (r) => [
      wehen('highpass', [[0, 2600], [6, 2600]], 0.6, [[0, 0.8], [3, 1], [5.9, 0.8], [6, 0]], 0.5), wehen('bandpass', [[0, 300], [1.7, 520], [3.6, 280], [6, 380]], 1.6, [[0, 0.5], [1.8, 1], [3.7, 0.45], [5.9, 0.6], [6, 0]], 1.5),
      { quelle: 'rauschen', ab: 0, dauer: 6, laut: 0.8, huelle: schlaege([...Array(70)].map((_, i) => [0.02 + i * 0.084 + r() * 0.04, 0.2 + 0.8 * r()] as const), 0.012, 6), filter: { art: 'bandpass', q: 2, bahn: [[0, 3600], [6, 4200]] } },
    ],
  },
  // Vom Boden aus gesehen: Raketen ziehen hoch und verhallen, fern schlägt es hell auf, und die Druckwelle kommt erst danach.
  ...je('zisch', 3, (i) => ({ lang: 2, zurueck: 1.4, spitze: -18, baue: (r) => { const h = [1, 1.18, 0.86][i]!; return [zisch('lowpass', 1500, 300, 0.8, 0.3, 0.8), wehen('bandpass', [[0, 420 * h], [0.9, 2300 * h], [1.9, 3100 * h]], 1, [[0, 0], [0.12, 1], [0.8, 0.6], [1.9, 0]], 1.2), gleit('sine', [[0, 480 * h], [1.3, 1450 * h], [1.9, 1700 * h]], [[0, 0], [0.5, 1], [1.9, 0]], 0.13), gleit('sawtooth', [[0, 88], [1.4, 150]], [[0, 0], [0.1, 1], [1.4, 0]], 0.4, 0, { art: 'lowpass', q: 1, bahn: [[0, 600], [1.4, 240]] }), wehen('highpass', [[0, 3200], [1.3, 5200]], 0.7, leiser(ruckeln(r, 1.3, 20, 0.3)), 0.22)]; } })),
  ...je('fern', 3, (i) => ({ lang: 0.6, zurueck: 0.4, spitze: -24, baue: (r) => [zisch('bandpass', 2300 - 350 * i, 900, 0.9, 0.16, 1, 0, 0.006), knackser(r, 0.02, 0.45, 7, 1900, 0.6), perk('triangle', 210, 130, 0.25, 0.4)] })),
  ...je('donner', 3, (i) => ({ lang: 3.4, zurueck: 1.5, spitze: -9, baue: (r) => donner(r, i) })),
  ...je('druck', 4, (i) => ({ lang: 2.2 + 0.3 * i, zurueck: 1, spitze: -8 + 0.6 * i, baue: (r) => druck(r, i) })),
};
export const INKURSIONSTOENE: readonly string[] = Object.keys(INKURSIONSBAU);
/** So viel (s) der Schleifen steht am Ende noch einmal über und blendet in ihren Anfang: Sonst hörte man die Naht. */
export const NAHT = 1;
/** Was rückwärts läuft, blendet über diesen Teil ein: Sein Ende ist der Nachhall, und der darf nicht mittendrin anspringen. */
export const ANSAUGEN = 0.3;

// ---------------------------------------------------------------- Wer klingt wann

/**
 * Ein Ton an seiner Stelle in der Liste. `spanne`: Rückwärts läuft er über so viel davon und hört genau dort auf, wo er sonst anfängt. `folgt`: Er läuft auch vorwärts genau so lange wie seine Spanne
 * (der Flug, der am Ziel sein muss, wenn es einschlägt). `nach`: dorthin wandert er dabei. `nur`: nur in dieser Richtung. `takt`: zu welchem Eintrag er gehört.
 */
export interface Einsatz { ton: string; um: number; spanne: number; laut: number; seite: number; nach?: number; folgt?: true; nur?: 1 | -1; gross?: true; takt: number }
/** Sechs Einschläge, vom leichten zum schweren: Je stärker, desto weiter hinten, und nie zweimal derselbe hintereinander. */
export const einschlagFuer = (nr: number, staerke: number): number => Math.min(3, Math.max(0, Math.floor((staerke - 0.45) / 0.55 * 3.999))) + (nr % 3);

function einsatz(t: Takt, takt: number): Einsatz[] {
  const { u, seite, staerke } = t, nr = t.nr ?? takt, grund = { um: u, seite, takt };
  switch (t.art) {
    case 'riss': return [{ ...grund, ton: 'riss', spanne: 0.14, laut: 1 }];
    case 'zweiteErde': return [{ ...grund, ton: 'zweiteErde', spanne: 0.14, laut: 1 }];
    case 'start': { const an = TAKTE.find((e) => e.art === 'einschlag' && e.nr === t.nr)!; return [{ ...grund, ton: `start${nr % 4}`, spanne: 0.025, laut: 0.6 + 0.4 * staerke }, { ...grund, ton: `flug${(nr * 3 + 1) % 4}`, spanne: an.u - u, laut: 0.6 + 0.4 * staerke, nach: an.seite, folgt: true }]; }
    case 'einschlag': return [{ ...grund, ton: `einschlag${einschlagFuer(nr, staerke)}`, spanne: 0.05, laut: 0.35 + 0.65 * staerke }];
    case 'blitz': return [{ ...grund, ton: `blitz${takt % 3}`, spanne: 0.03, laut: 0.5 + staerke }];
    case 'beruehrung': return [{ ...grund, ton: 'beruehrung', spanne: 0.14, laut: 1, gross: true }];
    case 'brocken': return [{ ...grund, ton: `brocken${takt % 4}`, spanne: 0.035, laut: 0.4 + 0.6 * staerke }];
    case 'kern': return [{ ...grund, ton: 'kern', spanne: 0.1, laut: 1, gross: true }];
    case 'heil': return [{ ...grund, ton: 'heil', spanne: 0, laut: 1, gross: true, nur: -1 }];
  }
}
export const EINSAETZE: readonly Einsatz[] = TAKTE.flatMap(einsatz);

const unten = ({ t, art, seite, abstand, staerke }: Ton, takt: number): Einsatz => {
  const nah = 1 - abstand, n = TONLISTE.slice(0, takt).filter((e) => e.art === art).length, grund = { um: t, seite, takt };
  switch (art) {
    case 'start': return { ...grund, ton: `zisch${n % 3}`, spanne: 0.25, laut: 0.5 + 0.5 * nah };
    case 'einschlag': return { ...grund, ton: `fern${n % 3}`, spanne: 0.06, laut: 0.5 + 0.5 * staerke };
    case 'blitz': return { ...grund, ton: `donner${n % 3}`, spanne: 0.25, laut: 0.55 + 0.35 * staerke };
    // Je näher, desto schwerer; der letzte ist der nächste und der schwerste.
    case 'druckwelle': return { ...grund, ton: `druck${Math.min(3, Math.floor(nah * 3.4) + (n % 2))}`, spanne: 0.16, laut: Math.min(1, 0.6 + 0.6 * staerke) };
  }
};
export const EINSAETZE_UNTEN: readonly Einsatz[] = TONLISTE.map(unten);

const klemme = (x: number): number => Math.min(1, Math.max(0, x)), weich = (a: number, b: number, u: number): number => { const t = klemme((u - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Das Glühen: kommt mit dem Riss, wächst mit dem Band an der Naht und bleibt, solange nichts heil ist. Nach dem weißen Kern ist es nur noch Glut. */
export const glutstaerke = (u: number): number => (u <= 0 ? 0 : 0.28 * weich(0, 0.06, u) + 0.22 * weich(0.15, 0.7, u) + 0.5 * weich(0.7, 0.8, u)) * (1 - 0.45 * weich(0.895, 0.91, u));
/** Das Mahlen: wie breit die Naht brennt (`naht` in modelle/planet/inkursion.ts), und mit dem weißen Kern ist es vorbei. */
export const mahlstaerke = (u: number): number => weich(0.715, 0.86, u) * (1 - weich(0.895, 0.905, u));
/** Rückwärts tickt ein Uhrwerk, einmal alle so viel `u`. */
export const TICKT = 0.024;

// ---------------------------------------------------------------- Der Film

/** Filmsekunde und `u`, dazwischen gerade. Von `BODENBLICK.von` bis `bis` sieht man die Stadt von unten, und `t` läuft über deren eigene Liste. */
export const FILMVERLAUF: Bahn = [[0, 0], [2.5, 0.26], [6.5, 0.6], [7.3, 0.72], [8.9, 0.9], [10.4, 1]];
export const BODENBLICK = { von: 2.5, bis: 6.5 } as const;
