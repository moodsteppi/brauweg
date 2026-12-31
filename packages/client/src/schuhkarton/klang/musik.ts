/**
 * Notenschrift und Instrumente. Die Stücke selbst stehen in jagd/klang/musik.ts. Alles selbst geschrieben, keine Vorlage.
 *
 * Notenschrift: ein Takt sind acht Achtel, durch Leerzeichen getrennt. `.` ist Pause, `-` hält den Ton.
 */
import { beben, bogen, midiHz, perk, zisch, type Rezept } from './schicht';

export type Instrument = 'kalimba' | 'bass' | 'zupf' | 'rassel' | 'holz' | 'pauke' | 'teppich' | 'glas' | 'uhr' | 'stich' | 'treiber' | 'besen';

export interface Note<I extends string = Instrument> {
  /** Beginn in Schlägen (Viertel) ab Taktanfang, 0 bis unter 4. */
  schlag: number;
  /** Länge in Schlägen. */
  dauer: number;
  midi: number;
  laut: number;
  instrument: I;
}

const HALBTON: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midiAus(name: string): number {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!m) throw new Error(`Keine Note: ${name}`);
  return 12 * (Number(m[3]) + 1) + HALBTON[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** Einen Takt Notenschrift lesen. */
export function lies<I extends string = Instrument>(takt: string, instrument: I, laut: number): Note<I>[] {
  const noten: Note<I>[] = [];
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

// ---------------------------------------------------------------- Instrumente: je Note genau eine Quelle

export function instrumentRezept(n: Note, schlagS: number): Rezept {
  const hz = midiHz(n.midi);
  const d = n.dauer * schlagS;
  switch (n.instrument) {
    case 'kalimba': return [perk('triangle', hz, hz, Math.max(0.42, d), n.laut, 0, { art: 'lowpass', q: 0.7, bahn: [[0, 3200], [Math.max(0.42, d), 700]] })];
    case 'glas': return [perk('sine', hz, hz, 1.3, n.laut)];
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
