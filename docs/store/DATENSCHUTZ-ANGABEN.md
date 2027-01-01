# Datenschutz-Angaben: Apple „App Privacy" und Google „Data safety"

Stand 24.12.2026 (zuerst 23.09.2026; am 27.10. nachgezogen: Push, Mit
Apple anmelden in der App, Tagesstatistik, Werbekennung, neue Spiele; am
24.12. die Nutzungsanalyse und Mememory-Bilder). Abgeleitet aus dem, was Server und Client
**wirklich speichern** — jede Zeile mit Beleg. Zeilennummern gelten für den
Stand dieses Zweigs; wer sie nach einer Änderung nachschlägt, sucht den
genannten Bezeichner.

Grundsätze, die für beide Formulare gelten:

- **Kein Tracking, keine Werbung, keine Analyse von Dritten.** Eine eigene
  Nutzungsanalyse gibt es, nur nach Einwilligung (Abschnitt unten). Die
  Tagesstatistik des Servers (`stats_tag`, `packages/server/src/statistik.ts`,
  PR #328) zählt nur Summen je Tag und Merkmal, ohne Konto-, Tisch- oder
  Gerätekennung — für Apple keine erhobene Datenart „verknüpft", für Google
  keine Datenerhebung im Sinne des Formulars (anonym, nicht einem Nutzer
  zuordenbar). Sie steht trotzdem in der Datenschutzerklärung. Im Client
  steckt kein SDK dieser Art; die einzige Telemetrie (`aufzeichnung.ts`)
  läuft nur am Feldherr-Tisch (`FeldherrTisch.tsx:774`), und Feldherr steht
  in der App auf „Bald". Der Feedback-Knopf erscheint nur auf staging
  (`FeedbackWidget.tsx:118`).
- **Nichts wird geteilt.** Railway (Server, Datenbank) und Resend (Mails)
  sind Auftragsverarbeiter — für Apple kein „Tracking", für Google kein
  „Sharing" (Dienstleister sind ausgenommen).
- **Verschlüsselt übertragen:** ja, nur HTTPS/WSS (Release-Adresse
  `https://www.brauweg-spielen.de`, `docs/APP-RELEASE.md` Abschnitt 1).
- **Im Gerät** liegt nur das Sitzungstoken (`localStorage`,
  `packages/client/src/laufzeit.ts:70–79`) und Einstellungen der Oberfläche.

---

## Was der Server speichert

| Daten | Wer | Beleg | Pflicht? |
| --- | --- | --- | --- |
| E-Mail-Adresse | Konten mit Mail (nicht Gäste) | `account.email`, `packages/server/src/db/schema.ts:132`; Registrierung `packages/server/src/http/app.ts:330–340` | für ein Konto ja, Gäste nein |
| Passwort (nur argon2id-Prüfwert) | Konten mit Mail | `account.passwordHash`, `schema.ts:134` | wie Mail |
| Anzeigename | alle, auch Gäste | `account.displayName`, `schema.ts:136`; Gast: `app.ts:831–842` | ja |
| Geburtsdatum | Konten mit Mail (Pflicht, ab 18) | `account.birthday`, `schema.ts:228`; `assertValidBirthday`, `packages/server/src/birthday.ts:11,47` | Konto ja, Gast nein |
| Konto-ID | alle | `account.id`, `schema.ts:130` | ja |
| Bindung an Apple (App und Web) bzw. Google (Web; in der iOS-App ab dem Build mit `GoogleAnmeldung.swift`, 21.12.2026, sobald der Server eine iOS-Client-ID hat): Anbieter-Kennung `sub`, E-Mail (bei Apple ggf. Weiterleitungsadresse) | wer sich so anmeldet | `account_identity`; App-Weg `apps/ios/Brauweg/AppleAnmeldung.swift`, Server `auth/apple.ts` (PR #330) | nein |
| Sitzungen (nur Hash, **keine IP, kein Gerät**) | alle | `session`, `schema.ts:346–364` | ja |
| Profilbild | nur wer es **auf der Webseite** hochlädt; in der App aus (`GameSelect.tsx:3410`) | `account.avatar` (data-URL), `schema.ts:207`; ausgeliefert `app.ts:1366` | nein |
| Figurbemalung (Striche, kein Bild) | wer bemalt | `account.figurBemalung`, `schema.ts:223` | nein |
| Partien, Runden, Ergebnisse | alle | `party`, `round_summary`, `party_snapshot`, `schema.ts:901–990` | ja (Spielbetrieb) |
| Statistik, Trophäen, Bestleistungen | alle | `account_game_stat` `schema.ts:366`, `trophy_ledger` `:1033`, `bestleistung` `:1003` | ja |
| Stufe/XP, Tagesaufgaben, Truhen, Spielwährung | alle | `account.xp` `:170`, `quest_progress` `:485`, `chest_claim` `:457`, `coins/gems/broJetons` `:139–164` | ja |
| Besitz und Aussehen (Blätter, Szenen, Kosmetik) | alle | `account_cosmetic` `:568`, `account_avatar` `:587`, `account_game_theme` `:402` | ja |
| Freundschaften, Blockierungen | wer sie anlegt | `friendship` `:1053`, `block` `:1073` | nein |
| Wer mit wem spielte (Absprache-Erkennung) | alle | `pairing_log` `:1092` | ja |
| Clan, Rolle, Clan-Name und -Motto | Clan-Mitglieder | `club` `:639`, `club_member` `:693` | nein |
| Clan-Nachrichten | nur, wo `clanchat` im `UMFANG` steht (in der Zeile für die Produktion nicht). Eine eigene App-Sperre gibt es seit dem 05.12.2026 nicht mehr (`mitChat` in `Clan.tsx`) | `club_message` `:722` | nein |
| Meldungen (Grund + optional Freitext bis 500 Zeichen) | wer meldet | `report` `:1108`; `melden-routen.ts:127` | nein |
| Server-Protokolle (IP, Zeit, Adresse) | alle | Railway-Logs, Aufbewahrung **offen** (rote Lücke in der Datenschutzerklärung) | technisch |
| **Geräte-Token für Push** (Token, Plattform, Zeitpunkte, Bezug zur Sitzung) | wer Mitteilungen erlaubt (iOS seit 13.10.2026, `BRAUWEG_PUSH = YES`) | `geraet_push`; Löschen beim Abmelden (`loescheGeraeteDerSitzung`) und bei der Kontolöschung (`loescheGeraeteDesKontos`, `push/geraete.ts`) | nein (Systemabfrage) |
| Abgeschaltete Mitteilungsarten | wer etwas abschaltet | `push_einstellung` | nein |
| Fortschritt Lernpfad, Browort/Clanwort, Kartenmanufaktur | wer spielt | `lernpfad`, `browort_stand`, `browort_runde`, `clanwort_tag`, `clanwort_runde`, `manufaktur` (Migrationen 0034, 0036, 0037) | ja (Spielbetrieb) |
| Werbekennung (`?q=`) eines Kontos (Gast, seit 18.12.2026 auch Apple, Google, Mail) | nur über einen Werbelink entstandene Konten | `account.herkunft`, nie überschrieben; Summen ohne Personenbezug in `herkunft_zaehler` (`src/herkunft.ts`, Spalten `gastkonten` und `direktkonten`); bei Löschung `null` | — |
| Letzter aktiver Tag (nur Datum) | alle angemeldeten | `account.zuletztAktiv`, nur für die Tageszahl „aktive Konten" | technisch |
| **Nutzungsanalyse:** zufällige Gerätekennung, Sitzung, Zeitpunkt, Ansicht, Knopf (Beschriftung), Trichterschritt, geöffnetes Spiel, Plattform, Quelle; angemeldet auch die Konto-ID | **nur nach „Zulassen"** im Banner | `analyse_ereignis` (Migration 0058), `packages/server/src/analyse.ts`; 90 Tage (`AUFBEWAHRUNG_TAGE`), weg bei Widerruf und Kontolöschung | nein |
| Eingereichte Mememory-Bilder (auf 320 px zugeschnitten) samt Titel | wer im Vorschlagskasten einreicht | `mememory_motiv`, `eingereichtVon`; bei Kontolöschung bleibt ein Bild stehen (die Kontozeile wird anonymisiert, nicht gelöscht). Töne lädt nur die Aufsicht hoch | nein |
| Beitrittsanfragen an Tischen | wer anfragt | `tisch_anfrage` (Migration 0033), verschwindet nach Antwort | nein |

Nicht erhoben: Standort, Kontakte, Kamerabilder (die Kamera liest nur den
QR-Code von BroRemote), Fotos außer den Mememory-Bildern oben, Telefonnummer,
Anschrift, Zahlungsdaten (keine Käufe in der App), Werbe-ID,
Absturzberichte.

---

## ⚠ Neu ab dem nächsten Release: Nutzungsanalyse mit Einwilligung (11.12.2026)

Seit dem Tracking-Zweig vom 11.12.2026 (`docs/TRACKING.md`) schreibt die App
**nach „Zulassen“ im Einwilligungsbanner** Bildschirme, Knopfdrücke, Trichterschritte
und geöffnete Spiele mit einer zufälligen Gerätekennung in die eigene Datenbank
(`analyse_ereignis`, 90 Tage). Kein Dritter, keine Werbung. Am 24.12.2026 am
Code geprüft: Ohne „ja“ entsteht weder Kennung noch Sendung (`analyseNotiere`
in `packages/client/src/analyse.ts`), gelöscht wird stündlich, was älter als
90 Tage ist (`analyseAufraeumen`), und es gibt keinen Empfänger außer dem
eigenen Server.

**Die Tabellen unten enthalten das schon** (seit dem 24.12.2026):

- **Apple:** *Produktinteraktion* und *Geräte-ID* zusätzlich mit dem Zweck
  **Analyse** (verknüpft: ja, Tracking: **nein** — es geht an niemanden
  außerhalb, also kein „Tracking“ im Sinne von Apple, und kein ATT-Dialog).
- **Google:** *App-Interaktionen* und *Geräte- oder sonstige IDs* zusätzlich
  mit dem Zweck **Analysen**; die Analyse ist freiwillig, nichts wird geteilt.

Sie gelten für den **nächsten** Release. In der Produktion (`main`, Stand
07.12.2026, App 1.3) gibt es die Analyse noch nicht; wer nur für 1.3 etwas
nachträgt, lässt den Zweck „Analyse“ weg.

**Das Privacy Manifest** (`apps/ios/Ressourcen/PrivacyInfo.xcprivacy`) nennt
seit dem 24.12.2026 für beide Typen zusätzlich
`NSPrivacyCollectedDataTypePurposeAnalytics`. `packages/server/test/app-ios.test.ts`
vergleicht Typen **und Zwecke** mit der Apple-Tabelle unten; wer dort einen
Zweck ändert, ändert ihn auch im Manifest.

## ⚠ Mememory: Bilder aus der Galerie

Steht Mememory in der App offen (Türchen 11 im Dezember-Kalender), lädt der
Vorschlagskasten dort Bilder aus der Galerie hoch
(`minispiele/mememory/Vorschlagskasten.tsx`, `POST /api/mememory/vorschlaege`),
mit dem Konto verknüpft. Eine App-Sperre wie beim Profilbild gibt es nicht.

- **Apple:** Dann ist *Fotos oder Videos* mit **ja** anzugeben (verknüpft ja,
  Tracking nein, App-Funktionalität) und im Privacy Manifest nachzutragen.
  Dort fehlt der Typ, und der Test hält Tabelle und Manifest gleich; deshalb
  steht in der Zeile unten noch „nein“ mit diesem Vorbehalt.
- **Google:** bleibt „nein“. Die Android-Hülle öffnet keine Dateiauswahl (kein
  `onShowFileChooser` in `apps/android`). Wer sie einbaut, ändert die Antwort.

---

## Apple „App Privacy"

App Store Connect → App → *App-Datenschutz*. Frage „Erheben Sie Daten?":
**Ja.** Für jeden Typ unten: **verknüpft mit der Identität: ja**, **Tracking:
nein**. Der Zweck steht je Zeile: überall **App-Funktionalität**, bei zwei
Typen zusätzlich **Analyse** (die eigene, mit Einwilligung). Nie Werbung, nie
Personalisierung.

| Apple-Kategorie → Typ | Erhoben | Zweck | Warum dieser Typ |
| --- | --- | --- | --- |
| Kontaktinformationen → **E-Mail-Adresse** | ja | App-Funktionalität | Anmeldung, Bestätigung, Passwort zurücksetzen |
| Kennungen → **Nutzer-ID** | ja | App-Funktionalität | Apple zählt „Screen Name, Handle, Account-ID" hierzu — also Anzeigename **und** Konto-ID. **Nicht** unter „Name": der Anzeigename ist ein Spielername, kein Vor-/Nachname. |
| Sonstige Daten → **Andere Datentypen** | ja | App-Funktionalität | Geburtsdatum. Apple nennt es in keiner Kategorie; „Other Data" ist der ehrliche Ort. |
| Nutzerinhalte → **Gameplay-Inhalt** | ja | App-Funktionalität | Partien, Spielstände, Mitspielersuche (Apple: „saved games, multiplayer matching or gameplay logic") |
| Nutzerinhalte → **Andere Nutzerinhalte** | ja | App-Funktionalität | Clan-Name und -Motto, Figurbemalung, Meldetext |
| Nutzungsdaten → **Produktinteraktion** | ja | App-Funktionalität **und Analyse** | Tagesaufgaben-Fortschritt, Stufe/XP, Lernpfad-/Browort-Fortschritt — vorsichtshalber; Apple zählt „saved place in a game" dazu. Dazu nach Einwilligung Ansichten, Knöpfe und geöffnete Spiele (`analyse_ereignis`) |
| Nutzerinhalte → Fotos oder Videos | **nein** — aber **ja**, solange Mememory in der App offen ist | — (dann App-Funktionalität) | Das Profilbild lässt sich in der App nicht hochladen (`GameSelect.tsx`, `ProfilBild`), Mememory-Bilder schon, siehe ⚠ oben. |
| Kennungen → **Geräte-ID** | **ja** | App-Funktionalität **und Analyse** | Zweierlei: das APNs-Token am Konto (App-Funktionalität) und nach Einwilligung die zufällige Kennung der Nutzungsanalyse (Analyse). Beides ist keine Werbe-ID. Seit der Analyse ist die Angabe nicht mehr nur ein Vorschlag. |
| Kontaktinformationen → E-Mail-Adresse | (wie oben) | (wie oben) | Gilt auch für „Mit Apple anmelden": Apple liefert die Adresse oder eine Weiterleitungsadresse. Kein eigener Eintrag nötig. |
| Diagnose | **nein** | — | siehe Grundsätze. Die Analyse kennt zwar die Art `fehler`, der Client schickt sie aber nicht. |
| Standort, Kontakte, Käufe, Finanzdaten, Gesundheit, Browserverlauf, Suchverlauf | **nein** | — | |

Die Spielersuche (Freunde → Suchen, `app.ts:1603`) schickt den Suchtext an
den Server und speichert ihn nicht — für Apple kein „Suchverlauf".

---

## Google „Data safety"

Play Console → *App-Inhalte → Datensicherheit*.

**Allgemein**

| Frage | Antwort |
| --- | --- |
| Erhebt oder teilt die App Nutzerdaten? | **Ja** |
| Werden alle Daten bei der Übertragung verschlüsselt? | **Ja** |
| Können Nutzer die Löschung ihrer Daten beantragen? | **Ja** — in der App (Profil → ganz unten → Konto löschen) und im Web |
| Web-Link zur Kontolöschung | **`https://www.brauweg-spielen.de/konto-loeschen`** (neu mit diesem Zweig) |
| Teilen Sie Daten mit Dritten? | **Nein** (nur Auftragsverarbeiter) |

**Datentypen** — alle **erhoben: ja, geteilt: nein, nicht vergänglich**
(außer wo vermerkt), Zweck **App-Funktionalität** und **Kontoverwaltung**, bei
zwei Typen zusätzlich **Analysen** (steht in der Zeile):

| Google-Kategorie → Typ | Pflicht/optional | Anmerkung |
| --- | --- | --- |
| Personenbezogene Daten → **Name** | Pflicht | Google zählt Spitznamen dazu — der Anzeigename |
| Personenbezogene Daten → **E-Mail-Adresse** | **optional** | Gäste spielen ohne |
| Personenbezogene Daten → **Nutzer-IDs** | Pflicht | Konto-ID |
| Personenbezogene Daten → **Sonstige Informationen** | optional | Geburtsdatum (Google nennt es dort ausdrücklich) |
| App-Aktivitäten → **App-Interaktionen** | Pflicht | Tagesaufgaben, Stufe/XP. Zusätzlicher Zweck **Analysen**: Ansichten, Knöpfe, geöffnete Spiele, nur nach Einwilligung. Das Formular kennt je Typ nur eine Antwort; weil Aufgaben und Stufe ohne Wahl gespeichert werden, bleibt es bei „Pflicht" |
| App-Aktivitäten → **Sonstige Aktionen** | Pflicht | Spielverlauf, Ergebnisse, Trophäen |
| App-Aktivitäten → **Sonstige von Nutzern erstellte Inhalte** | optional | Clan-Name/-Motto, Figurbemalung, Meldetext |
| App-Aktivitäten → **In-App-Suchverlauf** | optional, **vergänglich** | Spielersuche; nicht gespeichert |
| Fotos und Videos → Fotos | **nein** | kein Profilbild-Upload in der App, und die Android-Hülle öffnet keine Dateiauswahl (Mememory, ⚠ oben) |
| Nachrichten → Sonstige In-App-Nachrichten | **nein** | kein Clan-Chat, solange `clanchat` nicht im `UMFANG` steht. **Steht es dort: ja** |
| App-Info und -Leistung | **nein** | |
| Geräte- oder sonstige IDs | **ja**, optional | Zufällige Kennung der Nutzungsanalyse, Zweck **Analysen**, nur nach Einwilligung; dazu das Firebase-Token für Mitteilungen, Zweck App-Funktionalität (erst, wenn Push auf Android an ist) |
| Standort, Finanzen, Kontakte, Gesundheit, Dateien, Kalender, Audio | **nein** | |

Keine Sicherung des App-Speichers (`allowBackup=false`, `docs/APP-RELEASE.md` 4.4).

---

## Konto löschen — wo und was

**In der App:** Profil-Tab → ganz unten → **Konto löschen**
(`packages/client/src/screens/GameSelect.tsx`, Route `DELETE /api/me`,
`app.ts:1546`). Bestätigt wird mit Passwort, ohne Passwort per Code aus der
Mail (nur Google/Apple, `/api/me/loeschcode`), als Gast mit dem Wort
LÖSCHEN (in der englischen Oberfläche DELETE; `auth/loeschen.ts`).

**Ohne App:** `https://www.brauweg-spielen.de/konto-loeschen` — neu mit
diesem Zweig. Die Seite liegt als
`packages/client/public/rechtliches/konto-loeschen.html` neben den
Rechtstexten, die Route `/konto-loeschen` steht in `app.ts` vor dem
`setNotFoundHandler` (ohne sie bekäme die Adresse die index.html der App).
Sie nennt App und Anbieter, beide Wege (App, Browser mit Anmeldung), den Weg
per Mail an den Support, was gelöscht wird und was ohne Personenbezug bleibt.
Geprüft in `packages/server/test/konto-loeschen-web.test.ts`.

**Was die Löschung tut** (`anonymizeAccount`, `packages/server/src/auth/service.ts:703`):
Mail, Passwort, Bestätigung, Geburtsdatum weg; Anzeigename wird
`geloescht-<8 Zeichen>`; **Profilbild und Figurbemalung weg (neu mit diesem
Zweig — vorher blieben sie stehen, und `/api/avatars/:id` lieferte das Foto
eines gelöschten Kontos weiter aus)**; Google/Apple-Bindungen gelöscht; alle
Sitzungen widerrufen; Clan verlassen (`releaseClubMemberships`); seit dem
23.09.2026 (Robin, CHECKLISTE C5) auch Freundschaften, Blockierungen in beide
Richtungen, eigene Clan-Nachrichten und Beitrittsanfragen.

**Was bleibt** (ohne Personenbezug, an der anonymisierten Zeile): Partien,
Statistik, Trophäen, Währung; **außerdem** Meldungen gegen das Konto, für die
Moderation. So steht es auch auf der Löschseite.

---

## Datenschutzerklärung — Entwurf vom 27.10.2026 (Robin gibt frei)

Die Vorschläge 1–5, 7 und 8 unten sind seit dem 27.10.2026 **als Entwurf in
`packages/client/public/rechtliches/datenschutz.html` eingearbeitet**, dazu
die Tagesstatistik, die Werbekennung, die neuen Spiele und Apple/Google als
Empfänger. Die roten Lücken (Name, Anschrift, Support-Adresse,
Datenbankanbieter, Regionen, Protokoll-Aufbewahrung, Datum) sind bewusst
offen. Vor der Veröffentlichung: Robin liest gegen, idealerweise jemand mit
juristischer Ausbildung.

Ursprünglich (23.09.2026) war die Erklärung nicht angefasst. Beim Abgleich mit dem Code und den Store-Angaben
fällt auf, was vor der Einreichung nachgezogen werden sollte:

1. **Gastkonten fehlen.** Ein Gast hat nur Anzeigenamen und Spielstand,
   keine Mail, kein Geburtsdatum (`gastSeit`, `schema.ts:271`). Vorschlag
   für Abschnitt 2: „Ohne Konto (als Gast): nur der gewählte Anzeigename und
   was du spielst. Verlierst du die Sitzung, kommst du nicht wieder hinein;
   du kannst das Gastkonto jederzeit mit Mail und Passwort sichern."
2. **Einladungscode ist nicht mehr Pflicht** (`registerSchema`, `app.ts:336–337`:
   „Seit der Oeffnung optional"). Die Zeile kann bleiben, sollte aber
   „falls angegeben" sagen.
3. **Löschung:** „Zur Bestätigung wird das Passwort erneut abgefragt" gilt
   nur noch für Konten mit Passwort (Code per Mail, Wort LÖSCHEN für Gäste,
   in der englischen Oberfläche DELETE).
   Die Liste des Gelöschten um **Profilbild und Figurbemalung** ergänzen, und
   den Link `/konto-loeschen` nennen.
4. **Melden und Blockieren fehlen.** Vorschlag: „Meldest du einen Spieler,
   speichern wir Grund, optionalen Text, dich und den Gemeldeten und schicken
   die Meldung an das Betreiberteam (Art. 6 Abs. 1 lit. f DSGVO — Schutz der
   Mitspieler). Blockierst du jemanden, speichern wir das Paar."
5. **Cookies/App:** In der App gibt es kein Cookie, sondern ein
   Sitzungstoken im Gerätespeicher der App. Ein Satz dazu in Abschnitt 3.
6. **Mindestalter:** erledigt (23.09.2026) — Abschnitt 7 und die Tabelle in
   Abschnitt 2 sagen „18 Jahre", passend zu `MIN_AGE = 18`.
7. **Anmeldung mit Google/Apple** (nur Webseite) fehlt als Empfänger/Weg —
   gehört in Abschnitt 2 und 4, sobald die Webseite es anbietet.
8. **Push** — erst, wenn es gebaut ist: Geräte-Token, Apple (APNs) bzw.
   Google (Firebase) als Empfänger.
