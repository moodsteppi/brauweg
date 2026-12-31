# Tracking — Trichter und Wege (seit dem 11.12.2026)

Robins Frage: „Wie viele Klicks brauchen sie, bis sie spielen? Konto etc.
Wollen ja richtig optimieren.“ Entscheidung: **Stufe 1 für alle, die
ablehnen; Stufe 2 für den Rest.** Beide schreiben in die eigene Datenbank,
es gibt keinen Dritten (kein PostHog, kein Google Analytics).

## Stufe 1 — für alle, ohne Einwilligung

Tagessummen in `stats_tag` (wie bisher, `src/statistik.ts`). In den Spalten
stehen nur Konstanten, nie Kennungen, Adressen oder freie Texte.

| Metrik | Dimensionen | Woher |
| --- | --- | --- |
| `besuch` | `modus` = Plattform, `ergebnis` = **Herkunftstopf** | `meldeBesuch` (Client) |
| `trichter` | `modus` = Schritt | `meldeSchritt` (Client), je Seitenaufruf einmal |
| `weg_bis_spiel` | `spiel`, `modus` = Klickstufe, `ergebnis` = Zeitstufe | erstes `meldeSpiel` je Seitenaufruf |
| `anmelde_huerde` | `modus` = Vorgang, `ergebnis` = Fehlercode | `huerdeZaehlen` im Fehlerhandler (`http/app.ts`) |
| `mail_bestaetigt` | — | `verifyEmail` (`auth/service.ts`) |
| `app_installiert` | `modus` = ios / android | erster Start einer frisch installierten App (`meldeInstallation`) |

- **Herkunftstopf** (`QUELLEN` in `http/statistik-routen.ts`, Client
  `herkunft-topf.ts`): aus `document.referrer` nur die Gruppe (`google`,
  `instagram`, `eigene`, `flyer`, …). Ein neuer Topf braucht eine Zeile auf
  **beiden** Seiten; fehlt er beim Server, fällt der Besuch ganz weg.
- **Schritte** (`TRICHTER_SCHRITTE`): `anmeldung_gezeigt`, `gast_gewaehlt`,
  `registrieren_gewaehlt`, `anbieter_nachfrage` (seit 15.12.: Apple/Google
  fragt Name und Geburtsdatum), `anbieter_gewaehlt`, `registriert`,
  `hub_erreicht`, `spiel_geoeffnet`, `am_tisch`.
- **Stufen**: Klicks `1-2 | 3-5 | 6-10 | 11-20 | 21+`, Zeit `0-10s | 11-30s |
  31-60s | 1-3min | 3-10min | 10min+`. Gezählt werden `pointerdown` vom Start
  bis zum ersten geöffneten Spiel, nur im Arbeitsspeicher.
- **App-Downloads** (seit dem 11.12.2026): App Store Connect liefert sie
  erst am Folgetag (bro-server, Meldungen im brotool). Direkt zählt der
  Client: Beim ersten Start legt er `brauweg:app-installiert` ab und meldet
  `installation`. Wer schon eine Sitzung hat, ist Bestand, der per Update
  kommt, und zählt nicht. Gezählt wird also „installiert **und** geöffnet“ —
  wer lädt und nie öffnet, fehlt; eine Neuinstallation zählt wieder.
  Herkunft hat ein Download nicht: Der App Store gibt keinen Verweis mit.
- **Grenze:** Die Zahlen sind Seitenaufrufe, keine Menschen. Wer neu lädt,
  zählt neu; wer die Anmeldung sieht, sich anmeldet und neu lädt, steht
  zweimal als `anmeldung_gezeigt` drin. Für Verhältnisse reicht das, für
  „wie viele Personen“ nicht — dafür ist Stufe 2 da.

## Stufe 2 — nur mit Einwilligung

- **Banner** `EinwilligungsBanner.tsx`, unten, ohne Sperre, Ablehnen und
  Zulassen gleich groß. Ohne Antwort läuft nur Stufe 1. Die Wahl liegt unter
  `brauweg:analyse-wahl` (mit Fassung `WAHL_FASSUNG` — wer den Bannertext
  wesentlich ändert, erhöht sie, dann wird neu gefragt). In der App erst,
  wenn der Server die Nutzungsanalyse zusagt (`analyse` in `/api/health`):
  Eine neue App läuft bis zum Update-Tag gegen die alte Produktion, und deren
  Datenschutztext kennt den Abschnitt noch nicht.
- **Client** `analyse.ts`: erst bei „ja“ eine Zufallskennung
  `brauweg:analyse-geraet`; je Seitenaufruf eine Sitzung. Erfasst werden
  `ansicht` (Auth-Modus, App-Schirm), `klick` (Knopf über `data-analyse="…"`,
  sonst `aria-label`/`title`/Text, gekürzt auf 40), `schritt`, `spiel`.
  Nie: Felder, `[data-analyse-aus]`, Chat, Namen, Züge. Gesendet alle 10 s
  und beim Verstecken der Seite (`keepalive`), höchstens 50 je Sendung.
- **Server** `analyse.ts` / `http/analyse-routen.ts`, Tabelle
  `analyse_ereignis` (Migration 0058). Teamkonten werden nicht gespeichert.
  Angemeldet → `account_id` dabei. Aufräumen stündlich, **90 Tage**.
- **Widerruf**: „Datenschutz-Einstellungen“ unter Rechtliches (Anmeldung und
  Hub) holt das Banner zurück; „Ablehnen“ nach „Zulassen“ löscht die Kennung
  und ruft `POST /api/analyse/widerruf` (löscht alles zur Kennung).
  Kontolöschen (`anonymizeAccount`) löscht die Zeilen des Kontos.

## Auswertung

- **In der App:** `/?analyse` für Konten mit `isStaff` — Stufe-1-Trichter mit
  Anteilen, Herkunft, Klick-/Zeitstufen, Hürden; Stufe-2-Mediane, Knöpfe,
  Ansichten, letzte Sitzungen mit Einzelweg.
- **Schnittstelle:** `GET /api/analyse/uebersicht?tage=1..90` und
  `GET /api/analyse/sitzung/:id`, beide hinter `requireAufsicht`
  (Staff-Sitzung oder `x-diagnose-schluessel`).
- Das brotool (Tab „Spielen“) sieht die neuen Stufe-1-Metriken über
  `/api/team/statistik` mit, sobald es sie anzeigt.

## Offen

- Das Merkzeichen `brauweg:app-installiert` ist ein Zugriff auf den
  Gerätespeicher ohne Einwilligung (§ 25 TDDDG). Es trägt keine Kennung,
  dient aber nur der Statistik — rechtlich der wackeligste Punkt hier. Fällt
  es weg, bleibt als Ersatz nur „App-Start ohne Sitzung“ (ungenauer:
  Abgemeldete zählen mit).
- Herkunft der Downloads: iOS nur über Kampagnen-Links (`ct=`) in App
  Store Connect; Android über die Play Install Referrer API in der Hülle
  (noch nicht gebaut).

- Prod bekommt das erst mit dem nächsten App-Release (Regel 8). Vorher die
  Store-Angaben anpassen: `docs/store/DATENSCHUTZ-ANGABEN.md`, Abschnitt ⚠.
- Datenschutztext ist ein Entwurf (Abschnitt „Nutzungsanalyse mit deiner
  Einwilligung“) — Robin gibt frei.
- Knöpfe ohne sprechenden Text (nur Symbol, kein `aria-label`) fehlen in der
  Knopfliste. Wichtige Knöpfe bei Bedarf mit `data-analyse="…"` benennen.
