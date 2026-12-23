/**
 * Die Musik der Fangjagd: EIN Stück in drei Stufen.
 *
 * Alle drei Stufen laufen über dieselben acht Takte Harmonie (a-Moll), und der Takt zählt beim Wechsel weiter.
 * So springt nie die Harmonie, es kommt nur mehr oder weniger dazu: Ruhig zupft und tickt es, in der Jagd läuft
 * der Bass los, im Endspurt zieht auch das Tempo an. Das Motiv „G E A G“ stammt aus dem alten Schuhkarton.
 *
 * Notenschrift und Instrumente kommen aus klang/musik.ts. Dessen Spielwerk kennt nur seine eigenen vier Stücke
 * und beginnt bei jedem Wechsel von vorn; deshalb steht hier ein eigenes.
 */
import { instrumentRezept, lies, midiAus, type Instrument, type Note } from '../../klang/musik';
import type { Lauf, Pult } from '../../klang/pult';
import { dbFaktor } from '../../klang/schicht';
import { MUSIK_DB } from './aussteuerung';

export const MUSIKSTUFEN = ['ruhig', 'jagd', 'endspurt'] as const;
export type Musikstufe = (typeof MUSIKSTUFEN)[number];

/** Länge des Stücks in Takten. */
export const TAKTE = 8;
/** Schläge je Minute. Ruhig und Jagd gleich schnell, damit der häufigste Wechsel nur eine Schicht dazulegt. */
export const TEMPO: Record<Musikstufe, number> = { ruhig: 112, jagd: 112, endspurt: 144 };

const GRUND = ['A2', 'F2', 'C3', 'G2', 'A2', 'F2', 'D3', 'E2'];
const QUINTE = ['E3', 'C3', 'G2', 'D3', 'E3', 'C3', 'A2', 'B2'];
const AKKORD = ['C4', 'A3', 'E4', 'B3', 'C4', 'A3', 'F4', 'G#3'];

const RUHIG = ['E4 . . . A4 . . .', '. . C5 . . . . .', 'G4 . E4 . . . . .', '. . . . D4 . . .', 'E4 . . . A4 . G4 .', '. . . . C5 . . .', 'A4 . F4 . . . . .', '. . B4 . G#4 . . .'];
const JAGD = ['A4 . E4 A4 C5 . A4 .', 'A4 . F4 . C5 . . .', 'G4 . E4 G4 C5 . G4 .', 'B4 . G4 . D4 . . .', 'A4 . E4 A4 C5 . E5 .', 'F5 . E5 . C5 . . .', 'D5 . A4 D5 F5 . D5 .', 'E5 . B4 . G#4 . . .'];
const ENDSPURT = ['E5 . C5 E5 A5 . E5 .', 'F5 . C5 F5 A5 . F5 .', 'G5 . E5 . C5 . E5 .', 'D5 . B4 D5 G5 . D5 .', 'E5 . C5 E5 A5 . E5 .', 'A5 . F5 . C5 . F5 .', 'F5 . D5 F5 A5 . F5 .', 'E5 . G#4 . B4 . E5 .'];

const schlagwerk = (instrument: Instrument, wann: readonly number[], laut: number, midi = 60): Note[] =>
  wann.map((schlag) => ({ schlag, dauer: 0.25, midi, laut, instrument }));
const NACHSCHLAG = [0.5, 1.5, 2.5, 3.5] as const;

/** Laufender Bass in Achteln: Grundton, Quinte, Oktave. Er ist der Motor der beiden schnellen Stufen. */
const motor = (nr: number, laut: number): Note[] => Array.from({ length: 8 }, (_, i) => ({
  schlag: i / 2, dauer: 0.42, midi: midiAus(GRUND[nr]!) + (i % 4 === 3 ? 12 : i % 4 === 2 ? 7 : 0), laut: (i % 2 ? 0.75 : 1) * laut, instrument: 'treiber' as const,
}));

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

/** Merkt sich, wie lange es schon ruhig ist, und macht aus der Lage eine Stufe. */
export class Stufenwahl {
  private stufe: Musikstufe = 'ruhig';
  private gefahrUm = -Infinity;

  waehle(naehe: number, imGlas: boolean, endspurt: boolean, um: number): Musikstufe {
    if (endspurt) this.stufe = 'endspurt';
    // Nach dem Endspurt kommt nur eine neue Runde, und die beginnt ruhig.
    else if (this.stufe === 'endspurt') { this.stufe = 'ruhig'; this.gefahrUm = -Infinity; }
    if (this.stufe === 'endspurt') return this.stufe;
    if (naehe >= JAGD_AB || imGlas) { this.stufe = 'jagd'; this.gefahrUm = um; }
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
      // Die Gefahr darf schon auf der Taktmitte einsetzen, alles andere wartet auf die Eins.
      if (this.wunsch !== this.stufe && (imTakt === 0 || (imTakt === 2 && this.wunsch === 'jagd'))) this.beginne(this.wunsch, imTakt);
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
