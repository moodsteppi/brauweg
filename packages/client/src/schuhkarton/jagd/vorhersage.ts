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
import { amHohenVorbei, bremst, festmacher, GRUND, klemme } from '@brauweg/schuhkarton-kern/jagd/arena';
import { imTakt, menschSchritt, wirdGefuehrt, type Vorfall } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import type { Aktion, AlienSicht, Eingabe, Lauffigur, Punkt, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DT, PANNE, STOERT } from '@brauweg/schuhkarton-kern/jagd/werte';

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

/** Wie es mit dem Ziehen an der Hecke oder auf der Leiter steht. `seit` zählt auch zwischen zwei Takten weiter, `sitzt`: Ein Druck jetzt träfe den Takt. */
export interface Zug { seit: number; folge: number; sitzt: boolean;
  /** So oft ging es schon daneben, und ob zuletzt zu spät statt zu früh. */
  patzer: number; spaet: boolean;
  /** Nur in der Hand: Dort läuft der Takt weiter, gleich was man tut. So ging der Druck aus, der in diesem Takt schon kam; bis zum nächsten zählt keiner mehr. */
  schon?: 'gut' | 'daneben' | null }

interface Offen { folge: number; eingabe: Eingabe; gesendet: boolean }

export class Vorhersage {
  /** Woran man stößt: Möbel, die Wände, die noch heil sind, und alles, was gerade steht. */
  private readonly fest = festmacher();
  private sicht: Sicht | null = null;
  private offen: Offen[] = [];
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
  /** null, solange sie nirgends hängt. */
  get zug(): Zug | null {
    const g = this.jetzt?.klettert ?? this.jetzt?.gang?.zug;
    return g ? { seit: g.seit + this.rest, folge: g.folge, sitzt: imTakt(g.seit + DT), patzer: g.patzer, spaet: g.spaet } : null;
  }

  /** Neue Leitung oder neue Runde. Die Nummern zählen weiter: Eine schon benutzte verwürfe der Server als veraltet. */
  neu(): void {
    this.sicht = this.vorher = this.jetzt = this.gezeigt = null;
    this.offen = [];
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
    // Bei kurzer Leitung ist oft nichts offen; dann liegt der Takt davor beim Server, sonst spränge das Bild einen Takt vor.
    this.vorher = alt?.ich.figur && s.takt === alt.takt + 1 ? alt.ich.figur : stand;
    let aus = this.schuld, letzte = this.letzteGelesen, sprung = false, zug = false;
    for (const o of this.offen) {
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
      stand = menschSchritt(stand, e, DT, this.fest(s), s.dinge).figur;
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
    this.gezeigt = { x: von.x + e.x, y: von.y + e.y, z: von.z + e.z, winkel: von.winkel + e.winkel };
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
    const { figur, vorfaelle } = menschSchritt(this.jetzt!, e, DT, this.fest(this.sicht!), this.sicht!.dinge);
    this.jetzt = figur;
    if (vorfall) for (const v of vorfaelle) vorfall(v, figur);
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
    const a = this.vorher!, b = this.jetzt!, t = this.rest / DT, m = (von: number, nach: number): number => von + (nach - von) * t;
    return {
      // Auf die Ebene der Rohre gleitet niemand, dorthin wechselt man.
      x: m(a.x, b.x), y: Math.abs(b.y - a.y) > SPRUNG ? b.y : m(a.y, b.y), z: m(a.z, b.z), winkel: a.winkel + kurz(b.winkel - a.winkel) * t,
    };
  }

  private versatz(von: Punkt3 & { winkel: number }, nach: Punkt3 & { winkel: number }): Punkt3 & { winkel: number } {
    const x = von.x - nach.x, y = von.y - nach.y, z = von.z - nach.z;
    return Math.hypot(x, y, z) > SPRUNG ? { x: 0, y: 0, z: 0, winkel: 0 } : { x, y, z, winkel: kurz(von.winkel - nach.winkel) };
  }

  private gleicheAus(war: Punkt3 & { winkel: number }): void {
    if (this.warInHand) return;
    const neu = this.ort(), v = this.versatz(war, neu), e = this.fehler, m = this.messung;
    const weit = Math.hypot(war.x - neu.x, war.y - neu.y, war.z - neu.z);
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
/** So lange wartet sie nach dem Schlagknopf auf die Antwort des Servers. */
const FAUSTFRIST = 0.5;
/** Weiter (m) läuft ihr das Ziel nicht voraus, wenn der Stick sie schiebt: Sonst glitte sie nach dem Loslassen noch weiter. */
const LEINE = 0.6;

/** Was die Hand laut Server gerade tut. */
export type Handstand = Pick<AlienSicht, 'anlauf' | 'schlag' | 'traegt' | 'haelt' | 'pannen'>;

/**
 * Die eigene Hand folgt dem Finger oder dem Stick sofort. Nur waagerecht: Die Höhe ergibt sich aus der Fläche darunter, und sobald sie
 * zupackt oder zuschlägt, zählt allein der Server.
 */
export class Handfuehrung {
  private ziel: Punkt | null = null;
  private gefuehrt = false;
  private schiebt = false;
  private ort: Punkt | null = null;
  private gesendet: Punkt | null = null;
  /**
   * Getippt, aber der Server hat noch nicht geantwortet. So lange geht sie dorthin, auch wenn Finger oder Maus schon weiter sind; dort tut
   * sie es ja auch. `art`: Eilig ist nur ein Griff.
   */
  private auftrag: (Punkt & { art: 'greifen' | 'abstellen' | 'schlagen'; rest: number }) | null = null;
  private rest = 0;
  private still = 0;
  /** 0: der Finger hat recht, 1: der Server. */
  private nach = 0;

  neu(): void { this.ziel = this.ort = this.gesendet = this.auftrag = null; this.gefuehrt = this.schiebt = false; this.rest = this.still = this.nach = 0; }

  get wohin(): Punkt | null { return this.ziel; }

  fuehre(p: Punkt): void { this.ziel = p; this.gefuehrt = true; }
  loslassen(): void { this.gefuehrt = false; }
  /**
   * Je Bild einmal: Der Stick schiebt sie in diese Richtung, so schnell, wie er ausschlägt. Das Ziel läuft ihr ein kleines Stück voraus und wartet,
   * bis sie nachkommt. So bleibt es auch in einem Schrank nicht hängen: Ist das Ziel über die Mitte hinaus, springt sie auf die andere Seite.
   */
  schiebe(r: Punkt, dt: number): void {
    if (Math.hypot(r.x, r.z) < 1e-3) {
      if (this.schiebt && this.ort) { this.ziel = { ...this.ort }; this.gefuehrt = false; }
      this.schiebt = false;
      return;
    }
    // Wer eben getippt hat, will erst dorthin.
    if (this.auftrag || !this.ort) return;
    const von = this.schiebt && this.ziel ? this.ziel : this.ort, weg = ALIEN.handTempo * Math.min(dt, HOECHSTENS_NACHHOLEN);
    this.schiebt = this.gefuehrt = true;
    const an = amHohenVorbei(von);
    this.ziel = Math.hypot(an.x - this.ort.x, an.z - this.ort.z) > LEINE ? { ...von } : { x: klemme(von.x + r.x * weg, GRUND.x0, GRUND.x1), z: klemme(von.z + r.z * weg, GRUND.z0, GRUND.z1) };
  }
  /** Schießt sofort hin; liefert die Stelle, wie sie hinausgeht. */
  greife(p: Punkt, voll: boolean): Punkt {
    const ort = gerundet(p);
    this.ziel = this.gesendet = ort;
    this.auftrag = { ...ort, art: voll ? 'abstellen' : 'greifen', rest: voll ? ALIEN.ablageFrist : ALIEN.griffFrist };
    return { ...ort };
  }
  /** Bleibt für den Faustschlag, wo sie ist. */
  halte(): void { if (this.ort) this.auftrag = { ...this.ort, art: 'schlagen', rest: FAUSTFRIST }; }

  /** `server`: wo sie laut Verlauf ist. */
  bild(dt: number, server: Punkt, stand: Handstand, senden: (a: Aktion) => void): Punkt {
    this.rest += Math.min(dt, HOECHSTENS_NACHHOLEN);
    if (this.rest >= DT && this.ziel) {
      this.rest %= DT;
      const n = gerundet(this.ziel), g = this.gesendet;
      if (!g || g.x !== n.x || g.z !== n.z) { this.gesendet = n; senden({ art: 'hand', ...n }); }
    }
    const o = (this.ort ??= { x: server.x, z: server.z }), gebunden = stand.anlauf !== null || stand.schlag !== null;
    const a = this.auftrag;
    if (a && ((a.rest -= dt) <= 0 || (a.art === 'abstellen' ? !stand.traegt && !stand.haelt : gebunden))) this.auftrag = null;
    const wohin = this.auftrag ?? this.ziel;
    if (gebunden || !wohin) {
      const f = 1 - Math.exp(-dt * GLAETTEN);
      o.x += (server.x - o.x) * f;
      o.z += (server.z - o.z) * f;
      this.still = this.nach = 0;
      return { ...o };
    }
    // Wie im Kern: geradeaus durch die Wände, darin langsamer; auf einen Griff hin schneller, mit kalten Füßen langsamer.
    const ziel = amHohenVorbei(wohin), dx = ziel.x - o.x, dz = ziel.z - o.z, d = Math.hypot(dx, dz);
    const tempo = ALIEN.handTempo * (this.auftrag?.art === 'greifen' ? ALIEN.sprint : 1) * (stand.pannen.some((p) => STOERT[p.spiel] === 'langsam') ? PANNE.langsam : 1) * (bremst(o) ? ALIEN.geistern : 1);
    if (d > 1e-6) { const f = Math.min(1, (tempo * dt) / d); Object.assign(o, { x: o.x + dx * f, z: o.z + dz * f }); }
    this.still = d < 0.02 ? this.still + dt : 0;
    const uneins = this.still > NACHGEBEN && Math.hypot(server.x - o.x, server.z - o.z) > (this.gefuehrt ? UNEINS.gefuehrt : UNEINS.frei);
    this.nach += ((uneins ? 1 : 0) - this.nach) * (1 - Math.exp(-dt * 6));
    return { x: o.x + (server.x - o.x) * this.nach, z: o.z + (server.z - o.z) * this.nach };
  }
}
const rund = (w: number): number => Math.round(w * 100) / 100 + 0;
const gerundet = (p: Punkt): Punkt => ({ x: rund(p.x), z: rund(p.z) });
