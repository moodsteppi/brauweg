/**
 * Die Klänge der Fangjagd als Rezepte aus schicht.ts.
 *
 * Alles im Haus klingt nach Bastelkram: Pappe, Holz, Blech, Glas. Ein Handy gibt unter 350 Hz fast nichts
 * wieder, deshalb hat auch jeder dumpfe Schlag einen Anteil in den Mitten.
 *
 * Eine Regel hält das Ganze zusammen: **Ein langes, lautes Ansteigen gehört allein der Hand** (griff_anlauf). Alles andere fällt, klappert oder steigt nur kurz. Wer etwas ergänzt, das
 * länger als 0,3 s ansteigt, nimmt der Hand ihre Warnung. Gemeint ist die Tonhöhe: Die Schritte des Rückwegs werden
 * lauter, bleiben aber einzelne, tiefe Schläge.
 *
 * Was `horch_` heißt, hört nur das Alien, von jemandem, den es nicht sieht. Diese Klänge sind dumpf, denn sie kommen von
 * weit her, und unterscheiden sich im Rhythmus: Den erkennt man auch dann noch, wenn die Klangfarbe im Lärm untergeht.
 */
import { ALIEN, DINGWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { beben, bogen, midiHz, perk, streue, zisch, type Bahn, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';

export const KLANGNAMEN = [
  'dielen', 'klappe', 'gitter',
  'nesteln', 'knack_gut', 'knack_fehler', 'riegel', 'schluessel', 'schluessel_alle', 'ausgang_offen',
  'horch_schritte', 'horch_poltern', 'horch_ruetteln', 'horch_scheppern', 'horch_knacken', 'horch_fluestern',
  'moebel_hoch', 'moebel_hin', 'karton_hoch', 'karton_hin', 'weggeweht',
  'griff_anlauf', 'fehlgriff', 'gegriffen', 'entwischt', 'zappeln', 'glas_zu', 'aufschrauben', 'befreit',
  'sprung', 'landung', 'bekleckst', 'entkommen', 'endspurt',
  'sieg_mensch', 'niederlage_mensch', 'sieg_alien', 'niederlage_alien',
  'ruf_kessel', 'ruf_fliege', 'ruf_suppe', 'ruf_kabel', 'ruf_socken', 'aufstehen', 'schritte_weg', 'schritte_zurueck', 'hinsetzen',
  'spiel_gut', 'spiel_fehler', 'spiel_geschafft',
] as const;
export type Klangname = (typeof KLANGNAMEN)[number];

/** `vorn` ist der Warnung vorbehalten, der man ausweichen muss. */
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
  /** Nachrichten an den Spieler kommen aus der Mitte, alles andere aus dem Haus. */
  mitte?: boolean;
  /** Auch für das Alien zu hören, während es weg ist. Alles ohne dieses Feld verriete ihm etwas aus dem Haus. */
  imHaus?: true;
  /**
   * Nur bis so weit (m) zu hören, ohne Angabe im ganzen Haus. Für das Kleinzeug, das eine einzelne Figur von sich gibt: Ohne
   * Grenze klickte das Schloss am anderen Ende so laut wie das eigene, und man hielte dessen Fehler für seinen.
   */
  reicht?: number;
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
/** Dünnes Blech: zwei schiefe Töne und ein Rasseln im selben Schlagmuster. `hell` öffnet das Rasseln oder dämpft es. */
function blech(hz: number, folge: readonly (readonly [number, number])[], kurz: number, dauer: number, hell: number, ab = 0): Schicht[] {
  const huelle = schlaege(folge, kurz, dauer);
  return [
    { quelle: 'square', ab, dauer, laut: 0.5, hoehe: [[0, hz], [dauer, hz * 0.97]], huelle, filter: { art: 'lowpass', q: 0.8, bahn: [[0, hell], [dauer, hell * 0.8]] } },
    { quelle: 'triangle', ab, dauer, laut: 0.7, hoehe: [[0, hz * 1.58], [dauer, hz * 1.55]], huelle },
    { quelle: 'rauschen', ab, dauer, laut: 0.7, huelle: schlaege(folge, kurz * 0.6, dauer), filter: { art: 'bandpass', q: 1.4, bahn: [[0, hell], [dauer, hell * 0.85]] } },
  ];
}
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

/** So lange (s) lässt das Bild ein Ding aus der Hand herunter (HEBEN in modelle/dinge.ts). Früher darf es nicht rumsen. */
const AUFSCHLAG = 0.27;

// ---------------------------------------------------------------- Klänge

export const KLAENGE: Record<Klangname, Klang> = {
  // ------------------------------------------------------------ Durch das Haus
  dielen: {
    stufe: 'mittel', wichtig: 2, pause: 0.6,
    // Das lose Brett klappert, dann schabt es zur Seite.
    baue: (r) => { const h = streue(r, 340, 0.08); return [
      klack(h, 0, 1, 0.1), klack(h * 1.18, 0.13, 0.8, 0.09),
      { quelle: 'rauschen', ab: 0.24, dauer: 0.4, laut: 0.8, huelle: ruckeln(r, 0.4, 5), filter: { art: 'bandpass', q: 1, bahn: [[0, 800], [0.4, 1300]] } },
      ...plumps(streue(r, 200, 0.06), 0.16, 0.5, 0.62),
    ]; },
  },
  klappe: {
    stufe: 'mittel', wichtig: 3, pause: 0.6,
    // Die Klappe schwingt nach und schlägt dabei immer leiser an.
    baue: (r) => {
      const folge = [[0, 1], [0.17, 0.7], [0.32, 0.45], [0.45, 0.28]] as const, h = streue(r, 520, 0.06);
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.6, laut: 1, hoehe: [[0, h], [0.6, h * 0.94]], huelle: schlaege(folge, 0.09, 0.6) },
        { quelle: 'rauschen', ab: 0, dauer: 0.6, laut: 0.8, huelle: schlaege(folge, 0.05, 0.6), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1700], [0.6, 1400]] } },
      ];
    },
  },
  gitter: {
    stufe: 'mittel', wichtig: 3, pause: 0.6,
    // Das Lüftungsgitter scheppert in seinem Rahmen, während man sich an den Lamellen vorbeischiebt.
    baue: (r) => [
      ...blech(streue(r, 430, 0.06), [[0, 1], [0.19, 0.55], [0.4, 0.75], [0.6, 0.35]], 0.17, 0.8, 2400),
      { quelle: 'rauschen', ab: 0.08, dauer: 0.6, laut: 0.45, huelle: ruckeln(r, 0.6, 9, 0.1), filter: { art: 'bandpass', q: 2.5, bahn: [[0, 1700], [0.6, 2700]] } },
    ],
  },

  // ------------------------------------------------------------ Schlösser knacken
  nesteln: {
    stufe: 'leise', wichtig: 1, pause: 0.56, reicht: 14,
    // Der Bügel tickt gegen das Schloss, solange jemand daran arbeitet. Karg, denn darüber liegen die Klicks des Spiels.
    baue: (r) => {
      const folge = [0, 0.13, 0.36].map((t) => [t + r() * 0.05, 0.5 + r() * 0.5] as const), h = streue(r, 980, 0.08);
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.55, laut: 0.8, hoehe: [[0, h], [0.55, h * 0.96]], huelle: schlaege(folge, 0.05, 0.55) },
        { quelle: 'rauschen', ab: 0, dauer: 0.55, laut: 0.9, huelle: schlaege(folge, 0.035, 0.55), filter: { art: 'bandpass', q: 2, bahn: [[0, 3000], [0.55, 2600]] } },
      ];
    },
  },
  knack_gut: {
    stufe: 'leise', wichtig: 3, pause: 0.05, reicht: 16,
    // Ein Stift rastet ein. Kommt am Hebel bis zu achtmal je Sekunde, deshalb kurz und unten herum satt statt spitz.
    baue: (r) => { const h = streue(r, 560, 0.05); return [klack(h, 0, 1, 0.055), perk('sine', h * 0.62, h * 0.45, 0.07, 0.7), zisch('bandpass', 2400, 1700, 1, 0.018, 0.5)]; },
  },
  knack_fehler: {
    stufe: 'mittel', wichtig: 4, pause: 0.1, reicht: 20,
    // Abgerutscht: Das Schloss schlägt gegen das Blech und zappelt nach. Der fallende Ton sagt auch dem, der nicht hinsieht: falsch.
    baue: (r) => [...blech(streue(r, 690, 0.05), [[0, 1], [0.08, 0.7], [0.15, 0.4]], 0.065, 0.24, 3400), perk('triangle', 480, 290, 0.2, 0.6)],
  },
  riegel: {
    stufe: 'laut', wichtig: 5, pause: 0.1,
    // Der Bügel schnappt auf, zwei Töne freuen sich, und das Schloss schlägt unten auf: Am Bild fällt es knapp eine halbe Sekunde.
    baue: (r) => [
      klack(1150, 0, 0.9, 0.05), zisch('bandpass', 3200, 2200, 1.2, 0.04, 0.8), kalimba(76, 0.03, 0.22, 0.9), kalimba(81, 0.12, 0.3),
      ...blech(streue(r, 520, 0.04), [[0, 0.8], [0.12, 0.35]], 0.1, 0.24, 2600, 0.42),
    ],
  },
  schluessel: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // Es funkelt aus dem Kästchen. Der letzte Riegel springt im selben Augenblick auf: Erst schnappt er, dann führt das hier seine
    // zwei Töne weiter.
    baue: () => [kalimba(84, 0.24, 0.2, 0.8), kalimba(88, 0.31, 0.2, 0.9), kalimba(91, 0.38, 0.2, 0.9), kalimba(96, 0.45, 0.5), perk('sine', midiHz(103), midiHz(103), 0.35, 0.3, 0.56)],
  },
  schluessel_alle: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true,
    // Der letzte, der noch fehlte. Eine Nachricht an alle, gleich wo sie stecken: Jetzt gehen die Ausgänge.
    baue: () => [
      kalimba(84, 0.24, 0.18, 0.8), kalimba(88, 0.31, 0.18, 0.9), kalimba(91, 0.38, 0.18, 0.9), kalimba(96, 0.45, 0.2),
      blaeser(72, 0.6, 0.16, 0.5), blaeser(76, 0.6, 0.16, 0.45), blaeser(79, 0.8, 0.7, 0.5), blaeser(84, 0.8, 0.7, 0.45), kalimba(96, 0.8, 0.7, 0.8), perk('sine', midiHz(103), midiHz(103), 0.5, 0.3, 0.92),
    ],
  },
  ausgang_offen: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    baue: () => [...plumps(190, 0.16, 0.6), kalimba(72, 0.08, 0.35, 0.8), kalimba(76, 0.17, 0.35, 0.9), kalimba(79, 0.26, 0.4, 0.9), kalimba(84, 0.36, 0.7)],
  },

  // ------------------------------------------------------------ Was das Alien von weitem hört
  // Ohne Pause: Wie oft, regelt der Server, und zwei Leute zugleich sind zwei Spuren in verschiedene Richtungen.
  horch_schritte: {
    stufe: 'mittel', wichtig: 4, pause: 0,
    // Vier schnelle, kleine Füße.
    baue: (r) => {
      const folge = [0, 0.13, 0.27, 0.4].map((t) => [t + r() * 0.012, 0.75 + r() * 0.25] as const), h = streue(r, 400, 0.06);
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.55, laut: 1, hoehe: [[0, h], [0.55, h * 0.95]], huelle: schlaege(folge, 0.09, 0.55) },
        { quelle: 'rauschen', ab: 0, dauer: 0.55, laut: 0.6, huelle: schlaege(folge, 0.06, 0.55), filter: { art: 'lowpass', q: 0.8, bahn: [[0, 1400], [0.55, 1200]] } },
      ];
    },
  },
  horch_poltern: {
    stufe: 'mittel', wichtig: 4, pause: 0,
    baue: (r) => [...plumps(streue(r, 230, 0.06), 0.18, 1), klack(streue(r, 540, 0.08), 0.02, 0.5, 0.08), ...plumps(streue(r, 260, 0.06), 0.13, 0.5, 0.2)],
  },
  horch_ruetteln: {
    stufe: 'mittel', wichtig: 4, pause: 0,
    // Zweimal kurz und schnell geschüttelt: Da nestelt jemand an einem Schloss.
    baue: (r) => {
      const folge = [0, 0.055, 0.11, 0.165, 0.36, 0.415, 0.47, 0.525].map((t, i) => [t, (i % 2 ? 0.65 : 0.9) + r() * 0.1] as const), h = streue(r, 640, 0.06);
      return [
        { quelle: 'square', ab: 0, dauer: 0.62, laut: 0.6, hoehe: [[0, h], [0.62, h * 0.96]], huelle: schlaege(folge, 0.05, 0.62), filter: { art: 'lowpass', q: 0.8, bahn: [[0, 1100], [0.62, 1000]] } },
        { quelle: 'rauschen', ab: 0, dauer: 0.62, laut: 0.7, huelle: schlaege(folge, 0.04, 0.62), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1500], [0.62, 1300]] } },
      ];
    },
  },
  horch_scheppern: {
    stufe: 'laut', wichtig: 5, pause: 0,
    // Blech fällt hin und trudelt immer schneller aus. Lauter als die anderen: Wer sich vertut, hat sich verraten.
    baue: (r) => blech(streue(r, 470, 0.05), [[0, 1], [0.2, 0.75], [0.35, 0.6], [0.46, 0.45], [0.54, 0.35], [0.6, 0.25]], 0.058, 0.68, 1700),
  },
  horch_knacken: {
    stufe: 'mittel', wichtig: 5, pause: 0,
    // Ein trockener Knacks, eine Lücke, dann schlägt das Schloss dumpf auf.
    baue: (r) => [klack(streue(r, 880, 0.05), 0, 1, 0.06), zisch('bandpass', 1700, 1100, 0.9, 0.05, 1), ...plumps(streue(r, 210, 0.05), 0.2, 0.8, 0.42), klack(streue(r, 470, 0.05), 0.43, 0.5, 0.1)],
  },
  horch_fluestern: {
    stufe: 'mittel', wichtig: 5, pause: 0,
    /**
     * Drei gehauchte Silben mit einem s am Ende. Es kommt in dem Augenblick, in dem das Alien sich setzt, und wartet deshalb, bis der
     * Stuhl still ist; mehrere Stimmen setzen verschieden spät ein, sonst rauschte es bloß.
     */
    baue: (r) => {
      const ab = 0.6 + r() * 0.5, h = streue(r, 1, 0.18);
      return [
        { quelle: 'rauschen', ab, dauer: 0.85, laut: 1, huelle: [[0, 0], [0.05, 0.9], [0.17, 0.25], [0.22, 0.06], [0.28, 1], [0.42, 0.3], [0.48, 0.06], [0.54, 0.8], [0.85, 0]], filter: { art: 'bandpass', q: 2.6, bahn: [[0, 1150 * h], [0.17, 1900 * h], [0.28, 950 * h], [0.42, 1500 * h], [0.54, 2100 * h], [0.85, 1300 * h]] } },
        { quelle: 'rauschen', ab: ab + 0.13, dauer: 0.66, laut: 0.4, huelle: [[0, 0], [0.03, 1], [0.09, 0.02], [0.3, 0.02], [0.34, 0.8], [0.4, 0.02], [0.5, 0.02], [0.56, 1], [0.66, 0]], filter: { art: 'bandpass', q: 1.8, bahn: [[0, 3500], [0.66, 3800]] } },
      ];
    },
  },

  // ------------------------------------------------------------ Dinge heben und wegwehen
  moebel_hoch: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Die Beine lösen sich vom Boden, und das Holz ächzt unter seinem eigenen Gewicht.
    baue: (r) => { const h = streue(r, 175, 0.08); return [
      klack(streue(r, 420, 0.06), 0, 0.7, 0.09), klack(streue(r, 500, 0.06), 0.07, 0.5, 0.08),
      { quelle: 'sawtooth', ab: 0.04, dauer: 0.55, laut: 0.9, hoehe: [[0, h], [0.16, h * 1.5], [0.34, h * 1.25], [0.55, h * 1.1]], huelle: ruckeln(r, 0.55, 8, 0.3), filter: { art: 'bandpass', q: 3.5, bahn: [[0, 800], [0.16, 1350], [0.55, 900]] } },
      zisch('bandpass', 700, 1500, 0.8, 0.28, 0.35, 0.06, 0.1),
    ]; },
  },
  moebel_hin: {
    stufe: 'laut', wichtig: 4, pause: 0.2,
    // Das Bild lässt es erst noch herunter. Dann ein Rumms, und das letzte Bein schlägt nach.
    baue: (r) => [
      zisch('bandpass', 1300, 500, 0.8, AUFSCHLAG, 0.3, 0, 0.1),
      perk('triangle', 270, 115, 0.42, 0.7, AUFSCHLAG), zisch('bandpass', 1000, 380, 0.7, 0.3, 0.9, AUFSCHLAG),
      klack(streue(r, 440, 0.05), AUFSCHLAG + 0.02, 0.9, 0.2), klack(streue(r, 520, 0.05), AUFSCHLAG + 0.1, 0.5, 0.11),
    ],
  },
  karton_hoch: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Pappe schabt über den Boden und ist dann in der Luft.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.42, laut: 1, huelle: ruckeln(r, 0.42, 6), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1200], [0.42, 2000]] } },
      klack(streue(r, 390, 0.1), 0.05, 0.5, 0.09),
    ],
  },
  karton_hin: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Hohl und leicht: Der Deckel klappt nach.
    baue: (r) => [
      zisch('bandpass', 1500, 700, 0.8, AUFSCHLAG, 0.25, 0, 0.1),
      ...plumps(streue(r, 215, 0.05), 0.17, 1, AUFSCHLAG), zisch('bandpass', 1500, 900, 1, 0.08, 0.6, AUFSCHLAG + 0.13),
    ],
  },
  weggeweht: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Ein kräftiger Puster, dann raschelt es durch die Luft und landet, wenn auch das Bild landet.
    baue: (r) => {
      const flug = DINGWERTE.flug, blaetter: [number, number][] = [];
      // Ungleiche Abstände: Regelmäßig geknistert klingt es nach Motor.
      for (let t = 0; t < flug - 0.17; t += 0.034 + r() * 0.05) blaetter.push([t, 0.35 + r() * 0.65]);
      return [
        { quelle: 'rauschen', ab: 0, dauer: 0.36, laut: 1, huelle: bogen(0.36, 0.05, 0.22), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 480], [0.09, 1150], [0.36, 600]] } },
        { quelle: 'rauschen', ab: 0.12, dauer: flug - 0.12, laut: 1, huelle: schlaege(blaetter, 0.032, flug - 0.12), filter: { art: 'bandpass', q: 1.1, bahn: [[0, 2600], [flug - 0.12, 3400]] } },
        zisch('bandpass', 2200, 900, 0.8, 0.16, 0.6, flug), klack(streue(r, 340, 0.08), flug, 0.3, 0.07),
      ];
    },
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

  // ------------------------------------------------------------ Bewegung und Ziel
  sprung: {
    stufe: 'leise', wichtig: 1, pause: 0.1, reicht: 24,
    baue: (r) => { const h = streue(r, 360, 0.08); return [{ quelle: 'triangle', ab: 0, dauer: 0.13, laut: 1, hoehe: [[0, h], [0.13, h * 1.9]], huelle: bogen(0.13, 0.008, 0.09) }, zisch('bandpass', 800, 1500, 0.8, 0.1, 0.4, 0, 0.03)]; },
  },
  landung: {
    stufe: 'leise', wichtig: 1, pause: 0.1, reicht: 24,
    baue: (r) => { const h = streue(r, 230, 0.12); return [...plumps(h, 0.11, 1), klack(h * 2.4, 0.02, 0.35, 0.05)]; },
  },
  bekleckst: {
    stufe: 'leise', wichtig: 2, pause: 0.2, reicht: 24,
    // Ein nasser Tritt: Es schmatzt, und ein Tropfen spritzt nach.
    baue: (r) => {
      const h = streue(r, 300, 0.1);
      return [
        { quelle: 'sine', ab: 0, dauer: 0.08, laut: 1, hoehe: [[0, h * 1.6], [0.025, h], [0.08, h * 2.4]], huelle: bogen(0.08, 0.004, 0.05) },
        zisch('bandpass', 1700, 650, 0.9, 0.12, 0.9), { quelle: 'sine', ab: 0.12, dauer: 0.05, laut: 0.5, hoehe: [[0, h * 2.6], [0.05, h * 4.2]], huelle: bogen(0.05, 0.004, 0.03) },
      ];
    },
  },
  entkommen: {
    stufe: 'laut', wichtig: 5, pause: 0.5, mitte: true, imHaus: true,
    // Hinaus: kurzer Schwung, dann die Freiheit in vier Tönen.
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
    // Es plumpst auf den Stuhl, der ächzt, und der Tisch wackelt nach. Ab jetzt sieht es wieder alles.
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
