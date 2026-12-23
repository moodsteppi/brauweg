/**
 * Die Einzelklänge als Rezepte.
 *
 * Zwei Familien, die man mit geschlossenen Augen auseinanderhalten soll:
 *
 * - **laerm** sind Geräusche im Haus: Holz, Stoff, Pappe, Metall, mit Rauschen und ohne Melodie. Ihre
 *   Lautheit folgt der Regel „was laut klingt, weckt das Alien“. Die Stufe steht hier, der Zielwert je
 *   Stufe in aussteuerung.ts, und die Messung in proben/klang.ts prüft, dass keine Stufe die nächste
 *   überholt.
 * - **signal** sind Nachrichten an den Spieler: gezupfte, reine Töne. Sie gehören nicht zur Welt und
 *   dürfen deshalb nie nach Lärm klingen.
 */
import { beben, bogen, midiHz, perk, streue, zisch, type Bahn, type Rezept, type Schicht, type Zufall } from './schicht';

export const EREIGNISSE = [
  'schritt', 'schleichen', 'ziehen_holz', 'ziehen_teppich', 'stapeln', 'graben', 'brett_loest', 'decke', 'tuer',
  'geschenk_landet', 'wunsch_erfuellt', 'herz_verloren', 'pruefen', 'fund', 'leer', 'hochheben', 'absetzen',
  'zappeln', 'kippen', 'rutschen', 'aufwachen', 'lampe', 'wecker', 'fernseher', 'ball', 'kiste_zu',
  'kiste_schuetteln', 'ausgebrochen', 'becher', 'gefangen', 'sieg_mensch', 'sieg_alien', 'zeichen', 'uhr_knapp',
  'griff_anlauf', 'kipp_warnung',
] as const;
export type Ereignisname = (typeof EREIGNISSE)[number];

/** Von „hört niemand“ bis „weckt das Alien“. */
export const STUFEN = ['fluestern', 'leise', 'mittel', 'laut', 'weckt'] as const;
export type Stufe = (typeof STUFEN)[number];

export interface Klang {
  familie: 'laerm' | 'signal';
  stufe: Stufe;
  /** 1 bis 5. Bei vollem Pult weicht das Kleinere. */
  wichtig: number;
  /** So viele Sekunden nach dem letzten gleichen Klang bleibt ein neuer stumm (Dauermeldungen). */
  pause: number;
  baue(r: Zufall): Rezept;
}

/** Gezupfter Signalton: Grundton mit weichem Dreieck, wie eine Kalimba. */
const kalimba = (midi: number, ab: number, dauer = 0.5, laut = 1): Schicht =>
  perk('triangle', midiHz(midi), midiHz(midi), dauer, laut, ab, { art: 'lowpass', q: 0.7, bahn: [[0, 3600], [dauer, 900]] });

/** Weicher Bläser für Fanfaren. */
const blaeser = (midi: number, ab: number, dauer: number, laut: number): Schicht => ({
  quelle: 'sawtooth', ab, dauer, laut, hoehe: beben([[0, midiHz(midi)], [dauer, midiHz(midi)]], 5.5, 0.006), huelle: bogen(dauer, 0.03, 0.12),
  filter: { art: 'lowpass', q: 1, bahn: [[0, midiHz(midi) * 1.5], [0.08, midiHz(midi) * 4], [dauer, midiHz(midi) * 2]] },
});

/** Dumpfer Aufprall mit hörbarem Mittelanteil: Unter 200 Hz gibt ein Handy nichts wieder. */
const plumps = (hoehe: number, dauer: number, laut: number, ab = 0): Schicht[] => [
  perk('triangle', hoehe * 2.2, hoehe, dauer, laut, ab),
  zisch('lowpass', 1400, 260, 0.8, dauer * 0.7, laut * 0.8, ab),
];

/** Ruckeln: zufällige Zacken in der Hülle. Gleichmäßiges Schaben klingt nach Wind statt nach Holz. */
function ruckeln(r: Zufall, dauer: number, zacken: number): Bahn {
  const punkte: [number, number][] = [[0, 0], [0.02, 0.8]];
  const breite = (dauer - 0.08) / zacken;
  for (let i = 0; i < zacken; i += 1) {
    punkte.push([0.03 + (i + 0.45) * breite, 0.18 + r() * 0.2], [0.03 + (i + 0.8) * breite, 0.7 + r() * 0.3]);
  }
  punkte.push([dauer, 0]);
  return punkte;
}

/** Trillern: an und aus im Takt eines Klöppels. */
function trillern(dauer: number, tempo: number, tief: number): Bahn {
  const punkte: [number, number][] = [[0, 0]];
  const schritt = 1 / tempo;
  for (let t = 0; t + schritt < dauer - 0.05; t += schritt) punkte.push([t + 0.004, 1], [t + schritt * 0.85, tief]);
  punkte.push([dauer, 0]);
  return punkte;
}

export const KLAENGE: Record<Ereignisname, Klang> = {
  schritt: {
    familie: 'laerm', stufe: 'leise', wichtig: 1, pause: 0.07,
    baue: (r) => {
      const h = streue(r, 170, 0.14);
      return [perk('triangle', h * 1.8, h, 0.07, 1), zisch('lowpass', 1500, 500, 0.7, 0.06, 0.7)];
    },
  },
  schleichen: {
    familie: 'laerm', stufe: 'fluestern', wichtig: 1, pause: 0.12,
    baue: (r) => [zisch('bandpass', streue(r, 900, 0.15), 480, 0.8, 0.2, 1, 0, 0.07)],
  },
  ziehen_holz: {
    familie: 'laerm', stufe: 'laut', wichtig: 3, pause: 0.35,
    baue: (r) => {
      const h = streue(r, 88, 0.08);
      const zacken = ruckeln(r, 0.62, 7);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 0.62, laut: 0.8, hoehe: [[0, h], [0.2, h * 1.14], [0.42, h * 0.95], [0.62, h * 1.06]], huelle: zacken, filter: { art: 'bandpass', q: 1.6, bahn: [[0, 520], [0.62, 700]] } },
        { quelle: 'rauschen', ab: 0, dauer: 0.62, laut: 0.9, huelle: zacken, filter: { art: 'bandpass', q: 1.1, bahn: [[0, 1300], [0.62, 1700]] } },
      ];
    },
  },
  ziehen_teppich: {
    familie: 'laerm', stufe: 'leise', wichtig: 2, pause: 0.35,
    baue: (r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.6, laut: 1, huelle: [[0, 0], [0.14, 1], [0.32, 0.6], [0.44, 0.9], [0.6, 0]], filter: { art: 'lowpass', q: 0.5, bahn: [[0, streue(r, 620, 0.1)], [0.6, 420]] } }],
  },
  stapeln: {
    familie: 'laerm', stufe: 'laut', wichtig: 3, pause: 0.15,
    baue: (r) => {
      const h = streue(r, 210, 0.08);
      return [...plumps(h, 0.2, 1), perk('triangle', h * 2.9, h * 2.7, 0.12, 0.45, 0.004), ...plumps(h * 1.25, 0.14, 0.5, 0.13)];
    },
  },
  graben: {
    familie: 'laerm', stufe: 'laut', wichtig: 3, pause: 0.3,
    baue: (r) => [0, 0.17, 0.33].flatMap((ab, i) => [
      zisch('bandpass', streue(r, 2300, 0.15), 1100, 1.4, 0.15, 1 - i * 0.12, ab, 0.02),
      perk('square', streue(r, 620, 0.1), 430, 0.05, 0.16, ab + 0.01, { art: 'bandpass', q: 3, bahn: [[0, 1500], [0.05, 1200]] }),
    ]),
  },
  brett_loest: {
    familie: 'laerm', stufe: 'weckt', wichtig: 5, pause: 0.3,
    baue: (r) => {
      const h = streue(r, 130, 0.06);
      return [
        // Erst das Knarren, das ankündigt, dann der Bruch.
        { quelle: 'sawtooth', ab: 0, dauer: 0.36, laut: 0.9, hoehe: [[0, h * 0.7], [0.36, h * 1.7]], huelle: ruckeln(r, 0.36, 6), filter: { art: 'bandpass', q: 3, bahn: [[0, 700], [0.36, 1500]] } },
        // Der Bruch splittert nach, statt nur zu knallen, und seine Teile setzen nacheinander ein. So ist er laut,
        // ohne dass sich alle Spitzen auf denselben Augenblick stapeln.
        { quelle: 'rauschen', ab: 0.36, dauer: 0.42, laut: 0.8, huelle: [[0, 0], [0.006, 1], [0.2, 0.8], [0.42, 0]], filter: { art: 'bandpass', q: 0.5, bahn: [[0, 2000], [0.42, 1000]] } },
        perk('square', 340, 120, 0.4, 0.35, 0.37, { art: 'lowpass', q: 1, bahn: [[0, 2600], [0.4, 700]] }),
        ...plumps(150, 0.34, 0.35, 0.5),
      ];
    },
  },
  decke: {
    familie: 'laerm', stufe: 'leise', wichtig: 2, pause: 0.2,
    baue: (r) => [zisch('bandpass', streue(r, 500, 0.1), 1500, 0.6, 0.2, 0.8, 0, 0.08), zisch('lowpass', 1300, 380, 0.6, 0.32, 1, 0.16, 0.03)],
  },
  tuer: {
    familie: 'laerm', stufe: 'mittel', wichtig: 3, pause: 0.25,
    baue: (r) => {
      const h = streue(r, 210, 0.1);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 0.42, laut: 0.45, hoehe: [[0, h], [0.16, h * 1.5], [0.3, h * 1.3], [0.42, h * 1.75]], huelle: ruckeln(r, 0.42, 5), filter: { art: 'bandpass', q: 5, bahn: [[0, 900], [0.42, 1400]] } },
        ...plumps(160, 0.16, 1, 0.46),
      ];
    },
  },
  geschenk_landet: {
    familie: 'laerm', stufe: 'laut', wichtig: 4, pause: 0.2,
    baue: () => [
      ...plumps(105, 0.42, 1),
      // Die Schleife klingelt nach: Das ist etwas Gutes, kein Unfall.
      kalimba(84, 0.1, 0.35, 0.28), kalimba(88, 0.19, 0.4, 0.24),
    ],
  },
  wunsch_erfuellt: {
    familie: 'signal', stufe: 'mittel', wichtig: 4, pause: 0.3,
    baue: () => [kalimba(67, 0, 0.45, 0.8), kalimba(72, 0.1, 0.45, 0.85), kalimba(76, 0.2, 0.5, 0.9), kalimba(79, 0.32, 0.8, 1)],
  },
  herz_verloren: {
    familie: 'signal', stufe: 'mittel', wichtig: 4, pause: 0.3,
    baue: () => {
      const fall = (midi: number, ab: number, dauer: number): Schicht => ({
        quelle: 'triangle', ab, dauer, laut: 1, hoehe: beben([[0, midiHz(midi)], [dauer, midiHz(midi - 1.2)]], 6, 0.012), huelle: bogen(dauer, 0.012, dauer * 0.7),
      });
      return [fall(70, 0, 0.32), fall(63, 0.3, 0.7)];
    },
  },
  pruefen: {
    familie: 'laerm', stufe: 'mittel', wichtig: 4, pause: 0.3,
    baue: (r) => [
      // Ein Möbel hebt ab: Holz ächzt, die Luft zieht nach oben.
      { quelle: 'triangle', ab: 0, dauer: 0.75, laut: 0.7, hoehe: [[0, 150], [0.75, 430]], huelle: bogen(0.75, 0.2, 0.25) },
      { quelle: 'sawtooth', ab: 0, dauer: 0.6, laut: 0.8, hoehe: [[0, 95], [0.6, 160]], huelle: ruckeln(r, 0.6, 6), filter: { art: 'bandpass', q: 3, bahn: [[0, 600], [0.6, 1100]] } },
    ],
  },
  fund: {
    familie: 'signal', stufe: 'mittel', wichtig: 4, pause: 0.3,
    baue: () => [kalimba(64, 0, 0.3), kalimba(70, 0.11, 0.3), kalimba(76, 0.22, 0.75), kalimba(82, 0.22, 0.75, 0.6)],
  },
  leer: {
    familie: 'signal', stufe: 'mittel', wichtig: 3, pause: 0.3,
    baue: () => [
      kalimba(62, 0, 0.25), kalimba(61, 0.18, 0.25),
      { quelle: 'sawtooth', ab: 0.36, dauer: 0.6, laut: 0.8, hoehe: beben([[0, midiHz(60)], [0.6, midiHz(55)]], 7, 0.02), huelle: bogen(0.6, 0.02, 0.4), filter: { art: 'lowpass', q: 1, bahn: [[0, 1300], [0.6, 500]] } },
    ],
  },
  hochheben: {
    familie: 'laerm', stufe: 'leise', wichtig: 3, pause: 0.3,
    baue: () => [
      { quelle: 'sine', ab: 0, dauer: 0.55, laut: 1, hoehe: [[0, 260], [0.55, 820]], huelle: bogen(0.55, 0.05, 0.2) },
      zisch('bandpass', 500, 1900, 0.8, 0.5, 0.5, 0, 0.2),
    ],
  },
  absetzen: {
    familie: 'laerm', stufe: 'leise', wichtig: 3, pause: 0.3,
    baue: () => [{ quelle: 'sine', ab: 0, dauer: 0.3, laut: 0.8, hoehe: [[0, 720], [0.3, 260]], huelle: bogen(0.3, 0.03, 0.12) }, ...plumps(170, 0.12, 1, 0.3)],
  },
  zappeln: {
    familie: 'laerm', stufe: 'leise', wichtig: 2, pause: 0.12,
    baue: (r) => [0, 0.09, 0.17].map((ab) => {
      const h = streue(r, 620, 0.2);
      return perk('triangle', h, h * (r() < 0.5 ? 1.5 : 0.7), 0.08, 1, ab);
    }),
  },
  kippen: {
    familie: 'laerm', stufe: 'weckt', wichtig: 5, pause: 1,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 2.2, laut: 1, huelle: [[0, 0], [0.6, 0.6], [1.3, 1], [1.7, 0.8], [2.2, 0]], filter: { art: 'lowpass', q: 1, bahn: [[0, 260], [1.3, 900], [2.2, 300]] } },
      { quelle: 'sawtooth', ab: 0, dauer: 1.9, laut: 0.6, hoehe: [[0, 62], [1.4, 104], [1.9, 74]], huelle: ruckeln(r, 1.9, 13), filter: { art: 'bandpass', q: 2, bahn: [[0, 420], [1.4, 1100], [1.9, 600]] } },
      ...plumps(95, 0.5, 0.5, 1.5),
    ],
  },
  rutschen: {
    familie: 'laerm', stufe: 'laut', wichtig: 3, pause: 0.25,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.7, laut: 0.8, huelle: ruckeln(r, 0.7, 5), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 700], [0.7, 1900]] } },
      { quelle: 'sawtooth', ab: 0, dauer: 0.7, laut: 0.5, hoehe: [[0, 70], [0.7, 130]], huelle: ruckeln(r, 0.7, 5), filter: { art: 'bandpass', q: 1.5, bahn: [[0, 450], [0.7, 900]] } },
      ...plumps(140, 0.24, 1, 0.7),
    ],
  },
  aufwachen: {
    familie: 'laerm', stufe: 'weckt', wichtig: 5, pause: 1,
    baue: () => {
      // Ein großes „Hm?!“, dazu zwei kurze Stiche: Ab jetzt zählt jede Sekunde.
      const hoehe = beben([[0, 74], [0.25, 82], [0.55, 168], [0.9, 150]], 6, 0.02);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 0.9, laut: 1, hoehe, huelle: bogen(0.9, 0.12, 0.3), filter: { art: 'lowpass', q: 3, bahn: [[0, 320], [0.55, 1300], [0.9, 500]] } },
        perk('triangle', midiHz(75), midiHz(75), 0.4, 0.55, 0.5), perk('triangle', midiHz(81), midiHz(81), 0.7, 0.55, 0.66),
      ];
    },
  },
  lampe: {
    familie: 'laerm', stufe: 'mittel', wichtig: 4, pause: 0.2,
    baue: () => [
      perk('square', 1500, 900, 0.03, 0.5, 0, { art: 'bandpass', q: 1.5, bahn: [[0, 2200], [0.03, 1600]] }),
      zisch('lowpass', 1800, 500, 0.8, 0.07, 1, 0.02),
      { quelle: 'triangle', ab: 0.05, dauer: 0.5, laut: 0.3, hoehe: [[0, 240], [0.5, 480]], huelle: bogen(0.5, 0.15, 0.3) },
    ],
  },
  wecker: {
    familie: 'laerm', stufe: 'weckt', wichtig: 5, pause: 0.9,
    baue: () => {
      const glocke = (hz: number, laut: number): Schicht => ({ quelle: 'square', ab: 0, dauer: 1.5, laut, hoehe: [[0, hz], [1.5, hz]], huelle: trillern(1.5, 15, 0.25), filter: { art: 'bandpass', q: 1.2, bahn: [[0, hz * 1.3], [1.5, hz * 1.3]] } });
      return [glocke(1240, 1), glocke(1655, 0.7), { quelle: 'rauschen', ab: 0, dauer: 1.5, laut: 0.22, huelle: trillern(1.5, 15, 0.1), filter: { art: 'bandpass', q: 1, bahn: [[0, 2600], [1.5, 2600]] } }];
    },
  },
  fernseher: {
    familie: 'laerm', stufe: 'mittel', wichtig: 2, pause: 1,
    baue: (r) => {
      // Gemurmel aus einem winzigen Lautsprecher: Silben mit wandernder Tonhöhe, ohne ein Wort.
      const hoehe: [number, number][] = [];
      const laut: [number, number][] = [[0, 0]];
      const mund: [number, number][] = [];
      for (let i = 0; i < 8; i += 1) {
        const t = i * 0.17;
        hoehe.push([t, streue(r, 190, 0.25)]);
        mund.push([t, 700 + r() * 1200]);
        laut.push([t + 0.04, 0.6 + r() * 0.4], [t + 0.14, 0.12]);
      }
      hoehe.push([1.5, 170]);
      mund.push([1.5, 800]);
      laut.push([1.5, 0]);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 1.5, laut: 1, hoehe, huelle: laut, filter: { art: 'bandpass', q: 2.2, bahn: mund } },
        { quelle: 'rauschen', ab: 0, dauer: 1.5, laut: 0.12, huelle: bogen(1.5, 0.05, 0.2), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 2400], [1.5, 2400]] } },
      ];
    },
  },
  ball: {
    familie: 'laerm', stufe: 'laut', wichtig: 3, pause: 0.15,
    baue: (r) => {
      const h = streue(r, 190, 0.08);
      return [[0, 1], [0.24, 0.7], [0.41, 0.45]].flatMap(([ab, laut]) => [
        { quelle: 'triangle' as const, ab: ab!, dauer: 0.17, laut: laut!, hoehe: [[0, h * 1.1], [0.03, h * 2.3], [0.17, h * 1.5]] as Bahn, huelle: [[0, 0], [0.003, 1], [0.17, 0]] as Bahn },
        zisch('lowpass', 1500, 400, 0.8, 0.05, laut! * 0.7, ab!),
      ]);
    },
  },
  kiste_zu: {
    familie: 'laerm', stufe: 'leise', wichtig: 3, pause: 0.25,
    baue: () => [
      zisch('bandpass', 700, 1300, 0.7, 0.16, 0.6, 0, 0.07), zisch('bandpass', 900, 420, 1.2, 0.11, 1, 0.15),
      perk('triangle', 260, 150, 0.1, 0.7, 0.15), zisch('bandpass', 1000, 480, 1.2, 0.1, 0.8, 0.29), perk('triangle', 290, 170, 0.1, 0.55, 0.29),
    ],
  },
  kiste_schuetteln: {
    familie: 'laerm', stufe: 'laut', wichtig: 4, pause: 0.5,
    baue: (r) => [0, 0.16, 0.32, 0.48].flatMap((ab) => [
      zisch('bandpass', streue(r, 850, 0.2), 480, 0.9, 0.14, 1, ab, 0.01),
      perk('triangle', streue(r, 330, 0.2), 170, 0.11, 0.8, ab + 0.03),
    ]),
  },
  ausgebrochen: {
    familie: 'signal', stufe: 'laut', wichtig: 5, pause: 0.5,
    baue: () => [
      perk('triangle', 180, 900, 0.14, 0.9),
      kalimba(69, 0.14, 0.3), kalimba(76, 0.24, 0.3), kalimba(81, 0.34, 0.8), kalimba(88, 0.44, 0.8, 0.7),
    ],
  },
  becher: {
    familie: 'laerm', stufe: 'laut', wichtig: 4, pause: 0.25,
    baue: () => [
      ...plumps(125, 0.26, 1),
      // Glasrand: zwei unharmonische Töne.
      perk('sine', 1180, 1170, 0.5, 0.35, 0.003), perk('sine', 1930, 1915, 0.32, 0.2, 0.003),
    ],
  },
  gefangen: {
    familie: 'signal', stufe: 'laut', wichtig: 5, pause: 0.5,
    baue: () => {
      const wah = (midi: number, ab: number, dauer: number): Schicht => ({
        quelle: 'sawtooth', ab, dauer, laut: 0.8, hoehe: beben([[0, midiHz(midi)], [dauer, midiHz(midi - 0.4)]], 6, 0.01), huelle: bogen(dauer, 0.03, dauer * 0.5),
        filter: { art: 'lowpass', q: 4, bahn: [[0, 420], [dauer * 0.35, 1500], [dauer, 380]] },
      });
      return [wah(65, 0, 0.26), wah(63, 0.27, 0.26), wah(58, 0.54, 0.8)];
    },
  },
  sieg_mensch: {
    familie: 'signal', stufe: 'laut', wichtig: 5, pause: 2,
    baue: () => [
      kalimba(67, 0, 0.3), kalimba(72, 0.13, 0.3), kalimba(76, 0.26, 0.3),
      blaeser(79, 0.4, 0.3, 0.5), blaeser(81, 0.72, 0.16, 0.5), blaeser(79, 0.9, 0.16, 0.5), blaeser(84, 1.08, 1.2, 0.6),
      kalimba(76, 1.08, 1, 0.8), kalimba(79, 1.16, 1, 0.8), kalimba(60, 1.08, 1.2, 0.9),
    ],
  },
  sieg_alien: {
    familie: 'signal', stufe: 'laut', wichtig: 5, pause: 2,
    baue: () => {
      // Das Schlaflied des Hauses: warm und zufrieden, denn das Alien meint es gut.
      const summ = (midi: number, ab: number, dauer: number, laut: number): Schicht => ({
        quelle: 'triangle', ab, dauer, laut, hoehe: beben([[0, midiHz(midi)], [dauer, midiHz(midi)]], 4.5, 0.008), huelle: bogen(dauer, 0.07, dauer * 0.5),
      });
      return [
        summ(67, 0, 0.55, 1), summ(64, 0.5, 0.55, 1), summ(69, 1, 0.5, 1), summ(67, 1.45, 1.35, 1),
        summ(48, 0, 1.05, 0.8), summ(53, 1, 0.5, 0.8), summ(48, 1.45, 1.4, 0.8), kalimba(76, 1.6, 0.9, 0.5), kalimba(79, 1.8, 1, 0.5),
      ];
    },
  },
  zeichen: {
    familie: 'signal', stufe: 'leise', wichtig: 3, pause: 0.15,
    baue: () => [kalimba(79, 0, 0.12), kalimba(86, 0.09, 0.22)],
  },
  // Beide Vorwarnungen steigen an und enden offen: Die Auflösung ist der Griff oder das Kippen selbst.
  griff_anlauf: {
    familie: 'signal', stufe: 'mittel', wichtig: 5, pause: 0.4,
    baue: () => [
      zisch('bandpass', 380, 1500, 1.4, 0.62, 0.7, 0, 0.45),
      kalimba(76, 0, 0.2, 0.8), kalimba(79, 0.18, 0.2, 0.9), kalimba(83, 0.36, 0.3),
    ],
  },
  kipp_warnung: {
    familie: 'signal', stufe: 'laut', wichtig: 5, pause: 1,
    baue: () => [0, 0.36, 0.72, 1.08].flatMap((ab, i) => [
      kalimba(i % 2 ? 73 : 67, ab, 0.32),
      perk('sawtooth', 150 + i * 22, 118 + i * 22, 0.26, 0.45, ab, { art: 'bandpass', q: 1.6, bahn: [[0, 620], [0.26, 420]] }),
    ]),
  },
  uhr_knapp: {
    familie: 'signal', stufe: 'leise', wichtig: 4, pause: 0.3,
    baue: () => [
      perk('square', 1050, 1000, 0.05, 1, 0, { art: 'bandpass', q: 4, bahn: [[0, 1700], [0.05, 1700]] }),
      perk('square', 790, 760, 0.06, 0.9, 0.25, { art: 'bandpass', q: 4, bahn: [[0, 1250], [0.06, 1250]] }),
    ],
  },
};
