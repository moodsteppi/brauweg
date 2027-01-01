/**
 * Woraus die Inkursion klingt: Ein Portal geht auf, eine zweite Erde schiebt sich hindurch, beide beschießen sich, stoßen zusammen, und am Ende stürzt alles in einen Punkt. Alles ist selbst gerechnet,
 * keine Aufnahme, keine Datei; die Musik darunter ist eine eigene, ohne Melodie.
 *
 * WANN etwas klingt, steht nicht hier, sondern in modelle/planet/verlauf.ts (`TAKTE`, `FLUEGE`, `PHASE`), nach denen auch das Bild läuft. Hier steht nur, welcher Ton zu welchem Eintrag gehört.
 * Gespielt wird in inkursionsklang.ts.
 */
import { beben, midiHz, perk, zisch, type Bahn, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';
import { FLUEGE, klemme, PHASE, sog, TAKTE, weich, type Takt } from '../modelle/planet/verlauf';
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

/** Eine Salve steigt auf: acht Zündungen kurz nacheinander, und darunter grollt der Boden. */
const salve = (r: Zufall, i: number): Rezept => { const h = [1, 0.84, 1.12, 0.92][i]!; return [
  ...[0, 1, 2].map((j) => perk('triangle', (230 - 22 * j) * h, 58 * h, 0.22, 1 - 0.15 * j, 0.07 * j + 0.02 * r())), perk('sine', 118 * h, 41 * h, 0.9, 1.1), zisch('bandpass', 3000 * h, 1300, 0.8, 0.05, 1),
  { quelle: 'rauschen', ab: 0, dauer: 0.5, laut: 1, huelle: schlaege([...Array(8)].map((_, j) => [0.048 * j + 0.018 * r(), 0.6 + 0.4 * r()] as const), 0.05, 0.5), filter: { art: 'bandpass', q: 1, bahn: [[0, 1700 * h], [0.5, 800 * h]] } },
  wehen('lowpass', [[0, 320], [0.35, 950 * h], [1.3, 240]], 1, [[0, 0], [0.1, 0.8], [0.4, 1], [1.3, 0]], 1.3), gleit('sawtooth', [[0, 52 * h], [1.2, 78 * h]], [[0, 0], [0.2, 1], [1.2, 0]], 0.5, 0, { art: 'lowpass', q: 1, bahn: [[0, 240], [0.5, 620], [1.2, 260]] }),
]; };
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
// ---------------------------------------------------------------- Die Töne

const je = <K extends string>(name: K, n: number, bau: (i: number) => Tonbau): Record<string, Tonbau> => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name}${i}`, bau(i)]));
const D1 = 26, A1 = 33, D2 = 38, F2 = 41, A2 = 45, D3 = 50;

export const INKURSIONSBAU: Readonly<Record<string, Tonbau>> = {
  // Ein Funke springt, und aus ihm wird der Ring.
  funke: { lang: 0.7, zurueck: 0.3, spitze: -14, baue: (r) => [knackser(r, 0, 0.3, 9, 3800, 1.4), perk('sine', 2960, 1180, 0.16, 0.8), perk('triangle', 1480, 590, 0.3, 0.5), zisch('highpass', 5200, 2800, 0.8, 0.05, 1), perk('sine', 140, 60, 0.4, 0.7)] },
  // Der Ring singt, solange das Portal offen ist: wie ein nasser Finger auf einem sehr großen Glas. Er folgt dem Bild, und je weiter es aufgeht, desto voller wird er; dahinter Stimmen ohne Worte.
  portal: {
    lang: 2.6, zurueck: 2.6, spitze: -13, hall: 0.5,
    baue: (r) => [
      ...[62, 69, 74, 81].map((m, i) => gleit('sine', beben([[0, midiHz(m - 9)], [0.55, midiHz(m + 0.06 * (i % 2 ? 1 : -1))], [2.6, midiHz(m + 0.4)]], 5.2 + i * 0.7, 0.005), [[0, 0], [0.5, 1], [1.9, 0.75], [2.55, 0.9], [2.6, 0]], [0.5, 0.45, 0.3, 0.14][i]!)),
      wehen('bandpass', [[0, 500], [0.6, 2300], [2.6, 1500]], 4, [[0, 0], [0.5, 1], [2.5, 0.5], [2.6, 0]], 0.7), wehen('highpass', [[0, 3600], [2.6, 4600]], 0.7, leiser(ruckeln(r, 2.6, 40, 0.2)), 0.16), gleit('triangle', [[0, 73], [0.6, 110], [2.6, 104]], [[0, 0], [0.6, 1], [2.55, 0.8], [2.6, 0]], 0.5),
      ...chor([D2, A2, D3], 1.1, 2.6, 0.4).map((x) => ({ ...x, huelle: [[0, 0], [1.1, 1], [2.5, 0.9], [2.6, 0]] as const })),
    ],
  },
  // Die zweite Erde drückt sich hindurch: ein mächtiger Stoß aus tiefem Blech um 55 Hz, und ein Dröhnen, das sie begleitet.
  durchbruch: {
    lang: 5, zurueck: 1.4, spitze: -8.5, hall: 0.7, treibt: 2.6,
    baue: () => [...blechstoss([A1, A1 + 7, A2], 2.8, 1700, 0.5), perk('sine', 104, 50, 2.4, 1), ...trommel(50, 0.8, 0, 1.2), gleit('sawtooth', [[0, 36.7], [1, 41], [2.2, 36.7]], [[0, 0], [0.5, 1], [1.2, 0.9], [2.3, 0]], 0.7, 0, { art: 'lowpass', q: 1.4, bahn: [[0, 160], [0.9, 640], [2.3, 140]] })],
  },
  // Das Portal fällt zu, hart wie eine Tresortür.
  zuschlag: { lang: 1.9, zurueck: 0.45, spitze: -8, hall: 0.5, baue: (r) => [zisch('bandpass', 2400, 700, 0.8, 0.08, 1.6, 0, 0.001), perk('square', 420, 190, 0.09, 0.7, 0, { art: 'lowpass', q: 1, bahn: [[0, 2600], [0.09, 800]] }), ...trommel(46, 1.2, 0, 0.8), ...[587, 831, 1243].map((hz, i) => perk('sine', hz, hz * 0.994, 0.7 - 0.15 * i, 0.28 - 0.07 * i)), knackser(r, 0.05, 0.5, 8, 2400, 0.5)] },
  ...je('salve', 4, (i) => ({ lang: 1.35, zurueck: 0.45, spitze: -11, baue: (r) => salve(r, i) })),
  ...je('flug', 4, (i) => ({ lang: 1, zurueck: 1, spitze: -17, baue: (r) => flug(r, i) })),
  ...je('einschlag', 6, (i) => ({ lang: 1.1 + 0.24 * i, zurueck: 0.7, spitze: -12 + 0.6 * i, baue: (r) => einschlag(r, i) })),
  // Eine Abgefangene: trocken, kurz, ohne Boden darunter.
  ...je('abgefangen', 4, (i) => ({ lang: 0.4, zurueck: 0.2, spitze: -12, baue: (r) => { const h = [1, 1.2, 0.86, 1.08][i]!; return [zisch('bandpass', 2700 * h, 1100, 0.9, 0.05, 1.3, 0, 0.001), perk('triangle', 520 * h, 170 * h, 0.1, 1), knackser(r, 0.03, 0.3, 6, 3000 * h, 0.7)]; } })),
  // Ein Becken von hinten: Alles wird in den Stoß hineingesogen.
  anlauf: { lang: 0.4, zurueck: 0, spitze: -18, baue: () => [wehen('highpass', [[0, 1800], [0.39, 5200]], 0.8, [[0, 0], [0.2, 0.16], [0.33, 0.5], [0.388, 1], [0.4, 0]], 1), wehen('bandpass', [[0, 240], [0.39, 1300]], 1.2, [[0, 0], [0.3, 0.45], [0.388, 1], [0.4, 0]], 0.7)] },
  // Sie ziehen einander lang: Die Kruste ächzt wie ein sehr großes Schiff, und der Druck steigt bis zum Stoß. Folgt dem Bild.
  gezeiten: {
    lang: 2.6, zurueck: 2.6, spitze: -11, hall: 0.3, treibt: 1.5,
    baue: (r) => [
      gleit('sawtooth', [[0, 31], [1.6, 43], [2.6, 73]], [[0, 0], [1, 0.45], [2.55, 1], [2.6, 0]], 0.9, 0, { art: 'lowpass', q: 1.5, bahn: [[0, 150], [1.5, 420], [2.6, 1150]] }), gleit('sine', [[0, 38], [2.6, 62]], [[0, 0], [1.2, 0.6], [2.55, 1], [2.6, 0]], 0.9),
      ...([[0.25, 0.6, 210], [0.95, 0.55, 285], [1.5, 0.5, 240], [1.95, 0.6, 345]] as const).map(([ab, d, hz], i) => gleit('sawtooth', beben([[0, hz], [d * 0.55, hz * (i % 2 ? 1.24 : 0.84)], [d, hz * 1.06]], 21, 0.03), leiser(ruckeln(r, d, 9, 0.25)), 0.35 + 0.1 * i, ab, { art: 'bandpass', q: 3.2, bahn: [[0, hz * 2.4], [d, hz * 3.4]] })),
      wehen('bandpass', [[0, 300], [2.6, 1400]], 1.4, [[0, 0], [1.4, 0.3], [2.55, 1], [2.6, 0]], 0.9), knackser(r, 0.5, 2, 22, 1300, 0.6),
    ],
  },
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
  // Eine Druckwelle läuft über die Kruste hinweg.
  ...je('stosswelle', 2, (i) => ({ lang: 1.7, zurueck: 0.6, spitze: -10, baue: (r) => [wehen('lowpass', [[0, 260], [0.18, 2100 - 400 * i], [1.5, 150]], 1.3, [[0, 0], [0.09, 1], [1.5, 0]], 1.7), perk('sine', 96 - 12 * i, 33, 1.2, 1.1), gleit('sawtooth', [[0, 170], [1.1, 58]], [[0, 0], [0.05, 1], [1.1, 0]], 0.6, 0, { art: 'lowpass', q: 1, bahn: [[0, 1300], [1.1, 180]] }), knackser(r, 0.1, 1.1, 14, 1100, 0.6)] })),
  ...je('brocken', 4, (i) => ({ lang: 1.1, zurueck: 0.5, spitze: -13, baue: (r) => { const h = [1, 0.8, 1.2, 0.9][i]!; return [klack(420 * h, 0, 1, 0.1), zisch('bandpass', 1900 * h, 600, 1.4, 0.16, 1), perk('sine', 120 * h, 52 * h, 0.5, 1), wehen('bandpass', [[0, 620 * h], [0.8, 260 * h]], 1.1, [[0, 0], [0.22, 1], [0.95, 0]], 0.9, 0.08), knackser(r, 0.05, 0.8, 9, 1700 * h, 0.7)]; } })),
  // Der weiße Kern bricht aus der Naht: ein heller Schlag, und danach brennt es.
  kern: {
    lang: 5.5, zurueck: 1.1, spitze: -3.4, hall: 0.9, treibt: 1.7,
    baue: (r) => [
      zisch('bandpass', 2300, 600, 0.6, 0.22, 2.4, 0, 0.001), gleit('sine', [[0, 78], [0.6, 40], [2.6, 27]], [[0, 0], [0.005, 1], [1, 0.7], [3.2, 0]], 1.5), perk('triangle', 380, 120, 0.9, 1.2), ...trommel(36, 1.1, 0, 1.6), zisch('lowpass', 5200, 110, 0.7, 2.8, 1.8, 0, 0.004), ...blechstoss([D2, D3 - 5, D3], 2.8, 2100, 0.4),
      { quelle: 'rauschen', ab: 0.5, dauer: 3.4, laut: 0.4, huelle: schlaege(kruemel(r, 3.4, 60), 0.035, 3.4), filter: { art: 'bandpass', q: 2.6, bahn: [[0, 2700], [3.4, 3900]] } },
    ],
  },
  // Nichts fliegt mehr weg, alles fällt zurück: Höhe und Druck steigen, immer schneller, bis es mitten im Ton abreißt. Folgt dem Bild.
  sog: {
    lang: 1.5, zurueck: 1.5, spitze: -5.5, treibt: 1.8,
    baue: (r) => [
      ...[55, 82.4, 110.6].map((hz, i) => gleit('sawtooth', [[0, hz], [0.9, hz * 1.9], [1.5, hz * 6.5]], [[0, 0], [0.6, 0.25], [1.2, 0.6], [1.494, 1], [1.5, 0]], 0.5 - 0.1 * i, 0, { art: 'lowpass', q: 1.6, bahn: [[0, 220], [0.9, 900], [1.5, 4200]] })), gleit('sine', [[0, 32], [1, 52], [1.5, 128]], [[0, 0], [0.5, 0.5], [1.494, 1], [1.5, 0]], 1.2),
      wehen('bandpass', [[0, 260], [0.9, 900], [1.5, 4800]], 1, [[0, 0], [0.7, 0.2], [1.25, 0.6], [1.494, 1], [1.5, 0]], 1.8), { quelle: 'rauschen', ab: 0, dauer: 1.5, laut: 1.1, huelle: schlaege([...Array(26)].map((_, i) => [1.44 * (1 - (1 - i / 26) ** 2) + 0.004 * r(), 0.15 + 0.85 * (i / 26)] as const), 0.03, 1.5), filter: { art: 'bandpass', q: 2.4, bahn: [[0, 900], [1.5, 3600]] } },
    ],
  },
  // Nach der Stille ein einziger Nachschlag, tief und weit. Dann treibt nur noch Glut, es rieselt, und ganz oben bleibt ein einsamer Ton.
  ring: {
    lang: 7.5, zurueck: 0.85, spitze: -3, hall: 1.3, treibt: 1.4,
    baue: (r) => [
      gleit('sine', [[0, 72], [0.7, 37], [3.6, 23]], [[0, 0], [0.012, 1], [1.4, 0.7], [4.4, 0]], 1.9), perk('triangle', 294, 147, 2.4, 1.5), ...trommel(33, 1.1, 0, 2.2), ...blechstoss([D2, A2, D3], 3.6, 1900, 0.55), zisch('lowpass', 1700, 90, 0.7, 3.2, 1.3, 0, 0.01),
      { quelle: 'rauschen', ab: 0.9, dauer: 5, laut: 0.28, huelle: schlaege(kruemel(r, 5, 80), 0.035, 5), filter: { art: 'bandpass', q: 2.6, bahn: [[0, 3100], [5, 4600]] } },
      gleit('sine', beben([[0, midiHz(86)], [5.4, midiHz(86)]], 4.2, 0.003), [[0, 0], [1.6, 1], [3.2, 0.8], [5.4, 0]], 0.14, 0.8), gleit('sine', [[0, midiHz(93)], [4.8, midiHz(93)]], [[0, 0], [2, 1], [4.8, 0]], 0.04, 1.1),
    ],
  },
  // Die Welt ist wieder heil: Das Uhrwerk rastet ein, und was so lange in Moll lag, klingt rein und warm in Dur auf.
  heil: { lang: 5, zurueck: 0, spitze: -7.5, hall: 0.35, baue: () => [klack(1900, 0, 0.9, 0.04), klack(760, 0.035, 1, 0.07), zisch('bandpass', 3200, 2400, 1.2, 0.03, 0.7, 0.03), ...[D2, A2, D3, D3 + 4, D3 + 7, D3 + 12, D3 + 16].map((m, i) => gleit(i < 3 ? 'triangle' : 'sine', beben([[0, midiHz(m)], [3.8, midiHz(m)]], 3.8, 0.0016), [[0, 0], [0.09 + 0.05 * i, 1], [1.6, 0.6], [3.8, 0]], [0.55, 0.5, 0.45, 0.4, 0.32, 0.2, 0.1][i]!, 0.06 + 0.025 * i))] },
  tick0: { lang: 0.07, zurueck: 0, spitze: -11, baue: () => [klack(2500, 0, 1, 0.03), zisch('bandpass', 4200, 3600, 2, 0.014, 0.9), klack(820, 0, 0.5, 0.05)] },
  tick1: { lang: 0.07, zurueck: 0, spitze: -12, baue: () => [klack(1950, 0, 1, 0.034), zisch('bandpass', 3300, 2900, 2, 0.014, 0.9), klack(640, 0, 0.5, 0.05)] },
  // Dauernd: das Band, das glüht und pulst, das Mahlen an der Naht, und die vielen fernen Treffer, die keiner einzeln hört. Was über `lang` hinausgeht, blendet in den Anfang.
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
  teppich: {
    lang: 3, zurueck: 0, spitze: -12, schleife: true,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 4, laut: 1.6, huelle: schlaege([...Array(34)].map((_, i) => [0.02 + i * 0.116 + r() * 0.07, 0.3 + 0.7 * r()] as const), 0.14, 4), filter: { art: 'lowpass', q: 1, bahn: [[0, 420], [2, 640], [4, 420]] } },
      { quelle: 'rauschen', ab: 0, dauer: 4, laut: 0.5, huelle: schlaege([...Array(40)].map((_, i) => [0.03 + i * 0.098 + r() * 0.06, 0.2 + 0.8 * r()] as const), 0.05, 4), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1300], [4, 1300]] } }, wehen('lowpass', [[0, 170], [4, 170]], 1, ruckeln(r, 4, 19, 0.4), 1.5), gleit('triangle', [[0, 49], [2, 45], [4, 49]], ruckeln(r, 4, 13, 0.4), 0.8),
    ],
  },
};
export const INKURSIONSTOENE: readonly string[] = Object.keys(INKURSIONSBAU);
/** So viel (s) der Schleifen steht am Ende noch einmal über und blendet in ihren Anfang: Sonst hörte man die Naht. */
export const NAHT = 1;
/** Was rückwärts läuft, blendet über diesen Teil ein: Sein Ende ist der Nachhall, und der darf nicht mittendrin anspringen. */
export const ANSAUGEN = 0.3;

// ---------------------------------------------------------------- Wer klingt wann

/**
 * Ein Ton an seiner Stelle in der Liste. `spanne`: Rückwärts läuft er über so viel davon und hört genau dort auf, wo er sonst anfängt. `folgt`: Er läuft auch vorwärts genau so lange wie seine Spanne
 * (der Flug, der am Ziel sein muss, wenn es einschlägt; der Sog, der mit der Implosion abreißt). `nach`: dorthin wandert er dabei. `nur`: nur in dieser Richtung. `takt`: zu welchem Eintrag von `TAKTE` er gehört.
 */
export interface Einsatz { ton: string; um: number; spanne: number; laut: number; seite: number; nach?: number; folgt?: true; nur?: -1; gross?: true; takt: number }
/** Nah und einzeln klingt, was auch im Bild voll aufblitzt. Alles andere ist der Teppich darunter. */
export const EINZELN: ReadonlySet<number> = new Set(FLUEGE.filter((f) => f.hell === 1).map((f) => f.nr));
const FOLGE = TAKTE.filter((t) => t.art === 'einschlag' && EINZELN.has(t.nr!)), ABWEHR = TAKTE.filter((t) => t.art === 'abgefangen');
const seiteVon = (x: number): number => Math.max(-1, Math.min(1, x / 8));
/** Sechs Einschläge, vom leichten zum schweren: Je näher der Zusammenstoß, desto weiter hinten, und nie zweimal derselbe hintereinander. */
const schwere = (i: number): number => Math.min(3, Math.floor((4 * i) / FOLGE.length)) + (i % 3);

function einsatz(t: Takt, takt: number): Einsatz[] {
  const { u, seite, staerke } = t, nr = t.nr ?? 0, grund = { um: u, seite, takt };
  switch (t.art) {
    case 'funke': return [{ ...grund, ton: 'funke', spanne: 0.009, laut: 1 }];
    case 'portal': return [{ ...grund, ton: 'portal', spanne: PHASE.zu.bis - 0.006 - u, laut: 1, folgt: true }];
    case 'durchbruch': return [{ ...grund, ton: 'durchbruch', spanne: 0.09, laut: 1 }];
    case 'zuschlag': return [{ ...grund, ton: 'zuschlag', spanne: 0.028, laut: 1 }];
    // Von jeder Salve ziehen zwei hörbar vorbei, von ihrer Erde zur anderen.
    case 'salve': return [{ ...grund, ton: `salve${nr % 4}`, spanne: 0.03, laut: 0.55 + 0.45 * staerke }, ...FLUEGE.filter((f) => f.salve === nr && f.art === 'treffer').sort((a, b) => b.hell - a.hell || b.staerke - a.staerke).slice(0, 2).map((f, i): Einsatz => (
      { ton: `flug${(nr * 2 + i) % 4}`, um: f.start, spanne: f.ende - f.start, laut: (0.55 + 0.45 * f.staerke) * (i ? 0.7 : 1), seite: seiteVon(f.a[0]), nach: seiteVon(f.b[0]), folgt: true, takt }))];
    case 'einschlag': { const i = FOLGE.indexOf(t); return i < 0 ? [] : [{ ...grund, ton: `einschlag${schwere(i)}`, spanne: 0.045, laut: 0.45 + 0.55 * staerke }]; }
    case 'abgefangen': return [{ ...grund, ton: `abgefangen${ABWEHR.indexOf(t) % 4}`, spanne: 0.014, laut: 0.4 + 0.6 * staerke }];
    case 'gezeiten': return [{ ...grund, ton: 'gezeiten', spanne: PHASE.stoss - u, laut: 1, folgt: true }];
    case 'beruehrung': return [{ ...grund, ton: 'beruehrung', spanne: 0.1, laut: 1, gross: true }];
    case 'stosswelle': return [{ ...grund, ton: `stosswelle${t.erde}`, spanne: 0.04, laut: staerke }];
    case 'brocken': return [{ ...grund, ton: `brocken${takt % 4}`, spanne: 0.035, laut: 0.4 + 0.6 * staerke }];
    case 'kern': return [{ ...grund, ton: 'kern', spanne: 0.068, laut: 1, gross: true }];
    case 'sog': return [{ ...grund, ton: 'sog', spanne: PHASE.implosion - u, laut: 1, folgt: true }];
    // Die Implosion selbst ist das Einzige, was man daran hört, dass nichts mehr da ist (`imNichts`).
    case 'implosion': return [];
    case 'ring': return [{ ...grund, ton: 'ring', spanne: 0.054, laut: 1, gross: true }];
    case 'heil': return [{ ...grund, ton: 'heil', spanne: 0, laut: 1, gross: true, nur: -1 }];
  }
}
export const EINSAETZE: readonly Einsatz[] = TAKTE.flatMap(einsatz);

/** Von der Implosion bis zum Ring ist wirklich nichts zu hören, in beiden Richtungen. */
export const imNichts = (u: number): boolean => u >= PHASE.implosion && u < PHASE.ring;
/** Was der Sog mit allem macht, was dauernd klingt: so viel schneller und höher läuft es. */
export const gezogen = (u: number): number => 1 + 1.3 * sog(u);
/** Das Glühen: kommt mit dem Portal, wächst mit dem Band an der Naht. In der Leere danach treibt nur noch ein Rest, und nur heil ist es ganz still. */
export const glutstaerke = (u: number): number => (u <= 0 || imNichts(u) ? 0 : u >= PHASE.ring ? 0.16 * weich(PHASE.ring, 0.985, u) : 0.25 * weich(0, 0.06, u) + 0.15 * weich(0.2, PHASE.stoss, u) + 0.5 * weich(PHASE.stoss, PHASE.stoss + 0.08, u));
/** Das Mahlen: wie breit die Naht brennt, bis alles im Punkt verschwunden ist. */
export const mahlstaerke = (u: number): number => (u >= PHASE.implosion ? 0 : weich(PHASE.stoss + 0.01, PHASE.stoss + 0.1, u));
/** Der Teppich der fernen Treffer: wie viele davon gerade erst eingeschlagen sind. Auf 400 Stufen vorgerechnet, denn gefragt wird in jedem Bild. */
const FERNE = TAKTE.filter((t) => t.art === 'einschlag' && !EINZELN.has(t.nr!)), STUFEN = 400;
const DICHTE = ((d) => { const m = Math.max(...d); return d.map((x) => x / m); })(Array.from({ length: STUFEN + 1 }, (_, i) => FERNE.reduce((s, t) => { const alter = i / STUFEN - t.u; return s + t.staerke * (alter < 0 ? Math.max(0, 1 + alter / 0.006) : Math.exp(-alter / 0.022)); }, 0)));
export const teppichstaerke = (u: number): number => { const x = klemme(u) * STUFEN, i = Math.min(STUFEN - 1, Math.floor(x)), w = DICHTE[i]! + (DICHTE[i + 1]! - DICHTE[i]!) * (x - i); return u >= PHASE.stoss || w < 0.02 ? 0 : w; };
/** Rückwärts tickt ein Uhrwerk, einmal alle so viel `u`. */
export const TICKT = 0.024;
