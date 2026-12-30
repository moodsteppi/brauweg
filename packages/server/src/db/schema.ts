/**
 * Datenmodell der Plattform (Plan 6.2).
 *
 * Zwei Grundsaetze, die sich durch das ganze Schema ziehen:
 *
 *   1. `game_id` gehoert an Tisch, Regelsatz, Partie und Statistik. Es
 *      nachzuruesten waere eine Migration ueber alle Kernfelder. Es ist
 *      bewusst `text` und kein Enum: ein neues Kartenspiel soll ein neues
 *      Paket sein und keine Schemaaenderung. Die Typsicherheit liefert
 *      `GameId` aus @brauweg/game-api.
 *
 *   2. Alles Spielabhaengige liegt in `jsonb`. Der Server kennt den Inhalt von
 *      `party_snapshot.state`, `round_summary.summary` und `rule_set.config`
 *      nicht und darf ihn nicht kennen.
 *
 * Kontoloeschung erfolgt als Anonymisierung (`account.anonymized_at`), nicht
 * als DELETE. Wuerde man Zeilen entfernen, zerfielen die Partiehistorien aller
 * Mitspieler.
 */

import type { GameId } from '@brauweg/game-api';
import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

/** Spielkennung. Siehe Grundsatz 1 oben: bewusst kein Enum. */
const gameId = () => text().$type<GameId>().notNull();

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const tableVisibility = pgEnum('table_visibility', [
  'public',
  'on_request',
  'club_only',
]);

export const tableStatus = pgEnum('table_status', [
  'waiting',
  'running',
  'finished',
  'abandoned',
]);

export const partyStatus = pgEnum('party_status', [
  'running',
  'finished',
  'abandoned',
]);

export const clubJoinMode = pgEnum('club_join_mode', ['open', 'on_request']);

/**
 * Rangstufen im Clan.
 *
 *  ist der Anfuehrer,  der Vizeanfuehrer — beide duerfen
 * dasselbe.  (Aeltester) ist bisher eine Auszeichnung ohne
 * Sonderrechte; die Stufe steht schon da, damit ein Verein sie vergeben kann.
 * Die Kennungen bleiben englisch wie das uebrige Schema, die Anzeige
 * uebersetzt der Client.
 */
export const clubRole = pgEnum('club_role', ['admin', 'vize', 'elder', 'member', 'guest']);

export const friendshipStatus = pgEnum('friendship_status', [
  'pending',
  'accepted',
]);

/**
 * Stand eines Clankriegs.
 *
 * `suche` ist ein Krieg mit nur einer Seite: Der Clan wartet auf einen
 * Gegner. `angefragt` ist eine gezielte Herausforderung, die der andere
 * Clan noch annehmen muss. Erst `laeuft` zaehlt Punkte.
 */
export const clubWarStatus = pgEnum('club_war_status', [
  'suche',
  'angefragt',
  'laeuft',
  'beendet',
  'abgesagt',
]);

export const authTokenPurpose = pgEnum('auth_token_purpose', [
  'email_verify',
  'password_reset',
  /** Loeschcode fuer Konten ohne Passwort (0029, auth/loeschen.ts). */
  'account_delete',
]);

export const purchaseProvider = pgEnum('purchase_provider', [
  'stripe',
  'apple',
]);

/** Warum eine Trophaeenbuchung entstanden ist. */
export const trophyReason = pgEnum('trophy_reason', [
  'party_result',
  'leave_penalty',
  'checkpoint_protection',
  'manual_correction',
]);

// ---------------------------------------------------------------------------
// Konten
// ---------------------------------------------------------------------------

export const account = pgTable(
  'account',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Nach Anonymisierung null. Deshalb nullable trotz Anmeldepflicht. */
    email: text(),
    emailVerifiedAt: timestamp({ withTimezone: true }),
    passwordHash: text(),
    /** Eindeutig und aenderbar, Aenderung ist immer kostenpflichtig. */
    displayName: text().notNull(),
    createdAt: createdAt(),
    premiumUntil: timestamp({ withTimezone: true }),
    coins: integer().notNull().default(0),
    /**
     * Edelsteine — die zweite Waehrung.
     *
     * Getrennt von den Muenzen, weil sie verschieden entstehen: Muenzen fallen
     * aus Truhen und Tagesaufgaben, Edelsteine nur aus Kauf oder Geschenk.
     * Waere es eine Spalte mit einem Kurs dazwischen, waere jede Truhe indirekt
     * eine Geldquelle — und der Kurs die einzige Zahl, die noch zaehlt.
     *
     * Beide Waehrungen sind ganzzahlig und laufen ueber src/waehrung.ts. Kein
     * Gleitkomma: Ein halber Edelstein ist nichts, was jemand erklaeren will.
     */
    gems: integer().notNull().default(0),
    /**
     * BroJetons — Chips fuer Poker.
     *
     * Eine dritte Saeule neben Muenzen und Edelsteinen, absichtlich ohne
     * Rueckweg: BroJetons kauft man im Shop gegen Muenzen, und am Pokertisch
     * werden sie eingesetzt. Aus BroJetons werden nie wieder Muenzen oder
     * Edelsteine, sonst waere jede gewonnene Hand ein Weg in den Shop.
     *
     * Neue Konten bekommen einen Startstapel (Default 1000), damit die erste
     * Runde nicht erst einen Kauf erzwingt. Alle Buchungen laufen ueber
     * src/waehrung.ts, genau wie bei den beiden anderen Guthaben.
     */
    broJetons: integer().notNull().default(1000),
    /**
     * Erfahrungspunkte, spieluebergreifend. Die Stufe wird daraus gerechnet
     * und nicht gespeichert (src/level.ts): Sonst gaebe es zwei Wahrheiten,
     * und eine Aenderung an der Kurve muesste jede Zeile anfassen.
     */
    xp: integer().notNull().default(0),
    /**
     * Testkonto: hat alles, was man haben kann.
     *
     * Am KONTO und nicht an der Umgebung, weil es an beiden Orten gebraucht
     * wird: auf staging fuer alle, die dort ausprobieren, und in der
     * Produktion fuer das Demokonto, das App Store Connect verlangt - die
     * Pruefer muessen jede Funktion sehen koennen, ohne etwas zu kaufen.
     *
     * Gesetzt wird das Merkmal ausschliesslich ueber die Umgebungsvariable
     * STAFF_EMAILS beim Start (siehe src/staff.ts). Es gibt bewusst keinen
     * Weg, es aus der laufenden Anwendung heraus zu setzen: Ein Endpunkt, der
     * Rechte vergibt, ist der lohnendste Angriffspunkt einer jeden App.
     */
    isStaff: boolean().notNull().default(false),
    /**
     * Hausspieler (24.11.2026, src/hausrunden.ts): ein Konto, hinter dem ein
     * Bot sitzt. Nie in Suche, Ranglisten oder Freundeslisten.
     */
    hausspieler: boolean().notNull().default(false),
    /**
     * Team-Konto (05.12.2026, src/teamkonten.ts): zaehlt in keiner
     * Tagesstatistik mit. Gesetzt im brotool ueber die Team-Schnittstelle
     * (`/api/team/teamkonten`). Gibt KEINE Rechte — anders als `isStaff`,
     * das deshalb nur ueber STAFF_EMAILS kommt; ein Testkonto gilt fuer die
     * Statistik trotzdem als Team.
     */
    team: boolean().notNull().default(false),
    /**
     * Gewaehltes Kartenblatt. Reine Darstellung, deshalb bewusst nur eine
     * Kennung: Wie ein Deck aussieht, weiss allein der Client. Der Server
     * kennt die zulaessigen Kennungen (src/decks.ts), damit nichts Fremdes in
     * der Spalte landet, und sonst nichts.
     */
    cardDeck: text().notNull().default('text'),
    /**
     * Gewaehlte Tischszenerie — der Untergrund, auf dem gespielt wird.
     *
     * Persoenlich wie das Kartenblatt und nicht am Tisch: Sonst muesste
     * einer fuer alle entscheiden, und wer die Karten auf dunklem Grund
     * schlecht sieht, muesste damit leben. Wie beim Blatt kennt der Server
     * nur die zulaessigen Kennungen (src/scenes.ts), nicht ihr Aussehen.
     */
    tableScene: text().notNull().default('stube'),
    /**
     * Profilbild als data-URL (kleines, im Browser verkleinertes Quadrat).
     * Bewusst in der Zeile und nicht als Datei-Ablage: fuer die Beta ist das
     * einfach und ohne zusaetzlichen Dienst. Ausgeliefert wird es ueber
     * /api/avatars/:id, ueber die Leitung geht nur diese URL, nie die Bytes.
     */
    avatar: text(),
    /**
     * Bemalung der 3D-Figur — als Striche, nicht als Bild.
     *
     * `{ design, striche }` (siehe `packages/client/src/bemalung.ts`), roh als
     * Text. Bewusst KEIN fertiges PNG: Selbst in 512 x 512 waeren das hundert
     * Kilobyte je Konto, die bei jedem Laden des Profils mitkaemen. Ein
     * Strichzug sind ein paar Zahlen, und daraus entsteht das Bild jedes Mal
     * neu - auch wenn die Figur spaeter ein feineres Netz bekommt.
     *
     * Der Server prueft Form und Obergrenzen (src/bemalung.ts) und kennt
     * sonst nichts davon: Wie eine Farbe aussieht, weiss allein der Client -
     * dieselbe Trennung wie bei Blatt und Szenerie.
     *
     * null heisst: noch nie bemalt, es gilt die Standardoptik.
     */
    figurBemalung: text(),
    /**
     * Geburtstag (nur Kalendertag). Pflicht bei neuen Konten; aeltere Zeilen
     * koennen null sein, bis nachgepflegt. Fuer Countdown und Jaahresbelohnung.
     */
    birthday: date(),
    /** true, sobald das Geburtstags-Pinguin-Outfit mindestens einmal geholt wurde. */
    hasBirthdayOutfit: boolean().notNull().default(false),
    /**
     * Mememory: Zufallsgurt an?
     *
     * Ist er an, bekommt der Spieler in JEDER Partie drei andere Memes aus
     * seiner Sammlung — bis auf die Faecher, die er gesperrt hat (siehe
     * `mememory_sammlung.gesperrt`).
     *
     * Am KONTO und nicht am Geraet, anders als die Lautstaerke: Er gehoert
     * zur Sammlung, und wer seine Bilder rollen laesst, will das auf jedem
     * Geraet.
     */
    mememoryZufall: boolean().notNull().default(false),
    /**
     * Gewaehlte Sprache der Oberflaeche (`de`, `en`) — oder null fuer
     * „Automatisch": Dann folgt der Client der Sprache des Geraets.
     *
     * Am Konto wie `mememoryZufall` und nicht nur am Geraet wie die
     * Lautstaerke: Wer Englisch waehlt, will es auch am zweiten Geraet, ohne
     * dort erst den Schalter zu suchen — in einer Sprache, die er nicht liest.
     * Text und keine Aufzaehlung in der Datenbank: Eine neue Sprache ist eine
     * Zeile in `SPRACHEN` (src/sprache.ts), keine Migration.
     */
    sprache: text(),
    /** Kalenderjahr, in dem die Geburtstagsbelohnung zuletzt eingesammelt wurde. */
    birthdayRewardYear: integer(),
    /*
     * `google_sub` steht noch in der Datenbank, aber nicht mehr hier: Seit
     * 0028 haengen Google und Apple an `account_identity`. Die Spalte ist
     * leer und bleibt nur, damit ein zurueckgerollter Deploy nicht an einer
     * fehlenden Spalte scheitert.
     */
    anonymizedAt: timestamp({ withTimezone: true }),
    /**
     * Gastkonto: mitspielen ohne Anmeldung. NULL heisst "kein Gast".
     *
     * Ein Gast hat ein ganz normales Konto, nur ohne `email` und ohne
     * `passwordHash` — deshalb kommt er auch nie wieder hinein, wenn er die
     * Sitzung verliert. Wer sein Konto spaeter sichert (Mail und Passwort
     * nachtraegt), behaelt dieselbe Zeile samt allem, was er gespielt hat;
     * `gastSeit` faellt dabei auf NULL zurueck.
     *
     * Ein Zeitstempel und kein Boolean, weil "seit wann" hier nichts extra
     * kostet und ein Aufraeumen alter Gastkonten sonst gar nicht moeglich
     * waere. Gelesen wird er ueberall als `is not null`.
     *
     * WICHTIG fuer alles, was zaehlt: Ein Tisch, an dem ein Gast sitzt,
     * zaehlt NICHT fuer die Rangliste (`countsForRanking` in
     * tables/service.ts). Gastkonten sind mit einem Klick beliebig oft zu
     * haben — waeren sie wertungsfaehig, waere jede Bestenliste eine Frage
     * der Geduld.
     */
    gastSeit: timestamp({ withTimezone: true }),
    /**
     * Werbelink, ueber den das Konto entstanden ist (`?q=`, src/herkunft.ts).
     * Nur gesetzt, wenn ein Konto mit Kennung angelegt wurde — als Gast oder
     * seit dem 18.12.2026 auch gleich mit Apple, Google oder Mail — und nie
     * ueberschrieben; danach zaehlen seine Runden in `herkunft_zaehler`.
     * Bleibt beim Sichern stehen — wer aus dem Gast ein Konto macht, ist
     * erst recht ein Geworbener.
     */
    herkunft: text(),
    /**
     * Letzter Kalendertag (Berlin) mit einer angemeldeten Anfrage — nur das
     * Datum, keine Historie. Einziger Zweck: das Konto je Tag EINMAL in
     * `aktive_konten` zu zaehlen (src/statistik.ts).
     */
    zuletztAktiv: date(),
  },
  (t) => [
    uniqueIndex('account_email_key').on(t.email),
    uniqueIndex('account_display_name_key').on(t.displayName),
  ],
);

/**
 * Anmeldung ueber einen fremden Anbieter (Google, Apple): wer dort wer ist.
 *
 * Gebunden wird ueber `subject` (das `sub` des ID-Tokens) und NIE ueber die
 * Mail: Die kann beim Anbieter wechseln, und bei Apple ist sie oft eine
 * Weiterleitungsadresse, die nichts ueber die Person sagt. `email` ist nur die
 * zuletzt gemeldete Adresse, fuer die Anzeige in den Einstellungen.
 *
 * Ein Konto hat je Anbieter hoechstens eine Bindung, aber beliebig viele
 * Anbieter. Ob die letzte Anmeldeart getrennt werden darf, entscheidet
 * `auth/anbieter.ts`, nicht die Datenbank.
 *
 * Kontoloeschung anonymisiert und loescht dabei diese Zeilen
 * (`anonymizeAccount`) — sonst fuehrte dieselbe Apple-ID wieder ins
 * geloeschte Konto.
 */
export const accountIdentity = pgTable(
  'account_identity',
  {
    provider: text().$type<'google' | 'apple'>().notNull(),
    subject: text().notNull(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    email: text(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: 'account_identity_pkey', columns: [t.provider, t.subject] }),
    uniqueIndex('account_identity_konto_anbieter_key').on(t.accountId, t.provider),
    check('account_identity_provider_check', sql`${t.provider} in ('google', 'apple')`),
  ],
);

/**
 * Ergaenzung zu Plan 6.2: Der Bestaetigungslink vor der ersten Anmeldung und
 * das Passwort-Zuruecksetzen (6.7) brauchen kurzlebige Token. Gespeichert wird
 * nur der Hash, damit ein Datenbankleck keine gueltigen Links liefert.
 */
export const authToken = pgTable(
  'auth_token',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    purpose: authTokenPurpose().notNull(),
    tokenHash: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    usedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('auth_token_hash_key').on(t.tokenHash),
    index('auth_token_account_idx').on(t.accountId),
  ],
);

/**
 * Anmeldesitzungen. Ergaenzung zu Plan 6.2.
 *
 * Bewusst serverseitig statt als JWT: Eine Sitzung muss sofort widerrufbar
 * sein. Kontoloeschung waehrend laufender Partie und Sperren aus der Moderation
 * verlangen genau das, ein ausgestelltes Token kann man nicht zurueckholen.
 *
 * Im Cookie steht ein Zufallswert, hier liegt nur dessen Hash.
 */
export const session = pgTable(
  'session',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    tokenHash: text().notNull(),
    createdAt: createdAt(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('session_token_key').on(t.tokenHash),
    index('session_account_idx').on(t.accountId),
  ],
);

/** Rangliste je Spiel. Die Gesamtliste ist die Summe ueber alle Zeilen. */
export const accountGameStat = pgTable(
  'account_game_stat',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    gameId: gameId(),
    /** Startwert 0, Untergrenze 0. */
    trophies: integer().notNull().default(0),
    /** Hoechster erreichter Checkpoint, schuetzt gegen Absturz. */
    highestCheckpoint: integer().notNull().default(0),
    parties: integer().notNull().default(0),
    wins: integer().notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.gameId] }),
    index('account_game_stat_ranking_idx').on(t.gameId, t.trophies),
  ],
);

/**
 * Aussehen je Spiel: Kartenblatt und Tischszenerie.
 *
 * Je Spiel und nicht je Konto, weil ein Blatt nur zu seinem Spiel passt —
 * ein Doppelkopfblatt hat keine Acht, ein Rommeblatt zwei Joker. Wer beides
 * spielt, will nicht bei jedem Wechsel neu waehlen.
 *
 * Fehlt eine Zeile, gelten die Vorgaben aus decks.ts und scenes.ts. Es wird
 * also nichts angelegt, solange niemand etwas umstellt.
 *
 * Die alten Spalten account.card_deck und account.table_scene sind beim
 * Anlegen dieser Tabelle nach 'doppelkopf' uebernommen worden und werden
 * nicht mehr gelesen. Sie stehen bewusst noch da: Faellt ein Deploy zurueck,
 * laeuft die vorige Fassung damit weiter. Sie duerfen weg, sobald dieser
 * Stand eine Weile stabil laeuft.
 */
export const accountGameTheme = pgTable(
  'account_game_theme',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    gameId: gameId(),
    cardDeck: text().notNull().default('text'),
    tableScene: text().notNull().default('stube'),
    /**
     * Rueckseite der Karten — bewusst getrennt vom Blatt.
     *
     * Die Rueckseite ist das, was alle am Tisch sehen; die Vorderseiten
     * sieht nur die eigene Hand. Wer eine schoene Rueckseite kauft, will sie
     * herzeigen, ohne dafuer sein gewohntes Blatt aufzugeben.
     *
     * `standard` heisst: die Rueckseite des gewaehlten Blattes.
     */
    cardBack: text().notNull().default('standard'),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.gameId] })],
);

// ---------------------------------------------------------------------------
// Truhen, Tagesaufgaben, Kosmetik
// ---------------------------------------------------------------------------

/**
 * Gradstufen einer Truhe.
 *
 * Als Enum und nicht als Text, anders als `game_id`: Ein neuer Grad ist keine
 * neue Datei, sondern eine Aenderung an der Oekonomie — die soll auffallen und
 * durch eine Migration gehen.
 */
export const chestGrade = pgEnum('chest_grade', [
  'holz',
  'bronze',
  'silber',
  'gold',
  'diamant',
]);

/**
 * Geoeffnete Truhen.
 *
 * Die Zeile ist Beweis und Ergebnis in einem: Sie verhindert das zweite
 * Oeffnen (Primaerschluessel) und haelt fest, was dabei herauskam. Der Inhalt
 * MUSS gespeichert werden — sonst wuerde jede Anzeige neu wuerfeln, und
 * derselbe Fund saehe bei jedem Laden anders aus.
 *
 * `chest_id` traegt bei Tagestruhen den Kalendertag (`tag-2026-08-04`), bei
 * Stufentruhen die Stufe (`stufe-5`). Damit ist die Sperre gegen das zweite
 * Oeffnen derselbe Mechanismus fuer beide Arten, und die Truhen von gestern
 * bleiben als Verlauf stehen.
 */
export const chestClaim = pgTable(
  'chest_claim',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    chestId: text().notNull(),
    grade: chestGrade().notNull(),
    /** Was tatsaechlich gutgeschrieben wurde, nicht die Spanne. */
    coins: integer().notNull(),
    claimedAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.chestId] }),
    index('chest_claim_account_idx').on(t.accountId, t.claimedAt),
  ],
);

/**
 * Abgeholte Belohnungen des Trophaeenwegs (0031, `src/trophaeenweg.ts`).
 *
 * Eine Zeile je Konto und Schwelle, und der Primaerschluessel IST die Sperre
 * gegen das zweite Abholen — wie bei `chest_claim`. Eine eigene Tabelle und
 * nicht `chest_claim`, weil dort zwei Dinge nicht hineinpassen: Ein
 * Checkpoint gibt feste Muenzen und hat keinen Truhengrad (`grade` ist dort
 * Pflicht), und eine Station gibt Truhe UND Gegenstand in einem Zug — beides
 * gehoert an dieselbe Zeile, sonst koennte ein halb abgeholter Stand
 * entstehen, den keine der beiden Tabellen erklaert.
 *
 * `coins` ist, was gutgeschrieben wurde (bei einer Truhe der Wurf, der nur
 * einmal faellt — Begruendung in `truhen.ts`). `item_id` ist der Gegenstand,
 * der mitkam, auch wenn er schon im Besitz war: Die Zeile sagt, was die Stufe
 * gab, nicht, was neu war.
 */
export const wegAbholung = pgTable(
  'weg_abholung',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    schwelle: integer().notNull(),
    /** Truhengrad; null bei Checkpoints mit festen Muenzen. */
    grade: chestGrade(),
    coins: integer().notNull(),
    itemId: text(),
    abgeholtAm: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.schwelle] })],
);

/**
 * Kisten (src/kisten.ts, src/kisten-dienst.ts).
 *
 * Jede Kiste ist eine Zeile, von der Sieges-Kiste im Regal bis zur gekauften,
 * die sofort aufgeht. Die geöffneten bleiben als Verlauf stehen, mit ihrem
 * Inhalt: Gewürfelt wird genau einmal beim Öffnen, danach liest jede Anzeige
 * nur noch `inhalt`.
 *
 * `platz` (0 bis 3) tragen nur Sieges-Kisten, solange sie zu sind. Der
 * Teilindex unten verbietet zwei geschlossene Kisten auf demselben Platz. Das
 * ist die Sperre gegen eine fünfte Kiste, wenn zwei Siege zugleich enden.
 *
 * Die Sperre gegen ein zweites Öffnen von Tages- und Stufenkisten bleibt
 * `chest_claim`, beim Trophäenweg `weg_abholung`. Wer dort schon eine alte
 * Truhe geholt hat, bekommt dieselbe Stufe nicht noch einmal als Kiste.
 */
export const kiste = pgTable(
  'kiste',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    /** holz | silber | gold | tag | diamant (`KISTEN_ARTEN`). */
    art: text().notNull(),
    /** sieg | sieg-bots | tag | stufe | weg | kauf. */
    quelle: text().notNull(),
    platz: smallint(),
    aufschliessenAb: timestamp({ withTimezone: true }),
    fertigAb: timestamp({ withTimezone: true }),
    inhalt: jsonb(),
    /**
     * Was die Kiste ausgelöst hat, eindeutig je Konto: `sieg:<partie>:<sitz>`,
     * `kauf:<anfrage>`. Leer bei Kisten, die schon anders gesperrt sind
     * (Tag, Stufe, Weg über `chest_claim` und `weg_abholung`).
     */
    herkunft: text(),
    geoeffnetAm: timestamp({ withTimezone: true }),
    erstelltAm: createdAt(),
  },
  (t) => [
    index('kiste_konto_idx').on(t.accountId, t.geoeffnetAm),
    uniqueIndex('kiste_herkunft_key').on(t.accountId, t.herkunft).where(sql`${t.herkunft} is not null`),
    uniqueIndex('kiste_regal_platz_key')
      .on(t.accountId, t.platz)
      .where(sql`${t.geoeffnetAm} is null and ${t.platz} is not null`),
  ],
);

/**
 * Was ein Konto aus Kisten gesammelt hat und noch nicht verbraucht ist:
 * Skin- und Emote-Teile (`art` teil, `kennung` die Stück-Kennung), Joker
 * (`joker`, Stufe) und Boost-Karten (`boost`, Boost-Art).
 *
 * Eine Tabelle für alle drei, weil sie dasselbe sind: ein Zähler je Konto und
 * Kennung, der hoch- und heruntergeht. Ist ein Skin voll, wandert er nach
 * `account_cosmetic`, und seine Zeile hier wird gelöscht.
 */
export const kontoVorrat = pgTable(
  'konto_vorrat',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    art: text().notNull(),
    kennung: text().notNull(),
    anzahl: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.art, t.kennung] })],
);

/**
 * Welcher Boost eines Kontos gerade wirkt (src/boosts.ts). Je Konto und Art
 * eine Zeile; `bis` null = wartet auf seinen Verbrauch (Startschild, Zweites
 * Leben). Abgelaufen heisst `bis` <= jetzt — gelesen wird immer mit dieser
 * Bedingung, die Zeile selbst wird nicht aufgeraeumt.
 */
export const boostAktiv = pgTable(
  'boost_aktiv',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    art: text().notNull(),
    eingesetztAm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    bis: timestamp({ withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.art] })],
);

/**
 * Fortschritt der Tagesaufgaben.
 *
 * Je Konto, Aufgabe und Kalendertag. Der Tag steht als Spalte und nicht als
 * "wird nachts geloescht": Ein naechtlicher Aufraeumlauf, der ausfaellt,
 * verschenkt Belohnungen doppelt — eine Zeile mit Datum kann das nicht.
 *
 * Gezaehlt wird in Europe/Berlin (src/birthday.ts), damit der Tag nicht je
 * nach Server-UTC um Mitternacht falsch kippt.
 */
export const questProgress = pgTable(
  'quest_progress',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    questId: text().notNull(),
    /** Kalendertag in Europe/Berlin. */
    day: date().notNull(),
    progress: integer().notNull().default(0),
    /** Gesetzt, sobald die Belohnung abgeholt ist. Verhindert das zweite Mal. */
    claimedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.questId, t.day] }),
    index('quest_progress_tag_idx').on(t.accountId, t.day),
  ],
);

/**
 * Pro-Subway: Hub-Muenzen, die heute schon aus dem Runner kamen.
 *
 * Kalendertag in Europe/Berlin (wie bei quest_progress). Ohne diese Kappe
 * koennte ein Client den Cashout beliebig oft aufrufen.
 */
export const runnerDay = pgTable(
  'runner_day',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    /** Kalendertag in Europe/Berlin. */
    day: date().notNull(),
    coins: integer().notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.day] }),
    index('runner_day_tag_idx').on(t.accountId, t.day),
  ],
);

/**
 * Pro-Subway: der beste Lauf des Tages je Konto — die Tagesrangliste.
 *
 * Eine Zeile je Konto und Tag, ueberschrieben nur von einem besseren Lauf.
 * Meter und Muenzen gehoeren zum BESTEN Lauf und sind keine getrennten
 * Maxima — sonst stuende da ein Lauf, den es nie gab.
 *
 * Taeglich statt ewig, aus demselben Grund wie das Muenz-Tageslimit: Eine
 * ewige Liste gehoert dem, der einmal einen guten Tag hatte; eine
 * Tagesliste gehoert dem, der heute laeuft.
 */
export const runnerBest = pgTable(
  'runner_best',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    /** Kalendertag in Europe/Berlin. */
    day: date().notNull(),
    punkte: integer().notNull().default(0),
    meter: integer().notNull().default(0),
    muenzen: integer().notNull().default(0),
    /** Boost-Zeichen des besten Laufs (src/boosts.ts), NULL = ohne Boost. */
    boost: text(),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.day] }),
    /** Fuer die Tagesliste: ein Tag, sortiert nach Punkten. */
    index('runner_best_tag_idx').on(t.day, t.punkte),
  ],
);

/**
 * Besitz an Kosmetik (Pinguin-Ausstattung).
 *
 * Nur die Kennung, kein Preis und kein Aussehen: Was ein Stueck kostet, steht
 * im Katalog (src/kosmetik.ts) und darf sich aendern, ohne dass alte Zeilen
 * unstimmig werden. Wie es aussieht, weiss allein der Client — dieselbe
 * Trennung wie bei Kartenblatt und Szenerie.
 *
 * Es gibt bewusst keine Zeile fuer "gehoert allen": Freie Stuecke (Preis 0)
 * kann jeder anlegen, ohne dass fuer jedes Konto Zeilen entstehen. Der Besitz
 * wird deshalb immer ueber den Katalog gefragt, nie allein ueber diese Tabelle.
 */
export const accountCosmetic = pgTable(
  'account_cosmetic',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    itemId: text().notNull(),
    acquiredAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.itemId] })],
);

/**
 * Was der Pinguin gerade traegt: je Platz ein Stueck.
 *
 * Eine Zeile je belegtem Platz statt fuenf Spalten. Ein sechster Platz ist
 * damit ein Eintrag im Katalog und keine Migration — und ein leerer Platz ist
 * schlicht keine Zeile, nicht ein `null`, das man ueberall mitpruefen muesste.
 */
export const accountAvatar = pgTable(
  'account_avatar',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    /** Kennung aus SLOTS in src/kosmetik.ts. */
    slot: text().notNull(),
    itemId: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.slot] })],
);

/** Dauerhaft und aggregiert, damit Premium-Statistiken lange zurueckreichen. */
export const statCounter = pgTable(
  'stat_counter',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    gameId: gameId(),
    key: text().notNull(),
    value: bigint({ mode: 'number' }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.gameId, t.key] })],
);

export const inviteCode = pgTable('invite_code', {
  code: text().primaryKey(),
  maxUses: integer().notNull(),
  uses: integer().notNull().default(0),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
});

/** Abstimmung, welches Vorschau-Spiel als naechstes kommt (Plan 4). */
export const gameVote = pgTable(
  'game_vote',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    // Auch angekündigte Solo-Modi haben Stimmen, aber kein Tisch-Spielmodul.
    gameId: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.gameId] })],
);

// ---------------------------------------------------------------------------
// Clans (Tabellen heissen club_* — historische Kennung)
// ---------------------------------------------------------------------------

export const club = pgTable(
  'club',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    adminAccountId: uuid()
      .notNull()
      .references(() => account.id),
    /**
     * Zeigt auf eine Regelsatz-Familie, nicht auf eine feste Version: ein
     * Verein soll seine Vorgabe aendern koennen, ohne dass laufende Tische
     * ihre Regeln wechseln. Deshalb bewusst ohne Fremdschluessel, denn
     * rule_set ist ueber (id, version) verschluesselt.
     */
    defaultRuleSetId: uuid(),
    joinMode: clubJoinMode().notNull().default('on_request'),
    minTrophies: integer().notNull().default(0),
    maxMembers: integer().notNull().default(50),
    /**
     * Wappen als Kennung aus einem festen Satz ("wappen-3"), nicht als
     * hochgeladenes Bild. Ein Upload braucht Moderation — ein Vereinswappen
     * ist genau die Stelle, an der jemand ein Hakenkreuz hochlaedt.
     */
    crest: text().notNull().default('wappen-1'),
    /** Ein Satz zur Vorstellung in der Clanliste. Keine Formatierung. */
    motto: text(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('club_name_key').on(t.name)],
);

/**
 * Beitrittsanfragen fuer `join_mode = 'on_request'`.
 *
 * Bewusst eine eigene Tabelle statt einer Rolle "bewerber" in club_member:
 * Ein Bewerber ist kein Mitglied, und jede Abfrage, die Mitglieder zaehlt
 * oder Clantische freigibt, muesste ihn sonst eigens ausschliessen. Wird die
 * Anfrage angenommen, verschwindet die Zeile und eine club_member-Zeile
 * entsteht.
 */
export const clubJoinRequest = pgTable(
  'club_join_request',
  {
    clubId: uuid()
      .notNull()
      .references(() => club.id, { onDelete: 'cascade' }),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.clubId, t.accountId] })],
);

export const clubMember = pgTable(
  'club_member',
  {
    clubId: uuid()
      .notNull()
      .references(() => club.id, { onDelete: 'cascade' }),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    role: clubRole().notNull().default('member'),
    joinedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.clubId, t.accountId] })],
);

/**
 * Clanchat.
 *
 * `accountId` ist bei Systemmeldungen leer (Beitritt, Kriegsergebnis) — die
 * schreibt der Server selbst, und niemand soll sie einem Mitglied zuordnen
 * koennen. `kind` unterscheidet die beiden Sorten, damit der Client sie
 * verschieden darstellt, ohne den Text auszuwerten.
 *
 * Geloeschte Nachrichten werden nicht entfernt, sondern mit `deletedAt`
 * versehen: So bleibt die Reihenfolge stabil, und die Leitung kann eine
 * Loeschung nicht als Zensur bestreiten.
 */
export const clubMessageKind = pgEnum('club_message_kind', ['text', 'system']);

export const clubMessage = pgTable(
  'club_message',
  {
    id: uuid().primaryKey().defaultRandom(),
    clubId: uuid()
      .notNull()
      .references(() => club.id, { onDelete: 'cascade' }),
    /** Leer bei Systemmeldungen. */
    accountId: uuid().references(() => account.id, { onDelete: 'set null' }),
    kind: clubMessageKind().notNull().default('text'),
    body: text().notNull(),
    createdAt: createdAt(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index('club_message_club_idx').on(t.clubId, t.createdAt)],
);

/**
 * Clankrieg: zwei Clans, achtundvierzig Stunden, Punkte aus echten Partien.
 *
 * `clubB` ist leer, solange der Krieg in der Suche haengt. Beide Seiten
 * stehen bewusst in EINER Zeile und nicht als zwei Teilnehmerzeilen: Ein
 * Krieg hat genau zwei Seiten, und ein Stand ohne Gegenstand waere keiner.
 */
export const clubWar = pgTable(
  'club_war',
  {
    id: uuid().primaryKey().defaultRandom(),
    clubAId: uuid()
      .notNull()
      .references(() => club.id, { onDelete: 'cascade' }),
    /** Leer, solange gesucht wird. */
    clubBId: uuid().references(() => club.id, { onDelete: 'cascade' }),
    status: clubWarStatus().notNull().default('suche'),
    scoreA: integer().notNull().default(0),
    scoreB: integer().notNull().default(0),
    /** Gesetzt, sobald ein Gegner feststeht. */
    startedAt: timestamp({ withTimezone: true }),
    endsAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('club_war_a_idx').on(t.clubAId, t.status),
    index('club_war_b_idx').on(t.clubBId, t.status),
  ],
);

/**
 * Beitrag eines Mitglieds zu einem Krieg.
 *
 * Traegt den Deckel: `games` zaehlt die gewerteten Partien, und ab dem
 * Hoechstwert bringt eine weitere Partie nichts mehr. Ohne diese Zeile
 * muesste dafuer jede Partie des Kriegs nachgezaehlt werden.
 */
export const clubWarScore = pgTable(
  'club_war_score',
  {
    warId: uuid()
      .notNull()
      .references(() => clubWar.id, { onDelete: 'cascade' }),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    /** Fuer welche Seite gezaehlt wurde. Ein Clanwechsel mitten im Krieg
        soll die schon erspielten Punkte nicht umhaengen. */
    clubId: uuid()
      .notNull()
      .references(() => club.id, { onDelete: 'cascade' }),
    points: integer().notNull().default(0),
    games: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.warId, t.accountId] })],
);

// ---------------------------------------------------------------------------
// Regelsaetze
// ---------------------------------------------------------------------------

/**
 * Versioniert ueber (id, version). Aeltere Versionen bleiben unveraendert
 * bestehen, damit eine spaetere Aenderung abgeschlossene Partien nicht
 * umdeutet. `config` ist spielabhaengig und wird vom Server nie ausgewertet,
 * sondern nur an GameModule.validateConfig durchgereicht.
 */
export const ruleSet = pgTable(
  'rule_set',
  {
    id: uuid().notNull().defaultRandom(),
    version: integer().notNull().default(1),
    gameId: gameId(),
    ownerAccountId: uuid().references(() => account.id, {
      onDelete: 'set null',
    }),
    clubId: uuid().references(() => club.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    config: jsonb().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.id, t.version] }),
    index('rule_set_owner_idx').on(t.ownerAccountId, t.gameId),
    index('rule_set_club_idx').on(t.clubId, t.gameId),
  ],
);

// ---------------------------------------------------------------------------
// Tische und Partien
// ---------------------------------------------------------------------------

export const gameTable = pgTable(
  'table_',
  {
    id: uuid().primaryKey().defaultRandom(),
    gameId: gameId(),
    ruleSetId: uuid().notNull(),
    /** Feste Version, damit spaetere Regelaenderungen den Tisch nicht treffen. */
    ruleSetVersion: integer().notNull(),
    visibility: tableVisibility().notNull().default('public'),
    clubId: uuid().references(() => club.id, { onDelete: 'cascade' }),
    status: tableStatus().notNull().default('waiting'),
    seats: integer().notNull(),
    /** Oeffentlich und privat hoechstens 20, Clantisch hoechstens 100. */
    maxRounds: integer().notNull(),
    createdAt: createdAt(),
    /** Ein Tisch ohne Aktivitaet verfaellt nach 24 Stunden. */
    lastActivityAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /**
     * Clantische duerfen pausieren: Solange gesetzt, laufen keine Zugtimer
     * und der Tisch verfaellt nicht nach 24 Stunden. Oeffentliche Tische
     * setzen das Feld nie.
     */
    pausedAt: timestamp({ withTimezone: true }),
    /**
     * Lobby-Filter. Welche Filter es gibt, liefert das Spielmodul, nicht eine
     * feste Verdrahtung im Server. Deshalb jsonb.
     */
    filters: jsonb().notNull().default(sql`'{}'::jsonb`),
    /**
     * Kurzer Beitrittscode, den man weitersagen kann ("KX7M9Q").
     *
     * Eine eigene Spalte und nicht die Tisch-Kennung: Eine UUID diktiert
     * niemand ins Telefon. Und nicht in `filters`, obwohl das eine Migration
     * gespart haette — der Code muss EINDEUTIG sein, und das kann nur ein
     * Index. Nullbar, weil Tische von vor diesem Deploy keinen haben; in
     * Postgres stoeren mehrere NULL einen Unique-Index nicht.
     */
    joinCode: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.ruleSetId, t.ruleSetVersion],
      foreignColumns: [ruleSet.id, ruleSet.version],
      name: 'table_rule_set_fk',
    }),
    index('table_lobby_idx').on(t.gameId, t.status, t.visibility),
    index('table_activity_idx').on(t.lastActivityAt),
    uniqueIndex('table_join_code_idx').on(t.joinCode),
  ],
);

export const tableSeat = pgTable(
  'table_seat',
  {
    tableId: uuid()
      .notNull()
      .references(() => gameTable.id, { onDelete: 'cascade' }),
    seatIndex: integer().notNull(),
    /** Null bei freiem Platz. Bei Bot-Uebernahme bleibt das Konto stehen. */
    accountId: uuid().references(() => account.id, { onDelete: 'set null' }),
    /** Bot-Uebernahme ist fuer alle sichtbar. */
    isBot: boolean().notNull().default(false),
    joinedAt: createdAt(),
    /**
     * Wann das Konto eine LAUFENDE Partie ausdruecklich verlassen hat (Startseite,
     * X und „Tisch verlassen“, seit dem 05.12.2026, Migration 0051). Der Sitz
     * bleibt besetzt — die Punkte gehen ans Konto, die Statistik braucht ihn —,
     * aber `activeTableFor` bietet den Tisch nicht mehr als „Weiterspielen“ an.
     * Vorher blieb er nach dem Verlassen einfach stehen (Test Robin und Tom).
     */
    verlassenAm: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.tableId, t.seatIndex] }),
    index('table_seat_account_idx').on(t.accountId),
  ],
);

export const party = pgTable(
  'party',
  {
    id: uuid().primaryKey().defaultRandom(),
    tableId: uuid()
      .notNull()
      .references(() => gameTable.id, { onDelete: 'cascade' }),
    gameId: gameId(),
    /** Bestimmt jedes Geben. Gleicher Seed ergibt dieselbe Partie. */
    seed: bigint({ mode: 'number' }).notNull(),
    rounds: integer().notNull(),
    status: partyStatus().notNull().default('running'),
    startedAt: createdAt(),
    endedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index('party_table_idx').on(t.tableId)],
);

/**
 * Der Server haelt die laufende Partie massgeblich im Arbeitsspeicher und
 * schreibt nach jeder Aktion hierher. Railway startet den Container bei jedem
 * Deploy neu; reiner Arbeitsspeicher wuerde alle laufenden Tische verwerfen.
 *
 * Eine Zeile je Partie, `revision` zaehlt hoch. Der Client verwirft anhand
 * dieser Nummer veraltete Nachrichten.
 *
 * Aufbewahrung: nur die letzten 20 Partien je Account.
 */
export const partySnapshot = pgTable('party_snapshot', {
  partyId: uuid()
    .primaryKey()
    .references(() => party.id, { onDelete: 'cascade' }),
  revision: integer().notNull().default(0),
  /** Ergebnis von GameModule.serialize. Inhalt ist fuer den Server opak. */
  state: jsonb().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * Einsatz-Schloss fuer Spiele mit BroJetons (heute Poker).
 *
 * Beim Partiestart wird der Buy-in abgezogen und hier festgehalten. Am Ende
 * kommt der Reststapel zurueck, und `settled_at` schliesst die Zeile — ein
 * zweites Auszahlen trifft dann keine Zeile mehr. Der Tisch, nicht die
 * Partie, ist der Schluessel: So bleibt die Zeile auch dann findbar, wenn
 * der Start zwischen Abbuchung und Partie-Insert abbricht.
 */
export const chipLock = pgTable(
  'chip_lock',
  {
    tableId: uuid()
      .notNull()
      .references(() => gameTable.id, { onDelete: 'cascade' }),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    seat: smallint().notNull(),
    buyIn: integer().notNull(),
    /** Reststapel, der zurueckging. Null, solange die Partie laeuft. */
    returned: integer(),
    settledAt: timestamp({ withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.tableId, t.accountId] })],
);

/**
 * Speichert bewusst nur jsonb: Die Struktur einer Runde ist spielabhaengig,
 * der Server darf sie nicht kennen.
 */
export const roundSummary = pgTable(
  'round_summary',
  {
    partyId: uuid()
      .notNull()
      .references(() => party.id, { onDelete: 'cascade' }),
    roundIndex: integer().notNull(),
    summary: jsonb().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.partyId, t.roundIndex] })],
);

/** Wohin eine Bestleistung zeigt: `tief` = die kleinste Zahl gewinnt (Golf). */
export type BestleistungRichtung = 'hoch' | 'tief';

/**
 * Bestleistung je Inhalt (seit dem 22.09.2026, zuerst fuer die Golf-Bahnen).
 *
 * Eine Zeile je Konto, Spiel und Inhaltskennung, ueberschrieben nur von einer
 * besseren Zahl — dasselbe Muster wie runner_best. NICHT in account_game_stat:
 * Dort haengt der Schluessel am Spiel, und die Zeile traegt Trophaeen, die
 * aus der Platzierung entstehen und regelunabhaengig sind (trophy_ledger
 * unten). Eine Bestleistung dagegen ist eine Spielzahl fuer genau ein Stueck
 * des Spiels, und 27 Schlaege auf einer Bahn sagen nichts ueber eine andere.
 *
 * `inhaltId` vergibt das Modul; der Server kennt die Bedeutung nicht und
 * nimmt jede Kennung (Bahn, Kurs, Paket — CLAUDE.md, "Der Server kennt kein
 * einzelnes Kartenspiel"). `richtung` steht am Datensatz, weil Punkte nichts
 * ueber die Rangfolge sagen (plattform-invarianten.test.ts, Falle 3) und der
 * Server die Antwort nicht je Spiel wissen darf: Das Modul sagt sie bei jeder
 * Meldung mit, Schreib- und Leseweg richten sich danach (src/bestleistung.ts).
 */
export const bestleistung = pgTable(
  'bestleistung',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    gameId: gameId(),
    inhaltId: text().notNull(),
    wert: integer().notNull(),
    richtung: text().$type<BestleistungRichtung>().notNull(),
    /** Herkunftsnachweis, keine Abhaengigkeit: ueberlebt das Aufraeumen alter Partien. */
    partyId: uuid().references(() => party.id, { onDelete: 'set null' }),
    erzieltAm: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.gameId, t.inhaltId] }),
    /** Fuer die Liste je Inhalt: ein Spiel, ein Inhalt, sortiert nach Wert. */
    index('bestleistung_liste_idx').on(t.gameId, t.inhaltId, t.wert),
    check('bestleistung_richtung_check', sql`${t.richtung} in ('hoch', 'tief')`),
  ],
);

// ---------------------------------------------------------------------------
// Push-Mitteilungen (0030, docs/PUSH.md)
// ---------------------------------------------------------------------------

/**
 * Ein Geraet, das Mitteilungen bekommen darf.
 *
 * Das Token gehoert dem Geraet, nicht dem Konto — deshalb eindeutig ueber
 * alle Konten: Meldet sich auf demselben Telefon jemand anderes an, zieht die
 * Zeile um, statt dass zwei Konten dasselbe Geraet beschicken. `sitzungId`
 * haengt an der Anmeldung, aus der das Token kam; beim Abmelden verschwinden
 * genau diese Zeilen (auth/service.ts). `aktiv` faellt, wenn APNs oder FCM
 * das Token fuer ungueltig erklaeren.
 */
export const geraetPush = pgTable(
  'geraet_push',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    sitzungId: uuid().references(() => session.id, { onDelete: 'set null' }),
    plattform: text().$type<'ios' | 'android'>().notNull(),
    token: text().notNull(),
    erstellt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    zuletztGesehen: timestamp({ withTimezone: true }).notNull().defaultNow(),
    aktiv: boolean().notNull().default(true),
  },
  (t) => [
    uniqueIndex('geraet_push_token_key').on(t.token),
    index('geraet_push_konto_idx').on(t.accountId),
    check('geraet_push_plattform_check', sql`${t.plattform} in ('ios', 'android')`),
  ],
);

/**
 * Welche Anlaesse ein Konto NICHT will. Ausschlussliste, damit ein neuer
 * Anlass ohne Migration fuer alle an ist (Kennungen: push/anlaesse.ts).
 */
export const pushEinstellung = pgTable('push_einstellung', {
  accountId: uuid()
    .primaryKey()
    .references(() => account.id, { onDelete: 'cascade' }),
  aus: text().array().notNull().default(sql`'{}'::text[]`),
  geaendert: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * Offene Beitrittsanfragen an Tischen, die nicht oeffentlich sind (Migration
 * 0033). Angenommen oder abgelehnt, verschwindet die Zeile; was daraus wurde,
 * zeigt der Sitz. Regeln in tables/anfragen.ts.
 */
export const tischAnfrage = pgTable(
  'tisch_anfrage',
  {
    tischId: uuid()
      .notNull()
      .references(() => gameTable.id, { onDelete: 'cascade' }),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    erstellt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tischId, t.accountId] })],
);

// ---------------------------------------------------------------------------
// Trophaeen
// ---------------------------------------------------------------------------

/**
 * Dauerhaft. Trophaeen entstehen aus der Platzierung ueber die gesamte Partie,
 * nie aus Spielpunkten, und sind deshalb regelunabhaengig.
 */
export const trophyLedger = pgTable(
  'trophy_ledger',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    gameId: gameId(),
    partyId: uuid().references(() => party.id, { onDelete: 'set null' }),
    delta: integer().notNull(),
    reason: trophyReason().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('trophy_ledger_account_idx').on(t.accountId, t.gameId)],
);

// ---------------------------------------------------------------------------
// Soziales und Moderation
// ---------------------------------------------------------------------------

export const friendship = pgTable(
  'friendship',
  {
    /** Der Anfragende. Richtung bleibt erhalten, solange status = pending. */
    accountA: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    accountB: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    status: friendshipStatus().notNull().default('pending'),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.accountA, t.accountB] }),
    index('friendship_b_idx').on(t.accountB),
  ],
);

/** Blockierte Spieler werden nur an oeffentlichen Tischen ausgeschlossen. */
export const block = pgTable(
  'block',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    blockedAccountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.blockedAccountId] })],
);

/**
 * Schlank und laenger aufbewahrt, ausschliesslich fuer Absprache-Erkennung.
 * Konvention: accountA < accountB als Text, damit ein Paar genau eine
 * Schreibweise hat und die Haeufigkeitsabfrage ohne OR auskommt.
 */
export const pairingLog = pgTable(
  'pairing_log',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountA: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    accountB: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    partyId: uuid().references(() => party.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('pairing_log_pair_idx').on(t.accountA, t.accountB, t.createdAt)],
);

export const report = pgTable(
  'report',
  {
    id: uuid().primaryKey().defaultRandom(),
    reporterId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    targetId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    reason: text().notNull(),
    freeText: text(),
    createdAt: createdAt(),
  },
  (t) => [index('report_target_idx').on(t.targetId, t.createdAt)],
);

/**
 * „Passt nicht" zu einem Inhalt der Partykiste (seit dem 27.09.2026, nur auf
 * staging — Migration 0032, Routen in http/partykiste-routen.ts). Gemeldet
 * wird ein EINTRAG (Katalog + Kennung), kein Mensch; deshalb nicht `report`.
 * Der Text des Eintrags steht im Katalog, nicht hier.
 */
export const partykisteMeldung = pgTable(
  'partykiste_meldung',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    tischId: uuid().references(() => gameTable.id, { onDelete: 'set null' }),
    katalog: text().notNull(),
    kennung: text().notNull(),
    grund: text().notNull(),
    freitext: text(),
    /** Die Inhaltsstufe des Tisches beim Melden (1 bis 3) — „zu zahm" sagt ohne sie nichts. */
    stufe: smallint(),
    erstelltAm: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('partykiste_meldung_eintrag_idx').on(t.katalog, t.kennung)],
);

// ---------------------------------------------------------------------------
// Kaeufe
// ---------------------------------------------------------------------------

/**
 * Der Anspruch wird serverseitig gefuehrt, damit ein im Web gekauftes Abo auch
 * auf dem iPhone gilt. `amountCents` ist ganzzahlig, nie Gleitkomma.
 */
export const purchase = pgTable(
  'purchase',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    sku: text().notNull(),
    provider: purchaseProvider().notNull(),
    amountCents: integer().notNull(),
    currency: text().notNull().default('EUR'),
    createdAt: createdAt(),
  },
  (t) => [index('purchase_account_idx').on(t.accountId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Diagnose
// ---------------------------------------------------------------------------

/**
 * Mitschnitt einer Feldherr-Netzpartie (docs/FELDHERR-DIAGNOSE.md).
 *
 * Feldherr wird auf dem Produktivsystem strittig und in keiner Testfassung.
 * Ein Fehler, der nur auf fremden Geraeten, fremden Browsern und echten
 * Funkstrecken auftritt, laesst sich nicht nachstellen — er muss
 * aufgezeichnet werden, waehrend er passiert. Jede Zeile ist eine Portion
 * Mitschnitt EINES Geraets; die Auswertung stellt aus den Portionen beider
 * Sitze den Vergleich her, und genau der zeigt, wo die Laeufe auseinander
 * gingen.
 *
 * `rumpf` ist bewusst `jsonb` und ungeprueft: Was drinsteht, entscheidet
 * der Client, und ein Schema hier wuerde bei jedem neuen Verdacht eine
 * Migration verlangen — waehrend der Fehler weiter unbeobachtet auftritt.
 *
 * Die Zeilen verfallen (siehe `aufraeumen` in src/diagnose.ts). Ein
 * Mitschnitt ist ein Werkzeug, kein Bestand: Was aelter als zwei Wochen
 * ist, gehoert nicht mehr in die Datenbank eines Spiels.
 */
export const feldherrDiagnose = pgTable(
  'feldherr_diagnose',
  {
    id: uuid().primaryKey().defaultRandom(),
    /**
     * Wer gemeldet hat. `set null` und nicht `cascade`: Loescht jemand sein
     * Konto, bleibt der Mitschnitt als anonyme Messung brauchbar — er
     * beschreibt eine Partie, keinen Menschen.
     */
    accountId: uuid().references(() => account.id, { onDelete: 'set null' }),
    /** Tisch der Partie — der Schluessel, unter dem beide Sitze zusammenfinden. */
    tableId: uuid().references(() => gameTable.id, { onDelete: 'cascade' }),
    seat: integer().notNull(),
    /** Warum gesendet wurde: takt, strittig, ende, ausgang, tab, abschied. */
    grund: text().notNull(),
    /** Index des ersten Ereignisses dieser Portion — Luecken werden sichtbar. */
    abIndex: integer().notNull().default(0),
    rumpf: jsonb().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    /** Die Auswertung liest immer "ein Tisch, in Reihenfolge". */
    index('feldherr_diagnose_tisch_idx').on(t.tableId, t.createdAt),
    /** Und der Abruf ohne Tisch liest "alles seit gestern". */
    index('feldherr_diagnose_zeit_idx').on(t.createdAt),
  ],
);

/**
 * Mememory: hochgeladene Motive und der Vorschlagskasten.
 *
 * Grundsatz 2 oben ("alles Spielabhaengige liegt in jsonb") gilt fuer den
 * SPIELZUSTAND — der Server darf nicht wissen, wie eine Partie aussieht.
 * Bilder sind kein Spielzustand, sondern Inhalt, und Inhalt braucht eine
 * Zeile, die man ansehen, freigeben und wieder loeschen kann. Dieselbe
 * Ueberlegung wie bei `feldherr_diagnose`: spielnah, aber kein Regelwissen.
 *
 * Warum Datenbank und nicht Datei unter public/: Railway baut bei jedem
 * Deploy ein frisches Abbild, und alles, was der laufende Dienst auf die
 * Platte schreibt, ist danach weg.
 */
export const mememoryMotiv = pgTable(
  'mememory_motiv',
  {
    /**
     * Die Kennung ist der Schluessel und zugleich der Vertrag zum Spielmodul
     * (siehe packages/game-mememory/src/motive.ts). Sie traegt den Vorsatz
     * `hoch-`, und daran allein erkennt der Client, ob er das Bild aus
     * `public/` oder ueber diesen Endpunkt holt — ohne einen zweiten Abruf.
     */
    kennung: text().primaryKey(),
    /** data-URL, im Browser auf ein Quadrat verkleinert. Wie account.avatar. */
    bild: text().notNull(),
    /**
     * Der Ton zum Meme als data-URL (`audio/wav`), oder NULL fuer stumm.
     *
     * Hoechstens acht Zehntelsekunden — geschnitten wird im Browser, geprueft
     * in memes.ts. Er haengt an derselben Zeile wie das Bild und nicht an
     * einer eigenen Tabelle: Wer ein Motiv herausnimmt, soll nicht einen Ton
     * zuruecklassen, zu dem es kein Bild mehr gibt.
     */
    ton: text(),
    /** Freier Titel des Einreichenden. Nur Anzeige, nie Teil des Spiels. */
    titel: text(),
    /**
     * 'vorschlag' oder 'frei'. Abgelehnt heisst geloescht: Ein dritter
     * Zustand waere ein Bilderfriedhof, und ausgerechnet die Bilder, die
     * jemand abgelehnt hat, will man nicht aufheben.
     */
    status: text().notNull().default('vorschlag'),
    /**
     * Vorbereitung fuer eigene Packs. NULL ist der Grundtopf, den alle
     * sehen. Bekommt ein Motiv spaeter eine Pack-Kennung, filtert der
     * Katalogabruf danach — Tabelle, Endpunkte und Spielmodul bleiben, wie
     * sie sind.
     */
    pack: text(),
    /** `set null`: Loescht jemand sein Konto, bleibt sein Meme im Spiel. */
    eingereichtVon: uuid().references(() => account.id, { onDelete: 'set null' }),
    geprueftVon: uuid().references(() => account.id, { onDelete: 'set null' }),
    geprueftAm: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    /** Beide Listen fragen nach dem Zustand: der Katalog nach 'frei', der
        Vorschlagskasten nach 'vorschlag'. */
    index('mememory_motiv_status_idx').on(t.status),
  ],
);

/**
 * Mememory: die Sammlung eines Kontos und sein Emote-Gurt.
 *
 * Wer ein Motiv im Spiel einmal aufgedeckt hat, hat es gesammelt. Aus der
 * Sammlung waehlt man bis zu drei, die im Spiel als Reaktion fliegen.
 *
 * KEIN Fremdschluessel auf `mememory_motiv`: Die 88 Grundmotive stehen dort
 * nicht, sie liegen als Dateien im Client. Ein Fremdschluessel schloesse
 * also die Haelfte der sammelbaren Bilder aus. Geprueft wird die FORM der
 * Kennung — ein erfundener Eintrag kostet den, der ihn schickt, ein leeres
 * Feld in der eigenen Sammlung und sonst nichts.
 */
export const mememorySammlung = pgTable(
  'mememory_sammlung',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    kennung: text().notNull(),
    /** 1, 2 oder 3 — der Gurt. NULL heisst: gesammelt, aber nicht dabei. */
    platz: smallint(),
    /**
     * Haelt dieses Fach beim Zufallsgurt fest.
     *
     * Nur sinnvoll zusammen mit einem `platz`: Der Gurt IST die Spalte
     * `platz`, ein Fach ohne Motiv gibt es nicht — also auch nichts, was ein
     * Schloss ohne Motiv festhalten koennte. Ohne Zufallsmodus steht die
     * Spalte still; sie kostet dann ein Byte je Zeile und keinen Gedanken.
     */
    gesperrt: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.kennung] }),
    /** Ein Konto vergibt denselben Platz nicht zweimal. Teilindex, damit die
        vielen NULL-Zeilen (nicht im Gurt) sich nicht gegenseitig sperren. */
    uniqueIndex('mememory_sammlung_platz_key')
      .on(t.accountId, t.platz)
      .where(sql`${t.platz} is not null`),
  ],
);

// ---------------------------------------------------------------------------
// Abgeleitete Typen
// ---------------------------------------------------------------------------

export type TableVisibility = (typeof tableVisibility.enumValues)[number];
export type TableStatus = (typeof tableStatus.enumValues)[number];
export type PartyStatus = (typeof partyStatus.enumValues)[number];
export type TrophyReason = (typeof trophyReason.enumValues)[number];

export type Account = typeof account.$inferSelect;
export type GameTable = typeof gameTable.$inferSelect;
export type TableSeat = typeof tableSeat.$inferSelect;
export type Party = typeof party.$inferSelect;

// ---------------------------------------------------------------------------
// Beziehungen
// ---------------------------------------------------------------------------

export const accountRelations = relations(account, ({ many }) => ({
  gameStats: many(accountGameStat),
  seats: many(tableSeat),
  trophyEntries: many(trophyLedger),
  clubMemberships: many(clubMember),
}));

export const gameTableRelations = relations(gameTable, ({ many, one }) => ({
  seats: many(tableSeat),
  parties: many(party),
  club: one(club, { fields: [gameTable.clubId], references: [club.id] }),
}));

export const partyRelations = relations(party, ({ one, many }) => ({
  table: one(gameTable, {
    fields: [party.tableId],
    references: [gameTable.id],
  }),
  snapshot: one(partySnapshot, {
    fields: [party.id],
    references: [partySnapshot.partyId],
  }),
  rounds: many(roundSummary),
}));

export const clubRelations = relations(club, ({ many, one }) => ({
  members: many(clubMember),
  joinRequests: many(clubJoinRequest),
  admin: one(account, {
    fields: [club.adminAccountId],
    references: [account.id],
  }),
}));

// ---------------------------------------------------------------------------
// Doppelkopf lernen
// ---------------------------------------------------------------------------

/**
 * Lernpfad und Tagesserie, eine Zeile je Konto (lernpfad.ts). Die Zeile
 * entsteht beim ersten Fortschritt, nicht mit dem Konto.
 */
export const lernpfad = pgTable('lernpfad', {
  accountId: uuid()
    .primaryKey()
    .references(() => account.id, { onDelete: 'cascade' }),
  /** Kennungen der erledigten Lektionen (`LEKTIONEN` in game-doppelkopf). */
  lektionen: jsonb().$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  serie: integer().notNull().default(0),
  beste: integer().notNull().default(0),
  /** Kalendertage in Europe/Berlin, wie bei den Tagesaufgaben. */
  letzterTag: date(),
  schutzTag: date(),
  belohntAm: timestamp({ withTimezone: true }),
  erinnertTag: date(),
});

// ---------------------------------------------------------------------------
// Herkunft je Werbelink
// ---------------------------------------------------------------------------

/**
 * Summen je Werbekennung und Kalendertag (Europe/Berlin), src/herkunft.ts.
 * Bewusst KEINE Zeile je Besuch und kein Bezug aufs Konto: Gezaehlt wird,
 * nicht protokolliert, und ein geloeschtes Konto nimmt seine Runden nicht
 * aus der Summe mit.
 */
export const herkunftZaehler = pgTable(
  'herkunft_zaehler',
  {
    kennung: text().notNull(),
    tag: date().notNull(),
    besuche: integer().notNull().default(0),
    gastkonten: integer().notNull().default(0),
    /** Konten gleich mit Apple, Google oder Mail, ohne Gast davor (0062). */
    direktkonten: integer().notNull().default(0),
    /** Je Konto: zwei Geworbene an einem Tisch sind zwei Runden. */
    runden: integer().notNull().default(0),
    partien: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.kennung, t.tag] }), index('herkunft_zaehler_tag_idx').on(t.tag)],
);

// ---------------------------------------------------------------------------
// Tagesstatistik (Tracking Stufe 0) — src/statistik.ts
// ---------------------------------------------------------------------------

/**
 * Summen je Kalendertag (Europe/Berlin) und Metrik. Wie `herkunft_zaehler`
 * ohne jeden Bezug auf Konto, Tisch oder Geraet. Nicht belegte Dimensionen
 * sind `''`, nicht NULL: Sie stehen im Primaerschluessel.
 */
export const statsTag = pgTable(
  'stats_tag',
  {
    datum: date().notNull(),
    metrik: text().notNull(),
    spiel: text().notNull().default(''),
    modus: text().notNull().default(''),
    ergebnis: text().notNull().default(''),
    wert: bigint({ mode: 'number' }).notNull().default(0),
  },
  (t) => [
    primaryKey({
      name: 'stats_tag_pk',
      columns: [t.datum, t.metrik, t.spiel, t.modus, t.ergebnis],
    }),
  ],
);

// ---------------------------------------------------------------------------
// Nutzungsanalyse mit Einwilligung (Tracking Stufe 2, 11.12.2026) —
// src/analyse.ts, Migration 0059, docs/TRACKING.md
//
// Anders als `stats_tag` ein Protokoll: einzelne Ereignisse je Geraet und
// Sitzung. Deshalb nur nach „Zulassen“ im Einwilligungsbanner, 90 Tage
// Aufbewahrung, und mit dem Konto geloescht (cascade). Wer ablehnt, steht nur
// in den Summen von `stats_tag`.
// ---------------------------------------------------------------------------

export const analyseEreignis = pgTable(
  'analyse_ereignis',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Zufallskennung aus dem Geraetespeicher — entsteht erst mit der Einwilligung. */
    geraet: uuid().notNull(),
    /** Neu je Seitenaufruf bzw. App-Start. */
    sitzung: uuid().notNull(),
    /** Wer angemeldet war; null fuer den Weg vor der Anmeldung. */
    accountId: uuid().references(() => account.id, { onDelete: 'cascade' }),
    zeit: timestamp({ withTimezone: true }).notNull(),
    /** ansicht | klick | schritt | spiel | fehler (ANALYSE_ARTEN). */
    art: text().notNull(),
    name: text().notNull(),
    wert: text(),
    plattform: text().notNull(),
    quelle: text(),
  },
  (t) => [
    index('analyse_ereignis_zeit_idx').on(t.zeit),
    index('analyse_ereignis_sitzung_idx').on(t.sitzung),
    index('analyse_ereignis_geraet_idx').on(t.geraet),
  ],
);

// ---------------------------------------------------------------------------
// Muenz-Codes (27.10.2026) — src/muenzcodes.ts, Migration 0039
// ---------------------------------------------------------------------------

/**
 * Einmal-Codes fuer Muenzen. Erzeugt im brotool (Tab „Spielen"), eingeloest
 * auf der Webseite. Verbraucht ist ein Code, sobald `eingeloestVon` steht.
 */
export const muenzCode = pgTable(
  'muenz_code',
  {
    id: uuid().primaryKey().defaultRandom(),
    code: text().notNull(),
    muenzen: integer().notNull(),
    notiz: text(),
    erstellt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    gueltigBis: timestamp({ withTimezone: true }),
    gesperrt: boolean().notNull().default(false),
    eingeloestVon: uuid().references(() => account.id),
    eingeloestAm: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('muenz_code_code_key').on(t.code),
    index('muenz_code_erstellt_idx').on(t.erstellt),
    check('muenz_code_muenzen_check', sql`${t.muenzen} > 0`),
  ],
);

/**
 * Aktionscodes (Tom, 23.11.2026, Adventskalender) — src/muenzcodes.ts.
 * Ein Code fuer viele Konten, je Konto einmal (aktions_code_einloesung).
 */
export const aktionsCode = pgTable(
  'aktions_code',
  {
    id: uuid().primaryKey().defaultRandom(),
    code: text().notNull(),
    muenzen: integer().notNull().default(0),
    /** Kosmetik-IDs aus kosmetik.ts KATALOG. */
    items: text().array().notNull().default(sql`'{}'::text[]`),
    gueltigAb: timestamp({ withTimezone: true }).notNull().defaultNow(),
    gueltigBis: timestamp({ withTimezone: true }),
    notiz: text(),
    gesperrt: boolean().notNull().default(false),
    erstellt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('aktions_code_code_key').on(t.code),
    check(
      'aktions_code_belohnung_check',
      sql`${t.muenzen} >= 0 AND (${t.muenzen} > 0 OR cardinality(${t.items}) > 0)`,
    ),
  ],
);

export const aktionsCodeEinloesung = pgTable(
  'aktions_code_einloesung',
  {
    codeId: uuid()
      .notNull()
      .references(() => aktionsCode.id, { onDelete: 'cascade' }),
    accountId: uuid()
      .notNull()
      .references(() => account.id),
    eingeloestAm: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: 'aktions_code_einloesung_pk', columns: [t.codeId, t.accountId] })],
);

// ---------------------------------------------------------------------------
// Browort und Clanwort (Emile, 23.10.2026) — src/browort.ts
// ---------------------------------------------------------------------------

/** Eine Browort-Runde je Konto und Kalendertag (Europe/Berlin). */
export const browortRunde = pgTable(
  'browort_runde',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    tag: date().notNull(),
    /** Geratene Woerter in Grossbuchstaben, in Reihenfolge. Farben rechnet browort.ts. */
    versuche: jsonb().$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    geloest: boolean().notNull().default(false),
    fertig: boolean().notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.tag] })],
);

/** Die vier Felder teilen sich dieselbe Folge von Ratewörtern. */
export const quadorleRunde = pgTable('quadorle_runde', {
  accountId: uuid().notNull().references(() => account.id, { onDelete: 'cascade' }),
  tag: date().notNull(),
  versuche: jsonb().$type<string[]>().notNull(),
}, (t) => [primaryKey({ columns: [t.accountId, t.tag] })]);

/** Serien und Zahlen je Konto — Browort und Clanwort getrennt. */
export const browortStand = pgTable('browort_stand', {
  accountId: uuid()
    .primaryKey()
    .references(() => account.id, { onDelete: 'cascade' }),
  serie: integer().notNull().default(0),
  beste: integer().notNull().default(0),
  letzterTag: date(),
  schutzTag: date(),
  erinnertTag: date(),
  gespielt: integer().notNull().default(0),
  geloest: integer().notNull().default(0),
  /** Summe der Versuche geloester Woerter; der Schnitt ist Summe durch `geloest`. */
  versucheSumme: integer().notNull().default(0),
  /** Wie oft mit 1, 2, … 6 Versuchen geloest. */
  verteilung: jsonb().$type<number[]>().notNull().default(sql`'[0,0,0,0,0,0]'::jsonb`),
  clanSerie: integer().notNull().default(0),
  clanBeste: integer().notNull().default(0),
  clanLetzterTag: date(),
  clanSchutzTag: date(),
});

/** Das Clanwort eines Tages: wer waehlt, was gewaehlt ist. */
export const clanwortTag = pgTable(
  'clanwort_tag',
  {
    clubId: uuid()
      .notNull()
      .references(() => club.id, { onDelete: 'cascade' }),
    tag: date().notNull(),
    waehlerId: uuid().references(() => account.id, { onDelete: 'set null' }),
    /** Null, solange niemand gewaehlt hat. */
    wort: text(),
    /** Der Server hat gewaehlt, weil bis Mittag nichts kam. */
    zufall: boolean().notNull().default(false),
    gewaehltAm: timestamp({ withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.clubId, t.tag] })],
);

/** Eine Clanwort-Runde je Mitglied und Tag. */
export const clanwortRunde = pgTable(
  'clanwort_runde',
  {
    clubId: uuid()
      .notNull()
      .references(() => club.id, { onDelete: 'cascade' }),
    tag: date().notNull(),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    versuche: jsonb().$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    geloest: boolean().notNull().default(false),
    fertig: boolean().notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.clubId, t.tag, t.accountId] })],
);

// ---------------------------------------------------------------------------
// Kartenmanufaktur (Emile, 23.10.2026) — src/manufaktur/dienst.ts
// ---------------------------------------------------------------------------

/**
 * Der Stand der Kartenmanufaktur je Konto, als Ganzes (@brauweg/manufaktur-kern).
 * `unknown`, weil hier auch aeltere Fassungen liegen koennen — gelesen wird
 * nur ueber `migriere`.
 */
export const manufaktur = pgTable('manufaktur', {
  accountId: uuid()
    .primaryKey()
    .references(() => account.id, { onDelete: 'cascade' }),
  stand: jsonb().$type<unknown>().notNull(),
  version: integer().notNull().default(0),
  aktualisiert: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** Die erste Auswahl des Berliner Tages bleibt auch auf einem zweiten Gerät unverändert. */
export interface MarktPlatz {
  id: string; spiel: string; stufe: string | null; rabatt: number;
  artikelId: string | null; normalpreis: number; preis: number; aufgedeckt: boolean;
}
export const tagesmarkt = pgTable('tagesmarkt', {
  accountId: uuid().notNull().references(() => account.id, { onDelete: 'cascade' }),
  tag: date().notNull(),
  angebote: jsonb().$type<MarktPlatz[]>().notNull(),
  muenzenGeholt: boolean().notNull().default(false),
}, t => [primaryKey({ columns: [t.accountId, t.tag] })]);

// ---------------------------------------------------------------------------
// Flying Bro (Projekt #18, 06.11.2026) — src/flyingbro.ts, Migration 0042
// ---------------------------------------------------------------------------

/** Ein laufender Levelstart: wann, welches Level, welche Hilfsmittel schon bezahlt sind. */
export interface FlyingbroStart {
  levelId: string;
  /** Server-Zeit (ms) des Starts — die Plausibilitaet misst die Dauer daran. */
  am: number;
  hilfsmittel: string[];
  /** Beim Start verbrauchter Boost (Zweites Leben); bleibt beim „Nochmal" desselben Levels stehen. */
  boost?: string;
}

/**
 * Der Stand je Konto: Flugmeilen, Vorrat, Zierde, offene Hub-Muenzen. Die
 * Meilen sind KEIN Guthaben aus waehrung.ts — sie bleiben im Spiel.
 * `vorrat` ist `unknown`, weil ein spaeter ergaenztes Hilfsmittel in alten
 * Zeilen fehlt; gelesen wird ueber `vorratAus` in flyingbro.ts.
 */
export const flyingbroStand = pgTable('flyingbro_stand', {
  accountId: uuid()
    .primaryKey()
    .references(() => account.id, { onDelete: 'cascade' }),
  meilen: integer().notNull().default(0),
  vorrat: jsonb().$type<unknown>().notNull(),
  zierde: jsonb().$type<string[]>().notNull().default([]),
  muenzenOffen: integer().notNull().default(0),
  start: jsonb().$type<FlyingbroStart | null>(),
  aktualisiert: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** Bestes Ergebnis je Konto und Level — nur geschaffte Level, Sterne 1 bis 3, sinken nie. */
export const flyingbroLevel = pgTable(
  'flyingbro_level',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    levelId: text().notNull(),
    sterne: smallint().notNull(),
    bestpunkte: integer().notNull(),
    /** Boost-Zeichen des Versuchs, der `bestpunkte` hielt (src/boosts.ts), NULL = ohne Boost. */
    bestBoost: text(),
    erstmalsAm: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: 'flyingbro_level_pk', columns: [t.accountId, t.levelId] })],
);

/** Heute schon aus Flying Bro: Hub-Muenzen (Tageskappe) und Wiederholungen (Meilenkappe), Kalendertag Berlin. */
export const flyingbroTag = pgTable(
  'flyingbro_tag',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    tag: date().notNull(),
    muenzen: integer().notNull().default(0),
    wiederholungen: integer().notNull().default(0),
  },
  (t) => [primaryKey({ name: 'flyingbro_tag_pk', columns: [t.accountId, t.tag] })],
);


/** Bro Building Battle: ein Start/Ergebnis je Konto und Runde. */
export const buildingRunde = pgTable('building_runde', {
  accountId: uuid().notNull().references(() => account.id, { onDelete: 'cascade' }),
  partie: text().notNull(), modus: text().notNull(), start: timestamp({ withTimezone: true }).notNull(),
  ende: timestamp({ withTimezone: true }), tag: text(),
  ergebnis: jsonb().$type<import('@brauweg/building-kern').BauErgebnis>(),
  muenzen: integer().notNull().default(0),
}, t => [primaryKey({ columns: [t.accountId, t.partie] }), index('building_runde_konto_tag_idx').on(t.accountId, t.tag)]);

/** BroTanks: idempotente Rundenwertung, auch für lokale Bot-Partien. */
export const tanksRunde = pgTable('brotanks_runde', {
  accountId: uuid().notNull().references(() => account.id, { onDelete: 'cascade' }),
  partie: text().notNull(), modus: text().notNull(), start: timestamp({ withTimezone: true }).notNull(),
  ende: timestamp({ withTimezone: true }), tag: text(),
  ergebnis: jsonb().$type<import('@brauweg/broremote-kern').TanksErgebnis>(),
  muenzen: integer().notNull().default(0),
}, t => [primaryKey({ columns: [t.accountId, t.partie] }), index('brotanks_runde_konto_tag_idx').on(t.accountId, t.tag)]);

// ---------------------------------------------------------------------------
// Startseiten-Umbau (28.11.2026, Migration 0047): Vorlieben und „zuletzt
// gespielt". Ein zusammenhaengender Block, damit parallele Arbeiten an diesem
// Schema (BroweG-Bock) beim Zusammenfuehren nicht in dieselben Zeilen greifen.
// ---------------------------------------------------------------------------

/**
 * Vorlieben eines Kontos: Favoriten fuer „Deine Spiele" und die Spielauswahl
 * von Quick-Play. Am Konto und nicht im Geraet, damit App und Webseite
 * dasselbe zeigen (Robin, B3). Keine Zeile = keine Favoriten, alle Kandidaten.
 */
export const kontoVorliebe = pgTable('konto_vorliebe', {
  accountId: uuid()
    .primaryKey()
    .references(() => account.id, { onDelete: 'cascade' }),
  /** Spielkennungen in der Reihenfolge des Hinzufuegens (neu hinten). */
  favoriten: text().array().notNull().default(sql`'{}'::text[]`),
  /** Quick-Play-Auswahl; null = alle Kandidaten der Plattform, nie leer. */
  schnellspiel: text().array(),
  aktualisiert: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * Wann ein Konto ein Spiel zuletzt gespielt hat (src/zuletzt.ts). Freie
 * Kennung: Tischspiele, Solo-Spiele und Arenen stehen nebeneinander.
 */
export const zuletztGespielt = pgTable(
  'zuletzt_gespielt',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    spiel: text().notNull(),
    am: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'zuletzt_gespielt_pk', columns: [t.accountId, t.spiel] }),
    index('zuletzt_gespielt_konto_am_idx').on(t.accountId, t.am),
  ],
);

// ---------------------------------------------------------------------------
// BroweG-Bock (Migration 0048, src/bock/)
// ---------------------------------------------------------------------------

/**
 * Ein Sitz im Bock — Mensch oder Bot, ueber alle Stationen derselbe.
 *
 * `plattform` ist die Herkunft des Menschen beim Eintritt (Webseite, App).
 * Sie gehoert hierher und nicht in eine Anfrage, weil jede spaetere Station
 * daran haengt: Gespielt wird nur, was auf ALLEN beteiligten Geraeten
 * spielbar ist (`spielbarAuf` in games/registry.ts).
 *
 * Das Lebenszeichen (wer zuletzt nachgefragt hat) steht bewusst NICHT hier:
 * Jeder Abruf setzt es, alle paar Sekunden je Spieler — als Spalte waere das
 * ein Schreibzugriff je Abruf. Es lebt im Dienst (src/bock/dienst.ts).
 */
export interface BockSitz {
  readonly kontoId: string | null;
  readonly name: string;
  readonly plattform: 'web' | 'app' | 'android' | null;
  readonly bot: boolean;
  /** Verlassen: Bot uebernimmt, im Endstand Letzter. */
  readonly verlassen: boolean;
}

/** Je Sitz der Endwertung: Punkte, Stationssiege, Platz, Belohnung. */
export interface BockErgebnisZeile {
  readonly sitz: number;
  readonly punkte: number;
  readonly siege: number;
  readonly platz: number;
  readonly trophaeen: number;
  readonly muenzen: number;
}

/** Platzierung eines Bock-Sitzes an einer Station. */
export interface BockStationPlatz {
  readonly sitz: number;
  readonly platz: number;
  readonly punkte: number;
}

export const bock = pgTable(
  'bock',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Beitrittscode fuer „Mit Freunden"; Bocks aus der Suche haben keinen. */
    code: text(),
    gastgeberId: uuid().references(() => account.id, { onDelete: 'set null' }),
    art: text().$type<'suche' | 'freunde'>().notNull(),
    zustand: text().$type<'wartet' | 'laeuft' | 'fertig'>().notNull().default('wartet'),
    sitze: jsonb().$type<BockSitz[]>().notNull(),
    /**
     * Die Stationen, wie der Gastgeber sie gewaehlt hat: je Station ein Spiel
     * oder `null` fuer „Zufaellig". Gezogen wird erst beim Start, weil erst
     * dann feststeht, wie viele mitspielen und auf welchen Geraeten.
     */
    plan: jsonb().$type<(GameId | null)[]>().notNull(),
    /** Laufende bzw. zuletzt gespielte Station, 0 = noch keine. */
    station: integer().notNull().default(0),
    /** Je Sitz die Summe der Stationspunkte (Gleichstand teilt, daher Bruch). */
    punkte: jsonb().$type<number[]>().notNull().default([]),
    ergebnis: jsonb().$type<BockErgebnisZeile[]>(),
    /** Ende der Pause vor der naechsten Station (Zwischenstand). */
    weiterAb: timestamp({ withTimezone: true }),
    erstelltAm: createdAt(),
    aktualisiertAm: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('bock_code_idx').on(t.code),
    index('bock_zustand_idx').on(t.zustand, t.aktualisiertAm),
  ],
);

export const bockStation = pgTable(
  'bock_station',
  {
    bockId: uuid()
      .notNull()
      .references(() => bock.id, { onDelete: 'cascade' }),
    nr: integer().notNull(),
    gameId: gameId(),
    tableId: uuid().references(() => gameTable.id, { onDelete: 'set null' }),
    /** Je Bock-Sitz der Platz am Tisch (`table_seat.seat_index`). */
    sitzplaetze: jsonb().$type<number[]>().notNull(),
    /** Gesetzt, sobald die Station gewertet ist — und nur einmal. */
    platzierung: jsonb().$type<BockStationPlatz[]>(),
    erstelltAm: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.bockId, t.nr] }),
    index('bock_station_tisch_idx').on(t.tableId),
  ],
);

// ---------------------------------------------------------------------------
// Brosiedler (05.12.2026) — src/http/brosiedler-routen.ts, Migration 0050
// ---------------------------------------------------------------------------

/**
 * Die drei Spielstände von Brosiedler je Konto, als Sicherung des Geräts.
 * Gerechnet wird nur auf dem Gerät (der Kern liegt im Client); der Server
 * verwahrt, damit eine Siedlung einen Gerätewechsel oder ein gelöschtes
 * Safari übersteht. `daten` ist der Stand gzip-gepackt in Base64 — der Server
 * liest ihn nie. `kopf` null heißt gelöscht: Die Zeile bleibt als Grabstein,
 * sonst lüde ein zweites Gerät den gelöschten Stand beim nächsten Abgleich
 * wieder hoch. `gespeichert` ist die Uhr des Geräts in ms; der neuere gewinnt.
 */
export const siedlungStand = pgTable(
  'siedlung_stand',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    platz: smallint().notNull(),
    kopf: jsonb().$type<unknown>(),
    daten: text(),
    gespeichert: bigint({ mode: 'number' }).notNull(),
    aktualisiert: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.platz] })],
);

// ---------------------------------------------------------------------------
// Kartrennen allein (09.12.2026) — src/http/kart-pokal-routen.ts, Migration 0056
// ---------------------------------------------------------------------------

/**
 * Sterne (0–3) und Krone je Pokal und Konto. Gefahren wird gegen Bots auf dem
 * Gerät, eine Belohnung gibt es nicht — der Server verwahrt nur, damit die
 * Freischaltung der Pokale auf jedem Gerät gilt. Er nimmt nur Verbesserungen
 * an: Ein Gerät mit altem Stand kann nichts zurücksetzen.
 */
export const kartPokal = pgTable(
  'kart_pokal',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    pokal: text().notNull(),
    sterne: smallint().notNull().default(0),
    krone: boolean().notNull().default(false),
    aktualisiert: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.pokal] })],
);

/**
 * Tarnname am Tisch (Robin, 10.12.2026, src/tarnname.ts): Nur für Admins.
 * `an` schaltet ihn ein; `eigene` ist die eigene Namensliste, leer heißt:
 * Namen aus der Bot-Liste (src/botnamen.ts).
 */
export const adminTarnname = pgTable('admin_tarnname', {
  accountId: uuid()
    .primaryKey()
    .references(() => account.id, { onDelete: 'cascade' }),
  an: boolean().notNull().default(false),
  eigene: text().array().notNull().default(sql`'{}'::text[]`),
  aktualisiert: timestamp({ withTimezone: true }).notNull().defaultNow(),
  /** Solange getarnt: der echte Anzeigename, der beim Ausschalten zurückkommt (0058). */
  echterName: text(),
  /** Solange getarnt: das echte Profilbild (data-URL), am Konto steht dann keins. */
  echtesBild: text(),
  /** Der Tarnname, der gerade am Konto steht — nur ihn setzt das Ausschalten zurück. */
  aktiverName: text(),
});

// ---------------------------------------------------------------------------
// BroweGGames-Cup (Neujahrscup, 1.–7.1.2027) — src/cup.ts, src/cup-dienst.ts, Migration 0061
// ---------------------------------------------------------------------------

/**
 * Cup-Pokale, eine Zeile je Konto und Partie. Getrennt von `trophy_ledger`
 * und `account_game_stat`: Die Trophäen bleiben, wie sie sind, der Cup
 * zählt nur Plus. Der Schlüssel aus Konto und Partie macht eine zweite
 * Abrechnung derselben Partie wirkungslos (`onConflictDoNothing`).
 *
 * `tag` ist der Cup-Tag (Berliner Datum oder `CUP_HEUTE`), nicht der
 * Zeitstempel: Rangliste, Tagesgrenze und Boost hängen am Tag, an dem
 * gebucht wurde, und sollen mit dem Testschalter mitgehen.
 */
export const cupPokal = pgTable(
  'cup_pokal',
  {
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    partyId: uuid().notNull(),
    gameId: text().$type<GameId>().notNull(),
    tag: date({ mode: 'string' }).notNull(),
    pokale: integer().notNull(),
    platz: smallint().notNull(),
    sitze: smallint().notNull(),
    boost: real().notNull().default(1),
    erstellt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.partyId] }),
    index('cup_pokal_tag_spiel').on(t.tag, t.gameId, t.accountId),
  ],
);

/** Freundescode (src/social/freundescode.ts): fest je Konto, erst beim ersten Ansehen angelegt. */
export const freundescode = pgTable('freundescode', {
  accountId: uuid().primaryKey().references(() => account.id, { onDelete: 'cascade' }),
  code: text().notNull().unique(),
  angelegt: createdAt(),
});

// ---------------------------------------------------------------------------
// News-Fenster (src/news.ts, Migration 0064)
// ---------------------------------------------------------------------------

/**
 * Eine News aus dem brotool: ein Fenster auf dem Start, ohne Deploy.
 *
 * Titel und Text stehen als fertiger Text in der Datenbank, anders als alles
 * andere im Server (sonst nur Schluessel): Der Inhalt kommt von Menschen und
 * nicht aus dem Code. Deutsch ist Pflicht, Englisch freiwillig.
 */
export const news = pgTable(
  'news',
  {
    id: uuid().primaryKey().defaultRandom(),
    titel: text().notNull(),
    text: text().notNull(),
    titelEn: text(),
    textEn: text(),
    knopf: text(),
    knopfEn: text(),
    /** `spiel:<kennung>`, `reiter:<name>` oder eine https-Adresse (news.ts, `istZiel`). */
    ziel: text(),
    /** Gepruefte data-URL wie bei `account.avatar` — nie in einer Liste mitlesen. */
    bild: text(),
    plattformen: text().array().notNull(),
    /** Aus heisst Entwurf: im brotool zu sehen, im Spiel nicht. */
    aktiv: boolean().notNull().default(false),
    von: timestamp({ withTimezone: true }),
    bis: timestamp({ withTimezone: true }),
    erstellt: createdAt(),
    geaendert: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('news_aktiv_idx').on(t.aktiv, t.erstellt)],
);

/** Wer welche News schon geschlossen hat: Jede kommt je Konto genau einmal. */
export const newsGesehen = pgTable(
  'news_gesehen',
  {
    newsId: uuid()
      .notNull()
      .references(() => news.id, { onDelete: 'cascade' }),
    accountId: uuid()
      .notNull()
      .references(() => account.id, { onDelete: 'cascade' }),
    geklickt: boolean().notNull().default(false),
    am: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'news_gesehen_pk', columns: [t.newsId, t.accountId] }),
    index('news_gesehen_konto_idx').on(t.accountId),
  ],
);
