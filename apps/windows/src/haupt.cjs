'use strict';

/**
 * BroweGGames für Windows — der Hauptprozess der Hülle.
 *
 * Was die Hülle mehr kann als ein Browser-Tab, und warum es sie gibt
 * (Robin, 09.12.2026):
 *  - Spielpakete bleiben auf der Platte. Göttingen allein hat 82 MB Modelle;
 *    der Browser wirft so etwas aus dem Zwischenspeicher, sobald es eng
 *    wird. Hier bekommt der Plattencache 4 GB.
 *  - Kein Drosseln im Hintergrund. Beim Kartrennen rechnet der Gastgeber die
 *    Welt für alle (kartfunk); ein Tab im Hintergrund würde auf 1 Bild pro
 *    Sekunde gebremst und das Rennen für alle anhalten.
 *  - Vollbild mit F11 oder Alt+Enter, eigenes Fenster, eigenes Symbol.
 *  - Updates kommen von selbst (electron-updater, GitHub-Release `pc-aktuell`).
 *
 * Alles andere — Spiele, Shop, Anmeldung per Mail — ist die Webseite selbst.
 */

const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, nativeTheme, screen, session, shell } = require('electron');

const regeln = require('./regeln.cjs');

// Produktion oder staging (regeln.cjs, bau/staging.cjs): steht im gepackten
// package.json, nicht in einem Startparameter — der Kumpel, der testet,
// startet die Hülle per Doppelklick.
const KANAL_NAME = regeln.kanal(require('../package.json'));
const KANAL = regeln.KANAELE[KANAL_NAME];
const SCHEMA = KANAL.schema;
const ZIEL = regeln.zielAdresse(process.argv, KANAL_NAME);

// Vor `ready`: Chromiums Plattencache ist sonst ein paar hundert MB groß und
// räumt die Kartstrecken als Erstes weg. 4 GB reichen für alle Strecken in HD.
app.commandLine.appendSwitch('disk-cache-size', String(4 * 1024 * 1024 * 1024));
// Zwei Kartrennen in zwei Fenstern sind selten, eine abgeschaltete Grafik-
// karte wegen einer Sperrliste ist es nicht: Manche Laptop-Treiber stehen auf
// Chromiums Liste, laufen WebGL2 aber einwandfrei.
app.commandLine.appendSwitch('ignore-gpu-blocklist');

app.setAppUserModelId(KANAL.appId);
if (process.defaultApp) {
  // Im Entwicklungslauf (`npm start`) zeigt der Link auf electron.exe + Pfad.
  app.setAsDefaultProtocolClient(SCHEMA, process.execPath, [path.resolve(process.argv[1] ?? '.')]);
} else {
  app.setAsDefaultProtocolClient(SCHEMA);
}

// Ein zweiter Start (Doppelklick, Einladungslink) holt das offene Fenster
// nach vorn, statt ein zweites Spiel mit derselben Sitzung zu öffnen.
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

/** @type {BrowserWindow | null} */
let fenster = null;

const rahmenDatei = () => path.join(app.getPath('userData'), 'fenster.json');

function gemerkterRahmen() {
  try {
    return JSON.parse(fs.readFileSync(rahmenDatei(), 'utf8'));
  } catch {
    return null;
  }
}

function rahmenMerken() {
  if (!fenster || fenster.isDestroyed() || fenster.isFullScreen()) return;
  const r = fenster.getNormalBounds();
  try {
    fs.writeFileSync(rahmenDatei(), JSON.stringify({ ...r, maximiert: fenster.isMaximized() }));
  } catch {
    // Nicht schlimm: Beim nächsten Start gilt die Vorgabe.
  }
}

/**
 * Anmeldung über den Standardbrowser (server/src/http/pc-anmeldung-routen.ts).
 * Das Geheimnis bleibt in diesem Prozess, bis der Rückweg-Link kommt; der
 * Browser sieht nur seinen Prüfwert. Ein Neustart dazwischen verliert es —
 * dann klickt man eben noch einmal.
 */
let anmeldeGeheimnis = null;

function anmeldungImBrowser() {
  const v = crypto.randomBytes(32).toString('base64url');
  const c = crypto.createHash('sha256').update(v).digest('base64url');
  anmeldeGeheimnis = { v, bis: Date.now() + 10 * 60_000 };
  // `k=staging`: Die Seite schickt den Rückweg dann an `broweggames-staging://`.
  const k = SCHEMA === 'broweggames' ? '' : '&k=staging';
  return shell.openExternal(`${ZIEL}/pc-anmeldung?c=${c}${k}`);
}

/** `/pc-anmeldung?code=…` aus dem Link: mit dem Geheimnis zur Seite, die einlöst. */
function anmeldungEinloesen(pfad) {
  const code = new URLSearchParams(pfad.split('?')[1] ?? '').get('code') ?? '';
  const g = anmeldeGeheimnis;
  anmeldeGeheimnis = null;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(code) || !g || g.bis < Date.now()) return '/';
  // Im Fragment: Es geht nie an den Server und steht in keinem Protokoll.
  return `/pc-anmeldung#code=${code}&v=${g.v}`;
}

function pfadOeffnen(pfad) {
  if (!fenster || !pfad) return;
  if (pfad.startsWith('/pc-anmeldung')) pfad = anmeldungEinloesen(pfad);
  fenster.loadURL(ZIEL + pfad);
  if (fenster.isMinimized()) fenster.restore();
  fenster.focus();
}

function fensterOeffnen() {
  const rahmen = regeln.fensterRahmen(
    gemerkterRahmen(),
    screen.getAllDisplays().map((d) => d.workArea),
  );
  fenster = new BrowserWindow({
    ...rahmen,
    minWidth: regeln.MIN_BREITE,
    minHeight: regeln.MIN_HOEHE,
    title: 'BroweGGames',
    backgroundColor: '#0b1410',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, '..', 'bau', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'vorab.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Siehe Kopf: Der Kart-Gastgeber darf im Hintergrund nicht einschlafen.
      backgroundThrottling: false,
      spellcheck: false,
    },
  });
  fenster.setMenu(null);
  if (rahmen.maximiert) fenster.maximize();
  fenster.once('ready-to-show', () => fenster?.show());

  const wc = fenster.webContents;
  // Die Webseite erkennt die Hülle an BRAUWEG_PC (vorab.cjs); der Zusatz im
  // User-Agent ist für die Server-Statistik, nicht für Entscheidungen.
  wc.setUserAgent(`${wc.getUserAgent()} BroweGGamesPC/${app.getVersion()}`);

  // Fremde Seiten in den Standardbrowser, nie in die Hülle (regeln.cjs).
  wc.setWindowOpenHandler(({ url }) => {
    if (regeln.bleibtInHuelle(url, ZIEL)) return { action: 'allow' };
    if (regeln.darfNachDraussen(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (ereignis, url) => {
    if (regeln.bleibtInHuelle(url, ZIEL)) return;
    ereignis.preventDefault();
    if (regeln.darfNachDraussen(url)) shell.openExternal(url);
  });

  wc.on('before-input-event', (ereignis, eingabe) => {
    if (regeln.istVollbildTaste(eingabe)) {
      ereignis.preventDefault();
      fenster?.setFullScreen(!fenster.isFullScreen());
    }
  });

  // Ohne Netz zeigt Chromium seine Dinosaurier-Seite; ein eigener Hinweis mit
  // „Nochmal" ist freundlicher, und er lädt nichts aus dem Netz.
  wc.on('did-fail-load', (_e, code, _text, url, hauptrahmen) => {
    if (!hauptrahmen || code === -3 /* abgebrochen, z. B. neue Navigation */) return;
    fenster?.loadFile(path.join(__dirname, 'offline.html'), { query: { ziel: url || ZIEL } });
  });

  for (const art of ['resize', 'move']) fenster.on(art, () => rahmenMerkenSpaeter());
  fenster.on('close', rahmenMerken);
  fenster.on('closed', () => {
    fenster = null;
  });

  const aufnahme = process.argv.find((a) => a.startsWith('--aufnahme='))?.slice('--aufnahme='.length);
  if (aufnahme) aufnahmeMachen(wc, aufnahme);

}

function seiteLaden(startPfad) {
  fenster?.loadURL(ZIEL + (startPfad ?? '/'));
}

/**
 * Prüfmodus (`--aufnahme=<datei.png>`): Seite laden, kurz warten, Bild und
 * Befund schreiben, beenden. Für die Rauchprobe in der CI und zum Ansehen
 * ohne Bildschirm — eine Hülle, die ein weißes Fenster zeigt, fiele sonst
 * erst beim Spieler auf.
 */
function aufnahmeMachen(wc, datei) {
  wc.once('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const bild = await wc.capturePage();
        fs.writeFileSync(datei, bild.toPNG());
        const befund = await wc.executeJavaScript(
          'JSON.stringify({ adresse: location.href, titel: document.title, pc: typeof window.BRAUWEG_PC, version: window.BRAUWEG_PC && window.BRAUWEG_PC.version, app: typeof window.BRAUWEG_APP })',
        );
        fs.writeFileSync(datei.replace(/\.png$/i, '') + '.json', befund);
      } finally {
        app.exit(0);
      }
    }, 6000);
  });
}

let rahmenUhr = null;
function rahmenMerkenSpaeter() {
  clearTimeout(rahmenUhr);
  rahmenUhr = setTimeout(rahmenMerken, 800);
}

ipcMain.on('broweg:version', (ereignis) => {
  ereignis.returnValue = app.getVersion();
});
ipcMain.handle('broweg:browser', (_e, adresse) => {
  if (regeln.darfNachDraussen(adresse)) return shell.openExternal(adresse);
  return undefined;
});
ipcMain.handle('broweg:browser-anmelden', () => anmeldungImBrowser());
ipcMain.handle('broweg:vollbild', (_e, an) => {
  fenster?.setFullScreen(an === true);
});

/**
 * Updates der Hülle — Pflicht wie in den Apps (Robin, 09.12.2026: „das gleiche
 * wie bei der App Store App … wenn man nicht geupdatet hat und es gibt ein
 * Update“, docs/APP-PFLICHTUPDATE.md).
 *
 * Zwei Wege, damit niemand mit einer alten Hülle spielt:
 *  1. **Beim Start:** Erst nachsehen, dann die Seite laden. Gibt es eine neue
 *     Version, steht statt der Seite der Update-Bildschirm (update.html), lädt
 *     sie mit Fortschritt und startet von selbst neu — kein Klick. Meist sind
 *     das nur wenige MB: electron-builder lädt über die blockmap nur, was sich
 *     geändert hat.
 *  2. **Im Betrieb** (alle 4 Stunden): still laden; danach Hinweis „Jetzt neu
 *     starten“ (client/src/pc-client.ts), und spätestens beim Beenden wird es
 *     eingespielt. Mitten im Rennen wird niemand herausgerissen.
 *
 * Kein Netz, GitHub langsam oder kaputt: Nach 5 Sekunden ohne Antwort startet
 * die Seite trotzdem. Ein Update darf das Spielen nie verhindern.
 *
 * Die Webseite selbst braucht nie ein Update der Hülle — sie wird live
 * geladen. Darum ist das auch gegen staging nicht lästig: Eine neue Hülle
 * gibt es nur, wenn jemand den Lauf „PC-Client“ veröffentlicht.
 */
function updaterHolen() {
  if (!app.isPackaged) return null; // Im Entwicklungslauf gibt es nichts zu aktualisieren.
  try {
    const { autoUpdater } = require('electron-updater');
    // Ein Update-Fehler (offline, GitHub langsam) darf nie das Spiel stören.
    autoUpdater.on('error', () => {});
    return autoUpdater;
  } catch {
    return null;
  }
}

function mitFrist(versprechen, ms) {
  return Promise.race([versprechen, new Promise((_, nein) => setTimeout(() => nein(new Error('frist')), ms))]);
}

/** true, wenn gerade ein Update eingespielt wird (die App beendet sich gleich). */
async function pflichtupdate(updater) {
  updater.autoDownload = false;
  let info;
  try {
    const ergebnis = await mitFrist(updater.checkForUpdates(), 5000);
    info = ergebnis && ergebnis.isUpdateAvailable ? ergebnis.updateInfo : null;
  } catch {
    return false;
  }
  if (!info || !fenster) return false;

  await fenster.loadFile(path.join(__dirname, 'update.html'), { query: { version: String(info.version) } });
  const melden = (prozent) =>
    fenster?.webContents.executeJavaScript(`window.fortschritt && window.fortschritt(${Math.round(prozent)})`).catch(() => {});
  updater.on('download-progress', (p) => melden(p.percent));
  try {
    await updater.downloadUpdate();
  } catch {
    return false; // Download gescheitert: lieber mit der alten Hülle spielen als gar nicht.
  }
  melden(100);
  // Still einspielen und danach von selbst wieder starten.
  setTimeout(() => updater.quitAndInstall(true, true), 600);
  return true;
}

function hintergrundUpdates(updater) {
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('update-downloaded', (info) => {
    fenster?.webContents.send('broweg:update-bereit', info.version);
  });
  ipcMain.handle('broweg:update-einspielen', () => updater.quitAndInstall());
  setInterval(() => updater.checkForUpdates().catch(() => {}), 4 * 60 * 60 * 1000);
}

app.on('second-instance', (_e, argv) => {
  const pfad = regeln.pfadAusLink(argv.find((a) => a.startsWith(SCHEMA + '://')), SCHEMA);
  if (pfad) pfadOeffnen(pfad);
  else if (fenster) {
    if (fenster.isMinimized()) fenster.restore();
    fenster.focus();
  }
});

app.whenReady().then(async () => {
  nativeTheme.themeSource = 'dark';
  // Kamera, Mikrofon, Standort: braucht kein Spiel. Benachrichtigungen und
  // Vollbild schon; die Zwischenablage für „Link kopieren".
  const erlaubt = new Set(['fullscreen', 'notifications', 'clipboard-sanitized-write', 'pointerLock']);
  session.defaultSession.setPermissionRequestHandler((wc, recht, antwort) => {
    antwort(erlaubt.has(recht) && regeln.bleibtInHuelle(wc.getURL(), ZIEL));
  });
  const linkPfad = regeln.pfadAusLink(process.argv.find((a) => a.startsWith(SCHEMA + '://')), SCHEMA);
  // Kalter Start über den Anmelde-Rückweg: Ohne laufenden Prozess gibt es kein
  // Geheimnis mehr, der Code wäre wertlos.
  const startPfad = linkPfad?.startsWith('/pc-anmeldung') ? '/' : linkPfad;
  fensterOeffnen();
  // Im Prüfmodus kein Update: Die Rauchprobe soll die Seite prüfen, nicht GitHub.
  const updater = process.argv.some((a) => a.startsWith('--aufnahme=')) ? null : updaterHolen();
  if (updater && (await pflichtupdate(updater))) return;
  seiteLaden(startPfad);
  if (updater) hintergrundUpdates(updater);
});

app.on('window-all-closed', () => app.quit());
