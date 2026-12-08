/**
 * Klang des Kartrennens (Schnitt 5), gerechnet statt geladen: Motor,
 * Drift-Quietschen, Stufen-Ping, Schub, Ampel, Items, Treffer — und die
 * Burghof-Musik als kleiner Sequencer.
 *
 * Warum WebAudio-Synthese statt Dateien: Es gibt im Klangsatz keine
 * Kart-Töne (docs/KLANG.md), das Klangwerkzeug liegt nur auf dem Mac, und ein
 * selbst ausgedachtes Wandelskript wäre der stille Konventionsbruch, vor dem
 * CLAUDE.md warnt. Robin wollte die Musik ohnehin „selbst komponiert per
 * Code" (06.12.2026). Vorbild für den Aufbau ist `kegeln/ton.ts`.
 *
 * Lautstärke folgt den Reglern der Plattform (`brauweg.klang`): Töne dem
 * Sound-Regler, die Musik dem Musik-Regler. Steht beides auf 0, entsteht gar
 * kein AudioContext. Die Hintergrundmusik der Plattform schweigt, solange die
 * Burghof-Musik läuft (`musikAn(false)`), sonst spielten zwei Stücke.
 */

import { holeEinstellungen, musikAn } from '../../klang';
import { rundeVon, stufe } from './physik';
import type { Item } from './items';
import { COUNTDOWN, type Rennen } from './rennen';

// ---------------------------------------------------------------------------
// Tonweg
// ---------------------------------------------------------------------------

let ktx: AudioContext | null = null;
let rauschen: AudioBuffer | null = null;
let sfxWeg: GainNode | null = null;
let musikWeg: GainNode | null = null;

/** Wie in `klang.ts`: Regler quadratisch, damit die untere Hälfte nutzbar bleibt. */
const pegel = (regler: number): number => (regler / 100) ** 2;

function kontext(): AudioContext | null {
  const e = holeEinstellungen();
  if (!e.sounds && !e.musik) return null;
  if (!ktx) {
    const Bau = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Bau) return null;
    try {
      ktx = new Bau({ latencyHint: 'interactive' });
    } catch {
      return null;
    }
    const n = ktx.sampleRate;
    rauschen = ktx.createBuffer(1, n * 2, n);
    const d = rauschen.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    sfxWeg = ktx.createGain();
    sfxWeg.connect(ktx.destination);
    musikWeg = ktx.createGain();
    musikWeg.connect(ktx.destination);
  }
  // Regler können sich während des Rennens ändern (Einstellungsblatt).
  sfxWeg!.gain.value = pegel(e.sounds);
  // Die Musik leiser als die Töne: Schub und Treffer müssen über den Tanz hinweg zu hören sein.
  musikWeg!.gain.value = pegel(e.musik) * 0.3;
  if (ktx.state === 'suspended') void ktx.resume();
  return ktx;
}

/**
 * Aus einer Nutzergeste heraus aufrufen (Los-Knopf): iOS und Chrome starten
 * einen AudioContext sonst stumm.
 */
export function klangWecken(): void {
  kontext();
}

/** Ein Ton mit Hüllkurve; `bis` gleitet die Frequenz. */
function ton(
  frequenz: number,
  dauer: number,
  laut: number,
  art: OscillatorType = 'sine',
  verz = 0,
  bis?: number,
  weg: GainNode | null = sfxWeg,
): void {
  const k = ktx;
  if (!k || !weg) return;
  const t = k.currentTime + verz;
  const o = k.createOscillator();
  o.type = art;
  o.frequency.setValueAtTime(frequenz, t);
  if (bis) o.frequency.exponentialRampToValueAtTime(bis, t + dauer);
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + Math.min(0.015, dauer / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(g).connect(weg);
  o.start(t);
  o.stop(t + dauer + 0.02);
}

/** Gefiltertes Rauschen; `bis` fährt den Filter. */
function rausch(dauer: number, laut: number, filter: BiquadFilterType, frequenz: number, verz = 0, bis?: number, q = 1, weg: GainNode | null = sfxWeg): void {
  const k = ktx;
  if (!k || !rauschen || !weg) return;
  const t = k.currentTime + verz;
  const quelle = k.createBufferSource();
  quelle.buffer = rauschen;
  const f = k.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(frequenz, t);
  if (bis) f.frequency.exponentialRampToValueAtTime(bis, t + dauer);
  f.Q.value = q;
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + Math.min(0.02, dauer / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  quelle.connect(f).connect(g).connect(weg);
  quelle.start(t, Math.random() * 1.5, dauer + 0.05);
}

// ---------------------------------------------------------------------------
// Einzelne Klänge
// ---------------------------------------------------------------------------

const KLANG = {
  ampel: () => ton(523, 0.22, 0.25, 'square'),
  los: () => {
    ton(1047, 0.5, 0.25, 'square');
    ton(1568, 0.5, 0.1, 'triangle');
  },
  /** Drift-Stufe erreicht: blau, orange, lila — immer höher. */
  stufe: (s: number) => {
    const f = [880, 1175, 1568][Math.min(2, s)]!;
    ton(f, 0.18, 0.18, 'triangle');
    ton(f * 2, 0.12, 0.06, 'sine', 0.03);
  },
  schub: (stark: boolean) => {
    rausch(stark ? 0.7 : 0.45, 0.32, 'bandpass', 500, 0, 3200, 1.2);
    ton(110, stark ? 0.6 : 0.4, 0.18, 'sawtooth', 0, 260);
  },
  sprung: () => ton(260, 0.18, 0.12, 'triangle', 0, 520),
  landen: () => rausch(0.22, 0.35, 'lowpass', 260),
  schirm: () => {
    for (let i = 0; i < 3; i += 1) rausch(0.08, 0.18, 'bandpass', 900, i * 0.07, undefined, 2);
    ton(392, 0.25, 0.1, 'triangle', 0.18, 587);
  },
  moewe: () => {
    ton(1300, 0.22, 0.12, 'sawtooth', 0, 850);
    ton(1250, 0.26, 0.12, 'sawtooth', 0.28, 800);
  },
  /** Eiswürfel eingesammelt: helles Glitzern nach oben. */
  wuerfel: () => {
    [988, 1319, 1760].forEach((f, i) => ton(f, 0.14, 0.12, 'triangle', i * 0.05));
  },
  roulette: () => ton(1400 + Math.random() * 400, 0.04, 0.05, 'square'),
  itemDa: () => {
    ton(1568, 0.25, 0.14, 'triangle');
    ton(2093, 0.3, 0.08, 'sine', 0.06);
  },
  werfen: () => rausch(0.18, 0.22, 'bandpass', 1400, 0, 500, 1.5),
  rakete: () => {
    rausch(0.9, 0.28, 'bandpass', 700, 0, 2600, 1);
    ton(196, 0.8, 0.12, 'sawtooth', 0, 392);
  },
  oel: () => {
    rausch(0.3, 0.3, 'lowpass', 600, 0, 150);
    ton(180, 0.2, 0.12, 'sine', 0, 90);
  },
  eisring: () => {
    [1568, 2093, 2637, 3136].forEach((f, i) => ton(f, 0.5, 0.06, 'sine', i * 0.04));
  },
  qualleWurf: () => ton(330, 0.3, 0.12, 'triangle', 0, 660),
  quallePlatzt: (laut: number) => {
    ton(160, 0.25, 0.3 * laut, 'sine', 0, 60);
    rausch(0.25, 0.25 * laut, 'bandpass', 1800, 0, 400, 2);
  },
  wolke: () => ton(220, 0.35, 0.1, 'triangle', 0, 165),
  donner: () => {
    rausch(1.4, 0.4, 'lowpass', 300, 0, 80);
    rausch(0.3, 0.2, 'lowpass', 900, 0.05, 200);
  },
  sturm: () => {
    rausch(1.6, 0.25, 'bandpass', 400, 0, 1800, 3);
    rausch(1.6, 0.18, 'bandpass', 900, 0.1, 300, 4);
  },
  /** Getroffen: Pinguin-Quietschen nach unten, dazu ein Plumps. */
  treffer: (laut = 1) => {
    ton(950, 0.3, 0.18 * laut, 'square', 0, 320);
    rausch(0.2, 0.3 * laut, 'lowpass', 400);
  },
  /** In eine Kuh gefahren: ein beleidigtes Muh (Sägezahn durch einen Mundfilter, leicht fallend). */
  muh: () => {
    const k = ktx;
    if (!k || !sfxWeg) return;
    const t = k.currentTime;
    const o = k.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(150, t);
    o.frequency.linearRampToValueAtTime(175, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(105, t + 0.9);
    const f = k.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(900, t + 0.3);
    f.frequency.linearRampToValueAtTime(350, t + 0.9);
    const g = k.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    o.connect(f).connect(g).connect(sfxWeg);
    o.start(t);
    o.stop(t + 1.05);
  },
  abwehr: () => {
    ton(2400, 0.2, 0.12, 'sine', 0, 1200);
    rausch(0.15, 0.15, 'highpass', 4000);
  },
  runde: () => {
    ton(784, 0.15, 0.16, 'triangle');
    ton(1047, 0.3, 0.16, 'triangle', 0.15);
  },
  letzteRunde: () => {
    [784, 988, 1175, 1568].forEach((f, i) => ton(f, i === 3 ? 0.5 : 0.14, 0.17, 'square', i * 0.13));
  },
  ziel: (platz: number) => {
    // Vorne eine Fanfare in Dur, hinten freundlich, aber kürzer.
    const folge = platz <= 3 ? [523, 659, 784, 1047, 784, 1047] : [523, 494, 523, 392];
    folge.forEach((f, i) => ton(f, i === folge.length - 1 ? 0.8 : 0.16, 0.18, 'square', i * 0.15));
  },
} as const;

// ---------------------------------------------------------------------------
// Dauerklänge: Motor und Drift
// ---------------------------------------------------------------------------

interface Dauer {
  motorA: OscillatorNode;
  motorB: OscillatorNode;
  motorFilter: BiquadFilterNode;
  motorLaut: GainNode;
  quietsch: AudioBufferSourceNode;
  quietschFilter: BiquadFilterNode;
  quietschLaut: GainNode;
}

function dauerBauen(k: AudioContext): Dauer | null {
  if (!rauschen || !sfxWeg) return null;
  const motorA = k.createOscillator();
  motorA.type = 'sawtooth';
  const motorB = k.createOscillator();
  motorB.type = 'square';
  const motorFilter = k.createBiquadFilter();
  motorFilter.type = 'lowpass';
  motorFilter.Q.value = 4;
  const motorLaut = k.createGain();
  motorLaut.gain.value = 0;
  motorA.connect(motorFilter);
  motorB.connect(motorFilter);
  motorFilter.connect(motorLaut).connect(sfxWeg);
  const quietsch = k.createBufferSource();
  quietsch.buffer = rauschen;
  quietsch.loop = true;
  const quietschFilter = k.createBiquadFilter();
  quietschFilter.type = 'bandpass';
  quietschFilter.Q.value = 8;
  quietschFilter.frequency.value = 1700;
  const quietschLaut = k.createGain();
  quietschLaut.gain.value = 0;
  quietsch.connect(quietschFilter).connect(quietschLaut).connect(sfxWeg);
  motorA.start();
  motorB.start();
  quietsch.start();
  return { motorA, motorB, motorFilter, motorLaut, quietsch, quietschFilter, quietschLaut };
}

function dauerAbbauen(d: Dauer | null): void {
  if (!d || !ktx) return;
  const t = ktx.currentTime;
  d.motorLaut.gain.setTargetAtTime(0, t, 0.05);
  d.quietschLaut.gain.setTargetAtTime(0, t, 0.05);
  d.motorA.stop(t + 0.3);
  d.motorB.stop(t + 0.3);
  d.quietsch.stop(t + 0.3);
}

// ---------------------------------------------------------------------------
// Burghof-Musik
// ---------------------------------------------------------------------------

/**
 * Ein Tanz in D-Dorisch, wie von Spielleuten auf dem Burghof: Flöte oben,
 * Laute in Achteln, Bass in Vierteln, Rahmentrommel und Schellen. Teil A
 * stellt das Thema vor, Teil B steigt höher; beide je acht Takte.
 *
 * Schreibweise: je Takt acht Achtel; `-` hält den Ton, `.` ist Pause.
 */
const MELODIE = [
  // A
  'D5 - A4 - D5 E5 F5 -',
  'E5 D5 C5 - A4 - - .',
  'D5 - A4 - D5 E5 F5 G5',
  'A5 - - G5 F5 - E5 -',
  'F5 - E5 D5 C5 - D5 E5',
  'F5 - E5 D5 C5 - A4 -',
  'B4 - C5 D5 E5 - C5 A4',
  'D5 - - - . . A4 C5',
  // B
  'A5 - G5 A5 F5 - D5 -',
  'G5 - F5 G5 E5 - C5 -',
  'F5 - E5 F5 D5 - A4 -',
  'E5 F5 G5 - A5 - - .',
  'A5 - G5 A5 F5 - D5 -',
  'G5 - F5 G5 E5 - C5 -',
  'F5 E5 D5 E5 C5 D5 B4 C5',
  'D5 - - - D4 . . .',
];
/** Akkord je Takt — Grundlage für Laute und Bass. */
const AKKORDE = ['Dm', 'C', 'Dm', 'Am', 'F', 'C', 'G', 'Dm', 'Dm', 'C', 'Dm', 'Am', 'Dm', 'C', 'G', 'Dm'];
const AKKORD_TOENE: Record<string, [string, string, string]> = {
  Dm: ['D', 'F', 'A'],
  C: ['C', 'E', 'G'],
  F: ['F', 'A', 'C'],
  Am: ['A', 'C', 'E'],
  G: ['G', 'B', 'D'],
};
const HALBTON: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (name: string, oktave: number): number => 440 * 2 ** ((HALBTON[name]! + 12 * (oktave + 1) - 69) / 12);
const notenHz = (n: string): number => hz(n.slice(0, -1), Number(n.slice(-1)));

interface Note {
  hz: number;
  achtel: number;
}

/** Die Melodie als Liste je Achtel: Note mit Länge, `null` wo nichts beginnt. */
const MELODIE_NOTEN: (Note | null)[] = (() => {
  const zeichen = MELODIE.join(' ').split(/\s+/);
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
})();

const BPM = 138;

class Spielleute {
  private zeitgeber: number | null = null;
  private naechste = 0;
  private schritt = 0;
  /** Tempo-Faktor: In der letzten Runde zieht die Musik an. */
  tempo = 1;

  start(): void {
    const k = kontext();
    if (!k || !holeEinstellungen().musik || this.zeitgeber !== null) return;
    this.naechste = k.currentTime + 0.08;
    this.schritt = 0;
    this.zeitgeber = window.setInterval(() => this.planen(), 25);
  }

  stop(): void {
    if (this.zeitgeber !== null) window.clearInterval(this.zeitgeber);
    this.zeitgeber = null;
  }

  private planen(): void {
    const k = ktx;
    if (!k || k.state !== 'running') return;
    // Lag das Fenster im Hintergrund, nicht alle verpassten Noten auf einmal nachspielen.
    if (this.naechste < k.currentTime - 0.2) this.naechste = k.currentTime + 0.05;
    const achtel = 60 / (BPM * this.tempo) / 2;
    while (this.naechste < k.currentTime + 0.12) {
      this.achtelSpielen(this.schritt, this.naechste - k.currentTime, achtel);
      this.naechste += achtel;
      this.schritt = (this.schritt + 1) % MELODIE_NOTEN.length;
    }
  }

  private achtelSpielen(i: number, verz: number, achtel: number): void {
    const takt = Math.floor(i / 8);
    const imTakt = i % 8;
    const akkord = AKKORD_TOENE[AKKORDE[takt]!]!;
    const note = MELODIE_NOTEN[i];
    if (note) floete(note.hz, note.achtel * achtel * 0.95, verz);
    // Laute: Akkordtöne als Zerlegung, auf der Eins mit tiefem Grundton.
    const lautenFolge = [0, 1, 2, 1, 0, 2, 1, 2];
    const t = akkord[lautenFolge[imTakt]!]!;
    laute(hz(t, 4), verz, imTakt === 0 ? 0.11 : 0.075);
    // Bass in Vierteln: Grundton, Grundton, Quinte, Grundton.
    if (imTakt % 2 === 0) {
      const quinte = imTakt === 4;
      const grund = hz(akkord[0], 2);
      bass(quinte ? grund * 1.5 : grund, achtel * 1.8, verz);
    }
    // Rahmentrommel auf 1 und 3, ein Nachschlag vor der 3; Schellen auf den Und-Zeiten.
    if (imTakt === 0 || imTakt === 4) trommel(verz, 0.5);
    else if (imTakt === 3) trommel(verz, 0.25);
    if (imTakt % 2 === 1) schellen(verz);
  }
}

function floete(frequenz: number, dauer: number, verz: number): void {
  const k = ktx;
  if (!k || !musikWeg) return;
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
  g.connect(musikWeg);
  for (const n of [o, lfo, hauch]) {
    n.start(t);
    n.stop(t + dauer + 0.05);
  }
}

function laute(frequenz: number, verz: number, laut: number): void {
  const k = ktx;
  if (!k || !musikWeg) return;
  const t = k.currentTime + verz;
  const o = k.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(frequenz, t);
  const f = k.createBiquadFilter();
  f.type = 'lowpass';
  // Gezupft: hell im Anschlag, dann schnell dumpf.
  f.frequency.setValueAtTime(3200, t);
  f.frequency.exponentialRampToValueAtTime(500, t + 0.2);
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(f).connect(g).connect(musikWeg);
  o.start(t);
  o.stop(t + 0.4);
}

function bass(frequenz: number, dauer: number, verz: number): void {
  ton(frequenz, dauer, 0.22, 'triangle', verz, undefined, musikWeg);
}

function trommel(verz: number, laut: number): void {
  ton(130, 0.22, 0.45 * laut, 'sine', verz, 55, musikWeg);
  rausch(0.08, 0.12 * laut, 'lowpass', 700, verz, undefined, 1, musikWeg);
}

function schellen(verz: number): void {
  rausch(0.07, 0.05, 'highpass', 7000, verz, undefined, 1, musikWeg);
}

// ---------------------------------------------------------------------------
// Die Wache: liest das Rennen jedes Bild und spielt, was sich geändert hat
// ---------------------------------------------------------------------------

interface Vorher {
  zeit: number;
  luft: boolean;
  gleiter: boolean;
  boost: number;
  dreher: number;
  rettung: number;
  stufe: number;
  item: Item | null;
  vorrat: number;
  itemDreh: number;
  kreisel: number;
  schild: number;
  sturm: number;
  regen: number;
  runde: number;
  ziel: boolean;
  andereDreher: number[];
  platzt: Set<object>;
}

/** Wie weit ein fremdes Ereignis noch zu hören ist. */
const HOERWEITE = 45;

export class KartKlang {
  private vorher: Vorher | null = null;
  private dauer: Dauer | null = null;
  private musik = new Spielleute();
  private naechsterTick = 0;
  private aus = false;

  /** Jedes Bild aufrufen, nachdem das Rennen gerechnet ist. */
  takt(r: Rennen, laeuft: boolean): void {
    if (this.aus || !ktx) return;
    const f = r.fahrer[r.ich]!;
    const k = f.kart;
    const jetzt = {
      zeit: r.zeit,
      luft: k.luft,
      gleiter: k.gleiter,
      boost: k.boost,
      dreher: k.dreher,
      rettung: k.rettung,
      stufe: k.drift !== 0 ? stufe(k.ladung) : -1,
      item: f.item,
      vorrat: f.vorrat,
      itemDreh: f.itemDreh,
      kreisel: f.kreisel,
      schild: f.schild,
      sturm: f.sturm,
      regen: f.regen,
      runde: rundeVon(k, r.strecke),
      ziel: k.ziel !== null,
      andereDreher: r.fahrer.map((o) => o.kart.dreher),
      platzt: new Set<object>(r.geschosse.filter((g) => g.platzt > 0)),
    };
    const v = this.vorher;
    this.vorher = jetzt;
    if (!v || !laeuft) return;

    // Ampel: ein Ton je Sekunde, hoch bei LOS; dann setzt die Musik ein.
    // Der erste Ton kommt mit dem ersten Takt (das Rennen beginnt bei −COUNTDOWN, seit dem 09.12.2026 −5).
    if (v.zeit <= -COUNTDOWN + 0.02 && jetzt.zeit > -COUNTDOWN + 0.02) KLANG.ampel();
    for (let marke = -COUNTDOWN + 1; marke < 0; marke += 1) if (v.zeit < marke && jetzt.zeit >= marke) KLANG.ampel();
    if (v.zeit < 0 && jetzt.zeit >= 0) {
      KLANG.los();
      musikAn(false);
      this.musik.start();
    }

    this.dauerKlaenge(r, jetzt.zeit >= 0 && !jetzt.ziel);
    if (jetzt.zeit < 0) return;

    if (jetzt.stufe > v.stufe && jetzt.stufe >= 0) KLANG.stufe(jetzt.stufe);
    if (jetzt.boost > 0 && (v.boost <= 0 || jetzt.boost > v.boost + 0.3)) KLANG.schub(jetzt.boost > 1.2);
    // Der flache Hüpfer beim Drift-Tippen ist kein Sprung: Er klänge sonst bei jedem Drift.
    if (!v.luft && jetzt.luft && k.vy > 3 && !k.huepfer) KLANG.sprung();
    if (v.luft && !jetzt.luft) KLANG.landen();
    if (!v.gleiter && jetzt.gleiter) KLANG.schirm();
    if (v.rettung <= 0 && jetzt.rettung > 0) KLANG.moewe();
    if (v.dreher <= 0 && jetzt.dreher > 0) {
      if (f.ansage === 'Muh!') KLANG.muh();
      else KLANG.treffer();
    }
    if (v.schild > 0 && jetzt.schild <= 0 && v.schild > 0.2) KLANG.abwehr();

    // Items des Spielers.
    if (v.itemDreh <= 0 && jetzt.itemDreh > 0) KLANG.wuerfel();
    if (jetzt.itemDreh > 0 && r.zeit >= this.naechsterTick) {
      KLANG.roulette();
      this.naechsterTick = r.zeit + 0.08;
    }
    if (v.itemDreh > 0 && jetzt.itemDreh <= 0 && jetzt.item) KLANG.itemDa();
    const benutzt = v.item !== null && v.itemDreh <= 0 && (jetzt.item !== v.item || jetzt.vorrat < v.vorrat);
    if (benutzt) this.itemKlang(v.item!);
    if (jetzt.kreisel < v.kreisel) KLANG.werfen();
    if (v.regen <= 0 && jetzt.regen > 0) KLANG.donner();

    // Was anderen passiert, nur in Hörweite und leiser mit dem Abstand.
    r.fahrer.forEach((o, i) => {
      if (i === r.ich) return;
      if ((v.andereDreher[i] ?? 0) <= 0 && o.kart.dreher > 0) {
        const laut = this.naehe(k, o.kart.x, o.kart.z);
        if (laut > 0.05) KLANG.treffer(laut * 0.6);
      }
    });
    for (const g of jetzt.platzt) {
      if (v.platzt.has(g)) continue;
      const geschoss = g as { x: number; z: number };
      const laut = this.naehe(k, geschoss.x, geschoss.z);
      if (laut > 0.05) KLANG.quallePlatzt(laut);
    }

    // Runden: Ton beim Wechsel, Fanfare und schnellere Musik zur letzten Runde.
    if (jetzt.runde > v.runde && !jetzt.ziel) {
      if (jetzt.runde === r.strecke.plan.runden) {
        KLANG.letzteRunde();
        this.musik.tempo = 1.12;
      } else KLANG.runde();
    }
    if (!v.ziel && jetzt.ziel) {
      this.musik.stop();
      const platz = r.fahrer.filter((o) => o.kart.ziel !== null && o.kart.ziel <= k.ziel!).length;
      KLANG.ziel(platz);
    }
  }

  private naehe(k: { x: number; z: number }, x: number, z: number): number {
    return Math.max(0, 1 - Math.hypot(x - k.x, z - k.z) / HOERWEITE);
  }

  private itemKlang(item: Item): void {
    if (item === 'fisch' || item === 'fisch3') KLANG.rakete();
    else if (item === 'schneeball' || item === 'schneeball3') KLANG.werfen();
    else if (item === 'oel') KLANG.oel();
    else if (item === 'eisring') KLANG.eisring();
    else if (item === 'qualle') KLANG.qualleWurf();
    else if (item === 'wolke') KLANG.wolke();
    else if (item === 'sturm') KLANG.sturm();
  }

  private dauerKlaenge(r: Rennen, an: boolean): void {
    const k = ktx;
    if (!k) return;
    if (!holeEinstellungen().sounds) {
      dauerAbbauen(this.dauer);
      this.dauer = null;
      return;
    }
    if (!this.dauer) this.dauer = dauerBauen(k);
    const d = this.dauer;
    if (!d) return;
    const kart = r.fahrer[r.ich]!.kart;
    const t = k.currentTime;
    // Motor: Grundton folgt dem Tempo, im Schub höher und heller; in der Luft dreht er frei hoch.
    const anteil = Math.min(1.4, Math.max(0, kart.tempo) / 24);
    const grund = 48 + anteil * 70 + (kart.boost > 0 ? 22 : 0) + (kart.luft ? 12 : 0);
    d.motorA.frequency.setTargetAtTime(grund, t, 0.06);
    d.motorB.frequency.setTargetAtTime(grund * 0.5, t, 0.06);
    d.motorFilter.frequency.setTargetAtTime(300 + anteil * 900 + (kart.boost > 0 ? 600 : 0), t, 0.08);
    // Vor dem Start brummt der Motor leise im Leerlauf.
    d.motorLaut.gain.setTargetAtTime(an ? 0.05 + anteil * 0.035 : r.zeit < 0 ? 0.035 : 0, t, 0.1);
    // Quietschen nur am Boden im Drift; höher mit jeder Stufe.
    const driftet = an && kart.drift !== 0 && !kart.luft && kart.anlauf > 0.3;
    const s = kart.drift !== 0 ? stufe(kart.ladung) : -1;
    d.quietschFilter.frequency.setTargetAtTime(1500 + Math.max(0, s) * 350, t, 0.05);
    d.quietschLaut.gain.setTargetAtTime(driftet ? 0.045 : 0, t, 0.05);
  }

  /** Fenster im Hintergrund: Ton anhalten, statt im Nebentab weiterzududeln. */
  pause(an: boolean): void {
    if (!ktx) return;
    if (an) void ktx.suspend();
    else void ktx.resume();
  }

  /** Beim Verlassen: alles still, Plattformmusik zurück. */
  beenden(): void {
    this.aus = true;
    this.musik.stop();
    dauerAbbauen(this.dauer);
    this.dauer = null;
    musikAn(true);
  }
}

// ---------------------------------------------------------------------------
// Hörprobe (nur Entwicklung)
// ---------------------------------------------------------------------------

/**
 * Nimmt die Musik und danach alle Einzelklänge offline auf — zum Anhören
 * außerhalb des Spiels (Hörprobe für Robin), ohne dass der Testbrowser
 * laut wird. Leiht sich dafür kurz den Tonweg: Alle Helfer rechnen mit
 * `ktx.currentTime + verz`, offline ist `currentTime` 0, also wird `verz`
 * zur Zeit im Stück.
 */
export async function hoerprobe(musikSekunden = 28): Promise<AudioBuffer> {
  const klaenge: [number, () => void][] = [];
  let t = musikSekunden + 0.6;
  const dazu = (dauer: number, f: () => void): void => {
    klaenge.push([t, f]);
    t += dauer;
  };
  dazu(0.6, KLANG.ampel);
  dazu(0.6, KLANG.ampel);
  dazu(0.6, KLANG.ampel);
  dazu(1, KLANG.los);
  [0, 1, 2].forEach((s) => dazu(0.4, () => KLANG.stufe(s)));
  dazu(1, () => KLANG.schub(true));
  dazu(0.5, KLANG.wuerfel);
  dazu(0.5, KLANG.itemDa);
  for (const f of [KLANG.rakete, KLANG.werfen, KLANG.oel, KLANG.eisring, KLANG.qualleWurf, () => KLANG.quallePlatzt(1), KLANG.wolke, KLANG.donner, KLANG.sturm, () => KLANG.treffer(1), KLANG.muh, KLANG.abwehr, KLANG.sprung, KLANG.landen, KLANG.schirm, KLANG.moewe, KLANG.runde, KLANG.letzteRunde])
    dazu(1.1, f);
  dazu(2, () => KLANG.ziel(1));
  const rate = 32000;
  const off = new OfflineAudioContext(1, Math.ceil((t + 0.5) * rate), rate);
  const alt = { ktx, rauschen, sfxWeg, musikWeg };
  const k = off as unknown as AudioContext;
  ktx = k;
  rauschen = off.createBuffer(1, rate * 2, rate);
  const d = rauschen.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  sfxWeg = off.createGain();
  sfxWeg.gain.value = 1;
  sfxWeg.connect(off.destination);
  musikWeg = off.createGain();
  musikWeg.gain.value = 0.3;
  musikWeg.connect(off.destination);
  try {
    const leute = new Spielleute();
    const achtel = 60 / BPM / 2;
    for (let i = 0; i * achtel < musikSekunden; i += 1)
      (leute as unknown as { achtelSpielen: (i: number, v: number, a: number) => void }).achtelSpielen(i % MELODIE_NOTEN.length, i * achtel, achtel);
    // Die Einzelklänge: kurz die Uhr verstellen, damit `verz` 0 auf ihren Platz fällt.
    for (const [wann, f] of klaenge) {
      Object.defineProperty(off, 'currentTime', { value: wann, configurable: true });
      f();
    }
    Object.defineProperty(off, 'currentTime', { value: 0, configurable: true });
  } finally {
    ({ ktx, rauschen, sfxWeg, musikWeg } = alt);
  }
  return off.startRendering();
}
