/**
 * Was das Gerät schon zeigt, bevor der Server geantwortet hat. Jeder Zug bekommt hier seine Nummer und ein vorläufiges Urteil,
 * gefällt von denselben Regeln, die auch der Server benutzt (schuhkarton-kern/jagd/spiele). Sobald die Sicht die Nummer als
 * verbraucht meldet, zählt nur noch die Sicht. Reine Rechnung: Die Uhr des Geräts kommt immer als Zahl (Sekunden) herein.
 * Spiele, deren ganze Aufgabe schon hier liegt, haben ein eigenes Buch (vorausbuch.ts), das genauer rechnet.
 */
import type { PflichtSicht, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL, WEG } from '@brauweg/schuhkarton-kern/jagd/werte';
import type { Urteil } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import { DORNENTEILE, dornenstand } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/dornen';
import { gefroren } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/frost';

type Eigen = NonNullable<PflichtSicht['eigen']>;

/** Der Server rundet auf seinen Takt; um so viel später erst gilt eine Sperre oder ein Mindestabstand auch dort als vorbei. */
export const LUFT = 0.06;
/** Antwortet der Server so lange nicht auf einen Zug, ist er verloren, und die Vermutung fällt weg. */
export const VERLOREN = 1.5;

/** Geschafft und insgesamt nötig, als Punkte gezählt. */
export function fortschritt(a: SpielSicht): { stand: number; anzahl: number } {
  switch (a.art) {
    case 'kessel': return { stand: a.voll, anzahl: a.anzahl };
    case 'fliege': return { stand: a.runde, anzahl: a.anzahl };
    case 'suppe': return { stand: Math.floor(a.runden + 1e-6), anzahl: a.anzahl };
    case 'kabel': return { stand: a.verbunden.filter((v) => v !== null).length, anzahl: a.kabel.length };
    case 'socken': return { stand: a.socken.filter((s) => s.weg).length / 2, anzahl: Math.floor(a.socken.length / 2) };
    case 'rohr': return { stand: a.voll, anzahl: a.teile.length };
    case 'muell': return { stand: a.getan, anzahl: a.stuecke.length };
    case 'katze': return { stand: a.treffer, anzahl: a.naepfe.length };
    // Durchhalten lässt sich nicht zählen: Das Spiel hat dafür eine eigene Zeitleiste.
    case 'teller': return { stand: 0, anzahl: 0 };
    case 'buecher': return { stand: a.gefangen, anzahl: SPIEL.buecher.anzahl };
    case 'lampe': return { stand: a.drin.filter(Boolean).length, anzahl: a.drin.length };
    case 'schalter': return { stand: a.an.filter(Boolean).length, anzahl: a.an.length };
    case 'fernseher': return { stand: a.an ? 0 : 1, anzahl: 1 };
    case 'motor': return { stand: a.raus.filter(Boolean).length, anzahl: a.raus.length };
    case 'wanne': return { stand: a.dran, anzahl: a.plan.length };
    // Wie viele Rohre gerade stimmen; es können auch wieder weniger werden.
    case 'planet': return { stand: Math.floor(a.weit + 1e-6), anzahl: SPIEL.planet.umdrehungen };
    case 'heizung': return { stand: a.rohre.filter((h) => h === SPIEL.heizung.soll).length, anzahl: a.rohre.length };
    case 'magnet': return { stand: a.treffer, anzahl: a.platten.length };
    // Scheibe und Naht zählen in Vierteln, wie ihre Regeln auch.
    case 'frost': return { stand: Math.floor((gefroren(a) * 4) / a.eis.length), anzahl: 4 };
    case 'nagler': return { stand: a.drin, anzahl: a.reihe.length };
    case 'schweiss': return { stand: Math.floor(a.weit * 4), anzahl: 4 };
    case 'schaum': return { stand: a.voll.reduce((n, v) => n + v, 0), anzahl: a.loecher.reduce((n, l) => n + l.gross, 0) };
    case 'netz': return { stand: a.fest, anzahl: a.reihe.length };
    case 'pfropfen': return { stand: a.drin, anzahl: SPIEL.pfropfen.anzahl };
    case 'schwerkraft': return { stand: a.weg.filter(Boolean).length, anzahl: a.weg.length };
    case 'harpune': return { stand: a.fest, anzahl: a.stellen.length };
    case 'harz': return { stand: a.drin, anzahl: a.reihe.length };
    case 'dornen': return { stand: dornenstand(a), anzahl: DORNENTEILE };
    case 'faden': return { stand: a.naht, anzahl: SPIEL.faden.oesen };
    case 'algen': return { stand: a.zu.filter(Boolean).length, anzahl: a.zu.length };
    case 'biber': return { stand: a.fest, anzahl: a.reihen.length };
    case 'kaugummi': return { stand: a.voll.filter(Boolean).length, anzahl: a.voll.length };
  }
}

export interface Offen { zug: SpielZug; urteil: Urteil; nr: number | null; um: number; /** So viele Punkte müssen es danach sein. */ ziel: number }
/** Was ein Zug oder eine Sicht am Bildschirm auslöst. */
export type Regung = 'gut' | 'fehler' | null;

export class Zugbuch {
  private offene: Offen[] = [];
  private nr = 0;
  private stand = 0;
  /** Bis hierhin sind Punkte schon gefeiert, damit die Antwort des Servers nicht noch einmal feiert. */
  private gefeiert = 0;
  private frei: number;
  private sperreBis = 0;
  private sperreGesehen = false;
  private fehlerVermutet = -Infinity;

  /** `jetzt` ist der Spielbeginn: Auch der erste Zug braucht den Mindestabstand dazu. */
  constructor(private readonly tu: (nr: number, zug: SpielZug) => void, private readonly abstand: number, jetzt: number) {
    this.frei = jetzt + (abstand > 0 ? abstand + LUFT : 0);
  }

  static abstandFuer(art: SpielSicht['art']): number { return SPIEL[art].abstand; }

  get punkte(): number { return this.offene.reduce((n, o) => (o.urteil === 'gut' ? Math.max(n, o.ziel) : n), this.stand); }
  /** Züge, über die der Server noch nicht entschieden hat, in ihrer Reihenfolge. */
  get unterwegs(): readonly Offen[] { return this.offene; }
  gesperrt(jetzt: number): boolean { return jetzt < this.sperreBis; }
  /** Restliche Sperre in Sekunden. */
  rest(jetzt: number): number { return Math.max(0, this.sperreBis - jetzt); }

  /**
   * Nimmt einen Zug an. Kommt er zu dicht auf den letzten guten, geht er etwas später hinaus (siehe `schicke`).
   * `ziel`: so viele Punkte sind es danach. Die Suppe nennt ihre Rundenzahl selbst: Wer kurz zurückrührt, kommt über dieselbe
   * volle Runde zweimal, und "einer mehr als eben" wäre dann ein Punkt, den der Server nicht kennt.
   */
  zug(zug: SpielZug, urteil: Urteil, jetzt: number, ziel = this.punkte + 1): Regung {
    if (urteil === 'nichts' || this.gesperrt(jetzt)) return null;
    if (urteil === 'weiter' || (urteil === 'gut' && ziel <= this.punkte)) { this.tu(++this.nr, zug); return null; }
    this.offene.push({ zug, urteil, nr: null, um: jetzt, ziel: urteil === 'gut' ? ziel : this.punkte });
    this.schicke(jetzt);
    if (urteil === 'falsch') { this.sperre(jetzt); return 'fehler'; }
    this.gefeiert = this.punkte;
    return 'gut';
  }

  /** Ein Fehler ohne Zug: Der Becher läuft über. Der Server merkt es selbst. */
  fehler(jetzt: number): Regung {
    if (this.gesperrt(jetzt)) return null;
    this.sperre(jetzt);
    return 'fehler';
  }

  private sperre(jetzt: number): void {
    this.sperreBis = jetzt + WEG.sperre + LUFT;
    this.fehlerVermutet = jetzt;
  }

  /** Schickt, was fällig ist. In jedem Bild aufzurufen. */
  schicke(jetzt: number): void {
    for (const o of this.offene) {
      if (o.nr !== null) continue;
      if (jetzt < this.frei) return;
      o.nr = ++this.nr;
      o.um = jetzt;
      if (this.abstand > 0) this.frei = jetzt + this.abstand + LUFT;
      this.tu(o.nr, o.zug);
    }
  }

  /** Die neue Sicht gilt. Zurück kommt, was davon noch nicht zu sehen war. */
  sicht(eigen: Eigen, jetzt: number): Regung {
    this.nr = Math.max(this.nr, eigen.nr);
    const vorher = this.stand;
    if (eigen.aufgabe) this.stand = fortschritt(eigen.aufgabe).stand;
    this.offene = this.offene.filter((o) => o.nr === null || (o.nr > eigen.nr && jetzt - o.um < VERLOREN));
    const gesperrt = eigen.sperre > 0, neu = gesperrt && !this.sperreGesehen;
    this.sperreGesehen = gesperrt;
    // Gefeiert, aber der Server sieht es anders: Dann ist der Punkt wieder offen und darf später noch einmal gefeiert werden.
    const zuFrueh = this.gefeiert > this.punkte;
    if (zuFrueh) this.gefeiert = this.punkte;

    if (this.stand > vorher && this.stand > this.gefeiert) {
      // Der Server war gnädiger als das Gerät: Die vermutete Sperre gilt nicht.
      if (!gesperrt) this.sperreBis = 0;
      this.gefeiert = this.stand;
      return 'gut';
    }
    if (!neu) return null;
    if (jetzt - this.fehlerVermutet < VERLOREN) return null;
    this.sperreBis = jetzt + eigen.sperre;
    // Für einen schon gefeierten Zug wird nicht nachträglich geschimpft, er geht nur still zurück.
    return zuFrueh ? null : 'fehler';
  }
}
