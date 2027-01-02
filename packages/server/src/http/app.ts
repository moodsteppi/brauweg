import { tagesmarktFuer, marktAufdecken, marktKaufen, marktGratis } from '../tagesmarkt.js';
/**
 * HTTP-Schnittstelle.
 *
 * Alles, was nicht am Tisch passiert: Konten, Spielauswahl, Regelsaetze,
 * Lobby. Der Tisch selbst laeuft ueber WebSocket, weil dort jeder Zug
 * unaufgefordert an alle muss.
 */

import { timingSafeEqual } from 'node:crypto';
import { posix } from 'node:path';

import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { ZodError, z } from 'zod';
import type { GameId } from '@brauweg/game-api';
// Der Motivkatalog von Mememory. Der Server darf ein Spielmodul kennen — er
// fuehrt ohnehin die Modulliste; der CLIENT darf es nicht (siehe regeln.ts),
// und genau deshalb reicht ihm diese Route den Katalog durch.
import { MOTIVE } from '@brauweg/game-mememory';

import type { Db } from '../db/types.js';
import * as s from '../db/schema.js';
import { AppError, RuleSetInvalidError, badRequest, conflict, forbidden, notFound, unauthorized } from '../errors.js';
import { darfBenutzen, wareMit } from '../tischware.js';
import { leseBemalung, pruefeBemalung } from '../bemalung.js';
import {
  type AuthDeps,
  anonymizeAccount,
  login,
  logout,
  register,
  requestPasswordReset,
  requestVerification,
  resetPassword,
  sessionFromToken,
  verifyEmail,
  GAST_NAME_MAX,
  GAST_NAME_MIN,
  gastKonto,
  gastSichern,
} from '../auth/service.js';
// Eigene Zeile statt in der Liste darueber: Bestaetigung, Reset und
// Mail-Diagnose (23.09.2026) kamen parallel zu anderen Anmeldewegen dazu.
import { createSession } from '../auth/service.js';
import { loeschCodeEinloesen, loeschCodeSenden, loeschWeg, wortBestaetigt } from '../auth/loeschen.js';
import { mailProbe } from '../mail/probe.js';
import type { Schluesselquelle } from '../auth/idtoken.js';
import type { NonceSpeicher } from '../auth/nonce.js';
import { anbieterRouten } from './anbieter-routen.js';
import { pcAnmeldungRouten } from './pc-anmeldung-routen.js';
import { type AppVerknuepfung, appVerknuepfungRouten } from './app-verknuepfung.js';
import { zugangsschutz } from './zugangsschutz.js';
import { blockiertZwischen, hatBlockiert, meldenRouten } from './melden-routen.js';
import { anfrageMitCode, eigenerFreundescode } from '../social/freundescode.js';
import { partykisteRouten } from './partykiste-routen.js';
import { lernpfadRouten } from './lernpfad-routen.js';
import { browortRouten } from './browort-routen.js';
import { tanksRouten } from './brotanks-routen.js';
import { buildingRouten } from './building-routen.js';
import { flyingbroRouten } from './flyingbro-routen.js';
import { manufakturRouten } from './manufaktur-routen.js';
import { brosiedlerRouten } from './brosiedler-routen.js';
import { kartPokalRouten } from './kart-pokal-routen.js';
import { cupRouten } from './cup-routen.js';
import { cupHausspielerAn } from '../cup-hausspieler.js';
import { tarnnameRouten } from './tarnname-routen.js';
import { browortKurz, browortProfil } from '../browort/dienst.js';
import { herkunftRouten } from './herkunft-routen.js';
import { statistikRouten } from './statistik-routen.js';
import { analyseRouten } from './analyse-routen.js';
import { teamRouten } from './team-routen.js';
import { direktkontoZaehlen, gastkontoZaehlen } from '../herkunft.js';
import { zaehle, zaehleFuer } from '../statistik.js';
import { lernserieKurz } from '../lernpfad.js';
import { pushRouten } from './push-routen.js';
import { bockRouten } from './bock-routen.js';
import { gruppenRouten } from './gruppe-routen.js';
import type { ArenaReservieren, GruppenDienst } from '../gruppe/dienst.js';
import type { BockDienst } from '../bock/dienst.js';
import type { PushAnlaesse } from '../push/anlaesse.js';
import { verifyPassword } from '../auth/secrets.js';
import {
  berlinToday,
  birthdayRewardClaimable,
  daysUntilBirthday,
  isBirthdayToday,
} from '../birthday.js';
import { CARD_BACKS, CARD_DECKS, DEFAULT_CARD_BACK, DEFAULT_CARD_DECK, standardBlatt } from '../decks.js';
import { leiterUm, stufenstand } from '../level.js';
import { entitlementsFor } from '../entitlements.js';
import { WAEHRUNGEN, sichtbarerStand } from '../waehrung.js';
import { GEBURTSTAGS_OUTFIT, SLOTS, istSlot, schenken, stueckMit } from '../kosmetik.js';
import { anziehen, getragenVon, guthabenpaketWaehrung, JETONPAKETE, kaufen, paketKaufen, shopFuer } from '../shop.js';
import { angebotKaufen, paketWaehrung, startgeschenkHolen } from '../angebote.js';
import { offeneTruhen, truheKaufen, truheOeffnen, truhenFuer } from '../truhen.js';
import {
  bereiteKisten,
  jokerEinsetzen,
  kisteAbkuerzen,
  kisteAufschliessen,
  kisteKaufen,
  kisteOeffnen,
  kistenFuer,
  stufenKisteOeffnen,
  tagesKisteOeffnen,
  teileAuffuellen,
  istKaufArt,
} from '../kisten-dienst.js';
import { boostEinsetzen } from '../boosts-einsetzen.js';
import { aufgabeAbholen, aufgabenFuer, offeneBelohnungen } from '../quests.js';
import { offeneWegBelohnungen, wegFuer, wegHolen, wegKisteHolen } from '../trophaeenweg.js';
import { runnerCashout, runnerLauf, runnerRangliste, runnerTagesstand } from '../runner.js';
import { TABLE_SCENES, DEFAULT_TABLE_SCENE } from '../scenes.js';
import {
  appRegeln,
  appZaehmt,
  isPlayable,
  registry,
  requireModule,
  requireSpielbar,
  spielbarAuf,
  freigabeAuf,
  plattformErlaubt,
  spieleFuer,
  abstimmModiFuer,
  taugtFuerApp,
  type Plattform,
} from '../games/registry.js';
import { ALLES, FUNKTIONEN, imUmfang, umfangFuerClient, type Funktion, type Umfang } from '../umfang.js';
import { SPRACHEN } from '../sprache.js';
import { KALENDER_OHNE_MODUL, kalenderErlaubt, kalenderFrei, kalenderGilt, kalenderProbe, kalenderSicht, probeKonten, probeTagAus } from '../kalender.js';
import { KALENDER_BELOHNUNG, arenaSiegMerken, belohnungAbholen, belohnungen } from '../kalender-belohnung.js';
import {
  acceptFriendship,
  listFriendships,
  playerProfile,
  removeFriendship,
  requestFriendship,
  searchPlayers,
} from '../social/service.js';
import type { AdminListe } from '../admin.js';
import { TischEinladungen, pruefeTischEinladung } from '../tables/tischeinladung.js';
import {
  CRESTS,
  MOTTO_MAX,
  NAME_MAX,
  NAME_MIN,
  acceptJoinRequest,
  cancelJoinRequest,
  clubDetail,
  clubsFor,
  createClub,
  joinClub,
  kickMember,
  leaveClub,
  listClubs,
  pendingRequestsOf,
  rejectJoinRequest,
  releaseClubMemberships,
  requireClubMember,
  setMemberRole,
  updateClub,
} from '../clubs/service.js';
import {
  MAX_LAENGE,
  deleteMessage,
  listMessages,
  postMessage,
} from '../clubs/chat.js';
import {
  acceptWar,
  cancelWar,
  challengeWar,
  searchWar,
  warState,
} from '../clubs/war.js';
import { overallRanking, rankingForGame } from '../rankings/service.js';
import { bestenlisteFuer, eigeneBestleistungen, istInhaltId } from '../bestleistung.js';
import { lies, nimmAuf, uebersicht } from '../diagnose.js';
import {
  GURT_MAX,
  MELDUNG_MAX,
  merkeGesehen,
  sammlungVon,
  setzeGurt,
  setzeZufall,
  zufallVon,
} from '../sammlung.js';
import { istEchtesBild } from '../bilder.js';
import {
  BILD_MAX_ZEICHEN,
  OFFEN_MAX,
  TITEL_MAX,
  aendern,
  anzahlOffen,
  bildVon,
  einreichen,
  freieKennungen,
  freieMotive,
  freieNamen,
  freigeben,
  loeschen,
  offeneVon,
  offeneVorschlaege,
  toneKennungen,
  tonVon,
} from '../memes.js';
import { TON_MAX_ZEICHEN } from '../toene.js';
import {
  activeTableFor,
  createTable,
  joinTable,
  leaveLobby,
  listRuleSets,
  listTables,
  saveRuleSet,
  tableRules,
  tableWithSeats,
  tischPerCode,
  istKiTisch,
  verlasseKiTisch,
} from '../tables/service.js';
import {
  anfrageStand,
  brauchtZusage,
  entscheide,
  gastgeberVon,
  offeneAnfragen,
  stelleAnfrage,
  zieheAnfrageZurueck,
} from '../tables/anfragen.js';
import { rundenFuer, rundenWahl, type Vermittlung } from '../suche/vermittlung.js';
import type { Suchstand } from '../suche/schlange.js';
import type { PartyRuntime } from '../runtime/party.js';
import { schnellspielRouten } from './schnellspiel-routen.js';
import { type ArenaWartende, sichtbarImUmfang, vorliebenFuer } from '../schnellspiel.js';
import { zuletztFuer } from '../zuletzt.js';

export const SESSION_COOKIE = 'brauweg_session';

/**
 * Herkunft der iOS-Huelle.
 *
 * Die App laedt den Client aus dem eigenen Paket, ausgeliefert unter
 * `brauweg://app`. Fuer den Server ist das eine fremde Herkunft: Das
 * Sitzungs-Cookie waere ein Drittanbieter-Cookie, und WebKit verwirft die.
 * Deshalb bekommt die App ihr Sitzungstoken einmal beim Anmelden in die Hand
 * und schickt es danach selbst mit - im `Authorization`-Kopf, am WebSocket
 * als Unterprotokoll.
 *
 * Dass das Token ueberhaupt herausgegeben wird, haengt an genau dieser
 * Herkunft. Eine Kopfzeile koennte sich jede Seite selbst setzen; die
 * Herkunft setzt der Browser, und faelschen kann sie niemand von einer
 * Webseite aus. Fuer den Browser bleibt es deshalb beim HttpOnly-Cookie,
 * das kein Skript je zu sehen bekommt.
 */
export const APP_ORIGIN = 'brauweg://app';

/**
 * Profilbilder, Meme-Motive und ihre Toene darf auch die App laden.
 *
 * Helmet setzt auf jede Antwort `Cross-Origin-Resource-Policy: same-origin`.
 * Im Browser merkt das niemand, der Client liegt auf derselben Herkunft. Die
 * App aber laedt `<img src="https://www.brauweg-spielen.de/api/avatars/…">`
 * aus `brauweg://app` — und WebKit verwirft das Bild dann stumm, obwohl es
 * mit 200 ankommt. Die Dateien sind ohnehin oeffentlich (ohne Anmeldung
 * abrufbar), die Freigabe verraet also nichts.
 */
const BILD_FUER_ALLE = 'cross-origin';

/**
 * Herkunft der Android-Huelle (apps/android).
 *
 * Nicht `brauweg://app` wie unter iOS, und das ist kein Versehen: Der
 * Android-WebView kennt keine eigenen Schemata als richtige Herkunft. Eine
 * Seite unter `brauweg://…` bekaeme dort die Herkunft `null` — ohne
 * localStorage, und jeder Abruf ginge mit `Origin: null` hinaus, was jede
 * beliebige Sandbox-Seite genauso schicken kann. Google sieht fuer gebuendelte
 * Inhalte deshalb `WebViewAssetLoader` unter genau dieser Adresse vor. Sie
 * gehoert Google und liefert nie eine Webseite aus; faelschen kann sie also
 * keine Seite im Browser — dieselbe Eigenschaft, derentwegen der Server das
 * Token an `brauweg://app` herausgibt.
 */
export const APP_ORIGIN_ANDROID = 'https://appassets.androidplatform.net';

/** Alle Herkuenfte der App: iOS und Android. */
export const APP_ORIGINS: readonly string[] = [APP_ORIGIN, APP_ORIGIN_ANDROID];

/** Kommt diese Herkunft aus der App? */
export function istAppHerkunft(origin: string | undefined): boolean {
  return origin !== undefined && APP_ORIGINS.includes(origin);
}

/**
 * Webseite oder App — fuer die Freigabe je Spiel (`FREIGABE` in
 * games/registry.ts).
 *
 * Hier genuegt die Herkunft, obwohl eine Kopfzeile von einem eigenen
 * Programm aus beliebig zu setzen ist: Die Freigabe ist eine
 * Produktentscheidung, kein Schutz. Wer sich mit einem Werkzeug als App
 * ausgibt, sieht die App-Auswahl — und wer sich als Webseite ausgibt, die
 * der Webseite, die ohnehin jeder oeffnen kann.
 */
export function plattformVon(request: FastifyRequest): Plattform {
  return request.headers.origin === APP_ORIGIN_ANDROID ? 'android' : request.headers.origin === APP_ORIGIN ? 'app' : 'web';
}

/**
 * Welche Routen zu welcher Funktion des Umfangs gehoeren (src/umfang.ts).
 *
 * Gegen das Routenmuster, wie Fastify es meldet (`/api/clubs/:clubId/war`),
 * nicht gegen die Adresse: Eine Kennung in der Adresse kann aussehen wie
 * ein Pfadteil, ein Muster nicht. Die Spiele der Registry stehen hier nicht —
 * die sperrt `requireSpielbar` an jedem Tisch-Einstieg, ihre Nebenrouten
 * `SPIEL_ZU_ROUTE` darunter.
 *
 * Die dritte Angabe ist die Methode, wo das Muster allein zu viel traefe:
 * Das Profilbild geht ueber `PATCH /api/me`, und `GET /api/me` ist der
 * Ladeweg jedes Bildschirms.
 *
 * Bezahlen mit Edelsteinen (`shop`) steht nicht hier, weil es dieselbe
 * Kaufroute ist wie das Bezahlen mit Muenzen — das sperrt der Kaufweg selbst.
 */
export const FUNKTION_ZU_ROUTE: readonly (readonly [Funktion, RegExp, string?])[] = [
  ['kartenmanufaktur', /^\/api\/manufaktur(\/|$)/],
  ['browort', /^\/api\/browort(\/|$)/],
  ['clanwort', /^\/api\/clanwort(\/|$)/],
  ['lernpfad', /^\/api\/lernpfad(\/|$)/],
  ['prosubway', /^\/api\/runner(\/|$)/],
  ['flyingbro', /^\/api\/flyingbro(\/|$)/],
  ['brosiedler', /^\/api\/brosiedler(\/|$)/],
  ['clankrieg', /^\/api\/clubs\/:clubId\/war(\/|$)/],
  ['clanchat', /^\/api\/clubs\/:clubId\/messages(\/|$)/],
  ['shop', /^\/api\/shop\/(pakete|truhen|startgeschenk)(\/|$)/],
  ['abstimmung', /^\/api\/games\/:gameId\/vote$/],
  ['profilbild', /^\/api\/me$/, 'PATCH'],
  ['figur', /^\/api\/me\/figur$/],
  ['geburtstag', /^\/api\/me\/birthday-reward$/],
  ['startseite-gruppe', /^\/api\/gruppe(\/|$)/],
  ['kisten', /^\/api\/kisten(\/|$)/],
];

/**
 * Nebenrouten eines Spiels, die keine Spielkennung im Pfad tragen. Was ein
 * `:gameId` hat (Ranglisten, Bestleistungen, Vorgaben, Aussehen), prueft der
 * Haken unten ohnehin an der Kennung — hier steht nur, was er daran nicht
 * erkennt.
 *
 * Die Uebungsrunde des Lernpfads gehoert zu Doppelkopf, nicht zum Lernpfad:
 * Sie legt einen Doppelkopf-Tisch an, und ohne Doppelkopf im Umfang gaebe es
 * sonst genau einen Weg an einen Tisch des Spiels.
 *
 * Bewusst NICHT hier: die Partykiste-Meldung (`/api/partykiste/meldung`) und
 * die Feldherr-Diagnose. Beide gehoeren zu einer laufenden Partie, und die
 * stirbt nicht am Umfang (siehe den Beitritt in test/umfang.test.ts) — wer
 * dort einen Text melden will, soll es koennen.
 */
export const SPIEL_ZU_ROUTE: readonly (readonly [GameId, RegExp])[] = [
  ['mememory', /^\/api\/mememory(\/|$)/],
  ['doppelkopf', /^\/api\/lernpfad\/uebung$/],
];

export interface AppDeps {
  readonly db: Db;
  readonly auth: AuthDeps;
  readonly runtime: PartyRuntime;
  /**
   * Die Mitspielersuche. Fehlt sie, antworten die Suchrouten mit 404 — der
   * Server laeuft trotzdem, und ein Test, der die Suche nicht braucht, muss
   * sie nicht aufbauen.
   */
  readonly vermittlung?: Vermittlung;
  /**
   * Quick-Play (src/schnellspiel.ts): wie viele Menschen in den Online-Lobbys
   * der Arenen warten. Die Gateways entstehen erst nach `listen`, deshalb ein
   * Rueckruf statt der Objekte (index.ts). Fehlt er, zaehlen die Arenen null.
   */
  readonly arenaWartende?: ArenaWartende;
  /** Nur Tests: fester Zufall fuer Quick-Play (Schritt 4 und Gleichstaende). */
  readonly schnellspielZufall?: (n: number) => number;
  /** BroweG-Bock; fehlt er, baut `bockRouten` ihn selbst (Proben setzen eigene Fristen). */
  readonly bock?: BockDienst;
  /** Die Gruppe der neuen Startseite; fehlt sie, baut `gruppenRouten` sie selbst. */
  readonly gruppe?: GruppenDienst;
  readonly arenaReservieren?: ArenaReservieren;
  /** Bro Ice Clash: Hat der Sitz hinter Raumcode und Schlüssel gewonnen? Fehlt er (Tests), gewinnt niemand. */
  readonly arenaSieg?: (code: string, token: string) => boolean;
  readonly cookieSecure: boolean;
  readonly sessionTtlDays: number;
  /** Verzeichnis des gebauten Clients. Fehlt es, liefert der Server nur die API. */
  readonly clientDir?: string;
  /**
   * Welche Ausgabe hier laeuft. Geht nur zur Kennzeichnung an den Client —
   * Rechte haengen am Konto, nicht an der Umgebung.
   */
  readonly stage?: 'production' | 'staging' | 'development';
  /**
   * Was diese Ausgabe anbietet (`UMFANG`, src/umfang.ts). Fehlt es, ist
   * alles an — wie auf `staging` und in jedem Test, der es nicht setzt.
   */
  readonly umfang?: Umfang;
  /**
   * Universal Links und App Links fuer `/beitritt/*` (app-verknuepfung.ts).
   * Fehlt es, liefert der Server beide Dateien nicht aus.
   */
  readonly appVerknuepfung?: AppVerknuepfung;
  /**
   * Schluessel fuer den Abruf der Feldherr-Mitschnitte, aus
   * `DIAGNOSE_SCHLUESSEL`. Fehlt er, geht der Abruf ausschliesslich ueber
   * ein angemeldetes Testkonto — was der uebliche Weg ist. Der Schluessel
   * ist fuer den Fall gedacht, dass auf einer Ausgabe kein Testkonto
   * eingerichtet ist und man trotzdem an die Daten muss.
   */
  readonly diagnoseSchluessel?: string | null;
  /**
   * Schluessel fuer die Auswertung der Werbelinks (`HERKUNFT_SCHLUESSEL`,
   * src/herkunft.ts). Fehlt er, ist `/api/herkunft/auswertung` zu.
   */
  readonly herkunftSchluessel?: string | null;
  /** Schluessel fuer die Team-Schnittstelle des brotool (`TEAM_SCHLUESSEL`, http/team-routen.ts). */
  readonly teamSchluessel?: string | null;
  /**
   * OAuth-Client-ID fuer "Mit Google anmelden" (GOOGLE_CLIENT_ID). Fehlt
   * sie, gibt es den Knopf nicht — der Rest der Anmeldung laeuft unveraendert.
   */
  readonly googleClientId?: string | null;
  /** iOS-Client-ID (GOOGLE_IOS_CLIENT_ID) — `aud` der Google-Anmeldung aus der App. */
  readonly googleIosClientId?: string | null;
  /**
   * "Mit Apple anmelden": Services ID (APPLE_CLIENT_ID) und die bei Apple
   * eingetragene Return-URL. Fehlt eins davon, gibt es den Knopf nicht.
   */
  readonly appleClientId?: string | null;
  /** Bundle-ID der iOS-App (APPLE_APP_ID) — `aud` der nativen Apple-Anmeldung. */
  readonly appleAppId?: string | null;
  readonly appleRedirectUri?: string | null;
  /** Inhalt der Apple-Domain-Nachweisdatei (APPLE_DOMAIN_ASSOCIATION), falls verlangt. */
  readonly appleDomainVerknuepfung?: string | null;
  /** Nur Tests: eigene Schluessel statt Googles und Apples JWKS. */
  readonly anbieterSchluessel?: {
    readonly google?: Schluesselquelle;
    readonly apple?: Schluesselquelle;
  };
  /** Nur Tests: ein Nonce-Speicher, in den der Test selbst hineinsieht. */
  readonly anbieterNonces?: NonceSpeicher;
  /** Ziel-URL des bro-server-Endpunkts fuers Feedback-Widget, siehe config.ts. */
  readonly feedbackZielUrl?: string | null;
  /** `name:passwort` fuer den Zugangsschutz von staging (STAGING_ZUGANG, http/zugangsschutz.ts). */
  readonly stagingZugang?: string | null;
  /** Bearer-Schluessel fuer obige URL. */
  readonly feedbackZielToken?: string | null;
  /**
   * Push-Mitteilungen (docs/PUSH.md). Fehlt es, gibt es die Routen trotzdem
   * — nur der Anlass "Einladung angenommen" entfaellt.
   */
  readonly push?: PushAnlaesse;
  /**
   * Broweg-Admins (admin.ts). Gesetzt nur, wo die verdeckte Vertretung an
   * ist (`ADMIN_VERTRETUNG`) — dann sagt `/api/me` dem Client, ob er den
   * Knopf „Bot uebernimmt" zeigen soll. Fehlt es, ist niemand Admin.
   */
  readonly admins?: Pick<AdminListe, 'istAdmin' | 'loeseCodeEin'>;
}

/**
 * Zulaessige Spielkennungen an der HTTP-Grenze — aus der Registrierung
 * abgeleitet, nicht abgeschrieben.
 *
 * Bis zum 18.09.2026 stand hier eine von Hand gepflegte Liste. Sie war die
 * ZWEITE Stelle im Server, die konkrete Spiele kannte (registry.ts sagt von
 * sich, die einzige zu sein), und genau das ist passiert, was bei zwei Listen
 * passiert: Die Partykiste stand in der Registrierung, hier nicht — und in
 * der Produktion antworteten `GET /api/tables` und `POST /api/tables` fuer
 * das neue Spiel mit 400. Alle 1.536 Tests waren gruen, weil keiner die
 * HTTP-Grenze fuer JEDES registrierte Spiel abklopft. Das tut jetzt
 * `spielkennungen.test.ts`; die Ableitung hier macht den Fehler ohnehin
 * unmoeglich.
 *
 * Auch die Vorschau-Spiele stehen drin: Man kann fuer sie abstimmen und ihre
 * Tischliste abfragen (leer), nur starten geht nicht — das prueft
 * `requireModule`, nicht dieses Schema.
 */
const SPIELKENNUNGEN = registry.all().map((meta) => meta.id);
const gameIdSchema = z.enum(SPIELKENNUNGEN as [GameId, ...GameId[]]);
export { gameIdSchema };

const registerSchema = z.object({
  email: z.string().email(),
  // Kurze Passwoerter sind das haeufigste Einfallstor. Zwoelf Zeichen ohne
  // Zeichenklassen-Zwang ist die heute empfohlene Vorgabe.
  password: z.string().min(12).max(200),
  displayName: z.string().min(2).max(30),
  /** Seit der Oeffnung optional; ein mitgeschickter Code wird weiter geprueft. */
  inviteCode: z.string().min(1).optional(),
  /** Kalendertag YYYY-MM-DD — Mindestalter prueft der Auth-Service. */
  birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /**
   * Kennung aus `?q=` (src/herkunft.ts), wie beim Gastkonto. Ungueltig
   * heisst: ohne Herkunft anlegen, nicht abweisen.
   */
  herkunft: z.string().max(100).optional(),
});

/**
 * Portion eines Feldherr-Mitschnitts.
 *
 * Bewusst duenn: Geprueft wird nur, was der Server selbst braucht (Tisch,
 * Sitz, Anlass, Startindex). Der ganze Rumpf wird unveraendert abgelegt —
 * ein Schema ueber den Inhalt hiesse, dass jeder neue Verdacht erst eine
 * Migration braucht, waehrend der Fehler weiter unbeobachtet auftritt. Die
 * Groesse begrenzt BODY_LIMIT, die Haeufigkeit die Ratengrenze.
 */
const diagnoseSchema = z.object({
  grund: z.string().min(1).max(40),
  /** Index des ersten mitgeschickten Ereignisses; Luecken werden so sichtbar. */
  ab: z.number().int().min(0).max(50_000_000).optional(),
  kopf: z.object({
    tisch: z.string().max(64).optional(),
    /** -1 ist der Zuschauer; er zeichnet mit, sitzt aber nicht. */
    sitz: z.number().int().min(-1).max(11),
  }),
  ereignisse: z.array(z.unknown()).max(4000).optional(),
});

const createTableSchema = z.object({
  gameId: gameIdSchema,
  name: z.string().min(1).max(60).optional(),
  /*
   * Weggelassen heisst: der Regelsatz des Moduls (`defaultConfig()`, siehe
   * `createTable`). Ausdruecklich `.optional()` und nicht bloss `z.unknown()`,
   * obwohl beides dasselbe parst — hier liest man die Absicht.
   */
  config: z.unknown().optional(),
  /*
   * Zwoelf seit der Partykiste. Die Grenze ist die der PLATTFORM, nicht die
   * eines Spiels: Was ein einzelnes Spiel vertraegt, sagt sein `seatCounts`,
   * und `createTable` prueft die Sitzzahl ohnehin noch einmal gegen das Modul.
   * Diese Zahl ist nur der grobe Riegel gegen Unsinn von aussen — sie stand
   * auf 8, weil es kein Spiel mit mehr Sitzen gab, nicht weil die 8 irgendwo
   * eine Bedeutung haette.
   */
  seats: z.number().int().min(1).max(12),
  rounds: z.number().int().min(1).max(100),
  visibility: z.enum(['public', 'on_request', 'club_only']).optional(),
  clubId: z.string().uuid().optional(),
  fillWithBots: z.boolean().optional(),
  botLevel: z.enum(['anfaenger', 'standard', 'experte', 'genie']).optional(),
});

/**
 * Grenzen gegen Missbrauch.
 *
 * Ohne sie steht jede Anmeldung offen zum Durchprobieren, jede Mailadresse
 * zum Zuschuetten und jeder Endpunkt zum Fluten. Die Zahlen sind so gewaehlt,
 * dass ein Mensch sie im Alltag nie erreicht.
 */
/**
 * Anmelden, Registrieren, Mails anfordern.
 *
 * 30 Versuche je Viertelstunde: Ein ganzer Verein sitzt oft hinter einer
 * einzigen Adresse und muss sich reihum anmelden koennen. Zum Durchprobieren
 * von Passwoertern reicht es trotzdem nicht - zwei Versuche pro Minute, jeder
 * mit Argon2 belegt.
 */
const LIMIT_AUTH = { max: 30, timeWindow: '15 minutes' };
const LIMIT_SCHREIBEN = { max: 60, timeWindow: '1 minute' };
const LIMIT_ALLGEMEIN = { max: 300, timeWindow: '1 minute' };

/**
 * Grenze fuer den Feedback-Screenshot (JPEG, im Client komprimiert) — deutlich
 * groesser als BODY_LIMIT unten, deshalb bekommt die Route ihren eigenen
 * `bodyLimit`.
 */
const FEEDBACK_BILD_MAX_ZEICHEN = 3_000_000;
const FEEDBACK_BODY_LIMIT = 3_200_000;

/**
 * Rumpfgrenze: Der groesste erlaubte Rumpf ist ein Bild (~60 kB) — das
 * Profilbild oder ein eingereichtes Mememory-Motiv. Beide werden im Browser
 * verkleinert; die Grenze hier ist der Riegel, falls das umgangen wird.
 */
const BODY_LIMIT = 128 * 1024;

/**
 * Wie eine Anfrage im Log heisst: Methode plus Routen-Muster (`/api/tables/code/:code`),
 * nie die URL mit Werten. Ohne Route (404-Weg) nur ein Platzhalter.
 */
/**
 * Anmelde-Routen → Vorgang fuer `anmelde_huerde` (11.12.2026). Nur diese
 * Muster zaehlen: Eine Huerde ist, was einen Neuen vor dem ersten Spiel
 * aufhaelt — nicht jeder 4xx der Plattform.
 */
const ANMELDE_VORGAENGE: Readonly<Record<string, string>> = {
  '/api/auth/register': 'registrieren',
  '/api/auth/verify': 'bestaetigen',
  '/api/auth/verification/resend': 'mail_neu',
  '/api/auth/login': 'login',
  '/api/auth/gast': 'gast',
  '/api/auth/gast/sichern': 'gast_sichern',
  '/api/auth/reset-request': 'passwort_vergessen',
  '/api/auth/reset': 'passwort_neu',
  '/api/auth/google': 'google',
  '/api/auth/apple': 'apple',
  '/api/auth/anbieter/abschliessen': 'anbieter_abschluss',
};

/**
 * Zaehlt eine abgelehnte Anmeldung — welcher Vorgang, welcher Code. Der Code
 * kommt aus errors.ts bzw. ist eine der drei festen Klassen unten, also nie
 * Freitext. Am 11.12.2026 hing jemand dreimal an `tokenInvalid` und viermal
 * an `emailNotVerified`; gesehen hat das nur, wer die Railway-Zugriffe las.
 */
function huerdeZaehlen(request: FastifyRequest, error: unknown): void {
  try {
    const vorgang = ANMELDE_VORGAENGE[routenMuster(request)];
    if (!vorgang) return;
    let code: string;
    if (error instanceof AppError) code = error.code;
    else if (error instanceof ZodError) code = 'invalidInput';
    else if ((error as { statusCode?: number }).statusCode === 429) code = 'tooManyRequests';
    else code = 'sonstiges';
    // Codes sind camelCase-Konstanten; was anders aussieht, ist keine.
    if (!/^[a-zA-Z_]{1,40}$/.test(code)) code = 'sonstiges';
    zaehle('anmelde_huerde', { modus: vorgang, ergebnis: code });
  } catch {
    /* eine Zaehlung darf keine Fehlerantwort verhindern */
  }
}

export function routenMuster(request: FastifyRequest): string {
  return request.routeOptions?.url ?? '(ohne Route)';
}

/** Steht dieses Feld im Rumpf — auch wenn es `null` ist? */
const hatFeld = (rumpf: unknown, feld: string): boolean =>
  typeof rumpf === 'object' && rumpf !== null && feld in rumpf;

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: false, bodyLimit: BODY_LIMIT });
  const umfang = deps.umfang ?? ALLES;
  const tischEinladungen = new TischEinladungen();
  await app.register(cookie);

  // Sicherheits-Kopfzeilen. Ohne frame-ancestors laesst sich die Seite in
  // einen fremden Rahmen setzen und per Clickjacking bedienen; ohne CSP wird
  // aus jedem kuenftigen XSS sofort eine Sitzungsuebernahme.
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        /**
         * Anmeldung mit Google und Apple — so eng, wie die Anbieter es zulassen.
         *
         * Google (GIS-Knopf): Das Skript kommt von /gsi/client, der Knopf ist
         * ein iframe unter /gsi/, seine Schrift liegt unter /gsi/style, und
         * die Bibliothek funkt nach /gsi/. Genau diese Pfade nennt Googles
         * Einrichtungsanleitung; bis zum 23.09.2026 stand hier die ganze
         * Herkunft accounts.google.com.
         *
         * Apple: nur das SDK-Skript. Im Popup-Modus oeffnet es ein eigenes
         * Fenster auf appleid.apple.com (ein Fenster ist keine Frage der
         * Richtlinie) und bekommt die Antwort per postMessage — kein iframe,
         * kein fetch. appleid.apple.com steht deshalb bewusst NIRGENDS hier;
         * wer auf den Umleitungsmodus umstellt, braucht es auch dann nicht,
         * weil eine Seitennavigation keine CSP-Frage ist.
         *
         * Auf dem Entwicklungsserver faellt ein fehlender Eintrag nie auf,
         * Vite setzt keine Richtlinie (dieselbe Falle wie beim Runner-Worker).
         *
         * `'unsafe-eval'` fehlt mit Absicht. Die Kartenmanufaktur (PixiJS v8)
         * wollte `new Function` und blieb deshalb im Web schwarz; geloest ist
         * das im Client ueber `pixi.js/unsafe-eval` (Szene.ts), nicht hier.
         * Wer eine Bibliothek einbaut, die eval verlangt, sucht zuerst deren
         * Weg ohne eval — `test/anmeldung-anbieter.test.ts` haelt die
         * Kopfzeile fest.
         *
         * `'wasm-unsafe-eval'` steht dagegen drin: Es erlaubt NUR das
         * Uebersetzen von WebAssembly, kein `eval`/`new Function` auf Text.
         * Flying Bro (`@dimforge/rapier2d-compat`) startet WebAssembly; ohne
         * den Eintrag blockte der Browser es, und der Bildschirm blieb
         * endlos auf "Laedt" (Vite setzt keine CSP, lokal fiel es nie auf).
         */
        scriptSrc: [
          "'self'",
          "'wasm-unsafe-eval'",
          'https://accounts.google.com/gsi/client',
          'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/',
        ],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com/gsi/style'],
        frameSrc: ['https://accounts.google.com/gsi/'],
        /**
         * `blob:` ist fuer die 3D-Figur noetig, und der Fehler war teuer zu
         * finden: Die Texturen stecken als JPEG **im** GLB. Der Lader von
         * three packt sie aus und laedt sie ueber eine `blob:`-Adresse — die
         * Richtlinie hat genau das geblockt. Ergebnis war ein schneeweisser
         * Pinguin, ohne dass an der Datei etwas falsch war: Sie kam mit 200
         * an, war gueltig, und `createImageBitmap` konnte sie von Hand auch
         * entpacken. Nur der Weg ueber `<img src="blob:…">` war zu.
         *
         * Auf dem Entwicklungsserver faellt das nie auf — dort gibt es diese
         * Kopfzeile gar nicht. **Was mit Bildern zu tun hat, gehoert am
         * ausgelieferten Stand geprueft.**
         *
         * `blob:` erlaubt nur Daten, die die Seite selbst erzeugt hat; es
         * oeffnet keine fremde Herkunft.
         */
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'"],
        /**
         * `blob:` gehoert dazu, und der Fehler war teuer.
         *
         * Der GLTF-Lader von three packt die Texturen aus dem GLB aus und
         * HOLT sie ueber eine `blob:`-Adresse — das ist ein `connect`, kein
         * `img`. Ohne diesen Eintrag blieb der Ritter in der 3D-Ansicht
         * ohne Textur, mit "Refused to connect" in der Konsole. Auf dem
         * Entwicklungsserver faellt das nie auf: Dort liefert Vite aus, und
         * Vite setzt gar keine Inhaltsrichtlinie.
         */
        connectSrc: ["'self'", 'ws:', 'wss:', 'blob:', 'https://accounts.google.com/gsi/'],
        /**
         * DER Fehler, der Feldherr auf Produktion strittig gemacht hat —
         * und der in keiner Testfassung auftrat.
         *
         * Der Spielkern haelt den verdeckten Tab mit einem Web Worker am
         * Leben (`anbindung-fuss.js`): Dort feuert requestAnimationFrame
         * nicht, und ohne Antrieb steht der Kern still, pulst nicht mehr,
         * und die Partie friert auf BEIDEN Geraeten ein. Am Handy passiert
         * das bei jedem kurzen Blick woandershin.
         *
         * Der Worker entsteht aus einem Blob. Ohne `worker-src` faellt der
         * Browser auf `script-src` zurueck, und dort steht nur `'self'` —
         * der Worker wurde also auf JEDER Ausgabe blockiert, die den Client
         * ueber diesen Server ausliefert (Produktion und Staging), aber auf
         * KEINER Entwicklungsfassung, weil Vite keine Richtlinie setzt.
         * Genau das erklaert "in den Testversionen passiert es nie".
         *
         * Und es faellt nicht als Ausnahme auf: Ein verbotener Worker wirft
         * beim Erzeugen NICHT. `new Worker` liefert ein Objekt zurueck, das
         * schweigt; der Versuch/Fange-Zweig im Kern lief also nie.
         *
         * `blob:` heisst hier ausschliesslich "von dieser Seite selbst
         * erzeugt" — es oeffnet keine fremde Herkunft.
         */
        workerSrc: ["'self'", 'blob:'],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    // Die Seite laeuft ausschliesslich ueber HTTPS.
    hsts: { maxAge: 31_536_000, includeSubDomains: true },
    crossOriginEmbedderPolicy: false,
    /**
     * Die Anbieter-Dialoge sind Popups, und beide melden ihr Ergebnis per
     * postMessage an das oeffnende Fenster zurueck. Helmets Vorgabe
     * `same-origin` kappt genau diese Verbindung: Das Popup verliert
     * `window.opener`, der Dialog bleibt leer oder schliesst sich ohne
     * Ergebnis. `same-origin-allow-popups` behaelt die Trennung gegen
     * fremde Fenster, die UNS oeffnen, und laesst nur unsere eigenen Popups
     * zurueckfunken — so verlangen es Google und Apple.
     */
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    /**
     * Helmets Vorgabe `no-referrer` laesst Googles Knopf-iframe nicht
     * erkennen, von welcher Seite er geladen wird — er meldet dann "origin
     * not allowed", obwohl der Ursprung eingetragen ist. Google empfiehlt
     * `strict-origin-when-cross-origin`: Fremde Herkuenfte sehen nur den
     * Ursprung (https://www.brauweg-spielen.de), nie Pfad oder Suchteil —
     * ein Einladungscode in der Adresse bleibt also hier.
     */
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });

  /**
   * Herkunftsfreigabe - ausschliesslich fuer die iOS-Huelle.
   *
   * Der Browser bleibt same-origin (der Server liefert den Client selbst
   * aus), er braucht das hier nicht. Bewusst `credentials: false`: Die App
   * schickt ihr Token im Kopf, nicht als Cookie. Wer Cookies ueber die
   * Herkunftsgrenze erlaubt, oeffnet CSRF - genau das soll nicht passieren.
   */
  await app.register(cors, {
    origin: [...APP_ORIGINS],
    // PUT fehlte bis zum 22.10.2026: Der Browser auf der Webseite merkt das
    // nie (same-origin), die App aber scheitert schon an der Vorabfrage.
    // Getroffen hat es die Mitteilungs-Schalter („Das hat nicht geklappt")
    // und den Mememory-Gurt — jede Route mit `app.put` gehört hierher.
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    // `x-kalender-probe`: der Probetag des Kalenders, den nur Staging auswertet (src/kalender.ts).
    allowedHeaders: ['content-type', 'authorization', 'x-kalender-probe'],
    credentials: false,
    maxAge: 86_400,
  });

  // Nach CORS, damit die Vorabfrage der App beantwortet ist, bevor hier
  // jemand nach einem Passwort fragt — und vor allen Routen und Dateien.
  zugangsschutz(app, deps.stagingZugang ?? null, istAppHerkunft);

  /*
   * Probetag des Kalenders (src/kalender.ts): nie in der Produktion. Ohne
   * `stage` gilt Produktion — wer den Server ohne Angabe baut, bekommt den
   * Schalter nicht. Als Rueckruf-Haken und mit `run`, nicht `enterWith`: Nur
   * so gilt der Tag fuer genau diese Anfrage samt allem, was sie anstoesst.
   */
  if ((deps.stage ?? 'production') !== 'production') {
    const mitProbe = (request: FastifyRequest, _reply: FastifyReply, weiter: () => void): void => {
      const tag = probeTagAus(request.headers['x-kalender-probe']);
      if (tag === undefined) weiter();
      else kalenderProbe.run(tag, weiter);
    };
    app.addHook('onRequest', mitProbe);
    // Noch einmal nach dem Rumpf: Der wird ueber Ereignisse des Sockets gelesen,
    // und die laufen ausserhalb von `run` — bei POST und PUT waere der Tag sonst weg.
    app.addHook('preValidation', mitProbe);
  }

  /**
   * Ratengrenzen.
   *
   * Bewusst global: Nur so haengt die Grenze an einem onRequest-Haken und
   * gilt fuer alle Routen, unabhaengig davon, wann sie angemeldet wurden.
   * Ohne global griffe sie nur fuer Routen, die NACH dem Plugin entstehen -
   * und das waere hier keine einzige. Die Grundgrenze ist grosszuegig
   * (ein ganzer Verein hinter einer Adresse), die scharfen Werte stehen an
   * den einzelnen Routen.
   */
  // Vor den Routen: Das Plugin haengt seine Grenzen beim Anmelden JEDER
  // Route an. Wird es erst danach geladen, sieht es keine einzige - genau
  // deshalb muss hier gewartet werden.
  await app.register(rateLimit, {
    global: true,
    max: 1200,
    timeWindow: '1 minute',
    // Hinter Railways Proxy ist die echte Adresse die erste in x-forwarded-for.
    keyGenerator: (request) => {
      const weiter = request.headers['x-forwarded-for'];
      const kette = Array.isArray(weiter) ? weiter[0] : weiter;
      return (kette?.split(',')[0]?.trim() || request.ip) ?? 'unbekannt';
    },
  });

  /**
   * Ein leerer Rumpf mit `content-type: application/json` ist fuer Fastify ein
   * Fehler. Fuer die Aufrufe ohne Daten - beitreten, verlassen, abmelden,
   * abstimmen - ist er aber das Naheliegende, und jeder Client schickt den
   * Kopf frueher oder spaeter versehentlich mit. Statt daran zu scheitern,
   * wird er als "keine Daten" gelesen; ob das reicht, entscheidet danach das
   * Schema der jeweiligen Route.
   */
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (_request, body, done) => {
      const text = (body as string).trim();
      if (text === '') return done(null, undefined);
      try {
        done(null, JSON.parse(text));
      } catch (err) {
        // Ein roher SyntaxError traegt keinen Statuscode. Ohne ihn faellt er
        // in der Fehlerbehandlung an allen 4xx-Zweigen vorbei in den 500er -
        // samt console.error, das damit von gewoehnlichen Client-Fehlern
        // volllief. Mit 400 greift der bestehende Zweig, und der Aufrufer
        // bekommt 'invalidRequest' statt 'etwas ist schiefgelaufen'.
        (err as { statusCode?: number }).statusCode = 400;
        done(err as Error);
      }
    },
  );

  const setSession = (reply: FastifyReply, token: string): void => {
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: deps.cookieSecure,
      path: '/',
      maxAge: deps.sessionTtlDays * 24 * 3600,
    });
  };

  /**
   * Sitzungstoken einer Anfrage: erst das Cookie, dann der
   * `Authorization`-Kopf.
   *
   * Das Cookie bleibt der Weg des Browsers, weil es HttpOnly ist und ein
   * Skript es damit nie zu Gesicht bekommt. Den Kopf nutzt nur die
   * iOS-Huelle, die kein Cookie bekommen kann (siehe `APP_ORIGIN`).
   */
  const sessionToken = (request: FastifyRequest): string | undefined => {
    const ausCookie = request.cookies[SESSION_COOKIE];
    if (ausCookie) return ausCookie;

    const kopf = request.headers.authorization;
    if (!kopf) return undefined;
    const [art, wert] = kopf.split(' ');
    return art?.toLowerCase() === 'bearer' && wert ? wert : undefined;
  };

  /** Wirft, wenn niemand angemeldet ist. */
  const requireAccount = async (request: FastifyRequest): Promise<string> => {
    const session = await sessionFromToken(deps.db, sessionToken(request));
    if (!session) throw unauthorized();
    return session.accountId;
  };

  /**
   * Zugang zu den Mitschnitten (docs/FELDHERR-DIAGNOSE.md).
   *
   * Zwei Wege, und beide mit Absicht:
   *
   *   - **Angemeldetes Testkonto.** Der uebliche Weg. Das Merkmal kommt
   *     ausschliesslich aus `STAFF_EMAILS` beim Serverstart (siehe
   *     staff.ts) — es gibt keinen Endpunkt, ueber den man es sich selbst
   *     geben koennte.
   *   - **Schluessel im Kopf.** Fuer den Fall, dass auf einer Ausgabe kein
   *     Testkonto eingerichtet ist. Er kommt aus der Umgebung; ohne
   *     `DIAGNOSE_SCHLUESSEL` ist dieser Weg zu.
   *
   * Verglichen wird zeitgleich. Ein gewoehnliches `===` verraet ueber die
   * Laufzeit, wie viele Zeichen stimmen — bei einem Geheimnis, das im Kopf
   * jeder Anfrage steht, ist das kein theoretischer Einwand.
   */
  const requireAufsicht = async (request: FastifyRequest): Promise<void> => {
    const roh = request.headers['x-diagnose-schluessel'];
    const gereicht = Array.isArray(roh) ? roh[0] : roh;
    const erwartet = deps.diagnoseSchluessel;
    if (erwartet && gereicht) {
      const a = Buffer.from(gereicht);
      const b = Buffer.from(erwartet);
      if (a.length === b.length && timingSafeEqual(a, b)) return;
    }

    const accountId = await requireAccount(request);
    const [konto] = await deps.db
      .select({ isStaff: s.account.isStaff })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    if (!konto?.isStaff) throw forbidden('nurAufsicht');
  };

  /**
   * Funktionen ausserhalb des Umfangs sind auch am Server zu — nicht nur in
   * der Auswahl. Sonst kaeme ein alter App-Build, ein Lesezeichen oder ein
   * Aufruf von Hand doch an Browort oder den Clankrieg, obwohl die Ausgabe
   * sie nicht anbietet.
   *
   * Als EIN Haken ueber die Routenmuster statt einer Zeile je Route: Die
   * Liste unten ist die ganze Sperre auf einen Blick, und eine neue Route
   * unter `/api/browort/…` ist von selbst mitgesperrt. `preHandler`, damit
   * die Ratengrenze (onRequest) vorher zaehlt.
   *
   * Dasselbe fuer die Nebenrouten der Spiele: Ein ausgeblendetes Spiel hat
   * keine Rangliste, keine Bestleistungen und keine Mememory-Motive mehr,
   * auch nicht per direktem Aufruf. Geprueft wird nur der Umfang, nicht
   * `FREIGABE` — die Rangliste eines Spiels, das in der App auf „Bald" steht,
   * war dort schon immer lesbar. Das Spiel zuerst: Eine Abstimmung ueber ein
   * Spiel ausserhalb des Umfangs ist `gameNotPlayable`, wie bisher.
   */
  app.addHook('preHandler', async (request) => {
    // Der Dezember-Kalender sperrt in der App, was hinter keinem offenen
    // Tuerchen steht (src/kalender.ts) — auch wenn der Umfang sonst alles anbietet.
    const kalenderHier = kalenderGilt(umfang.kalender, plattformVon(request)) ? umfang.kalender : undefined;
    if (umfang.alles && !kalenderHier) return;
    const muster = request.routeOptions.url;
    if (!muster) return;
    const { gameId } = (request.params ?? {}) as { gameId?: unknown };
    // Bei offenem Tuerchen zaehlt der Umfang fuer Spiele nicht (freigabeAuf) — hier ebenso.
    const spielOk = (id: string): boolean => (kalenderHier ? kalenderErlaubt(kalenderHier, true, id, true) : imUmfang(umfang, id));
    if (typeof gameId === 'string' && !spielOk(gameId)) throw notFound('gameNotPlayable');
    for (const [spiel, route] of SPIEL_ZU_ROUTE) {
      if (route.test(muster) && !spielOk(spiel)) throw notFound('gameNotPlayable');
    }
    for (const [funktion, route, methode] of FUNKTION_ZU_ROUTE) {
      if (methode !== undefined && request.method !== methode) continue;
      // An derselben Route haengt die Sprache. Zu ist nur das Bild, sonst
      // liesse sich ohne `profilbild` im Umfang die Sprache nicht speichern.
      if (funktion === 'profilbild' && !hatFeld(request.body, 'avatar')) continue;
      if (route.test(muster) && (!imUmfang(umfang, funktion) || !kalenderErlaubt(kalenderHier, true, funktion, false))) {
        throw notFound('nichtImUmfang');
      }
    }
  });

  app.setErrorHandler((error, request, reply) => {
    huerdeZaehlen(request, error);
    if (error instanceof RuleSetInvalidError) {
      return reply
        .status(error.status)
        .send({ code: error.code, messageKey: error.messageKey, problems: error.problems });
    }
    if (error instanceof AppError) {
      return reply.status(error.status).send({ code: error.code, messageKey: error.messageKey });
    }
    // Zod wirft einen ZodError, keinen Fastify-Validierungsfehler. Ohne diesen
    // Zweig wurde jede fehlerhafte Eingabe zu einem 500 mit "etwas ist
    // schiefgelaufen" - eine Meldung, die weder dem Benutzer noch dem
    // Betreiber sagt, was los ist.
    if (error instanceof ZodError) {
      return reply.status(400).send({
        code: 'invalidInput',
        messageKey: 'error.invalidInput',
        fields: error.issues.map((issue) => issue.path.join('.')),
      });
    }
    if ((error as { validation?: unknown }).validation) {
      return reply.status(400).send({ code: 'invalidInput', messageKey: 'error.invalidInput' });
    }

    // Fastify wirft eigene Fehler mit Statuscode - fehlerhaftes JSON, zu
    // grosser Rumpf, leerer Rumpf bei gesetztem content-type. Sie hier
    // durchfallen zu lassen machte aus einem 400 einen 500 samt "etwas ist
    // schiefgelaufen", was weder stimmte noch weiterhalf.
    // Ratengrenze: eigener Schluessel, damit der Client sagen kann, was los
    // ist - 'ungueltige Anfrage' waere hier schlicht falsch.
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 429) {
      return reply
        .status(429)
        .send({ code: 'tooManyRequests', messageKey: 'error.tooManyRequests' });
    }
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return reply
        .status(status)
        .send({ code: 'invalidRequest', messageKey: 'error.invalidRequest' });
    }

    // Hierher kommt nur, was wirklich unerwartet ist. Es MUSS im Log landen,
    // sonst sucht man es spaeter vergeblich.
    //
    // Das Routen-Muster und nicht `request.url`: Die URL traegt Pfadparameter
    // (Beitrittscodes unter /api/tables/code/:code) und die Query (?q=,
    // ?search=) mit ins Betriebslog. Fuer die Fehlersuche reicht, welche
    // Route es war; der Fehler selbst steht daneben.
    // eslint-disable-next-line no-console
    console.error(`500 bei ${request.method} ${routenMuster(request)}:`, error);
    return reply.status(500).send({ code: 'internal', messageKey: 'error.internal' });
  });

  // -------------------------------------------------------------------------
  // Konten
  // -------------------------------------------------------------------------

  app.post('/api/auth/register', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const { herkunft, ...body } = registerSchema.parse(request.body);
    const { accountId, mailVersandt, bestaetigungNoetig } = await register(deps.auth, body);
    // Beim Anlegen, nicht erst beim Bestaetigen: Der Link aus der Mail oeffnet
    // eine neue Seite, und dort ist die Kennung laengst vergessen.
    if (herkunft !== undefined) await direktkontoZaehlen(deps.db, accountId, herkunft);
    const mailVersand = deps.auth.mailer.art;
    if (bestaetigungNoetig) {
      // Ohne Sitzung: Erst bestaetigen, dann anmelden. `mailVersandt` sagt dem
      // Client, ob er "Mail ist unterwegs" schreiben darf oder den neuen Link
      // anbieten muss.
      return reply.status(201).send({ ok: true, angemeldet: false, mailVersandt, mailVersand });
    }
    // Keine Bestaetigung verlangt (kein Versanddienst, siehe index.ts): dann
    // auch nicht so tun, als muesse man auf eine Mail warten — gleich anmelden.
    const token = await createSession(deps.auth, accountId);
    setSession(reply, token);
    return reply.status(201).send({
      ok: true,
      angemeldet: true,
      mailVersandt,
      mailVersand,
      ...(istAppHerkunft(request.headers.origin) ? { token } : {}),
    });
  });

  app.post('/api/auth/verify', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const { token } = z.object({ token: z.string() }).parse(request.body);
    const accountId = await verifyEmail(deps.db, token);
    return reply.send({ ok: true, accountId });
  });

  /** Bestaetigungslink erneut anfordern. Antwortet immer gleich. */
  app.post('/api/auth/verification/resend', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const { email } = z.object({ email: z.string().email() }).parse(request.body);
    await requestVerification(deps.auth, email);
    // `mailVersand` gilt fuer den ganzen Server, nicht fuer diese Adresse —
    // er verraet also nichts ueber Konten, sagt dem Client aber, ob er
    // "Mail ist unterwegs" schreiben darf.
    return reply.send({ ok: true, mailVersand: deps.auth.mailer.art });
  });

  app.post('/api/auth/login', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const body = z
      .object({ email: z.string().email(), password: z.string() })
      .parse(request.body);
    const { token, accountId } = await login(deps.auth, body.email, body.password);
    setSession(reply, token);
    // Nur die App bekommt das Token in die Hand, und nur, weil ihre Herkunft
    // sich nicht faelschen laesst. Siehe APP_ORIGIN.
    if (istAppHerkunft(request.headers.origin)) {
      return reply.send({ ok: true, accountId, token });
    }
    return reply.send({ ok: true, accountId });
  });

  // Mit Google und mit Apple anmelden, verknuepfen, trennen — siehe dort.
  anbieterRouten(app, {
    db: deps.db,
    auth: deps.auth,
    googleClientId: deps.googleClientId ?? null,
    googleIosClientId: deps.googleIosClientId ?? null,
    appleClientId: deps.appleClientId ?? null,
    appleAppId: deps.appleAppId ?? null,
    appleRedirectUri: deps.appleRedirectUri ?? null,
    appleDomainVerknuepfung: deps.appleDomainVerknuepfung ?? null,
    schluessel: deps.anbieterSchluessel,
    nonces: deps.anbieterNonces,
    istApp: istAppHerkunft,
    setSession,
    requireAccount,
    limitAuth: LIMIT_AUTH,
    limitSchreiben: LIMIT_SCHREIBEN,
  });

  // Anmeldung im PC-Client ueber den Standardbrowser (apps/windows) — siehe dort.
  pcAnmeldungRouten(app, {
    auth: deps.auth,
    setSession,
    requireAccount,
    limitAuth: LIMIT_AUTH,
  });

  // Einladungslinks direkt in der App oeffnen (iOS und Android) — siehe dort.
  appVerknuepfungRouten(app, deps.appVerknuepfung ?? {
    appleTeamId: null,
    bundleId: 'de.broweg.brauweg-spielen',
    androidPaket: 'de.brauweg.app',
    androidFingerabdruecke: [],
  });

  // Blockieren und Melden (Apple 1.2) — siehe dort.
  meldenRouten(app, {
    db: deps.db,
    auth: deps.auth,
    requireAccount,
    limitSchreiben: LIMIT_SCHREIBEN,
  });

  // „Passt nicht" zu Inhalten der Partykiste — nur auf staging, siehe dort.
  // Dieselbe Stufe wie in `me` (unten), aus der das Feedback-Widget liest.
  partykisteRouten(app, {
    db: deps.db,
    stage: deps.stage ?? 'production',
    requireAccount,
    requireAufsicht,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // Werbelinks `?q=`: Besuch zaehlen, Summen fuer den bro-server — siehe dort.
  herkunftRouten(app, {
    db: deps.db,
    schluessel: deps.herkunftSchluessel ?? null,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // Besuch, geoeffnetes Spiel, Kalendertuer: was nur der Client weiss — siehe dort.
  statistikRouten(app, {
    kontoVielleicht: async (request) =>
      (await sessionFromToken(deps.db, sessionToken(request)).catch(() => null))?.accountId ?? null,
  });

  // Stufe 2: Wege nur mit Einwilligung, Auswertung fuer die Aufsicht.
  analyseRouten(app, {
    db: deps.db,
    kontoVielleicht: async (request) =>
      (await sessionFromToken(deps.db, sessionToken(request)).catch(() => null))?.accountId ?? null,
    requireAufsicht,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // brotool-Dashboard und Muenz-Codes — siehe dort.
  teamRouten(app, {
    db: deps.db,
    schluessel: deps.teamSchluessel ?? null,
    requireAccount,
    istApp: istAppHerkunft,
    limitAllgemein: LIMIT_ALLGEMEIN,
    admins: deps.admins,
  });

  // Doppelkopf lernen: Lernpfad, Lektionen, Uebungstisch — siehe dort.
  lernpfadRouten(app, {
    db: deps.db,
    requireAccount,
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // Kartenmanufaktur: das Idle-Spiel — siehe dort.
  manufakturRouten(app, {
    boostsAn: imUmfang(umfang, 'kisten'),
    db: deps.db,
    requireAccount,
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // Brosiedler: nur die Sicherung der Spielstände, gerechnet wird auf dem Gerät.
  brosiedlerRouten(app, {
    db: deps.db,
    requireAccount,
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // Kartrennen allein: Sterne und Kronen der Pokale am Konto, gefahren wird auf dem Gerät.
  kartPokalRouten(app, {
    db: deps.db,
    requireAccount,
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // BroweGGames-Cup: Rangliste, Boost-Plan und eigener Stand (src/cup.ts).
  cupRouten(app, {
    db: deps.db,
    requireAccount,
    limitAllgemein: LIMIT_ALLGEMEIN,
    mitHausspielern: cupHausspielerAn(deps.stage ?? 'production'),
    stage: deps.stage,
    plattform: plattformVon,
    umfang,
  });

  // Tarnname am Tisch, nur für Admins (src/tarnname.ts).
  tarnnameRouten(app, {
    db: deps.db,
    admins: deps.admins,
    requireAccount,
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // BroweG-Bock: Serie aus mehreren Stationstischen — siehe src/bock/dienst.ts.
  bockRouten(app, { db: deps.db, runtime: deps.runtime, bock: deps.bock, vermittlung: deps.vermittlung, umfang, requireAccount, plattform: plattformVon, limitSchreiben: LIMIT_SCHREIBEN, limitAllgemein: LIMIT_ALLGEMEIN });
  // Die Gruppe der neuen Startseite (src/gruppe/dienst.ts).
  gruppenRouten(app, { db: deps.db, runtime: deps.runtime, gruppe: deps.gruppe, arenaReservieren: deps.arenaReservieren, vermittlung: deps.vermittlung, umfang, plattform: plattformVon, requireAccount, limitSchreiben: LIMIT_SCHREIBEN, limitAllgemein: LIMIT_ALLGEMEIN });
  tanksRouten(app, { db: deps.db, requireAccount, limitSchreiben: LIMIT_SCHREIBEN, limitAllgemein: LIMIT_ALLGEMEIN });
  buildingRouten(app, { db: deps.db, requireAccount, limitSchreiben: LIMIT_SCHREIBEN, limitAllgemein: LIMIT_ALLGEMEIN });

  // Flying Bro: das Schleuderspiel allein — siehe dort.
  flyingbroRouten(app, {
    boostsAn: imUmfang(umfang, 'kisten'),
    db: deps.db,
    requireAccount,
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // Browort und Clanwort: das taegliche Wortraetsel — siehe dort.
  browortRouten(app, {
    db: deps.db,
    requireAccount,
    push: deps.push,
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  pushRouten(app, {
    db: deps.db,
    requireSitzung: async (request) => {
      const sitzung = await sessionFromToken(deps.db, sessionToken(request));
      if (!sitzung) throw unauthorized();
      return sitzung;
    },
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  /**
   * Ohne Konto spielen: Gastkonto anlegen und sofort anmelden.
   *
   * Dieselbe Ratengrenze wie Anmelden und Registrieren — ein Gastkonto
   * entsteht ohne Mail und ohne Bestaetigung, ist also der billigste Weg,
   * die Kontotabelle zu fluten. 30 je Viertelstunde und Adresse reichen fuer
   * eine Party, an der alle hinter demselben WLAN sitzen, und fuer sonst
   * nichts.
   */
  app.post('/api/auth/gast', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const { name, herkunft } = z
      .object({
        name: z.string().min(GAST_NAME_MIN).max(GAST_NAME_MAX),
        // Kennung aus `?q=` (src/herkunft.ts). Ungueltig heisst: ohne
        // Herkunft anlegen, nicht abweisen.
        herkunft: z.string().max(100).optional(),
      })
      .parse(request.body);
    const { token, accountId, displayName } = await gastKonto(deps.auth, name);
    if (herkunft !== undefined) await gastkontoZaehlen(deps.db, accountId, herkunft);
    setSession(reply, token);
    // Wie beim Passwort-Login: Nur die iOS-Huelle bekommt das Token selbst.
    if (istAppHerkunft(request.headers.origin)) {
      return reply.send({ ok: true, accountId, displayName, token });
    }
    return reply.send({ ok: true, accountId, displayName });
  });

  /**
   * Gastkonto sichern: Mail und Passwort nachtragen, dieselbe Zeile behalten.
   * Braucht die laufende Gast-Sitzung — wer sie verloren hat, kann nichts
   * mehr sichern, und genau davor warnt der Client beim Einstieg.
   */
  app.post('/api/auth/gast/sichern', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = z
      .object({
        email: z.string().email(),
        password: z.string().min(12).max(200),
        birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .parse(request.body);
    const versand = await gastSichern(deps.auth, accountId, body);
    return reply.send({ ok: true, ...versand, mailVersand: deps.auth.mailer.art });
  });

  app.post('/api/auth/logout', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const session = await sessionFromToken(deps.db, sessionToken(request));
    if (session) await logout(deps.db, session.sessionId);
    void reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.send({ ok: true });
  });

  app.post('/api/auth/reset-request', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const { email } = z.object({ email: z.string().email() }).parse(request.body);
    await requestPasswordReset(deps.auth, email);
    // Immer dieselbe Antwort, damit sich registrierte Adressen nicht abfragen
    // lassen. `mailVersand` ist serverweit, siehe verification/resend.
    return reply.send({ ok: true, mailVersand: deps.auth.mailer.art });
  });

  app.post('/api/auth/reset', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const body = z
      .object({ token: z.string(), password: z.string().min(12).max(200) })
      .parse(request.body);
    const accountId = await resetPassword(deps.db, body.token, body.password);
    // Gleich angemeldet: Der Reset hat eben alle Sitzungen beendet, und wer
    // den Link aus dem Postfach hat, muesste das neue Passwort sonst sofort
    // ein zweites Mal eintippen.
    const token = await createSession(deps.auth, accountId);
    setSession(reply, token);
    return reply.send({
      ok: true,
      accountId,
      ...(istAppHerkunft(request.headers.origin) ? { token } : {}),
    });
  });

  /**
   * Mail-Diagnose: Warum kommt die Bestaetigungsmail nicht an?
   *
   * NUR fuer Testkonten (STAFF_EMAILS, bestaetigt) — bewusst ohne den Weg
   * ueber DIAGNOSE_SCHLUESSEL wie bei `requireAufsicht`: Die Probe schickt
   * eine Testmail an die Adresse des angemeldeten Kontos, und ohne Konto
   * gaebe es keine. Die Antwort nennt Mailer, Absender-Domain, Resends
   * Domain-Status und ob die Testmail angenommen wurde — nie den Schluessel.
   * Ablauf und Deutung: docs/MAIL.md.
   */
  app.post('/api/staff/mail-probe', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const [konto] = await deps.db
      .select({ isStaff: s.account.isStaff, email: s.account.email })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    if (!konto?.isStaff || !konto.email) throw forbidden('nurAufsicht');
    return reply.send(await mailProbe(deps.auth.mailer, deps.auth.publicUrl, konto.email));
  });

  app.get('/api/me', async (request, reply) => {
    const accountId = await requireAccount(request);
    const [account] = await deps.db
      .select({
        id: s.account.id,
        displayName: s.account.displayName,
        coins: s.account.coins,
        gems: s.account.gems,
        broJetons: s.account.broJetons,
        xp: s.account.xp,
        premiumUntil: s.account.premiumUntil,
        isStaff: s.account.isStaff,
        birthday: s.account.birthday,
        hasBirthdayOutfit: s.account.hasBirthdayOutfit,
        birthdayRewardYear: s.account.birthdayRewardYear,
        gastSeit: s.account.gastSeit,
        // Nur fuer `loeschenPer` — weder Hash noch Adresse gehen hinaus.
        loeschPasswort: sql<boolean>`${s.account.passwordHash} is not null`,
        loeschMail: sql<boolean>`${s.account.email} is not null`,
        // Nur, OB ein Bild vorliegt — die Bytes gehen nie mit /api/me raus,
        // sondern nur ueber die eigene URL, die der Browser zwischenspeichert.
        hasAvatar: sql<boolean>`${s.account.avatar} is not null`,
        figurBemalung: s.account.figurBemalung,
        // Gewaehlte Sprache, null = „Automatisch" (der Client fragt das Geraet).
        sprache: s.account.sprache,
      })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    if (!account) throw notFound('accountUnknown');

    const stats = await deps.db
      .select()
      .from(s.accountGameStat)
      .where(eq(s.accountGameStat.accountId, accountId));

    // Reines Lesen: Wer aus seinem Clan austritt, soll draussen bleiben und
    // nicht beim naechsten Laden wieder im Beta-Clan stehen. Eingetragen wird
    // nur bei der Registrierung.
    const clubs = await clubsFor(deps.db, accountId);
    const activeTable = await activeTableFor(deps.db, accountId, imUmfang(umfang, 'kisten'));

    /*
     * Aussehen je Spiel. Zurueck geht eine vollstaendige Tabelle ueber alle
     * bekannten Spiele — auch ueber die, die es noch nicht zu spielen gibt
     * und fuer die nichts gespeichert ist. Sonst muesste der Client die
     * Vorgaben kennen und doppelt pflegen, und ein fehlender Eintrag saehe
     * aus wie ein Fehler statt wie "noch nie umgestellt".
     */
    const gespeicherte = await deps.db
      .select()
      .from(s.accountGameTheme)
      .where(eq(s.accountGameTheme.accountId, accountId));
    const schachPinguinErlaubt = await darfBenutzen(deps.db, accountId, 'blatt', 'schach-pinguin', entitlementsFor(account).ownsEverything);
    const themes = Object.fromEntries(
      [...registry.all().map(g => g.id), 'schwimmen'].map((id) => {
        const zeile = gespeicherte.find((z) => z.gameId === id);
        return [
          id,
          {
            cardDeck: zeile?.cardDeck === 'schach-pinguin' && !schachPinguinErlaubt ? DEFAULT_CARD_DECK : zeile?.cardDeck ?? standardBlatt(id),
            tableScene: zeile?.tableScene ?? DEFAULT_TABLE_SCENE,
            cardBack: zeile?.cardBack ?? DEFAULT_CARD_BACK,
          },
        ];
      }),
    );

    const {
      hasAvatar,
      birthdayRewardYear,
      isStaff,
      gems,
      figurBemalung,
      gastSeit,
      loeschPasswort,
      loeschMail,
      ...rest
    } = account;
    const birthday = account.birthday ?? null;
    // Rechte kommen aus einer einzigen Stelle (entitlements.ts). Der Client
    // rechnet nichts aus Ablaufdaten aus - er zeigt, was hier steht.
    const rechte = entitlementsFor(account);
    // Beide Waehrungen aus einer Hand: Fuer Testkonten meldet die Funktion
    // einen Festwert, deshalb nicht die Spalten direkt.
    const stand = sichtbarerStand(account);
    // Was der Pinguin traegt. Gehoert an /api/me und nicht in einen eigenen
    // Aufruf: Der Mini-Pinguin steht auf dem Startbildschirm, also braucht
    // ihn jeder Ladevorgang ohnehin.
    const getragen = await getragenVon(deps.db, accountId);

    /*
     * Was bereitliegt — drei Zahlen, damit der Startbildschirm einen Punkt an
     * die Truhe haengen kann. Bewusst nur die Zaehler und nicht die ganzen
     * Listen: Die stehen an /api/chests, /api/quests und /api/weg, und die
     * ruft nur auf, wer den Bildschirm wirklich oeffnet.
     *
     * Der Weg ist eine eigene Zahl und nicht in `truhen` mitgezaehlt: Der
     * Knopf "Heute" zeigt Truhen und Aufgaben, und eine Weg-Truhe liegt dort
     * nicht. Die Trophaeensumme kommt aus der schon geladenen Statistik.
     */
    const trophaeen = stats.reduce((summe, zeile) => summe + zeile.trophies, 0);
    const kistenAn = imUmfang(umfang, 'kisten');
    const [truhenOffen, belohnungenOffen, wegOffen, lernen, browort, kistenBereit] = await Promise.all([
      offeneTruhen(deps.db, accountId, account.xp),
      offeneBelohnungen(deps.db, accountId),
      offeneWegBelohnungen(deps.db, accountId, trophaeen),
      lernserieKurz(deps.db, accountId),
      browortKurz(deps.db, accountId),
      kistenAn ? bereiteKisten(deps.db, accountId, account.xp) : Promise.resolve(null),
    ]);
    // Startseiten-Umbau (28.11.2026): Favoriten, Quick-Play-Auswahl und
    // „zuletzt gespielt" — nur, was diese Ausgabe anbietet (wie `stats`).
    const sichtbar = (spiel: string) => sichtbarImUmfang(umfang, spiel);
    const [vorlieben, zuletzt] = await Promise.all([
      vorliebenFuer(deps.db, accountId),
      zuletztFuer(deps.db, accountId, sichtbar),
    ]);
    return reply.send({
      ...rest,
      /**
       * Gast: ohne Mail und Passwort hereingekommen. Der Client zeigt dann
       * den Weg zum Sichern und weiss, dass die Tische dieses Kontos nicht
       * fuer die Rangliste zaehlen. Als Ja/Nein und nicht als Zeitstempel —
       * seit wann jemand Gast ist, geht niemanden im Browser etwas an.
       */
      gast: gastSeit != null,
      /** Womit die Kontoloeschung bestaetigt wird (auth/loeschen.ts). */
      loeschenPer: loeschWeg({
        passwordHash: loeschPasswort ? 'ja' : null,
        email: loeschMail ? 'ja' : null,
      }),
      coins: stand.coins,
      gems: stand.gems,
      broJetons: stand.broJetons,
      avatar: getragen,
      /**
       * Die Bemalung der 3D-Figur, schon geprueft. `null` heisst: nie bemalt,
       * es gilt die Standardoptik. Kaputter Inhalt gibt ebenfalls null — eine
       * einmal falsch geschriebene Zeile darf nicht das ganze Profil sperren.
       */
      figur: leseBemalung(figurBemalung),
      /*
       * `kisten`: bereitliegende Kisten (fertige im Regal, Tageskiste, offene
       * Stufenkisten), nur mit Umfang `kisten`. `truhen` bleibt daneben die
       * alte Zahl, solange `?kisten=alt` den alten Bildschirm zeigt.
       */
      bereit: { truhen: truhenOffen, aufgaben: belohnungenOffen, weg: wegOffen, ...(kistenBereit !== null ? { kisten: kistenBereit } : {}) },
      /** Die Lernserie fuer die Flamme auf dem Start (lernpfad.ts) — nur die Zahlen. */
      lernen,
      /** Browort fuer seine Flamme auf dem Start: Serie und Schnitt (browort/dienst.ts). */
      browort,
      /*
       * Stufe und Fortschritt fertig gerechnet. Der Client bekommt die
       * Zahlen, nicht die Kurve: Wird sie je nachjustiert, gilt das
       * sofort fuer alle und nicht erst nach dem naechsten App-Update.
       */
      level: stufenstand(account.xp),
      entitlements: rechte,
      /**
       * Welche Ausgabe hier laeuft, fuer die dezente Kennzeichnung. Ohne
       * Angabe die Produktion: Ein vergessener Schalter soll kein Schild in
       * die echte App haengen, sondern hoechstens eines auf dem Testsystem
       * fehlen lassen.
       */
      stage: deps.stage ?? 'production',
      /**
       * Was diese Ausgabe anbietet (src/umfang.ts): `null` heisst alles,
       * sonst die Kennungen. Der Client blendet danach aus — gesperrt ist es
       * trotzdem hier, siehe den preHandler-Haken oben.
       */
      umfang: umfangFuerClient(umfang),
      /**
       * Dieser Server kennt `/api/cup`. Die App 1.4 läuft bis zum Update-Tag
       * gegen die alte Produktion (auch bei Apples Prüfung): Dort fehlt das
       * Feld, und der Cup-Reiter bleibt weg, statt „ließ sich nicht laden" zu
       * zeigen. Hier in `/api/me` und nicht über eine 404-Probe auf `/api/cup`,
       * weil die Leiste dann schon beim ersten Zeichnen stimmt und nicht springt.
       */
      cup: true,
      /**
       * Dezember-Kalender, nur in der App: was hinter offenen Tuerchen steht.
       * `null` = kein Kalender. Der Client blendet danach Spiele, Solo-Teile
       * und Angebote aus, die es noch nicht gibt (src/kalender.ts).
       */
      kalenderFrei: (() => {
        const frei = kalenderFrei(umfang.kalender, kalenderGilt(umfang.kalender, plattformVon(request)));
        return frei ? [...frei].sort() : null;
      })(),
      /**
       * Was es auf DIESER Plattform nicht gibt, egal was Umfang und Tuerchen
       * sagen (Poker in der App). Der Client blendet danach auch aus, was
       * nicht aus `/api/games` kommt: Lernkurs, eigene Statistik, Einstiege.
       *
       * Dazu der Schuhkarton in der Produktion (Niklas, 31.12.2026): Er lässt
       * nur Geräte mit genau derselben `PROTOKOLL`-Fassung herein, und App 1.4
       * bringt eine alte mit. Ihre Kachel führte nur auf „Bitte lade die Seite
       * neu", und Neuladen hilft in der App nicht. Die Zeile fällt weg, sobald
       * eine App mit der Fassung des Servers erscheint. Ohne `UMFANG` (staging)
       * bleibt er da, dort prüft TestFlight genau das.
       */
      nichtHier: [
        ...registry
          .all()
          .filter((meta) => !plattformErlaubt(meta.id, plattformVon(request)))
          .map((meta) => meta.id as string),
        ...(!umfang.alles && plattformVon(request) !== 'web' ? ['schuhkarton'] : []),
      ],
      themes,
      birthday,
      daysUntilBirthday: birthday ? daysUntilBirthday(birthday) : null,
      birthdayToday: birthday ? isBirthdayToday(birthday) : false,
      // Ohne Geburtstag im Umfang liegt auch kein Geschenk bereit — sonst
      // haengt der Punkt am Profil-Reiter, und dahinter ist nichts.
      birthdayRewardClaimable:
        imUmfang(umfang, 'geburtstag') && birthdayRewardClaimable(birthday, birthdayRewardYear),
      avatarUrl: hasAvatar ? `/api/avatars/${account.id}` : null,
      /*
       * Nur die Spiele im Umfang: Die Statistik fuellt „Deine Spiele" und den
       * Start, und ein ausgeblendetes Spiel stuende dort sonst mit seinem
       * Banner. Die Trophaeensumme oben (Trophaeenweg) rechnet bewusst ueber
       * alle — erspielt ist erspielt, auch in einem Spiel, das heute fehlt.
       */
      stats: stats.filter((zeile) => imUmfang(umfang, zeile.gameId)),
      clubs,
      activeTable,
      /**
       * Favoriten (Reihenfolge des Hinzufuegens) und Quick-Play-Auswahl
       * (null = alle Kandidaten; src/schnellspiel.ts). Die Auswahl geht
       * ungefiltert hinaus — sie gilt fuer alle Geraete, das Zahnrad-Blatt
       * schneidet sie mit den Kandidaten seiner Plattform.
       */
      vorlieben: { favoriten: vorlieben.favoriten.filter(sichtbar), schnellspiel: vorlieben.schnellspiel },
      /** Zuletzt gespielt, neueste zuerst, hoechstens acht (src/zuletzt.ts). */
      zuletzt,
      /** Darf dieses Konto sich am Tisch verdeckt vom Bot vertreten lassen (admin.ts)? */
      adminVertretung: (await deps.admins?.istAdmin(account.id)) ?? false,
    });
  });

  /**
   * Geburtstagsbelohnung einsammeln: Pinguin im Geburtstagsoutfit.
   * Nur am eigenen Geburtstag, einmal pro Kalenderjahr.
   */
  /**
   * Die Stufenleiter um den eigenen Stand herum.
   *
   * Eigener Endpunkt statt an /api/me gehaengt: Gebraucht wird sie nur,
   * wenn jemand die Stufe antippt, und /api/me laeuft bei jedem Laden.
   */
  app.get('/api/me/levels', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const [account] = await deps.db
      .select({ xp: s.account.xp })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    if (!account) throw notFound('accountUnknown');

    return reply.send({
      ...stufenstand(account.xp),
      leiter: leiterUm(account.xp),
    });
  });


  app.post('/api/me/birthday-reward', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const [account] = await deps.db
      .select({
        birthday: s.account.birthday,
        birthdayRewardYear: s.account.birthdayRewardYear,
      })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    if (!account) throw notFound('accountUnknown');
    if (!account.birthday) throw badRequest('birthdayMissing');
    if (!isBirthdayToday(account.birthday)) throw badRequest('birthdayNotToday');
    const year = berlinToday().y;
    if (account.birthdayRewardYear === year) throw conflict('birthdayAlreadyClaimed');

    await deps.db
      .update(s.account)
      .set({ hasBirthdayOutfit: true, birthdayRewardYear: year })
      .where(eq(s.account.id, accountId));

    /*
     * Seit es einen Kleiderschrank gibt, ist das Geburtstagsoutfit nicht mehr
     * nur ein Merkmal, sondern zwei tragbare Stuecke. `hasBirthdayOutfit`
     * bleibt trotzdem stehen: Die Spalte traegt die Anzeige im Profil, und
     * sie zu entfernen waere eine Migration ohne Gewinn.
     *
     * Die beiden Stuecke sind `herkunft: 'geschenk'` und stehen deshalb in
     * keinem Regal — es gibt genau diesen einen Weg hinein. Waeren sie
     * kaufbar, waere der Geburtstag belanglos.
     */
    await schenken(deps.db, accountId, GEBURTSTAGS_OUTFIT);

    return reply.send({ ok: true, item: 'pinguin_geburtstag', items: GEBURTSTAGS_OUTFIT });
  });

  // -------------------------------------------------------------------------
  // Truhen
  // -------------------------------------------------------------------------

  /**
   * Alle Truhen: die heutige und die Stufentruhen, auch die gesperrten.
   *
   * Vollstaendig mit Absicht. Nach DESIGN.md steht das, was es noch nicht
   * gibt, trotzdem in der Oberflaeche — bei Truhen ist das sogar der Kern:
   * Wer nicht sieht, dass bei Stufe 5 eine Bronzetruhe wartet, hat keinen
   * Grund, dorthin zu wollen.
   */
  app.get('/api/chests', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    return reply.send(await truhenFuer(deps.db, accountId));
  });

  /**
   * Truhe oeffnen.
   *
   * Was drin war, steht in der Antwort und danach dauerhaft in `chest_claim`.
   * Gewuerfelt wird genau einmal; ein zweiter Aufruf bekommt einen Konflikt und
   * keinen zweiten Wurf.
   */
  app.post(
    '/api/chests/:chestId/open',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      // Die Kennung wird nur in der Form geprueft; ob es sie gibt und ob sie
      // offen ist, entscheidet truheOeffnen gegen die eigenen Listen.
      const { chestId } = z
        .object({ chestId: z.string().min(1).max(40).regex(/^[a-z0-9-]+$/) })
        .parse(request.params);
      return reply.send(await truheOeffnen(deps.db, accountId, chestId));
    },
  );

  // -------------------------------------------------------------------------
  // Kisten (src/kisten.ts, src/kisten-dienst.ts) — nur mit Umfang `kisten`,
  // gesperrt ueber FUNKTION_ZU_ROUTE.
  // -------------------------------------------------------------------------

  /** Regal, Tages- und Stufenkisten, Sammlung, Joker, Boosts, Kauf-Kisten und Chancen. */
  app.get('/api/kisten', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    return reply.send(await kistenFuer(deps.db, accountId));
  });

  const kisteParam = z.object({ kisteId: z.string().uuid() });

  /** Eine wartende Kiste im Regal aufschliessen. Nur eine schliesst zugleich auf. */
  app.post('/api/kisten/:kisteId/aufschliessen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { kisteId } = kisteParam.parse(request.params);
    return reply.send({ regal: await kisteAufschliessen(deps.db, accountId, kisteId) });
  });

  /** Eine fertige Kiste oeffnen. Gewuerfelt wird genau hier, genau einmal. */
  app.post('/api/kisten/:kisteId/oeffnen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { kisteId } = kisteParam.parse(request.params);
    return reply.send(await kisteOeffnen(deps.db, accountId, kisteId));
  });

  /**
   * Mit Edelsteinen abkuerzen und sofort oeffnen.
   *
   * Abkuerzen, Kauf-Kiste und Auffuellen kosten Edelsteine und sind deshalb aus
   * der App zu, wie im Shop (Emile, 22.10.2026): Der Client blendet sie dort nur
   * aus, und die Altersfreigabe („Loot Boxes") braucht mehr als das. Eine
   * inzwischen fertige Kiste kostet hier nichts, bleibt aber mit gesperrt — die
   * App oeffnet sie ueber `/oeffnen`.
   */
  app.post('/api/kisten/:kisteId/abkuerzen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { kisteId } = kisteParam.parse(request.params);
    if (istAppHerkunft(request.headers.origin)) throw forbidden('nurMuenzenInApp');
    return reply.send(await kisteAbkuerzen(deps.db, accountId, kisteId));
  });

  /** Die Tageskiste (ab 5 von 8 erfuellten Aufgaben, einmal am Tag). */
  app.post('/api/kisten/tag/oeffnen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    return reply.send(await tagesKisteOeffnen(deps.db, accountId));
  });

  /** Eine Stufenkiste. Dieselbe Sperre wie die alte Stufentruhe. */
  app.post('/api/kisten/stufe/:stufe/oeffnen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { stufe } = z.object({ stufe: z.string().regex(/^[1-9][0-9]{0,2}$/).transform(Number) }).parse(request.params);
    return reply.send(await stufenKisteOeffnen(deps.db, accountId, stufe));
  });

  /**
   * Eine Kauf-Kiste gegen Edelsteine, sofort offen. Zu Weihnachten nur mit
   * erspielten Edelsteinen; Echtgeld kommt erst im Januar-Update.
   */
  app.post('/api/kisten/kauf/:art', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { art } = z.object({ art: z.string().min(1).max(20).regex(/^[a-z]+$/).refine(istKaufArt) }).parse(request.params);
    // `anfrage`: je Kauf einmal gewürfelt; eine Wiederholung nach Funkloch bucht nicht doppelt.
    const { anfrage } = z.object({ anfrage: z.string().uuid().optional() }).parse(request.body ?? {});
    if (istAppHerkunft(request.headers.origin)) throw forbidden('nurMuenzenInApp');
    return reply.send(await kisteKaufen(deps.db, accountId, art, Math.random, anfrage));
  });

  /**
   * Eine Boost-Karte aus dem Fach einsetzen. Die Zeit laeuft ab jetzt; von
   * jeder Art wirkt hoechstens einer (409 `boostLaeuftSchon`, nichts
   * abgebucht). Fehlercodes: 400 `boostUnbekannt`, 409 `boostNichtImVorrat`.
   */
  app.post('/api/kisten/boost/:art/einsetzen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    // Nur eine Zeichenkette in Form; ob es die Art gibt, entscheidet der Dienst gegen BOOST_ARTEN.
    const { art } = z.object({ art: z.string().min(1).max(40) }).parse(request.params);
    return reply.send(await boostEinsetzen(deps.db, accountId, art));
  });

  const zielSchema = z.string().min(1).max(60).regex(/^[a-z0-9-]+$/);

  /** Joker auf ein Stueck derselben Stufe setzen. */
  app.post('/api/kisten/joker', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { ziel, anzahl } = z.object({ ziel: zielSchema, anzahl: z.number().int().min(1).max(100) }).parse(request.body);
    return reply.send(await jokerEinsetzen(deps.db, accountId, ziel, anzahl));
  });

  /** Fehlende Teile mit Edelsteinen auffuellen, anteilig vom Direktpreis. */
  app.post('/api/kisten/auffuellen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { ziel } = z.object({ ziel: zielSchema }).parse(request.body);
    if (istAppHerkunft(request.headers.origin)) throw forbidden('nurMuenzenInApp');
    return reply.send(await teileAuffuellen(deps.db, accountId, ziel));
  });

  // -------------------------------------------------------------------------
  // Tagesaufgaben
  // -------------------------------------------------------------------------

  app.get('/api/quests', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    return reply.send(await aufgabenFuer(deps.db, accountId));
  });

  app.post(
    '/api/quests/:questId/claim',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const { questId } = z
        .object({ questId: z.string().min(1).max(40).regex(/^[a-z0-9-]+$/) })
        .parse(request.params);
      return reply.send(await aufgabeAbholen(deps.db, accountId, questId, new Date(), imUmfang(umfang, 'kisten')));
    },
  );

  // -------------------------------------------------------------------------
  // Trophaeenweg
  // -------------------------------------------------------------------------

  /**
   * Der ganze Weg: alle Stufen bis zur naechsten ueber 1000, auch die
   * gesperrten, mit Zustand (erreicht, geholt, was drin war).
   */
  app.get('/api/weg', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    return reply.send(await wegFuer(deps.db, accountId));
  });

  /**
   * Eine Stufe abholen. Ob es sie gibt und ob sie erreicht ist, entscheidet
   * `wegHolen` gegen den Katalog und die Trophaeen am Server; hier wird nur die
   * Form geprueft. Ein zweiter Aufruf bekommt einen Konflikt, keinen zweiten
   * Wurf.
   */
  app.post(
    '/api/weg/:schwelle/holen',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const { schwelle } = z
        .object({ schwelle: z.string().regex(/^[1-9][0-9]{0,6}$/).transform(Number) })
        .parse(request.params);
      // Mit Umfang `kisten` bringt die Station eine Kiste mit neuem Inhalt.
      return reply.send(
        imUmfang(umfang, 'kisten')
          ? await wegKisteHolen(deps.db, accountId, schwelle)
          : await wegHolen(deps.db, accountId, schwelle),
      );
    },
  );

  // -------------------------------------------------------------------------
  // Pro-Subway (Solo-Runner)
  // -------------------------------------------------------------------------

  /**
   * In der App kommt Pro-Subway erst spaeter (Robin, 23.09.2026). Die Kachel
   * steht dort auf "Bald"; hier wird jeder Lauf abgewiesen, der doch ankommt,
   * mit demselben Fehler wie ein nicht freigegebenes Spiel.
   */
  const runnerNurImWeb = (request: FastifyRequest): void => {
    if (istAppHerkunft(request.headers.origin)) throw notFound('gameNotPlayable');
  };

  /** Wie viele Hub-Muenzen heute noch aus dem Runner kommen koennen. */
  app.get('/api/runner/today', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    return reply.send(await runnerTagesstand(deps.db, accountId));
  });

  /**
   * Lauf beendet: eingesammelte Runner-Muenzen in Hub-Muenzen umwandeln.
   * Kappen: pro Lauf und pro Kalendertag (siehe runner.ts).
   */
  app.post('/api/runner/cashout', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    runnerNurImWeb(request);
    const body = z
      .object({
        coins: z.number().int().min(0).max(500),
      })
      .parse(request.body);
    return reply.send(await runnerCashout(deps.db, accountId, body.coins, new Date(), imUmfang(umfang, 'kisten')));
  });

  /**
   * Lauf beendet — der eine Aufruf am Lebensende des Laufs: Muenzen (mit
   * Kappen), Tagesaufgaben, Tagesbestwert und Platz in der Tagesliste.
   * Ersetzt /cashout im Client; der alte Weg bleibt fuer Clients, die den
   * Deploy noch nicht geladen haben.
   */
  app.post('/api/runner/lauf', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    runnerNurImWeb(request);
    const body = z
      .object({
        muenzen: z.number().int().min(0).max(500),
        punkte: z.number().int().min(0).max(100_000),
        meter: z.number().int().min(0).max(100_000),
        // Der Boost, den der Lauf sich anrechnen will; geprueft wird er im Dienst gegen den aktiven.
        boost: z.string().max(32).optional(),
      })
      .parse(request.body);
    const antwort = await runnerLauf(deps.db, accountId, body, new Date(), imUmfang(umfang, 'kisten'));
    // Erst nach Pruefung und Verbuchung; ohne die Zahlen des Laufs (statistik.ts).
    zaehleFuer(accountId, 'runner_lauf');
    return reply.send(antwort);
  });

  /** Die heutige Tagesliste: beste zehn plus eigener Platz. */
  app.get('/api/runner/rangliste', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    return reply.send(await runnerRangliste(deps.db, accountId));
  });

  // -------------------------------------------------------------------------
  // Shop und Kleiderschrank
  // -------------------------------------------------------------------------

  /**
   * Der Shop: Paesse, Pakete, Kauftruhen und die Kosmetikregale mit beiden
   * Preisen, dem Kurs und dem Besitzstand des Kontos.
   */
  app.get('/api/tagesmarkt', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const markt = await tagesmarktFuer(deps.db, await requireAccount(request));
    // Angebote eines Spiels erst mit dessen Tuerchen (Kalender, nur App).
    const kalenderHier = kalenderGilt(umfang.kalender, plattformVon(request)) ? umfang.kalender : undefined;
    if (!kalenderHier) return reply.send(markt);
    return reply.send({
      ...markt,
      angebote: markt.angebote.filter((p) => p.spiel === 'allgemein' || kalenderErlaubt(kalenderHier, true, p.spiel, true)),
    });
  });
  app.post('/api/tagesmarkt/:angebotId/aufdecken', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { angebotId } = z.object({ angebotId: z.string().max(60) }).parse(request.params);
    const { tag } = z.object({ tag: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(request.body);
    return reply.send(await marktAufdecken(deps.db, accountId, angebotId, tag));
  });
  app.post('/api/tagesmarkt/gratis', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tag } = z.object({ tag: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(request.body);
    return reply.send(await marktGratis(deps.db, accountId, tag));
  });

  app.get('/api/shop', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const voll = await shopFuer(deps.db, accountId);
    // BroJetons taugen nur fuer den Pokertisch. Wo es Poker nicht gibt (App),
    // stehen sie auch nicht im Regal; das Guthaben am Konto bleibt.
    const laden = plattformErlaubt('easypoker' as GameId, plattformVon(request)) ? voll : { ...voll, jetonpakete: [] };
    // Inhaltspakete eines Spiels erst mit dessen Tuerchen (Kalender, nur App).
    const kalenderHier = kalenderGilt(umfang.kalender, plattformVon(request)) ? umfang.kalender : undefined;
    // Kart-Teile nur, wo man Kart auch spielen kann — in der App also nicht.
    const mitKart = spielbarAuf('kart' as GameId, plattformVon(request), umfang);
    return reply.send({
      ...laden,
      tischware: laden.tischware.filter(
        (w) =>
          (mitKart || w.art !== 'kartteil') &&
          (!kalenderHier || !w.inhalt || kalenderErlaubt(kalenderHier, true, w.inhalt.spiel, true)),
      ),
    });
  });

  /**
   * Kosmetik kaufen — gegen Muenzen oder Edelsteine, nicht gegen Geld.
   *
   * Der Rumpf traegt genau eine Angabe: **welche** der beiden Waehrungen es
   * sein soll. Wie hoch der Preis ist, steht im Katalog — daran gibt es nichts
   * zu verhandeln. Fehlt die Angabe, wird in Muenzen bezahlt.
   */
  app.post(
    '/api/shop/:itemId/buy',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const { itemId } = z
        .object({ itemId: z.string().min(1).max(60).regex(/^[a-z0-9-]+$/) })
        .parse(request.params);
      // Der Rumpf darf ganz fehlen: Ein Kauf ohne Angabe ist ein Kauf in
      // Muenzen, und die alten Aufrufe ohne Rumpf bleiben damit gueltig.
      const { waehrung, tag } = z
        .object({ waehrung: z.enum(WAEHRUNGEN).default('coins'), tag: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() })
        .parse(request.body ?? {});
      // In der App vorerst nur Muenzen (Emile, 22.10.2026): Edelsteine stehen
      // dort nirgends mehr, also wird auch nicht mit ihnen gekauft.
      // Ohne Shop im Umfang gibt es keine Edelsteine zu sehen, also wird auch
      // nicht mit ihnen bezahlt — auf beiden Plattformen. Muenzen gehen
      // weiter: Der Tages-Shop kauft ueber genau diese Route.
      if (waehrung === 'gems' && !imUmfang(umfang, 'shop')) throw notFound('nichtImUmfang');
      if (waehrung === 'gems' && istAppHerkunft(request.headers.origin)) throw forbidden('nurMuenzenInApp');
      const ware = wareMit(itemId);
      // Dieselbe Regel wie im Regal: keine Kart-Teile, wo es Kart nicht gibt.
      if (ware?.art === 'kartteil') requireSpielbar('kart' as GameId, plattformVon(request), umfang);
      // Edelsteine kaufen alles (Robin, 02.12.2026): jedes kaufbare Stueck
      // jederzeit zum Katalogpreis, der Tages-Deal guenstiger. Mit Muenzen
      // bleibt es beim Tagesmarkt — genau das unterscheidet die Waehrungen.
      if (waehrung === 'gems') return reply.send(await kaufen(deps.db, accountId, itemId, 'gems'));
      // Klanghalle, Wappen und eigenständige Spielinhalte behalten ihren bisherigen Kaufweg.
      if (ware && !['blatt', 'ruecken', 'szene'].includes(ware.art)) return reply.send(await kaufen(deps.db, accountId, itemId, waehrung));
      // Skins (der ganze 3D-Pinguin) kauft man im Spind zum Katalogpreis, nicht
      // im Tagesmarkt: Der fuehrt sie bewusst nicht (tagesmarkt.ts).
      if (stueckMit(itemId)?.slot === 'skin') return reply.send(await kaufen(deps.db, accountId, itemId, waehrung));
      if (waehrung !== 'coins') throw forbidden('nurMuenzenImTagesmarkt');
      return reply.send(await marktKaufen(deps.db, accountId, itemId, tag));
    },
  );

  /**
   * Ein Sonderangebot kaufen (angebote.ts): die Pakete gegen Edelsteine und
   * das Paket der Woche gegen Muenzen. Dieselben Sperren wie beim
   * Kosmetikkauf, aber an der Waehrung des Pakets: Gegen Muenzen geht es
   * ueberall, auch in der App; gegen Edelsteine nur mit Shop im Umfang und
   * nicht aus der App.
   */
  app.post(
    '/api/shop/angebote/:angebotId/buy',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const { angebotId } = z
        .object({ angebotId: z.string().min(1).max(60).regex(/^[a-z0-9-]+$/) })
        .parse(request.params);
      if (paketWaehrung(angebotId) === 'gems') {
        if (!imUmfang(umfang, 'shop')) throw notFound('nichtImUmfang');
        if (istAppHerkunft(request.headers.origin)) throw forbidden('nurMuenzenInApp');
      }
      return reply.send(await angebotKaufen(deps.db, accountId, angebotId));
    },
  );

  /** Das Startgeschenk: einmal Edelsteine je Konto. Die Umfang-Sperre steht in FUNKTION_ZU_ROUTE. */
  app.post('/api/shop/startgeschenk', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    if (istAppHerkunft(request.headers.origin)) throw forbidden('nurMuenzenInApp');
    return reply.send(await startgeschenkHolen(deps.db, accountId));
  });

  /**
   * Ein Paket kaufen — die Muenzpakete gegen Edelsteine, die BroJetons gegen
   * Muenzen. Aus der App nur gegen Muenzen, wie bei den Sonderangeboten.
   *
   * Eigener Weg und nicht `/api/shop/:itemId/buy` mit einer Paketkennung: Ein
   * Paket schuettet Guthaben aus, ein Kosmetikstueck traegt sich ins Eigentum
   * ein. Dieselbe Route fuer beides waere eine Verzweigung nach Kennungsform,
   * und die trifft irgendwann falsch.
   */
  app.post(
    '/api/shop/pakete/:paketId/buy',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const { paketId } = z
        .object({ paketId: z.string().min(1).max(60).regex(/^[a-z0-9-]+$/) })
        .parse(request.params);
      if (guthabenpaketWaehrung(paketId) === 'gems' && istAppHerkunft(request.headers.origin)) throw forbidden('nurMuenzenInApp');
      // Kein Pokertisch, keine BroJetons: auch eine aeltere App, die das Regal
      // noch zeigt, gibt hier keine Muenzen fuer etwas Unbrauchbares aus.
      if (JETONPAKETE.some((paket) => paket.id === paketId) && !plattformErlaubt('easypoker' as GameId, plattformVon(request))) {
        throw notFound('nichtImUmfang');
      }
      return reply.send(await paketKaufen(deps.db, accountId, paketId));
    },
  );

  /**
   * Eine Truhe gegen Edelsteine kaufen.
   *
   * **Gekauft ist geoeffnet:** Der Wurf steht in der Antwort, es gibt kein
   * zweites Antippen. Ein Zwischenzustand „gekauft, noch zu" waere eine Truhe,
   * die auf etwas wartet, was schon bezahlt ist.
   *
   * Truhen kosten immer Edelsteine, deshalb ist der ganze Weg aus der App zu.
   */
  app.post(
    '/api/shop/truhen/:truheId/buy',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const { truheId } = z
        .object({ truheId: z.string().min(1).max(40).regex(/^[a-z0-9-]+$/) })
        .parse(request.params);
      if (istAppHerkunft(request.headers.origin)) throw forbidden('nurMuenzenInApp');
      return reply.send(await truheKaufen(deps.db, accountId, truheId));
    },
  );

  /**
   * Anziehen. Ein Platz je Aufruf, `null` macht ihn leer.
   *
   * Am Server und nicht im Browser, weil hier der Besitz geprueft wird — sonst
   * waere ein Aufruf mit fremder Kennung der Weg, ein legendaeres Stueck zu
   * tragen, ohne es zu haben.
   */
  app.patch(
    '/api/me/avatar',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const body = z
        .object({
          slot: z.enum(SLOTS),
          itemId: z.string().min(1).max(60).regex(/^[a-z0-9-]+$/).nullable(),
        })
        .parse(request.body);
      // Der Zod-Enum prueft schon; istSlot ist der Riegel dagegen, dass beide
      // Listen auseinanderlaufen, falls SLOTS je erweitert wird.
      if (!istSlot(body.slot)) throw badRequest('invalidInput');

      await anziehen(deps.db, accountId, body.slot, body.itemId);
      return reply.send({ ok: true, avatar: await getragenVon(deps.db, accountId) });
    },
  );

  /**
   * Die Bemalung der 3D-Figur speichern.
   *
   * Die Pruefung liegt in `src/bemalung.ts` und ist bewusst streng: Ein Aufruf
   * mit einem Strich zu viel wird abgelehnt und nicht stillschweigend
   * beschnitten. Wer beschneidet, bekommt spaeter die Frage, warum die Haelfte
   * der Bemalung fehlt.
   *
   * Kein Besitzriegel wie beim Anziehen: Malen kostet nichts, und was jemand
   * auf seine eigene Figur malt, geht niemanden etwas an. Begrenzt wird nur
   * die Groesse.
   */
  app.patch(
    '/api/me/figur',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const bemalung = pruefeBemalung(request.body);
      if (!bemalung) throw badRequest('invalidInput');

      await deps.db
        .update(s.account)
        .set({ figurBemalung: JSON.stringify(bemalung) })
        .where(eq(s.account.id, accountId));

      return reply.send({ ok: true, figur: bemalung });
    },
  );

  /**
   * Profilbild eines Kontos. Oeffentlich, weil es genau dafuer da ist: die
   * Mitspieler am Tisch sollen es sehen. Gespeichert ist es als data-URL, hier
   * wird es in Bytes zurueckuebersetzt und kurz zwischengespeichert.
   */
  app.get('/api/avatars/:accountId', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const { accountId } = z.object({ accountId: z.string().uuid() }).parse(request.params);
    const [row] = await deps.db
      .select({ avatar: s.account.avatar })
      .from(s.account)
      .where(eq(s.account.id, accountId));

    const match = row?.avatar ? /^data:(image\/[a-z+]+);base64,(.+)$/.exec(row.avatar) : null;
    if (!match) throw notFound('avatarUnknown');

    return reply
      .header('content-type', match[1]!)
      .header('cache-control', 'public, max-age=120')
      .header('cross-origin-resource-policy', BILD_FUER_ALLE)
      .send(Buffer.from(match[2]!, 'base64'));
  });

  /**
   * Persoenliche Einstellungen. Bislang nur das Kartenblatt.
   *
   * Es gehoert an das Konto und nicht in den Browser: Wer am Rechner ein Blatt
   * waehlt, will es am Telefon nicht erneut suchen. Geprueft wird gegen eine
   * feste Liste — was der Server speichert, muss er auch benennen koennen.
   */
  app.patch('/api/me', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = z
      .object({
        // Ein kleines, im Browser verkleinertes Quadrat als data-URL. Die
        // Groesse ist bewusst hart begrenzt: Die Verkleinerung passiert im
        // Client, hier steht nur der Riegel, falls sie umgangen wird. null
        // entfernt das Bild wieder.
        avatar: z
          .string()
          .regex(/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/)
          .max(60_000)
          .nullable()
          .optional(),
        // Sprache der Oberflaeche; null stellt zurueck auf „Automatisch".
        sprache: z.enum(SPRACHEN).nullable().optional(),
      })
      .parse(request.body);

    const set: Record<string, unknown> = {};
    if (body.sprache !== undefined) set.sprache = body.sprache;
    if (body.avatar !== undefined) {
      // Der Kopf einer data-URL ist nur eine Behauptung. Ohne Blick auf die
      // ersten Bytes liesse sich HTML als "image/png" ablegen und danach von
      // unserer eigenen Herkunft ausliefern - der kurze Weg zu XSS.
      if (body.avatar !== null && !istEchtesBild(body.avatar)) {
        throw badRequest('avatarInvalid');
      }
      set.avatar = body.avatar;
    }
    if (Object.keys(set).length > 0) {
      await deps.db.update(s.account).set(set).where(eq(s.account.id, accountId));
    }

    return reply.send({ ok: true });
  });

  /**
   * Aussehen eines Spiels: Kartenblatt und Tischszenerie.
   *
   * Je Spiel, weil ein Blatt nur zu seinem Spiel passt. Geprueft wird gegen
   * feste Listen — was der Server speichert, muss er auch benennen koennen.
   *
   * Die Spielkennung muss bekannt sein, aber das Spiel muss noch nicht
   * spielbar sein: Wer sich sein Skat-Blatt schon zurechtlegt, waehrend Skat
   * noch Vorschau ist, soll das duerfen. Es kostet nichts und geht nicht
   * verloren.
   */
  app.patch(
    '/api/me/themes/:gameId',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const { gameId } = z
        .object({ gameId: z.string() })
        .parse(request.params);
      // all() statt get(): Auch Vorschau-Spiele duerfen eingestellt werden,
      // get() kennt nur die spielbaren.
      if (gameId !== 'schwimmen' && !registry.all().some((m) => m.id === gameId)) throw notFound('gameNotPlayable');

      const body = z
        .object({
          cardDeck: z.enum(CARD_DECKS).optional(),
          tableScene: z.enum(TABLE_SCENES).optional(),
          cardBack: z.enum(CARD_BACKS).optional(),
        })
        .parse(request.body);
      if (
        body.cardDeck === undefined &&
        body.tableScene === undefined &&
        body.cardBack === undefined
      ) {
        throw badRequest('invalidInput');
      }

      /*
       * Besitz pruefen — hier und nicht im Client.
       *
       * Die Kennung hat die Liste in scenes.ts/decks.ts schon passiert, das
       * sagt aber nur, dass es sie gibt. Ohne diese zweite Frage waere ein
       * Aufruf mit fremder Kennung der Weg, eine gekaufte Szenerie zu
       * benutzen, ohne sie zu haben.
       */
      const [konto] = await deps.db
        .select({ premiumUntil: s.account.premiumUntil, isStaff: s.account.isStaff })
        .from(s.account)
        .where(eq(s.account.id, accountId));
      const alles = konto ? entitlementsFor(konto).ownsEverything : false;

      if (
        body.tableScene &&
        !(await darfBenutzen(deps.db, accountId, 'szene', body.tableScene, alles))
      ) {
        throw forbidden('itemNotOwned');
      }
      if (
        body.cardDeck &&
        !(gameId === 'schwimmen' && body.cardDeck === 'pinguin') &&
        !(await darfBenutzen(deps.db, accountId, 'blatt', body.cardDeck, alles))
      ) {
        throw forbidden('itemNotOwned');
      }
      if (
        body.cardBack &&
        !(await darfBenutzen(deps.db, accountId, 'ruecken', body.cardBack, alles))
      ) {
        throw forbidden('itemNotOwned');
      }

      // Einfuegen oder aendern in einem Zug: Es gibt keine Zeile, solange
      // nichts umgestellt wurde, und der erste Klick soll nicht scheitern.
      await deps.db
        .insert(s.accountGameTheme)
        .values({
          accountId,
          gameId: gameId as GameId,
          cardDeck: body.cardDeck ?? standardBlatt(gameId),
          ...(body.tableScene ? { tableScene: body.tableScene } : {}),
          ...(body.cardBack ? { cardBack: body.cardBack } : {}),
        })
        .onConflictDoUpdate({
          target: [s.accountGameTheme.accountId, s.accountGameTheme.gameId],
          set: {
            ...(body.cardDeck ? { cardDeck: body.cardDeck } : {}),
            ...(body.tableScene ? { tableScene: body.tableScene } : {}),
            ...(body.cardBack ? { cardBack: body.cardBack } : {}),
          },
        });

      return reply.send({ ok: true });
    },
  );

  /**
   * Kontoloeschung. Sie MUSS in der App funktionieren, und sie loescht keine
   * Zeilen, sondern anonymisiert: Sonst zerfielen die Partiehistorien aller
   * Mitspieler.
   *
   * Das Passwort wird erneut verlangt. Der Schritt ist unumkehrbar, und die
   * Sitzung haelt dreissig Tage: Ohne diese Frage genuegt ein kurz aus der
   * Hand gelegtes Handy, um ein fremdes Konto endgueltig zu loeschen.
   *
   * Konten OHNE Passwort (nur Google/Apple, Gaeste) konnten sich damit bis zum
   * 23.09.2026 gar nicht loeschen — ein sicherer Ablehnungsgrund bei Apple
   * (5.1.1(v)). Sie weisen sich jetzt mit einem Code per Mail bzw. dem Wort
   * LÖSCHEN aus; welcher Weg gilt, sagt `loeschenPer` in /api/me
   * (auth/loeschen.ts).
   */
  /** Loeschcode fuer ein Konto ohne Passwort anfordern (auth/loeschen.ts). */
  app.post('/api/me/loeschcode', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const [acc] = await deps.db
      .select({ passwordHash: s.account.passwordHash, email: s.account.email })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    if (!acc || loeschWeg(acc) !== 'code') throw badRequest('loeschcodeUnnoetig');
    const versandt = await loeschCodeSenden(deps.auth, accountId);
    return reply.send({ ok: true, versandt, mailVersand: deps.auth.mailer.art });
  });

  app.delete('/api/me', { config: { rateLimit: LIMIT_AUTH } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const nachweis = z
      .object({
        password: z.string().min(1).optional(),
        code: z.string().max(40).optional(),
        bestaetigung: z.string().max(40).optional(),
      })
      .parse(request.body ?? {});

    const [acc] = await deps.db
      .select({ passwordHash: s.account.passwordHash, email: s.account.email })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    if (!acc) throw unauthorized('credentialsInvalid');
    const weg = loeschWeg(acc);
    if (weg === 'passwort') {
      // Ohne Passwort im Rumpf ist es eine kaputte Anfrage (400), wie vor dem
      // 23.09.2026, als Zod das Feld noch verlangte — kein falsches Passwort.
      if (!nachweis.password) throw badRequest('invalidRequest');
      // Derselbe Schluessel wie bei der Anmeldung: Wer das Passwort nicht
      // kennt, erfaehrt hier nichts, was er nicht schon wusste.
      if (!(await verifyPassword(acc.passwordHash, nachweis.password ?? ''))) {
        throw unauthorized('credentialsInvalid');
      }
    } else if (weg === 'code') {
      if (!(await loeschCodeEinloesen(deps.db, accountId, nachweis.code))) {
        throw unauthorized('loeschcodeFalsch');
      }
    } else if (!wortBestaetigt(nachweis.bestaetigung)) {
      throw badRequest('loeschBestaetigungFehlt');
    }

    // Waehrend laufender Partie gilt die Loeschung als Verlassen.
    const running = await deps.db
      .select({ tableId: s.tableSeat.tableId })
      .from(s.tableSeat)
      .innerJoin(s.gameTable, eq(s.gameTable.id, s.tableSeat.tableId))
      .where(and(eq(s.tableSeat.accountId, accountId), eq(s.gameTable.status, 'running')));
    for (const row of running) {
      await deps.runtime.markLeftByAccount(row.tableId, accountId);
    }

    // Vor dem Anonymisieren aus dem Clan austragen: Sonst bliebe ein Clan
    // zurueck, dessen Admin "geloescht-a1b2c3d4" heisst und den niemand mehr
    // verwalten kann.
    await releaseClubMemberships(deps.db, accountId);
    await anonymizeAccount(deps.db, accountId);
    void reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.send({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Profile und Freunde
  // -------------------------------------------------------------------------

  /** Namenssuche zum Anfreunden. Vor der Profilroute, sonst faengt :id "search". */
  app.get('/api/players', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const viewerId = await requireAccount(request);
    const { q } = z.object({ q: z.string().max(60) }).parse(request.query);
    return reply.send(await searchPlayers(deps.db, viewerId, q));
  });

  app.get('/api/players/:accountId', async (request, reply) => {
    const viewerId = await requireAccount(request);
    const { accountId } = z.object({ accountId: z.string().uuid() }).parse(request.params);
    const profil = await playerProfile(deps.db, viewerId, accountId);
    return reply.send({
      ...profil,
      // Wie `stats` an /api/me: je Spiel nur, was im Umfang steht. Die Summen
      // (`totals`) bleiben ueber alle Spiele — siehe dort.
      ranking: profil.ranking.filter((zeile) => imUmfang(umfang, zeile.gameId)),
      // Hat der Betrachter diesen Spieler blockiert? (melden-routen.ts)
      blockiert: await hatBlockiert(deps.db, viewerId, accountId),
      // Browort-Serie und Schnitt — Emile: „steht im Profil des jeweiligen Spielers".
      browort: await browortProfil(deps.db, accountId),
    });
  });

  app.get('/api/friends', async (request, reply) => {
    const meId = await requireAccount(request);
    return reply.send(await listFriendships(deps.db, meId));
  });

  app.get('/api/friends/code', async (request, reply) => {
    const meId = await requireAccount(request);
    return reply.send({ code: await eigenerFreundescode(deps.db, meId) });
  });

  app.post('/api/friends/code', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const meId = await requireAccount(request);
    const { code } = z.object({ code: z.string().min(1).max(20) }).parse(request.body);
    return reply.send(await anfrageMitCode(deps.db, meId, code, (a, b) => blockiertZwischen(deps.db, a, b)));
  });

  app.post('/api/friends/:accountId/request', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const meId = await requireAccount(request);
    const { accountId } = z.object({ accountId: z.string().uuid() }).parse(request.params);
    // Wer blockiert ist oder blockiert hat, stellt keine Anfrage.
    if (await blockiertZwischen(deps.db, meId, accountId)) throw forbidden('blockiert');
    return reply.send(await requestFriendship(deps.db, meId, accountId));
  });

  app.post('/api/friends/:accountId/accept', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const meId = await requireAccount(request);
    const { accountId } = z.object({ accountId: z.string().uuid() }).parse(request.params);
    await acceptFriendship(deps.db, meId, accountId);
    return reply.send({ ok: true });
  });

  /** Entfernt Freundschaft, lehnt eine Anfrage ab oder zieht die eigene zurueck. */
  app.delete('/api/friends/:accountId', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const meId = await requireAccount(request);
    const { accountId } = z.object({ accountId: z.string().uuid() }).parse(request.params);
    await removeFriendship(deps.db, meId, accountId);
    return reply.send({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Spielauswahl
  // -------------------------------------------------------------------------

  /*
   * Der Dezember-Kalender (src/kalender.ts). Ohne Anmeldung, wie die
   * Spielliste: Er verraet nichts ueber ein Konto. `aktiv` ist nur fuer die
   * App wahr — die Webseite fragt ihn gar nicht erst ab.
   */
  /** Die Sicht samt Belohnungen des angemeldeten Kontos (src/kalender-belohnung.ts). */
  const kalenderMitBelohnung = async (request: FastifyRequest) => {
    const sicht = kalenderSicht(
      umfang.kalender,
      kalenderGilt(umfang.kalender, plattformVon(request)),
      (spiel) =>
        // Ein Tuerchen, dessen Spiel es hier nicht gibt, bleibt eine Ueberraschung.
        (isPlayable(spiel as GameId) && plattformErlaubt(spiel as GameId, plattformVon(request))) ||
        KALENDER_OHNE_MODUL.includes(spiel) ||
        (FUNKTIONEN.includes(spiel as Funktion) && imUmfang(umfang, spiel)),
    );
    if (!sicht.aktiv || !umfang.kalender) return sicht;
    const sitzung = await sessionFromToken(deps.db, sessionToken(request));
    if (!sitzung) return sicht;
    // Probetag fuer die Laufzeit merken bzw. vergessen (Sieg am Tisch, src/kalender-belohnung.ts).
    const probe = kalenderProbe.getStore();
    if (probe === undefined) probeKonten.delete(sitzung.accountId);
    else probeKonten.set(sitzung.accountId, probe);
    const stand = await belohnungen(deps.db, umfang.kalender, sitzung.accountId);
    return {
      ...sicht,
      tueren: sicht.tueren.map((t) =>
        t.spiel && stand[t.spiel] ? { ...t, belohnung: { stueck: KALENDER_BELOHNUNG[t.spiel]!, zustand: stand[t.spiel]! } } : t,
      ),
    };
  };

  app.post('/api/kalender/belohnung/:spiel', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { spiel } = z.object({ spiel: z.string().min(1).max(40) }).parse(request.params);
    const kalender = umfang.kalender;
    if (!kalender || !kalenderGilt(kalender, plattformVon(request))) throw notFound('keineBelohnung');
    await belohnungAbholen(deps.db, kalender, accountId, spiel);
    return reply.send(await kalenderMitBelohnung(request));
  });

  /**
   * Sieg in Bro Ice Clash melden. Der Client legt vor, was ihm die Arena beim
   * Beitritt gab; ob der Sitz gewonnen hat, sagt die Arena, nicht der Client.
   * Antwortet immer mit 200 — ein verpasster Beleg ist kein Fehler am Bildschirm.
   */
  app.post('/api/kalender/arena-sieg', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { code, token } = z.object({ code: z.string().min(1).max(16), token: z.string().min(1).max(96) }).parse(request.body);
    const kalender = umfang.kalender;
    const gilt = !!kalender && kalenderGilt(kalender, plattformVon(request));
    const gemerkt = gilt && (await arenaSiegMerken(deps.db, kalender, accountId, 'ice-clash', deps.arenaSieg?.(code, token) ?? false));
    return reply.send({ gemerkt });
  });

  app.get('/api/kalender', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return reply.send(await kalenderMitBelohnung(request));
  });

  app.get('/api/games', async (request, reply) => {
    const votes = await deps.db
      .select({ gameId: s.gameVote.gameId, count: sql<number>`count(*)::int` })
      .from(s.gameVote)
      .groupBy(s.gameVote.gameId);
    const countOf = new Map(votes.map((row) => [row.gameId, row.count]));
    const sitzung = await sessionFromToken(deps.db, sessionToken(request));
    const eigene = sitzung
      ? await deps.db.select({ gameId: s.gameVote.gameId }).from(s.gameVote).where(eq(s.gameVote.accountId, sitzung.accountId))
      : [];
    const meineStimmen = new Set(eigene.map(v => v.gameId));
    // Kontobezogene Antworten duerfen nicht zwischen Konten zwischengespeichert werden.
    reply.header('Cache-Control', 'private, no-store');

    // Je Plattform: In der App kann ein Spiel `bald` oder ganz weg sein,
    // obwohl es auf der Webseite laeuft (siehe FREIGABE in registry.ts).
    return reply.send(
      [
        ...spieleFuer(plattformVon(request), umfang),
        ...abstimmModiFuer(plattformVon(request), umfang).map(meta => ({ meta, availability: 'preview' as const, abstimmbar: true })),
      ].map(({ meta, availability, abstimmbar }) => ({
        id: meta.id,
        nameKey: meta.nameKey,
        availability,
        seatCounts: meta.seatCounts,
        votes: countOf.get(meta.id) ?? 0,
        meineStimme: meineStimmen.has(meta.id),
        abstimmbar,
      })),
    );
  });

  /** Vorschau-Spiele: Abstimmung, welches zuerst kommt. */
  app.post('/api/games/:gameId/vote', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { gameId } = z.object({ gameId: z.union([gameIdSchema, z.enum(['prosubway', 'mehrkampf'])]) }).parse(request.params);
    // Auch die Modi (Pro-Subway, Mehrkampf) brauchen ihre Kennung im Umfang.
    if (!imUmfang(umfang, gameId)) throw notFound('gameNotPlayable');
    const modus = gameId === 'prosubway' || gameId === 'mehrkampf';
    const abstimmbar = modus
      ? abstimmModiFuer(plattformVon(request), umfang).some(m => m.id === gameId)
      : freigabeAuf(gameId, plattformVon(request), umfang) === 'bald';
    if (!abstimmbar) {
      return reply.status(400).send({ code: 'alreadyPlayable', messageKey: 'error.alreadyPlayable' });
    }
    await deps.db.insert(s.gameVote).values({ accountId, gameId }).onConflictDoNothing();
    return reply.send({ ok: true });
  });

  /**
   * Wie viele Menschen gerade in EINEM Spiel stecken - suchend oder spielend.
   *
   * Warum eine eigene Zeile und nicht die Tischliste: `/tables` zeigt
   * ausschliesslich Tische im Zustand `waiting`. Wer gerade eine Partie
   * spielt, ist darin unsichtbar, und eine Anzeige "3 aktive Spieler", die
   * beim Spielstart auf 1 faellt, ist schlechter als gar keine.
   *
   * Bewusst spielunabhaengig: Die Zeile kennt kein einzelnes Spiel, sie
   * zaehlt besetzte Plaetze. Botsitze zaehlen nicht mit (accountId ist null).
   */
  app.get('/api/games/:gameId/aktiv', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const { gameId } = z.object({ gameId: gameIdSchema }).parse(request.params);
    const [zeile] = await deps.db
      .select({ anzahl: sql<number>`count(distinct ${s.tableSeat.accountId})::int` })
      .from(s.tableSeat)
      .innerJoin(s.gameTable, eq(s.tableSeat.tableId, s.gameTable.id))
      // Hausspieler (hausrunden.ts) sind Bots mit Konto — keine Aktiven.
      .innerJoin(s.account, eq(s.tableSeat.accountId, s.account.id))
      .where(
        and(
          eq(s.gameTable.gameId, gameId),
          sql`${s.gameTable.status} in ('waiting','running')`,
          eq(s.account.hausspieler, false),
        ),
      );
    return reply.send({ aktiv: zeile?.anzahl ?? 0 });
  });

  /**
   * Dasselbe ueber ALLE Spiele — fuer die Kopfzeile des Homescreens.
   * `distinct` zaehlt jeden Menschen einmal, auch wenn er (Wartetisch plus
   * laufende Partie) auf zwei Plaetzen sitzt.
   */
  app.get('/api/aktiv', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (_request, reply) => {
    const [zeile] = await deps.db
      .select({ anzahl: sql<number>`count(distinct ${s.tableSeat.accountId})::int` })
      .from(s.tableSeat)
      .innerJoin(s.gameTable, eq(s.tableSeat.tableId, s.gameTable.id))
      .innerJoin(s.account, eq(s.tableSeat.accountId, s.account.id))
      .where(
        and(
          sql`${s.gameTable.status} in ('waiting','running')`,
          eq(s.account.hausspieler, false),
        ),
      );
    return reply.send({ aktiv: zeile?.anzahl ?? 0 });
  });

  /** Vorbelegung fuer den Regelsatz-Editor. Der Inhalt kommt aus dem Modul. */
  app.get('/api/games/:gameId/defaults', async (request, reply) => {
    const { gameId } = z.object({ gameId: gameIdSchema }).parse(request.params);
    const module = requireModule(gameId as GameId);
    if (module.meta.nurIos) requireSpielbar(gameId, plattformVon(request), umfang);
    const seatCounts = module.meta.seatCounts;

    return reply.send({
      config: module.defaultConfig(),
      protocolVersion: module.protocolVersion,
      seatCounts,
      rounds: Object.fromEntries(
        seatCounts.map((seats) => [seats, module.meta.suggestedRounds(seats)]),
      ),
      /*
       * Seit dem 05.12.2026: was die Spielwahl als Rundenzahl anbietet
       * (`rundenWahl`, leer = keine Wahl) und was ohne Wahl gilt.
       */
      rundenWahl: Object.fromEntries(seatCounts.map((seats) => [seats, rundenWahl(gameId as GameId, seats)])),
      rundenStandard: Object.fromEntries(seatCounts.map((seats) => [seats, rundenFuer(gameId as GameId, seats)])),
      suchSitze: module.meta.suchSitze ?? null,
      /*
       * Seit dem 22.09.2026: Daten, mit denen ein Bildschirm den Regelsatz vor
       * der Partie einstellen laesst (Golf: Kurse und Themen), und ob er das
       * in der Lobby noch darf. Unbesehen aus dem Modul, siehe game-api.
       */
      lobby: module.lobbyDaten?.() ?? null,
      regelnInDerLobby: module.meta.regelnInDerLobby === true,
    });
  });

  /**
   * Die Spielarten eines Spiels (seit dem 28.11.2026): fertige Regelsaetze mit
   * Kennung, die erste ist die Vorgabe. Unbesehen aus dem Modul
   * (`GameMeta.spielarten`) — der Client zeichnet die Karten und schickt die
   * `config` der gewaehlten an Suche oder Tischbau, ohne sie abzuschreiben.
   *
   * Eigene Route und kein Feld in `/defaults`: Der Einstieg braucht die
   * Spielarten sofort beim Oeffnen, die Vorgabe erst beim Regeleditor; und
   * ein Spiel ohne Spielarten antwortet mit einer leeren Liste statt mit
   * einem Feld, das jeder Leser auf `undefined` pruefen muss.
   */
  app.get('/api/games/:gameId/spielarten', async (request, reply) => {
    const { gameId } = z.object({ gameId: gameIdSchema }).parse(request.params);
    const module = requireModule(gameId as GameId);
    if (module.meta.nurIos) requireSpielbar(gameId, plattformVon(request), umfang);
    return reply.send({
      spielarten: (module.meta.spielarten ?? []).map((art) => ({
        id: art.id,
        config: art.config,
        ...(art.runden !== undefined ? { runden: art.runden } : {}),
      })),
    });
  });

  // -------------------------------------------------------------------------
  // Clans (Plan 9.3)
  // -------------------------------------------------------------------------

  /**
   * Clanliste zum Beitreten, mit optionaler Namenssuche.
   *
   * Oeffentlich fuer angemeldete Konten — man muss sehen koennen, wohin man
   * eintreten kann. Mitgliedernamen stehen hier bewusst nicht drin, die gibt
   * es erst in der Einzelansicht.
   */
  app.get('/api/clubs', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const query = z
      .object({ search: z.string().trim().max(40).optional() })
      .parse(request.query);
    const [clubs, pending] = await Promise.all([
      listClubs(deps.db, { search: query.search }),
      pendingRequestsOf(deps.db, accountId),
    ]);
    return reply.send({ clubs, pending });
  });

  const createClubSchema = z.object({
    name: z.string().min(NAME_MIN).max(NAME_MAX),
    crest: z.enum(CRESTS),
    motto: z.string().max(MOTTO_MAX).nullish(),
    joinMode: z.enum(['open', 'on_request']).optional(),
    minTrophies: z.number().int().min(0).max(100_000).optional(),
  });

  app.post('/api/clubs', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = createClubSchema.parse(request.body);
    const created = await createClub(deps.db, accountId, body);
    return reply.status(201).send(created);
  });

  const clubParams = z.object({ clubId: z.string().uuid() });
  const memberParams = z.object({
    clubId: z.string().uuid(),
    accountId: z.string().uuid(),
  });
  const warParams = z.object({
    clubId: z.string().uuid(),
    warId: z.string().uuid(),
  });

  app.get('/api/clubs/:clubId', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    return reply.send(await clubDetail(deps.db, clubId, accountId));
  });

  app.patch('/api/clubs/:clubId', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    const body = z
      .object({
        name: z.string().min(NAME_MIN).max(NAME_MAX).optional(),
        crest: z.enum(CRESTS).optional(),
        motto: z.string().max(MOTTO_MAX).nullish(),
        joinMode: z.enum(['open', 'on_request']).optional(),
        minTrophies: z.number().int().min(0).max(100_000).optional(),
        defaultRuleSetId: z.string().uuid().nullish(),
      })
      .parse(request.body);
    await updateClub(deps.db, clubId, accountId, body);
    return reply.send({ ok: true });
  });

  /** Beitreten: sofort bei offenen Clans, sonst als Anfrage. */
  app.post('/api/clubs/:clubId/join', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    return reply.send(await joinClub(deps.db, clubId, accountId));
  });

  /** Eigene Anfrage zuruecknehmen. */
  app.delete('/api/clubs/:clubId/join', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    await cancelJoinRequest(deps.db, clubId, accountId);
    return reply.send({ ok: true });
  });

  /** Austreten. Beim Admin rueckt das aelteste Mitglied nach. */
  app.delete('/api/clubs/:clubId/members/me', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    await leaveClub(deps.db, clubId, accountId);
    return reply.send({ ok: true });
  });

  app.post('/api/clubs/:clubId/requests/:accountId/accept', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const adminId = await requireAccount(request);
    const params = memberParams.parse(request.params);
    await acceptJoinRequest(deps.db, params.clubId, adminId, params.accountId);
    return reply.send({ ok: true });
  });

  app.post('/api/clubs/:clubId/requests/:accountId/reject', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const adminId = await requireAccount(request);
    const params = memberParams.parse(request.params);
    await rejectJoinRequest(deps.db, params.clubId, adminId, params.accountId);
    return reply.send({ ok: true });
  });

  app.patch('/api/clubs/:clubId/members/:accountId', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const adminId = await requireAccount(request);
    const params = memberParams.parse(request.params);
    const { role } = z.object({ role: z.enum(['admin', 'vize', 'elder', 'member', 'guest']) }).parse(request.body);
    await setMemberRole(deps.db, params.clubId, adminId, params.accountId, role);
    return reply.send({ ok: true });
  });

  app.delete('/api/clubs/:clubId/members/:accountId', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const adminId = await requireAccount(request);
    const params = memberParams.parse(request.params);
    await kickMember(deps.db, params.clubId, adminId, params.accountId);
    return reply.send({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Clanchat
  // -------------------------------------------------------------------------

  /**
   * Nachrichten lesen. `seit` holt nur Neueres — der Client fragt im
   * Sekundentakt nach und schickt den Zeitstempel seiner juengsten Zeile mit.
   */
  app.get('/api/clubs/:clubId/messages', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    const { seit } = z.object({ seit: z.string().datetime().optional() }).parse(request.query);
    const messages = await listMessages(
      deps.db,
      clubId,
      accountId,
      seit ? new Date(seit) : undefined,
    );
    return reply.send({ messages });
  });

  app.post('/api/clubs/:clubId/messages', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    const { body } = z.object({ body: z.string().min(1).max(MAX_LAENGE) }).parse(request.body);
    return reply.send(await postMessage(deps.db, clubId, accountId, body));
  });

  app.delete('/api/clubs/:clubId/messages/:messageId', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const params = z
      .object({ clubId: z.string().uuid(), messageId: z.string().uuid() })
      .parse(request.params);
    await deleteMessage(deps.db, params.clubId, params.messageId, accountId);
    return reply.send({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Clankrieg
  // -------------------------------------------------------------------------

  app.get('/api/clubs/:clubId/war', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    return reply.send(await warState(deps.db, clubId, accountId));
  });

  /** Gegner suchen. Wartet schon einer, sind beide sofort im Krieg. */
  app.post('/api/clubs/:clubId/war/search', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    return reply.send(await searchWar(deps.db, clubId, accountId));
  });

  /** Einen bestimmten Clan herausfordern. */
  app.post('/api/clubs/:clubId/war/challenge', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { clubId } = clubParams.parse(request.params);
    const { gegnerId } = z.object({ gegnerId: z.string().uuid() }).parse(request.body);
    await challengeWar(deps.db, clubId, gegnerId, accountId);
    return reply.send({ ok: true });
  });

  app.post('/api/clubs/:clubId/war/:warId/accept', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { warId } = warParams.parse(request.params);
    await acceptWar(deps.db, warId, accountId);
    return reply.send({ ok: true });
  });

  /** Suche beenden oder Herausforderung ablehnen. Laufende Kriege nicht. */
  app.delete('/api/clubs/:clubId/war/:warId', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { warId } = warParams.parse(request.params);
    await cancelWar(deps.db, warId, accountId);
    return reply.send({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Regelsaetze
  // -------------------------------------------------------------------------

  app.get('/api/rulesets', async (request, reply) => {
    const accountId = await requireAccount(request);
    const { game } = z.object({ game: gameIdSchema }).parse(request.query);
    return reply.send(await listRuleSets(deps.db, accountId, game));
  });

  app.post('/api/rulesets', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = z
      .object({
        gameId: gameIdSchema,
        name: z.string().min(1).max(60),
        config: z.unknown(),
        seats: z.number().int(),
        rounds: z.number().int(),
        ruleSetId: z.string().uuid().optional(),
      })
      .parse(request.body);

    return reply.status(201).send(await saveRuleSet(deps.db, { accountId, ...body }));
  });

  // -------------------------------------------------------------------------
  // Lobby und Tische
  // -------------------------------------------------------------------------

  /**
   * Beitritt nur zu einem Spiel, das auf dieser Plattform freigegeben ist.
   *
   * Wer schon sitzt, darf immer zurueck: `joinTable` gibt ihm seinen Platz
   * unveraendert, und eine laufende Partie soll nicht daran sterben, dass
   * das Spiel inzwischen auf `bald` steht.
   */
  const pruefeBeitritt = async (
    request: FastifyRequest,
    tableId: string,
    accountId: string,
  ): Promise<void> => {
    const { table, seats } = await tableWithSeats(deps.db, tableId);
    if (seats.some((seat) => seat.accountId === accountId)) return;
    requireSpielbar(table.gameId, plattformVon(request), umfang);
    await pruefeAppTisch(request, table.gameId, tableId);
  };

  /**
   * Die App ist jugendfrei (`APP_JUGENDFREI` in games/registry.ts): Von dort
   * kommt niemand an einen Tisch, dessen Regeln ueber die Grenze gehen — sonst
   * saesse er an einem auf der Webseite angelegten Tisch doch vor den
   * Schlucken.
   */
  const pruefeAppTisch = async (
    request: FastifyRequest,
    gameId: GameId,
    tableId: string,
  ): Promise<void> => {
    if (!istAppHerkunft(request.headers.origin) || !appZaehmt(gameId)) return;
    if (!taugtFuerApp(gameId, await tableRules(deps.db, tableId))) {
      throw conflict('tischNichtInDerApp');
    }
  };

  app.get('/api/tables', async (request, reply) => {
    const accountId = await requireAccount(request);
    const query = z
      .object({
        game: gameIdSchema,
        seats: z.coerce.number().int().optional(),
        rounds: z.coerce.number().int().optional(),
      })
      .parse(request.query);
    requireSpielbar(query.game, plattformVon(request), umfang);

    const clubs = await clubsFor(deps.db, accountId);
    return reply.send(
      await listTables(deps.db, {
        gameId: query.game,
        seats: query.seats,
        rounds: query.rounds,
        clubIds: clubs.map((c) => c.id),
      }),
    );
  });

  app.post('/api/tables', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = createTableSchema.parse(request.body);
    requireSpielbar(body.gameId, plattformVon(request), umfang);
    if (istAppHerkunft(request.headers.origin)) {
      body.config = appRegeln(body.gameId, body.config);
    }
    // Clantisch ohne clubId: den ersten (und in der Beta einzigen) Clan nehmen.
    let clubId = body.clubId;
    if (body.visibility === 'club_only' && !clubId) {
      const clubs = await clubsFor(deps.db, accountId);
      clubId = clubs[0]?.id;
    }
    // Wer hier mit `fillWithBots` anlegt, hat in einem Spiel „Gegen Bots"
    // gewählt (Lobby, Tafelrunde, Golf, Poker …): ein Bot-Tisch, ohne
    // Trophäen und mit der Bot-Verteilung der Kisten. Die Mitspielersuche legt
    // ihre Tische nicht hier an (suche/vermittlung.ts).
    const table = await createTable(deps.db, { accountId, ...body, clubId, botTisch: body.fillWithBots === true });
    // Wer einen Tisch aufmacht, sucht nicht mehr: Sonst zieht ihn die
    // Vermittlung 30 Sekunden spaeter aus dem eigenen Tisch an einen fremden.
    deps.vermittlung?.verlaesstAlle(accountId);
    return reply.status(201).send(table);
  });

  /**
   * Der Tisch zu einem Beitrittscode — ohne beizutreten.
   *
   * Zwei Wege statt einem, weil man vor dem Beitritt sehen will, WOHIN man
   * geht: Ein vertippter Code soll nicht stumm an irgendeinen Tisch fuehren.
   * Die Route steht vor `/api/tables/:tableId` in der Datei, liegt aber
   * ohnehin auf einer anderen Segmentzahl.
   */
  app.get('/api/tables/code/:code', async (request, reply) => {
    const accountId = await requireAccount(request);
    const { code } = z.object({ code: z.string().min(1).max(24) }).parse(request.params);
    const table = await tischPerCode(deps.db, code);
    const { seats } = await tableWithSeats(deps.db, table.id);
    // Wer schon sitzt, kommt immer an seinen Platz zurueck — auch wenn das
    // Spiel hier inzwischen nicht mehr freigegeben ist. Neu dazu nicht.
    if (!seats.some((seat) => seat.accountId === accountId)) {
      requireSpielbar(table.gameId, plattformVon(request), umfang);
      await pruefeAppTisch(request, table.gameId, table.id);
    }
    const gastgeber = seats.find((seat) => seat.accountId)?.accountId ?? null;
    const [konto] = gastgeber
      ? await deps.db
          .select({ displayName: s.account.displayName })
          .from(s.account)
          .where(eq(s.account.id, gastgeber))
      : [];
    return reply.send({
      tableId: table.id,
      gameId: table.gameId,
      seats: table.seats,
      occupied: seats.filter((seat) => seat.accountId).length,
      host: konto?.displayName ?? null,
      visibility: table.visibility,
    });
  });

  /** Beitreten per Code. Ein Aufruf, damit zwischen Suchen und Setzen nichts passt. */
  app.post(
    '/api/tables/code/:code/join',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const { code } = z.object({ code: z.string().min(1).max(24) }).parse(request.params);
      const table = await tischPerCode(deps.db, code);
      await pruefeBeitritt(request, table.id, accountId);
      // Nicht-oeffentlich: erst die Zusage des Gastgebers (tables/anfragen.ts).
      if (await stelltAnfrage(table.id, accountId)) {
        return reply.send({ tableId: table.id, angefragt: true });
      }
      await joinTable(deps.db, table.id, accountId);
      deps.vermittlung?.verlaesstAlle(accountId);
      deps.runtime.notify(table.id);
      // Der Code ist die Einladung: Wer ihn einloest, hat sie angenommen.
      deps.push?.einladungAngenommen(table.id, accountId);
      return reply.send({ tableId: table.id });
    },
  );

  /** Clantisch pausieren — Zugtimer und 24h-Verfall stehen still. */
  app.post('/api/tables/:tableId/pause', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    await deps.runtime.pause(tableId, accountId);
    deps.runtime.notify(tableId);
    return reply.send({ ok: true });
  });

  /** Pausierten Clantisch fortsetzen. */
  app.post('/api/tables/:tableId/resume', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    await deps.runtime.unpause(tableId, accountId);
    deps.runtime.notify(tableId);
    return reply.send({ ok: true });
  });

  app.get('/api/tables/:tableId', async (request, reply) => {
    // Anmeldepflicht wie bei allen Nachbarrouten. Ohne sie konnte jeder
    // anonym die Konto-Kennungen aller Sitze eines privaten Clantisches
    // abfragen und ueber die Profilsuche mit Namen verknuepfen.
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    const { table, seats } = await tableWithSeats(deps.db, tableId);
    if (
      table.visibility === 'club_only' &&
      !seats.some((seat) => seat.accountId === accountId)
    ) {
      if (!table.clubId) throw notFound('tableUnknown');
      await requireClubMember(deps.db, table.clubId, accountId);
    }
    return reply.send({ table, seats });
  });

  /** Wer am Tisch sitzt, muss nachlesen koennen, welche Regeln hier gelten. */
  app.get('/api/tables/:tableId/rules', async (request, reply) => {
    await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    return reply.send({ config: await tableRules(deps.db, tableId) });
  });

  /**
   * Braucht dieser Beitritt die Zusage des Gastgebers? Dann wird statt des
   * Hinsetzens eine Anfrage gestellt, der Gastgeber bekommt eine Mitteilung,
   * und die Antwort sagt `angefragt` — der Bildschirm wartet dann auf die
   * Zusage (GET …/anfrage). Wer schon sitzt, kommt wie immer an seinen Platz.
   */
  async function stelltAnfrage(tableId: string, accountId: string): Promise<boolean> {
    const { table, seats } = await tableWithSeats(deps.db, tableId);
    if (!brauchtZusage(table)) return false;
    // Eingeladen (tables/tischeinladung.ts): Die Zusage hat der Einladende
    // schon gegeben, eine zweite Anfrage an ihn waere Buerokratie.
    if (tischEinladungen.istEingeladen(tableId, accountId)) return false;
    if (seats.some((seat) => seat.accountId === accountId)) return false;
    await stelleAnfrage(deps.db, tableId, accountId);
    const gastgeber = gastgeberVon(seats);
    if (gastgeber) deps.push?.anfrageGestellt(tableId, gastgeber, accountId);
    return true;
  }

  /** Offene Beitrittsanfragen — nur der Gastgeber sieht sie. */
  app.get('/api/tables/:tableId/anfragen', async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    const anfragen = await offeneAnfragen(deps.db, tableId, accountId);
    return reply.send({
      anfragen: anfragen.map((a) => ({ accountId: a.accountId, displayName: a.displayName })),
    });
  });

  /** Der Gastgeber nimmt eine Anfrage an oder lehnt sie ab. */
  app.post(
    '/api/tables/:tableId/anfragen/:accountId',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const gastgeber = await requireAccount(request);
      const { tableId, accountId } = z
        .object({ tableId: z.string().uuid(), accountId: z.string().uuid() })
        .parse(request.params);
      const { annehmen } = z.object({ annehmen: z.boolean() }).parse(request.body);
      await entscheide(deps.db, tableId, gastgeber, accountId, annehmen);
      if (annehmen) {
        deps.vermittlung?.verlaesstAlle(accountId);
        // Der neue Sitz geht an alle Verbundenen, und ist der Tisch damit
        // voll, startet die Partie von selbst — wie beim direkten Beitritt.
        deps.runtime.notify(tableId);
      }
      return reply.send({ ok: true });
    },
  );

  /** Was aus der eigenen Anfrage wurde: offen, angenommen oder abgelehnt. */
  app.get('/api/tables/:tableId/anfrage', async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    return reply.send({ stand: await anfrageStand(deps.db, tableId, accountId) });
  });

  /** Eigene Anfrage zuruecknehmen. */
  app.delete('/api/tables/:tableId/anfrage', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    await zieheAnfrageZurueck(deps.db, tableId, accountId);
    return reply.send({ ok: true });
  });

  app.post('/api/tables/:tableId/join', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    await pruefeBeitritt(request, tableId, accountId);
    if (await stelltAnfrage(tableId, accountId)) {
      return reply.send({ ok: true, angefragt: true });
    }
    await joinTable(deps.db, tableId, accountId);
    // Wer sich an einen Tisch setzt, steht nicht mehr in der Schnellsuche.
    deps.vermittlung?.verlaesstAlle(accountId);
    // Die schon Verbundenen sollen sehen, dass sich der Tisch fuellt - und
    // wenn er damit voll ist, startet die Partie von selbst.
    deps.runtime.notify(tableId);
    return reply.send({ ok: true });
  });

  /**
   * Einen Freund an den wartenden Tisch einladen (tables/tischeinladung.ts).
   * Antwortet mit dem, was am Tisch darunter steht: `benachrichtigt` oder
   * `nichtErreichbar` (keine App, Mitteilungen aus, Push abgeschaltet).
   */
  app.post('/api/tables/:tableId/einladen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    const { accountId: gastId } = z.object({ accountId: z.string().uuid() }).parse(request.body ?? {});
    const { gameId } = await pruefeTischEinladung(deps.db, tableId, accountId, gastId);
    tischEinladungen.merke(tableId, gastId);
    const [einlader] = await deps.db
      .select({ displayName: s.account.displayName })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    const status = deps.push
      ? await deps.push.tischEinladen(tableId, gameId, einlader?.displayName ?? '', gastId)
      : 'nichtErreichbar';
    return reply.send({ status });
  });

  /**
   * Vor dem Start straffrei. Danach greift die Verlassen-Logik am Tisch.
   *
   * Mit einer Ausnahme: Ein laufender Tisch, an dem nur noch Bots sitzen
   * wuerden, wird geschlossen statt weitergespielt (verlasseKiTisch). Die
   * Partie wird dabei weggeworfen und nicht abgerechnet — Aufgeben soll keine
   * Abkuerzung zu Trophaeen und Erfahrung sein.
   *
   * Davon wieder ausgenommen: Wer schon ausgeschieden ist, gibt nichts mehr
   * auf (`platzFest`). Die Bots spielen zu Ende, und gebucht wird wie fuer
   * jemanden, der bis zum Schluss zusieht — auch das Minus fuer einen
   * hinteren Platz.
   */
  app.post('/api/tables/:tableId/leave', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { tableId } = z.object({ tableId: z.string().uuid() }).parse(request.params);
    // `endgueltig`: Die Startseite verlaesst eine LAUFENDE Partie ausdruecklich (X, „Tisch
    // verlassen“, mit Hinweis auf die Trophaeen). Ohne die Angabe bleibt alles wie bisher —
    // die Spielbildschirme rufen `leave` auch beim blossen Zurueck, und das darf keine laufende
    // Partie aufgeben.
    const { endgueltig } = z.object({ endgueltig: z.boolean().optional() }).parse(request.body ?? {});
    // Vermerkt wird es am Sitz, sonst boete die Startseite den Tisch gleich
    // wieder als „Weiterspielen“ an (Test Robin und Tom, 05.12.2026).
    const vermerkeAmSitz = () =>
      deps.db
        .update(s.tableSeat)
        .set({ verlassenAm: new Date() })
        .where(and(eq(s.tableSeat.tableId, tableId), eq(s.tableSeat.accountId, accountId)));
    if (deps.runtime.platzFest(tableId, accountId) && (await istKiTisch(deps.db, tableId, accountId))) {
      await vermerkeAmSitz();
    } else if (await verlasseKiTisch(deps.db, tableId, accountId)) {
      await deps.runtime.verwirf(tableId);
    } else {
      const { table } = await tableWithSeats(deps.db, tableId);
      if (table.status === 'finished' || table.status === 'abandoned') {
        // Schon vorbei: Wer hier verlassen will, ist schon draussen. Die Startseite haelt den
        // Banner vom letzten Laden und schickt das X auch fuer einen Tisch, den der Zurueck-Pfeil
        // auf einem anderen Weg geschlossen hat oder der zu Ende ist — `leaveLobby` antwortete
        // darauf 409 `tableAlreadyStarted`, und die Startseite meldete „Der Tisch liess sich
        // nicht verlassen“ (Filler-Ueberarbeitung Punkt 7, 06.12.2026, auf Staging nachgestellt).
      } else if (table.status === 'running' && (table.gameId === 'wuerfelglanz' || endgueltig)) {
        // Ein Bot uebernimmt den Sitz fuer den Rest der Partie (`markLeft`), die Strafe bucht
        // das Ende der Partie.
        await deps.runtime.verlasseLaufendenTisch(tableId, accountId);
        await vermerkeAmSitz();
      } else if (table.gameId !== 'wuerfelglanz' || table.status === 'waiting') {
        await leaveLobby(deps.db, tableId, accountId);
      }
    }
    deps.runtime.notify(tableId);
    return reply.send({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Mitspieler suchen
  // -------------------------------------------------------------------------

  /**
   * Die Suche hat keine offene Leitung, sondern wird abgefragt.
   *
   * Der WebSocket taugt hier nicht: Er kennt nur Raeume je Tisch, und ein
   * Suchender hat noch keinen Tisch (`realtime/gateway.ts`). Statt eine
   * kontobezogene Zweitverbindung zu bauen, fragt der Client im Sekundentakt
   * nach — dasselbe Nachfragen ist zugleich sein Lebenszeichen, und damit
   * loest ein Weg beide Aufgaben.
   */
  function sucheVermittlung(): Vermittlung {
    if (!deps.vermittlung) throw notFound('matchmakingUnavailable');
    return deps.vermittlung;
  }

  /**
   * Haengt an einen Suchstand Name und Bild der Wartenden an (Tafelrunde neu,
   * 27.11.2026: "die Suche zeigt, wer schon da ist"). Die Schlange liefert nur
   * Kennungen; hier kommt EINE Abfrage fuer alle dazu, und das Bild geht wie
   * ueberall nur als URL heraus, nie als Bytes (siehe `avatar` im Schema).
   * Eine Kennung ohne Konto (gerade geloescht) faellt still heraus.
   */
  async function mitWartenden(stand: Suchstand) {
    if (stand.wartende.length === 0) return { ...stand, wartende: [] };
    const zeilen = await deps.db
      .select({
        id: s.account.id,
        name: s.account.displayName,
        hatBild: sql<boolean>`${s.account.avatar} is not null`,
      })
      .from(s.account)
      .where(inArray(s.account.id, [...stand.wartende]));
    const nachId = new Map(zeilen.map((z) => [z.id, z]));
    return {
      ...stand,
      wartende: stand.wartende.flatMap((id) => {
        const z = nachId.get(id);
        return z ? [{ id, name: z.name, bildUrl: z.hatBild ? `/api/avatars/${id}` : null }] : [];
      }),
    };
  }

  /** Suche beginnen. Antwortet schon mit dem ersten Stand. */
  app.post('/api/suche/:gameId', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { gameId } = z.object({ gameId: gameIdSchema }).parse(request.params);
    requireSpielbar(gameId, plattformVon(request), umfang);
    // Optionaler Regelsatz (Spielart); ohne Rumpf gilt die Vorgabe des Moduls.
    // Optional auch die Sitzzahl (Filler Extreme zu viert, seit dem
    // 23.11.2026) — welche Zahl ein Spiel zulaesst, prueft die Vermittlung.
    const { config, sitze } = z
      .object({ config: z.unknown().optional(), sitze: z.number().int().optional() })
      .parse(request.body ?? {});
    return reply.send(
      await mitWartenden(
        await sucheVermittlung().betritt(
          gameId,
          accountId,
          // Aus der App jugendfrei, auch ohne mitgeschickten Regelsatz: Sonst
          // suchte sie mit der Vorgabe des Moduls, und die hat den Trinkmodus an.
          (istAppHerkunft(request.headers.origin) ? appRegeln(gameId, config) : config) ?? null,
          sitze ?? null,
        ),
      ),
    );
  });

  /**
   * Nachfragen. Der Client ruft das im Sekundentakt — deshalb die
   * grosszuegige Ratengrenze und nicht die des Schreibens (60/Minute waeren
   * nach einer Minute Suchen erschoepft).
   */
  app.get('/api/suche/:gameId', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { gameId } = z.object({ gameId: gameIdSchema }).parse(request.params);
    return reply.send(await mitWartenden(await sucheVermittlung().abruf(gameId, accountId)));
  });

  /** Suche abbrechen. */
  app.post('/api/suche/:gameId/abbrechen', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { gameId } = z.object({ gameId: gameIdSchema }).parse(request.params);
    sucheVermittlung().verlaesst(gameId, accountId);
    return reply.send({ ok: true });
  });

  // Quick-Play, Favoriten, „zuletzt gespielt" (Startseiten-Umbau, 28.11.2026).
  schnellspielRouten(app, {
    db: deps.db,
    requireAccount,
    plattform: plattformVon,
    umfang,
    vermittlung: deps.vermittlung,
    arenaWartende: deps.arenaWartende,
    notify: (tableId) => deps.runtime.notify(tableId),
    pruefeAppTisch,
    mitWartenden,
    zufall: deps.schnellspielZufall,
    limitSchreiben: LIMIT_SCHREIBEN,
    limitAllgemein: LIMIT_ALLGEMEIN,
  });

  // -------------------------------------------------------------------------
  // Ranglisten
  // -------------------------------------------------------------------------

  app.get('/api/rankings/:gameId', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    await requireAccount(request);
    const { gameId } = z.object({ gameId: gameIdSchema }).parse(request.params);
    const query = z
      .object({
        limit: z.coerce.number().int().optional(),
        offset: z.coerce.number().int().optional(),
      })
      .parse(request.query);
    return reply.send(await rankingForGame(deps.db, gameId, query.limit, query.offset));
  });

  app.get('/api/rankings', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    await requireAccount(request);
    const query = z
      .object({
        limit: z.coerce.number().int().optional(),
        offset: z.coerce.number().int().optional(),
      })
      .parse(request.query);
    return reply.send(await overallRanking(deps.db, query.limit, query.offset));
  });

  // -------------------------------------------------------------------------
  // Bestleistungen je Inhalt (Bahn, Kurs, Paket) — seit dem 22.09.2026
  // -------------------------------------------------------------------------

  /**
   * Eine eigene Pruefung fuer die Inhaltskennung statt nur eines Zod-Fehlers:
   * `invalidInput` sagte dem Bildschirm nur "irgendetwas stimmt nicht", und
   * eine falsch zusammengesetzte Bahnkennung ist genau der Fehler, den man beim
   * Einbau im Client sucht. Das Muster ist dasselbe wie im Schreibweg
   * (`istInhaltId`), damit keine Zeile entsteht, die hier nicht abrufbar ist.
   */
  const inhaltIdSchema = z.string().refine(istInhaltId);

  /** Die besten zwanzig fuer einen Inhalt plus der eigene Platz. */
  app.get(
    '/api/games/:gameId/bestleistungen/:inhaltId',
    { config: { rateLimit: LIMIT_ALLGEMEIN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const params = z
        .object({ gameId: gameIdSchema, inhaltId: z.string() })
        .parse(request.params);
      if (!inhaltIdSchema.safeParse(params.inhaltId).success) {
        throw badRequest('inhaltUngueltig');
      }
      return reply.send(
        await bestenlisteFuer(deps.db, params.gameId, params.inhaltId, accountId),
      );
    },
  );

  /** Alle eigenen Bestleistungen eines Spiels, juengste zuerst. */
  app.get('/api/me/bestleistungen/:gameId', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const { gameId } = z.object({ gameId: gameIdSchema }).parse(request.params);
    return reply.send(await eigeneBestleistungen(deps.db, accountId, gameId));
  });

  // -------------------------------------------------------------------------
  // Diagnose (Feldherr)
  // -------------------------------------------------------------------------

  /**
   * Aufnehmen darf jeder Angemeldete: Es ist die Messung des eigenen
   * Geraets an der eigenen Partie. Lesen darf nur die Aufsicht — die
   * Sammlung ueber alle Partien ist etwas anderes als der eigene
   * Mitschnitt. Der ganze Zweck steht in docs/FELDHERR-DIAGNOSE.md.
   */
  app.post(
    '/api/diagnose/feldherr',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const body = diagnoseSchema.parse(request.body);

      /**
       * Der Tisch wird nachgesehen, nicht geglaubt: Ein unbekanntes
       * Saatkorn im Feld `tisch` liefe sonst in einen Fremdschluessel-
       * Fehler und damit in einen 500er — fuer eine Meldung, die im
       * Zweifel trotzdem wertvoll ist. Ohne Tisch wird sie eben ohne
       * Zuordnung abgelegt.
       */
      let tableId: string | null = null;
      if (body.kopf.tisch) {
        const [zeile] = await deps.db
          .select({ id: s.gameTable.id })
          .from(s.gameTable)
          .where(eq(s.gameTable.id, body.kopf.tisch));
        tableId = zeile?.id ?? null;
      }

      const gespeichert = await nimmAuf(deps.db, {
        accountId,
        tableId,
        seat: body.kopf.sitz,
        grund: body.grund,
        abIndex: body.ab ?? 0,
        rumpf: request.body,
      });

      /**
       * Auch eine verworfene Meldung ist ein `ok`. Ein Geraet, das ein
       * Nein bekaeme, faenge an zu wiederholen — und belastete genau die
       * Leitung, auf der die Partie laeuft, die wir gerade untersuchen.
       */
      return reply.send({ ok: true, gespeichert });
    },
  );

  app.get(
    '/api/diagnose/feldherr',
    { config: { rateLimit: LIMIT_ALLGEMEIN } },
    async (request, reply) => {
      await requireAufsicht(request);
      const query = z
        .object({
          seit: z.string().optional(),
          tisch: z.string().uuid().optional(),
          grenze: z.coerce.number().int().min(1).max(5000).optional(),
        })
        .parse(request.query);

      const seit = query.seit ? new Date(query.seit) : undefined;
      if (seit && Number.isNaN(seit.getTime())) throw badRequest('invalidInput');

      const zeilen = await lies(deps.db, {
        seit,
        tableId: query.tisch,
        grenze: query.grenze ?? 2000,
      });
      return reply.send({ zeilen, grenze: query.grenze ?? 2000 });
    },
  );

  /** Welche Partien ueberhaupt Mitschnitte haben — der Einstieg in die Suche. */
  app.get(
    '/api/diagnose/feldherr/tische',
    { config: { rateLimit: LIMIT_ALLGEMEIN } },
    async (request, reply) => {
      await requireAufsicht(request);
      const query = z
        .object({ stunden: z.coerce.number().int().min(1).max(24 * 30).optional() })
        .parse(request.query);
      const seit = new Date(Date.now() - (query.stunden ?? 48) * 3600_000);
      return reply.send({ seit, tische: await uebersicht(deps.db, seit) });
    },
  );

  // -------------------------------------------------------------------------
  // Mememory: Vorschlagskasten und Motivkatalog
  // -------------------------------------------------------------------------

  /**
   * Die freigegebenen HOCHGELADENEN Motive — nicht der ganze Katalog.
   *
   * Die 88 Grundmotive stehen im Spielmodul und liegen unter public/; der
   * Server kennt sie nicht und soll sie nicht kennen. Der Client haengt
   * diese Liste beim Tischaufmachen als `zusatz` an die `config`, und das
   * Modul legt sie zu seinem eigenen Katalog.
   *
   * Angemeldet sein muss dafuer niemand: Es sind Kennungen, keine Daten,
   * und die Bilder dahinter liegen ohnehin offen.
   */
  app.get('/api/mememory/motive', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (_request, reply) => {
    // `namen` kommt mit, weil das Brett den Namen eines gefundenen Paares
    // einblendet. Nur die hochgeladenen haben einen — die 88 Grundmotive
    // heissen nirgends anders als in ihrer Kennung.
    //
    // `grund` seit dem 27. August: Die Sammlungsseite zeigt auch, was noch
    // FEHLT, und dafuer braucht sie den ganzen Topf. Der Client kennt keine
    // Spielregeln und damit auch die 88 Kennungen nicht (siehe regeln.ts);
    // eine zweite Abschrift im Client waere die Abschrift, die auslaeuft.
    // Der Server darf das Modul kennen — er tut es ohnehin ueber die
    // Modulliste.
    // `toene` seit dem 28. August: Welche Motive einen Ton haben, muss der
    // Client VOR dem ersten Wurf wissen. Sonst fragte er fuer jedes fliegende
    // Meme erst an und bekaeme bei 88 stummen Grundmotiven fast immer eine
    // Absage — ein Abruf je Wurf, nur um nichts abzuspielen.
    return reply.send({
      grund: MOTIVE,
      hochgeladen: await freieKennungen(deps.db),
      namen: await freieNamen(deps.db),
      toene: await toneKennungen(deps.db),
    });
  });

  /**
   * Bild eines freigegebenen Motivs.
   *
   * Oeffentlich, weil es auf der Karte des Gegenuebers landet. Kurz
   * zwischengespeichert wie das Profilbild — ein Brett zeigt dasselbe Motiv
   * zweimal, und beide Karten sollen nicht zweimal laden.
   */
  app.get('/api/mememory/motive/:kennung', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const { kennung } = z
      .object({ kennung: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/) })
      .parse(request.params);
    const { typ, bytes, marke } = await bildVon(deps.db, kennung);

    /**
     * Kurze Frist plus ETag statt langer Frist.
     *
     * Seit die Aufsicht ein Motiv nachtraeglich neu zuschneiden kann, bleibt
     * die Kennung gleich, waehrend sich das Bild aendert. Mit den frueheren
     * fuenf Minuten sah man die Korrektur bis zu fuenf Minuten lang nicht.
     * Jetzt fragt der Browser nach einer halben Minute kurz nach und bekommt
     * meist ein 304 ohne Rumpf — billiger als das Bild und immer aktuell.
     */
    if (request.headers['if-none-match'] === marke) {
      return reply
        .header('etag', marke)
        .header('cache-control', 'public, max-age=30, must-revalidate')
        .header('cross-origin-resource-policy', BILD_FUER_ALLE)
        .status(304)
        .send();
    }
    return reply
      .header('content-type', typ)
      .header('etag', marke)
      .header('cache-control', 'public, max-age=30, must-revalidate')
      .header('cross-origin-resource-policy', BILD_FUER_ALLE)
      .send(bytes);
  });

  /**
   * Der Ton eines freigegebenen Motivs.
   *
   * Eigener Endpunkt und nicht im Bild mit drin: Ein Ton ist ein zweites
   * Stueck Inhalt mit eigenem Typ, und die allermeisten Motive haben keinen.
   * Wer keinen hat, bekommt hier eine klare Absage statt eines leeren
   * Rumpfes — der Client merkt sich das und fragt nicht wieder.
   *
   * Dieselbe kurze Frist mit ETag wie beim Bild: Die Marke haengt an
   * `geprueftAm` und wechselt, sobald die Aufsicht den Ton austauscht.
   */
  app.get(
    '/api/mememory/motive/:kennung/ton',
    { config: { rateLimit: LIMIT_ALLGEMEIN } },
    async (request, reply) => {
      const { kennung } = z
        .object({ kennung: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/) })
        .parse(request.params);
      const { typ, bytes, marke } = await tonVon(deps.db, kennung);

      if (request.headers['if-none-match'] === marke) {
        return reply
          .header('etag', marke)
          .header('cache-control', 'public, max-age=30, must-revalidate')
          .header('cross-origin-resource-policy', BILD_FUER_ALLE)
          .status(304)
          .send();
      }
      return reply
        .header('content-type', typ)
        .header('etag', marke)
        .header('cache-control', 'public, max-age=30, must-revalidate')
        .header('cross-origin-resource-policy', BILD_FUER_ALLE)
        .send(bytes);
    },
  );

  /**
   * Was das eigene Konto noch darf.
   *
   * Gebraucht wird das fuer den Stapel: Wer acht Bilder aus der Galerie
   * waehlt, aber nur noch drei einreichen darf, soll das VOR dem
   * Zuschneiden erfahren. Ohne diese Auskunft merkt er es am vierten Bild —
   * nachdem er es zurechtgerueckt hat.
   *
   * `frei: null` heisst unbegrenzt und gilt fuer die Aufsicht: Was sie
   * hochlaedt, ist sofort im Spiel und wartet nirgends.
   */
  app.get('/api/mememory/eigene', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const [konto] = await deps.db
      .select({ isStaff: s.account.isStaff })
      .from(s.account)
      .where(eq(s.account.id, accountId));
    if (konto?.isStaff) return reply.send({ offen: 0, frei: null, hoechstens: OFFEN_MAX });

    const offen = await offeneVon(deps.db, accountId);
    return reply.send({ offen, frei: Math.max(0, OFFEN_MAX - offen), hoechstens: OFFEN_MAX });
  });

  /**
   * Ein Bild einreichen.
   *
   * Jeder Angemeldete darf das — der Vorschlagskasten ist ausdruecklich
   * offen, sonst haette er keinen Zweck. Ins Spiel kommt es erst durch die
   * Aufsicht. Wer selbst Aufsicht ist, kann mit `direkt` daran vorbei;
   * fuer alle anderen ist das Feld wirkungslos statt ein Fehler, damit ein
   * mitgeschickter Wert nicht die Einreichung verliert.
   */
  app.post('/api/mememory/vorschlaege', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = z
      .object({
        bild: z.string().max(BILD_MAX_ZEICHEN),
        titel: z.string().max(TITEL_MAX).nullable().optional(),
        direkt: z.boolean().optional(),
      })
      .parse(request.body);

    const [konto] = await deps.db
      .select({ isStaff: s.account.isStaff })
      .from(s.account)
      .where(eq(s.account.id, accountId));

    const ergebnis = await einreichen(deps.db, {
      accountId,
      bild: body.bild,
      titel: body.titel ?? null,
      direkt: Boolean(body.direkt) && Boolean(konto?.isStaff),
      // Die Grenze haengt am Konto, nicht am Knopf — sonst widerspraeche sie
      // der Auskunft aus /api/mememory/eigene, die es schon immer so haelt.
      istStaff: Boolean(konto?.isStaff),
    });
    return reply.send(ergebnis);
  });

  /**
   * Was im Kasten liegt. Nur die Aufsicht — ein wartendes Bild hat noch
   * niemand angesehen, und genau deshalb wartet es.
   */
  app.get('/api/mememory/vorschlaege', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    await requireAufsicht(request);
    return reply.send({
      vorschlaege: await offeneVorschlaege(deps.db),
      freigegeben: await freieMotive(deps.db),
    });
  });

  /**
   * Wie viele Vorschlaege warten. Die Zahl am Briefkasten, sonst nichts —
   * deshalb ohne Bilder und ohne Namen, aber mit derselben Sperre: Wer
   * nicht Aufsicht ist, hat auch an der Zahl nichts verloren.
   */
  app.get('/api/mememory/vorschlaege/anzahl', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    await requireAufsicht(request);
    return reply.send({ offen: await anzahlOffen(deps.db) });
  });

  app.post(
    '/api/mememory/vorschlaege/:kennung/freigeben',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      await requireAufsicht(request);
      const accountId = await requireAccount(request);
      const { kennung } = z.object({ kennung: z.string().max(40) }).parse(request.params);
      await freigeben(deps.db, kennung, accountId);
      return reply.send({ ok: true });
    },
  );

  /**
   * Ein Motiv nachtraeglich aendern: Name, Zuschnitt oder beides.
   *
   * Nur die Aufsicht, und bewusst unter derselben Kennung — sonst zeigte
   * jeder Tisch, der das Motiv schon in seiner `config` stehen hat,
   * anschliessend eine leere Karte.
   */
  app.patch(
    '/api/mememory/motive/:kennung',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      await requireAufsicht(request);
      const accountId = await requireAccount(request);
      const { kennung } = z.object({ kennung: z.string().max(40) }).parse(request.params);
      const body = z
        .object({
          titel: z.string().max(TITEL_MAX).nullable().optional(),
          bild: z.string().max(BILD_MAX_ZEICHEN).optional(),
          /**
           * Der Ton. `null` nimmt ihn weg — deshalb `nullable` und nicht nur
           * `optional`: Das eine heisst "nicht angefasst", das andere
           * "geloescht", und beides muss sich unterscheiden lassen.
           */
          ton: z.string().max(TON_MAX_ZEICHEN).nullable().optional(),
        })
        .parse(request.body);
      if (body.titel === undefined && body.bild === undefined && body.ton === undefined) {
        throw badRequest('invalidInput');
      }

      await aendern(deps.db, kennung, body, accountId);
      return reply.send({ ok: true });
    },
  );

  /**
   * Ablehnen und Herausnehmen sind derselbe Handgriff: Die Zeile geht weg.
   * Ein abgelehntes Bild aufzubewahren waere ein Bilderfriedhof aus genau
   * dem Material, das man nicht aufbewahren will.
   */
  app.delete(
    '/api/mememory/motive/:kennung',
    { config: { rateLimit: LIMIT_SCHREIBEN } },
    async (request, reply) => {
      await requireAufsicht(request);
      const { kennung } = z.object({ kennung: z.string().max(40) }).parse(request.params);
      await loeschen(deps.db, kennung);
      return reply.send({ ok: true });
    },
  );

  // -------------------------------------------------------------------------
  // Mememory: Sammlung und Emote-Gurt
  // -------------------------------------------------------------------------

  /**
   * Aufgedeckte Motive gutschreiben.
   *
   * Gemeldet wird vom Client — er weiss, was aufgedeckt wurde; der Server
   * muesste dafuer in den Spielzustand sehen, und das ist die Grenze, die
   * diese Plattform nicht ueberschreitet. Der Preis steht in sammlung.ts:
   * Die Sammlung ist Schmuck, kein Preis, und wer sich selbst Bilder in eine
   * Liste schreibt, betruegt niemanden ausser sich.
   */
  app.post('/api/mememory/sammlung', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = z
      .object({ kennungen: z.array(z.string().max(40)).max(MELDUNG_MAX) })
      .parse(request.body);
    return reply.send(await merkeGesehen(deps.db, accountId, body.kennungen));
  });

  /** Die eigene Sammlung samt Gurt, Schloessern und dem Zufallsschalter. */
  app.get('/api/mememory/sammlung', { config: { rateLimit: LIMIT_ALLGEMEIN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const gesammelt = await sammlungVon(deps.db, accountId);
    const imGurt = gesammelt
      .filter((z) => z.platz !== null)
      .sort((a, b) => a.platz! - b.platz!);
    return reply.send({
      gesammelt,
      gurt: imGurt.map((z) => z.kennung),
      // Stellung fuer Stellung zum Gurt: Fach 1, 2, 3. Eine eigene Liste und
      // kein Feld an der Kennung, weil das Schloss zum FACH gehoert.
      gesperrt: imGurt.map((z) => z.gesperrt),
      zufall: await zufallVon(deps.db, accountId),
      hoechstens: GURT_MAX,
    });
  });

  /**
   * Den Gurt neu belegen. Die Liste ist die ganze Wahrheit: Was nicht
   * darinsteht, verliert seinen Platz — und sein Schloss.
   */
  app.put('/api/mememory/sammlung/gurt', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = z
      .object({
        kennungen: z.array(z.string().max(40)).max(GURT_MAX),
        // Optional: Ein Client, der den Zufallsmodus nicht kennt, schickt sie
        // nicht mit und soll trotzdem seinen Gurt setzen koennen.
        gesperrt: z.array(z.boolean()).max(GURT_MAX).optional(),
      })
      .parse(request.body);
    return reply.send({
      gurt: await setzeGurt(deps.db, accountId, body.kennungen, body.gesperrt ?? []),
    });
  });

  /**
   * Den Zufallsgurt ein- oder ausschalten.
   *
   * Eine eigene Route und kein Feld im Gurt-Aufruf: Der Schalter soll sofort
   * wirken, der Gurt kommt dagegen erst, wenn der Client eine halbe Sekunde
   * lang keinen weiteren Tipp mehr gesehen hat. Beides in einem Aufruf hiesse,
   * dass ein Umlegen des Schalters die halbfertige Auswahl darunter mit
   * festschreibt.
   */
  app.put('/api/mememory/sammlung/zufall', { config: { rateLimit: LIMIT_SCHREIBEN } }, async (request, reply) => {
    const accountId = await requireAccount(request);
    const body = z.object({ an: z.boolean() }).parse(request.body);
    await setzeZufall(deps.db, accountId, body.an);
    return reply.send({ zufall: body.an });
  });

  // `analyse`: Dieser Server kennt die Nutzungsanalyse samt Abschnitt im
  // Datenschutztext. Die App fragt erst dann nach der Einwilligung (client/src/analyse.ts).
  app.get('/api/health', async (_request, reply) => reply.send({ ok: true, analyse: true }));

  /**
   * Feedback vom Staging-Widget (nur `me.stage === 'staging'` zeigt es im
   * Client, siehe FeedbackWidget.tsx). Reicht Screenshot und Beschreibung
   * als Issue an den internen bro-server durch — der Nutzer sieht davon
   * nichts, nur ob es geklappt hat.
   */
  app.post(
    '/api/feedback',
    { config: { rateLimit: LIMIT_SCHREIBEN }, bodyLimit: FEEDBACK_BODY_LIMIT },
    async (request, reply) => {
      const accountId = await requireAccount(request);
      const body = z
        .object({
          beschreibung: z.string().min(1).max(4000),
          screenshot: z.string().max(FEEDBACK_BILD_MAX_ZEICHEN).optional(),
          seite: z.string().max(500),
        })
        .parse(request.body);

      if (!deps.feedbackZielUrl || !deps.feedbackZielToken) {
        throw new AppError(503, 'feedbackNichtEingerichtet', 'error.feedbackNichtEingerichtet');
      }

      const [konto] = await deps.db
        .select({ displayName: s.account.displayName })
        .from(s.account)
        .where(eq(s.account.id, accountId));

      /*
       * Der Titel kommt aus der Beschreibung, NICHT aus der Seite: Dieser
       * Client ist eine Einzelseiten-Anwendung ohne Router, `seite` ist
       * praktisch immer "/". Ein Board voller Karten namens "Feedback: /"
       * waere unbrauchbar. Die Seite steht weiter im Rumpf.
       */
      const ersteZeile = body.beschreibung.split('\n')[0]!.trim();
      const titel = ersteZeile.length > 80 ? `${ersteZeile.slice(0, 77)}…` : ersteZeile;

      const formular = new FormData();
      formular.set('titel', titel);
      formular.set('beschreibung', `${body.beschreibung}\n\nSeite: ${body.seite}`);
      formular.set('melder', konto?.displayName ?? accountId);
      // Der Zielserver bedient mehrere Mandanten; ohne Angabe naehme er den
      // aeltesten. Brauweg gehoert zu Broweg selbst.
      formular.set('mandant', 'broweg');
      formular.set('art', 'BUG');
      if (body.screenshot) {
        const passung = /^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i.exec(body.screenshot);
        if (passung) {
          const [, mimeType, base64] = passung;
          // Feldname `bilder`: die Gegenstelle nimmt bis zu fuenf Bilder
          // entgegen (upload.array), auch wenn hier immer genau eines kommt.
          const endung = mimeType === 'image/png' ? 'png' : 'jpg';
          formular.set(
            'bilder',
            new Blob([Buffer.from(base64, 'base64')], { type: mimeType }),
            `screenshot.${endung}`,
          );
        }
      }

      const antwort = await fetch(deps.feedbackZielUrl, {
        method: 'POST',
        headers: { authorization: `Bearer ${deps.feedbackZielToken}` },
        body: formular,
      }).catch(() => null);

      if (!antwort || !antwort.ok) {
        throw new AppError(502, 'feedbackFehlgeschlagen', 'error.feedbackFehlgeschlagen');
      }

      return reply.send({ ok: true });
    },
  );

  // -------------------------------------------------------------------------
  // Client
  // -------------------------------------------------------------------------

  /**
   * Der gebaute Client wird vom selben Server ausgeliefert.
   *
   * Damit gibt es genau einen Ursprung: Das Sitzungs-Cookie gilt ohne
   * Sonderfall auch fuer den WebSocket, es braucht kein CORS und keine zweite
   * Domain. In der Entwicklung uebernimmt Vite diese Rolle und reicht /api und
   * /ws hierher weiter.
   */
  if (deps.clientDir) {
    void app.register(fastifyStatic, { root: deps.clientDir });

    /*
     * Die Raid-Seiten liegen fertig gebaut im Client und wären sonst in der
     * Produktion per Adresse erreichbar, obwohl ihr Gateway dort gar nicht
     * läuft. Dieselbe Frage wie in realtime/umfang-gateways.ts (ohne UMFANG,
     * also staging und lokal, ist alles an). Nur die Seiten selbst: Die
     * Titelbilder und übrigen Dateien unter /raid/ bleiben erreichbar.
     * Geprüft wird der Dateipfad, den die Auslieferung sieht (entschlüsselt,
     * ohne doppelte Striche und `..`), sonst käme `//raid/` daran vorbei.
     */
    app.addHook('onRequest', async (request, reply) => {
      const datei = (request.params as { '*'?: string } | undefined)?.['*'];
      if (datei === undefined) return;
      const pfad = posix.normalize(`/${datei}`).toLowerCase();
      if (!pfad.startsWith('/raid/') || !(pfad.endsWith('/') || pfad.endsWith('.html'))) return;
      if (!imUmfang(umfang, pfad === '/raid/br.html' ? 'royale' : 'raid')) {
        return reply.status(404).send({ code: 'notFound', messageKey: 'error.notFound' });
      }
    });

    // Caching des Clients steuern.
    //
    // index.html traegt keinen Hash und verweist auf die gehashten Bundles.
    // Wird sie gecacht, zeigt eine alte index.html nach einem Deploy auf ein
    // Bundle, das es nicht mehr gibt - und die Seite bleibt weiss. Also nie
    // cachen. Die Assets darunter aendern bei jeder Aenderung ihren Namen und
    // duerfen deshalb dauerhaft im Cache bleiben.
    app.addHook('onSend', async (request, reply) => {
      const path = request.url.split('?')[0] ?? '';
      if (path.startsWith('/api') || path.startsWith('/ws')) return;
      if (path.startsWith('/assets/')) {
        reply.header('cache-control', 'public, max-age=31536000, immutable');
      } else if (/\.(png|jpe?g|webp|svg|webmanifest)$/.test(path)) {
        // Bilder und Manifest tragen keinen Hash im Namen, aendern sich aber
        // selten. Eine Stunde Cache spart beim Start vom Homescreen ein paar
        // Dutzend Rueckfragen, ohne dass ein neues Icon lange alt bleibt.
        reply.header('cache-control', 'public, max-age=3600');
      } else {
        // index.html und jede SPA-Route: nie cachen, damit ein Deploy sofort
        // greift und keine alte Seite auf ein verschwundenes Bundle zeigt.
        reply.header('cache-control', 'no-cache');
      }
    });

    // Die Loesch-Anleitung, die Google Play als Web-Link verlangt — unter einer
    // Adresse, die man auch vorlesen kann. Die Datei liegt neben den
    // Rechtstexten (client/public/rechtliches/konto-loeschen.html); ohne diese
    // Route bekaeme /konto-loeschen die index.html der App.
    app.get('/konto-loeschen', async (_request, reply) =>
      reply.header('cache-control', 'no-cache').sendFile('rechtliches/konto-loeschen.html'),
    );

    app.setNotFoundHandler((request, reply) => {
      const path = request.url.split('?')[0] ?? '';

      // API und WebSocket bleiben ehrliche 404.
      if (path.startsWith('/api') || path.startsWith('/ws')) {
        return reply.status(404).send({ code: 'notFound', messageKey: 'error.notFound' });
      }

      // Eine fehlende Datei mit Endung (ein altes Bundle, ein Bild) darf NICHT
      // die index.html zurueckbekommen: Ein Browser, der ein veraltetes
      // /assets/index-XXXX.js anfragt, bekaeme sonst HTML als "JavaScript"
      // geliefert und die Seite bliebe weiss. Nur echte Navigationsrouten der
      // Einzelseiten-Anwendung erhalten die index.html - und die ungecacht.
      if (path.startsWith('/assets/') || /\.[a-z0-9]+$/i.test(path)) {
        return reply.status(404).send({ code: 'notFound', messageKey: 'error.notFound' });
      }
      return reply.header('cache-control', 'no-cache').sendFile('index.html');
    });
  }

  return app;
}
