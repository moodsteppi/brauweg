/**
 * Aus einer faelligen Suchrunde wird ein Tisch.
 *
 * Diese Schicht kennt die Datenbank, aber weiterhin kein einzelnes Spiel: Wie
 * viele Sitze ein Tisch hat, welche Regeln gelten und wie viele Runden gespielt
 * werden, beantwortet das Modul (`requireModule`) — genau wie in
 * `tables/service.ts`. Gebaut wird mit den vorhandenen Bausteinen `createTable`
 * und `joinTable`; die Suche legt keine eigene Tischsorte an.
 *
 * Auch die Anreicherung der `config` (seit dem 07.09.2026) bricht das nicht:
 * In dieser Datei steht kein Spielname, nur ein Nachschlagen in der Tabelle
 * aus `anreicherung.ts`. Wozu es sie gibt, steht dort. Ebenso der
 * Vorentscheid beim Einreihen (`vorentscheid.ts`, seit dem 08.12.2026).
 */

import type { GameId } from '@brauweg/game-api';

import type { Db } from '../db/types.js';
import { RuleSetInvalidError, badRequest } from '../errors.js';
import { requireModule } from '../games/registry.js';
import {
  MAX_ROUNDS,
  createTable,
  joinTable,
  leaveLobby,
  leaveOtherWaitingTables,
} from '../tables/service.js';
import { type Anreicherung, STANDARD_ANREICHERUNG } from './anreicherung.js';
import { type SchlangeOptionen, Suchschlange, type Suchstand } from './schlange.js';
import { STANDARD_VORENTSCHEID, type Vorentscheid } from './vorentscheid.js';

/**
 * Nur `notify` wird gebraucht, nicht die ganze `PartyRuntime`.
 *
 * Die schmale Schnittstelle ist Absicht: So laesst sich die Vermittlung in den
 * Proben ohne laufende Partiemaschine pruefen.
 */
export interface Anstupser {
  notify(tableId: string): void;
}

export interface VermittlungOptionen extends SchlangeOptionen {
  /**
   * Wird gerufen, wenn eine faellige Runde keinen Tisch bekommen hat. Die
   * Suchenden stehen dann ohne Ergebnis da und fangen von vorn an — der
   * Grund darf aber nicht still verschwinden.
   */
  readonly beiFehler?: (gameId: GameId, fehler: unknown) => void;
  /**
   * Haken je Spiel, die der `config` vor dem Tischbau etwas mitgeben duerfen,
   * das nur der Server weiss (siehe `anreicherung.ts`). Ohne Angabe gilt die
   * Standardtabelle — auch in den Proben, damit dort dieselben Tische
   * entstehen wie im Betrieb.
   */
  readonly anreicherung?: Partial<Record<GameId, Anreicherung>>;
  /**
   * Haken je Spiel, die einen Wunsch im Regelsatz schon beim Einreihen
   * entscheiden (siehe `vorentscheid.ts`). Ohne Angabe die Standardtabelle.
   */
  readonly vorentscheid?: Partial<Record<GameId, Vorentscheid>>;
  /**
   * Wird nach dem Tischbau gerufen, bevor die Bots auffuellen — dort setzt
   * der Cup seine Hausspieler auf die freien Plaetze (cup-hausspieler.ts).
   * Ein Fehler darin kippt den Tisch nicht: Dann fuellen eben Bots auf.
   */
  readonly nachBau?: (tischId: string, gameId: GameId) => Promise<void>;
}

/**
 * Die groesste Tischgroesse, die das Spiel kann.
 *
 * Robins Wunsch ist "alle Gefundenen, Rest mit Bots" — also der groesste
 * Tisch, den das Modul zulaesst. Ausnahme ist ein Modul mit `suchSitze`:
 * Tafelrunde sucht seit dem 28.11.2026 vier statt acht (siehe dort).
 */
export function zielSitze(gameId: GameId): number {
  const meta = requireModule(gameId).meta;
  if (meta.suchSitze !== undefined && meta.seatCounts.includes(meta.suchSitze)) return meta.suchSitze;
  return Math.max(...meta.seatCounts);
}

/**
 * Die Sitzzahl, die ein Suchender ausdruecklich gewaehlt hat — oder null fuer
 * die Groesse ab Werk (`zielSitze`). Seit dem 23.11.2026, fuer Filler
 * Extreme "1v1 oder 1v1v1v1" (Wunsch Niklas, 21.11.2026).
 *
 * Erlaubt ist neben der Werksgroesse nur, was das Modul als
 * `sitzeNurMitRegelsatz` anbietet — also nicht jede Zahl aus `seatCounts`.
 * Das ist Absicht: Fuer alle anderen Spiele bleibt die Suche bei ihrer
 * Werksgroesse (seit dem 28.11.2026 fuer die meisten `suchSitze: 4`, sonst die
 * groesste Sitzzahl), auch wenn ein Client eine Zahl mitschickt. Ob der Regelsatz die Zahl traegt (zu viert nur
 * Extreme), entscheidet danach `validateConfig` in `betritt`.
 *
 * Die Werksgroesse wird zu null, damit ein Client, der "2" ausdruecklich
 * schickt, im selben Topf steht wie einer, der gar nichts schickt.
 */
function gewaehlteSitze(gameId: GameId, sitze: number | null | undefined): number | null {
  if (sitze === null || sitze === undefined || sitze === zielSitze(gameId)) return null;
  const extra = requireModule(gameId).meta.sitzeNurMitRegelsatz ?? [];
  if (!extra.includes(sitze)) {
    throw new RuleSetInvalidError([
      { path: 'seats', messageKey: 'error.seatCountUnsupported', severity: 'error' },
    ]);
  }
  return sitze;
}

/**
 * Eine Rundenzahl, die durch die Geberrotation aufgeht und unter der Grenze
 * bleibt. Der Vorschlag des Moduls kommt zuerst; passt keiner, tut es die
 * Rotation selbst (die geht immer auf).
 *
 * Seit dem 28.11.2026 davor noch die Rundenzahl der SPIELART, sofern das
 * Modul ihr eine mitgibt (`Spielart.runden` in game-api) und sie aufgeht.
 * Anlass ist Golf: Ein Kurs hat sechs bis neun Bahnen, der erste Vorschlag
 * des Moduls sind zwei Loecher. Die Spielart wird ueber `variante` gefunden —
 * dasselbe Feld, nach dem die Schlange topft; hier steht also kein Spielname.
 *
 * Exportiert für den Gruppenstart (gruppe/dienst.ts): Der nahm bis zum
 * 29.11.2026 `suggestedRounds(sitze)[0]` — bei Golf zwei Löcher, und eine
 * Gruppe spielte von jedem Kurs nur die ersten beiden Bahnen (Robin:
 * „Eisberg kam mir sehr kurz vor").
 */
export function rundenFuer(gameId: GameId, sitze: number, config: unknown = null): number {
  const meta = requireModule(gameId).meta;
  const rotation = meta.rotationSize(sitze);
  const grenze = MAX_ROUNDS.on_request;
  const variante =
    typeof config === 'object' && config !== null ? (config as Record<string, unknown>)['variante'] : undefined;
  const ausSpielart = meta.spielarten?.find((art) => art.id === variante)?.runden;
  if (
    ausSpielart !== undefined &&
    ausSpielart % rotation === 0 &&
    ausSpielart >= rotation &&
    ausSpielart <= grenze
  ) {
    return ausSpielart;
  }
  const passend = meta
    .suggestedRounds(sitze)
    .find((r) => r % rotation === 0 && r >= rotation && r <= grenze);
  return passend ?? rotation;
}

/**
 * Rundenzahlen, die man für einen Tisch dieser Größe wählen kann (Tom,
 * 05.12.2026: „bei Doppelkopf … kann man nicht einstellen, wie viele Runden
 * man spielen möchte“). Leer heißt: Eine Partie ist ein Spiel, es gibt nichts
 * zu wählen (Schach, Filler …), oder die Spielart legt die Runden fest (Golf:
 * die Bahnen des Kurses).
 *
 * Die Zahlen kommen aus dem Modul: seine Vorschläge, dazu bei Spielen mit
 * Geberrunde jedes Vielfache des Umlaufs bis zur Grenze — beim Doppelkopf zu
 * viert also 4, 8, 12, 16, 20. Jede Zahl ist ein ganzer Umlauf, damit alle
 * gleich oft geben. Die Mitspielersuche nimmt weiter `rundenFuer`, damit sich
 * die Suchenden nicht über die Rundenzahl in kleine Töpfe aufteilen.
 */
export function rundenWahl(gameId: GameId, sitze: number): number[] {
  const meta = requireModule(gameId).meta;
  if (meta.spielarten?.some((art) => art.runden !== undefined)) return [];
  const rotation = meta.rotationSize(sitze);
  const grenze = MAX_ROUNDS.on_request;
  const vielfache = rotation > 1 ? Array.from({ length: Math.floor(grenze / rotation) }, (_, i) => (i + 1) * rotation) : [];
  const alle = [...new Set([...meta.suggestedRounds(sitze), ...vielfache])]
    .filter((r) => Number.isInteger(r) && r >= rotation && r <= grenze && r % rotation === 0)
    .sort((a, b) => a - b);
  return alle.length > 1 ? alle : [];
}

export class Vermittlung {
  private readonly schlange: Suchschlange;
  private readonly beiFehler: (gameId: GameId, fehler: unknown) => void;
  private readonly anreicherung: Partial<Record<GameId, Anreicherung>>;
  private readonly vorentscheid: Partial<Record<GameId, Vorentscheid>>;
  private readonly nachBau: ((tischId: string, gameId: GameId) => Promise<void>) | undefined;

  constructor(
    private readonly db: Db,
    private readonly runtime: Anstupser,
    optionen: VermittlungOptionen = {},
  ) {
    this.schlange = new Suchschlange(optionen);
    this.beiFehler = optionen.beiFehler ?? (() => {});
    this.anreicherung = optionen.anreicherung ?? STANDARD_ANREICHERUNG;
    this.vorentscheid = optionen.vorentscheid ?? STANDARD_VORENTSCHEID;
    this.nachBau = optionen.nachBau;
  }

  /** Der Regelsatz, mit dem eingereiht wird: ohne Angabe die Vorgabe des Moduls, dann der Vorentscheid des Spiels. */
  private einreihConfig(gameId: GameId, config: unknown): unknown {
    const grund = config ?? requireModule(gameId).defaultConfig();
    const haken = this.vorentscheid[gameId];
    return haken ? haken(grund) : grund;
  }

  /**
   * Suche beginnen. Die Antwort ist schon der erste Stand.
   *
   * `config` ist der Regelsatz, mit dem der Suchende spielen will (seit dem
   * 06.09.2026, fuer die Spielart von Filler). Er wird HIER geprueft und nicht
   * erst beim Tischbau: Ein Regelsatz, der 30 Sekunden spaeter durchfaellt,
   * liesse den Spieler ohne Erklaerung mit "Suche beendet" zurueck. Ohne
   * `config` gilt die Vorgabe des Moduls, wie bisher.
   *
   * `sitze` ist die gewaehlte Tischgroesse (seit dem 23.11.2026, Filler
   * Extreme zu viert); ohne Angabe die Groesse ab Werk. Sie trennt den Topf
   * (siehe `schluessel` in schlange.ts) und wird ebenfalls HIER geprueft —
   * zusammen mit dem Regelsatz, weil erst beide zusammen sagen, ob der Tisch
   * geht: Vier Sitze im Nebel scheitern an `validateConfig`, nicht an der
   * Zahl allein.
   */
  async betritt(
    gameId: GameId,
    accountId: string,
    config: unknown = null,
    sitzeWahl: number | null = null,
  ): Promise<Suchstand> {
    // Wirft, wenn das Spiel gar nicht spielbar ist — vor dem Eintragen, damit
    // niemand in einer Schlange steht, aus der nie ein Tisch werden kann.
    const module = requireModule(gameId);
    const gewaehlt = gewaehlteSitze(gameId, sitzeWahl);
    // Mit gewaehlter Sitzzahl auch ohne Regelsatz pruefen: Die Vorgabe des
    // Moduls traegt die Sonderzahl in der Regel nicht (Filler: Nebel zu viert).
    if ((config !== null && config !== undefined) || gewaehlt !== null) {
      const sitze = gewaehlt ?? zielSitze(gameId);
      const fehler = module
        .validateConfig(config ?? module.defaultConfig(), sitze, rundenFuer(gameId, sitze, config))
        .filter((p) => p.severity === 'error');
      if (fehler.length > 0) throw new RuleSetInvalidError(fehler);
    }
    /*
     * Suchen und an einem Wartetisch sitzen schliessen einander aus.
     *
     * Ohne diese Zeile blieb der eben verabredete Freundestisch bestehen,
     * waehrend sein Gastgeber schon wieder in der Schnellsuche stand: Nach
     * 30 Sekunden baut die Vermittlung ihm einen zweiten Tisch, und die
     * Freunde sitzen vor einem Tisch, den niemand mehr startet. Dieselbe
     * Regel, die `createTable` und `joinTable` schon von der anderen Seite
     * durchsetzen.
     */
    await leaveOtherWaitingTables(this.db, accountId);
    // Ohne Regelsatz die Vorgabe des Moduls — und zwar HIER ausgeschrieben,
    // nicht als null: Der Topf haengt an der Spielart des Regelsatzes, und ein
    // alter Client ohne Rumpf soll bei den Nebel-Suchenden stehen, nicht in
    // einem eigenen Topf daneben.
    // Erst NACH der Pruefung: Geprueft wird der Wunsch, wie er kam; was der Vorentscheid daraus macht, nimmt das Modul ohnehin an.
    this.schlange.betritt(gameId, accountId, this.einreihConfig(gameId, config), gewaehlt);
    return this.abruf(gameId, accountId);
  }

  /**
   * Eine Gruppe sucht gemeinsam (Startseite mit Gruppe): alle Mitglieder in
   * EIN Fenster, damit sie am selben Tisch landen (`betrittGruppe` in
   * schlange.ts). Geprueft wird wie bei `betritt` — vor dem Eintragen.
   */
  async betrittGruppe(
    gameId: GameId,
    accountIds: readonly string[],
    config: unknown = null,
    sitzeWahl: number | null = null,
  ): Promise<void> {
    const module = requireModule(gameId);
    const standard = zielSitze(gameId);
    // Eine gewaehlte Sonderzahl wie bei `betritt` (Farbduell zu viert, seit dem 06.12.2026).
    const gewaehlt = gewaehlteSitze(gameId, sitzeWahl);
    if (gewaehlt !== null && accountIds.length > gewaehlt) throw badRequest('gruppeZuGross');
    const sitze = gewaehlt ?? (accountIds.length <= standard ? standard :
      Math.min(...module.meta.seatCounts.filter(n => n >= accountIds.length)));
    if (!Number.isFinite(sitze)) throw badRequest('gruppeZuGross');
    if ((config !== null && config !== undefined) || gewaehlt !== null) {
      const fehler = module.validateConfig(config ?? module.defaultConfig(), sitze, rundenFuer(gameId, sitze, config)).filter((p) => p.severity === 'error');
      if (fehler.length > 0) throw new RuleSetInvalidError(fehler);
    }
    for (const accountId of accountIds) await leaveOtherWaitingTables(this.db, accountId);
    this.schlange.betrittGruppe(gameId, accountIds, this.einreihConfig(gameId, config), sitze === standard ? null : sitze, sitze);
  }

  /** Der Suchstand eines Kontos, OHNE ein Lebenszeichen zu geben — fuer die Gruppe, die nachsieht, ob ihr Tisch steht. */
  stand(gameId: GameId, accountId: string): Suchstand {
    return this.schlange.stand(gameId, accountId);
  }

  /**
   * Aus jeder Suche austreten — die Gegenrichtung zu `betritt`, gerufen von
   * den Tischrouten, sobald jemand einen Tisch aufmacht oder betritt.
   */
  verlaesstAlle(accountId: string): void {
    this.schlange.verlaesstUeberall(accountId);
  }

  /**
   * Nachfragen. Das ist zugleich das Lebenszeichen des Suchenden und der
   * Antrieb der ganzen Vermittlung: Ein eigener Zeitgeber waere ueberfluessig,
   * denn wer nicht mehr nachfragt, sucht auch nicht mehr.
   */
  async abruf(gameId: GameId, accountId: string): Promise<Suchstand> {
    this.schlange.lebenszeichen(gameId, accountId);
    await this.reife();
    return this.schlange.stand(gameId, accountId);
  }

  /** Abbrechen. */
  verlaesst(gameId: GameId, accountId: string): void {
    this.schlange.verlaesst(gameId, accountId);
  }

  /** Suchende je Spiel ueber alle Toepfe, ohne `ohne` (Quick-Play, schlange.ts). */
  wartendeJeSpiel(ohne?: string): Map<GameId, number> {
    return this.schlange.wartendeJeSpiel(ohne);
  }

  /**
   * Dort einreihen, wo in diesem Spiel schon die meisten warten — mit deren
   * Regelsatz und Sitzzahl (`vollsterTopf` in schlange.ts). Wartet niemand,
   * gilt `ersatz` (Quick-Play: die Vorgabe-Spielart), ohne ihn die Vorgabe
   * des Moduls, wie bei `betritt` ohne Angaben.
   */
  async betrittBeiDenWartenden(gameId: GameId, accountId: string, ersatz: unknown = null): Promise<Suchstand> {
    const topf = this.schlange.vollsterTopf(gameId, accountId);
    if (!topf) return this.betritt(gameId, accountId, ersatz, null);
    return this.betritt(gameId, accountId, topf.config ?? null, topf.sitze ?? null);
  }

  /** Alles, was jetzt losgehen kann, an Tische setzen. */
  async reife(): Promise<void> {
    for (const runde of this.schlange.faellig(zielSitze)) {
      try {
        const beteiligte = await this.tischBauen(
          runde.gameId,
          runde.accountIds,
          runde.config,
          runde.sitze,
        );
        const geblieben = await this.abspringerHerunter(
          runde.gameId,
          beteiligte.tischId,
          beteiligte.accountIds,
        );
        // Haben ALLE waehrend des Baus abgebrochen, ist der Tisch schon
        // verfallen (`leaveLobby` gibt den letzten leeren Tisch auf). Ihn
        // anzustupsen waere ein Weckruf fuer niemanden.
        if (geblieben.length > 0) {
          this.schlange.vermittelt(runde.gameId, geblieben, beteiligte.tischId);
          this.runtime.notify(beteiligte.tischId);
        }
      } catch (fehler) {
        this.beiFehler(runde.gameId, fehler);
      } finally {
        // Waehrend `tischBauen` lief, galten alle aus der Runde als "im Bau"
        // (siehe Suchschlange.imBau). Wer jetzt kein Ergebnis hat, faengt
        // beim naechsten Abruf von vorn an.
        this.schlange.bauBeendet(runde.gameId, runde.accountIds);
      }
    }
  }

  /**
   * Wer waehrend des Tischbaus abgebrochen hat, kommt wieder herunter.
   *
   * `faellig` nimmt die Runde aus dem Fenster, dann laeuft `tischBauen` —
   * in der Produktion gut eine Sekunde. Drueckt ein Spieler in dieser Zeit
   * Abbrechen, kann die Schlange nur vermerken, dass er weg will
   * (`imBauAbgesprungen`): Sein Sitz steht da schon in der Datenbank, und
   * sie kennt keinen Tisch. Bliebe er sitzen, waere er ein leerer Stuhl, der
   * nie wieder besetzt wird — sein Client hat die Suche verlassen und fragt
   * nicht mehr nach —, und die Partie liefe nach der Abwesenheitsfrist aus.
   * Genau das Symptom, gegen das `imBau` gebaut wurde, nur ueber den
   * Abbrechen-Knopf.
   *
   * Zurueck kommen die Konten, die geblieben sind. Nur sie bekommen ein
   * Ergebnis; der Abspringer soll von vorn anfangen, nicht an einen Tisch
   * geschickt werden, den er eben abgelehnt hat.
   */
  private async abspringerHerunter(
    gameId: GameId,
    tischId: string,
    accountIds: readonly string[],
  ): Promise<string[]> {
    const geblieben: string[] = [];
    for (const accountId of accountIds) {
      if (!this.schlange.imBauAbgesprungen(gameId, accountId)) {
        geblieben.push(accountId);
        continue;
      }
      try {
        await leaveLobby(this.db, tischId, accountId);
      } catch (fehler) {
        // Einer, der nicht mehr herunterkommt (der Tisch laeuft schon),
        // darf den Tisch der anderen nicht kippen — gemeldet wird es
        // trotzdem, sonst verschwindet der alte Fehler wieder still.
        this.beiFehler(gameId, fehler);
      }
    }
    return geblieben;
  }

  private async tischBauen(
    gameId: GameId,
    accountIds: readonly string[],
    config: unknown | null,
    gewaehlt: number | null,
  ): Promise<{ tischId: string; accountIds: string[] }> {
    const module = requireModule(gameId);
    // Die Sitzzahl des Fensters; die Luecke bis dahin fuellen unten die Bots
    // (`fillWithBots`) — zu viert also bis zu drei.
    const sitze = gewaehlt ?? zielSitze(gameId);

    const [erster, ...rest] = accountIds;
    // faellig() gibt nie eine leere Runde zurueck; die Zusicherung steht
    // trotzdem hier, weil der Rest dieser Funktion sonst still Unsinn baut.
    if (!erster) throw new Error('leere Suchrunde');

    // Der Regelsatz des Fensters — bei Filler traegt er die Spielart; ohne
    // einen bleibt es bei der Vorgabe des Moduls. Danach darf der Haken des
    // Spiels noch etwas dazulegen, das nur der Server weiss (bei Mememory
    // die freigegebenen Uploads). Kein eigener Auffangzweig darum: Der
    // Haken liest aus derselben Datenbank, die `createTable` gleich braucht
    // — faellt sie aus, faellt der Tisch ohnehin aus.
    const grundConfig = config ?? module.defaultConfig();
    const haken = this.anreicherung[gameId];
    const tischConfig = haken ? await haken(this.db, grundConfig) : grundConfig;

    const table = await createTable(this.db, {
      accountId: erster,
      gameId,
      config: tischConfig,
      seats: sitze,
      rounds: rundenFuer(gameId, sitze, tischConfig),
      // Nicht `public`: Der Tisch ist bereits vergeben. Stuende er in der
      // Lobby, koennte ein Fremder in der Zehntelsekunde bis zum Start einen
      // Platz nehmen, der einem Suchenden dieser Runde gehoert.
      visibility: 'on_request',
      // Der Rest sind Bots — das ist der Kern des Wunsches: Nach 30 Sekunden
      // wird gespielt, nicht weiter gewartet.
      fillWithBots: true,
      // … und die heissen wie Menschen: Wer online gesucht hat, soll nicht
      // sehen, dass am Ende Bots kamen (Robin, 04.12.2026).
      botNamen: true,
    });

    const beteiligte = [erster];
    for (const accountId of rest) {
      try {
        await joinTable(this.db, table.id, accountId);
        beteiligte.push(accountId);
      } catch (fehler) {
        // Einer, der nicht hineinkommt (voll, blockiert, kein Guthaben), darf
        // die Runde der anderen nicht kippen. Er bekommt kein Ergebnis und
        // sucht von vorn.
        this.beiFehler(gameId, fehler);
      }
    }

    if (this.nachBau) {
      try {
        await this.nachBau(table.id, gameId);
      } catch (fehler) {
        this.beiFehler(gameId, fehler);
      }
    }

    return { tischId: table.id, accountIds: beteiligte };
  }
}
