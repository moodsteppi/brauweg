/**
 * Das Buch für die Spiele, deren ganze Aufgabe schon auf dem Gerät liegt (OffeneAufgabe): Es rechnet sie mit den Regeln selbst voraus.
 * Der Stand auf dem Bildschirm ist die Aufgabe des Servers, darauf die Züge, die er noch nicht bestätigt hat, jeder zu seiner Zeit, danach
 * läuft sie bis jetzt weiter. So erscheint alles sofort, auch was ohne Zug geschieht (ein Teller fällt, ein Buch ist verpasst), und jeder
 * Fehler genau einmal. Reine Rechnung: Die Uhr des Geräts kommt immer als Zahl (Sekunden) herein.
 */
import { fehlerUm, istSpaet, spielFertig, spielSchritt, spielZug, type Urteil } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { OffeneAufgabe, PflichtSicht, SpielArt, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KNACKEN, SPIEL, WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Zeitabgleich } from '../../abgleich';
import { LUFT, VERLOREN, fortschritt, type Offen, type Regung } from './zugbuch';

type Eigen = NonNullable<PflichtSicht['eigen']>;
type OffeneArt = OffeneAufgabe['art'];

const OFFENE: Record<OffeneArt, true> = { rohr: true, muell: true, katze: true, teller: true, buecher: true, lampe: true, schalter: true, fernseher: true, motor: true, wanne: true, heizung: true, planet: true, magnet: true, frost: true, nagler: true, schweiss: true, schaum: true, netz: true, pfropfen: true, schwerkraft: true, harpune: true, kaugummi: true, harz: true, dornen: true, biber: true, algen: true, faden: true };
export const istOffen = (art: SpielArt): art is OffeneArt => art in OFFENE;
const offeneAufgabe = (a: SpielSicht | null): OffeneAufgabe | null => (a && istOffen(a.art) ? (a as OffeneAufgabe) : null);

/** Fehler, die ohne Zug geschehen sind. Die Aufgabe trägt sie in sich: Jeder gefallene Teller verlängert, jedes verpasste Buch kommt noch einmal, und zu lange aufgeblasene Blasen zählt sie. */
export const vonAllein = (a: OffeneAufgabe): number =>
  (a.art === 'teller' ? Math.round((a.ziel - SPIEL.teller.halten) / SPIEL.teller.dazu) : a.art === 'buecher' ? a.plan.length - SPIEL.buecher.anzahl : a.art === 'kaugummi' ? a.geplatzt : 0);

/**
 * Die Serverzeit, wie sie auf dem Bildschirm steht. Ohne Vorlauf hinkt sie um beide Wege der Leitung hinterher, und ein Zug käme dort an, wenn
 * das Buch, das er fängt, schon gewertet ist (KNACKEN.leitung). Sobald ein Zug bestätigt ist, kennt sie den Weg und geht sachte so weit
 * vor, dass Züge nur noch `REST` alt sind, aber nie aus der Zukunft kommen.
 */
export class Spieluhr {
  private static readonly REST = 0.1;
  private static readonly HOECHSTENS = 0.25;
  /** Sekunden je Sekunde: So viel schneller läuft das Bild, bis es den Vorlauf hat. Das sieht man nicht. */
  private static readonly EILE = 0.15;
  private readonly abgleich = new Zeitabgleich();
  private wege: number[] = [];
  private vorlauf = 0;
  private zuletzt = 0;

  melde(serverzeit: number, jetzt: number): void { this.abgleich.melde(serverzeit, jetzt); }
  roh(jetzt: number): number { return this.abgleich.serverzeit(jetzt); }
  /** Was zur rohen Zeit `roh` hinausging, wurde dort zur Zeit `dort` gewertet. */
  angekommen(roh: number, dort: number): void { this.wege = [...this.wege, Math.max(0, dort - roh)].slice(-8); }
  private get weg(): number { return this.wege.length > 0 ? Math.min(...this.wege) : 0; }
  zeit(jetzt: number): number {
    const grenze = Spieluhr.EILE * Math.min(0.2, Math.max(0, jetzt - this.zuletzt)), ziel = Math.min(Spieluhr.HOECHSTENS, Math.max(0, this.weg - Spieluhr.REST));
    this.zuletzt = jetzt;
    this.vorlauf += Math.max(-grenze / 2, Math.min(grenze, ziel - this.vorlauf));
    return this.roh(jetzt) + this.vorlauf;
  }
  /** Wie spät es dort frühestens ist, wenn ein Zug von jetzt ankommt. */
  dort(jetzt: number): number { return this.roh(jetzt) + this.weg; }
}

export interface Stand<A extends OffeneAufgabe = OffeneAufgabe> { aufgabe: A; /** Serverzeit auf dem Bildschirm. Ist es geschafft, steht sie. */ zeit: number }
interface Zettel extends Offen { roh: number; /** Vorher nimmt der Server ihn nicht an, in dessen Zeit: das Ende der Sperre davor, nie der eigenen. */ ab: number }

export class Vorausbuch {
  private aufgabe: OffeneAufgabe | null = null;
  private offene: Zettel[] = [];
  private nr = 0;
  /** Ein Zug ohne Wirkung, der nur die Leitung misst. */
  private lot: { nr: number; roh: number } | null = null;
  /** Mindestabstand, in der Zeit des Geräts, und Ende der Sperre, in der des Servers. */
  private frei: number;
  private dortFrei = 0;
  private sperreBis = 0;
  /** Bis dahin hat der Server zuletzt gesperrt, in seiner Zeit. */
  private dortGesperrt = -Infinity;
  /** Wann die gezeigten Fehler geschahen, in der Zeit des Servers. */
  private gezeigt: number[] = [];
  /** So viele Punkte sind gefeiert, und so viele Fehler ohne Zug stehen in der Aufgabe. */
  private gefeiert = 0;
  private vonAllein = 0;
  private fertigUm: number | null = null;
  private readonly abstand: number;

  constructor(private readonly tu: (nr: number, zug: SpielZug) => void, private readonly art: OffeneArt, private readonly uhr: Spieluhr, jetzt: number) {
    this.abstand = SPIEL[art].abstand;
    this.frei = jetzt + (this.abstand > 0 ? this.abstand + LUFT : 0);
  }

  get unterwegs(): readonly Offen[] { return this.offene; }
  gesperrt(jetzt: number): boolean { return jetzt < this.sperreBis; }
  rest(jetzt: number): number { return Math.max(0, this.sperreBis - jetzt); }

  private rechne(zeit: number): OffeneAufgabe {
    const a = structuredClone(this.aufgabe!), laufe = (bis: number): void => { while (spielSchritt(a, bis) !== 'nichts') { /* Es kann mehr als eines geschehen sein. */ } };
    for (const { zug } of this.offene) {
      const um = 'um' in zug ? zug.um : zeit;
      // Fiel vorher schon ein Teller, zählt das zuerst. Bücher wertet der Server dagegen erst, wenn alle Stellungen des Korbs da sind.
      if (zug.spiel === 'teller') laufe(um);
      spielZug(a, zug, um);
    }
    laufe(zeit);
    return a;
  }

  stand(jetzt: number): Stand | null {
    if (!this.aufgabe) return null;
    const zeit = this.uhr.zeit(jetzt), aufgabe = this.rechne(zeit);
    this.fertigUm = spielFertig(aufgabe) ? (this.fertigUm ?? zeit) : null;
    return { aufgabe, zeit: this.fertigUm ?? zeit };
  }

  /** Nimmt einen Zug an und sagt, was er bewirkt. Hinaus geht er sofort; ist der Server noch nicht wieder frei, so bald er es ist. */
  zug(zug: SpielZug, jetzt: number): Urteil {
    if (!this.aufgabe || this.gesperrt(jetzt)) return 'nichts';
    const um = 'um' in zug ? zug.um : this.uhr.zeit(jetzt), a = this.rechne(um), urteil = spielZug(a, zug, um);
    if (urteil === 'nichts') return urteil;
    this.offene.push({ zug, urteil, nr: null, um: jetzt, roh: 0, ab: this.dortFrei, ziel: fortschritt(a).stand });
    this.schicke(jetzt);
    if (urteil === 'falsch') {
      const dort = 'um' in zug ? um : this.uhr.dort(jetzt);
      this.neuerFehler(dort);
      this.sperre(jetzt, WEG.sperre, dort);
    } else if (urteil === 'gut') this.gefeiert = Math.max(this.gefeiert, fortschritt(a).stand);
    return urteil;
  }

  /** In jedem Bild: Ist etwas ohne Zug geschehen, das noch nicht gezeigt wurde? */
  schau(jetzt: number): Regung {
    const s = this.stand(jetzt);
    if (!s) return null;
    const punkte = fortschritt(s.aufgabe).stand, fehler = vonAllein(s.aufgabe), gut = punkte > this.gefeiert, schlecht = fehler > this.vonAllein, um = fehlerUm(s.aufgabe, s.zeit);
    this.gefeiert = punkte;
    this.vonAllein = fehler;
    if (!schlecht || !this.neuerFehler(um)) return gut ? 'gut' : null;
    this.sperre(jetzt, um + WEG.sperre - s.zeit, um);
    return 'fehler';
  }

  /** Zwischen zwei Fehlern liegt immer die Sperre. Was dichter beisammen ist, ist derselbe, einmal hier und einmal dort gesehen. */
  private neuerFehler(um: number): boolean {
    if (this.gezeigt.some((g) => Math.abs(g - um) < WEG.sperre * 0.75)) return false;
    this.gezeigt = [...this.gezeigt, um].slice(-8);
    return true;
  }
  /** `um`: wann der Fehler für den Server geschah. Er zählt in Takten, also kommt erst etwas danach sicher an. */
  private sperre(jetzt: number, dauer: number, um: number): void {
    // Einen Hauch länger: Zeiten kommen gerundet an, und wer genau zum Ende drückt, wäre hier schon frei und dort noch nicht.
    this.sperreBis = jetzt + Math.max(0, dauer) + 0.005;
    this.dortFrei = Math.max(this.dortFrei, um + WEG.sperre + LUFT);
  }

  /** Schickt, was fällig ist. In jedem Bild aufzurufen. */
  schicke(jetzt: number): void {
    for (const o of this.offene) {
      if (o.nr !== null) continue;
      const dort = this.uhr.dort(jetzt);
      if (jetzt < this.frei || dort < o.ab) return;
      // Was warten musste, gilt ab dem frühesten Augenblick, den der Server noch annimmt; so rechnen beide mit demselben.
      if ('um' in o.zug) o.zug = { ...o.zug, um: Math.max(o.zug.um, dort - KNACKEN.leitung) };
      o.nr = ++this.nr;
      o.um = jetzt;
      o.roh = this.uhr.roh(jetzt);
      if (this.abstand > 0) this.frei = jetzt + this.abstand + LUFT;
      // Ohne `um` zählt er erst, wenn er ankommt, und so lange später endet auch seine Sperre.
      if (o.urteil === 'falsch' && !('um' in o.zug)) this.dortFrei = Math.max(this.dortFrei, dort + WEG.sperre + LUFT);
      this.tu(o.nr, o.zug);
    }
  }

  /** Die neue Sicht gilt; `zeit` ist ihre Serverzeit. Zurück kommt ein Fehler, den nur der Server gesehen hat. */
  sicht(eigen: Eigen, jetzt: number, zeit: number): Regung {
    this.nr = Math.max(this.nr, eigen.nr);
    this.aufgabe = offeneAufgabe(eigen.aufgabe) ?? this.aufgabe;
    // Ein Zug für ein anderes Spiel gilt dort als Nachzügler. Wo es auf Sekundenbruchteile ankommt, misst er den Weg, bevor es ernst wird.
    if (!this.lot && this.aufgabe && istSpaet(this.art)) {
      this.lot = { nr: ++this.nr, roh: this.uhr.roh(jetzt) };
      this.tu(this.lot.nr, { spiel: 'suppe', winkel: 0 });
    }
    const da = [...(this.lot ? [this.lot] : []), ...this.offene].filter((o) => o.nr !== null && o.nr <= eigen.nr), falsch = this.offene.some((o) => o.urteil === 'falsch' && da.includes(o));
    for (const o of da) if (o.roh >= 0) { this.uhr.angekommen(o.roh, zeit - DT); o.roh = -1; }
    this.offene = this.offene.filter((o) => o.nr === null || (o.nr > eigen.nr && jetzt - o.um < VERLOREN));

    // Der Server war gnädiger als das Gerät: Die vermutete Sperre gilt nicht.
    if (falsch && eigen.sperre <= 0) this.sperreBis = this.dortFrei = 0;
    const bis = eigen.sperre > 0 ? zeit + eigen.sperre : -Infinity, neu = bis > this.dortGesperrt + DT / 2;
    if (!neu) return null;
    this.dortGesperrt = bis;
    const falscher = this.offene.findIndex((o) => o.urteil === 'falsch');
    this.dortFrei = falscher < 0 ? bis + LUFT : Math.max(this.dortFrei, bis + LUFT);
    this.offene.forEach((o, i) => { if (o.nr === null && (falscher < 0 || i <= falscher)) o.ab = bis + LUFT; });
    if (this.aufgabe) this.vonAllein = Math.max(this.vonAllein, vonAllein(this.aufgabe));
    if (!this.neuerFehler(bis - WEG.sperre)) return null;
    this.sperre(jetzt, eigen.sperre, bis - WEG.sperre);
    return 'fehler';
  }
}
