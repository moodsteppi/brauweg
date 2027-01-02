/**
 * Die Suchschlange: wer gerade Mitspieler sucht, und wann daraus ein Tisch wird.
 *
 * Reine Buchhaltung — keine Datenbank, kein Netz, keine echte Uhr. Die Zeit
 * kommt als Funktion herein (`jetzt`), damit die Proben ein Fenster von
 * 30 Sekunden nicht 30 Sekunden lang absitzen muessen. Was aus einer faelligen
 * Runde wird, entscheidet die Vermittlung nebenan; diese Datei weiss nichts
 * von Tischen ausser deren Kennung.
 *
 * **Warum im Arbeitsspeicher und nicht in der Datenbank.** Eine Suche lebt
 * hoechstens 20 Sekunden und ueberlebt einen Serverneustart bewusst nicht: Nach einem
 * Deploy sitzt niemand mehr davor, und ein wiederauferstandenes Fenster
 * wuerde einen Tisch fuer Leute bauen, die laengst weg sind. Ein Neustart
 * loescht die Schlange — der Client merkt es beim naechsten Abruf und faengt
 * von vorn an.
 */

import type { GameId } from '@brauweg/game-api';

export type Jetzt = () => number;

export interface SchlangeOptionen {
  /**
   * Wie lange ein Fenster laeuft, gerechnet ab dem ERSTEN Suchenden.
   *
   * Ab dem ersten und nicht ab dem letzten: Verlaengerte jeder Neuankoemmling
   * das Fenster, wartete der Erste an einem gut besuchten Abend beliebig
   * lange. Er hat als Erster gewartet, also geht er als Erster los.
   */
  readonly fensterMs?: number;
  /**
   * Wuerfelt die Dauer eines neuen Fensters (seit dem 06.12.2026). Der
   * Server setzt `zufallsFensterDauer` (10 bis 20 Sekunden, `index.ts`);
   * ohne diese Angabe gilt `fensterMs` bzw. fest 30 Sekunden, damit die
   * Proben nicht vom Zufall abhaengen.
   *
   * Robin: Die Suche zeigt nur noch die Schaetzung „ca. 30 Sekunden“, und
   * nach 10 bis 20 Sekunden sitzt man am Tisch — die Auffueller tragen Namen
   * und sollen wie Mitspieler wirken, die eben dazugekommen sind.
   * Zufaellig, damit es nicht nach Uhrwerk aussieht. Je Fenster einmal gewuerfelt: Wer spaeter dazukommt, geht mit
   * dem Ersten los (siehe `fensterMs`).
   */
  readonly fensterDauer?: () => number;
  /**
   * Ohne Lebenszeichen fliegt man aus der Schlange.
   *
   * Es gibt fuer die Suche keine offene Leitung — der Client fragt im
   * Sekundentakt nach. Genau dieses Nachfragen IST das Lebenszeichen: Wer den
   * Browser schliesst, das Netz verliert oder den Rechner zuklappt, hoert auf
   * zu fragen und ist nach dieser Frist draussen. Grosszuegiger als der
   * Abruftakt, damit ein einzelner verzoegerter Abruf niemanden hinauswirft.
   */
  readonly stilleMs?: number;
  readonly jetzt?: Jetzt;
}

/** Was ein Suchender ueber seine Lage erfaehrt. */
export interface Suchstand {
  readonly sucht: boolean;
  /** Wie viele gerade in derselben Schlange stehen, er selbst mitgezaehlt. */
  readonly suchende: number;
  /**
   * WER da steht, als Konten in der Reihenfolge ihres Eintreffens, er selbst
   * mitgezaehlt (seit dem 27.11.2026, Tafelrunde neu: "die Suche zeigt, wer
   * schon da ist"). Nur Kennungen: Name und Bild haengt die Route an
   * (`mitWartenden` in http/app.ts), die Schlange kennt keine Datenbank.
   * `suchende` bleibt daneben stehen, damit aeltere Clients weiterzaehlen.
   */
  readonly wartende: readonly string[];
  /** Millisekunden bis zum Ablauf des Fensters. Ohne laufende Suche 0. */
  readonly restMs: number;
  /**
   * Der Tisch, an den er gehen soll. Gesetzt heisst: Die Suche ist vorbei,
   * die Partie steht — der Client wechselt ohne Rueckfrage dorthin.
   */
  readonly tischId: string | null;
  /**
   * Der Regelsatz des Fensters, in dem er steht (seit dem 08.12.2026) — nicht
   * unbedingt seiner: Wer in ein bestehendes Fenster kommt, spielt mit dem des
   * Ersten. Das Kartrennen liest daraus die Strecke und lädt sie vor, solange
   * noch gesucht wird (`vorentscheid.ts`). Fehlt, solange kein Fenster läuft
   * und während der Tisch gebaut wird; der Client behält dann, was er hatte.
   */
  readonly config?: unknown;
}

/** Eine Gruppe, die jetzt losgeht. */
export interface Runde {
  readonly gameId: GameId;
  readonly accountIds: readonly string[];
  /** Regelsatz des Fensters, oder null fuer die Vorgabe des Moduls. */
  readonly config: unknown | null;
  /**
   * Sitzzahl des Fensters, oder null fuer die Groesse, die das Spiel ab Werk
   * sucht (`vollAb` in `faellig`). Gesetzt nur, wo der Suchende ausdruecklich
   * eine andere Tischgroesse gewaehlt hat — bisher Filler Extreme zu viert.
   */
  readonly sitze: number | null;
}

interface Fenster {
  readonly gameId: GameId;
  /**
   * Regelsatz, mit dem der Tisch dieser Runde gebaut wird — der des ERSTEN
   * Suchenden. Wer spaeter mit derselben Spielart dazukommt, spielt seine
   * Zahlen mit; die Spielart ist das, was den Topf trennt (siehe
   * `schluessel`). Null: die Vorgabe des Moduls.
   */
  readonly config: unknown | null;
  /**
   * Gewaehlte Sitzzahl, oder null fuer die Groesse ab Werk. Teil des
   * Schluessels (siehe `schluessel`): Ein Fenster hat genau eine.
   */
  readonly sitze: number | null;
  /** Zeitpunkt des ersten Suchenden dieser Runde. */
  beginn: number;
  /** Wie lange dieses Fenster laeuft, beim Anlegen gewuerfelt (`fensterDauer`). */
  readonly dauer: number;
  /** Konto -> Zeitpunkt des letzten Lebenszeichens. */
  readonly suchende: Map<string, number>;
}

/**
 * Felder, die noch im Regelsatz stehen, aber nichts bewirken (am Client:
 * regelschalter.ts). Dort sieht man sie nicht, also trennen sie auch niemanden.
 */
const OHNE_WIRKUNG: ReadonlySet<string> = new Set(['stilleHochzeit']);

/** Gleiche Hausregeln teilen ein Suchfenster, auch bei unterschiedlicher Reihenfolge der JSON-Felder. */
function schluessel(gameId: GameId, config: unknown, sitze: number | null): string {
  const felder = config && typeof config === 'object' ? Object.entries(config) : [];
  // Nur die im Heim-Menü wählbaren Regeln trennen. Ältere Clients dürfen
  // Modulvorgaben (z. B. Fillers Farbtabellen) anders darstellen.
  const regeln = felder.filter(([key, value]) =>
    (typeof value === 'boolean' && !OHNE_WIRKUNG.has(key)) || ['variante', 'deck', 'minispiele'].includes(key)
  ).sort(([a], [b]) => a.localeCompare(b));
  return `${gameId}#${JSON.stringify(regeln)}#${sitze ?? ''}`;
}

/**
 * Schluessel der Karten `imBau` und `ergebnisse`: Spiel UND Konto (seit dem
 * 09.09.2026, `ergebnisse` seit dem 24.09.2026).
 *
 * Ein Konto kann in zwei Fenstern fuer zwei verschiedene Spiele zugleich
 * stehen — zwei Reiter oder zwei Geraete am selben Konto; die Fenster sind
 * je Spiel getrennt, und `betritt` raeumt nur innerhalb eines Spiels auf.
 * Nur nach Konto geschluesselt ueberschrieb die reifende Runde von Spiel B
 * den Bau-Eintrag von Spiel A (und eine neue Suche in B loeschte ihn), und
 * `bauBeendet` der einen Runde nahm den Eintrag der anderen mit: Fuer Spiel
 * A hiess es wieder "sucht nicht" — genau die Antwort, gegen die `imBau`
 * gebaut ist, nur im Randfall.
 *
 * `ergebnisse` hing bis zum 24.09.2026 weiter am Konto allein: Wer in Spiel
 * A vermittelt wurde und binnen `ERGEBNIS_FRIST_MS` fuer Spiel B nachfragte,
 * bekam die tischId des A-Tisches — der B-Reiter ging an den falschen Tisch.
 */
function kontoSchluessel(gameId: GameId, accountId: string): string {
  return `${gameId}#${accountId}`;
}

/**
 * Wie lange ein vermitteltes Ergebnis zum Abholen bereitliegt.
 *
 * Der Spieler wird beim naechsten Abruf abgeholt, also nach Bruchteilen einer
 * Sekunde. Die Minute ist nur die Frist, nach der ein nie abgeholtes Ergebnis
 * vergessen wird, damit die Karte nicht endlos waechst.
 */
const ERGEBNIS_FRIST_MS = 60_000;

const FENSTER_MS = 30_000;

/** Die zufaellige Fensterdauer des Servers: 10 bis 20 Sekunden (siehe `fensterDauer`). */
const FENSTER_MIN_MS = 10_000;
const FENSTER_MAX_MS = 20_000;
export function zufallsFensterDauer(): number {
  return FENSTER_MIN_MS + Math.floor(Math.random() * (FENSTER_MAX_MS - FENSTER_MIN_MS + 1));
}
const STILLE_MS = 8_000;

/**
 * Wie lange ein Konto hoechstens als "im Bau" gilt.
 *
 * Die Vermittlung meldet das Ende jedes Tischbaus selbst (`bauBeendet`);
 * die Frist ist nur das Netz darunter, damit ein Eintrag, den niemand mehr
 * abraeumt, nicht fuer immer "sucht noch" antwortet.
 */
const BAU_FRIST_MS = 60_000;

export class Suchschlange {
  private readonly fensterDauer: () => number;
  private readonly stilleMs: number;
  private readonly jetzt: Jetzt;

  /** Schluessel: `schluessel(gameId, config, sitze)`. */
  private readonly fenster = new Map<string, Fenster>();
  /**
   * Fertig vermittelt: Spiel+Konto -> Tisch, bis der Spieler es abgeholt hat.
   *
   * Schluessel: `kontoSchluessel`; das Konto steht auch im Wert, damit
   * `verlaesstUeberall` es ohne Spiel wiederfindet (wie bei `imBau`).
   */
  private readonly ergebnisse = new Map<
    string,
    { accountId: string; tischId: string; seit: number }
  >();
  /**
   * Konten, deren Runde gerade zu einem Tisch wird (seit dem 07.09.2026).
   *
   * `faellig` nimmt eine Runde SOFORT aus dem Fenster; der Tisch entsteht
   * danach in einem Dutzend Datenbankschritten — in der Produktion gut eine
   * Sekunde, also laenger als ein Abruftakt des Clients. Wer in dieser
   * Luecke nachfragte (der Mitspieler, oder man selbst mit dem naechsten
   * Takt), stand in keinem Fenster und hatte noch kein Ergebnis: Die Antwort
   * war "sucht nicht, kein Tisch", der Client meldete "Die Suche wurde
   * beendet" und fragte nie wieder — sass aber laengst am neuen Tisch. Der
   * Gegner spielte gegen einen leeren Sitz, die Partie lief nach der
   * Abwesenheitsfrist aus, und wer noch einmal suchte, bekam einen Bot.
   * Solange ein Konto hier steht, lautet die Antwort deshalb "sucht noch".
   *
   * Schluessel: `kontoSchluessel` — je Spiel ein Eintrag; das Konto steht
   * auch im Wert, damit `verlaesstUeberall` es ohne Spiel wiederfindet.
   */
  private readonly imBau = new Map<
    string,
    { accountId: string; suchende: number; wartende: readonly string[]; seit: number }
  >();
  /**
   * Konten, die waehrend des Tischbaus abgesprungen sind (seit dem
   * 22.09.2026). Schluessel wie bei `imBau`, Wert ist der Zeitpunkt.
   *
   * `faellig` nimmt die Runde aus dem Fenster, danach laeuft der Tischbau —
   * in der Produktion gut eine Sekunde. Wer in dieser Zeit Abbrechen
   * drueckt, verschwindet zwar aus `imBau`, sein Sitz steht aber schon per
   * `createTable`/`joinTable` in der Datenbank: Der Client hat die Suche
   * verlassen und fragt nie wieder nach, der Sitz bleibt leer, und die
   * Partie laeuft nach der Abwesenheitsfrist aus — genau das Symptom, gegen
   * das `imBau` gebaut ist, nur ueber den Abbrechen-Knopf.
   *
   * Raeumen kann die Schlange den Sitz nicht: Sie ist reine Buchhaltung und
   * kennt keinen Tisch. Sie merkt sich den Absprung deshalb nur; die
   * Vermittlung fragt nach dem Bau danach (`imBauAbgesprungen`), nimmt den
   * Abspringer wieder vom Tisch und schreibt ihm kein Ergebnis.
   *
   * Der Vermerk verfaellt mit `bauBeendet`, also am Ende genau des Baus, um
   * den es geht. Eine neue Suche loescht ihn bewusst NICHT — sonst bliebe
   * sein Sitz im alten Tisch stehen, waehrend er laengst woanders sucht.
   */
  private readonly abgesprungen = new Map<string, number>();

  constructor(optionen: SchlangeOptionen = {}) {
    const fest = optionen.fensterMs;
    this.fensterDauer = optionen.fensterDauer ?? (() => fest ?? FENSTER_MS);
    this.stilleMs = optionen.stilleMs ?? STILLE_MS;
    this.jetzt = optionen.jetzt ?? Date.now;
  }

  /**
   * In die Schlange eintreten. Wer schon drinsteht, gibt nur ein Lebenszeichen
   * — ein zweiter Knopfdruck darf das Fenster nicht neu aufziehen.
   */
  betritt(
    gameId: GameId,
    accountId: string,
    config: unknown = null,
    sitze: number | null = null,
  ): void {
    const jetzt = this.jetzt();
    // Ein altes Ergebnis waere sonst die Antwort auf die NEUE Suche und
    // schickte den Spieler an den Tisch von vorhin. Nur fuer DIESES Spiel,
    // wie beim Bau-Eintrag: Das Ergebnis eines anderen Spiels holt dort der
    // andere Reiter ab, und diese Suche kann es nie mehr beantworten.
    this.ergebnisse.delete(kontoSchluessel(gameId, accountId));
    // Den Bau-Eintrag nur fuer DIESES Spiel: Was das Konto in einem anderen
    // Spiel gerade gebaut bekommt, geht diese Suche nichts an — dort steht es
    // in einem eigenen Fenster, und der andere Reiter fragt weiter nach.
    // Lief fuer dieses Spiel gerade ein Bau (zweiter Reiter, zweites Geraet),
    // ist die neue Suche ein Absprung wie jeder andere: Der Sitz im
    // entstehenden Tisch gehoert geraeumt, sonst wartet er leer.
    this.absprungVermerken(gameId, accountId);

    const ziel = schluessel(gameId, config, sitze);
    // Wer mit einer ANDEREN Spielart oder Sitzzahl schon in diesem Spiel
    // steht, wechselt den Topf — sonst suchte er in zweien zugleich.
    const bisher = this.fensterVon(gameId, accountId);
    if (bisher && bisher.schluessel !== ziel) this.verlaesst(gameId, accountId);

    let fenster = this.fenster.get(ziel);
    if (!fenster) {
      fenster = { gameId, config, sitze, beginn: jetzt, dauer: this.fensterDauer(), suchende: new Map() };
      this.fenster.set(ziel, fenster);
    }
    fenster.suchende.set(accountId, jetzt);
  }

  /**
   * Eine GRUPPE tritt gemeinsam ein (Startseite mit Gruppe, 29.11.2026):
   * Alle Mitglieder landen im selben Fenster, damit sie am selben Tisch
   * sitzen — freie Plaetze nehmen andere Suchende, der Rest Bots.
   *
   * Passt die Gruppe nicht mehr in das laufende Fenster (es fasst nur
   * `vollAb` Menschen, und `faellig` gibt ein Fenster immer GANZ an einen
   * Tisch), bekommt sie ein eigenes daneben. Getrennt wird sie nie: Die
   * Vermittlung setzt die Konten in der Reihenfolge des Eintreffens an den
   * Tisch, und die Gruppe steht dabei geschlossen vor jedem spaeteren
   * Einzelnen.
   */
  betrittGruppe(
    gameId: GameId,
    accountIds: readonly string[],
    config: unknown,
    sitze: number | null,
    vollAb: number,
  ): void {
    const jetzt = this.jetzt();
    for (const accountId of accountIds) {
      this.ergebnisse.delete(kontoSchluessel(gameId, accountId));
      this.absprungVermerken(gameId, accountId);
      if (this.fensterVon(gameId, accountId)) this.verlaesst(gameId, accountId);
    }
    let ziel = schluessel(gameId, config, sitze);
    const offen = this.fenster.get(ziel);
    if (offen && offen.suchende.size + accountIds.length > (sitze ?? vollAb)) ziel = `${ziel}#gruppe:${accountIds[0]}`;
    let fenster = this.fenster.get(ziel);
    if (!fenster) {
      fenster = { gameId, config, sitze, beginn: jetzt, dauer: this.fensterDauer(), suchende: new Map() };
      this.fenster.set(ziel, fenster);
    }
    for (const accountId of accountIds) fenster.suchende.set(accountId, jetzt);
  }

  /** Das Fenster, in dem dieses Konto fuer dieses Spiel steht — es gibt hoechstens eines. */
  private fensterVon(
    gameId: GameId,
    accountId: string,
  ): { schluessel: string; fenster: Fenster } | null {
    for (const [schluessel, fenster] of this.fenster) {
      if (fenster.gameId === gameId && fenster.suchende.has(accountId)) {
        return { schluessel, fenster };
      }
    }
    return null;
  }

  /** Lebenszeichen. Gibt `false` zurueck, wenn das Konto gar nicht sucht. */
  lebenszeichen(gameId: GameId, accountId: string): boolean {
    // Im Bau: Der Tisch kommt, ein Lebenszeichen hat nichts mehr zu bewegen.
    if (this.imBau.has(kontoSchluessel(gameId, accountId))) return true;
    const eintrag = this.fensterVon(gameId, accountId);
    if (!eintrag) return false;
    eintrag.fenster.suchende.set(accountId, this.jetzt());
    return true;
  }

  /**
   * Aus der Schlange austreten (Abbrechen-Knopf).
   *
   * Steht danach niemand mehr in dieser Schlange, verfaellt das Fenster
   * vollstaendig: Der Naechste, der sucht, faengt die 30 Sekunden neu an und
   * erbt nicht die abgelaufene Wartezeit eines Fremden.
   */
  verlaesst(gameId: GameId, accountId: string): void {
    // Wer mitten im Tischbau abbricht, sitzt gleich trotzdem am Tisch — die
    // Schlange kennt keinen Tisch und kann den Sitz nicht selbst raeumen.
    // Sie vermerkt den Absprung, die Vermittlung holt ihn nach dem Bau
    // herunter (siehe `abgesprungen`). Und "sucht noch" hoert er ab hier
    // nicht mehr, falls er doch noch einmal nachfragt.
    this.absprungVermerken(gameId, accountId);
    const eintrag = this.fensterVon(gameId, accountId);
    if (!eintrag) return;
    eintrag.fenster.suchende.delete(accountId);
    if (eintrag.fenster.suchende.size === 0) this.fenster.delete(eintrag.schluessel);
  }

  /**
   * Aus JEDER Schlange austreten, ohne das Spiel zu kennen.
   *
   * Gebraucht wird das vom Tisch her: Wer einen Tisch aufmacht oder einem
   * beitritt, darf nicht nebenher weitersuchen — sonst setzt ihn die
   * Vermittlung 30 Sekunden spaeter an einen zweiten Tisch und zieht ihn aus
   * dem ersten (`leaveOtherWaitingTables`), waehrend seine Freunde dort noch
   * auf den Start warten. Die Tischrouten kennen den Spielausweis zwar, aber
   * eine Schlange je Spiel durchzugehen ist billiger als die Fallunterscheidung
   * an jeder Aufrufstelle.
   */
  verlaesstUeberall(accountId: string): void {
    for (const [schluessel, fenster] of this.fenster) {
      if (!fenster.suchende.delete(accountId)) continue;
      if (fenster.suchende.size === 0) this.fenster.delete(schluessel);
    }
    // Auch jedes schon vermittelte Ergebnis: Es wuerde den Spieler beim
    // naechsten Abruf an den Tisch von vorhin schicken. Nach Spiel+Konto
    // geschluesselt, also ueber die Werte.
    for (const [schluessel, ergebnis] of this.ergebnisse) {
      if (ergebnis.accountId === accountId) this.ergebnisse.delete(schluessel);
    }
    // Und jeder Bau-Eintrag, in welchem Spiel auch immer — die Karte ist nach
    // Spiel+Konto geschluesselt, also ueber die Werte. Auch das ist ein
    // Absprung: Wer sich an einen anderen Tisch setzt, darf keinen Sitz im
    // gerade entstehenden Suchtisch behalten.
    for (const [schluessel, bau] of this.imBau) {
      if (bau.accountId !== accountId) continue;
      this.imBau.delete(schluessel);
      this.abgesprungen.set(schluessel, this.jetzt());
    }
  }

  /**
   * Den Absprung aus einem laufenden Tischbau vermerken und das Konto aus
   * `imBau` nehmen.
   *
   * Nur wer ueberhaupt im Bau stand, bekommt gerade einen Sitz — steht
   * nichts in `imBau`, gibt es auch nichts zu raeumen und nichts zu merken.
   */
  private absprungVermerken(gameId: GameId, accountId: string): void {
    const schluessel = kontoSchluessel(gameId, accountId);
    if (!this.imBau.delete(schluessel)) return;
    this.abgesprungen.set(schluessel, this.jetzt());
  }

  /**
   * Ist dieses Konto aus dem laufenden Tischbau abgesprungen? Fragt die
   * Vermittlung, sobald der Tisch steht — siehe `abgesprungen`.
   */
  imBauAbgesprungen(gameId: GameId, accountId: string): boolean {
    return this.abgesprungen.has(kontoSchluessel(gameId, accountId));
  }

  stand(gameId: GameId, accountId: string): Suchstand {
    const ergebnis = this.ergebnisse.get(kontoSchluessel(gameId, accountId));
    if (ergebnis) {
      return { sucht: false, suchende: 0, wartende: [], restMs: 0, tischId: ergebnis.tischId };
    }
    // Der Tisch entsteht gerade: Aus Sicht des Suchenden laeuft die Suche
    // weiter, nur ohne Restzeit — der naechste Abruf nennt den Tisch.
    const bau = this.imBau.get(kontoSchluessel(gameId, accountId));
    if (bau) {
      return { sucht: true, suchende: bau.suchende, wartende: bau.wartende, restMs: 0, tischId: null };
    }
    const fenster = this.fensterVon(gameId, accountId)?.fenster;
    if (!fenster) {
      return { sucht: false, suchende: 0, wartende: [], restMs: 0, tischId: null };
    }
    return {
      sucht: true,
      suchende: fenster.suchende.size,
      // Map behaelt die Einfuegereihenfolge: Wer zuerst kam, steht vorn.
      wartende: [...fenster.suchende.keys()],
      restMs: Math.max(0, fenster.beginn + fenster.dauer - this.jetzt()),
      tischId: null,
      ...(fenster.config !== null && fenster.config !== undefined ? { config: fenster.config } : {}),
    };
  }

  /**
   * Wie viele je Spiel gerade suchen, ueber alle Toepfe (Spielart, Sitzzahl)
   * — fuer Quick-Play (seit dem 28.11.2026): „wo warten gerade Leute".
   *
   * Gezaehlt wird nur, wer noch lebt: Die Stillen wirft erst `faellig`
   * hinaus, und bis dahin stuenden sie hier als Wartende, zu denen Quick-Play
   * jemanden schickt, der dann allein vor den Bots sitzt. Wer schon im Bau
   * ist, wartet nicht mehr — sein Tisch steht gleich. `ohne` laesst ein Konto
   * aus (den Fragenden selbst: Er soll nicht zu sich selbst geschickt werden).
   */
  wartendeJeSpiel(ohne?: string): Map<GameId, number> {
    const jetzt = this.jetzt();
    const zahl = new Map<GameId, number>();
    for (const fenster of this.fenster.values()) {
      let lebende = 0;
      for (const [accountId, gesehen] of fenster.suchende) {
        if (accountId !== ohne && jetzt - gesehen <= this.stilleMs) lebende += 1;
      }
      if (lebende > 0) zahl.set(fenster.gameId, (zahl.get(fenster.gameId) ?? 0) + lebende);
    }
    return zahl;
  }

  /**
   * Der Topf dieses Spiels, in dem die meisten Lebenden warten — Regelsatz und
   * Sitzzahl, mit denen Quick-Play dort einreiht. Ohne ihn stuende ein
   * Quick-Play-Spieler mit der Vorgabe des Moduls in einem eigenen Topf neben
   * den Wartenden (Filler: Nebel neben Extreme), und gefunden haetten sie
   * sich nie. Bei Gleichstand der aeltere Topf: Er geht zuerst los.
   */
  vollsterTopf(gameId: GameId, ohne?: string): { config: unknown | null; sitze: number | null } | null {
    const jetzt = this.jetzt();
    let bester: { fenster: Fenster; lebende: number } | null = null;
    for (const fenster of this.fenster.values()) {
      if (fenster.gameId !== gameId) continue;
      let lebende = 0;
      for (const [accountId, gesehen] of fenster.suchende) {
        if (accountId !== ohne && jetzt - gesehen <= this.stilleMs) lebende += 1;
      }
      if (lebende === 0) continue;
      if (
        !bester ||
        lebende > bester.lebende ||
        (lebende === bester.lebende && fenster.beginn < bester.fenster.beginn)
      ) {
        bester = { fenster, lebende };
      }
    }
    return bester ? { config: bester.fenster.config, sitze: bester.fenster.sitze } : null;
  }

  /**
   * Welche Runden jetzt losgehen — und zwar genau einmal: Die Beteiligten sind
   * mit der Rueckgabe aus der Schlange heraus.
   *
   * `vollAb` ist die Sitzzahl des Spiels: Sind so viele Menschen beisammen,
   * hat das Warten keinen Zweck mehr und die Runde geht sofort los, ohne die
   * restlichen Sekunden abzusitzen. Hat das Fenster eine eigene Sitzzahl
   * (Filler zu viert), gilt diese — sonst ginge ein Vierer-Fenster schon mit
   * zwei Menschen los.
   *
   * Der Aufruf ist synchron und laeuft damit in einem Stueck durch. Das ist
   * kein Zufall: Zwei gleichzeitige Abrufe zweier Spieler duerfen nicht beide
   * dieselbe Runde bekommen und zwei Tische bauen. Wer zuerst kommt, nimmt
   * die Gruppe mit; der zweite findet eine leere Schlange.
   */
  faellig(vollAb: (gameId: GameId) => number): Runde[] {
    const jetzt = this.jetzt();
    const runden: Runde[] = [];

    for (const [schluessel, fenster] of this.fenster) {
      const { gameId } = fenster;
      // Erst die Stillen hinauswerfen: Sie duerfen weder die Sitzzahl
      // vollmachen noch als "gefunden" in einen Tisch wandern.
      for (const [accountId, gesehen] of fenster.suchende) {
        if (jetzt - gesehen > this.stilleMs) fenster.suchende.delete(accountId);
      }
      if (fenster.suchende.size === 0) {
        this.fenster.delete(schluessel);
        continue;
      }

      const abgelaufen = jetzt - fenster.beginn >= fenster.dauer;
      const voll = fenster.suchende.size >= (fenster.sitze ?? vollAb(gameId));
      if (!abgelaufen && !voll) continue;

      const accountIds = [...fenster.suchende.keys()];
      runden.push({ gameId, accountIds, config: fenster.config, sitze: fenster.sitze });
      this.fenster.delete(schluessel);
      // Ab jetzt bis `vermittelt`/`bauBeendet` gilt fuer sie: sucht noch.
      for (const accountId of accountIds) {
        this.imBau.set(kontoSchluessel(gameId, accountId), {
          accountId,
          suchende: accountIds.length,
          wartende: accountIds,
          seit: jetzt,
        });
      }
    }

    // Aufgelaufene, nie abgeholte Ergebnisse vergessen.
    for (const [schluessel, ergebnis] of this.ergebnisse) {
      if (jetzt - ergebnis.seit > ERGEBNIS_FRIST_MS) this.ergebnisse.delete(schluessel);
    }
    for (const [schluessel, bau] of this.imBau) {
      if (jetzt - bau.seit > BAU_FRIST_MS) this.imBau.delete(schluessel);
    }
    // Ein Vermerk lebt normalerweise nur so lange wie sein Tischbau
    // (`bauBeendet`). Dieselbe Frist ist das Netz darunter, damit ein Bau
    // ohne Ende die Karte nicht unbegrenzt wachsen laesst.
    for (const [schluessel, seit] of this.abgesprungen) {
      if (jetzt - seit > BAU_FRIST_MS) this.abgesprungen.delete(schluessel);
    }

    return runden;
  }

  /**
   * Der Tisch steht: Der naechste Abruf dieser Konten nennt ihn.
   *
   * Bau-Eintrag und Ergebnis haengen beide an Spiel+Konto.
   */
  vermittelt(gameId: GameId, accountIds: readonly string[], tischId: string): void {
    const jetzt = this.jetzt();
    for (const accountId of accountIds) {
      const schluessel = kontoSchluessel(gameId, accountId);
      this.imBau.delete(schluessel);
      this.ergebnisse.set(schluessel, { accountId, tischId, seit: jetzt });
    }
  }

  /**
   * Der Tischbau dieser Runde ist vorbei — gut oder schlecht.
   *
   * Wer dabei keinen Tisch bekommen hat (der Bau ist gescheitert, oder sein
   * Beitritt wurde abgewiesen), soll beim naechsten Abruf "sucht nicht"
   * hoeren und von vorn anfangen, statt endlos "sucht noch". Fuer die
   * Vermittelten ist der Eintrag schon durch `vermittelt` weg.
   *
   * Hier verfaellt auch der Absprung-Vermerk dieser Runde: Die Vermittlung
   * hat ihn zu diesem Zeitpunkt bereits ausgewertet.
   */
  bauBeendet(gameId: GameId, accountIds: readonly string[]): void {
    for (const accountId of accountIds) {
      const schluessel = kontoSchluessel(gameId, accountId);
      this.imBau.delete(schluessel);
      // Bliebe der Vermerk stehen, laese der NAECHSTE Bau desselben Kontos
      // ihn als Absprung und setzte es gleich wieder vom Tisch.
      this.abgesprungen.delete(schluessel);
    }
  }
}
