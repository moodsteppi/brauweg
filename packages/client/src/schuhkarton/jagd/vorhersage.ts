/**
 * Die eigene Figur läuft sofort, nicht erst nach der Antwort des Servers. Gerechnet wird mit denselben Regeln wie dort
 * (`menschSchritt`); trifft ein Stand ein, beginnt die Rechnung bei ihm neu und wiederholt die noch offenen Eingaben.
 *
 * Drei Dinge gehören hier zusammen, sonst ruckelt es:
 *  - Auch wer nichts drückt, bewegt sich: im Fallen, in einem Durchgang. Jeder Takt wird gerechnet, geschickt wird
 *    nur, was der Server nicht von selbst annimmt (ohne Nachricht rechnet er mit „steht“). Ungesandte Takte gelten als
 *    verbraucht, wenn beim Server die Zeit vergangen ist.
 *  - Fehlt dem Server eine Nachricht, wiederholt er die letzte Richtung und lässt dafür Nachzügler aus. Wie viele, folgt aus
 *    Takten und Bestätigungen; ohne das läge die Figur nach jedem verspäteten Paket bis zu drei Schritte zu weit vorn.
 *  - Eine Abweichung verschwindet weich. Was davon übrig bleibt, misst `messung`.
 */
import { amHohenVorbei, DINGE, DINGMASS, festmacher } from '@brauweg/schuhkarton-kern/jagd/arena';
import { imTakt, lauffigurVon, menschSchritt, rappleAuf, wirdGefuehrt, type Vorfall } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { aufsGelaende } from '@brauweg/schuhkarton-kern/jagd/grund';
import { auslauf, handTakt, vorlauf, type Handlauf } from '@brauweg/schuhkarton-kern/jagd/handlauf';
import type { Aktion, AlienSicht, Badlage, Eingabe, Flaeche, Lauffigur, Punkt, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { badlage, nahWanne, RUHIGES_BAD } from '@brauweg/schuhkarton-kern/jagd/wanne';
import { ALIEN, DT, FLITZER, SCHLAG, STOERT, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { blattzug } from './blattbild';
import { netzzug } from './netzbild';
import { seilzug } from './flieger/bedienung';
import { hoeheHier, hoeheWie } from './ebene';
import { kurz } from './kamera';

/** Nach einem Ruckler wird so viel nachgeholt; mehr wäre ein Satz durchs halbe Zimmer. */
const HOECHSTENS_NACHHOLEN = 0.25;
/** Weiter daneben ist es kein Fehler, sondern ein anderer Ort: gegriffen oder in den Schuhkarton gesetzt. */
const SPRUNG = 3;
/** So schnell verschwindet eine Abweichung, je Sekunde. */
const GLAETTEN = 9;
/** Drei Sekunden ohne Bestätigung: Die Leitung ist weg, und Nachspielen hülfe niemandem. */
const HOECHSTENS_OFFEN = 60;
/** So oft geht „steht“ hinaus, bevor geschwiegen wird. */
const STEHT_SENDEN = 3;
/** So viele Takte überbrückt der Server höchstens mit der letzten Richtung (`Eingabepuffer`). */
const HOECHSTSCHULD = 3;
/**
 * Bleibt beim Server eine Eingabe aus, geht das Gerät so viel schneller, bis es einen Takt weiter voraus ist. Dann liegt dort
 * immer eine auf Vorrat, und das Zittern der Leitung trifft niemanden mehr. Sieben Prozent sieht man nicht.
 */
const EILE = 0.07;
/** So viele Takte Vorrat höchstens; jeder zeigt die eigene Figur den anderen 50 ms später. */
const VORRAT = 2;

const NEUTRAL: Eingabe = { x: 0, z: 0, springen: false };

export interface Eigenbild extends Punkt3 {
  winkel: number;
  tempo: number;
  figur: Lauffigur;
  /** Der Server führt sie gerade: in der Hand, oder er setzt sie in den Schuhkarton. */
  gefuehrt: boolean;
}
/** Alles in Metern. `letzter`: So weit lag die Figur nach der letzten Bestätigung neben dem gezeigten Ort. */
export interface Versatzmessung { letzter: number; groesster: number; anzahl: number; ueber5cm: number }

/** Wie es mit dem Ziehen an der Hecke, auf der Leiter oder beim Schwimmen steht. `seit` zählt auch zwischen zwei Takten weiter, `sitzt`: Ein Druck jetzt träfe den Takt. */
export interface Zug { seit: number; folge: number; sitzt: boolean;
  /** So oft ging es schon daneben, und ob zuletzt zu spät statt zu früh. */
  patzer: number; spaet: boolean;
  /** Nur in der Hand: Dort läuft der Takt weiter, gleich was man tut. So ging der Druck aus, der in diesem Takt schon kam; bis zum nächsten zählt keiner mehr. */
  schon?: 'gut' | 'daneben' | null;
  /** So lang ist dieser Takt, wo jeder anders lang ist, also dort und am Seil: Dann zeigt der Ring Teile davon. */
  lang?: number }

interface Offen { folge: number; eingabe: Eingabe; gesendet: boolean }

export class Vorhersage {
  /** Woran man stößt: Möbel, die Wände, die noch heil sind, und alles, was gerade steht. */
  private readonly fest = festmacher();
  private sicht: Sicht | null = null;
  private offen: Offen[] = [];
  /** Die Drücke zum Aufstehen, von denen der Server noch nichts weiß: wann sie waren. */
  private drucke: number[] = [];
  private folge = 0;
  private ack = 0;
  /** Takte, die der Server schon vorgelaufen ist und bei den nächsten Eingaben auslässt. */
  private schuld = 0;
  private letzteGelesen: Eingabe = NEUTRAL;
  /** Sekunden, die das Gerät noch vorgehen soll, und Takte, die es seit dem letzten Stehen schon vorgegangen ist. */
  private eile = 0;
  private vorrat = 0;
  private vorher: Lauffigur | null = null;
  private jetzt: Lauffigur | null = null;
  private rest = 0;
  private fehler = { x: 0, y: 0, z: 0, winkel: 0 };
  private gezeigt: (Punkt3 & { winkel: number }) | null = null;
  private zuletztGesendet: Eingabe = NEUTRAL;
  /** Ab 0: Schon die ersten Takte gehen hinaus. Erst ihre Bestätigung zeigt, wie viele Takte das Gerät voraus sein muss. */
  private stehtGesendet = 0;
  readonly messung: Versatzmessung = { letzter: 0, groesster: 0, anzahl: 0, ueber5cm: 0 };

  /** Die eigene Figur im neuesten gerechneten Takt. */
  get stand(): Lauffigur | null { return this.jetzt; }
  /** null, solange sie nirgends hängt, weder an einer Kante noch am Seil in der Garage, in keinem Blatt der Liane steht und nicht im Lasernetz. */
  get zug(): Zug | null {
    const g = this.jetzt?.klettert ?? this.jetzt?.schwimmt ?? this.jetzt?.gang?.zug, w = this.jetzt?.luftweg;
    if (w?.art === 'seil') return seilzug(w, this.rest);
    if (this.jetzt?.blatt) return blattzug(this.jetzt, this.rest);
    if (this.jetzt?.netz) return netzzug(this.jetzt, this.rest);
    return g ? { seit: g.seit + this.rest, folge: g.folge, sitzt: imTakt(g.seit + DT), patzer: g.patzer, spaet: g.spaet } : null;
  }

  /** Ein Druck, mit dem ein Geschleuderter schneller hochkommt. Er gilt hier sofort. `false`: Er zählt nicht, dann braucht ihn auch der Server nicht. */
  rapple(um: number): boolean {
    if (!this.jetzt?.aufrappeln) return false;
    const f = lauffigurVon(this.jetzt);
    if (!rappleAuf(f, um)) return false;
    this.jetzt = f;
    this.drucke.push(um);
    return true;
  }

  /** Neue Leitung oder neue Runde. Die Nummern zählen weiter: Eine schon benutzte verwürfe der Server als veraltet. */
  neu(): void {
    this.sicht = this.vorher = this.jetzt = this.gezeigt = null;
    this.offen = [];
    this.drucke = [];
    this.ack = this.rest = this.schuld = this.eile = this.vorrat = 0;
    this.letzteGelesen = NEUTRAL;
    this.fehler = { x: 0, y: 0, z: 0, winkel: 0 };
    this.zuletztGesendet = NEUTRAL;
    this.stehtGesendet = 0;
  }

  abgleich(s: Sicht): void {
    const alt = this.sicht, { figur, ack } = s.ich;
    if (alt && s.takt <= alt.takt) return;
    if (!figur || s.ich.mensch === null) { this.neu(); this.sicht = s; return; }
    // Der Server zählt wieder von vorn (Bot übernahm, neue Leitung): Was noch offen ist, liest er nie.
    if (ack < this.ack) { this.offen = []; this.schuld = 0; this.letzteGelesen = NEUTRAL; }
    this.raeume(ack, alt ? s.takt - alt.takt : 0);
    this.ack = ack;
    this.sicht = s;

    const war = this.jetzt ? this.ort() : null;
    let stand = figur;
    // Was der Server schon gezählt hat, steckt in seinem Stand. Weiß er nichts vom Aufstehen, ist es vorbei.
    const kennt = figur.aufrappeln?.um ?? Infinity;
    this.drucke = this.drucke.filter((um) => um > kennt);
    if (this.drucke.length > 0) { stand = lauffigurVon(figur); for (const um of this.drucke) rappleAuf(stand, um); }
    // Bei kurzer Leitung ist oft nichts offen; dann liegt der Takt davor beim Server, sonst spränge das Bild einen Takt vor.
    this.vorher = alt?.ich.figur && s.takt === alt.takt + 1 ? alt.ich.figur : stand;
    let aus = this.schuld, letzte = this.letzteGelesen, sprung = false, zug = false;
    for (const [i, o] of this.offen.entries()) {
      let e = o.eingabe;
      if (o.gesendet && aus > 0) {
        // Ein Sprung oder ein Zug in einer ausgelassenen Nachricht wandert beim Server in die nächste.
        aus--;
        sprung ||= e.springen && !letzte.springen;
        zug ||= e.zieht === true;
        letzte = e;
        continue;
      }
      if (o.gesendet) { e = letzte = { ...e, springen: e.springen || sprung }; sprung = false; }
      if (zug) { e = { ...e, zieht: true }; zug = false; }
      this.vorher = stand;
      stand = menschSchritt(stand, e, DT, this.fest(s), s.dinge, this.bad(s, stand, i + 1), s).figur;
    }
    this.jetzt = stand;
    if (war) this.gleicheAus(war);
  }

  /**
   * Je Bild einmal. `eingabe` wird genau einmal je Takt gefragt und darf dabei einen gemerkten Tipp auf „Springen“
   * verbrauchen. `gefuehrt` ist der Ort aus dem Verlauf: Hält das Alien die Figur, zählt er statt der Vorhersage, sonst
   * hinge sie neben der Hand.
   */
  bild(
    dt: number, eingabe: () => Eingabe, gefuehrt: (Punkt3 & { winkel: number }) | null, senden: (a: Aktion) => void,
    vorfall?: (v: Vorfall, f: Lauffigur) => void,
  ): Eigenbild | null {
    if (!this.jetzt || !this.sicht?.ich.figur) return null;
    // Nach dem Ende rechnet der Server nicht weiter; liefe sie hier weiter, zöge die nächste Bestätigung sie zurück.
    if (this.sicht.uhr.phase !== 'ende') {
      const vor = Math.min(this.eile, dt * EILE);
      this.eile -= vor;
      this.rest += Math.min(dt, HOECHSTENS_NACHHOLEN) + vor;
    }
    while (this.rest >= DT) {
      this.rest -= DT;
      this.takt(eingabe(), senden, vorfall);
    }
    const f = Math.exp(-dt * GLAETTEN);
    for (const k of ['x', 'y', 'z', 'winkel'] as const) this.fehler[k] *= f;

    const inHand = wirdGefuehrt(this.sicht.ich.figur) && gefuehrt !== null, o = this.ort();
    if (inHand !== this.warInHand && this.gezeigt) {
      this.fehler = this.versatz(this.gezeigt, inHand ? gefuehrt : o);
    }
    this.warInHand = inHand;
    const von = inHand ? gefuehrt : o, e = this.fehler;
    const hier = { x: von.x + e.x, z: von.z + e.z };
    this.gezeigt = { ...hier, y: hoeheHier(von, hier) + e.y, winkel: von.winkel + e.winkel };
    return { ...this.gezeigt, tempo: this.jetzt.tempo, figur: this.jetzt, gefuehrt: inHand };
  }
  private warInHand = false;

  // -------------------------------------------------------------- Takte

  private takt(roh: Eingabe, senden: (a: Aktion) => void, vorfall?: (v: Vorfall, f: Lauffigur) => void): void {
    const mitZug = roh.zieht ? { zieht: true } : {}, e: Eingabe = { x: roh.x + 0, z: roh.z + 0, springen: roh.springen, ...mitZug }, z = this.zuletztGesendet;
    const steht = e.x === 0 && e.z === 0, gleich = e.x === z.x && e.z === z.z && e.springen === z.springen && !e.zieht;
    this.stehtGesendet = steht && gleich ? this.stehtGesendet + 1 : 0;
    // „Steht“ geht ein paarmal hinaus, dann nimmt es der Server von selbst an. Schweigen leert dort auch den Stau, der sich
    // nach einer hängenden Leitung bildet; sonst käme jede weitere Eingabe für den Rest der Runde zu spät an.
    const gesendet = this.stehtGesendet < STEHT_SENDEN;
    if (!gesendet) this.eile = this.vorrat = 0;
    if (gesendet) {
      this.folge++;
      this.zuletztGesendet = e;
      senden({ art: 'laufen', x: e.x, z: e.z, springen: e.springen, ...mitZug, folge: this.folge });
    }
    this.offen.push({ folge: this.folge, eingabe: e, gesendet });
    if (this.offen.length > HOECHSTENS_OFFEN) this.offen.shift();
    this.vorher = this.jetzt;
    const { figur, vorfaelle } = menschSchritt(this.jetzt!, e, DT, this.fest(this.sicht!), this.sicht!.dinge, this.bad(this.sicht!, this.jetzt!, this.offen.length), this.sicht);
    this.jetzt = figur;
    if (vorfall) for (const v of vorfaelle) vorfall(v, figur);
  }

  /** Boote und Wasserstand, so viele Takte nach dieser Sicht. Woanders im Haus kostet das nichts. */
  private bad(s: Sicht, f: Lauffigur, takte: number): Badlage {
    return nahWanne(f) ? badlage(s.wanne, s.zeit + takte * DT, s.menschen.map((m) => (m.id === s.ich.mensch ? f : m))) : RUHIGES_BAD;
  }

  private raeume(ack: number, takte: number): void {
    let bis = 0;
    this.offen.forEach((o, i) => { if (o.gesendet && o.folge <= ack) { bis = i + 1; this.letzteGelesen = o.eingabe; } });
    const l = this.letzteGelesen, mehr = takte - Math.max(0, ack - this.ack);
    if (mehr < 0 || l.x !== 0 || l.z !== 0) this.schuld = Math.min(HOECHSTSCHULD, Math.max(0, this.schuld + mehr));
    if (mehr > 0 && this.schuld > 0 && this.vorrat < VORRAT && this.eile < DT / 2) { this.eile += DT; this.vorrat++; }
    while (bis < takte && bis < this.offen.length && !this.offen[bis]!.gesendet) bis++;
    this.offen.splice(0, bis);
  }

  // -------------------------------------------------------------- Zeigen

  private ort(): Punkt3 & { winkel: number } {
    const a = this.vorher!, b = this.jetzt!, ay = hoeheWie(a.y, b.y), t = this.rest / DT, m = (von: number, nach: number): number => von + (nach - von) * t, hier = { x: m(a.x, b.x), z: m(a.z, b.z) }, hin = hoeheHier(b, hier);
    return {
      // Auf die Ebene der Rohre gleitet niemand, dorthin wechselt man.
      ...hier, y: Math.abs(b.y - ay) > SPRUNG ? hin : m(hoeheHier({ ...a, y: ay }, hier), hin), winkel: a.winkel + kurz(b.winkel - a.winkel) * t,
    };
  }

  private versatz(von: Punkt3 & { winkel: number }, nach: Punkt3 & { winkel: number }): Punkt3 & { winkel: number } {
    const x = von.x - nach.x, y = hoeheHier({ ...von, y: hoeheWie(von.y, nach.y) }, nach) - nach.y, z = von.z - nach.z;
    return Math.hypot(x, y, z) > SPRUNG ? { x: 0, y: 0, z: 0, winkel: 0 } : { x, y, z, winkel: kurz(von.winkel - nach.winkel) };
  }

  private gleicheAus(war: Punkt3 & { winkel: number }): void {
    if (this.warInHand) return;
    const neu = this.ort(), v = this.versatz(war, neu), e = this.fehler, m = this.messung;
    const weit = Math.hypot(war.x - neu.x, hoeheHier({ ...war, y: hoeheWie(war.y, neu.y) }, neu) - neu.y, war.z - neu.z);
    m.letzter = weit;
    m.anzahl++;
    m.groesster = Math.max(m.groesster, weit);
    if (weit > 0.05) m.ueber5cm++;
    this.fehler = weit > SPRUNG ? { x: 0, y: 0, z: 0, winkel: 0 } : { x: e.x + v.x, y: e.y + v.y, z: e.z + v.z, winkel: kurz(e.winkel + v.winkel) };
  }
}

// ---------------------------------------------------------------- Hand des Alien

/** Steht die Hand so lange still und der Server zeigt sie woanders, hat er recht. */
const NACHGEBEN = 0.5;
/** Ab so vielen Metern gilt das, je nachdem, ob noch ein Finger darauf besteht. */
const UNEINS = { gefuehrt: 0.3, frei: 0.05 } as const;
/** Länger (s) braucht eine Antwort höchstens; mehr war kein Weg, sondern ein Aussetzer. */
const WEG = 0.4;
/** Bei vollem Ausschlag liegt das Ziel so viel (m) weiter voraus als nötig: Kommt eine Nachricht zu spät, bremste die Hand im Kern sonst jedes Mal ab. */
const RESERVE = 0.5;
/** Ab diesem Ausschlag ist der Stick ganz gedrückt. */
const VOLL = 0.98;
/** So weit voraus liegt das Ziel, wenn der Stick sie schiebt: gerade so weit, dass sie so schnell läuft, wie er ausschlägt. Näher daran bremste sie schon wieder. */
const leine = (ausschlag: number): number => vorlauf(ALIEN.handTempo * ausschlag) + (ausschlag > VOLL ? RESERVE : 0);
/** Weiter (m) läuft ihr das Ziel nicht davon, solange sie festliegt: Danach ist sie in einem kurzen Zug dort. */
const LEINE = 2.5;
/** Ist der Stick ganz gedrückt und der Weg frei, liegt das Ziel so weit voraus, dass sie schon steigt, bevor sie vor einem Möbel steht (`ALIEN.voraus`). Sonst wartete sie an jeder Kante. */
const WEIT = ALIEN.handTempo * (ALIEN.voraus + 2 * DT);
/** So lange (s) gilt nach einer Handlung noch die Stelle, die der Spieler währenddessen gewählt hat, auch wenn der Stick jetzt woandershin zeigt. */
const NACHLAUF = 0.3;

/** Was die Hand laut Server gerade tut. */
export type Handstand = Pick<AlienSicht, 'anlauf' | 'schlag' | 'traegt' | 'haelt' | 'flitzer' | 'waffe' | 'pannen'>;
/** Worüber sie dabei hinwegmuss: Möbel und Wände, und so hoch steht, wen sie sucht. */
export interface Handumfeld { fest: readonly Flaeche[]; sucht: number }
const LEER: Handumfeld = { fest: [], sucht: 0 };

/**
 * Die eigene Hand folgt dem Finger oder dem Stick sofort, mit derselben Rechnung wie im Kern (`handTakt`) und Takt für Takt mit genau dem Ziel, das hinausgeht.
 * Eine Nachricht später tut die Hand dort also dasselbe, und wo sie zuschlägt, ist sie hier gerade.
 *
 * Holt sie aus oder packt sie zu, liegt sie fest (`fest`), beim Kern und hier. Der Spieler lenkt trotzdem weiter: `wohin` läuft mit, und danach geht sie dorthin.
 * Los darf sie hier um den Weg der Nachrichten früher, als es zu sehen ist: Der Kern hört erst später davon. Sonst liefe er ihr nach jedem Schlag ein Stück voraus,
 * und der nächste träfe nicht dort, wo sie gezeichnet ist.
 */
export class Handfuehrung {
  private ziel: Punkt | null = null;
  private gefuehrt = false;
  private schiebt = false;
  /** Zwischen diesen beiden Takten ist sie gerade zu sehen, an der Stelle `ort`. Der spätere steht fest, sobald sein Ziel hinausgegangen ist; was der Spieler danach tut, gilt ab dem nächsten. */
  private lauf: Handlauf | null = null;
  private dann: Handlauf | null = null;
  private ort: Punkt | null = null;
  private gesendet: Punkt | null = null;
  /**
   * Getippt, aber der Server hat noch nicht geantwortet. So lange geht sie dorthin, auch wenn Finger oder Maus schon weiter sind; dort tut
   * sie es ja auch. `art`: Eilig ist nur ein Griff.
   */
  private auftrag: (Punkt & { art: 'greifen' | 'abstellen' | 'schlagen'; rest: number }) | null = null;
  /** Hier holt sie laut Server gerade aus oder packt zu, und so lange noch. */
  private gebunden: (Punkt & { rest: number }) | null = null;
  /** Von wann der letzte Schlag oder Griff ist, den der Server gemeldet hat. */
  private gesehen: number | null = null;
  /** Seit dem Schlagknopf, bis er antwortet; so lange (s) brauchen Hin- und Rückweg. */
  private seitDruck: number | null = null;
  private weg = 0;
  private nachlauf = 0;
  /** So weit (m) hat der Stick sie schon gegen etwas gedrückt, worin sie nicht stehen kann. */
  private gegen = 0;
  private rest = 0;
  private still = 0;
  /** 0: der Finger hat recht, 1: der Server. */
  private nach = 0;

  neu(): void {
    this.ziel = this.lauf = this.dann = this.ort = this.gesendet = this.auftrag = this.gebunden = this.gesehen = this.seitDruck = null;
    this.gefuehrt = this.schiebt = false;
    this.gelaufen = { x: 0, z: -1 };
    this.rest = this.still = this.nach = this.nachlauf = this.gegen = 0;
  }

  get wohin(): Punkt | null { return this.ziel; }
  private gelaufen: Punkt = { x: 0, z: -1 };
  /** Dorthin flöge, wen sie jetzt wirft (Länge 1), wie im Kern: wohin sie will, und steht sie, wohin sie zuletzt lief. */
  get wurfrichtung(): Punkt {
    const x = this.ziel && this.ort ? this.ziel.x - this.ort.x : 0, z = this.ziel && this.ort ? this.ziel.z - this.ort.z : 0, l = Math.hypot(x, z);
    return l > 0.3 ? { x: x / l, z: z / l } : this.gelaufen;
  }
  /** Solange sie etwas tut, was sie an eine Stelle bindet: diese Stelle. */
  get fest(): Punkt | null { return this.gebunden ?? this.auftrag; }
  /** Solange das so ist oder noch so aussieht: wohin sie danach geht. */
  get danach(): Punkt | null { return this.fest || this.nachlauf > 0 ? this.ziel : null; }

  fuehre(p: Punkt): void { this.ziel = p; this.gefuehrt = true; }
  loslassen(): void { this.gefuehrt = false; }
  /** Je Bild einmal: Der Stick schiebt sie in diese Richtung, so schnell, wie er ausschlägt. Liegt sie fest, schiebt er so lange nur ihr Ziel. */
  schiebe(r: Punkt, dt: number): void {
    const l = Math.hypot(r.x, r.z), h = this.dann;
    if (l < 1e-3) {
      // Sie gleitet aus, statt über die Stelle hinauszuschießen und zurückzukommen.
      if (this.schiebt && h) { if (!this.fest) this.ziel = auslauf(h); this.gefuehrt = false; }
      this.schiebt = false;
      this.gegen = 0;
      return;
    }
    if (!h) return;
    const von = this.schiebt && this.ziel ? this.ziel : this.fest ?? h.ort, weg = ALIEN.handTempo * Math.min(dt, HOECHSTENS_NACHHOLEN);
    this.schiebt = this.gefuehrt = true;
    if (this.fest || this.nachlauf > 0) {
      // Liegt sie plötzlich weiter weg fest als gedacht, wird die Leine nach und nach kürzer.
      const a = this.fest ?? h.ort, x = von.x + r.x * weg - a.x, z = von.z + r.z * weg - a.z, f = Math.min(1, Math.max(LEINE, Math.hypot(von.x - a.x, von.z - a.z) - 2 * weg) / (Math.hypot(x, z) || 1));
      this.ziel = aufGrund({ x: a.x + x * f, z: a.z + z * f });
      return;
    }
    // Steht dort ein Schrank, kommt sie nur bis davor. Drückt der Stick weiter, bis das Ziel über dessen Mitte hinaus ist, geht sie auf die andere Seite.
    const vor = leine(l), bei = (d: number): Punkt => aufGrund({ x: h.ort.x + (r.x / l) * d, z: h.ort.z + (r.z / l) * d });
    const kommt = (p: Punkt): boolean => { const an = amHohenVorbei(p); return ((an.x - h.ort.x) * r.x + (an.z - h.ort.z) * r.z) / l >= vor / 2; };
    if (kommt(bei(vor))) {
      this.gegen = 0;
      if (l > VOLL) for (let d = WEIT; d > vor; d -= 0.5) { const p = bei(d); if (stehtFrei(p)) { this.ziel = p; return; } }
    } else if (!kommt(bei(vor + this.gegen))) this.gegen += l * weg;
    this.ziel = bei(vor + this.gegen);
  }
  /** Schießt sofort hin; liefert die Stelle, wie sie hinausgeht. */
  greife(p: Punkt, voll: boolean): Punkt {
    const ort = gerundet(p);
    // Liegt sie fest, lehnt der Kern den Griff ab: Dann geht die Stelle als gewöhnliches Ziel noch einmal hinaus.
    this.gesendet = this.fest ? null : ort;
    this.ziel = ort;
    this.auftrag = { ...ort, art: voll ? 'abstellen' : 'greifen', rest: voll ? ALIEN.ablageFrist : ALIEN.griffFrist };
    return { ...ort };
  }
  /** Bleibt für den Faustschlag, wo sie ist. */
  halte(): void {
    if (!this.ort) return;
    this.auftrag = { ...this.ort, art: 'schlagen', rest: SCHLAG.anlauf };
    this.seitDruck = 0;
    // Der Stick hielt das Ziel weit voraus, um sie zu ziehen. Jetzt führt er es von ihr weg, dorthin, wohin sie danach soll.
    if (this.schiebt) this.ziel = { ...this.ort };
  }

  /** `server`: wo sie laut Verlauf ist. */
  bild(dt: number, server: Punkt & { y?: number }, stand: Handstand, senden: (a: Aktion) => void, umfeld: Handumfeld = LEER): Punkt {
    this.lauf ??= { ort: { x: server.x, y: server.y ?? ALIEN.schweben, z: server.z }, v: { x: 0, z: 0 }, hoch: 0 };
    this.dann ??= this.lauf;
    this.binde(dt, stand);

    this.rest += Math.min(dt, HOECHSTENS_NACHHOLEN);
    while (this.rest >= DT) {
      this.rest -= DT;
      if (this.ziel) {
        const n = gerundet(this.ziel), g = this.gesendet;
        if (!g || g.x !== n.x || g.z !== n.z) { this.gesendet = n; senden({ art: 'hand', ...n }); }
      }
      this.lauf = this.dann;
      this.dann = this.takt(this.lauf, stand, umfeld);
      const x = this.dann.ort.x - this.lauf.ort.x, z = this.dann.ort.z - this.lauf.ort.z, l = Math.hypot(x, z);
      if (l > WURF.gelaufen * DT) this.gelaufen = { x: x / l, z: z / l };
    }
    // Der angefangene Takt wird schon gezeigt: So hinkt sie keinen Augenblick hinterher. Ihr Tempo geht dabei von einem in das andere über.
    const { lauf, dann } = this, t = this.rest / DT, wo = (k: 'x' | 'z'): number => bogen(lauf.ort[k], lauf.v[k], dann.ort[k], dann.v[k], t), o = (this.ort = { x: wo('x'), z: wo('z') });
    const wohin = this.fest ?? this.ziel;
    if (!wohin) {
      // Noch hat niemand sie geführt: Sie gleitet dem Server nach.
      const f = 1 - Math.exp(-dt * GLAETTEN), nach = (h: Handlauf): Handlauf => ({ ...h, ort: { x: h.ort.x + (server.x - h.ort.x) * f, y: server.y ?? h.ort.y, z: h.ort.z + (server.z - h.ort.z) * f } });
      this.lauf = nach(lauf);
      this.dann = nach(dann);
      return o;
    }
    const ziel = amHohenVorbei(wohin);
    this.still = !this.gebunden && Math.hypot(ziel.x - o.x, ziel.z - o.z) < 0.02 ? this.still + dt : 0;
    const uneins = this.still > NACHGEBEN && Math.hypot(server.x - o.x, server.z - o.z) > (this.gefuehrt ? UNEINS.gefuehrt : UNEINS.frei);
    this.nach += ((uneins ? 1 : 0) - this.nach) * (1 - Math.exp(-dt * 6));
    return { x: o.x + (server.x - o.x) * this.nach, z: o.z + (server.z - o.z) * this.nach };
  }

  /** Was der Server von ihr weiß und wie lange das hier noch gilt. */
  private binde(dt: number, stand: Handstand): void {
    const liegt = stand.schlag ?? stand.anlauf, war = this.gebunden, a = this.auftrag;
    if (this.seitDruck !== null && (this.seitDruck += dt) > 1) this.seitDruck = null;
    if (liegt && liegt.seit !== this.gesehen) {
      this.gesehen = liegt.seit;
      const druck = stand.schlag ? this.seitDruck : null;
      if (druck !== null) { this.weg = Math.min(WEG, druck); this.seitDruck = null; }
      this.gebunden = { x: liegt.x, z: liegt.z, rest: liegt.dauer - (druck ?? this.weg) };
      this.auftrag = null;
    } else if (a && ((a.rest -= dt) <= 0 || (a.art === 'abstellen' && !stand.traegt && !stand.haelt && !stand.flitzer && !stand.waffe))) this.auftrag = null;
    if (!liegt || (this.gebunden && (this.gebunden.rest -= dt) <= 0)) this.gebunden = null;
    // Solange man sie noch zuschlagen sieht, führt der Spieler weiter den Kreis für danach.
    this.nachlauf = (war || a?.art === 'schlagen') && !this.fest ? NACHLAUF : Math.max(liegt && !this.fest ? dt : 0, this.nachlauf - dt);
  }

  /** Ein Takt wie im Kern. Liegt sie fest, bremst sie so hart wie vor einem Griff: Der Kern schwingt dort unter der Faust aus, zu sehen wäre es hier. */
  private takt(h: Handlauf, stand: Handstand, { fest, sucht }: Handumfeld): Handlauf {
    const ziel = this.fest ?? (this.ziel && gerundet(this.ziel));
    if (!ziel) return { ...h, v: { x: 0, z: 0 } };
    return handTakt(h, {
      ziel, eilt: this.gebunden !== null || (this.auftrag !== null && this.auftrag.art !== 'abstellen'), langsam: stand.pannen.some((p) => STOERT[p.spiel] === 'langsam'),
      last: stand.haelt ? DINGMASS[DINGE[stand.haelt.nr]!.art].h : stand.flitzer ? FLITZER.hoehe : null, bewaffnet: stand.waffe !== null, sucht, meint: stand.anlauf?.mensch != null,
    }, fest, DT);
  }
}
/** Von `a` nach `b` in einem Takt, mit diesem Tempo am Anfang und am Ende. */
function bogen(a: number, va: number, b: number, vb: number, t: number): number {
  const d = b - a, p = va * DT - d, q = d - vb * DT;
  return a + d * t + t * (1 - t) * (p * (1 - t) + q * t);
}
const rund = (w: number): number => Math.round(w * 100) / 100 + 0;
const gerundet = (p: Punkt): Punkt => ({ x: rund(p.x), z: rund(p.z) });
/** Am Rand und in einem Schrank stünde das Ziel daneben, und sie liefe schräg. */
const stehtFrei = (p: Punkt): boolean => { const an = amHohenVorbei(p); return an.x === p.x && an.z === p.z; };
const aufGrund = (p: Punkt): Punkt => aufsGelaende(p);
