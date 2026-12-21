import type { Woerterbuch } from '../woerterbuch';

/** Deutsche Texte, Bereich „pc-client“: der Windows-Client und seine Anmeldung (09.12.2026). */
export default {
  // Im Client: Google und Apple gehen nur über den richtigen Browser.
  'pc-client.imBrowserAnmelden': 'Mit Google oder Apple anmelden',
  'pc-client.imBrowserHinweis': 'Öffnet deinen Browser. Danach geht es hier von selbst weiter.',
  'pc-client.imBrowserOffen': 'Im Browser anmelden und „Verbinden“ tippen …',
  // Im Browser: die Bestätigung.
  'pc-client.freigabeTitel': 'BroweGGames am PC verbinden',
  'pc-client.freigabeText': 'Der PC-Client auf diesem Rechner wird mit deinem Konto angemeldet:',
  'pc-client.freigabeWarnung': 'Nur bestätigen, wenn du gerade selbst im PC-Client auf „Anmelden“ geklickt hast.',
  'pc-client.verbinden': 'Verbinden',
  'pc-client.abbrechen': 'Abbrechen',
  'pc-client.fertigTitel': 'Fertig!',
  'pc-client.fertigText': 'Du kannst dieses Fenster schließen. BroweGGames ist jetzt angemeldet.',
  'pc-client.nichtsPassiert': 'Nichts passiert? Client nochmal öffnen',
  // Im Client nach dem Rückweg.
  'pc-client.wirdAngemeldet': 'Du wirst angemeldet …',
  'pc-client.abgelaufen': 'Das hat zu lange gedauert oder der Link war schon benutzt. Bitte nochmal anmelden.',
  'pc-client.zurAnmeldung': 'Zur Anmeldung',
  // Update der Hülle liegt bereit.
  'pc-client.updateBereit': 'Neue Version {version} ist geladen.',
  'pc-client.updateJetzt': 'Jetzt neu starten',
  // Querformat am PC: Freundesleiste rechts (screens/PcFreundesleiste.tsx).
  'pc-client.freunde': 'Freunde',
  'pc-client.clan': 'Clan',
  'pc-client.clanchat': 'Clanchat',
  'pc-client.online': '{n} online',
  'pc-client.status.online': 'Online',
  'pc-client.status.gruppe': 'In einer Gruppe',
  'pc-client.status.mitDir': 'In deiner Gruppe',
  'pc-client.status.offline': 'Offline',
  'pc-client.einladen': 'Einladen',
  'pc-client.eingeladen': 'Eingeladen',
  'pc-client.keineFreunde': 'Noch keine Freunde. Lade jemanden über „Einladen“ auf dem Start ein.',
  'pc-client.keinClan': 'Du bist in keinem Clan.',
  'pc-client.chatLeer': 'Noch keine Nachrichten.',
  'pc-client.nachricht': 'Nachricht schreiben …',
  'pc-client.senden': 'Senden',
  'pc-client.leiste': 'Freunde und Chat',
  'pc-client.download': 'Für Windows',
  'pc-client.downloadHinweis': 'BroweGGames als App für Windows herunterladen',
  'pc-client.einst.titel': 'BroweGGames für Windows',
  'pc-client.einst.text': 'Als eigene App am PC: eigenes Fenster, Kartstrecken schon vorgeladen, Updates kommen von selbst. Angemeldet wird über deinen Browser.',
  'pc-client.einst.knopf': 'Installer herunterladen',
} satisfies Woerterbuch;
