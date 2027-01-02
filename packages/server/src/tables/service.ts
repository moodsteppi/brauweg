/**
 * Regelsaetze, Tische und Lobby.
 *
 * Diese Schicht arbeitet ausschliesslich gegen GameModule. Sie weiss nicht,
 * welches Kartenspiel gespielt wird, und darf es nicht wissen: welche
 * Regeloptionen es gibt, ob eine Rundenzahl aufgeht und welche Filter die Lobby
 * anbietet, beantwortet immer das Modul.
 */

import { randomInt } from 'node:crypto';

import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { type BotLevel, DEFAULT_BOT_LEVEL, type GameId } from '@brauweg/game-api';

import { requireClubMember } from '../clubs/service.js';
import type { Db } from '../db/types.js';
import * as s from '../db/schema.js';
import { RuleSetInvalidError, badRequest, conflict, forbidden, notFound } from '../errors.js';
import { requireModule } from '../games/registry.js';
import { tischart, zaehle, zaehleFuer } from '../statistik.js';
import { einsatzVon, stakesVon, verlangen } from '../brojetons.js';
import { verlangeInhaltspakete } from '../tischware.js';
import { zuletztEintragen } from '../zuletzt.js';

/**
 * Oeffentliche und private Tische muessen in einer Sitzung durchlaufen, daher
 * die niedrigere Grenze. Clantische duerfen pausieren.
 */
export const MAX_ROUNDS: Record<s.TableVisibility, number> = {
  public: 20,
  on_request: 20,
  club_only: 100,
};

export interface CreateTableInput {
  readonly accountId: string;
  readonly gameId: GameId;
  readonly name?: string;
  /**
   * Vollstaendiger Regelsatz. Wird immer als eigene Version festgeschrieben.
   *
   * WEGLASSEN HEISST: der Regelsatz des Moduls (`defaultConfig()`). Das ist
   * der Normalfall fuer einen Bildschirm, der gar nichts einstellen laesst —
   * die Begruendung steht unten in `createTable`.
   */
  readonly config?: unknown;
  readonly seats: number;
  readonly rounds: number;
  readonly visibility?: s.TableVisibility;
  readonly clubId?: string | null;
  /**
   * Freie Plaetze mit Bots auffuellen, statt auf Menschen zu warten.
   *
   * Nicht Teil des Zielbilds, sondern Beta-Werkzeug: So laesst sich zu zweit
   * eine vollstaendige Partie spielen. Ob der Tisch fuer die Rangliste zaehlt,
   * haengt NICHT hieran, sondern an `botTisch` (siehe `countsForRanking`):
   * Auch die Mitspielersuche fuellt mit Bots auf, und die zaehlt.
   */
  readonly fillWithBots?: boolean;
  /**
   * Spielstaerke der Bots dieses Tisches. Wandert in die Tischfilter, wird beim
   * Partiestart uebernommen. Fehlt sie, gilt `vorgabeBotStufe` (Genie bei den
   * rechnenden Kartenspielen).
   */
  readonly botLevel?: BotLevel;
  /**
   * Uebungsrunde aus dem Lernpfad (lernpfad.ts): Die Partie endet nach der
   * ersten abgerechneten Runde, und diese Runde zaehlt fuer die Lernserie.
   * Steht wie die Bot-Stufe in den Tischfiltern.
   */
  readonly uebung?: boolean;
  /**
   * Bots dieses Tisches heissen wie Menschen (src/botnamen.ts). Nur die
   * Mitspielersuche setzt das (Robin, 04.12.2026): Wer online sucht und am
   * Ende Bots bekommt, soll meinen, gegen Leute zu spielen. Wer bewusst mit
   * Bots spielt, sieht weiter „Bot 1, 2, 3".
   */
  readonly botNamen?: boolean;
  /**
   * Bewusst gegen Bots: einer der beiden „Gegen Bots"-Knoepfe (Lobby und
   * Spielen-Knopf waehrend der Suche). Seit dem Kisten-Rework (Robin,
   * 07.12.2026) haengen daran keine Trophaeen, keine −10 beim Verlassen und
   * die schlechtere Kisten-Verteilung (`SIEG_VERTEILUNG.bots`). Die
   * aufgefuellte Suche setzt das NICHT: Wer gesucht hat, wollte Menschen.
   */
  readonly botTisch?: boolean;
}

// ---------------------------------------------------------------------------
// Regelsaetze
// ---------------------------------------------------------------------------

/**
 * Legt eine neue, unveraenderliche Version an. Bestehende Versionen bleiben
 * stehen, damit laufende und abgeschlossene Partien ihre Regeln behalten.
 */
export async function saveRuleSet(
  db: Db,
  input: {
    accountId: string;
    gameId: GameId;
    name: string;
    config: unknown;
    seats: number;
    rounds: number;
    /** Weglassen legt eine neue Familie an. */
    ruleSetId?: string;
    clubId?: string | null;
  },
): Promise<{ id: string; version: number }> {
  const module = requireModule(input.gameId);

  const problems = module.validateConfig(input.config, input.seats, input.rounds);
  const errors = problems.filter((p) => p.severity === 'error');
  if (errors.length > 0) throw new RuleSetInvalidError(errors);

  let version = 1;
  if (input.ruleSetId) {
    // Nur der Eigentuemer darf eine neue Version anlegen. Ohne die Pruefung
    // konnte jeder in eine fremde Regelsatz-Familie hineinschreiben.
    const [latest] = await db
      .select({ version: s.ruleSet.version })
      .from(s.ruleSet)
      .where(
        and(
          eq(s.ruleSet.id, input.ruleSetId),
          eq(s.ruleSet.ownerAccountId, input.accountId),
        ),
      )
      .orderBy(desc(s.ruleSet.version))
      .limit(1);
    if (!latest) throw notFound('ruleSetUnknown');
    version = latest.version + 1;
  }

  const [row] = await db
    .insert(s.ruleSet)
    .values({
      ...(input.ruleSetId ? { id: input.ruleSetId } : {}),
      version,
      gameId: input.gameId,
      ownerAccountId: input.accountId,
      clubId: input.clubId ?? null,
      name: input.name,
      config: input.config as object,
    })
    .returning({ id: s.ruleSet.id, version: s.ruleSet.version });

  return row!;
}

export async function listRuleSets(db: Db, accountId: string, gameId: GameId) {
  // Nur die jeweils hoechste Version je Familie interessiert in der Auswahl.
  return db
    .select()
    .from(s.ruleSet)
    .where(and(eq(s.ruleSet.ownerAccountId, accountId), eq(s.ruleSet.gameId, gameId)))
    .orderBy(desc(s.ruleSet.createdAt));
}

// ---------------------------------------------------------------------------
// Tische
// ---------------------------------------------------------------------------

/**
 * Zeichenvorrat des Beitrittscodes.
 *
 * Ohne 0/O und 1/I/L: Der Code wird vorgelesen und abgetippt, und genau diese
 * Paare verwechselt jeder. Kleinbuchstaben fehlen aus demselben Grund —
 * gelesen wird der Code als Grossbuchstabe, verglichen ebenso
 * (`codeNormalisieren`).
 */
export const CODE_ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Sechs Zeichen aus 31 sind rund 900 Millionen Moeglichkeiten. */
export const CODE_LAENGE = 6;

/**
 * Ein eingetippter Code in die Form, in der er in der Datenbank steht.
 *
 * Leerzeichen und Bindestriche fliegen raus: Wer "KX7 M9Q" oder "KX7-M9Q"
 * abschreibt, meint denselben Tisch.
 */
export function codeNormalisieren(eingabe: string): string {
  return eingabe.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function wuerfleCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LAENGE; i += 1) {
    code += CODE_ZEICHEN[randomInt(CODE_ZEICHEN.length)];
  }
  return code;
}

/**
 * Ein Code, den es noch nicht gibt.
 *
 * Vorher nachsehen statt auf den Unique-Index zu laufen: Ein Zusammenstoss ist
 * bei 900 Millionen Moeglichkeiten und einer Handvoll wartender Tische so
 * selten, dass die Abfrage praktisch immer beim ersten Versuch durch ist — und
 * der Index bleibt als letzte Sicherung darunter stehen, falls doch zwei
 * gleichzeitig denselben ziehen.
 */
async function freierCode(db: Db): Promise<string> {
  for (let versuch = 0; versuch < 5; versuch += 1) {
    const code = wuerfleCode();
    const [belegt] = await db
      .select({ id: s.gameTable.id })
      .from(s.gameTable)
      .where(eq(s.gameTable.joinCode, code))
      .limit(1);
    if (!belegt) return code;
  }
  throw conflict('joinCodeUnavailable');
}

/**
 * Der wartende Tisch zu einem Beitrittscode.
 *
 * Nur wartende Tische: Ein Code, dessen Partie schon laeuft, soll nicht in
 * `joinTable` laufen und dort `tableAlreadyStarted` melden — das klaenge, als
 * haette man sich vertippt. Der eigene Fehlercode sagt, was los ist.
 */
export async function tischPerCode(db: Db, eingabe: string) {
  const code = codeNormalisieren(eingabe);
  if (code.length === 0) throw notFound('joinCodeUnknown');

  const [table] = await db
    .select()
    .from(s.gameTable)
    .where(eq(s.gameTable.joinCode, code))
    .limit(1);
  if (!table) throw notFound('joinCodeUnknown');
  if (table.status !== 'waiting') throw conflict('tableAlreadyStarted');
  return table;
}

export async function createTable(db: Db, input: CreateTableInput) {
  const module = requireModule(input.gameId);
  const visibility = input.visibility ?? 'public';
  let clubId = input.clubId ?? null;

  if (visibility === 'club_only') {
    if (!clubId) throw badRequest('clubRequired');
    await requireClubMember(db, clubId, input.accountId);
  } else {
    // Oeffentliche und private Tische gehoeren keinem Verein.
    clubId = null;
  }

  /*
   * Auch eine Zahl aus `sitzeNurMitRegelsatz` (Filler zu viert, nur Extreme):
   * Ob der Regelsatz sie traegt, entscheidet unten `validateConfig` — wer sie
   * mit der Vorgabe oder einer anderen Spielart anfragt, scheitert dort.
   */
  if (
    !module.meta.seatCounts.includes(input.seats) &&
    !(module.meta.sitzeNurMitRegelsatz ?? []).includes(input.seats)
  ) {
    throw badRequest('seatCountUnsupported');
  }

  /*
   * Ohne `config` gilt der Regelsatz des Moduls.
   *
   * Sonst muss jeder Bildschirm, der gar nichts einstellen laesst, die
   * Vorgabezahlen abschreiben, um ueberhaupt einen Tisch aufmachen zu koennen
   * — und diese Kopie UEBERSTIMMT dann das Modul, ohne dass irgendwo ein
   * Fehler auffaellt. Bei Tafelrunde waere das am 05.09.2026 zweimal beinahe
   * passiert: erst waere jeder Tisch mit 100 statt 20 Startleben gelaufen,
   * dann mit 20 statt 14. Beide Male haette der Server die veraltete Kopie
   * brav festgeschrieben.
   *
   * `null` zaehlt nicht als weggelassen: Das ist ein gesetzter Wert, und
   * `validateConfig` soll ihn wie jeden anderen falschen abweisen.
   */
  const config = input.config === undefined ? module.defaultConfig() : input.config;

  // Die Geberrotation ist spielabhaengig, also fragt der Server das Modul,
  // statt eine Zahl fest zu verdrahten.
  const rotation = module.meta.rotationSize(input.seats);
  if (input.rounds % rotation !== 0) throw badRequest('roundsNotMultipleOfRotation');
  if (input.rounds < rotation) throw badRequest('roundsTooFew');
  if (input.rounds > MAX_ROUNDS[visibility]) throw badRequest('roundsTooMany');

  // Ein Zusatzpaket (Golf-Kurs, Partypaket) muss dem Anlegenden gehoeren —
  // vor dem Speichern, damit eine Absage keinen Regelsatz hinterlaesst.
  await verlangeInhaltspakete(db, input.accountId, input.gameId, config);

  const ruleSet = await saveRuleSet(db, {
    accountId: input.accountId,
    gameId: input.gameId,
    name: input.name ?? 'Tischregeln',
    config,
    seats: input.seats,
    rounds: input.rounds,
    clubId,
  });

  const chipFeld = module.meta.chipStackField;
  if (chipFeld) {
    await verlangen(db, input.accountId, einsatzVon(config, chipFeld));
  }

  // Erst nach allen Pruefungen (auch der des Regelsatzes in saveRuleSet):
  // Ein abgelehnter Tisch soll den alten nicht kosten.
  await leaveOtherWaitingTables(db, input.accountId);

  const [table] = await db
    .insert(s.gameTable)
    .values({
      gameId: input.gameId,
      ruleSetId: ruleSet.id,
      ruleSetVersion: ruleSet.version,
      visibility,
      clubId,
      seats: input.seats,
      maxRounds: input.rounds,
      /*
       * Jeder Tisch bekommt einen Code, nicht nur der private.
       *
       * Er kostet sechs Zeichen und macht jeden Tisch weitersagbar — auch den
       * oeffentlichen, den ein Freund sonst in der Liste suchen muesste. Wer
       * ihn nicht braucht, sieht ihn nie.
       */
      joinCode: await freierCode(db),
      // Nur gültige Stufen in die Filter — tableBotLevel fällt sonst ohnehin auf
      // die Vorgabe zurück, aber ein sauberer Filter erspart Rätselraten.
      filters: {
        fillWithBots: input.fillWithBots === true,
        botLevel: BOT_LEVELS.includes(input.botLevel as BotLevel)
          ? input.botLevel
          : vorgabeBotStufe(input.gameId),
        ...(input.uebung ? { uebung: true } : {}),
        ...(input.botNamen ? { botNamen: true } : {}),
        // Immer ausdrücklich, auch `false`: Fehlt das Feld, ist das ein Tisch
        // von vor dem Kisten-Update, und für den gilt `istBotTisch` vorsichtig.
        botTisch: input.botTisch === true,
      },
    })
    .returning();

  await db.insert(s.tableSeat).values(
    Array.from({ length: input.seats }, (_, seatIndex) => ({
      tableId: table!.id,
      seatIndex,
      accountId: seatIndex === 0 ? input.accountId : null,
    })),
  );

  // Hier und nicht in der Route: Lobby, Mitspielersuche und Uebung legen
  // alle ueber diese Funktion an (statistik.ts).
  zaehleFuer(input.accountId, 'lobby_erstellt', { spiel: input.gameId });
  // Aus demselben Grund „zuletzt gespielt" (src/zuletzt.ts) — Hausspieler
  // filtert die Funktion selbst heraus.
  await zuletztEintragen(db, [input.accountId], input.gameId);
  return table!;
}

export interface LobbyFilter {
  readonly gameId: GameId;
  readonly seats?: number;
  readonly rounds?: number;
  /**
   * Clans des Aufrufers. Ohne sie sieht man nur oeffentliche Tische;
   * mit ihnen zusaetzlich die wartenden Clantische dieser Clans.
   */
  readonly clubIds?: readonly string[];
}

export async function listTables(db: Db, filter: LobbyFilter) {
  const conditions = [
    eq(s.gameTable.gameId, filter.gameId),
    eq(s.gameTable.status, 'waiting'),
  ];
  if (filter.seats) conditions.push(eq(s.gameTable.seats, filter.seats));
  if (filter.rounds) conditions.push(eq(s.gameTable.maxRounds, filter.rounds));

  const clubIds = filter.clubIds ?? [];
  if (clubIds.length > 0) {
    conditions.push(
      or(
        eq(s.gameTable.visibility, 'public'),
        and(eq(s.gameTable.visibility, 'club_only'), inArray(s.gameTable.clubId, [...clubIds])),
      )!,
    );
  } else {
    conditions.push(eq(s.gameTable.visibility, 'public'));
  }

  const tables = await db
    .select()
    .from(s.gameTable)
    .where(and(...conditions))
    .orderBy(desc(s.gameTable.createdAt));

  if (tables.length === 0) return [];

  const ids = tables.map((t) => t.id);

  const seats = await db
    .select()
    .from(s.tableSeat)
    .where(inArray(s.tableSeat.tableId, ids));

  /**
   * Namen der Sitzenden.
   *
   * Ein Tisch heisst nach dem, der ihn aufgemacht hat - "Runde von Anna"
   * sagt mehr als "4 Plaetze, 8 Runden" und macht die Suche nuetzlich.
   * Einen eigenen Tischnamen gibt es bewusst nicht: Er waere ein Feld mehr
   * beim Erstellen und ein Moderationsfall dazu.
   */
  const konten = seats.map((seat) => seat.accountId).filter((id): id is string => !!id);
  const namen = new Map<string, string>();
  if (konten.length > 0) {
    const zeilen = await db
      .select({ id: s.account.id, displayName: s.account.displayName })
      .from(s.account)
      .where(inArray(s.account.id, konten));
    for (const zeile of zeilen) namen.set(zeile.id, zeile.displayName);
  }

  /**
   * Wie weit der Tisch von der Vorgabe abweicht - fuer die Zeile unter dem
   * Tischnamen.
   *
   * Gezaehlt werden **Abweichungen**, nicht eingeschaltete Regeln. Die
   * Vorgabe des Moduls hat selbst schon ein Dutzend Regeln an (Hochzeit,
   * Armut, Absagen); wer die zaehlt, schreibt unter jeden Tisch "12
   * Sonderregeln" und sagt damit nichts. Interessant ist, was jemand
   * bewusst anders eingestellt hat - egal ob an oder aus.
   */
  const vorgabe = requireModule(filter.gameId).defaultConfig() as Record<string, unknown>;
  const regelSaetze = await db
    .select({ id: s.ruleSet.id, version: s.ruleSet.version, config: s.ruleSet.config })
    .from(s.ruleSet)
    .where(inArray(s.ruleSet.id, tables.map((t) => t.ruleSetId)));
  const regelZahl = new Map<string, number>();
  const stakesZahl = new Map<string, ReturnType<typeof stakesVon>>();
  const varianten = new Map<string, string | null>();
  for (const rs of regelSaetze) {
    const config = rs.config as Record<string, unknown>;
    let anders = 0;
    for (const [schluessel, wert] of Object.entries(vorgabe)) {
      if (typeof wert !== 'boolean') continue;
      if (config[schluessel] !== wert) anders += 1;
    }
    const key = `${rs.id}:${rs.version}`;
    regelZahl.set(key, anders);
    stakesZahl.set(key, stakesVon(rs.config));
    varianten.set(key, varianteVon(rs.config));
  }

  return tables.map((table) => {
    const eigene = seats
      .filter((seat) => seat.tableId === table.id)
      .sort((a, b) => a.seatIndex - b.seatIndex);
    const gastgeber = eigene.find((seat) => seat.accountId)?.accountId ?? null;
    return {
      ...table,
      occupied: eigene.filter((seat) => seat.accountId).length,
      host: gastgeber ? (namen.get(gastgeber) ?? null) : null,
      /** Anzahl aktiver Sonderregeln. 0 heisst Grundspiel. */
      ruleCount: regelZahl.get(`${table.ruleSetId}:${table.ruleSetVersion}`) ?? 0,
      /** Buy-in und Blinds, oder null wenn der Tisch keine Chips kennt. */
      stakes: stakesZahl.get(`${table.ruleSetId}:${table.ruleSetVersion}`) ?? null,
      /** Spielart des Tisches, oder null wenn das Spiel keine kennt. */
      variante: varianten.get(`${table.ruleSetId}:${table.ruleSetVersion}`) ?? null,
    };
  });
}

/**
 * Die Spielart eines Regelsatzes, soweit er eine nennt.
 *
 * Absichtlich generisch und ohne jede Kenntnis eines Spiels: Es wird ein Feld
 * `variante` durchgereicht, wenn dort eine kurze Zeichenkette steht - was sie
 * BEDEUTET, weiss allein das Modul. Damit bleibt die Regel aus CLAUDE.md
 * gewahrt ("Der Server kennt kein einzelnes Kartenspiel"), und dieselbe Zeile
 * bedient das naechste Spiel mit zwei Spielarten, ohne dass hier etwas
 * dazukommt. Dasselbe Muster wie `stakesVon` daneben.
 *
 * Wozu die Lobby sie braucht: Zwei Spielarten sind zwei getrennte Toepfe fuer
 * die Match-Suche. Ohne dieses Feld landet, wer offen spielen will, am
 * erstbesten Nebeltisch - und merkt es erst, wenn die Partie laeuft.
 *
 * Die Laengengrenze ist kein Geiz, sondern eine Grenze: Der Regelsatz kommt
 * als JSON von aussen, und diese Zeichenkette geht ungeprueft an jeden, der
 * die Tischliste abruft.
 */
function varianteVon(config: unknown): string | null {
  if (typeof config !== 'object' || config === null) return null;
  const wert = (config as Record<string, unknown>)['variante'];
  if (typeof wert !== 'string' || wert.length === 0 || wert.length > 24) return null;
  return wert;
}

/**
 * Der Regelsatz eines Tisches, festgeschrieben auf die Version beim Erstellen.
 * Jeder am Tisch (und jeder Angemeldete) darf ihn sehen: Wer mitspielt, muss
 * nachvollziehen koennen, was hier gilt.
 */
export async function tableRules(db: Db, tableId: string): Promise<Record<string, unknown>> {
  const [table] = await db
    .select({ ruleSetId: s.gameTable.ruleSetId, ruleSetVersion: s.gameTable.ruleSetVersion })
    .from(s.gameTable)
    .where(eq(s.gameTable.id, tableId));
  if (!table) throw notFound('tableUnknown');

  const [rs] = await db
    .select({ config: s.ruleSet.config })
    .from(s.ruleSet)
    .where(and(eq(s.ruleSet.id, table.ruleSetId), eq(s.ruleSet.version, table.ruleSetVersion)));
  if (!rs) throw notFound('ruleSetUnknown');

  return rs.config as Record<string, unknown>;
}

export async function tableWithSeats(db: Db, tableId: string) {
  const [table] = await db.select().from(s.gameTable).where(eq(s.gameTable.id, tableId));
  if (!table) throw notFound('tableUnknown');

  const seats = await db
    .select()
    .from(s.tableSeat)
    .where(eq(s.tableSeat.tableId, tableId))
    .orderBy(s.tableSeat.seatIndex);

  return { table, seats };
}

/**
 * Setzt den Beitretenden auf den ersten freien Platz.
 *
 * Die Bedingung `account_id is null` steht in der UPDATE-Anweisung selbst: Zwei
 * gleichzeitige Beitritte duerfen nicht beide denselben Platz bekommen, und ein
 * vorheriges SELECT wuerde genau das zulassen.
 */
export async function joinTable(db: Db, tableId: string, accountId: string) {
  const { table, seats } = await tableWithSeats(db, tableId);
  if (table.status !== 'waiting') throw conflict('tableAlreadyStarted');
  if (seats.some((seat) => seat.accountId === accountId)) return table;

  if (table.visibility === 'club_only') {
    if (!table.clubId) throw forbidden('notClubMember');
    await requireClubMember(db, table.clubId, accountId);
  }

  const chipFeld = requireModule(table.gameId).meta.chipStackField;
  if (chipFeld) {
    const [rs] = await db
      .select({ config: s.ruleSet.config })
      .from(s.ruleSet)
      .where(and(eq(s.ruleSet.id, table.ruleSetId), eq(s.ruleSet.version, table.ruleSetVersion)));
    if (rs) await verlangen(db, accountId, einsatzVon(rs.config, chipFeld));
  }

  // Niemand wartet an zwei Tischen gleichzeitig.
  await leaveOtherWaitingTables(db, accountId, tableId);

  if (table.visibility === 'public') {
    // Blockierte Spieler werden nur an oeffentlichen Tischen ausgeschlossen.
    const occupants = seats.map((seat) => seat.accountId).filter(Boolean) as string[];
    if (occupants.length > 0) {
      const blocks = await db
        .select()
        .from(s.block)
        .where(
          or(
            and(eq(s.block.accountId, accountId), inArray(s.block.blockedAccountId, occupants)),
            and(eq(s.block.blockedAccountId, accountId), inArray(s.block.accountId, occupants)),
          ),
        );
      if (blocks.length > 0) throw forbidden('blockedAtTable');
    }
  }

  const free = seats.find((seat) => !seat.accountId && !seat.isBot);
  if (!free) throw conflict('tableFull');

  const claimed = await db
    .update(s.tableSeat)
    .set({ accountId, joinedAt: new Date() })
    .where(
      and(
        eq(s.tableSeat.tableId, tableId),
        eq(s.tableSeat.seatIndex, free.seatIndex),
        isNull(s.tableSeat.accountId),
      ),
    )
    .returning();

  if (claimed.length === 0) throw conflict('seatTaken');

  await touch(db, tableId);
  // Jeder Beitritt geht hier durch — Lobby, Code, angenommene Anfrage,
  // Mitspielersuche und Quick-Play (src/zuletzt.ts).
  await zuletztEintragen(db, [accountId], table.gameId);
  return table;
}

/**
 * Niemand wartet an zwei Tischen gleichzeitig: Wer einen neuen Tisch baut oder
 * woanders beitritt, gibt seine Warteplaetze auf. Tische, an denen danach kein
 * Mensch mehr sitzt, verfallen - so sammeln sich keine Geistertische in der
 * Lobby, selbst wenn ein Client das Verlassen nie gemeldet hat.
 */
export async function leaveOtherWaitingTables(
  db: Db,
  accountId: string,
  exceptTableId?: string,
): Promise<void> {
  const rows = await db
    .select({ tableId: s.tableSeat.tableId })
    .from(s.tableSeat)
    .innerJoin(s.gameTable, eq(s.gameTable.id, s.tableSeat.tableId))
    .where(and(eq(s.tableSeat.accountId, accountId), eq(s.gameTable.status, 'waiting')));

  for (const row of rows) {
    if (row.tableId === exceptTableId) continue;
    // Startet der Tisch genau jetzt, gehoert der Spieler dorthin - dann
    // greift die normale Verlassen-Logik mit Bot-Uebernahme, nicht diese.
    await leaveLobby(db, row.tableId, accountId).catch(() => undefined);
  }
}

/** Vor dem Start ist Verlassen straffrei und raeumt nur den Platz. */
export async function leaveLobby(db: Db, tableId: string, accountId: string) {
  const { table } = await tableWithSeats(db, tableId);
  if (table.status !== 'waiting') throw conflict('tableAlreadyStarted');

  await db
    .update(s.tableSeat)
    .set({ accountId: null })
    .where(and(eq(s.tableSeat.tableId, tableId), eq(s.tableSeat.accountId, accountId)));

  const { seats } = await tableWithSeats(db, tableId);
  if (seats.every((seat) => !seat.accountId)) {
    await db
      .update(s.gameTable)
      .set({ status: 'abandoned' })
      .where(eq(s.gameTable.id, tableId));
  }
}

/**
 * Ein laufender Tisch gegen die KI, verlassen von seinem einzigen Menschen.
 *
 * Gibt `true` zurueck, wenn der Tisch daraufhin geschlossen wurde.
 *
 * **Warum das eine Ausnahme braucht.** Wer eine laufende Partie gegen andere
 * verlaesst, gibt seinen Platz an einen Bot ab und kann zurueckkommen — so
 * ueberlebt eine Partie eine U-Bahn-Fahrt, und die Mitspieler stehen nicht
 * vor einem leeren Stuhl. Gegen die KI gibt es niemanden, fuer den das
 * Weiterlaufen einen Sinn haette: Der Tisch bliebe nur als "Weiterspielen"
 * im Menue stehen und boete beim naechsten Griff genau die Partie an, die der
 * Nutzer eben bewusst abgebrochen hat.
 *
 * Massgeblich ist die BESETZUNG und nicht die Sichtbarkeit: Ein Tisch, an dem
 * genau ein Konto sitzt und sonst nur Bots, ist ein KI-Match — gleich, ueber
 * welchen Knopf er entstanden ist. Ueber `visibility: 'on_request'` zu gehen
 * waere schmaler und truegerisch, denn dieselbe Einstellung tragen auch
 * Tische, zu denen jemand einen Freund einlaedt.
 *
 * Der Sitz bleibt besetzt. Er ist die Auskunft darueber, WER hier gespielt
 * hat; gebraucht wird sie von der Statistik, und `activeTableFor` sieht auf
 * den Tischstatus, nicht auf den Sitz — der geschlossene Tisch taucht also
 * ohnehin nicht mehr als "Weiterspielen" auf.
 */
export async function verlasseKiTisch(
  db: Db,
  tableId: string,
  accountId: string,
): Promise<boolean> {
  if (!(await istKiTisch(db, tableId, accountId))) return false;
  await db
    .update(s.gameTable)
    .set({ status: 'abandoned' })
    .where(and(eq(s.gameTable.id, tableId), eq(s.gameTable.status, 'running')));
  return true;
}

/** Laeuft der Tisch, und ist dieses Konto daran der einzige Mensch unter Bots? */
export async function istKiTisch(db: Db, tableId: string, accountId: string): Promise<boolean> {
  const { table, seats } = await tableWithSeats(db, tableId);
  if (table.status !== 'running') return false;

  // Hausspieler (src/hausrunden.ts) haben ein Konto, sind aber Bots.
  const menschen = seats.filter((seat) => seat.accountId !== null && !seat.isBot);
  if (menschen.length !== 1 || menschen[0]?.accountId !== accountId) return false;
  // Ohne einen einzigen Bot ist das kein KI-Match, sondern ein Tisch, dessen
  // Mitspieler noch kommen sollen — den raeumt die Wartelogik.
  const soloWuerfel = table.gameId === 'wuerfelglanz' && seats.length === 1;
  return soloWuerfel || seats.some((seat) => seat.isBot);
}

export async function touch(db: Db, tableId: string): Promise<void> {
  await db
    .update(s.gameTable)
    .set({ lastActivityAt: new Date() })
    .where(eq(s.gameTable.id, tableId));
}

/**
 * Setzt einen freien Platz auf Bot oder gibt ihn wieder frei.
 *
 * Bots werden nicht mehr vorab beim Tischbau gewaehlt, sondern am Tisch auf
 * die freien Plaetze gesetzt. So kann man zu zweit oder zu dritt beitreten und
 * den Rest mit Bots auffuellen, ohne dass der Tisch vorher fuer Menschen
 * gesperrt ist. Nur wer selbst am Tisch sitzt, darf das.
 */
export async function setSeatBot(
  db: Db,
  tableId: string,
  seatIndex: number,
  wantBot: boolean,
  byAccountId: string,
): Promise<void> {
  const { table, seats } = await tableWithSeats(db, tableId);
  if (table.status !== 'waiting') throw conflict('tableAlreadyStarted');
  if (!seats.some((seat) => seat.accountId === byAccountId)) throw forbidden('notSeated');

  const target = seats.find((seat) => seat.seatIndex === seatIndex);
  if (!target) throw notFound('tableUnknown');
  // Ein von einem Menschen besetzter Platz wird nicht angetastet.
  if (target.accountId) throw conflict('seatTaken');

  await db
    .update(s.tableSeat)
    .set({ isBot: wantBot })
    .where(and(eq(s.tableSeat.tableId, tableId), eq(s.tableSeat.seatIndex, seatIndex)));
  await touch(db, tableId);
}

/**
 * Schrumpft einen wartenden Tisch auf die besetzten Plaetze, damit die Partie
 * sofort losgehen kann, ohne die Luecken mit Bots zu fuellen.
 *
 * Sind zwei Menschen da, muss niemand auf sechs auffuellen: Die leeren, nicht
 * mit Bots belegten Plaetze fallen weg, die restlichen ruecken auf 0..n-1 auf
 * (die Spielmodule zaehlen Sitze lueckenlos), und die Rundenzahl wird auf das
 * naechste Vielfache der Rotationsgroesse gehoben — dieselbe Regel wie beim
 * Tischbau. Gestartet wird danach ueber den ueblichen Weg (`isReadyToStart`
 * ist nach dem Schrumpfen wahr, ensureStarted springt an).
 */
export async function schrumpfeAufBesetzte(
  db: Db,
  tableId: string,
  byAccountId: string,
  /**
   * Gewuenschte Rundenzahl, falls der Startende sie erst in der Lobby waehlt
   * (Golf: Loecher per Regler). Fehlt sie, bleibt die Rundenzahl des Tisches.
   */
  rundenWunsch?: number,
): Promise<void> {
  const { table, seats } = await tableWithSeats(db, tableId);
  if (table.status !== 'waiting') throw conflict('tableAlreadyStarted');
  if (!seats.some((seat) => seat.accountId === byAccountId)) throw forbidden('notSeated');

  const module = requireModule(table.gameId);
  const bleiben = seats.filter((seat) => seat.accountId || seat.isBot);
  /**
   * Zwei ist die Untergrenze der Kartenspiele; ein Modul, das laut
   * `seatCounts` auch allein spielbar ist (Golf), darf mit einem einzigen
   * Besetzten losgehen. Solo-fähige Module dürfen seit Würfelglanz auch
   * direkt mit einem Platz angelegt werden; andere Module prüfen ihre Sitzzahl selbst.
   */
  const mindestens = module.meta.seatCounts.includes(1) ? 1 : 2;
  if (bleiben.length < mindestens) throw conflict('tableNotFull');

  const config = await tableRules(db, tableId);
  const probleme = module
    .validateConfig(config, bleiben.length, rundenWunsch ?? table.maxRounds)
    .filter(
      (problem) =>
        problem.severity === 'error' &&
        (problem.path === 'seats' || (rundenWunsch !== undefined && problem.path === 'rounds')),
    );
  if (probleme.length > 0) throw conflict('seatCountUnsupported');

  const rotation = Math.max(1, module.meta.rotationSize(bleiben.length));
  const runden = Math.ceil((rundenWunsch ?? table.maxRounds) / rotation) * rotation;
  // nichts zu schrumpfen und keine neue Rundenzahl — Start uebernimmt ensureStarted
  if (bleiben.length === seats.length && runden === table.maxRounds) return;

  await db.transaction(async (tx) => {
    // Erst die Luecken loeschen, dann aufruecken: So ist jeder Zielindex frei,
    // bevor er vergeben wird, und der eindeutige Index (tableId, seatIndex)
    // schlaegt nicht zu.
    await tx
      .delete(s.tableSeat)
      .where(
        and(
          eq(s.tableSeat.tableId, tableId),
          isNull(s.tableSeat.accountId),
          eq(s.tableSeat.isBot, false),
        ),
      );
    for (let ziel = 0; ziel < bleiben.length; ziel++) {
      const alt = bleiben[ziel]!.seatIndex;
      if (alt === ziel) continue;
      await tx
        .update(s.tableSeat)
        .set({ seatIndex: ziel })
        .where(and(eq(s.tableSeat.tableId, tableId), eq(s.tableSeat.seatIndex, alt)));
    }
    await tx
      .update(s.gameTable)
      .set({ seats: bleiben.length, maxRounds: runden, lastActivityAt: new Date() })
      .where(eq(s.gameTable.id, tableId));
  });
}

/** Gültige Bot-Stufen — Wache gegen Fremdwerte aus der Leitung. */
const BOT_LEVELS: readonly BotLevel[] = ['anfaenger', 'standard', 'experte', 'genie'];

/**
 * Kartenspiele, deren Bots rechnen (game-api/src/suche) und deshalb je Stufe
 * wirklich verschieden stark spielen. Dieselbe Menge steht im Client als
 * `STUFEN_SPIELE` (packages/client/src/bot-stufen.ts) — dort für die Wahl in
 * Lobby und Warteraum, hier für Tische, bei denen niemand gewählt hat.
 */
const RECHNENDE_BOTS: ReadonlySet<GameId> = new Set<GameId>(['doppelkopf', 'skat', 'wizard', 'cambio', 'bauernskat']);

/**
 * Stufe eines Tisches, für den der Aufruf keine nennt: bei den rechnenden
 * Kartenspielen Genie, sonst die Vorgabe des Moduls.
 *
 * Seit dem 04.12.2026 baut die neue Startseite Tische direkt über die Gruppe,
 * ohne Lobby und ohne Warteraum, und damit ohne Stufenwahl. Bis dahin fiel
 * jeder solche Tisch auf `standard` — die schwächste rechnende Stufe —,
 * obwohl Robin am 30.11.2026 festgelegt hatte, dass man gegen Bots zuerst den
 * starken Gegner bekommt. Robin am 04.12.: Bots sollen spielen „als wären es
 * halt auch gute Spieler“. Gilt ebenso für Mehrkampf, Quick-Play und
 * Hausrunden; wer ausdrücklich wählt (Lobby, Lernpfad mit `anfaenger`),
 * behält seine Wahl.
 */
export function vorgabeBotStufe(gameId: GameId): BotLevel {
  return RECHNENDE_BOTS.has(gameId) ? 'genie' : DEFAULT_BOT_LEVEL;
}

/**
 * Bot-Stufe eines Tisches aus seinen Filtern lesen.
 *
 * Die Stufe liegt bewusst im `filters`-jsonb und nicht in einer eigenen Spalte:
 * Sie ist eine Tischeinstellung wie `fillWithBots`, keine feste Verdrahtung im
 * Server — so kostet sie keine Migration. Fehlt sie (alte Tische), gilt die
 * Vorgabe.
 */
/** Uebungstisch aus dem Lernpfad? Siehe `CreateTableInput.uebung`. */
export function istUebungstisch(filters: unknown): boolean {
  return (filters as { uebung?: unknown } | null)?.uebung === true;
}

/**
 * Ob der Tisch bewusst gegen Bots angelegt wurde (`botTisch` beim Anlegen).
 *
 * Seit dem Kisten-Update steht das Feld an jedem neuen Tisch, auch als
 * `false`. Fehlt es, stammt der Tisch von vorher und hat sein Merkmal nie
 * bekommen. Ihn dann als Menschentisch zu werten, schenkte jeder Bot-Partie,
 * die über das Update läuft, Trophäen und die bessere Kisten-Verteilung
 * (codex-Prüfung zu #710). Deshalb vorsichtig: Ein alter Tisch, an dem ein Bot
 * sitzt oder Plätze mit Bots aufgefüllt werden, gilt als Bot-Tisch. Das trifft
 * auch eine aufgefüllte Suche aus diesem Übergang — einmalig und nur bis die
 * Tische von vor dem Update abgespielt sind.
 */
export function istBotTisch(
  filters: unknown,
  tisch?: { readonly plaetze: number; readonly sitze: readonly { readonly accountId: string | null; readonly isBot: boolean }[] },
): boolean {
  const feld = (filters as { botTisch?: unknown } | null)?.botTisch;
  if (typeof feld === 'boolean') return feld;
  if (!tisch) return false;
  const menschen = tisch.sitze.filter((sitz) => sitz.accountId && !sitz.isBot).length;
  const fuellt = (filters as { fillWithBots?: unknown } | null)?.fillWithBots === true;
  return tisch.sitze.some((sitz) => sitz.isBot) || (fuellt && menschen < tisch.plaetze);
}

/** Ob die Bots dieses Tisches Namen tragen (`botNamen` beim Anlegen). */
export function hatBotNamen(filters: unknown): boolean {
  return (filters as { botNamen?: unknown } | null)?.botNamen === true;
}

export function tableBotLevel(filters: unknown): BotLevel {
  const lvl = (filters as { botLevel?: unknown } | null)?.botLevel;
  return BOT_LEVELS.includes(lvl as BotLevel) ? (lvl as BotLevel) : DEFAULT_BOT_LEVEL;
}

/**
 * Setzt die Bot-Stufe des Tisches. Wie beim Bot-Setzen: nur wer selbst am
 * Tisch sitzt, darf sie aendern, und nur solange noch keine Partie laeuft — die
 * Stufe wird beim Start in die Partie uebernommen und aendert sich danach nicht
 * mehr mitten im Spiel.
 */
export async function setTableBotLevel(
  db: Db,
  tableId: string,
  level: BotLevel,
  byAccountId: string,
): Promise<void> {
  if (!BOT_LEVELS.includes(level)) throw badRequest('botLevelUnknown');
  const { table, seats } = await tableWithSeats(db, tableId);
  if (table.status !== 'waiting') throw conflict('tableAlreadyStarted');
  if (!seats.some((seat) => seat.accountId === byAccountId)) throw forbidden('notSeated');

  // Filter zusammenfuehren, nicht ersetzen: `fillWithBots` und alles andere
  // bleiben stehen.
  const filters = { ...(table.filters as Record<string, unknown> | null), botLevel: level };
  await db.update(s.gameTable).set({ filters }).where(eq(s.gameTable.id, tableId));
  await touch(db, tableId);
}

/**
 * Groesste Farbnummer, die ueber die Leitung darf.
 *
 * Grosszuegig wie beim Zeichenvorrat der Reaktionen: Welche Farben es gibt,
 * entscheidet der Bildschirm; ein spaeterer, groesserer Vorrat soll keine
 * Serveraenderung kosten. Eine Zahl kann kein Schimpfwort sein.
 */
export const MAX_SITZFARBE = 63;

/**
 * Farbwuensche eines Tisches — Konto-Kennung auf Farbnummer.
 *
 * Sie liegen wie die Bot-Stufe im `filters`-jsonb: eine Tischeinstellung,
 * keine feste Verdrahtung im Server, und damit ohne Migration.
 *
 * **Am Konto und nicht am Sitzindex.** `schrumpfeAufBesetzte` nummeriert die
 * Sitze beim Sofortstart um; ein Wunsch am Sitzindex haenge danach am
 * falschen Menschen. Bots waehlen nicht.
 */
export function sitzfarbWuensche(filters: unknown): Record<string, number> {
  const roh = (filters as { sitzfarben?: unknown } | null)?.sitzfarben;
  if (roh === null || typeof roh !== 'object') return {};
  const raus: Record<string, number> = {};
  for (const [konto, wert] of Object.entries(roh as Record<string, unknown>)) {
    if (typeof wert === 'number' && Number.isInteger(wert) && wert >= 0 && wert <= MAX_SITZFARBE) {
      raus[konto] = wert;
    }
  }
  return raus;
}

/**
 * Farbwunsch des eigenen Sitzes setzen.
 *
 * Wie beim Bot-Setzen: nur wer selbst am Tisch sitzt, und nur solange noch
 * keine Partie laeuft — waehrend der Partie faerbte sich sonst mitten im
 * Schlag ein Ball um, und die Geraete rechnen ihre Baelle unabhaengig.
 *
 * KEINE Doppelpruefung gegen die anderen Sitze: Sie waere ein Wettlauf (zwei
 * Tipps im selben Moment) und liesse den Verlierer ohne Rueckmeldung stehen.
 * Doppelfrei macht es der Bildschirm aus der vollen Wunschliste — dieselbe
 * reine Funktion auf jedem Geraet.
 */
export async function setSeatColor(
  db: Db,
  tableId: string,
  farbe: number,
  byAccountId: string,
): Promise<void> {
  if (!Number.isInteger(farbe) || farbe < 0 || farbe > MAX_SITZFARBE) {
    throw badRequest('seatColorUnknown');
  }
  const { table, seats } = await tableWithSeats(db, tableId);
  if (table.status !== 'waiting') throw conflict('tableAlreadyStarted');
  if (!seats.some((seat) => seat.accountId === byAccountId)) throw forbidden('notSeated');

  // Nur Wuensche von Leuten behalten, die noch sitzen: Sonst haelt ein
  // Weggegangener seine Farbe fuer immer im Tisch fest.
  const sitzend = new Set(seats.map((seat) => seat.accountId).filter((id): id is string => !!id));
  const alt = sitzfarbWuensche(table.filters);
  const sitzfarben: Record<string, number> = { [byAccountId]: farbe };
  for (const [konto, wert] of Object.entries(alt)) {
    if (konto !== byAccountId && sitzend.has(konto)) sitzfarben[konto] = wert;
  }

  const filters = { ...(table.filters as Record<string, unknown> | null), sitzfarben };
  await db.update(s.gameTable).set({ filters }).where(eq(s.gameTable.id, tableId));
  await touch(db, tableId);
}

/**
 * Groesste Laenge eines Regelsatzes, der ueber die Leitung neu gesetzt wird,
 * als JSON. Ein echter Regelsatz liegt weit darunter (Golf mit fuenfzehn
 * Bahnen: rund 600 Zeichen); die Grenze haelt nur Muell aus der Datenbank.
 */
export const MAX_REGELSATZ_ZEICHEN = 8000;

/**
 * Den Regelsatz eines wartenden Tisches ersetzen (seit dem 22.09.2026, fuer
 * die Bahnauswahl von Golf).
 *
 * Bis dahin stand der Regelsatz ab `createTable` fest. Golf braucht die Wahl
 * aber NACH dem Beitritt der anderen: Wer „Online spielen" tippt, landet in
 * einer offenen Gruppe, und erst dort stellt Sitz 0 Kurs, Filter oder Bahnen
 * ein — fuer alle, die schon sitzen.
 *
 * Nur fuer Module mit `meta.regelnInDerLobby` (siehe game-api: am Regelsatz
 * kann mehr haengen als Spielregeln, beim Poker der Einsatz). Nur wer auf
 * Sitz 0 sitzt — dieselbe Regel, nach der die Lobby den Startknopf zeigt;
 * zwei Leute, die einander die Wahl wegstellen, waeren schlimmer als einer,
 * der sie trifft. Nur solange gewartet wird: Beim Start nimmt die Partie den
 * Regelsatz mit und aendert ihn nie wieder.
 *
 * Regelsatzversionen sind unveraenderlich (`saveRuleSet`): Es entsteht eine
 * neue Version, und der Tisch zeigt auf sie. Gehoert die Familie dem Setzenden,
 * waechst sie um eine Version, sonst beginnt er eine eigene.
 *
 * `training` bleibt, wie es war: Es entscheidet ueber die Rangliste
 * (`countsForRanking`), und das stellt man nicht in einer Lobby um.
 */
export async function setzeTischregeln(
  db: Db,
  tableId: string,
  config: unknown,
  byAccountId: string,
): Promise<void> {
  const { table, seats } = await tableWithSeats(db, tableId);
  const module = requireModule(table.gameId);
  if (module.meta.regelnInDerLobby !== true) throw badRequest('regelnNichtAenderbar');
  if (table.status !== 'waiting') throw conflict('tableAlreadyStarted');
  if (!seats.some((seat) => seat.accountId === byAccountId)) throw forbidden('notSeated');
  const sitzNull = seats.find((seat) => seat.seatIndex === 0);
  if (sitzNull?.accountId !== byAccountId) throw forbidden('nurErsterSitz');

  if (typeof config !== 'object' || config === null || Array.isArray(config)) {
    throw badRequest('ruleSetInvalid');
  }
  if (JSON.stringify(config).length > MAX_REGELSATZ_ZEICHEN) throw badRequest('ruleSetInvalid');

  const alt = await tableRules(db, tableId);
  const neu: Record<string, unknown> = { ...(config as Record<string, unknown>) };
  if ('training' in alt) neu.training = alt.training;
  else delete neu.training;
  // Nur was NEU dazukommt, muss dem Umstellenden gehoeren (tischware.ts).
  await verlangeInhaltspakete(db, byAccountId, table.gameId, neu, alt);

  const [familie] = await db
    .select({ owner: s.ruleSet.ownerAccountId, name: s.ruleSet.name })
    .from(s.ruleSet)
    .where(and(eq(s.ruleSet.id, table.ruleSetId), eq(s.ruleSet.version, table.ruleSetVersion)));

  // Prueft den Regelsatz gegen Sitz- und Rundenzahl des Tisches (validateConfig).
  const ruleSet = await saveRuleSet(db, {
    accountId: byAccountId,
    gameId: table.gameId,
    name: familie?.name ?? 'Tischregeln',
    config: neu,
    seats: table.seats,
    rounds: table.maxRounds,
    ...(familie?.owner === byAccountId ? { ruleSetId: table.ruleSetId } : {}),
    clubId: table.clubId,
  });

  await db
    .update(s.gameTable)
    .set({ ruleSetId: ruleSet.id, ruleSetVersion: ruleSet.version })
    .where(and(eq(s.gameTable.id, tableId), eq(s.gameTable.status, 'waiting')));
  await touch(db, tableId);
}

/** Alle Plaetze besetzt, entweder durch Menschen oder durch gesetzte Bots. */
export function isReadyToStart(
  table: { seats: number; filters: unknown },
  seats: { accountId: string | null; isBot: boolean }[],
): boolean {
  const humans = seats.filter((seat) => seat.accountId).length;
  if (humans === 0) return false;
  // Kein Platz mehr frei: alles ist entweder Mensch oder gesetzter Bot.
  if (seats.every((seat) => seat.accountId || seat.isBot)) return true;
  // Alt-Weg fuer Tische, die noch mit dem Vorab-Haken gebaut wurden.
  const fill = (table.filters as { fillWithBots?: boolean } | null)?.fillWithBots;
  return fill === true;
}

/**
 * Zaehlt ein Tisch fuer die Rangliste? Die reine Regel, ohne Datenbank.
 *
 * Seit dem Kisten-Rework (`kistenRegel`, Umfang `kisten`, Robin 07.12.2026):
 * Bot-Tische zaehlen nicht, Gaeste wieder, Training weiterhin nicht.
 *
 * Davor (`kistenRegel` aus): Ein Gast am Tisch nahm die Wertung fuer ALLE,
 * gegen das Farmen mit Wegwerfkonten. Ein Gastkonto entsteht mit einem Klick,
 * und fuenf Gaeste, die absichtlich verlieren, waeren das billigste Futter fuer
 * ein echtes Konto. Robin nimmt die Sperre bewusst heraus und laesst
 * beobachten. Faellt Ausnutzen auf, kommt sie wieder. Darum bleibt die alte
 * Regel hier stehen und ist nicht geloescht.
 *
 * Dieselbe Regel entscheidet die Kisten-Verteilung und die −10-Warnung
 * (`gewertet` in der Partienachricht). Eine zweite Fassung davon darf es
 * nicht geben, sonst warnt der Bildschirm vor einer Strafe, die nie gebucht
 * wird.
 */
export function zaehltFuerRangliste(
  tisch: { readonly training: boolean; readonly botTisch: boolean; readonly gast: boolean },
  kistenRegel: boolean,
): boolean {
  if (tisch.training) return false;
  return kistenRegel ? !tisch.botTisch : !tisch.gast;
}

/** Ob ein Konto am Tisch ein Gast ist. Nur fuer die alte Regel noetig. */
async function gastAmTisch(db: Db, accountIds: readonly string[]): Promise<boolean> {
  if (accountIds.length === 0) return false;
  const [gast] = await db
    .select({ id: s.account.id })
    .from(s.account)
    .where(and(inArray(s.account.id, [...accountIds]), isNotNull(s.account.gastSeit)))
    .limit(1);
  return gast !== undefined;
}

export interface Wertung {
  readonly training: boolean;
  readonly botTisch: boolean;
  readonly gast: boolean;
  /** Zaehlt fuer die Rangliste (`zaehltFuerRangliste`). */
  readonly gewertet: boolean;
}

/**
 * Was ueber die Wertung eines Tisches feststeht. `kistenRegel` ist die neue
 * Regel (Umfang `kisten`); Vorgabe ist an, wie auf staging. Die Produktion
 * reicht ihren Umfang ueber die Laufzeit herein (`PartyRuntime.kistenAn`).
 */
export async function wertungVon(db: Db, tableId: string, kistenRegel = true): Promise<Wertung> {
  const { table, seats } = await tableWithSeats(db, tableId);

  const [rs] = await db
    .select({ config: s.ruleSet.config })
    .from(s.ruleSet)
    .where(
      and(eq(s.ruleSet.id, table.ruleSetId), eq(s.ruleSet.version, table.ruleSetVersion)),
    );

  // `training` ist eine Regelsatz-Option des Spiels. Der Server liest hier
  // ausnahmsweise ein Feld, weil die Rangliste eine Plattformfrage ist; fehlt
  // das Feld, zaehlt der Tisch.
  const training = (rs?.config as { training?: boolean } | null)?.training === true;
  const accountIds = seats.map((seat) => seat.accountId).filter((id): id is string => id !== null);
  // Die Gastabfrage nur, wo die alte Regel sie braucht.
  const gast = kistenRegel ? false : await gastAmTisch(db, accountIds);
  const botTisch = istBotTisch(table.filters, { plaetze: table.seats, sitze: seats });
  return { training, botTisch, gast, gewertet: zaehltFuerRangliste({ training, botTisch, gast }, kistenRegel) };
}

/** Zaehlt der Tisch fuer die Rangliste? Siehe `zaehltFuerRangliste`. */
export async function countsForRanking(db: Db, tableId: string, kistenRegel = true): Promise<boolean> {
  return (await wertungVon(db, tableId, kistenRegel)).gewertet;
}

/**
 * Tische ohne Aktivitaet verfallen.
 *
 * Wartende deutlich schneller als laufende: Ein Wartetisch, an dem zwei
 * Stunden nichts passiert, ist aufgegeben und verstopft nur die Lobby. Eine
 * laufende Partie bekommt einen ganzen Tag — dort haengt ein Spielstand dran.
 * Pausierte Clantische bleiben stehen: Sie sind bewusst angehalten und
 * sollen ueber Wochen weiterlaufen koennen.
 */
export async function expireStaleTables(
  db: Db,
  waitingHours = 2,
  runningHours = 24,
): Promise<number> {
  const waitingCutoff = new Date(Date.now() - waitingHours * 3600_000);
  const runningCutoff = new Date(Date.now() - runningHours * 3600_000);
  const wartende = await db
    .update(s.gameTable)
    .set({ status: 'abandoned' })
    .where(
      and(
        eq(s.gameTable.status, 'waiting'),
        sql`${s.gameTable.lastActivityAt} < ${waitingCutoff}`,
      ),
    )
    .returning({ id: s.gameTable.id });
  /*
   * Laufende getrennt: Eine verfallene laufende Partie ist eine beendete und
   * zaehlt in der Tagesstatistik als abgebrochen (statistik.ts). Aus EINER
   * Abfrage liesse sich nicht mehr sagen, welcher Tisch vorher lief —
   * `returning` liefert den neuen Status.
   */
  const laufende = await db
    .update(s.gameTable)
    .set({ status: 'abandoned' })
    .where(
      and(
        eq(s.gameTable.status, 'running'),
        isNull(s.gameTable.pausedAt),
        sql`${s.gameTable.lastActivityAt} < ${runningCutoff}`,
      ),
    )
    .returning({
      id: s.gameTable.id,
      gameId: s.gameTable.gameId,
      visibility: s.gameTable.visibility,
      filters: s.gameTable.filters,
    });
  if (laufende.length > 0) await verfallZaehlen(db, laufende);
  return wartende.length + laufende.length;
}

/** Siehe `expireStaleTables`. Darf das Aufraeumen nicht umwerfen. */
async function verfallZaehlen(
  db: Db,
  tische: readonly { id: string; gameId: GameId; visibility: s.TableVisibility; filters: unknown }[],
): Promise<void> {
  try {
    const botSitze = await db
      .selectDistinct({ tableId: s.tableSeat.tableId })
      .from(s.tableSeat)
      .where(
        and(
          inArray(
            s.tableSeat.tableId,
            tische.map((tisch) => tisch.id),
          ),
          eq(s.tableSeat.isBot, true),
        ),
      );
    const mitBots = new Set(botSitze.map((sitz) => sitz.tableId));
    for (const tisch of tische) {
      zaehle('online_runde_beendet', {
        spiel: tisch.gameId,
        modus: tischart({
          visibility: tisch.visibility,
          uebung: istUebungstisch(tisch.filters),
          mitBots: mitBots.has(tisch.id),
        }),
        ergebnis: 'abgebrochen',
      });
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Statistik (verfallene Tische):', err);
  }
}

export interface ActiveTable {
  readonly tableId: string;
  readonly gameId: GameId;
  readonly status: 'waiting' | 'running';
  readonly paused: boolean;
  readonly visibility: s.TableVisibility;
  readonly maxRounds: number;
  readonly seats: number;
  /**
   * Zaehlt der Tisch fuer die Rangliste? Der Verlassen-Dialog warnt nur dann
   * vor −10 Trophaeen. Am Bot-Tisch und im Training wird keine Strafe gebucht.
   */
  readonly gewertet: boolean;
}

/**
 * Die Partie, an der das Konto gerade sitzt — Wartetisch oder laufende
 * (auch pausierte) Partie. Quelle der Wahrheit fuer „Weiterspielen".
 */
export async function activeTableFor(
  db: Db,
  accountId: string,
  kistenRegel = true,
): Promise<ActiveTable | null> {
  const rows = await db
    .select({
      tableId: s.gameTable.id,
      gameId: s.gameTable.gameId,
      status: s.gameTable.status,
      pausedAt: s.gameTable.pausedAt,
      visibility: s.gameTable.visibility,
      maxRounds: s.gameTable.maxRounds,
      seats: s.gameTable.seats,
      lastActivityAt: s.gameTable.lastActivityAt,
    })
    .from(s.tableSeat)
    .innerJoin(s.gameTable, eq(s.gameTable.id, s.tableSeat.tableId))
    .where(
      and(
        eq(s.tableSeat.accountId, accountId),
        // Ausdruecklich verlassen: Der Sitz zaehlt noch fuer Punkte und Statistik, ist aber kein Weiterspielen mehr.
        isNull(s.tableSeat.verlassenAm),
        or(eq(s.gameTable.status, 'waiting'), eq(s.gameTable.status, 'running')),
      ),
    )
    .orderBy(
      sql`case when ${s.gameTable.status} = 'running' then 0 else 1 end`,
      desc(s.gameTable.lastActivityAt),
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    tableId: row.tableId,
    gameId: row.gameId,
    status: row.status as 'waiting' | 'running',
    paused: row.pausedAt !== null,
    visibility: row.visibility,
    maxRounds: row.maxRounds,
    seats: row.seats,
    // Nur der laufende Tisch kennt eine Strafe; den wartenden verlaesst man ohne.
    gewertet: row.status === 'running' ? await countsForRanking(db, row.tableId, kistenRegel) : false,
  };
}

/**
 * Pausiert einen Clantisch. Oeffentliche Tische duerfen das nicht — sie
 * sind fuer eine Sitzung gedacht.
 */
export async function pauseTable(
  db: Db,
  tableId: string,
  accountId: string,
): Promise<void> {
  const { table, seats } = await tableWithSeats(db, tableId);
  if (table.visibility !== 'club_only') throw forbidden('pauseClubOnly');
  if (table.status !== 'running') throw conflict('partyNotRunning');
  if (table.pausedAt) return;
  if (!seats.some((seat) => seat.accountId === accountId)) throw forbidden('notSeated');

  await db
    .update(s.gameTable)
    .set({ pausedAt: new Date(), lastActivityAt: new Date() })
    .where(eq(s.gameTable.id, tableId));
}

/** Setzt einen pausierten Clantisch fort. */
export async function resumeTable(
  db: Db,
  tableId: string,
  accountId: string,
): Promise<void> {
  const { table, seats } = await tableWithSeats(db, tableId);
  if (table.status !== 'running') throw conflict('partyNotRunning');
  if (!table.pausedAt) return;
  if (!seats.some((seat) => seat.accountId === accountId)) throw forbidden('notSeated');

  await db
    .update(s.gameTable)
    .set({ pausedAt: null, lastActivityAt: new Date() })
    .where(eq(s.gameTable.id, tableId));
}
