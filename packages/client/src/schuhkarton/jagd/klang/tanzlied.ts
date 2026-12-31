/**
 * Das Tanzlied des Churros: fünf Takte in F-Dur, gepfiffen, mit Ukulele. Eigene Melodie, keine Vorlage.
 *
 * Es ist für den Tanz geschrieben (modelle/mensch/tanz.ts) und deshalb genau so lang wie er: fünf Takte sind zwanzig Schläge, und an jedem halben
 * Schlag kehrt er beim Wiegen um. Was darin steht, folgt seinen Bewegungen:
 *
 * - Takt 1 und 2, er wiegt sich: das Motiv, und dasselbe noch einmal einen Halbton höher.
 * - Takt 3, er wippt in die Knie: Es geht abwärts, und bei jedem Wippen ploppt es.
 * - Takt 4, der Hopser mit der Drehung: Alles schweigt, nur die Pfeife rutscht mit ihm hinauf und herunter. Er landet auf der Vier.
 * - Takt 5, er zeigt sich von allen Seiten: Stufe um Stufe hinauf, auf jeden Schlag ein Klatschen, und zurück an den Anfang.
 *
 * Hier stehen nur Zahlen. Gespielt wird es von tanzklang.ts, das daraus einmal eine Schleife rechnet: So belegt das ganze Lied am Pult eine Stimme.
 */
import { instrumentRezept, lies, midiAus, type Instrument, type Note } from '../../klang/musik';
import { beben, bogen, dbFaktor, midiHz, perk, zisch, type Rezept } from '../../klang/schicht';
import { TANZDAUER } from '../../modelle/mensch/tanz';

/** Genau eine Runde des Tanzes (s). */
export const LIED_S = TANZDAUER;
export const LIEDSCHLAEGE = 20;
/** Ein Schlag (s): gut 102 je Minute, so schnell wie das, was er tanzt. */
export const SCHLAG_S = LIED_S / LIEDSCHLAEGE;
/** So viel (s) nach dem ersten Bild des Tanzes liegt die Eins: Beim Wiegen kehrt er immer eine Spur nach dem halben Schlag um. */
export const EINS = 0.035;
/** Die halben Schläge kommen etwas spät, sonst marschiert es. */
const SCHWUNG = 0.03;
/** Der Hopser: Auf dem Schlag ab ist er in der Luft, einen Schlag später steht er wieder. */
export const HOPSER = { ab: 14, an: 15 } as const;

/** Was `klang/musik.ts` nicht hat, weil es je Note mehrere Quellen braucht: Das ginge im Spiel nicht, auf Vorrat schon. */
type Eigen = 'pfeife' | 'ukulele' | 'klatschen' | 'plopp' | 'feder';
type Liednote = Note<Instrument | Eigen>;

/** Gepfiffen: fast ein reiner Ton, der von unten herankommt und erst dann bebt, und Atem darum herum. */
function pfeife(midi: number, dauer: number, laut: number): Rezept {
  const hz = midiHz(midi), d = Math.max(0.12, dauer * 0.94), huelle = bogen(d, 0.03, Math.min(0.09, d * 0.4));
  const ton = [...([[0, hz * 0.955], [0.055, hz]] as const), ...beben([[0, hz], [d, hz]], 5.6, 0.006).filter(([t]) => t > 0.12)];
  return [
    { quelle: 'sine', ab: 0, dauer: d, laut, hoehe: ton, huelle },
    { quelle: 'sine', ab: 0, dauer: d, laut: laut * 0.07, hoehe: ton.map(([t, h]) => [t, h * 2] as const), huelle },
    { quelle: 'rauschen', ab: 0, dauer: d, laut: laut * 0.32, huelle, filter: { art: 'bandpass', q: 9, bahn: [[0, hz], [d, hz]] } },
  ];
}

/** Eine gezupfte Saite aus Nylon: hell beim Anreißen, gleich darauf rund. */
function saite(midi: number, ab: number, dauer: number, laut: number): Rezept {
  const hz = midiHz(midi);
  return [
    perk('sawtooth', hz * 1.004, hz, dauer, laut * 0.55, ab, { art: 'lowpass', q: 1, bahn: [[0, Math.min(5600, hz * 9)], [0.05, hz * 4], [dauer, hz * 1.4]] }),
    perk('triangle', hz, hz, dauer * 1.15, laut * 0.6, ab),
  ];
}

const EIGENE: Record<Eigen, (n: Liednote, dauer: number) => Rezept> = {
  pfeife: (n, d) => pfeife(n.midi, d, n.laut),
  ukulele: (n, d) => saite(n.midi, 0, d, n.laut),
  // Zwei Hände treffen sich nie auf einmal: drei Klatscher in 25 ms, dann der Raum.
  klatschen: (n) => [
    ...[0, 0.011, 0.024].map((ab) => zisch('bandpass', 1500, 1250, 1.3, 0.022, n.laut * 0.8, ab, 0.001)),
    zisch('bandpass', 1350, 1000, 0.9, 0.13, n.laut, 0.03, 0.002),
  ],
  // Wie mit dem Finger aus der Backe: Der Ton springt hoch und ist weg.
  plopp: (n) => [perk('sine', midiHz(n.midi) * 0.62, midiHz(n.midi) * 1.25, 0.075, n.laut), zisch('bandpass', 1800, 2400, 1.5, 0.012, n.laut * 0.25, 0, 0.001)],
  // Die Feder, auf der er landet: Sie wackelt immer schneller und immer weniger.
  feder: (n) => {
    const hz = midiHz(n.midi), d = 0.5, bahn = Array.from({ length: 26 }, (_, i) => { const t = (i * d) / 25; return [t, hz * (1 + 0.24 * Math.exp(-5 * t) * Math.cos(2 * Math.PI * (9 + 8 * t) * t))] as const; });
    return [perk('triangle', hz, hz, d, n.laut), perk('square', hz * 2, hz * 2, d, n.laut * 0.18, 0, { art: 'lowpass', q: 0.8, bahn: [[0, 2600], [d, 700]] })].map((s) => ({ ...s, hoehe: bahn.map(([t, h]) => [t, h * (s.quelle === 'square' ? 2 : 1)] as const) }));
  },
};

// ---------------------------------------------------------------- Noten

const MELODIE = ['C6 . A5 C6 - . D6 C6', 'C#6 . A5 C#6 - . E6 C#6', 'D6 . Bb5 D6 - C#6 Bb5 G5', 'A5 . C6 . . . . Bb5', 'F6 . F#6 . G6 . E6 D6'];
/** Antwortet leise in den Pausen der Pfeife. */
const GLOECKCHEN = ['. . . . . A6 F6 .', '. . . . . A6 G6 .', '. . . . . . . .', '. . . . . . C7 .', '. A6 . A6 . Bb6 . G6'];
/** Eine Sexte unter der Pfeife, solange es hinaufgeht. */
const ZWEITE = ['. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . .', 'A5 . A5 . Bb5 . G5 .'];
const PLOPP = ['. . . . . . . .', '. . . . . . . .', '. D5 . Bb4 . G4 . F4', '. . . . . . . .', '. . . . . . . .'];
/** Der Hopser selbst: hinauf und wieder herunter, in einem Atem. */
const RUTSCHE = { von: midiAus('G5'), hoch: midiAus('G6'), bis: midiAus('C6') } as const;

/** Die Griffe auf der Ukulele, Saite für Saite: g, c, e, a. */
const GRIFF = {
  F6: ['A4', 'D4', 'F4', 'C5'], F: ['A4', 'C4', 'F4', 'A4'], A7: ['G4', 'C#4', 'E4', 'A4'], Bb: ['Bb4', 'D4', 'F4', 'Bb4'], Bbm6: ['G4', 'Db4', 'F4', 'Bb4'],
  C7: ['G4', 'C4', 'E4', 'Bb4'], D7: ['A4', 'D4', 'F#4', 'C5'], Gm7: ['G4', 'D4', 'F4', 'Bb4'],
} as const;
type Griff = keyof typeof GRIFF;
/** Je Schlag ein Griff. */
const HARMONIE: readonly Griff[] = ['F6', 'F6', 'F6', 'F6', 'A7', 'A7', 'A7', 'A7', 'Bb', 'Bb', 'Bbm6', 'Bbm6', 'F', 'C7', 'C7', 'C7', 'F', 'D7', 'Gm7', 'C7'];
/** Der Bass: [Schlag, Ton, Länge in Schlägen]. */
const BASS: readonly (readonly [number, string, number])[] = [
  [0, 'F3', 0.8], [1.5, 'C3', 0.4], [2, 'C3', 0.8], [4, 'A2', 0.8], [5.5, 'E3', 0.4], [6, 'E3', 0.8],
  [8, 'Bb3', 0.7], [9, 'A3', 0.7], [10, 'G#3', 0.7], [11, 'G3', 0.7], [12, 'C3', 0.8], [13, 'C3', 0.5], [15, 'C3', 0.7], [16, 'F3', 0.7], [17, 'D3', 0.7], [18, 'G3', 0.7], [19, 'C3', 0.7],
];
/** Zweimal gewiegt, also zweimal geklatscht; beim Hopser hält jeder die Luft an, danach auf jeden Schlag. */
const KLATSCHER = [1, 3, 5, 7, 9, 11, HOPSER.an, 16, 17, 18, 19] as const;
/** Ab hier und bis er landet spielt niemand außer der Pfeife. */
const STILLE = { ab: 13.4, bis: HOPSER.an } as const;
const schweigt = (schlag: number): boolean => schlag > STILLE.ab && schlag < STILLE.bis;

const zeile = (takte: readonly string[], instrument: Liednote['instrument'], laut: number): Liednote[] =>
  takte.flatMap((t, nr) => lies(t, instrument, laut).map((n) => ({ ...n, schlag: n.schlag + nr * 4 })));

/** Ein Schlag über die Saiten. Aufwärts klingt nur, was der Daumen noch erwischt. */
function schrumme(schlag: number, laut: number, auf: boolean): Liednote[] {
  const saiten = GRIFF[HARMONIE[Math.floor(schlag)]!], folge = auf ? [3, 2, 1] : [0, 1, 2, 3];
  return folge.map((s, i): Liednote => ({ schlag: schlag + (i * (auf ? 0.008 : 0.012)) / SCHLAG_S, dauer: auf ? 0.8 : 1.3, midi: midiAus(saiten[s]!), laut, instrument: 'ukulele' }));
}

function noten(): Liednote[] {
  const alle: Liednote[] = [
    ...zeile(MELODIE, 'pfeife', 1), ...zeile(GLOECKCHEN, 'glas', 0.2), ...zeile(ZWEITE, 'kalimba', 0.35), ...zeile(PLOPP, 'plopp', 0.55),
    ...BASS.map(([schlag, ton, dauer]): Liednote => ({ schlag, dauer, midi: midiAus(ton), laut: 0.95, instrument: 'bass' })),
    ...KLATSCHER.map((schlag): Liednote => ({ schlag, dauer: 0.25, midi: 60, laut: schlag === HOPSER.an ? 0.75 : 0.45, instrument: 'klatschen' })),
    { schlag: HOPSER.an, dauer: 0.5, midi: midiAus('F3'), laut: 0.8, instrument: 'feder' }, { schlag: HOPSER.an, dauer: 0.5, midi: 43, laut: 0.8, instrument: 'pauke' },
  ];
  for (let achtel = 0; achtel < LIEDSCHLAEGE * 2; achtel += 1) {
    const schlag = achtel / 2, im = achtel % 8;
    if (schweigt(schlag)) continue;
    alle.push({ schlag, dauer: 0.25, midi: 60, laut: achtel % 2 ? 0.2 : 0.1, instrument: 'rassel' });
    // Ab, Pause, ab, auf, Pause, auf, ab, auf: so wippt die Hand.
    if (im !== 1 && im !== 4) alle.push(...schrumme(schlag, im === 0 ? 0.34 : achtel % 2 ? 0.2 : 0.26, im === 3 || im === 5 || im === 7));
  }
  // Ein weicher Teppich, der mit den Akkorden wechselt: Er macht es verträumt.
  for (const [schlag, dauer] of [[0, 2.2], [2, 2.2], [4, 2.2], [6, 2.2], [8, 2.2], [10, 2.2], [12, 1.1], [13, 0.6], [16, 1.1], [17, 1.1], [18, 1.1], [19, 1.1]] as const) {
    for (const s of [0, 2, 3]) alle.push({ schlag, dauer, midi: midiAus(GRIFF[HARMONIE[schlag]!][s]!), laut: 0.13, instrument: 'teppich' });
  }
  return alle;
}

/** Das Mischpult (dB), nach Messung: Die Pfeife führt, aber sie überschreit die Ukulele nicht, und das Klatschen hört man auch auf einem Handy. */
const MISCHUNG: Partial<Record<Liednote['instrument'] | 'rutsche', number>> = {
  pfeife: -8, rutsche: -6, ukulele: 4, bass: 3, klatschen: 14, rassel: 8, plopp: 4, feder: 1, glas: 5, kalimba: 9, pauke: 2, teppich: -1,
};
const gemischt = (instrument: Liednote['instrument'] | 'rutsche', rezept: Rezept): Rezept => rezept.map((q) => ({ ...q, laut: q.laut * dbFaktor(MISCHUNG[instrument] ?? 0) }));

/** `um` (s) ab dem ersten Bild des Tanzes. */
export interface Stelle { um: number; schlag: number; instrument: Liednote['instrument'] | 'rutsche'; rezept: Rezept }

const zeitVon = (schlag: number): number => EINS + (schlag + (Math.abs((schlag % 1) - 0.5) < 0.01 ? SCHWUNG : 0)) * SCHLAG_S;
const istEigen = (i: Liednote['instrument']): i is Eigen => Object.hasOwn(EIGENE, i);

function rutsche(): Rezept {
  const d = SCHLAG_S, { von, hoch, bis } = RUTSCHE, huelle = [[0, 0], [0.04, 0.75], [d * 0.5, 1], [d * 0.92, 0.6], [d, 0]] as const;
  // In der Mitte der Luft ist sie am höchsten, wie er.
  const bahn = Array.from({ length: 21 }, (_, i) => { const u = i / 20; return [u * d, midiHz(u < 0.5 ? von + (hoch - von) * Math.sin(u * Math.PI) : bis + (hoch - bis) * Math.sin(u * Math.PI))] as const; });
  return [
    { quelle: 'sine', ab: 0, dauer: d, laut: 1, hoehe: bahn, huelle },
    { quelle: 'sine', ab: 0, dauer: d, laut: 0.12, hoehe: bahn.map(([t, h]) => [t, h * 2] as const), huelle },
    { quelle: 'rauschen', ab: 0, dauer: d, laut: 0.4, huelle, filter: { art: 'bandpass', q: 7, bahn } },
  ];
}

/** Das ganze Lied, eine Runde. Was über das Ende hinausklingt, gehört an den Anfang der nächsten (`legeAufRing`). */
export function tanzlied(): readonly Stelle[] {
  const alle: Stelle[] = noten().map((n) => ({
    um: zeitVon(n.schlag), schlag: n.schlag, instrument: n.instrument,
    rezept: gemischt(n.instrument, istEigen(n.instrument) ? EIGENE[n.instrument](n, n.dauer * SCHLAG_S) : instrumentRezept(n as Note, SCHLAG_S)),
  }));
  alle.push({ um: zeitVon(HOPSER.ab), schlag: HOPSER.ab, instrument: 'rutsche', rezept: gemischt('rutsche', rutsche()) });
  // Die Pfeife hallt punktiert nach, wie in einem leeren Treppenhaus.
  for (const s of alle.filter((x) => x.instrument === 'pfeife' || x.instrument === 'rutsche')) {
    for (const [spaeter, leiser] of [[0.75, 0.2], [1.5, 0.07]] as const) alle.push({ ...s, um: s.um + spaeter * SCHLAG_S, rezept: s.rezept.map((q) => ({ ...q, laut: q.laut * leiser })) });
  }
  return alle;
}

/**
 * Legt ein Stück ab dem Wert `ab` auf den Ring: Was hinter dem Ende noch klingt, klingt am Anfang mit. So läuft die Schleife nahtlos, denn für das Ohr
 * hat sie weder Anfang noch Ende.
 */
export function legeAufRing(ring: Float32Array, stueck: Float32Array, ab: number): void {
  for (let i = 0; i < stueck.length; i += 1) ring[(ab + i) % ring.length]! += stueck[i]!;
}
