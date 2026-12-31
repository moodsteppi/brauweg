# Update 1.4: Neujahrscup, Bro umschreibt, App jugendfrei

Stand 27.12.2026. Release nach dem Takt aus `docs/APP-RELEASE.md` §0 (CLAUDE.md
Regel 7 und 8): `main` und App gehen am selben Tag live.

## Umfang

Stand 27.12. abends, nach dem Merge von `origin/staging` (`9ab7688e`) in
`release/cup-0101`.

| Teil | Stand im Zweig |
| --- | --- |
| Neujahrscup 1.–7.1.2027, Reiter bis 11.1. (`packages/server/src/cup.ts`) | drin; je Spiel und Tag zählen die drei besten Runden (`RUNDEN_JE_SPIEL`) |
| Neujahrsdesign des Cup-Reiters („Drachenparade“, `300e748c`) | drin, bei 375 px angesehen |
| „Bro umschreibt“, intern Tabro, Kennung `tabro`, samt „Ein Handy für alle“ | drin; Name im Zweig gesetzt (Client de/en, Mitteilungen). `staging` heißt bis zum Rückfluss weiter „Tabro“ |
| App jugendfrei: kein Poker, Partykiste ohne Trinkmodus | drin, auch ohne neuen Server (`e5a56d89`, `f53a0337`); eine Lücke am Kalender, siehe unten |
| Lobby „Alle melden sich bereit“, Freundescode | drin; am alten Server ausgeblendet bzw. wie bisher (`9ab7688e`) |
| Webseite fragt „18 oder älter?“ | drin |
| Google-Anmeldung in der iOS-App | drin, braucht `GOOGLE_IOS_CLIENT_ID` in der Produktion |
| Schuhkarton (Fangjagd), nur Webseite | drin seit 31.12. (Niklas), mit dem Stand von `staging` (`6896b239`) samt dessen Fehlerbehebungen; steht in „Modus wählen“ ganz oben in „Neu“ (#1148). In der App aus: App 1.4 trägt eine ältere `PROTOKOLL`-Fassung, der Server nennt ihn dort in `nichtHier` |

Version: `MARKETING_VERSION` 1.4 (`apps/ios/project.yml`),
`apps/android/VERSION` 1.4.0.

## Termine (Tom, 27.12.2026)

Tom hat den Stichtag vorgezogen: **Eingereicht wird spätestens am Mo 28.12.
abends** (bisher 29.12.), live bleibt **Do 31.12.** Damit der Cup am 1.1. zählt,
müssen App und Server vorher draußen sein.

| Wann | Was |
| --- | --- |
| Mo 28.12. tagsüber | Emil und Robin programmieren und testen die Reste, TestFlight gegen staging (Bro umschreibt und Cup-Design sind seit 27.12. auf `staging`) |
| **Mo 28.12. abends (Stichtag)** | `release/cup-0101` steht, Build gegen die Produktion, Tom reicht ein, mit manueller Veröffentlichung |
| **Do 31.12. (Update-Tag)** | nach Apples Freigabe alles zugleich |

Das ist eng (Feiertage). Kommt die Freigabe nicht rechtzeitig, fehlen dem Cup
Tage, oder `CUP_START`, `CUP_ENDE`, `BOOST_PLAN` (`cup.ts`) und `cup/sicht.ts`
müssen noch einmal verschoben werden — vor der Einreichung entscheiden, weil
die Daten auch im App-Build stecken.

## Vor dem Einreichen (Apple prüft gegen den alten Produktionsserver)

Die Produktion (`origin/main`, 9435c4bd, 07.12.) kennt den neuen Stand nicht.
Am 27.12. von außen geprüft (vor dem Merge): `/api/cup` 404, `/api/games` mit
App-Herkunft meldet `easypoker` als `playable` (Türchen 9 offen),
`/api/auth/google/config` ohne `iosClientId`.

**Erledigt** (am 27.12. im Code nachgesehen, nicht gegen die Produktion
ausprobiert):

- [x] Cup-Reiter nur mit Cup-Server: `me.cup === true` in
      `screens/GameSelect.tsx`, ebenso der Boost am Spielen-Knopf
      (`cup/useCupBoost.ts`).
- [x] Poker fällt aus der Spieleliste, dem Shop (BroJetons) und allem, was
      `gibtEsHier`/`imKalender` fragt (`umfang.ts`, `api.ts`).
- [x] Partykiste am alten Server: die App schickt den jugendfreien Regelsatz
      selbst, keine Eskalation (`app-inhalt.ts`).
- [x] Einwilligungsbanner erscheint in der App erst, wenn `/api/health`
      `analyse` meldet (`analyse.ts`).
- [x] Lobby, Gruppencode, Freundescode, Spind und Sprachwahl am alten Server
      (`9d9110bc`, `9ab7688e`).
- [x] `/raid/` und `/raid/br.html` folgen dem `UMFANG` (`http/app.ts`).
- [x] Android auf 1.4.0.

### Offen: muss vor dem Einreichen (Mo 28.12. abends)

- [ ] **Adventskalender in der App kann am alten Server noch „Poker“ zeigen.**
      `startseite/Adventskalender.tsx` zeigt, was `/api/kalender` nennt, und
      fragt `gibtEsHier` nicht; in der Produktion ist Türchen 9 offen. Aus dem
      Code gelesen, nicht am alten Server angesehen. (Emil/Robin)
- [ ] `docs/store/PRUEFHINWEISE.md` beschreibt noch 1.0 (Reiter, Spiele).
      (Emil/Robin)
- [ ] In die Prüfhinweise: **Bro umschreibt, Cup und Google-Anmeldung sieht der
      Prüfer nicht**, alles kommt vom neuen Server. „Was ist neu“ nennt sie
      trotzdem (Apple 2.1, 2.3.1). Schreiben, dass sie zum 31.12. serverseitig
      freigeschaltet werden, mit Bildschirmfotos oder Video als Anhang.
      Alternative mit Ausnahme von Regel 8: Server vor der Prüfung nach Prod.
      (Tom entscheidet)
- [ ] TestFlight-Probe am iPhone. (Emil, Robin, Tom)
- [ ] Release-PR `release/cup-0101` → `main` anlegen, **nicht mergen**, CI grün.
- [ ] Build aus dem letzten Commit des Zweigs gegen die Produktion, kurz gegen
      den Prod-Server ansehen. (Tom)
- [ ] App Store Connect: „Was ist neu“, Altersfreigabe (`ALTERSFREIGABE.md`),
      Datenschutz-Angaben samt Zweck „Analyse“ (CHECKLISTE E3, E4), neue
      Screenshots (A4), manuelle Veröffentlichung wählen, einreichen. (Tom)

### Offen: kann bis 31.12. warten

- [ ] **Bro umschreibt bietet auf der Startseite „Online“-Suche und „Gegen
      Bots“ an**, obwohl es nur mit Leuten in einem Raum geht (`docs/TABRO.md`).
      Die Suche setzte im Probelauf vier Gäste an einen Tisch. Stand so schon
      auf `staging`. Die Suche lässt sich am Server sperren; die **Knöpfe in der
      App ändern sich nur mit diesem Build** (sonst erst mit der nächsten
      Version).
- [ ] `GOOGLE_IOS_CLIENT_ID`, `UMFANG`, `UMFANG_KALENDER` in Railway (Tom, am
      Update-Tag, Reihenfolge unten). Bis dahin fehlt in der Prüfung der
      Google-Knopf; kein Fehler, Apple-Anmeldung steht da.
- [ ] Android-AAB in die Play Console (baut mit dem Push auf `release/**`).

Unauffällig: Partykiste (ohne Türchen ausgeblendet), Raid, Battle Royale,
Schuhkarton, BroLegends, Kisten (nicht im Umfang bzw. nicht in der App).

## Was mit dem Deploy in der Produktion neu sichtbar wird

| Was | Schalter | Bewertung |
| --- | --- | --- |
| Cup-Reiter (Web und App), Cup-Buchung | Datum | gewollt |
| Frage „18 oder älter?“ (Web) | keiner | gewollt |
| Einwilligungsbanner zur Nutzungsanalyse, `/api/analyse/*` | keiner (`main.tsx`) | neu für echte Nutzer; Datenschutzerklärung Stand 24.12. |
| Google-Anmeldung iOS | `GOOGLE_IOS_CLIENT_ID` | gewollt |
| `/raid/` und `/raid/br.html` | `UMFANG` (`raid`, `royale`) | bleiben aus, solange nicht eingetragen |
| Schuhkarton (nur Web) | `UMFANG` **und** Türchen in `UMFANG_KALENDER` | gewollt; ohne eines von beiden bleibt er aus |
| BroLegends, Kartrennen, Kisten | `UMFANG` bzw. Türchen | bleiben aus, solange nicht eingetragen |
| `/probe/…`, `?dev=…`, `/dev/cup` | Hostliste (`werkzeug-zugang.ts`), `cup-routen.ts:70` | in der Produktion zu |
| Haus-Spieler, Cup-Hausspieler, Tarnung, Admin-Vertretung | Variablen, Vorgabe in Prod aus | dürfen nicht auf `an` stehen |

## Migrationen seit `main`

Neun Dateien: 0054–0059, 0061–0063 (eine 0060 gibt es nicht, sie wurde zu
0062; 0063 kam am 27.12. dazu). Die Zeitstempel im `_journal.json` liegen aufsteigend hinter dem letzten
von `main` (0053). Sie laufen beim Serverstart, **nur wenn `MIGRATE_ON_BOOT=true`**
steht (`packages/server/src/index.ts:75`).

| Nr. | Inhalt |
| --- | --- |
| 0054 | neue Tabellen `kiste`, `konto_vorrat` |
| 0055 | neue Tabelle `boost_aktiv`; Spalten `runner_best.boost`, `flyingbro_level.best_boost` (leer erlaubt) |
| 0056 | neue Tabelle `kart_pokal` |
| 0057 | neue Tabelle `admin_tarnname` |
| 0058 | neue Tabelle `analyse_ereignis` mit drei Indizes |
| 0059 | drei Spalten an `admin_tarnname` |
| 0061 | neue Tabelle `cup_pokal` mit Index |
| 0062 | Spalte `herkunft_zaehler.direktkonten` (`NOT NULL DEFAULT 0`) |
| 0063 | neue Tabelle `freundescode` |

- Keine löscht oder ändert Daten.
- Keine sperrt lange: nur neue Tabellen und Spalten ohne Umschreiben der
  Tabelle. Fremdschlüssel auf `account` sperren dort kurz Schreibzugriffe.
- **App 1.3 läuft mit dem neuen Server weiter** (aus dem Code, nicht am Gerät
  geprüft): keine Route entfallen, Protokolldateien nur ergänzt, keine
  `protocolVersion` eines in 1.3 vorhandenen Spiels geändert. Poker
  verschwindet in 1.3, die Partykiste ist dort immer ohne Trinkmodus (Server
  erzwingt es), die alten Schalter wirken nicht.

## Variablen in Railway, Produktion (`@brauweg/server`) — nur Namen

Die heutigen Werte der Produktion wurden **nicht** gelesen.

**Neu bzw. zu ändern**

| Variable | Was |
| --- | --- |
| `GOOGLE_IOS_CLIENT_ID` | neu; Client vom Typ iOS (`docs/ANMELDUNG-ANBIETER.md` 1c) |
| `UMFANG` | vorhandenen Wert behalten, `partykiste`, `tabro`, `schuhkarton` anhängen; prüfen, ob `shop`, `kegeln`, `brosiedler` seit 07.12. drin sind. `kisten`, `startseite-gruppe` nur nach Entscheidung |
| `UMFANG_KALENDER` | `partykiste` als Türchen 24, `tabro` als Türchen 25 (`25:tabro`), `schuhkarton` als Türchen 26 (`26:schuhkarton`; ein freier Tag genügt) |

**`UMFANG` allein genügt nicht.** Solange der Kalender gilt (auch nach dem
31.12., im Web mit `UMFANG_KALENDER_WEB=an`), ist jedes Spiel ohne Türchen
`aus` (`games/registry.ts`, `freigabeAuf`). **Und `UMFANG_KALENDER` erst nach
dem neuen Server und der veröffentlichten App ändern:** Der alte Server machte
aus Türchen 24 eine spielbare Partykiste **mit** Trinkmodus.

**Müssen gesetzt sein (bestehend):** `NODE_ENV`, `DATABASE_URL`,
`MIGRATE_ON_BOOT`, `PUBLIC_URL`, `RESEND_API_KEY`, `MAIL_FROM`,
`APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `GOOGLE_CLIENT_ID`,
`UMFANG_KALENDER_WEB`, `BROWORT_SALZ`, `STAFF_EMAILS`; für Push `APNS_KEY`,
`APNS_KEY_ID`, `APNS_TEAM_ID`; optional `HERKUNFT_SCHLUESSEL`.

**Dürfen dort nie stehen:** `CUP_HEUTE`, `STAGE`, `UMFANG_KALENDER_HEUTE`,
`CUP_DEV_PASSWORT`, `STAGING_ZUGANG`. Nicht auf `an`: `HAUSRUNDEN`,
`HAUSSPIELER_TARNEN`, `HAUSSPIELER_TARNEN_IOS`, `CUP_HAUSSPIELER`,
`ADMIN_VERTRETUNG`.

## Am Update-Tag, in dieser Reihenfolge

1. Datenbank-Backup in Railway.
2. Variablen prüfen (Liste oben), `GOOGLE_IOS_CLIENT_ID` und `UMFANG` setzen.
   `UMFANG_KALENDER` noch nicht anfassen.
3. Release-PR `release/cup-0101` → `main` mergen (CI grün), Deploy abwarten.
4. Log prüfen: Migrationen ohne Fehler, Startzeilen `Umfang (…)` und
   `Kalender (…)`, keine Zeile zum Cup-Probebetrieb. `/api/health`,
   `/api/auth/google/config` (mit `iosClientId`) ansehen.
5. 1.4 in App Store Connect veröffentlichen (Play Console ebenso, falls dabei).
6. Wenn 1.4 im Store ankommt: `UMFANG_KALENDER` ergänzen, Partykiste und Bro
   umschreibt in App und Web kurz ansehen, den Schuhkarton im Web (in der App
   darf er nicht auftauchen).
7. Rückfluss-PR nach `staging` als **Merge-Commit** freigeben.

## Rückweg

- **Variablen:** `partykiste`/`tabro` wieder aus `UMFANG_KALENDER` nehmen,
  wenn nur ein Spiel Ärger macht.
- **Server:** in Railway das vorige Deployment neu ausrollen, dann den
  Merge auf `main` per Revert zurücknehmen. Die Migrationen bleiben liegen,
  der alte Code ignoriert sie; nichts zurückzurollen. Vorher `UMFANG_KALENDER`
  auf den alten Wert (siehe oben).
- **App:** 1.4 lässt sich nicht zurückziehen. Mit altem Server zeigt sie die
  Fehler aus „Vor dem Einreichen“. Deshalb eher vorwärts reparieren.

## TestFlight gegen staging

Tom will vor der Einreichung alles so testen. Es gibt **keinen CI-Workflow für
iOS** (`.github/workflows` baut nur Android und den PC-Client). Die Builds
entstehen auf Toms Mac mit `werkzeug/app/ios-testflight.sh`. Zuletzt:
1.4 (2769.12202025) am 20.12., gegen staging, noch mit den Dezember-Daten.

**Version und Buildnummer:** Version aus `apps/ios/project.yml` (1.4).
Buildnummer setzt das Skript: Commit-Zahl `.` UTC `MMTTSSMM`
(2769 Commits, 20.12. 20:25). Der Zweig hat am 27.12. über 3060, die nächste
Nummer ist also höher.

**Voraussetzungen** (am 27.12. vorhanden, Inhalte nicht gelesen):
`xcodegen`, Xcode 27.3, ein API-Schlüssel unter
`~/.appstoreconnect/private_keys/`, `ios-lokal.env` mit `TEAM_ID`,
`ASC_KEY_ID`, `ASC_ISSUER_ID`, `API_BASE` unter
`~/Broweg/repos/brauweg-testflight/werkzeug/app/`.

**Schritte** (zu testenden Stand erst nach `staging` und dort deployen, damit
App-Client und Server zusammenpassen):

```bash
cd ~/Broweg/repos/brauweg && git fetch origin
git worktree add --detach .claude/worktrees/testflight origin/staging
cp ~/Broweg/repos/brauweg-testflight/werkzeug/app/ios-lokal.env \
   .claude/worktrees/testflight/werkzeug/app/ios-lokal.env
cd .claude/worktrees/testflight
grep '^API_BASE=' werkzeug/app/ios-lokal.env   # muss https://staging.brauweg-spielen.de sein
werkzeug/app/ios-testflight.sh --trocken       # bauen und exportieren, kein Upload
werkzeug/app/ios-testflight.sh                 # erst nach Toms Ja: laedt hoch
rm werkzeug/app/ios-lokal.env
```

Danach 10–30 Minuten Verarbeitung, dann in der TestFlight-App.

**Damit der Test etwas zeigt, auf staging:** `tabro` als `25:tabro` in
`UMFANG_KALENDER` (sonst in der App unsichtbar), `GOOGLE_IOS_CLIENT_ID` ist
gesetzt (am 27.12. geprüft), `CUP_HEUTE` für den Probe-Cup (Stand laut
Unterlagen gesetzt). Der Cup-Countdown in der App folgt trotzdem dem
Gerätedatum.

**Ein staging-Build wird nie eingereicht.** Für die Einreichung derselbe
Ablauf vom Commit des Release-Zweigs **ohne** `API_BASE` in `ios-lokal.env`
(Release spricht dann mit der Produktion). Im Paket nachprüfen: `web/stand.json`
nennt Commit und Server.

**Ohne Tom möglich:** Worktree, Bau, Simulator, staging-Stand prüfen,
Trockenlauf (signiert mit dem Schlüssel) und technisch auch der Upload, wie am
20.12. — der Upload nur mit Toms ausdrücklichem Ja.
**Nur Tom:** Test am iPhone, Tester und Verträge in App Store Connect,
Einreichung, Veröffentlichung.
