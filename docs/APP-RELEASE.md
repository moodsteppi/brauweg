# App-Release: iOS und Android, zuerst ohne Käufe

Stand 23.09.2026. Robins Entscheidung: Die App geht **zuerst ohne Käufe** in
die Stores, Käufe kommen später mit der Firma. **iOS zuerst in den Store,
Android sofort in den geschlossenen Test** (neue private Play-Konten brauchen
12 Tester über 14 Tage, bevor sie veröffentlichen dürfen). Das Apple-Konto
(Individual) gehört **Tom**; gebaut wird iOS auf Toms MacBook.

Diese Datei ist die Schritt-für-Schritt-Anleitung. Wie die iOS-Hülle gebaut
ist und wie der erste Build auf dem Mac geht, steht in **Abschnitt 7**; die
Token-Anmeldung beschreibt `docs/APPSTORE.md`.

---

## 0. Release-Takt: `main` geht nur mit der App

Robin, 02.12.2026: **`main` und die App im Store bleiben gleich.** Die App
bündelt den Web-Client aus einem Commit; ein Release nach `main` zwischen zwei
App-Versionen ließe Webseite und App auseinanderlaufen. Kurzfassung in
`CLAUDE.md`, Regel 8. Je Release eine Datei `docs/release/<datum>-<name>.md`
nach diesem Muster:

| Wann | Was | Wer |
| --- | --- | --- |
| laufend | Web und App zusammen auf `staging` bauen | alle |
| Planung | Update-Tag festlegen (was muss bis wann da sein?), Stichtag 2–3 Tage davor, Umfang und nötige Railway-Variablen in die Release-Datei | Robin, Tom |
| Stichtag | Testvariablen auf staging zurücknehmen (z. B. `UMFANG_KALENDER_HEUTE`, `CUP_HEUTE`); fester Zweig `git push origin <sha>:refs/heads/release/<datum>`; PR `release/<datum>` → `main` anlegen, **nicht mergen**, CI muss grün werden | Claude |
| Stichtag | Build aus genau diesem Commit gegen die Produktion (`werkzeug/app/ios-testflight.sh`, `API_BASE` leer), kurz gegen den Prod-Server ansehen, einreichen mit **manueller Veröffentlichung** | Tom |
| Stichtag | Android: Der Push auf `release/<datum>` startet „Android-APK" von selbst; das AAB `brauweg-play-<Version>-<Lauf>-<Commit>` in Play hochladen (Test-Track bzw. Produktion mit **verwalteter Veröffentlichung**, 4.12) | Tom |
| Ablehnung | Korrektur auf den Release-Zweig, neuer Build, neu einreichen | Claude, Tom |
| Update-Tag | Railway-Variablen setzen → Release-PR mergen → Deploy abwarten → App veröffentlichen (iOS und Android) → Rückfluss-PR als Merge-Commit freigeben | Claude, Tom |

Zwischen zwei Update-Tagen geht kein Code nach `main`. Railway-Variablen
(etwa neue Türchen in `UMFANG_KALENDER`) dürfen sich ändern, sie gelten für
App und Webseite gleich — ein Spiel hinter einem neuen Türchen muss aber
schon im Build der App stecken.

---

## 1. Wie die Apps gebaut sind

| | iOS | Android |
| --- | --- | --- |
| Hülle | Swift, `apps/ios` in diesem Repo (seit 23.09.2026, Projekt per XcodeGen) | Kotlin, `apps/android` in diesem Repo (seit 23.09.2026) |
| Client | gebündelt unter `brauweg://app` | gebündelt unter `https://appassets.androidplatform.net` |
| Server | Debug: Staging, Release: Produktion (Build-Einstellung `BRAUWEG_API_BASE` überschreibt) | Debug: Staging, Release: Produktion (`-PapiBase=…` überschreibt) |
| Anmeldung | Token statt Cookie | dasselbe |
| Bundle-ID / Paket | `de.broweg.brauweg-spielen` (`de.brauweg.app` ließ sich bei Apple nicht registrieren, 24.09.2026) | `de.brauweg.app` (Debug: `de.brauweg.app.debug`) |

**Kein Capacitor.** Am 23.09.2026 kurz begonnen und verworfen: Es wäre eine
zweite, konkurrierende iOS-Hülle neben der beschlossenen Swift-Hülle gewesen.
Android folgt stattdessen deren Vorbild.

**Warum Android eine andere Herkunft hat:** Der Android-WebView kennt keine
eigenen Schemata als richtige Herkunft — unter `brauweg://…` gäbe es weder
`localStorage` noch eine Herkunft, die sich von einer beliebigen
Sandbox-Seite unterscheidet (`Origin: null`). Google sieht für gebündelte
Inhalte `WebViewAssetLoader` unter `appassets.androidplatform.net` vor; die
Adresse gehört Google und liefert nie eine Webseite aus. Der Server kennt
beide (`APP_ORIGINS` in `packages/server/src/http/app.ts`).

**Paketgröße: rund 54 MB** (gemessen am 23.09.2026 mit
`apps/android/werkzeug/web-uebernehmen.mjs`: Karten 25 MB, Hub 13 MB, 3D 9 MB,
Klang 6 MB). Die 9,4 MB aus `APPSTORE.md` stammen vom August.

---

## 2. Was in der App anders ist als auf der Webseite

Alles serverseitig oder an der Herkunft erkannt — **die Webseite verhält sich
unverändert**, und nichts davon braucht einen neuen App-Build.

### Welche Spiele — EINE Liste

`FREIGABE` in `packages/server/src/games/registry.ts`, je Spiel `web` und
`app`:

- `spielbar` — wie heute.
- `bald` — steht mit „Bald"-Marke da, lässt sich nicht starten. Abstimmen kann
  man darüber wie über ein Vorschau-Spiel (`spieleFuer`: jedes sichtbare
  Bald-Spiel ist abstimmbar), sofern `UMFANG` die Funktion `abstimmung` hat.
- `aus` — gar nicht zu sehen (nur App).

**Stand 27.12.2026 — maßgeblich ist immer `FREIGABE` selbst**, diese Liste
ist nur ihre Abschrift. In der App nicht spielbar sind:

- auf „Bald": Mememory, Eiland, Feldherr, BroCooked, Kartrennen und
  BroLegends;
- `aus`: Poker (Tom, 27.12.2026, siehe „App jugendfrei, Webseite ab 18") und
  Werwolf.

Alle anderen Module sind in der App spielbar. Filler heißt dort „Farbduell"
(`APP_NAMEN` in `packages/client/src/i18n/index.ts`). Der Dezember-Kalender
(`UMFANG_KALENDER`, `packages/server/src/kalender.ts`) zeigt Spiele in der App
erst hinter ihrem offenen Türchen; für alles ohne offenes Türchen bleibt
`UMFANG` in der Produktion die Obergrenze (beides weiter unten). **Ein Spiel
wechselt mit einer Zeile und einem Deploy in die App** — die installierten
Apps richten sich beim nächsten Öffnen danach.

Die Sperre greift an jedem Einstieg: Tisch anlegen, Tischliste,
Mitspielersuche, Beitritt per Kennung und per Code, Code-Vorschau. Wer schon
an einem Tisch sitzt, kommt immer an seinen Platz zurück.

### Keine Käufe

Der Shop-Reiter und die Plus-Knöpfe an Münzen und Edelsteinen fehlen in der
App (`zeigeKaufbares` in `GameSelect.tsx`, seit August). Kein Link zu einem
Kauf auf der Webseite (Apple 3.1.1).

### In der App: Mit Apple anmelden (nativ) und Google (Systemfenster)

Seit Oktober 2026 bietet die iOS-App „Mit Apple anmelden" über den
Systemdialog an (`apps/ios/Brauweg/AppleAnmeldung.swift`, Client
`anmeldung/apple-nativ.ts`). Das Web-Popup taugt im WKWebView nicht, deshalb
öffnet die Hülle den Dialog und reicht nur das ID-Token an den Client; der
schickt es wie im Web an `/api/auth/apple`. Der Server nimmt dafür neben der
Services ID (`APPLE_CLIENT_ID`, Web) die Bundle-ID als `aud` an
(`APPLE_APP_ID`, vorbelegt mit `de.broweg.brauweg-spielen`).

Voraussetzungen: die Berechtigung `com.apple.developer.applesignin` (steht in
beiden `Push-*.entitlements`; die automatische Signierung legt die Fähigkeit
an der App-ID an). Ältere App-Builds ohne den Dialog melden ihn nicht
(`BRAUWEG_APP.apple`) und zeigen den Knopf deshalb auch nicht.

**Google** ist seit dem 21.12.2026 in der iOS-Hülle eingebaut
(`apps/ios/Brauweg/GoogleAnmeldung.swift`, Client `anmeldung/google-nativ.ts`).
Google lehnt eingebettete WebViews ab, deshalb öffnet die Hülle ein
Systemfenster (`ASWebAuthenticationSession`, OAuth mit PKCE, ohne Googles
SDK) und reicht das ID-Token an den Client; der schickt es wie im Web an
`/api/auth/google`. Der Knopf erscheint in der App nur, wenn **beides**
stimmt:

- Der Build meldet die Fähigkeit (`BRAUWEG_APP.google`). Ältere Builds tun
  das nicht und zeigen weiter nur Apple — hierfür braucht es also einen
  neuen App-Build.
- Auf dem Server, mit dem die App spricht, ist die Railway-Variable
  `GOOGLE_IOS_CLIENT_ID` gesetzt: die Client-ID vom Typ **iOS**, nicht die
  Web-ID aus `GOOGLE_CLIENT_ID`. Der Server nennt sie der App unter
  `/api/auth/google/config` (`iosClientId`). Fehlt sie, bleibt der Knopf weg;
  sie nachzutragen braucht keinen neuen Build. Anlegen:
  `docs/ANMELDUNG-ANBIETER.md`, Abschnitte 1c und 3.

Anmeldung in der iOS-App also: Apple, Google (unter diesen Bedingungen),
E-Mail + Passwort oder als Gast. Die Android-App hat weder den Apple- noch
den Google-Knopf.

### App jugendfrei, Webseite ab 18

Entschieden von Tom am 27.12.2026: Die App soll bei Apple in der Stufe 13+
bleiben (die frühere 12+ gibt es nicht mehr), die Webseite ist ab 18. Häufiges
simuliertes Glücksspiel und häufige Alkoholbezüge heben eine App auf 18+,
deshalb gibt es beides nur auf der Webseite
(`docs/store/ALTERSFREIGABE.md`).

| | App (iOS, Android) | Webseite (auch PC-Client) |
| --- | --- | --- |
| Poker | `aus`, auch hinter Türchen 9 | spielbar |
| Partykiste | ohne Trinkmodus, nur harmlose Texte | mit Trinkmodus, alle Stufen |
| Altersabfrage | keine | „Bist du 18 oder älter?" beim ersten Besuch (`alter.ts`, `Altersabfrage.tsx`) |

- **Die Grenze steht im Code** (`APP_JUGENDFREI` in `games/registry.ts`). Die
  Railway-Variablen `APP_PARTYKISTE_TRINKMODUS` und `APP_PARTYKISTE_HAERTE_MAX`
  gibt es nicht mehr. Ein Schalter, der die App ohne neue Altersfreigabe
  lockern kann, wäre eine Falle.
- **Der Server erzwingt sie an jedem Einstieg:** Tisch anlegen, beitreten
  (`tischNichtInDerApp`), Suche, Quick-Play und Gruppe. Sitzt ein Gruppenmitglied
  in der App, spielen alle die jugendfreie Fassung. An einen Trinktisch der
  Webseite kommt aus der App niemand.
- **Robins Entscheidung vom 23.09.2026** (Partykiste in der App mit Trinkmodus)
  ist damit abgelöst.
- **Reihenfolge in der Produktion:** Die Partykiste hat dort heute kein
  Türchen. `partykiste` erst als Türchen 24 in `UMFANG_KALENDER` eintragen,
  **wenn App 1.4 freigegeben und der zugehörige Server in der Produktion ist**.
  Version 1.3 auf den Geräten hat noch Poker und die Trinkmodus-Schalter.

### Umfang der Ausgabe: `UMFANG`

Welche Spiele und Funktionen eine Ausgabe überhaupt anbietet — für Webseite
und App aus **einer** Liste (`packages/server/src/umfang.ts`). Kommagetrennt:
Spielkennungen der Registry (auch die Vorschau-Spiele ohne Modul wie
`schafkopf`), `mehrkampf` (der BroweG-Bock), der angekündigte Modus
`prosubway` und diese Funktionen (`FUNKTIONEN`): `kartenmanufaktur`, `browort`,
`clanwort`, `lernpfad`, `prosubway`, `flyingbro`, `brosiedler`, `clankrieg`,
`clanchat`, `shop`, `abstimmung`, `profilbild`, `figur`, `geburtstag`,
`startseite-gruppe`, `kisten`. Dazu das Echtzeitspiel `schuhkarton`
(`ECHTZEITSPIELE`).

**Zeile für die Produktion (Board-Karte b75320d0, 27.10.2026): die Webseite
zeigt genau den Umfang der App, samt Spielabstimmung.**

```
UMFANG=doppelkopf,skat,filler,brochess,kartenmanufaktur,browort,clanwort,lernpfad,abstimmung,mehrkampf,schafkopf,romme,maumau,schwimmen,backgammon,bauernskat,phase10,dreckbro
```

Damit **an**:

- acht Spiele, auf Webseite und App `spielbar` — Doppelkopf, Skat, Filler,
  BroChess, DreckBro, Bauernskat, Mau-Mau und Schwimmen (`FREIGABE` in
  `registry.ts`; DreckBro
  seit dem 04.11.2026, es löst die Vorschau „Drecksau" ab — wer noch eine
  alte Zeile mit `drecksau` gesetzt hat, sieht das Spiel nicht; Bauernskat
  seit dem 04.12.2026 für Türchen 23, Mau-Mau und Schwimmen seit dem
  05.12.2026 — ihre Kennungen standen schon als Vorschau in der Zeile,
  deshalb ändert sich an ihr nichts);
- der **BroweG-Bock** (`mehrkampf`): seit dem 28.11.2026 spielbar und keine
  Abstimmung mehr. Er hat kein eigenes Modul und steht nicht in der
  Spielliste; seine Kennung schaltet ihn weiter frei;
- die Solo-Funktionen der App: Kartenmanufaktur, Browort, Clanwort,
  Lernpfad samt Übungsrunde (hängt an `doppelkopf`);
- die **Spielabstimmung** (`abstimmung`) unter „Kommt bald" mit vier
  Titeln, den Vorschau-Spielen Schafkopf, Rommé, Backgammon und Phase 10
  (`docs/APP-ABSTIMMUNG-NAVIGATION.md`). Jeder Titel braucht dafür seine
  eigene Kennung UND `abstimmung`: Ohne seine Kennung fehlt er ganz, ohne
  `abstimmung` steht er ohne Stimme da. Gesperrt
  wird ohne `abstimmung` die Route `POST /api/games/:gameId/vote`, im Client
  verschwinden Stimmenzahl und „Dafür" (`SpieleNeu.tsx`).

Damit **weg**, auf beiden Plattformen: alle übrigen Spiele — auch als
„Kommt bald" (Partykiste, Zauberer, Cambio, Poker, Mememory, Eiland,
Feldherr, Tafelrunde, Golf, BroCooked, BroBluff, Würfelglanz, Pinguin-Kegeln,
Kartrennen, BroLegends) und die Vorschau Werwolf —, dazu Pro-Subway (Runner
und seine Ankündigung), Flying Bro, Brosiedler, Schuhkarton, Clankrieg und
Clan-Chat, die Gruppen-Startseite und das Kisten-Rework. Zwei Einschränkungen:
Ein offenes Türchen im Dezember-Kalender (nächster Abschnitt) hebt das für
sein Spiel auf, und das Update vom 07.12.2026 sah vor, `shop`, `kegeln` und
`brosiedler` anzuhängen (`docs/release/2026-12-07-update.md`). Bro Ice Clash,
BroTanks und BroRemote hängen gar nicht am `UMFANG`, nur am Kalender. Ebenfalls
weg ist, was es in der App nicht gibt:

| Funktion | gesperrte Route(n) | Einstieg im Client |
| --- | --- | --- |
| `shop` | `/api/shop/pakete…`, `/api/shop/truhen…`, `POST /api/shop/:itemId/buy` mit Edelsteinen | Shop-Reiter und Plus-Knöpfe (`GameSelect.tsx`), Edelsteinpreise (`mitEdelsteinen` in `laufzeit.ts`), Shop-Verweis an gesperrten Paketen (`inhaltspakete.ts`), Kaufwappen (`Clan.tsx`) |
| `profilbild` | `PATCH /api/me` | Hochladen am Profilbild (`GameSelect.tsx`, `ProfilBild`) |
| `figur` | `/api/me/figur` | 3D-Figur und Werkstatt im Profil (`GameSelect.tsx`), Pinguin-Karte (`SammlungNeu.tsx`) |
| `geburtstag` | `POST /api/me/birthday-reward` | Geburtstagsabschnitte im Profil (`GameSelect.tsx`); `/api/me` meldet `birthdayRewardClaimable: false` |

Der Kauf mit **Münzen** bleibt ohne `shop` möglich — Kleiderschrank, Sammlung
und Blattwahl hängen daran, und `GET /api/shop` liefert weiter das Regal.
Die Pinguin-Karte führt nur in die Werkstatt und hängt deshalb an `figur`.
**Die Anmeldung mit Apple und Google ist bewusst KEIN Teil des Umfangs** —
sie bleibt auf der Webseite an.

- **Nicht gesetzt (oder leer) = alles an.** So läuft `staging`.
- Was fehlt, ist auf **beiden** Plattformen weg: nicht in der Auswahl, nicht
  unter „Kommt bald", und der Server weist jeden direkten Aufruf ab (Tisch
  anlegen, Beitritt per Code oder Link, Suche, Abstimmung:
  `gameNotPlayable`; Routen der Funktionen: `nichtImUmfang`). Wer schon an
  einem Tisch sitzt, kommt weiter zurück.
- Auch die **Nebenrouten** eines Spiels sind zu, sobald es fehlt: alles mit
  `:gameId` in der Route (Ranglisten je Spiel, Bestleistungen, Vorgaben,
  Tischthemen), dazu `SPIEL_ZU_ROUTE` in `app.ts` — die Mememory-Motive
  und die Übungsrunde im Lernpfad (`/api/lernpfad/uebung`, hängt an
  `doppelkopf`). Die Spielwerte im Profil (`/api/me`, `/api/players/:id`)
  zeigen nur Spiele im Umfang; Trophäensumme und Gesamtrangliste zählen
  weiter alles, was jemand je gespielt hat.
- **BroCooked** sperrt nur der Client: Allein und zu zweit läuft es ohne
  Tisch, also ohne Route, die der Server sperren könnte.
- Der Umfang ist eine **Obergrenze**: Er nimmt nur weg. Was drinsteht, ist so
  frei, wie `FREIGABE` und die `inApp`-Weichen es heute sagen.
- Der Client bekommt die Liste mit `/api/me` (`umfang`, `null` = alles); ein
  Deploy genügt, installierte Apps folgen beim nächsten Öffnen.
- Beim Start schreibt der Server eine Zeile in die Railway-Logs: `Umfang
  (18): abstimmung, backgammon, …` mit der Zahl der Einträge, ohne Variable
  `Umfang: alles an (UMFANG nicht gesetzt, wie staging)` — steht das auf der
  Produktion, greift die Variable nicht. Vertippte Namen kommen als Warnung
  `UMFANG unbekannt: …` dazu.
- Bewusst kein Schalter in der Oberfläche und keine Einstellung je Konto.

### Dezember-Kalender: `UMFANG_KALENDER`

Jeden Tag im Dezember ein neues Spiel **in der App** (Tom, 30.11.2026;
`packages/server/src/kalender.ts`, Oberfläche
`packages/client/src/startseite/Adventskalender.tsx`). Gehört zum Umfang:
`UMFANG` bleibt die Obergrenze für alles ohne Türchen, der Kalender regelt
die Spiele, die ein Türchen haben.

```
UMFANG_KALENDER=doppelkopf,browort,skat,brochess,kartenmanufaktur,cambio,dreckbro
```

(Tom, 30.11.2026: die ersten fünf Türchen für das Update zum 1.12.; am
01.12. kamen Cambio und DreckBro als Türchen 6 und 7 dazu, Emile: fertig
für iOS. Die weiteren kommen mit dem nächsten Update.)

- **Reihenfolge = Tag.** Der erste Eintrag öffnet am 1.12., der zweite am
  2.12. … um 0 Uhr Berliner Zeit. `5:kegeln` setzt einen Tag ausdrücklich,
  Einträge danach zählen von dort weiter. Umstellen = Variable ändern, kein
  Deploy des Codes.
- **Streng (Tom, 01.12.2026):** In der App gibt es **nur**, was hinter
  einem offenen Türchen steht. Alles andere ist ausgeblendet und gesperrt,
  als Überraschung: Spiele der Registry, die Solo-Spiele (Browort,
  Kartenmanufaktur, Flying Bro, Brosiedler, Bock …), Arenen und BroRemote,
  „Kommt bald“ samt Abstimmung, die Tagesmarkt-Angebote und Inhaltspakete
  eines Spiels. Shop, Clan, Profil und Lernpfad bleiben.
- **Offenes Türchen:** Das Spiel ist in der App `spielbar`, auch wenn
  `UMFANG` es nicht nennt und `FREIGABE` es dort auf „Bald“ stellt. `aus`
  in `FREIGABE` (Poker, Werwolf) und `nurIos` bleiben: Türchen 9 öffnet Poker
  deshalb nur auf der Webseite.
- Gesperrt wird im **Server** (`freigabeAuf`, preHandler der Routen,
  Gruppenstart, `/api/tagesmarkt`, `/api/shop`). Der Client blendet nach
  `kalenderFrei` aus `/api/me` aus (`imKalender` in `client/src/umfang.ts`).
- **Beim ersten App-Start des Tages** erscheint, solange das heutige Türchen
  zu ist, die Tür allein auf dem Schirm („Jetzt spielen“ / „Weiter zum
  Hauptmenü“). Bilder und Film hat Robin geliefert:
  `docs/ASSETS-ADVENTSKALENDER.md`.
- **Webseite:** Ohne weitere Variable gilt der Kalender nur für Anfragen aus
  der App (iOS und Android), und `/api/kalender` meldet ihn nur dort als
  `aktiv`. **Mit `UMFANG_KALENDER_WEB=an` gilt er auch auf der Webseite**,
  genauso streng (Robin, 02.12.2026: „Main soll so sein wie die App“). Das
  heißt Kalender oben, die Tür am ersten Besuch des Tages und nur die Spiele
  hinter offenen Türchen. **Auf der Produktion gesetzt, auf staging
  nicht**, dort laufen für die Entwicklung weiter alle Spiele. Die
  Startzeile sagt dann `Kalender (… Tuerchen, App und Web, heute Tag …)`.
- **Unbekannte Kennungen** bleiben drin: Ein Spiel, das im Dezember erst
  ausgeliefert wird, kann schon ein Türchen haben; bis dahin zeigt der
  Kalender eine Überraschung.
- **Nach dem 31.12.2026** sind alle Türchen offen, auch wenn die Variable
  stehen bleibt (`KALENDER_JAHR` in `kalender.ts`).
- **Ausprobieren:** `UMFANG_KALENDER_HEUTE=2026-12-05` stellt den Tag fest —
  nur lokal bzw. für Bildschirmfotos, nie auf einer echten Ausgabe.
- Die Startzeile im Log sagt, was gilt:
  `Kalender (10 Tuerchen, nur App, heute Tag 3): 1:golf, 2:cambio, …`.

### BroweGGames-Cup: `CUP_HEUTE`

Neujahrscup vom 1. bis 7.1.2027 (Tom, 27.12.2026; `packages/server/src/cup.ts`,
Reiter `packages/client/src/screens/Cup.tsx`). Geplant war er als Weihnachtsturnier
vom 24. bis 31.12.2026; verschoben, weil der Cup zum 24.12. nicht in der Produktion
war. Damit er zum 1.1. zählt, müssen **App-Version und Prod-Deploy vorher draußen
sein**. Der Reiter steht bis zum 11.01.2027
in App und Webseite auf dem Platz von BroRemote (Tom, 20.12.2026: „Cup ersetzt
BroRemote, nur 5 Tabs“); danach kommt BroRemote zurück. Gewertet wird nach Berliner Datum.

**Wertung** (Tom, 27.12.2026): Je Konto, Cup-Tag und Spiel zählen die drei
besten Runden, ohne Grenze bei der Zahl der Spiele; der Stand ist die Summe
über alle Tage. Pokale je Runde: `(2 + 8 · Platzanteil) · Gegnerfaktor ·
Länge · Boost · (½ ohne menschlichen Gegner)`, gerundet, mindestens 1. Jede
Runde wird gebucht (`cup_pokal`), ausgewählt wird beim Lesen
(`cup-dienst.ts`); bei gleich hohen Runden zählt die früher gebuchte, gleiche
Stände teilen sich den Platz. Die Regeltexte stecken im Client — eine
App-Version ohne diesen Stand zeigt noch die alten.

`GET /api/cup` liefert unter `cupSpiele` jedes Spiel, das die anfragende
Plattform starten darf (in der App ohne Poker), mit dem eigenen Tagesstand;
`GET /api/cup/verlauf` die eigenen Runden, neueste zuerst, geblättert über
`vor`. Gezählt wird jede abgeschlossene Tischrunde, egal wo gestartet.

- **`CUP_HEUTE=2027-01-01`** stellt den Cup-Tag fest — nach dem Muster von
  `UMFANG_KALENDER_HEUTE`. **Nur auf staging gesetzt** (seit 20.12.2026), damit
  man dort schon vor dem 1.1. Pokale sammeln und Boosts ausprobieren kann.
- **Vor jedem Prod-Release muss sie weg — und auf der Produktion darf sie nie
  stehen:** Dort verschöbe sie das ganze Turnier. Entfernen in Railway →
  Projekt „Brauweg-spielen.de" → Umgebung `staging` → Dienst `@brauweg/server`
  → Variables → `CUP_HEUTE` löschen (danach Deploy). Ohne Variable gilt der
  echte Tag.
- Pokale, die auf staging mit dem Testschalter gebucht wurden, tragen den
  festgestellten Tag und bleiben in der Staging-Datenbank stehen. Die
  Produktion sieht davon nichts. Pokale mit Dezember-Tagen (aus der Probe vor dem
  Verschieben) zählen in der Rangliste nicht mehr mit.
- Der Boost-Plan steht fest in `BOOST_PLAN` (`cup.ts`); `cup.test.ts` prüft,
  dass jedes geboostete Spiel in App und Web hinter einem offenen Türchen steht.

### Moderation

- **Melden und Blockieren** gibt es jetzt (Apple 1.2): im fremden Profil (am
  Tisch führt der Tipp auf einen Namen dorthin) und im Wartesaal der
  Partykiste. Meldungen gehen per Mail an alle Testkonten und stehen unter
  `/api/aufsicht/meldungen`.
- **Clan-Chat und Profilbild-Hochladen sollen in der App aus sein**, bis jemand
  die Meldungen abarbeitet und es einen Filter gibt. Beim Profilbild sperrt der
  Client das (`inApp` in `GameSelect.tsx`). **Beim Clan-Chat hängt es seit dem
  05.12.2026 nur noch am `UMFANG`** (`mitChat` in `Clan.tsx`): Mit `clanchat` in
  der Zeile gäbe es ihn auch in der App.

### Konto löschen (Apple 5.1.1(v))

Profil-Tab ganz unten. Mit Passwort wie bisher; **neu** für Konten ohne
Passwort: nur-Google/Apple-Konten bekommen einen Code per Mail, Gäste tippen
LÖSCHEN (in der englischen Oberfläche DELETE; `auth/loeschen.ts`).

---

## 3. iOS — was Tom auf dem Mac tut

### 3.1 Einmalig

1. **Xcode** (aktuelle Version aus dem App Store) installieren, einmal starten.
2. **Werkzeuge:** `brew install xcodegen node@22` (Homebrew). Nur `brauweg`
   klonen — die Hülle liegt darin (`apps/ios`); ein zweites Repo gibt es nicht.
3. **Team-ID** einmal in `apps/ios/Konfiguration/Lokal.xcconfig` eintragen
   (Vorlage `Lokal.xcconfig.beispiel`, nie einchecken). Nicht in Xcode unter
   *Signing & Capabilities*: Das Projekt entsteht bei jedem
   `xcodegen generate` neu, und dort Eingestelltes wäre danach weg.
4. **Erster Build und Start im Simulator und auf dem iPhone:** Schritt für
   Schritt in **7.4**.
5. **App-Eintrag** in App Store Connect anlegen: *Apps → + → Neue App*,
   Plattform iOS, Name „Brauweg", Sprache Deutsch, Bundle-ID `de.broweg.brauweg-spielen`,
   SKU frei (`brauweg-ios`).
6. **API-Schlüssel für den Bau ohne Kabel:** App Store Connect → *Users and
   Access → Integrations → App Store Connect API → Team Keys* → Schlüssel mit
   Rolle **Admin** anlegen (App Manager nur mit Zugriff auf *Certificates,
   Identifiers & Profiles* und die Cloud-Signierung — sonst scheitert
   `-exportArchive`), `.p8` **einmalig** herunterladen nach
   `~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8` (Rechte `chmod 600`).
   Key-ID und Issuer-ID in `werkzeug/app/ios-lokal.env` (Vorlage
   `ios-lokal.env.beispiel`, **nie einchecken**), dazu die **Team-ID**
   (developer.apple.com → Membership).
7. **Server:** In Railway (Produktion und Staging) `APPLE_TEAM_ID=<Team-ID>`
   setzen. Dann liefert der Server
   `/.well-known/apple-app-site-association` aus; vorher gibt es sie
   absichtlich nicht.

### 3.2 Bauen und hochladen — der Weg ohne Kabel

```bash
cd ~/Broweg/brauweg
werkzeug/app/ios-testflight.sh --trocken   # bauen + exportieren, kein Upload
werkzeug/app/ios-testflight.sh             # dasselbe mit Upload
```

Das Skript macht `npm ci`, baut den Client, erzeugt das Xcode-Projekt aus
`apps/ios/project.yml` (`xcodegen generate` — fehlt XcodeGen, sagt es
`brew install xcodegen`), dann `xcodebuild archive` (die Build-Phase „Client
ins Paket" legt den eben gebauten Client nach `web/`) und `-exportArchive` (Methode
`app-store-connect`, Ziel `upload`, automatische Signierung) mit dem
API-Schlüssel. Alles Gebaute bleibt unter `werkzeug/app/ios-bau/`. Die
Buildnummer ist Commit-Zahl plus Zeitstempel. So kann die Aufsicht den Bau
als Worker-Aufgabe auf Toms MacBook auslösen, ohne dass jemand davorsitzt.

Von Hand geht es wie in `APPSTORE.md` (Product → Archive → Distribute).
Anderer Server oder Push an: `API_BASE=…` bzw. `PUSH=YES` in `ios-lokal.env`.

### 3.3 TestFlight — intern

1. **Tom testet zuerst selbst:** TestFlight-App aus dem App Store, der Build
   erscheint 10–30 Minuten nach dem Upload.
2. **Interne Tester (bis 100):** Tom lädt Robin und die anderen unter
   *Users and Access* mit ihrer **Apple-ID-Mail** ein (Rolle z. B.
   „Developer" oder „Marketing"), dann in *TestFlight → Interne Tests* der
   Gruppe zuordnen. **Keine Apple-Prüfung, keine Rechtstexte nötig.**
3. In „What to Test": Bots füllen freie Plätze; Gast-Anmeldung geht ohne Mail.
4. Builds verfallen nach 90 Tagen.
5. **Was auf `staging` liegt, sieht ein TestFlight-Build nur, wenn er dafür
   gebaut ist.** Die App bringt den Client im Paket mit (Stand des Commits,
   auf dem gebaut wurde), und ein Release-Build spricht mit der Produktion
   (`apps/ios/project.yml`), nicht mit `staging`. Wer eine Änderung von
   `staging` in TestFlight prüfen will, baut von diesem Stand und setzt
   `API_BASE=https://staging.brauweg-spielen.de` in `ios-lokal.env`. Sonst
   fehlt sie dort, obwohl sie auf `staging` im Browser zu sehen ist — so
   gesucht am 13.11.2026 bei Secret Dame (Projekt „BroChess Spezial-Modi").

### 3.4 Einreichung im Store

**Prüfhinweise (App Review Information):**

- Demo-Konto: eine eigene Adresse, bestätigt, Passwort. Dazu: „Oder ‚Als Gast
  spielen' auf dem Anmeldeschirm."
- „Die App braucht eine Internetverbindung. Freie Plätze am Tisch lassen sich
  mit Bots füllen — Doppelkopf: Tisch anlegen, ‚Mit Bots auffüllen'."
  (Zur Partykiste gehört ab 1.4 ein eigener Absatz hinein, dass es in der App
  keinen Trinkmodus gibt: `docs/store/PRUEFHINWEISE.md`.)
- „Es gibt keine Käufe. Münzen und Edelsteine sind Spielwährung ohne
  Echtgeld-Wert." (Kein Wort zu Poker: Das gibt es in der App seit dem
  27.12.2026 nicht mehr.)
- „Konto löschen: Profil-Tab ganz unten. Melden/Blockieren: Tipp auf einen
  Spielernamen am Tisch → Profil."

**Altersfreigabe:** Die Antworten für Apples Fragebogen samt Begründung und
erwarteter Stufe stehen in `docs/store/ALTERSFREIGABE.md`, nur dort. Dort
steht auch, wann sie neu gegeben werden müssen, etwa wenn ein weiteres Spiel
in der App spielbar wird.

**App-Datenschutz („Nutrition Labels"):** Was die App erhebt und was in App
Store Connect anzukreuzen ist, steht in `docs/store/DATENSCHUTZ-ANGABEN.md`,
nur dort.

Kein Werbe-SDK, keine Analyse von Dritten, **kein Tracking**. Die
Datenschutz-Adresse `https://www.brauweg-spielen.de/rechtliches/datenschutz.html`
muss vor der Einreichung ausgefüllt sein (rote Lücken, siehe `APPSTORE.md`).

---

## 4. Android — Schritt für Schritt

### 4.1 Eine Test-APK zum Herunterladen (sofort, ohne Play)

GitHub → Actions → **„Android-APK" → Run workflow**. Nach ~10 Minuten liegt
unter dem Lauf das Artefakt `brauweg-test-<N>` mit `app-debug.apk`. Die APK
heißt „BroweGGames Test", spricht mit **Staging** und lässt sich neben der
Store-Fassung installieren (am Handy „Installation aus unbekannten Quellen"
erlauben). Von Hand — und seit dem 05.12.2026 zusätzlich von selbst bei
jedem Push auf `release/**` (Release-Takt, Abschnitt 0); auf `staging` nicht,
wegen des Actions-Kontingents. Die Artefakte heißen
`brauweg-test-<Version>-<Lauf>-<Commit>` bzw. `brauweg-play-…`.

Lokal geht es ebenso, sobald ein JDK 21 und das Android-SDK da sind:

```bash
node apps/android/werkzeug/web-uebernehmen.mjs
cd apps/android && ./gradlew assembleDebug        # app/build/outputs/apk/debug/
```

Auf den Windows-Rechnern der Werkstatt gibt es beides nicht (23.09.2026); dort
wurde **nichts** installiert.

Derselbe Lauf baut seit dem 23.09.2026 auch das **App-Bundle für Play**
(signiert, sobald der Upload-Schlüssel als Secret hinterlegt ist — 4.6).
Ohne die Secrets steht oben im Lauf die Warnung **„Release-Signatur fehlt"**;
das ist dann kein Fehler, sondern der Hinweis, dass nur die Test-APK
brauchbar ist.

### 4.2 Play Console

1. **Konto:** play.google.com/console, privates Konto, **25 $ einmalig**,
   Identitätsprüfung mit Ausweis (dauert Tage). Wer das Konto hält,
   entscheiden Robin/Tom.
2. **App anlegen:** Name „BroweGGames" (so heißt die App im Bau, `app_name`
   in `app/build.gradle.kts`, und im App Store — bis zum 07.12.2026 stand hier
   noch „Brauweg"), Standardsprache Deutsch, **Spiel**,
   kostenlos. Erklärungen: keine Werbung, Zielgruppe **18+** (dann greifen die
   Familien-Regeln nicht).
3. **Signierschlüssel (Upload-Schlüssel) erzeugen — einmal, sicher aufbewahren:**
   ```bash
   keytool -genkeypair -v -keystore brauweg-upload.jks -alias brauweg \
     -keyalg RSA -keysize 4096 -validity 10000
   ```
   Datei und Passwörter **nie ins Repo** (`*.jks` steht in `.gitignore`),
   sondern in den Passwortmanager und eine zweite Kopie offline. Play App
   Signing verwaltet den eigentlichen App-Schlüssel; geht der
   Upload-Schlüssel verloren, lässt er sich über den Support zurücksetzen —
   der App-Schlüssel nicht.
   Genaueres (woher `keytool`, welches Passwort wohin, zwei Kopien, ab in
   die Secrets) steht in **4.6** — das ist der übliche Weg. Die Punkte 4 und
   5 hier sind nur für einen Rechner mit JDK und SDK.
4. `apps/android/keystore.properties` (lokal, ignoriert):
   ```properties
   storeFile=/pfad/zu/brauweg-upload.jks
   storePassword=…
   keyAlias=brauweg
   keyPassword=…
   ```
5. **AAB bauen** (auf dem Rechner mit dem Schlüssel):
   ```bash
   node apps/android/werkzeug/web-uebernehmen.mjs
   cd apps/android && ./gradlew bundleRelease -PversionCode=<höher als zuletzt>
   # → app/build/outputs/bundle/release/app-release.aab
   ```
   Achtung: Die CI zählt `versionCode` mit ihrer Laufnummer (4.8). Wer
   lokal baut und hochlädt, springt ihr voraus — dann lehnt Play den
   nächsten CI-Upload ab, bis die Laufnummer aufgeholt hat. Hochgeladen wird
   darum **nur aus der CI**.
6. **Fingerabdruck für App Links:** Play Console → *Test und Release →
   App-Integrität → App-Signatur* → SHA-256 des **App-Signaturschlüssels**
   kopieren und in Railway `ANDROID_SHA256=<Wert>` setzen (mehrere mit Komma,
   z. B. zusätzlich der Upload-Schlüssel). Dann liefert der Server
   `/.well-known/assetlinks.json` aus. **Nicht** der Fingerabdruck, den der
   CI-Lauf in seiner Zusammenfassung zeigt — das ist der Upload-Schlüssel,
   und die App auf den Handys der Tester trägt Googles Signatur (4.7).

### 4.3 Geschlossener Test: 12 Tester, 14 Tage

1. *Test → Geschlossene Tests → Track anlegen*, AAB hochladen.
2. Tester per **Google-Group** oder Mail-Liste hinzufügen — **mindestens 12**,
   die sich **über den Opt-in-Link anmelden** und die App **14 Tage am Stück**
   installiert lassen. Erst danach darf ein neues privates Konto die
   Produktion beantragen.
3. Parallel geht der **interne Test** (bis 100, ohne Prüfung) — der schnellste
   Weg für uns selbst.

**Der ganze Weg in der Reihenfolge, in der er gegangen wird** (Stand der
Play-Regeln: September 2026 — vor dem Anlegen in der Console gegenlesen,
Google ändert die Zahlen):

1. **Konto** (4.2 Punkt 1). Zur Identitätsprüfung gehört bei neuen privaten
   Konten auch der Nachweis eines echten Android-Geräts über die
   Play-Console-App und eine bestätigte Telefonnummer. Die Prüfung dauert
   Tage — deshalb zuerst.
2. **App anlegen** (4.2 Punkt 2). Play App Signing ist für neue Apps
   eingeschaltet und bleibt es (4.7).
3. **Upload-Schlüssel erzeugen und als Secrets hinterlegen** (4.6).
4. **Erstes AAB bauen:** GitHub → Actions → „Android-APK" → *Run workflow*
   auf dem Zweig, der in den Store soll (in der Regel `main`). Unter dem
   Lauf liegt dann `brauweg-play-<Version>-<Lauf>` mit `app-release.aab`.
5. **Pflichtangaben der Console** (*Dashboard → App einrichten*):
   Datenschutzerklärung, App-Zugriff (Demo-Konto wie bei Apple, 3.4),
   Anzeigen („nein"), Inhaltsbewertung (IARC), Zielgruppe (18+),
   Data Safety, Store-Eintrag. Die Texte und Antworten stehen in
   **`docs/store/`** (eigener Auftrag „Store-Unterlagen"); die Kurzfassung
   hier in 4.4 und 4.5. Ohne diese Punkte lässt sich kein geschlossener Test
   an die Tester ausrollen.
6. **Geschlossenen Test anlegen:** *Testen und veröffentlichen → Testen →
   Geschlossener Test → Track erstellen* (oder den vorhandenen „Alpha"),
   Länder wählen (mindestens Deutschland), **Tester**: am einfachsten eine
   **Google-Gruppe** (`groups.google.com`, z. B. `brauweg-tester@googlegroups.com`
   — neue Tester kommen dann ohne Console dazu) oder eine Mail-Liste mit
   den Google-Konto-Adressen. Release anlegen, das AAB aus Schritt 4
   hochladen, Versionshinweis schreiben, zur Prüfung senden. Die erste
   Prüfung dauert Stunden bis einige Tage.
7. **12 Tester einladen:** den **Opt-in-Link** des Tracks
   (*Tester → Link kopieren*) an alle schicken. Jeder muss mit seinem
   Google-Konto auf „Tester werden" tippen und die App **aus Play**
   installieren (die Debug-APK aus 4.1 zählt nicht). Lieber 15 als 12: Wer
   in den 14 Tagen austritt, fällt aus der Zählung.
8. **14 Tage** am Stück mindestens 12 angemeldete Tester. Updates in der
   Zeit sind erwünscht (Google fragt danach, ob getestet und nachgebessert
   wurde) — jeder neue CI-Lauf ist ein höherer `versionCode`.
9. **Produktionszugang beantragen:** *Dashboard → Zugriff auf die Produktion
   beantragen*. Google fragt nach dem Test (wie Tester gefunden wurden,
   welches Feedback, was geändert wurde) — ehrliche Stichpunkte reichen.
   Die Antwort kommt nach etwa einer Woche. Erst dann gibt es den Track
   *Produktion*.

### 4.4 Data-Safety-Formular

Die ausführliche Fassung zum Abtippen liegt in `docs/store/` (Auftrag
„Store-Unterlagen"); gilt dort etwas anderes als hier, gilt `docs/store/`.

Gleiche Wahrheit wie bei Apple (Abschnitt 3.4): erhoben werden E-Mail,
Anzeigename, Geburtsdatum, Nutzer-ID, Spielverlauf, Nutzerinhalte
(Clan-Name, Meldungen); **nichts wird geteilt**, nichts dient Werbung;
Übertragung verschlüsselt (HTTPS); **Löschung auf Anfrage in der App möglich**
(Profil-Tab) und ohne App über die Lösch-URL
`https://www.brauweg-spielen.de/konto-loeschen`. Keine Sicherung des
App-Speichers (`allowBackup=false`).

### 4.5 IARC-Fragebogen (Inhaltsbewertung)

Die Antworten stehen in `docs/store/ALTERSFREIGABE.md`, Abschnitt „IARC
(Google Play ‚Inhaltsbewertung')", nur dort.

### 4.6 Upload-Schlüssel erzeugen und in die CI legen (Robin, einmal)

Den Schlüssel erzeugt **ein Mensch** auf seinem eigenen Rechner — nicht die
CI, nicht eine Claude-Sitzung. Er darf nie in einem Chat, einem Commit,
einem PR-Text oder einem Log stehen.

**Der kurze Weg (seit dem 07.12.2026):**
`bash apps/android/werkzeug/upload-schluessel.sh` geht die Schritte 1–4
unten der Reihe nach: Es sucht ein `keytool`, erzeugt den Schlüsselbund
außerhalb jedes Repos (Vorgabe `~/Broweg/schluessel/android/`), überschreibt
nie einen vorhandenen und legt auf Nachfrage die vier Secrets an. Das
Passwort sieht das Skript nicht — `keytool` und `gh` fragen es selbst
verdeckt ab. Die Schritte von Hand stehen darunter, für Rechner ohne Bash.

**1. `keytool` besorgen.** Es gehört zum JDK. Ohne etwas zu installieren:
das Temurin-JDK 21 als **ZIP** (adoptium.net → „Other platforms" → Windows
x64, *JDK*, `.zip`) entpacken und `bin\keytool.exe` direkt aufrufen. Mit
Android Studio liegt es schon unter
`C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe`.

**2. Schlüssel erzeugen** (in einem Ordner außerhalb jedes Repos):

```bash
keytool -genkeypair -v -keystore brauweg-upload.jks -storetype PKCS12 \
  -alias brauweg -keyalg RSA -keysize 4096 -validity 10000
```

`keytool` fragt nach einem Passwort und nach Name/Organisation (frei, z. B.
„Brauweg"). **Bei PKCS12 ist das Schlüssel-Passwort dasselbe wie das des
Schlüsselbunds** — `keytool` fragt kein zweites ab. Passwort ohne
Backslash (`\`) wählen: Die CI schreibt es in eine Properties-Datei, und dort
ist `\` ein Fluchtzeichen.

**3. Sicher aufbewahren — zwei Kopien.** Die `.jks`-Datei und das Passwort
in den Passwortmanager (Datei als Anhang), eine **zweite Kopie offline**
(USB-Stick im Schrank). Wer den Upload-Schlüssel verliert, kann bei Google
einen neuen beantragen (4.7) — aber das dauert Tage, und bis dahin geht kein
Update raus.

**4. Als GitHub-Secrets hinterlegen** (Git Bash, im Ordner mit der Datei;
`gh` fragt die Werte verdeckt ab und schreibt sie nirgends hin):

```bash
base64 -w0 brauweg-upload.jks | gh secret set ANDROID_UPLOAD_KEYSTORE_BASE64 --repo moodsteppi/brauweg
gh secret set ANDROID_UPLOAD_KEYSTORE_PASSWORT --repo moodsteppi/brauweg   # Passwort eintippen
gh secret set ANDROID_UPLOAD_KEY_ALIAS         --repo moodsteppi/brauweg   # brauweg
gh secret set ANDROID_UPLOAD_KEY_PASSWORT      --repo moodsteppi/brauweg   # dasselbe Passwort
```

Oder im Browser: Repo → *Settings → Secrets and variables → Actions → New
repository secret* (für die Base64-Fassung dann
`[Convert]::ToBase64String([IO.File]::ReadAllBytes("brauweg-upload.jks"))`
in PowerShell). **Alle vier oder keins** — mit nur einigen bricht der Lauf
ab, statt halb zu signieren.

**5. Prüfen:** Workflow einmal laufen lassen. Die Warnung „Release-Signatur
fehlt" ist weg, in der Zusammenfassung steht „Signiert mit dem
Upload-Schlüssel — SHA-256 …", und unter dem Lauf liegt
`brauweg-play-<Version>-<Lauf>`.

Was der Workflow mit den Secrets tut: Er legt den Schlüssel für die Dauer
des Laufs unter `$RUNNER_TEMP` ab, schreibt `apps/android/keystore.properties`
(dieselbe Datei wie beim lokalen Bau, 4.2 Punkt 4), baut `bundleRelease` und
löscht beides am Ende wieder — auch wenn der Bau scheitert.

### 4.7 Zwei Schlüssel: Upload-Schlüssel und App-Signaturschlüssel

Play App Signing ist für neue Apps Pflicht, und das ist gut so:

| | Upload-Schlüssel | App-Signaturschlüssel |
| --- | --- | --- |
| Wer hat ihn | wir (4.6) | nur Google |
| Wofür | beweist Google, dass ein Upload von uns kommt | damit signiert Google die APKs, die auf den Handys landen |
| Verloren? | neuer über *App-Integrität → Upload-Schlüssel zurücksetzen* | kann nicht verloren gehen |
| Fingerabdruck steht | in der Zusammenfassung des CI-Laufs und in der Console | nur in der Console |

Beim **ersten Upload** fragt die Console, wie die App signiert werden soll:
**„Von Google generierten Schlüssel verwenden"** (Vorgabe) wählen. Danach
steht unter *Testen und veröffentlichen → Einrichtung → App-Integrität →
App-Signatur* beides.

**Für App Links (`ANDROID_SHA256` in Railway) zählt der
App-Signaturschlüssel.** Android prüft den Einladungslink gegen die Signatur
der installierten App — und die ist Googles. Mit dem Upload-Schlüssel allein
öffnen die Links weiter im Browser, ohne Fehlermeldung. Der Upload-Schlüssel
gehört nur dann zusätzlich hinein (Komma), wenn eine selbst signierte
Release-APK außerhalb von Play verteilt wird — das tun wir nicht. Die
Debug-APK aus 4.1 bekommt nie App Links (anderer Paketname, Debug-Schlüssel);
dort öffnen Einladungen im Browser, und das ist gewollt.

### 4.8 Versionen

- **`versionName`** (steht im Store, „1.0.0"): `apps/android/VERSION`, eine
  Zeile. Vor einem Release von Hand hochsetzen, im selben PR wie die
  Änderung.
- **`versionCode`** (die Zahl, die Play für jeden Upload höher verlangt): die
  **Laufnummer** des Workflows „Android-APK". Sie wächst mit jedem Lauf von
  selbst. *Re-run* behält die Nummer — für einen neuen Upload einen **neuen**
  Lauf starten. Test-APK und AAB desselben Laufs tragen dieselbe Nummer.

### 4.9 Was die Hülle für Play mitbringt (geprüft am 23.09.2026)

- **Ziel-API 36** (Android 16). Play verlangt seit dem 31.08.2026 für neue
  Apps und Updates mindestens 36 (developer.android.com → „Target API level
  requirements"). `compileSdk` ebenso 36, `minSdk` 26 (Android 8).
- **`android:exported`**: nur die `MainActivity` ist exportiert, und muss es
  sein (Startsymbol, App Links). Sonst gibt es keine eigenen Dienste,
  Empfänger oder Provider. Die CI zeigt die Berechtigungen des Release-Baus
  in ihrer Zusammenfassung.
- **Berechtigungen**: `INTERNET`, `VIBRATE` (Haptik am Tisch),
  `ACCESS_NETWORK_STATE` (Meldung ohne Netz, `navigator.onLine`). Alle drei
  sind Normal-Berechtigungen ohne Rückfrage. Mit Push kämen
  `POST_NOTIFICATIONS`, `WAKE_LOCK` und `com.google.android.c2dm.permission.RECEIVE`
  dazu (alle drei aus der Firebase-Bibliothek, gemessen im CI-Lauf 3) — nur mit Schalter (4.10).
  Dazu kommt aus androidx eine app-eigene Signatur-Berechtigung
  (`…DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`); die sieht kein Nutzer.
- **Zurück-Taste**: Der Client blättert nicht über den Verlauf des WebViews
  (seine Schirme sind Zustand in `App.tsx`). Die Hülle feuert deshalb erst
  `brauweg:zurueck` (`packages/client/src/zuruecktaste.ts`); heute blättert
  der Client damit aus einem Profil zurück und aus der Kartenlobby
  (Doppelkopf, Skat, Zauberer, Cambio) in die Spielauswahl. Sonst der
  WebView-Verlauf, und zuletzt geht die App **in den Hintergrund, statt sich
  zu beenden** — am Tisch und in der Partykiste bricht die Taste also nie
  eine Partie ab.
- **Ohne Netz**: ein natives blaues Schild „Keine Verbindung" statt eines
  Anmeldeschirms (der erste Abruf wäre gescheitert, und der Client hielte
  sich für abgemeldet). Startete die App ohne Netz, lädt sie neu, sobald es
  wieder da ist; geht das Netz mitten im Spiel weg, bleibt alles stehen, und
  der Client verbindet sich selbst neu. Kurze Aussetzer (unter 2 s) zeigen
  kein Schild.
- **Keine Käufe, kein Google-Login** in der App — beides serverseitig bzw. im
  Client (Abschnitt 2), kein eigener Code in der Hülle.

### 4.10 Push — vorbereitet, standardmäßig aus

Push braucht ein **Firebase-Projekt**, und das gibt es noch nicht (anlegen
entscheidet Robin). Bis dahin baut die App **ohne** Firebase und ohne
`POST_NOTIFICATIONS`. Server und Client sind fertig und ebenfalls aus, bis
Schlüssel da sind — Variablen, Anlässe und Prüfweg stehen in `docs/PUSH.md`.

- **Schalter:** `-Ppush=an` beim Gradle-Bau. Dann kommt
  `firebase-messaging` dazu, und statt `app/src/pushAus` wird
  `app/src/pushAn` übersetzt. Die CI übersetzt die Fassung mit Push bei
  jedem Lauf mit (ohne Werte, ohne sie zu bauen), damit der Schalter nicht
  verrottet.
- **Werte des Projekts** (Firebase Console → Projekteinstellungen → Android-App
  `de.brauweg.app`): `firebaseAppId`, `firebaseApiKey`,
  `firebaseProjektId`, `firebaseSenderId` — als Gradle-Eigenschaften oder in
  `apps/android/firebase.properties` (ignoriert). Eine
  `google-services.json` braucht es nicht; die Hülle meldet Firebase selbst
  an. In der CI seit dem 05.12.2026 verdrahtet: die vier Secrets
  `ANDROID_FIREBASE_APP_ID`, `ANDROID_FIREBASE_API_KEY`,
  `ANDROID_FIREBASE_PROJEKT_ID`, `ANDROID_FIREBASE_SENDER_ID` — **alle vier
  oder keins**. Sind sie da, baut das AAB von selbst mit `-Ppush=an`; die
  Zusammenfassung des Laufs sagt „Push: an" bzw. „Push: aus". Die Test-APK
  bleibt ohne Push.
- **Absprache mit dem Client** (dieselben Namen übernimmt die iOS-Hülle):
  - `window.BRAUWEG_APP.push` — `true`, wenn diese App Push kann.
  - `BrauwegNativ.pushErlauben()` — der Client bittet um Benachrichtigungen,
    wenn der Nutzer es einschaltet. Erst dann fragt Android 13+ nach.
  - Ereignis **`brauweg:push-token`** am `window`, `detail =
    {plattform: 'android', token}` — nach jedem Laden der Seite und bei
    jedem neuen Token. Dasselbe liegt als `window.BRAUWEG_APP.pushToken`
    für den, der erst später hinsieht.
- **Data Safety** ändert sich mit Push: Das Token ist eine Geräte-Kennung
  („Geräte- oder andere IDs", App-Funktion, nicht geteilt). Vor dem ersten
  Build mit Push das Formular nachziehen.
- **Antippen führt an den Tisch** (seit 05.12.2026, wie iOS): Die Hülle
  liest `tableId`/`gameId` aus der Mitteilung und meldet sie als
  `brauweg:push-tisch` bzw. `window.BRAUWEG_APP.pushTisch` — auch beim
  Kaltstart.

### 4.11 Android 1.3 — derselbe Stand wie iOS 1.3 (05.12.2026)

Die Hülle kann seit Version 1.3 alles, was die iOS-Hülle 1.3 kann; der
Web-Client ist ohnehin derselbe. Was dazukam:

| | iOS | Android (wie) |
| --- | --- | --- |
| Links | `/beitritt/…`, `/broremote` (`?spiel=`, `#…`), `/ice-clash`, `/tanks-online` (`?raum=`) | dieselben Pfade, `Huelle.pfadFuerLink`; Staging-Links nur in der Staging-App |
| Querformat | nur auf `/broremote`, `/tanks-online` | ebenso, `setzeAusrichtung` (Tablets drehen frei) |
| Pflicht-Update | eigene Prüfung gegen den App Store | Play In-App Updates, *sofort*-Ablauf; nur bei Installation aus Play |
| Ton ohne erstes Tippen | `mediaTypesRequiringUserActionForPlayback = []` | `mediaPlaybackRequiresUserGesture = false` |
| Schriftgröße | fest | `textZoom = 100` (Systemschrift verzieht keine Tische) |
| Wach-Halten | Zähler | derselbe Zähler im Vorspann |
| BroRemote im LAN | Network.framework, QR mit Kamera | Java-WebSocket, QR über den Scanner von Google Play (**keine Kameraerlaubnis**) |
| App im Hintergrund | `brauweg:hintergrund` | ebenso (`onStop`) |
| Würfelglanz | ja | ja (seit 05.12.2026, `nurIos` heißt „nur in den Apps") |
| `faehigkeiten` im Vorspann | — | `teilen`, `wachHalten`, `summen`, `pushErlauben` (mit Push), `broremote`, `pflichtUpdate` |

**Im Emulator abgenommen am 05.12.2026** (Android 16, Debug-APK gegen
staging): Anmeldung ohne Apple-Knopf, Kalender, Hub mit Startbühne, Shop
nur mit Münzen, Würfelglanz in der Spieleliste, BroRemote-Link mit
Querformat, LAN-Host und -Controller (Nachricht hin und zurück), QR-Scanner
(öffnen, abbrechen), Offline-Schild und Neuladen, Antippen einer
Mitteilung (`brauweg:push-tisch`). Gefunden und behoben: Die Bilder der
Startseite fehlten im Paket (`web-uebernehmen.mjs`), und `lintVitalRelease`
brach am alten `androidx.fragment` ab. Nicht geprüft: Pflicht-Update (geht
nur bei Installation aus Play), Push (kein Firebase-Projekt).

Neue Bibliotheken: `app-update-ktx` (Play), `Java-WebSocket`,
`play-services-code-scanner`. **Keine neue Berechtigung** — der Scanner
läuft in Google Play, nicht in der App. Data Safety bleibt deshalb gleich.

### 4.12 Android-Start zum Update-Tag — Liste für Tom

Ziel: Android geht **mit demselben Release-Zweig** wie iOS 1.3 in den
**internen Test** (sofort, ohne Prüfung) und den geschlossenen Test (4.3).
Produktion erst nach den 14 Tagen.

1. **Konto-Art klären** (Robin/Tom): privates Konto → 12 Tester, 14 Tage
   (4.3). Organisationskonto (D-U-N-S der GmbH) → ohne diese Hürde.
2. **Upload-Schlüssel** als die vier Secrets `ANDROID_UPLOAD_*` (4.6).
   Ohne sie ist das AAB unsigniert, und Play nimmt es nicht.
3. **AAB holen:** Seit dem 05.12.2026 baut „Android-APK" **von selbst bei
   jedem Push auf `release/**`**. Unter dem Lauf liegt
   `brauweg-play-<Version>-<Lauf>-<Commit>` — der Commit im Namen muss der
   des Release-Zweigs sein, aus dem auch iOS gebaut ist.
4. **Interner Test zuerst:** *Testen → Interner Test* → AAB hochladen.
   Beim ersten Upload „Von Google generierten Schlüssel" (4.7).
5. **Store-Eintrag, Screenshots, Data Safety (4.4), Inhaltsbewertung (4.5),
   Zielgruppe 18+, Datenschutz-URL, App-Zugriff (Demo-Konto)** — Texte in
   `docs/store/`.
6. **Fingerabdruck:** SHA-256 des App-Signaturschlüssels → Railway
   `ANDROID_SHA256` (4.7). Darf zwischendurch gesetzt werden (Regel 8:
   Variablen sind kein Code).
7. **Push (optional):** Firebase-Projekt (`docs/PUSH.md`), dann die vier
   `ANDROID_FIREBASE_*`-Secrets (4.10) und `FCM_SERVICE_ACCOUNT` auf dem
   Server. Ohne sie läuft die App, fragt aber nie nach Mitteilungen.
8. **Größe:** Das AAB lag am 05.12.2026 bei 175 MB, am 07.12.2026 (Lauf 12,
   `e5244ec5`) bei **191 MB** — die Datei selbst, nicht die Download-Größe,
   die Play nach dem Hochladen ausrechnet. Die Play-Hilfe
   „App-Größenbeschränkungen" nennt am 07.12.2026 für das Basismodul
   **500 MB** komprimierte Download-Größe; die 200 MB, mit denen der Workflow
   warnt, sind die ältere Grenze. Ob Play das Bundle annimmt, zeigt erst der
   erste Upload. Der Lauf
   schreibt die Zahl in seine Zusammenfassung und warnt ab 185 MB. Wird es
   knapp: Musik auslagern (`VITE_KLANG_BASIS`, docs/KLANG.md) oder Play Asset
   Delivery.
9. **Am Handy prüfen** (aus Play installiert, nicht die Test-APK): Hub,
   Kalender, Shop ohne Edelstein-Kauf, kein Apple-/Google-Knopf, Würfelglanz,
   BroRemote mit QR, Einladungslink aus WhatsApp, Querformat auf
   BroRemote, Offline-Schild (Flugmodus), Zurück-Taste am Tisch.


### 4.13 Am Update-Tag in Play: gestaffelt ausrollen

Ab dem Produktions-Track (nach dem geschlossenen Test) geht jedes Update
**gestaffelt** raus, damit ein Fehler nicht alle trifft:

1. Am Stichtag das AAB aus dem Release-Lauf in *Produktion → Neuer
   Release* hochladen, **„Verwaltete Veröffentlichung"** einschalten
   (*Veröffentlichungsübersicht*). Dann geht nach Googles Prüfung nichts
   von selbst live — wie „manuell veröffentlichen" bei Apple.
2. Am Update-Tag, zusammen mit App Store und `main`: veröffentlichen mit
   **Rollout 20 %**.
3. Nach einem Tag ohne Auffälligkeiten (Absturzberichte in *Android
   Vitals*, Railway-Log) auf **100 %**. Bei einem Fehler: Rollout
   **anhalten** (*Release → Rollout anhalten*), Korrektur auf den
   Release-Zweig, neuer Lauf, neues AAB.

Achtung: Das Pflichtupdate (Play In-App Updates) holt nur die Geräte nach,
denen Play das Update schon anbietet — bei 20 % also nur jedes fünfte.
Was der Server ab dem Update-Tag voraussetzt, muss deshalb auch mit der
alten Android-Version gehen, bis 100 % erreicht sind.

---

## 5. Wer was tun muss

### Fertig (in diesem Repo)

- Spiel-Freigabe je Plattform, serverseitig, mit Robins Werten.
- Partykiste in der App fest ohne Trinkmodus und nur harmlos (`APP_JUGENDFREI`,
  seit 27.12.2026; vorher ein Rückweg über Umgebungsvariablen).
- Keine Käufe, keine Anbieter-Logins in der App.
- Profilbilder, Tafelrunde-Link, Rechtstexte funktionieren in der App.
- Melden/Blockieren; Clan-Chat und Bild-Upload in der App aus.
- Konto löschen auch ohne Passwort.
- Android-Hülle `apps/android` mit App Links, Teilen, Wach-Halten, Symbolen
  (Platzhalter); Test-APK per Actions.
- Android releasefertig für den geschlossenen Test: signiertes AAB aus der
  CI (sobald die Secrets stehen), `versionCode` automatisch, Ziel-API 36,
  Zurück-Taste, Meldung ohne Netz, Push vorbereitet und aus (4.6–4.10).
- Server liefert `apple-app-site-association` und `assetlinks.json`, sobald
  die Variablen gesetzt sind.
- iOS-Bauskript für den Mac ohne Kabel.
- iOS-Hülle `apps/ios` (XcodeGen, Swift, keine Fremdbibliotheken) mit
  Universal Links, Teilen, Haptik, Wach-Halten, Zurück-Wischen, Safari-Blatt
  für Rechtstexte, Meldung ohne Netz, Privacy Manifest, Push seit dem
  13.10.2026 an (Abschnitt 7). **Geschrieben, aber noch nie übersetzt** — auf den
  Windows-Rechnern gibt es kein Xcode.

### Tom

- Xcode, XcodeGen, `Lokal.xcconfig`, App-Eintrag, API-Schlüssel,
  `ios-lokal.env` (3.1).
- Erster Build nach 7.4: Tests, Simulator, iPhone — und die Liste in 7.5
  abhaken.
- Erster TestFlight-Build, interne Tester einladen (3.3).

### Robin

- Rechtstexte ausfüllen (Name, Anschrift, Support-Adresse — `APPSTORE.md`).
- Demo-Konto für die Prüfer anlegen.
- Play-Konto (25 $), Upload-Schlüssel erzeugen und verwahren, 12 Tester
  zusammentrommeln.
- Die vier Secrets `ANDROID_UPLOAD_*` setzen (4.6), dann den ersten
  signierten Lauf starten und das AAB hochladen (4.3).
- Nach dem ersten Upload: SHA-256 des **App-Signaturschlüssels** aus der
  Console nach `ANDROID_SHA256` (4.7).
- Entscheiden, ob und wann es ein Firebase-Projekt für Push gibt (4.10).
- Railway: `APPLE_TEAM_ID`, `ANDROID_SHA256` setzen.
- Entscheiden, wann das nächste Spiel mit einer Zeile in die App wechselt.

---

## 6. Offene Punkte

- **iOS-Hülle noch nie übersetzt.** `apps/ios` ist auf Windows geschrieben
  (23.09.2026); geprüft ist dort nur, was in Textdateien steht
  (`packages/server/test/app-ios.test.ts`). Swift-Compiler, XCTests und das
  Gerät sehen sie erst auf Toms Mac — Reihenfolge und Stolpersteine in 7.4/7.5.
  Das in früheren Fassungen genannte Repo `Brauweg-spiel-ios` hat es nie
  gegeben (Robin, 23.09.2026).
- **Push („du bist dran")** (`docs/PUSH.md`): Server (Tabelle `geraet_push`,
  APNs/FCM-Sender, drei Anlässe), Client, Android-Seite (4.10) und die
  iOS-Seite der Brücke in `apps/ios` sind fertig. In der iOS-Hülle ist Push
  seit dem 13.10.2026 an (`BRAUWEG_PUSH = YES`); zugestellt wird, sobald der
  Server den APNs-Schlüssel aus Toms Konto hat, bis dahin schreibt er die
  Mitteilungen nur ins Log. Android bleibt ohne Firebase-Projekt aus.
- **Zurück-Taste in den Spielen mit eigenem Menü** (Partykiste, Golf, …):
  Dort blättert sie nicht, die App geht in den Hintergrund. Soll sie im
  Schirm zurückblättern, hängt sich der Schirm selbst mit
  `useZuruecktaste` an (`packages/client/src/zuruecktaste.ts`).
- **Android nur in der CI gebaut**; auf einem echten Gerät noch nicht
  gestartet. Der erste Test sollte prüfen: Anmeldung, WebSocket am Tisch,
  Einladungslink aus WhatsApp, Teilen, Bildschirm bleibt an.
- **Kiffer-Einträge gezielt ausblenden** (ohne die ganze Stufe „pikant"):
  braucht eine Marke an den 16 Inhalten und eine Filterzeile im Modul.
- **Profilbilder anderer** (auf der Webseite hochgeladen) erscheinen weiter
  in der App; melden lässt sich das über „Unangemessener Name oder Inhalt".
- **Meldungen abarbeiten:** Es gibt die Liste und die Mail, aber keinen
  Menschen mit Zusage, binnen 24 Stunden zu reagieren — Apple fragt danach.
- **App-Symbol und Startbild** sind Platzhalter aus dem Web-Symbol (mit
  eingezeichneter Rundung). Eine Bestellung nach `CLAUDE.md` Regel 5 steht aus.

---

## 7. iOS-Hülle: so ist sie gebaut

Stand 23.09.2026, `apps/ios`. Robins Entscheidung vom selben Tag: eine
eigene Swift-Hülle **in diesem Repo**, keine Fremdbibliotheken, nur
Apple-Standard-APIs. Vorbild ist die Android-Hülle — dieselben Regeln,
dieselben Namen an der Naht zum Client.

### 7.1 Aufbau

| Datei (unter `apps/ios`) | Aufgabe |
| --- | --- |
| `project.yml` | XcodeGen-Spezifikation: App `Brauweg` und `BrauwegTests`, Bundle-ID `de.broweg.brauweg-spielen`, iOS 16, nur iPhone, Build-Phase „Client ins Paket". Das `.xcodeproj` entsteht mit `xcodegen generate` und steht in `.gitignore`. |
| `Brauweg/Huelle.swift` | Schema, Serveradresse, Einladungslinks, was dem Client eingespritzt wird (wie `Huelle.kt`) |
| `Brauweg/PaketSchema.swift` | `WKURLSchemeHandler`: liefert `web/` aus dem App-Paket unter `brauweg://app` aus (wie `PaketLader.kt`) |
| `Brauweg/HauptController.swift` | Der WKWebView: Navigation, `alert`/`confirm`/`prompt`, Safari-Blatt, Teilen, Zurück-Wischen, Meldung ohne Netz |
| `Brauweg/Wegweiser.swift` | Welche Adresse wohin darf — nie eine fremde Seite im WebView |
| `Brauweg/Bruecke.swift`, `Haptik.swift` | Die Brücke `window.BrauwegNativ` |
| `Brauweg/Mitteilungen.swift` | Push, seit dem 13.10.2026 an; meldet auch das Antippen einer Mitteilung |
| `Brauweg/Fehlerschirm.swift` | „Keine Verbindung" und die Probe gegen `/api/health` |
| `Brauweg/AppDelegat.swift`, `SzenenDelegat.swift` | Einstieg, Fenster, Universal Links |
| `Konfiguration/` | `Info.plist`, Berechtigungen `Push-NO`/`Push-YES.entitlements`, `Lokal.xcconfig` (Team-ID, ignoriert) |
| `Brauweg/Sprache.swift` | Sprache der eigenen Schirme: nach dem Gerät, wie der Client bei „Automatisch“, nicht nach der Wahl im Spiel; gibt ihm die Geräteliste als `BRAUWEG_APP.sprachen` mit |
| `Ressourcen/*.xcstrings` | Texte der Hülle deutsch und englisch: `Localizable` (eigene Schirme), `InfoPlist` (Systemabfragen) |
| `Ressourcen/` | App-Symbol (**Platzhalter** aus `icon-1024.png`, mit eingezeichneter Rundung), Startfarbe, `PrivacyInfo.xcprivacy` |
| `werkzeug/web-einbauen.sh` | Build-Phase: `packages/client/dist` → `Brauweg.app/web` (ohne Safari-Startbilder), dazu `stand.json` |
| `werkzeug/pruefen.sh` | XCTests im ersten verfügbaren iPhone-Simulator |
| `BrauwegTests/` | XCTests der reinen Teile: Pfadauflösung, Universal Links, Wegweiser, Haptik, Teilen |

**iOS 16 als Mindestversion:** Vite 7 baut den Client für Safari 16
(Vorgabeziel „baseline-widely-available"); älteres WebKit versteht Teile des
ausgelieferten JavaScripts nicht. iOS 16 läuft ab dem iPhone 8. Alles, was die
Hülle selbst braucht, gibt es länger.

Auf Windows prüft `packages/server/test/app-ios.test.ts` die Pflichtwerte
(Bundle-ID, nur iPhone, hochkant, Associated Domains, Privacy Manifest, keine
Berechtigungstexte, Symbol ohne Alphakanal) und die Namen an der Naht zu
Server und Client. Übersetzt wird erst auf dem Mac.

### 7.2 Herkunft, Anmeldung, WebSocket

- **`brauweg://app` über einen `WKURLSchemeHandler`.** WebKit gibt einem
  Schema mit eigenem Handler eine echte Herkunft (unter Android wäre sie
  `null`). Darunter liegen `localStorage` und `sessionStorage` im
  Standard-Datenspeicher und überleben Neustarts — dort liegt das
  Sitzungstoken (`laufzeit.ts`).
- **`fetch`** an den Server trägt `Origin: brauweg://app`; der Server gibt
  genau dieser Herkunft CORS und beim Anmelden das Token (`APP_ORIGINS`,
  `credentials: false`). **Cookies spielen keine Rolle:** Für WebKit wäre das
  Sitzungs-Cookie ein Drittanbieter-Cookie, der Client schickt
  `credentials: 'omit'` und `Authorization: Bearer …`.
- **WebSocket** `wss://…/ws`: dieselbe Herkunft (der Gateway lässt
  `APP_ORIGINS` zu), das Token als Unterprotokoll hinter `brauweg-token`.
- **SPA-Rückfall:** Jeder Pfad ohne Dateiendung ist die `index.html`
  (`/beitritt/K7X9MQ`), eine fehlende Datei ehrlich 404.
- **ATS:** nur HTTPS; Klartext allein zu lokalen Adressen
  (`NSAllowsLocalNetworking`, für einen Entwicklungsserver im Simulator).
- **Welcher Server:** Debug Staging, Release Produktion
  (`BRAUWEG_API_BASE` in `project.yml`); umstellen in `Lokal.xcconfig` bzw.
  `API_BASE` in `ios-lokal.env`.

Dass WebKit genau `Origin: brauweg://app` schickt, ist das bekannte Verhalten
eigener Schemata (Capacitor fährt mit `capacitor://localhost` denselben Weg),
**hier aber noch nicht beobachtet** — das ist der erste Blick in 7.4.

### 7.3 Die Brücke — dieselben Namen wie Android

| Client | iOS | Android |
| --- | --- | --- |
| `window.BRAUWEG_APP` | `{apiBase, plattform: 'ios', push, pushToken?}` | `{…, plattform: 'android', …}` |
| `navigator.share` | `UIActivityViewController` (Text und Link getrennt) | Teilen-Auswahl |
| `navigator.vibrate` | Taptic Engine: je Einschaltphase ein Anschlag (`Haptik.swift`) | Vibration |
| `navigator.wakeLock` | `isIdleTimerDisabled`, bis die letzte Sperre frei ist | `FLAG_KEEP_SCREEN_ON` |
| `BrauwegNativ.pushErlauben()` (Rückfall `webkit.messageHandlers.pushErlauben`) | fragt nach der Erlaubnis, registriert bei APNs | Firebase |
| Ereignis `brauweg:push-token` | `{plattform: 'ios', token}` (hex, `null` = nicht da) | `{plattform: 'android', token}` |
| Ereignis `brauweg:zurueck` | Wischen vom linken Rand | Zurück-Taste |

- Unter iOS werden `share`, `vibrate` und `wakeLock` **immer** ersetzt, nicht
  nur, wo sie fehlen: `vibrate` kennt WebKit nicht, und ob `share` und
  `wakeLock` unter einem eigenen Schema tragen, hängt an der iOS-Version.
- **Bildschirm an:** nur, solange der Client eine Sperre hält — heute
  fordert allein die Partykiste eine an (`useTischwache`). Andere Tische
  lassen den Schirm ausgehen; das wäre eine Zeile im jeweiligen Schirm,
  nicht in der Hülle. Nach jedem Neuladen wird zurückgesetzt.
- **Zurück-Wischen:** iPhone-Nutzer gehen in jeder App mit dem Wischen vom
  linken Rand eine Ebene zurück — das ist das Gegenstück zur Taste. Blättert
  der Client nicht (am Tisch, Partykiste), passiert **nichts**: Eine iOS-App
  schickt sich nie selbst in den Hintergrund. Die Geste nimmt dem Spiel
  keine Berührung weg (`cancelsTouchesInView = false`); den Verlauf des
  WebViews gibt es bewusst nicht, die Schirme sind Zustand in `App.tsx`.
- **Links:** Einladungen `/beitritt/<CODE>` des eingestellten Servers laden
  in der App (Universal Links für `www` und `staging`); eine Staging-Einladung
  in der Produktions-App öffnet das Safari-Blatt. Impressum und Datenschutz
  (`/rechtliches/…`) kommen im Safari-Blatt vom Server — mit „Fertig", und
  der Schirm darunter bleibt stehen. Alles Fremde ins Safari-Blatt,
  `mailto:`/`tel:` ans System.
- **Ohne Netz:** Probe gegen `/api/health` (10 s). Scheitert sie, liegt ein
  natives blaues Schild „Keine Verbindung" mit „Erneut versuchen" über dem
  Client; kommt das Netz zurück oder die App nach vorn, wird von selbst neu
  geprüft und der Client frisch geladen. Geht das Netz mitten im Spiel weg,
  verbindet sich der Client selbst neu.
- **Push** (Vertrag: `docs/PUSH.md`, Abschnitt 3): Build-Einstellung
  `BRAUWEG_PUSH`, seit dem 13.10.2026 auf `YES` (`apps/ios/project.yml`). Mit
  `NO` ist `BRAUWEG_APP.push` `false`, und der Client fragt nie. Mit `YES` gilt `Push-YES.entitlements`
  (`aps-environment`), `push` wird `true`, und zusätzlich zu
  `BrauwegNativ.pushErlauben()` hängt der Rückfall
  `webkit.messageHandlers.pushErlauben` an. Die Systemabfrage kommt erst auf
  diesen Aufruf hin; danach — und nach jedem Laden, ohne neu zu fragen —
  steht `BRAUWEG_APP.pushToken = {plattform: 'ios', token}` (hex) und feuert
  `brauweg:push-token`; `token: null` heißt abgelehnt oder nicht da.
  Vorne liegende App: kein Banner. Der `UNUserNotificationCenterDelegate` in
  `Mitteilungen.swift` unterdrückt es ausdrücklich (`willPresent` meldet `[]`)
  und bringt beim Antippen an den Tisch (`didReceive`).
  **APNs-Umgebung:** Ein Bau aus Xcode bekommt ein Sandbox-Token, TestFlight
  und Store ein Produktions-Token — `aps-environment` steht auf
  `development`, und der Export setzt es selbst auf `production`. Fest
  `production` ließe schon das Archiv scheitern (es wird mit dem
  Entwicklerprofil signiert). Der Server muss dazu passen (`APNS_UMGEBUNG`).
  Die Geräte-Kennung steht im Privacy Manifest (`PrivacyInfo.xcprivacy`,
  `NSPrivacyCollectedDataTypeDeviceID`); in App Store Connect gehört sie nach
  `docs/store/DATENSCHUTZ-ANGABEN.md` dazu.

### 7.4 Der erste Build auf dem Mac

Einmal von Hand, damit jeder Stolperstein gesehen wird, bevor ein Worker
das Skript fährt.

1. **Stand holen und den Client bauen:**
   ```bash
   cd ~/Broweg/brauweg && git pull
   npm ci && npm run build --workspace @brauweg/client
   ```
2. **Werkzeug:** `brew install xcodegen` (einmal).
3. **Team-ID:** `cp apps/ios/Konfiguration/Lokal.xcconfig.beispiel
   apps/ios/Konfiguration/Lokal.xcconfig`, `DEVELOPMENT_TEAM = …` eintragen.
   In Xcode unter *Settings → Accounts* muss Toms Apple-ID angemeldet sein.
4. **Tests:** `apps/ios/werkzeug/pruefen.sh` — XCTests im Simulator, ohne
   Signierung. Rot heißt: zuerst hier reparieren.
5. **Simulator:** `cd apps/ios && xcodegen generate && open Brauweg.xcodeproj`,
   Scheme **Brauweg**, ein iPhone-Simulator, *Run* (Debug → Staging).
   Dann mit Safari → *Entwickler* → Simulator → Brauweg den Web-Inspektor
   öffnen und prüfen:
   - Netzwerk: Anfragen an `staging.brauweg-spielen.de` tragen
     `Origin: brauweg://app`, `/ws` steht auf 101. Konsole ohne Fehler.
   - Als Gast anmelden, Doppelkopf-Tisch mit Bots, ein paar Karten spielen.
   - App beenden, neu starten: noch angemeldet (localStorage).
   - Impressum im Safari-Blatt; im Profil vom linken Rand wischen → zurück.
   - Netz am Mac aus, App neu starten → „Keine Verbindung"; Netz an →
     verschwindet von selbst.
   - In der Konsole des Inspektors
     `document.addEventListener('visibilitychange', () => console.log(document.visibilityState))`
     eingeben, App in den Hintergrund und zurück: `hidden`, dann `visible`.
     Daran hängt das `hintergrund` des Clients für Push (`docs/PUSH.md`).
6. **iPhone per Kabel:** Gerät wählen, *Run* (am iPhone einmal den
   Entwicklermodus einschalten). Zusätzlich: Partykiste-Einladung teilen
   (WhatsApp zeigt den Link mit Vorschau), Haptik, wenn man dran ist,
   Bildschirm bleibt an.
7. **Universal Link:** erst, wenn in Railway (Staging) `APPLE_TEAM_ID`
   gesetzt ist und `https://staging.brauweg-spielen.de/.well-known/apple-app-site-association`
   antwortet. App neu installieren (iOS holt die Datei beim Installieren,
   über Apples CDN — das kann dauern), dann einen Link
   `https://staging.brauweg-spielen.de/beitritt/<CODE>` in Notizen antippen.
8. **TestFlight:** `werkzeug/app/ios-testflight.sh --trocken`, dann ohne
   `--trocken` (3.2).

### 7.5 Was als Erstes schiefgehen könnte

Die Hülle ist geschrieben, nie übersetzt. Am wahrscheinlichsten, in dieser
Reihenfolge:

- **Übersetzungsfehler.** Kleinigkeiten in Swift, die ohne Compiler
  durchrutschen, dazu Warnungen zur Nebenläufigkeit mit Xcode 26
  (`SWIFT_VERSION` steht bewusst auf 5; kein `async`, keine Actors). Beheben,
  nicht auf Swift 6 umstellen.
- **Signierung:** „requires a development team" → `Lokal.xcconfig` fehlt.
  „Provisioning profile doesn't include the Associated Domains capability" →
  einmal aus Xcode mit angemeldeter Apple-ID bauen, dann legt die automatische
  Signierung die Fähigkeit an der App-ID an; mit dem API-Schlüssel nur bei
  passender Rolle (3.1 Punkt 6).
- **Weißer Schirm statt Client:** im Web-Inspektor nachsehen. „Im App-Paket
  liegt kein Client" → Schritt 1 fehlt (ein Release-Bau bricht dann
  absichtlich ab). Ein Modul-Skript mit falschem Typ oder ein CORS-Fehler auf
  eigene Dateien → `PaketSchema.swift`.
- **Anmeldung scheitert, 401 oder CORS am Server:** die Herkunft ist nicht
  `brauweg://app` — dann stimmt 7.2 nicht, und Server (`APP_ORIGINS`) und
  Hülle müssen neu verabredet werden.
- **Build-Phase „Client ins Paket" meldet „Operation not permitted":** Die
  Skript-Sandbox ist trotz `ENABLE_USER_SCRIPT_SANDBOXING = NO` an —
  XcodeGen-Fassung prüfen (`xcodegen --version`, mindestens 2.38).
- **Universal Link öffnet Safari statt der App:** Datei auf dem Server fehlt
  (404, solange `APPLE_TEAM_ID` nicht gesetzt ist), oder die App wurde vor
  dem Setzen installiert.
- **Upload abgelehnt wegen des Symbols:** Das Platzhalter-Symbol ist RGB ohne
  Alphakanal (geprüft), wirkt wegen der eingezeichneten Rundung aber doppelt
  gerundet. Für den Store ein bestelltes Symbol.
