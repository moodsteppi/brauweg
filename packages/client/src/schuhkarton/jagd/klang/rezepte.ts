/**
 * Die Klänge der Fangjagd als Rezepte aus schicht.ts.
 *
 * Alles im Haus klingt nach Bastelkram: Pappe, Holz, Blech, Glas. Ein Handy gibt unter 350 Hz fast nichts
 * wieder, deshalb hat auch jeder dumpfe Schlag einen Anteil in den Mitten.
 *
 * Eine Regel hält das Ganze zusammen: **Lautes Ansteigen gehört allein der Hand** (griff_anlauf). Sie warnt nur noch einen Wimpernschlag lang, deshalb darf ihr nichts
 * ähnlich sein: Alles andere fällt, klappert, steigt nur einen Tupfer lang oder ist leise. Gemeint ist die Tonhöhe: Auch die Faust holt deshalb mit fallendem
 * Rauschen aus, sonst klänge sie wie ein Griff.
 *
 * Horcht das Alien, hören es alle: Einmal klopft es leise, dann kommt der Schlag, mit dem die große Welle losläuft. Wer das Klopfen hört, hat
 * noch einen Augenblick, um stehen zu bleiben.
 */
import { ALIEN, DINGWERTE, DURCHGANG, HORCHEN, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { beben, bogen, midiHz, perk, streue, zisch, type Bahn, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';

export const KLANGNAMEN = [
  'dielen', 'klappe', 'gitter', 'broeckeln', 'seil', 'rohr_rutscht', 'rolle_rutscht', 'pappe_schlupf',
  'ausgang_entdeckt', 'zugenagelt', 'werkzeug_blinkt', 'werkzeug_geholt',
  'nesteln', 'knack_gut', 'knack_fehler', 'riegel', 'schluessel', 'schluessel_alle', 'ausgang_offen',
  'horchen', 'echo', 'echo_unten', 'scheppern',
  'ente_quietscht', 'diele_knarrt', 'gloeckchen', 'folie_knallt', 'kruemel_knirschen', 'dosen_fallen', 'klavier_klimpert', 'murmeln_rollen', 'laerm', 'streich',
  'moebel_hoch', 'moebel_hin', 'karton_hoch', 'karton_hin', 'weggeweht',
  'schlag_anlauf', 'einschlag', 'holz_bricht', 'pappe_reisst', 'tasse_zerspringt', 'stoff_platzt', 'blech_beult', 'geworfen',
  'griff_anlauf', 'fehlgriff', 'ranken_halten', 'gegriffen', 'entwischt', 'zappeln', 'karton_rein', 'klebeband', 'haustier',
  'sprung', 'landung', 'versteck_laub', 'versteck_papier', 'versteck_pappe', 'versteck_stoff', 'versteck_tasse', 'versteck_moebel', 'klettern', 'bekleckst', 'ausbruch', 'entkommen', 'endspurt',
  'sieg_mensch', 'niederlage_mensch', 'sieg_alien', 'niederlage_alien', 'unentschieden',
  'panne_kessel', 'panne_fliege', 'panne_suppe', 'panne_kabel', 'panne_socken',
  'panne_rohr', 'panne_teller', 'panne_katze', 'panne_muell', 'panne_buecher', 'panne_lampe', 'panne_schalter', 'kessel_pfeift', 'behoben',
  'alien_geht', 'alien_kommt', 'alien_da', 'alien_schritt', 'alien_geist', 'alien_schritt_selbst',
  'spiel_gut', 'spiel_fehler', 'spiel_geschafft',
] as const;
export type Klangname = (typeof KLANGNAMEN)[number];

/** `vorn` ist der Warnung vorbehalten, der man ausweichen muss. */
export const STUFEN = ['leise', 'mittel', 'laut', 'vorn'] as const;
export type Stufe = (typeof STUFEN)[number];

/** Über allem, was sonst klingt (höchstens 5): Der Anlauf bekommt immer Platz und wird nie verdrängt. */
export const WICHTIG_ANLAUF = 6;
/** Anlauf der Hand, wenn das Ereignis keine Länge nennt. */
export const ANLAUF_S = ALIEN.anlauf;

export interface Klang {
  stufe: Stufe;
  /** 1 bis 5, der Anlauf 6. Bei vollem Pult weicht das Kleinere. */
  wichtig: number;
  /** So viele Sekunden nach dem letzten gleichen Klang bleibt ein neuer stumm. Dauerklänge reihen sich damit aneinander. */
  pause: number;
  /** Nachrichten an den Spieler kommen aus der Mitte, alles andere aus dem Haus. */
  mitte?: boolean;
  /** So lange tritt die Musik einen Schritt zurück: für eine Nachricht, die niemand überhören soll. */
  platz?: true;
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
/** Eine Reihe kurzer Schläge in EINER Schicht: [Zeit, Stärke]. Jeder verklingt über `kurz` Sekunden, spätestens mit dem nächsten. */
function schlaege(folge: readonly (readonly [number, number])[], kurz: number, dauer: number): Bahn {
  const punkte: [number, number][] = [[0, 0]];
  folge.forEach(([t, laut], i) => punkte.push([t + 0.002, 0.004], [t + 0.005, laut], [Math.min(t + kurz, folge[i + 1]?.[0] ?? Infinity), 0.004]));
  punkte.push([dauer, 0]);
  return punkte;
}

/** Ein großer Fuß auf Dielen: tief und weich, darüber ein Ächzen des Bodens. `hell` öffnet oder dämpft ihn. */
const stapf = (r: Zufall, hell: number, laut = 1, ab = 0): Schicht[] => {
  const h = streue(r, 175, 0.07);
  return [perk('triangle', h * 2.3, h * 0.8, 0.34, laut, ab), zisch('lowpass', hell, hell * 0.35, 0.8, 0.2, laut * 1.1, ab), perk('sine', h * 0.55, h * 0.36, 0.4, laut * 0.45, ab)];
};
/** Splitter und Krümel, die nachfallen: unregelmäßig, immer leiser. */
function kruemel(r: Zufall, dauer: number, n: number): [number, number][] {
  const folge: [number, number][] = [];
  for (let i = 0; i < n; i += 1) folge.push([((i + r() * 0.6) / n) * (dauer - 0.05), (1 - i / n) ** 1.4 * (0.5 + r() * 0.5)]);
  return folge;
}

/** Ein Bund Schlüssel, dreimal geschüttelt: viele kleine helle Metalltöne, die nicht zueinander passen. */
function schluesselbund(r: Zufall, ab: number): Schicht[] {
  const folge = [[0, 0.8], [0.045, 0.5], [0.085, 0.65], [0.15, 1], [0.195, 0.6], [0.235, 0.7], [0.31, 0.9], [0.35, 0.5]] as const, dauer = 0.55;
  const toene = (hz: number): Bahn => folge.flatMap(([t]) => { const f = streue(r, hz, 0.16); return [[t, f], [t + 0.03, f]] as const; });
  return [
    { quelle: 'triangle', ab, dauer, laut: 1, hoehe: toene(2500), huelle: schlaege(folge, 0.09, dauer) },
    { quelle: 'sine', ab, dauer, laut: 0.8, hoehe: toene(3900), huelle: schlaege(folge, 0.07, dauer) },
    { quelle: 'rauschen', ab, dauer, laut: 0.4, huelle: schlaege(folge, 0.02, dauer), filter: { art: 'highpass', q: 0.8, bahn: [[0, 4200], [dauer, 4600]] } },
  ];
}
/** So lange (s) wartet der Schlüsselbund auf das Schloss davor. */
const HOLT = 0.45;

/** So hoch pfeift der Kessel (Hz), beim ersten Mal und danach gleich, sonst klänge es nach zweien. */
const PFIFF = 2050;
/** So lange (s) lässt das Bild ein Ding aus der Hand herunter (HEBEN in modelle/dinge.ts). Früher darf es nicht rumsen. */
const AUFSCHLAG = 0.27;
/** Und so lange (s) steht der Rand hoch, unter dem jemand hindurchschlüpft (rege() in schlupf.ts). */
const FAELLT_ZU = 0.26;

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
  broeckeln: {
    stufe: 'mittel', wichtig: 3, pause: 0.6,
    // Über die Trümmer: Brocken kippen und rollen, der Schutt rieselt nach.
    baue: (r) => { const folge = kruemel(r, 0.8, 9), h = streue(r, 260, 0.08); return [
      ...plumps(streue(r, 150, 0.06), 0.2, 0.9),
      { quelle: 'triangle', ab: 0.05, dauer: 0.8, laut: 0.9, hoehe: folge.flatMap(([t]) => { const f = streue(r, h * 1.6, 0.3); return [[t, f], [t + 0.03, f * 0.8]] as const; }), huelle: schlaege(folge, 0.07, 0.8) },
      { quelle: 'rauschen', ab: 0.05, dauer: 0.8, laut: 0.8, huelle: ruckeln(r, 0.8, 9, 0.25), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 1500], [0.8, 900]] } },
    ].slice(0, 4) as Schicht[]; },
  },
  seil: {
    stufe: 'mittel', wichtig: 3, pause: 0.6,
    // Der Haken klirrt in der Kante, dann knarrt das Seil, Zug um Zug.
    baue: (r) => [
      perk('triangle', streue(r, 2100, 0.05), 1900, 0.22, 0.6), klack(streue(r, 900, 0.08), 0.02, 0.8, 0.06),
      { quelle: 'sawtooth', ab: 0.2, dauer: 1.1, laut: 0.55, hoehe: [[0, 170], [0.2, 210], [0.4, 165], [0.6, 205], [0.8, 160], [1.1, 190]], huelle: [[0, 0], [0.1, 0.8], [0.28, 0.05], [0.42, 0.9], [0.62, 0.05], [0.8, 0.8], [1.1, 0]], filter: { art: 'bandpass', q: 3, bahn: [[0, 900], [1.1, 1100]] } },
      { quelle: 'rauschen', ab: 0.2, dauer: 1.1, laut: 0.8, huelle: ruckeln(r, 1.1, 5, 0.1), filter: { art: 'bandpass', q: 1, bahn: [[0, 1500], [1.1, 2100]] } },
    ],
  },
  rohr_rutscht: {
    stufe: 'mittel', wichtig: 3, pause: 0.6,
    // Es schmatzt und gluckst, jedes Mal etwas tiefer, und das Blech dröhnt hohl.
    baue: (r) => { const glucks = [[0, 1], [0.16, 0.7], [0.29, 0.9], [0.47, 0.6], [0.6, 0.5]] as const; return [
      { quelle: 'sine', ab: 0, dauer: 0.75, laut: 1, hoehe: glucks.flatMap(([t]) => { const h = streue(r, 360 * (1 - t / 2), 0.08); return [[t, h], [t + 0.07, h * 1.7]] as const; }), huelle: schlaege(glucks, 0.1, 0.75) },
      { quelle: 'rauschen', ab: 0, dauer: 0.8, laut: 0.8, huelle: ruckeln(r, 0.8, 6, 0.15), filter: { art: 'bandpass', q: 2.2, bahn: [[0, 700], [0.8, 1300]] } },
      ...blech(streue(r, 210, 0.05), [[0.05, 0.8], [0.4, 0.5]], 0.25, 0.8, 1200).slice(1, 2),
    ]; },
  },
  rolle_rutscht: {
    stufe: 'mittel', wichtig: 3, pause: 0.3,
    // Durch die Papprolle hinunter: Es saust hohl und wird tiefer, und unten plumpst man heraus.
    baue: (r) => { const h = streue(r, 560, 0.05), unten = DURCHGANG.dauer.bodenloch; return [
      { quelle: 'triangle', ab: 0, dauer: unten, laut: 0.8, hoehe: beben([[0, h], [unten, h * 0.42]], 17, 0.03), huelle: bogen(unten, 0.03, 0.1) },
      { quelle: 'rauschen', ab: 0, dauer: unten, laut: 1, huelle: ruckeln(r, unten, 8, 0.55), filter: { art: 'bandpass', q: 2.4, bahn: [[0, 1900], [unten, 700]] } },
      ...plumps(streue(r, 215, 0.06), 0.16, 1, unten),
    ]; },
  },
  pappe_schlupf: {
    stufe: 'mittel', wichtig: 3, pause: 0.3,
    // Durch das Loch in der Wand gezwängt: Die Pappe schabt und knickt, dann springt man hinunter.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.5, laut: 1, huelle: ruckeln(r, 0.5, 6, 0.15), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1900], [0.5, 1200]] } },
      klack(streue(r, 410, 0.08), 0.12, 0.7, 0.09), klack(streue(r, 340, 0.08), 0.36, 0.8, 0.1), ...plumps(streue(r, 220, 0.06), 0.16, 1, DURCHGANG.dauer.wandloch - 0.06),
    ],
  },

  // Finden
  ausgang_entdeckt: {
    stufe: 'mittel', wichtig: 4, pause: 0.4,
    // Aha! Zwei Töne nach oben, der zweite bleibt fragend stehen: Offen ist hier noch nichts.
    baue: () => [kalimba(74, 0, 0.3, 0.8), kalimba(81, 0.13, 0.6, 0.9), kalimba(86, 0.13, 0.5, 0.4)],
  },
  zugenagelt: {
    stufe: 'mittel', wichtig: 3, pause: 0.4,
    // Zweimal gegen dicke Bretter geklopft. Nichts rührt sich.
    baue: (r) => { const h = streue(r, 210, 0.05); return [...plumps(h * 1.25, 0.13, 1), ...plumps(h * 1.1, 0.15, 0.85, 0.21)]; },
  },
  werkzeug_blinkt: {
    stufe: 'leise', wichtig: 3, pause: 0.4,
    // Metall, das irgendwo im Licht aufblitzt.
    baue: () => [kalimba(91, 0, 0.35, 0.8), kalimba(98, 0.07, 0.5, 0.7)],
  },
  werkzeug_geholt: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // Aufgehoben: Eisen klirrt in der Hand, und zwei Töne sagen, dass es das Richtige war.
    baue: (r) => { const h = streue(r, 1250, 0.05); return [perk('triangle', h, h * 0.97, 0.35, 0.8), perk('sine', h * 1.72, h * 1.7, 0.28, 0.5, 0.05), kalimba(76, 0.16, 0.35, 0.9), kalimba(83, 0.28, 0.6, 1)]; },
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
    // Ein Stift rastet ein. Kommt oft kurz hintereinander, deshalb kurz und unten herum satt statt spitz.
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
    stufe: 'laut', wichtig: 5, pause: 0.3, platz: true,
    // Geschafft, er ist dein! Der letzte Riegel springt im selben Augenblick auf, deshalb wartet das hier, bis dessen Schloss am Boden liegt und
    // die Karte zu ist: Dann klimpert der Schlüsselbund, und drei Bläsertöne sagen, dass es etwas wert war.
    baue: (r) => [...schluesselbund(r, HOLT), blaeser(72, HOLT + 0.42, 0.13, 0.6), blaeser(76, HOLT + 0.56, 0.13, 0.6), blaeser(84, HOLT + 0.7, 0.6, 0.7), kalimba(96, HOLT + 0.7, 0.7, 0.8)],
  },
  schluessel_alle: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true, platz: true,
    // Der letzte, der noch fehlte. Eine Nachricht an alle, gleich wo sie stecken: Jetzt gehen die Ausgänge.
    baue: (r) => [
      ...schluesselbund(r, HOLT), blaeser(72, HOLT + 0.42, 0.13, 0.6), blaeser(76, HOLT + 0.56, 0.13, 0.6), blaeser(79, HOLT + 0.7, 0.13, 0.6),
      blaeser(79, HOLT + 0.9, 0.9, 0.5), blaeser(84, HOLT + 0.9, 0.9, 0.55), kalimba(96, HOLT + 0.9, 0.8, 0.8), perk('sine', midiHz(103), midiHz(103), 0.6, 0.35, HOLT + 1.02),
    ],
  },
  ausgang_offen: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    baue: () => [...plumps(190, 0.16, 0.6), kalimba(72, 0.08, 0.35, 0.8), kalimba(76, 0.17, 0.35, 0.9), kalimba(79, 0.26, 0.4, 0.9), kalimba(84, 0.36, 0.7)],
  },

  // ------------------------------------------------------------ Das Alien horcht
  horchen: {
    stufe: 'laut', wichtig: 5, pause: 1,
    // Einmal mit dem Knöchel auf die Dielen. Dann die flache Hand: ein Schlag, dessen Ton lange und immer tiefer davonläuft wie die Welle über den Boden.
    baue: (r) => {
      const h = streue(r, 620, 0.02), ab = HORCHEN.anlauf;
      return [
        klack(500, 0, 0.75, 0.1),
        { quelle: 'rauschen', ab: 0, dauer: ab, laut: 0.35, huelle: schlaege([[0, 1]], 0.16, ab), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1500], [ab, 900]] } },
        klack(300, ab, 0.9, 0.12),
        { quelle: 'sine', ab, dauer: 1.9, laut: 1, hoehe: beben([[0, h], [0.25, h * 0.86], [1.9, h * 0.52]], 7, 0.012), huelle: [[0, 0], [0.012, 1], [0.35, 0.6], [1.9, 0]] },
        { quelle: 'triangle', ab: ab + 0.02, dauer: 1.4, laut: 0.45, hoehe: [[0, h * 1.5], [1.4, h * 0.8]], huelle: [[0, 0], [0.02, 1], [0.3, 0.45], [1.4, 0]] },
        zisch('bandpass', 2600, 500, 0.8, 1.2, 0.35, ab + 0.03),
      ];
    },
  },
  echo: {
    // Ohne Pause: Zwei Leute zugleich sind zwei Antworten aus verschiedenen Richtungen.
    stufe: 'mittel', wichtig: 5, pause: 0,
    // Die Welle hat jemanden gefunden und kommt zurück: zweimal hell, das zweite Mal schwächer.
    baue: (r) => { const h = streue(r, 1320, 0.04); return [...glas(h, 0, 0.32, 1), ...glas(h * 0.94, 0.17, 0.3, 0.5)]; },
  },
  echo_unten: {
    stufe: 'mittel', wichtig: 5, pause: 0,
    // Unter dem Boden war jemand: Die Erde grollt und rumpelt dreimal nach, und ein dumpfer Ton sagt, dass es eine Antwort ist.
    baue: (r) => {
      const h = streue(r, 210, 0.04), folge = [[0, 1], [0.16, 0.75], [0.33, 0.5]] as const;
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.62, laut: 1, hoehe: [[0, h * 1.3], [0.62, h * 0.8]], huelle: schlaege(folge, 0.15, 0.62) },
        { quelle: 'rauschen', ab: 0, dauer: 0.62, laut: 0.9, huelle: schlaege(folge, 0.13, 0.62), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 900], [0.62, 420]] } },
        perk('sine', 660, 610, 0.3, 0.5, 0.02),
      ];
    },
  },
  scheppern: {
    // Hört nur das Alien, und aus der Mitte: Dass sich jemand am Schloss vertan hat, darf es wissen, wo, muss es erhorchen.
    stufe: 'laut', wichtig: 5, pause: 0.4, mitte: true,
    // Blech fällt hin und trudelt immer schneller aus.
    baue: (r) => blech(streue(r, 470, 0.05), [[0, 1], [0.2, 0.75], [0.35, 0.6], [0.46, 0.45], [0.54, 0.35], [0.6, 0.25]], 0.058, 0.68, 1700),
  },

  // ------------------------------------------------------------ Krachmacher: Menschen hören, was es war, das Alien nur, woher
  ente_quietscht: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Quiiietsch, und beim Loslassen holt sie noch einmal Luft.
    baue: (r) => {
      const h = streue(r, 980, 0.07);
      return ([[0, 0.17, 1, 1.75, 1.3], [0.2, 0.13, 1.5, 1.1, 0.9]] as const).flatMap(([ab, dauer, von, mitte, bis], i): Schicht[] => [
        { quelle: 'sawtooth', ab, dauer, laut: 0.9 - i * 0.3, hoehe: [[0, h * von], [dauer * 0.4, h * mitte], [dauer, h * bis]], huelle: bogen(dauer, 0.012, 0.05), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 1500], [dauer * 0.4, 2700], [dauer, 1800]] } },
        zisch('bandpass', 2400, 1800, 1, dauer, 0.35, ab, 0.02),
      ]);
    },
  },
  diele_knarrt: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Das Holz gibt nach und zieht sich lang, dann knackt es.
    baue: (r) => { const h = streue(r, 210, 0.08); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.5, laut: 1, hoehe: [[0, h], [0.2, h * 1.35], [0.38, h * 1.1], [0.5, h * 1.25]], huelle: ruckeln(r, 0.5, 11, 0.12), filter: { art: 'bandpass', q: 4, bahn: [[0, 950], [0.2, 1500], [0.5, 1050]] } },
      klack(streue(r, 480, 0.06), 0.46, 0.8, 0.09),
    ]; },
  },
  gloeckchen: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Die Schnur zuckt, und alle Glöckchen daran bimmeln durcheinander.
    baue: (r) => {
      const folge = [0, 0.06, 0.13, 0.19, 0.28, 0.36, 0.47, 0.6].map((t, i) => [t, 1 - i * 0.09] as const), h = streue(r, 2150, 0.04), stufen = [1, 1.26, 0.94, 1.5, 1.12, 1.26, 0.94, 1.12];
      return [
        { quelle: 'sine', ab: 0, dauer: 0.95, laut: 1, hoehe: folge.flatMap(([t], i) => [[t, h * stufen[i]!], [t + 0.05, h * stufen[i]!]] as const), huelle: schlaege(folge, 0.3, 0.95) },
        { quelle: 'triangle', ab: 0, dauer: 0.95, laut: 0.4, hoehe: folge.flatMap(([t], i) => [[t, h * 0.62 * stufen[7 - i]!], [t + 0.05, h * 0.62 * stufen[7 - i]!]] as const), huelle: schlaege(folge, 0.12, 0.95) },
      ];
    },
  },
  folie_knallt: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Luftpolster: erst eins, dann eine ganze Reihe.
    baue: (r) => {
      const folge = [0, 0.09, 0.13, 0.2, 0.24, 0.31, 0.42].map((t) => [t + r() * 0.01, 0.6 + r() * 0.4] as const), h = streue(r, 760, 0.08);
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.5, laut: 1, hoehe: folge.flatMap(([t]) => { const f = streue(r, h, 0.2); return [[t, f * 1.6], [t + 0.02, f * 0.7]] as const; }), huelle: schlaege(folge, 0.035, 0.5) },
        { quelle: 'rauschen', ab: 0, dauer: 0.5, laut: 1, huelle: schlaege(folge, 0.022, 0.5), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1900], [0.5, 2300]] } },
      ];
    },
  },
  kruemel_knirschen: {
    stufe: 'mittel', wichtig: 3, pause: 0.2,
    // Cornflakes unter der Sohle.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.36, laut: 1, huelle: ruckeln(r, 0.36, 9, 0.08), filter: { art: 'bandpass', q: 1, bahn: [[0, 2100], [0.36, 3100]] } },
      { quelle: 'triangle', ab: 0, dauer: 0.36, laut: 0.35, hoehe: [[0, 640], [0.36, 520]], huelle: ruckeln(r, 0.36, 9, 0.05) },
    ],
  },
  dosen_fallen: {
    stufe: 'laut', wichtig: 4, pause: 0.3,
    // Der Turm kippt: Eine Dose nach der anderen springt über den Boden, und die letzte rollt aus.
    baue: (r) => {
      const [ton, hell, rassel] = blech(streue(r, 610, 0.05), [[0, 0.7], [0.1, 1], [0.17, 0.75], [0.3, 0.9], [0.38, 0.6], [0.52, 0.7], [0.63, 0.4], [0.78, 0.45], [0.88, 0.25]], 0.075, 1.05, 2700) as [Schicht, Schicht, Schicht];
      return [ton, hell, rassel, { quelle: 'rauschen', ab: 0.6, dauer: 0.7, laut: 0.35, huelle: ruckeln(r, 0.7, 7, 0.35).map(([t, w]) => [t, w * (1 - t)] as const), filter: { art: 'bandpass', q: 2, bahn: [[0, 1300], [0.7, 900]] } }];
    },
  },
  klavier_klimpert: {
    stufe: 'mittel', wichtig: 4, pause: 0.12,
    // Die Klaviermatte aus dem Kinderzimmer: drei Tasten, wie sie gerade unter den Fuß kommen.
    baue: (r) => {
      const leiter = [72, 74, 76, 77, 79, 81, 83, 84], ab = Math.floor(r() * 5), taste = (midi: number, um: number): Schicht =>
        ({ quelle: 'square', ab: um, dauer: 0.24, laut: 0.8, hoehe: [[0, midiHz(midi)], [0.24, midiHz(midi)]], huelle: [[0, 0], [0.008, 1], [0.08, 0.6], [0.24, 0]], filter: { art: 'lowpass', q: 0.9, bahn: [[0, 3200], [0.24, 1500]] } });
      return [taste(leiter[ab]!, 0), taste(leiter[ab + 1 + Math.floor(r() * 2)]!, 0.1), taste(leiter[ab + 3]! - 1, 0.21)];
    },
  },
  murmeln_rollen: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Sie klicken aneinander und kullern in alle Richtungen davon.
    baue: (r) => {
      const klicks: [number, number][] = [0, 0.05, 0.09, 0.17, 0.22, 0.34, 0.43, 0.58, 0.7].map((t, i) => [t, (1 - i * 0.08) * (0.7 + r() * 0.3)]);
      return [
        { quelle: 'sine', ab: 0, dauer: 0.85, laut: 1, hoehe: klicks.flatMap(([t]) => { const f = streue(r, 1900, 0.22); return [[t, f], [t + 0.02, f]] as const; }), huelle: schlaege(klicks, 0.03, 0.85) },
        { quelle: 'rauschen', ab: 0.05, dauer: 0.8, laut: 0.7, huelle: ruckeln(r, 0.8, 14, 0.5).map(([t, w]) => [t, w * (1 - t)] as const), filter: { art: 'bandpass', q: 2.2, bahn: [[0, 1150], [0.8, 700]] } },
      ];
    },
  },
  laerm: {
    stufe: 'laut', wichtig: 5, pause: 0.35,
    // Was das Alien davon hört: irgendwo rumpelt es, dumpf wie durch eine Wand. Was es war, bleibt offen, nur die Seite stimmt.
    baue: (r) => {
      const h = streue(r, 430, 0.05), folge = [[0, 1], [0.13, 0.7], [0.21, 0.85]] as const;
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.42, laut: 1, hoehe: [[0, h * 1.25], [0.42, h * 0.8]], huelle: schlaege(folge, 0.13, 0.42) },
        { quelle: 'rauschen', ab: 0, dauer: 0.42, laut: 1, huelle: schlaege(folge, 0.1, 0.42), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 900], [0.42, 620]] } },
      ];
    },
  },
  streich: {
    stufe: 'laut', wichtig: 5, pause: 0.5,
    // Die Schnur schnalzt, und jemand kichert in sich hinein: Das war Absicht.
    baue: (r) => [
      zisch('bandpass', 1300, 2900, 1.2, 0.1, 0.7, 0, 0.05), klack(streue(r, 880, 0.05), 0.09, 1, 0.07),
      ...[0.24, 0.37, 0.5].map((ab, i): Schicht => ({ quelle: 'triangle', ab, dauer: 0.1, laut: 0.8 - i * 0.12, hoehe: [[0, midiHz(88 - i * 2)], [0.1, midiHz(84 - i * 2)]], huelle: bogen(0.1, 0.008, 0.05) })),
    ],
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

  // ------------------------------------------------------------ Die Faust
  schlag_anlauf: {
    stufe: 'laut', wichtig: 5, pause: 0.3, hoehe: 4,
    // Die Knöchel knacken, dann saust die Luft. Es fällt, statt zu steigen: Steigen heißt, dass die Hand jemanden greift.
    baue: (r) => {
      const folge = [[0, 0.9], [0.07, 0.7], [0.13, 1]] as const, h = streue(r, 720, 0.06), d = SCHLAG.anlauf;
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.2, laut: 0.8, hoehe: [[0, h], [0.2, h * 0.8]], huelle: schlaege(folge, 0.05, 0.2) },
        { quelle: 'rauschen', ab: 0, dauer: 0.2, laut: 0.7, huelle: schlaege(folge, 0.03, 0.2), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 2300], [0.2, 1900]] } },
        { quelle: 'rauschen', ab: 0.12, dauer: d - 0.12, laut: 1, huelle: [[0, 0], [(d - 0.12) * 0.7, 1], [d - 0.12, 0]], filter: { art: 'bandpass', q: 1.1, bahn: [[0, 2100], [d - 0.12, 620]] } },
        { quelle: 'sawtooth', ab: 0.12, dauer: d - 0.12, laut: 0.5, hoehe: [[0, 330], [d - 0.12, 165]], huelle: bogen(d - 0.12, 0.06, 0.08), filter: { art: 'lowpass', q: 1, bahn: [[0, 1300], [d - 0.12, 700]] } },
      ];
    },
  },
  einschlag: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // Ein satter Rumms, danach grollt der Boden noch eine halbe Sekunde. Das Knallen in den Mitten trägt ihn auf dem Handy.
    baue: (r) => {
      const grollen = 0.75;
      return [
        perk('triangle', 520, 84, 0.42, 1), zisch('lowpass', 3000, 420, 0.7, 0.2, 1), perk('sine', 118, 44, 0.6, 0.45),
        { quelle: 'rauschen', ab: 0.1, dauer: grollen, laut: 0.7, huelle: ruckeln(r, grollen, 7, 0.35).map(([t, w]) => [t, w * (1 - (t / grollen) * 0.85)] as const), filter: { art: 'lowpass', q: 0.9, bahn: [[0, 620], [grollen, 240]] } },
      ];
    },
  },
  holz_bricht: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Erst reißt die Platte mit einem Krachen, dann poltern die Bretter.
    baue: (r) => {
      const h = streue(r, 460, 0.08), splitter = kruemel(r, 0.6, 7);
      return [
        zisch('bandpass', 2600, 1100, 0.7, 0.09, 1, 0.02),
        { quelle: 'sawtooth', ab: 0.02, dauer: 0.16, laut: 0.7, hoehe: [[0, h * 1.7], [0.16, h * 0.7]], huelle: ruckeln(r, 0.16, 3, 0.3), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 1700], [0.16, 800]] } },
        { quelle: 'triangle', ab: 0.14, dauer: 0.6, laut: 0.9, hoehe: [[0, h], [0.6, h * 0.82]], huelle: schlaege(splitter, 0.08, 0.6) },
        { quelle: 'rauschen', ab: 0.14, dauer: 0.6, laut: 0.7, huelle: schlaege(splitter, 0.04, 0.6), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1900], [0.6, 1300]] } },
      ];
    },
  },
  pappe_reisst: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Ein langer Riss, erst hell, dann stumpf; am Ende klappt ein Stück um.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0.02, dauer: 0.42, laut: 1, huelle: ruckeln(r, 0.42, 13, 0.3), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 3400], [0.42, 1500]] } },
      ...plumps(streue(r, 230, 0.06), 0.14, 0.7, 0.4),
    ],
  },
  tasse_zerspringt: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Zwei schiefe Töne zerplatzen, und die Scherben klirren auf den Dielen aus.
    baue: (r) => {
      const h = streue(r, 1750, 0.05), scherben = kruemel(r, 0.7, 9);
      return [
        zisch('highpass', 2600, 3600, 0.8, 0.08, 0.9, 0.02), perk('triangle', h, h * 0.97, 0.16, 0.8, 0.02),
        { quelle: 'sine', ab: 0.08, dauer: 0.7, laut: 0.8, hoehe: scherben.flatMap(([t]) => { const f = streue(r, h * 1.5, 0.3); return [[t, f], [t + 0.03, f]] as const; }), huelle: schlaege(scherben, 0.05, 0.7) },
        { quelle: 'triangle', ab: 0.1, dauer: 0.68, laut: 0.6, hoehe: [[0, h * 1.31], [0.68, h * 1.2]], huelle: schlaege(kruemel(r, 0.68, 6), 0.07, 0.68) },
      ];
    },
  },
  stoff_platzt: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Schuh, Tasche, Mütze und Kissen: ein weicher Puff, eine Naht reißt, die Füllung rieselt.
    baue: (r) => [
      zisch('lowpass', 1500, 420, 0.8, 0.26, 1, 0.02, 0.012), perk('triangle', 300, 170, 0.18, 0.7, 0.02),
      { quelle: 'rauschen', ab: 0.1, dauer: 0.5, laut: 0.5, huelle: ruckeln(r, 0.5, 9, 0.3).map(([t, w]) => [t, w * (1 - t)] as const), filter: { art: 'bandpass', q: 1, bahn: [[0, 2300], [0.5, 1500]] } },
    ],
  },
  blech_beult: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Der Topf kriegt eine Beule: ein Gong, und der Deckel eiert über den Boden aus.
    baue: (r) => blech(streue(r, 380, 0.05), [[0.02, 1], [0.3, 0.45], [0.42, 0.4], [0.51, 0.32], [0.58, 0.25], [0.63, 0.18]], 0.24, 0.9, 1900),
  },
  geworfen: {
    stufe: 'mittel', wichtig: 4, pause: 0.08,
    // „Huii“ durch die Luft, und nach dem Aufprall rutscht er noch ein Stück.
    baue: (r) => {
      const h = streue(r, 1050, 0.1);
      return [
        { quelle: 'sine', ab: 0.04, dauer: 0.42, laut: 0.9, hoehe: beben([[0, h * 0.8], [0.12, h], [0.42, h * 0.45]], 14, 0.03), huelle: bogen(0.42, 0.03, 0.12) },
        ...plumps(streue(r, 220, 0.08), 0.18, 1, 0.44),
        { quelle: 'rauschen', ab: 0.5, dauer: 0.4, laut: 0.55, huelle: ruckeln(r, 0.4, 5).map(([t, w]) => [t, w * (1 - t * 1.6)] as const), filter: { art: 'bandpass', q: 1, bahn: [[0, 1500], [0.4, 800]] } },
      ];
    },
  },

  // ------------------------------------------------------------ Die Hand
  griff_anlauf: {
    stufe: 'vorn', wichtig: WICHTIG_ANLAUF, pause: 0.4, hoehe: 4,
    /**
     * Steigt anderthalb Oktaven und bricht genau in dem Augenblick ab, in dem die Hand zupackt. Das ist meist schon nach 0,2 s, deshalb
     * ist er nach 8 ms fast ganz da: Zum Anschwellen bleibt keine Zeit. Der Ton liegt zwischen 600 und 1900 Hz: Dort gibt jedes Handy
     * ihn wieder, und dort lässt die Musik ihm Platz.
     */
    baue: (_r, dauer = ANLAUF_S) => {
      const d = Math.min(1.5, Math.max(0.2, dauer));
      const huelle: Bahn = [[0, 0], [0.008, 0.85], [d * 0.6, 0.9], [d - 0.03, 1], [d, 0]];
      return [
        { quelle: 'sawtooth', ab: 0, dauer: d, laut: 0.8, hoehe: [[0, 620], [d, 1860]], huelle, filter: { art: 'lowpass', q: 1, bahn: [[0, 2400], [d, 5600]] } },
        { quelle: 'triangle', ab: 0, dauer: d, laut: 0.8, hoehe: [[0, 626], [d, 1880]], huelle },
        { quelle: 'rauschen', ab: 0, dauer: d, laut: 0.5, huelle: [[0, 0], [0.008, 0.6], [d - 0.03, 1], [d, 0]], filter: { art: 'bandpass', q: 1.2, bahn: [[0, 900], [d, 4200]] } },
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
  ranken_halten: {
    stufe: 'laut', wichtig: 4, pause: 0.3,
    // Die Hand fährt ins Grün: Es rauscht und knackt, dann reißt sie sich los.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.5, laut: 1, huelle: ruckeln(r, 0.5, 10, 0.3), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 2700], [0.5, 1500]] } },
      ...[0.05, 0.19, 0.33].map((ab) => klack(streue(r, 760, 0.15), ab, 0.8, 0.05)), perk('triangle', midiHz(74), midiHz(66), 0.3, 0.6, 0.45),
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
    // Flutsch! Der Rutsch nach oben bleibt ein Tupfer: Länger klänge er, als griffe sie schon wieder zu.
    baue: () => [
      { quelle: 'sine', ab: 0, dauer: 0.09, laut: 0.9, hoehe: [[0, 420], [0.09, 1150]], huelle: bogen(0.09, 0.005, 0.05) },
      kalimba(79, 0.12, 0.2, 0.9), kalimba(84, 0.22, 0.4),
    ],
  },
  zappeln: {
    stufe: 'leise', wichtig: 2, pause: 0.12,
    baue: (r) => [0, 0.08, 0.15].map((ab) => { const h = streue(r, 680, 0.2); return perk('triangle', h, h * (r() < 0.5 ? 1.4 : 0.7), 0.07, 1, ab); }),
  },

  // ------------------------------------------------------------ Der Schuhkarton
  haustier: {
    stufe: 'laut', wichtig: 5, pause: 0.6, mitte: true, platz: true,
    // Gleich nach dem Plumps in den Karton: Das Halsband klickt zu, sein Glöckchen bimmelt, und zwei Töne sinken bedauernd ab.
    baue: () => [
      ...plumps(420, 0.08, 0.4, 0.3), perk('sine', midiHz(100), midiHz(100), 0.4, 0.5, 0.4), perk('sine', midiHz(100), midiHz(100), 0.5, 0.4, 0.54), perk('sine', midiHz(96), midiHz(96), 0.7, 0.35, 0.68),
      blaeser(64, 0.62, 0.3, 0.5), blaeser(59, 0.96, 0.8, 0.5, 0.3),
    ],
  },
  karton_rein: {
    stufe: 'laut', wichtig: 5, pause: 0.4,
    // Von oben hineingesteckt: Es rutscht an der Pappe entlang, plumpst hohl auf den Boden, und der ganze Kasten wackelt nach.
    baue: (r) => { const h = streue(r, 235, 0.05); return [
      zisch('bandpass', 2100, 1100, 0.9, 0.14, 0.6, 0, 0.03), ...plumps(h, 0.24, 1, 0.12), klack(h * 1.9, 0.13, 0.8, 0.12),
      klack(h * 1.6, 0.31, 0.55, 0.1), zisch('bandpass', 1400, 800, 0.9, 0.09, 0.45, 0.31), klack(h * 1.4, 0.44, 0.35, 0.09),
    ]; },
  },
  klebeband: {
    stufe: 'laut', wichtig: 4, pause: 0.4,
    // Der alte Weg hinaus wird zugeklebt: Erst plumpst jemand hinein, dann ratscht das Klebeband von der Rolle, reißt ab und wird festgedrückt.
    baue: (r) => { const ab = 0.4, dauer = 0.62, h = streue(r, 240, 0.05), zacken = ruckeln(r, dauer, 26, 0.3); return [
      { quelle: 'rauschen', ab, dauer, laut: 1, huelle: zacken, filter: { art: 'bandpass', q: 1.3, bahn: [[0, 2300], [dauer, 3000]] } },
      { quelle: 'sawtooth', ab, dauer, laut: 0.7, hoehe: [[0, h], [dauer * 0.7, h * 1.25], [dauer, h * 1.1]], huelle: zacken, filter: { art: 'bandpass', q: 2.2, bahn: [[0, 1700], [dauer, 2200]] } },
      zisch('highpass', 3200, 2600, 0.8, 0.05, 1, ab + dauer), ...plumps(streue(r, 250, 0.05), 0.12, 0.7, ab + dauer + 0.12),
    ]; },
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
  // Hinein ins Versteck und wieder heraus: kurz und leise, jedes aus seinem Stoff. Es klingt so lange nach, wie das Ding noch wackelt.
  versteck_laub: {
    stufe: 'leise', wichtig: 2, pause: 0.08, reicht: 24,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.44, laut: 1, huelle: ruckeln(r, 0.44, 7, 0.25).map(([t, w]) => [t, w * (1 - t * 1.5)] as const), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 2200], [0.12, 3300], [0.44, 2000]] } },
      klack(streue(r, 760, 0.15), 0.08 + r() * 0.06, 0.4, 0.04),
    ],
  },
  versteck_papier: {
    stufe: 'leise', wichtig: 2, pause: 0.08, reicht: 24,
    // Es knistert, statt zu rauschen.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.42, laut: 1, huelle: schlaege(kruemel(r, 0.42, 12), 0.03, 0.42), filter: { art: 'bandpass', q: 1, bahn: [[0, 3000], [0.42, 4200]] } },
      zisch('bandpass', 1500, 2600, 0.8, 0.14, 0.55),
    ],
  },
  versteck_pappe: {
    stufe: 'leise', wichtig: 2, pause: 0.08, reicht: 24,
    // Der Rand schabt hoch und klappt hohl wieder auf den Boden.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.16, laut: 0.7, huelle: ruckeln(r, 0.16, 3), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1100], [0.16, 1900]] } },
      ...plumps(streue(r, 225, 0.06), 0.13, 1, FAELLT_ZU), zisch('bandpass', 1500, 900, 1, 0.06, 0.4, FAELLT_ZU + 0.1),
    ],
  },
  versteck_stoff: {
    stufe: 'leise', wichtig: 2, pause: 0.08, reicht: 24,
    // Weich und dumpf: Stoff reibt, dann plumpst es hinein.
    baue: (r) => [
      zisch('bandpass', 700, 1500, 0.8, 0.16, 0.9), ...plumps(streue(r, 185, 0.08), 0.14, 0.9, 0.15),
    ],
  },
  versteck_tasse: {
    stufe: 'leise', wichtig: 2, pause: 0.08, reicht: 24,
    // Der Rand setzt klirrend wieder auf und klingelt nach.
    baue: (r) => { const h = streue(r, 1150, 0.06); return [
      zisch('bandpass', 1300, 2100, 1, 0.12, 0.4), perk('sine', h, h * 0.995, 0.24, 1, FAELLT_ZU), perk('sine', h * 1.58, h * 1.57, 0.15, 0.5, FAELLT_ZU), klack(streue(r, 420, 0.06), FAELLT_ZU, 0.6, 0.06),
      perk('sine', h * 1.02, h, 0.1, 0.4, FAELLT_ZU + 0.11),
    ]; },
  },
  versteck_moebel: {
    stufe: 'leise', wichtig: 2, pause: 0.08, reicht: 24,
    // Sie rutscht über die Dielen, und das Möbel gibt einen kleinen Klopfer dazu.
    baue: (r) => [zisch('bandpass', 1700, 750, 0.8, 0.22, 1), klack(streue(r, 330, 0.08), 0.1, 0.45, 0.07)],
  },
  klettern: {
    stufe: 'mittel', wichtig: 2, pause: 0.5, reicht: 26,
    // Hand über Hand durchs Laub, solange jemand hängt. Jeder Zug raschelt, und ein Ästchen knackt.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.2, laut: 1, huelle: ruckeln(r, 0.2, 4, 0.2), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1900], [0.2, 3000]] } },
      { quelle: 'rauschen', ab: 0.26, dauer: 0.2, laut: 0.8, huelle: ruckeln(r, 0.2, 4, 0.2), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 2600], [0.2, 1800]] } }, klack(streue(r, 700, 0.15), 0.1 + r() * 0.25, 0.6, 0.04),
    ],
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
  ausbruch: {
    stufe: 'laut', wichtig: 5, pause: 0.5, mitte: true, imHaus: true,
    // Jemand ist im Garten: Die Ladenglocke über der Tür bimmelt Alarm, zweimal drei Schläge. Das hören alle, gleich wo sie sind.
    baue: (r) => {
      const h = streue(r, 1180, 0.02), folge = [[0, 1], [0.11, 0.8], [0.22, 0.9], [0.44, 1], [0.55, 0.8], [0.66, 0.9]] as const;
      return [
        { quelle: 'triangle', ab: 0, dauer: 1, laut: 1, hoehe: [[0, h], [1, h * 0.98]], huelle: schlaege(folge, 0.3, 1) },
        { quelle: 'sine', ab: 0, dauer: 1, laut: 0.6, hoehe: [[0, h * 1.5], [1, h * 1.48]], huelle: schlaege(folge, 0.22, 1) },
        { quelle: 'square', ab: 0, dauer: 0.8, laut: 0.35, hoehe: [[0, h * 0.5], [0.8, h * 0.49]], huelle: schlaege(folge, 0.07, 0.8), filter: { art: 'lowpass', q: 0.8, bahn: [[0, 2600], [0.8, 1800]] } },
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
  unentschieden: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Beginnt wie der Sieg, bleibt oben hängen und setzt sich dann achselzuckend: nicht verloren, nicht gewonnen. Für beide Seiten derselbe.
    baue: () => [
      kalimba(67, 0, 0.3), kalimba(72, 0.12, 0.3), kalimba(76, 0.24, 0.3), blaeser(79, 0.38, 0.4, 0.5), blaeser(77, 0.86, 0.24, 0.45), blaeser(74, 1.14, 0.24, 0.45), blaeser(76, 1.42, 1, 0.5, 0.3),
      kalimba(60, 0.86, 0.5, 0.6), kalimba(55, 1.14, 0.5, 0.6), kalimba(60, 1.42, 1, 0.7), kalimba(67, 1.5, 0.9, 0.5),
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

  // ------------------------------------------------------------ Beim Alien geht etwas kaputt, und es repariert
  panne_kessel: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Zwei Pfeifen, leicht verstimmt, dazu Dampf. Danach übernimmt `kessel_pfeift` auf derselben Höhe.
    baue: (r) => {
      const pfiff = (f: number, laut: number): Schicht => ({
        quelle: 'sine', ab: 0, dauer: 1.6, laut, hoehe: beben([[0, PFIFF * f * 0.72], [0.25, PFIFF * f], [1.6, PFIFF * f]], 11, 0.012), huelle: [[0, 0], [0.25, 0.6], [0.6, 1], [1.2, 0.9], [1.6, 0]],
      });
      return [klack(streue(r, 900, 0.06), 0, 0.6, 0.05), pfiff(1, 1), pfiff(1.26, 0.55), { quelle: 'rauschen', ab: 0, dauer: 1.6, laut: 0.5, huelle: [[0, 0], [0.4, 1], [1.2, 0.8], [1.6, 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 3800], [1.6, 5200]] } }];
    },
  },
  kessel_pfeift: {
    stufe: 'leise', wichtig: 1, pause: 1.9,
    // Läuft weiter, bis er vom Herd ist. Dünner als der Anfang, denn man hört ihn die ganze Zeit.
    baue: () => {
      const huelle: Bahn = [[0, 0], [0.12, 1], [1.9, 1], [2, 0]];
      return [
        { quelle: 'sine', ab: 0, dauer: 2, laut: 0.8, hoehe: beben([[0, PFIFF], [2, PFIFF]], 11, 0.012), huelle },
        { quelle: 'rauschen', ab: 0, dauer: 2, laut: 0.7, huelle, filter: { art: 'bandpass', q: 0.8, bahn: [[0, 4200], [2, 4200]] } },
      ];
    },
  },
  panne_fliege: {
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
  panne_suppe: {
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
  panne_kabel: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Das Licht summt, dann klackt die Sicherung, und das Summen sackt weg. Was danach fehlt, ist der halbe Klang.
    baue: (r) => [
      { quelle: 'sawtooth', ab: 0, dauer: 0.42, laut: 0.7, hoehe: [[0, 200], [0.42, 200]], huelle: [[0, 0], [0.04, 0.9], [0.39, 1], [0.42, 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 900], [0.42, 900]] } },
      zisch('highpass', 2200, 1500, 0.7, 0.06, 1, 0.4), klack(streue(r, 900, 0.05), 0.4, 1, 0.06),
      { quelle: 'sawtooth', ab: 0.42, dauer: 0.7, laut: 0.7, hoehe: [[0, 200], [0.7, 46]], huelle: [[0, 0], [0.01, 1], [0.7, 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 900], [0.7, 260]] } },
    ],
  },
  panne_socken: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Drei kurze Pieper und ein langer, darunter läuft die Trommel aus: Es gibt keine warmen Socken mehr.
    baue: () => {
      const pieper = [[0, 0.17], [0.34, 0.17], [0.68, 0.17], [1.02, 0.6]] as const;
      const trommel = [0, 0.2, 0.42, 0.68, 1, 1.4, 1.9].map((t, i) => [t, 1 - i * 0.11] as const);
      return [
        ...pieper.map(([ab, d]): Schicht => ({ quelle: 'triangle', ab, dauer: d, laut: 0.8, hoehe: [[0, midiHz(91)], [d, midiHz(91)]], huelle: bogen(d, 0.008, 0.03), filter: { art: 'lowpass', q: 0.7, bahn: [[0, 3200], [d, 3200]] } })),
        { quelle: 'rauschen', ab: 0, dauer: 2.2, laut: 0.7, huelle: schlaege(trommel, 0.17, 2.2), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 620], [2.2, 420]] } },
      ];
    },
  },
  panne_rohr: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Das Blech springt, dann schießt das Wasser heraus und prasselt stoßweise auf den Boden.
    baue: (r) => [
      ...blech(streue(r, 330, 0.05), [[0, 1], [0.12, 0.5]], 0.11, 0.3, 1900).slice(0, 2),
      { quelle: 'rauschen', ab: 0.1, dauer: 2.2, laut: 0.8, huelle: [[0, 0], [0.04, 1], [0.35, 0.65], [0.6, 0.95], [0.9, 0.6], [1.2, 0.85], [2.2, 0]], filter: { art: 'bandpass', q: 0.7, bahn: [[0, 4600], [2.2, 2700]] } },
      { quelle: 'rauschen', ab: 0.3, dauer: 2.1, laut: 0.8, huelle: ruckeln(r, 2.1, 13, 0.25), filter: { art: 'lowpass', q: 0.8, bahn: [[0, 1100], [2.1, 800]] } },
    ],
  },
  panne_teller: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Drei Teller kreiseln auf den Stangen und kommen ins Trudeln: Das Klappern wird enger, bis einer scheppernd liegen bleibt.
    baue: (r) => {
      const folge: [number, number][] = [];
      for (let t = 0, i = 0; t < 1.7; i += 1, t += Math.max(0.05, 0.24 * 0.88 ** i)) folge.push([t, 0.55 + r() * 0.3 + (i % 3 === 0 ? 0.15 : 0)]);
      const h = streue(r, 940, 0.05);
      return [
        { quelle: 'triangle', ab: 0, dauer: 2.1, laut: 1, hoehe: [[0, h], [2.1, h * 0.88]], huelle: schlaege(folge, 0.08, 2.1) },
        { quelle: 'sine', ab: 0, dauer: 2.1, laut: 0.7, hoehe: [[0, h * 2.43], [2.1, h * 2.2]], huelle: schlaege(folge, 0.05, 2.1) },
        ...glas(h * 1.3, 1.85, 0.5, 0.9),
      ];
    },
  },
  panne_katze: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Miau, und gleich noch einmal beleidigter, dann ein Fauchen.
    baue: (r) => {
      const h = streue(r, 520, 0.05);
      const miau = (ab: number, dauer: number, hoch: number): Schicht => ({
        quelle: 'sawtooth', ab, dauer, laut: 1, hoehe: beben([[0, h * hoch], [dauer * 0.3, h * hoch * 1.4], [dauer, h * hoch * 0.86]], 9, 0.012), huelle: bogen(dauer, 0.05, dauer * 0.45),
        filter: { art: 'bandpass', q: 1.6, bahn: [[0, 900], [dauer * 0.35, 2300], [dauer, 800]] },
      });
      return [miau(0, 0.55, 1), miau(0.7, 0.85, 1.12), { quelle: 'rauschen', ab: 1.6, dauer: 0.55, laut: 0.7, huelle: [[0, 0], [0.04, 1], [0.3, 0.7], [0.55, 0]], filter: { art: 'bandpass', q: 0.9, bahn: [[0, 4200], [0.55, 3000]] } }];
    },
  },
  panne_muell: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Der Eimer kippt, Dosen kollern heraus, und unten raschelt die Tüte nach.
    baue: (r) => {
      const [ton, , rassel] = blech(streue(r, 420, 0.05), [[0.12, 1], [0.34, 0.8], [0.5, 0.55], [0.72, 0.7], [0.92, 0.45], [1.2, 0.5], [1.34, 0.3]], 0.1, 1.5, 2100) as [Schicht, Schicht, Schicht];
      return [
        ...plumps(210, 0.2, 1), ton, rassel,
        { quelle: 'rauschen', ab: 0.75, dauer: 1.3, laut: 0.6, huelle: ruckeln(r, 1.3, 9, 0.08), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 3600], [1.3, 2700]] } },
      ];
    },
  },
  panne_buecher: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Eins kippt, dann noch eins, dann alle: dumpfe Aufschläge, und am Ende blättern die Seiten.
    baue: (r) => {
      const folge = [0, 0.42, 0.7, 0.88, 1.02, 1.13, 1.23, 1.34, 1.5].map((t) => [t, 0.7 + r() * 0.3] as const), h = streue(r, 400, 0.05);
      return [
        { quelle: 'triangle', ab: 0, dauer: 1.75, laut: 1, hoehe: [[0, h], [1.75, h * 0.8]], huelle: schlaege(folge, 0.13, 1.75) },
        { quelle: 'rauschen', ab: 0, dauer: 1.75, laut: 0.9, huelle: schlaege(folge, 0.09, 1.75), filter: { art: 'lowpass', q: 0.8, bahn: [[0, 2100], [1.75, 1700]] } },
        { quelle: 'rauschen', ab: 1.5, dauer: 0.8, laut: 0.4, huelle: ruckeln(r, 0.8, 8, 0.1), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 2600], [0.8, 3200]] } },
      ];
    },
  },
  panne_lampe: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Es sirrt und flackert, dann platzt die Birne, und die Scherben rieseln. Der Kabelbrand dagegen klackt und sackt ab.
    baue: (r) => {
      const flackern: Bahn = [[0, 0], [0.02, 0.9], [0.13, 0.9], [0.15, 0.05], [0.24, 0.05], [0.26, 1], [0.33, 1], [0.35, 0.05], [0.42, 0.05], [0.44, 1], [0.62, 1], [0.64, 0]];
      return [
        { quelle: 'square', ab: 0, dauer: 0.64, laut: 0.45, hoehe: [[0, 1180], [0.64, 1240]], huelle: flackern, filter: { art: 'bandpass', q: 1.2, bahn: [[0, 2400], [0.64, 2600]] } },
        zisch('highpass', 2600, 1700, 0.7, 0.12, 1, 0.64), ...glas(streue(r, 2100, 0.05), 0.64, 0.5, 0.9),
        { quelle: 'triangle', ab: 0.78, dauer: 1, laut: 0.6, hoehe: [[0, 3100], [1, 2700]], huelle: schlaege(kruemel(r, 1, 9), 0.06, 1) },
      ];
    },
  },
  panne_schalter: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true,
    // Vier Schalter klappen nacheinander um, bei jedem geht ein Zimmer aus: Das Summen fällt Stufe um Stufe.
    baue: (r) => {
      const folge = [[0, 1], [0.16, 0.95], [0.32, 0.9], [0.48, 1]] as const, h = streue(r, 980, 0.04);
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.62, laut: 1, hoehe: folge.flatMap(([t], i) => [[t, h * (1 - i * 0.12)], [t + 0.04, h * (0.8 - i * 0.1)]] as const), huelle: schlaege(folge, 0.06, 0.62) },
        { quelle: 'rauschen', ab: 0, dauer: 0.62, laut: 0.8, huelle: schlaege(folge, 0.03, 0.62), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 2800], [0.62, 2100]] } },
        { quelle: 'sawtooth', ab: 0, dauer: 1.2, laut: 0.6, hoehe: [[0, 240], [0.15, 238], [0.17, 200], [0.31, 199], [0.33, 160], [0.47, 158], [0.5, 120], [1.2, 48]], huelle: [[0, 0], [0.03, 0.9], [0.5, 0.9], [1.2, 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 900], [1.2, 300]] } },
      ];
    },
  },
  behoben: {
    stufe: 'mittel', wichtig: 4, pause: 0.5, mitte: true, imHaus: true,
    // Es schnappt ein und läuft wieder.
    baue: () => [klack(700, 0, 0.9, 0.06), zisch('bandpass', 2200, 1600, 1, 0.03, 0.6), kalimba(74, 0.08, 0.2, 0.8), kalimba(81, 0.17, 0.5)],
  },
  alien_geht: {
    stufe: 'mittel', wichtig: 4, pause: 1, mitte: true, imHaus: true,
    // Es ist schon da: hockt sich hin, brummt missmutig und klappt den Werkzeugkasten auf.
    baue: (r) => [
      { quelle: 'sawtooth', ab: 0, dauer: 0.34, laut: 0.9, hoehe: beben([[0, 262], [0.08, 280], [0.34, 175]], 6, 0.015), huelle: bogen(0.34, 0.04, 0.14), filter: { art: 'lowpass', q: 1.6, bahn: [[0, 700], [0.1, 1500], [0.34, 500]] } },
      ...blech(streue(r, 560, 0.05), [[0, 0.8], [0.09, 0.5], [0.17, 0.65]], 0.07, 0.26, 2300, 0.32),
    ],
  },
  alien_kommt: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true, imHaus: true,
    // Dam, dam, daaam, und das Geschirr klirrt mit. Wer nicht hinsieht, weiß trotzdem: weg hier.
    baue: () => [
      blaeser(57, 0, 0.2, 0.8), blaeser(57, 0.26, 0.2, 0.8), blaeser(58, 0.52, 0.75, 1), perk('triangle', 180, 70, 0.3, 0.8, 0.52),
      { quelle: 'sine', ab: 0.02, dauer: 1.3, laut: 0.3, hoehe: beben([[0, 1750], [1.3, 1720]], 13, 0.02), huelle: schlaege([[0, 0.4], [0.26, 0.6], [0.52, 1]], 0.4, 1.3) },
    ],
  },
  alien_da: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true, imHaus: true,
    // Es stampft auf und reibt sich die Hände. Ab jetzt greift es wieder.
    baue: (r) => [
      ...stapf(r, 1500), klack(430, 0.01, 0.7, 0.14),
      { quelle: 'rauschen', ab: 0.24, dauer: 0.34, laut: 0.6, huelle: ruckeln(r, 0.34, 3), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1500], [0.34, 1900]] } },
    ],
  },
  // Kommen vom Bild, sobald ein Fuß aufsetzt. Die Pause ist kürzer als sein schnellster Schritt. Dumpf, und neben einem so laut, dass man
  // sie im Bauch hat: Wen es sucht, der soll es kommen hören. Zwei Zimmer weiter ist es nur noch ein Pochen.
  alien_schritt: { stufe: 'laut', wichtig: 3, pause: 0.12, reicht: 42, baue: (r) => [...stapf(r, 850), klack(streue(r, 260, 0.08), 0.012, 0.35, 0.14)] },
  /** Es geht durch eine Wand: ein Heulen, das hinauf- und wieder hinunterzieht, und Luft, die durch die Ritzen streicht. Auch das Alien hört es, denn so lange ist es langsamer. */
  alien_geist: {
    stufe: 'mittel', wichtig: 4, pause: 0.5, reicht: 50,
    baue: (r) => {
      const f = streue(r, 1, 0.05), zug: Bahn = [[0, 330 * f], [0.3, 590 * f], [0.85, 300 * f]], huelle: Bahn = [[0, 0], [0.14, 0.8], [0.34, 1], [0.85, 0]];
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.85, laut: 0.9, hoehe: beben(zug, 6.5, 0.035), huelle },
        { quelle: 'sine', ab: 0.05, dauer: 0.8, laut: 0.4, hoehe: beben(zug.map(([t, w]) => [Math.max(0, t - 0.05), w * 2.02] as const), 7.5, 0.04), huelle: [[0, 0], [0.2, 0.7], [0.8, 0]] },
        { quelle: 'rauschen', ab: 0, dauer: 0.8, laut: 0.8, huelle: [[0, 0], [0.25, 0.9], [0.8, 0]], filter: { art: 'bandpass', q: 2.2, bahn: [[0, 500], [0.3, 1700], [0.8, 420]] } },
      ];
    },
  },
  /** Die eigenen Füße hört man nur durch den Bauch. Sie dürfen nichts übertönen, was von den Menschen kommt. */
  alien_schritt_selbst: { stufe: 'leise', wichtig: 1, pause: 0.12, mitte: true, imHaus: true, baue: (r) => stapf(r, 640, 0.9) },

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
