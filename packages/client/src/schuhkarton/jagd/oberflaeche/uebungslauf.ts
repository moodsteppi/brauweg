/**
 * Die Übung, gerechnet ohne Bildschirm: eine kleine Bühne, eine Aufgabe nach der anderen, höchstens 90 Sekunden.
 *
 * Der Mensch läuft mit menschSchritt() und knackt mit den Spielen aus schuhkarton-kern/jagd/knack, also genau wie in der Runde: Wer hier ein Schloss
 * aufbekommt, bekommt es dort auch auf. Nur was drum herum geschieht (das Kästchen, die Klappe, die Hand, die wegmuss), spielt nach
 * einem festen Ablauf, damit niemand warten oder verlieren kann.
 */
import { DINGMASS, GLASMASS, KASTENMASS, PLATTE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { anteil, knackSchritt, knackZug, neueKnackaufgabe, type Knackurteil } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import type { Flaeche, KnackArt, Knackaufgabe, KnackZug, Lauffigur } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DINGWERTE, DURCHGANG, KNACKEN, MENSCH, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Knackstelle } from '../knackspiel/knackbuch';
import type { Tat } from './tun';

/** Länger übt niemand. Danach ist Schluss, auch mitten in einer Aufgabe. */
export const UEBUNGSZEIT = 90;
/** So lange stehen die kurzen Zurufe zwischendurch (Sekunden). */
const ZURUFDAUER = 2;

export const MENSCH_AUFGABEN = ['laufen', 'verstecken', 'kasten', 'geheimweg', 'stillhalten', 'werkzeug', 'klappe'] as const;
export const ALIEN_AUFGABEN = ['horchen', 'greifen', 'glas', 'heben', 'abstellen', 'schlagen', 'benommen', 'panne'] as const;
export type Aufgabe = (typeof MENSCH_AUFGABEN)[number] | (typeof ALIEN_AUFGABEN)[number];
export type Ausgang = 'geschafft' | 'zeitUm' | null;

const klemme = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const naeher = (von: number, nach: number, um: number): number => (Math.abs(nach - von) <= um ? nach : von + Math.sign(nach - von) * um);

// ---------------------------------------------------------------- Mensch

/** Die Bühne von der Seite: x nach rechts, z in die Tiefe, in Metern. Links das Haus, rechts der Garten. */
export const STERN = { x: 5.8, z: 2 } as const;
/** Auf dem Weg dorthin liegt eine Quietscheente. Wer auf sie tritt, hört es; weiter geht es trotzdem. */
export const ENTE = { x: 4.7, r: 0.35, hoch: 0.3 } as const;
export const TISCHPLATZ = { x: 8.3, z: 2, b: DINGMASS.tisch.b * 0.75, t: 1.8, h: DINGMASS.tisch.h } as const;
export const KASTENPLATZ = { x: 11.6, z: 1.6 } as const;
/** Auf dieser Linie steht die Wand zum nächsten Zimmer mit dem Mauseloch. */
export const MAUSWAND = 13.5;
/** Dahinter liegt der Schraubenzieher für die Klappe. Wer nah genug herankommt, hat ihn, wie in der Runde. */
export const FUNDPLATZ = { x: 15.2, z: 2 } as const;
/** Auf dieser Linie steht die Hauswand; hindurch geht es nur unten. */
export const HAUSWAND = 17;
const FEST: readonly Flaeche[] = [
  { id: 'uebung-boden', x: 10, z: 2, b: 44, t: 8, y: 0, dicke: 0.2 },
  { id: 'uebung-tisch', x: TISCHPLATZ.x, z: TISCHPLATZ.z, b: TISCHPLATZ.b, t: TISCHPLATZ.t, y: TISCHPLATZ.h, dicke: PLATTE },
  { id: 'uebung-kasten', x: KASTENPLATZ.x, z: KASTENPLATZ.z, b: KASTENMASS.b, t: KASTENMASS.t, y: KASTENMASS.h, dicke: KASTENMASS.h },
];
/** So nah bleibt die Figur an der Wand stehen. */
const WANDABSTAND = 0.55;
/** Welche Spiele an den Schlössern hängen: vier von acht, die sich am wenigsten von allein erklären. */
export const RIEGEL: Record<'kasten' | 'klappe', readonly KnackArt[]> = { kasten: ['schloss', 'tresor'], klappe: ['draht', 'wippe'] };
/** So lange muss man unter dem Tisch bleiben. */
const VERSTECKDAUER = 1.4;
/** Die Schallwelle: Sie beginnt so weit links von der Figur und ist langsamer als in der Runde, damit man sie kommen sieht (Meter, Meter je Sekunde, Sekunden). */
const WELLE = { ab: 9, vorbei: 2.5, tempo: 5.5, pause: 0.6, stillSeit: 0.15 } as const;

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
  /** 0: Die Hand hängt über dem Haus, 1: Sie ist weg. */
  handWeg = 1;
  /** Ein kurzer Zuruf, der die Aufgabe für einen Augenblick verdrängt; es steht immer nur ein Satz da. */
  zuruf: { text: 'istWeg' | 'schluessel' | 'gehoert' | 'gequietscht'; rest: number } | null = null;
  /** Wo die Schallwelle gerade ist; null: Es läuft keine. */
  welle: number | null = null;
  /** So lange ist die Ente noch platt (Sekunden). */
  platt = 0;
  private bisWelle: number = WELLE.pause;
  private stillSeit = 0;
  private hielt = false;
  /** `gezaehlt`: So viel davon steckt schon im Schloss. */
  private knackt: { woran: 'kasten' | 'klappe'; aufgabe: Knackaufgabe; gesperrtBis: number; gezaehlt: number } | null = null;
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
  /** Abgebrochen: Er steht still davor, und was geschafft ist, bleibt. */
  lasse(): void { this.knackt = null; }
  private stelleAufgabe(woran: 'kasten' | 'klappe'): void {
    this.knackt = { woran, aufgabe: neueKnackaufgabe(RIEGEL[woran][this.schloesser[woran].auf]!, this.zufall, this.zeit), gesperrtBis: this.knackt?.gesperrtBis ?? 0, gezaehlt: 0 };
  }
  /** Ein Zug auf der Karte; gibt seine Nummer zurück. Gewertet wird sofort, hier liegt ja keine Leitung dazwischen. */
  knacke(zug: KnackZug): number {
    this.nr++;
    const k = this.knackt;
    if (k && this.zeit >= k.gesperrtBis) this.werte(knackZug(k.aufgabe, zug, zug.um));
    return this.nr;
  }
  private werte(urteil: Knackurteil): void {
    const k = this.knackt!, s = this.schloesser[k.woran], soll = anteil(k.aufgabe);
    if (urteil === 'falsch') k.gesperrtBis = this.zeit + KNACKEN.sperre;
    // Wie in der Runde: Ein Sturz nimmt nichts weg, was schon im Schloss steckt.
    s.fortschritt += Math.max(0, soll - k.gezaehlt);
    k.gezaehlt = Math.max(k.gezaehlt, soll);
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
    else if (this.aufgabe === 'kasten') this.zuruf = { text: 'istWeg', rest: ZURUFDAUER };
    else if (this.aufgabe === 'geheimweg') this.zuruf = { text: 'schluessel', rest: ZURUFDAUER * 0.6 };
  }

  schritt(dt: number, e: Eingabe): void {
    if (this.ausgang) return;
    this.zeit += dt;
    if (this.zuruf && (this.zuruf.rest -= dt) <= 0) this.zuruf = null;
    this.platt = Math.max(0, this.platt - dt);
    this.handWeg = naeher(this.handWeg, ['verstecken', 'geheimweg', 'stillhalten'].includes(this.aufgabe) ? 0 : 1, dt * 1.5);
    if (this.gang) this.hindurch(dt); else this.laufe(dt, e);
    if (this.knackt) this.werte(knackSchritt(this.knackt.aufgabe, this.zeit));
    if (this.aufgabe === 'stillhalten') this.horche(dt, e);
    if (this.aufgabe === 'verstecken') this.versteckt = this.unterDemTisch ? this.versteckt + dt : 0;
    if (this.geschafft()) this.weiter();
    // Geschafft zählt vor der Uhr: Wer in der letzten Sekunde draußen ist, hat es geschafft.
    if (!this.ausgang && this.zeit >= UEBUNGSZEIT) this.ausgang = 'zeitUm';
  }

  /** Es horcht. Wer sich rührt, wenn die Welle ankommt, ist gehört, und sie kommt noch einmal. */
  private horche(dt: number, e: Eingabe): void {
    const { x } = this.figur;
    this.stillSeit = Math.hypot(e.x, e.z) >= MENSCH.eingabeTot || !this.figur.amBoden ? 0 : this.stillSeit + dt;
    if (this.welle === null) { if ((this.bisWelle -= dt) <= 0) this.welle = x - WELLE.ab; return; }
    const vorher = this.welle;
    this.welle += dt * WELLE.tempo;
    if (vorher <= x && this.welle > x) {
      this.hielt = this.stillSeit >= WELLE.stillSeit;
      if (!this.hielt) this.zuruf = { text: 'gehoert', rest: ZURUFDAUER * 0.7 };
    }
    // Wer ihr hinterherrennt, holt sie nicht ein.
    if (this.welle > x + WELLE.vorbei) { this.welle = null; this.bisWelle = this.hielt ? Infinity : ZURUFDAUER; }
  }

  private laufe(dt: number, e: Eingabe): void {
    const f = this.figur = menschSchritt(this.figur, e, dt, FEST).figur;
    // Die Wände der Bühne, und vorn und hinten ist auch Schluss: In der Übung soll niemand aus dem Bild laufen.
    f.x = klemme(f.x, 3, HAUSWAND - WANDABSTAND);
    f.z = klemme(f.z, 0.8, 3.2);
    if (this.platt === 0 && f.y < ENTE.hoch && Math.abs(f.x - ENTE.x) < ENTE.r + MENSCH.radius / 2 && Math.hypot(e.x, e.z) >= MENSCH.eingabeTot) {
      this.platt = 0.5;
      if (this.aufgabe === 'laufen') this.zuruf = { text: 'gequietscht', rest: ZURUFDAUER };
    }
    // Wie in der Runde: Wer losläuft, hört auf, und was geschafft ist, bleibt.
    if (this.knackt && (Math.hypot(e.x, e.z) >= MENSCH.eingabeTot || this.vor() !== this.knackt.woran)) this.knackt = null;
  }
  private hindurch(dt: number): void {
    const g = this.gang!;
    g.teil = Math.min(1, g.teil + dt / g.dauer);
    this.figur = neueLauffigur({ x: g.von + (g.nach - g.von) * g.teil, y: 0, z: this.figur.z }, Math.PI / 2);
    if (g.teil >= 1) this.gang = null;
  }
  private geschafft(): boolean {
    const f = this.figur;
    switch (this.aufgabe) {
      case 'laufen': return Math.abs(f.x - STERN.x) < 0.5;
      case 'verstecken': return this.versteckt >= VERSTECKDAUER;
      case 'kasten': return this.schloesser.kasten.auf >= RIEGEL.kasten.length;
      case 'geheimweg': return f.x > MAUSWAND + WANDABSTAND;
      case 'stillhalten': return this.hielt && this.welle === null;
      case 'werkzeug': return Math.abs(f.x - FUNDPLATZ.x) < 0.5;
      case 'klappe': return !this.gang && f.x > HAUSWAND;
    }
  }
}

// ---------------------------------------------------------------- Alien

/** Die Bühne des Alien ist flach: x nach rechts, y nach oben, in Metern. */
export interface Punkt { x: number; y: number }
export const ALIENBREITE = 7.8;
export const TISCHGLAS = { x: 1.7, hoehe: GLASMASS.hoehe } as const;
/** Darunter versteckt sich jemand. Abstellen darf man ihn nur rechts: Links steht das Glas, und dazwischen landet, wer herausfliegt. */
export const ALIENTISCH = { x: 6.1, b: 1.9, h: 1.05, von: 5.2, bis: 6.7 } as const;
/** Der Lichtschalter an der Wand: Ist es dunkel, muss die Hand dorthin. */
export const LICHTSCHALTER = { x: 4.3, y: 2.6, r: 0.9 } as const;
/** Absicht: weiter als im Spiel. Auf der flachen Bühne zielt ein Finger auf eine einzige Figur, und die Übung darf großzügiger sein. */
const GREIFWEITE = 0.8;
/** So schnell ist die Hand beim Finger (Meter je Sekunde). */
const HANDTEMPO = 26;
/** So schnell schiebt der Stick sie (m/s). */
const STICKTEMPO = 8;
/** So lange fliegt, wen der Schlag trifft, und so lange rennt jemand unter den Tisch oder aus dem Bild. */
const FLUG = 0.7, RENNEN = 1.5;
/** In der Übung wartet niemand die ganze Pause der Faust ab. */
export const UEBUNGSPAUSE = 1.2;
/** Zwischen Glas und Tisch: Hier läuft der Erste, und hier bleibt liegen, wer herausfliegt. */
const MITTE = { von: 3, bis: 4.4 } as const, LANDEPLATZ = 3.9;

/** kommt: rennt unter den Tisch · versteckt: darunter · flieht: rennt aus dem Bild · fliegt: vom Schlag · liegt: benommen */
export type Figurlage = 'weg' | 'laeuft' | 'kommt' | 'versteckt' | 'flieht' | 'fliegt' | 'liegt' | 'gehoben' | 'faellt' | 'glas';
export interface Figur extends Punkt {
  id: 0 | 1 | 2; lage: Figurlage; sinn: 1 | -1;
  /** Wo diese Lage begann, und wie weit sie ist, 0 bis 1. */
  ab: number; teil: number;
}
/** So schnell läuft die Schallwelle über die Bühne, so weit, und so lange steht danach das Echo da. */
const SCHALL = { tempo: 9, weit: 9, echo: 1.6 } as const;
export type Tischlage = 'steht' | 'gehoben' | 'kaputt';

const greifbar = (f: Figur): boolean => f.lage === 'laeuft' || f.lage === 'fliegt' || f.lage === 'liegt';

export class AlienUebung {
  readonly aufgaben = ALIEN_AUFGABEN;
  n = 0;
  zeit = 0;
  ausgang: Ausgang = null;
  hand: Punkt = { x: 5, y: 3.2 };
  /** Halbmesser der Schallwelle; null: Es läuft keine. Sie beginnt bei `schallAb`. */
  schall: number | null = null;
  schallAb = 0;
  /** Wen sie verraten hat, und wie lange das noch dasteht. */
  echo: { id: 0 | 1 | 2; x: number; rest: number } | null = null;
  /** Der Erste läuft umher, der Zweite steckt schon unter dem Tisch, der Dritte kommt, sobald der Tisch wieder steht. */
  readonly figuren: readonly [Figur, Figur, Figur] = [
    { id: 0, x: 3.4, y: 0, lage: 'laeuft', sinn: 1, ab: 3.4, teil: 0 },
    { id: 2, x: ALIENTISCH.x, y: 0, lage: 'versteckt', sinn: 1, ab: ALIENTISCH.x, teil: 0 },
    { id: 1, x: ALIENBREITE + 1, y: 0, lage: 'weg', sinn: -1, ab: ALIENBREITE + 1, teil: 0 },
  ];
  tisch: Punkt & { lage: Tischlage } = { x: ALIENTISCH.x, y: 0, lage: 'steht' };
  /** Wie weit die Hand ausgeholt hat, 0 bis 1. */
  anlauf = 0;
  schlaegt = 0;
  /** Rest der Pause nach dem Schlag (Sekunden). */
  pause = 0;
  /** So lange wackelt der Boden noch. */
  bebt = 0;
  private wohin: Punkt = { ...this.hand };
  /** Getippt: Dort greift sie zu, sobald sie da ist. */
  private auftrag: Punkt | null = null;
  private ziel: Figur | 'tisch' | null = null;

  get aufgabe(): (typeof ALIEN_AUFGABEN)[number] { return this.aufgaben[Math.min(this.n, this.aufgaben.length - 1)]!; }
  /** Den Ersten hat es noch nicht gehört, also sieht es ihn auch nicht. */
  get verborgen(): boolean { return this.aufgabe === 'horchen'; }
  get dunkel(): boolean { return this.aufgabe === 'panne' && !this.ausgang; }
  get getragen(): Figur | null { return this.figuren.find((f) => f.lage === 'gehoben') ?? null; }
  /** Holt aus oder liegt nach dem Schlag noch am Boden. */
  get faust(): boolean { return this.schlaegt > 0 || this.pause > UEBUNGSPAUSE - SCHLAG.geste; }
  get ueberDemTisch(): boolean { return this.amTisch(this.hand); }
  get voll(): boolean { return this.tisch.lage === 'gehoben' || this.getragen !== null; }

  // ------------------------------------------------ Was der Finger sagt
  /** Wohin der Stick sie schiebt, wenn man so steuert; die Bühne hängt ihn daran. */
  stick: () => Punkt = () => ({ x: 0, y: 0 });
  fuehre(p: Punkt): void { if (!this.auftrag && !this.ziel && !this.schlaegt) this.wohin = this.klemme(p); }
  /** Dorthin greifen oder, mit voller Hand, dort abstellen. */
  greife(p: Punkt): void {
    if (this.ausgang || this.ziel || this.schlaegt) return;
    if (this.davor && Math.hypot(p.x - LICHTSCHALTER.x, p.y - LICHTSCHALTER.y) < LICHTSCHALTER.r) { this.repariere(); return; }
    this.wohin = this.auftrag = this.klemme(p);
  }
  /** Der große Knopf: der Nächste, der sich greifen lässt, sonst das Ding, das gerade dran ist. Mit voller Hand: hier abstellen. */
  greifeNaechsten(): void {
    const { x } = this.hand, nah = this.figuren.filter((f) => greifbar(f) && !this.verborgen).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
    this.greife(this.voll ? this.hand : nah ?? (this.aufgabe === 'heben' ? { x: this.tisch.x, y: ALIENTISCH.h } : this.hand));
  }
  schlage(): void {
    if (this.ausgang || this.voll || this.ziel || this.schlaegt || this.pause > 0) return;
    this.auftrag = null;
    this.wohin = { ...this.hand };
    this.schlaegt = 1e-9;
  }
  horche(): void {
    if (this.ausgang || this.schall !== null) return;
    Object.assign(this, { schall: 0, schallAb: this.hand.x });
  }
  /** Vor dem Schalter: Dann repariert der große Knopf, und ein Tipp darauf auch. */
  get davor(): boolean { return this.dunkel && !this.voll && Math.hypot(this.hand.x - LICHTSCHALTER.x, this.hand.y - LICHTSCHALTER.y) < LICHTSCHALTER.r; }
  repariere(): void { if (this.davor) this.weiter(); }
  /** Unter dem Finger, den die Hand jetzt greifen könnte. */
  aufMensch(p: Punkt): boolean { return !this.voll && this.greifbarBei(p) !== null; }

  private klemme(p: Punkt): Punkt { return { x: klemme(p.x, 0.3, ALIENBREITE - 0.3), y: klemme(p.y, 0.2, 5) }; }
  private greifbarBei(p: Punkt): Figur | null { return this.verborgen ? null : this.figuren.find((f) => greifbar(f) && Math.abs(p.x - f.x) < GREIFWEITE && p.y < 1.9) ?? null; }
  private amTisch(p: Punkt): boolean { return Math.abs(p.x - this.tisch.x) < ALIENTISCH.b / 2 + 0.3 && p.y < 2.6; }
  private weiter(): void {
    this.n++;
    if (this.n >= this.aufgaben.length) this.ausgang = 'geschafft';
  }
  private setze(f: Figur, lage: Figurlage): void { Object.assign(f, { lage, ab: f.x, teil: 0 }); }

  schritt(dt: number): void {
    if (this.ausgang) return;
    this.zeit += dt;
    this.bebt = Math.max(0, this.bebt - dt);
    this.pause = Math.max(0, this.pause - dt);
    if (this.echo && (this.echo.rest -= dt) <= 0) this.echo = null;
    this.schalle(dt);
    const { x, y } = this.stick();
    if (x || y) this.fuehre({ x: this.hand.x + x * STICKTEMPO * dt, y: this.hand.y + y * STICKTEMPO * dt });
    this.fuehreHand(dt);
    for (const f of this.figuren) this.bewege(f, dt);
    if (!this.ausgang && this.zeit >= UEBUNGSZEIT) this.ausgang = 'zeitUm';
  }

  private schalle(dt: number): void {
    if (this.schall === null) return;
    const vorher = this.schall, weit = (this.schall += dt * SCHALL.tempo), da = this.figuren.find((f) => f.lage === 'laeuft'), d = da ? Math.abs(da.x - this.schallAb) : 0;
    if (da && vorher <= d && weit > d) {
      this.echo = { id: da.id, x: da.x, rest: SCHALL.echo };
      if (this.aufgabe === 'horchen') this.weiter();
    }
    if (weit > SCHALL.weit) this.schall = null;
  }
  private fuehreHand(dt: number): void {
    const { hand, ziel } = this;
    if (this.schlaegt) { this.schlaegt = Math.min(1, this.schlaegt + dt / SCHLAG.anlauf); if (this.schlaegt >= 1) this.schlagEin(); return; }
    if (this.faust) return;
    if (ziel) {
      // Beim Ausholen bleibt sie an ihm dran, sonst liefe er dem Finger davon.
      if (ziel !== 'tisch') hand.x = naeher(hand.x, ziel.x, dt * HANDTEMPO);
      this.anlauf = Math.min(1, this.anlauf + dt / (ziel === 'tisch' ? DINGWERTE.anlauf : ALIEN.anlauf));
      if (this.anlauf >= 1) this.packeZu(ziel);
      return;
    }
    const haelt = this.tisch.lage === 'gehoben', { y } = this.wohin, x = haelt ? klemme(this.wohin.x, ALIENTISCH.von, ALIENTISCH.bis) : this.wohin.x;
    Object.assign(hand, { x: naeher(hand.x, x, dt * HANDTEMPO), y: naeher(hand.y, y, dt * HANDTEMPO) });
    if (haelt) Object.assign(this.tisch, { x: hand.x, y: Math.max(0.5, hand.y - ALIENTISCH.h) });
    if (this.auftrag && hand.x === x && hand.y === y) this.dort(this.auftrag);
  }
  private dort(p: Punkt): void {
    this.auftrag = null;
    const { getragen, tisch } = this;
    if (tisch.lage === 'gehoben') {
      Object.assign(tisch, { y: 0, lage: 'steht' });
      this.bebt = 0.35;
      // Kaum steht er, rennt der Nächste darunter.
      this.setze(this.figuren[2], 'kommt');
      this.weiter();
    } else if (getragen) this.setze(getragen, 'faellt');
    else this.ziel = this.greifbarBei(p) ?? (this.aufgabe === 'heben' && this.amTisch(p) ? 'tisch' : null);
  }
  private packeZu(ziel: Figur | 'tisch'): void {
    this.ziel = null;
    this.anlauf = 0;
    if (ziel === 'tisch') {
      this.tisch.lage = 'gehoben';
      this.setze(this.figuren[1], 'flieht');
      this.wohin = { x: this.hand.x, y: 2.6 };
      this.weiter();
      return;
    }
    this.setze(ziel, 'gehoben');
    this.wohin = { x: this.hand.x, y: 2.6 };
    if (this.aufgabe === 'greifen' || this.aufgabe === 'benommen') this.weiter();
  }
  private schlagEin(): void {
    const { tisch, figuren: [, , gast] } = this;
    this.schlaegt = 0;
    this.pause = UEBUNGSPAUSE;
    this.bebt = 0.5;
    const trifft = this.aufgabe === 'schlagen' && gast.lage === 'versteckt' && this.ueberDemTisch;
    // Sie saust bis auf den Boden, ein ganzer Tisch hält sie auf.
    this.hand.y = !trifft && tisch.lage === 'steht' && this.ueberDemTisch ? ALIENTISCH.h + 0.1 : 0.15;
    if (!trifft) return;
    tisch.lage = 'kaputt';
    this.setze(gast, 'fliegt');
    this.weiter();
  }

  private bewege(f: Figur, dt: number): void {
    const { hand, tisch } = this, voran = (dauer: number): number => (f.teil = Math.min(1, f.teil + dt / dauer));
    switch (f.lage) {
      case 'laeuft':
        // Unter der ausholenden Hand bleibt er vor Schreck fast stehen.
        f.x += f.sinn * dt * (this.ziel === f ? 0.2 : 0.8);
        if (f.x > MITTE.bis) f.sinn = -1; else if (f.x < MITTE.von) f.sinn = 1;
        return;
      case 'kommt': f.x = f.ab + (tisch.x - f.ab) * voran(RENNEN); if (f.teil >= 1) this.setze(f, 'versteckt'); return;
      case 'flieht': voran(RENNEN); f.x = f.ab + Math.max(0, f.teil - 0.2) ** 2 / 0.64 * (ALIENBREITE + 1 - f.ab); if (f.teil >= 1) this.setze(f, 'weg'); return;
      case 'fliegt': f.x = f.ab + (LANDEPLATZ - f.ab) * voran(FLUG); f.y = 5.2 * f.teil * (1 - f.teil); if (f.teil >= 1) this.setze(f, 'liegt'); return;
      case 'gehoben':
        Object.assign(f, { x: hand.x, y: Math.max(0, hand.y - 1) });
        // Über dem Glas lässt die Hand von allein los, wie in der Runde.
        if (Math.abs(f.x - TISCHGLAS.x) < 0.45) { this.auftrag = null; this.setze(f, 'faellt'); }
        return;
      case 'faellt': {
        const imGlas = Math.abs(f.ab - TISCHGLAS.x) < 1;
        if (imGlas) f.x = naeher(f.x, TISCHGLAS.x, dt * 6);
        f.y = Math.max(0, f.y - dt * 9);
        if (f.y > 0) return;
        this.setze(f, imGlas ? 'glas' : 'laeuft');
        if (this.aufgabe !== 'glas') return;
        // Daneben: Er läuft wieder los, und es geht mit dem Greifen weiter.
        if (imGlas) this.weiter(); else { f.x = klemme(f.x, MITTE.von, MITTE.bis); this.n--; }
      }
    }
  }
}
