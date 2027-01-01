/**
 * Was das Gerät beim Knacken schon zeigt, bevor der Server geantwortet hat. Die Aufgabe kommt vollständig aufs Gerät: Auf einer Kopie
 * davon laufen dieselben Regeln wie im Server (schuhkarton-kern/jagd/knack). Dazu kommen die eigenen Züge, die er noch nicht
 * beantwortet hat, jeder zu seiner Zeit (`um`), und danach alles, was bis jetzt von allein geschieht. Sobald die Sicht die Nummer eines
 * Zugs als verbraucht meldet, steckt er in ihrer Aufgabe oder war abgelehnt; so oder so fällt er hier weg.
 *
 * Reine Rechnung: `zeit` ist immer die Serverzeit, wie sie gerade auf der Karte steht, `um` in jedem Zug ebenso. Die Sicht wird nie verändert.
 */
import { anteil, fehlerZeit, knackSchritt, knackZug, type Knackurteil } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import type { KnackSicht, KnackZug, Knackaufgabe, Seite, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACKEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { PUNKTE_HOECHSTENS } from '@brauweg/schuhkarton-kern/jagd/protokoll';

/** So lange nimmt ein neues Spiel nichts an: Der letzte schnelle Tipper für das vorige träfe sonst schon das nächste. */
export const ANLAUF = 0.25;
/** Antwortet der Server so lange nicht, ist der Zug verloren, und die Vermutung fällt weg. */
const VERLOREN = 1.5;
/** Ein Finger, der zieht, schickt höchstens so oft. Auf dem eigenen Bildschirm gilt jeder Punkt trotzdem sofort. */
export const SENDETAKT = 1 / 12;
/** An der Kurbel seltener: Jeder ihrer Züge bewegt auch Riegel und Schieber, und das geht an alle hinaus. Der Stand ist ohnehin immer der ganze. */
export const KURBELTAKT = 1 / 6;
const sendetakt = (zug: Sammelzug | null): number => (zug?.spiel === 'kurbeln' ? KURBELTAKT : SENDETAKT);
/** So oft geht derselbe Stand noch einmal hinaus, wenn der Finger nur liegt: So erfährt der Server ohne Umweg, dass es dabei blieb. */
export const LEBENSZEICHEN = 0.25;
/** Ist etwas ohne Zug geschehen (es klickt, der Schlüssel fällt), fragt das Gerät so oft nach, bis der Server es auch so sieht. */
const NACHHAKEN = 0.1;
/** Die Sicht rundet auf Tausendstel. */
const RUNDUNG = 0.001;

/** Woran gearbeitet wird, mit dem, was daran schon geschafft ist. */
export interface Knackstelle {
  knack: KnackSicht;
  /** Wie viele Schlösser daran hängen und wie viele schon auf sind. */
  riegel: number;
  auf: number;
  /** Am jetzigen Schloss, 0 bis 1, von allen zusammen. */
  fortschritt: number;
}
export function knackstelle(s: Sicht): Knackstelle | null {
  const { knack } = s.ich;
  if (!knack) return null;
  // Eine Pflanze hat keine Schlösser.
  if (knack.ziel.art === 'pflanze') return { knack, riegel: 0, auf: 0, fortschritt: 0 };
  const { ziel } = knack, { riegel, auf, fortschritt } = ziel.art === 'terrarium' ? s.terrarium : (ziel.art === 'kasten' ? s.kaesten : s.durchgaenge)[ziel.nr]!;
  return { knack, riegel, auf, fortschritt };
}

export interface Knackbild<A extends Knackaufgabe = Knackaufgabe> {
  aufgabe: A;
  /** Der Riegel samt dem, was der Server von der eigenen Arbeit noch nicht weiß. */
  fortschritt: number;
  /** Ein Fehler: Das Spiel nimmt gerade nichts an. */
  gesperrt: boolean;
  /** Der eigene Teil ist geschafft. */
  fertig: boolean;
}
export type Regung = 'gut' | 'fehler' | null;
/** Spiele, bei denen der Finger liegen bleibt: Mehrere ihrer Züge gehen zusammen hinaus. */
const SAMMELT = ['wischen', 'draht', 'tresor', 'trennen', 'knoten', 'welle', 'schatten', 'schnitt', 'haken', 'gloeckchen', 'kurbeln'] as const;
export type Sammelzug = Extract<KnackZug, { spiel: (typeof SAMMELT)[number] }>;
export const sammelt = (zug: KnackZug): zug is Sammelzug => SAMMELT.some((s) => s === zug.spiel);
/** Wo etwas eingestellt wird und jetzt gerade stimmt: der Zug, der sagt, dass es dabei bleibt. Ebenso, wo das Ergebnis noch kurz zu sehen ist, bevor es aufgeht: Der Zug fragt nur nach. Haken und Glöckchen laufen von allein weiter, aber nicht, bevor man sie anfasst. */
function bleibt(a: Knackaufgabe, um: number, geschehen: boolean): KnackZug | null {
  if (a.art === 'kippkasten') return a.rausUm === null ? null : { spiel: 'kippkasten', dreh: null, um };
  if (a.art === 'halbieren') return a.geteilt < a.kleckse.length ? null : { spiel: 'halbieren', strich: null, um };
  if (a.art === 'haken') return a.ab === null && !geschehen ? null : { spiel: 'haken', ziel: a.ziel, um };
  if (a.art === 'gloeckchen') return a.ab === null && !geschehen ? null : { spiel: 'gloeckchen', neigung: a.neigung, um };
  if (!('drinSeit' in a) || a.drinSeit === null) return null;
  switch (a.art) {
    case 'tresor': return { spiel: 'tresor', stand: a.stand, um };
    case 'trennen': return { spiel: 'trennen', gewichte: a.gewichte, um };
    case 'knoten': return { spiel: 'knoten', nr: 0, ort: a.knoepfe[0]!, um };
    case 'welle': return { spiel: 'welle', ...a.hier, um };
    case 'schatten': return { spiel: 'schatten', nr: 0, ort: a.dinge[0]!.ort, um };
  }
}

interface Offen { nr: number; zug: KnackZug; zeit: number }
interface Voraus { aufgabe: Knackaufgabe; /** Wann darin ein Fehler geschah, den die Sicht noch nicht kennt. */ fehler: number | null }

export class Knackbuch {
  /** Woran gerade gespielt wird: Ziel, Riegel und Art. Eine andere Kennung ist ein neues Spiel. */
  spiel = '';
  private stelle: Knackstelle | null = null;
  private offen: Offen[] = [];
  /** Gilt hier schon, geht aber erst mit dem nächsten Sendetakt hinaus. */
  private puffer: Sammelzug | null = null;
  private gesendet = -Infinity;
  private ab = 0;
  /** Ein Fehler, der schon gezeigt ist, bevor der Server ihn gemeldet hat. */
  private vermutet: number | null = null;
  private gefeiert = false;
  /** Ein Fehler, den nur der Server gesehen hat; das nächste Bild zeigt ihn. */
  private nachricht: Regung = null;
  private druck: Seite | null = null;
  private feilt = false;
  private giesst = false;
  /** In einem Bild fragen mehrere kurz nacheinander. */
  private merk: { zeit: number; voraus: Voraus } | null = null;

  /** `schicke` sendet den Zug und gibt seine Nummer zurück. */
  constructor(private readonly schicke: (zug: KnackZug) => number) {}

  sicht(stelle: Knackstelle, zeit: number): void {
    const { ziel, aufgabe, nr, gesperrtBis } = stelle.knack, alt = this.stelle?.knack, spiel = `${ziel.art} ${ziel.nr} ${stelle.auf} ${aufgabe.art}`;
    // Im Takt, in dem der Riegel aufspringt, steht noch die gelöste Aufgabe da. Das ist kein neues Spiel, sondern das Ende des alten.
    const geloest = alt?.ziel.art === ziel.art && alt.ziel.nr === ziel.nr && alt.aufgabe.art === aufgabe.art && anteil(aufgabe) >= 1;
    if (spiel !== this.spiel && !geloest) {
      Object.assign(this, { spiel, ab: zeit + ANLAUF, offen: [], puffer: null, vermutet: null, gefeiert: false, nachricht: null, druck: null, feilt: false, giesst: false });
    } else if (alt && gesperrtBis > alt.gesperrtBis && this.vermutet === null) this.nachricht = 'fehler';
    // Eine eigene Kopie: In der Übung läuft die Aufgabe unter der Sicht weiter.
    this.stelle = { ...stelle, knack: { ...stelle.knack, aufgabe: structuredClone(aufgabe) } };
    this.offen = this.offen.filter((o) => o.nr > nr && zeit - o.zeit < VERLOREN);
    this.merk = null;
  }

  private voraus(zeit: number): Voraus {
    if (this.merk && zeit >= this.merk.zeit && zeit - this.merk.zeit < RUNDUNG) return this.merk.voraus;
    const voraus: Voraus = { aufgabe: structuredClone(this.stelle!.knack.aufgabe), fehler: null }, { aufgabe } = voraus;
    const spiele = (zug: KnackZug): void => { if (knackZug(aufgabe, zug, zug.um) === 'falsch') voraus.fehler = fehlerZeit(aufgabe, zug.um); };
    for (const { zug } of this.offen) spiele(zug);
    if (this.puffer) spiele(this.puffer);
    // Nach einem Sturz rechnet der Kern erst beim nächsten Mal weiter.
    while (knackSchritt(aufgabe, zeit) === 'falsch') voraus.fehler = fehlerZeit(aufgabe, zeit);
    this.merk = { zeit, voraus };
    return voraus;
  }

  bild(zeit: number): Knackbild | null {
    if (!this.stelle) return null;
    const { knack, fortschritt } = this.stelle, { aufgabe, fehler } = this.voraus(zeit), n = anteil(aufgabe);
    return {
      aufgabe, fortschritt: Math.min(1, fortschritt + n - anteil(knack.aufgabe)), fertig: n >= 1,
      gesperrt: zeit < Math.max(knack.gesperrtBis, fehler === null ? 0 : fehler + KNACKEN.sperre) + RUNDUNG,
    };
  }

  /** Zählt ein Zug jetzt? */
  frei(zeit: number): boolean { const b = this.bild(zeit); return b !== null && !b.gesperrt && !b.fertig && zeit >= this.ab; }

  /** Ein Zug, der sofort hinausgeht. */
  zug(zug: KnackZug, zeit: number): Regung {
    const vorher = this.schritt(zeit);
    if (!this.frei(zeit)) return vorher;
    this.leere(zeit);
    const regung = this.beurteile(zug, zeit);
    this.sende(zug, zeit);
    return regung ?? vorher;
  }

  /** Ein Stück Weg des Fingers: gilt hier sofort und geht mit dem nächsten Sendetakt hinaus, sein letztes Stück und jeder Fehler gleich. */
  sammle(zug: Sammelzug, zeit: number): Regung {
    const vorher = this.schritt(zeit);
    if (!this.frei(zeit)) return vorher;
    const regung = this.beurteile(zug, zeit), p = this.puffer;
    // Wo ein Weg zählt, hängt sich das neue Stück an; wo nur der Stand zählt, ersetzt der neue den alten.
    if (p && 'punkte' in p && 'punkte' in zug) {
      if (p.punkte.length + zug.punkte.length > 2 * PUNKTE_HOECHSTENS || (zug.spiel === 'wischen' && zug.neu)) { this.leere(zeit); this.puffer = zug; }
      else this.puffer = { ...p, punkte: [...p.punkte, ...zug.punkte], um: zug.um };
    } else {
      // Ein anderer Knopf ersetzt den vorigen nicht: Der stünde beim Server noch, wo er war.
      if (p && 'nr' in p && 'nr' in zug && p.nr !== zug.nr) this.leere(zeit);
      this.puffer = zug;
    }
    this.merk = null;
    if (regung || zeit - this.gesendet >= sendetakt(zug)) this.leere(zeit);
    return regung ?? vorher;
  }
  /** Der Finger ist weg oder etwas anderes kommt: Was noch wartet, geht jetzt. */
  leere(zeit: number): void {
    const { puffer } = this;
    if (puffer) { this.puffer = null; this.sende(puffer, zeit); }
  }

  /** In jedem Bild: schickt, was fällig ist, und meldet, was ohne eigenen Zug geschah, jedes genau einmal. */
  schritt(zeit: number): Regung {
    if (!this.stelle) return null;
    if (zeit - this.gesendet >= sendetakt(this.puffer)) this.leere(zeit);
    const { aufgabe, fehler } = this.voraus(zeit), fertig = anteil(aufgabe) >= 1;
    let regung = this.nachricht;
    this.nachricht = null;
    // Kommt derselbe Sturz nach der nächsten Sicht einen Schritt früher oder später heraus, ist es immer noch derselbe.
    if (fehler === null) this.vermutet = null;
    else if (this.vermutet === null || fehler > this.vermutet + KNACKEN.sperre / 2) { this.vermutet = fehler; regung = 'fehler'; }
    if (!fertig) this.gefeiert = false;
    else if (!this.gefeiert) { this.gefeiert = true; regung = 'gut'; }
    this.melde(aufgabe, zeit, regung !== null, fertig, fehler !== null);
    return regung;
  }

  /** Die Wippe, der Käfer, die Gießkanne und alles, was man einstellt, laufen weiter, während der Finger nur liegt. Diese Züge ändern hier nichts und müssen nicht nachgespielt werden. */
  private melde(a: Knackaufgabe, zeit: number, eben: boolean, fertig: boolean, gestuerzt: boolean): void {
    // Weiß der Server vom Sturz noch nichts, bleibt es bei dem Druck davor: Ein anderer könnte ihn dort verhindern.
    const geschehen = fertig || gestuerzt, zug = a.art === 'wippe' ? { spiel: 'wippe' as const, druck: gestuerzt ? this.druck : a.druck, um: zeit }
      : a.art === 'kaefer' ? { spiel: 'kaefer' as const, feilt: gestuerzt ? this.feilt : a.feilt, um: zeit }
      : a.art === 'giessen' ? { spiel: 'giessen' as const, giesst: gestuerzt ? this.giesst : a.giesst, um: zeit } : bleibt(a, zeit, geschehen);
    if (!zug) return;
    if (geschehen ? !eben && zeit - this.gesendet < NACHHAKEN : zeit - this.gesendet < LEBENSZEICHEN || !this.frei(zeit)) return;
    this.leere(zeit);
    this.schicke(zug);
    this.gesendet = zeit;
  }

  private beurteile(zug: KnackZug, zeit: number): Regung {
    const { aufgabe } = this.voraus(zeit), urteil: Knackurteil = knackZug(aufgabe, zug, zug.um);
    this.merk = null;
    if (urteil === 'falsch') { this.vermutet = fehlerZeit(aufgabe, zug.um); return 'fehler'; }
    if (urteil !== 'gut') return null;
    this.gefeiert = anteil(aufgabe) >= 1;
    return 'gut';
  }
  private sende(zug: KnackZug, zeit: number): void {
    if (zug.spiel === 'wippe') this.druck = zug.druck;
    if (zug.spiel === 'kaefer') this.feilt = zug.feilt;
    if (zug.spiel === 'giessen') this.giesst = zug.giesst;
    this.offen.push({ nr: this.schicke(zug), zug, zeit });
    this.gesendet = zeit;
    this.merk = null;
  }
}
