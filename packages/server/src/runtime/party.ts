/**
 * Laufende Partien.
 *
 * Der Server haelt die Partie massgeblich im Arbeitsspeicher und schreibt nach
 * JEDER Aktion einen Snapshot in die Datenbank. Railway startet den Container
 * bei jedem Deploy neu; reiner Arbeitsspeicher wuerde alle laufenden Tische
 * verwerfen.
 *
 * Dass alle Mitspieler dasselbe sehen, folgt nicht aus der Speicherung,
 * sondern aus der Serverhoheit: Kein Client berechnet Zustand.
 *
 * Diese Datei kennt kein einzelnes Kartenspiel. Alles Spielabhaengige laeuft
 * ueber GameModule.
 */

import { randomBytes, randomInt } from 'node:crypto';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { AnyGameModule, BotLevel, GameId, PartyStanding } from '@brauweg/game-api';
import { ZUGZEIT_HOECHST_MS } from '@brauweg/game-api';

import type { Db } from '../db/types.js';
import * as s from '../db/schema.js';
import { conflict, forbidden, notFound } from '../errors.js';
import { requireModule } from '../games/registry.js';
import {
  countsForRanking,
  isReadyToStart,
  wertungVon,
  pauseTable,
  resumeTable,
  istUebungstisch,
  tableBotLevel,
  tableWithSeats,
  touch,
} from '../tables/service.js';
import {
  PLACEMENT_TROPHIES,
  applyDelta,
  awardForParty,
  type Placement,
} from '../trophies.js';
import { xpFuerPartie } from '../level.js';
import { recordPartyResult } from '../clubs/war.js';
import { fortschreiben } from '../quests.js';
import { uebungGespielt } from '../lernpfad.js';
import { einsatzVon, zahleAus, zieheEinsatz } from '../brojetons.js';
import { verbucheBestleistungen } from '../bestleistung.js';
import { spielZaehlen } from '../herkunft.js';
import { type Ausgang, partieBeginnZaehlen, tischart, zaehleAmTisch } from '../statistik.js';
import { xpMitBoost } from '../boosts.js';
import { siegesKisteVergeben } from '../kisten-dienst.js';
import { cupBuchen } from '../cup-dienst.js';

/**
 * So lange darf eine Sieges-Kiste das Partie-Ende aufhalten. Die Transaktion
 * selbst gibt nach 2 s Sperrwarten auf (`lock_timeout`); diese Frist fängt
 * den Rest ab, etwa einen erschöpften Verbindungspool. Läuft sie ab, geht die
 * Schlussmeldung ohne Kiste raus — kommt die Kiste danach doch noch an, steht
 * sie im Regal, nur der Hinweis am Tisch fehlt.
 */
const KISTEN_FRIST_MS = 4_000;

function mitFrist<T>(arbeit: Promise<T>, ms: number): Promise<T> {
  let uhr: ReturnType<typeof setTimeout> | undefined;
  const frist = new Promise<never>((_, nein) => {
    uhr = setTimeout(() => nein(new Error(`Frist von ${ms} ms abgelaufen`)), ms);
    uhr.unref?.();
  });
  return Promise.race([arbeit, frist]).finally(() => clearTimeout(uhr));
}

/** Die Menschen eines Tisches fuer den Team-Abzug der Statistik (src/teamkonten.ts). */
function menschenAm(party: LiveParty): (string | null)[] {
  return party.seats.filter((sitz) => !sitz.permanentBot).map((sitz) => sitz.accountId);
}
import { zuletztEintragen } from '../zuletzt.js';

export interface RuntimeOptions {
  /** 60 Sekunden je Zug, serverseitig gemessen. */
  readonly turnTimeoutMs?: number;
  /** Kurze Pause vor Botzuegen, damit der Tisch nicht ruckartig durchlaeuft. */
  readonly botDelayMs?: number;
  /**
   * Obergrenze fuer jede Schaupause des Moduls. Die Dauer nennt das Modul
   * (uhrlos), gemessen wird sie hier — also gehoert auch die Grenze hierher.
   * Ohne sie muesste ein Test, der auf die Zeit NACH einer Pause zielt, die
   * volle Pause absitzen: eine Vorbehaltsfrist dauert 30 Sekunden.
   */
  readonly interludeMaxMs?: number;
  /**
   * Obergrenze fuer jede Phasenfrist des Moduls (`phaseMs`). Aus demselben
   * Grund wie `interludeMaxMs` und aus demselben Grund hier und nicht im
   * Modul: Die Platzierungsphase von Tafelrunde dauert echte 45 Sekunden.
   */
  readonly phaseMaxMs?: number;
  /**
   * Ab wann ein Sitz als verlassen gilt: so lange weg, ohne wiederzukommen.
   *
   * Gemessen an der Uhr und nicht in verpassten Zuegen. Ein Sitz kommt je
   * Stich einmal dran; drei verpasste Zuege sind je nach Spielart eine Minute
   * oder zehn. Gemeint war immer die Zeit.
   */
  readonly absenceMs?: number;
  /**
   * Wie lange eine beendete Partie im Speicher bleibt, damit Partie-Ende und
   * Revanche noch darauf zugreifen koennen.
   */
  readonly finishedRetentionMs?: number;
}

interface Seat {
  readonly index: number;
  readonly accountId: string | null;
  /** Dauerhafter Bot (aufgefuellter Platz), nicht die Uebernahme bei Timeout. */
  readonly permanentBot: boolean;
}

export interface LiveParty {
  readonly tableId: string;
  readonly partyId: string;
  readonly gameId: GameId;
  readonly module: AnyGameModule;
  readonly seats: readonly Seat[];
  /**
   * Spielstaerke der Bots dieses Tisches. Beim Start aus den Tischfiltern
   * uebernommen und danach fest — die Stufe aendert sich nicht mitten in der
   * Partie. Nur Doppelkopf wertet sie derzeit aus; die uebrigen Module
   * ignorieren den Parameter.
   */
  readonly botLevel: BotLevel;
  /** Sichtbarkeit des Tisches — Clantische werden nicht nach Offline-Zeit aufgeloest. */
  readonly visibility: s.TableVisibility;
  state: unknown;
  revision: number;
  /** Sitze, fuer die gerade ein Bot uebernimmt. Fuer alle sichtbar. */
  readonly botControlled: Set<number>;
  /**
   * Sitze eines Broweg-Admins, fuer den gerade VERDECKT ein Bot auf hoechster
   * Stufe spielt (admin.ts, `vertretungAn`). Anders als `botControlled`
   * erscheint das nirgends: nicht in `botSeats`, nicht als `isBot` am Sitz,
   * und die Zugzeit laeuft am Bildschirm wie bei einem Menschen.
   */
  readonly vertreten: Set<number>;
  readonly leftSeats: Set<number>;
  /**
   * Seit wann ein Sitz weg ist, als Zeitstempel. Gesetzt beim ersten
   * verpassten Zug ODER beim Verlust der Verbindung, geloescht, sobald der
   * Spieler handelt oder wieder da ist.
   */
  readonly absentSince: Map<number, number>;
  readonly online: Set<number>;
  segmentsWritten: number;
  /**
   * Uebungstisch aus dem Lernpfad (`istUebungstisch`): endet nach der ersten
   * Runde, und die zaehlt fuer die Lernserie der Menschen am Tisch. Ein Spiel
   * ohne Runden (Tafelrunde) zaehlt am Ende der Partie (afterAction).
   */
  readonly uebung: boolean;
  /**
   * Diese Partie endet, sobald die laufende Runde durch ist.
   *
   * Nur ein reiner Vierertisch kommt hierher: Sitzt ohnehin ein Bot mit, wird
   * gar nicht aufgeloest. Und aufgeloest wird nie mitten in der Runde — die
   * spielen Bots zu Ende, abgerechnet wird eine ganze Runde. Genau das ging
   * am 19. August schief: ein Kreuz-Solo brach mit fuenf Karten auf der Hand ab.
   */
  endAfterRound: boolean;
  /** Vereinbarte Rundenzahl des Tisches (`maxRounds`). */
  readonly runden: number;
  /**
   * Abgebrochen, weil jemand gegangen ist, aber mindestens zur Haelfte
   * gespielt: Der Cup zaehlt die Partie fuer alle, die geblieben sind.
   * Gesetzt in `afterAction`, gelesen nur in `cupBuchen` — Statistik, Kisten
   * und Trophaeen behandeln sie weiter wie jeden Abbruch.
   */
  cupTrotzAusstieg: boolean;
  turnDeadline: number | null;
  /**
   * Ende der laufenden Schaupause (interludeMs des Moduls), z.B. der
   * Rundenabrechnung. Bleibt ueber Zwischen-Aktionen wie "Weiter" stehen,
   * sonst schoebe jeder Tipp die Frist wieder auf.
   */
  interludeDeadline: number | null;
  /** Merkmal der Schaupause, zu der `interludeDeadline` gehört (`interludeKey` des Moduls). */
  interludeMarke: string | number | null;
  /**
   * Ende der laufenden Phase (phaseMs des Moduls), z.B. der Platzierungsphase
   * von Tafelrunde. Anders als die Zugzeit gilt sie fuer den ganzen Tisch und
   * bleibt ueber Aktionen hinweg stehen — sonst faellt sie bei einem Spiel, in
   * dem alle gleichzeitig handeln, bei jedem Kauf auf den vollen Wert zurueck.
   */
  phaseDeadline: number | null;
  /**
   * Merkmal der Phase, zu der `phaseDeadline` gehoert (`phaseKey` des Moduls).
   *
   * Nur fuer Module, deren Phasen ohne Zwischenschritt aufeinanderfolgen: Dort
   * gibt es kein null zwischen zwei Fristen, an dem eine neue Phase zu erkennen
   * waere (Eiland — siehe `phaseKey` in game-api). Module ohne `phaseKey`
   * lassen das Feld auf null; fuer sie bleibt das null von `phaseMs` das
   * Merkmal.
   */
  phaseMarke: string | number | null;
  /**
   * Schachuhr (`schachuhr` in game-api): welcher Sitz gerade Zeit verbraucht
   * und seit wann. Gesetzt nur beim Wechsel des Sitzes am Zug — `schedule`
   * kommt auch nach Wiederverbinden oder einer Botpause, und dabei darf die
   * Uhr nicht von vorn anfangen.
   *
   * Nur im Speicher, nicht im Snapshot: Nach einem Neustart laeuft die Uhr
   * ab dem Wiederanlauf weiter. Die Ausfallzeit geht so keinem Spieler
   * verloren; gebucht ist ohnehin alles bis zum letzten Zug (im Zustand des
   * Moduls).
   */
  uhrSitz: number | null;
  uhrSeit: number;
  timer: NodeJS.Timeout | null;
  offlineTimer: NodeJS.Timeout | null;
  /** Gesetzt, solange der Clantisch pausiert ist. */
  paused: boolean;
  finished: boolean;
  /**
   * Gesetzt, solange `finish` die Partie abrechnet: zwischen dem Setzen von
   * `finished` und dem Eintrag der Buchungen in `awards`.
   *
   * Das Feld gibt es, weil `finished` zwei Aufgaben hatte, die verschiedene
   * Zeitpunkte brauchen. Nach innen ist es der Riegel: Ab dem ersten Moment
   * der Abrechnung darf keine Aktion, kein Timer und kein Bot den Zustand
   * noch anfassen — deshalb wird es ganz am Anfang von `finish` gesetzt.
   * Nach aussen ist es die Aussage "die Partie ist fertig, hier ist das
   * Ergebnis" — und die stimmt erst, wenn die Trophaeen gebucht sind, denn
   * die Partienachricht traegt sie aus `awards`.
   *
   * Dazwischen liegen ein gutes Dutzend Datenbankschreibungen. Ein Rundruf,
   * der in diese Luecke faellt — und das tun sie: `emit` ist ein `void
   * this.broadcast(...)`, und dessen erste Abfrage kann genau hier zurueck
   * kommen —, schickte eine Sicht mit `finished: true` samt einer
   * Partienachricht mit LEERER Trophaeenliste. Am Bildschirm ist das ein
   * Partie-Ende ohne Wertung, das Sekundenbruchteile spaeter durch den
   * richtigen Rundruf ersetzt wird; in der Pruefstrecke war es der
   * Wackler "0 !== 4" in stats.test.ts (CI, 19./20.09.2026).
   *
   * `viewFor` meldet deshalb `finished` erst, wenn hier wieder false steht.
   * Wichtig fuer `resume`: Dort ist der Wert false, eine laengst beendete und
   * abgerechnete Partie meldet ihr Ende also sofort.
   */
  abrechnungLaeuft: boolean;
  /**
   * Gebuchte Trophaeen nach Partie-Ende, je Sitz. Leer bei Tischen, die nicht
   * fuer die Rangliste zaehlen. Bleibt am Objekt, damit der Rundruf sie ans
   * Partie-Ende haengen kann - gewonnene Trophaeen, die niemand sieht, sind
   * keine.
   */
  awards: readonly { seat: number; delta: number; reason: string }[];
  /**
   * Zaehlt die Partie fuer die Rangliste (`countsForRanking`), festgestellt
   * beim Start. Geht in die Partienachricht, damit der Bildschirm die
   * −10-Warnung nur dort zeigt, wo die Strafe auch gebucht wird.
   */
  gewertet: boolean;
  /** Bewusst gegen Bots angelegt (`botTisch`): schlechtere Kisten-Verteilung. */
  botTisch: boolean;
  /** Trainingstisch (Regelsatz `training`): keine Wertung und keine Kisten. */
  training: boolean;
  /**
   * Sieges-Kisten nach Partie-Ende, je Sitz: welche Art, oder `voll`, wenn
   * das Regal keinen Platz mehr hatte. Wie `awards` am Objekt, damit der
   * Rundruf sie ans Partie-Ende haengen kann.
   */
  kisten: readonly { seat: number; art?: string; voll?: boolean }[];
  /** Cup-Pokale je Sitz nach Partie-Ende (cup-dienst.ts), leer außerhalb des Cups. */
  cupPokale: readonly { seat: number; pokale: number; boost: number; plus: number }[];
}

/**
 * `nurSicht` heisst: Es hat sich nichts an Tisch und Sitzen geaendert,
 * sondern nur am Spielstand. Der Rundruf darf sich dann die Abfragen nach
 * Tischzeile, Sitzen und Anzeigenamen sparen.
 *
 * Fuer ein Kartenspiel ist das Feinschliff — dort faellt eine Aktion je
 * Sekunden an. Feldherr rundruft mehrmals je Sekunde ueber Minuten hinweg,
 * und drei Datenbankfragen je Zug legen sich als Wartezeit direkt auf die
 * Zeit zwischen Tipp und sichtbarem Zug.
 */
export type RuntimeListener = (tableId: string, nurSicht: boolean) => void;
/** Die Konten, die gerade am Tisch verbunden sind. */
export type AnwesendAbfrage = (tableId: string) => Iterable<string>;

/**
 * Wie lange vor dem naechsten Botzug gewartet wird: der Takt der Laufzeit,
 * gedeckelt durch den des Moduls (`meta.botTaktHoechstMs`, game-api).
 *
 * NUR NACH UNTEN. Ein Modul, dessen Bot je Runde ein Dutzend Handgriffe macht
 * (Tafelrunde), kuerzt den Takt damit; verlaengern kann ihn keines. Sonst
 * saesse ein Test, der die Laufzeit ausdruecklich auf `botDelayMs: 0` stellt,
 * die Pause dieses Moduls trotzdem ab — und zwar in jedem Zug jeder Partie.
 *
 * Eigene Funktion und nicht drei Zeichen an der Aufrufstelle, weil es zwei
 * Aufrufstellen sind (Zug und Schaupause) und weil die Richtung des `min` das
 * Einzige ist, was man hier falsch machen kann.
 */
export function botTaktMs(plattform: number, modul: number | undefined): number {
  return modul === undefined ? plattform : Math.min(plattform, modul);
}

/**
 * Wartezeit vor einem Botzug, mit der Startpause des Moduls
 * (`meta.startpauseMs`, game-api) vor dem ersten Zug der Partie.
 *
 * `ersterZug` haengt an der Revision: Der Start schreibt genau einen
 * Snapshot (Revision 1), jeder Zug einen weiteren. So greift die Pause auch,
 * wenn der Server zwischen Start und erstem Zug neu startet. Steht die
 * Laufzeit auf 0 (Tests), bleibt es bei 0 — sonst warteten alle
 * Mememory-Tests zweieinhalb Sekunden je Partie.
 */
export function botWarteMs(takt: number, plattform: number, startpause: number | undefined, ersterZug: boolean): number {
  if (!ersterZug || startpause === undefined || plattform <= 0) return takt;
  return Math.max(takt, startpause);
}

const DEFAULTS = {
  turnTimeoutMs: 60_000,
  // 0,8 s zwischen den Botzuegen: schnell genug, dass der Tisch fliesst,
  // langsam genug, dass man jede gelegte Karte einzeln wahrnimmt. Ein Spiel,
  // in dem ein Bot je Runde ein Dutzend Handgriffe macht statt einen Stich zu
  // bedienen, kuerzt das ueber `meta.botTaktHoechstMs` — siehe `botTaktMs`.
  botDelayMs: 800,
  interludeMaxMs: Number.POSITIVE_INFINITY,
  phaseMaxMs: Number.POSITIVE_INFINITY,
  absenceMs: 5 * 60_000,
  finishedRetentionMs: 10 * 60_000,
};

/**
 * Sitzt an diesem Tisch ohnehin ein Bot?
 *
 * Danach richtet sich, was bei einem verschwundenen Spieler passiert. An
 * einem aufgefuellten Tisch ist ein Bot mehr kein Bruch, sondern der
 * Normalfall — dort uebernimmt er den Platz und die Partie laeuft zu Ende.
 * Nur ein reiner Vierertisch loest sich auf, denn dort ersetzt der Bot einen
 * Mitspieler, mit dem die anderen drei verabredet waren.
 */
function hatBotSitze(party: LiveParty): boolean {
  return party.seats.some((seat) => seat.permanentBot);
}

export class PartyRuntime {
  private readonly live = new Map<string, LiveParty>();
  /** Laufende Start-/Wiederaufnahmeversuche, damit keiner doppelt laeuft. */
  private readonly starting = new Map<string, Promise<LiveParty>>();
  private readonly listeners = new Set<RuntimeListener>();
  /** Wer gerade am Tisch verbunden ist — der Gateway weiss es, siehe `onAnwesend`. */
  private readonly anwesendAbfragen = new Set<AnwesendAbfrage>();
  private readonly opts: Required<RuntimeOptions>;
  /**
   * Wer eine Partie gewinnt (Platz 1, echtes Konto) — für den Dezember-Kalender
   * (src/kalender-belohnung.ts): Ein Sieg hinter einem offenen Türchen bringt
   * eine Belohnung. Von außen gesetzt (index.ts), damit die Laufzeit den
   * Kalender nicht kennen muss. Ein Fehler darin darf die Wertung nie stören.
   */
  beiSieg: ((accountId: string, gameId: string) => Promise<void>) | null = null;
  /**
   * Kisten-Rework an (Umfang `kisten`, src/umfang.ts): Sieges-Kisten am
   * Partie-Ende und die neue Trophaeen-Regel. Von aussen gesetzt (index.ts),
   * wie `beiSieg`. Vorgabe an, wie auf staging und in jedem Test.
   */
  kistenAn = true;
  /**
   * Muss man seine Adresse bestaetigen (index.ts, `bestaetigungPflicht`)? Dann
   * zaehlt ein Gegner ohne Bestaetigung im Cup nur wie ein Gast.
   */
  bestaetigungPflicht = true;

  constructor(
    private readonly db: Db,
    options: RuntimeOptions = {},
  ) {
    this.opts = { ...DEFAULTS, ...options };
  }

  onUpdate(listener: RuntimeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Meldet eine Abfrage an, welche Konten gerade an einem Tisch verbunden sind.
   *
   * Noetig fuer den Moment, in dem eine Partie entsteht: Im Wartebereich sind
   * alle laengst per `join` da, ihr `setPresence(true)` lief aber ins Leere,
   * weil es noch keine Partie gab — und ein neues `join` schickt beim Start
   * niemand. `online` blieb leer, und sobald EINER die Verbindung verlor, hielt
   * die Laufzeit den ganzen Tisch fuer verlassen und beendete ihn nach
   * `absenceMs` als „verbindung_verloren" (27.12.2026).
   */
  onAnwesend(abfrage: AnwesendAbfrage): () => void {
    this.anwesendAbfragen.add(abfrage);
    return () => this.anwesendAbfragen.delete(abfrage);
  }

  /**
   * Traegt ein, wer beim Entstehen der Partie schon verbunden ist.
   *
   * Muss ohne `await` direkt auf `live.set` folgen: Was davor passiert, steht
   * in der Abfrage, was danach passiert, kommt ueber `setPresence`. Ohne
   * angemeldete Abfrage weiss die Laufzeit nichts und traegt auch nichts ein.
   */
  private anwesendeEintragen(party: LiveParty): void {
    if (this.anwesendAbfragen.size === 0) return;
    const da = new Set([...this.anwesendAbfragen].flatMap((abfrage) => [...abfrage(party.tableId)]));
    for (const seat of party.seats) {
      if (!seat.accountId || seat.permanentBot) continue;
      if (da.has(seat.accountId)) party.online.add(seat.index);
      // Wo nur der Verbindungsverlust zaehlt, stellt sonst niemand die Uhr fuer
      // jemanden, der den Tisch nie oeffnet: Er gaelte fuer immer als da.
      else if (party.module.meta.abwesendNurOhneVerbindung) party.absentSince.set(seat.index, Date.now());
    }
  }

  private emit(tableId: string, nurSicht = false): void {
    for (const listener of this.listeners) listener(tableId, nurSicht);
  }

  get(tableId: string): LiveParty | undefined {
    return this.live.get(tableId);
  }

  /**
   * Rundmeldung von aussen anstossen, etwa nachdem jemand ueber HTTP
   * beigetreten ist. Ohne das saessen die bereits Verbundenen im Wartebereich
   * und saehen nicht, dass sich der Tisch fuellt.
   */
  notify(tableId: string): void {
    this.emit(tableId);
  }

  /** Beendet alle Timer. Ohne das haelt ein Testlauf den Prozess offen. */
  shutdown(): void {
    for (const party of this.live.values()) {
      if (party.timer) clearTimeout(party.timer);
      if (party.offlineTimer) clearTimeout(party.offlineTimer);
    }
    this.live.clear();
  }

  // -------------------------------------------------------------------------
  // Start und Wiederaufnahme
  // -------------------------------------------------------------------------

  /**
   * Startet oder holt eine Partie - hoechstens einmal je Tisch gleichzeitig.
   *
   * Zwischen der Pruefung und dem Eintrag in `live` liegen mehrere await.
   * Zwei gleichzeitige join-Nachrichten liefen frueher beide hindurch und
   * legten zwei Partien mit eigenen Timern auf denselben Tisch - mit
   * widerspruechlichen Snapshots und doppelt gebuchten Trophaeen. Der Riegel
   * wird deshalb VOR dem ersten await gesetzt.
   */
  async start(tableId: string): Promise<LiveParty> {
    const existing = this.live.get(tableId);
    if (existing) return existing;
    const laufend = this.starting.get(tableId);
    if (laufend) return laufend;
    const versuch = this.startUnsafe(tableId).finally(() => this.starting.delete(tableId));
    this.starting.set(tableId, versuch);
    return versuch;
  }

  private async startUnsafe(tableId: string): Promise<LiveParty> {

    const { table, seats } = await tableWithSeats(this.db, tableId);
    if (table.status === 'running') return this.resume(tableId);
    if (table.status !== 'waiting') throw conflict('tableNotStartable');
    if (!isReadyToStart(table, seats)) throw conflict('tableNotFull');

    const module = requireModule(table.gameId);
    const [rs] = await this.db
      .select({ config: s.ruleSet.config })
      .from(s.ruleSet)
      .where(
        and(eq(s.ruleSet.id, table.ruleSetId), eq(s.ruleSet.version, table.ruleSetVersion)),
      );
    if (!rs) throw notFound('ruleSetUnknown');

    const chipFeld = module.meta.chipStackField;
    if (chipFeld) {
      const buyIn = einsatzVon(rs.config, chipFeld);
      const menschen = seats
        .filter((seat): seat is typeof seat & { accountId: string } => !!seat.accountId && !seat.isBot)
        .map((seat) => ({ accountId: seat.accountId, seat: seat.seatIndex }));
      await zieheEinsatz(this.db, tableId, menschen, buyIn);
    }

    // Der Seed bestimmt jedes Geben. Er wird gespeichert, damit die Partie aus
    // Seed und Aktionsfolge exakt nachvollziehbar bleibt.
    //
    // Beides kommt aus der kryptografischen Quelle, nie aus Math.random():
    // Wer die Karten vorhersagen kann, gewinnt jede Partie. Die Hexbasis ist
    // das, woraus die Gaben wirklich entstehen; 128 Bit lassen sich nicht
    // durchprobieren, auch nicht mit den eigenen zwoelf Karten als Anhalt.
    const seed = randomInt(2 ** 31);
    const seedHex = randomBytes(16).toString('hex');

    /*
     * Welche Plaetze ein GASTKONTO haben, erfaehrt das Modul beim Aufbau.
     * Dieselbe Abfrage wie in `countsForRanking`, nur je Sitz statt ja/nein:
     * Die Partykiste kappt damit ihre Inhaltsstufe (kein "derb" fuer Leute
     * ohne Altersangabe, siehe docs/PARTYKISTE.md). Hier und nicht in der
     * `config`, weil die beim Anlegen eingefroren wird und der Gast oft erst
     * danach dazukommt.
     */
    const kontoIds = seats
      .map((seat) => seat.accountId)
      .filter((id): id is string => id !== null);
    const gastKonten =
      kontoIds.length > 0
        ? await this.db
            .select({ id: s.account.id })
            .from(s.account)
            .where(and(inArray(s.account.id, kontoIds), isNotNull(s.account.gastSeit)))
        : [];
    const gastIds = new Set(gastKonten.map((konto) => konto.id));
    const gastSeats = seats
      .filter((seat) => seat.accountId !== null && gastIds.has(seat.accountId))
      .map((seat) => seat.seatIndex);

    const state = module.createParty({
      config: rs.config,
      seats: table.seats,
      rounds: table.maxRounds,
      seed,
      seedHex,
      /*
       * Wer hier keinen Menschen sitzen hat, wird gleich darunter dauerhaft
       * ein Bot. Das Modul erfaehrt es JETZT, weil ein Bot mit Gedaechtnis
       * seinen Platz dafuer beim Aufbau braucht — spaeter entsteht kein
       * Zustand mehr. Und die Stufe kommt aus den Tischeinstellungen, nicht
       * aus der eingefrorenen `config`: Sie laesst sich waehrend des Wartens
       * noch aendern, die config nicht.
       */
      // Hausspieler (src/hausrunden.ts) haben ein Konto und sind trotzdem Bots.
      botSeats: seats.filter((seat) => !seat.accountId || seat.isBot).map((seat) => seat.seatIndex),
      botLevel: tableBotLevel(table.filters),
      gastSeats,
    });

    const [party] = await this.db
      .insert(s.party)
      .values({
        tableId,
        gameId: table.gameId,
        seed,
        rounds: table.maxRounds,
      })
      .returning();

    await this.db
      .update(s.gameTable)
      .set({ status: 'running', lastActivityAt: new Date() })
      .where(eq(s.gameTable.id, tableId));

    // Unbesetzte Plaetze uebernimmt dauerhaft ein Bot.
    const emptySeats = seats.filter((seat) => !seat.accountId).map((seat) => seat.seatIndex);
    // Dazu die Hausspieler: Konto fuer Name und Bild, gespielt wie ein Bot.
    const botPlaetze = seats.filter((seat) => !seat.accountId || seat.isBot).map((seat) => seat.seatIndex);
    if (emptySeats.length > 0) {
      await this.db
        .update(s.tableSeat)
        .set({ isBot: true })
        .where(
          and(
            eq(s.tableSeat.tableId, tableId),
            sql`${s.tableSeat.accountId} is null`,
          ),
        );
    }

    const liveParty: LiveParty = {
      tableId,
      partyId: party!.id,
      gameId: table.gameId,
      module,
      seats: seats.map((seat) => ({
        index: seat.seatIndex,
        accountId: seat.accountId,
        permanentBot: !seat.accountId || seat.isBot,
      })),
      botLevel: tableBotLevel(table.filters),
      visibility: table.visibility,
      state,
      revision: 0,
      botControlled: new Set(botPlaetze),
      vertreten: new Set(),
      leftSeats: new Set(),
      absentSince: new Map(),
      online: new Set(),
      segmentsWritten: 0,
      uebung: istUebungstisch(table.filters),
      // Eine Uebungsrunde ist EINE Runde — die Rotation verlangt vier, gespielt
      // wird bis zur ersten Abrechnung (dieselbe Regel wie beim Aufloesen).
      endAfterRound: istUebungstisch(table.filters),
      runden: table.maxRounds,
      cupTrotzAusstieg: false,
      turnDeadline: null,
      interludeDeadline: null,
      interludeMarke: null,
      phaseDeadline: null,
      phaseMarke: null,
      uhrSitz: null,
      uhrSeit: 0,
      timer: null,
      offlineTimer: null,
      paused: false,
      finished: false,
      abrechnungLaeuft: false,
      awards: [],
      ...(await this.wertung(tableId)),
      kisten: [],
      cupPokale: [],
    };

    this.live.set(tableId, liveParty);
    this.anwesendeEintragen(liveParty);
    // Nur hier, nicht in `resume`: Eine nach dem Neustart zurueckgeholte
    // Partie ist dieselbe Partie und keine neue (statistik.ts).
    partieBeginnZaehlen({
      spiel: liveParty.gameId,
      tischart: this.tischart(liveParty),
      konten: seats.filter((seat) => seat.accountId && !seat.isBot).map((seat) => seat.accountId),
      botStufe: botPlaetze.length > 0 ? liveParty.botLevel : null,
      config: rs.config,
      vorgabe: module.defaultConfig(),
    });
    // „Zuletzt gespielt" mit dem Zeitpunkt der Partie, nicht nur des
    // Hinsetzens (src/zuletzt.ts). Bots und Hausspieler zaehlen nicht.
    await zuletztEintragen(
      this.db,
      seats.filter((seat) => !seat.isBot).map((seat) => seat.accountId),
      table.gameId,
    );
    await this.persist(liveParty);
    this.schedule(liveParty);
    this.emit(tableId);
    return liveParty;
  }

  /**
   * Holt eine Partie nach einem Neustart aus dem Snapshot zurueck.
   *
   * Das ist kein Sonderfall, sondern der Normalbetrieb: Jedes Deploy startet
   * den Container neu.
   */
  async resume(tableId: string): Promise<LiveParty> {
    const existing = this.live.get(tableId);
    if (existing) return existing;
    const laufend = this.starting.get(tableId);
    if (laufend) return laufend;
    const versuch = this.resumeUnsafe(tableId).finally(() => this.starting.delete(tableId));
    this.starting.set(tableId, versuch);
    return versuch;
  }

  private async resumeUnsafe(tableId: string): Promise<LiveParty> {

    const { table, seats } = await tableWithSeats(this.db, tableId);
    const module = requireModule(table.gameId);

    const [party] = await this.db
      .select()
      .from(s.party)
      .where(and(eq(s.party.tableId, tableId), eq(s.party.status, 'running')))
      .limit(1);
    if (!party) throw notFound('partyUnknown');

    const [snapshot] = await this.db
      .select()
      .from(s.partySnapshot)
      .where(eq(s.partySnapshot.partyId, party.id));
    if (!snapshot) throw notFound('snapshotMissing');

    const state = module.deserialize(snapshot.state);

    const liveParty: LiveParty = {
      tableId,
      partyId: party.id,
      gameId: table.gameId,
      module,
      seats: seats.map((seat) => ({
        index: seat.seatIndex,
        accountId: seat.accountId,
        permanentBot: seat.isBot,
      })),
      botLevel: tableBotLevel(table.filters),
      visibility: table.visibility,
      state,
      revision: snapshot.revision,
      botControlled: new Set(
        seats.filter((seat) => seat.isBot).map((seat) => seat.seatIndex),
      ),
      vertreten: new Set(),
      leftSeats: new Set(),
      absentSince: new Map(),
      online: new Set(),
      segmentsWritten: (module.completedSegments?.(state) ?? []).length,
      uebung: istUebungstisch(table.filters),
      endAfterRound: istUebungstisch(table.filters),
      runden: table.maxRounds,
      cupTrotzAusstieg: false,
      turnDeadline: null,
      interludeDeadline: null,
      interludeMarke: null,
      phaseDeadline: null,
      phaseMarke: null,
      uhrSitz: null,
      uhrSeit: 0,
      timer: null,
      offlineTimer: null,
      paused: table.pausedAt !== null,
      finished: module.isFinished(state),
      abrechnungLaeuft: false,
      awards: [],
      ...(await this.wertung(tableId)),
      kisten: [],
      cupPokale: [],
    };

    this.live.set(tableId, liveParty);
    this.anwesendeEintragen(liveParty);
    if (!liveParty.finished && !liveParty.paused) this.schedule(liveParty);
    return liveParty;
  }

  /**
   * Pausiert einen Clantisch: Zugtimer aus, Offline-Aufloesung aus,
   * Verfall gestoppt. Nur club_only.
   */
  async pause(tableId: string, accountId: string): Promise<void> {
    await pauseTable(this.db, tableId, accountId);
    const party = this.live.get(tableId);
    if (party) {
      party.paused = true;
      if (party.timer) {
        clearTimeout(party.timer);
        party.timer = null;
      }
      // Die Schachuhr steht in der Pause: bis hierher buchen, danach laeuft
      // sie beim Fortsetzen neu an (`uhrSitz` null erzwingt den Neubeginn).
      if (party.uhrSitz !== null) {
        const gebucht = this.bucheUhr(party, party.uhrSitz);
        if (!party.module.isFinished(gebucht)) party.state = gebucht;
        party.uhrSitz = null;
      }
      party.turnDeadline = null;
      // Auch diese beiden fangen nach der Pause neu an. Blieben sie stehen,
      // waeren sie beim Fortsetzen laengst um, und die Runde endete sofort.
      party.interludeDeadline = null;
      party.phaseDeadline = null;
      if (party.offlineTimer) {
        clearTimeout(party.offlineTimer);
        party.offlineTimer = null;
      }
      this.emit(tableId);
    }
  }

  /** Setzt einen pausierten Clantisch fort und startet den Zugtimer neu. */
  async unpause(tableId: string, accountId: string): Promise<void> {
    await resumeTable(this.db, tableId, accountId);
    let party = this.live.get(tableId);
    if (!party) party = await this.resume(tableId);
    party.paused = false;
    // In der Pause fehlt niemand: Die Abwesenheit zaehlt erst ab jetzt weiter.
    for (const seat of party.absentSince.keys()) party.absentSince.set(seat, Date.now());
    if (!party.finished) this.schedule(party);
    this.emit(tableId);
  }

  // -------------------------------------------------------------------------
  // Sichten
  // -------------------------------------------------------------------------

  seatOf(party: LiveParty, accountId: string): number | null {
    return party.seats.find((seat) => seat.accountId === accountId)?.index ?? null;
  }

  /**
   * Ist dieses Konto schon ausgeschieden, waehrend die Partie weiterlaeuft
   * (`platzFest` des Moduls)? Gefragt beim Verlassen eines Tisches gegen Bots.
   *
   * Nein bei einem angehaltenen Tisch — ohne den Menschen setzte ihn niemand
   * fort — und bei Uebung und Training, wo es nichts zu buchen gibt.
   */
  platzFest(tableId: string, accountId: string): boolean {
    const party = this.live.get(tableId);
    if (!party || party.paused || party.uebung || party.training) return false;
    const seat = this.seatOf(party, accountId);
    return seat !== null && party.module.platzFest?.(party.state, seat) === true;
  }

  /**
   * Sicht eines Kontos. Wer nicht am Tisch sitzt, bekommt die Zuschauersicht
   * ohne jede Hand — die Trennung ist nicht verhandelbar: Bei verdeckter
   * Partnerschaft waere ein Zuschauer mit Handeinsicht ein perfekter Komplize.
   */
  /**
   * `seit` ist die Marke, die der Empfaenger schon hat (siehe
   * GameModule.viewCursor). Nur Module mit anwachsender Sicht — heute
   * Feldherr mit seiner Zugliste — werten sie aus; alle anderen bekommen
   * unveraendert ihre volle Sicht.
   */
  viewFor(party: LiveParty, accountId: string | null, seit = 0) {
    const seat = accountId === null ? null : this.seatOf(party, accountId);
    const view =
      seat === null
        ? party.module.spectatorView(party.state, seit)
        : party.module.viewFor(party.state, seat, seit);

    return {
      seat,
      revision: party.revision,
      view,
      legalActions: seat === null ? [] : party.module.legalActions(party.state, seat),
      currentActor: party.module.currentActor(party.state),
      turnDeadline: party.turnDeadline,
      interludeDeadline: party.interludeDeadline,
      // Gemessen wird sie trotzdem — nur ihre Restzeit bleibt hier, wenn das
      // Modul es verlangt (Bombe der Partykiste, `phaseHidden` in game-api).
      phaseDeadline: party.module.phaseHidden?.(party.state) === true ? null : party.phaseDeadline,
      botSeats: [...party.botControlled],
      leftSeats: [...party.leftSeats],
      // Erst gemeldet, wenn auch das Ergebnis steht - siehe abrechnungLaeuft.
      finished: party.finished && !party.abrechnungLaeuft,
    };
  }

  standings(party: LiveParty): PartyStanding[] {
    return party.module.standings(party.state);
  }

  /**
   * Stand des anwachsenden Sichtteils. 0 bei jedem Modul, das keinen hat —
   * dann bleibt `seit` fuer immer 0 und die Sicht geht vollstaendig raus.
   */
  viewCursor(party: LiveParty): number {
    return party.module.viewCursor?.(party.state) ?? 0;
  }

  // -------------------------------------------------------------------------
  // Aktionen
  // -------------------------------------------------------------------------

  /**
   * Der Server validiert doppelt: erst, dass der Absender fuer seinen eigenen
   * Sitz handelt, dann ueber GameModule.act, ob die Aktion regelkonform ist.
   */
  async act(tableId: string, accountId: string, action: unknown): Promise<void> {
    const party = this.requireLive(tableId);
    if (party.finished) {
      /**
       * Beendete Partie: erst das Modul fragen, dann urteilen.
       *
       * Die Rundenpause endet, sobald der letzte anwesende Mensch "Weiter"
       * tippt oder die Frist ablaeuft — bei der letzten Runde endet damit die
       * ganze Partie. Wer in genau diesem Moment tippt, findet den Tisch da,
       * wo er ihn haben wollte, und die Engine nennt seinen Tipp deshalb
       * wirkungslos statt falsch (weiter() in game-doppelkopf/src/party.ts).
       * Nur kam sie nie dran: Diese Zeile hat vorher jede Aktion auf einer
       * beendeten Partie abgewiesen, und der Durchstich (realtime.test.ts)
       * war unter Last daran rot, obwohl beide Clients alles richtig gemacht
       * hatten. Dasselbe Rennen wie bei der verspaeteten Vorbehaltsantwort
       * (applyVorbehalt in game-doppelkopf/src/round.ts, 06.09.2026), nur
       * eine Ebene hoeher.
       *
       * Das Ergebnis wird weggeworfen: Ein Spielmodul ist eine reine
       * Logikbibliothek, der Probelauf kostet nichts und aendert nichts. Und
       * er entscheidet ALLEIN ueber das Nichts — alles andere bleibt
       * 'partyFinished'. Eine gespielte Karte auf einer abgerechneten Partie
       * ist kein Rennen, sondern ein Fehler, und sie soll auch so heissen.
       */
      const sitz = this.seatOf(party, accountId);
      if (sitz !== null && this.wirkungslos(party, sitz, this.vomGeraet(party, action))) return;
      throw conflict('partyFinished');
    }
    if (party.paused) throw conflict('partyPaused');

    const seat = this.seatOf(party, accountId);
    if (seat === null) throw forbidden('notSeated');
    if (party.botControlled.has(seat)) {
      // Rueckkehr nach Timeouts: Sobald der Spieler selbst handelt, gibt der
      // Bot den Sitz wieder frei.
      party.botControlled.delete(seat);
    }
    // Ebenso die verdeckte Vertretung: Wer selbst zieht, spielt selbst.
    party.vertreten.delete(seat);

    // Schachuhr: erst die verbrauchte Zeit buchen, dann den Zug. War das
    // Konto schon leer, bevor der Zug ankam, entscheidet die Uhr — der Zug
    // zaehlt nicht (FIDE 6.9: wer die Zeit ueberschreitet, hat verloren).
    const gebucht = this.bucheUhr(party, seat);
    if (gebucht !== party.state && party.module.isFinished(gebucht)) {
      party.state = gebucht;
      await this.afterAction(party);
      return;
    }

    const next = party.module.act(gebucht, seat, this.vomGeraet(party, action));
    // Wer selbst handelt, ist zurueck: Die Abwesenheitsuhr faengt beim
    // naechsten Mal wieder bei null an und nicht dort, wo sie stehen blieb.
    party.absentSince.delete(seat);

    // Eine Aktion ohne Wirkung - etwa ein doppeltes oder knapp zu spaetes
    // "Weiter" - wird nicht verbucht: kein Snapshot, kein Rundruf. Sonst
    // bekaeme jeder Client denselben Stand unter neuer Revision noch einmal
    // und hielte ihn fuer eine Aenderung. Gegen `gebucht` verglichen: Ohne
    // Wirkung faellt auch die Buchung weg, und die Uhr laeuft einfach weiter.
    if (next === gebucht) return;
    party.state = next;

    await this.afterAction(party);
  }

  /**
   * Die Aktion eines Geraets so, wie das Modul sie annimmt (`vomGeraet` in
   * game-api). Nur hier und nie in `playBot`: Felder, die allein der Bot-Weg
   * setzen darf, haette sonst jedes Geraet in der Hand.
   */
  private vomGeraet(party: LiveParty, action: unknown): unknown {
    return party.module.vomGeraet ? party.module.vomGeraet(action) : action;
  }

  /**
   * Laesst die Aktion den Zustand unveraendert?
   *
   * Dieselbe Frage wie das `next === party.state` in `act` — hier nur fuer
   * einen Zustand, auf dem gar nicht mehr gehandelt werden darf. Ein Wurf des
   * Moduls heisst dabei "nicht wirkungslos": Der Aufrufer soll dann seine
   * eigene, genauere Ablehnung melden.
   */
  private wirkungslos(party: LiveParty, seat: number, action: unknown): boolean {
    try {
      return party.module.act(party.state, seat, action) === party.state;
    } catch {
      return false;
    }
  }

  private async afterAction(party: LiveParty): Promise<void> {
    const rundeVorbei = await this.persist(party);
    await touch(this.db, party.tableId);
    const fertig = party.module.isFinished(party.state);
    // Ein Spiel ohne Runden meldet keine Abschnitte (Tafelrunde: ein Turnier
    // bis zum Letzten, `completedSegments` fehlt) — dort zaehlt die Uebung am
    // Ende der Partie. Doppelkopf endet nach der ersten Abrechnung ohnehin
    // (endAfterRound), zaehlt also nie doppelt.
    if (party.uebung && (rundeVorbei || (fertig && !party.module.completedSegments))) {
      await this.uebungZaehlen(party);
    }

    if (fertig) {
      await this.finish(party, 'abgeschlossen');
      return;
    }

    // Ein reiner Vierertisch hat jemanden endgueltig verloren. Aufgeloest wird
    // trotzdem erst an der Rundengrenze: Wer mitten im Solo abbricht, nimmt
    // den anderen drei eine Runde weg, die sie schon halb gespielt haben.
    //
    // Erst HIER gefragt, ob das Spiel ohne Ersatz auskommt, nicht beim
    // Ausstieg: In Tabros Aufstellung lassen sich die Teams danach noch
    // mischen. Eine Uebungsrunde endet immer nach einer Runde.
    const weiter = !party.uebung && party.module.meta.weiterNachAusstieg?.(party.state) === true;
    if (party.endAfterRound && rundeVorbei && !weiter) {
      /*
       * Cup-Pokale fuer die Gebliebenen erst ab der Haelfte der vereinbarten
       * Runden: Sonst stiege ein zweites Konto nach der ersten Runde aus und
       * schenkte dem anderen den vollen Ertrag einer langen Partie. (Bei
       * hoechstens zwei Runden genuegt damit eine.) Nie bei Spielen mit
       * `weiterNachAusstieg` (Tabro): Dort ist ein Abschnitt ein Zug und
       * keine Runde, und hier landen sie nur, wenn ein Team zu klein ist.
       */
      party.cupTrotzAusstieg =
        !party.uebung &&
        !party.module.meta.weiterNachAusstieg &&
        party.segmentsWritten * 2 >= party.runden;
      // Die Uebungsrunde endet so planmaessig; jeder andere Tisch, weil
      // jemand gegangen ist.
      await this.finish(party, party.uebung ? 'abgeschlossen' : 'abgebrochen');
      return;
    }

    this.schedule(party);
    /**
     * Nur die Sicht: Eine Aktion, die die Partie NICHT beendet, ruehrt
     * weder an Tischzeile noch an Sitzbelegung — die beiden Zweige, die das
     * koennten, sind oben schon abgebogen. Der Rundruf darf sich seine
     * Abfragen also sparen.
     */
    this.emit(party.tableId, true);
  }

  // -------------------------------------------------------------------------
  // Timer und Bot
  // -------------------------------------------------------------------------

  /** Siehe `botTaktMs`: Takt der Laufzeit, gedeckelt durch den des Moduls. */
  private botTakt(party: LiveParty): number {
    return botTaktMs(this.opts.botDelayMs, party.module.meta.botTaktHoechstMs);
  }

  private schedule(party: LiveParty): void {
    if (party.paused || party.finished) {
      if (party.timer) clearTimeout(party.timer);
      party.timer = null;
      party.turnDeadline = null;
      party.interludeDeadline = null;
      party.phaseDeadline = null;
      return;
    }
    if (party.timer) clearTimeout(party.timer);
    party.timer = null;
    party.turnDeadline = null;

    const actor = party.module.currentActor(party.state);
    // Die Schachuhr faengt nur bei einem Wechsel neu an (siehe `uhrSitz`).
    if (party.uhrSitz !== actor) {
      party.uhrSitz = actor;
      party.uhrSeit = Date.now();
    }
    if (actor === null) {
      // Niemand am Zug heisst Schaupause, und die hat ihre eigene Frist. Zwei
      // Uhren nebeneinander waeren zwei Antworten auf dieselbe Frage.
      party.phaseDeadline = null;
      party.phaseMarke = null;
      this.scheduleInterlude(party);
      return;
    }
    party.interludeDeadline = null;
    this.schedulePhase(party);

    const seat = party.seats.find((candidate) => candidate.index === actor);

    // Die Bot-Uebernahme nach einem Timeout gilt fuer GENAU EINEN Zug. Beim
    // naechsten Mal laeuft wieder die volle Zugzeit fuer den Menschen. Waere
    // sie dauerhaft, koennten nie drei Timeouts hintereinander auflaufen, und
    // die Verlassen-Regel liefe ins Leere. `botControlled` ist deshalb nur
    // eine Anzeige, kein Steuerflag.
    // Spiele ohne Bot-Vertretung (`meta.ohneBotVertretung`, Tafelrunde): Ein
    // Menschensitz wird nie von einem Bot gespielt, auch nicht nach dem Verlassen.
    const menschOhneBot = ohneBotVertretung(party) && !!seat?.accountId && !seat.permanentBot;
    const isBot = !menschOhneBot && (!seat || !seat.accountId || seat.permanentBot || party.leftSeats.has(actor));

    /*
     * Verdeckte Vertretung (admin.ts): Der Bot zieht, aber nach aussen laeuft
     * die Zugzeit wie bei einem Menschen, und er laesst sich Zeit wie einer.
     * Eine Schachuhr gibt es an Doppelkopf-Tischen nicht; wo doch, spielt
     * der Bot ganz normal mit der Uhr (Weg darunter), das faellt dort nicht auf.
     */
    if (!isBot && !menschOhneBot && party.vertreten.has(actor) && this.uhrRest(party, actor) === null) {
      const bisPhaseV = party.phaseDeadline === null ? null : Math.max(0, party.phaseDeadline - Date.now());
      const denkzeit = this.menschlicheDenkzeit(party);
      if (bisPhaseV === null || denkzeit <= bisPhaseV) {
        party.turnDeadline = Date.now() + this.zugzeit(party);
        party.timer = setTimeout(() => {
          void this.playBot(party, actor);
        }, denkzeit);
        return;
      }
    }

    /*
     * Schachuhr statt Zugzeit. Die Frist ist das Ende des Zeitkontos, und
     * nach ihr zieht kein Bot, sondern die Uhr entscheidet. Auch ein Botsitz
     * hat eine Uhr — seine Frist geht deshalb ebenfalls mit, damit beide
     * Uhren am Brett laufen. Zusammen mit `phaseMs` gibt es das nicht: Eine
     * Phase gilt fuer den ganzen Tisch, eine Schachuhr fuer einen Sitz.
     */
    const rest = this.uhrRest(party, actor);
    if (rest !== null) {
      party.turnDeadline = party.uhrSeit + rest;
      const bisAblauf = Math.max(0, party.turnDeadline - Date.now());
      if (isBot && this.botTakt(party) < bisAblauf) {
        party.timer = setTimeout(() => {
          void this.playBot(party, actor);
        }, this.botTakt(party));
        return;
      }
      party.timer = setTimeout(() => {
        void this.onUhrAbgelaufen(party, actor);
      }, bisAblauf);
      return;
    }

    /*
     * Ein Timer fuer zwei Fristen: Der naechste Weckruf ist der fruehere von
     * Zugzeit (bzw. Botpause) und Phasenfrist. Zwei Timeouts nebeneinander
     * waeren zwei Stellen, an denen `party.timer` haengt — und die zweite
     * ueberschriebe die erste.
     */
    const bisPhase =
      party.phaseDeadline === null ? null : Math.max(0, party.phaseDeadline - Date.now());
    // `botTakt` und nicht `opts.botDelayMs`: Ein Modul darf den Takt kuerzen
    // (`meta.botTaktHoechstMs`), und der Vergleich muss dieselbe Zahl benutzen
    // wie der Timer darunter. Sonst haelt die Phasenfrist einen Botzug fuer
    // weiter entfernt, als er ist, und uebernimmt eine Runde, die der Bot noch
    // rechtzeitig zu Ende gebracht haette.
    const bisZug = isBot ? this.botTakt(party) : this.zugzeit(party);

    if (bisPhase !== null && bisPhase < bisZug) {
      party.timer = setTimeout(() => {
        void this.advancePhase(party, actor);
      }, bisPhase);
      return;
    }

    if (isBot) {
      party.timer = setTimeout(() => {
        void this.playBot(party, actor);
      }, botWarteMs(this.botTakt(party), this.opts.botDelayMs, party.module.meta.startpauseMs, party.revision <= 1));
      return;
    }

    party.turnDeadline = Date.now() + this.zugzeit(party);
    party.timer = setTimeout(() => {
      void this.onTimeout(party, actor);
    }, this.zugzeit(party));
  }

  /**
   * Zugzeit fuer einen Menschen an diesem Tisch.
   *
   * Ein Modul darf sie VERLAENGERN (`meta.zugzeitMs`, siehe game-api), nie
   * kuerzen — sonst hebelte ein Modul den Test aus, der die Laufzeit auf eine
   * kurze Zugzeit stellt. Gedeckelt, damit ein verlassener Tisch nicht eine
   * Viertelstunde stehen bleibt.
   */
  private zugzeit(party: LiveParty): number {
    const wunsch = party.module.meta.zugzeitMs;
    if (wunsch === undefined || !Number.isFinite(wunsch)) return this.opts.turnTimeoutMs;
    return Math.min(ZUGZEIT_HOECHST_MS, Math.max(this.opts.turnTimeoutMs, wunsch));
  }

  /**
   * Frist der laufenden Phase (phaseMs des Moduls), obwohl jemand am Zug ist.
   *
   * Sie wird je Phase nur EINMAL gestellt und danach nicht mehr angefasst —
   * genau das unterscheidet sie von der Zugzeit, die bei jeder Aktion
   * irgendeines Sitzes neu anlaeuft.
   *
   * Woran eine neue Phase zu erkennen ist, haengt am Modul (siehe phaseMs und
   * phaseKey in game-api):
   *
   *   - Tafelrunde nennt zwischen zwei Vorbereitungen keine Frist (Kampfphase).
   *     Das null setzt die Frist zurueck, die naechste stellt sie neu.
   *   - Eiland hat nichts dazwischen: Die letzte Abgabe loest die Aufloesung
   *     aus und die naechste Runde in einem Schritt. Dort wechselt stattdessen
   *     `phaseKey` (die Rundennummer) — ohne diesen Vergleich liefe die Frist
   *     der ersten Runde bis zum Partieende weiter und jede spaetere Runde
   *     endete sofort.
   */
  private schedulePhase(party: LiveParty): void {
    const ms = party.module.phaseMs?.(party.state) ?? null;
    if (ms === null) {
      party.phaseDeadline = null;
      party.phaseMarke = null;
      return;
    }
    const marke = party.module.phaseKey?.(party.state) ?? null;
    if (party.phaseDeadline === null || (marke !== null && marke !== party.phaseMarke)) {
      party.phaseDeadline = Date.now() + Math.min(ms, this.opts.phaseMaxMs);
    }
    party.phaseMarke = marke;
  }

  /**
   * Die Phasenfrist ist um: Das Modul entscheidet, was mit den Sitzen
   * geschieht, die nicht gehandelt haben.
   *
   * `actor` ist der Sitz, den das Modul zuletzt genannt hat — bei einem Spiel
   * ohne Zugfolge der, auf den der Tisch wartet. Fuer ihn zaehlt die Frist wie
   * ein verpasster Zug, sonst liefe die Verlassen-Regel bei Tafelrunde ins
   * Leere: Die Phasenfrist ist kuerzer als die Zugzeit, `onTimeout` kaeme also
   * nie mehr dran (siehe amZug in packages/game-tafelrunde/src/partie.ts).
   */
  private async advancePhase(party: LiveParty, actor: number): Promise<void> {
    if (party.finished || party.paused || !this.live.has(party.tableId)) return;
    const advance = party.module.advancePhase;
    // Zwischen Timerstellung und -ablauf kann die Phase schon vorbei sein.
    if (!advance || party.module.phaseMs?.(party.state) === null) return;
    /*
     * Das Merkmal der Phase, fuer die dieser Wecker gestellt wurde. Eine Aktion
     * in letzter Sekunde kann sie schon beendet haben, waehrend ihr
     * `afterAction` noch auf die Datenbank wartet und den Wecker nicht
     * abgestellt hat. Dann laeuft bereits die naechste, und die hat ihre ganze
     * Frist noch vor sich.
     */
    const marke = party.phaseMarke ?? party.module.phaseKey?.(party.state) ?? null;
    const versaeumt = marke === null || party.module.phaseKey?.(party.state) === marke;
    party.phaseDeadline = null;
    party.phaseMarke = null;

    /*
     * KEIN `botControlled`: Anders als beim Zug-Timeout spielt hier niemand
     * fuer den Sitz weiter — das Modul verbucht ihn nur so, wie seine Regeln
     * eine versaeumte Phase verbuchen. Ein Bot-Zeichen an einem Sitz, den kein
     * Bot spielt, waere eine Auskunft, die nicht stimmt.
     */
    const seat = party.seats.find((candidate) => candidate.index === actor);
    if (versaeumt && seat?.accountId && !seat.permanentBot && !party.leftSeats.has(actor)) {
      if (this.zuLangeWeg(party, actor)) this.markLeft(party, actor);
    }
    // Hat schon der Ausstieg die Phase gewechselt (Tabro bestimmt dann den
    // naechsten Erklaerer), traefe ein zweites Weiterschalten den Nachfolger.
    // Verglichen wird das Merkmal, nicht der Sitz: Tafelrunde und Eiland
    // nennen als Handelnden nur den ersten, der noch nicht fertig ist.
    const schonWeiter = marke !== null && (party.module.phaseKey?.(party.state) ?? null) !== marke;

    try {
      if (!schonWeiter) party.state = advance.call(party.module, party.state);
      await this.afterAction(party);
    } catch (err) {
      // Wie beim Bot: Ein Fehler hier darf den Tisch nicht einfrieren.
      // eslint-disable-next-line no-console
      console.error(`Phasenfrist an Tisch ${party.tableId}:`, err);
    }
  }

  /**
   * Schaupause des Moduls (z.B. Rundenabrechnung): Niemand ist am Zug, aber
   * nach Ablauf der Frist geht es von selbst weiter. Die Frist steht ab dem
   * Beginn der Pause fest — Aktionen wie "Weiter" planen zwar neu, schieben
   * sie aber nicht auf.
   */
  private scheduleInterlude(party: LiveParty): void {
    const ms = party.module.interludeMs?.(party.state) ?? null;
    if (ms === null) {
      party.interludeDeadline = null;
      return;
    }
    // Eine neue Pause direkt nach der alten (Merkmal gewechselt) bekommt ihre
    // eigene volle Frist — sonst erbt sie die Restzeit (siehe `interludeKey`).
    const marke = party.module.interludeKey?.(party.state) ?? null;
    if (party.interludeDeadline === null || (marke !== null && marke !== party.interludeMarke)) {
      party.interludeDeadline = Date.now() + Math.min(ms, this.opts.interludeMaxMs);
    }
    party.interludeMarke = marke;

    // Auch in der Pause koennen Sitze eine Aktion offen haben (etwa das
    // "Weiter" der Rundenabrechnung). Botsitze erledigen ihre wie einen
    // normalen Zug; Menschen entscheiden selbst, und nach Ablauf der Frist
    // geht es ohnehin weiter.
    const botSeat = party.seats.find(
      (seat) =>
        (!seat.accountId || seat.permanentBot || (party.leftSeats.has(seat.index) && !ohneBotVertretung(party))) &&
        party.module.legalActions(party.state, seat.index).length > 0,
    );
    if (botSeat) {
      party.timer = setTimeout(() => {
        void this.playBot(party, botSeat.index);
      }, this.botTakt(party));
      return;
    }

    const wait = Math.max(0, party.interludeDeadline - Date.now());
    party.timer = setTimeout(() => {
      void this.advanceInterlude(party);
    }, wait);
  }

  private async advanceInterlude(party: LiveParty): Promise<void> {
    if (party.finished || party.paused || !this.live.has(party.tableId)) return;
    const advance = party.module.advanceInterlude;
    // Zwischen Timerstellung und -ablauf kann die Pause schon zu Ende sein
    // (alle haben "Weiter" getippt); dann gibt es nichts mehr zu tun.
    if (!advance || party.module.interludeMs?.(party.state) === null) return;
    // Wie bei `advancePhase`: Eine Aktion in letzter Sekunde kann diese Pause
    // schon beendet haben, waehrend ihr `afterAction` noch auf die Datenbank
    // wartet. Dann laeuft bereits die naechste, und die hat ihre eigene Frist.
    if (party.interludeMarke !== null && party.module.interludeKey?.(party.state) !== party.interludeMarke) {
      this.schedule(party);
      return;
    }
    party.interludeDeadline = null;
    try {
      party.state = advance.call(party.module, party.state);
      await this.afterAction(party);
    } catch (err) {
      // Wie beim Bot: Ein Fehler hier darf den Tisch nicht einfrieren.
      console.error(`Schaupause an Tisch ${party.tableId}:`, err);
    }
  }

  private async playBot(party: LiveParty, seat: number): Promise<void> {
    if (party.finished || !this.live.has(party.tableId)) return;
    try {
      // Der Bot bekommt ausschliesslich die gefilterte Sicht und kann deshalb
      // bauartbedingt nicht schummeln.
      const action = party.module.botAction(
        party.module.botViewFor?.(party.state, seat) ?? party.module.viewFor(party.state, seat),
        // Ein Admin wird von der staerksten Stufe vertreten (admin.ts).
        party.vertreten.has(seat) ? 'genie' : party.botLevel,
      );
      // Auch der Bot zahlt mit seiner Uhr (siehe `act`).
      const gebucht = this.bucheUhr(party, seat);
      party.state = party.module.isFinished(gebucht)
        ? gebucht
        : party.module.act(gebucht, seat, action);
      await this.afterAction(party);
    } catch (err) {
      // Ein Botfehler darf den Tisch nicht einfrieren. Er wird protokolliert,
      // die Partie mit Wertung beendet.
      // eslint-disable-next-line no-console
      console.error(`Bot an Tisch ${party.tableId}, Sitz ${seat}:`, err);
      await this.finish(party, 'abgebrochen');
    }
  }

  /**
   * Ein Admin laesst sich verdeckt vertreten (admin.ts): ab sofort zieht fuer
   * seinen Sitz ein Bot auf hoechster Stufe, ohne dass es am Tisch zu sehen
   * ist. Liefert, ob es gegriffen hat (laufende Partie, Konto sitzt dort).
   */
  vertretungAn(tableId: string, accountId: string): boolean {
    const party = this.live.get(tableId);
    if (!party || party.finished) return false;
    const seat = this.seatOf(party, accountId);
    if (seat === null || party.leftSeats.has(seat)) return false;
    // Tafelrunde & Co.: Auch ein Admin wird nicht vertreten (`meta.ohneBotVertretung`).
    if (ohneBotVertretung(party)) return false;
    if (party.vertreten.has(seat)) return true;
    party.vertreten.add(seat);
    // Ist er gerade dran, zieht der Bot diesen Zug schon — nicht erst den naechsten.
    if (party.module.currentActor(party.state) === seat) this.schedule(party);
    return true;
  }

  /** Der Admin ist zurueck (Beitritt am Tisch): Er spielt wieder selbst. */
  vertretungAus(tableId: string, accountId: string): void {
    const party = this.live.get(tableId);
    if (!party) return;
    const seat = this.seatOf(party, accountId);
    if (seat === null || !party.vertreten.delete(seat)) return;
    if (party.module.currentActor(party.state) === seat) this.schedule(party);
  }

  /**
   * Wie lange der verdeckte Bot „nachdenkt". Ohne Pause zoege er sofort und
   * fiele auf. Im Test (`botDelayMs: 0`) ohne Pause, damit nichts wartet.
   */
  private menschlicheDenkzeit(party: LiveParty): number {
    const takt = this.botTakt(party);
    if (takt === 0) return 0;
    return takt + 1200 + Math.floor(Math.random() * 2800);
  }

  /** Restzeit des Sitzes vor seinem laufenden Zug, null = ohne Schachuhr. */
  private uhrRest(party: LiveParty, seat: number): number | null {
    return party.module.schachuhr?.restMs(party.state, seat) ?? null;
  }

  /**
   * Bucht die Zeit, die der Sitz am Zug seit `uhrSeit` verbraucht hat.
   * Liefert den Zustand danach und aendert `party.state` NICHT — der Aufrufer
   * entscheidet, ob die Buchung gilt (bei einem abgewiesenen Zug nicht).
   * Fuer jeden anderen Sitz und ohne Uhr kommt der Zustand unveraendert
   * zurueck: Wer nicht am Zug ist, verbraucht keine Zeit (Aufgeben geht
   * jederzeit).
   */
  private bucheUhr(party: LiveParty, seat: number, mindestens = 0): unknown {
    const uhr = party.module.schachuhr;
    if (!uhr || party.uhrSitz !== seat || uhr.restMs(party.state, seat) === null) return party.state;
    return uhr.verbrauche(party.state, seat, Math.max(mindestens, Date.now() - party.uhrSeit));
  }

  /**
   * Zeitkonto leer. `mindestens = rest`, weil der Timer ein paar
   * Millisekunden zu frueh feuern darf — dann gaebe die Buchung sonst einen
   * Rest von 1 ms, und die Partie liefe weiter, ohne dass je wieder ein
   * Wecker kaeme.
   */
  private async onUhrAbgelaufen(party: LiveParty, seat: number): Promise<void> {
    if (party.finished || !this.live.has(party.tableId)) return;
    const gebucht = this.bucheUhr(party, seat, this.uhrRest(party, seat) ?? 0);
    if (gebucht === party.state) return;
    party.state = gebucht;
    await this.afterAction(party);
  }

  /**
   * Zugzeit abgelaufen: Der Bot spielt, der Spieler BLEIBT am Tisch. Ein
   * einzelner Timeout durch Funkloch oder Tuerklingel darf keinen Tisch
   * aufloesen — und die Uebernahme gilt fuer genau diesen Zug, beim naechsten
   * laeuft wieder die volle Zugzeit fuer den Menschen.
   *
   * Verlassen ist etwas anderes als ein verpasster Zug: Dafuer muss jemand
   * `absenceMs` am Stueck weg gewesen sein.
   */
  private async onTimeout(party: LiveParty, seat: number): Promise<void> {
    if (party.finished || !this.live.has(party.tableId)) return;

    const zuLangeWeg = this.zuLangeWeg(party, seat);
    if (ohneBotVertretung(party)) {
      // Kein Bot für Menschen: Die Zeit zählt nur als Abwesenheit, und der
      // Tisch wartet weiter (die Phasenfrist des Spiels kommt ohnehin früher).
      if (zuLangeWeg) this.markLeft(party, seat);
      this.schedule(party);
      return;
    }
    if (zuLangeWeg) this.markLeft(party, seat);

    // Ist dieser Sitz gar nicht (mehr) am Zug, zieht auch kein Bot fuer ihn: Er
    // wuerfe einen Fehler, und die Partie endete fuer alle als „abgebrochen".
    // Zwei Wege fuehren hierher: Manche Module geben den Zug beim Ausstieg
    // selbst weiter oder beenden die Partie (Kegeln, Wuerfelglanz), und ein Zug
    // in letzter Sekunde steht schon im Zustand, waehrend sein `afterAction`
    // noch auf die Datenbank wartet und diesen Wecker nicht abgestellt hat.
    if (party.module.isFinished(party.state) || party.module.currentActor(party.state) !== seat) {
      try {
        await this.afterAction(party);
      } catch (err) {
        // Wie beim Bot: Ein Fehler hier darf den Tisch nicht einfrieren.
        // eslint-disable-next-line no-console
        console.error(`Zugfrist an Tisch ${party.tableId}, Sitz ${seat}:`, err);
        await this.finish(party, 'abgebrochen');
      }
      return;
    }

    party.botControlled.add(seat);
    await this.playBot(party, seat);
  }

  /**
   * Ist dieser Sitz seit `absenceMs` am Stueck weg?
   *
   * Eine verpasste Frist stellt die Abwesenheitsuhr, falls sie noch nicht
   * laeuft — ausser das Spiel zaehlt nur den Verbindungsverlust
   * (`meta.abwesendNurOhneVerbindung`); dann stellen sie allein `setPresence`
   * und der Beginn der Partie (`anwesendeEintragen`).
   */
  private zuLangeWeg(party: LiveParty, seat: number): boolean {
    if (!party.absentSince.has(seat) && !party.module.meta.abwesendNurOhneVerbindung) {
      party.absentSince.set(seat, Date.now());
    }
    const wegSeit = party.absentSince.get(seat);
    return wegSeit !== undefined && Date.now() - wegSeit >= this.opts.absenceMs;
  }

  /**
   * Ein Sitz gilt als ausgestiegen.
   *
   * Der Bot uebernimmt den Platz dauerhaft. Ob die Partie deshalb endet,
   * haengt am Tisch und nicht am Sitz: Sitzt ohnehin ein Bot mit, laeuft sie
   * zu Ende (siehe hatBotSitze) — nur ein reiner Vierertisch loest sich auf,
   * und auch der erst an der naechsten Rundengrenze, und nur, wenn das Spiel
   * dort nicht ohne Ersatz auskommt (`meta.weiterNachAusstieg`, gefragt in
   * `afterAction`). Die Punkte gehen an den Account, nie an den Bot.
   */
  markLeft(party: LiveParty, seat: number): void {
    if (party.leftSeats.has(seat)) return;
    party.leftSeats.add(seat);
    // Ohne Bot-Vertretung spielt niemand für den Sitz — dann auch kein Bot-Zeichen.
    if (!ohneBotVertretung(party)) party.botControlled.add(seat);
    party.state = party.module.markLeft(party.state, seat);
    if (!hatBotSitze(party)) party.endAfterRound = true;
    this.emit(party.tableId);
  }

  async verlasseLaufendenTisch(tableId: string, accountId: string): Promise<void> {
    const party = this.get(tableId) ?? await this.resume(tableId);
    const seat = this.seatOf(party, accountId);
    if (seat === null) throw forbidden('notSeated');
    if (party.finished || party.leftSeats.has(seat)) return;
    this.markLeft(party, seat);
    await this.afterAction(party);
  }

  /**
   * Kontoloeschung waehrend laufender Partie gilt als Verlassen.
   *
   * Mit `afterAction`, weil der Ausstieg Zug oder Phase wechseln kann: Der alte
   * Wecker liefe dann ins Leere, und der Tisch bekaeme keinen neuen. Ein Fehler
   * darin wird nur protokolliert — an einem kaputten Spiel darf keine
   * Kontoloeschung scheitern.
   */
  async markLeftByAccount(tableId: string, accountId: string): Promise<void> {
    const party = this.live.get(tableId);
    if (!party) return;
    const seat = this.seatOf(party, accountId);
    if (seat === null || party.finished || party.leftSeats.has(seat)) return;
    try {
      this.markLeft(party, seat);
      await this.afterAction(party);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`Ausstieg an Tisch ${tableId}, Sitz ${seat}:`, err);
    }
  }

  /**
   * Eine laufende Partie wegwerfen, ohne sie abzurechnen.
   *
   * Der Weg fuer einen Solotisch gegen die KI, den sein einziger Mensch
   * verlaesst (siehe verlasseKiTisch in tables/service.ts). Bewusst NICHT
   * `finish`: Dort haengen Trophaeen, Erfahrung, Aufgaben und die Statistik
   * dran, und eine abgebrochene Partie gegen Bots soll nichts davon buchen —
   * sonst waere Aufgeben eine Abkuerzung.
   *
   * Zuerst die Timer, dann die Ablage, dann die Datenbank: Solange die Partie
   * noch in `live` steht, koennte ein Botzug sie weiterspielen und dabei auf
   * einen Tisch schreiben, den es nicht mehr gibt.
   */
  async verwirf(tableId: string): Promise<void> {
    const party = this.live.get(tableId);
    if (!party) return;
    if (party.timer) clearTimeout(party.timer);
    if (party.offlineTimer) clearTimeout(party.offlineTimer);
    party.timer = null;
    party.offlineTimer = null;
    party.turnDeadline = null;
    party.phaseDeadline = null;
    this.live.delete(tableId);
    zaehleAmTisch(menschenAm(party), 'online_runde_beendet', {
      spiel: party.gameId,
      modus: this.tischart(party),
      ergebnis: 'abgebrochen',
    });

    await this.db
      .update(s.party)
      .set({ status: 'abandoned', endedAt: new Date() })
      .where(eq(s.party.id, party.partyId));
  }

  // -------------------------------------------------------------------------
  // Anwesenheit
  // -------------------------------------------------------------------------

  /**
   * Verbindungsverlust pausiert nichts, der Zugtimer laeuft weiter. Reconnect
   * ist der Normalfall: iOS trennt die Verbindung bei jedem Sperren des
   * Bildschirms.
   *
   * Ausnahme Clantische: Die laufen ueber Wochen und werden nicht nach
   * fuenf Minuten Offline aufgeloest — dort gilt Pause oder die 24h-Schonung.
   *
   * Und Ausnahme aufgefuellter Tisch: Sind alle Menschen weg, spielen die Bots
   * die Partie einfach zu Ende, statt sie mitten in der Runde abzurechnen. Nur
   * ein reiner Vierertisch hat niemanden, der uebernehmen koennte, ohne dass es
   * ein anderes Spiel wird.
   */
  setPresence(tableId: string, accountId: string, online: boolean): void {
    const party = this.live.get(tableId);
    if (!party) return;
    const seat = this.seatOf(party, accountId);
    if (seat === null) return;

    if (online) {
      party.online.add(seat);
      // Zurueck am Tisch: Die Abwesenheitsuhr dieses Sitzes ist gestoppt.
      party.absentSince.delete(seat);
      if (party.offlineTimer) {
        clearTimeout(party.offlineTimer);
        party.offlineTimer = null;
      }
      return;
    }

    party.online.delete(seat);
    // Die Uhr laeuft ab dem Verbindungsverlust, nicht erst ab dem naechsten
    // eigenen Zug: Wer den Bildschirm sperrt, waehrend zwei andere dran sind,
    // ist genauso weg — nur faellt es erst spaeter auf.
    if (!party.absentSince.has(seat)) party.absentSince.set(seat, Date.now());

    if (party.paused || party.visibility === 'club_only') return;
    if (hatBotSitze(party)) return;

    const humansOnline = party.seats.some(
      (seat_) => seat_.accountId && !seat_.permanentBot && party.online.has(seat_.index),
    );
    if (!humansOnline && !party.offlineTimer && !party.finished) {
      party.offlineTimer = setTimeout(() => {
        void this.finish(party, 'verbindung_verloren');
      }, this.opts.absenceMs);
    }
  }

  // -------------------------------------------------------------------------
  // Persistenz
  // -------------------------------------------------------------------------

  /**
   * Gibt zurueck, ob mit dieser Aktion eine Runde fertig geworden ist — daran
   * haengt die Auflösung eines Vierertischs (siehe afterAction).
   */
  private async persist(party: LiveParty): Promise<boolean> {
    party.revision += 1;
    const state = party.module.serialize(party.state) as object;

    await this.db
      .insert(s.partySnapshot)
      .values({ partyId: party.partyId, revision: party.revision, state })
      .onConflictDoUpdate({
        target: s.partySnapshot.partyId,
        set: { revision: party.revision, state, updatedAt: new Date() },
      });

    // Abgeschlossene Abschnitte anhaengen. Der Inhalt ist fuer den Server
    // opak; gezaehlt wird nur, wie viele schon abgelegt sind.
    const segments = party.module.completedSegments?.(party.state) ?? [];
    if (segments.length <= party.segmentsWritten) return false;

    // Vor dem `await` beansprucht: Laufen zwei `afterAction` nebeneinander (Zug in
    // letzter Sekunde und Zugfrist), legte sonst auch das zweite dieselbe Runde ab
    // und scheiterte am Primaerschluessel.
    const ab = party.segmentsWritten;
    const fresh = segments.slice(ab);
    party.segmentsWritten = segments.length;
    try {
      await this.db.insert(s.roundSummary).values(
        fresh.map((summary, offset) => ({
          partyId: party.partyId,
          roundIndex: ab + offset,
          summary: summary as object,
        })),
      );
    } catch (err) {
      party.segmentsWritten = ab;
      throw err;
    }
    await this.herkunftZaehlen(party, 'runden', fresh.length);
    return true;
  }

  /**
   * Runden und Partien fuer die Werbelinks (src/herkunft.ts). Wie bei
   * `uebungZaehlen`: Ein Fehler hier darf die Partie nicht aufhalten, eine
   * fehlende Zaehlung ist ein Aergernis, ein haengender Tisch ein Ausfall.
   * Dauerhafte Bots sitzen ohne Konto da und fallen von selbst heraus.
   */
  private async herkunftZaehlen(
    party: LiveParty,
    art: 'runden' | 'partien',
    anzahl: number,
  ): Promise<void> {
    const konten = party.seats.flatMap((platz) =>
      platz.accountId && !platz.permanentBot ? [platz.accountId] : [],
    );
    try {
      await spielZaehlen(this.db, konten, art, anzahl);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`Herkunft (${art}) an Tisch ${party.tableId}:`, err);
    }
  }

  /** Tischart fuer die Tagesstatistik. Bots = Sitze, die nie ein Mensch hatte. */
  private tischart(party: LiveParty) {
    return tischart({
      visibility: party.visibility,
      uebung: party.uebung,
      mitBots: party.seats.some((platz) => platz.permanentBot),
    });
  }

  /**
   * Eine Uebungsrunde ist abgerechnet: Spieltag fuer jeden Menschen am Tisch
   * (lernpfad.ts). Ein Fehler hier darf die Partie nicht aufhalten — er landet
   * im Log, die Runde ist trotzdem gespielt.
   */
  private async uebungZaehlen(party: LiveParty): Promise<void> {
    for (const platz of party.seats) {
      if (!platz.accountId || platz.permanentBot) continue;
      try {
        await uebungGespielt(this.db, platz.accountId, new Date(), party.gameId);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(`Lernserie an Tisch ${party.tableId}, Sitz ${platz.index}:`, err);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Partie-Ende
  // -------------------------------------------------------------------------

  private async finish(party: LiveParty, gemeldet: Ausgang): Promise<void> {
    if (party.finished) return;
    party.finished = true;
    // Ohne einen gespielten Zug ist auch ein regulaeres Ende keins, siehe `nichtGespielt`.
    const ausgang = gemeldet === 'abgeschlossen' && nichtGespielt(party) ? 'abgebrochen' : gemeldet;
    // Vor allem anderen: Scheitert unten die Abrechnung, ist die Partie
    // trotzdem zu Ende (statistik.ts).
    zaehleAmTisch(menschenAm(party), 'online_runde_beendet', {
      spiel: party.gameId,
      modus: this.tischart(party),
      ergebnis: ausgang,
    });
    // Nach aussen bleibt die Partie bis zum Rundruf am Ende dieser Methode
    // ungemeldet; nach innen ist ab hier zu.
    party.abrechnungLaeuft = true;
    if (party.timer) clearTimeout(party.timer);
    if (party.offlineTimer) clearTimeout(party.offlineTimer);
    party.timer = null;
    party.offlineTimer = null;
    party.turnDeadline = null;
    party.phaseDeadline = null;

    const standings = party.module.standings(party.state);
    /*
     * Was hier schiefgeht, darf die Partie nicht in der Abrechnung
     * steckenlassen: Ohne das `finally` bliebe `abrechnungLaeuft` auf true,
     * und der Tisch meldete sein Ende nie - ein haengender Bildschirm statt
     * eines fehlenden Eintrags. Der Fehler geht trotzdem weiter nach oben.
     */
    try {
      await this.persist(party);

      if (party.module.meta.chipStackField) {
        const rest: Record<string, number> = {};
        for (const standing of standings) {
          const accountId = party.seats.find((seat) => seat.index === standing.seat)?.accountId;
          if (accountId) rest[accountId] = standing.points;
        }
        await zahleAus(this.db, party.tableId, rest);
      }

      await this.db
        .update(s.party)
        .set({ status: 'finished', endedAt: new Date() })
        .where(eq(s.party.id, party.partyId));

      await this.db
        .update(s.gameTable)
        .set({ status: 'finished' })
        .where(eq(s.gameTable.id, party.tableId));

      // Die Wertung frisch lesen, nicht die vom Partiebeginn: Sichert ein Gast
      // unterwegs sein Konto, ändert sich unter der alten Regel, ob der Tisch
      // zählt. Die Partienachricht soll sagen, was gebucht wird (codex-Prüfung
      // zu #710).
      Object.assign(party, await this.wertung(party.tableId));
      await this.awardTrophies(party, standings);
      await this.countStats(party, standings);
      await this.recordWar(party, standings);
      await this.countQuests(party, standings);
      await this.vergibKisten(party, standings, ausgang);
      await this.recordBestleistungen(party, standings);
      await this.cupBuchen(party, standings, ausgang);
      await this.herkunftZaehlen(party, 'partien', 1);
    } finally {
      party.abrechnungLaeuft = false;
    }

    // Die Partie bleibt nach dem Ende noch im Speicher. Wuerde sie hier
    // entfernt, ginge die Schlusssicht verloren: Der Rundruf holt sich den
    // Zustand aus genau dieser Ablage. Ausserdem braucht das Partie-Ende einen
    // Bildschirm, und die Revanche eine Frist.
    this.emit(party.tableId);
    setTimeout(() => this.live.delete(party.tableId), this.opts.finishedRetentionMs).unref?.();
  }

  /**
   * Dauerhafte Zaehler je Konto und Spiel.
   *
   * Getrennt von der Wertung, mit Absicht: Die Rangliste zaehlt nur Tische
   * ohne Bots, das Profil aber jede beendete Partie. Wer fuenfmal gegen Bots
   * gespielt hat, soll kein leeres Profil sehen - nur in die Rangliste gehoert
   * das nicht. Die Zaehler sind laut Plan dauerhaft und aggregiert, damit
   * Statistiken auch dann noch stimmen, wenn alte Partiedetails laengst
   * geloescht sind.
   */
  private async countStats(
    party: LiveParty,
    standings: readonly PartyStanding[],
  ): Promise<void> {
    for (const standing of standings) {
      const platz = party.seats.find((seat) => seat.index === standing.seat);
      // Hausspieler (src/hausrunden.ts) sammeln keine Statistik.
      const accountId = platz?.permanentBot ? null : platz?.accountId;
      if (!accountId) continue;

      const sieg = standing.place === 1 && !nichtGespielt(party);
      const keys = sieg ? ['parties', 'wins'] : ['parties'];
      if (sieg && this.beiSieg) {
        await this.beiSieg(accountId, party.gameId).catch(() => undefined);
      }
      for (const key of keys) {
        await this.db
          .insert(s.statCounter)
          .values({ accountId, gameId: party.gameId, key, value: 1 })
          .onConflictDoUpdate({
            target: [s.statCounter.accountId, s.statCounter.gameId, s.statCounter.key],
            set: { value: sql`${s.statCounter.value} + 1` },
          });
      }
    }
  }

  /**
   * Kriegspunkte, falls der Clan eines Sitzes gerade Krieg fuehrt.
   *
   * Die Regel liegt im Kriegsdienst, nicht hier: Diese Datei kennt kein
   * einzelnes Spiel und soll auch keine Wettbewerbsregel kennen. Sie liefert
   * nur, was am Tisch geschehen ist — wer wo landete und wie viele Menschen
   * mitgespielt haben.
   */
  private async recordWar(
    party: LiveParty,
    standings: readonly PartyStanding[],
  ): Promise<void> {
    // Kriegspunkte gibt es fuer den Platz, und ohne gespielten Zug ist der geschenkt.
    if (nichtGespielt(party)) return;
    const menschen = party.seats.filter((seat) => seat.accountId).length;

    const placements = standings.flatMap((standing) => {
      const accountId = party.seats.find((seat) => seat.index === standing.seat)?.accountId;
      return accountId ? [{ accountId, place: standing.place }] : [];
    });

    await recordPartyResult(this.db, placements, menschen);
  }

  /**
   * Bestleistung je Inhalt (Bahn, Kurs, Paket) eintragen — seit dem 22.09.2026.
   *
   * Spielunkundig: Was eingetragen wird, meldet das Modul selbst in
   * `standings` oder `completedSegments` (Form und Regeln in
   * src/bestleistung.ts). Liefert es nichts, passiert hier nichts. Ob der
   * Tisch zaehlt, entscheidet dieselbe Regel wie bei den Trophaeen
   * (`countsForRanking`), nicht eine zweite Fassung davon.
   *
   * Hier und nicht in tables/service.ts, weil das Partie-Ende hier
   * verarbeitet wird und die Laufzeit die Sitz-Konto-Zuordnung sowie die
   * Abschnitte des Moduls ohnehin in der Hand hat.
   *
   * Fehler werden protokolliert und verschluckt, aus dem Grund von
   * `countQuests`: Eine verpasste Bestleistung ist ein Aergernis, ein am
   * Partie-Ende haengender Tisch ein Ausfall. Deshalb auch der Platz ganz
   * zuletzt.
   */
  private async recordBestleistungen(
    party: LiveParty,
    standings: readonly PartyStanding[],
  ): Promise<void> {
    try {
      await verbucheBestleistungen(this.db, {
        tableId: party.tableId,
        gameId: party.gameId,
        partyId: party.partyId,
        seats: party.seats,
        standings,
        segments: party.module.completedSegments?.(party.state) ?? [],
        kistenRegel: this.kistenAn,
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`Bestleistungen an Tisch ${party.tableId}:`, err);
    }
  }

  /**
   * Tagesaufgaben fortschreiben.
   *
   * Wie `countStats` und bewusst NICHT wie `awardTrophies`: Gezaehlt wird jede
   * beendete Partie, auch die gegen Bots. Tagesaufgaben sind eine Belohnung
   * fuers Spielen, keine Wertung — wer zum Ueben allein mit drei Bots sitzt,
   * soll seine Muenzen bekommen. Die Rangliste bleibt davon unberuehrt.
   *
   * Die gelegten Karten kommen aus `GameModule.xpBasis`, derselben Quelle wie
   * die Erfahrungspunkte. Liefert ein Modul nichts, bleibt die Kartenaufgabe
   * bei null statt bei einer geratenen Zahl.
   *
   * Fehler werden protokolliert und verschluckt: Eine verpasste Tagesaufgabe
   * ist ein Aergernis, ein am Partie-Ende haengender Tisch ein Ausfall. Der
   * Aufruf steht deshalb zuletzt und niemals vor der Wertung.
   */
  private async countQuests(
    party: LiveParty,
    standings: readonly PartyStanding[],
  ): Promise<void> {
    // Bei Feldherr ist xpBasis die Partiedauer — als "gelegte Karten"
    // gezaehlt fuellte jedes Gefecht die Kartenaufgabe. Das Modul sagt
    // selbst, ob seine Basis Karten zaehlt (GameMeta.xpBasisZaehltKarten).
    const zaehltKarten = party.module.meta.xpBasisZaehltKarten ?? true;
    const karten = zaehltKarten ? (party.module.xpBasis?.(party.state) ?? {}) : {};

    for (const standing of standings) {
      const accountId = party.seats.find((seat) => seat.index === standing.seat)?.accountId;
      if (!accountId) continue;

      try {
        await fortschreiben(this.db, {
          accountId,
          gameId: party.gameId,
          // Gespielt zaehlt, gewonnen nicht: Jeder Platz ausser dem ersten ist kein Sieg.
          platz: nichtGespielt(party) ? Math.max(2, standing.place) : standing.place,
          karten: karten[standing.seat] ?? 0,
        });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(`Tagesaufgaben an Tisch ${party.tableId}, Sitz ${standing.seat}:`, err);
      }
    }
  }

  /**
   * Sieges-Kisten: Platz 1 einer zu Ende gespielten Partie mit Platzierung
   * bekommt eine Kiste ins Regal (Robin, 07.12.2026: „in allen Spielen mit
   * Platzierung"). Bei Gleichstand oder im Team jeder auf Platz 1.
   *
   * Keine Kiste gibt es fuer abgebrochene Partien, Uebungsrunden und
   * Training (dort gibt es auch keine Wertung), fuer Hausspieler und fuer
   * wer den Tisch verlassen hat. Bot-Tische bekommen eine, aber aus der
   * schlechteren Verteilung.
   *
   * Fehler werden protokolliert und verschluckt, wie bei den Aufgaben: Eine
   * fehlende Kiste ist ein Aergernis, ein haengendes Partie-Ende ein Ausfall.
   */
  private async wertung(tableId: string): Promise<Pick<LiveParty, 'gewertet' | 'botTisch' | 'training'>> {
    const { gewertet, botTisch, training } = await wertungVon(this.db, tableId, this.kistenAn);
    return { gewertet, botTisch, training };
  }

  /**
   * Vergibt die Sieges-Kisten. Läuft im Partie-Ende, das erst danach seine
   * Schlussmeldung schickt — deshalb jede Kiste mit Frist (`KISTEN_FRIST_MS`).
   */
  private async vergibKisten(
    party: LiveParty,
    standings: readonly PartyStanding[],
    ausgang: Ausgang,
  ): Promise<void> {
    if (!this.kistenAn || ausgang !== 'abgeschlossen' || party.uebung || standings.length < 2) return;
    if (party.training) return;
    const verteilung = party.botTisch ? 'bots' : 'menschen';
    const ergebnis: { seat: number; art?: string; voll?: boolean }[] = [];
    for (const standing of standings) {
      if (standing.place !== 1 || standing.left || party.leftSeats.has(standing.seat)) continue;
      const platz = party.seats.find((seat) => seat.index === standing.seat);
      if (!platz?.accountId || platz.permanentBot) continue;
      try {
        // An Partie und Sitz gebunden: Eine zweite Abrechnung bringt keine zweite Kiste.
        // Die Frist hält das Partie-Ende frei, auch wenn die Datenbank nicht antwortet.
        const kiste = await mitFrist(
          siegesKisteVergeben(this.db, platz.accountId, verteilung, `sieg:${party.partyId}:${standing.seat}`),
          KISTEN_FRIST_MS,
        );
        ergebnis.push('voll' in kiste ? { seat: standing.seat, voll: true } : { seat: standing.seat, art: kiste.art });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(`Sieges-Kiste an Tisch ${party.tableId}, Sitz ${standing.seat}:`, err);
      }
    }
    party.kisten = ergebnis;
  }

  /**
   * BroweGGames-Cup (src/cup.ts): Pokale fuer jede zu Ende gespielte Runde,
   * auch gegen Bots — anders als die Trophaeen (`awardTrophies`), denn der Cup
   * soll zum Spielen einladen; Bots zaehlen dort nur halb als Gegner.
   * Keine Pokale fuer Abbrueche, Uebungsrunden und Training (dort gibt es
   * nichts zu gewinnen) und fuer wer den Tisch verlassen hat. Ausnahme vom
   * Abbruch: `cupTrotzAusstieg`.
   *
   * Fehler werden protokolliert und verschluckt, wie bei Kisten und Aufgaben:
   * Ein fehlender Pokal ist ein Aergernis, ein haengendes Partie-Ende ein Ausfall.
   */
  private async cupBuchen(
    party: LiveParty,
    standings: readonly PartyStanding[],
    ausgang: Ausgang,
  ): Promise<void> {
    if ((ausgang !== 'abgeschlossen' && !party.cupTrotzAusstieg) || party.uebung || party.training) return;
    const weg = (st: PartyStanding): boolean => st.left || party.leftSeats.has(st.seat);
    /*
     * An einem Tisch ohne Bots stehen die Gegangenen im Cup hinter allen, die
     * geblieben sind. Sonst kostete es die Verlassenen Pokale, dass der andere
     * in Fuehrung lag, als er ging.
     *
     * Das gilt auch fuer eine regulaer beendete Partie: Zauberer und
     * Partykiste melden mit der letzten Runde zugleich das Ende, `afterAction`
     * kommt dort nie bis zum Abbruch. Dieselben Spiele wie dort, also nur mit
     * Runden und ohne Tabro. Nicht an `endAfterRound` gehaengt: Das weiss nach
     * einem Neustart des Servers nichts mehr vom Ausstieg, das Modul schon.
     */
    const gegangeneHinten =
      !hatBotSitze(party) &&
      party.module.completedSegments !== undefined &&
      !party.module.meta.weiterNachAusstieg;
    const platz = (st: PartyStanding): number =>
      gegangeneHinten
        ? 1 + standings.filter((a) => (weg(a) === weg(st) ? a.place < st.place : weg(st))).length
        : st.place;
    try {
      // Das Ergebnis geht mit der Partie-Nachricht an die Geräte (gateway.ts),
      // damit der Bildschirm „+38 Cup-Pokale" zeigen kann.
      party.cupPokale = await mitFrist(
        cupBuchen(this.db, {
          partyId: party.partyId,
          gameId: party.gameId,
          unbestaetigteWieGaeste: this.bestaetigungPflicht,
          sitze: party.seats.map((platz) => ({
            seat: platz.index,
            accountId: platz.accountId,
            bot: platz.permanentBot,
          })),
          standings: standings.map((st) => ({
            seat: st.seat,
            place: platz(st),
            left: weg(st),
          })),
        }),
        KISTEN_FRIST_MS,
      );
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`Cup-Pokale an Tisch ${party.tableId}:`, err);
    }
  }

  private async awardTrophies(
    party: LiveParty,
    standings: readonly PartyStanding[],
  ): Promise<void> {
    if (!(await countsForRanking(this.db, party.tableId, this.kistenAn))) return;

    const placements: Placement[] = standings.map((standing) => ({
      seat: standing.seat,
      place: standing.place,
      left: standing.left || party.leftSeats.has(standing.seat),
    }));

    /**
     * Sitzzahlen ohne Trophaeenverteilung bekommen trotzdem ihre Erfahrung
     * aus xpBasis. Seit dem 04.09.2026 kennt PLACEMENT_TROPHIES auch zwei
     * Sitze, dieser Zweig greift also nur noch fuer eine Sitzzahl, die es
     * heute nicht gibt (eins, sieben) — er bleibt, weil er den Fehler vom
     * ersten Feldherr-Duell verhindert: awardForParty warf fuer eine
     * unbekannte Sitzzahl eine Ausnahme und riss die GANZE Schlussabrechnung
     * ab — keine Stats, keine Tagesaufgaben, keine Erfahrung —, still, denn
     * der Fehler landete als actionRejected beim meldenden Client.
     */
    if (!PLACEMENT_TROPHIES[placements.length]) {
      for (const standing of standings) {
        const accountId = party.seats.find(
          (seat) => seat.index === standing.seat,
        )?.accountId;
        if (!accountId) continue;
        const basis = party.module.xpBasis?.(party.state)?.[standing.seat] ?? 0;
        const xp = await xpMitBoost(this.db, accountId, xpFuerPartie(basis, 0), this.kistenAn);
        if (xp > 0) {
          await this.db
            .update(s.account)
            .set({ xp: sql`${s.account.xp} + ${xp}` })
            .where(eq(s.account.id, accountId));
        }
      }
      return;
    }

    const booked: { seat: number; delta: number; reason: string }[] = [];

    for (const award of awardForParty(placements)) {
      const accountId = party.seats.find((seat) => seat.index === award.seat)?.accountId;
      if (!accountId) continue;

      const [stat] = await this.db
        .select()
        .from(s.accountGameStat)
        .where(
          and(
            eq(s.accountGameStat.accountId, accountId),
            eq(s.accountGameStat.gameId, party.gameId),
          ),
        );

      const current = {
        trophies: stat?.trophies ?? 0,
        highestCheckpoint: stat?.highestCheckpoint ?? 0,
      };
      // Gerundet wie im Kontobuch: Teilen sich mehrere einen hinteren Platz, geht
      // der Mittelwert nicht immer auf (Tabro zu viert, alle weg: −2,25), und die
      // Spalte nimmt nur ganze Zahlen — die Abrechnung bräche mittendrin ab.
      // Nur die Verlassen-Strafe durchbricht den Checkpoint-Schutz.
      const next = applyDelta(current, Math.round(award.delta), award.reason === 'leave_penalty');

      const isWin =
        !nichtGespielt(party) && standings.find((st) => st.seat === award.seat)?.place === 1;
      await this.db
        .insert(s.accountGameStat)
        .values({
          accountId,
          gameId: party.gameId,
          trophies: next.trophies,
          highestCheckpoint: next.highestCheckpoint,
          parties: award.reason === 'party_result' ? 1 : 0,
          wins: award.reason === 'party_result' && isWin ? 1 : 0,
        })
        .onConflictDoUpdate({
          target: [s.accountGameStat.accountId, s.accountGameStat.gameId],
          set: {
            trophies: next.trophies,
            highestCheckpoint: next.highestCheckpoint,
            parties:
              award.reason === 'party_result'
                ? sql`${s.accountGameStat.parties} + 1`
                : s.accountGameStat.parties,
            wins:
              award.reason === 'party_result' && isWin
                ? sql`${s.accountGameStat.wins} + 1`
                : s.accountGameStat.wins,
          },
        });

      await this.db.insert(s.trophyLedger).values({
        accountId,
        gameId: party.gameId,
        partyId: party.partyId,
        delta: Math.round(award.delta),
        reason: award.reason,
      });

      booked.push({ seat: award.seat, delta: Math.round(award.delta), reason: award.reason });

      /*
       * Erfahrungspunkte, spieluebergreifend: einer je gelegter Karte,
       * doppelt fuer jeden mit positivem Trophaeengewinn.
       *
       * Das Vorzeichen entscheidet, nicht der Platz — damit braucht die
       * Plattform kein Spielwissen. Beim Doppelkopf trifft es die Plaetze
       * eins und zwei, beim Skat den Sieger, beim Zauberer jeden mit
       * positivem Ergebnis.
       *
       * Wie viele Karten gelegt wurden, weiss nur das Modul. Liefert es
       * nichts, gibt es keine Punkte statt geratener.
       */
      const karten = party.module.xpBasis?.(party.state)?.[award.seat] ?? 0;
      const xp = await xpMitBoost(this.db, accountId, xpFuerPartie(karten, award.delta), this.kistenAn);
      if (xp > 0) {
        await this.db
          .update(s.account)
          .set({ xp: sql`${s.account.xp} + ${xp}` })
          .where(eq(s.account.id, accountId));
      }
    }

    party.awards = booked;
  }

  private requireLive(tableId: string): LiveParty {
    const party = this.live.get(tableId);
    if (!party) throw notFound('partyNotRunning');
    return party;
  }
}

/** Endet hier eine Partie ohne einen einzigen Zug? Siehe `GameModule.nichtGespielt`. */
function nichtGespielt(party: LiveParty): boolean {
  return party.module.nichtGespielt?.(party.state) === true;
}

/** Spielt in diesem Spiel nie ein Bot für einen Menschen? Siehe `GameMeta.ohneBotVertretung`. */
function ohneBotVertretung(party: LiveParty): boolean {
  return party.module.meta.ohneBotVertretung === true;
}
