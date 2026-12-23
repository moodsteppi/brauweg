/**
 * Die Musik: vier Stücke, ein Motiv, ein Spielwerk, das im Takt wechselt.
 *
 * Alle Stücke teilen das Motiv „G E A G“. Am Tag hüpft es, nachts tropft es in Bruchstücken durch die
 * Dunkelheit, in der Tischflucht hetzt es in Moll, am Ende kommt es zur Ruhe. So klingt ein Wechsel nach
 * derselben Geschichte und nicht nach einem anderen Lied. Alles selbst geschrieben, keine Vorlage.
 *
 * Notenschrift: ein Takt sind acht Achtel, durch Leerzeichen getrennt. `.` ist Pause, `-` hält den Ton.
 */
import { dbFaktor, beben, bogen, midiHz, perk, zisch, type Rezept } from './schicht';
import { MUSIK_DB } from './aussteuerung';
import type { Lauf, Pult } from './pult';

export type Stueckname = 'tag' | 'nacht' | 'flucht' | 'ende';
export type Instrument = 'kalimba' | 'floete' | 'bass' | 'zupf' | 'rassel' | 'holz' | 'pauke' | 'teppich' | 'glas' | 'uhr' | 'stich' | 'treiber' | 'besen';

export interface Note {
  /** Beginn in Schlägen (Viertel) ab Taktanfang, 0 bis unter 4. */
  schlag: number;
  /** Länge in Schlägen. */
  dauer: number;
  midi: number;
  laut: number;
  instrument: Instrument;
}

export interface Stueck {
  tempo: number;
  takte: number;
  /** Verschiebt die zweite Achtel jedes Schlags nach hinten: 0 gerade, 0,1 leicht schaukelnd. */
  wiegen: number;
  /** Alle Noten eines Takts. `durchgang` zählt die Wiederholungen, damit eine Runde nicht leiert. */
  takt(nr: number, durchgang: number): Note[];
}

const HALBTON: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midiAus(name: string): number {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!m) throw new Error(`Keine Note: ${name}`);
  return 12 * (Number(m[3]) + 1) + HALBTON[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** Einen Takt Notenschrift lesen. */
export function lies(takt: string, instrument: Instrument, laut: number): Note[] {
  const noten: Note[] = [];
  const achtel = takt.trim().split(/\s+/);
  if (achtel.length !== 8) throw new Error(`Takt braucht acht Achtel: ${takt}`);
  achtel.forEach((z, i) => {
    if (z === '.') return;
    if (z === '-') {
      const letzte = noten[noten.length - 1];
      if (letzte) letzte.dauer += 0.5;
      return;
    }
    noten.push({ schlag: i / 2, dauer: 0.5, midi: midiAus(z), laut, instrument });
  });
  return noten;
}

const schlagwerk = (instrument: Instrument, schlaege: readonly number[], laut: number, midi = 60): Note[] =>
  schlaege.map((schlag) => ({ schlag, dauer: 0.25, midi, laut, instrument }));

// ---------------------------------------------------------------- Tag: verspielt, C-Dur

const TAG_MELODIE = [
  'G4 . E4 G4 A4 . G4 .', 'C5 . A4 . E4 . . .', 'A4 . F4 A4 C5 . A4 .', 'B4 . G4 . D4 . . .',
  'G4 . E4 G4 A4 . G4 .', 'C5 . E5 . D5 C5 A4 .', 'F4 . A4 . B4 . D5 .', 'C5 . . G4 C5 . . .',
  '. A4 . A4 C5 . . .', '. G4 . G4 E4 . . .', '. F4 . A4 D5 . C5 .', 'A4 . E4 . . . . .',
  '. A4 . A4 C5 . D5 .', 'E5 . C5 . G4 . . .', 'F#4 . A4 . C5 . A4 .', 'G4 . A4 . B4 . D5 .',
];
/** [Grundton, Quinte, Akkordton für den Nachschlag] je Takt. */
const TAG_BASS: readonly (readonly [string, string, string])[] = [
  ['C3', 'G2', 'E4'], ['A2', 'E3', 'C4'], ['F2', 'C3', 'A3'], ['G2', 'D3', 'B3'], ['C3', 'G2', 'E4'], ['A2', 'E3', 'C4'], ['D3', 'G2', 'F4'], ['C3', 'G2', 'E4'],
  ['F2', 'C3', 'A3'], ['C3', 'G2', 'E4'], ['D3', 'A2', 'F4'], ['A2', 'E3', 'C4'], ['F2', 'C3', 'A3'], ['C3', 'G2', 'E4'], ['D3', 'A2', 'C4'], ['G2', 'D3', 'B3'],
];

const tag: Stueck = {
  tempo: 104, takte: 16, wiegen: 0.09,
  takt(nr, durchgang) {
    const [grund, quinte, akkord] = TAG_BASS[nr]!;
    // Jeder zweite Durchgang lässt die Flöte singen und die Kalimba in den ersten vier Takten schweigen.
    const floete = durchgang % 2 === 1;
    const melodie = lies(TAG_MELODIE[nr]!, floete && nr < 8 ? 'floete' : 'kalimba', floete && nr < 8 ? 0.55 : 0.9);
    const noten = [
      ...melodie,
      { schlag: 0, dauer: 0.8, midi: midiAus(grund), laut: 0.9, instrument: 'bass' as const },
      { schlag: 2, dauer: 0.8, midi: midiAus(quinte), laut: 0.75, instrument: 'bass' as const },
      { schlag: 1, dauer: 0.3, midi: midiAus(akkord), laut: 0.4, instrument: 'zupf' as const },
      { schlag: 3, dauer: 0.3, midi: midiAus(akkord), laut: 0.35, instrument: 'zupf' as const },
      ...schlagwerk('rassel', [0.5, 1.5, 2.5, 3.5], 0.22),
    ];
    if (nr % 4 === 3) noten.push(...schlagwerk('holz', [3, 3.5], 0.35, 79));
    return noten;
  },
};

// ---------------------------------------------------------------- Nacht: kaum hörbar, gespannt, a-Moll

const NACHT_TROPFEN = ['. . . . . . . .', 'E5 . C5 . . . . .', '. . . . . . . .', '. . F5 . E5 . . .', '. . . . . . . .', 'E5 . C5 . F5 . E5 .', '. . . . . . . .', '. . . B4 . . A#4 .'];
/** Über zwei Takte gehalten: tiefer Ton und eine Reibung darüber. */
const NACHT_TEPPICH: readonly (readonly [string, string])[] = [['A2', 'E4'], ['A2', 'F4'], ['F2', 'E4'], ['E2', 'F4']];

const nacht: Stueck = {
  tempo: 60, takte: 8, wiegen: 0,
  takt(nr, durchgang) {
    const noten = lies(NACHT_TROPFEN[(nr + (durchgang % 2) * 2) % 8]!, 'glas', 0.8);
    if (nr % 2 === 0) {
      const [tief, hoch] = NACHT_TEPPICH[nr / 2]!;
      noten.push(
        { schlag: 0, dauer: 7.8, midi: midiAus(tief), laut: 0.55, instrument: 'teppich' },
        { schlag: 0, dauer: 7.8, midi: midiAus(hoch), laut: 0.4, instrument: 'teppich' },
      );
    }
    // Die Uhr im dunklen Zimmer: tick, tack.
    noten.push(...schlagwerk('uhr', [0, 2], 0.4, 84), ...schlagwerk('uhr', [1, 3], 0.3, 79));
    return noten;
  },
};

// ---------------------------------------------------------------- Tischflucht: treibend, a-Moll

const FLUCHT_MELODIE = [
  'E5 . C5 E5 F5 . E5 .', 'A4 . C5 . E5 . . .', 'F5 . D5 F5 A5 . F5 .', 'E5 . B4 . G#4 . . .',
  'E5 . C5 E5 F5 . E5 .', 'A5 . G5 . E5 . C5 .', 'D5 . F5 . E5 . D5 .', 'E5 . G#4 . B4 . D5 .',
];
const FLUCHT_GRUND = ['A2', 'A2', 'D3', 'E2', 'A2', 'C3', 'F2', 'E2'];

const flucht: Stueck = {
  tempo: 152, takte: 16, wiegen: 0,
  takt(nr, durchgang) {
    const satz = nr % 8;
    const grund = midiAus(FLUCHT_GRUND[satz]!);
    const noten: Note[] = [];
    // Laufender Bass in Achteln: Grundton, dazwischen die Oktave. Das ist der Motor des Stücks.
    for (let i = 0; i < 8; i += 1) noten.push({ schlag: i / 2, dauer: 0.42, midi: grund + (i % 4 === 3 ? 12 : i % 4 === 2 ? 7 : 0), laut: i % 2 ? 0.55 : 0.7, instrument: 'treiber' });
    noten.push(...schlagwerk('pauke', [0, 2], 0.55, 45), ...schlagwerk('besen', [1, 3], 0.6), ...schlagwerk('rassel', [0.5, 1.5, 2.5, 3.5], 0.3));
    // Zwei Takte Anlauf ohne Melodie, damit der Wechsel erst treibt und dann singt.
    if (durchgang > 0 || nr >= 2) noten.push(...lies(FLUCHT_MELODIE[satz]!, 'stich', nr >= 8 ? 1 : 0.85));
    if (satz === 7) noten.push(...schlagwerk('holz', [2, 2.5, 3, 3.5], 0.45, 84));
    return noten;
  },
};

// ---------------------------------------------------------------- Ende: Ausklang, C-Dur

const ENDE_MELODIE = ['G4 - E4 - A4 - G4 -', 'C5 - - - . . . .', 'A4 - F4 - G4 - E4 -', 'D4 - - - . . . .', 'G4 - E4 - A4 - G4 -', 'E5 - - - D5 - . .', 'F4 - A4 - B4 - D5 -', 'C5 - - - - - . .'];
const ENDE_GRUND = ['C3', 'A2', 'F2', 'G2', 'C3', 'A2', 'G2', 'C3'];

const ende: Stueck = {
  tempo: 76, takte: 8, wiegen: 0,
  takt: (nr) => [
    ...lies(ENDE_MELODIE[nr]!, 'kalimba', 0.8),
    { schlag: 0, dauer: 3.8, midi: midiAus(ENDE_GRUND[nr]!), laut: 0.35, instrument: 'teppich' },
    { schlag: 2, dauer: 0.8, midi: midiAus(ENDE_GRUND[nr]!) + 12, laut: 0.5, instrument: 'bass' },
  ],
};

export const STUECKE: Record<Stueckname, Stueck> = { tag, nacht, flucht, ende };

// ---------------------------------------------------------------- Instrumente: je Note genau eine Quelle

export function instrumentRezept(n: Note, schlagS: number): Rezept {
  const hz = midiHz(n.midi);
  const d = n.dauer * schlagS;
  switch (n.instrument) {
    case 'kalimba': return [perk('triangle', hz, hz, Math.max(0.42, d), n.laut, 0, { art: 'lowpass', q: 0.7, bahn: [[0, 3200], [Math.max(0.42, d), 700]] })];
    case 'glas': return [perk('sine', hz, hz, 1.3, n.laut)];
    case 'floete': return [{ quelle: 'triangle', ab: 0, dauer: d * 0.95, laut: n.laut, hoehe: beben([[0, hz * 0.985], [0.05, hz], [d, hz]], 5.2, 0.007), huelle: bogen(d * 0.95, 0.04, d * 0.4) }];
    case 'bass': return [perk('triangle', hz * 1.02, hz, d, n.laut, 0, { art: 'lowpass', q: 0.8, bahn: [[0, 1200], [d, 300]] })];
    case 'zupf': return [perk('square', hz, hz, d, n.laut * 0.6, 0, { art: 'lowpass', q: 0.8, bahn: [[0, 1700], [d, 500]] })];
    // Gehalten statt gezupft: Der Druck kommt aus der Dauer, nicht aus einer Spitze, die der Begrenzer kappt.
    case 'treiber': return [{ quelle: 'sawtooth', ab: 0, dauer: d * 0.95, laut: n.laut * 0.7, hoehe: [[0, hz], [d, hz]], huelle: bogen(d * 0.95, 0.006, d * 0.45), filter: { art: 'lowpass', q: 1.5, bahn: [[0, 1500], [d * 0.95, 420]] } }];
    case 'stich': return [perk('square', hz, hz, Math.min(0.3, d * 1.3), n.laut * 0.5, 0, { art: 'lowpass', q: 1.2, bahn: [[0, 3400], [0.24, 900]] })];
    case 'teppich': return [{ quelle: 'triangle', ab: 0, dauer: d, laut: n.laut, hoehe: beben([[0, hz], [d, hz]], 0.45, 0.004), huelle: bogen(d, d * 0.3, d * 0.35) }];
    case 'rassel': return [zisch('highpass', 5200, 6800, 0.6, 0.05, n.laut)];
    case 'besen': return [zisch('bandpass', 2300, 1300, 0.6, 0.14, n.laut)];
    case 'holz': return [perk('sine', hz * 1.25, hz, 0.06, n.laut)];
    case 'uhr': return [perk('square', hz, hz * 0.96, 0.035, n.laut, 0, { art: 'bandpass', q: 5, bahn: [[0, hz * 1.6], [0.035, hz * 1.6]] })];
    case 'pauke': return [perk('triangle', hz * 1.7, hz * 0.6, 0.17, n.laut)];
  }
}

// ---------------------------------------------------------------- Spielwerk

/** So lange darf die alte Musik nach dem Wechsel noch ausklingen (s). */
const AUSKLANG = 0.6;
/** Anlauf des neuen Stücks (s). Die Flucht setzt sofort ein, alles andere schleicht sich an. */
const ANLAUF: Record<Stueckname, number> = { tag: 1.2, nacht: 2.5, flucht: 0.15, ende: 0.8 };

/**
 * Plant Schlag für Schlag voraus. `planeBis` wird mehrmals je Sekunde gerufen und legt nur fest, was in
 * den nächsten Zehntelsekunden erklingt; ein Wechsel wartet deshalb höchstens bis zum nächsten Takt.
 */
export class Spielwerk {
  private stueck: Stueckname | null = null;
  private gleis: GainNode | null = null;
  private naechstes: { name: Stueckname; seit: number } | null = null;
  private laeufe = new Set<Lauf>();
  private schlagNr = 0;
  private schlagUm = 0;
  /** Beginn des laufenden Stücks auf der Uhr des Kontexts; für Prüfungen. */
  readonly wechsel: { name: Stueckname; um: number; schlagImTakt: number }[] = [];

  constructor(private readonly pult: Pult) {}

  get laeuft(): Stueckname | null {
    return this.stueck;
  }

  wuensche(name: Stueckname): void {
    if (name === (this.naechstes?.name ?? this.stueck)) return;
    this.naechstes = name === this.stueck ? null : { name, seit: this.pult.ktx.currentTime };
  }

  planeBis(bis: number, klingt: boolean): void {
    const jetzt = this.pult.ktx.currentTime;
    if (!this.stueck) {
      if (!this.naechstes) return;
      this.beginne(this.naechstes.name, jetzt + 0.05, 0);
    }
    // Hing der Rechner, werden verpasste Schläge übersprungen statt auf einen Haufen gespielt.
    while (this.schlagUm < jetzt - 0.03) this.weiter();
    while (this.schlagUm < bis) {
      const imTakt = this.schlagNr % 4;
      const n = this.naechstes;
      // Flucht und Ende warten nicht auf den ganzen Takt, sie kommen auf dem nächsten Schlag.
      if (n && (imTakt === 0 || n.name === 'flucht' || n.name === 'ende')) {
        this.beginne(n.name, this.schlagUm, imTakt);
      }
      if (klingt) this.spieleSchlag();
      this.weiter();
    }
  }

  private get schlagS(): number {
    return 60 / STUECKE[this.stueck!].tempo;
  }

  private weiter(): void {
    this.schlagUm += this.schlagS;
    this.schlagNr += 1;
  }

  private beginne(name: Stueckname, um: number, schlagImTakt: number): void {
    const k = this.pult.ktx;
    if (this.gleis) {
      const altes = this.gleis;
      altes.gain.cancelScheduledValues(um);
      altes.gain.setValueAtTime(this.stueck ? musikFaktor(this.stueck) : 0, um);
      altes.gain.linearRampToValueAtTime(0, um + AUSKLANG);
      const alte = this.laeufe;
      this.laeufe = new Set();
      // Lange Töne enden mit dem Gleis, sonst belegten sie stumm ihre Stimmen.
      this.pult.beende((l) => alte.has(l), um, AUSKLANG);
    }
    const g = k.createGain();
    g.gain.setValueAtTime(0, 0);
    g.gain.setValueAtTime(name === 'flucht' ? musikFaktor(name) * 0.5 : 0.0001, um);
    g.gain.linearRampToValueAtTime(musikFaktor(name), um + ANLAUF[name]);
    g.connect(this.pult.musik);
    this.gleis = g;
    this.stueck = name;
    this.naechstes = null;
    this.schlagUm = um;
    this.schlagNr = 0;
    this.wechsel.push({ name, um, schlagImTakt });
    if (this.wechsel.length > 20) this.wechsel.shift();
  }

  private spieleSchlag(): void {
    const s = STUECKE[this.stueck!];
    const takt = Math.floor(this.schlagNr / 4);
    const imTakt = this.schlagNr % 4;
    const noten = s.takt(takt % s.takte, Math.floor(takt / s.takte));
    for (const n of noten) {
      if (Math.floor(n.schlag) !== imTakt) continue;
      const halb = n.schlag % 1 === 0.5 ? s.wiegen : 0;
      const l = this.pult.spiele(instrumentRezept(n, this.schlagS), {
        gruppe: 'musik', ziel: this.gleis!, um: this.schlagUm + (n.schlag - imTakt + halb) * this.schlagS, laut: 1, wichtig: 0,
      });
      if (l) this.laeufe.add(l);
    }
    const jetzt = this.pult.ktx.currentTime;
    for (const l of this.laeufe) if (l.bis < jetzt) this.laeufe.delete(l);
  }
}

const musikFaktor = (name: Stueckname): number => dbFaktor(MUSIK_DB[name] ?? 0);
