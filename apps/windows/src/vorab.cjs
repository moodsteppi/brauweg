'use strict';

/**
 * Läuft vor der ersten Zeile der Webseite und legt `window.BRAUWEG_PC` an.
 *
 * Bewusst NICHT `BRAUWEG_APP` wie die Handy-Hüllen: Die laden den Client aus
 * dem App-Paket unter einer fremden Herkunft und tragen deshalb ein Token
 * (laufzeit.ts). Diese Hülle lädt die Webseite selbst — Cookie, WebSocket und
 * Shop funktionieren wie im Browser. Mit `BRAUWEG_APP` hielte sich der Client
 * für die iPhone-App und blendete etwa die Edelsteine aus.
 */

const { contextBridge, ipcRenderer } = require('electron');

// Synchron, weil die Seite die Version schon beim ersten Bild lesen darf;
// `process.argv` ist im abgeschotteten Vorab-Skript nicht verlässlich.
const version = String(ipcRenderer.sendSync('broweg:version') ?? '');

contextBridge.exposeInMainWorld('BRAUWEG_PC', {
  version,
  plattform: 'windows',
  /** Öffnet eine Adresse im Standardbrowser (Anmeldung mit Google/Apple). */
  imBrowserOeffnen: (adresse) => ipcRenderer.invoke('broweg:browser', String(adresse)),
  /** Anmeldung mit Google/Apple im Standardbrowser starten (haupt.cjs, anmeldungImBrowser). */
  imBrowserAnmelden: () => ipcRenderer.invoke('broweg:browser-anmelden'),
  /** Vollbild an/aus — für Spiele, die das ganze Fenster wollen. */
  vollbild: (an) => ipcRenderer.invoke('broweg:vollbild', an === true),
  /** Meldet sich, wenn ein neues Update geladen ist und beim Beenden kommt. */
  beiUpdate: (rueckruf) => {
    if (typeof rueckruf !== 'function') return;
    ipcRenderer.on('broweg:update-bereit', (_e, version) => rueckruf(String(version)));
  },
  /** Jetzt neu starten und das geladene Update einspielen. */
  updateEinspielen: () => ipcRenderer.invoke('broweg:update-einspielen'),
});
