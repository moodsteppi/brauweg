/**
 * Die Übung, gerechnet ohne Bildschirm: eine kleine Bühne, eine Aufgabe nach der anderen, höchstens 90 Sekunden.
 *
 * Der Mensch läuft, springt, klettert und schlüpft mit menschSchritt() und knackt mit den Spielen aus schuhkarton-kern/jagd/knack, also genau wie in der
 * Runde: Wer hier hinaufkommt und ein Schloss aufbekommt, schafft es dort auch. Nur was drum herum geschieht (das Kästchen, die Klappe, die Hand), spielt
 * nach einem festen Ablauf, damit niemand warten oder verlieren kann.
 */
import { DINGE, DINGMASS, HOCHPLATTEN, KARTONSACHEN, KASTENMASS, PAPPE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { imTakt, menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { anteil, knackSchritt, knackZug, neueKnackaufgabe, type Knackurteil } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import type { Ausgangfarbe, DingStand, Eingabe, Flaeche, KnackArt, Knackaufgabe, KnackZug, Lauffigur } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DINGWERTE, DURCHGANG, KARTONWERTE, KLETTERN, KNACKEN, MENSCH, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Knackstelle } from '../knackspiel/knackbuch';
import type { Zug } from '../vorhersage';
import type { Tat } from './tun';

/** Länger übt niemand. Danach ist Schluss, auch mitten in einer Aufgabe. */
export const UEBUNGSZEIT = 90;
/** So lange stehen die kurzen Zurufe zwischendurch (Sekunden). */
const ZURUFDAUER = 2;

export const MENSCH_AUFGABEN = ['hinaus', 'verstecken', 'klettern', 'kasten', 'geheimweg', 'stillhalten', 'werkzeug', 'klappe'] as const;
export const ALIEN_AUFGABEN = ['horchen', 'greifen', 'karton', 'heben', 'abstellen', 'schlagen', 'benommen', 'panne'] as const;
export type Aufgabe = (typeof MENSCH_AUFGABEN)[number] | (typeof ALIEN_AUFGABEN)[number];
export type Ausgang = 'geschafft' | 'zeitUm' | null;

const klemme = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const naeher = (von: number, nach: number, um: number): number => (Math.abs(nach - von) <= um ? nach : von + Math.sign(nach - von) * um);

// ---------------------------------------------------------------- Mensch

/** Die Bühne von der Seite: x nach rechts, z in die Tiefe, in Metern. Links der Schuhkarton, dann das Haus, rechts der Garten. */
const TIEF = 2;
/** So weit geht der Schuhkarton; an seiner rechten Wand hängt das Seil. */
export const KARTONPLATZ = { x0: 0, x1: 7.9, h: PAPPE.hoehe } as const;
/** Drei der Sachen, über die man im Karton hinaufspringt, so hoch wie dort: Würfel, Knopfturm, Schachtelstapel. Hier ohne Lücken: Zwischen zweien säße man unten fest. */
export const KARTONTREPPE = [{ x: 2.6, b: 1.5, sache: 0 }, { x: 4.2, b: 1.5, sache: 1 }, { x: 6.25, b: 2.3, sache: 6 }].map(({ sache, ...ort }) => ({ ...ort, h: KARTONSACHEN[sache]!.y }));
export const SEIL = { x: 7.3, h: KARTONTREPPE.at(-1)!.h } as const;
/** Hier wartet die Hand, und unter ihr liegt der Kreis: Wer am Seil herunterkommt, steht mitten darin. */
export const KREISPLATZ = { x: 9.2, r: ALIEN.griffWeite } as const;
export const SCHUHPLATZ = { x: 13.2, z: TIEF, b: DINGMASS.schuh.b, h: DINGMASS.schuh.h } as const;
/** Der Tisch, auf dem das Kästchen steht: zu hoch zum Springen, aber an seinem Bein klettert man hinauf. */
export const TISCHPLATZ = { x: 19, b: 4, h: HOCHPLATTEN.find((p) => p.art === 'couchtisch')!.y, bein: 0.6 } as const;
export const KASTENPLATZ = { x: 19.6, z: 1.6 } as const;
/** Auf dieser Linie steht die Wand zum nächsten Zimmer mit dem Mauseloch. */
export const MAUSWAND = 23.4;
/** Auf dem Weg zum Schraubenzieher liegt eine Quietscheente. Wer auf sie tritt, hört es; weiter geht es trotzdem. */
export const ENTE = { x: 26, r: 0.35, hoch: 0.3 } as const;
/** Der Schraubenzieher für die Klappe. Wer nah genug herankommt, hat ihn, wie in der Runde. */
export const FUNDPLATZ = { x: 27.4, z: TIEF } as const;
/** Die Farbe des Ausgangs und des Schraubenziehers. */
export const UEBUNGSFARBE: Ausgangfarbe = 0;
/** Auf dieser Linie steht die Hauswand; hindurch geht es nur unten. */
export const HAUSWAND = 29.4;
/** Alles geht durch die ganze Tiefe der Bühne: Daran läuft niemand vorbei. */
const quer = (id: string, x: number, b: number, y: number, dicke: number, mehr: Partial<Flaeche> = {}): Flaeche => ({ id: `uebung-${id}`, x, z: TIEF, b, t: 8, y, dicke, ...mehr });
const FEST: readonly Flaeche[] = [
  quer('boden', 14, 60, 0, 0.2),
  ...KARTONTREPPE.map(({ x, b, h }, i) => quer(`treppe-${i}`, x, b, h, h)),
  quer('pappe', KARTONPLATZ.x1, PAPPE.dicke, PAPPE.hoehe, PAPPE.hoehe, { spitz: true }),
  quer('platte', TISCHPLATZ.x, TISCHPLATZ.b, TISCHPLATZ.h, 0.5),
  // Wie im Haus zur Hälfte draußen: Sonst hinge beim Hinaufklettern die Platte im Weg.
  ...[-1, 1].map((i) => quer(`bein${i}`, TISCHPLATZ.x + (i * TISCHPLATZ.b) / 2, TISCHPLATZ.bein, TISCHPLATZ.h, TISCHPLATZ.h, { griffig: KLETTERN.imHaus })),
  { id: 'uebung-kasten', x: KASTENPLATZ.x, z: KASTENPLATZ.z, b: KASTENMASS.b, t: KASTENMASS.t, y: TISCHPLATZ.h + KASTENMASS.h, dicke: KASTENMASS.h },
];
const DINGSTAND: readonly DingStand[] = [{ nr: DINGE.findIndex((d) => d.art === 'schuh'), lage: 'steht', x: SCHUHPLATZ.x, z: SCHUHPLATZ.z, von: SCHUHPLATZ, seit: 0 }];
/** So nah bleibt die Figur an der Wand stehen. */
const WANDABSTAND = 0.55;
/** Welche Spiele an den Schlössern hängen: drei von sieben, die sich am wenigsten von allein erklären. */
export const RIEGEL: Record<'kasten' | 'klappe', readonly KnackArt[]> = { kasten: ['tresor'], klappe: ['draht', 'wippe'] };
/** So lange muss man im Schuh bleiben. */
const VERSTECKDAUER = 1.4;
/** Die Schallwelle: Sie beginnt so weit links von der Figur und ist langsamer als in der Runde, damit man sie kommen sieht (Meter, Meter je Sekunde, Sekunden). */
const WELLE = { ab: 9, vorbei: 2.5, tempo: 5.5, pause: 0.6, stillSeit: 0.15 } as const;

export interface Schloesser { auf: number; fortschritt: number }

export class MenschUebung {
  readonly aufgaben = MENSCH_AUFGABEN;
  n = 0;
  zeit = 0;
  ausgang: Ausgang = null;
  figur: Lauffigur = neueLauffigur({ x: 1.1, y: 0, z: 2.4 }, Math.PI / 2);
  /** Unterwegs am Seil oder durch die Klappe; `teil` läuft von 0 bis 1. `weg`: Orte und der Teil, bei dem man dort ist. */
  gang: { art: 'seil' | 'klappe'; weg: readonly { x: number; y: number; bei: number }[]; teil: number; dauer: number } | null = null;
  /** Der Schraubenzieher sitzt an der Klappe. Wie in der Runde öffnet sie sich erst, wenn auch die Schlösser auf sind. */
  angesetzt = false;
  readonly schloesser: Record<'kasten' | 'klappe', Schloesser> = { kasten: { auf: 0, fortschritt: 0 }, klappe: { auf: 0, fortschritt: 0 } };
  versteckt = 0;
  /** 0: Die Hand ist da, 1: Sie ist weg. */
  handWeg = 1;
  /** Ein kurzer Zuruf, der die Aufgabe für einen Augenblick verdrängt; es steht immer nur ein Satz da. */
  zuruf: { text: 'versteckt' | 'oben' | 'schluessel' | 'gehoert' | 'gequietscht'; rest: number } | null = null;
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
  /** Der große Knopf beim Klettern: gilt für den nächsten Schritt. */
  private zieht = false;

  constructor(private readonly zufall: () => number = Math.random) {}

  get aufgabe(): (typeof MENSCH_AUFGABEN)[number] { return this.aufgaben[Math.min(this.n, this.aufgaben.length - 1)]!; }
  get imSchuh(): boolean { return this.figur.drin !== null; }
  get klettert(): boolean { return this.figur.klettert !== null; }
  /** Für den Ring um den Knopf, wie im Spiel. */
  readonly zug = (): Zug | null => { const k = this.figur.klettert; return k && { seit: k.seit, folge: k.folge, sitzt: imTakt(k.seit), patzer: k.patzer, spaet: k.spaet }; };
  get knacktGerade(): boolean { return this.knackt !== null; }
  /** Für die Karte zum Knacken, in derselben Form wie im Spiel. Bei jedem Aufruf ein neues Objekt, wie eine neue Sicht. */
  get stelle(): Knackstelle | null {
    const k = this.knackt;
    return k && { knack: { ziel: { art: k.woran === 'kasten' ? 'kasten' : 'ausgang', nr: 0 }, aufgabe: { ...k.aufgabe }, nr: this.nr, gesperrtBis: k.gesperrtBis }, riegel: RIEGEL[k.woran].length, ...this.schloesser[k.woran] };
  }

  /** Wovor sie steht. */
  private vor(): 'kasten' | 'klappe' | null {
    const f = this.figur, { aufgabe } = this, auf = (h: number): boolean => Math.abs(f.y - h) <= DURCHGANG.hoehe;
    if (!f.amBoden) return null;
    if (aufgabe === 'kasten' && auf(TISCHPLATZ.h) && Math.hypot(Math.max(0, Math.abs(f.x - KASTENPLATZ.x) - KASTENMASS.b / 2), Math.max(0, Math.abs(f.z - KASTENPLATZ.z) - KASTENMASS.t / 2)) < 0.9) return 'kasten';
    return aufgabe === 'klappe' && auf(0) && Math.abs(f.x - (HAUSWAND - WANDABSTAND)) <= DURCHGANG.reichweite ? 'klappe' : null;
  }
  tat(): Tat {
    if (this.gang) return { art: 'unterwegs', stand: null, laeuft: false };
    if (this.klettert) return { art: 'ziehen', stand: null, laeuft: false };
    const vor = this.vor();
    if (!vor) return { art: 'nichts', stand: null, laeuft: false };
    if (vor === 'klappe' && !this.angesetzt) return { art: 'ansetzen', stand: null, laeuft: false, werkzeug: 'schraubenzieher', farbe: UEBUNGSFARBE };
    const { auf, fortschritt } = this.schloesser[vor];
    return { art: 'knacken', stand: (auf + fortschritt) / RIEGEL[vor].length, laeuft: this.knackt !== null };
  }
  tun(): void {
    if (this.gang || this.knackt) return;
    if (this.klettert) { this.zieht = true; return; }
    const vor = this.vor();
    if (vor === 'klappe' && !this.angesetzt) this.angesetzt = true;
    else if (vor) this.stelleAufgabe(vor);
  }
  /** Wie in der Runde: Wer oben ans Seil läuft, ist schon unterwegs. */
  private amSeil(): void {
    const { x, y } = this.figur, drueben = KARTONPLATZ.x1 + PAPPE.dicke + 0.6;
    if (y < SEIL.h - 0.05 || y > SEIL.h + DURCHGANG.hoehe || x < SEIL.x - KARTONWERTE.davor) return;
    this.gang = { art: 'seil', weg: [{ x, y, bei: 0 }, { x: SEIL.x, y, bei: 0.12 }, { x: SEIL.x, y: KARTONPLATZ.h, bei: 0.6 }, { x: drueben, y: KARTONPLATZ.h, bei: 0.8 }, { x: drueben, y: 0, bei: 1 }], teil: 0, dauer: DURCHGANG.dauer.seil };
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
    if (k.woran === 'klappe') this.gang = { art: 'klappe', weg: [{ x: this.figur.x, y: 0, bei: 0 }, { x: HAUSWAND + WANDABSTAND, y: 0, bei: 1 }], teil: 0, dauer: DURCHGANG.dauer.klappe };
  }

  private weiter(): void {
    this.n++;
    if (this.n >= this.aufgaben.length) this.ausgang = 'geschafft';
    else if (this.aufgabe === 'klettern') this.zuruf = { text: 'versteckt', rest: ZURUFDAUER };
    else if (this.aufgabe === 'kasten') this.zuruf = { text: 'oben', rest: ZURUFDAUER };
    else if (this.aufgabe === 'geheimweg') this.zuruf = { text: 'schluessel', rest: ZURUFDAUER * 0.6 };
  }

  schritt(dt: number, e: Eingabe): void {
    if (this.ausgang) return;
    this.zeit += dt;
    if (this.zuruf && (this.zuruf.rest -= dt) <= 0) this.zuruf = null;
    this.platt = Math.max(0, this.platt - dt);
    this.handWeg = naeher(this.handWeg, ['verstecken', 'geheimweg', 'stillhalten'].includes(this.aufgabe) ? 0 : 1, dt * 1.5);
    if (this.gang) this.hindurch(dt); else this.laufe(dt, e);
    if (this.aufgabe === 'hinaus' && !this.gang) this.amSeil();
    if (this.knackt) this.werte(knackSchritt(this.knackt.aufgabe, this.zeit));
    if (this.aufgabe === 'stillhalten') this.horche(dt, e);
    if (this.aufgabe === 'verstecken') this.versteckt = this.imSchuh ? this.versteckt + dt : 0;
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
    const { zieht } = this;
    this.zieht = false;
    const f = this.figur = menschSchritt(this.figur, { ...e, zieht }, dt, FEST, DINGSTAND).figur;
    // Die Wände der Bühne, und vorn und hinten ist auch Schluss: In der Übung soll niemand aus dem Bild laufen. Ist er einmal weiter, geht es nicht zurück in den Karton.
    f.x = klemme(f.x, this.aufgabe === 'hinaus' ? 0.6 : KARTONPLATZ.x1 + 0.6, HAUSWAND - WANDABSTAND);
    f.z = klemme(f.z, 0.8, 3.2);
    if (this.platt === 0 && f.y < ENTE.hoch && Math.abs(f.x - ENTE.x) < ENTE.r + MENSCH.radius / 2 && Math.hypot(e.x, e.z) >= MENSCH.eingabeTot) {
      this.platt = 0.5;
      if (this.aufgabe === 'werkzeug') this.zuruf = { text: 'gequietscht', rest: ZURUFDAUER };
    }
    // Wie in der Runde: Wer losläuft, hört auf, und was geschafft ist, bleibt.
    if (this.knackt && (Math.hypot(e.x, e.z) >= MENSCH.eingabeTot || this.vor() !== this.knackt.woran)) this.knackt = null;
  }
  private hindurch(dt: number): void {
    const g = this.gang!;
    g.teil = Math.min(1, g.teil + dt / g.dauer);
    const i = Math.max(1, g.weg.findIndex((w) => w.bei >= g.teil)), a = g.weg[i - 1]!, b = g.weg[i]!, t = (g.teil - a.bei) / (b.bei - a.bei);
    this.figur = neueLauffigur({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: this.figur.z }, Math.PI / 2);
    if (g.teil >= 1) this.gang = null;
  }
  private geschafft(): boolean {
    const f = this.figur;
    switch (this.aufgabe) {
      case 'hinaus': return !this.gang && f.x > KARTONPLATZ.x1;
      case 'verstecken': return this.versteckt >= VERSTECKDAUER;
      case 'klettern': return f.amBoden && f.y >= TISCHPLATZ.h && f.x > TISCHPLATZ.x - TISCHPLATZ.b / 2;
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
/** Der Schuhkarton, so weit offen, dass man auf der flachen Bühne noch sieht, wer darin sitzt. */
export const KARTONKISTE = { x: 1.6, b: 2.4, h: 0.95 } as const;
/** Ein Hocker, unter dem sich jemand versteckt. Abstellen darf man ihn nur rechts: Links steht der Schuhkarton, und dazwischen landet, wer herausfliegt. */
export const HOCKERPLATZ = { x: 6.1, b: 1.9, h: 1.05, von: 5.2, bis: 6.7 } as const;
/** Der Lichtschalter an der Wand: Ist es dunkel, muss die Hand dorthin. */
export const LICHTSCHALTER = { x: 4.3, y: 2.6, r: 0.9 } as const;
/** Was dem Finger so nah ist, meint er (Meter). */
const AM_FINGER = 0.8;
/** So schnell ist die Hand beim Finger (Meter je Sekunde). */
const HANDTEMPO = 26;
/** So schnell schiebt der Stick sie (m/s). */
const STICKTEMPO = 8;
/** So lange fliegt, wen der Schlag trifft, und so lange rennt jemand unter den Hocker oder aus dem Bild. */
const FLUG = 0.7, RENNEN = 1.5;
/** In der Übung wartet niemand die ganze Pause der Faust ab. */
export const UEBUNGSPAUSE = 1.2;
/** Zwischen Schuhkarton und Hocker: Hier läuft der Erste, und hier bleibt liegen, wer herausfliegt. */
const MITTE = { von: 3.4, bis: 4.5 } as const, LANDEPLATZ = 3.9;

/** kommt: rennt unter den Hocker · versteckt: darunter · flieht: rennt aus dem Bild · fliegt: vom Schlag · liegt: benommen */
export type Figurlage = 'weg' | 'laeuft' | 'kommt' | 'versteckt' | 'flieht' | 'fliegt' | 'liegt' | 'gehoben' | 'faellt' | 'karton';
export interface Figur extends Punkt {
  id: 0 | 1 | 2; lage: Figurlage; sinn: 1 | -1;
  /** Wo diese Lage begann, und wie weit sie ist, 0 bis 1. */
  ab: number; teil: number;
}
/** So schnell läuft die Schallwelle über die Bühne, so weit, und so lange steht danach das Echo da. */
const SCHALL = { tempo: 9, weit: 9, echo: 1.6 } as const;
export type Hockerlage = 'steht' | 'gehoben' | 'kaputt';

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
  /** Der Erste läuft umher, der Zweite steckt schon unter dem Hocker, der Dritte kommt, sobald der wieder steht. */
  readonly figuren: readonly [Figur, Figur, Figur] = [
    { id: 0, x: 3.6, y: 0, lage: 'laeuft', sinn: 1, ab: 3.6, teil: 0 },
    { id: 2, x: HOCKERPLATZ.x, y: 0, lage: 'versteckt', sinn: 1, ab: HOCKERPLATZ.x, teil: 0 },
    { id: 1, x: ALIENBREITE + 1, y: 0, lage: 'weg', sinn: -1, ab: ALIENBREITE + 1, teil: 0 },
  ];
  hocker: Punkt & { lage: Hockerlage } = { x: HOCKERPLATZ.x, y: 0, lage: 'steht' };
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
  private ziel: Figur | 'hocker' | null = null;

  get aufgabe(): (typeof ALIEN_AUFGABEN)[number] { return this.aufgaben[Math.min(this.n, this.aufgaben.length - 1)]!; }
  /** Welcher Satz dazu dasteht. Auch der Benommene muss in den Karton: Mit voller Hand repariert niemand. */
  get satz(): (typeof ALIEN_AUFGABEN)[number] {
    if (this.aufgabe !== 'benommen') return this.aufgabe;
    return this.getragen ? 'karton' : this.figuren[2].lage === 'laeuft' ? 'greifen' : 'benommen';
  }
  /** Den Ersten hat es noch nicht gehört, also sieht es ihn auch nicht. */
  get verborgen(): boolean { return this.aufgabe === 'horchen'; }
  get dunkel(): boolean { return this.aufgabe === 'panne' && !this.ausgang; }
  get getragen(): Figur | null { return this.figuren.find((f) => f.lage === 'gehoben') ?? null; }
  /** Holt aus oder liegt nach dem Schlag noch am Boden. */
  get faust(): boolean { return this.schlaegt > 0 || this.pause > UEBUNGSPAUSE - SCHLAG.geste; }
  get ueberDemHocker(): boolean { return this.amHocker(this.hand); }
  get voll(): boolean { return this.hocker.lage === 'gehoben' || this.getragen !== null; }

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
  /** Der große Knopf: zupacken, wo die Hand ist, und mit voller Hand hier abstellen. */
  greifeHier(): void { this.greife(this.hand); }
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
  /** Liegt unter dem Finger jemand, den die Hand jetzt greifen könnte? */
  aufMensch(p: Punkt): boolean { const f = this.voll ? null : this.greifbarBei(p); return f !== null && Math.abs(f.x - p.x) < AM_FINGER && p.y < 1.9; }

  private klemme(p: Punkt): Punkt { return { x: klemme(p.x, 0.3, ALIENBREITE - 0.3), y: klemme(p.y, 0.2, 5) }; }
  /** Wen der Kreis um diese Stelle erreicht; von mehreren den Nächsten. */
  private greifbarBei(p: Punkt): Figur | null {
    const im = this.verborgen ? [] : this.figuren.filter((f) => greifbar(f) && Math.abs(p.x - f.x) <= ALIEN.griffWeite);
    return im.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0] ?? null;
  }
  private amHocker(p: Punkt): boolean { return Math.abs(p.x - this.hocker.x) < HOCKERPLATZ.b / 2 + 0.3; }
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
      // Beim Ausholen kommt sie herunter und bleibt an ihm dran, sonst liefe er ihr davon.
      Object.assign(hand, ziel === 'hocker' ? { y: naeher(hand.y, HOCKERPLATZ.h, dt * HANDTEMPO) } : { x: naeher(hand.x, ziel.x, dt * HANDTEMPO), y: naeher(hand.y, ziel.y + 0.9, dt * HANDTEMPO) });
      this.anlauf = Math.min(1, this.anlauf + dt / (ziel === 'hocker' ? DINGWERTE.anlauf : ALIEN.anlauf));
      if (this.anlauf >= 1) this.packeZu(ziel);
      return;
    }
    const haelt = this.hocker.lage === 'gehoben', { y } = this.wohin, x = haelt ? klemme(this.wohin.x, HOCKERPLATZ.von, HOCKERPLATZ.bis) : this.wohin.x;
    Object.assign(hand, { x: naeher(hand.x, x, dt * HANDTEMPO), y: naeher(hand.y, y, dt * HANDTEMPO) });
    if (haelt) Object.assign(this.hocker, { x: hand.x, y: Math.max(0.5, hand.y - HOCKERPLATZ.h) });
    if (this.auftrag && hand.x === x && hand.y === y) this.dort(this.auftrag);
  }
  private dort(p: Punkt): void {
    this.auftrag = null;
    const { getragen, hocker } = this;
    if (hocker.lage === 'gehoben') {
      Object.assign(hocker, { y: 0, lage: 'steht' });
      this.bebt = 0.35;
      // Kaum steht er, rennt der Nächste darunter.
      this.setze(this.figuren[2], 'kommt');
      this.weiter();
    } else if (getragen) this.setze(getragen, 'faellt');
    else this.ziel = this.greifbarBei(p) ?? (this.aufgabe === 'heben' && this.amHocker(p) ? 'hocker' : null);
  }
  private packeZu(ziel: Figur | 'hocker'): void {
    this.ziel = null;
    this.anlauf = 0;
    if (ziel === 'hocker') {
      this.hocker.lage = 'gehoben';
      this.setze(this.figuren[1], 'flieht');
      this.wohin = { x: this.hand.x, y: 2.6 };
      this.weiter();
      return;
    }
    this.setze(ziel, 'gehoben');
    this.wohin = { x: this.hand.x, y: 2.6 };
    if (this.aufgabe === 'greifen') this.weiter();
  }
  private schlagEin(): void {
    const { hocker, figuren: [, , gast] } = this;
    this.schlaegt = 0;
    this.pause = UEBUNGSPAUSE;
    this.bebt = 0.5;
    const trifft = this.aufgabe === 'schlagen' && gast.lage === 'versteckt' && this.ueberDemHocker;
    // Sie saust bis auf den Boden, ein ganzer Hocker hält sie auf.
    this.hand.y = !trifft && hocker.lage === 'steht' && this.ueberDemHocker ? HOCKERPLATZ.h + 0.1 : 0.15;
    if (!trifft) return;
    hocker.lage = 'kaputt';
    this.setze(gast, 'fliegt');
    this.weiter();
  }

  private bewege(f: Figur, dt: number): void {
    const { hand, hocker } = this, voran = (dauer: number): number => (f.teil = Math.min(1, f.teil + dt / dauer));
    switch (f.lage) {
      case 'laeuft':
        // Unter der ausholenden Hand bleibt er vor Schreck fast stehen.
        f.x += f.sinn * dt * (this.ziel === f ? 0.2 : 0.8);
        if (f.x > MITTE.bis) f.sinn = -1; else if (f.x < MITTE.von) f.sinn = 1;
        return;
      case 'kommt': f.x = f.ab + (hocker.x - f.ab) * voran(RENNEN); if (f.teil >= 1) this.setze(f, 'versteckt'); return;
      case 'flieht': voran(RENNEN); f.x = f.ab + Math.max(0, f.teil - 0.2) ** 2 / 0.64 * (ALIENBREITE + 1 - f.ab); if (f.teil >= 1) this.setze(f, 'weg'); return;
      case 'fliegt': f.x = f.ab + (LANDEPLATZ - f.ab) * voran(FLUG); f.y = 5.2 * f.teil * (1 - f.teil); if (f.teil >= 1) this.setze(f, 'liegt'); return;
      case 'gehoben':
        Object.assign(f, { x: hand.x, y: Math.max(0, hand.y - 1) });
        // Über dem Schuhkarton lässt die Hand von allein los, wie in der Runde.
        if (Math.abs(f.x - KARTONKISTE.x) < 0.45) { this.auftrag = null; this.setze(f, 'faellt'); }
        return;
      case 'faellt': {
        const drin = Math.abs(f.ab - KARTONKISTE.x) < KARTONKISTE.b / 2;
        if (drin) f.x = naeher(f.x, KARTONKISTE.x, dt * 6);
        f.y = Math.max(0, f.y - dt * 9);
        if (f.y > 0) return;
        this.setze(f, drin ? 'karton' : 'laeuft');
        if (this.aufgabe !== 'karton' && this.aufgabe !== 'benommen') return;
        if (drin) { this.weiter(); return; }
        // Daneben: Er läuft wieder los, und es geht mit dem Greifen weiter.
        f.x = klemme(f.x, MITTE.von, MITTE.bis);
        if (this.aufgabe === 'karton') this.n--;
      }
    }
  }
}
