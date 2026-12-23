/**
 * Serverstart.
 *
 * Reihenfolge: Konfiguration, Datenbank, Laufzeit, HTTP, WebSocket. Der
 * WebSocket-Server haengt sich an denselben HTTP-Server, damit Railway nur
 * einen Port braucht und das Sitzungs-Cookie ohne Sonderfall mitkommt.
 */

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { loadConfig } from './config.js';
import { connect } from './db/connect.js';
import * as s from './db/schema.js';
import { waehleMailer } from './mail/index.js';
import { APP_ORIGIN, APP_ORIGINS, buildApp } from './http/app.js';
import { appInhaltAusUmgebung, umfangKennungen } from './games/registry.js';
import { imUmfang, umfangAusUmgebung, umfangZeile } from './umfang.js';
import { kalenderAusUmgebung, kalenderZeile } from './kalender.js';
import { siegMerker } from './kalender-belohnung.js';
import { appVerknuepfungAusUmgebung } from './http/app-verknuepfung.js';
import { Gateway } from './realtime/gateway.js';
import { TanksOnlineGateway } from './realtime/tanks-online.js';
import { IceGateway } from './realtime/ice.js';
import { BroRemoteGateway } from './realtime/broremote.js';
import { RaidGateway } from './realtime/raid.js';
import { RoyaleGateway } from './realtime/royale.js';
import { SchuhkartonGateway } from './realtime/schuhkarton.js';
import { PartyRuntime } from './runtime/party.js';
import { Vermittlung } from './suche/vermittlung.js';
import { zufallsFensterDauer } from './suche/schlange.js';
import { applyStaffEmails } from './staff.js';
import { aufraeumen } from './diagnose.js';
import { faelligeErinnerungen } from './lernpfad.js';
import { faelligeBrowortErinnerungen } from './browort/dienst.js';
import { faelligeKalenderErinnerungen } from './push/kalender-erinnerung.js';
import { statistikSchreiben } from './statistik.js';
import { analyseAufraeumen } from './analyse.js';
import { teamKontenLaden } from './teamkonten.js';
import { expireStaleTables } from './tables/service.js';
import { TAKT_MS, hausrundenAn, hausspielerTarnung, pflegeHausrunden } from './hausrunden.js';
import {
  TAKT_MS as CUP_HAUS_TAKT_MS,
  cupHausspielerAn,
  cupTaktStand,
  cupHausspielerSetzen,
  pflegeCupHausspieler,
} from './cup-hausspieler.js';
import { AdminListe, adminVertretungAn } from './admin.js';
import { PushAnlaesse } from './push/anlaesse.js';
import { leseAbgeschaltet } from './push/kennungen.js';
import { waehlePushVersand } from './push/versand.js';

const HOUR = 3600_000;
const MINUTE = 60_000;

const here = dirname(fileURLToPath(import.meta.url));
/** dist/src -> packages/server/drizzle */
const MIGRATIONS = resolve(here, '../../drizzle');
/**
 * dist/src -> packages/client/dist
 *
 * Der Server liefert den gebauten Client mit aus. Daraus folgt eine Regel fuer
 * das Deployment: Die Watch Paths des Dienstes duerfen NICHT auf
 * `/packages/server/**` stehen, sonst werden Aenderungen am Client
 * stillschweigend uebersprungen und nie ausgeliefert. Festgelegt ist das in
 * `railway.json` unter `build.watchPatterns`.
 */
const CLIENT_DIR = resolve(here, '../../../client/dist');

async function main(): Promise<void> {
  const config = loadConfig();
  const connection = await connect(config.databaseUrl, config.env);
  const { db } = connection;

  if (config.env !== 'production' || process.env.MIGRATE_ON_BOOT === 'true') {
    await connection.migrate(MIGRATIONS);
  }

  // Der Beta-Zugang laeuft ueber einen gemeinsamen, mehrfach nutzbaren
  // Einladungscode. Ihn aus der Umgebung anzulegen ist idempotent und erspart
  // es, nach jedem Aufsetzen von Hand in die Datenbank zu greifen.
  if (process.env.INVITE_CODE) {
    await db
      .insert(s.inviteCode)
      .values({
        code: process.env.INVITE_CODE,
        maxUses: Number(process.env.INVITE_CODE_MAX_USES ?? 100),
      })
      .onConflictDoNothing();
  }

  // Testkonten aus der Umgebung. Idempotent, und die Variable ist die einzige
  // Wahrheit: Wer heruntergenommen wird, verliert das Merkmal beim naechsten
  // Start. Auf staging steht hier die Liste der Erprober, in der Produktion
  // hoechstens das Demokonto fuer die App-Store-Pruefung.
  const staff = await applyStaffEmails(db, config.staffEmails);
  if (config.staffEmails.length > 0) {
    // eslint-disable-next-line no-console
    console.info(
      `Testkonten: ${staff.gesetzt.length} gesetzt` +
        (staff.entzogen.length > 0 ? `, ${staff.entzogen.length} entzogen` : '') +
        (staff.unbekannt.length > 0
          ? `, ohne Konto: ${staff.unbekannt.join(', ')}`
          : '') +
        // Getrennt gemeldet: Hier fehlt nur der Tipp auf den
        // Bestaetigungslink, kein Konto.
        (staff.unbestaetigt.length > 0
          ? `, E-Mail noch nicht bestaetigt: ${staff.unbestaetigt.join(', ')}`
          : ''),
    );
  }

  // EINE Zeile: welcher Mailer laeuft und warum — "gesetzt/leer/fehlt",
  // nie der Wert. Die alte Warnung sagte bei leerem Wert "fehlt", und im
  // Railway-Dashboard stand die Variable doch da (docs/MAIL.md).
  const { mailer, zeile: mailerZeile } = waehleMailer(
    config.resendApiKey,
    config.mailFrom,
    config.publicUrl,
  );
  // eslint-disable-next-line no-console
  (mailer.art === 'resend' ? console.info : console.warn)(mailerZeile);
  /**
   * Bestaetigung nur verlangen, wenn eine Mail sie auch ueberbringen kann.
   *
   * Ohne Versanddienst kommt in der Produktion kein Link an; eine Pflicht
   * darauf sperrt jeden Neuen aus, und nur wer ins Betriebslog sieht, kommt
   * noch hinein. Lokal bleibt die Pflicht: Dort steht das Log im eigenen
   * Terminal, und der Ablauf soll so geprueft werden, wie er mit Resend
   * laeuft. Das Testkonto-Merkmal haengt weiter an einer BESTAETIGTEN
   * Adresse (staff.ts) — die Lockerung oeffnet dort nichts.
   */
  const bestaetigungPflicht = mailer.art === 'resend' || config.env !== 'production';
  const runtime = new PartyRuntime(db);
  /* Rueckweg fuer die App, Vorgabe AUS (App = Web) — siehe AppInhalt in
     games/registry.ts. Beim Start einmal sagen, wenn er an ist: Sonst sucht
     man spaeter, warum in der App kein Glas mehr steht. */
  const appInhalt = appInhaltAusUmgebung();
  if (appInhalt.trinkmodusAus || appInhalt.haerteMax < 3) {
    // eslint-disable-next-line no-console
    console.log(
      `App-Rueckweg aktiv: Partykiste ${appInhalt.trinkmodusAus ? 'ohne Trinkmodus' : 'mit Trinkmodus'}, Textschaerfe hoechstens ${appInhalt.haerteMax}`,
    );
  }
  /* Was diese Ausgabe anbietet (src/umfang.ts) — ohne UMFANG alles. Immer
     eine Zeile: Fehlt auf der Produktion ein Spiel, ist das die erste Stelle,
     an der man nachsieht, und ein vertippter Name steht gleich mit da. */
  const { umfang: umfangOhneKalender, unbekannt: umfangUnbekannt } = umfangAusUmgebung(
    process.env.UMFANG,
    umfangKennungen(),
  );
  // eslint-disable-next-line no-console
  (umfangUnbekannt.length > 0 ? console.warn : console.info)(umfangZeile(umfangOhneKalender, umfangUnbekannt));
  /* Der Dezember-Kalender (src/kalender.ts): jeden Tag ein Spiel mehr in der
     App. Haengt am Umfang, weil jede Freigabe dort durchlaeuft. */
  const { kalender, fehler: kalenderFehler } = kalenderAusUmgebung(
    process.env.UMFANG_KALENDER,
    process.env.UMFANG_KALENDER_HEUTE,
  );
  // UMFANG_KALENDER_WEB=an: der Kalender gilt auch auf der Webseite (Produktion, Robin 02.12.2026).
  const kalenderWeb = kalender && (process.env.UMFANG_KALENDER_WEB ?? '').trim().toLowerCase() === 'an' ? { ...kalender, auchWeb: true } : kalender;
  // eslint-disable-next-line no-console
  (kalenderFehler.length > 0 ? console.warn : console.info)(kalenderZeile(kalenderWeb, kalenderFehler));
  const umfang = kalenderWeb ? { ...umfangOhneKalender, kalender: kalenderWeb } : umfangOhneKalender;
  // Sieg hinter einem offenen Türchen → Belohnung zum Abholen (src/kalender-belohnung.ts).
  if (kalender) runtime.beiSieg = siegMerker(db, kalender);
  // Kisten-Rework und neue Trophäen-Regel nur, wo der Umfang sie freigibt (src/umfang.ts).
  runtime.kistenAn = imUmfang(umfang, 'kisten');
  const vermittlung = new Vermittlung(db, runtime, {
    // Suche endet nach zufaellig 10–20 s, der Client zeigt die Schaetzung „~30 s“ (Robin, 06.12.2026).
    fensterDauer: zufallsFensterDauer,
    beiFehler: (gameId, fehler) =>
      // eslint-disable-next-line no-console
      console.error(`Mitspielersuche ${gameId}: kein Tisch zustande gekommen`, fehler),
    // Während des Cups sitzen auf den Bot-Plätzen die Cup-Hausspieler
    // (src/cup-hausspieler.ts) — dieselbe Schaltung wie ihre Pokale.
    nachBau: cupHausspielerAn(config.stage)
      ? async (tischId, gameId) => {
          await cupHausspielerSetzen(db, tischId, gameId);
        }
      : undefined,
  });

  /*
   * Push-Mitteilungen (docs/PUSH.md). EINE Startzeile: welcher Sender je
   * Plattform laeuft und welche Anlaesse server-weit aus sind — nie ein Wert.
   * Ohne APNS_* bzw. FCM_SERVICE_ACCOUNT schreibt der Server nur ins Log.
   */
  const { versand: pushVersand, zeile: pushZeile } = waehlePushVersand();
  const pushAus = leseAbgeschaltet(process.env.PUSH_AUS);
  // eslint-disable-next-line no-console
  console.info(
    pushZeile +
      (pushAus.aus.length > 0 ? `; Anlaesse aus: ${pushAus.aus.join(', ')}` : '') +
      (pushAus.unbekannt.length > 0 ? `; PUSH_AUS unbekannt: ${pushAus.unbekannt.join(', ')}` : ''),
  );
  const push = new PushAnlaesse({ db, versand: pushVersand, aus: pushAus.aus });
  push.beobachte(runtime);

  /*
   * Broweg-Admins mit verdeckter Bot-Vertretung (admin.ts). Nur wo
   * ADMIN_VERTRETUNG an ist (Vorgabe: staging), sonst ist niemand Admin.
   */
  const admins = adminVertretungAn(config.stage) ? new AdminListe(db, process.env.ADMIN_EMAILS, process.env.ADMIN_CODE) : undefined;
  /*
   * Quick-Play zaehlt die Wartenden der Arenen (src/schnellspiel.ts). Die
   * Gateways brauchen den laufenden HTTP-Server und entstehen erst nach
   * `listen` — bis dahin zaehlen die Arenen null, danach fragt der Rueckruf
   * die echten.
   */
  const arenen: { tanks?: TanksOnlineGateway; ice?: IceGateway } = {};
  const app = await buildApp({
    admins,
    db,
    runtime,
    vermittlung,
    arenaReservieren: (arena, namen, online) => {
      const gateway = arena === 'tanks-online' ? arenen.tanks : arenen.ice;
      if (!gateway) throw new Error('Arena nicht verfügbar');
      return gateway.heimrunde(namen, online);
    },
    arenaSieg: (code, token) => arenen.ice?.hatGewonnen(code, token) ?? false,
    arenaWartende: (arena) =>
      (arena === 'tanks-online' ? arenen.tanks : arenen.ice)?.wartendeOnline() ?? 0,
    push,
    auth: {
      db,
      mailer,
      publicUrl: config.publicUrl,
      sessionTtlDays: config.sessionTtlDays,
      bestaetigungPflicht,
    },
    cookieSecure: config.cookieSecure,
    sessionTtlDays: config.sessionTtlDays,
    stage: config.stage,
    diagnoseSchluessel: config.diagnoseSchluessel,
    herkunftSchluessel: config.herkunftSchluessel,
    teamSchluessel: config.teamSchluessel,
    googleClientId: config.googleClientId,
    googleIosClientId: config.googleIosClientId,
    appInhalt,
    umfang,
    appVerknuepfung: appVerknuepfungAusUmgebung(),
    appleClientId: config.appleClientId,
    appleAppId: config.appleAppId,
    appleRedirectUri: config.appleRedirectUri,
    appleDomainVerknuepfung: config.appleDomainVerknuepfung,
    feedbackZielUrl: config.feedbackZielUrl,
    stagingZugang: config.stagingZugang,
    feedbackZielToken: config.feedbackZielToken,
    // In der Entwicklung liefert Vite den Client aus, dann gibt es hier nichts
    // auszuliefern und der Server bleibt reine API.
    clientDir: existsSync(CLIENT_DIR) ? CLIENT_DIR : undefined,
  });

  await app.listen({ port: config.port, host: '0.0.0.0' });
  const tanksOnline = new TanksOnlineGateway(app.server, config.env === 'development' ? [] : [config.publicUrl, ...APP_ORIGINS]);
  const ice = new IceGateway(app.server, config.env === 'development' ? [] : [config.publicUrl, ...APP_ORIGINS]);
  arenen.tanks = tanksOnline;
  arenen.ice = ice;
  const broremote = new BroRemoteGateway(app.server,
    config.env === 'development' ? [] : [config.publicUrl, ...APP_ORIGINS]);
  // Göttingen Raid (Prototyp): nur, wo der Umfang es zulässt — ohne UMFANG (staging) an, mit der
  // Release-Liste der Produktion aus, bis `raid` dort steht. Keine FUNKTION in umfang.ts, weil es keine
  // API-Route hat (der Test dort verlangt eine je Funktion); die Kennung prüft auch der Client (SpieleNeu.tsx).
  // Weltdaten aus dem gebauten Client, in der Entwicklung aus public/.
  if (imUmfang(umfang, 'raid')) {
    new RaidGateway(app.server, config.env === 'development' ? [] : [config.publicUrl, ...APP_ORIGINS],
      [resolve(CLIENT_DIR, 'raid'), resolve(here, '../../../client/public/raid')]);
  }
  // Göttingen Battle Royale (19.12.2026, erst nur staging): dieselbe Stadt und dieselben Weltdaten wie der Raid,
  // eigene Kennung, damit die Produktion es mit der Release-Liste getrennt freischalten kann.
  if (imUmfang(umfang, 'royale')) {
    new RoyaleGateway(app.server, config.env === 'development' ? [] : [config.publicUrl, ...APP_ORIGINS],
      [resolve(CLIENT_DIR, 'raid'), resolve(here, '../../../client/public/raid')]);
  }
  // Schuhkarton (23.12.2026, erst nur staging): Aliens halten Menschen im Puppenhaus, docs/SCHUHKARTON.md.
  const schuhkarton = imUmfang(umfang, 'schuhkarton')
    ? new SchuhkartonGateway(app.server, config.env === 'development' ? [] : [config.publicUrl, ...APP_ORIGINS])
    : null;
  app.server.on('upgrade', (anfrage, socket) => {
    // Ohne Gateway fehlt auch der Pfad: Sonst bliebe die Verbindung offen, statt mit 404 zu enden.
    if (!['/ws', '/ws/broremote', '/ws/ice', '/ws/tanks-online', '/ws/raid', '/ws/royale', ...(schuhkarton ? ['/ws/schuhkarton'] : [])].includes(anfrage.url?.split('?')[0] ?? '')) {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    }
  });
  const gateway = new Gateway(app.server, db, runtime, {
    /**
     * In der Entwicklung keine Herkunftspruefung (leer = aus, wie in den
     * Tests): Zum Testen des Netzspiels sitzen zwei Konten im selben Browser,
     * getrennt ueber zwei Urspruenge (localhost und app.localhost) — mit
     * fester Liste kaeme der zweite nie an den Tisch.
     */
    allowedOrigins:
      config.env === 'development' ? [] : [config.publicUrl, ...APP_ORIGINS],
    appOrigins: APP_ORIGINS,
    iosOrigin: APP_ORIGIN,
    appInhalt,
    push,
    hausspielerTarnen: hausspielerTarnung(config.stage),
    admins,
  });
  push.setzeVordergrund((accountId) => gateway.imVordergrund(accountId));

  // Tische ohne Aktivitaet verfallen nach 24 Stunden; Feldherr-Mitschnitte
  // nach zwei Wochen (docs/FELDHERR-DIAGNOSE.md). Beides im selben Takt: Es
  // ist dieselbe Art Aufraeumen, und ein zweiter Timer waere nur ein
  // zweiter Ort, an dem man ihn vergessen kann.
  //
  // Fehler per console.error wie im 500er-Weg (http/app.ts): `app.log` ist
  // bei `logger: false` stumm, und ein Aufraeumen, das stundenlang scheitert,
  // fiel so niemandem auf.
  const sweeper = setInterval(() => {
    // eslint-disable-next-line no-console
    void expireStaleTables(db).catch((err) => console.error('Aufraeumen (Tische):', err));
    // eslint-disable-next-line no-console
    void aufraeumen(db).catch((err) => console.error('Aufraeumen (Feldherr-Diagnose):', err));
  }, HOUR);

  // Abend-Erinnerung an die Lernserie (lernpfad.ts). Eigener, kurzer Takt:
  // Im Stundentakt des Aufraeumens kaeme sie je nach Startzeit erst um kurz
  // vor acht. Wer schon erinnert wurde, steht in `erinnert_tag` — ein
  // Neustart schickt also nichts doppelt. Fehler wie beim Aufraeumen per
  // console.error — `app.log` schweigt hier ebenso.
  const serienWecker = setInterval(() => {
    void faelligeErinnerungen(db)
      .then((konten) => push.serieErinnern(konten))
      // eslint-disable-next-line no-console
      .catch((err) => console.error('Erinnerung (Lernserie):', err));
    // Browort im selben Takt und nach derselben Regel (browort/dienst.ts).
    void faelligeBrowortErinnerungen(db)
      .then((konten) => push.browortErinnern(konten))
      // eslint-disable-next-line no-console
      .catch((err) => console.error('Erinnerung (Browort):', err));
    // Ab 9 Uhr ans heutige Adventstuerchen (push/kalender-erinnerung.ts), einmal je Konto und Tag.
    void faelligeKalenderErinnerungen(db, kalender)
      .then((e) => {
        if (e) push.kalenderErinnern(e.tag, e.spiel, e.konten);
      })
      // eslint-disable-next-line no-console
      .catch((err) => console.error('Erinnerung (Adventstuerchen):', err));
  }, 15 * MINUTE);

  // Tagesstatistik (statistik.ts): Gezaehlt wird im Speicher, abgelegt im
  // Minutentakt. Ein Absturz kostet so hoechstens eine Minute Zaehlung.
  // Im selben Takt der Satz der Team-Konten, die nicht mitzaehlen (teamkonten.ts).
  void teamKontenLaden(db);
  const statistikTakt = setInterval(() => {
    void statistikSchreiben(db);
    void teamKontenLaden(db);
  }, MINUTE);

  // Stufe-2-Analyse (analyse.ts): nach 90 Tagen weg. Stuendlich reicht — die
  // Grenze ist ein Tag, keine Minute.
  void analyseAufraeumen(db);
  const analyseTakt = setInterval(() => void analyseAufraeumen(db), 60 * MINUTE);

  // Hausrunden (src/hausrunden.ts): immer ein paar offene Doppelkopf-Tische.
  // Vorgabe staging an, Produktion aus (HAUSRUNDEN=an|aus stellt um).
  let hausrundenLaeuft = false;
  const hausrundenTakt = hausrundenAn(config.stage)
    ? setInterval(() => {
        if (hausrundenLaeuft) return;
        hausrundenLaeuft = true;
        void pflegeHausrunden(db)
          .then((tische) => tische.forEach((id) => runtime.notify(id)))
          // eslint-disable-next-line no-console
          .catch((err) => console.error('Hausrunden:', err))
          .finally(() => {
            hausrundenLaeuft = false;
          });
      }, TAKT_MS)
    : null;

  // Cup-Hausspieler (src/cup-hausspieler.ts): Die Cup-Rangliste füllt sich
  // über den Tag. Vorgabe staging an, Produktion aus (CUP_HAUSSPIELER=an|aus).
  let cupHausLaeuft = false;
  const pflegeCupTakt = (): void => {
    if (cupHausLaeuft) return;
    cupHausLaeuft = true;
    const jetzt = Date.now();
    cupTaktStand.an = true;
    cupTaktStand.letzter = new Date(jetzt).toISOString();
    cupTaktStand.naechster = new Date(jetzt + CUP_HAUS_TAKT_MS).toISOString();
    void pflegeCupHausspieler(db)
      .then((n) => {
        cupTaktStand.letzteGebucht = n;
      })
      // eslint-disable-next-line no-console
      .catch((err) => console.error('Cup-Hausspieler:', err))
      .finally(() => {
        cupHausLaeuft = false;
      });
  };
  const cupHausTakt = cupHausspielerAn(config.stage) ? setInterval(pflegeCupTakt, CUP_HAUS_TAKT_MS) : null;
  if (cupHausTakt) pflegeCupTakt();

  const stop = async (): Promise<void> => {
    clearInterval(sweeper);
    if (cupHausTakt) clearInterval(cupHausTakt);
    clearInterval(serienWecker);
    clearInterval(statistikTakt);
    clearInterval(analyseTakt);
    if (hausrundenTakt) clearInterval(hausrundenTakt);
    runtime.shutdown();
    pushVersand.schliessen();
    await broremote.close();
    await ice.close();
    await tanksOnline.close();
    await schuhkarton?.close();
    await gateway.close();
    await app.close();
    // Nach `app.close`, damit auch die letzten Anfragen noch mitzaehlen, und
    // vor der Datenbank. Wirft nie, haelt das Herunterfahren also nicht auf.
    await statistikSchreiben(db);
    await connection.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());

  // eslint-disable-next-line no-console
  console.info(`Brauweg laeuft auf Port ${config.port}`);
}

void main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Serverstart fehlgeschlagen:', err);
  process.exit(1);
});
