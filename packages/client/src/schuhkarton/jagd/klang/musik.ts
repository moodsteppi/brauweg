/**
 * Die Musik der Fangjagd: EIN Stück in drei Stufen, dazu eine vierte und dreizehn Betten für die Zeit, in der das Alien weg ist.
 *
 * Alle laufen über dieselben acht Takte Harmonie (a-Moll), und der Takt zählt beim Wechsel weiter.
 * So springt nie die Harmonie, es kommt nur mehr oder weniger dazu: Ruhig zupft und tickt es, in der Jagd läuft
 * der Bass los, im Endspurt zieht auch das Tempo an.
 * `frei` hören die Menschen, während das Alien weg ist: ohne Pauke und Sägezahn, hoch und in laufenden Achteln. Das
 * Alien hört so lange das Bett seines Minispiels.
 *
 * Notenschrift und Instrumente kommen aus klang/musik.ts.
 */
import { instrumentRezept, lies, midiAus, type Instrument, type Note } from '../../klang/musik';
import type { Lauf, Pult } from '../../klang/pult';
import { dbFaktor } from '../../klang/schicht';
import { MUSIK_DB } from './aussteuerung';
import type { Pannenart, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { istWaffenspiel } from '@brauweg/schuhkarton-kern/jagd/werte';

/** Jede Reparatur hat ihr eigenes, die dreizehn Waffen teilen sich eines: Sie werden auch alle gleich bedient. */
type Bett = `bett_${Pannenart | 'waffe'}`;
export const bettZu = (spiel: SpielArt): Bett => `bett_${istWaffenspiel(spiel) ? 'waffe' : spiel}`;
export type Musikstufe = 'ruhig' | 'jagd' | 'endspurt' | 'frei' | Bett;

/** Länge des Stücks in Takten. */
export const TAKTE = 8;
/** Schläge je Minute. Ruhig und Jagd gleich schnell, damit der häufigste Wechsel nur eine Schicht dazulegt. */
export const TEMPO: Record<Musikstufe, number> = {
  ruhig: 112, jagd: 112, endspurt: 144, frei: 132, bett_kessel: 92, bett_fliege: 150, bett_suppe: 100, bett_kabel: 116, bett_socken: 126,
  bett_rohr: 108, bett_teller: 104, bett_katze: 96, bett_muell: 120, bett_buecher: 110, bett_lampe: 84, bett_schalter: 118, bett_fernseher: 124, bett_motor: 138, bett_wanne: 116, bett_heizung: 88, bett_planet: 104, bett_waffe: 128,
};
export const MUSIKSTUFEN = Object.keys(TEMPO) as readonly Musikstufe[];

const GRUND = ['A2', 'F2', 'C3', 'G2', 'A2', 'F2', 'D3', 'E2'];
const QUINTE = ['E3', 'C3', 'G2', 'D3', 'E3', 'C3', 'A2', 'B2'];
const AKKORD = ['C4', 'A3', 'E4', 'B3', 'C4', 'A3', 'F4', 'G#3'];

const RUHIG = ['E4 . . . A4 . . .', '. . C5 . . . . .', 'G4 . E4 . . . . .', '. . . . D4 . . .', 'E4 . . . A4 . G4 .', '. . . . C5 . . .', 'A4 . F4 . . . . .', '. . B4 . G#4 . . .'];
const JAGD = ['A4 . E4 A4 C5 . A4 .', 'A4 . F4 . C5 . . .', 'G4 . E4 G4 C5 . G4 .', 'B4 . G4 . D4 . . .', 'A4 . E4 A4 C5 . E5 .', 'F5 . E5 . C5 . . .', 'D5 . A4 D5 F5 . D5 .', 'E5 . B4 . G#4 . . .'];
const ENDSPURT = ['E5 . C5 E5 A5 . E5 .', 'F5 . C5 F5 A5 . F5 .', 'G5 . E5 . C5 . E5 .', 'D5 . B4 D5 G5 . D5 .', 'E5 . C5 E5 A5 . E5 .', 'A5 . F5 . C5 . F5 .', 'F5 . D5 F5 A5 . F5 .', 'E5 . G#4 . B4 . E5 .'];
/** Der Akkord je Takt, eng gelegt. Daraus bauen `frei` und die Betten ihre Figuren, so passt jede zur Harmonie. */
const DREIKLANG = [[69, 72, 76], [65, 69, 72], [67, 72, 76], [67, 71, 74], [69, 72, 76], [65, 69, 72], [65, 69, 74], [64, 68, 71]] as const;
/** Achtel aus dem Akkord: 0 bis 2 sind seine Töne, 3 bis 5 dieselben eine Oktave höher, `null` ist Pause. */
const figur = (n: number, stufen: readonly (number | null)[], instrument: Instrument, laut: number, hoeher = 0, dauer = 0.4): Note[] =>
  stufen.flatMap((s, i) => (s === null ? [] : [{ schlag: i / 2, dauer, midi: DREIKLANG[n]![s % 3]! + 12 * Math.floor(s / 3) + hoeher, laut, instrument }]));
const zupfbass = (n: number, wann: readonly number[], laut: number): Note[] =>
  wann.map((schlag, i) => ({ schlag, dauer: 0.45, midi: midiAus((i % 2 ? QUINTE : GRUND)[n]!), laut, instrument: 'bass' }));

const schlagwerk = (instrument: Instrument, wann: readonly number[], laut: number, midi = 60): Note[] =>
  wann.map((schlag) => ({ schlag, dauer: 0.25, midi, laut, instrument }));
const NACHSCHLAG = [0.5, 1.5, 2.5, 3.5] as const;

/** Laufender Bass in Achteln: Grundton, Quinte, Oktave. Er ist der Motor der beiden schnellen Stufen. */
const motor = (nr: number, laut: number): Note[] => Array.from({ length: 8 }, (_, i) => ({
  schlag: i / 2, dauer: 0.42, midi: midiAus(GRUND[nr]!) + (i % 4 === 3 ? 12 : i % 4 === 2 ? 7 : 0), laut: (i % 2 ? 0.75 : 1) * laut, instrument: 'treiber' as const,
}));

/** Je Takt: wann es klopft, wie hoch (unter 60 ein dickes Rohr, darüber ein dünnes) und wie laut. Sieben Takte gegen acht der Harmonie: So fällt es jede Runde anders. */
const KLOPFTAKTE: readonly (readonly (readonly [schlag: number, midi: number, laut: number])[])[] = [
  [[0.75, 48, 0.5], [1, 67, 0.45]], [[2.25, 72, 0.5]], [[0.5, 64, 0.4], [3.25, 46, 0.5], [3.5, 46, 0.35]], [], [[1.75, 76, 0.45], [2, 76, 0.35], [2.25, 50, 0.5]], [[3, 69, 0.45]], [[0.25, 46, 0.5], [2.75, 64, 0.4]],
];

const _ = null;
const BETT: Record<Bett, (n: number) => Note[]> = {
  // Tee tropft in den Becher, die Küchenuhr tickt.
  bett_kessel: (n) => [
    ...figur(n, n % 2 ? [3, _, _, 1, _, _, 2, _] : [2, _, _, 3, _, _, _, _], 'glas', 0.6), ...zupfbass(n, [0, 2], 0.6), ...schlagwerk('uhr', [1, 3], 0.4, 84),
  ],
  // Flirrend und nie still, mit Halbtönen dazwischen wie ein Zickzackflug.
  bett_fliege: (n) => [
    ...figur(n, [2, 2, 1, 2, 3, 2, 1, 0], 'zupf', 0.6, 0, 0.35).map((x, i) => (i % 4 === 1 ? { ...x, midi: x.midi + 1 } : x)),
    ...zupfbass(n, [0, 2.5], 0.5), ...schlagwerk('holz', n % 2 ? [1, 3, 3.5] : [1, 3], 0.25, 84),
  ],
  // Rührt im Kreis: hinauf und wieder hinunter, der Löffel schabt nach.
  bett_suppe: (n) => [
    ...figur(n, [0, 1, 2, 3, 2, 1, 0, _], 'zupf', 0.5, -12, 0.45), ...zupfbass(n, [0, 2], 0.7), ...schlagwerk('besen', [0.5, 2.5], 0.35),
    ...(n % 2 ? figur(n, [_, _, _, _, 3, _, 2, _], 'kalimba', 0.5) : []),
  ],
  // Dunkel: ein gehaltenes Brummen, darüber tickt und tastet es unregelmäßig.
  bett_kabel: (n) => [
    { schlag: 0, dauer: 3.7, midi: midiAus(GRUND[n]!) + 24, laut: 0.22, instrument: 'teppich' },
    ...figur(n, n % 2 ? [_, 0, _, _, 2, _, _, 1] : [_, _, 1, _, _, 0, _, _], 'zupf', 0.6), ...schlagwerk('uhr', n % 2 ? [0, 0.5, 2, 3] : [0, 1.5, 2, 3.5], 0.4, 91),
  ],
  // Die Trommel dreht: rumpel und schlapp, darüber hüpft es paarweise wie die Socken.
  bett_socken: (n) => [
    ...schlagwerk('pauke', [0, 2], 0.4, 50), ...schlagwerk('besen', [0.5, 1.5, 2.5, 3.5], 0.3), ...zupfbass(n, [0, 1.5, 3], 0.5),
    ...figur(n, [2, 2, _, 1, 1, _, 3, 3], 'kalimba', 0.5),
  ],
  // Es tropft neben den Takt, und jemand klopft das Rohr ab.
  bett_rohr: (n) => [
    ...figur(n, n % 2 ? [_, 4, _, _, 3, _, 2, _] : [_, _, 3, _, _, 4, _, _], 'glas', 0.5), ...zupfbass(n, [0, 1.5, 2.5], 0.6), ...schlagwerk('holz', n % 2 ? [1, 3] : [1, 1.5, 3], 0.3, 72),
  ],
  // Schaukelt von einem Ton zum weitesten und zurück wie die Stangen.
  bett_teller: (n) => [
    ...figur(n, [0, 4, 0, 5, 1, 4, 1, 3], 'kalimba', 0.5), ...zupfbass(n, [0, 2], 0.6), ...schlagwerk('uhr', [0.5, 1.5, 2.5, 3.5], 0.3, 96),
  ],
  // Auf leisen Pfoten: Der Bass schleicht jeden Schlag einen Ton weiter, darüber zuckt ab und zu der Schwanz.
  bett_katze: (n) => [
    ...[0, 1, 2, 3].map((i): Note => ({ schlag: i, dauer: 0.6, midi: midiAus(GRUND[n]!) + 12 + [0, 3, 5, 6][i]!, laut: 0.6, instrument: 'bass' })),
    ...figur(n, n % 2 ? [_, _, _, 2, 3, _, _, _] : [_, _, _, _, _, 3, 2, _], 'zupf', 0.5), ...schlagwerk('besen', [1, 3], 0.25),
  ],
  // Stampft und schlurft wie jemand, der den Eimer hinausträgt.
  bett_muell: (n) => [
    ...schlagwerk('pauke', [0, 1.5, 2], 0.4, 52), ...schlagwerk('rassel', NACHSCHLAG, 0.25), ...zupfbass(n, [0, 1.5, 2, 3], 0.6), ...figur(n, [0, _, 2, 0, _, 2, 1, _], 'zupf', 0.6),
  ],
  // Stufe um Stufe hinauf, am Ende klappt ein Deckel zu.
  bett_buecher: (n) => [
    ...figur(n, n % 2 ? [3, _, 2, _, 1, _, 0, _] : [0, _, 1, _, 2, _, 3, _], 'kalimba', 0.6), ...zupfbass(n, [0, 2, 3], 0.6), ...schlagwerk('holz', n % 2 ? [3.5] : [1.5, 3.5], 0.35, 67),
  ],
  // Fast dunkel, eine Spieldose ganz oben.
  bett_lampe: (n) => [
    { schlag: 0, dauer: 3.7, midi: midiAus(GRUND[n]!) + 24, laut: 0.18, instrument: 'teppich' },
    ...figur(n, n % 2 ? [3, _, 2, 4, _, _, 3, _] : [5, _, 4, _, 3, _, _, _], 'glas', 0.45, 12), ...schlagwerk('uhr', [2], 0.3, 88),
  ],
  // Klick, klack: Frage auf der Eins, Antwort auf der Drei, und jedes Mal springt etwas anderes um.
  bett_schalter: (n) => [
    ...schlagwerk('holz', n % 2 ? [0, 0.5, 2, 2.5] : [0, 0.5, 2.5, 3], 0.4, 88), ...zupfbass(n, [0, 1.5, 2], 0.6),
    ...figur(n, n % 2 ? [_, 3, _, 1, _, 2, _, 4] : [0, _, 3, _, 1, _, 4, _], 'zupf', 0.55),
  ],
  // Ein Marsch wie aus dem Vorabendprogramm: Bis es den Knopf gedrückt hat, hört man kaum mehr als den Auftakt.
  bett_fernseher: (n) => [
    ...schlagwerk('pauke', [0, 2], 0.35, 50), ...schlagwerk('besen', NACHSCHLAG, 0.25), ...zupfbass(n, [0, 1, 2, 3], 0.55), ...figur(n, n % 2 ? [3, _, 3, 2, 3, _, 4, _] : [0, _, 0, 1, 2, _, 3, _], 'zupf', 0.55),
  ],
  // Es klopft aus wechselnden Rohren, jeden Takt woanders und nie dort, wo man es erwartet; dazwischen zieht nur der Bass. Mehr wäre Lärm, und der soll ja gerade weg.
  bett_heizung: (n) => [
    ...KLOPFTAKTE[n % KLOPFTAKTE.length]!.map(([schlag, midi, laut]): Note => ({ schlag, dauer: 0.3, midi, laut, instrument: midi < 60 ? 'pauke' : 'holz' })),
    ...zupfbass(n, n % 2 ? [0, 2.5] : [0, 1.5], 0.55), ...figur(n, n % 4 === 3 ? [_, _, 2, _, _, 1, _, _] : n % 2 ? [_, _, _, _, 1, _, _, _] : [_, _, 0, _, _, _, _, _], 'kalimba', 0.4),
  ],
  // Die Zeit hakt: Eine Uhr tickt ungleich, der Bass zieht nach, und darüber läuft eine Figur, die immer wieder an derselben Stelle hängt.
  bett_planet: (n) => [
    ...schlagwerk('uhr', n % 2 ? [0, 0.75, 2, 2.25, 3.5] : [0, 1, 1.5, 2.75], 0.4, 84), ...zupfbass(n, n % 2 ? [0, 2.5] : [0, 1.75], 0.55), ...schlagwerk('pauke', [0], 0.3, 44),
    ...figur(n, n % 2 ? [_, 2, 2, _, _, 2, _, _] : [0, _, 1, _, 2, _, 1, 0], 'kalimba', 0.45),
  ],
  // Ein Agentenfilm aus Pappe: Der Bass schleicht, eine Uhr tickt durch, und die Figur springt eine Oktave, wenn es ernst wird.
  bett_waffe: (n) => [
    ...zupfbass(n, [0, 0.75, 1.5, 2, 2.75, 3.5], 0.6), ...schlagwerk('uhr', NACHSCHLAG, 0.35, 86), ...schlagwerk('pauke', n % 4 === 3 ? [0, 3, 3.5] : [0], 0.3, 46),
    ...figur(n, n % 2 ? [_, 3, _, 2, 5, _, 4, _] : [0, _, _, 1, _, 2, _, _], 'stich', 0.35),
  ],
  // Der Kolben stampft durch, darüber stottert es: Erst wenn alle Stecker draußen sind, ist Ruhe.
  bett_motor: (n) => [
    ...motor(n, 0.45), ...schlagwerk('pauke', [0, 1, 2, 3], 0.3, 48), ...schlagwerk('rassel', n % 2 ? [0.5, 1.5, 1.75, 2.5, 3.5] : NACHSCHLAG, 0.25), ...figur(n, n % 2 ? [3, 3, _, 2, _, 3, _, 4] : [_, 0, 0, _, 2, _, 3, _], 'zupf', 0.5),
  ],
  // Es schwappt hin und her: links auf der Eins, rechts auf der Drei, und dazwischen tropft es.
  bett_wanne: (n) => [
    ...schlagwerk('besen', n % 2 ? [0, 0.75, 2, 2.75] : [0, 1.5, 2, 3.5], 0.3), ...zupfbass(n, [0, 2, 3], 0.6), ...figur(n, n % 2 ? [0, _, 2, 3, _, 4, _, 2] : [_, 4, _, 3, 2, _, 0, _], 'zupf', 0.55),
  ],
};

/** Alle Noten eines Takts. `seitWechsel` zählt die Takte in dieser Stufe: Die Melodie setzt erst im zweiten ein. */
export function takt(stufe: Musikstufe, nr: number, seitWechsel: number): Note[] {
  const n = nr % TAKTE;
  const singt = seitWechsel >= 1;
  if (stufe === 'ruhig') {
    return [
      ...lies(RUHIG[n]!, 'kalimba', 0.7),
      { schlag: 0, dauer: 0.8, midi: midiAus(GRUND[n]!), laut: 0.75, instrument: 'bass' },
      { schlag: 2, dauer: 0.8, midi: midiAus(QUINTE[n]!), laut: 0.6, instrument: 'bass' },
      { schlag: 1, dauer: 0.3, midi: midiAus(AKKORD[n]!), laut: 0.3, instrument: 'zupf' },
      ...schlagwerk('uhr', [1, 3], 0.35, 79),
    ];
  }
  if (stufe === 'jagd') {
    return [
      ...motor(n, 0.6), ...(singt ? lies(JAGD[n]!, 'stich', 0.75) : []),
      ...schlagwerk('pauke', [0, 2], 0.45, 45), ...schlagwerk('rassel', NACHSCHLAG, 0.25),
      ...(n % 4 === 3 ? schlagwerk('holz', [3, 3.5], 0.35, 79) : []),
    ];
  }
  if (stufe === 'frei') {
    return [
      ...figur(n, singt ? [2, 1, 3, 2, 4, 3, 2, 1] : [2, _, 3, _, 4, _, 3, _], 'kalimba', 0.7), ...zupfbass(n, [0, 1.5, 2, 3.5], 0.7),
      ...schlagwerk('rassel', NACHSCHLAG, 0.35), ...schlagwerk('holz', n % 4 === 3 ? [1, 3, 3.5] : [1, 3], 0.35, 84),
    ];
  }
  if (stufe !== 'endspurt') return BETT[stufe](n);
  return [
    ...motor(n, 0.7), ...(singt ? lies(ENDSPURT[n]!, 'stich', 0.95) : []),
    ...schlagwerk('pauke', [0, 1, 2, 3], 0.5, 45), ...schlagwerk('rassel', NACHSCHLAG, 0.35), ...schlagwerk('besen', [1, 3], 0.5),
    ...(n % 4 === 3 ? schlagwerk('holz', [2, 2.5, 3, 3.5], 0.4, 84) : []),
  ];
}

// ---------------------------------------------------------------- Welche Stufe passt zur Lage

/** Ab hier jagt die Hand, und erst darunter ist wieder Ruhe. Ein einziger Wert ließe die Musik an der Grenze flattern. */
export const JAGD_AB = 0.55;
export const RUHE_UNTER = 0.35;
/** So lange (s) muss die Gefahr vorbei sein, ehe die Musik es glaubt. */
export const RUHE_NACH = 5;

/** Merkt sich, wie lange es schon ruhig ist, und macht aus der Lage eine Stufe. Das Weggehen kommt in klang.ts obendrauf. */
export class Stufenwahl {
  private stufe: 'ruhig' | 'jagd' | 'endspurt' = 'ruhig';
  private gefahrUm = -Infinity;

  waehle(naehe: number, gefangen: boolean, endspurt: boolean, um: number): 'ruhig' | 'jagd' | 'endspurt' {
    if (endspurt) this.stufe = 'endspurt';
    // Nach dem Endspurt kommt nur eine neue Runde, und die beginnt ruhig.
    else if (this.stufe === 'endspurt') { this.stufe = 'ruhig'; this.gefahrUm = -Infinity; }
    if (this.stufe === 'endspurt') return this.stufe;
    if (naehe >= JAGD_AB || gefangen) { this.stufe = 'jagd'; this.gefahrUm = um; }
    else if (naehe >= RUHE_UNTER) this.gefahrUm = um;
    else if (um - this.gefahrUm >= RUHE_NACH) this.stufe = 'ruhig';
    return this.stufe;
  }
}

// ---------------------------------------------------------------- Spielwerk

/** Ausklang der alten Stufe (s). */
const AUSKLANG = 0.5;
/** Mit so viel ihrer Stärke beginnt eine neue Stufe; nach einem Takt ist sie ganz da. */
const EINSTIEG = 0.45;

const istBett = (s: Musikstufe | null): boolean => s !== null && s.startsWith('bett_');
/**
 * Auf welchem Schlag eine Stufe die andere ablösen darf. Meist wartet sie auf die Eins. Gefahr und freie Bahn dürfen schon
 * auf der Taktmitte einsetzen. Kommt das Alien zurück, kippt es auf dem nächsten Schlag: Das ist eine Warnung. Ebenso die
 * Betten, denn sie gehören zu einem Bild, das gerade umblendet.
 */
const darfWechseln = (von: Musikstufe | null, nach: Musikstufe, imTakt: number): boolean =>
  imTakt === 0 || von === 'frei' || istBett(von) || istBett(nach) || (imTakt === 2 && (nach === 'jagd' || nach === 'frei'));

export interface Wechsel { stufe: Musikstufe | null; um: number; schlagImTakt: number }

export class JagdMusik {
  private stufe: Musikstufe | null = null;
  private wunsch: Musikstufe | null = null;
  /** Der Regler der laufenden Stufe und seine Einblendung: von `leise` ab `ab` bis `voll` um `bis`. */
  private gleis: { g: GainNode; ab: number; bis: number; leise: number; voll: number } | null = null;
  private altGleise: { g: GainNode; bis: number }[] = [];
  private laeufe = new Set<Lauf>();
  private schlagUm = 0;
  private schlagNr = 0;
  private seitTakt = 0;
  /** Die letzten Wechsel auf der Uhr des Kontexts; für Prüfungen. */
  readonly wechsel: Wechsel[] = [];

  constructor(private readonly pult: Pult, private readonly ziel: AudioNode) {}

  get laeuft(): Musikstufe | null { return this.stufe; }

  wuensche(stufe: Musikstufe): void { this.wunsch = stufe; }

  /** Sofort verklingen: am Ende der Runde und beim Aufräumen. */
  halt(dauer = 1.2): void {
    const t = this.pult.ktx.currentTime;
    this.wunsch = null;
    if (!this.stufe) return;
    this.verklinge(t, dauer);
    this.stufe = null;
    this.merke(null, t, 0);
  }

  /** Legt fest, was bis `bis` erklingt. `klingt` falsch: Der Takt läuft weiter, aber keine Note belegt eine Stimme. */
  planeBis(bis: number, klingt: boolean): void {
    const jetzt = this.pult.ktx.currentTime;
    this.altGleise = this.altGleise.filter((a) => { if (a.bis > jetzt) return true; a.g.disconnect(); return false; });
    if (!this.wunsch) return;
    if (!this.stufe) {
      this.schlagNr = 0;
      this.schlagUm = jetzt + 0.05;
      this.beginne(this.wunsch, 0);
    }
    // Hing das Gerät, werden verpasste Schläge übersprungen statt auf einen Haufen gespielt.
    while (this.schlagUm < jetzt - 0.03) this.weiter();
    while (this.schlagUm < bis) {
      const imTakt = this.schlagNr % 4;
      if (this.wunsch !== this.stufe && darfWechseln(this.stufe, this.wunsch, imTakt)) this.beginne(this.wunsch, imTakt);
      if (klingt) this.spieleSchlag(imTakt);
      this.weiter();
    }
  }

  private get schlagS(): number { return 60 / TEMPO[this.stufe!]; }

  private weiter(): void {
    this.schlagUm += this.schlagS;
    this.schlagNr += 1;
  }

  private beginne(stufe: Musikstufe, imTakt: number): void {
    const um = this.schlagUm;
    const erste = this.stufe === null;
    if (!erste) this.verklinge(um, AUSKLANG);
    const voll = dbFaktor(MUSIK_DB[stufe] ?? 0);
    const g = this.pult.ktx.createGain();
    g.gain.value = 0;
    const leise = voll * (erste ? 0.05 : EINSTIEG);
    this.stufe = stufe;
    const bis = um + 4 * this.schlagS;
    g.gain.setValueAtTime(leise, um);
    g.gain.linearRampToValueAtTime(voll, bis);
    g.connect(this.ziel);
    this.gleis = { g, ab: um, bis, leise, voll };
    this.seitTakt = Math.floor(this.schlagNr / 4);
    this.merke(stufe, um, imTakt);
  }

  private verklinge(um: number, dauer: number): void {
    const g = this.gleis;
    if (!g) return;
    // Von der Stärke, die das Gleis dann wirklich hat: Ein Wechsel mitten im Einblenden darf nicht springen.
    // Selbst gerechnet, weil Firefox `cancelAndHoldAtTime` nicht kennt.
    const steht = um < g.ab ? 0 : g.leise + (g.voll - g.leise) * Math.min(1, (um - g.ab) / (g.bis - g.ab));
    const p = g.g.gain;
    p.cancelScheduledValues(um);
    p.linearRampToValueAtTime(steht, um);
    p.linearRampToValueAtTime(0, um + dauer);
    this.altGleise.push({ g: g.g, bis: um + dauer + 0.1 });
    this.gleis = null;
    const alte = this.laeufe;
    this.laeufe = new Set();
    // Lange Töne enden mit dem Gleis, sonst belegten sie stumm ihre Stimmen.
    this.pult.beende((l) => alte.has(l), um, dauer);
  }

  private merke(stufe: Musikstufe | null, um: number, schlagImTakt: number): void {
    this.wechsel.push({ stufe, um, schlagImTakt });
    if (this.wechsel.length > 20) this.wechsel.shift();
  }

  private spieleSchlag(imTakt: number): void {
    const nr = Math.floor(this.schlagNr / 4);
    for (const n of takt(this.stufe!, nr, nr - this.seitTakt)) {
      if (Math.floor(n.schlag) !== imTakt) continue;
      const l = this.pult.spiele(instrumentRezept(n, this.schlagS), {
        gruppe: 'musik', ziel: this.gleis!.g, um: this.schlagUm + (n.schlag - imTakt) * this.schlagS, laut: 1, wichtig: 0,
      });
      if (l) this.laeufe.add(l);
    }
    const jetzt = this.pult.ktx.currentTime;
    for (const l of this.laeufe) if (l.bis < jetzt) this.laeufe.delete(l);
  }
}
