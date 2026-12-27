/**
 * Was das Gerät beim Knacken schon zeigt, bevor der Server geantwortet hat. Jeder Zug wird sofort nach denselben Regeln beurteilt, die
 * auch der Server benutzt (schuhkarton-kern/jagd/knackspiele). Sobald die Sicht seine Nummer als verbraucht meldet, zählt nur noch die
 * Sicht. Reine Rechnung: `zeit` ist immer die Serverzeit, wie sie gerade auf dem Bildschirm steht.
 *
 * Eines kann das Gerät nicht wissen: Was nach einem Treffer im Schloss, nach einer Schraube oder nach dem letzten Pfeil kommt, lost der
 * Server aus. Bis dahin steht `wartet` da, und das Spiel zeigt den Treffer, statt etwas zu erfinden.
 */
import { drehung, knackZug, type Knackurteil } from '@brauweg/schuhkarton-kern/jagd/knackspiele';
import type { KnackSicht, KnackZug, Knackaufgabe, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE, KNACK, KNACKEN } from '@brauweg/schuhkarton-kern/jagd/werte';

/** So lange nimmt ein neues Spiel nichts an: Der letzte schnelle Tipper für das vorige träfe sonst schon das nächste. */
export const ANLAUF = 0.25;
/** Antwortet der Server so lange nicht, ist der Zug verloren, und die Vermutung fällt weg. */
const VERLOREN = 1.5;

/** Woran gearbeitet wird, mit dem, was daran schon geschafft ist. */
export interface Knackstelle {
  knack: KnackSicht;
  /** Wie viele Schlösser daran hängen und wie viele schon auf sind; am Glas keine. */
  riegel: number;
  auf: number;
  /** Am jetzigen Schloss oder am Glas, 0 bis 1, von allen zusammen. */
  fortschritt: number;
}
export function knackstelle(s: Sicht): Knackstelle | null {
  const { knack } = s.ich;
  if (!knack) return null;
  if (knack.ziel.art === 'glas') return { knack, riegel: 0, auf: 0, fortschritt: s.glaeser.find((g) => g.nr === knack.ziel.nr)?.fortschritt ?? 0 };
  const { riegel, auf, fortschritt } = (knack.ziel.art === 'kasten' ? s.kaesten : s.durchgaenge)[knack.ziel.nr]!;
  return { knack, riegel, auf, fortschritt };
}

export interface Knackbild {
  aufgabe: Knackaufgabe;
  fortschritt: number;
  /** Ein Fehler: Das Spiel nimmt gerade nichts an. */
  gesperrt: boolean;
  /** Getroffen; wie es weitergeht, weiß erst der Server. */
  wartet: boolean;
}
export type Regung = 'gut' | 'fehler' | null;

interface Offen { nr: number; zug: KnackZug; zeit: number }

export class Knackbuch {
  private stelle: Knackstelle | null = null;
  private offen: Offen[] = [];
  private spiel = '';
  private ab = 0;
  private sperreBis = 0;

  /** `schicke` sendet den Zug und gibt seine Nummer zurück. */
  constructor(private readonly schicke: (zug: KnackZug) => number) {}

  sicht(stelle: Knackstelle, zeit: number): void {
    const { knack } = stelle, spiel = `${knack.ziel.art} ${knack.ziel.nr} ${stelle.auf} ${knack.aufgabe.art}`;
    if (spiel !== this.spiel) {
      this.spiel = spiel;
      this.ab = zeit + ANLAUF;
      this.offen = [];
    }
    this.stelle = stelle;
    const vorher = this.offen.length;
    this.offen = this.offen.filter((o) => o.nr > knack.nr && zeit - o.zeit < VERLOREN);
    // Was der Server entschieden hat, gilt: War es für ihn kein Fehler, ist auch die Sperre wieder weg.
    if (this.offen.length < vorher) this.sperreBis = 0;
  }

  private voraus(): { aufgabe: Knackaufgabe; gut: number; wartet: boolean; letztes: Knackurteil } {
    const a = this.stelle!.knack.aufgabe, aufgabe: Knackaufgabe = a.art === 'pfeile' ? { ...a, folge: [...a.folge] } : { ...a };
    let gut = 0, wartet = false, letztes: Knackurteil = 'nichts';
    for (const { zug } of this.offen) {
      letztes = knackZug(aufgabe, zug, 'um' in zug ? zug.um : 0, () => 0.5);
      if (letztes !== 'gut') continue;
      gut++;
      wartet ||= aufgabe.art === 'schloss' || aufgabe.art === 'schraube' || (aufgabe.art === 'pfeile' && aufgabe.stelle === 0);
    }
    return { aufgabe, gut, wartet, letztes };
  }

  bild(zeit: number): Knackbild | null {
    if (!this.stelle) return null;
    const { knack, fortschritt } = this.stelle, { aufgabe, gut, wartet } = this.voraus();
    const schritt = knack.ziel.art === 'glas' ? 1 / GLASWERTE.zuege : 1 / KNACK[aufgabe.art].schritte;
    return {
      // Nach einem Treffer bleibt stehen, was man getroffen hat.
      aufgabe: wartet ? knack.aufgabe : aufgabe,
      fortschritt: Math.min(1, fortschritt + gut * schritt), gesperrt: zeit < Math.max(this.sperreBis, knack.gesperrtBis), wartet,
    };
  }

  /** Darf jetzt gedrückt werden? */
  frei(zeit: number): boolean { const b = this.bild(zeit); return b !== null && !b.gesperrt && !b.wartet && zeit >= this.ab; }

  zug(zug: KnackZug, zeit: number): Regung {
    if (!this.frei(zeit)) return null;
    this.offen.push({ nr: this.schicke(zug), zug, zeit });
    const { letztes } = this.voraus();
    if (letztes === 'falsch') { this.sperreBis = zeit + KNACKEN.sperre; return 'fehler'; }
    return letztes === 'gut' ? 'gut' : null;
  }

  /** In jedem Bild: Eine überdrehte Schraube lässt das Gerät selbst los, sonst drehte sie auf dem Bildschirm weiter. */
  schritt(zeit: number): Regung {
    const a = this.bild(zeit)?.aufgabe;
    return a?.art === 'schraube' && a.haeltSeit !== null && drehung(a, zeit) >= 1 ? this.zug({ spiel: 'schraube', haelt: false, um: zeit }, zeit) : null;
  }
}
