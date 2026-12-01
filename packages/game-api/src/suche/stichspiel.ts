/**
 * Stichspiel mit offenen Karten — Alpha-Beta-Loeser fuer eine Stichprobe.
 *
 * Ist eine Verteilung gezogen (siehe `verteilen.ts`), liegen alle Karten
 * offen. Dann ist ein Stichspiel ein Zwei-Parteien-Spiel mit vollstaendiger
 * Information, und das laesst sich durchrechnen: Partei 0 will moeglichst
 * viele Augen, Partei 1 moeglichst wenige. Das gilt fuer Doppelkopf (Re gegen
 * Kontra), Skat (Alleinspieler gegen Verteidiger) und mit `stichBonus` sogar
 * fuer Null (jeder Stich kostet den Alleinspieler).
 *
 * Der Loeser kennt kein einzelnes Spiel. Eine Karte ist fuer ihn nur:
 * Bedienfarbe (0–3 Fehl, 4 Trumpf), Staerke innerhalb dieser Farbe, Augen und
 * ein Typ (gleiche Typen sind austauschbar — im Doppelkopf gibt es jede Karte
 * zweimal, und beide Exemplare durchzurechnen waere doppelte Arbeit).
 *
 * Was ihn schnell macht:
 *
 * - Haende als Bitmasken (zwei 32-Bit-Woerter, also bis 64 Karten), Bedienen
 *   ist ein UND mit der Farbmaske.
 * - Transpositionstabelle an jeder Stichgrenze: Was ab hier noch zu holen
 *   ist, haengt nur an den restlichen Karten und am Anspieler, nicht am Weg.
 * - Zugsortierung: erst der Zug aus der Tabelle, dann stechen mit der
 *   knappsten Karte bzw. schmieren auf den Partner, dann billig abwerfen.
 * - Tiefenbegrenzung in Stichen. Ist sie erreicht, schaetzt `schaetze()` den
 *   Rest grob nach Trumpfmacht. Gegen Ende wird exakt gerechnet.
 */

export const TRUMPF = 4;

export interface StichKarte {
  /** Bedienfarbe: 0–3 Fehlfarben, 4 (`TRUMPF`) Trumpf. */
  readonly farbe: number;
  /** Staerke innerhalb der Bedienfarbe; hoeher sticht. */
  readonly staerke: number;
  readonly wert: number;
  /** Gleicher Typ = austauschbar (gleiche Farbe, Staerke, Augen). */
  readonly typ: number;
  /** Bei Gleichstand sticht diese Karte die fruehere (zweite Dulle). */
  readonly zweiteSticht?: boolean;
  /** Gewicht fuer die Schaetzung jenseits der Suchtiefe. */
  readonly macht?: number;
}

export interface StichRegeln {
  readonly spieler: number;
  readonly karten: readonly StichKarte[];
  /** Zaehlt pro Stich fuer die Partei, die ihn gewinnt (Null: 1, Augen 0). */
  readonly stichBonus?: number;
  /**
   * Null-Spiel: Sobald Partei 0 einen Stich nimmt, ist alles entschieden —
   * dann wird nicht weitergerechnet. Ohne diesen Abbruch rechnet der Loeser
   * bei Null alle zehn Stiche aus, obwohl nur der erste zaehlt.
   */
  readonly ersterStichEntscheidet?: boolean;
  /**
   * Fester Wert jenseits der Suchtiefe statt der Schaetzung nach Macht. Null:
   * 0 — wer bis zum Horizont keinen Stich bekommen hat, gilt als durch.
   */
  readonly horizontWert?: number;
}

/**
 * Sicherheitsnetz: Mehr Knoten rechnet der Loeser fuer eine Stichprobe nicht.
 * Danach schaetzt er an jeder Stichgrenze, statt weiterzusuchen — der Wert
 * wird ungenauer, aber der Server steht nie sekundenlang (am 30.11.2026 hing
 * eine exakte Null-Rechnung 38 Sekunden).
 */
const KNOTEN_GRENZE = 150_000;

const UNENDLICH = 1e9;
const TT_BITS = 17;
const TT_GROESSE = 1 << TT_BITS;
const TT_MASKE = TT_GROESSE - 1;
const EXAKT = 1;
const UNTEN = 2; // Wert ist mindestens so gross
const OBEN = 3; // Wert ist hoechstens so gross
const ZUG_BREITE = 24;
const MAX_PLY = 72;

function zufall32(keim: { s: number }): number {
  keim.s = (keim.s + 0x6d2b79f5) | 0;
  let t = Math.imul(keim.s ^ (keim.s >>> 15), 1 | keim.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return t ^ (t >>> 14);
}

export class StichLoeser {
  readonly n: number;
  readonly k: number;
  private readonly farbe: Int8Array;
  private readonly staerke: Int16Array;
  private readonly wert: Int16Array;
  private readonly typ: Int16Array;
  private readonly zweite: Uint8Array;
  private readonly macht: Float64Array;
  private readonly farbLo = new Int32Array(5);
  private readonly farbHi = new Int32Array(5);
  private readonly stichBonus: number;
  private readonly ersterStichEntscheidet: boolean;
  private readonly horizontWert: number | null;

  private readonly handLo: Int32Array;
  private readonly handHi: Int32Array;
  private readonly team: Int8Array;
  private readonly zob1: Int32Array;
  private readonly zob2: Int32Array;
  private readonly zobAn1: Int32Array;
  private readonly zobAn2: Int32Array;
  private h1 = 0;
  private h2 = 0;

  /** Karten der Stiche, die waehrend der Suche gespielt werden (je Stich n Plaetze). */
  private readonly stichKarte: Int16Array;
  /** Index (0…n-1) der gerade fuehrenden Karte nach jeder Position. */
  private readonly stichBest: Int8Array;
  private stichNr = 0;
  private stichLen = 0;
  private anspieler = 0;
  private restKarten = 0;
  private restWert = 0;
  private readonly machtTeam = new Float64Array(2);

  private readonly ttK1 = new Int32Array(TT_GROESSE);
  private readonly ttK2 = new Int32Array(TT_GROESSE);
  private readonly ttWert = new Float32Array(TT_GROESSE);
  private readonly ttArt = new Int8Array(TT_GROESSE);
  private readonly ttTiefe = new Int8Array(TT_GROESSE);
  private readonly ttZug = new Int16Array(TT_GROESSE);
  private readonly ttGen = new Uint8Array(TT_GROESSE);
  private gen = 1;

  private readonly zuege = new Int16Array(ZUG_BREITE * MAX_PLY);
  private readonly noten = new Float64Array(ZUG_BREITE * MAX_PLY);
  private readonly gesehen: Int32Array;
  private gesehenMarke = 0;

  /** Besuchte Knoten seit dem letzten `setzeWelt`. */
  knoten = 0;

  /**
   * Wie jenseits der Suchtiefe geschaetzt wird:
   *
   * - `'macht'`: Restaugen nach Kartenmacht der Parteien verteilt (schnell,
   *   grob — gemessen am 30.11.2026 etwa 24 Augen Streuung im Doppelkopf).
   * - `'ausspielen'`: die Restkarten mit einer einfachen Regel zu Ende
   *   gespielt — stechen, wenn ein Gegner fuehrt; schmieren, wenn der Partner
   *   fuehrt; sonst billig abwerfen.
   */
  schaetzer: 'macht' | 'ausspielen' = 'macht';
  private readonly spielLo: Int32Array;
  private readonly spielHi: Int32Array;

  /**
   * Zusatzwertung je abgeschlossenem Stich, aus Sicht von Partei 0 — fuer
   * Sonderpunkte wie im Doppelkopf (Fuchs gefangen, Doppelkopf, Karlchen).
   * Bekommt die n Karten des Stichs ab `basis` in Legereihenfolge, den
   * Anspieler, den Gewinner, die Parteien und ob es der letzte Stich ist.
   * Null: keine Zusatzwertung. Darf zwischen zwei Stichproben wechseln, nicht
   * waehrend einer (die Transpositionstabelle merkt sich die Werte).
   */
  stichExtra:
    | ((
        karten: Int16Array,
        basis: number,
        anspieler: number,
        gewinner: number,
        team: Int8Array,
        letzter: boolean,
      ) => number)
    | null = null;

  constructor(regeln: StichRegeln) {
    const n = regeln.spieler;
    const k = regeln.karten.length;
    if (k > 64) throw new Error('Hoechstens 64 Karten');
    this.n = n;
    this.k = k;
    this.stichBonus = regeln.stichBonus ?? 0;
    this.ersterStichEntscheidet = regeln.ersterStichEntscheidet ?? false;
    this.horizontWert = regeln.horizontWert ?? null;
    this.farbe = new Int8Array(k);
    this.staerke = new Int16Array(k);
    this.wert = new Int16Array(k);
    this.typ = new Int16Array(k);
    this.zweite = new Uint8Array(k);
    this.macht = new Float64Array(k);
    let maxTyp = 0;
    regeln.karten.forEach((c, i) => {
      this.farbe[i] = c.farbe;
      this.staerke[i] = c.staerke;
      this.wert[i] = c.wert;
      this.typ[i] = c.typ;
      this.zweite[i] = c.zweiteSticht ? 1 : 0;
      this.macht[i] = c.macht ?? 1;
      if (c.typ > maxTyp) maxTyp = c.typ;
      if (i < 32) this.farbLo[c.farbe]! |= 1 << i;
      else this.farbHi[c.farbe]! |= 1 << (i - 32);
    });
    this.gesehen = new Int32Array(maxTyp + 1);
    this.handLo = new Int32Array(n);
    this.handHi = new Int32Array(n);
    this.spielLo = new Int32Array(n);
    this.spielHi = new Int32Array(n);
    this.team = new Int8Array(n);
    this.stichKarte = new Int16Array(n * (Math.ceil(k / n) + 2));
    this.stichBest = new Int8Array(n * (Math.ceil(k / n) + 2));
    const keim = { s: 0x5eed1234 };
    this.zob1 = new Int32Array(n * k);
    this.zob2 = new Int32Array(n * k);
    for (let i = 0; i < n * k; i++) {
      this.zob1[i] = zufall32(keim);
      this.zob2[i] = zufall32(keim);
    }
    this.zobAn1 = new Int32Array(n);
    this.zobAn2 = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      this.zobAn1[i] = zufall32(keim);
      this.zobAn2[i] = zufall32(keim);
    }
  }

  /**
   * Legt eine Stichprobe auf den Tisch.
   *
   * @param haende   Karten (Indizes in `regeln.karten`) je Spieler.
   * @param team     Partei je Spieler, 0 oder 1. Partei 0 maximiert.
   * @param anspieler Wer den laufenden Stich eroeffnet hat (bzw. eroeffnet).
   * @param stich    Bereits gelegte Karten des laufenden Stichs, in Reihenfolge.
   */
  setzeWelt(
    haende: readonly (readonly number[])[],
    team: readonly number[],
    anspieler: number,
    stich: readonly number[],
  ): void {
    this.h1 = 0;
    this.h2 = 0;
    this.restKarten = 0;
    this.restWert = 0;
    this.machtTeam[0] = 0;
    this.machtTeam[1] = 0;
    for (let p = 0; p < this.n; p++) {
      this.team[p] = team[p]!;
      let lo = 0;
      let hi = 0;
      for (const c of haende[p]!) {
        if (c < 32) lo |= 1 << c;
        else hi |= 1 << (c - 32);
        this.h1 ^= this.zob1[p * this.k + c]!;
        this.h2 ^= this.zob2[p * this.k + c]!;
        this.restKarten++;
        this.restWert += this.wert[c]!;
        this.machtTeam[team[p]!]! += this.macht[c]!;
      }
      this.handLo[p] = lo;
      this.handHi[p] = hi;
    }
    this.anspieler = anspieler;
    this.stichNr = 0;
    this.stichLen = 0;
    // Karten des laufenden Stichs liegen schon auf dem Tisch, nicht in einer
    // Hand: Sie zaehlen weder als Restkarten noch zur Macht einer Partei.
    // (Bis zum 30.11.2026 wurden sie hier ein zweites Mal abgezogen; die
    // exakte Endspielsuche lief dann mitten im Stich ueber das Spielende
    // hinaus und lieferte Unsinn.)
    for (const c of stich) this.legeInStich(c, false);
    this.knoten = 0;
    // Neue Generation: alte Tabelleneintraege gelten nicht mehr. Nach 255
    // Generationen wird einmal echt geleert, damit nichts Uraltes durchrutscht.
    this.gen = (this.gen + 1) & 0xff;
    if (this.gen === 0) {
      this.ttGen.fill(0);
      this.gen = 1;
    }
  }

  /** Wer ist im laufenden Stich am Zug? */
  amZug(): number {
    return (this.anspieler + this.stichLen) % this.n;
  }

  /** Noch nicht gespielte Stiche, den laufenden mitgezaehlt. */
  restStiche(): number {
    return Math.ceil((this.restKarten + this.stichLen) / this.n);
  }

  /** Erlaubte Karten des Spielers am Zug (alle Exemplare, nicht entdoppelt). */
  erlaubt(): number[] {
    const p = this.amZug();
    let lo = this.handLo[p]!;
    let hi = this.handHi[p]!;
    if (this.stichLen > 0) {
      const f = this.farbe[this.stichKarte[this.stichNr * this.n]!]!;
      const blo = lo & this.farbLo[f]!;
      const bhi = hi & this.farbHi[f]!;
      if (blo !== 0 || bhi !== 0) {
        lo = blo;
        hi = bhi;
      }
    }
    const out: number[] = [];
    while (lo !== 0) {
      const b = lo & -lo;
      out.push(31 - Math.clz32(b));
      lo ^= b;
    }
    while (hi !== 0) {
      const b = hi & -hi;
      out.push(63 - Math.clz32(b));
      hi ^= b;
    }
    return out;
  }

  /**
   * Bewertet Kandidaten des Spielers am Zug: je Kandidat die Augen (plus
   * Stichboni), die Partei 0 ab jetzt noch holt — der laufende Stich zaehlt
   * mit, auch seine schon gelegten Karten.
   *
   * @param tiefe Wie viele Stichgrenzen nach dem laufenden Stich noch
   *              durchgerechnet werden. Gross genug (>= restStiche) heisst exakt.
   */
  bewerte(kandidaten: readonly number[], tiefe: number): Float64Array {
    const out = new Float64Array(kandidaten.length);
    for (let i = 0; i < kandidaten.length; i++) {
      out[i] = this.spiele(kandidaten[i]!, -UNENDLICH, UNENDLICH, tiefe, 0);
    }
    return out;
  }

  /**
   * Wert der Lage bei bestem Spiel beider Seiten — eine einzige Suche ab der
   * Wurzel statt einer je Kandidat. Fuer Fragen wie „Was ist dieses Spiel
   * wert?" (Reizen, Solo-Wahl), bei denen der erste Zug selbst egal ist.
   */
  lageWert(tiefe: number): number {
    return this.suche(-UNENDLICH, UNENDLICH, tiefe, 0);
  }

  /**
   * Holt Partei 0 ab hier mindestens `schwelle` (bei bestem Spiel beider
   * Seiten)? Eine Suche mit Nullfenster — viel schneller als der genaue Wert,
   * und fuer „gewonnen ja/nein" (61 im Skat, 121 im Doppelkopf) reicht das.
   */
  mindestens(schwelle: number, tiefe: number): boolean {
    return this.suche(schwelle - 0.5, schwelle, tiefe, 0) >= schwelle;
  }

  // -------------------------------------------------------------------------

  private legeInStich(c: number, ausHand = true): void {
    const p = this.amZug();
    if (ausHand) {
      if (c < 32) this.handLo[p]! &= ~(1 << c);
      else this.handHi[p]! &= ~(1 << (c - 32));
      this.h1 ^= this.zob1[p * this.k + c]!;
      this.h2 ^= this.zob2[p * this.k + c]!;
      this.restKarten--;
      this.restWert -= this.wert[c]!;
      this.machtTeam[this.team[p]!]! -= this.macht[c]!;
    }
    const basis = this.stichNr * this.n;
    this.stichKarte[basis + this.stichLen] = c;
    if (this.stichLen === 0) {
      this.stichBest[basis] = 0;
    } else {
      const bi = this.stichBest[basis + this.stichLen - 1]!;
      this.stichBest[basis + this.stichLen] = this.sticht(c, this.stichKarte[basis + bi]!)
        ? this.stichLen
        : bi;
    }
    this.stichLen++;
  }

  private nimmAusStich(): void {
    this.stichLen--;
    const c = this.stichKarte[this.stichNr * this.n + this.stichLen]!;
    const p = this.amZug();
    if (c < 32) this.handLo[p]! |= 1 << c;
    else this.handHi[p]! |= 1 << (c - 32);
    this.h1 ^= this.zob1[p * this.k + c]!;
    this.h2 ^= this.zob2[p * this.k + c]!;
    this.restKarten++;
    this.restWert += this.wert[c]!;
    this.machtTeam[this.team[p]!]! += this.macht[c]!;
  }

  /** Schlaegt Karte c die bisher fuehrende Karte b? */
  private sticht(c: number, b: number): boolean {
    const fc = this.farbe[c]!;
    const fb = this.farbe[b]!;
    if (fc === fb) {
      const sc = this.staerke[c]!;
      const sb = this.staerke[b]!;
      return sc > sb || (sc === sb && this.zweite[c] === 1);
    }
    return fc === TRUMPF;
  }

  /** Legt c, rechnet weiter, nimmt c zurueck. Rueckgabe: Partei-0-Augen ab hier. */
  private spiele(c: number, alpha: number, beta: number, tiefe: number, ply: number): number {
    this.legeInStich(c);
    let wert: number;
    if (this.stichLen === this.n) {
      const basis = this.stichNr * this.n;
      const bi = this.stichBest[basis + this.n - 1]!;
      const gewinner = (this.anspieler + bi) % this.n;
      let augen = this.stichBonus;
      for (let i = 0; i < this.n; i++) augen += this.wert[this.stichKarte[basis + i]!]!;
      const extra = this.stichExtra
        ? this.stichExtra(this.stichKarte, basis, this.anspieler, gewinner, this.team, this.restKarten === 0)
        : 0;
      const gewinn0 = (this.team[gewinner] === 0 ? augen : 0) + extra;
      if (this.ersterStichEntscheidet && this.team[gewinner] === 0) {
        wert = gewinn0;
      } else {
        const alterAnspieler = this.anspieler;
        this.anspieler = gewinner;
        this.stichNr++;
        this.stichLen = 0;
        wert = gewinn0 + this.suche(alpha - gewinn0, beta - gewinn0, tiefe - 1, ply + 1);
        this.stichNr--;
        this.stichLen = this.n;
        this.anspieler = alterAnspieler;
      }
    } else {
      wert = this.suche(alpha, beta, tiefe, ply + 1);
    }
    this.nimmAusStich();
    return wert;
  }

  /** Grobe Schaetzung jenseits der Suchtiefe: Restaugen nach Macht verteilt. */
  private schaetze(): number {
    if (this.horizontWert !== null) return this.horizontWert;
    if (this.schaetzer === 'ausspielen') return this.ausspielen();
    const m0 = this.machtTeam[0]! + 0.5;
    const m1 = this.machtTeam[1]! + 0.5;
    const rest = this.restWert + (this.stichBonus * this.restKarten) / this.n;
    return (rest * m0) / (m0 + m1);
  }

  /**
   * Spielt ab einer Stichgrenze mit einer einfachen Regel zu Ende und zaehlt
   * die Augen (plus Stichboni) fuer Partei 0. Arbeitet auf Kopien der Haende.
   */
  private ausspielen(): number {
    const n = this.n;
    for (let p = 0; p < n; p++) {
      this.spielLo[p] = this.handLo[p]!;
      this.spielHi[p] = this.handHi[p]!;
    }
    let anspieler = this.anspieler;
    let summe0 = 0;
    let rest = this.restKarten;
    while (rest > 0) {
      let bestKarte = -1;
      let bestSpieler = -1;
      let augen = this.stichBonus;
      let leadFarbe = -1;
      for (let i = 0; i < n; i++) {
        const p = (anspieler + i) % n;
        let lo = this.spielLo[p]!;
        let hi = this.spielHi[p]!;
        if (lo === 0 && hi === 0) continue;
        if (leadFarbe >= 0) {
          const blo = lo & this.farbLo[leadFarbe]!;
          const bhi = hi & this.farbHi[leadFarbe]!;
          if (blo !== 0 || bhi !== 0) {
            lo = blo;
            hi = bhi;
          }
        }
        const partnerFuehrt = bestSpieler >= 0 && this.team[bestSpieler] === this.team[p];
        let wahl = -1;
        let note = Number.NEGATIVE_INFINITY;
        for (let wort = 0; wort < 2; wort++) {
          let m = wort === 0 ? lo : hi;
          while (m !== 0) {
            const b = m & -m;
            m ^= b;
            const c = (wort === 0 ? 31 : 63) - Math.clz32(b);
            let w: number;
            if (bestKarte < 0) {
              // Anspiel: die maechtigste Karte (Asse, hohe Truempfe).
              w = this.macht[c]! * 10 + this.wert[c]! * 0.01;
            } else {
              const gewinnt = this.sticht(c, bestKarte);
              if (partnerFuehrt) w = gewinnt ? -100 - this.staerke[c]! : this.wert[c]!;
              else if (gewinnt) w = 1000 - this.staerke[c]! - this.wert[c]! * 0.1;
              else w = -this.wert[c]! * 10 - this.macht[c]!;
            }
            if (w > note) {
              note = w;
              wahl = c;
            }
          }
        }
        if (wahl < 32) this.spielLo[p]! &= ~(1 << wahl);
        else this.spielHi[p]! &= ~(1 << (wahl - 32));
        rest--;
        augen += this.wert[wahl]!;
        if (bestKarte < 0) {
          leadFarbe = this.farbe[wahl]!;
          bestKarte = wahl;
          bestSpieler = p;
        } else if (this.sticht(wahl, bestKarte)) {
          bestKarte = wahl;
          bestSpieler = p;
        }
      }
      if (bestSpieler < 0) break;
      if (this.team[bestSpieler] === 0) summe0 += augen;
      anspieler = bestSpieler;
    }
    return summe0;
  }

  private suche(alpha: number, beta: number, tiefe: number, ply: number): number {
    this.knoten++;
    const grenze = this.stichLen === 0;
    let ttIndex = -1;
    let ttZug = -1;
    const alphaStart = alpha;
    const betaStart = beta;
    if (grenze) {
      if (this.restKarten === 0) return 0;
      if (tiefe < 0 || this.knoten > KNOTEN_GRENZE) return this.schaetze();
      const k1 = this.h1 ^ this.zobAn1[this.anspieler]!;
      const k2 = this.h2 ^ this.zobAn2[this.anspieler]!;
      ttIndex = k1 & TT_MASKE;
      if (
        this.ttGen[ttIndex] === this.gen &&
        this.ttK1[ttIndex] === k1 &&
        this.ttK2[ttIndex] === k2
      ) {
        ttZug = this.ttZug[ttIndex]!;
        if (this.ttTiefe[ttIndex]! >= tiefe) {
          const w = this.ttWert[ttIndex]!;
          const art = this.ttArt[ttIndex]!;
          if (art === EXAKT) return w;
          if (art === UNTEN && w > alpha) alpha = w;
          else if (art === OBEN && w < beta) beta = w;
          if (alpha >= beta) return w;
        }
      }
    }

    const p = this.amZug();
    const maxi = this.team[p] === 0;
    const anzahl = this.erzeugeZuege(p, ply, ttZug);
    const basis = ply * ZUG_BREITE;
    let best = maxi ? -UNENDLICH : UNENDLICH;
    let bestZug = -1;
    for (let i = 0; i < anzahl; i++) {
      const c = this.zuege[basis + i]!;
      const w = this.spiele(c, alpha, beta, tiefe, ply);
      if (maxi) {
        if (w > best) {
          best = w;
          bestZug = c;
          if (w > alpha) alpha = w;
        }
      } else if (w < best) {
        best = w;
        bestZug = c;
        if (w < beta) beta = w;
      }
      if (alpha >= beta) break;
    }

    if (grenze) {
      const k1 = this.h1 ^ this.zobAn1[this.anspieler]!;
      const k2 = this.h2 ^ this.zobAn2[this.anspieler]!;
      const art = best <= alphaStart ? OBEN : best >= betaStart ? UNTEN : EXAKT;
      ttIndex = k1 & TT_MASKE;
      this.ttK1[ttIndex] = k1;
      this.ttK2[ttIndex] = k2;
      this.ttWert[ttIndex] = best;
      this.ttArt[ttIndex] = art;
      this.ttTiefe[ttIndex] = tiefe > 100 ? 100 : tiefe;
      this.ttZug[ttIndex] = bestZug;
      this.ttGen[ttIndex] = this.gen;
    }
    return best;
  }

  /**
   * Zuege in den Puffer dieser Ebene, entdoppelt nach Typ und sortiert.
   * Rueckgabe: Anzahl.
   */
  private erzeugeZuege(p: number, ply: number, ttZug: number): number {
    let lo = this.handLo[p]!;
    let hi = this.handHi[p]!;
    const basisStich = this.stichNr * this.n;
    let fuehrend = -1;
    let partnerFuehrt = false;
    let letzter = false;
    if (this.stichLen > 0) {
      const f = this.farbe[this.stichKarte[basisStich]!]!;
      const blo = lo & this.farbLo[f]!;
      const bhi = hi & this.farbHi[f]!;
      if (blo !== 0 || bhi !== 0) {
        lo = blo;
        hi = bhi;
      }
      const bi = this.stichBest[basisStich + this.stichLen - 1]!;
      fuehrend = this.stichKarte[basisStich + bi]!;
      partnerFuehrt = this.team[(this.anspieler + bi) % this.n] === this.team[p];
      letzter = this.stichLen === this.n - 1;
    }

    const marke = ++this.gesehenMarke;
    const basis = ply * ZUG_BREITE;
    let anzahl = 0;
    for (let wort = 0; wort < 2; wort++) {
      let m = wort === 0 ? lo : hi;
      while (m !== 0) {
        const b = m & -m;
        m ^= b;
        const c = (wort === 0 ? 31 : 63) - Math.clz32(b);
        const t = this.typ[c]!;
        if (this.gesehen[t] === marke) continue;
        this.gesehen[t] = marke;
        let note: number;
        if (c === ttZug) note = 1e6;
        else if (fuehrend < 0) {
          // Anspiel: starke Karten zuerst, dann Augen.
          note = (this.farbe[c] === TRUMPF ? 200 : 0) + this.staerke[c]! + this.wert[c]! * 0.1;
        } else {
          const gewinnt = this.sticht(c, fuehrend);
          if (partnerFuehrt) {
            note = gewinnt ? 500 - this.wert[c]! : 1000 + this.wert[c]!;
          } else if (gewinnt) {
            // Knappster Stecher zuerst; als Letzter darf es auch der fette sein.
            note = 2000 - this.staerke[c]! * 0.5 + (letzter ? this.wert[c]! : -this.wert[c]! * 0.2);
          } else {
            note = 1000 - this.wert[c]! * 10 - this.staerke[c]! * 0.01;
          }
        }
        // Einfuegen, absteigend nach Note.
        let j = anzahl;
        while (j > 0 && this.noten[basis + j - 1]! < note) {
          this.noten[basis + j] = this.noten[basis + j - 1]!;
          this.zuege[basis + j] = this.zuege[basis + j - 1]!;
          j--;
        }
        this.noten[basis + j] = note;
        this.zuege[basis + j] = c;
        anzahl++;
      }
    }
    return anzahl;
  }
}
