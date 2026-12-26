/**
 * Die Übung, gerechnet ohne Bildschirm: eine kleine Bühne, eine Aufgabe nach der anderen, höchstens 60 Sekunden.
 *
 * Der Mensch läuft mit menschSchritt(), also genau wie in der Runde: Wer hier auf die Kiste kommt, kommt es dort auch. Nur was
 * drum herum geschieht (das Loch, die Klappe, die Hand, die wegmuss), spielt nach einem festen Ablauf, damit niemand warten oder
 * verlieren kann.
 */
import { GLASMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import type { Flaeche, Lauffigur } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DURCHGANG, KLOPFEN, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Tat } from './tun';

/** Länger übt niemand. Danach ist Schluss, auch mitten in einer Aufgabe. */
export const UEBUNGSZEIT = 60;
/** So lange stehen die kurzen Rufe zwischendurch (Sekunden). */
const RUFDAUER = 2;

export const MENSCH_AUFGABEN = ['laufen', 'springen', 'loch', 'schleichen', 'druecken'] as const;
export const ALIEN_AUFGABEN = ['greifen', 'glas', 'klopfen', 'kessel'] as const;
export type Aufgabe = (typeof MENSCH_AUFGABEN)[number] | (typeof ALIEN_AUFGABEN)[number];
export type Ausgang = 'geschafft' | 'zeitUm' | null;

const klemme = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const naeher = (von: number, nach: number, um: number): number => (Math.abs(nach - von) <= um ? nach : von + Math.sign(nach - von) * um);

// ---------------------------------------------------------------- Mensch

/** Die Bühne von der Seite: x nach rechts, z in die Tiefe, in Metern. Links ein Zimmer, dann das nächste, rechts der Garten. */
export const STERN = { x: 5.6, z: 2 } as const;
/** Mitten auf diesen Linien steht eine Wand; hindurch geht es nur unten. */
export const LOCHWAND = 10, HAUSWAND = 15.5;
const BODEN: Flaeche = { id: 'uebung-boden', x: 10, z: 2, b: 40, t: 8, y: 0, dicke: 0.2, deckt: false };
export const KISTE: Flaeche = { id: 'uebung-kiste', x: 7.8, z: 2, b: 1.3, t: 1.4, y: 0.9, dicke: 0.9, deckt: false };
const FEST = [BODEN, KISTE] as const;
/** So nah bleibt die Figur an der Wand stehen. */
const WANDABSTAND = 0.55;
/** So lange dauert das Aufdrücken hier. In der Runde ist es ein Vielfaches davon, aber das übt sich nicht. */
const DRUECKDAUER = 3;
/** So weit muss man am Stück leise laufen. */
const LEISER_WEG = 1.2;

export interface Eingabe { x: number; z: number; springen: boolean }

export class MenschUebung {
  readonly aufgaben = MENSCH_AUFGABEN;
  n = 0;
  zeit = 0;
  ausgang: Ausgang = null;
  figur: Lauffigur = neueLauffigur({ x: 3.6, y: 0, z: 2 }, Math.PI / 2);
  /** Unterwegs durch eine Wand; `teil` läuft von 0 bis 1. */
  gang: { von: number; nach: number; teil: number; dauer: number } | null = null;
  /** Wie weit die Klappe schon auf ist, 0 bis 1. */
  klappe = 0;
  drueckt = false;
  leise = 0;
  /** 0: Die Hand ist da, 1: Sie ist weg. */
  handWeg = 0;
  /** Der kurze Ruf, der die Aufgabe für einen Augenblick verdrängt; es steht immer nur ein Satz da. */
  ruf: { text: 'istWeg' | 'zuLaut'; rest: number } | null = null;

  get aufgabe(): (typeof MENSCH_AUFGABEN)[number] { return this.aufgaben[Math.min(this.n, this.aufgaben.length - 1)]!; }

  tat(): Tat {
    const f = this.figur, nah = (wand: number): boolean => f.amBoden && f.y < DURCHGANG.hoehe && Math.abs(f.x - (wand - WANDABSTAND)) <= DURCHGANG.reichweite;
    if (this.gang) return { art: 'unterwegs', stand: null, laeuft: false };
    if (this.aufgabe === 'loch' && nah(LOCHWAND)) return { art: 'loch', stand: null, laeuft: false };
    if (this.aufgabe === 'druecken' && nah(HAUSWAND)) return { art: 'druecken', stand: this.klappe, laeuft: this.drueckt };
    return { art: 'nichts', stand: null, laeuft: false };
  }
  tun(): void {
    const { art } = this.tat();
    if (art === 'loch') this.gehe(LOCHWAND, DURCHGANG.dauer.loch);
    if (art === 'druecken') this.drueckt = true;
  }

  private gehe(wand: number, dauer: number): void { this.gang = { von: this.figur.x, nach: wand + WANDABSTAND, teil: 0, dauer }; }
  private weiter(): void {
    this.n++;
    if (this.n >= this.aufgaben.length) this.ausgang = 'geschafft';
    else if (this.aufgabe === 'druecken') this.ruf = { text: 'istWeg', rest: RUFDAUER };
  }

  schritt(dt: number, e: Eingabe): void {
    if (this.ausgang) return;
    this.zeit += dt;
    if (this.ruf && (this.ruf.rest -= dt) <= 0) this.ruf = null;
    this.handWeg = naeher(this.handWeg, this.aufgabe === 'druecken' ? 1 : 0, dt * 1.5);
    if (this.gang) this.hindurch(dt); else this.laufe(dt, e);
    if (this.aufgabe === 'schleichen') this.horche(dt);
    if (this.geschafft()) this.weiter();
    // Geschafft zählt vor der Uhr: Wer in der letzten Sekunde draußen ist, hat es geschafft.
    if (!this.ausgang && this.zeit >= UEBUNGSZEIT) this.ausgang = 'zeitUm';
  }

  private laufe(dt: number, e: Eingabe): void {
    const f = this.figur = menschSchritt(this.figur, e, dt, FEST).figur;
    // Die Wände der Bühne, und vorn und hinten ist auch Schluss: In der Übung soll niemand aus dem Bild laufen.
    f.x = f.x < LOCHWAND ? klemme(f.x, 3, LOCHWAND - WANDABSTAND) : klemme(f.x, LOCHWAND + WANDABSTAND, HAUSWAND - WANDABSTAND);
    f.z = klemme(f.z, 0.8, 3.2);
    if (!this.drueckt) return;
    // Wie in der Runde: Wer losläuft, hört auf, und was geschafft ist, bleibt.
    if (Math.hypot(e.x, e.z) >= MENSCH.eingabeTot || this.tat().art !== 'druecken') { this.drueckt = false; return; }
    this.klappe = Math.min(1, this.klappe + dt / DRUECKDAUER);
    if (this.klappe >= 1) { this.drueckt = false; this.gehe(HAUSWAND, DURCHGANG.dauer.klappe); }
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
      case 'springen': return f.amBoden && f.y > KISTE.y - 0.05;
      case 'loch': return !this.gang && f.x > LOCHWAND;
      case 'schleichen': return this.leise >= LEISER_WEG;
      case 'druecken': return !this.gang && f.x > HAUSWAND;
    }
  }
}

// ---------------------------------------------------------------- Alien

/** Die Bühne des Alien ist flach: x nach rechts, y nach oben, in Metern. */
export interface Punkt { x: number; y: number }
export const ALIENBREITE = 7.8;
export const TISCHGLAS = { x: 1.7, hoehe: GLASMASS.hoehe } as const;
/** Darunter versteckt sich jemand. */
export const BETT = { x: 6.2, b: 1.9 } as const;
export const KESSELTIPPS = 3;
/** Absicht: weiter als ALIEN.griffWeite. Auf der flachen Bühne zielt ein Finger, und die Übung darf großzügiger sein. */
const GREIFWEITE = 0.75;

export type Opferlage = 'laeuft' | 'gehoben' | 'faellt' | 'glas';

export class AlienUebung {
  readonly aufgaben = ALIEN_AUFGABEN;
  n = 0;
  zeit = 0;
  ausgang: Ausgang = null;
  hand: Punkt = { x: 5, y: 3.2 };
  opfer: Punkt & { lage: Opferlage; sinn: 1 | -1 } = { x: 3.4, y: 0, lage: 'laeuft', sinn: 1 };
  anlauf = 0;
  /** Wie weit der Versteckte unter dem Bett hervorgeflogen ist, 0 bis 1; null: Er steckt noch darunter. */
  heraus: number | null = null;
  /** Kurz nach dem Klopfen: So lange wackelt der Boden noch. */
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
  }

  schritt(dt: number, e: { hand: Punkt | null; greift: boolean }): void {
    if (this.ausgang) return;
    this.zeit += dt;
    if (e.hand) this.hand = { x: klemme(e.hand.x, 0.3, ALIENBREITE - 0.3), y: klemme(e.hand.y, 0.2, 5) };
    const loslassen = this.greift && !e.greift, o = this.opfer;
    this.greift = e.greift;
    this.bebt = Math.max(0, this.bebt - dt);
    this.rufRest = Math.max(0, this.rufRest - dt);
    if (this.heraus !== null) this.heraus = Math.min(1, this.heraus + dt * 2.2);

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

  /** Meldet, ob es jemanden getroffen hat; sonst war die Hand zu weit weg. */
  klopfe(): boolean {
    this.bebt = 0.35;
    if (this.aufgabe !== 'klopfen' || Math.abs(this.hand.x - BETT.x) > KLOPFEN.umkreis) return false;
    this.heraus = 0;
    this.weiter();
    return true;
  }
  tippeKessel(): void { if (this.amKessel && ++this.getippt >= KESSELTIPPS) this.weiter(); }
}
