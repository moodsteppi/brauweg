/**
 * Die Übung, gerechnet ohne Bildschirm: eine kleine Bühne, eine Aufgabe nach der anderen, höchstens 90 Sekunden.
 *
 * Der Mensch läuft mit menschSchritt() und knackt mit den Spielen aus knackspiele.ts, also genau wie in der Runde: Wer hier ein Schloss
 * aufbekommt, bekommt es dort auch auf. Nur was drum herum geschieht (das Kästchen, die Klappe, die Hand, die wegmuss), spielt nach
 * einem festen Ablauf, damit niemand warten oder verlieren kann.
 */
import { DINGMASS, GLASMASS, KASTENMASS, PLATTE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { knackSchritt, knackZug, neueKnackaufgabe } from '@brauweg/schuhkarton-kern/jagd/knackspiele';
import type { Flaeche, KnackArt, Knackaufgabe, KnackZug, Lauffigur } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DINGWERTE, DURCHGANG, KNACK, KNACKEN, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Knackstelle } from '../knackspiel/knackbuch';
import type { Tat } from './tun';

/** Länger übt niemand. Danach ist Schluss, auch mitten in einer Aufgabe. */
export const UEBUNGSZEIT = 90;
/** So lange stehen die kurzen Rufe zwischendurch (Sekunden). */
const RUFDAUER = 2;

export const MENSCH_AUFGABEN = ['laufen', 'verstecken', 'kasten', 'schleichen', 'klappe'] as const;
export const ALIEN_AUFGABEN = ['greifen', 'glas', 'heben', 'abstellen', 'busch', 'kessel'] as const;
export type Aufgabe = (typeof MENSCH_AUFGABEN)[number] | (typeof ALIEN_AUFGABEN)[number];
export type Ausgang = 'geschafft' | 'zeitUm' | null;

const klemme = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const naeher = (von: number, nach: number, um: number): number => (Math.abs(nach - von) <= um ? nach : von + Math.sign(nach - von) * um);

// ---------------------------------------------------------------- Mensch

/** Die Bühne von der Seite: x nach rechts, z in die Tiefe, in Metern. Links das Haus, rechts der Garten. */
export const STERN = { x: 5.4, z: 2 } as const;
export const TISCHPLATZ = { x: 8.3, z: 2, b: DINGMASS.tisch.b * 0.75, t: 1.8, h: DINGMASS.tisch.h } as const;
export const KASTENPLATZ = { x: 11.9, z: 1.6 } as const;
/** Auf dieser Linie steht die Hauswand; hindurch geht es nur unten. */
export const HAUSWAND = 16;
const FEST: readonly Flaeche[] = [
  { id: 'uebung-boden', x: 10, z: 2, b: 40, t: 8, y: 0, dicke: 0.2 },
  { id: 'uebung-tisch', x: TISCHPLATZ.x, z: TISCHPLATZ.z, b: TISCHPLATZ.b, t: TISCHPLATZ.t, y: TISCHPLATZ.h, dicke: PLATTE },
  { id: 'uebung-kasten', x: KASTENPLATZ.x, z: KASTENPLATZ.z, b: KASTENMASS.b, t: KASTENMASS.t, y: KASTENMASS.h, dicke: KASTENMASS.h },
];
/** So nah bleibt die Figur an der Wand stehen. */
const WANDABSTAND = 0.55;
/** Welche Spiele an den Schlössern hängen: Danach kennt man alle vier. */
const RIEGEL: Record<'kasten' | 'klappe', readonly KnackArt[]> = { kasten: ['schloss', 'schraube'], klappe: ['pfeile', 'hebel'] };
/** So lange muss man unter dem Tisch bleiben, so weit am Stück leise laufen. */
const VERSTECKDAUER = 1.4, LEISER_WEG = 1.2;

export interface Eingabe { x: number; z: number; springen: boolean }
export interface Schloesser { auf: number; fortschritt: number }

export class MenschUebung {
  readonly aufgaben = MENSCH_AUFGABEN;
  n = 0;
  zeit = 0;
  ausgang: Ausgang = null;
  figur: Lauffigur = neueLauffigur({ x: 3.4, y: 0, z: 2.4 }, Math.PI / 2);
  /** Unterwegs durch die Klappe; `teil` läuft von 0 bis 1. */
  gang: { von: number; nach: number; teil: number; dauer: number } | null = null;
  readonly schloesser: Record<'kasten' | 'klappe', Schloesser> = { kasten: { auf: 0, fortschritt: 0 }, klappe: { auf: 0, fortschritt: 0 } };
  versteckt = 0;
  leise = 0;
  /** 0: Die Hand hängt über dem Haus, 1: Sie ist weg. */
  handWeg = 1;
  /** Der kurze Ruf, der die Aufgabe für einen Augenblick verdrängt; es steht immer nur ein Satz da. */
  ruf: { text: 'istWeg' | 'zuLaut' | 'schluessel'; rest: number } | null = null;
  private knackt: { woran: 'kasten' | 'klappe'; aufgabe: Knackaufgabe; gesperrtBis: number } | null = null;
  private nr = 0;

  constructor(private readonly zufall: () => number = Math.random) {}

  get aufgabe(): (typeof MENSCH_AUFGABEN)[number] { return this.aufgaben[Math.min(this.n, this.aufgaben.length - 1)]!; }
  get unterDemTisch(): boolean { return Math.abs(this.figur.x - TISCHPLATZ.x) < TISCHPLATZ.b / 2 && this.figur.y < TISCHPLATZ.h / 2; }
  get knacktGerade(): boolean { return this.knackt !== null; }
  /** Für die Karte zum Knacken, in derselben Form wie im Spiel. Bei jedem Aufruf ein neues Objekt, wie eine neue Sicht. */
  get stelle(): Knackstelle | null {
    const k = this.knackt;
    return k && { knack: { ziel: { art: k.woran === 'kasten' ? 'kasten' : 'ausgang', nr: 0 }, aufgabe: { ...k.aufgabe }, nr: this.nr, gesperrtBis: k.gesperrtBis }, riegel: RIEGEL[k.woran].length, ...this.schloesser[k.woran] };
  }

  private vor(): 'kasten' | 'klappe' | null {
    const f = this.figur, { aufgabe } = this;
    if (!f.amBoden || f.y > KASTENMASS.h) return null;
    if (aufgabe === 'kasten' && Math.hypot(Math.max(0, Math.abs(f.x - KASTENPLATZ.x) - KASTENMASS.b / 2), Math.max(0, Math.abs(f.z - KASTENPLATZ.z) - KASTENMASS.t / 2)) < 0.9) return 'kasten';
    return aufgabe === 'klappe' && Math.abs(f.x - (HAUSWAND - WANDABSTAND)) <= DURCHGANG.reichweite ? 'klappe' : null;
  }
  tat(): Tat {
    if (this.gang) return { art: 'unterwegs', stand: null, laeuft: false };
    const vor = this.vor();
    if (!vor) return { art: 'nichts', stand: null, laeuft: false };
    const { auf, fortschritt } = this.schloesser[vor];
    return { art: 'knacken', stand: (auf + fortschritt) / RIEGEL[vor].length, laeuft: this.knackt !== null };
  }
  tun(): void {
    const vor = this.gang || this.knackt ? null : this.vor();
    if (vor) this.stelleAufgabe(vor);
  }
  private stelleAufgabe(woran: 'kasten' | 'klappe'): void {
    this.knackt = { woran, aufgabe: neueKnackaufgabe(RIEGEL[woran][this.schloesser[woran].auf]!, this.zufall, this.zeit), gesperrtBis: this.knackt?.gesperrtBis ?? 0 };
  }
  /** Ein Zug auf der Karte; gibt seine Nummer zurück. Gewertet wird sofort, hier liegt ja keine Leitung dazwischen. */
  knacke(zug: KnackZug): number {
    this.nr++;
    const k = this.knackt;
    if (k && this.zeit >= k.gesperrtBis) this.werte(knackZug(k.aufgabe, zug, 'um' in zug ? zug.um : this.zeit, this.zufall));
    return this.nr;
  }
  private werte(urteil: ReturnType<typeof knackZug>): void {
    const k = this.knackt!;
    if (urteil === 'falsch') k.gesperrtBis = this.zeit + KNACKEN.sperre;
    if (urteil !== 'gut') return;
    const s = this.schloesser[k.woran];
    s.fortschritt += 1 / KNACK[k.aufgabe.art].schritte;
    if (s.fortschritt < 1 - 1e-9) return;
    s.auf++;
    s.fortschritt = 0;
    if (s.auf < RIEGEL[k.woran].length) { this.stelleAufgabe(k.woran); return; }
    this.knackt = null;
    if (k.woran === 'klappe') this.gang = { von: this.figur.x, nach: HAUSWAND + WANDABSTAND, teil: 0, dauer: DURCHGANG.dauer.klappe };
  }

  private weiter(): void {
    this.n++;
    if (this.n >= this.aufgaben.length) this.ausgang = 'geschafft';
    else if (this.aufgabe === 'kasten') this.ruf = { text: 'istWeg', rest: RUFDAUER };
    else if (this.aufgabe === 'schleichen') this.ruf = { text: 'schluessel', rest: RUFDAUER };
  }

  schritt(dt: number, e: Eingabe): void {
    if (this.ausgang) return;
    this.zeit += dt;
    if (this.ruf && (this.ruf.rest -= dt) <= 0) this.ruf = null;
    this.handWeg = naeher(this.handWeg, this.aufgabe === 'verstecken' || this.aufgabe === 'schleichen' ? 0 : 1, dt * 1.5);
    if (this.gang) this.hindurch(dt); else this.laufe(dt, e);
    if (this.knackt) this.werte(knackSchritt(this.knackt.aufgabe, this.zeit, 0));
    if (this.aufgabe === 'verstecken') this.versteckt = this.unterDemTisch ? this.versteckt + dt : 0;
    if (this.aufgabe === 'schleichen') this.horche(dt);
    if (this.geschafft()) this.weiter();
    // Geschafft zählt vor der Uhr: Wer in der letzten Sekunde draußen ist, hat es geschafft.
    if (!this.ausgang && this.zeit >= UEBUNGSZEIT) this.ausgang = 'zeitUm';
  }

  private laufe(dt: number, e: Eingabe): void {
    const f = this.figur = menschSchritt(this.figur, e, dt, FEST).figur;
    // Die Wände der Bühne, und vorn und hinten ist auch Schluss: In der Übung soll niemand aus dem Bild laufen.
    f.x = klemme(f.x, 3, HAUSWAND - WANDABSTAND);
    f.z = klemme(f.z, 0.8, 3.2);
    // Wie in der Runde: Wer losläuft, hört auf, und was geschafft ist, bleibt.
    if (this.knackt && (Math.hypot(e.x, e.z) >= MENSCH.eingabeTot || this.vor() !== this.knackt.woran)) this.knackt = null;
  }
  private hindurch(dt: number): void {
    const g = this.gang!;
    g.teil = Math.min(1, g.teil + dt / g.dauer);
    this.figur = neueLauffigur({ x: g.von + (g.nach - g.von) * g.teil, y: 0, z: this.figur.z }, Math.PI / 2);
    if (g.teil >= 1) this.gang = null;
  }
  private horche(dt: number): void {
    const { tempo } = this.figur;
    if (tempo > MENSCH.leise) { this.leise = 0; this.ruf = { text: 'zuLaut', rest: RUFDAUER / 2 }; } else this.leise += tempo * dt;
  }

  private geschafft(): boolean {
    const f = this.figur;
    switch (this.aufgabe) {
      case 'laufen': return Math.abs(f.x - STERN.x) < 0.5;
      case 'verstecken': return this.versteckt >= VERSTECKDAUER;
      case 'kasten': return this.schloesser.kasten.auf >= RIEGEL.kasten.length;
      case 'schleichen': return this.leise >= LEISER_WEG;
      case 'klappe': return !this.gang && f.x > HAUSWAND;
    }
  }
}

// ---------------------------------------------------------------- Alien

/** Die Bühne des Alien ist flach: x nach rechts, y nach oben, in Metern. */
export interface Punkt { x: number; y: number }
export const ALIENBREITE = 7.8;
export const TISCHGLAS = { x: 1.7, hoehe: GLASMASS.hoehe } as const;
/** Darunter versteckt sich jemand. Abstellen darf man ihn nur rechts: Links stehen Glas und Busch. */
export const TISCH = { x: 6.1, b: 1.9, h: 1.05, von: 5.1, bis: 6.8 } as const;
export const BUSCH = { x: 3.7, b: 1.3 } as const;
export const KESSELTIPPS = 3;
/** Absicht: weiter als ALIEN.griffWeite. Auf der flachen Bühne zielt ein Finger, und die Übung darf großzügiger sein. */
const GREIFWEITE = 0.75;

export type Opferlage = 'laeuft' | 'gehoben' | 'faellt' | 'glas';
/** steht: noch am alten Platz · gehoben: in der Hand · abgestellt */
export type Tischlage = 'steht' | 'gehoben' | 'abgestellt';

export class AlienUebung {
  readonly aufgaben = ALIEN_AUFGABEN;
  n = 0;
  zeit = 0;
  ausgang: Ausgang = null;
  hand: Punkt = { x: 5, y: 3.2 };
  opfer: Punkt & { lage: Opferlage; sinn: 1 | -1 } = { x: 3.4, y: 0, lage: 'laeuft', sinn: 1 };
  anlauf = 0;
  tisch: Punkt & { lage: Tischlage } = { x: TISCH.x, y: 0, lage: 'steht' };
  /** Wie weit der Versteckte schon weggelaufen ist, 0 bis 1; null: Er steckt noch darunter. Unter dem Tisch und im Busch dasselbe. */
  heraus: number | null = null;
  ertappt: number | null = null;
  /** Kurz nach dem Abstellen: So lange wackelt der Boden noch. */
  bebt = 0;
  /** Der Ruf zum Kessel: erst der Satz, dann der Kessel selbst. */
  rufRest = 0;
  getippt = 0;
  private greift = false;

  get aufgabe(): (typeof ALIEN_AUFGABEN)[number] { return this.aufgaben[Math.min(this.n, this.aufgaben.length - 1)]!; }
  /** Nur jetzt ist der Kessel groß im Bild und die Bühne weg. */
  get amKessel(): boolean { return this.aufgabe === 'kessel' && this.rufRest <= 0 && !this.ausgang; }

  private weiter(): void {
    this.n++;
    if (this.n >= this.aufgaben.length) this.ausgang = 'geschafft';
    else if (this.aufgabe === 'kessel') this.rufRest = 2.6;
    this.anlauf = 0;
  }

  schritt(dt: number, e: { hand: Punkt | null; greift: boolean }): void {
    if (this.ausgang) return;
    this.zeit += dt;
    if (e.hand) this.hand = { x: klemme(e.hand.x, 0.3, ALIENBREITE - 0.3), y: klemme(e.hand.y, 0.2, 5) };
    const loslassen = this.greift && !e.greift, o = this.opfer;
    this.greift = e.greift;
    this.bebt = Math.max(0, this.bebt - dt);
    this.rufRest = Math.max(0, this.rufRest - dt);
    if (this.heraus !== null) this.heraus = Math.min(1, this.heraus + dt / 1.6);
    if (this.ertappt !== null) this.ertappt = Math.min(1, this.ertappt + dt / 1.6);
    this.bewege(dt, loslassen);

    if (o.lage === 'laeuft') {
      const nah = e.greift && Math.abs(this.hand.x - o.x) < GREIFWEITE && this.hand.y < 1.9;
      // So lange muss die Hand auf dem Menschen ruhen, wie in der Runde.
      this.anlauf = nah ? this.anlauf + dt / ALIEN.anlauf : 0;
      // Unter der ruhenden Hand bleibt er vor Schreck fast stehen, sonst liefe er dem Finger davon.
      o.x += o.sinn * dt * (nah ? 0.2 : 0.8);
      if (o.x > 4.4) o.sinn = -1; else if (o.x < 3) o.sinn = 1;
      if (this.anlauf >= 1) { o.lage = 'gehoben'; this.anlauf = 0; if (this.aufgabe === 'greifen') this.weiter(); }
    } else if (o.lage === 'gehoben') {
      o.x = this.hand.x; o.y = Math.max(0, this.hand.y - 1);
      if (loslassen) o.lage = 'faellt';
    } else if (o.lage === 'faellt') {
      const imGlas = Math.abs(o.x - TISCHGLAS.x) < 1;
      if (imGlas) o.x = naeher(o.x, TISCHGLAS.x, dt * 6);
      o.y = Math.max(0, o.y - dt * 9);
      if (o.y === 0) {
        if (imGlas) { o.lage = 'glas'; o.x = TISCHGLAS.x; if (this.aufgabe === 'glas') this.weiter(); }
        // Daneben: Er läuft wieder los, und es geht mit dem Greifen weiter.
        else { o.lage = 'laeuft'; o.x = klemme(o.x, 3, 4.4); if (this.aufgabe === 'glas') this.n--; }
      }
    }
    if (!this.ausgang && this.zeit >= UEBUNGSZEIT) this.ausgang = 'zeitUm';
  }

  /** Tisch und Busch. Wie in der Runde: erst ausholen, dann heben oder pusten; ein Tisch muss danach wieder irgendwohin. */
  private bewege(dt: number, loslassen: boolean): void {
    const { aufgabe, hand, tisch } = this;
    if (aufgabe === 'heben' || aufgabe === 'busch') {
      const ort = aufgabe === 'heben' ? TISCH : BUSCH;
      this.anlauf = this.greift && Math.abs(hand.x - ort.x) < ort.b / 2 + 0.3 && hand.y < 2.6 ? this.anlauf + dt / DINGWERTE.anlauf : 0;
      if (this.anlauf < 1) return;
      if (aufgabe === 'heben') { tisch.lage = 'gehoben'; this.heraus = 0; } else this.ertappt = 0;
      this.weiter();
    } else if (tisch.lage === 'gehoben') {
      tisch.x = klemme(hand.x, TISCH.von, TISCH.bis);
      tisch.y = Math.max(0.5, hand.y - TISCH.h);
      if (!loslassen) return;
      Object.assign(tisch, { y: 0, lage: 'abgestellt' });
      this.bebt = 0.35;
      if (aufgabe === 'abstellen') this.weiter();
    }
  }
  tippeKessel(): void { if (this.amKessel && ++this.getippt >= KESSELTIPPS) this.weiter(); }
}
