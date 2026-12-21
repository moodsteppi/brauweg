/**
 * Musik des Kartrennens, selbst komponiert per Code (Robin, 06.12.2026), seit
 * dem 08.12.2026 je Welt mit eigener Besetzung und zwei Stücken im Wechsel
 * (Robin: „vielleicht auch verschiedene Hintergrundsounds mal wechseln
 * Musik“). Kein Byte Audio im Bundle: Alles wird beim Spielen gerechnet.
 *
 * | Welt | Besetzung | Stücke |
 * |---|---|---|
 * | Burghof (mit Kuhweide) | Flöte, Laute, Bass, Rahmentrommel, Schellen | Spielleute-Tanz, Ritter-Galopp |
 * | Burghof bei Nacht | Spieluhr, Harfe, sanfter Bass, Rassel | Laternenlied, Nachtwache |
 * | Wolkeninsel | Glockenspiel, Harfe, Flächenklang, Triangel | Wolkenwalzer, Himmelsleiter |
 * | Piratenbucht | Akkordeon, Um-pa-Begleitung, Stampfen, Klatschen | Seemannslied, Hafenpolka |
 * | Bergwerk | Horn, Tuba, Amboss, Trommel, Rassel | Hammerlied, Lorenfahrt |
 *
 * Schreibweise der Stücke: je Takt `takt` Achtel (8 = 4/4, 6 = 6/8); `-` hält
 * den Ton, `.` ist Pause; Noten wie `F#5` oder `Bb4`. Je Takt ein Akkord.
 */

import { ton, rausch, weg } from './klangweg';

// ---------------------------------------------------------------------------
// Noten
// ---------------------------------------------------------------------------

const STAMM: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Halbtöne über C einer Tonbezeichnung ohne Oktave (`F#`, `Bb`, `E`). */
function halbton(name: string): number {
  const stamm = STAMM[name[0]!];
  if (stamm === undefined) throw new Error(`Unbekannte Note ${name}`);
  const vorz = name.slice(1);
  return stamm + (vorz === '#' ? 1 : vorz === 'b' ? -1 : 0);
}

/** Frequenz aus Halbton über C und Oktave (A4 = 440 Hz). */
export const hzAus = (halb: number, oktave: number): number => 440 * 2 ** ((halb + 12 * (oktave + 1) - 69) / 12);

export function notenHz(n: string): number {
  const m = /^([A-G][#b]?)(\d)$/.exec(n);
  if (!m) throw new Error(`Unbekannte Note ${n}`);
  return hzAus(halbton(m[1]!), Number(m[2]));
}

/** Dreiklang eines Akkordsymbols (`Dm`, `F#`, `Bb`) als Halbtöne über C: Grundton, Terz, Quinte. */
export function akkordToene(sym: string): [number, number, number] {
  const m = /^([A-G][#b]?)(m?)$/.exec(sym);
  if (!m) throw new Error(`Unbekannter Akkord ${sym}`);
  const g = halbton(m[1]!);
  return [g, g + (m[2] ? 3 : 4), g + 7];
}

export interface Stueck {
  name: string;
  bpm: number;
  /** Achtel je Takt: 8 für 4/4, 6 für 6/8. */
  takt: 6 | 8;
  melodie: string[];
  akkorde: string[];
}

export interface Note {
  hz: number;
  achtel: number;
}

/** Die Melodie als Liste je Achtel: Note mit Länge, `null` wo nichts beginnt. */
export function notenAus(melodie: readonly string[]): (Note | null)[] {
  const zeichen = melodie.join(' ').split(/\s+/).filter(Boolean);
  const aus: (Note | null)[] = zeichen.map(() => null);
  let letzte: Note | null = null;
  zeichen.forEach((z, i) => {
    if (z === '-') {
      if (letzte) letzte.achtel += 1;
    } else if (z === '.') {
      letzte = null;
    } else {
      letzte = { hz: notenHz(z), achtel: 1 };
      aus[i] = letzte;
    }
  });
  return aus;
}

// ---------------------------------------------------------------------------
// Die Stücke
// ---------------------------------------------------------------------------

/** Burghof: der Tanz seit #624, in D-Dorisch, wie von Spielleuten auf dem Burghof. */
const SPIELLEUTE_TANZ: Stueck = {
  name: 'Spielleute-Tanz',
  bpm: 138,
  takt: 8,
  melodie: [
    'D5 - A4 - D5 E5 F5 -', 'E5 D5 C5 - A4 - - .', 'D5 - A4 - D5 E5 F5 G5', 'A5 - - G5 F5 - E5 -',
    'F5 - E5 D5 C5 - D5 E5', 'F5 - E5 D5 C5 - A4 -', 'B4 - C5 D5 E5 - C5 A4', 'D5 - - - . . A4 C5',
    'A5 - G5 A5 F5 - D5 -', 'G5 - F5 G5 E5 - C5 -', 'F5 - E5 F5 D5 - A4 -', 'E5 F5 G5 - A5 - - .',
    'A5 - G5 A5 F5 - D5 -', 'G5 - F5 G5 E5 - C5 -', 'F5 E5 D5 E5 C5 D5 B4 C5', 'D5 - - - D4 . . .',
  ],
  akkorde: ['Dm', 'C', 'Dm', 'Am', 'F', 'C', 'G', 'Dm', 'Dm', 'C', 'Dm', 'Am', 'Dm', 'C', 'G', 'Dm'],
};

/** Burghof: schneller Galopp in G-Dur, Dreiklänge nach oben wie ein Fanfarenzug. */
const RITTER_GALOPP: Stueck = {
  name: 'Ritter-Galopp',
  bpm: 152,
  takt: 8,
  melodie: [
    'D5 - G5 - B5 - G5 D5', 'E5 - G5 - C6 - G5 E5', 'F#5 - A5 - D5 - F#5 A5', 'G5 - - - D5 . . .',
    'B4 C5 D5 - G5 - D5 B4', 'C5 D5 E5 - G5 - E5 C5', 'A4 B4 C5 - E5 - D5 C5', 'D5 - - - F#5 - A5 -',
    'G5 - E5 - B4 - E5 G5', 'G5 - E5 - C5 - E5 G5', 'F#5 - D5 - A4 - D5 F#5', 'G5 - - - B5 - G5 -',
    'E5 - G5 C6 B5 - A5 G5', 'F#5 - A5 D6 C6 - A5 F#5', 'G5 - D5 - B4 - D5 -', 'G5 - - - G4 . . .',
  ],
  akkorde: ['G', 'C', 'D', 'G', 'G', 'C', 'Am', 'D', 'Em', 'C', 'D', 'G', 'C', 'D', 'G', 'G'],
};

/** Burghof bei Nacht: ruhiges Lied in a-Moll, die Spieluhr unter den Laternen. */
const LATERNENLIED: Stueck = {
  name: 'Laternenlied',
  bpm: 104,
  takt: 8,
  melodie: [
    'E5 - - - A4 - C5 -', 'B4 - A4 - E4 - - -', 'F4 - A4 - D5 - F5 -', 'E5 - - - G#4 - B4 -',
    'A4 - C5 - E5 - A5 -', 'G5 - F5 - C5 - A4 -', 'B4 - D5 - G5 - F5 -', 'E5 - - - - - . .',
    'A5 - G5 - F5 - C5 -', 'D5 - F5 - A5 - F5 -', 'E5 - D5 - B4 - G#4 -', 'A4 - - - E5 - - -',
    'F5 - E5 - C5 - A4 -', 'D5 - B4 - G4 - B4 -', 'E5 - - - B4 - G#4 -', 'A4 - - - - - . .',
  ],
  akkorde: ['Am', 'Am', 'Dm', 'E', 'Am', 'F', 'G', 'C', 'F', 'Dm', 'E', 'Am', 'F', 'G', 'E', 'Am'],
};

/** Burghof bei Nacht: wiegender 6/8 in d-Moll, die Wache dreht ihre Runde. */
const NACHTWACHE: Stueck = {
  name: 'Nachtwache',
  bpm: 112,
  takt: 6,
  melodie: [
    'D5 - - F5 E5 D5', 'A4 - - - - .', 'Bb4 - D5 G5 - F5', 'E5 - - C#5 - .',
    'D5 - F5 A5 - F5', 'D5 - - Bb4 - .', 'C5 - E5 G5 - E5', 'F5 - - - - .',
    'G5 - F5 E5 - D5', 'F5 - E5 D5 - A4', 'C#5 - E5 A5 - G5', 'F5 - - D5 - .',
    'D5 - F5 Bb5 - A5', 'G5 - Bb4 D5 - G5', 'E5 - - C#5 - E5', 'D5 - - - - .',
  ],
  akkorde: ['Dm', 'Dm', 'Gm', 'A', 'Dm', 'Bb', 'C', 'F', 'Gm', 'Dm', 'A', 'Dm', 'Bb', 'Gm', 'A', 'Dm'],
};

/** Wolkeninsel: Walzer in F-Dur, leicht wie die Inseln. */
const WOLKENWALZER: Stueck = {
  name: 'Wolkenwalzer',
  bpm: 150,
  takt: 6,
  melodie: [
    'C5 - F5 - A5 -', 'G5 - F5 - C5 -', 'D5 - F5 - Bb5 -', 'A5 - G5 - E5 -',
    'F5 - A5 - C6 -', 'A5 - F5 - D5 -', 'Bb4 - D5 - G5 -', 'E5 - - - . .',
    'F5 - D5 - Bb4 -', 'G5 - E5 - C5 -', 'A5 - E5 - C5 -', 'D5 - F5 - A5 -',
    'Bb5 - A5 - G5 -', 'E5 - G5 - Bb5 -', 'A5 - - - F5 -', 'F5 - - - . .',
  ],
  akkorde: ['F', 'F', 'Bb', 'C', 'F', 'Dm', 'Gm', 'C', 'Bb', 'C', 'Am', 'Dm', 'Gm', 'C', 'F', 'F'],
};

/** Wolkeninsel: C-Lydisch (mit Fis) — schwebt immer eine Stufe höher, wie eine Leiter in den Himmel. */
const HIMMELSLEITER: Stueck = {
  name: 'Himmelsleiter',
  bpm: 140,
  takt: 8,
  melodie: [
    'C5 E5 G5 - E5 G5 C6 -', 'D5 F#5 A5 - F#5 A5 D6 -', 'E6 - D6 C6 B5 - G5 -', 'A5 - F#5 - D5 - . .',
    'A4 C5 E5 A5 G5 - E5 -', 'F#5 - A5 - D6 - A5 -', 'B5 - A5 G5 D5 - G5 -', 'G5 - - - . . . .',
    'G5 - E5 G5 C6 - B5 -', 'A5 - F#5 A5 D6 - C6 -', 'B5 - G5 - E5 - G5 -', 'A5 - E5 - C5 - E5 -',
    'F5 - A5 - C6 - A5 -', 'F#5 - A5 - D6 - F#6 -', 'G6 - D6 - B5 - D6 -', 'C6 - - - . . . .',
  ],
  akkorde: ['C', 'D', 'C', 'D', 'Am', 'D', 'G', 'G', 'C', 'D', 'Em', 'Am', 'F', 'D', 'G', 'C'],
};

/** Piratenbucht: Shanty in e-Moll im 6/8, zum Mitstampfen. */
const SEEMANNSLIED: Stueck = {
  name: 'Seemannslied',
  bpm: 126,
  takt: 6,
  melodie: [
    'B4 - E5 E5 - F#5', 'G5 - E5 B4 - .', 'A4 - D5 D5 - E5', 'F#5 - D5 A4 - .',
    'B4 - E5 E5 - F#5', 'G5 - A5 B5 - G5', 'A5 - F#5 D5 - F#5', 'E5 - - - - .',
    'D5 - G5 G5 - A5', 'F#5 - D5 D5 - E5', 'G5 - E5 E5 - F#5', 'D#5 - B4 B4 - .',
    'E5 - G5 B5 - A5', 'F#5 - A5 D5 - E5', 'F#5 - D#5 B4 - D#5', 'E5 - - - - .',
  ],
  akkorde: ['Em', 'Em', 'D', 'D', 'Em', 'G', 'D', 'Em', 'G', 'D', 'Em', 'B', 'Em', 'D', 'B', 'Em'],
};

/** Piratenbucht: flotte Polka in G-Dur, wie aus der Hafenkneipe. */
const HAFENPOLKA: Stueck = {
  name: 'Hafenpolka',
  bpm: 160,
  takt: 8,
  melodie: [
    'D5 - B4 - G4 - B4 D5', 'C5 - A4 - F#4 - A4 C5', 'D5 C5 B4 A4 F#4 - A4 -', 'G4 - B4 - D5 - G5 -',
    'G5 F#5 G5 A5 B5 - G5 -', 'E5 - G5 - C5 - E5 -', 'D5 - F#5 A5 C6 - A5 F#5', 'G5 - - - D5 . . .',
    'E5 E5 G5 - E5 E5 C5 -', 'D5 D5 B4 - D5 - G5 -', 'F#5 - A5 - F#5 - D5 -', 'G5 - B5 - G5 - D5 -',
    'E5 F5 E5 D5 C5 - E5 -', 'D5 E5 D5 C5 B4 - D5 -', 'A4 B4 C5 D5 F#5 - A5 -', 'G5 - - - G4 . . .',
  ],
  akkorde: ['G', 'D', 'D', 'G', 'G', 'C', 'D', 'G', 'C', 'G', 'D', 'G', 'C', 'G', 'D', 'G'],
};

/** Bergwerk: Marsch in d-Moll, der Amboss schlägt den Takt. */
const HAMMERLIED: Stueck = {
  name: 'Hammerlied',
  bpm: 128,
  takt: 8,
  melodie: [
    'D4 - - F4 A4 - D5 -', 'C5 - A4 - F4 - E4 -', 'G4 - Bb4 - D5 - G4 -', 'A4 - - - . . . .',
    'Bb4 - D5 - F5 - D5 -', 'E5 - G5 - E5 - C5 -', 'F5 - E5 - D5 - C5 -', 'A4 - - - C#5 - E5 -',
    'F5 - - E5 D5 - A4 -', 'F4 - A4 - D5 - F5 -', 'G5 - F5 - D5 - Bb4 -', 'A4 - D5 - F5 - - -',
    'F5 - D5 - Bb4 - D5 -', 'E5 - C#5 - A4 - C#5 -', 'D5 - A4 - F4 - A4 -', 'D4 - - - . . . .',
  ],
  akkorde: ['Dm', 'Dm', 'Gm', 'Dm', 'Bb', 'C', 'F', 'A', 'Dm', 'Dm', 'Gm', 'Dm', 'Bb', 'A', 'Dm', 'Dm'],
};

/** Bergwerk: schnelle Lorenfahrt in a-Moll, die Rassel rattert wie die Schienen. */
const LORENFAHRT: Stueck = {
  name: 'Lorenfahrt',
  bpm: 150,
  takt: 8,
  melodie: [
    'A4 - C5 - E5 - C5 -', 'A4 B4 C5 D5 E5 - - -', 'D5 - B4 - G4 - B4 -', 'D5 E5 D5 C5 B4 - - -',
    'C5 - A4 - F4 - A4 -', 'C5 D5 C5 B4 A4 - - -', 'B4 - G#4 - E4 - G#4 -', 'B4 - - - E5 - - -',
    'E5 - A5 - E5 - C5 -', 'E5 F5 E5 D5 C5 - A4 -', 'D5 - G5 - D5 - B4 -', 'D5 E5 D5 C5 B4 - G4 -',
    'A4 - C5 - F5 - A5 -', 'G#5 - E5 - B4 - G#4 -', 'A4 - E5 - A5 - E5 -', 'A5 - - - A4 . . .',
  ],
  akkorde: ['Am', 'Am', 'G', 'G', 'F', 'F', 'E', 'E', 'Am', 'Am', 'G', 'G', 'F', 'E', 'Am', 'Am'],
};

export type Besetzungsname = 'burghof' | 'nacht' | 'wolke' | 'bucht' | 'berg';

/** Je Welt die Stücke; die Wache nimmt bei jedem Rennen ein anderes als zuletzt. */
export const MUSIK: Record<Besetzungsname, readonly Stueck[]> = {
  burghof: [SPIELLEUTE_TANZ, RITTER_GALOPP],
  nacht: [LATERNENLIED, NACHTWACHE],
  wolke: [WOLKENWALZER, HIMMELSLEITER],
  bucht: [SEEMANNSLIED, HAFENPOLKA],
  berg: [HAMMERLIED, LORENFAHRT],
};

/** Welche Besetzung zu einer Strecke gehört. Neue Welten (z. B. Sofies Hof) spielen erst einmal Burghof. */
export function besetzungFuer(welt: string | undefined, nacht: boolean): Besetzungsname {
  if (nacht) return 'nacht';
  if (welt === 'wolke' || welt === 'bucht' || welt === 'berg') return welt;
  return 'burghof';
}

const zuletzt = new Map<Besetzungsname, string>();

/**
 * Das Stück für dieses Rennen: im Wechsel, also nie zweimal hintereinander
 * dasselbe in derselben Welt. Das erste Mal entscheidet der Zufall.
 */
export function stueckWaehlen(b: Besetzungsname, zufall: () => number = Math.random): Stueck {
  const liste = MUSIK[b];
  const vorher = zuletzt.get(b);
  const frei = liste.filter((s) => s.name !== vorher);
  const s = frei[Math.floor(zufall() * frei.length)] ?? liste[0]!;
  zuletzt.set(b, s.name);
  return s;
}

// ---------------------------------------------------------------------------
// Instrumente (alle in den Musikweg)
// ---------------------------------------------------------------------------

function floete(frequenz: number, dauer: number, verz: number): void {
  const k = weg.ktx;
  if (!k || !weg.musik) return;
  const t = k.currentTime + verz;
  const o = k.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(frequenz, t);
  // Vibrato setzt erst nach dem Anblasen ein, wie bei einer echten Flöte.
  const lfo = k.createOscillator();
  lfo.frequency.value = 5.5;
  const tiefe = k.createGain();
  tiefe.gain.setValueAtTime(0, t);
  tiefe.gain.linearRampToValueAtTime(frequenz * 0.006, t + Math.min(0.25, dauer));
  lfo.connect(tiefe).connect(o.frequency);
  const hauch = k.createOscillator();
  hauch.type = 'sine';
  hauch.frequency.setValueAtTime(frequenz * 2, t);
  const hg = k.createGain();
  hg.gain.value = 0.25;
  hauch.connect(hg);
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
  g.gain.setValueAtTime(0.14, t + Math.max(0.04, dauer - 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(g);
  hg.connect(g);
  g.connect(weg.musik);
  for (const n of [o, lfo, hauch]) {
    n.start(t);
    n.stop(t + dauer + 0.05);
  }
}

/** Gezupft: hell im Anschlag, dann schnell dumpf. `welle` sawtooth = Laute, triangle = Harfe. */
function zupfen(frequenz: number, verz: number, laut: number, welle: OscillatorType = 'sawtooth', hall = 0.35): void {
  const k = weg.ktx;
  if (!k || !weg.musik) return;
  const t = k.currentTime + verz;
  const o = k.createOscillator();
  o.type = welle;
  o.frequency.setValueAtTime(frequenz, t);
  const f = k.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(3200, t);
  f.frequency.exponentialRampToValueAtTime(500, t + 0.2);
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + hall);
  o.connect(f).connect(g).connect(weg.musik);
  o.start(t);
  o.stop(t + hall + 0.05);
}

/** Glockenspiel und Spieluhr: Sinus mit den unharmonischen Teiltönen eines Metallstabs. */
function glocke(frequenz: number, dauer: number, verz: number, laut = 0.12): void {
  const aus = Math.max(0.5, Math.min(1.6, dauer * 1.5));
  ton(frequenz, aus, laut, 'sine', verz, undefined, weg.musik);
  ton(frequenz * 2.76, aus * 0.45, laut * 0.35, 'sine', verz, undefined, weg.musik);
  ton(frequenz * 5.4, aus * 0.2, laut * 0.15, 'sine', verz, undefined, weg.musik);
}

/** Akkordeon: zwei leicht verstimmte Zungen durch einen Bandpass, mit Balg-Tremolo. */
function akkordeon(frequenz: number, dauer: number, verz: number, laut = 0.09): void {
  const k = weg.ktx;
  if (!k || !weg.musik) return;
  const t = k.currentTime + verz;
  const f = k.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = Math.min(3000, frequenz * 2.5);
  f.Q.value = 0.7;
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + 0.03);
  g.gain.setValueAtTime(laut * 0.85, t + Math.max(0.04, dauer - 0.05));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  const trem = k.createOscillator();
  trem.frequency.value = 6;
  const tremTiefe = k.createGain();
  tremTiefe.gain.value = laut * 0.15;
  trem.connect(tremTiefe).connect(g.gain);
  const zungen = [frequenz * 0.9965, frequenz * 1.0035].map((hz) => {
    const o = k.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = hz;
    o.connect(f);
    return o;
  });
  f.connect(g).connect(weg.musik);
  for (const n of [...zungen, trem]) {
    n.start(t);
    n.stop(t + dauer + 0.05);
  }
}

/** Horn: weicher Sägezahn mit langsamem Ansatz und spätem Vibrato. */
function horn(frequenz: number, dauer: number, verz: number, laut = 0.11): void {
  const k = weg.ktx;
  if (!k || !weg.musik) return;
  const t = k.currentTime + verz;
  const o = k.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(frequenz, t);
  const lfo = k.createOscillator();
  lfo.frequency.value = 5;
  const tiefe = k.createGain();
  tiefe.gain.setValueAtTime(0, t);
  tiefe.gain.linearRampToValueAtTime(frequenz * 0.005, t + Math.min(0.3, dauer));
  lfo.connect(tiefe).connect(o.frequency);
  const f = k.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(500, t);
  f.frequency.linearRampToValueAtTime(1500, t + 0.08);
  f.Q.value = 1;
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + 0.06);
  g.gain.setValueAtTime(laut * 0.9, t + Math.max(0.07, dauer - 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(f).connect(g).connect(weg.musik);
  for (const n of [o, lfo]) {
    n.start(t);
    n.stop(t + dauer + 0.05);
  }
}

/** Gehaltener Flächenklang (Wolkeninsel): zwei verstimmte Sägezähne, weich gefiltert, langsam ein und aus. */
function flaeche(frequenzen: readonly number[], dauer: number, verz: number): void {
  const k = weg.ktx;
  if (!k || !weg.musik) return;
  const t = k.currentTime + verz;
  const f = k.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 900;
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.035, t + dauer * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  f.connect(g).connect(weg.musik);
  for (const hz of frequenzen)
    for (const v of [0.996, 1.004]) {
      const o = k.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz * v;
      o.connect(f);
      o.start(t);
      o.stop(t + dauer + 0.05);
    }
}

function bass(frequenz: number, dauer: number, verz: number, laut = 0.22, welle: OscillatorType = 'triangle'): void {
  ton(frequenz, dauer, laut, welle, verz, undefined, weg.musik);
}

/** Tuba: Sägezahn durch einen tiefen Filter, damit er rund bleibt. */
function tuba(frequenz: number, dauer: number, verz: number): void {
  const k = weg.ktx;
  if (!k || !weg.musik) return;
  const t = k.currentTime + verz;
  const o = k.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(frequenz, t);
  const f = k.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 420;
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.2, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(f).connect(g).connect(weg.musik);
  o.start(t);
  o.stop(t + dauer + 0.05);
}

function trommel(verz: number, laut: number): void {
  ton(130, 0.22, 0.45 * laut, 'sine', verz, 55, weg.musik);
  rausch(0.08, 0.12 * laut, 'lowpass', 700, verz, undefined, 1, weg.musik);
}

function schellen(verz: number, laut = 0.05): void {
  rausch(0.07, laut, 'highpass', 7000, verz, undefined, 1, weg.musik);
}

function klatschen(verz: number): void {
  rausch(0.09, 0.09, 'bandpass', 1500, verz, undefined, 1.2, weg.musik);
  rausch(0.05, 0.05, 'bandpass', 1100, verz + 0.012, undefined, 1.2, weg.musik);
}

/** Amboss: drei unharmonische Teiltöne, hart angeschlagen und schnell verklingend. */
export function amboss(verz: number, laut = 0.08, ziel: AudioNode | null = weg.musik): void {
  ton(1250, 0.35, laut, 'square', verz, undefined, ziel);
  ton(1873, 0.25, laut * 0.6, 'sine', verz, undefined, ziel);
  ton(2990, 0.15, laut * 0.4, 'sine', verz, undefined, ziel);
  rausch(0.03, laut * 1.2, 'highpass', 3000, verz, undefined, 1, ziel);
}

function triangel(verz: number): void {
  ton(5200, 0.6, 0.03, 'sine', verz, undefined, weg.musik);
  ton(7400, 0.35, 0.012, 'sine', verz, undefined, weg.musik);
}

// ---------------------------------------------------------------------------
// Besetzungen: wer was spielt, je Achtel
// ---------------------------------------------------------------------------

interface Achtel {
  /** Index im Takt (0 … takt−1). */
  im: number;
  takt: 6 | 8;
  akkord: [number, number, number];
  note: Note | null;
  verz: number;
  achtel: number;
}

const BESETZUNG: Record<Besetzungsname, (a: Achtel) => void> = {
  burghof: ({ im, takt, akkord, note, verz, achtel }) => {
    if (note) floete(note.hz, note.achtel * achtel * 0.95, verz);
    // Laute: Akkordtöne als Zerlegung, auf der Eins etwas kräftiger.
    const folge = [0, 1, 2, 1, 0, 2, 1, 2];
    zupfen(hzAus(akkord[folge[im % 8]!]!, 4), verz, im === 0 ? 0.11 : 0.075);
    // Bass in Vierteln: Grundton, Grundton, Quinte, Grundton.
    if (im % 2 === 0) bass(hzAus(akkord[0], 2) * (im === takt / 2 && takt === 8 ? 1.5 : 1), achtel * 1.8, verz);
    // Rahmentrommel auf 1 und 3, ein Nachschlag vor der 3; Schellen auf den Und-Zeiten.
    if (im === 0 || im === 4) trommel(verz, 0.5);
    else if (im === 3) trommel(verz, 0.25);
    if (im % 2 === 1) schellen(verz);
  },
  nacht: ({ im, takt, akkord, note, verz, achtel }) => {
    if (note) glocke(note.hz, note.achtel * achtel, verz, 0.1);
    // Harfe in leisen Achteln nach oben.
    const folge = [0, 1, 2, 1, 2, 1, 0, 2];
    zupfen(hzAus(akkord[folge[im]!]!, im < takt / 2 ? 3 : 4), verz, 0.05, 'triangle', 0.6);
    if (im === 0) bass(hzAus(akkord[0], 2), achtel * takt * 0.9, verz, 0.16);
    if (im % 2 === 1) schellen(verz, 0.02);
  },
  wolke: ({ im, takt, akkord, note, verz, achtel }) => {
    if (note) glocke(note.hz, note.achtel * achtel, verz, 0.11);
    if (im === 0) {
      flaeche(akkord.map((h) => hzAus(h, 4)), achtel * takt, verz);
      bass(hzAus(akkord[0], 2), achtel * 2.5, verz, 0.15, 'sine');
      triangel(verz);
    }
    // Harfe auf den Zählzeiten, zwei Oktaven gestaffelt.
    if (im % 2 === 0) zupfen(hzAus(akkord[(im / 2) % 3]!, 5), verz, 0.04, 'triangle', 0.7);
  },
  bucht: ({ im, takt, akkord, note, verz, achtel }) => {
    if (note) akkordeon(note.hz, note.achtel * achtel * 0.92, verz);
    // Um-pa: Bass auf den schweren Zeiten, Akkordstoß dazwischen.
    const schwer = takt === 6 ? im === 0 || im === 3 : im % 4 === 0;
    const stoss = takt === 6 ? im === 1 || im === 2 || im === 4 || im === 5 : im % 4 === 2;
    if (schwer) {
      const quinte = takt === 6 ? im === 3 : im === 4;
      bass(hzAus(akkord[0], 2) * (quinte ? 1.5 : 1), achtel * 1.4, verz, 0.24);
      trommel(verz, im === 0 ? 0.55 : 0.4);
    }
    if (stoss) {
      for (const h of akkord) akkordeon(hzAus(h, 4), achtel * 0.55, verz, 0.035);
      if (takt === 8 || im === 2 || im === 5) klatschen(verz);
    }
  },
  berg: ({ im, takt, akkord, note, verz, achtel }) => {
    if (note) horn(note.hz, note.achtel * achtel * 0.93, verz);
    // Tuba auf 1 und 3, mit Quinte und Durchgang.
    if (im === 0) tuba(hzAus(akkord[0], 1) * 2, achtel * 1.7, verz);
    if (im === 4) tuba(hzAus(akkord[2], 1) * 2, achtel * 1.7, verz);
    if (im === 6) tuba(hzAus(akkord[1], 1) * 2, achtel * 0.9, verz);
    // Trommel auf den schweren Zeiten, Amboss auf 2 und 4, die Rassel rattert durch.
    if (im === 0 || im === 4) trommel(verz, 0.6);
    if (im === 2 || im === 6) amboss(verz, 0.05);
    schellen(verz, im % 2 === 0 ? 0.03 : 0.045);
    void takt;
  },
};

// ---------------------------------------------------------------------------
// Der Sequencer
// ---------------------------------------------------------------------------

/** Letzte Runde: so viel schneller und so viele Halbtöne höher (ein Ganzton hört man, ohne dass es quietscht). */
export const SCHLUSS_TEMPO = 1.15;
export const SCHLUSS_HALBTOENE = 2;

export class Spielleute {
  private zeitgeber: number | null = null;
  private naechste = 0;
  private schritt = 0;
  private noten: (Note | null)[];
  /** Tempo-Faktor: In der letzten Runde zieht die Musik an. */
  tempo = 1;
  /** Um so viele Halbtöne höher (letzte Runde, wie in Rennspielen üblich). */
  halbtoene = 0;

  constructor(
    readonly stueck: Stueck,
    readonly besetzung: Besetzungsname,
  ) {
    this.noten = notenAus(stueck.melodie);
  }

  get laeuft(): boolean {
    return this.zeitgeber !== null;
  }

  start(): void {
    const k = weg.ktx;
    if (!k || this.zeitgeber !== null) return;
    this.naechste = k.currentTime + 0.08;
    this.schritt = 0;
    this.zeitgeber = window.setInterval(() => this.planen(), 25);
  }

  stop(): void {
    if (this.zeitgeber !== null) window.clearInterval(this.zeitgeber);
    this.zeitgeber = null;
  }

  private planen(): void {
    const k = weg.ktx;
    if (!k || k.state !== 'running') return;
    // Lag das Fenster im Hintergrund, nicht alle verpassten Noten auf einmal nachspielen.
    if (this.naechste < k.currentTime - 0.2) this.naechste = k.currentTime + 0.05;
    const achtel = 60 / (this.stueck.bpm * this.tempo) / 2;
    while (this.naechste < k.currentTime + 0.12) {
      this.achtelSpielen(this.schritt, this.naechste - k.currentTime, achtel);
      this.naechste += achtel;
      this.schritt = (this.schritt + 1) % this.noten.length;
    }
  }

  /**
   * Letzte Runde (09.12.2026): schneller und höher, und von vorn — nach einer Lücke von `pause` Sekunden, in der der
   * Jingle „Letzte Runde!“ allein klingt. Läuft die Musik nicht, gilt es ab ihrem Start.
   */
  anziehen(pause: number, tempo = SCHLUSS_TEMPO, halbtoene = SCHLUSS_HALBTOENE): void {
    this.tempo = tempo;
    this.halbtoene = halbtoene;
    const k = weg.ktx;
    if (!k || !this.laeuft) return;
    this.naechste = k.currentTime + pause;
    this.schritt = 0;
  }

  /** Ein Achtel des Stücks spielen, `verz` Sekunden ab jetzt. */
  achtelSpielen(i: number, verz: number, achtel: number): void {
    const { takt } = this.stueck;
    const n = i % this.noten.length;
    const nr = Math.floor(n / takt);
    const h = this.halbtoene;
    const akkord = akkordToene(this.stueck.akkorde[nr]!).map((x) => x + h) as [number, number, number];
    const roh = this.noten[n] ?? null;
    const note = roh && h ? { ...roh, hz: roh.hz * 2 ** (h / 12) } : roh;
    BESETZUNG[this.besetzung]({ im: n % takt, takt, akkord, note, verz, achtel });
  }

  /** Länge eines Durchlaufs in Achteln (für die Hörprobe). */
  get achtelGesamt(): number {
    return this.noten.length;
  }
}
