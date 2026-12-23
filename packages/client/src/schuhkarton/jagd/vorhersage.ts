/**
 * Die eigene Figur läuft sofort, nicht erst nach der Antwort des Servers. Gerechnet wird mit denselben Regeln wie dort
 * (`menschSchritt`); trifft ein Stand ein, beginnt die Rechnung bei ihm neu und wiederholt die noch offenen Eingaben.
 *
 * Drei Dinge gehören hier zusammen, sonst ruckelt es:
 *  - Der Zug fährt in der Vorhersage mit. Er steht im Bild dort, wo er sein wird, wenn der Server die eigene Eingabe liest;
 *    sonst liefe die Figur auf ihm einen guten Meter vor dem Wagen her. Deshalb liefert `bild` auch seine Strecke.
 *  - Auch wer nichts drückt, bewegt sich: im Fallen, auf dem Zug, auf dem Korb. Jeder Takt wird gerechnet, geschickt wird
 *    nur, was der Server nicht von selbst annimmt (ohne Nachricht rechnet er mit „steht“). Ungesandte Takte gelten als
 *    verbraucht, wenn beim Server die Zeit vergangen ist.
 *  - Fehlt dem Server eine Nachricht, wiederholt er die letzte Richtung und lässt dafür Nachzügler aus. Wie viele, folgt aus
 *    Takten und Bestätigungen; ohne das läge die Figur nach jedem verspäteten Paket bis zu drei Schritte zu weit vorn.
 *  - Eine Abweichung verschwindet weich. Was davon übrig bleibt, misst `messung`.
 */
import { GLEIS_LAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, umfeldFuer, wirdGefuehrt, type Vorfall } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { zugSchritt } from '@brauweg/schuhkarton-kern/jagd/nachschub/zug';
import type { Aktion, Eingabe, Lauffigur, Punkt, Punkt3, Sicht, Zug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { kurz } from './kamera';

/** Nach einem Ruckler wird so viel nachgeholt; mehr wäre ein Satz durchs halbe Zimmer. */
const HOECHSTENS_NACHHOLEN = 0.25;
/** Weiter daneben ist es kein Fehler, sondern ein anderer Ort: gegriffen, ins Glas gesetzt, befreit. */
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
  /** Der Server führt sie gerade: in der Hand, im Glas, beim Bauen. */
  gefuehrt: boolean;
  zugStrecke: number;
}
/** Alles in Metern. `letzter`: So weit lag die Figur nach der letzten Bestätigung neben dem gezeigten Ort. */
export interface Versatzmessung { letzter: number; groesster: number; anzahl: number; ueber5cm: number }

interface Offen { folge: number; eingabe: Eingabe; gesendet: boolean }
interface Stand { figur: Lauffigur; strecke: number }

export class Vorhersage {
  private sicht: Sicht | null = null;
  private zug: Zug | null = null;
  private zeit = 0;
  private offen: Offen[] = [];
  private folge = 0;
  private ack = 0;
  /** Takte, die der Server schon vorgelaufen ist und bei den nächsten Eingaben auslässt. */
  private schuld = 0;
  private letzteGelesen: Eingabe = NEUTRAL;
  /** Sekunden, die das Gerät noch vorgehen soll, und Takte, die es seit dem letzten Stehen schon vorgegangen ist. */
  private eile = 0;
  private vorrat = 0;
  private vorher: Stand | null = null;
  private jetzt: Stand | null = null;
  private rest = 0;
  private fehler = { x: 0, y: 0, z: 0, winkel: 0, strecke: 0 };
  private gezeigt: (Punkt3 & { winkel: number; strecke: number }) | null = null;
  private zuletztGesendet: Eingabe = NEUTRAL;
  /** Ab 0: Schon die ersten Takte gehen hinaus. Erst ihre Bestätigung zeigt, wie viele Takte das Gerät voraus sein muss. */
  private stehtGesendet = 0;
  readonly messung: Versatzmessung = { letzter: 0, groesster: 0, anzahl: 0, ueber5cm: 0 };

  /** Die eigene Figur im neuesten gerechneten Takt. */
  get stand(): Lauffigur | null { return this.jetzt?.figur ?? null; }

  /** Neue Leitung oder neue Runde. Die Nummern zählen weiter: Eine schon benutzte verwürfe der Server als veraltet. */
  neu(): void {
    this.sicht = this.zug = this.vorher = this.jetzt = this.gezeigt = null;
    this.offen = [];
    this.ack = this.rest = this.schuld = this.eile = this.vorrat = 0;
    this.letzteGelesen = NEUTRAL;
    this.fehler = { x: 0, y: 0, z: 0, winkel: 0, strecke: 0 };
    this.zuletztGesendet = NEUTRAL;
    this.stehtGesendet = 0;
  }

  abgleich(s: Sicht): void {
    const alt = this.sicht, { figur, ack } = s.ich;
    if (alt && s.takt <= alt.takt) return;
    if (!figur || s.ich.mensch === null) { this.neu(); this.sicht = s; this.zug = s.nachschub.zug; return; }
    // Der Server zählt wieder von vorn (Bot übernahm, neue Leitung): Was noch offen ist, liest er nie.
    if (ack < this.ack) { this.offen = []; this.schuld = 0; this.letzteGelesen = NEUTRAL; }
    this.raeume(ack, alt ? s.takt - alt.takt : 0);
    this.ack = ack;
    this.sicht = s;

    const war = this.jetzt ? this.ort() : null;
    let stand: Stand = { figur, strecke: s.nachschub.zug.strecke };
    // Bei kurzer Leitung ist oft nichts offen; dann liegt der Takt davor beim Server, sonst spränge das Bild einen Takt vor.
    this.vorher = alt?.ich.figur && s.takt === alt.takt + 1 ? { figur: alt.ich.figur, strecke: alt.nachschub.zug.strecke } : stand;
    this.zug = s.nachschub.zug;
    this.zeit = s.zeit;
    let aus = this.schuld, letzte = this.letzteGelesen, sprung = false;
    for (const o of this.offen) {
      let e = o.eingabe;
      if (o.gesendet && aus > 0) {
        // Ein Sprung in einer ausgelassenen Nachricht wandert beim Server in die nächste.
        aus--;
        sprung ||= e.springen && !letzte.springen;
        letzte = e;
        continue;
      }
      if (o.gesendet) { e = letzte = { ...e, springen: e.springen || sprung }; sprung = false; }
      this.vorher = stand;
      stand = this.schritt(stand.figur, e).stand;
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
    for (const k of ['x', 'y', 'z', 'winkel', 'strecke'] as const) this.fehler[k] *= f;

    const inHand = wirdGefuehrt(this.sicht.ich.figur) && gefuehrt !== null, o = this.ort();
    if (inHand !== this.warInHand && this.gezeigt) {
      const ziel = inHand ? gefuehrt : o;
      this.fehler = { ...this.versatz(this.gezeigt, ziel), strecke: this.fehler.strecke };
    }
    this.warInHand = inHand;
    const von = inHand ? gefuehrt : o, e = this.fehler;
    this.gezeigt = { x: von.x + e.x, y: von.y + e.y, z: von.z + e.z, winkel: von.winkel + e.winkel, strecke: o.strecke + e.strecke };
    const { x, y, z, winkel, strecke } = this.gezeigt, figur = this.jetzt.figur;
    return { x, y, z, winkel, tempo: figur.tempo, figur, gefuehrt: inHand, zugStrecke: strecke };
  }
  private warInHand = false;

  // -------------------------------------------------------------- Takte

  private takt(roh: Eingabe, senden: (a: Aktion) => void, vorfall?: (v: Vorfall, f: Lauffigur) => void): void {
    const e = { x: roh.x + 0, z: roh.z + 0, springen: roh.springen }, z = this.zuletztGesendet;
    const steht = e.x === 0 && e.z === 0, gleich = e.x === z.x && e.z === z.z && e.springen === z.springen;
    this.stehtGesendet = steht && gleich ? this.stehtGesendet + 1 : 0;
    // „Steht“ geht ein paarmal hinaus, dann nimmt es der Server von selbst an. Schweigen leert dort auch den Stau, der sich
    // nach einer hängenden Leitung bildet; sonst käme jede weitere Eingabe für den Rest der Runde zu spät an.
    const gesendet = this.stehtGesendet < STEHT_SENDEN;
    if (!gesendet) this.eile = this.vorrat = 0;
    if (gesendet) {
      this.folge++;
      this.zuletztGesendet = e;
      senden({ art: 'laufen', x: e.x, z: e.z, springen: e.springen, folge: this.folge });
    }
    this.offen.push({ folge: this.folge, eingabe: e, gesendet });
    if (this.offen.length > HOECHSTENS_OFFEN) this.offen.shift();
    this.vorher = this.jetzt;
    const { stand, vorfaelle } = this.schritt(this.jetzt!.figur, e);
    this.jetzt = stand;
    if (vorfall) for (const v of vorfaelle) vorfall(v, stand.figur);
  }

  /** Reihenfolge wie im Kern: erst fährt der Zug, dann gehen die Figuren mit ihm. */
  private schritt(figur: Lauffigur, e: Eingabe): { stand: Stand; vorfaelle: Vorfall[] } {
    const s = this.sicht!;
    // Auf Millisekunden wie im Kern, sonst entschiede die letzte Nachkommastelle, ob der Zug einen Takt früher hält.
    this.zeit = Math.round((this.zeit + DT) * 1000) / 1000;
    this.zug = zugSchritt(this.zug!, this.zeit, DT, s.uhr.phase === 'endspurt');
    const lage: Sicht = { ...s, zeit: this.zeit, nachschub: { ...s.nachschub, zug: this.zug } };
    const { figur: neu, vorfaelle } = menschSchritt(figur, e, umfeldFuer(lage, s.ich.mensch!), DT);
    return { stand: { figur: neu, strecke: this.zug.strecke }, vorfaelle };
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

  private ort(): Punkt3 & { winkel: number; strecke: number } {
    const a = this.vorher!, b = this.jetzt!, t = this.rest / DT, m = (von: number, nach: number): number => von + (nach - von) * t;
    return {
      x: m(a.figur.x, b.figur.x), y: m(a.figur.y, b.figur.y), z: m(a.figur.z, b.figur.z),
      winkel: a.figur.winkel + kurz(b.figur.winkel - a.figur.winkel) * t, strecke: m(a.strecke, b.strecke),
    };
  }

  private versatz(von: Punkt3 & { winkel: number }, nach: Punkt3 & { winkel: number }): Punkt3 & { winkel: number } {
    const x = von.x - nach.x, y = von.y - nach.y, z = von.z - nach.z;
    return Math.hypot(x, y, z) > SPRUNG ? { x: 0, y: 0, z: 0, winkel: 0 } : { x, y, z, winkel: kurz(von.winkel - nach.winkel) };
  }

  private gleicheAus(war: Punkt3 & { winkel: number; strecke: number }): void {
    const neu = this.ort(), v = this.versatz(war, neu), e = this.fehler;
    if (!this.warInHand) {
      const weit = Math.hypot(war.x - neu.x, war.y - neu.y, war.z - neu.z), m = this.messung;
      m.letzter = weit;
      m.anzahl++;
      m.groesster = Math.max(m.groesster, weit);
      if (weit > 0.05) m.ueber5cm++;
      if (weit > SPRUNG) this.fehler = { x: 0, y: 0, z: 0, winkel: 0, strecke: e.strecke };
      else this.fehler = { x: e.x + v.x, y: e.y + v.y, z: e.z + v.z, winkel: kurz(e.winkel + v.winkel), strecke: e.strecke };
    }
    const s = war.strecke - neu.strecke;
    this.fehler.strecke = Math.abs(s) > SPRUNG || Math.abs(s) > GLEIS_LAENGE / 2 ? 0 : this.fehler.strecke + s;
  }
}

// ---------------------------------------------------------------- Hand des Alien

/** Steht die Hand so lange still und der Server zeigt sie woanders, hat er recht. */
const NACHGEBEN = 0.5;

/**
 * Die eigene Hand folgt dem Finger sofort. Nur waagerecht: Die Höhe ergibt sich aus der Fläche darunter, und sobald sie
 * zupackt, klopft oder schüttelt, zählt allein der Server.
 */
export class Handfuehrung {
  private ziel: Punkt | null = null;
  private greift = false;
  private ort: Punkt | null = null;
  private gesendet: { x: number; z: number; greift: boolean } | null = null;
  private rest = 0;
  private still = 0;
  /** 0: der Finger hat recht, 1: der Server. */
  private nach = 0;

  neu(): void { this.ziel = this.ort = this.gesendet = null; this.greift = false; this.rest = this.still = this.nach = 0; }

  get wohin(): Punkt | null { return this.ziel; }

  fuehre(p: Punkt, greift: boolean): void { this.ziel = p; this.greift = greift; }
  loslassen(): void { this.greift = false; }

  /** `server`: wo sie laut Verlauf ist. `gebunden`: Sie tut gerade etwas, das der Server führt. */
  bild(dt: number, server: Punkt, gebunden: boolean, senden: (a: Aktion) => void): Punkt {
    this.rest += Math.min(dt, HOECHSTENS_NACHHOLEN);
    if (this.rest >= DT && this.ziel) {
      this.rest %= DT;
      const n = { x: rund(this.ziel.x), z: rund(this.ziel.z), greift: this.greift }, g = this.gesendet;
      if (!g || g.x !== n.x || g.z !== n.z || g.greift !== n.greift) { this.gesendet = n; senden({ art: 'hand', ...n }); }
    }
    const o = (this.ort ??= { x: server.x, z: server.z });
    if (gebunden || !this.ziel) {
      const f = 1 - Math.exp(-dt * GLAETTEN);
      o.x += (server.x - o.x) * f;
      o.z += (server.z - o.z) * f;
      this.still = this.nach = 0;
      return { ...o };
    }
    const dx = this.ziel.x - o.x, dz = this.ziel.z - o.z, d = Math.hypot(dx, dz), weg = Math.min(d, ALIEN.handTempo * dt);
    if (d > 1e-6) { o.x += (dx / d) * weg; o.z += (dz / d) * weg; }
    this.still = d < 0.02 ? this.still + dt : 0;
    const uneins = this.still > NACHGEBEN && Math.hypot(server.x - o.x, server.z - o.z) > 0.3;
    this.nach += ((uneins ? 1 : 0) - this.nach) * (1 - Math.exp(-dt * 6));
    return { x: o.x + (server.x - o.x) * this.nach, z: o.z + (server.z - o.z) * this.nach };
  }
}
const rund = (w: number): number => Math.round(w * 100) / 100 + 0;
