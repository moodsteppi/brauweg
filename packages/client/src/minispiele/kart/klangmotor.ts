/**
 * Motoren des Kartrennens: je Fahrer ein eigener Klang, mit Gängen, Turbo und
 * Schubflamme (Robin, 08.12.2026: „andere Motorsounds, hochschalten,
 * runterschalten, Turbo, Boost“).
 *
 * Warum der Motor anders gebaut ist als bis #624: Der alte brummte mit
 * 48–150 Hz, also fast nur im Bass. Handy-Lautsprecher geben unter etwa
 * 200 Hz kaum etwas wieder — bei langsamer Fahrt (Bergwerk-Pass, nach einem
 * Treffer) war er am Handy so gut wie weg. Jetzt trägt jeder Motor auch
 * Mitten: eine zweite Stimme eine Oktave höher, Ansaugrauschen im Bereich
 * 0,6–2,2 kHz und bei manchen ein Turbopfeifen.
 *
 * Die Getrieberechnung (`schalten`, `drehzahl`) ist rein und geprüft; die
 * Klasse `Motor` hängt sie an WebAudio-Knoten.
 */

import { MAX } from './physik';
import { rauschBett, weg } from './klangweg';

export interface Motorprofil {
  name: string;
  /** Zündfrequenz bei Leerlauf und bei Höchstdrehzahl (Hz). */
  leerlauf: number;
  hoechst: number;
  /** Anzahl der Gänge; 1 heißt: kein Getriebe (Turbine). */
  gaenge: number;
  welle: OscillatorType;
  /** Zweite Stimme: Welle, Faktor zur Grundfrequenz, Anteil. */
  zweite: OscillatorType;
  zweiteFaktor: number;
  zweiteLaut: number;
  /** Tiefpass: Grund + Spanne × Drehzahl, dazu die Resonanz. */
  filter: number;
  filterSpanne: number;
  q: number;
  /** Stottern der Zündung: 0 glatt, 0,8 bollernd. */
  knurr: number;
  /** Ansaugrauschen in den Mitten — das, was man am Handy hört. */
  ansaug: number;
  /** Pfeift ein Lader mit, und zischt es beim Hochschalten? */
  turbo: boolean;
  laut: number;
}

export const MOTOREN = {
  /** Der Standard: ein kleiner Vierzylinder, sauber und drehfreudig. */
  flitzer: { name: 'flitzer', leerlauf: 55, hoechst: 175, gaenge: 4, welle: 'sawtooth', zweite: 'square', zweiteFaktor: 2, zweiteLaut: 0.35, filter: 420, filterSpanne: 1500, q: 3, knurr: 0.15, ansaug: 0.05, turbo: false, laut: 0.085 },
  /** Knattriger Zweitakter: hoch, rau, viele Gänge. */
  zweitakt: { name: 'zweitakt', leerlauf: 80, hoechst: 270, gaenge: 5, welle: 'square', zweite: 'sawtooth', zweiteFaktor: 2, zweiteLaut: 0.4, filter: 650, filterSpanne: 2000, q: 2, knurr: 0.35, ansaug: 0.07, turbo: false, laut: 0.07 },
  /** Bollernder Zweizylinder: tief, ungleichmäßig, wenige lange Gänge. */
  bollern: { name: 'bollern', leerlauf: 38, hoechst: 125, gaenge: 4, welle: 'sawtooth', zweite: 'square', zweiteFaktor: 3, zweiteLaut: 0.3, filter: 380, filterSpanne: 1100, q: 5, knurr: 0.7, ansaug: 0.05, turbo: false, laut: 0.1 },
  /** Rennmotor mit Lader: hoch drehend, sechs Gänge, Pfeifen und Zischen. */
  renner: { name: 'renner', leerlauf: 62, hoechst: 235, gaenge: 6, welle: 'sawtooth', zweite: 'sawtooth', zweiteFaktor: 1.5, zweiteLaut: 0.45, filter: 600, filterSpanne: 2600, q: 4, knurr: 0.1, ansaug: 0.06, turbo: true, laut: 0.08 },
  /** Kuh-Traktor: Diesel, tief nagelnd, drei Gänge. */
  traktor: { name: 'traktor', leerlauf: 30, hoechst: 92, gaenge: 3, welle: 'square', zweite: 'sawtooth', zweiteFaktor: 4, zweiteLaut: 0.35, filter: 520, filterSpanne: 800, q: 2, knurr: 0.8, ansaug: 0.09, turbo: true, laut: 0.1 },
  /** Raumgleiter des Astronauten: Turbine ohne Getriebe, heult und pfeift. */
  turbine: { name: 'turbine', leerlauf: 95, hoechst: 330, gaenge: 1, welle: 'triangle', zweite: 'sine', zweiteFaktor: 3, zweiteLaut: 0.5, filter: 1200, filterSpanne: 3200, q: 1.5, knurr: 0, ansaug: 0.11, turbo: true, laut: 0.075 },
} as const satisfies Record<string, Motorprofil>;

export type Motorname = keyof typeof MOTOREN;

/** Feste Zuordnung für die Skins, die einen Motor nahelegen; alle anderen bekommen reihum einen über ihren Namen. */
const SKIN_MOTOR: Record<string, Motorname> = {
  basis: 'flitzer',
  rennfahrer: 'renner',
  astronaut: 'turbine',
  kuh: 'traktor',
  lebkuchen: 'zweitakt',
  weihnacht: 'bollern',
};
const REIHUM: readonly Motorname[] = ['flitzer', 'zweitakt', 'bollern', 'renner'];

/** Welcher Motor zu einer Figur gehört — für alle Geräte gleich, damit online jeder denselben Fahrer gleich hört. */
export function motorFuer(figur: string): Motorprofil {
  const fest = SKIN_MOTOR[figur];
  if (fest) return MOTOREN[fest];
  let h = 0;
  for (const c of figur) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return MOTOREN[REIHUM[h % REIHUM.length]!];
}

// ---------------------------------------------------------------------------
// Getriebe (rein)
// ---------------------------------------------------------------------------

/** Obere Grenze von Gang `g` als Anteil der Höchstfahrt. Die unteren Gänge sind kürzer, wie im echten Getriebe. */
export function gangGrenze(g: number, gaenge: number): number {
  return ((g + 1) / gaenge) ** 0.85;
}

/** Unter dieser Spanne unter der Gangschwelle wird erst zurückgeschaltet — sonst pendelte es an der Grenze. */
const RUECK_LUFT = 0.07;

export interface Getriebe {
  gang: number;
}

/**
 * Passt den Gang an das Tempo an (`anteil` = Tempo / Höchstfahrt) und meldet,
 * ob hoch- (1) oder heruntergeschaltet (−1) wurde. Ein Aufprall springt
 * mehrere Gänge auf einmal zurück, gemeldet wird er einmal.
 */
export function schalten(g: Getriebe, anteil: number, gaenge: number): -1 | 0 | 1 {
  if (gaenge <= 1) {
    g.gang = 0;
    return 0;
  }
  const vorher = g.gang;
  while (g.gang < gaenge - 1 && anteil > gangGrenze(g.gang, gaenge)) g.gang += 1;
  while (g.gang > 0 && anteil < (g.gang === 0 ? 0 : gangGrenze(g.gang - 1, gaenge)) - RUECK_LUFT) g.gang -= 1;
  return g.gang > vorher ? 1 : g.gang < vorher ? -1 : 0;
}

/** Drehzahl 0 … ~1,25 im aktuellen Gang: unten im Gang tief, an der Schaltschwelle oben. */
export function drehzahl(anteil: number, gang: number, gaenge: number): number {
  const a = Math.max(0, anteil);
  if (gaenge <= 1) return Math.min(1.3, 0.2 + 0.8 * a);
  const unten = gang === 0 ? 0 : gangGrenze(gang - 1, gaenge);
  const oben = gangGrenze(gang, gaenge);
  const im = (a - unten) / (oben - unten);
  return Math.max(0.18, Math.min(1.25, 0.3 + 0.7 * im));
}

// ---------------------------------------------------------------------------
// Klang
// ---------------------------------------------------------------------------

export interface Motorlage {
  /** Tempo / Höchstfahrt (Schub darf darüber). */
  anteil: number;
  /** Gas: 1 beim Beschleunigen, wenig beim Bremsen oder Rollen. */
  last: number;
  /** Läuft ein Schub? */
  boost: boolean;
  /** In der Luft dreht der Motor frei hoch. */
  luft: boolean;
  /** Gesamtlautstärke 0–1 (Leerlauf vor dem Start, Abstand bei fremden Karts). */
  laut: number;
  /** Links/rechts −1 … 1 (nur fremde Karts). */
  pan?: number;
}

/** Ein laufender Motor: Oszillatoren, Filter, Ansaugen, Lader und Schubflamme. */
export class Motor {
  readonly profil: Motorprofil;
  readonly getriebe: Getriebe = { gang: 0 };
  private readonly a: OscillatorNode;
  private readonly b: OscillatorNode;
  private readonly bLaut: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly lfo: OscillatorNode;
  private readonly lfoTiefe: GainNode;
  private readonly zuend: GainNode;
  private readonly laut: GainNode;
  /** Eigener Knoten für das Einknicken beim Schalten — die Lautstärke darüber wird jedes Bild gesetzt. */
  private readonly schalt: GainNode;
  private readonly pan: StereoPannerNode | null;
  private readonly ansaug: ReturnType<typeof rauschBett>;
  private readonly flamme: ReturnType<typeof rauschBett>;
  private readonly lader: OscillatorNode | null;
  private readonly laderLaut: GainNode | null;
  private dreh = 0.2;
  private weg = false;

  constructor(k: AudioContext, profil: Motorprofil, ziel: AudioNode, mitPan = false, mitFlamme = true) {
    this.profil = profil;
    this.a = k.createOscillator();
    this.a.type = profil.welle;
    this.b = k.createOscillator();
    this.b.type = profil.zweite;
    this.bLaut = k.createGain();
    this.bLaut.gain.value = profil.zweiteLaut;
    this.filter = k.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = profil.q;
    // Zündstottern: eine Amplitudenmodulation mit halber Zündfrequenz (ein Zylinder zündet jede zweite Umdrehung).
    this.zuend = k.createGain();
    this.zuend.gain.value = 1 - profil.knurr / 2;
    this.lfo = k.createOscillator();
    this.lfoTiefe = k.createGain();
    this.lfoTiefe.gain.value = profil.knurr / 2;
    this.lfo.connect(this.lfoTiefe).connect(this.zuend.gain);
    this.laut = k.createGain();
    this.laut.gain.value = 0;
    this.schalt = k.createGain();
    this.schalt.gain.value = 1;
    this.pan = mitPan && typeof k.createStereoPanner === 'function' ? k.createStereoPanner() : null;
    const ausgang: AudioNode = this.pan ?? ziel;
    if (this.pan) this.pan.connect(ziel);
    this.a.connect(this.filter);
    this.b.connect(this.bLaut).connect(this.filter);
    this.filter.connect(this.zuend).connect(this.laut).connect(this.schalt).connect(ausgang);
    this.ansaug = rauschBett(k, 'bandpass', 900, 1.4, this.laut);
    this.flamme = mitFlamme ? rauschBett(k, 'bandpass', 380, 0.8, this.schalt) : null;
    if (profil.turbo) {
      this.lader = k.createOscillator();
      this.lader.type = 'sine';
      this.laderLaut = k.createGain();
      this.laderLaut.gain.value = 0;
      this.lader.connect(this.laderLaut).connect(this.schalt);
      this.lader.start();
    } else {
      this.lader = null;
      this.laderLaut = null;
    }
    // Die Lautstärke der Rauschbetten wird je Bild gesetzt; hier nur die Oszillatoren starten.
    this.a.start();
    this.b.start();
    this.lfo.start();
  }

  /** Jedes Bild: Drehzahl, Klangfarbe und Lautstärke nachführen. Meldet einen Gangwechsel. */
  stellen(l: Motorlage, t: number, dt: number): -1 | 0 | 1 {
    if (this.weg) return 0;
    const p = this.profil;
    const wechsel = l.luft ? 0 : schalten(this.getriebe, l.anteil, p.gaenge);
    let ziel = drehzahl(l.anteil, this.getriebe.gang, p.gaenge);
    // In der Luft fehlt der Widerstand: Der Motor heult kurz hoch.
    if (l.luft) ziel = Math.min(1.25, Math.max(this.dreh, ziel) + 0.25);
    // Die Drehzahl folgt nicht sprunghaft: Nach dem Hochschalten fällt sie hörbar, beim Zurückschalten springt sie.
    const rate = wechsel !== 0 ? 1 : Math.min(1, dt * 9);
    this.dreh += (ziel - this.dreh) * rate;
    const d = this.dreh;
    const f = (p.leerlauf + (p.hoechst - p.leerlauf) * d) * (l.boost ? 1.07 : 1);
    const glatt = wechsel !== 0 ? 0.025 : 0.05;
    this.a.frequency.setTargetAtTime(f, t, glatt);
    this.b.frequency.setTargetAtTime(f * p.zweiteFaktor * 1.004, t, glatt);
    this.lfo.frequency.setTargetAtTime(f * 0.5, t, glatt);
    const last = Math.max(0, Math.min(1, l.last));
    this.filter.frequency.setTargetAtTime(p.filter + p.filterSpanne * d * (0.6 + 0.4 * last) + (l.boost ? 600 : 0), t, 0.06);
    const laut = p.laut * (0.55 + 0.45 * Math.min(1, d)) * (0.65 + 0.35 * last) * l.laut;
    this.laut.gain.setTargetAtTime(laut, t, 0.08);
    if (this.ansaug) {
      this.ansaug.filter.frequency.setTargetAtTime(600 + 1600 * d, t, 0.08);
      // Relativ zur Motorlautstärke: Es hängt hinter `laut`, Leerlauf und Abstand wirken also mit.
      this.ansaug.laut.gain.setTargetAtTime((p.ansaug / p.laut) * (0.3 + 0.7 * last) * Math.min(1, d + 0.2), t, 0.08);
    }
    if (this.flamme) this.flamme.laut.gain.setTargetAtTime(l.boost ? 0.16 * l.laut : 0, t, l.boost ? 0.03 : 0.15);
    if (this.lader && this.laderLaut) {
      this.lader.frequency.setTargetAtTime(1400 + 2800 * Math.min(1.2, d), t, 0.12);
      const pfeifen = l.boost ? 0.03 : 0.009 * d * last;
      this.laderLaut.gain.setTargetAtTime(pfeifen * l.laut, t, 0.1);
    }
    if (this.pan && l.pan !== undefined) this.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, l.pan)), t, 0.1);
    // Hochschalten: Die Kraft reißt für einen Augenblick ab — so hört man den Gangwechsel.
    if (wechsel === 1) {
      this.schalt.gain.cancelScheduledValues(t);
      this.schalt.gain.setValueAtTime(1, t);
      this.schalt.gain.linearRampToValueAtTime(0.35, t + 0.03);
      this.schalt.gain.linearRampToValueAtTime(1, t + 0.12);
    }
    return wechsel;
  }

  /** Leise auslaufen lassen und die Knoten freigeben. */
  abbauen(): void {
    if (this.weg) return;
    this.weg = true;
    const k = weg.ktx;
    const t = k ? k.currentTime : 0;
    this.laut.gain.setTargetAtTime(0, t, 0.05);
    this.schalt.gain.setTargetAtTime(0, t, 0.05);
    for (const o of [this.a, this.b, this.lfo, this.lader, this.ansaug?.quelle, this.flamme?.quelle]) {
      try {
        o?.stop(t + 0.3);
      } catch {
        /* schon gestoppt */
      }
    }
  }

  /** Für Tests und die Wache: Wie laut der Motor gerade sein soll. */
  get lautstaerke(): number {
    return this.laut.gain.value;
  }
}

/** Tempo als Anteil der Höchstfahrt (das Motormodell rechnet damit). */
export const tempoAnteil = (tempo: number): number => Math.min(1.4, Math.max(0, tempo) / MAX);
