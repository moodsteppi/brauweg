/**
 * Die Übung, gerechnet ohne Bildschirm: eine kleine Bühne, eine Aufgabe nach der anderen, höchstens 60 Sekunden.
 *
 * Der Mensch läuft mit menschSchritt(), also genau wie in der Runde: Wer hier die Leiter hochkommt, kommt es dort auch.
 * Dauern und Maße stammen aus werte.ts und arena.ts. Nur was drum herum geschieht (der Freund mit dem zweiten Brett, die Hand, die wegmuss),
 * spielt hier nach einem festen Ablauf, damit niemand warten oder verlieren kann.
 */
import { BAUMASS, EBENE, GLASMASS, RAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import type { Flaeche, KleinTeil, Kletterstelle, Lauffigur, Punkt3, TeilArt, Umfeld } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, AUSSTEIGEN, BAUEN, BAUWERK, BAUWERKE, KLOPFEN, WIRKUNG } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Bauplan } from './lage';
import { fehlendes, type Geist, type Tat } from './tun';

/** Länger übt niemand. Danach ist Schluss, auch mitten in einer Aufgabe. */
export const UEBUNGSZEIT = 60;
/** So lange stehen die kurzen Rufe zwischendurch (Sekunden). */
const RUFDAUER = 2;

export const MENSCH_AUFGABEN = ['laufen', 'springen', 'klettern', 'holen', 'waehlen', 'hinstellen', 'einlegen', 'bauen', 'hoch', 'aussteigen'] as const;
export const ALIEN_AUFGABEN = ['greifen', 'glas', 'klopfen', 'abreissen', 'kessel'] as const;
export type Aufgabe = (typeof MENSCH_AUFGABEN)[number] | (typeof ALIEN_AUFGABEN)[number];
export type Ausgang = 'geschafft' | 'zeitUm' | null;

const klemme = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const naeher = (von: number, nach: number, um: number): number => (Math.abs(nach - von) <= um ? nach : von + Math.sign(nach - von) * um);

// ---------------------------------------------------------------- Mensch

export const STERN = { x: 7.6, z: 3 } as const;
export const KISTE: Flaeche = { id: 'uebung-kiste', x: 9.2, z: 3, b: 1.3, t: 1.1, y: EBENE.e1 + 0.9, dicke: 0.9, deckt: false };
/** Der Platz vor der hinteren Plattform, damit in der Übung niemand hinunterfällt. */
export const VORPLATZ: Flaeche = { id: 'uebung-vorplatz', x: 10, z: 3.3, b: 14, t: 1.5, y: EBENE.e1, dicke: 0.2, deckt: false };
export const BRETT: Punkt3 = { x: 11, y: EBENE.e2, z: 1.2 };
export const MITTELLEITER = { x: 12, z: 2.4 } as const;
/**
 * Weiter nach hinten geht es unten nicht: So bleibt die Figur immer vor der Mittelleiter. Nicht näher: Der Kern greift erst nach dem
 * Schritt (23 cm), und wer dichter davorsteht, läuft an den Sprossen vorbei darunter.
 */
const VORN = MITTELLEITER.z + 0.3;
const FREUND_START = 13.3;
/**
 * So nah an der Rückwand rastet die Leiter ein, und dort steht dann ihr Fuß. Näher als 0,8 darf er nicht: Der letzte
 * Kletterschritt endet 0,55 hinter den Sprossen, und dort muss die Figur noch vor der Wand stehen können.
 */
const WANDNAEHE = 1.35;
export const FUSS = 0.85;
/**
 * Dasselbe wie VORN, nur oben: Wer beim Bauen weiter nach hinten drückt, stünde sonst an der Wand und die fertige Leiter vor ihm.
 * Muss kleiner als WANDNAEHE bleiben, sonst rastet sie nie ein.
 */
const VORN_OBEN = FUSS + 0.3;

export interface Eingabe { x: number; z: number; springen: boolean; tun: boolean }

const allesDrin = (b: { brett: number; schnur: number }): boolean => fehlendes('leiter', b).length === 0;

export class MenschUebung {
  readonly aufgaben = MENSCH_AUFGABEN;
  n = 0;
  zeit = 0;
  ausgang: Ausgang = null;
  figur: Lauffigur = neueLauffigur({ x: 6, y: EBENE.e1, z: 3 }, Math.PI / 2);
  tasche: KleinTeil[] = ['schnur'];
  brettLiegt = true;
  freundX = FREUND_START;
  freundHatBrett = true;
  gewaehlt = false;
  baustelle: { x: number; brett: number; schnur: number; fortschritt: number } | null = null;
  /** Wo die fertige Leiter steht. */
  leiter: number | null = null;
  raus = 0;
  /** 0: Die Hand ist da, 1: Sie ist weg. */
  handWeg = 0;
  /** Der kurze Ruf, der die Aufgabe für einen Augenblick verdrängt; es steht immer nur ein Satz da. */
  ruf: { text: 'gleichWeg' | 'istWeg' | 'kommt'; rest: number } | null = null;
  private tunUnten = false;
  private kam = false;

  get aufgabe(): (typeof MENSCH_AUFGABEN)[number] { return this.aufgaben[Math.min(this.n, this.aufgaben.length - 1)]!; }
  get geist(): Geist | null { return this.gewaehlt ? { bauwerk: 'leiter', passt: this.figur.z <= WANDNAEHE } : null; }
  get geistX(): number { return klemme(this.figur.x, 10.6, 12.6); }

  tat(): Tat {
    const f = this.figur, tat = (art: Tat['art'], teil: TeilArt | null = null): Tat => ({ art, teil, halten: false, stand: 0 });
    if (f.amBoden && f.y >= RAND.y - 0.1) return { art: 'aussteigen', teil: null, halten: true, stand: this.raus };
    if (this.geist) return tat(this.geist.passt ? 'hinstellen' : 'passtNicht');
    const b = this.baustelle;
    if (b && Math.hypot(f.x - b.x, f.z - FUSS) <= BAUEN.reichweite) {
      if (allesDrin(b)) return { art: 'bauen', teil: null, halten: true, stand: b.fortschritt };
      if (f.haende) return tat('einlegen', f.haende);
      if (this.tasche.length) return tat('einlegen', this.tasche[0]!);
    }
    // Absicht: 1,1 m statt TEIL.reichweiteTun. In der Übung darf das Greifen großzügiger sein als in der Runde.
    if (this.brettLiegt && !f.haende && f.y > EBENE.e2 - 0.1 && Math.hypot(f.x - BRETT.x, f.z - BRETT.z) < 1.1) return tat('nehmen', 'brett');
    return tat('nichts');
  }

  /** Was fürs Baurad zählt: Hände, Tasche und das Brett, das der Freund bereithält. */
  plaene(): Bauplan[] {
    const da: Partial<Record<TeilArt, number>> = { brett: (this.figur.haende ? 1 : 0) + (this.freundHatBrett ? 1 : 0), schnur: this.tasche.length };
    return BAUWERKE.map((art, i) => {
      const teile = (Object.entries(BAUWERK[art].teile) as [TeilArt, number][]).map(([teil, soll]) => ({ art: teil, soll, da: Math.min(soll, da[teil] ?? 0) }));
      return { art, ziffer: i + 1, teile, baubar: teile.every((t) => t.da >= t.soll) };
    });
  }
  get darfWaehlen(): boolean { return this.aufgabe === 'waehlen'; }
  waehle(): void { if (this.darfWaehlen) { this.gewaehlt = true; this.weiter(); } }

  private weiter(): void {
    this.n++;
    if (this.n >= this.aufgaben.length) this.ausgang = 'geschafft';
  }
  private umfeld(): Umfeld {
    const kletterstellen: Kletterstelle[] = this.leiter === null ? [] : [{ id: 'uebung-leiter', art: 'leiter', x: this.leiter, z: FUSS, viertel: 2, breite: BAUMASS.leiter.quer, y0: EBENE.e2, y1: RAND.y, platz: WIRKUNG.leiter.platz }];
    return { flaechen: [VORPLATZ, KISTE], kletterstellen, voll: [], schuettelt: false };
  }

  schritt(dt: number, e: Eingabe): void {
    if (this.ausgang) return;
    this.zeit += dt;
    if (this.ruf && (this.ruf.rest -= dt) <= 0) this.ruf = null;
    const f = this.figur = menschSchritt(this.figur, { x: e.x, z: e.z, springen: e.springen }, this.umfeld(), dt).figur;
    // Unsichtbare Wände: In der Übung soll niemand daneben fallen und von vorn anfangen.
    if (f.y >= EBENE.e2 - 0.01 && f.klettertAn === null) {
      f.x = klemme(f.x, 10.3, 13.7);
      // Oben auf dem Rand und beim Hochziehen gehört die Figur hinter die Leiter, darunter immer davor.
      f.z = klemme(f.z, f.hochzug || f.y >= RAND.y - 0.1 ? 0 : VORN_OBEN, 1.95);
    }
    // Unter der Plattform stünde man hinter der Leiter: „nach hinten“ führt dort nur noch gegen die Wand, und das flache Bild zeigt es nicht.
    else if (f.klettertAn === null && !f.hochzug) f.z = Math.max(f.z, VORN);
    f.x = klemme(f.x, 5.2, 13.7); f.z = klemme(f.z, 0.25, 3.7);

    const gedrueckt = e.tun && !this.tunUnten, tat = this.tat();
    this.tunUnten = e.tun;
    if (gedrueckt && tat.art === 'nehmen') { this.brettLiegt = false; f.haende = 'brett'; }
    if (gedrueckt && tat.art === 'hinstellen') { this.baustelle = { x: this.geistX, brett: 0, schnur: 0, fortschritt: 0 }; this.gewaehlt = false; }
    if (gedrueckt && tat.art === 'einlegen' && this.baustelle) {
      if (tat.teil === 'brett') { f.haende = null; this.baustelle.brett++; } else { this.tasche = []; this.baustelle.schnur++; }
    }
    if (this.baustelle) {
      this.freundX = naeher(this.freundX, this.baustelle.x + 0.9, 3 * dt);
      if (this.freundHatBrett && this.freundX === this.baustelle.x + 0.9) { this.freundHatBrett = false; this.baustelle.brett++; }
    }
    this.baue(dt, e.tun && tat.art === 'bauen');
    this.raus = e.tun && tat.art === 'aussteigen' ? this.raus + dt / AUSSTEIGEN.dauer : 0;
    this.handWeg = naeher(this.handWeg, this.leiter !== null && !this.kam ? 1 : 0, dt * 1.5);
    if (this.geschafft()) this.weiter();
    // Geschafft zählt vor der Uhr: Wer in der letzten Sekunde aussteigt, hat es geschafft.
    if (!this.ausgang && this.zeit >= UEBUNGSZEIT) this.ausgang = 'zeitUm';
  }

  private baue(dt: number, haelt: boolean): void {
    const b = this.baustelle;
    if (b && haelt) {
      const vorher = b.fortschritt;
      b.fortschritt += dt / BAUWERK.leiter.bauzeit;
      if (vorher < 0.3 && b.fortschritt >= 0.3) this.ruf = { text: 'gleichWeg', rest: RUFDAUER };
      if (b.fortschritt >= 1) { this.leiter = b.x; this.baustelle = null; this.ruf = { text: 'istWeg', rest: RUFDAUER }; }
    }
    // Zurück kommt sie, wenn der Rand schon zu sehen ist: knapp, aber immer noch früh genug.
    if (this.leiter !== null && !this.kam && this.figur.y > EBENE.e2 + 1.2) { this.kam = true; this.ruf = { text: 'kommt', rest: RUFDAUER * 0.6 }; }
  }

  private geschafft(): boolean {
    const f = this.figur;
    switch (this.aufgabe) {
      case 'laufen': return Math.abs(f.x - STERN.x) < 0.5;
      case 'springen': return f.amBoden && f.y > KISTE.y - 0.05 && f.y < EBENE.e2 - 0.5;
      case 'klettern': return f.amBoden && f.y >= EBENE.e2 - 0.05;
      case 'holen': return f.haende === 'brett';
      case 'waehlen': return false;
      case 'hinstellen': return this.baustelle !== null;
      case 'einlegen': return this.baustelle !== null && allesDrin(this.baustelle);
      case 'bauen': return this.leiter !== null;
      case 'hoch': return f.amBoden && f.y >= RAND.y - 0.05;
      case 'aussteigen': return this.raus >= 1;
    }
  }
}

// ---------------------------------------------------------------- Alien

/** Die Bühne des Alien ist flach: x nach rechts, y nach oben, in Metern. */
export interface Punkt { x: number; y: number }
export const TISCHGLAS = { x: 1.7, hoehe: GLASMASS.hoehe } as const;
export const DACH = { x: 6, b: 1.9 } as const;
export const WANDLEITER = { x: 8.6, y1: EBENE.e1 } as const;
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
  /** Wie weit der Versteckte unter dem Dach hervorgeflogen ist, 0 bis 1; null: Er steckt noch darunter. */
  heraus: number | null = null;
  /** Kurz nach dem Klopfen: So lange wackelt der Tisch noch. */
  bebt = 0;
  riss = 0;
  leiterDa = true;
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
    if (e.hand) this.hand = { x: klemme(e.hand.x, 0.3, 11.7), y: klemme(e.hand.y, 0.2, 5) };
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

    if (this.aufgabe === 'abreissen') {
      const anLeiter = e.greift && Math.abs(this.hand.x - WANDLEITER.x) < 0.9 && this.hand.y < WANDLEITER.y1 + 1;
      this.riss = anLeiter ? this.riss + dt / BAUWERK.leiter.abreissen : 0;
      if (this.riss >= 1) { this.leiterDa = false; this.weiter(); }
    }
    if (!this.ausgang && this.zeit >= UEBUNGSZEIT) this.ausgang = 'zeitUm';
  }

  /** Meldet, ob es jemanden getroffen hat; sonst war die Hand zu weit weg. */
  klopfe(): boolean {
    this.bebt = 0.35;
    if (this.aufgabe !== 'klopfen' || Math.abs(this.hand.x - DACH.x) > KLOPFEN.umkreis) return false;
    this.heraus = 0;
    this.weiter();
    return true;
  }
  tippeKessel(): void { if (this.amKessel && ++this.getippt >= KESSELTIPPS) this.weiter(); }
}
