/**
 * Was zwischen Leitung, Eingabe und Bild liegt: nimmt Sichten an, führt eigene Figur oder Hand voraus und sagt der Szene
 * je Bild, was sie zeigen soll. Ohne three.js und ohne Browser.
 *
 * Repariert das Alien etwas, ist seine Sicht leer. Hier wird der Verlauf in beide Richtungen gekappt: Sonst glitte
 * nach der Rückkehr ein Bild von vor zehn Sekunden in das neue, und eine Figur blitzte dort auf, wo sie längst nicht mehr ist.
 */
import type {
  Aktion, Eingabe, EreignisSicht, KnackZug, MenschId, Pannenart, Punkt, Punkt3, Sicht, SpielZug,
} from '@brauweg/schuhkarton-kern/jagd/typen';
import { amHohenVorbei, DURCHGAENGE, festmacher, freieSicht, imKarton } from '@brauweg/schuhkarton-kern/jagd/arena';
import { aufprallVon, gerappelt, type Vorfall } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { RITTWAS } from '@brauweg/schuhkarton-kern/jagd/ritt';
import { wurfplatz, zappeltakt } from '@brauweg/schuhkarton-kern/jagd/tun';
import { ALIEN, DT, STOERT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { mische, mischeWinkel, VERSATZ, Zeitabgleich } from '../abgleich';
import { gleite, hoeheHier, hoeheWie } from './ebene';
import { traegerVon } from './oberflaeche/aliens';
import { Handfuehrung, Vorhersage, type Eigenbild, type Zug } from './vorhersage';

/** Solange das Alien etwas repariert, sieht und steuert es nichts vom Haus. */
export const istFort = (s: Sicht): boolean => s.ich.rolle === 'alien' && s.alien.pflicht !== null;

const LAENGE = 40;

/** Die letzten Sichten, um zwischen zweien zu gleiten. */
export class Verlauf {
  private liste: Sicht[] = [];

  get letzte(): Sicht | null { return this.liste.at(-1) ?? null; }
  leeren(): void { this.liste = []; }

  /** Gibt zurück, ob sie neu war. Eine ältere als die letzte kommt nur nach einem Neustart des Servers vor. */
  lege(s: Sicht): boolean {
    const l = this.letzte;
    if (l && s.takt <= l.takt) return false;
    this.liste.push(s);
    if (this.liste.length > LAENGE) this.liste.shift();
    return true;
  }

  bild(zeit: number): { von: Sicht; bis: Sicht; t: number } | null {
    const l = this.liste;
    if (l.length === 0) return null;
    let i = l.length - 1;
    while (i > 0 && l[i]!.zeit > zeit) i--;
    const von = l[i]!, bis = l[i + 1];
    if (!bis || von.zeit > zeit) return { von, bis: von, t: 1 };
    return { von, bis, t: (zeit - von.zeit) / (bis.zeit - von.zeit) };
  }
}

export interface Ablaufbild {
  von: Sicht;
  bis: Sicht;
  t: number;
  /** Das Neueste vom Server, für alles, was nicht gleitet. */
  neu: Sicht;
  /** Nach dieser Zeit strampelt, wer in der Hand hängt, und nach ihr läuft der Ring um seinen Knopf: Beides soll im selben Augenblick so weit sein. */
  um: number;
  eigen: Eigenbild | null;
  /** Nur beim Alien: die eigene Hand, waagerecht. */
  hand: Punkt | null;
  /** Nur solange die eigene Hand an einer Stelle liegt, weil sie gerade etwas tut: Dorthin geht sie danach. */
  danach: Punkt | null;
  /** Das Haus ist nicht zu sehen; die Szene lässt stehen, was sie zuletzt gezeigt hat. */
  fort: boolean;
  /** Erstes Bild einer neuen Folge: alles sofort hinstellen, nichts hingleiten lassen. */
  frisch: boolean;
}


export class Spielablauf {
  readonly verlauf = new Verlauf();
  readonly vorhersage = new Vorhersage();
  readonly hand = new Handfuehrung();
  /** Laufrichtung in der Welt; die Szene hängt Stick und Kamera daran. Beim Alien schiebt sie die Hand, wenn der Stick sie führt. */
  richtung: () => Punkt = () => ({ x: 0, z: 0 });
  /** Jeder Vorfall einmal, sobald er da ist: für Klang und kurze Bewegungen. */
  beiEreignis: ((e: EreignisSicht) => void) | null = null;
  /** Jede neue Sicht einmal, für das Minispiel des Alien. */
  beiSicht: ((s: Sicht) => void) | null = null;

  /**
   * Läuft gerade der Film der eigenen Sabotage (sabotagefilm.ts)? Setzt die Szene. Wer den Stick dabei nur noch hält, bleibt solange stehen, statt blind loszulaufen; wer ihn loslässt und neu
   * drückt oder springt, will weg: Dann ruft das `beiAufbruch`, und der Film ist aus.
   */
  filmt = false;
  /** Läuft gerade der Film der eigenen Flucht? Setzt die Szene; so lange wartet das Ergebnis der Runde. */
  flieht = false;
  /** Den eigenen Fluchtfilm gab es in dieser Runde schon. */
  gesehen = false;
  beiAufbruch: (() => void) | null = null;
  private losgelassen = false;
  private readonly uhr = new Zeitabgleich();
  private gedrueckt = false;
  private gemerkt = false;
  private gezogen = false;
  /** Das eigene Zappeln in diesem Griff: der letzte Takt, in dem gedrückt wurde, wie der Druck ausging und wie viele schon saßen. */
  private griff: { seit: number; takt: number; gut: boolean; treffer: number } | null = null;
  private zeit = 0;
  /** Wo die eigene Hand gerade zu sehen ist. */
  private handOrt: Punkt | null = null;
  /** Worüber die eigene Hand hinwegmuss. */
  private readonly fest = festmacher();
  private spielNr = 0;
  private knackNr = 0;
  private frisch = true;

  constructor(private readonly senden: (a: Aktion) => void) {}

  get sicht(): Sicht | null { return this.verlauf.letzte; }
  /** Die Serverzeit, wie sie gerade auf dem Bildschirm steht. Knackspiele zeichnen und werten danach. */
  serverzeit(jetzt = performance.now() / 1000): number { return this.uhr.serverzeit(jetzt); }

  /** Neue Leitung oder neue Runde: Nichts von vorher darf in das neue Bild hineingleiten. */
  neu(): void {
    this.verlauf.leeren();
    this.uhr.neu();
    this.vorhersage.neu();
    this.hand.neu();
    this.handOrt = null;
    this.allesLos();
    this.spielNr = this.knackNr = 0;
    this.frisch = true;
  }

  empfange(s: Sicht, jetzt: number): void {
    const l = this.sicht;
    // Eine neue Runde im selben Raum beginnt wieder bei Takt 0.
    if (l && s.takt < l.takt - 20) this.neu();
    else if (l && istFort(l) !== istFort(s)) {
      this.verlauf.leeren();
      this.frisch = true;
      // Auch Ort und Ziel: Die Hand ist danach dort, wo es repariert hat. Bliebe das alte Ziel stehen, gälte es als längst
      // gesendet, und Bild und Server zeigten zwei verschiedene Hände.
      this.hand.neu();
    }
    if (!this.verlauf.lege(s)) return;
    this.uhr.melde(s.zeit, jetzt);
    this.vorhersage.abgleich(s);
    this.spielNr = Math.max(this.spielNr, s.alien.pflicht?.eigen?.nr ?? 0);
    if (!s.alien.pflicht) this.spielNr = 0;
    this.knackNr = Math.max(this.knackNr, s.ich.knack?.nr ?? 0);
    if (this.beiEreignis) for (const e of s.ereignisse) if (!this.schonGemeldet(e)) this.beiEreignis(e);
    this.beiSicht?.(s);
  }

  // -------------------------------------------------------------- Eingaben

  springen(an: boolean): void {
    if (an && !this.gedrueckt) {
      const ich = this.ich();
      if ((ich && ich.zustand === 'zappelt') || this.gerappelt !== null) {
        this.ziehe();
        return;
      }
      // Bis zum nächsten Takt gemerkt: Ein kurzer Tipp läge sonst ganz zwischen zweien und wäre nie passiert.
      this.gemerkt = true;
    }
    this.gedrueckt = an;
  }
  /** Ein Zug im Takt. An der Hecke und auf der Leiter wie ein Sprung bis zum nächsten Takt gemerkt, sonst bewirkt er nichts; in der Hand zappelt er, und wer geschleudert daliegt, drückt sich damit hoch. */
  ziehe(): void {
    const t = this.inDerHand();
    if (!t && this.gerappelt !== null) {
      const um = this.serverzeit(this.zeit);
      if (this.vorhersage.rapple(um)) this.senden({ art: 'zappeln', um });
      return;
    }
    if (!t) { this.gezogen = true; return; }
    const { seit } = t.griff, { nr, druck } = zappeltakt(t.griff, t.um), g = this.griff?.seit === seit ? this.griff : { seit, takt: -1, gut: false, treffer: 0 };
    if (druck === 'nichts' || nr <= g.takt) return;
    this.griff = { seit, takt: nr, gut: druck === 'sitzt', treffer: g.treffer + (druck === 'sitzt' ? 1 : 0) };
    this.senden({ art: 'zappeln', um: t.um });
  }
  /** Der Ring um den großen Knopf: beim Klettern und auf der Leiter der nächste Zug, in der Hand der laufende Takt. */
  get zug(): Zug | null {
    const t = this.inDerHand();
    if (!t) return this.vorhersage.zug;
    const { nr, im, lang, druck } = zappeltakt(t.griff, t.um), g = this.griff?.seit === t.griff.seit ? this.griff : null, schon = g?.takt === nr ? (g.gut ? 'gut' : 'daneben') : null;
    // Jeder Takt, der vorbei ist und nicht saß, ging daneben, auch wenn niemand gedrückt hat.
    const folge = g?.treffer ?? 0, patzer = nr - (folge - (schon === 'gut' ? 1 : 0)) + (schon === 'daneben' ? 1 : 0);
    return { seit: im, lang, folge, sitzt: druck === 'sitzt' && !schon, schon, patzer, spaet: schon !== 'daneben' };
  }
  /** Geschleudert auf dem Boden: So viel dessen, was sich durch schnelles Drücken sparen lässt, ist schon gespart, 0 bis 1. `null`: Hier hilft kein Drücken. */
  get gerappelt(): number | null { const f = this.vorhersage.stand; return f && gerappelt(f); }
  /** Der Griff, in dem man selbst hängt, und welche Zeit im letzten Bild galt: Danach zeichnet der Ring, und danach wertet der Server. */
  private inDerHand(): { griff: { id: MenschId; seit: number }; um: number } | null {
    const s = this.sicht, t = s && traegerVon(s, s.ich.mensch)?.traegt;
    return t ? { griff: t, um: this.serverzeit(this.zeit) - DT } : null;
  }
  /** Ein Druck genügt. Zum Knacken öffnet sich danach ein kurzes Spiel; wer weitergeht, bricht es ab. */
  tun(): void { this.senden({ art: 'tun' }); }
  /** Vom Riegel ablassen und still davor stehen bleiben. */
  lasse(): void { this.senden({ art: 'lassen' }); }

  /** Dorthin soll die Hand. Gegriffen wird damit nie. */
  fuehre(p: Punkt): void { if (this.handFrei) this.hand.fuehre(p); }
  /** Kein Finger führt mehr. */
  loslassen(): void { this.hand.loslassen(); }
  /** Einmal getippt: dorthin und zupacken, mit voller Hand dorthin und abstellen. Zappelt die Kreatur darin, bringt sie die erst nach Hause. */
  greife(p: Punkt): void { if (this.handFrei && !this.sicht!.alien.kreatur) this.senden({ art: 'greifen', ...this.hand.greife(p, this.haeltEtwas) }); }
  /** Für den großen Knopf: zupacken, wo die Hand ist. Wen sie im Kreis hat oder welches Ding unter ihr steht, entscheidet der Kern; mit voller Hand stellt sie dort ab. */
  greifeHier(): void { if (this.handOrt) this.greife(this.handOrt); }
  /** Mit der Faust auf den Boden, dort, wo die Hand gerade ist. Hat sie jemanden oder den Flitzer, wirft sie den stattdessen weg. */
  schlage(): void {
    if (!this.handFrei) return;
    const a = this.sicht!.alien;
    if (a.traegt || a.flitzer) { this.senden({ art: 'werfen' }); return; }
    if (!this.haeltEtwas && !a.anlauf && !a.schlag && !a.eigen?.schlagPause && !a.pannen.some((p) => STOERT[p.spiel] === 'faustlos')) this.hand.halte();
    this.senden({ art: 'schlag' });
  }
  /** Würfe sie jetzt, wen sie trägt, landete er im Schuhkarton. */
  get wirftHinein(): boolean { return this.sicht?.alien.traegt != null && this.handOrt !== null && wurfplatz(this.handOrt, this.hand.wurfrichtung) !== null; }
  /** Auf den Boden klopfen und lauschen. Geht auch mit voller Hand. */
  horche(): void { if (this.handFrei) this.senden({ art: 'horchen' }); }
  repariere(spiel: Pannenart): void { if (this.handFrei) this.senden({ art: 'reparieren', spiel }); }
  /** Mit seiner Waffe vor dem offenen Ausgang: anlegen. Ob sie passt, entscheidet der Server. */
  macheZu(): void { if (this.handFrei) this.senden({ art: 'zumachen' }); }
  /** Ein Zug im Minispiel. Der Server verlangt steigende Nummern; doppelt Angekommenes verwirft er daran. */
  spielzug(zug: SpielZug): void {
    if (this.sicht?.alien.pflicht?.stufe !== 'weg') return;
    this.senden({ art: 'spiel', nr: ++this.spielNr, zug });
  }
  /** Ein Zug beim Knacken; gibt seine Nummer zurück. Sie steigt über alle Schlösser hinweg weiter. */
  knackzug(zug: KnackZug): number {
    this.senden({ art: 'knack', nr: ++this.knackNr, zug });
    return this.knackNr;
  }
  allesLos(): void { this.gedrueckt = this.gemerkt = this.gezogen = false; }

  /** Kann das Alien seine Hand gerade steuern? */
  get handFrei(): boolean { const s = this.sicht; return !!s && s.ich.rolle === 'alien' && !istFort(s); }
  /** Hat sie jemanden oder ein Ding? Dann heißt Tippen abstellen. */
  get haeltEtwas(): boolean { const a = this.sicht?.alien; return !!a && (a.traegt !== null || a.haelt !== null || a.flitzer !== null || a.waffe !== null); }

  // -------------------------------------------------------------- Bild

  bild(jetzt: number): Ablaufbild | null {
    const dt = this.zeit === 0 ? 0 : Math.max(0, jetzt - this.zeit);
    this.zeit = jetzt;
    const neu = this.sicht;
    if (!neu) return null;
    const fort = istFort(neu), b = this.verlauf.bild(this.uhr.serverzeit(jetzt) - VERSATZ)!;
    let eigen: Eigenbild | null = null, hand: Punkt | null = null, danach: Punkt | null = null;
    if (neu.ich.rolle === 'mensch') {
      const m = ortVon(b.von, b.bis, b.t, neu.ich.mensch);
      eigen = this.vorhersage.bild(dt, () => {
        const springen = this.gedrueckt || this.gemerkt, zieht = this.gezogen;
        this.gemerkt = this.gezogen = false;
        return this.imFilm({ ...this.richtung(), springen, zieht });
      }, m, this.senden, (v) => this.meldeVorfall(v, neu));
    } else if (!fort) {
      const a = b.von.alien, n = b.bis.alien;
      this.hand.schiebe(this.richtung(), dt);
      hand = this.hand.bild(dt, { x: mische(a.hand.x, n.hand.x, b.t), y: n.hand.y, z: mische(a.hand.z, n.hand.z, b.t) }, n, this.senden, { fest: this.fest(neu), sucht: suchhoehe(neu, this.handOrt ?? n.hand) });
      danach = this.hand.danach && amHohenVorbei(this.hand.danach);
    }
    this.handOrt = hand;
    const frisch = this.frisch;
    this.frisch = false;
    return { ...b, neu, um: this.serverzeit(jetzt) - DT, eigen, hand, danach, fort, frisch };
  }

  private imFilm(e: Eingabe): Eingabe {
    if (!this.filmt) { this.losgelassen = false; return e; }
    if (e.x === 0 && e.z === 0 && !e.springen) { this.losgelassen = true; return e; }
    if (!this.losgelassen) return { ...e, x: 0, z: 0, springen: false };
    this.beiAufbruch?.();
    return e;
  }

  private ich() { const s = this.sicht; return s?.menschen.find((m) => m.id === s.ich.mensch) ?? null; }

  /** Der eigene Sprung, der eigene Unfall, der eigene Satz ins Versteck und der eigene Weg in ein Rohr klingen sofort, nicht erst nach der Antwort des Servers; dessen Meldung fällt dafür weg. */
  private meldeVorfall(v: Vorfall, s: Sicht): void {
    const m = s.ich.mensch, f = this.vorhersage.stand;
    if (!this.beiEreignis || m === null || !f) return;
    const ort = { x: f.x, y: f.y, z: f.z, mensch: m, um: s.zeit };
    if (v.art === 'sprung') this.beiEreignis({ art: 'sprung', ...ort });
    if (v.art === 'landung') this.beiEreignis({ art: 'landung', hoehe: v.hoehe, ...aufprallVon(v), ...ort });
    if (v.art === 'klebt') this.beiEreignis({ art: 'klebt', wucht: v.wucht, pappe: v.halt.pappe === true, ...ort });
    if (v.art === 'pelltAb') this.beiEreignis({ art: 'pelltAb', pappe: v.halt.pappe === true, ...ort });
    if (v.art === 'rumms') this.beiEreignis({ art: 'rumms', wucht: v.wucht, ...ort });
    if (v.art === 'platsch') this.beiEreignis({ art: 'platsch', laut: v.laut, hinein: v.hinein, ...ort });
    if (v.art === 'wasserhaut') this.beiEreignis({ art: 'wasserhaut', hinein: v.hinein, ...ort });
    if (v.art === 'fisch') this.beiEreignis({ art: 'fisch', was: 'ab', fisch: v.fisch, ...ort });
    if (v.art === 'blatt') this.beiEreignis({ ...v, ...ort });
    if (v.art === 'netz') this.beiEreignis({ ...v, ...ort });
    if (v.art === 'ritt') this.beiEreignis({ art: 'ritt', was: v.was, wucht: v.wucht, ...ort });
    if (v.art === 'schlupf') this.beiEreignis({ art: 'schlupf', ding: v.ding, raus: v.raus, ...ort, ...v.aussen });
    if (v.art === 'gang') { this.hineingelaufen = v.nr; this.beiEreignis({ art: 'durchgang', durchgang: v.nr, rueck: v.rueck, gelaufen: true, ...ort }); }
  }
  /** In diesen Durchgang lief die Vorhersage zuletzt hinein. Ging er beim Server erst einen Takt später auf, wusste sie nichts davon, und dann zeigt erst dessen Nachricht, was geschah. */
  private hineingelaufen: number | null = null;
  private schonGemeldet(e: EreignisSicht): boolean {
    return (e.art === 'sprung' || (e.art === 'ritt' && RITTWAS.has(e.was)) || e.art === 'landung' || e.art === 'schlupf' || e.art === 'rumms' || e.art === 'platsch' || e.art === 'wasserhaut' || (e.art === 'fisch' && e.was === 'ab') || e.art === 'blatt' || e.art === 'netz' || e.art === 'klebt' || e.art === 'pelltAb' || (e.art === 'durchgang' && e.gelaufen === true && e.durchgang === this.hineingelaufen)) && e.mensch === this.sicht?.ich.mensch && this.vorhersage.stand !== null;
  }
}

/** So hoch steht, wen die Hand trägt, meint oder als Nächsten um sich sieht; sonst sucht sie am Boden. Wie im Kern, nur mit denen, die zu sehen sind. */
function suchhoehe({ alien: a, menschen }: Sicht, hand: Punkt): number {
  if (a.traegt) return Math.max(0, a.hand.y - ALIEN.luft);
  const meint = a.anlauf && menschen.find((m) => m.id === a.anlauf!.mensch);
  if (meint) return Math.max(0, meint.y);
  let hoch = 0, weite: number = a.haelt || a.flitzer || a.waffe ? 0 : ALIEN.umschau;
  for (const m of menschen) {
    const d = Math.hypot(m.x - hand.x, m.z - hand.z);
    if (d > weite || m.blinkt || imKarton(m) || !freieSicht(hand, m)) continue;
    weite = d;
    hoch = Math.max(0, m.y);
  }
  return hoch;
}

/** Ort einer Figur zwischen zwei Sichten; liegt zu viel dazwischen, ist sie umgesetzt worden und gleitet nicht. */
export function ortVon(von: Sicht, bis: Sicht, t: number, id: number | null): (Punkt3 & { winkel: number }) | null {
  const b = bis.menschen.find((m) => m.id === id);
  if (!b) return null;
  const a = von === bis ? b : von.menschen.find((m) => m.id === id);
  const ay = a ? hoeheWie(a.y, b.y) : 0, von3 = a && { x: a.x, y: ay, z: a.z };
  if (!a || !von3 || Math.hypot(b.x - a.x, b.y - hoeheHier(von3, b), b.z - a.z) > 1.5) return { x: b.x, y: b.y, z: b.z, winkel: b.winkel };
  return { ...gleite(von3, b, t), winkel: mischeWinkel(a.winkel, b.winkel, t) };
}
