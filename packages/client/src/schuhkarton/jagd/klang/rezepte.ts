/**
 * Die Klänge der Fangjagd als Rezepte aus schicht.ts.
 *
 * Alles in der Arena klingt nach Bastelkram: Pappe, Holz, Blech, Glas. Ein Handy gibt unter 350 Hz fast nichts
 * wieder, deshalb hat auch jeder dumpfe Schlag einen Anteil in den Mitten.
 *
 * Eine Regel hält das Ganze zusammen: **Ein langes, lautes Ansteigen gehört allein der Hand** (griff_anlauf, und
 * tiefer das angekündigte Schütteln). Alles andere fällt, klappert oder steigt nur kurz. Wer etwas ergänzt, das
 * länger als 0,3 s ansteigt, nimmt der Hand ihre Warnung. Gemeint ist die Tonhöhe: Die Schritte des Rückwegs werden
 * lauter, bleiben aber einzelne, tiefe Schläge.
 */
import { ALIEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { beben, bogen, midiHz, perk, streue, zisch, type Bahn, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';

export const KLANGNAMEN = [
  'klappe_klappert', 'paeckchen_faellt', 'zug_rattert', 'zug_pfeift', 'automat', 'teil_faellt',
  'teil_nehmen', 'knopf', 'teil_ablegen', 'teil_einlegen', 'baustelle', 'haemmern', 'bauwerk_fertig',
  'leiter', 'seil', 'feder', 'ballon', 'blinklampe', 'dach_haelt', 'wackeln', 'abriss',
  'griff_anlauf', 'fehlgriff', 'gegriffen', 'entwischt', 'zappeln', 'glas_zu', 'aufschrauben', 'befreit', 'endgueltig',
  'klopfen', 'schuetteln_warnung', 'schuetteln', 'sprung', 'landung', 'entkommen', 'endspurt',
  'sieg_mensch', 'niederlage_mensch', 'sieg_alien', 'niederlage_alien',
  'ruf_kessel', 'ruf_fliege', 'ruf_suppe', 'ruf_kabel', 'ruf_socken', 'aufstehen', 'schritte_weg', 'schritte_zurueck', 'hinsetzen',
  'spiel_gut', 'spiel_fehler', 'spiel_geschafft',
] as const;
export type Klangname = (typeof KLANGNAMEN)[number];

/** `vorn` ist den beiden Warnungen vorbehalten, denen man ausweichen muss. */
export const STUFEN = ['leise', 'mittel', 'laut', 'vorn'] as const;
export type Stufe = (typeof STUFEN)[number];

/** Über allem, was sonst klingt (höchstens 5): Der Anlauf bekommt immer Platz und wird nie verdrängt. */
export const WICHTIG_ANLAUF = 6;
/** Anlauf der Hand (Regelwerk, Abschnitt 8), wenn das Ereignis keine Länge nennt. */
export const ANLAUF_S = ALIEN.anlauf;

export interface Klang {
  stufe: Stufe;
  /** 1 bis 5, der Anlauf 6. Bei vollem Pult weicht das Kleinere. */
  wichtig: number;
  /** So viele Sekunden nach dem letzten gleichen Klang bleibt ein neuer stumm. Dauerklänge reihen sich damit aneinander. */
  pause: number;
  /** Nachrichten an den Spieler kommen aus der Mitte, alles andere aus der Arena. */
  mitte?: boolean;
  /** Auch für das Alien zu hören, während es weg ist. Alles ohne dieses Feld verriete ihm etwas aus der Arena. */
  imHaus?: true;
  /** Höhe über dem Ohr (m), falls der Ort keine nennt: Was von oben kommt, soll auch so klingen. */
  hoehe?: number;
  /** `dauer` liest nur der Anlauf. */
  baue(r: Zufall, dauer?: number): Rezept;
}

// ---------------------------------------------------------------- Bausteine

const kalimba = (midi: number, ab: number, dauer = 0.5, laut = 1): Schicht =>
  perk('triangle', midiHz(midi), midiHz(midi), dauer, laut, ab, { art: 'lowpass', q: 0.7, bahn: [[0, 3600], [dauer, 900]] });

const blaeser = (midi: number, ab: number, dauer: number, laut: number, fall = 0): Schicht => ({
  quelle: 'sawtooth', ab, dauer, laut, hoehe: beben([[0, midiHz(midi)], [dauer, midiHz(midi - fall)]], 5.5, 0.006), huelle: bogen(dauer, 0.03, Math.min(0.2, dauer * 0.5)),
  filter: { art: 'lowpass', q: 1, bahn: [[0, midiHz(midi) * 1.5], [0.08, midiHz(midi) * 4], [dauer, midiHz(midi) * 2]] },
});

/** Dumpfer Schlag: tiefer Ton und Pappe darüber. */
const plumps = (hz: number, dauer: number, laut: number, ab = 0): Schicht[] => [
  perk('triangle', hz * 2.2, hz, dauer, laut, ab), zisch('lowpass', 1600, 300, 0.8, dauer * 0.7, laut * 0.8, ab),
];
/** Trockener Holzschlag. */
const klack = (hz: number, ab: number, laut: number, dauer = 0.07): Schicht => perk('triangle', hz * 1.3, hz, dauer, laut, ab);
/** Glas klingt aus zwei Tönen, die nicht zueinander passen. */
const glas = (hz: number, ab: number, dauer: number, laut: number): Schicht[] => [
  perk('sine', hz, hz * 0.995, dauer, laut, ab), perk('sine', hz * 1.63, hz * 1.62, dauer * 0.6, laut * 0.55, ab),
];
/** Unregelmäßige Zacken: Gleichmäßiges Schaben klingt nach Wind statt nach Pappe. */
function ruckeln(r: Zufall, dauer: number, zacken: number, tief = 0.2): Bahn {
  const punkte: [number, number][] = [[0, 0], [0.02, 0.8]];
  const breite = (dauer - 0.08) / zacken;
  for (let i = 0; i < zacken; i += 1) punkte.push([0.03 + (i + 0.45) * breite, tief * (0.8 + r() * 0.4)], [0.03 + (i + 0.8) * breite, 0.7 + r() * 0.3]);
  punkte.push([dauer, 0]);
  return punkte;
}
/** Eine Reihe kurzer Schläge in EINER Schicht: [Zeit, Stärke]. Jeder verklingt über `kurz` Sekunden. */
function schlaege(folge: readonly (readonly [number, number])[], kurz: number, dauer: number): Bahn {
  const punkte: [number, number][] = [[0, 0]];
  for (const [t, laut] of folge) punkte.push([t + 0.002, 0.004], [t + 0.005, laut], [t + kurz, 0.004]);
  punkte.push([dauer, 0]);
  return punkte;
}

/** Große, weiche Schritte auf Dielen: [Zeit, Stärke]. `hell` öffnet oder schließt sich mit der Entfernung. */
function schritte(r: Zufall, ab: number, folge: readonly (readonly [number, number])[], dauer: number, hell: readonly [number, number]): Schicht[] {
  const h = streue(r, 270, 0.05), huelle = schlaege(folge, 0.3, dauer);
  return [
    { quelle: 'triangle', ab, dauer, laut: 1, hoehe: [[0, h], [dauer, h * 0.96]], huelle },
    { quelle: 'rauschen', ab, dauer, laut: 0.9, huelle: schlaege(folge, 0.16, dauer), filter: { art: 'bandpass', q: 0.8, bahn: [[0, hell[0]], [dauer, hell[1]]] } },
  ];
}

// ---------------------------------------------------------------- Klänge

export const KLAENGE: Record<Klangname, Klang> = {
  // ------------------------------------------------------------ Nachschub
  klappe_klappert: {
    stufe: 'mittel', wichtig: 3, pause: 1,
    // Vier Sekunden Vorwarnung: drei Anläufe, jeder dichter als der vorige.
    baue: (r) => {
      const folge: [number, number][] = [];
      for (const [ab, n, abstand] of [[0, 4, 0.11], [1.2, 6, 0.095], [2.4, 14, 0.08]] as const) {
        for (let i = 0; i < n; i += 1) folge.push([ab + i * abstand + r() * 0.015, 0.65 + r() * 0.35]);
      }
      const h = streue(r, 430, 0.06);
      return [
        { quelle: 'triangle', ab: 0, dauer: 3.7, laut: 1, hoehe: [[0, h], [3.7, h * 1.12]], huelle: schlaege(folge, 0.055, 3.7) },
        { quelle: 'rauschen', ab: 0, dauer: 3.7, laut: 0.9, huelle: schlaege(folge, 0.04, 3.7), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1500], [3.7, 1900]] } },
      ];
    },
  },
  paeckchen_faellt: {
    stufe: 'laut', wichtig: 4, pause: 0.2,
    baue: (r) => [
      zisch('bandpass', 900, 1600, 0.8, 0.12, 0.35, 0, 0.05),
      ...plumps(streue(r, 170, 0.08), 0.3, 1, 0.12),
      ...plumps(streue(r, 230, 0.08), 0.16, 0.45, 0.36),
      // Die Teile darin klimpern: Es lohnt sich hinzulaufen.
      klack(1500, 0.4, 0.25, 0.06), klack(1900, 0.47, 0.2, 0.06),
    ],
  },
  zug_rattert: {
    stufe: 'leise', wichtig: 1, pause: 0.62,
    // Zwei Achsen je Wagen: ta-tamm, ta-tamm. 0,64 s lang, damit die Stücke ohne Lücke aneinanderpassen.
    baue: (r) => {
      const folge = [[0, 0.7], [0.1, 1], [0.32, 0.65], [0.42, 0.95]] as const;
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.64, laut: 1, hoehe: [[0, streue(r, 520, 0.05)], [0.64, 490]], huelle: schlaege(folge, 0.06, 0.64) },
        { quelle: 'rauschen', ab: 0, dauer: 0.64, laut: 0.5, huelle: bogen(0.64, 0.05, 0.08), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 900], [0.64, 950]] } },
      ];
    },
  },
  zug_pfeift: {
    stufe: 'mittel', wichtig: 3, pause: 1.5,
    // Drei Pfeifen nebeneinander, kurz und lang. Am Ende sackt der Dampf ab.
    baue: () => [[0, 0.22], [0.32, 0.7]].flatMap(([ab, d]) => [
      ...[74, 77, 81].map((m, i): Schicht => ({
        quelle: 'triangle', ab: ab!, dauer: d!, laut: 0.8 - i * 0.15, hoehe: beben([[0, midiHz(m) * 0.97], [0.05, midiHz(m)], [d! * 0.8, midiHz(m)], [d!, midiHz(m) * 0.94]], 7, 0.006), huelle: bogen(d!, 0.03, 0.12),
      })),
      { quelle: 'rauschen' as const, ab: ab!, dauer: d!, laut: 0.35, huelle: bogen(d!, 0.02, 0.15), filter: { art: 'bandpass' as const, q: 1, bahn: [[0, 2600], [d!, 2100]] as Bahn } },
    ]),
  },
  automat: {
    stufe: 'mittel', wichtig: 3, pause: 1,
    // Zwei Sekunden Kurbel und Blinken: Das Alien soll hören, wo man steht.
    baue: (r) => {
      const kurbel: [number, number][] = [];
      for (let t = 0; t < 1.85; t += 0.085) kurbel.push([t + r() * 0.01, 0.6 + r() * 0.4]);
      const blink = [0.2, 0.65, 1.1, 1.55].map((t) => [t, 1] as const);
      return [
        { quelle: 'rauschen', ab: 0, dauer: 2, laut: 1, huelle: schlaege(kurbel, 0.045, 2), filter: { art: 'bandpass', q: 2, bahn: [[0, 1300], [2, 1700]] } },
        { quelle: 'square', ab: 0, dauer: 2, laut: 0.35, hoehe: [[0, 210], [2, 240]], huelle: schlaege(kurbel, 0.05, 2), filter: { art: 'bandpass', q: 1.5, bahn: [[0, 700], [2, 900]] } },
        { quelle: 'triangle', ab: 0, dauer: 2, laut: 0.5, hoehe: [[0, midiHz(88)], [2, midiHz(88)]], huelle: schlaege(blink, 0.16, 2) },
      ];
    },
  },
  teil_faellt: {
    stufe: 'mittel', wichtig: 3, pause: 0.12,
    baue: (r) => {
      const h = streue(r, 620, 0.12);
      return [klack(h, 0, 1, 0.1), zisch('bandpass', 1800, 900, 0.9, 0.07, 0.7), klack(h * 1.2, 0.15, 0.55, 0.08), klack(h * 1.35, 0.25, 0.3, 0.06)];
    },
  },

  // ------------------------------------------------------------ Teile und Bauen
  teil_nehmen: {
    stufe: 'leise', wichtig: 2, pause: 0.06,
    baue: (r) => { const m = 76 + Math.floor(r() * 3); return [zisch('bandpass', 1200, 2400, 0.9, 0.09, 0.5, 0, 0.02), kalimba(m, 0.03, 0.12, 0.8), kalimba(m + 7, 0.09, 0.2)]; },
  },
  knopf: {
    stufe: 'leise', wichtig: 2, pause: 0.05,
    baue: (r) => { const h = streue(r, 2100, 0.05); return [perk('sine', h, h, 0.12, 0.8), perk('sine', h * 1.5, h * 1.5, 0.22, 1, 0.06)]; },
  },
  teil_ablegen: {
    stufe: 'leise', wichtig: 1, pause: 0.08,
    baue: (r) => { const h = streue(r, 380, 0.12); return [klack(h, 0, 1, 0.09), zisch('lowpass', 1500, 500, 0.7, 0.08, 0.6)]; },
  },
  teil_einlegen: {
    stufe: 'mittel', wichtig: 3, pause: 0.08,
    // Rastet ein: Schieben, dann Klick.
    baue: (r) => [zisch('bandpass', 700, 1500, 1, 0.1, 0.5, 0, 0.06), klack(streue(r, 780, 0.06), 0.1, 1, 0.08), perk('square', 1700, 1500, 0.03, 0.3, 0.1, { art: 'bandpass', q: 2, bahn: [[0, 2300], [0.03, 2000]] }), kalimba(72, 0.12, 0.22, 0.45)],
  },
  baustelle: {
    stufe: 'leise', wichtig: 2, pause: 0.2,
    // Papier wird aufgefaltet, der Bleistift zieht zwei Striche.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.3, laut: 1, huelle: ruckeln(r, 0.3, 4), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 2200], [0.3, 3200]] } },
      zisch('bandpass', 1900, 2500, 2.5, 0.1, 0.8, 0.32, 0.04), zisch('bandpass', 2500, 1800, 2.5, 0.1, 0.8, 0.45, 0.04),
    ],
  },
  haemmern: {
    stufe: 'mittel', wichtig: 2, pause: 0.42,
    baue: (r) => {
      const h = streue(r, 560, 0.1);
      return [0, 0.22].flatMap((ab, i) => [klack(h * (1 + i * 0.12), ab, 1 - i * 0.2, 0.09), perk('square', 2400, 2100, 0.025, 0.3, ab, { art: 'bandpass', q: 2, bahn: [[0, 2600], [0.025, 2300]] })]);
    },
  },
  bauwerk_fertig: {
    stufe: 'laut', wichtig: 4, pause: 0.3,
    baue: () => [...plumps(190, 0.16, 0.6), kalimba(72, 0.08, 0.35, 0.8), kalimba(76, 0.17, 0.35, 0.9), kalimba(79, 0.26, 0.4, 0.9), kalimba(84, 0.36, 0.7)],
  },
  leiter: {
    stufe: 'leise', wichtig: 1, pause: 0.26,
    baue: (r) => { const h = streue(r, 440, 0.12); return [klack(h, 0, 1, 0.08), klack(h * 1.22, 0.14, 0.8, 0.07), zisch('bandpass', 1300, 800, 1, 0.05, 0.5)]; },
  },
  seil: {
    stufe: 'leise', wichtig: 1, pause: 0.4,
    // Der Strick knarzt unter dem Gewicht.
    baue: (r) => { const h = streue(r, 210, 0.12); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.3, laut: 0.8, hoehe: [[0, h], [0.15, h * 1.25], [0.3, h * 1.05]], huelle: ruckeln(r, 0.3, 5), filter: { art: 'bandpass', q: 4, bahn: [[0, 900], [0.3, 1200]] } },
      zisch('bandpass', 1500, 2200, 1, 0.16, 0.6, 0.12, 0.06),
    ]; },
  },
  feder: {
    stufe: 'mittel', wichtig: 3, pause: 0.3,
    // Boing: Der Ton schnellt sofort hoch und eiert dann abwärts aus.
    baue: (r) => { const h = streue(r, 300, 0.05); return [
      { quelle: 'triangle', ab: 0, dauer: 0.6, laut: 1, hoehe: beben([[0, h], [0.05, h * 2.3], [0.6, h * 1.4]], 17, 0.13), huelle: bogen(0.6, 0.004, 0.5) },
      { quelle: 'sawtooth', ab: 0, dauer: 0.35, laut: 0.35, hoehe: beben([[0, h * 2], [0.05, h * 4.6], [0.35, h * 3.2]], 17, 0.13), huelle: bogen(0.35, 0.004, 0.3), filter: { art: 'bandpass', q: 1.5, bahn: [[0, 1400], [0.35, 1100]] } },
      klack(700, 0, 0.6, 0.05),
    ]; },
  },
  ballon: {
    stufe: 'mittel', wichtig: 3, pause: 0.8,
    // Gummi quietscht, dann trägt die Luft.
    baue: (r) => [
      { quelle: 'sawtooth', ab: 0, dauer: 0.26, laut: 0.6, hoehe: [[0, 620], [0.1, 880], [0.26, 700]], huelle: ruckeln(r, 0.26, 4), filter: { art: 'bandpass', q: 3, bahn: [[0, 1500], [0.26, 1900]] } },
      { quelle: 'rauschen', ab: 0.2, dauer: 0.9, laut: 0.8, huelle: [[0, 0], [0.3, 1], [0.9, 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 900], [0.9, 600]] } },
      { quelle: 'sine', ab: 0.2, dauer: 0.8, laut: 0.35, hoehe: beben([[0, 520], [0.8, 440]], 3, 0.03), huelle: bogen(0.8, 0.2, 0.5) },
    ],
  },
  blinklampe: {
    stufe: 'laut', wichtig: 5, pause: 1,
    // Blitz wie an einer alten Kamera: harter Klick, heller Schein, der abfällt.
    baue: () => [
      zisch('highpass', 2600, 1800, 0.7, 0.09, 1),
      perk('square', 2300, 1900, 0.5, 0.35, 0.01, { art: 'lowpass', q: 1, bahn: [[0, 5200], [0.5, 1500]] }),
      perk('triangle', midiHz(91), midiHz(86), 0.7, 0.8, 0.01),
    ],
  },
  dach_haelt: {
    stufe: 'laut', wichtig: 4, pause: 0.3,
    baue: (r) => [...plumps(210, 0.22, 1), { quelle: 'rauschen', ab: 0.05, dauer: 0.32, laut: 0.7, huelle: ruckeln(r, 0.32, 5), filter: { art: 'bandpass', q: 1, bahn: [[0, 1700], [0.32, 1000]] } }],
  },
  wackeln: {
    stufe: 'mittel', wichtig: 3, pause: 0.38,
    // Das Bauwerk ächzt, solange das Alien daran zieht. Wiederholt sich lückenlos.
    baue: (r) => { const h = streue(r, 180, 0.08); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.4, laut: 0.8, hoehe: [[0, h], [0.12, h * 1.35], [0.25, h * 0.95], [0.4, h * 1.2]], huelle: ruckeln(r, 0.4, 4), filter: { art: 'bandpass', q: 3, bahn: [[0, 750], [0.4, 950]] } },
      klack(streue(r, 480, 0.1), 0.1, 0.5), klack(streue(r, 540, 0.1), 0.28, 0.5),
    ]; },
  },
  abriss: {
    stufe: 'laut', wichtig: 4, pause: 0.3,
    // Pappe reißt, die Teile prasseln nach.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.35, laut: 1, huelle: ruckeln(r, 0.35, 7, 0.4), filter: { art: 'bandpass', q: 0.6, bahn: [[0, 2600], [0.35, 1200]] } },
      ...plumps(160, 0.3, 0.7, 0.28), klack(streue(r, 520, 0.1), 0.42, 0.6, 0.09), klack(streue(r, 640, 0.1), 0.55, 0.5, 0.08), klack(streue(r, 580, 0.1), 0.7, 0.35, 0.08),
    ],
  },

  // ------------------------------------------------------------ Die Hand
  griff_anlauf: {
    stufe: 'vorn', wichtig: WICHTIG_ANLAUF, pause: 0.4, hoehe: 4,
    /**
     * Steigt anderthalb Oktaven, ist nach 15 ms da und bricht genau in dem Augenblick ab, in dem die Hand zupackt.
     * Der Ton liegt zwischen 600 und 1900 Hz: Dort gibt jedes Handy ihn wieder, und dort lässt die Musik ihm Platz.
     */
    baue: (_r, dauer = ANLAUF_S) => {
      const d = Math.min(1.5, Math.max(0.2, dauer));
      const huelle: Bahn = [[0, 0], [0.015, 0.7], [d * 0.6, 0.85], [d - 0.03, 1], [d, 0]];
      return [
        { quelle: 'sawtooth', ab: 0, dauer: d, laut: 0.8, hoehe: [[0, 620], [d, 1860]], huelle, filter: { art: 'lowpass', q: 1, bahn: [[0, 2400], [d, 5600]] } },
        { quelle: 'triangle', ab: 0, dauer: d, laut: 0.8, hoehe: [[0, 626], [d, 1880]], huelle },
        { quelle: 'rauschen', ab: 0, dauer: d, laut: 0.5, huelle: [[0, 0], [d - 0.03, 1], [d, 0]], filter: { art: 'bandpass', q: 1.2, bahn: [[0, 900], [d, 4200]] } },
      ];
    },
  },
  fehlgriff: {
    stufe: 'mittel', wichtig: 4, pause: 0.3,
    // Große Hand klatscht auf Pappe, dann ein fallendes „Hm“.
    baue: (r) => [
      ...plumps(streue(r, 190, 0.06), 0.2, 0.7), zisch('bandpass', 1700, 800, 0.8, 0.12, 1),
      perk('triangle', midiHz(74), midiHz(66), 0.3, 0.6, 0.2),
    ],
  },
  gegriffen: {
    stufe: 'laut', wichtig: 5, pause: 0.4,
    // Zack und ab nach oben: kurzer Schnapper, dann zwei fallende Töne.
    baue: () => [
      zisch('bandpass', 2400, 800, 0.9, 0.09, 0.9), ...plumps(200, 0.14, 0.9),
      blaeser(70, 0.12, 0.2, 0.5), blaeser(63, 0.32, 0.45, 0.6, 1),
    ],
  },
  entwischt: {
    stufe: 'mittel', wichtig: 4, pause: 0.3,
    baue: () => [
      { quelle: 'sine', ab: 0, dauer: 0.16, laut: 0.9, hoehe: [[0, 500], [0.16, 1500]], huelle: bogen(0.16, 0.01, 0.06) },
      kalimba(79, 0.16, 0.2, 0.9), kalimba(84, 0.26, 0.4),
    ],
  },
  zappeln: {
    stufe: 'leise', wichtig: 2, pause: 0.12,
    baue: (r) => [0, 0.08, 0.15].map((ab) => { const h = streue(r, 680, 0.2); return perk('triangle', h, h * (r() < 0.5 ? 1.4 : 0.7), 0.07, 1, ab); }),
  },

  // ------------------------------------------------------------ Glas
  glas_zu: {
    stufe: 'laut', wichtig: 5, pause: 0.4,
    // Der Deckel schlägt auf und schraubt sich zu.
    baue: (r) => [
      ...glas(1180, 0, 0.6, 0.7), ...plumps(260, 0.12, 0.8),
      ...[0.2, 0.34].map((ab) => zisch('bandpass', streue(r, 2300, 0.06), 3000, 3, 0.11, 0.7, ab, 0.04)),
      klack(900, 0.47, 0.8, 0.06),
    ],
  },
  aufschrauben: {
    stufe: 'mittel', wichtig: 3, pause: 0.5,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.38, laut: 1, huelle: ruckeln(r, 0.38, 5), filter: { art: 'bandpass', q: 4, bahn: [[0, 2900], [0.38, 2200]] } },
      perk('sine', streue(r, 1320, 0.04), 1300, 0.25, 0.25, 0.3),
    ],
  },
  befreit: {
    stufe: 'laut', wichtig: 5, pause: 0.4,
    // Plopp, und das Glas singt nach.
    baue: () => [
      { quelle: 'sine', ab: 0, dauer: 0.09, laut: 1, hoehe: [[0, 380], [0.09, 1100]], huelle: bogen(0.09, 0.004, 0.05) },
      perk('sine', 1180, 1175, 0.5, 0.35, 0.05), kalimba(72, 0.1, 0.3), kalimba(79, 0.2, 0.3), kalimba(84, 0.3, 0.6),
    ],
  },
  endgueltig: {
    stufe: 'laut', wichtig: 5, pause: 0.5,
    baue: () => [...glas(880, 0, 0.8, 0.6), blaeser(70, 0.1, 0.3, 0.6), blaeser(67, 0.42, 0.3, 0.6), blaeser(63, 0.74, 0.8, 0.7, 1)],
  },

  // ------------------------------------------------------------ Klopfen und Schütteln
  klopfen: {
    stufe: 'laut', wichtig: 5, pause: 0.5, hoehe: 2,
    // Ein Fingerknöchel, groß wie ein Haus: zwei Schläge, und die Pappe schwingt nach.
    baue: (r) => [
      ...plumps(120, 0.22, 0.7), klack(520, 0, 1, 0.16), zisch('bandpass', 1400, 700, 0.8, 0.1, 0.8),
      ...plumps(110, 0.4, 0.7, 0.24), klack(470, 0.24, 1, 0.18), { quelle: 'rauschen', ab: 0.3, dauer: 0.45, laut: 0.7, huelle: ruckeln(r, 0.45, 6), filter: { art: 'bandpass', q: 1, bahn: [[0, 1100], [0.45, 600]] } },
    ],
  },
  schuetteln_warnung: {
    stufe: 'vorn', wichtig: 5, pause: 1.2,
    // Anderthalb Sekunden: Der Karton knarrt immer schneller. Tiefer als der Anlauf der Hand, damit man beide unterscheidet.
    baue: (r) => {
      const folge: [number, number][] = [];
      for (let t = 0, schritt = 0.2; t < 1.42; t += schritt, schritt = Math.max(0.06, schritt * 0.86)) folge.push([t, 0.55 + (t / 1.5) * 0.45]);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 1.5, laut: 1, hoehe: [[0, 110], [1.5, 220]], huelle: [[0, 0], [0.05, 0.5], [1.44, 1], [1.5, 0]], filter: { art: 'bandpass', q: 1.5, bahn: [[0, 450], [1.5, 1000]] } },
        { quelle: 'triangle', ab: 0, dauer: 1.5, laut: 0.55, hoehe: [[0, streue(r, 400, 0.04)], [1.5, 560]], huelle: schlaege(folge, 0.055, 1.5) },
        { quelle: 'rauschen', ab: 0, dauer: 1.5, laut: 0.35, huelle: schlaege(folge, 0.045, 1.5), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1300], [1.5, 2000]] } },
      ];
    },
  },
  schuetteln: {
    stufe: 'laut', wichtig: 5, pause: 1.5,
    // Hin und her, zwei Sekunden lang: alles im Karton rutscht.
    baue: (r) => {
      const wogen: [number, number][] = [[0, 0]];
      for (let i = 0; i < 8; i += 1) wogen.push([0.06 + i * 0.24, 0.8 + r() * 0.2], [0.2 + i * 0.24, 0.25]);
      wogen.push([2, 0]);
      const stoss = Array.from({ length: 8 }, (_, i) => [0.05 + i * 0.24, 0.7 + r() * 0.3] as const);
      return [
        { quelle: 'rauschen', ab: 0, dauer: 2, laut: 1, huelle: wogen, filter: { art: 'bandpass', q: 0.7, bahn: [[0, 700], [1, 1100], [2, 600]] } },
        { quelle: 'triangle', ab: 0, dauer: 2, laut: 0.9, hoehe: [[0, 210], [2, 180]], huelle: schlaege(stoss, 0.14, 2) },
        { quelle: 'triangle', ab: 0.07, dauer: 1.9, laut: 0.5, hoehe: [[0, streue(r, 560, 0.05)], [1.9, 500]], huelle: schlaege(stoss.slice(0, 7), 0.06, 1.9) },
      ];
    },
  },

  // ------------------------------------------------------------ Bewegung und Ziel
  sprung: {
    stufe: 'leise', wichtig: 1, pause: 0.1,
    baue: (r) => { const h = streue(r, 360, 0.08); return [{ quelle: 'triangle', ab: 0, dauer: 0.13, laut: 1, hoehe: [[0, h], [0.13, h * 1.9]], huelle: bogen(0.13, 0.008, 0.09) }, zisch('bandpass', 800, 1500, 0.8, 0.1, 0.4, 0, 0.03)]; },
  },
  landung: {
    stufe: 'leise', wichtig: 1, pause: 0.1,
    baue: (r) => { const h = streue(r, 230, 0.12); return [...plumps(h, 0.11, 1), klack(h * 2.4, 0.02, 0.35, 0.05)]; },
  },
  entkommen: {
    stufe: 'laut', wichtig: 5, pause: 0.5, mitte: true, imHaus: true,
    // Über den Rand: kurzer Schwung, dann die Freiheit in vier Tönen.
    baue: () => [
      zisch('bandpass', 700, 2200, 0.8, 0.2, 0.6, 0, 0.1),
      kalimba(72, 0.12, 0.3), kalimba(76, 0.21, 0.3), kalimba(81, 0.3, 0.35), kalimba(84, 0.42, 0.9), blaeser(72, 0.42, 0.7, 0.35),
    ],
  },
  endspurt: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Drei gleiche Stöße und eine Glocke: Ab jetzt zählt jede Sekunde.
    baue: () => [blaeser(69, 0, 0.13, 0.6), blaeser(69, 0.17, 0.13, 0.6), blaeser(69, 0.34, 0.13, 0.6), blaeser(76, 0.52, 0.6, 0.7), kalimba(88, 0.52, 0.9, 0.7), kalimba(57, 0.52, 0.6, 0.8)],
  },
  sieg_mensch: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    baue: () => [
      kalimba(67, 0, 0.3), kalimba(72, 0.12, 0.3), kalimba(76, 0.24, 0.3),
      blaeser(79, 0.38, 0.28, 0.5), blaeser(81, 0.68, 0.16, 0.5), blaeser(83, 0.86, 0.16, 0.5), blaeser(84, 1.04, 1.2, 0.6),
      kalimba(76, 1.04, 1, 0.8), kalimba(79, 1.12, 1, 0.8), kalimba(60, 1.04, 1.2, 0.9),
    ],
  },
  niederlage_mensch: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Das Motiv sinkt ab, aber es endet auf Dur: Gleich noch eine Runde.
    baue: () => [
      blaeser(67, 0, 0.34, 0.5), blaeser(64, 0.38, 0.34, 0.5), blaeser(62, 0.76, 0.34, 0.5), blaeser(60, 1.14, 1, 0.5, 0.3),
      kalimba(60, 0, 0.7, 0.45), kalimba(55, 0.76, 0.4, 0.45), kalimba(55, 1.14, 1, 0.5), kalimba(64, 1.3, 0.9, 0.4),
    ],
  },
  sieg_alien: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Gemütlich und satt: Das Alien klatscht den Deckel zu und summt.
    baue: () => {
      const summ = (midi: number, ab: number, dauer: number, laut: number): Schicht => ({ quelle: 'triangle', ab, dauer, laut, hoehe: beben([[0, midiHz(midi)], [dauer, midiHz(midi)]], 4.5, 0.008), huelle: bogen(dauer, 0.05, dauer * 0.5) });
      return [
        summ(60, 0, 0.3, 1), summ(64, 0.26, 0.3, 1), summ(67, 0.52, 0.3, 1), summ(72, 0.8, 0.5, 1), summ(67, 1.26, 0.3, 1), summ(72, 1.52, 1.1, 1),
        summ(48, 0, 0.75, 0.8), summ(53, 0.8, 0.7, 0.8), summ(48, 1.52, 1.1, 0.8), kalimba(76, 1.6, 0.9, 0.5), kalimba(79, 1.72, 0.9, 0.5),
      ];
    },
  },
  niederlage_alien: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Ein langes, enttäuschtes Absinken, die leere Hand tippt noch zweimal auf den Tisch.
    baue: () => [
      { quelle: 'sawtooth', ab: 0, dauer: 1.2, laut: 0.7, hoehe: beben([[0, midiHz(60)], [0.3, midiHz(62)], [1.2, midiHz(50)]], 5, 0.012), huelle: bogen(1.2, 0.06, 0.6), filter: { art: 'lowpass', q: 2, bahn: [[0, 700], [0.35, 1700], [1.2, 450]] } },
      kalimba(55, 0.1, 0.6, 0.6), kalimba(51, 0.7, 0.7, 0.6),
      ...plumps(170, 0.14, 0.9, 1.35), ...plumps(160, 0.18, 0.8, 1.6),
    ],
  },

  // ------------------------------------------------------------ Das Alien muss weg: Etwas im Haus ruft
  ruf_kessel: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Zwei Pfeifen, leicht verstimmt, dazu Dampf. Der Ton ist nach einer Viertelsekunde oben und sackt am Ende ab.
    baue: (r) => {
      const h = streue(r, 2050, 0.02);
      const pfiff = (f: number, laut: number): Schicht => ({
        quelle: 'sine', ab: 0, dauer: 2.6, laut, hoehe: beben([[0, h * f * 0.72], [0.25, h * f], [2.2, h * f * 1.02], [2.6, h * f * 0.8]], 11, 0.012), huelle: [[0, 0], [0.25, 0.6], [0.7, 1], [2.2, 0.9], [2.6, 0]],
      });
      return [pfiff(1, 1), pfiff(1.26, 0.55), { quelle: 'rauschen', ab: 0, dauer: 2.6, laut: 0.5, huelle: [[0, 0], [0.4, 1], [2.2, 0.8], [2.6, 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 3800], [2.6, 5200]] } }];
    },
  },
  ruf_fliege: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Sie kreist dreimal vorbei und setzt sich: Das Summen bricht ab.
    baue: (r) => {
      const h = streue(r, 205, 0.05);
      const bahn: Bahn = [[0, h], [0.35, h * 1.18], [0.7, h * 0.92], [1.05, h * 1.2], [1.45, h * 0.94], [1.8, h * 1.25], [2.3, h * 1.02]];
      const huelle: Bahn = [[0, 0], [0.35, 1], [0.72, 0.25], [1.05, 1], [1.45, 0.25], [1.85, 1], [2.27, 0.7], [2.3, 0]];
      return [1, 1.03].map((f, i): Schicht => ({
        quelle: 'sawtooth', ab: 0, dauer: 2.3, laut: 1 - i * 0.3, hoehe: beben(bahn.map(([t, w]) => [t, w * f] as const), 21, 0.035), huelle, filter: { art: 'bandpass', q: 0.9, bahn: [[0, 900], [0.35, 1700], [0.72, 800], [1.05, 1800], [1.45, 800], [1.85, 1900], [2.3, 1100]] },
      }));
    },
  },
  ruf_suppe: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Dicke Blasen platzen immer dichter, der Deckel klappert, und es zischt auf der heißen Platte.
    baue: (r) => {
      const zeiten = [0, 0.3, 0.55, 0.78, 0.98, 1.16, 1.34, 1.5, 1.66, 1.82, 1.98, 2.14];
      const hoehe: [number, number][] = [], blasen: [number, number][] = [], deckel: [number, number][] = [];
      for (const t of zeiten) {
        const h = streue(r, 300, 0.2);
        // Jede Blase schnappt nach oben weg.
        hoehe.push([t, h], [t + 0.1, h * 2.3], [t + 0.12, h]);
        blasen.push([t, 0.75 + r() * 0.25]);
        if (t > 0.7) deckel.push([t + 0.03, 0.5 + r() * 0.5]);
      }
      hoehe.push([2.4, 300]);
      return [
        { quelle: 'triangle', ab: 0, dauer: 2.4, laut: 1, hoehe, huelle: schlaege(blasen, 0.115, 2.4) },
        { quelle: 'triangle', ab: 0, dauer: 2.4, laut: 0.45, hoehe: [[0, 1650], [2.4, 1550]], huelle: schlaege(deckel, 0.07, 2.4) },
        { quelle: 'rauschen', ab: 1.1, dauer: 1.5, laut: 0.55, huelle: [[0, 0], [0.12, 1], [0.6, 0.6], [1.5, 0]], filter: { art: 'bandpass', q: 0.7, bahn: [[0, 5200], [1.5, 3200]] } },
      ];
    },
  },
  ruf_kabel: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Knack, die Sicherung ist raus: Alles sackt ab, dann brummt und flackert das Licht.
    baue: (r) => {
      const flackern: [number, number][] = [[0, 0], [0.02, 1]];
      for (let t = 0.25; t < 1.75; t += 0.22 + r() * 0.12) flackern.push([t, 0.85], [t + 0.02, 0.12], [t + 0.07, 0.12], [t + 0.09, 1]);
      flackern.push([2.1, 0]);
      return [
        zisch('highpass', 2200, 1500, 0.7, 0.06, 1), klack(900, 0, 0.9, 0.05),
        perk('triangle', 720, 110, 0.45, 0.7, 0.04),
        { quelle: 'sawtooth', ab: 0.4, dauer: 2.1, laut: 1, hoehe: [[0, 100], [2.1, 100]], huelle: flackern, filter: { art: 'bandpass', q: 0.8, bahn: [[0, 750], [2.1, 650]] } },
      ];
    },
  },
  ruf_socken: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Drei kurze Pieper und ein langer, darunter läuft die Trommel aus.
    baue: () => {
      const pieper = [[0, 0.17], [0.34, 0.17], [0.68, 0.17], [1.02, 0.6]] as const;
      const trommel = [0, 0.2, 0.42, 0.68, 1, 1.4, 1.9].map((t, i) => [t, 1 - i * 0.11] as const);
      return [
        ...pieper.map(([ab, d]): Schicht => ({ quelle: 'triangle', ab, dauer: d, laut: 0.8, hoehe: [[0, midiHz(91)], [d, midiHz(91)]], huelle: bogen(d, 0.008, 0.03), filter: { art: 'lowpass', q: 0.7, bahn: [[0, 3200], [d, 3200]] } })),
        { quelle: 'rauschen', ab: 0, dauer: 2.2, laut: 0.7, huelle: schlaege(trommel, 0.17, 2.2), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 620], [2.2, 420]] } },
      ];
    },
  },
  aufstehen: {
    stufe: 'mittel', wichtig: 4, pause: 1, mitte: true, imHaus: true,
    // Der Stuhl schrammt zurück, die Hände stützen sich ab.
    baue: (r) => [
      { quelle: 'sawtooth', ab: 0, dauer: 0.45, laut: 0.9, hoehe: [[0, streue(r, 150, 0.06)], [0.45, 118]], huelle: ruckeln(r, 0.45, 6, 0.35), filter: { art: 'bandpass', q: 1.6, bahn: [[0, 900], [0.45, 600]] } },
      ...plumps(180, 0.18, 0.7, 0.36),
    ],
  },
  schritte_weg: {
    stufe: 'mittel', wichtig: 4, pause: 1, mitte: true, imHaus: true,
    // Beginnt nach dem Stuhl. Jeder Schritt ist leiser und dumpfer als der vorige.
    baue: (r) => schritte(r, 0.55, [[0, 1], [0.4, 0.62], [0.8, 0.36], [1.2, 0.18]], 1.55, [1100, 380]),
  },
  schritte_zurueck: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true, imHaus: true,
    // Zweieinhalb Sekunden Warnung: Es stapft heran, immer lauter und heller, und zuletzt klirrt das Glas auf dem Tisch mit.
    baue: (r) => [
      ...schritte(r, 0, [[0, 0.16], [0.5, 0.3], [0.98, 0.5], [1.44, 0.75], [1.88, 1]], 2.2, [420, 1500]),
      { quelle: 'sine', ab: 1.02, dauer: 1.3, laut: 0.3, hoehe: beben([[0, 1750], [1.3, 1720]], 13, 0.02), huelle: schlaege([[0, 0.3], [0.46, 0.6], [0.9, 1]], 0.36, 1.3) },
    ],
  },
  hinsetzen: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true, imHaus: true,
    // Es plumpst auf den Stuhl, der ächzt, und der Karton wackelt nach. Ab jetzt sieht es wieder alles.
    baue: (r) => [
      ...plumps(150, 0.32, 1), klack(430, 0.01, 0.7, 0.14),
      { quelle: 'sawtooth', ab: 0.16, dauer: 0.4, laut: 0.6, hoehe: [[0, streue(r, 210, 0.05)], [0.4, 150]], huelle: ruckeln(r, 0.4, 4), filter: { art: 'bandpass', q: 2, bahn: [[0, 900], [0.4, 600]] } },
    ],
  },

  // ------------------------------------------------------------ Das Minispiel, nur für das Alien
  spiel_gut: {
    stufe: 'mittel', wichtig: 4, pause: 0.1, mitte: true, imHaus: true,
    baue: () => [kalimba(79, 0, 0.14, 0.8), kalimba(86, 0.07, 0.3)],
  },
  spiel_fehler: {
    stufe: 'mittel', wichtig: 4, pause: 0.3, mitte: true, imHaus: true,
    // Zwei tiefe, stumpfe Töne. Er sagt „noch mal“, nicht „verloren“.
    baue: () => [[0, 0.12, 65], [0.16, 0.26, 61]].map(([ab, d, m]): Schicht => ({
      quelle: 'square', ab: ab!, dauer: d!, laut: 0.8, hoehe: [[0, midiHz(m!)], [d!, midiHz(m!) * 0.95]], huelle: bogen(d!, 0.006, 0.06), filter: { art: 'lowpass', q: 0.9, bahn: [[0, 1800], [d!, 1100]] },
    })),
  },
  spiel_geschafft: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true, imHaus: true,
    baue: () => [kalimba(72, 0, 0.25, 0.8), kalimba(76, 0.08, 0.25, 0.8), kalimba(79, 0.16, 0.3, 0.9), kalimba(84, 0.26, 0.7), perk('sine', midiHz(96), midiHz(96), 0.6, 0.4, 0.3)],
  },
};
