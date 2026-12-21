# BroweGGames für Windows (PC-Client)

Stand 09.12.2026. Robins Entscheidungen vom selben Tag:

- Es gibt einen echten PC-Client, **ohne dass etwas doppelt gepflegt wird**.
- Aufbau wie beim League-Client: Navigation oben, rechts Freunde und Chat, Spiele im Vollbild.
- **Das Querformat gilt im Client und auf der Webseite am PC**, und zwar für alles, nicht nur für die fünf Reiter.
- Vertrieb: Download auf der Webseite plus Microsoft Store, ohne laufende Kosten. Steam nicht für den ganzen Client.
- Reihenfolge: **erst die Hülle, dann das Querformat.** Emils Unreal-Spiel ist noch nicht eingeplant; es soll sich später einfügen.

Die Entwurfsbilder (10 Ansichten, 1600 × 900) liegen außerhalb des Repos unter
`D:\Claude\entwuerfe\pc-client\bilder`. Die HTML-Vorlage dazu liegt in `…\entwurf-html`.

## 1. Was die Hülle ist

`apps/windows` ist eine Electron-Hülle, die **die echte Webseite lädt**
(`https://www.brauweg-spielen.de`). Sie packt den Client nicht ein wie die
iOS-App. Den Grund nennt `src/regeln.cjs`: Apple prüft jede App-Version,
Windows nicht. Jeder Deploy ist deshalb sofort auch im PC-Client. Neu gebaut
wird nur, wenn sich die Hülle selbst ändert.

Für die Webseite ist die Hülle **ein Browser**. Sie hat dieselbe Herkunft und
dasselbe Cookie, Shop und Edelsteine funktionieren wie im Browser. Darum legt
sie **nicht** `BRAUWEG_APP` an (das ist das Token-Verfahren der Handy-Hüllen),
sondern `window.BRAUWEG_PC` (`src/vorab.cjs`, Typ in `client/src/laufzeit.ts`).

Was die Hülle mehr kann als ein Tab:

| | Wo | Warum |
| --- | --- | --- |
| 4 GB Plattencache | `haupt.cjs` | Kartstrecken bleiben liegen (Göttingen allein 82 MB) |
| Strecken still vorladen | `client/src/pc-client.ts` | einmal am Tag, HD-Liste aus `ladeliste.json` |
| Kein Drosseln im Hintergrund | `backgroundThrottling: false` | Der Kart-Gastgeber rechnet für alle (kartfunk) |
| Vollbild F11 / Alt+Enter | `regeln.istVollbildTaste` | |
| Fremde Links in den Standardbrowser | `regeln.bleibtInHuelle` | Fremde Seiten bekämen sonst die Brücke |
| `broweggames://`-Links | `regeln.pfadAusLink` | Einladungen, Rückweg der Anmeldung; nur bekannte Pfade |
| Pflichtupdate | electron-updater, Release `pc-aktuell` | siehe unten |
| Offline-Seite | `src/offline.html` | statt Chromiums Dinosaurier |

**Pflichtupdate wie in den Apps** (Robin, 09.12.2026, `haupt.cjs` → `pflichtupdate`):
- **Beim Start** fragt die Hülle zuerst nach einer neuen Version. Gibt es eine, kommt statt der Seite der Bildschirm „Update wird geladen“ (`src/update.html`) mit Fortschrittsbalken. Danach spielt die Hülle das Update still ein und startet neu. Niemand muss klicken.
- **Im Betrieb** prüft sie alle 4 Stunden und lädt still. Dann erscheint „Jetzt neu starten“ (`pc-client.ts`), und spätestens beim Beenden wird das Update eingespielt. Mitten im Rennen wird niemand herausgerissen.
- **Kein Netz** oder GitHub braucht länger als 5 Sekunden: Die Seite startet trotzdem, ein Update darf das Spielen nie verhindern.
- **Staging nervt nicht:** Die Webseite selbst wird immer live geladen und braucht nie ein Update der Hülle, weder gegen Produktion noch gegen staging. Ein Hüllen-Update gibt es nur, wenn jemand ein Tag `pc-v<version>` pusht (oder den Lauf „PC-Client“ mit „veröffentlichen“ startet). Das ist ein Release für beide Ziele.

Die Grafikstufe muss nicht eingestellt werden: Am PC wählt das Kartrennen von
selbst „ultra“ mit HD-Modellen (`kart/buehne/qualitaet.ts`).

## 2. Anmeldung mit Google und Apple

Google lehnt eingebettete Fenster ab, und Electron ist eines. Im Client steht
deshalb statt der beiden Kacheln **„Mit Google oder Apple anmelden“**. Der Knopf
öffnet den Standardbrowser, dort meldet man sich an und tippt „Verbinden“.
Danach geht es im Client von selbst weiter. E-Mail und Gast funktionieren
direkt im Client.

Der Ablauf ist nach dem PKCE-Muster gebaut: Das Geheimnis bleibt im
Hauptprozess der Hülle, und der Rückweg-Link landet auf dem Rechner, auf dem
der Browser läuft. Ein Link, den ein Angreifer verschickt, bringt ihm deshalb
nichts. Die ausführliche Begründung steht im Kopf von
`server/src/http/pc-anmeldung-routen.ts`, die Seite selbst in
`client/src/screens/PcAnmeldung.tsx`.

**Noch nicht:** Google oder Apple in den Einstellungen nachträglich
verknüpfen. Im Client fehlt der Knopf dafür. Das geht vorerst auf der Webseite.

## 3. Bauen und veröffentlichen

Örtlich (Windows):

```bash
cd apps/windows
npm install          # postinstall holt das Electron-Programm (npm 11 führt Skripte von Abhängigkeiten nicht aus)
npm test             # Regeln der Hülle
npm start            # gegen die Produktion
npm run staging      # gegen staging
npm run lokal        # gegen den Dev-Server auf :5173
npx electron-builder --win nsis --publish never   # Installer nach ausgabe/
```

Prüfmodus ohne Hinsehen: `BroweGGames.exe --staging --aufnahme=C:\pfad\bild.png`
lädt die Seite, wartet 6 Sekunden und schreibt Bild und Befund
(`bild.json`: Adresse, ob `BRAUWEG_PC` da ist). Danach beendet sich die Hülle.

In der CI: **ein Tag `pc-v<version>` pushen**, zum Beispiel `git tag pc-v1.0.2 && git push origin pc-v1.0.2`.
- Der Lauf „PC-Client“ baut den Installer und startet ihn einmal gegen staging (Rauchprobe).
- Danach veröffentlicht er ihn im Release `pc-aktuell` mit der Version aus dem Tag. Die Version muss jedes Mal steigen, weil electron-updater sie vergleicht.
- Ab dann holen sich installierte Clients das Update selbst.
- Der Knopf „Run workflow“ in Actions geht erst, wenn die Datei auf `main` liegt. GitHub startet Workflows von Hand nur vom Standardzweig aus.

### Zwei Kanäle: Produktion und staging

Es gibt zwei Fassungen der Hülle aus demselben Code (seit dem 09.12.2026).

**Warum:** Die Produktion bekommt die PC-Anmeldung erst am nächsten Update-Tag (CLAUDE.md, Regel 8). Wer vorher auf seinem eigenen Rechner testet, braucht eine Hülle, die ohne Startparameter staging lädt.

| | Produktion | Staging-Fassung |
|---|---|---|
| Tag | `pc-v<version>` | `pc-staging-v<version>` |
| Bauplan | `package.json` → `build` | `bau/staging.cjs` |
| Name im Startmenü | BroweGGames | BroweGGames Staging |
| lädt | www.brauweg-spielen.de | staging.brauweg-spielen.de |
| Link-Schema | `broweggames://` | `broweggames-staging://` |
| Release, Update-Kanal | `pc-aktuell` | `pc-staging` |
| Installer | `BroweGGames-Setup.exe` | `BroweGGames-Staging-Setup.exe` |

- Beide Fassungen können nebeneinander installiert sein, mit getrennter Anmeldung und getrennten Updates.
- **Das Link-Schema muss getrennt sein.** Sonst landet der Anmelde-Rückweg in der Fassung, die sich zuletzt registriert hat, und dort fehlt das Geheimnis.
- Die Hülle hängt dafür `&k=staging` an die Anmeldeseite (`client/src/pc-anmeldung.ts`).
- Der Kanal steht im gepackten `package.json` (`brauwegKanal`, gesetzt über `extraMetadata`) und nicht in einem Startparameter: Ein Tester startet per Doppelklick.
- Der Download-Knopf zeigt auf staging auf die Staging-Fassung, sonst auf die echte (`pcDownloadAdresse` in `client/src/pc-client.ts`).

Örtlich bauen: `npx electron-builder --win nsis --config bau/staging.cjs`.

**Download-Link für die Webseite** (bleibt für immer gleich):
`https://github.com/moodsteppi/brauweg/releases/download/pc-aktuell/BroweGGames-Setup.exe`

**Größe:** Der Installer hat rund 120 MB, weil Chromium mit drin ist.

## 4. Unsigniert: was Spieler sehen

Ohne Signatur zeigt Windows beim ersten Start einmal „Der Computer wurde durch
Windows geschützt“. Weiter geht es mit **„Weitere Informationen“ → „Trotzdem
ausführen“**. Das muss auf der Download-Seite stehen.

Ohne diesen Hinweis geht es über den **Microsoft Store**: Er signiert die App
selbst, und die Anmeldung als Einzelentwickler ist kostenlos. Dafür braucht es:
1. Konto im Partner Center (Robin), App-Namen „BroweGGames“ reservieren.
2. Aus „Produktidentität“ drei Werte übernehmen: `Package/Identity/Name`,
   `Publisher` (CN=…) und den Anzeigenamen des Herausgebers.
3. Die drei Werte in `apps/windows/package.json` unter `build.appx` eintragen
   (`identityName`, `publisher`, `publisherDisplayName`). Dann baut
   `npm run bauen:store` das `.appx` zum Hochladen.

Steam nicht für den ganzen Client: Steam verlangt für Käufe in der App die
eigene Kasse. Für einzelne Spiele (Kartrennen allein, Emils Spiel) ist Steam
gut.

## 5. Große Dateien später: Cloudflare R2

Heute kommen die Strecken vom Railway-Server, und mit dem Plattencache fragt
der Client je Datei nur noch „unverändert?“. Wächst die Datenmenge (mehr
Strecken, Emils Unreal-Spiel mit mehreren GB), gehören die Dateien in
**Cloudflare R2**. Dort sind 10 GB kostenlos, und vor allem kostet der Download
nichts, egal wie oft geladen wird. Bei Railway zahlt man jeden Download mit.

## 6. Querformat am PC

Robin hat am 09.12.2026 entschieden: **Alles quer, im Client und auf der Webseite am PC.** Das kehrt die Handyspalte vom Morgen desselben Tages um.

**Wann es gilt:**
- `index.html` setzt bei feinem Zeiger (Maus) `html.hub-breit`.
- Das Fenster muss quer und mindestens 1100 px breit sein.
- Zurück zur Handyspalte mit `?hubbreit=aus` (wird gemerkt), wieder an mit `?hubbreit=an`.
- Dieselbe Bedingung steht an drei Stellen und muss zusammen geändert werden: `src/pc-breit.ts` (`BREIT_ABFRAGE`), `screens/hub-breit.css` und `screens/pc-rahmen.css`.

**Was es zeigt** (`screens/pc-rahmen.css`, `HubRahmen.tsx`):
- **Leiste oben:** Start als goldener Knopf, dann die Reiter, rechts Geld und Spieler. Im Browser unter Windows steht dort auch der Knopf „Für Windows“ mit dem Download.
- **Freundesleiste rechts** (`PcFreundesleiste.tsx`): Freunde und Clan mit Status und „Einladen“, dazu der Clanchat. Sie fragt `/gruppe` nur alle 10 Sekunden ab; der Start fragt ohnehin alle 2.
- **Start:** Toms dreispaltige Lobby (`hub-breit.css`, 08.12.2026) läuft darin weiter. Seit dem 09.12.2026 steht sie in einem breiten Raum statt zwischen zwei weichgezeichneten Rändern: `start/gruppe/buehne-regal(-weihnacht)-quer.webp` (2676 × 1544) ist dieselbe Stube, nach links und rechts weitergemalt (Codex, Bildgenerator). In der Mitte steht das Hochformatbild pixelgleich, darum zeichnet die Bühne das breite Bild im selben Maßstab, und Pinguin, Plus und Kisten bleiben auf ihren Plätzen. Originale, Aufträge und das Montageskript liegen in `brauweg-art/start-quer/`. **Ändert sich `buehne-regal(-weihnacht).webp`, muss die Querfassung neu montiert werden**, sonst sitzt die Mitte nicht mehr pixelgleich und man sieht eine Naht.
- **Shop, Sammlung, Profil:** 76rem breit, in zwei Spalten. Im Querformat rollt dafür die ganze Seite statt der inneren Rolle.
- **Clan:** das Wappen steht links, der Inhalt rechts.
- **Spielmodus wählen:** breites Blatt mit sechs Spielen je Zeile.

**Zoom:**
- Entworfen ist das Querformat für 1600 × 900. Größere Fenster wachsen mit (`index.html`), verkleinert wird nie.
- Das gilt nur, solange der Hub offen ist: `HubRahmen` setzt `html.hub-offen` und sendet `brauweg:zoom`.
- **Spiele und Tische** sind noch als Handyspalte gebaut und behalten deren Zoom. Ohne das fehlte ihnen auf Full HD unten ein Stück.

**Noch offen:** die Spiele selbst ins Querformat bringen, eines nach dem anderen. Die Kartentische (`kartentisch.css`) und Schach sind schon breit, das Kartrennen läuft im Vollbild.
