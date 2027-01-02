/**
 * Die Brücke zwischen Modulsicht und Gleichschritt — ohne React, ohne DOM.
 *
 * Das ist der ganze Netzteil von BroCooked: Aus der Eingabeliste des Servers
 * werden Kern-Ereignisse, aus der Wanduhr wird der Takt, und eine eigene
 * Eingabe geht erst in den eigenen Kern und dann auf die Leitung.
 *
 * Warum als eigene Klasse und nicht im Bildschirm: Hier liegen genau die
 * Fehler, die man am Bildschirm nicht sieht. Ein falsch verrechneter
 * `abIndex` lässt zwei Geräte still auseinanderlaufen, und eine Uhr, die
 * auch mal zurückspringt, lässt Eingaben in der Vergangenheit landen. In
 * `netz.test.ts` sind sie prüfbar, am Bildschirm wären sie es nicht.
 */

import { Gleichschritt, PAUSE_TAKTE, type Ereignis, type Lauf } from './gleichschritt';
import type { BroCookedAktion, BroCookedMeldung, BroCookedSicht } from './sicht';

/**
 * Laufnummer, unter der ein Ausstieg im Kern liegt. Eine Million, weil kein
 * Sitz je so viele Eingaben hat: Eine kleinere Zahl kollidierte mit einer
 * echten Eingabe desselben Sitzes, und der Kern verwürfe stillschweigend die
 * eine oder die andere.
 */
export const AUSSTIEG_NR = 1_000_000;

/**
 * So lange wartet ein Gerät nach seinem letzten Küchentakt auf die anderen.
 *
 * Die Uhren der Geräte gehen um Sekunden auseinander. Wer vorn liegt, meldete
 * sonst ein Ergebnis ohne die letzten Griffe der anderen, und der Ausgang
 * hieße „strittig", obwohl niemand etwas falsch gemacht hat.
 */
export const NACHLAUF_TAKTE = 60;
/** So oft geht die Meldung hinaus, bis sie in der Sicht steht: Auch sie kann verloren gehen. */
export const NACHMELDE_MS = 3_000;
/** So lange muss die Leitung stehen, bevor eine unbestätigte Eingabe als verloren gilt. */
export const BESTAETIGUNG_MS = 2_000;

/** Was die Brücke von außen braucht. In Tests vollständig ersetzbar. */
export interface NetzUmgebung {
  /** Eine Aktion an den Server (`tisch.send`). */
  sende(aktion: BroCookedAktion): void;
  /** Wanduhr in Millisekunden; im Betrieb `performance.now`. */
  jetzt(): number;
}

interface Kopf {
  saat: number;
  sitze: number;
  runden: number;
  kuechen: string[];
  rundeTakte: number;
  botSitze: number[];
  vorlauf: number;
}

export class BroCookedNetz {
  /** Wie oft der Kern neu aufgebaut wurde — Messgröße, kein Zustand. */
  neuaufbauten = 0;

  private readonly umg: NetzUmgebung;
  private gs: Gleichschritt | null = null;
  private kopf: Kopf | null = null;
  /** Die GANZE Eingabeliste; die Sicht bringt ab `abIndex` nur Zuwachs. */
  private eingaben: (BroCookedSicht['eingaben'][number])[] = [];
  /** So viele Eingaben sind schon im Kern. */
  private gereicht = 0;
  /** So viele Ausstiege sind schon im Kern. */
  private ausstiege = 0;
  /** Nullpunkt der Wanduhr. */
  private t0 = 0;
  private uhrLaeuft = false;
  private taktMs = 50;
  /** Der Takt, zu dem der Kern gerade unterwegs ist. */
  private ziel = 0;
  /** Der späteste Takt in der Eingabeliste: So weit ist die Partie mindestens. */
  private spaetester = 0;
  /**
   * Höchste Laufnummer je Sitz — zählt nur hoch, nie zurück.
   *
   * Aus der Eingabeliste mitgeführt: Nach dem Neuladen begänne sie sonst
   * wieder bei eins, und der Server verwürfe jeden Schritt als doppelt. Je
   * Sitz, weil eine fremde Nummer die eigene nicht verschieben darf.
   */
  private readonly nr = new Map<number, number>();
  /** Die letzte Laufnummer je Sitz, die dieses Gerät vergeben hat (`zuletztVonHier`). */
  private readonly eigeneNr = new Map<number, number>();
  /** Eigene Eingaben, die noch nicht in der Liste des Servers stehen. */
  private unterwegs: { readonly sitz: number; readonly nr: number }[] = [];
  /** Die letzte hinausgegangene Meldung und wann das war. */
  private gemeldet: { readonly meldung: BroCookedMeldung; readonly um: number } | null = null;
  /** Seit wann die Leitung steht; null = sie steht nicht. */
  private offenAb: number | null = null;
  /** Aus der letzten Sicht: der eigene Sitz (-1 = Zuschauer), die Meldungen, wer gegangen ist. */
  private sitz = -1;
  private meldungen: BroCookedSicht['meldungen'] = {};
  private weg: ReadonlySet<number> = new Set();
  /** Der Ausgang steht oder die Plattform hat abgebrochen: Zu melden ist nichts mehr. */
  private vorbei = false;

  constructor(umgebung: NetzUmgebung) {
    this.umg = umgebung;
  }

  /**
   * Eine neue Sicht vom Server. Baut den Kern beim ersten Mal auf, reicht
   * danach nur den Zuwachs hinein.
   *
   * Ein gewechseltes Saatkorn heißt: neue Partie am selben Tisch (noch
   * einmal). Dann wird der Kern neu gebaut, sonst liefe die zweite Runde in
   * der ersten weiter.
   *
   * `sitz` ist der eigene Platz (-1 = Zuschauer, der meldet nie), `beendet`
   * das Ende aus Sicht der Plattform.
   */
  nimmSicht(sicht: BroCookedSicht, sitz = 0, beendet = false): void {
    const kopf: Kopf = {
      saat: sicht.saat,
      sitze: sicht.sitze,
      runden: sicht.runden,
      kuechen: [...sicht.kuechen],
      rundeTakte: sicht.rundeTakte,
      botSitze: [...sicht.botSitze],
      vorlauf: sicht.vorlauf,
    };
    this.taktMs = sicht.taktMs > 0 ? sicht.taktMs : 50;
    if (this.gs === null || this.kopf === null || !gleicherKopf(this.kopf, kopf)) {
      this.baueAuf(kopf);
    }
    // Diese Angaben sind in jeder Sicht vollständig, auch in einer mit Lücke.
    this.sitz = sitz;
    this.meldungen = sicht.meldungen;
    this.weg = new Set(sicht.ausstiege.map((a) => a.sitz));
    this.vorbei = beendet || sicht.ausgang !== null;

    /*
     * Die Sicht bringt den Zuwachs ab `abIndex`. Fehlt uns etwas davor (ein
     * verpasstes Paket, ein Neuaufbau), ist die eigene Liste unvollständig —
     * dann hilft nur, beim nächsten Mal wieder bei null anzufangen. Nichts
     * halb einzupflegen ist wichtiger als schnell zu sein: Eine Lücke in der
     * Eingabeliste ist eine andere Partie.
     */
    if (sicht.abIndex > this.eingaben.length) return;
    const neue = sicht.eingaben.slice(Math.max(0, this.eingaben.length - sicht.abIndex));
    if (neue.length > 0) this.eingaben = [...this.eingaben, ...neue];

    const gs = this.gs;
    if (gs === null) return;
    const einstieg = this.gereicht === 0 && !this.uhrLaeuft;
    for (let i = this.gereicht; i < this.eingaben.length; i += 1) {
      const e = this.eingaben[i];
      gs.fuegeHinzu(alsEreignis(e));
      this.nr.set(e.sitz, Math.max(this.nr.get(e.sitz) ?? 0, e.nr));
      this.spaetester = Math.max(this.spaetester, e.takt);
      this.bestaetige(e.sitz, e.nr);
    }
    this.gereicht = this.eingaben.length;
    // Nach dem Neuladen gilt das Bisherige als eigenes: Was vorher gehalten
    // wurde, hält niemand mehr, und der Koch liefe sonst weiter.
    if (einstieg) for (const [s, nr] of this.nr) this.eigeneNr.set(s, nr);
    // Ein Griff vor dem ersten Bild gilt für jetzt, nicht für den Anpfiff.
    if (!this.uhrLaeuft) this.ziel = Math.min(this.spaetester, this.endTakt());

    /*
     * Ein Ausstieg geht als EREIGNIS in den Kern, nicht als Griff an den
     * lebenden Zustand. Zwei Gründe, beide still: Ein späterer Rücksprung
     * stellte einen Schnappschuss wieder her, in dem der Koch noch aktiv ist
     * — der Ausstieg wäre weg. Und beim Rundenwechsel entsteht eine NEUE
     * Küche, in der ein gesetztes `aktiv = false` ohnehin nicht mehr stünde.
     * Beides führt dazu, dass auf einem Gerät ein Geist weiterkocht.
     *
     * Den Takt trägt das Modul nicht mit; es merkt sich die Stelle in der
     * Eingabeliste (`abEingabe`). Der Takt der letzten Eingabe davor ist auf
     * jedem Gerät derselbe — und genau das zählt.
     */
    for (let i = this.ausstiege; i < sicht.ausstiege.length; i += 1) {
      const a = sicht.ausstiege[i];
      // Wer schon gemeldet hat, hat zu Ende gekocht: Sein Gehen nach der Partie
      // darf ihr Ergebnis auf den anderen Geräten nicht mehr ändern.
      if (sicht.meldungen[a.sitz] !== undefined) continue;
      const davor = this.eingaben[a.abEingabe - 1];
      gs.fuegeHinzu({
        takt: davor?.takt ?? 0,
        sitz: a.sitz,
        nr: AUSSTIEG_NR,
        art: 'ausstieg',
      });
    }
    this.ausstiege = sicht.ausstiege.length;
  }

  /**
   * Rechnet bis zur Wanduhr vor und gibt den Stand zurück.
   *
   * Der Nullpunkt der Uhr wird beim ERSTEN Aufruf gesetzt, nicht beim
   * Aufbau: Zwischen „Sicht da" und „erstes Bild" liegt das Laden der
   * Schriften und der Leinwand, und diese Zeit gehört nicht in die Partie.
   *
   * Läuft die Partie schon (neu geladen, weitergespielt), beginnt die Uhr
   * beim spätesten bekannten Takt: Ab null gälte jede eigene Eingabe für
   * längst Gekochtes, und alle anderen Geräte müssten dafür zurückspulen.
   */
  takte(): Lauf | null {
    const gs = this.gs;
    if (gs === null) return null;
    const jetzt = this.umg.jetzt();
    if (!this.uhrLaeuft) {
      this.t0 = jetzt - Math.min(this.spaetester, this.endTakt()) * this.taktMs;
      this.uhrLaeuft = true;
    }
    this.ziel = Math.floor((jetzt - this.t0) / this.taktMs);
    gs.rechneBis(this.ziel);
    return gs.stand();
  }

  /**
   * Der Takt, für den eine Eingabe jetzt gilt.
   *
   * Holt der Kern noch auf (er rechnet je Bild nur ein Häppchen), ist das
   * sein Ziel und nicht sein Zwischenstand, der Minuten zurückliegen kann.
   */
  takt(): number {
    return this.gs === null ? 0 : Math.max(this.gs.takt, this.ziel);
  }

  stand(): Lauf | null {
    return this.gs === null ? null : this.gs.stand();
  }

  /** Der Tisch ist zu, auch wenn die letzte Sicht es noch nicht sagt: Zu melden ist nichts mehr. */
  beende(): void {
    this.vorbei = true;
  }

  /** Hat das erste Bild die Uhr schon gestartet? */
  get laeuft(): boolean {
    return this.uhrLaeuft;
  }

  kern(): Gleichschritt | null {
    return this.gs;
  }

  /**
   * Eine eigene Eingabe: erst in den eigenen Kern (damit die Küche sofort
   * reagiert), dann auf die Leitung. Andersherum hinge jeder Schritt an der
   * Antwortzeit des Servers — am Handy sind das im Zug auch mal 400 ms.
   *
   * Nach dem letzten Küchentakt geht nichts mehr hinaus: Es änderte nichts,
   * und die Meldung wartete auf seine Bestätigung.
   */
  eigene(sitz: number, art: Ereignis['art'], zusatz: { dx?: number; dy?: number; an?: boolean } = {}): void {
    const gs = this.gs;
    if (gs === null) return;
    const takt = this.takt();
    if (takt >= this.fertigTakt()) return;
    const nr = (this.nr.get(sitz) ?? 0) + 1;
    this.nr.set(sitz, nr);
    this.eigeneNr.set(sitz, nr);
    const e: Ereignis = { takt, sitz, nr, art, ...zusatz };
    gs.fuegeHinzu(e);
    this.unterwegs.push({ sitz, nr });
    this.umg.sende({
      art: 'eingabe',
      eingabe:
        art === 'richtung'
          ? { takt, nr: e.nr, art: 'richtung', dx: zusatz.dx ?? 0, dy: zusatz.dy ?? 0 }
          : art === 'werken'
            ? { takt, nr: e.nr, art: 'werken', an: zusatz.an === true }
            : art === 'spurt'
              ? { takt, nr: e.nr, art: 'spurt' }
              : { takt, nr: e.nr, art: 'greifen' },
    });
  }

  /**
   * Kam die jüngste Eingabe dieses Sitzes von diesem Gerät? Wer mit demselben
   * Konto an zwei Geräten sitzt, lenkt denselben Koch von beiden.
   */
  zuletztVonHier(sitz: number): boolean {
    return this.nr.get(sitz) === this.eigeneNr.get(sitz);
  }

  /**
   * Steht das Ergebnis fest? Mit anderen Menschen am Tisch erst nach dem
   * Nachlauf: Bis dahin können noch Eingaben von ihnen eintreffen.
   */
  reif(): boolean {
    if (this.gs === null || !this.gs.stand().fertig) return false;
    return !this.andereMenschen() || this.takt() >= this.fertigTakt() + NACHLAUF_TAKTE;
  }

  /**
   * Ist die Partie durch, und der Server kennt das eigene Ergebnis noch nicht
   * (oder ein altes)? Alt ist auch eines, das gleich lautet, aber ohne die
   * letzten Eingaben gerechnet wurde: Der Server wartet dann auf ein neues.
   */
  meldungFehlt(): boolean {
    const gs = this.gs;
    if (gs === null || this.takt() < this.fertigTakt()) return false;
    if (this.sitz < 0 || this.vorbei || this.weg.has(this.sitz)) return false;
    const liegt: BroCookedMeldung | undefined = this.meldungen[this.sitz];
    return (
      liegt === undefined ||
      liegt.pruef !== gs.pruefsumme() ||
      liegt.punkte !== gs.punkteGesamt() ||
      (liegt.stand !== undefined && liegt.stand < this.gereicht)
    );
  }

  /**
   * Meldet das Ergebnis, sobald es feststeht, und wiederholt es, bis es in der
   * Sicht steht. Ändert eine verspätete Eingabe es noch, geht das neue hinaus.
   * Der Bildschirm darf das in jedem Bild rufen; true = eben gesendet.
   *
   * Jedes Gerät meldet seines; der Server nimmt die Mehrheit und nennt den
   * Ausgang strittig, wenn sie auseinandergehen (`partie.ts` im Modul).
   */
  meldeErgebnis(leitungOffen = true): boolean {
    const jetzt = this.umg.jetzt();
    if (!leitungOffen) {
      this.offenAb = null;
      return false;
    }
    this.offenAb ??= jetzt;
    const gs = this.gs;
    if (gs === null || !this.reif() || !this.meldungFehlt()) return false;
    if (this.unterwegs.length > 0 && this.andereMenschen()) {
      // Nach einem Abriss reicht `useTable` Liegengebliebenes erst nach.
      if (jetzt - this.offenAb < BESTAETIGUNG_MS) return false;
      for (const u of this.unterwegs) gs.entferne(u.sitz, u.nr);
      this.unterwegs = [];
      // Erst neu rechnen, dann melden.
      if (!gs.stand().fertig) return false;
    }
    const meldung: BroCookedMeldung = {
      punkte: gs.punkteGesamt(),
      sterne: gs.sterneListe(),
      pruef: gs.pruefsumme(),
      stand: this.gereicht,
    };
    const alt = this.gemeldet;
    if (
      alt !== null &&
      alt.meldung.pruef === meldung.pruef &&
      alt.meldung.punkte === meldung.punkte &&
      alt.meldung.stand === meldung.stand &&
      jetzt - alt.um < NACHMELDE_MS
    ) {
      return false;
    }
    this.gemeldet = { meldung, um: jetzt };
    this.umg.sende({ art: 'ergebnis', meldung });
    return true;
  }

  /**
   * Eine Eingabe steht in der Liste des Servers. Alle früheren desselben
   * Sitzes, die noch unterwegs sind, kamen also nie an: Die Leitung hält die
   * Reihenfolge. Sie müssen aus dem eigenen Kern, sonst kocht er für sich.
   * Gegen Bots rechnet kein zweites Gerät mit, da bleibt alles, wie es war.
   */
  private bestaetige(sitz: number, nr: number): void {
    if (this.unterwegs.length === 0) return;
    if (this.andereMenschen()) {
      for (const u of this.unterwegs) {
        if (u.sitz === sitz && u.nr < nr) this.gs?.entferne(u.sitz, u.nr);
      }
    }
    this.unterwegs = this.unterwegs.filter((u) => u.sitz !== sitz || u.nr > nr);
  }

  /** Kocht außer mir noch ein Mensch mit, der nicht gegangen ist? */
  private andereMenschen(): boolean {
    const k = this.kopf;
    if (k === null) return false;
    for (let s = 0; s < k.sitze; s += 1) {
      if (s !== this.sitz && !k.botSitze.includes(s) && !this.weg.has(s)) return true;
    }
    return false;
  }

  /** Der letzte Küchentakt ist gerechnet; danach kommt nur noch die Schaupause. */
  private fertigTakt(): number {
    return this.endTakt() - PAUSE_TAKTE;
  }

  /** Hier ist die Partie spätestens vorbei. Weiter zieht kein Takt von der Leitung die Uhr vor. */
  private endTakt(): number {
    const k = this.kopf;
    return k === null ? 0 : k.vorlauf + k.runden * (k.rundeTakte + PAUSE_TAKTE);
  }

  private baueAuf(kopf: Kopf): void {
    this.neuaufbauten += 1;
    this.kopf = kopf;
    this.gs = new Gleichschritt({
      saat: kopf.saat,
      sitze: kopf.sitze,
      runden: kopf.runden,
      kuechen: kopf.kuechen,
      rundeTakte: kopf.rundeTakte,
      botSitze: kopf.botSitze,
      vorlauf: kopf.vorlauf,
    });
    this.eingaben = [];
    this.gereicht = 0;
    this.ausstiege = 0;
    this.ziel = 0;
    this.spaetester = 0;
    this.uhrLaeuft = false;
    this.unterwegs = [];
    this.gemeldet = null;
  }
}

function gleicherKopf(a: Kopf, b: Kopf): boolean {
  return (
    a.saat === b.saat &&
    a.sitze === b.sitze &&
    a.runden === b.runden &&
    a.rundeTakte === b.rundeTakte &&
    a.vorlauf === b.vorlauf &&
    a.kuechen.join(',') === b.kuechen.join(',') &&
    a.botSitze.join(',') === b.botSitze.join(',')
  );
}

function alsEreignis(e: BroCookedSicht['eingaben'][number]): Ereignis {
  switch (e.art) {
    case 'richtung':
      return { takt: e.takt, sitz: e.sitz, nr: e.nr, art: 'richtung', dx: e.dx, dy: e.dy };
    case 'werken':
      return { takt: e.takt, sitz: e.sitz, nr: e.nr, art: 'werken', an: e.an };
    case 'spurt':
      return { takt: e.takt, sitz: e.sitz, nr: e.nr, art: 'spurt' };
    default:
      return { takt: e.takt, sitz: e.sitz, nr: e.nr, art: 'greifen' };
  }
}
