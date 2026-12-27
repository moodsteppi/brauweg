# Update 1.4: Neujahrscup, Bro umschreibt, App jugendfrei

Stand 27.12.2026. Release nach dem Takt aus `docs/APP-RELEASE.md` §0 (CLAUDE.md
Regel 7 und 8): `main` und App gehen am selben Tag live.

## Umfang

| Teil | Stand am 27.12. |
| --- | --- |
| Neujahrscup 1.–7.1.2027, Reiter bis 11.1. (`packages/server/src/cup.ts`) | auf `staging` |
| Neues Neujahrsdesign des Cup-Reiters (Tom, 27.12.) | **fehlt**, noch Weihnachtslook |
| „Bro umschreibt“, intern Tabro, Kennung `tabro` (Tom, 27.12.: kommt mit, 1.4 wartet darauf) | **fehlt** in diesem Zweig, in Arbeit (Zweig `tabro`) |
| App jugendfrei: kein Poker, Partykiste ohne Trinkmodus | im Zweig; „Poker auch ohne neuen Server ausblenden“ **fehlt noch** |
| Webseite fragt „18 oder älter?“ | im Zweig |
| Google-Anmeldung in der iOS-App | im Zweig, braucht `GOOGLE_IOS_CLIENT_ID` in der Produktion |

Version: `MARKETING_VERSION` 1.4 (`apps/ios/project.yml`).
`apps/android/VERSION` steht noch auf **1.3.0**.

## Termine (Vorschlag, Tom entscheidet)

Damit der Cup am 1.1. zählt, müssen App und Server vorher draußen sein.

| Wann | Was |
| --- | --- |
| Mo 28.12. | Bro umschreibt und Cup-Design auf `staging`, TestFlight gegen staging |
| **Di 29.12. (Stichtag)** | `release/cup-0101` steht, Build gegen die Produktion, einreichen mit manueller Veröffentlichung |
| **Do 31.12. (Update-Tag)** | nach Apples Freigabe alles zugleich |

Das ist eng (Feiertage). Kommt die Freigabe nicht rechtzeitig, fehlen dem Cup
Tage, oder `CUP_START`, `CUP_ENDE`, `BOOST_PLAN` (`cup.ts`) und `cup/sicht.ts`
müssen noch einmal verschoben werden — vor der Einreichung entscheiden, weil
die Daten auch im App-Build stecken.

## Vor dem Einreichen (Apple prüft gegen den alten Produktionsserver)

Die Produktion (`origin/main`, 9435c4bd, 07.12.) kennt den neuen Stand nicht.
Am 27.12. von außen geprüft: `/api/cup` 404, `/api/games` mit App-Herkunft
meldet `easypoker` als `playable` (Türchen 9 offen),
`/api/auth/google/config` ohne `iosClientId`.

- [ ] **Cup-Reiter zeigt „Der Cup ließ sich nicht laden.“** Der Client blendet
      ihn allein nach Gerätedatum ein (`cup/sicht.ts`, `cupReiterSichtbar`;
      `screens/GameSelect.tsx:269`; Fehlerbild `screens/Cup.tsx`). Nötig: Reiter
      erst zeigen, wenn der Server den Cup kennt (z. B. Feld in `/api/me`).
- [ ] **Poker ist sichtbar und spielbar**, bis der fehlende Commit übernommen
      ist. Mit Poker stimmt die Altersfreigabe 13+ nicht.
- [ ] **Bro umschreibt, Cup und Google-Anmeldung sieht der Prüfer nicht**: Alles
      kommt vom neuen Server. „Was ist neu“ nennt sie trotzdem (Apple 2.1, 2.3.1). In
      die Prüfhinweise schreiben, dass sie zum 31.12. serverseitig
      freigeschaltet werden, mit Bildschirmfotos oder Video als Anhang.
      Alternative mit Ausnahme von Regel 8: Server vor der Prüfung nach Prod.
- [ ] Google-Knopf fehlt in der Prüfung (keine `iosClientId`). Kein Fehler,
      Apple-Anmeldung steht da.
- Unauffällig: Partykiste (ohne Türchen ausgeblendet), Raid, Battle Royale,
  Schuhkarton, BroLegends, Kisten (nicht im Umfang bzw. nicht in der App).
  Das Einwilligungsbanner erscheint, seine Sendungen laufen still ins Leere.
- [ ] `docs/store/PRUEFHINWEISE.md` beschreibt noch 1.0 (Reiter, Spiele).
- [ ] App Store Connect: Altersfreigabe (`ALTERSFREIGABE.md`), Datenschutz-Angaben
      samt Zweck „Analyse“ (CHECKLISTE E3, E4), neue Screenshots (A4).

## Was mit dem Deploy in der Produktion neu sichtbar wird

| Was | Schalter | Bewertung |
| --- | --- | --- |
| Cup-Reiter (Web und App), Cup-Buchung | Datum | gewollt |
| Frage „18 oder älter?“ (Web) | keiner | gewollt |
| Einwilligungsbanner zur Nutzungsanalyse, `/api/analyse/*` | keiner (`main.tsx`) | neu für echte Nutzer; Datenschutzerklärung Stand 24.12. |
| Google-Anmeldung iOS | `GOOGLE_IOS_CLIENT_ID` | gewollt |
| **`/raid/` und `/raid/br.html`** (Göttingen Raid, Battle Royale) | **keiner** | als Adresse öffentlich abrufbar. Die Kachel und `/ws/raid`, `/ws/royale` hängen an `UMFANG` (`SpieleNeu.tsx:580–603`), die Seiten selbst nicht (`packages/client/raid`, Ausgabe `dist/raid`) |
| Schuhkarton, BroLegends, Kartrennen, Kisten | `UMFANG` bzw. Türchen | bleiben aus, solange nicht eingetragen |
| `/probe/…`, `?dev=…`, `/dev/cup` | Hostliste (`werkzeug-zugang.ts`), `cup-routen.ts:70` | in der Produktion zu |
| Haus-Spieler, Cup-Hausspieler, Tarnung, Admin-Vertretung | Variablen, Vorgabe in Prod aus | dürfen nicht auf `an` stehen |

## Migrationen seit `main`

Acht Dateien: 0054–0059, 0061, 0062 (eine 0060 gibt es nicht, sie wurde zu
0062). Die Zeitstempel im `_journal.json` liegen aufsteigend hinter dem letzten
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
| `UMFANG` | vorhandenen Wert behalten, `partykiste`, `tabro` anhängen; prüfen, ob `shop`, `kegeln`, `brosiedler` seit 07.12. drin sind. `kisten`, `startseite-gruppe` nur nach Entscheidung |
| `UMFANG_KALENDER` | `partykiste` als Türchen 24, `tabro` als Türchen 25 (`25:tabro`) |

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
   umschreibt in App und Web kurz ansehen.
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
(2769 Commits, 20.12. 20:25). Der Zweig hat heute 3025, die nächste Nummer ist
also höher.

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
