# dev-Umgebung einrichten (dev.brauweg-spielen.de)

**Stand 26.12.2026: vorbereitet, noch NICHT eingeschaltet.** Bis jemand das
hier angelegt hat, gilt `staging` wie bisher. Geplant ist: Aufgaben → `dev`,
gebündelt → `staging`, `main` wie bisher (CLAUDE.md, Regel 8).

Das Repo kann dev schon: Die CI prüft Pull Requests nach `dev`, der Client
kennt die Adresse (`packages/client/src/testumgebung.ts`). Es fehlt die
Umgebung selbst — dafür braucht es einen Menschen mit Zugang zu Railway und
zum DNS (STRATO). Vorbild ist staging, siehe [STAGING.md](STAGING.md).

## Schritt für Schritt

1. **Zweig `dev` auf den Stand von `staging` bringen.** Am 26.12.2026 lag er
   203 Commits zurück und trug nichts Eigenes; die Übernahme ist also ein
   reines Vorspulen. Vorher nachsehen, ob das noch stimmt:
   `git rev-list --left-right --count origin/dev...origin/staging` (links 0).
2. **Railway, Projekt `brauweg`: neue leere Umgebung, die genau `dev` heißt.**
   Am Namen hängt Würfelglanz im Browser (`RAILWAY_ENVIRONMENT_NAME`).
   **Staging nicht duplizieren** — das nähme Schlüssel mit, die hier aus
   bleiben müssen.
3. **Eigener, leerer Postgres in dieser Umgebung.** Nie die Datenbank von
   staging oder der Produktion eintragen: Der Server wendet beim Start
   Migrationen an, und auf dev laufen ungeprüfte.
4. **Dienst `@brauweg/server`** aus demselben Repository, Zweig `dev`,
   Deploy bei jedem Push. Einen zweiten Dienst braucht es nicht, der Server
   liefert den Client mit aus.
5. **Bauen und Starten gegen `railway.json` prüfen.** Neue Dienste haben die
   Datei schon einmal nicht von selbst übernommen. Es muss dastehen:
   - Builder Nixpacks, Bauen `npm install --include=dev && npm run build`
   - Start `node packages/server/dist/src/index.js`
   - Healthcheck `/api/health`, 120 Sekunden; Neustart bei Fehler, 10 Versuche
   - **Watch Paths leer** (STAGING.md, Abschnitt 2)
6. **Variablen setzen** (unten), dann erst deployen.
7. **Domain:** in Railway `dev.brauweg-spielen.de` als Custom Domain anlegen
   und die Einträge, die Railway nennt, bei STRATO setzen (CNAME, je nach
   Anzeige dazu TXT).
8. **Nachsehen:** `/api/health` antwortet, die Seite fragt nach Name und
   Passwort, und das Startlog meldet Mail und Push als „nur Log“.

## Variablen — nötig

| Name | Bedeutung |
| --- | --- |
| `NODE_ENV` | Betriebsart; wie auf staging die für den Betrieb (`production`) |
| `STAGE` | Stufe. **`staging` eintragen**, ein eigenes `dev` kennt der Server nicht. Fehlt sie, hält er sich für die Produktion |
| `DATABASE_URL` | Verbindung zum Postgres **dieser** Umgebung, als Railway-Verweis |
| `MIGRATE_ON_BOOT` | Migrationen beim Start anwenden; ohne sie bleibt die Datenbank leer |
| `PUBLIC_URL` | Eigene Adresse mit `https://`. Daran hängen Mail-Links, das sichere Cookie und welche Seite sich per WebSocket verbinden darf |
| `STAGING_ZUGANG` | Name und Passwort vor der Webseite, sonst steht Unfertiges offen im Netz. Unter 8 Zeichen Passwort startet der Server nicht |
| `CUP_DEV_PASSWORT` | Kennwort des Cup-Testbereichs. Eigenes setzen, sonst gilt die Vorgabe aus dem Code |

`PORT` und `RAILWAY_ENVIRONMENT_NAME` setzt Railway selbst.

## Variablen — nach Bedarf

| Name | Bedeutung |
| --- | --- |
| `STAFF_EMAILS` | Adressen der Testkonten (alles freigeschaltet) |
| `ADMIN_EMAILS`, `ADMIN_CODE`, `ADMIN_VERTRETUNG` | Aufsicht |
| `INVITE_CODE`, `INVITE_CODE_MAX_USES` | Legt beim Start einen Einladungscode an |
| `FEEDBACK_ZIEL_URL`, `FEEDBACK_ZIEL_TOKEN` | Eingang des Issueboards für den Marienkäfer. Fehlen sie, erscheint er trotzdem und meldet beim Senden einen Fehler |
| `DIAGNOSE_SCHLUESSEL` | Abruf der Feldherr-Mitschnitte ohne Testkonto |
| `UMFANG`, `UMFANG_KALENDER`, `UMFANG_KALENDER_WEB`, `UMFANG_KALENDER_HEUTE` | Welche Spiele und Türchen offen sind. Ohne `UMFANG` läuft alles |
| `CUP_HEUTE`, `CUP_HAUSSPIELER`, `HAUSRUNDEN`, `HAUSSPIELER_TARNEN`, `HAUSSPIELER_TARNEN_IOS` | Cup-Datum und Hausspieler |
| `APP_PARTYKISTE_HAERTE_MAX`, `APP_PARTYKISTE_TRINKMODUS` | Grenzen der Partykiste in der App |
| `PUSH_AUS` | Einzelne Push-Anlässe abschalten; ohne Push-Schlüssel unnötig |
| `SESSION_TTL_DAYS`, `BROWORT_SALZ` | Sitzungsdauer; Mischung des Tagesworts |
| `VITE_KLANG_BASIS`, `VITE_GRAFIKSTIL` | Beim Bauen gelesen: Ablageort der Musik, Grafikstil |

## Muss auf dev aus bleiben — diese Variablen NICHT setzen

| Was | Namen | Dann gilt |
| --- | --- | --- |
| Echter Mailversand | `RESEND_API_KEY` (dann auch `MAIL_FROM` überflüssig) | Mails stehen im Log (Suche: `MAIL`), die Anmeldung verlangt keine Bestätigung |
| Push iOS | `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_KEY`, `APNS_BUNDLE_ID`, `APNS_UMGEBUNG` | nur Log |
| Push Android | `FCM_SERVICE_ACCOUNT` | nur Log |
| Werbe-Zählung | `HERKUNFT_SCHLUESSEL` | Gezählt wird nur in der eigenen Datenbank, abrufen kann es niemand |
| Dashboard und Münz-Codes | `TEAM_SCHLUESSEL` | Testzahlen landen nicht im brotool |
| Echte Zahlungen | keine | Im Server steckt kein Zahlungsanbieter. Kommt einer dazu, gehört sein Schlüssel in diese Liste |

**Anmeldung mit Google und Apple** vorerst weglassen (`GOOGLE_CLIENT_ID`,
`GOOGLE_IOS_CLIENT_ID`, `APPLE_CLIENT_ID`, `APPLE_REDIRECT_URI`,
`APPLE_APP_ID`, `APPLE_DOMAIN_ASSOCIATION`). Beide müssten die dev-Adresse erst eingetragen
bekommen ([ANMELDUNG-ANBIETER.md](ANMELDUNG-ANBIETER.md)); E-Mail mit Passwort
geht ohne. Ebenso die App-Verknüpfung (`APPLE_TEAM_ID`, `APP_BUNDLE_ID`,
`ANDROID_PAKET`, `ANDROID_SHA256`): Keine App kennt die dev-Adresse.

## Was dev nicht kann

- Sich selbst „dev“ nennen: Oberfläche und Feedback sagen „staging“, weil
  `STAGE` so steht. Welche Umgebung es ist, zeigt nur die Adresse.
- Apps und PC-Client laden staging oder die Produktion, nie dev. Der
  PC-Download auf dev führt deshalb zur Staging-Fassung.
- Ein Fix, der direkt nach `staging` geht, kommt nicht von selbst nach `dev`:
  `rueckfluss.yml` bedient nur `main` → `staging`.
