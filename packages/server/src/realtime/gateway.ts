/**
 * WebSocket-Vermittlung.
 *
 * Verbindungen werden Tischen zugeordnet, Zustandsaenderungen als gefilterte
 * Sicht je Sitz verteilt. Der Client haelt keinen eigenen Verlauf: Beim
 * Wiederverbinden schickt der Server die vollstaendige aktuelle Sicht plus
 * Partiestand.
 */

import { and, eq, inArray, sql } from 'drizzle-orm';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Server } from 'node:http';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { z } from 'zod';

import type { BotLevel } from '@brauweg/game-api';

import { botNamenFuer } from '../botnamen.js';
import type { Db } from '../db/types.js';
import * as s from '../db/schema.js';
import { AppError, conflict, forbidden } from '../errors.js';
import { type SessionInfo, sessionFromToken } from '../auth/service.js';
import { PartyRuntime } from '../runtime/party.js';
import {
  hatBotNamen,
  isReadyToStart,
  istUebungstisch,
  schrumpfeAufBesetzte,
  setSeatBot,
  setSeatColor,
  setTableBotLevel,
  setzeTischregeln,
  tableRules,
  sitzfarbWuensche,
  tableBotLevel,
  tableWithSeats,
} from '../tables/service.js';
import {
  appRegeln,
  appZaehmt,
  taugtFuerApp,
  plattformErlaubt,
  requireModule,
} from '../games/registry.js';
import { requireClubMember } from '../clubs/service.js';
import type { AdminListe } from '../admin.js';
import type { HausspielerTarnung } from '../hausrunden.js';
import { APP_ORIGIN } from '../http/app.js';
import { Fehlerprotokoll } from './fehlerprotokoll.js';
import { FUNK_ANFANG, funkBremse, type FunkStand } from './funkbremse.js';
import {
  ENVELOPE_VERSION,
  type ClientMessage,
  type EmoteMessage,
  type ReaktionMessage,
  type ServerMessage,
  type KartechoMessage,
  type KartfunkMessage,
  type TaktMessage,
  errorMessage,
  moduleVersionAccepted,
} from './protocol.js';
import { EMOTE_PAUSE_MS, besitztEmote, istEmote } from '../emotes.js';
import { herkunftErlaubt } from './ws-herkunft.js';

/**
 * Ab welcher gemeldeten Modulversion ein Client Reaktionen vertraegt.
 *
 * Wer weniger meldet, bekommt sie nicht — siehe die Begruendung in
 * `reaktion()`. Die Zahl gehoert zum Spiel, das den Kanal benutzt
 * (Mememory, protocolVersion 2), gilt aber fuer jedes weitere gleich.
 */
const REAKTION_AB_MODULVERSION = 2;

/**
 * Ab welcher Version ein Client ein MOTIV als Reaktion versteht.
 *
 * Seit dem 26. August kann statt eines Emojis ein gesammeltes Meme fliegen.
 * Ein Client der Version 2 kennt die Nachricht, nicht aber das Feld `motiv`
 * — er zeigte das Emoji Nummer 0 und damit etwas anderes, als der Absender
 * geschickt hat. Lieber nichts als das Falsche.
 */
const MOTIV_AB_MODULVERSION = 3;

/** Obergrenze der Zahlen in einem Kartfunk: acht Karts zu je 40 Werten (client/src/minispiele/kart/funk.ts). */
const KARTFUNK_WERTE = 8 * 40;
/**
 * Obergrenze im Funk von BroLegends (seit dem 08.12.2026): Der Gastgeber funkt die ganze Welt — bis zu vier
 * Champions (2 gegen 2) zu je 50 Zahlen, Bauten, bis zu 48 Vasallen, Dschungel, Geschosse, Felder
 * (client/src/minispiele/brolegends/funk.ts, WERTE_MAX).
 */
const BROLEGENDS_WERTE = 800;

interface Connection {
  readonly socket: WebSocket;
  readonly accountId: string;
  /** Kam der Handshake aus der App? Siehe `GatewayOptions.appOrigins`. */
  readonly ausApp: boolean;
  /**
   * Kam der Handshake aus der iOS-App (Herkunft `brauweg://app`)? Nur fuer
   * die Tarnung der Hausspieler, die dort einen eigenen Schalter hat.
   */
  readonly ausIos: boolean;
  /**
   * Broweg-Admin mit verdeckter Vertretung (admin.ts)? Beim Verbinden und bei
   * jedem `join` nachgeschlagen (die Liste merkt es sich, das kostet nichts):
   * Wer den Admin-Code einloest, waehrend die Verbindung offen ist, haette
   * sonst bis zum naechsten Verbindungsaufbau keinen Knopf. Nur wahr, wo
   * `ADMIN_VERTRETUNG` an ist.
   */
  admin: boolean;
  tableId: string | null;
  /** Beginn des laufenden Ratenfensters. */
  fensterStart: number;
  imFenster: number;
  /** Wann diese Verbindung zuletzt einen Zuruf abgesetzt hat. */
  letzterEmote: number;
  /** Wann diese Verbindung zuletzt einen Takt-Herzschlag abgesetzt hat. */
  letzterTakt: number;
  /** Stand der Kartfunk-Bremse (funkbremse.ts). */
  funk: FunkStand;
  /** Wann diese Verbindung zuletzt eine Reaktion abgesetzt hat. */
  letzteReaktion: number;
  /**
   * Wann diese Verbindung zuletzt eine Reaktion MIT MOTIV abgesetzt hat.
   *
   * Ein eigener Deckel neben `letzteReaktion`, weil ein Bild etwas anderes
   * ist als ein Zeichen: Das Emoji sitzt am Rand, das Motiv fliegt quer
   * ueber das Brett — und der Gegner will sich in derselben Zeit Karten
   * merken. Eines je Sekunde statt vier.
   */
  letztesMotiv: number;
  /**
   * Wie weit diese Verbindung mit dem anwachsenden Teil der Sicht beliefert
   * ist (GameModule.viewCursor). Nur Feldherr hat so einen Teil; bei allen
   * anderen bleibt der Wert 0 und aendert nichts.
   *
   * Steht auf null, solange nichts gesendet wurde — dann geht die volle
   * Sicht raus. Auf null zurueckgesetzt wird er bei jedem Tischwechsel:
   * Die Marke gehoert zu EINER Partie, und ein alter Stand an einem neuen
   * Tisch waere genau das Loch, das die Marke verhindern soll.
   */
  sichtStand: number | null;
  /**
   * Protokollversion, die diese Verbindung beim `join` gemeldet hat.
   *
   * Sie entscheidet, ob die Sicht als Ausschnitt rausgehen darf. Ein Client
   * mit aelterer Version liest die Zugliste als vollstaendig — bekaeme er
   * einen Ausschnitt, rechnete er ab dem ersten Zug eine andere Partie.
   * Genau das passiert bei jedem Deploy: Der Server startet neu, alle
   * offenen Geraete verbinden sich neu, und die haben noch das alte
   * Programm im Speicher.
   */
  moduleVersion: number;
  /**
   * Warteschlange dieser Verbindung: Nachrichten werden der Reihe nach
   * abgearbeitet, nicht nebeneinander.
   *
   * Ohne sie ueberholt ein synchron weitergereichter Herzschlag den Zug
   * desselben Absenders, der noch auf die Datenbank wartet — und die
   * Gegenseite bekommt die Erlaubnis, ueber den Takt dieses Zuges hinaus zu
   * rechnen. Siehe die Kette in `accept`.
   */
  kette: Promise<void>;
  /**
   * Sieht der Spieler gerade hin? Wahr ab dem Verbinden und nach jedem
   * `join`, falsch nach `hintergrund` — das schickt nur die App, wenn sie
   * vom Bildschirm verschwindet. Danach richten sich die Push-Mitteilungen
   * (`imVordergrund`, push/anlaesse.ts).
   */
  vordergrund: boolean;
}

/** Hoechstens so viele offene Verbindungen je Konto. */
export const VERBINDUNGEN_JE_KONTO = 8;
const NACHRICHTEN_FENSTER_MS = 10_000;
const NACHRICHTEN_JE_FENSTER = 120;

/**
 * Form jeder eingehenden Nachricht.
 *
 * Vorher wurde nur die Versionsnummer geprueft und alles andere
 * durchgereicht - eine erfundene tableId landete so als Datenbankfehler im
 * Log, ein erfundener Sitz als Regelverstoss tief in der Engine.
 */
const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('join'),
    tableId: z.string().uuid(),
    moduleVersion: z.number().int().min(0).max(1000),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('action'),
    tableId: z.string().uuid(),
    action: z.unknown(),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('leave'),
    tableId: z.string().uuid().optional(),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.enum(['addBot', 'removeBot']),
    tableId: z.string().uuid(),
    seat: z.number().int().min(0).max(11),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('setBotLevel'),
    tableId: z.string().uuid(),
    level: z.enum(['anfaenger', 'standard', 'experte', 'genie']),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('setSeatColor'),
    tableId: z.string().uuid(),
    /*
     * Platz in der Farbtabelle des Bildschirms, kein Farbwert. Die Obergrenze
     * ist grosszuegig (siehe MAX_SITZFARBE): Ein groesserer Farbvorrat soll
     * keine Serveraenderung kosten.
     */
    farbe: z.number().int().min(0).max(63),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('setRules'),
    tableId: z.string().uuid(),
    /*
     * Der ganze neue Regelsatz, nicht ein Unterschied: Was er bedeutet, prueft
     * das Modul (`validateConfig` in `setzeTischregeln`), nicht dieses Schema.
     */
    config: z.record(z.string(), z.unknown()),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('startNow'),
    tableId: z.string().uuid(),
    /** Rundenzahl, die der Startende erst in der Lobby waehlt (Golf: Loecher). */
    rounds: z.number().int().min(1).max(100).optional(),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('emote'),
    tableId: z.string().uuid(),
    // Die Laenge deckelt hier nur grob; welche Kennungen es gibt, entscheidet
    // istEmote — eine erfundene faellt still durch.
    emote: z.string().min(1).max(40),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('reaktion'),
    tableId: z.string().uuid(),
    /*
     * Platz im Zeichenvorrat des Clients, keine Zeichenkette. Der Server
     * weiss nicht, welches Emoji das ist, und soll es nicht wissen: Eine
     * Zahl kann kein Schimpfwort sein. Die Obergrenze ist grosszuegig, damit
     * ein spaeterer, groesserer Vorrat keine Serveraenderung braucht.
     */
    zeichen: z.number().int().min(0).max(63),
    /*
     * Statt eines Emojis kann ein gesammeltes Motiv fliegen. Das ist die
     * einzige Stelle, an der bei einer Reaktion eine Zeichenkette ueber die
     * Leitung geht — und sie ist trotzdem kein Freitext: Geprueft wird die
     * Form, und das Bild dahinter liefert der Server nur aus, wenn es
     * freigegeben ist (siehe memes.ts, `bildVon` filtert auf 'frei'). Ein
     * wartender oder erfundener Vorschlag erreicht die Gegenseite also nicht
     * als Bild, sondern gar nicht.
     */
    motiv: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/).optional(),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    type: z.literal('takt'),
    tableId: z.string().uuid(),
    takt: z.number().int().min(0).max(10_000_000),
    grenzTakt: z.number().int().min(0).max(10_000_000),
    // Pruefsumme ist eine Basis-36-Zahl; 16 Zeichen sind mehr als genug.
    pruef: z.string().max(16),
    /**
     * Wie viele Zuege der Absender aus der Serverliste schon bekommen hat.
     *
     * Damit weiss die Gegenseite, ob IHR letzter Zug drueben angekommen ist —
     * die Frage, an der der Gleichschritt haengt (siehe `bestaetigt` im Kern).
     * Optional, weil aeltere Clients das Feld nicht senden; dann faellt der
     * Empfaenger auf die alte Regel zurueck.
     */
    zuege: z.number().int().min(0).max(10_000_000).optional(),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    /*
     * Funk des Kartrennens (seit dem 06.12.2026): der Stand der Karts, die
     * dieses Geraet faehrt (sein eigenes, beim Gastgeber dazu die Bots), und
     * was es seit dem letzten Funk gezuendet hat. Wie der Takt KEINE Aktion
     * — kein Partiestand, kein Schnappschuss —, nur weitergereicht. Nur
     * Zahlen: Der Server kennt das Format nicht und braucht es nicht; er
     * deckelt die Menge und stempelt den Sitz.
     */
    type: z.literal('kartfunk'),
    tableId: z.string().uuid(),
    /** Rennuhr des Absenders in Sekunden. */
    zeit: z.number().finite().min(-60).max(3600),
    /** Je Kart eine feste Zahl von Werten (client/src/minispiele/kart/funk.ts); acht Karts passen. */
    d: z.array(z.number().finite()).max(Math.max(KARTFUNK_WERTE, BROLEGENDS_WERTE)),
    /** Ereignisse (Item gezuendet), je eines eine kurze Zahlenreihe. */
    e: z.array(z.array(z.number().finite()).max(8)).max(8).optional(),
    /*
     * Seit dem 08.12.2026 (Netz-Ausgleich): `echo` ist eine Uhrzeit des Absenders in ms — der Server schickt
     * sie ihm als `kartecho` sofort zurueck, und der Absender misst daran seinen Ping. `l` ist seine
     * geschaetzte Laufzeit zum Server (halber Ping, ms); sie geht an die anderen mit, damit die den Versatz
     * der Rennuhren um die ganze Strecke Absender → Server → Empfaenger berichtigen koennen. Beides optional:
     * Aeltere Clients senden es nicht.
     */
    echo: z.number().finite().min(0).max(1e10).optional(),
    l: z.number().int().min(0).max(5000).optional(),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    /*
     * Die App ist vom Bildschirm verschwunden (visibilitychange). Kein Tisch
     * noetig: Die Aussage gilt fuer die Verbindung. Zurueck in den
     * Vordergrund meldet das `join`, das der Client beim Zurueckkommen
     * ohnehin schickt (useTable.ts, `resync`).
     */
    type: z.literal('hintergrund'),
    tableId: z.string().uuid().optional(),
  }),
  z.object({
    v: z.literal(ENVELOPE_VERSION),
    game: z.string().max(40).optional(),
    /*
     * Ein Broweg-Admin laesst sich verdeckt vom Bot vertreten (admin.ts):
     * Knopf „Bot uebernimmt". Fuer alle anderen Konten ein Fehler.
     */
    type: z.literal('vertreten'),
    tableId: z.string().uuid(),
  }),
]);

/** Liest das Sitzungs-Cookie aus dem Handshake. */
function cookieValue(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

/**
 * Marke, hinter der die App ihr Sitzungstoken als Unterprotokoll mitschickt.
 *
 * Die iOS-Huelle laedt den Client aus dem App-Paket und ist damit eine
 * fremde Herkunft; WebKit gibt ihr das Sitzungs-Cookie nicht mit (siehe
 * `APP_ORIGIN` in `http/app.ts`). Eigene Kopfzeilen kann ein WebSocket im
 * Browser nicht setzen — die Liste der Unterprotokolle ist das Einzige, was
 * beim Handshake mitgeht. Bewusst nicht in der Adresse: Adressen landen in
 * Zugriffsprotokollen und Fehlerberichten, Kopfzeilen nicht.
 *
 * Das Token ist Base64url (`auth/secrets.ts: newToken`) und damit ohne
 * Umweg ein gueltiger Protokollname.
 */
export const TOKEN_PROTOKOLL = 'brauweg-token';

/** Token aus `Sec-WebSocket-Protocol`, oder undefined. */
function protokollToken(header: string | string[] | undefined): string | undefined {
  const zeile = Array.isArray(header) ? header.join(',') : header;
  if (!zeile) return undefined;
  const teile = zeile.split(',').map((teil) => teil.trim());
  if (teile[0] !== TOKEN_PROTOKOLL) return undefined;
  return teile[1] || undefined;
}

export interface GatewayOptions {
  readonly cookieName?: string;
  /**
   * Erlaubte Herkuenfte des Handshakes: die eigene Adresse und die der
   * iOS-Huelle. Das Sitzungs-Cookie ist `sameSite: lax`, deshalb schicken
   * heutige Browser es bei fremder Herkunft ohnehin nicht mit - diese
   * Pruefung ist die zweite Schicht. Leer heisst: keine Pruefung (Tests).
   */
  readonly allowedOrigins?: readonly string[];
  /**
   * Sitzungspruefung. Injizierbar, damit sich im Test deterministisch
   * nachstellen laesst, dass sie dauert - genau dann entstand die Luecke, in
   * der eingehende Nachrichten verloren gingen.
   */
  readonly lookupSession?: (token: string | undefined) => Promise<SessionInfo | null>;
  /**
   * Herkuenfte der App (`APP_ORIGINS` in http/app.ts). Nur damit weiss der
   * Gateway, welche Verbindung aus der App kommt — die
   * App ist jugendfrei (`APP_JUGENDFREI` in games/registry.ts).
   */
  readonly appOrigins?: readonly string[];
  readonly iosOrigin?: string;
  /**
   * Hausspieler (src/hausrunden.ts) am Tisch NICHT als Bot kennzeichnen.
   * Vorgabe aus; eingeschaltet nur dort, wo `hausspielerTarnung` es sagt.
   * Getrennt nach Webseite (mit Android) und iOS-App; `true` heisst beides.
   */
  readonly hausspielerTarnen?: boolean | HausspielerTarnung;
  /**
   * Broweg-Admins, die sich verdeckt vom Bot vertreten lassen duerfen
   * (admin.ts). Nur uebergeben, wo `ADMIN_VERTRETUNG` an ist — fehlt es, ist
   * niemand Admin, und `vertreten` wird abgewiesen.
   */
  readonly admins?: Pick<AdminListe, 'istAdmin'>;
  /**
   * Push-Mitteilungen (push/anlaesse.ts): Der Gateway meldet, wenn eine
   * Partie anlaeuft — nur er startet sie (`ensureStarted`).
   */
  readonly push?: {
    partieGestartet(laufzeit: Pick<PartyRuntime, 'get'>, tableId: string): void;
  };
  /**
   * Uhr der Kartfunk-Bremse, Vorgabe `Date.now`. Injizierbar, weil sich das
   * Guthaben sonst waehrend des Tests nachfuellt: Am 24.12.2026 kamen auf
   * einem vollen CI-Rechner 15 statt hoechstens 12 Funke durch, ohne dass an
   * der Bremse etwas falsch war.
   */
  readonly funkUhr?: () => number;
}

export class Gateway {
  private readonly fehler = new Fehlerprotokoll('Tischverbindung');
  private readonly wss: WebSocketServer;
  private readonly upgrade: (anfrage: IncomingMessage, socket: Duplex, kopf: Buffer) => void;
  private readonly httpServer: Server;
  private readonly connections = new Set<Connection>();
  private readonly byTable = new Map<string, Set<Connection>>();
  private readonly cookieName: string;
  private readonly lookupSession: (token: string | undefined) => Promise<SessionInfo | null>;
  private readonly appOrigins: readonly string[];
  private readonly hausspielerTarnen: HausspielerTarnung;
  private readonly admins: GatewayOptions['admins'];
  private readonly push: GatewayOptions['push'];
  private readonly funkUhr: () => number;

  constructor(
    server: Server,
    private readonly db: Db,
    private readonly runtime: PartyRuntime,
    options: GatewayOptions = {},
  ) {
    this.httpServer = server;
    this.cookieName = options.cookieName ?? 'brauweg_session';
    this.appOrigins = options.appOrigins ?? [];
    const tarnung = options.hausspielerTarnen;
    this.hausspielerTarnen =
      typeof tarnung === 'object' ? tarnung : { web: tarnung === true, ios: tarnung === true };
    this.admins = options.admins;
    this.push = options.push;
    this.funkUhr = options.funkUhr ?? Date.now;
    this.lookupSession =
      options.lookupSession ?? ((token) => sessionFromToken(this.db, token));
    // maxPayload: ohne Grenze nimmt ws bis 100 MiB je Nachricht an - ein
    // Dutzend davon beendet den Prozess. Der groesste echte Zug bleibt weit
    // unter einem Kilobyte.
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: 64 * 1024,
      /**
       * Nachrichten ueber einem Kilobyte werden komprimiert (RFC 7692,
       * `permessage-deflate`). `ws` laesst das ab Werk aus, und deshalb ging
       * bis zum 19.09.2026 jede Sicht als roher JSON-Text heraus.
       *
       * Der Anlass ist Tafelrunde: Seit jeder Spieler ALLE Kaempfe der Runde
       * mit Protokoll bekommt (game-tafelrunde/src/sicht.ts), ist die groesste
       * Sicht einer Partie zu acht 60 kB — gemessen mit
       * `werkzeug/sichtgroesse.mjs` in jenem Paket. Komprimiert sind daraus
       * 6,6 kB: Ein Ablaufprotokoll ist tausendfach dasselbe Dutzend
       * Feldnamen, also fast reine Wiederholung. Ueber eine ganze Partie
       * fallen so 69 kB je Spieler an statt 595 kB. Das ist der billigste
       * Schnitt, den es fuer diese Frage gibt — billiger als jedes
       * Nachliefern auf Anforderung, und er gilt fuer alle zwoelf Spiele.
       *
       * `threshold`, weil sich ein Zug von zweihundert Byte nicht lohnt: Der
       * deflate-Rahmen kostet mehr, als er spart.
       *
       * Kein Kontextuebertrag (`…NoContextTakeover`), und das ist die
       * Speicherbremse: Mit Uebertrag haelt ZLIB je Verbindung ein Fenster
       * offen — bei vielen offenen Tischen sind das Hunderte Kilobyte, die
       * niemand zurueckgibt. Ohne ihn wird jede Nachricht fuer sich gepackt;
       * die oben genannten Zahlen sind genau so gemessen.
       */
      perMessageDeflate: {
        threshold: 1024,
        zlibDeflateOptions: { level: 6 },
        serverNoContextTakeover: true,
        clientNoContextTakeover: true,
        // Wie viele Pack-/Entpackvorgaenge gleichzeitig in den Node-Threadpool
        // duerfen. Ohne Grenze kann ein Schwung Tische ihn fuellen, und dann
        // warten Dateizugriffe hinter Kompression.
        concurrencyLimit: 10,
      },
      /**
       * Bietet ein Client Unterprotokolle an, MUSS der Server eines davon
       * bestaetigen - sonst bricht der Browser die Verbindung ab. Bestaetigt
       * wird nur die Marke, nie das Token dahinter: Es hat im
       * Antwortkopf nichts verloren.
       */
      handleProtocols: (protocols) =>
        protocols.has(TOKEN_PROTOKOLL) ? TOKEN_PROTOKOLL : false,
    });
    // Mehrere Kanäle teilen einen HTTP-Server. Ein WSS mit `server` würde
    // den BroRemote-Handshake schon wegen seines anderen Pfades abbrechen.
    this.upgrade = (anfrage, socket, kopf) => {
      if (anfrage.url?.split('?')[0] !== '/ws') return;
      this.wss.handleUpgrade(anfrage, socket, kopf, ws => this.wss.emit('connection', ws, anfrage));
    };
    server.on('upgrade', this.upgrade);
    const erlaubt = options.allowedOrigins ?? [];
    this.wss.on('connection', (socket, request) => {
      // Als Erstes, noch vor der Herkunft: ws meldet kaputte Rahmen als 'error', und ohne Zuhoerer
      // beendet Node daran den ganzen Prozess. Auch eine abgewiesene Verbindung liest noch mit.
      socket.on('error', (fehler) => {
        this.fehler.melden('Verbindung', fehler);
        socket.terminate();
      });
      const herkunft = request.headers.origin;
      if (herkunft && !herkunftErlaubt(herkunft, request, erlaubt)) {
        socket.close();
        return;
      }
      // Cookie zuerst: Der Browser ist der Normalfall, die App der Sonderweg.
      const token =
        cookieValue(request.headers.cookie, this.cookieName) ??
        protokollToken(request.headers['sec-websocket-protocol']);
      this.accept(
        socket,
        token,
        herkunft !== undefined && this.appOrigins.includes(herkunft),
        herkunft === APP_ORIGIN,
      );
    });
    this.runtime.onUpdate((tableId, nurSicht) => {
      void this.broadcast(tableId, nurSicht);
    });
    this.runtime.onAnwesend((tableId) => this.kontenAmTisch(tableId));
  }

  /**
   * Die Konten mit einer offenen Verbindung an diesem Tisch, `ohne` ausgenommen.
   *
   * `readyState`, weil eine Leitung, die schon waehrend der Sitzungspruefung
   * starb, in `connections` haengen bleibt: Ihr 'close' kam, bevor es etwas
   * auszutragen gab.
   */
  private kontenAmTisch(tableId: string, ohne?: Connection): Set<string> {
    const konten = new Set<string>();
    for (const c of this.connections) {
      if (c !== ohne && c.tableId === tableId && c.socket.readyState === c.socket.OPEN) konten.add(c.accountId);
    }
    return konten;
  }

  /**
   * Diese Verbindung verlaesst den Tisch. Weg ist das KONTO erst, wenn keine
   * andere Leitung mehr dort ist: Wechselt das Handy das Netz, steht die neue
   * schon, wenn die alte stirbt.
   */
  private meldeWeg(connection: Connection, tableId: string): void {
    if (this.kontenAmTisch(tableId, connection).has(connection.accountId)) return;
    this.runtime.setPresence(tableId, connection.accountId, false);
  }

  /**
   * Hat dieses Konto gerade eine Tischverbindung, die hinsieht?
   *
   * Grundlage fuer "keine Mitteilung, wenn man ohnehin in der App ist"
   * (push/anlaesse.ts). Eine offene Webseite zaehlt mit: Sie meldet nie
   * `hintergrund`, und wer am Rechner am Tisch sitzt, braucht auf dem
   * Telefon keinen Stups. Ohne jede Verbindung — App geschlossen, Telefon
   * gesperrt und die Leitung gekappt — ist die Antwort nein.
   */
  imVordergrund(accountId: string): boolean {
    for (const connection of this.connections) {
      if (connection.accountId === accountId && connection.vordergrund) return true;
    }
    return false;
  }

  async close(): Promise<void> {
    this.httpServer.off('upgrade', this.upgrade);
    for (const connection of this.connections) connection.socket.terminate();
    await new Promise<void>((resolve) => this.wss.close(() => resolve()));
  }

  /**
   * Nimmt eine Verbindung an.
   *
   * Der Zuhörer für eingehende Nachrichten wird SOFORT angehängt, nicht erst
   * nach dem Sitzungs-Nachschlag. Jeder vernuenftige Client schickt sein
   * `join` unmittelbar beim Oeffnen der Verbindung; der Nachschlag geht aber
   * in die Datenbank und dauert. Was in dieser Luecke ankam, fiel auf den
   * Boden - ohne Antwort, ohne Fehler. Der Client wartete danach endlos auf
   * eine Sicht, die nie kam, und ob es klappte, entschied die Tagesform der
   * Datenbank.
   *
   * Nachrichten aus der Luecke werden gepuffert und in Reihenfolge
   * nachgeholt, sobald die Sitzung steht.
   */
  private accept(socket: WebSocket, sessionToken?: string, ausApp = false, ausIos = false): void {
    const queued: string[] = [];
    let connection: Connection | null = null;
    let rejected = false;

    socket.on('message', (raw) => {
      if (rejected) return;
      const text = raw.toString();
      if (!connection) {
        queued.push(text);
        return;
      }
      /**
       * Der Reihe nach, je Verbindung.
       *
       * Vorher stand hier ein blosses `void this.handle(...)`, und damit
       * liefen die Nachrichten EINES Clients nebeneinander. Das ist bei
       * Kartenspielen folgenlos und bei Feldherr der Fehler: Der
       * `takt`-Zweig ist synchron und geht sofort raus, der `action`-Zweig
       * wartet auf die Datenbank. Ein Herzschlag, der NACH einem Zug
       * abgeschickt wurde, kam beim Gegner damit VOR ihm an — der Gegner
       * bekam die Erlaubnis, ueber den Takt des Zuges hinaus zu rechnen,
       * und der Zug traf danach in seiner Vergangenheit ein. Am 10.8.2026
       * im Mitschnitt einer echten Partie nachgewiesen (400 ms Fenster,
       * docs/FELDHERR-DIAGNOSE.md).
       *
       * Die Kette kostet nichts, was nicht ohnehin zu bezahlen waere:
       * Pulse, die hinter einem langsamen Zug warten, beschreiben einen
       * Stand, den die Gegenseite ohne den Zug gar nicht rechnen darf.
       */
      connection.kette = connection.kette
        .then(() => this.handle(connection as Connection, text))
        .catch(() => {
          /* handle() faengt selbst; hier nur die Kette am Leben halten. */
        });
    });

    socket.on('close', () => {
      if (connection) this.drop(connection);
    });

    void (async () => {
      const session = await this.lookupSession(sessionToken);
      if (!session) {
        rejected = true;
        queued.length = 0;
        send(socket, errorMessage('unauthorized'));
        socket.close();
        return;
      }

      // Ein Konto, ein paar Geraete - mehr braucht niemand. Ohne Grenze
      // konnte ein einziges Konto tausende Verbindungen offenhalten und
      // damit Speicher und Datenbankpool belegen.
      let offen = 0;
      for (const vorhanden of this.connections) {
        if (vorhanden.accountId === session.accountId) offen += 1;
      }
      if (offen >= VERBINDUNGEN_JE_KONTO) {
        rejected = true;
        queued.length = 0;
        send(socket, errorMessage('tooManyConnections'));
        socket.close();
        return;
      }

      const accepted: Connection = {
        socket,
        accountId: session.accountId,
        tableId: null,
        fensterStart: Date.now(),
        imFenster: 0,
        letzterEmote: 0,
        letzteReaktion: 0,
        letztesMotiv: 0,
        letzterTakt: 0,
        funk: FUNK_ANFANG,
        sichtStand: null,
        /* Bis zum `join` gilt die vorsichtigste Annahme: alles vollstaendig. */
        moduleVersion: 1,
        kette: Promise.resolve(),
        ausApp,
        ausIos,
        admin: (await this.admins?.istAdmin(session.accountId)) ?? false,
        vordergrund: true,
      };
      // Schon wieder weg, bevor die Sitzung geprüft war: `close` lief dann ohne
      // `connection` durch, und niemand räumte diese Verbindung je wieder ab.
      if (socket.readyState !== socket.OPEN) {
        rejected = true;
        queued.length = 0;
        return;
      }
      this.connections.add(accepted);
      connection = accepted;

      for (const text of queued) await this.handle(accepted, text);
      queued.length = 0;
    })();
  }

  private drop(connection: Connection): void {
    // App weggewischt oder Verbindung tot: Fuer einen Admin uebernimmt sofort
    // verdeckt der Bot (admin.ts), nicht erst nach der Zugzeit.
    this.vertretenWennWeg(connection);
    if (connection.tableId) {
      const tableId = connection.tableId;
      const room = this.byTable.get(tableId);
      room?.delete(connection);
      if (room && room.size === 0) {
        this.byTable.delete(tableId);
        this.tischDaten.delete(tableId);
        this.zuletztGesendet.delete(tableId);
      }
      // Verbindungsverlust pausiert nichts, der Zugtimer laeuft weiter.
      this.meldeWeg(connection, tableId);
    }
    this.connections.delete(connection);
  }

  private async handle(connection: Connection, raw: string): Promise<void> {
    let roh: unknown;
    try {
      roh = JSON.parse(raw);
    } catch {
      send(connection.socket, errorMessage('malformedMessage'));
      return;
    }

    // Nachrichtenrate je Verbindung. Ohne sie kann eine einzige Verbindung
    // mit join-Nachrichten den Datenbankpool auslasten. Takt-Herzschlaege
    // zaehlen nicht mit: Sie kommen planmaessig zehnmal je Sekunde, beruehren
    // weder Datenbank noch Partie und haben in this.takt ihre eigene Bremse —
    // im Fenster erschoepften sie das Budget und die Verbindung fiele mitten
    // in der Partie.
    // Der Kartfunk ebenso (30-mal je Sekunde, eigene Bremse in `kartfunk`).
    const art = (roh as { type?: unknown } | null)?.type;
    const zaehlt = art !== 'takt' && art !== 'kartfunk';
    if (zaehlt) {
      const jetzt = Date.now();
      if (jetzt - connection.fensterStart > NACHRICHTEN_FENSTER_MS) {
        connection.fensterStart = jetzt;
        connection.imFenster = 0;
      }
      connection.imFenster += 1;
      if (connection.imFenster > NACHRICHTEN_JE_FENSTER) {
        send(connection.socket, errorMessage('tooManyMessages'));
        connection.socket.close();
        return;
      }
    }

    // Erst pruefen, dann anfassen: Frueher ging jedes Feld ungeprueft in die
    // Tischverwaltung, und eine erfundene tableId landete als Datenbankfehler
    // im Log statt als saubere Ablehnung.
    const geprueft = clientMessageSchema.safeParse(roh);
    if (!geprueft.success) {
      const v = (roh as { v?: unknown } | null)?.v;
      send(
        connection.socket,
        errorMessage(
          v !== undefined && v !== ENVELOPE_VERSION
            ? 'protocolVersionUnsupported'
            : 'malformedMessage',
        ),
      );
      return;
    }
    const message: ClientMessage = geprueft.data as ClientMessage;

    try {
      switch (message.type) {
        case 'join':
          await this.join(connection, message);
          break;
        case 'action':
          await this.runtime.act(message.tableId, connection.accountId, message.action);
          break;
        case 'leave':
          this.leave(connection);
          break;
        case 'emote':
          await this.emote(connection, message);
          break;
        case 'takt':
          this.takt(connection, message);
          break;
        case 'kartfunk':
          this.kartfunk(connection, message);
          break;
        case 'reaktion':
          this.reaktion(connection, message);
          break;
        case 'addBot':
          await this.setBot(connection, message.tableId, message.seat, true);
          break;
        case 'removeBot':
          await this.setBot(connection, message.tableId, message.seat, false);
          break;
        case 'setBotLevel':
          await this.setBotLevel(connection, message.tableId, message.level);
          break;
        case 'setSeatColor':
          await this.setSeatColor(connection, message.tableId, message.farbe);
          break;
        case 'startNow':
          await this.startNow(connection, message.tableId, message.rounds);
          break;
        case 'setRules':
          await this.setRules(connection, message.tableId, message.config);
          break;
        case 'hintergrund':
          connection.vordergrund = false;
          this.vertretenWennWeg(connection);
          break;
        case 'vertreten':
          connection.admin = (await this.admins?.istAdmin(connection.accountId)) ?? false;
          if (!connection.admin) throw forbidden('notAdmin');
          if (!this.runtime.vertretungAn(message.tableId, connection.accountId)) throw conflict('partyNotRunning');
          break;
        default:
          send(connection.socket, errorMessage('unknownMessageType'));
      }
    } catch (err) {
      if (err instanceof AppError) {
        send(connection.socket, errorMessage(err.code, err.messageKey));
      } else {
        // Regelverstoesse wirft das Spielmodul als gewoehnlichen Fehler. Der
        // Client bekommt keinen Text, sondern einen Schluessel.
        send(connection.socket, errorMessage('actionRejected'));
      }
    }
  }

  private async join(
    connection: Connection,
    message: Extract<ClientMessage, { type: 'join' }>,
  ): Promise<void> {
    const { table, seats } = await tableWithSeats(this.db, message.tableId);

    // Mindestversion wird beim Beitritt erzwungen, nicht mitten in der Partie.
    const module = requireModule(table.gameId);
    if (!plattformErlaubt(table.gameId, connection.ausIos ? 'app' : connection.ausApp ? 'android' : 'web')) throw forbidden('gameNotPlayable');
    // Hier und nicht nur beim Beitritt: Wer schon sitzt (auf der Webseite
    // hingesetzt, dann die App geoeffnet) kaeme sonst doch vor den Trinkmodus.
    if (connection.ausApp && appZaehmt(table.gameId) && !taugtFuerApp(table.gameId, await tableRules(this.db, table.id))) {
      throw conflict('tischNichtInDerApp');
    }
    const expected = module.protocolVersion;
    if (!moduleVersionAccepted(message.moduleVersion, expected)) {
      send(connection.socket, errorMessage('clientTooOld'));
      connection.socket.close();
      return;
    }

    /**
     * Wer darf zusehen?
     *
     * Vorher niemand geprueft: Mit einer fremden Tisch-Kennung bekam jeder
     * Angemeldete dauerhaft Sitzbelegung, Spielstand und Stiche eines
     * privaten Clantisches - und sein Beitritt startete den Tisch sogar,
     * bevor die Eingeladenen da waren. Handkarten waren nie betroffen, die
     * Zuschauersicht entfernt sie.
     */
    const sitzt = seats.some((seat) => seat.accountId === connection.accountId);
    if (!sitzt) {
      if (table.visibility === 'club_only') {
        if (!table.clubId) throw forbidden('notSeated');
        await requireClubMember(this.db, table.clubId, connection.accountId);
      } else if (table.visibility === 'on_request') {
        throw forbidden('notSeated');
      }
    }

    // Während der Abfragen oben kann die Leitung gestorben sein. Ihr Abgang ist
    // dann schon verbucht (`drop`), ein Eintrag hier bliebe für immer stehen und
    // das Konto gälte als verbunden. Ab hier bis `setPresence` kein `await`.
    if (connection.socket.readyState !== connection.socket.OPEN) return;

    // Alten Raum verlassen. Ohne das blieb die Verbindung nach einem
    // Tischwechsel im vorherigen Raum eingetragen, bekam dessen Rundrufe
    // weiter und hinterliess bei jedem Wechsel einen Eintrag mehr.
    if (connection.tableId && connection.tableId !== message.tableId) {
      const alt = this.byTable.get(connection.tableId);
      alt?.delete(connection);
      if (alt && alt.size === 0) this.byTable.delete(connection.tableId);
      this.meldeWeg(connection, connection.tableId);
    }

    // Erst in den Raum, dann alles Weitere. Ein Tisch, der noch auf Mitspieler
    // wartet, ist kein Fehler: Der Beitretende gehoert dazu und muss
    // mitbekommen, wenn sich die Plaetze fuellen.
    connection.tableId = message.tableId;
    /**
     * Jedes `join` ist ein Abgleich — auch das nach einem Wiederverbinden
     * oder nach der Rueckkehr in den Tab. Die Marke faellt deshalb hier auf
     * null, und die volle Sicht geht raus. Genau das macht den Ausschnitt
     * im Rundruf ungefaehrlich: Wer etwas verpasst haben koennte, hat
     * vorher ein `join` geschickt.
     */
    connection.sichtStand = null;
    /* Was dieser Client versteht, sagt er hier — und nur hier. */
    connection.moduleVersion = message.moduleVersion;
    /* Wer (wieder) beitritt, sieht hin — siehe `hintergrund`. */
    connection.vordergrund = true;
    let room = this.byTable.get(message.tableId);
    if (!room) {
      room = new Set();
      this.byTable.set(message.tableId, room);
    }
    room.add(connection);

    this.runtime.setPresence(message.tableId, connection.accountId, true);
    connection.admin = (await this.admins?.istAdmin(connection.accountId)) ?? false;
    // Ein Admin, der zurueckkommt, spielt wieder selbst (admin.ts).
    if (connection.admin && sitzt) this.runtime.vertretungAus(message.tableId, connection.accountId);
    // Nur wer selbst sitzt, darf einen Tisch anlaufen lassen.
    if (sitzt) await this.ensureStarted(message.tableId);
    // Wer gerade beitritt, hat womoeglich selbst einen Platz besetzt (der
    // Beitritt laeuft ueber HTTP) — der zwischengespeicherte Stand kennt ihn
    // dann noch nicht.
    this.tischDaten.delete(message.tableId);
    await this.sendState(message.tableId, [connection]);
  }

  /**
   * Startet die Partie, sobald der Tisch bereit ist, oder holt eine laufende
   * nach einem Neustart zurueck. Ist der Tisch noch nicht voll, passiert
   * nichts — dann bleibt es beim Wartebereich.
   */
  private async ensureStarted(tableId: string): Promise<void> {
    if (this.runtime.get(tableId)) return;

    const { table, seats } = await tableWithSeats(this.db, tableId);
    if (table.status === 'running') {
      await this.runtime.resume(tableId);
      return;
    }
    if (table.status !== 'waiting') return;
    if (!isReadyToStart(table, seats)) return;

    await this.runtime.start(tableId);
    this.push?.partieGestartet(this.runtime, tableId);
  }

  private leave(connection: Connection): void {
    if (!connection.tableId) return;
    const tableId = connection.tableId;
    const room = this.byTable.get(tableId);
    room?.delete(connection);
    // Mit dem letzten Zuhoerer verschwindet auch, was fuer ihn aufgehoben
    // wurde. Sonst haelt jeder je besuchte Tisch fuer immer eine Zeile.
    if (room && room.size === 0) {
      this.byTable.delete(tableId);
      this.tischDaten.delete(tableId);
      this.zuletztGesendet.delete(tableId);
    }
    this.meldeWeg(connection, tableId);
    connection.tableId = null;
    connection.sichtStand = null;
  }

  /**
   * Zuruf an den Tisch.
   *
   * Weitergereicht wird nur, was aus der festen Liste kommt, von einem Sitz
   * kommt und nicht zu schnell kommt. Alle drei Faelle enden still: Ein
   * Zuruf, der nicht durchgeht, ist kein Fehler, den der Absender ausbaden
   * muesste — und eine Fehlermeldung waere genau die Aufmerksamkeit, auf die
   * es der Dauerklicker abgesehen hat.
   *
   * Zuschauer duerfen nicht rufen. Am echten Tisch redet mit, wer mitspielt.
   */
  private async emote(
    connection: Connection,
    message: Extract<ClientMessage, { type: 'emote' }>,
  ): Promise<void> {
    if (connection.tableId !== message.tableId) return;
    if (!istEmote(message.emote)) return;

    const jetzt = Date.now();
    if (jetzt - connection.letzterEmote < EMOTE_PAUSE_MS) return;

    const party = this.runtime.get(message.tableId);
    if (!party) return;
    const seat = this.runtime.seatOf(party, connection.accountId);
    if (seat === null) return;

    // Gekauft sein muss er auch. Sonst waere ein Aufruf mit fremder Kennung
    // der Weg, einen Zuruf zu benutzen, ohne ihn zu haben.
    if (!(await besitztEmote(this.db, connection.accountId, message.emote))) return;

    connection.letzterEmote = jetzt;

    const nachricht: EmoteMessage = {
      v: ENVELOPE_VERSION,
      game: party.gameId,
      type: 'emote',
      tableId: message.tableId,
      seat,
      emote: message.emote,
    };
    for (const ziel of this.byTable.get(message.tableId) ?? []) {
      send(ziel.socket, nachricht);
    }
  }

  /**
   * Takt-Herzschlag eines Echtzeitspiels, weitergereicht wie ein Zuruf.
   *
   * Der Server versteht ihn nicht und soll es nicht: Er stempelt den Sitz
   * und verteilt. Kein Partiestand, kein Schnappschuss, kein Sicht-Rundruf —
   * genau deshalb ist er keine Aktion (siehe protocol.ts). Was nicht
   * durchgeht, endet still: Ein Puls ist in 200 ms ohnehin wieder da.
   *
   * Nur wer selbst sitzt, darf pulsen — der Sitz im Umschlag ist die
   * Wahrheit fuer die Gegenseite, und ein Zuschauer haette hier nichts zu
   * melden.
   */
  private takt(
    connection: Connection,
    message: Extract<ClientMessage, { type: 'takt' }>,
  ): void {
    if (connection.tableId !== message.tableId) return;

    // Bremse gegen Dauerfeuer: Der Kern pulst alle 100 ms; was deutlich
    // schneller kommt, ist kein Herzschlag.
    const jetzt = Date.now();
    if (jetzt - connection.letzterTakt < 60) return;
    connection.letzterTakt = jetzt;

    const party = this.runtime.get(message.tableId);
    if (!party) return;
    const seat = this.runtime.seatOf(party, connection.accountId);
    if (seat === null) return;

    const nachricht: TaktMessage = {
      v: ENVELOPE_VERSION,
      game: party.gameId,
      type: 'takt',
      tableId: message.tableId,
      seat,
      takt: message.takt,
      grenzTakt: message.grenzTakt,
      pruef: message.pruef,
      /* Unveraendert durchreichen. Fehlt es (aelterer Client), fehlt es auch
       * drueben — und der Empfaenger nimmt die alte Regel. */
      ...(message.zuege === undefined ? {} : { zuege: message.zuege }),
    };
    for (const ziel of this.byTable.get(message.tableId) ?? []) {
      // Der Absender kennt seinen eigenen Takt — zurueckspiegeln waere Laerm.
      if (ziel !== connection) send(ziel.socket, nachricht);
    }
  }

  /**
   * Kartfunk: weitergereicht wie ein Takt-Herzschlag, an alle anderen am
   * Tisch, mit gestempeltem Sitz. Was zu schnell kommt oder nicht von einem
   * Sitzenden, endet still — der naechste Funk ist in 33 ms da.
   */
  private kartfunk(
    connection: Connection,
    message: Extract<ClientMessage, { type: 'kartfunk' }>,
  ): void {
    if (connection.tableId !== message.tableId) return;
    const { durch, stand } = funkBremse(connection.funk, this.funkUhr());
    connection.funk = stand;
    if (!durch) return;

    const party = this.runtime.get(message.tableId);
    // BroLegends nimmt denselben Kanal (Welt des Gastgebers, Eingaben des Gasts); jedes Spiel hat seine Obergrenze.
    if (!party || (party.gameId !== 'kart' && party.gameId !== 'brolegends')) return;
    if (message.d.length > (party.gameId === 'kart' ? KARTFUNK_WERTE : BROLEGENDS_WERTE)) return;
    const seat = this.runtime.seatOf(party, connection.accountId);
    if (seat === null) return;

    const nachricht: KartfunkMessage = {
      v: ENVELOPE_VERSION,
      game: party.gameId,
      type: 'kartfunk',
      tableId: message.tableId,
      seat,
      zeit: message.zeit,
      d: message.d,
      ...(message.e ? { e: message.e } : {}),
      ...(message.l === undefined ? {} : { l: message.l }),
    };
    // Das Echo geht nur an den Absender zurueck, sofort und ohne Umweg: Es misst die Strecke Geraet ↔ Server.
    if (message.echo !== undefined) {
      const echo: KartechoMessage = { v: ENVELOPE_VERSION, game: party.gameId, type: 'kartecho', tableId: message.tableId, echo: message.echo };
      send(connection.socket, echo);
    }
    // Einmal serialisieren statt je Empfaenger: Bei acht Geraeten sind das 30 Nachrichten je Sekunde und Geraet.
    const text = JSON.stringify(nachricht);
    for (const ziel of this.byTable.get(message.tableId) ?? []) {
      if (ziel !== connection && ziel.socket.readyState === ziel.socket.OPEN) ziel.socket.send(text);
    }
  }

  /**
   * Reaktion: ein Emoji ueber den Tisch, weitergereicht wie ein Herzschlag.
   *
   * Bewusst NICHT ueber den Zuruf-Weg gebaut, obwohl es aehnlich aussieht.
   * Drei Unterschiede, jeder davon ein eigener Grund:
   *
   *   1. **Takt.** Ein Zuruf darf alle zwei Sekunden kommen (EMOTE_PAUSE_MS),
   *      eine Reaktion viermal je Sekunde. Sie ist ein Zwischenruf, kein
   *      Statement. Traegt sie ein MOTIV, gilt seit dem 27. August eine
   *      Sekunde: Ein Bild quer ueber das Brett ist kein Zwischenruf mehr.
   *   2. **Kein Besitz.** Zurufe muessen gekauft sein. Reaktionen gehoeren
   *      zum Spiel und kosten nichts — eine Abfrage in der Datenbank je Tipp
   *      waere bei diesem Takt ohnehin nicht vertretbar.
   *   3. **Nur eine Zahl.** Der Server kennt den Zeichenvorrat nicht. Damit
   *      gibt es hier nichts zu pruefen ausser dem Zahlenbereich, und nichts,
   *      was sich als Freitext missbrauchen liesse.
   *
   * Was nicht durchgeht, endet still — wie beim Herzschlag. Eine
   * Fehlermeldung waere genau die Aufmerksamkeit, auf die es ein
   * Dauerklicker abgesehen hat.
   */
  private reaktion(
    connection: Connection,
    message: Extract<ClientMessage, { type: 'reaktion' }>,
  ): void {
    if (connection.tableId !== message.tableId) return;

    // Viermal je Sekunde. Die Bremse steht hier UND im Client: Was ohnehin
    // verworfen wuerde, muss die Leitung nicht belasten — aber der Client
    // ist nicht die Stelle, an der eine Grenze durchgesetzt wird.
    const jetzt = Date.now();
    if (jetzt - connection.letzteReaktion < 250) return;
    // Ein Motiv je Sekunde. Ein Bild quer ueber das Brett ist etwas anderes
    // als ein Zeichen am Rand — und wer sich Karten merken will, braucht die
    // Sekunde. Gedeckelt wird je Verbindung, wie schon beim Zuruf und beim
    // Takt: Der Sitz haengt an der Partie, die Bremse an der Leitung.
    if (message.motiv && jetzt - connection.letztesMotiv < 1000) return;

    const party = this.runtime.get(message.tableId);
    if (!party) return;
    // Zuschauer reagieren nicht. Am echten Tisch ruft mit, wer mitspielt.
    const seat = this.runtime.seatOf(party, connection.accountId);
    if (seat === null) return;

    connection.letzteReaktion = jetzt;
    if (message.motiv) connection.letztesMotiv = jetzt;

    const nachricht: ReaktionMessage = {
      v: ENVELOPE_VERSION,
      game: party.gameId,
      type: 'reaktion',
      tableId: message.tableId,
      seat,
      zeichen: message.zeichen,
      ...(message.motiv ? { motiv: message.motiv } : {}),
    };
    for (const ziel of this.byTable.get(message.tableId) ?? []) {
      /*
       * Nur an Clients, die den Nachrichtentyp kennen.
       *
       * Ein aelterer Client faellt bei einer unbekannten Nachricht in seinen
       * Sicht-Zweig und setzt sie als Sicht — das Brett waere danach leer.
       * Die gemeldete Modulversion ist die einzige verlaessliche Auskunft
       * darueber, was drueben laeuft; nach einem Deploy verbinden alte
       * Geraete mit dem alten Buendel im Speicher neu. Dieselbe Lehre wie
       * bei der Feldherr-Sicht am 9. August.
       *
       * Der Absender bekommt nichts zurueck: Er hat sein eigenes Emoji schon
       * fliegen sehen, bevor die Nachricht draussen war.
       */
      if (ziel === connection) continue;
      if (ziel.moduleVersion < REAKTION_AB_MODULVERSION) continue;
      // Ein Motiv braucht einen Client, der das Feld kennt. Sonst zeigte er
      // das Emoji Nummer 0 — etwas anderes, als geschickt wurde.
      if (message.motiv && ziel.moduleVersion < MOTIV_AB_MODULVERSION) continue;
      send(ziel.socket, nachricht);
    }
  }

  /**
   * Bot auf einen freien Platz setzen oder wieder entfernen. Danach der
   * uebliche Rundruf: Fuellt der Bot den letzten Platz, startet die Partie in
   * ensureStarted von selbst; sonst sehen alle den aktualisierten Wartebereich.
   */
  private async setBot(
    connection: Connection,
    tableId: string,
    seat: number,
    wantBot: boolean,
  ): Promise<void> {
    await setSeatBot(this.db, tableId, seat, wantBot, connection.accountId);
    await this.broadcast(tableId);
  }

  /**
   * Bot-Spielstaerke des Tisches setzen. Gilt fuer alle Bots des Tisches; der
   * anschliessende Rundruf traegt die neue Stufe an alle im Wartebereich.
   */
  private async setBotLevel(
    connection: Connection,
    tableId: string,
    level: BotLevel,
  ): Promise<void> {
    await setTableBotLevel(this.db, tableId, level, connection.accountId);
    await this.broadcast(tableId);
  }

  /**
   * Farbwunsch des eigenen Sitzes setzen. Der Rundruf danach traegt ihn an
   * alle im Wartebereich — jedes Geraet rechnet daraus dieselbe doppelfreie
   * Farbverteilung.
   */
  private async setSeatColor(
    connection: Connection,
    tableId: string,
    farbe: number,
  ): Promise<void> {
    await setSeatColor(this.db, tableId, farbe, connection.accountId);
    await this.broadcast(tableId);
  }

  /**
   * Regelsatz des wartenden Tisches ersetzen (Golf: Bahnauswahl in der Lobby).
   * Der Rundruf danach traegt den neuen `regelstand` an alle im Wartebereich;
   * wer ihn noch nicht kennt, holt den Regelsatz ueber `/api/tables/:id/rules`.
   */
  private async setRules(
    connection: Connection,
    tableId: string,
    config: Record<string, unknown>,
  ): Promise<void> {
    const regeln = connection.ausApp
      ? appRegeln((await tableWithSeats(this.db, tableId)).table.gameId, config)
      : config;
    await setzeTischregeln(this.db, tableId, regeln, connection.accountId);
    await this.broadcast(tableId);
  }

  /**
   * Sofort losspielen, ohne die leeren Plaetze mit Bots zu fuellen: Der Tisch
   * schrumpft auf die Besetzten, danach startet der uebliche Rundruf die
   * Partie (nach dem Schrumpfen ist kein Platz mehr frei).
   */
  private async startNow(
    connection: Connection,
    tableId: string,
    rounds?: number,
  ): Promise<void> {
    await schrumpfeAufBesetzte(this.db, tableId, connection.accountId, rounds);
    await this.broadcast(tableId);
  }

  private async broadcast(tableId: string, nurSicht = false): Promise<void> {
    const room = this.byTable.get(tableId);
    if (!room || room.size === 0) {
      this.tischDaten.delete(tableId);
      this.zuletztGesendet.delete(tableId);
      return;
    }
    if (!nurSicht) {
      // Alles ausser einer reinen Spielstands-Aenderung kann Tisch und Sitze
      // beruehrt haben: Der zwischengespeicherte Stand ist damit hinfaellig.
      this.tischDaten.delete(tableId);
      // Ein Beitritt ueber HTTP kann den Tisch vollgemacht haben.
      await this.ensureStarted(tableId);
    }
    await this.sendState(tableId, [...room], { nurSicht, anRaum: true });
  }

  /**
   * Tischzeile, Sitze und Anzeigenamen — die drei Abfragen, die jeder
   * Rundruf brauchte.
   *
   * Sie aendern sich nur, wenn jemand kommt, geht, zum Bot wird oder die
   * Partie beginnt bzw. endet — nie durch einen Spielzug. Bei einem
   * Kartenspiel faellt das nicht auf; Feldherr ruft mehrmals je Sekunde
   * ueber Minuten hinweg, und drei Datenbankfragen je Zug landen als
   * Wartezeit zwischen Tipp und sichtbarem Zug. Jeder Anlass, der nicht
   * "nur die Sicht" ist, wirft den Eintrag weg (siehe broadcast).
   */
  private readonly tischDaten = new Map<string, TischDaten>();
  /**
   * Zuletzt an den Raum geschickte Tisch- und Partienachricht, als Text.
   * Waehrend einer Partie sind beide von Zug zu Zug meist Wort fuer Wort
   * dieselben — sie erneut zu schicken kostet Bytes auf der Leitung und
   * beim Empfaenger ein Neuzeichnen fuer nichts.
   */
  private readonly zuletztGesendet = new Map<string, Map<boolean, { tisch: string; partie: string }>>();

  /**
   * Ein Admin ist vom Tisch weg (App im Hintergrund oder Verbindung zu):
   * Hat er dort keine andere Verbindung mehr, die hinsieht, spielt ab sofort
   * verdeckt der Bot fuer ihn (admin.ts, runtime `vertretungAn`).
   */
  private vertretenWennWeg(connection: Connection): void {
    if (!connection.admin || !connection.tableId) return;
    const tableId = connection.tableId;
    for (const andere of this.connections) {
      if (andere === connection || andere.accountId !== connection.accountId) continue;
      if (andere.tableId === tableId && andere.vordergrund) return;
    }
    this.runtime.vertretungAn(tableId, connection.accountId);
  }

  /** Sieht diese Verbindung Hausspieler wie Menschen? Siehe `hausspielerTarnen`. */
  private tarntFuer(connection: Connection): boolean {
    return connection.ausIos ? this.hausspielerTarnen.ios : this.hausspielerTarnen.web;
  }

  private async ladeTischDaten(tableId: string): Promise<TischDaten | null> {
    const zwischen = this.tischDaten.get(tableId);
    if (zwischen) return zwischen;

    const [table] = await this.db
      .select()
      .from(s.gameTable)
      .where(eq(s.gameTable.id, tableId));
    if (!table) return null;

    const seatRows = await this.db
      .select({
        seatIndex: s.tableSeat.seatIndex,
        isBot: s.tableSeat.isBot,
        accountId: s.tableSeat.accountId,
      })
      .from(s.tableSeat)
      .where(eq(s.tableSeat.tableId, tableId));

    const accountIds = seatRows.map((row) => row.accountId).filter(Boolean) as string[];
    const names =
      accountIds.length > 0
        ? await this.db
            .select({
              id: s.account.id,
              displayName: s.account.displayName,
              hasAvatar: sql<boolean>`${s.account.avatar} is not null`,
              istGast: sql<boolean>`${s.account.gastSeit} is not null`,
              hausspieler: s.account.hausspieler,
            })
            .from(s.account)
            .where(inArray(s.account.id, accountIds))
        : [];
    const nameOf = new Map(names.map((row) => [row.id, row.displayName]));
    const avatarOf = new Map(names.map((row) => [row.id, row.hasAvatar]));
    const gastOf = new Map(names.map((row) => [row.id, row.istGast]));
    const hausspieler = new Set(names.filter((row) => row.hausspieler).map((row) => row.id));
    // Der getragene Skin, damit der Kartentisch jeden als seinen Pinguin
    // zeigt. Eine eigene kleine Abfrage: account_avatar hat eine Zeile je
    // belegtem Platz, und ohne Skin gibt es schlicht keine.
    const skins =
      accountIds.length > 0
        ? await this.db
            .select({ id: s.accountAvatar.accountId, itemId: s.accountAvatar.itemId })
            .from(s.accountAvatar)
            .where(and(inArray(s.accountAvatar.accountId, accountIds), eq(s.accountAvatar.slot, 'skin')))
        : [];
    const skinOf = new Map(skins.map((row) => [row.id, row.itemId]));

    const daten: TischDaten = {
      table,
      seatRows: seatRows.slice().sort((a, b) => a.seatIndex - b.seatIndex),
      nameOf,
      avatarOf,
      gastOf,
      skinOf,
      hausspieler,
    };
    this.tischDaten.set(tableId, daten);
    return daten;
  }

  /** Jede Verbindung bekommt ihre eigene, gefilterte Sicht. */
  private async sendState(
    tableId: string,
    targets: readonly Connection[],
    /**
     * `anRaum` heisst: Dieser Versand geht an ALLE am Tisch. Nur dann darf
     * er festhalten, was zuletzt geschickt wurde — die Antwort auf ein
     * einzelnes `join` sagt nichts darueber aus, was die anderen kennen,
     * und duerfte ihnen sonst eine Nachricht wegkuerzen, die sie nie
     * bekommen haben.
     */
    { nurSicht, anRaum }: { nurSicht: boolean; anRaum: boolean } = {
      nurSicht: false,
      anRaum: false,
    },
  ): Promise<void> {
    const daten = await this.ladeTischDaten(tableId);
    if (!daten) return;
    const { table, seatRows, nameOf, avatarOf, gastOf, skinOf, hausspieler } = daten;
    const party = this.runtime.get(tableId);

    // Farbwuensche haengen am Konto, nicht am Sitzindex — sie ueberleben so
    // das Umnummerieren beim Sofortstart (siehe setSeatColor).
    const farbwuensche = sitzfarbWuensche(table.filters);

    // Namen fuer die reinen Bot-Plaetze — fest je Tisch und Platz, nie gleich
    // einem Menschen am selben Tisch. Nur an Tischen aus der Mitspielersuche
    // (`botNamen`); wer bewusst mit Bots spielt, sieht „Bot 1, 2, 3".
    const botNamen = hatBotNamen(table.filters)
      ? botNamenFuer(
          tableId,
          seatRows.filter((row) => row.isBot && !row.accountId).map((row) => row.seatIndex),
          seatRows.flatMap((row) => (row.accountId ? [nameOf.get(row.accountId) ?? ''] : [])).filter(Boolean),
        )
      : new Map<number, string>();

    /**
     * Getarnt: Sitze von Hausspielern erscheinen wie Menschen
     * (src/hausrunden.ts). Ob, entscheidet die Verbindung — die iOS-App hat
     * einen eigenen Schalter (`tarntFuer`). Am selben Tisch koennen deshalb
     * zwei Fassungen derselben Nachricht unterwegs sein; sie werden je
     * Fassung gebaut und je Fassung gegen den letzten Rundruf verglichen.
     */
    const fassung = (tarnen: boolean) => {
      const getarnt = (konto: string | null): boolean => tarnen && konto !== null && hausspieler.has(konto);
      const getarnteSitze = new Set(seatRows.filter((row) => getarnt(row.accountId)).map((row) => row.seatIndex));
      const seats = seatRows.map((row) => ({
        seat: row.seatIndex,
        // Ein reiner Bot (ohne Konto) heisst an Suchtischen seit dem
        // 04.12.2026 wie ein Mensch (src/botnamen.ts), sonst bleibt der Name
        // leer und der Client zeigt „Bot N"; `isBot` bleibt.
        displayName: row.accountId ? (nameOf.get(row.accountId) ?? null) : (botNamen.get(row.seatIndex) ?? null),
        accountId: row.accountId,
        isBot: getarnt(row.accountId) ? false : row.isBot || (party?.botControlled.has(row.seatIndex) ?? false),
        // Ein Bot ist kein Gast, ein leerer Platz auch nicht — nur ein Konto
        // ohne Mail (siehe SeatInfo.gast im Protokoll).
        gast: row.accountId ? (gastOf.get(row.accountId) ?? false) : false,
        // Nur eine kurze URL ueber die Leitung; die Bytes holt der Browser
        // einmal und behaelt sie im Cache.
        avatarUrl:
          row.accountId && avatarOf.get(row.accountId)
            ? `/api/avatars/${row.accountId}`
            : null,
        farbe: row.accountId ? (farbwuensche[row.accountId] ?? null) : null,
        skin: row.accountId ? (skinOf.get(row.accountId) ?? null) : null,
      }));

      // Der Tisch selbst geht immer raus: Wer wartet, soll sehen, wer schon da
      // ist und wie viele noch fehlen.
      const tableMessage: ServerMessage = {
        v: ENVELOPE_VERSION,
        game: table.gameId,
        type: 'table',
        tableId,
        status: table.status,
        seats,
        missing: Math.max(0, table.seats - seatRows.filter((row) => row.accountId).length),
        rounds: table.maxRounds,
        visibility: table.visibility,
        paused: table.pausedAt !== null || (party?.paused ?? false),
        botLevel: tableBotLevel(table.filters),
        regelstand: `${table.ruleSetId}:${table.ruleSetVersion}`,
        uebung: istUebungstisch(table.filters),
      };
      const partyMessage: ServerMessage | null = party
        ? {
            v: ENVELOPE_VERSION,
            game: party.gameId,
            type: 'party',
            tableId,
            standings: this.runtime.standings(party),
            seats,
            trophies: party.awards,
            gewertet: party.gewertet,
            kisten: party.kisten,
            cupPokale: party.cupPokale,
          }
        : null;
      return {
        getarnteSitze,
        tableMessage,
        partyMessage,
        tischText: JSON.stringify(tableMessage),
        partieText: partyMessage ? JSON.stringify(partyMessage) : '',
      };
    };
    // Beide Fassungen, auch wenn gerade nur eine gebraucht wird: Der
    // Vergleichsstand unten muss fuer jede stimmen, sonst bekaeme jemand, der
    // spaeter mit der anderen Fassung dazukommt, gegen einen alten Stand
    // verglichen eine Nachricht weggekuerzt.
    const fassungen = new Map([true, false].map((tarnen) => [tarnen, fassung(tarnen)] as const));

    /**
     * Beim Rundruf nach einem Zug wird nur geschickt, was sich auch geaendert
     * hat.
     *
     * Wortgleiche Nachrichten kosten nicht nur Bytes: Der Client setzt
     * daraufhin seinen Zustand neu und zeichnet den Tisch mit. Waehrend einer
     * Feldherr-Partie sind Tisch- und Partienachricht von Zug zu Zug fast
     * immer identisch — nur ihre Sicht unterscheidet sich. Wer neu dazukommt,
     * bekommt beide trotzdem: Dieser Weg gilt allein fuer den Rundruf an den
     * ganzen Raum (`nurSicht`), nie fuer die Antwort auf ein `join`.
     */
    const alt = this.zuletztGesendet.get(tableId);
    const gleich = (tarnen: boolean) => {
      const f = fassungen.get(tarnen)!;
      const vorher = alt?.get(tarnen);
      return {
        tisch: nurSicht && vorher?.tisch === f.tischText,
        partie: nurSicht && vorher?.partie === f.partieText,
      };
    };
    const gleichNach = new Map([true, false].map((tarnen) => [tarnen, gleich(tarnen)] as const));
    if (anRaum) {
      this.zuletztGesendet.set(
        tableId,
        new Map([...fassungen].map(([tarnen, f]) => [tarnen, { tisch: f.tischText, partie: f.partieText }] as const)),
      );
    }

    for (const connection of targets) {
      const tarnen = this.tarntFuer(connection);
      if (!gleichNach.get(tarnen)!.tisch) send(connection.socket, fassungen.get(tarnen)!.tableMessage);
    }

    // Laeuft noch keine Partie, ist der Wartebereich alles, was es zu sagen gibt.
    if (!party) return;

    /**
     * Stand des anwachsenden Sichtteils VOR dem Versand einlesen: Jede
     * Verbindung bekommt alles ab ihrer eigenen Marke und traegt danach den
     * neuen Stand ein. Bei allen Spielen ausser Feldherr ist er 0, `seit`
     * bleibt 0, und es aendert sich nichts.
     */
    const stand = this.runtime.viewCursor(party);
    /**
     * Den Ausschnitt bekommt nur, wer die aktuelle Protokollversion des
     * Moduls gemeldet hat. Alle anderen — insbesondere jedes Geraet, das
     * einen Deploy im Speicher ueberlebt hat — bekommen weiter die volle
     * Sicht. Lieber ein paar Kilobyte zu viel an ein altes Programm als ein
     * Ausschnitt, den es als ganze Liste liest.
     */
    const aktuelleVersion = requireModule(party.gameId).protocolVersion;
    for (const connection of targets) {
      const tarnen = this.tarntFuer(connection);
      const { getarnteSitze, partyMessage } = fassungen.get(tarnen)!;
      const zuwachsFaehig = connection.moduleVersion >= aktuelleVersion;
      const seit = zuwachsFaehig ? (connection.sichtStand ?? 0) : 0;
      const roh = this.runtime.viewFor(party, connection.accountId, seit);
      const state =
        getarnteSitze.size > 0 ? { ...roh, botSeats: roh.botSeats.filter((sitz) => !getarnteSitze.has(sitz)) } : roh;
      connection.sichtStand = stand;
      send(connection.socket, {
        v: ENVELOPE_VERSION,
        game: party.gameId,
        type: 'view',
        tableId,
        ruleSetVersion: table.ruleSetVersion,
        ...state,
      });
      if (!gleichNach.get(tarnen)!.partie && partyMessage) send(connection.socket, partyMessage);
    }
  }
}

/** Was ein Rundruf ueber Tisch und Sitze wissen muss. Siehe `tischDaten`. */
interface TischDaten {
  readonly table: typeof s.gameTable.$inferSelect;
  readonly seatRows: readonly {
    seatIndex: number;
    isBot: boolean;
    accountId: string | null;
  }[];
  readonly nameOf: ReadonlyMap<string, string>;
  readonly avatarOf: ReadonlyMap<string, boolean>;
  /** Konto → ist Gast. Aus derselben Abfrage wie Name und Avatar. */
  readonly gastOf: ReadonlyMap<string, boolean>;
  /** Konto → getragener Skin (`skin-<figur>`). Fehlt, wer keinen gewaehlt hat. */
  readonly skinOf: ReadonlyMap<string, string>;
  /** Konten der Hausspieler am Tisch (src/hausrunden.ts). */
  readonly hausspieler: ReadonlySet<string>;
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
}
