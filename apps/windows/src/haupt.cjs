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

const ZIEL = regeln.zielAdresse(process.argv);

// Vor `ready`: Chromiums Plattencache ist sonst ein paar hundert MB groß und
// räumt die Kartstrecken als Erstes weg. 4 GB reichen für alle Strecken in HD.
app.commandLine.appendSwitch('disk-cache-size', String(4 * 1024 * 1024 * 1024));
// Zwei Kartrennen in zwei Fenstern sind selten, eine abgeschaltete Grafik-
// karte wegen einer Sperrliste ist es nicht: Manche Laptop-Treiber stehen auf
// Chromiums Liste, laufen WebGL2 aber einwandfrei.
app.commandLine.appendSwitch('ignore-gpu-blocklist');

app.setAppUserModelId('de.broweggames.pc');
if (process.defaultApp) {
  // Im Entwicklungslauf (`npm start`) zeigt der Link auf electron.exe + Pfad.
  app.setAsDefaultProtocolClient('broweggames', process.execPath, [path.resolve(process.argv[1] ?? '.')]);
} else {
  app.setAsDefaultProtocolClient('broweggames');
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
  return shell.openExternal(`${ZIEL}/pc-anmeldung?c=${c}`);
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

function fensterOeffnen(startPfad) {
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

  fenster.loadURL(ZIEL + (startPfad ?? '/'));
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

/** Updates: still im Hintergrund laden, beim Beenden einspielen. */
function updatesEinrichten() {
  if (!app.isPackaged) return; // Im Entwicklungslauf gibt es nichts zu aktualisieren.
  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', (info) => {
    fenster?.webContents.send('broweg:update-bereit', info.version);
  });
  // Ein Update-Fehler (offline, GitHub langsam) darf nie das Spiel stören.
  autoUpdater.on('error', () => {});
  ipcMain.handle('broweg:update-einspielen', () => autoUpdater.quitAndInstall());
  const pruefen = () => autoUpdater.checkForUpdates().catch(() => {});
  pruefen();
  setInterval(pruefen, 4 * 60 * 60 * 1000);
}

app.on('second-instance', (_e, argv) => {
  const pfad = regeln.pfadAusLink(argv.find((a) => a.startsWith('broweggames://')));
  if (pfad) pfadOeffnen(pfad);
  else if (fenster) {
    if (fenster.isMinimized()) fenster.restore();
    fenster.focus();
  }
});

app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark';
  // Kamera, Mikrofon, Standort: braucht kein Spiel. Benachrichtigungen und
  // Vollbild schon; die Zwischenablage für „Link kopieren".
  const erlaubt = new Set(['fullscreen', 'notifications', 'clipboard-sanitized-write', 'pointerLock']);
  session.defaultSession.setPermissionRequestHandler((wc, recht, antwort) => {
    antwort(erlaubt.has(recht) && regeln.bleibtInHuelle(wc.getURL(), ZIEL));
  });
  const linkPfad = regeln.pfadAusLink(process.argv.find((a) => a.startsWith('broweggames://')));
  // Kalter Start über den Anmelde-Rückweg: Ohne laufenden Prozess gibt es kein
  // Geheimnis mehr, der Code wäre wertlos.
  const startPfad = linkPfad?.startsWith('/pc-anmeldung') ? '/' : linkPfad;
  fensterOeffnen(startPfad);
  // Im Prüfmodus kein Update: Die Rauchprobe soll die Seite prüfen, nicht GitHub.
  if (!process.argv.some((a) => a.startsWith('--aufnahme='))) updatesEinrichten();
});

app.on('window-all-closed', () => app.quit());
