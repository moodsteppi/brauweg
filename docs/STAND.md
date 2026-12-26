# Stand der Arbeit

Übergabe für eine neue Sitzung. **Der Kopf bis einschließlich „Stand am
27. November 2026" ist an diesem Tag neu geschrieben** — aus der
Spielregistrierung, der Zweighistorie und der Liste der Pull Requests, nicht
aus der Erinnerung. Alles darunter trägt sein eigenes Datum und ist seither
nicht nachgeprüft: Es beschreibt, wie etwas gebaut wurde und warum, nicht
unbedingt, wie es heute aussieht.

---

## Wo das Projekt steht

Das Projekt heißt seit dem 02.11.2026 nach außen **BroweGGames** (#346–#348);
Repository, Pakete (`@brauweg/…`) und die Adresse
**www.brauweg-spielen.de** heißen weiter Brauweg. Die Apple-Anmeldung kennt
seit #356 eine Rückkehradresse je Domain, als Vorbereitung für
`broweggames.de` — ob der Umzug vollzogen ist, steht nicht im Repository.

**Sechzehn Spiele haben ein Modul** (`packages/server/src/games/registry.ts`):
Doppelkopf, Zauberer, Cambio, Feldherr, Skat, Mememory, Poker, Filler (in der
Oberfläche „Farbduell"), Eiland, Tafelrunde, Golf, Partykiste, BroCooked,
BroChess, DreckBro und Würfelglanz. Auf der Webseite sind fünfzehn davon
spielbar; **Würfelglanz gibt es nur in der iOS-App** (`nurIos` in der Meta).
In der App ist die Auswahl enger: spielbar sind dort Doppelkopf, Skat,
Farbduell, BroChess, DreckBro und Würfelglanz, alle anderen stehen auf
„Bald". Maßgeblich ist die Tabelle `FREIGABE` in derselben Datei — ein Spiel
wechselt mit einer Zeile dort die Plattform, ohne neuen App-Build.

**Bauernskat** kam am 04.12.2026 für Türchen 23 dazu (`packages/game-bauernskat`):
Skat zu zweit ohne Reizen, je acht Stapel (verdeckt + offen darauf), Vorhand
sagt nach ihren ersten vier offenen Karten Farbe oder Grand an, bedient wird
aus den offenen Karten, freigelegte Karten drehen sich erst nach dem ganzen
Stich um. Gewertet wird der Skat-Spielwert (Grundwert × (1 + Schneider +
Schwarz)) für die Seite mit über 60 Augen, bei 60:60 verliert der Ansager; eine
Partie hat sechs Runden (`suggestedRounds` beginnt deshalb mit 6 — die
Schnellpartie nimmt die erste Zahl). Die Regeln stammen aus dem bestehenden
Lernclub-Quiz (`server/src/quizpfade.ts`). Der Bot sucht wie beim Skat per
PIMC; `legalActions` ist vollständig, der Client baut nichts selbst. Weil die
Pakete alphabetisch gebaut werden (`game-bauernskat` vor `game-skat`), stehen
Karten- und Stichregeln als Kopie in `src/karten.ts` — ein Import aus
`@brauweg/game-skat` bräche den Bau im frischen Klon. In App und Webseite
`spielbar`; die Kennung stand schon als Vorschau in der Produktionszeile.
Der Tisch ist die Bauernstube im Kartentisch-Kit (`docs/ASSETS-KARTENTISCH.md`).

Dazu kommen **Spiele ohne Modul**, die an der Tischschicht vorbeilaufen und
deshalb in keiner Zählung der Registrierung auftauchen: der Runner
(Pro-Subway), die Kartenmanufaktur, Browort und Clanwort, Flying Bro, BroRemote
mit Bro Building Battle und Artillerie sowie Bro Ice Clash. Was sie sind und
wo ihre Unterlagen liegen, steht im nächsten Abschnitt.

Der Deploy hängt an `main`: Was dorthin gemerged wird, ist nach etwa zwei
Minuten live. `main` wird nur noch per Release-PR aus `staging` bedient
(`ARBEITSREGELN.md`, Regel 1).

Der dev-Weg (Aufgaben → `dev`, gebündelt → `staging`) ist seit dem 26.12.2026
vorbereitet, aber noch **nicht eingeschaltet**: Die Umgebung fehlt noch
([dev-umgebung.md](dev-umgebung.md)). Bis dahin gilt `staging`.

### Stand am 27. November 2026

**Zweige.** `main` steht seit dem **10.11.2026** auf dem Release #399.
`staging` ist **57 Commits voraus** (die Pull Requests #401 bis #426), und
`main` ist Vorfahre von `staging` — der Rückfluss ist also sauber, ein Release
konfligiert nicht. Releases seit Ende September: #274 (26.09.), #311 (21.10.),
#321 (23.10.), #344 (27.10.), #354 (03.11.), #399 (10.11.).

**Nur auf `staging`, noch nicht auf `main`:**

- **BroChess-Spezialmodi** — Knopf „Spezial-Modi" samt Secret Dame sichtbar
  (#405), dazu Drei-Schach (#406), Chess960 (#407), King of the Hill (#408)
  und Nebelschach (#409).
- **Farbduell** — automatisches Ende, sobald kein Feld mehr umkämpft ist,
  Regel im Server (#410) und Animation (#411); **EXTREME zu viert** als
  1v1v1v1 mit Regeln (#413), Bildschirm und eigenem Tisch mit Bots (#414)
  sowie Online-Suche mit Wahl zwischen 1v1 und 1v1v1v1 (#418).
- **Hausrunden** (Tom, 24.11.) — der Server hält offene Doppelkopf-Tische mit
  Hausspielern bereit, die nach einer Minute nachrücken (#415–#417,
  Migration `0046`). Ein Hausspieler ist ein Konto mit Namen, am Tisch aber
  immer ein Bot und bekommt nie Trophäen. Das Tarnen ist auf `staging` an und
  in der Produktion aus; für die iOS-App gibt es einen eigenen Schalter. Die
  Begründung steht im Kopf von `packages/server/src/hausrunden.ts`.
- **Aktionscodes** für den Adventskalender — ein Code für alle, je Konto
  einmal, Münzen und Skins (#412, Migration `0045`).
- **Freund einladen per Push** und verdeckte Bot-Vertretung für Admins (#419).
- **BroRemote Artillerie 3** — Arena, Handysteuerung und Spielauswahl (#401);
  Entwurf und Regelkern (#396, #397) sind schon auf `main`.
- **Bro Ice Clash** — Online-Eisarena für vier Plätze unter `/ice-clash`
  (#420), seit dem Gesamtstand von heute mit gleichzeitigen Planungszügen,
  Hochkant-Arena und Emotes (`docs/BRO-ICE-CLASH.md`).
- **Würfelglanz** — das sechzehnte Modul, Solo und Mehrspieler, nur iOS
  (#424, #425; `docs/WUERFELGLANZ.md`).
- **Verpflichtende App-Store-Aktualisierung** in der iOS-Hülle (#421). Sie
  wirkt erst, wenn sie einmal als gewöhnliches Update ausgeliefert ist —
  ältere installierte Apps lassen sich damit nicht nachträglich sperren
  (`docs/APP-PFLICHTUPDATE.md`).
- **App-Gesamtstand vom 27.11.** (#424) — führt mehrere bis dahin nur lokal
  liegende Arbeitsstände zusammen: Startanimation mit dem Logo
  (`docs/STARTANIMATION.md`), neue Navigation und Sammlung nach Spiel und
  Ausstattung, Trophäenpfad mit zwei Panoramen, Homescreen-Kacheln,
  Social-Links, BroRemote-Menüs und eine Browort-Bibliothek mit 3000 Wörtern.
  Danach noch grüne Bildicons im Hub (#426).
- Die CSP-Korrektur für eingebettete Schriften (#404).

**Was seit Ende September dazugekommen ist und hier bisher fehlte.** Bis zu
diesem Tag kannte dieses Dokument elf Spiele und keinen der folgenden Punkte.
Sie stehen hier nur als Wegweiser; die Einzelheiten liegen in den genannten
Dateien.

- **Neues Hub „Nachtblau & Gold"** (#276–#283, 26./27.09.), seit #278 der
  Standard; das alte Hub ist seit #324 entfernt. Trophäenweg mit Belohnungen
  am Server (#280). Regeln dazu in `docs/DESIGN.md`.
- **Partykiste, BroCooked, BroChess, DreckBro** als Module (BroCooked seit dem
  22.09., BroChess seit dem 25.09., DreckBro seit dem 04.11. mit #384).
  BroChess hat seit dem 22.10. Schachuhr, Vorab-Zug und Zugliste.
- **iOS-App V1** (14.10.) mit Spielauswahl, Beitritt mit Zusage und Push;
  Anleitung in `docs/APP-RELEASE.md`, Unterlagen zum Store in
  `docs/APPSTORE.md` und `docs/release/`. Im Projekt steht die Version 1.0;
  der Pull Request für 1.1 (#349) ist offen. Android liegt unter
  `apps/android` mit eigenem Workflow.
- **Doppelkopf lernen** — Lernpfad und Lernserie, nur in der iOS-App
  (17.10., `docs/LERNPFAD.md`).
- **Browort und Clanwort** (23.10.) — Tageswort mit Serie und Clan-Auslosung.
- **Kartenmanufaktur** (ab 23.10.) — ein Idle-Spiel, nur in der App, mit
  eigenem Kern `packages/manufaktur-kern`
  (`docs/SPEZIFIKATION-KARTENMANUFAKTUR.md`).
- **Spielabstimmung je Konto, Wischen zwischen den Reitern**
  (26.10., `docs/APP-ABSTIMMUNG-NAVIGATION.md`).
- **Tracking Stufe 0** — serverseitige Tagesstatistik ohne Einwilligung
  (#328), dazu die **Team-Schnittstelle** für das brotool-Dashboard und
  **Münz-Codes** (#341, `docs/TEAM-SCHNITTSTELLE.md`).
- **Zugangsschutz für `staging`** (#340, `docs/STAGING.md`) und
  **Apple-Anmeldung** in der App (#330).
- **Truhen** mit eigenen 3D-Modellen und Öffnungsanimationen (27.10.).
- **Sprachen** (06.11., #366 und folgende): Deutsch und Englisch je als Datei
  unter `packages/client/src/i18n/`, Erkennung, Schalter im Profil, eine Probe
  auf fehlende Schlüssel. Übersetzt sind der Hub und die Spiele, die es an
  dem Tag gab; Push und Mail gehen in der Sprache des Spielers hinaus (#374).
  Für DreckBro und Würfelglanz liegt keine eigene Sprachdatei vor, und
  `regeln-golf.ts` gibt es nur auf Deutsch — ob das Lücken sind oder die
  Texte an anderer Stelle stehen, ist hier nicht geprüft.
- **Flying Bro** (06./07.11.) — Physik-Wurfspiel für eine Person, Kern in
  `packages/flyingbro-kern`, Server mit Fortschritt und Ingame-Shop
  (`docs/SPEZIFIKATION-FLYINGBRO.md`). Braucht WebAssembly, deshalb erlaubt
  die CSP seit #389 `wasm-unsafe-eval`.
- **Farbduell Extreme** (#364, #367) mit Messreihen zu Fairness und
  Anfängervorteil (#365, #375, #380, #393) und dem Ausgleich als Regel (#383).
- **BroRemote** (ab 10.11.) — das Handy als Controller, Kern in
  `packages/broremote-kern`, darunter **Bro Building Battle**
  (`packages/building-kern`) und **Artillerie** (`docs/BROREMOTE.md`,
  `docs/BRO-BUILDING-BATTLE.md`, `docs/BROREMOTE-ARTILLERIE.md`).
- **Werbung** (19.–21.10.) — Konzepte, Drehbücher und Schnitte für drei
  Anzeigen samt Testplan unter `docs/werbung/`.

**Offene Pull Requests** (sechs, alle gegen `staging`). Nachgesehen ist, ob
der Inhalt inzwischen auf anderem Weg angekommen ist; geschlossen wurde hier
nichts.

| PR | Thema | Befund |
| --- | --- | --- |
| #385 | Flying Bro: Spielbildschirm | überholt — #387 hat genau diesen Zweig übernommen |
| #349 | iOS: Versionsnummer 1.1 | eine Datei, 127 Commits hinter `staging`; Toms Entscheidung |
| #225 | Profil-Tab-Test färbt den nächsten rot | gegenüber der Basis keine geänderte Datei mehr |
| #137 | CI-Wächter: `main` muss Vorfahre sein | überholt — der Job „Rückfluss" steht in `ci.yml` |
| #125 | Suche: wer im Tischbau nachfragt, sucht noch | überholt — `imBau` ist seit dem 07.09. im Stand unten beschrieben |
| #58 | Tafelrunde: Zeitraffer ×2, 14 Startleben | überholt — beides steht in `regeln.ts`; der Zweig liegt auf der alten Historie und darf so nicht gemerged werden |

**Tafelrunde ist am 27./28.11.2026 neu gebaut** (PRs #429 bis #432 und das
Entfernen des alten Bildschirms). Oberfläche nur noch
`packages/client/src/screens/TafelrundeNeu.tsx` und
`minispiele/tafelrunde/neu/`. Figuren je Einheit (Pinguin-Helden und Freunde,
`docs/ASSETS-TAFELRUNDE-NEU.md`). Fähigkeiten mit Mana und Markeneffekte im
Regelkern (`docs/TAFELRUNDE-FAEHIGKEITEN.md`). Kein Neuwürfeln und kein
Aufstieg mehr: Die Feldplätze folgen der Runde (2 bis 7), Preise 2/3/4. Jede
Einheit zählt für eine Marke nur einmal. Seit dem 28.11. sucht „Mitspieler
suchen“ Tische zu viert statt zu acht (`suchSitze` in der Meta), die Rüstphase
zeigt den nächsten Gegner (`naechsterGegner` in der eigenen Sicht), und im
Kampf schauen die Figuren nach links oder rechts zu ihrem Ziel (gespiegelt,
die Bildfolgen haben nur eine Richtung). Seit dem 28.11. (zweiter Schritt)
verschmelzen zwei Kopien statt drei (vier für drei Sterne), die Startleben
stehen auf 16, und während des Kampfs darf man kaufen, von der Bank verkaufen
und auf der Bank umsortieren (`kampfZuege` in der eigenen Sicht, nicht in
`legalActions`, sonst handelten die Bots die ganze Schaupause). Ein Paar mit
einer kämpfenden Einheit verschmilzt nach dem Kampf. Verschmelzen bringt
Gold (1 auf Stufe 2, 2 auf Stufe 3, `verschmelzBonus`), dafür bringt jeder
Verkauf einen Gold weniger als alle Kopien gekostet haben (`erloes`). Plan und Entscheidungen:
`docs/TAFELRUNDE-NEU-UMSETZUNG.md`. Seit dem 03.12.2026 (fürs Update am
07.12.) hat Tafelrunde Klänge aus den vorhandenen Tönen (`neu/klaenge.ts`,
eigene Kampfklänge stehen auf der Bestellliste), eine Einweisung beim ersten
Spiel (`neu/Einweisung.tsx`, einmal je Gerät) und steht in der App auf
`spielbar` — im Dezember dort trotzdem erst hinter ihrem Kalender-Türchen.
Der Absatz darunter beschreibt den Stand davor.

**Tafelrunde ruhte vom 26.09. bis zum 27.11.2026.** Die letzte inhaltliche Änderung am
Modul ist #271 (die Bot-Bewertung `staerke` sagt die Rangfolge im Kampf nicht
vorher). Seitdem hat der Bildschirm nur Querschnittsarbeit gesehen: den neuen
Look der Einstiege (#283), den Gast-Hinweis (#288), die iOS-Ersatzfarben und
die englische Fassung (#373). In der App steht das Spiel auf „Bald". Die
Messberichte `docs/TAFELRUNDE-*.md` sind zuletzt am 26.09. angefasst worden.

**Was an diesem Dokument und an `CLAUDE.md` noch nicht stimmt:**

- **Würfelglanz hat keinen Sichtvertrag.** Unter
  `packages/client/src/vertrag/` liegen Verträge für fünfzehn Spiele; das
  sechzehnte fehlt. Ein umbenanntes Feld fiele dort erst im Betrieb auf.
- Für die Spiele ohne Modul gibt es keine Stelle, die sie gesammelt nennt —
  bis heute stand keines davon in diesem Dokument.
- Der Abschnitt „Was offen ist" weiter unten stammt aus dem August und ist
  nicht gegen den heutigen Stand geprüft.

**Prüfstand: steht in der Zusammenfassung jedes CI-Laufs** (Job „Bauen und
prüfen"), aufgeschlüsselt nach Paketen und gemessen an genau dem Commit, zu
dem sie gehört. Bis zum 19.09.2026 stand die Zählung hier und wurde von jeder
Aufgabe fortgeschrieben — an dem Tag kollidierten sechs Pull Requests in
genau diesen Zeilen, keiner im Code (die Begründung steht in `CLAUDE.md` unter
„Bauen und prüfen"). Örtlich: `npm test | node werkzeug/pruefstand.mjs`.
`packages/server/test/stats.test.ts` („eine gewertete Partie bucht Trophäen")
war in einem von zwei Läufen rot (`0 !== 4`) und allein wiederholt sofort
grün — ein Wackler, der nichts mit der Kompression zu tun hat, aber beim
nächsten roten Lauf nicht zum zweiten Mal gesucht werden soll.
`tsc --noEmit` sauber.
`npm test` und `npm run build` im Wurzelverzeichnis decken beides ab.

> **Tafelrunde ist seit dem 04.09.2026 spielbar** — Regelkern **und**
> Oberfläche. Ein Auto-Battler mit Merge-Mechanik im Fantasy-Gewand
> (Konzept: `docs/spiele/auto-battler-konzept.md`, Thema von Robin
> entschieden). Konzept und Issueboard nennen es „Spiel 9"; gezählt ist es
> das zehnte spielbare, weil Feldherr in der Reihe mitläuft.
>
> **Der Kern** liegt in `@brauweg/game-tafelrunde` (**156 eigene Tests**) und
> deckt die ganze Vorbereitungsphase ab: 22 Einheiten über drei
> Kostenstufen mit Klassen-Marken, ein gemeinsamer Vorrat mit 30/25/18
> Kopien, ein Fünfer-Laden mit levelabhängigen Chancen, Gold
> (Grundeinkommen, Zins, Serienbonus), Verschmelzen samt Kettenreaktion,
> Hex-Brett und Reservebank.
>
> **Die Oberfläche** ist `packages/client/src/screens/Tafelrunde.tsx`,
> eingetragen wie Filler und Eiland (eigenes Menü, eigene Match-Suche, kein
> Kartentisch). Die Rechnerei daraus liegt geprüft in
> `minispiele/tafelrunde/zuege.ts`; dazu **44 Client-Tests** — die ersten
> Bildschirm-Tests dieses Pakets überhaupt.
>
> **Mitspieler suchen** ist seit dem 05.09.2026 eine Sache des Servers und
> nicht mehr der Tischliste (`packages/server/src/suche/`). Wer sucht, kommt
> in eine Schlange je Spiel; **30 Sekunden ab dem ERSTEN Suchenden** (ein
> später Hinzukommender verlängert nichts, sonst wartet der Erste beliebig
> lange), dann entsteht **ein** Tisch mit allen Gefundenen und Bots auf den
> restlichen Plätzen — bei Tafelrunde acht Sitze. Sind vorher schon acht
> Menschen beisammen, geht es sofort los.
>
> Die Schlange liegt **im Arbeitsspeicher**, absichtlich: Eine Suche lebt 30
> Sekunden und soll einen Deploy nicht überleben. Zugestellt wird nichts —
> der Client fragt im Sekundentakt nach (`GET /api/suche/:gameId`), und genau
> dieses Nachfragen ist sein Lebenszeichen: Wer aufhört (Tab zu, Netz weg),
> fällt nach acht Sekunden von selbst aus der Schlange. Der WebSocket taugte
> dafür nicht, er kennt nur Räume je Tisch, und ein Suchender hat noch
> keinen. Zeit kommt als Funktion herein (`jetzt`), deshalb prüfen die sieben
> Proben in `packages/server/test/suche.test.ts` das Fenster, ohne es
> abzusitzen. **Achtung beim Schreiben weiterer Proben:** Wer die Uhr um 30
> Sekunden vorstellt, ohne zwischendurch abzurufen, prüft nicht das Fenster,
> sondern die Stille-Regel — dafür gibt es dort den Helfer `warte()`.
>
> **Der verabredete Tisch** steht seit dem 05.09.2026 daneben: „Tisch
> erstellen" und „Tisch beitreten" im Tafelrunde-Menü, gebaut auf der
> vorhandenen Tischschicht (`tables/service.ts`) und nicht auf einem zweiten
> Weg. Neu ist dort nur der **Beitrittscode**: sechs Zeichen ohne 0/O und
> 1/I/L, eigene Spalte `table_.join_code` mit Unique-Index (Migration
> `0025`), dazu `GET /api/tables/code/:code` (ansehen) und
> `POST /api/tables/code/:code/join` (beitreten). Ein Link
> `/?tisch=CODE` öffnet die Beitreten-Ansicht mit ausgefülltem Code — er
> tritt bewusst nicht von selbst bei.
>
> Der Gastgeber startet, **wann er will**: Der Tisch entsteht mit
> `fillWithBots: false`, sonst wäre er in dem Augenblick startklar, in dem
> der Gastgeber sich hinsetzt (`isReadyToStart`), und die Partie liefe los,
> bevor der erste Freund den Code eingetippt hat. Beim Druck auf „Partie
> starten" besetzt der Bildschirm die freien Plätze per `addBot` — oder
> schrumpft den Tisch per `startNow`, wenn ohne Bots gespielt wird. Beides
> sind die Zurufe, die der Doppelkopf-Wartebereich schon benutzt.
>
> **Suche und Tisch schließen einander aus**, in beide Richtungen: Wer einen
> Tisch aufmacht oder betritt, fliegt aus jeder Suchschlange
> (`Vermittlung.verlaesstAlle`); wer die Schnellsuche drückt, gibt seine
> Warteplätze auf (`leaveOtherWaitingTables` in `Vermittlung.betritt`). Ohne
> die zweite Richtung setzt die Vermittlung den Gastgeber 30 Sekunden später
> an einen anderen Tisch, und seine Freunde warten vor einem Tisch, den
> niemand mehr startet.
>
> **Während der Tisch entsteht, „sucht" man noch** (seit dem 07.09.2026).
> `faellig()` nimmt eine reife Runde sofort aus dem Fenster, der Tisch wird
> danach in einem Dutzend Datenbankschritten gebaut — in der Produktion gut
> eine Sekunde, länger als der Abruftakt des Clients. Wer in dieser Lücke
> nachfragte, hörte „sucht nicht, kein Tisch", der Client meldete „Die Suche
> wurde beendet" und fragte nie wieder, saß aber längst am neuen Tisch: Der
> Gegner spielte gegen einen leeren Sitz, die Partie lief aus, und wer noch
> einmal suchte, bekam einen Bot. Deshalb führt die Schlange die Konten einer
> herausgenommenen Runde in `imBau`, bis `vermittelt`/`bauBeendet` sie
> abräumen; `stand()` antwortet für sie `sucht: true, restMs: 0`. Die Probe
> dazu wartet den Bau bewusst ab, bevor sie urteilt — bricht eine Probe
> mitten im Tischbau ab, hängt PGlite beim Schließen.
>
> **`imBau` ist nach Spiel UND Konto geschlüsselt** (`kontoSchluessel`, seit
> dem 09.09.2026), nicht nur nach Konto. Ein Konto kann mit zwei Reitern oder
> zwei Geräten in zwei Spielen zugleich suchen — die Fenster sind je Spiel
> getrennt, `betritt` räumt nur im eigenen Spiel auf. Reifte danach Spiel B,
> überschrieb es den Bau-Eintrag von Spiel A (eine neue Suche in B löschte
> ihn ebenso), und `bauBeendet` der einen Runde nahm den Eintrag der anderen
> mit: Im Reiter von Spiel A hieß es wieder „sucht nicht". `vermittelt` und
> `bauBeendet` bekommen deshalb das Spiel mit. `ergebnisse` hängt weiter am
> Konto allein (Bestand). Probe ohne Datenbank: `test/schlange.test.ts`.
>
> Seit demselben Tag wertet Tafelrunde die **Bot-Stufe des Tisches** aus:
> `gangartVon` in `adapter.ts` bildet die vier Plattformstufen auf die drei
> Gangarten von `bot.ts` ab (`experte` und `genie` fallen beide auf `hart` —
> eine vierte Gangart, die genauso spielt wie die dritte, wäre eine
> Beschriftung ohne Unterschied).
>
> **Die Kampfsimulation** kam am 04.09.2026 nach (`arena.ts`, `kampf.ts`,
> `zufall.ts`; übertragen vom Zweig
> `aufgabe/tafelrunde-die-kampfsimulation-6422b76f`, der noch auf der alten
> Paketstruktur lag). Eine Runde läuft jetzt vollständig durch: Alle lebenden
> Sitze werden paarweise angesetzt (bei ungerader Zahl bekommt der Übrige das
> Brett eines anderen als **Geist**, keine Freirunde), beide Bretthälften
> werden zu einer Arena zusammengelegt (seit dem 06.09.2026 vier Reihen je
> Seite und zwei leere dazwischen, also 5 × 10 — vorher 5 × 4), der Kampf wird
> beim Übergang in die Phase **in einem Rutsch** durchgerechnet und liegt danach
> als **Ablaufprotokoll** (jede Bewegung, jeder Treffer, jeder Tod mit
> Zeitpunkt) im Zustand und in der Sicht. Gleiche Saat plus gleiche Bretter
> ergibt denselben Ablauf **Ereignis für Ereignis** — eine Probe vergleicht
> zwei Läufe über `protokollText()`. Abbruchgrenze 45 s, danach entscheidet
> der höhere Anteil am eigenen Gesamtleben. Die Schaupause ist nicht mehr
> fest, sondern so lang wie der längste Kampf der Runde.
>
> **Die ROLLE wirkt seit dem 06.09.2026 — genau eine von fünf.** Bis dahin
> wertete `kampf.ts` nur `reichweite` aus, und ein `beistand` war damit
> schlicht eine schwache Einheit ohne Ausgleich: Moosheiler, Runenpriester und
> Lichtwahrerin gewannen im Monokultur-Turnier zusammen **0 von 114** Kämpfen.
> Jetzt **heilt** ein Beistand, statt zu schlagen, solange in seiner Reichweite
> ein Verwundeter steht (`sucheWunde`): `HEILUNG_FAKTOR` (1,5) mal seinem
> Angriff, gedeckelt am fehlenden Leben, nie an sich selbst. Neues Ereignis
> `heilung` im Protokoll — die Anzeige zieht es nach (grünes Aufleuchten an
> der Figur, grüne Zahl am Kartenrand), und der **Client-Vertrag** hat genau
> das erzwungen: Ein neuer Zweig in der Ereignis-Union bricht `npm run build`,
> bis er auch im Client steht. Der Bot bewertet die Heilung als Leistung
> (`leistung` in `bot.ts`) — ohne diese Zeile kauft er keinen Heiler, und die
> Reparatur wäre nirgends zu sehen. Die vier anderen Rollen unterscheiden sich
> weiter allein über ihre Werte; das ist Absicht und keine halbe Arbeit
> (Begründung im Kopf von `kampf.ts` und bei `Rolle` in `katalog.ts`).
>
> **Das Monokultur-Turnier ist kein Wegwerf-Werkzeug mehr:**
> `packages/game-tafelrunde/werkzeug/turnier.mjs` (Kern `test/turnier.ts`).
> Es beantwortet, was `ausgewogenheit.mjs` nicht kann — wie eine Einheit im
> Kampf dasteht, unabhängig davon, ob der Bot sie kauft. Dazu die
> **Beistandsprobe**: zwei Kopien einer Einheit plus ein Beistand gegen drei
> Kopien derselben. An ihr hängt der Heilfaktor, nicht an der Rollenquote —
> drei Heiler gegeneinander können gar nicht anders enden als an der Uhr.
> Zahlen und die beiden gemessenen, aber **nicht** gemachten Eingriffe stehen
> in der neunten Messung in `docs/spiele/auto-battler-konzept.md`.
>
> **Naturwesen ist seit dem 18.09.2026 keine Wackelzeile mehr.** Die Marke war
> mit der Beistand-Wirkung auf ×0,52 gefallen — die unterste Zeile des
> Katalogs, zwei Hundertstel über der Schranke ×0,5 der Probe. Ursache waren
> nicht die Boni, sondern die Trägerliste: Zwei ihrer vier Träger waren die
> beiden **letzten** Zeilen des Katalogs (Astschütze ×0,23, Moosheiler ×0,24,
> beide 1 Gold), die Marke maß also die Armut ihrer Bretter. Die
> **Bogenmeisterin** trägt jetzt neben Krieger auch Naturwesen — eine Zeile im
> Katalog, kein Wert geändert —, und die Marke steht bei **×0,80** (zweite
> Saatbasis ×0,81), die Spanne bei ×1,54 bis ×0,64. Der andere Weg, ein
> stärkerer Bonus, ist gemessen und verworfen: Er kauft der Marke Bretter statt
> Siege und kostet Kampfdauer (Zahlen, drei weitere Kandidaten und die Probe
> auf beiden Saatbasen in der **zehnten Messung** des Konzepts). Neue unterste
> Zeile ist **Meuchler** mit ×0,64 — mit deutlich mehr Luft, als Naturwesen
> hatte. **Seit dem 25.09.2026 mit mehr Leben** (Gassendieb 585,
> Schattenklinge 745, Knochenspäher 950): Marke ×0,86, in der Tauschprobe
> keiner mehr in der letzten Zeile seiner Stufe. Tempo und Markenbonus sind
> gemessen und verworfen (`docs/TAFELRUNDE-MEUCHLER-WERTE.md`). **Dorfwache
> seit dem 25.09.2026 mit 550 statt 650 Leben** (Tauschprobe ×1,38 → ×1,12,
> rohe Markenspanne ×1,28–0,80 → ×1,11–0,77). Der Schildknappe (×1,34) bleibt,
> bis Untot einen weiteren Träger hat (`docs/TAFELRUNDE-WACHEN-WERTE.md`).
>
> **Die Tauschprobe (21.09.2026):**
> `packages/game-tafelrunde/werkzeug/tauschprobe.mjs` (Kern
> `test/tauschprobe.ts`). Sie beantwortet als einziges der Werkzeuge „ist diese
> Einheit zu stark". Die Spalte „Siegquote je Einheit auf dem letzten Brett"
> tut es nachweislich nicht: Schwächt man die Lichtwahrerin, **steigt** ihre
> Quote, weil der Bot sie seltener kauft und die verbleibenden Bretter die
> reichen sind. Die Probe nimmt deshalb **echte Schlussbretter** und besetzt
> einen Platz reihum mit jeder Einheit derselben Kostenstufe — gleiche Bretter,
> gleiche Gegner, gleiche Saaten, gleiche Zahl Kämpfe. Damit steht die
> Lichtwahrerin bei **×1,12** statt ×2,11, und **am Katalog ist nichts zu tun**;
> die untersten Zeilen sind stattdessen Knochenspäher (×0,68) und Gassendieb
> (×0,74). Die Normierung gegen Bretter gleicher Kostensumme
> (`einheitenNormiert` in `test/messen.ts`) ist derselben Frage nachgegangen und
> **löst sie nicht** (Lichtwahrerin dort ×2,20); sie bleibt als Hinweis und für
> die Marken. Zahlen, Herleitung und die Gegenprobe auf einer zweiten Saatbasis
> stehen in der **elften Messung** in `docs/spiele/auto-battler-konzept.md`.
>
> **Das Aufstellungsduell (19.09.2026):**
> `packages/game-tafelrunde/werkzeug/aufstellungsduell.mjs` (Kern
> `test/aufstellungsduell.ts`). Es beantwortet die Frage „spielt der neue Bot
> stärker?", die `ausgewogenheit.mjs`, `laufwege.mjs` und `gangarten.mjs`
> bauartbedingt offen lassen — dort benutzt **jeder** Bot am Tisch dieselbe
> Regel, der Unterschied hebt sich heraus, ehe der erste Takt läuft. Hier wird
> dasselbe Heer zweimal aufgestellt (Regel A gegen Regel B), beide Seiten
> tauschen; gebaut nach dem Muster der Beistandsprobe. Gemessen: **71,7 %**
> für die Wunschreihe je Rolle gegen die zwei Extreme davor, über 11.874
> Kämpfe aus 2.000 Heeren — Herleitung in `docs/TAFELRUNDE-LAUFWEGE.md`,
> Abschnitt 9. Beide Regeln laufen durch **`stelleHeerAuf` aus `bot.ts`**
> (neu exportiert, samt `Platzstrafe` und `BOT_PLATZSTRAFE`): nachgebildet ist
> nur die abgelöste Regel, nicht die Aufstellungs-Maschine — sonst misst man
> den Unterschied zweier Maschinen statt den der Regeln.
>
> **Die Synergien** (Phase 3 des Konzepts) kamen am 04.09.2026 dazu:
> `synergien.ts`. Je Marke zählt das eigene **Brett** (nicht die Bank), mit
> Schwellen bei 2 / 4 / 6; Kopien zählen, eine Einheit mit zwei Marken
> zählt für beide. Was eine Marke bekommt, steht als **Tabelle** in
> `SYNERGIEN` (Krieger Rüstung, Elementar Angriff, Meuchler Tempo, Wächter
> Leben + Rüstung, Naturwesen Leben, Untot Angriff + Leben, Drache Angriff +
> Tempo), nicht in Bedingungen. Den Bonus bekommen nur die **Träger** der
> Marke, angehängt an `werteFuer()` in `katalog.ts` — der Kampf ruft sie in
> `baueStreiter` einmal je Seite und fasst die Werte danach nicht mehr an.
> Rüstung ist bei `RUESTUNG_HOECHSTWERT` (75) gedeckelt. Die Sicht trägt je
> Sitz `synergien` (Marke, Anzahl, erreichte und nächste Schwelle, Bonus)
> und beim ersten Ausliefern die `synergieTabelle`, wie den Katalog.
> Am Bildschirm stehen sie seit dem 05.09.2026 als **Zähler** (Zeichen und
> „2/4"), nicht mehr als Textliste — siehe den Absatz zum Bildschirmaufbau.
>
> **Die Dateien kommen seit dem 05.09.2026 vor der ersten Runde**
> (`minispiele/tafelrunde/vorladen.ts`, `Ladebildschirm.tsx`). Vorher ging
> jede der 23 Dateien (22 Figuren + Holztextur, zusammen 47 kB) erst los,
> wenn die Einheit zum ersten Mal auf dem Schirm auftauchte — verteilt über
> die ersten Runden, mit leeren Plätzen dazwischen. Jetzt startet das
> Vorladen beim **Betreten des Bildschirms** (also schon während Menü,
> Mitspielersuche und Tischaufbau), und die Rüstkammer wartet darauf.
> Solange steht „Dateien werden heruntergeladen" mit Balken und Zähler.
> Vier Dinge, die man dem Code sonst nicht ansieht: Die Liste leitet sich
> aus `FIGUREN` ab, damit eine neue Figur nicht an zwei Stellen einzutragen
> ist. Gewartet wird auf `decode()` und über **denselben** Pfad, den die
> `<img>` später benutzen — der Browser führt seinen Bildspeicher über die
> Adresse, ein Umweg über `blob:` wäre umsonst. Der Balken rechnet in
> **Kilobyte** statt in Dateien (nach Dateien stünde er bei 96 %, während
> die 35-kB-Textur noch unterwegs ist) — für die 3D-Fassung ist genau das
> der Punkt. Und die Frist ist eine **Ruhefrist** (15 s ohne jede Antwort)
> und keine Gesamtzeit: Gemessen gegen Chromes „Slow 3G" braucht der Satz
> über HTTP/1.1 **9,3 s**, eine Gesamtfrist von 10 s hätte dort auf einer
> völlig gesunden Leitung zugeschlagen.
>
> **Das Spielpaket zählt im selben Balken mit** (seit dem 06.09.2026,
> `paket.ts` und `Ladevorhang.tsx`). Der Grund ist die Beschwerde, mit der
> das Ganze anfing: Robin sah den Ladebildschirm gar nicht. App.tsx
> importierte alle vierzehn Schirme statisch, das Hauptpaket wog **1.952 kB**
> (gzip 574 kB), und nichts davon konnte gezeichnet werden, bevor es
> vollständig da war — zum Zeitpunkt des Wartens gab es den Vorhang noch
> nicht. Jetzt hängt jeder Schirm an `React.lazy` (`App.pakete.test.ts` wacht
> darüber), und der Rückfall von `<Suspense>` ist derselbe Ladebildschirm,
> den der Schirm danach weiterbenutzt — deshalb liegt er als `Ladevorhang`
> bewusst im Hauptpaket.
>
> **Nachgemessen am 18.09.2026** (`npm run build`, Größen wie Vite sie
> meldet): Hauptpaket **452,7 kB** (gzip 126,2) plus **react 192,4 kB**
> (gzip 60,3) — React steht getrennt, weil es einen Deploy überlebt, der
> Plattformteil nicht. Wer Tafelrunde antippt, holt dafür **32,4 kB**
> (gzip 10,1); mit allem, was nur an ihm hängt (Phasenzeile, Zeichen, Bühne,
> `useTable`, deren CSS), sind es **105 kB** (gzip 34,3) und danach die
> 47 kB Bilder. Gegen Chromes „Slow 3G" steht das erste Bild nach **5,3 s**,
> mit Pinguin und Schriftzug nach **7,0 s**; über die Leitung gingen bis
> dahin 242 kB. Die Vorher-Zeit ist NICHT gemessen — aus den damaligen
> Größen gerechnet wären es 628 kB gewesen, also gut das Zweieinhalbfache.
> Die 500-kB-Warnung von Vite bleibt: Sie gilt `react-three-fiber`
> (896 kB), und das lädt nur, wer eine 3D-Figur oder eine Truhe zu sehen
> bekommt.
>
> **Der Bildschirmaufbau folgt seit dem 05.09.2026 einem fertigen
> Auto-Battler** (Vorlagen von Robin; nachgebaut wurde die ANORDNUNG, keine
> Grafik — unsere CC0-Figuren bleiben). Von oben nach unten: eine
> **festgeheftete Kopfleiste** (`.tr-oben` in styles.css) mit der
> Mitspielerleiste als waagerechtem Kachelstreifen (Bild, Lebensbalken mit
> Zahl, Name; Gegner der Runde in Gold, Ausgeschiedene ausgegraut) und
> darunter der **Phasenzeile** — links „Runde 3 / Kampfphase", rechts die
> Restzeit. Die Mitspielerleiste ist dabei ihre Klappmechanik losgeworden:
> Zugeklappt war sie die halbe Auskunft der Partie, und zugeklappt wurde
> sie, weil acht Zeilen den Laden unter den Rand drückten.
>
> **Die Restzeit gibt es in beiden Phasen** — im Kampf aus
> `interludeDeadline`, in der Platzierungsphase aus `phaseDeadline`. Bis zum
> 06.09.2026 gab es die zweite nicht: Das Modul beendete die Vorbereitung
> nur, wenn der Letzte bereit war (`beginneKampf` in `partie.ts`), und die
> Zugzeit der Plattform ist keine Ersatzuhr — `schedule()` stellt sie bei
> JEDER Aktion irgendeines Sitzes neu und lässt sie ganz weg, sobald
> `currentActor` ein Bot ist. Statt einer erfundenen Zahl stand dort „2 von
> 4 bereit"; ohne Frist steht das dort weiterhin.
>
> Seitdem hat die Vorbereitung eine **Rundenfrist im Modul**:
> `vorbereitungMs` im Regelsatz, **45 Sekunden**, danach gelten offene Sitze
> als bereit (`fristAbgelaufen` in `partie.ts`). Gebucht wird dabei nichts —
> wer die Frist verstreichen lässt, tritt mit dem Brett an, das er hat.
> Getragen wird sie von einem neuen Paar in `GameModule`: **`phaseMs` /
> `advancePhase`**, das Gegenstück zu `interludeMs` / `advanceInterlude` für
> Spiele, in denen alle GLEICHZEITIG handeln. Das Modul bleibt uhrlos und
> nennt nur die Dauer; gemessen wird sie in `runtime/party.ts`
> (`schedulePhase`, ein Timer auf den früheren von Zugzeit und Phasenfrist).
> Damit die Plattform einen Phasenwechsel bemerkt, **muss `phaseMs`
> zwischen zwei Fristen einmal null liefern** — bei Tafelrunde liegt dazwischen
> die Kampfphase. 45 s sind gemessen und nicht gegriffen: Über 7.637 Runden
> braucht der fleißigste Sitz im Median 15,5 s und höchstens 39,5 s
> (Zeitmodell in `test/messen.ts`), die Frist liegt also über jeder zügig
> gespielten Runde.
>
> Dazu, alles in `packages/client/src`: **sichtbares Feldraster** (die Wabe
> trägt die Randfarbe, ihr `::before` liegt 1,5 px innen und trägt die
> Füllung — ein `border` geht an einem `clip-path` nicht), **Schatten** unter
> den Figuren (auf dem Brett ein `drop-shadow` am Sprite, in der Arena eine
> Bodenellipse, die sich gegen das Schweben bewegt), die **Bank als Leiste
> an der Brettkante**, im Laden die **Kostenmarke in der Ecke** und das
> **Gold groß daneben** statt oben in der Werteleiste, gedämpfte
> unbezahlbare Karten — und beim Ziehen leuchtet **das Feld unter dem
> Finger** (nur, wenn die Einheit dort auch landen darf; geprüft mit
> derselben Funktion wie das Ablegen).
>
> **Die Partieansicht passt seit dem 07.09.2026 auf einen Bildschirm — die
> Höhe ist jetzt das Maß, nicht die Breite.** Robin hatte es dreimal
> gemeldet; gemessen war es eindeutig: auf einem 1280 × 720 großen Notebook
> **1229 Pixel Inhalt in 720 Pixel Schirm**, der Laden komplett unter der
> Kante — und der Laden ist die einzige Stelle, an der man kauft. Die
> Kampfphase war mit 1220 Pixeln genauso weit daneben: Man sah die obere
> Hälfte eines Kampfes, der von selbst abläuft, und musste rollen, während
> die Uhr lief.
>
> Ursache war, dass **jede** Größe an der Bildschirmbreite hing
> (`min(94vw, 460px)`, ab Tablet `min(70vw, 560px)`) und die Seite rollte,
> wenn die Summe nicht passte. Jetzt gibt es **eine** Größe, und sie folgt aus
> der freien Höhe: Bretter und Bank stehen zusammen in `.tr-spielflaeche`,
> einem `flex: 1 1 0`-Kasten, der bekommt, was Kopfleiste, Statuszeile und
> Laden übriglassen — **gemessen, nicht geschätzt: nirgends steht eine Zahl
> für „so hoch ist die Kopfleiste"**. Aus dieser Höhe rechnet das Stylesheet
> über `container-type: size` und `100cqh` die Brettbreite (`--tr-feld`),
> und Bank und Waben hängen daran. Das Seitenverhältnis des Rasters kommt
> dabei als CSS-Variable aus `rastermass()` (`zuege.ts`) — derselben
> Funktion, die die Waben legt; im Stylesheet steht keine zweite Geometrie.
> Die Arena macht es genauso, mit `.mitte` der Bühne als Bezugskasten
> (`KampfAnzeige.module.css`).
>
> Drei Dinge mussten dafür weichen, alle drei aus demselben Grund — die
> Rechnung muss ihre Abzüge vorher kennen: Das **Bankfach** ist nicht mehr
> unbegrenzt quadratisch, sondern bei `--tr-bankplatz` gedeckelt (44 px am
> Handy, 52 ab Tablet); die **Namenszeile über dem Gegnerbrett** bricht nicht
> mehr um, sondern rollt seitlich (umgebrochen war sie mal 15 und mal 30 Pixel
> hoch); und der Satz **„Deine Bank ist leer"** liegt über der Bank statt
> darunter, wie derselbe Satz über dem leeren Brett. Höhen rechnen in `dvh`
> statt `vh` — auch die Polsterung der Bühne.
>
> Nebenbei gefunden und mitgenommen: Der Laden war auf einem 360 px breiten
> Handy **breiter als der Schirm**, die fünfte Karte lag halb draußen.
> `repeat(N, 1fr)` nimmt als Untergrenze einer Spalte deren min-content, und
> das ist der längste Einheitenname am Stück („Bogenmeisterin", mit
> `white-space: nowrap`). Jetzt `repeat(N, minmax(0, 1fr))`, an Laden und
> Bank.
>
> **Nachgemessen wird mit `packages/client/werkzeug/hoehenprobe.mjs`** — dem
> Bildtest zu dieser Sache: Er fährt `/probe/ruestkammer` und `/probe/kampf`
> in fünf Größen an (1366 × 768, 1280 × 720, 1512 × 850, 390 × 844,
> 360 × 740), prüft, dass der Tisch nicht rollt, dass Bereit-Knopf,
> Ladenkarten und Bank vollständig im Bild stehen und dass Bretter samt Bank
> in ihren Kasten passen — und legt je Größe ein Bild ab. Er braucht einen
> laufenden Vite und Playwright samt Chromium und ist deshalb **kein
> Vitest**: Die Rechnung steht im Stylesheet und benutzt Container-Anfragen,
> und in jsdom ist jedes Element null Pixel groß. Was sich dort prüfen
> lässt — dass die Verdrahtung überhaupt noch steht —, prüft
> `src/screens/Tafelrunde.hoehe.test.tsx` (8 Tests). Gemessene Brettbreiten
> am 07.09.2026: 267 px bei 768, 229 bei 720, 332 bei 850, 334 bei 844,
> 234 bei 740.
>
> **`/probe/ruestkammer` trägt seit demselben Tag die echte Kopfleiste des
> Tisches.** Vorher hatte sie eine eigene Kopfzeile (64–92 px) und einen
> Erklärtext im Fluss (95–142 px) — zusammen bis zu 155 Pixel, die es am
> echten Tisch nicht gibt. Die Probe zeigte damit ein deutlich kleineres
> Brett, als dort steht, und beantwortete die Frage „passt das auf einen
> Bildschirm?" für den falschen Bildschirm. Ihre eigene Bedienung liegt jetzt
> als zuklappbare Werkbank **über** dem Tisch.
>
> **Und seit dem 07.09.2026 benutzt sie auch die Breite: ab 64rem stehen
> Statuszeile und Laden neben der Mitte statt darunter.** Robin, unmittelbar
> nach dem Höhen-Umbau: „Das Layout wird nicht optimal genutzt, es gibt viel
> Platz, welcher nicht genutzt wird — vor allem in der Platzierungsphase." Er
> hatte recht, und es folgte aus dem Umbau davor: Die Brettgröße fällt aus der
> freien **Höhe**, und die Höhe teilten sich vier Bänder untereinander — ein
> breiterer Schirm gab dem Brett keinen einzigen Pixel dazu. Auf 1366 × 768
> standen alle vier in einer 600 Pixel breiten Spalte, das Brett war 267 breit,
> links und rechts blieben je 380 Pixel leer.
>
> Jetzt ist der Tisch dort ein Raster aus drei Spalten: links die Statuszeile
> (Leben, Rang, Feld und die Marken, untereinander), in der Mitte Bretter,
> Bank und Arena, rechts der Laden. Der neue Kasten `.tr-mitte` hält zusammen,
> was in die Mitte gehört — ohne ihn bräuchte jedes Kind eine eigene Zelle,
> und das nächste, das jemand dazwischenschreibt, landete stumm in der
> Ladenspalte. **Beide Seitenspalten sind gleich breit**
> (`--tr-seitenspalte`, `clamp(272px, 24vw, 380px)`): Nur so liegt die Mitte
> in der Mitte des Schirms, und Kopfleiste, Brett und Bank stehen auf einer
> Achse — mit einer nur chipbreiten linken Spalte stand das Brett gemessene
> 121 Pixel neben seiner eigenen Kopfleiste. Die Spalten selbst stehen
> trotzdem auf `auto`: Ein Zuschauer hat weder Laden noch Statuszeile, bei ihm
> fallen beide in sich zusammen und sein Brett steht mittig.
>
> Gemessene Brettbreiten vorher → nachher: **267 → 453** (1366 × 768),
> 229 → 415 (1280 × 720), 332 → 518 (1512 × 850), 267 → 448 (1024 × 768),
> 513 → 699 (1920 × 1080); die Arena wächst auf 1366 × 768 von 262 auf 348.
> Am Handy ändert sich nichts (334 px bei 390 × 844, 234 bei 360 × 740) — der
> Block greift erst ab 1024.
>
> Drei Dinge hängen daran und stehen deshalb hier:
>
> - **Das Raster greift nur an einem Tisch mit `.tr-mitte`**
>   (`.tr-tisch:has(> .tr-mitte)`). `.tr-tisch` trägt nämlich nicht nur der
>   Tisch: `/probe/kampf` benutzt dieselbe Klasse als Rahmen und hängte eigene
>   Kinder hinein. Ein blankes `.tr-tisch { display: grid }` hat die auf zwei
>   Spalten verteilt — die Bühne stand oben rechts und war 97 Pixel hoch.
>   **Nachgezogen am 19.09.2026:** Die Bedingung war richtig, die Probe war
>   es nicht. Sie stand damit außerhalb des Rasters und maß eine Arena, die
>   es am Tisch nicht gibt (262 statt 348 Pixel auf 1366 × 768) — und die
>   Prüfung „Laden steht neben der Mitte" lief dort ins Leere, weil die Seite
>   weder `.tr-mitte` noch `.tr-fuss` hatte: ohne die beiden Kästen meldet
>   sie nichts statt einen Fehler. Jetzt hat `/probe/kampf` dieselben vier
>   Bänder wie der Tisch — `.tr-oben` (Titel, Uhr und die **echte**
>   Phasenzeile), `.tr-statuszeile` (die Angaben zur Aufzeichnung),
>   `.tr-mitte` (Bühne und Kampfanzeige), `.tr-fuss` (die Bedienung, der
>   Erklärtext zugeklappt) —, und die Arena misst gemessene 345 × 596 auf
>   1366 × 768; 318 × 552 bei 1280 × 720, 391 × 671 bei 1512 × 850,
>   333 × 576 bei 390 × 844, 276 × 483 bei 360 × 740. Die drei Pixel Rest
>   sind die **Mitspielerkacheln**, die der Probe weiter fehlen: Sie brauchen
>   Leben und Rang je Sitz, und die stehen nicht in `kampf-szene.json`.
>   Nachtragen ließe sich das nur, indem `kampf-erzeugen.mjs` noch einmal
>   läuft — und das bricht derzeit mit „Kampf 3:2 gibt es in Runde 10 nicht
>   (3:1)" ab, die Saat findet ihre eigene Paarung nicht mehr. Erfunden wird
>   nichts.
> - **`--tr-feld` kennt jetzt auch `100cqw`.** Solange der Tisch eine Spalte
>   war, war die Breitengrenze in `vw` dasselbe wie die Breite des Kastens;
>   mit dem Laden daneben ist sie es nicht mehr. Dieselbe Zeile aus demselben
>   Grund an der Arena.
> - **Das Ladenraster steht im Stylesheet, nur die Zahl der Plätze kommt aus
>   der Sicht** (`--tr-ladenplaetze`). Vorher kam beides zusammen als
>   Inline-Stil aus dem Bildschirm — und ein Inline-Stil schlägt jede Regel:
>   In der schmalen Spalte müssen die Karten umbrechen dürfen
>   (`repeat(auto-fill, minmax(96px, 1fr))`, drei nebeneinander statt fünf),
>   und das wäre sonst nur mit `!important` zu haben.
>
> **Die Marken-Leiste hängt seither nicht mehr fest.** Sie stand ab 75rem als
> `position: fixed` neben der zentrierten Spalte, mit einer abgezählten 96 für
> die Höhe der Kopfleiste (`Synergien.module.css`). Diese Zahl ist weg: Die
> Statuszeile mit ihr darin **ist** die linke Spalte, und das Modul dreht nur
> noch die Liste hochkant.
>
> **Das Blatt einer Marke geht seit dem 18.09.2026 auch im Laden auf.** Es
> hing bis dahin nur an den Zählern der Leiste und an der Markenzeile des
> Gegners; die kleinen Zeichen an einer Einheit und auf der Ladenkarte trugen
> weiter ein `title`, das am Handy nie erscheint. Der Weg führt jetzt über ein
> **Blatt** und nicht über die 11-px-Zeichen: An der Einheit bleiben sie stumm
> (`pointer-events: none`, sonst fängt der Griff darin den Finger von der Wabe
> ab), dafür sind die Marken im Einheitenblatt tippbar. Die Ladenkarte ist
> selbst eine Schaltfläche — sie bekommt daneben einen Griff in der linken
> oberen Ecke (plus langen Druck auf die Karte), der dasselbe Einheitenblatt
> für das **Angebot** aufschlägt, mit Werten, Marken und Kaufen-Knopf. Das
> Markenblatt hängt dafür an einem gemeinsamen Haken (`useMarkenblatt`); wessen
> Stände es zeigt, entscheidet der Aufrufer, damit die Zeile des Gegners weiter
> seine zeigt. Neu daneben: `standFuer` — eine Marke ohne Träger fehlt in
> `synergien` ganz, und im Laden ist „0 auf dem Brett" die häufigste Antwort.
>
> **Der Zuschauer bekommt dieses Blatt seit dem 21.09.2026 mit den Ständen
> des Sitzes, dessen Brett er ansieht.** Das Blatt einer Einheit ging für ihn
> seit dem Lesepfad (19.09.2026) auf, die Marken darin waren aber stumm: Der
> gemeinsame Griff lief mit den eigenen Ständen, und die sind bei einem
> Zuschauer leer — jedes Markenblatt hätte „0 auf dem Brett" gesagt, während
> der Brettkopf daneben vier zählt. Jetzt zählt es dasselbe wie der Brettkopf
> (`markengriff` in `screens/Tafelrunde.tsx`). Am Spielertisch bleibt es
> bei den eigenen Ständen, auch am Brett des Gegners: Die Frage dort ist
> „reicht das bei mir".
>
> **Erledigt:** Die Werte trugen die Partie zunächst nicht — zu acht lief
> **jede** Partie in die Rundengrenze von 30, statt sich auszuspielen (100
> Startleben gegen rund 5 Punkte Schaden je Niederlage). Seit den 14
> Startleben und dem Schadensteiler endet keine einzige mehr an der Grenze,
> zu keiner Sitzzahl (5.000 Partien zu viert, je 500 zu sechst und zu acht).
> Der Kampf selbst wird seit #35 (04.09.2026) im Client abgespielt
> (`minispiele/tafelrunde/KampfAnzeige.tsx`).
>
> **Eine Partie dauert seit dem 05.09.2026 rund acht Minuten statt
> dreizehneinhalb.** Gemessen, entschieden und eingebaut am selben Tag; die
> ganze Auswertung steht in `docs/TAFELRUNDE-SPIELZEIT.md`. Geändert wurden
> zwei Zahlen: `STANDARD_REGLER.zeitraffer` von 1 auf **2** (`kampf.ts`) und
> `DEFAULT_REGELN.startLeben` von 20 auf **14** (`regeln.ts`) — dazu die
> ausgeschriebene Kopie `REGELSATZ` in `screens/Tafelrunde.tsx`, die als
> `config` an den Tisch ging und die Änderung sonst überstimmt hätte.
>
> **Diese Kopie ist seit dem 05.09.2026 weg.** Der Bildschirm schickt beim
> Tischanlegen keine `config` mehr; fehlt sie, setzt der Server
> `defaultConfig()` des Moduls ein (`tables/service.ts`). Damit gibt es für
> Tafelrunde wieder **eine** Quelle für die Regelzahlen, und eine Änderung an
> `DEFAULT_REGELN` erreicht jeden Tisch von selbst. Der Weg steht allen
> Bildschirmen offen, die nichts einstellen lassen — Filler, Eiland und
> Mememory tragen ihre Kopien noch (eigener Punkt auf dem Board).
>
> Gemessen vorher → nachher (500 Partien zu viert, `werkzeug/spielzeit.mjs`):
> Spielzeit **13:31 → 7:25**, Runden **15 → 11**, einzelner Kampf
> **35,2 s → 17,3 s**, von der Uhr entschiedene Kämpfe **27,7 % → 1,8 %**,
> Markenspanne ×0,74–1,09 → ×0,71–1,30 (Schranke ist ×0,5 bis ×2, am Katalog
> wurde deshalb nichts geändert).
>
> **Achtung, das ist nicht der heutige Stand.** Am selben Tag kam auf einem
> zweiten Zweig die Ladenregel dazu (Neu-Würfeln kostenlos, ein Kauf zieht den
> ganzen Laden neu), und erst beim Zusammenführen waren alle vier Zahlen
> gleichzeitig aktiv — ein Zustand, den keine der beiden Messungen gesehen
> hatte. Derselbe Lauf mit allen vieren: Spielzeit **7:34**, Runden **10**,
> einzelner Kampf **17,6 s**, von der Uhr entschieden **4,6 %**, Markenspanne
> ×0,85–1,26 (über 5.000 Partien ×0,80–1,32, Krieger oben mit ×1,32). Die
> Partie bleibt damit unter Robins acht Minuten. Zwei Zeilen sind gewandert:
> Von der Uhr entschiedene Kämpfe steigen wieder (der neue Laden baut stärkere
> Bretter), und „zur Halbzeit entschieden" steht bei **43,0 %** — zwischen den
> 30,6 % des Zeitraffers und den 47,3 % der Ladenregel. Auswertung in
> `docs/TAFELRUNDE-SPIELZEIT.md` Abschnitt 6 und in
> `docs/spiele/auto-battler-konzept.md` (fünfte Messung).
>
> **Der Zeitraffer ist die Schraube, die keine Runde streicht** — er
> beschleunigt Angriffstempo und Schrittweite zusammen und ändert damit auch,
> wie schnell die Figuren am Bildschirm laufen. Er steht bewusst **nicht** in
> `TafelrundeRegeln`: Der Regelsatz kommt als JSON von außen an den Tisch, ein
> selbstgebauter Tisch könnte sich sonst eine 10 einstellen. Nur der
> Standardwert hat sich geändert.
>
> Nebenbei hat das den älteren Befund erledigt, der die Änderung ausgelöst
> hat: Der Kommentar an `HOECHSTDAUER_MS` nannte 17 s Median und 2–4 %
> Zeitabbrüche, auf Brettern aus **echten** Partien waren es 35,2 s und
> 27,7 % — jeder dritte Kampf ging an die Uhr statt ans Brett. Die
> Begründung dort sagt jetzt, woher die Zahl kommt und dass sie am Zeitraffer
> hängt.
>
> **Was dabei kaputtging, ist am 05.09.2026 behoben:** Die Marken-Schwelle 6
> stand in 187.730 Antritten **kein einziges Mal** mehr, die Schwelle 4 nur
> noch in 1,2 %. Ursache waren zwei Dinge, und in dieser Reihenfolge sind sie
> angegangen worden. Erstens spielte der Bot gar nicht auf Marken hin
> (`MARKEN_GEWICHT` in `bot.ts` war 25 gegen Einheitenstärken von 130 bis
> 970); er rechnet den Synergie-Zuwachs jetzt aus der Tabelle aus
> (`heerStaerke`) und stellt danach auch auf. Zweitens standen die Schwellen
> zu hoch: Ein Brett fasst so viele Einheiten, wie der Sitz Level hat, und auf
> Level 6 kommt ein Bot in 0,04 % der Antritte — sechs Träger waren
> arithmetisch unmöglich. Die Schwellen liegen deshalb bei **2/3/5**, die Boni
> der beiden oberen Stufen um den Trägeranteil gekürzt. Die Probe prüft die
> höchste Schwelle wieder. Volle Zahlen: sechste Messung in
> `docs/spiele/auto-battler-konzept.md`.
>
> **Was das gekostet hat, ist am selben Abend zurückgeholt worden:** Ein Bot,
> der auf Synergien spielt, baut stärkere Bretter, und stärkere Bretter
> kämpfen länger — die Partie war von 7:27 auf 8:25 gewachsen und lag über
> Robins acht Minuten. Robin hat entschieden, die Marken zu lassen und die
> Partie über die Startleben zu kürzen: **`startLeben` steht seitdem auf 12**
> (vorher 14). Gemessen über 5.000 Partien zu viert: **7:23 im Median bei 9
> Runden**, Schwellen 78,9 % / 35,2 % / 0,3 %.
>
> **Neun Runden sind nachgezählt worden**, weil in `kampf.ts` und `regeln.ts`
> lange stand, vor Runde 10 stehe kein ausgebautes Brett. Über 500 Partien
> trifft das nicht zu: Wer ausscheidet, hat im Schnitt 3,35 Einheiten auf dem
> Brett, kein einziges Ausscheiden geschah mit höchstens zweien, und das
> früheste liegt in Runde 5. Was die Runde kostet, ist das obere Ende — vier
> Einheiten stehen in 15,2 % statt 21,0 % der Antritte, und daran hängt die
> höchste Schwelle (0,3 % statt 0,9 %). Die Sätze im Code sagen das jetzt mit
> Zahlen.
>
> **Was offen bleibt:** 9,5 % der Kämpfe laufen in die Höchstdauer von 45 s
> statt der 4,4 % von vorher. Die Startleben können daran nichts ändern, sie
> nehmen Runden und nicht Sekunden; das Ziel wäre der Rüstungsbonus. Ebenfalls
> offen: Krieger steht bei ×1,56, Elementar bei ×0,22 — beide Zeilen stehen
> auf dem Board.
>
> **Beide Zeilen sind am 05.09.2026 erledigt** (siebte Messung, Abschnitt in
> `docs/spiele/auto-battler-konzept.md`). Die Ursache lag bei Elementar, und
> zwar nicht im Bonus, sondern in der Zusammensetzung: Alle fünf Träger waren
> Fernkämpfer, die Marke hatte keine Vorderreihe. Das **Irrlicht** ist jetzt
> eine Wache mit Reichweite 1 (und hat dafür Naturwesen abgegeben);
> Funkenlehrling, Frostweberin und Sturmrufer sind auf die Mitte ihrer
> Kostenstufe gehoben. Elementar steht damit bei **×0,83** (Gegenprobe ×0,92)
> statt ×0,25, und **Krieger ist von selbst auf ×1,13 gefallen** — an ihm wurde
> nichts geändert, er stand nur über einem Schnitt, den eine kaputte Zeile nach
> unten zog. Die Spanne der gezählten Marken ist ×0,83 bis ×1,24. Startleben,
> Zeitraffer, Schwellen und Synergieboni sind unangetastet, die Spielzeit liegt
> unverändert bei 7:10 im Median.
>
> Der zweite Befund von damals hat sich mit der Ladenregel **von selbst
> erledigt**: Die Bot-Gangart `hart` lag nach dem Zeitraffer hinter `normal`
> (77 : 107,7 über 400 Partien zu viert, davor 119 : 94) und schlägt sie jetzt
> wieder (140 : 86,7, nachgemessen am 05.09.2026). Die Board-Karte dazu ist auf
> diesem Stand nicht mehr nachstellbar. Die Probe in `bot.test.ts` behauptet
> die Reihenfolge seitdem wieder: Sie hatte sie aufgegeben, weil sie an einem
> Tag zweimal gekippt war — inzwischen ist eingekreist, dass beide Male der
> **Laden** und nicht die Partielänge dahinterstand (Befund 7 in
> `docs/spiele/auto-battler-konzept.md`, Werkzeug `werkzeug/gangarten.mjs`).
> Vier Messungen über zwei Saatbasen zeigen in dieselbe Richtung.
>
> **Am 06.09.2026 nachgezogen — die Zahl 140 : 86,7 gilt nicht mehr, sie steht
> jetzt bei 228 : 57,3.** Was `hart` damals trug, war allein die fehlende
> Patzerquote; die beiden Tempo-Schrauben lagen in der Streuung und blieben
> deshalb stehen. Über sechs Saatbasen gemessen ist eine der beiden aber kein
> Nullwert, sondern ein Minus: Ohne die Bedingung „Brett voll" kauft der Bot
> Feldplätze, auf denen nichts steht. `nurBeiVollemBrett` steht bei `hart`
> seitdem auf `true`, `polster` auf 2 statt 4; die Reserve bleibt bei 0 und
> trägt das Tempo. Damit wirkt jede der vier Schrauben messbar, und der
> Kontrolllauf ist wieder neutral (98,7 statt der 110 bis 116, die über drei
> Basen gemessen waren). Neu am Werkzeug: `--schraube name=wert` stellt eine
> einzelne Schraube um, ohne `bot.ts` anzufassen.
>
> **Fünf Entscheidungen, die man sonst nachrecherchieren müsste:**
>
> 1. **Kein Reihum.** Alle Sitze rüsten gleichzeitig, wie bei Eiland.
>    `currentActor` nennt trotzdem den kleinsten noch nicht bereiten Sitz,
>    sonst bekäme der Tisch von der Plattform keinen Timer. Wer handeln
>    darf, entscheidet allein `darfHandeln` in `partie.ts`.
> 2. **Der Zufallsstrom hängt an (Saat, Sitz, Wurfnummer)** und nicht an
>    einem Generatorzustand im Snapshot — sonst hinge der Ladeninhalt an
>    der Reihenfolge, in der die Nachrichten gleichzeitig handelnder Sitze
>    eintreffen.
> 3. **`legalActions` zählt das Verschieben von Einheiten nicht auf.** Es
>    wäre ein Paar aus 19 Plätzen, also bis zu 342 Einträge in jeder Sicht.
>    Damit der Client trotzdem keine Regel nachbaut, steht die einzige
>    Einschränkung als Zahl in der Sicht (`feldplaetze`/`belegt`). Weil man
>    einer Liste nicht ansieht, dass sie unvollständig ist, sagt die Meta
>    des Moduls es ausdrücklich: **`legalActionsUnvollstaendig: true`** —
>    ein neues, optionales Feld in `GameMeta`, das
>    `plattform-invarianten.test.ts` auswertet (dort „Falle 5"). Ohne das
>    Feld scheitert die Invariante zu Recht daran, dass der Bot einen Zug
>    wählt, den die Liste nicht nennt.
> 4. **Der Katalog kommt nur einmal.** `viewFor` liefert ihn ausschließlich
>    bei `seit === 0`, also bei jedem `join` und danach nie wieder
>    (`SICHT_MARKE`). Der Bildschirm **muss** ihn deshalb festhalten — wer
>    das vergisst, hat ab dem zweiten Rundruf weder Namen noch Werte und
>    zeichnet leere Karten.
> 5. **Ziehen läuft über Pointer-Ereignisse, nicht über HTML5-Drag.**
>    `dragstart` gibt es auf iOS und Android nicht. Getroffen wird über
>    `document.elementFromPoint`, weil die Zeigererfassung jedes
>    `pointerup` an die gezogene Einheit zurückschickt; die entscheidende
>    CSS-Zeile ist `touch-action: none` auf `.tr-einheit[data-fassbar]`,
>    ohne sie deutet der Browser die Bewegung als Rollen. Daneben steht
>    **immer** der zweite Weg: antippen — auswählen — antippen.
>
> Die Kampfphase existiert als Naht: `wendeKampfausgang(partie, ausgaenge)`
> bucht Schaden, Serie und Ausscheiden. Bis es eine Simulation gibt, löst
> `ohneKampfWeiter` sie schadensfrei auf — ein ausdrücklicher Platzhalter,
> damit kein Tisch in der Kampfphase hängen bleibt. Endlich bleibt die
> Partie über `rundenGrenze` (Vorgabe 30).
>
> **Zwei Kerne, ein Spiel — was mit dem zweiten Zweig geschah.** Am
> 04.09.2026 lagen zwei unabhängig gebaute Regelkerne für dasselbe Spiel
> auf zwei Zweigen: `…-regelkern-als-paket-72f4bf8d` (vollständig, als
> `game-runenheer`) und `…-9cc7e1e2` (nur Katalog und Verschmelzen, als
> `game-tafelrunde`). Übernommen ist der **vollständige**, umbenannt auf
> den entschiedenen Namen `game-tafelrunde`. Der zweite Zweig ist damit
> gegenstandslos; sein Katalog hat 15 Einheiten statt 22, sonst deckt er
> sich in der Absicht. Beide Zweige liegen noch auf `origin`.

> **Eine Einzelübernahme nach `main` muss den Zeitstempel ihrer Migration
> anfassen.** Der Drizzle-Migrator vergleicht ausschließlich Zeitstempel
> (`pg-core/dialect.js`: `Number(lastDbMigration.created_at) <
> migration.folderMillis`), nicht Hashes: Er wendet alles an, was NEUER ist
> als der jüngste Eintrag in der Datenbank. Wer eine Migration mit hoher
> Nummer vorzieht, macht damit alle übersprungenen Nummern für immer
> unerreichbar — der Deploy sieht grün aus, die Spalten fehlen. Am
> 27. August ging `0023_mememory_zufallsgurt` deshalb mit `when`
> 1787050000000 nach `main` (statt 1787300000000), also VOR
> `0021_bro_jetons` und `0022_google_login`, die dort noch fehlen. Beim
> großen Merge holt `main` den staging-Wert nach und die Migration läuft
> einmal erneut — sie ist `IF NOT EXISTS` und damit wiederholbar. Am
> 28. August dasselbe mit `0024_mememory_ton`: hier 1787400000000, auf
> `main` 1787060000000. Es ist kein Einzelfall, sondern die Regel, solange
> `main` Lücken im Journal hat.

> **Ein bekannter Wackler:** `realtime.test.ts`, „eine regelwidrige Aktion
> wird abgewiesen, ohne den Tisch zu beschaedigen" fällt unter der Last des
> vollen Laufs gelegentlich um (erwartet 2, bekommt 3). Allein laufen die
> elf Tests der Datei durch. Er ist älter als die Arbeiten vom 26./27. August.

> **Mememory ist am 22. August 2026 live gegangen.** Memory-Duell zu zweit:
> 4×6 Karten, zwölf von vierundvierzig KI-erzeugten Meme-Motiven je Partie,
> Online-Match-Suche über die gewöhnliche Tischliste, eigener Bildschirm
> statt Kartentisch (wie Feldherr). Neues Paket `@brauweg/game-mememory`
> (**31 eigene Tests**),
> `Mememory.tsx` im Client, ein Eintrag mehr in `MODULES`. Bauplan,
> Architekturentscheidungen und Bildbestellung: `docs/MEMEMORY-PLAN.md`
> und `docs/ASSETS-MEMEMORY.md`.
>
> **Drei Dinge daran sind für andere Spiele interessant:**
>
> 1. **Die Schaupause macht das Zurückdrehen.** Zwei ungleiche Karten
>    bleiben liegen und drehen dann zurück — das ist eine Uhr, und ein
>    Spielmodul ist uhrlos. Gelöst über `interludeMs`/`advanceInterlude`:
>    Das Modul nennt die Dauer, die Plattform misst sie. Ein eigener Timer
>    im Modul überlebte keinen Serverneustart.
> 2. **Neu: `GET /api/games/:gameId/aktiv`.** Zählt besetzte Plätze an
>    wartenden **und** laufenden Tischen. `listTables` filtert auf
>    `status='waiting'` — wer spielt, ist darin unsichtbar, und eine
>    Anzeige „N aktive Spieler", die beim Spielstart auf null fällt, ist
>    schlechter als gar keine. Die Zeile kennt kein einzelnes Spiel.
> 3. **Eine neue Spielkennung muss an vier Stellen stehen**, nicht an der
>    einen, die CLAUDE.md nennt: `GameId`-Union (game-api), `MODULES`
>    (registry.ts), **`gameIdSchema` in `http/app.ts`** und die feste Liste
>    im Registry-Test. Fehlt die dritte, übersetzt alles grün und jeder
>    Aufruf endet im Zod-Fehler.
>
> Geprüft wurde mit zwei angemeldeten Sitzungen auf zwei Ursprüngen
> (`localhost:3000` und `127.0.0.1:3000` haben getrennte Cookie-Töpfe) —
> eine Partie über volle zwanzig Paare bis zum Abschlussblatt.
> **Nicht geprüft: das Aussehen.** Im Sitzungsbrowser lässt sich kein
> Bildschirmfoto machen; belegt sind Aufbau, Maße, Farben und Verhalten,
> nicht der Auftritt. Vor `main` gehört das einmal an ein echtes Handy.
>
> **Nachbesserung am selben Tag (Rückmeldung vom Gerät):** Das Brett ging
> von 5×8 auf 4×6 — die Kartenbreite hängt allein an der Spaltenzahl, zwei
> Zeilen weniger hätten die Bilder nur höher und seitlich stärker
> beschnitten gemacht (T-17). Dazu: Nur fertige Paare sind blass, eine
> gerade umgedrehte Karte nicht mehr (das kam vom `disabled`-Merkmal am
> Knopf, T-15), und die Karte dreht in zwei Stufen, damit während der
> Bewegung nie eine leere Fläche zu sehen ist (T-16).
>
> **Vierter Punkt für die Plattform: der Nachrichtentyp `reaktion`.**
> Ein Emoji, das über den Tisch fliegt — wie ein Zuruf ein Moment und kein
> Zustand, aber viermal je Sekunde statt alle zwei Sekunden, ohne
> Besitzprüfung und ohne Katalog: Über die Leitung geht nur eine **Nummer**
> aus dem Zeichenvorrat des Clients. Der Server erfährt nie, welches Emoji
> das ist — aus einer Zahl lässt sich niemand beleidigen.
> **Achtung bei jedem weiteren neuen Nachrichtentyp:** `useTable` behandelt
> alles Unbekannte als Sicht, ein älterer Client hätte davon das Brett
> geleert. Die Reaktion geht deshalb nur an Verbindungen ab Modulversion 2.
>
> Reibungsstellen beim Bauen — auch eigene Fehler — stehen gesammelt in
> `docs/MEMEMORY-TICKETS.md` (22 Einträge und eine Gesamteinschätzung).

> **Der Vorschlagskasten ist neu (26. August 2026).** Ein neues Meme ist
> seitdem kein Commit mehr: Briefkasten im Mememory-Menü, Bild aus der
> Galerie, im Browser selbst zuschneiden, einreichen. Die Aufsicht
> (Testkonto) lädt über denselben Knopf direkt ins Spiel, gibt Wartendes
> frei oder lehnt es ab und kann ein freigegebenes Bild wieder herausnehmen
> — alles vom Handy, alles ohne Deploy. Ganzer Bauplan, Endpunkte und
> Grenzen: **`docs/MEMEMORY-VORSCHLAGSKASTEN.md`**.
>
> **Drei Dinge daran sind für andere Spiele interessant:**
>
> 1. **Hochgeladene Bilder gehören in die Datenbank, nicht auf die Platte.**
>    Railway baut bei jedem Deploy ein frisches Abbild; alles, was der
>    laufende Dienst schreibt, ist danach weg. Gespeichert wird als
>    data-URL in einer Textspalte wie `account.avatar`, ausgeliefert als
>    Bytes. Die Bytesprüfung dafür steht jetzt geteilt in
>    `packages/server/src/bilder.ts` — eine kopierte Sicherheitsprüfung
>    wird irgendwann nur an einer Stelle nachgezogen.
> 2. **Inhalt kommt über die Tisch-`config` ins Modul.** Der Client hängt
>    die freigegebenen Kennungen als `zusatz` an; das Modul bleibt rein und
>    weiß nicht, dass es hochgeladene Bilder gibt. Weil die Liste im Tisch
>    steht, ändert eine Freigabe keine laufende Partie mehr. **Ergänzend
>    und nicht ersetzend**, weil der Client die Grundkennungen gar nicht
>    kennt — sonst bräuchte er eine zweite Abschrift von `MOTIVE`.
> 3. **Ein Vorsatz in der Kennung spart einen Abruf.** Was mit `hoch-`
>    beginnt, kommt aus der Datenbank, alles andere aus `public/`. Ohne ihn
>    müsste der Bildschirm erst einen Katalog laden, bevor er die erste
>    Karte zeichnen kann.
>
> **In der Produktion muss dafür die eigene Adresse in der Railway-Variablen
> `STAFF_EMAILS` stehen** — sie wird beim Serverstart angewandt, und es gibt
> bewusst keinen Endpunkt, über den man sich das Merkmal selbst gibt.
>
> **Nachgelegt am selben Tag: der Stapel.** Man wählt jetzt mehrere Bilder auf
> einmal und schneidet sie nacheinander zu („Bild 2 von 5", Überspringen,
> Bilanz am Ende). Drei Lehren daraus, die für jede weitere Massenauswahl
> gelten: **nur das aktuelle Bild entpackt halten** (zehn Handyfotos als
> `ImageBitmap` sind dreistellige Megabyte, und das Telefon wirft dafür den
> Tab weg); **eine unlesbare Datei überholen statt anhalten** (eine HEIC aus
> der iOS-Galerie darf neun brauchbare Memes nicht mitreißen); und **eine
> Mengengrenze vor der Arbeit prüfen, nicht danach** — dafür gibt es
> `GET /api/mememory/eigene`, und jede Einreichung führt den Rest (`frei`)
> gleich mit zurück.
>
> **Und am selben Tag noch: Bearbeiten und der Namensblitz.** Im Bestand
> ändert ✎ Name und Zuschnitt eines schon freigegebenen Motivs — **unter
> derselben Kennung**, damit ein Tisch, der es in seiner `config` stehen hat,
> keine leere Karte bekommt. Der Preis dafür ist der Zwischenspeicher der
> Browser, und den löst die Auslieferung mit **ETag** statt fünf Minuten
> Frist. Wird ein Paar gefunden, blitzt sein Name groß über dem Brett auf.
> **Animiert wird ausschließlich mit `transform` und `opacity`** — nur diese
> beiden laufen im Compositor; alles andere ruckelt auf dem Telefon, gerade
> während gleichzeitig Karten drehen. Die Kurve steht gemessen in
> `docs/MEMEMORY-VORSCHLAGSKASTEN.md`.
>
> **Sammlung und Emote-Gurt (27. August 2026).** Wer ein Motiv in einer
> Partie aufdeckt, hat es gesammelt; im Menü wählt man aus der Sammlung bis
> zu **drei** aus, und die ersetzen am Tisch den Emoji-Knopf. Zwei Dinge
> daran sind für die Plattform interessant: **Der Reaktionskanal trägt jetzt
> auch eine Zeichenkette** (`motiv`) statt nur einer Zahl — der Grundsatz
> „aus einer Zahl lässt sich niemand beleidigen" hält trotzdem, weil nur die
> FORM durchkommt und das Bild dahinter ohnehin nur ausgeliefert wird, wenn
> es freigegeben ist. Und **Modulversion 3**: Ein Client der Version 2 kennt
> die Nachricht, nicht aber das Feld, und zeigte sonst das Emoji Nummer 0 —
> der Gateway lässt Motive deshalb erst ab 3 durch. Dazu Migration
> `0020_mememory_sammlung` (Sammlung je Konto, Teilindex für die drei
> Gurtplätze).
>
> **Gemeldet wird vom Client**, weil nur er weiß, was aufgedeckt wurde; der
> Server müsste dafür in den Spielzustand sehen. Die Sammlung ist deshalb
> bewusst Schmuck ohne Preis oder Vorteil — wer sich Bilder in eine Liste
> lügt, betrügt niemanden außer sich.
>
> **Und ein Gegner aus dem Rechner (27. August 2026).** Unter der Match-Suche
> steht „Gegen die KI spielen"; der Bildschirm „KI-Match erstellen" hat vier
> Stufen (leicht / mittel / schwer / Experte). Ganzer Bauplan:
> **`docs/MEMEMORY-KI.md`**. Zwei Dinge daran sind für andere Spiele
> interessant:
>
> 1. **Ein merkfähiger Bot braucht Zustand, keine schlauere Sicht.**
>    `botAction` bekommt nur die gefilterte Sicht, und die trägt bewusst
>    keine Liste gesehener Karten. Also liegt das Gedächtnis im
>    PARTIEZUSTAND, und `viewFor` legt es genau dem Sitz bei, der in
>    `config.botStufen` steht — ein Mensch bekommt weiterhin nichts.
> 2. **Wer im Zustandsübergang würfelt, würfelt aus der Saat.** Die
>    Vergessensproben laufen in `act`/`advanceInterlude` und müssen nach
>    einem Serverneustart aus dem Snapshot dasselbe ergeben; dafür trägt der
>    Zustand Saat und Zugnummer. Die Zugwahl des Bots darf dagegen weiter
>    `Math.random()` benutzen — sie wandert als Aktion in die Zugliste.
>
> Dadurch steigt `SNAPSHOT_VERSION` auf 2. **`deserialize` nimmt die 1
> weiterhin an** und ergänzt die neuen Felder: Sonst bräche der Deploy jede
> laufende Partie.
>
> **Vier Ecken statt zweier Leisten (27. August 2026).** Am Brett steht jetzt
> in jeder Ecke ein Spieler — Name in Weiß, Punktzahl in seiner Farbe,
> dazwischen ein Halbhochpunkt. **Jeder sieht sich selbst unten links**, der
> nächste Sitz gegenüber oben rechts, der dritte oben links, der vierte unten
> rechts. Die Farbe hängt am SITZ (0 blau, 1 rot, 2 gelb, 3 grün) und ist
> deshalb auf jedem Gerät dieselbe. Ein Puck in der Spielerfarbe wandert zu
> dem, der am Zug ist; Reaktionen starten in der Ecke ihres Absenders und
> fliegen in die Mitte. Ganzer Bauplan: **`docs/MEMEMORY-ECKEN.md`**.
>
> **Noch am 27. August: Stufenregler, Kartenstapel, Zufallsgurt.** Ganzer
> Bauplan: **`docs/MEMEMORY-HEIM.md`**, Abschnitte 9 bis 11. Zwei Dinge daran
> gelten auch fuer andere Spiele:
>
> 1. **`CreatePartyOptions` traegt jetzt `botSeats` und `botLevel`** (beide
>    optional). Der Grund: Ein Modul, dessen Bot ein GEDAECHTNIS hat, muss den
>    Platz dafuer beim Aufbau der Partie anlegen — spaeter entsteht kein
>    Zustand mehr. `botAction(view, level)` bekommt die Stufe erst beim Zug und
>    damit zu spaet. Ohne diese beiden Felder waere der Staerkeregler beim
>    Auffuellen eines wartenden Tisches ein Knopf, der sich bewegt und nichts
>    tut — der Regelsatz steht seit dem Erstellen fest, die Tischeinstellung
>    `botLevel` nicht.
> 2. **Eine Spalte am Konto schlaegt eine eigene Tabelle**, wenn das, was sie
>    beschreibt, ohnehin nur an einer bestehenden Zeile haengt. Das Schloss
>    eines Gurtfachs sitzt in `mememory_sammlung.gesperrt` und nicht in einer
>    Fachtabelle: Der Gurt IST die Spalte `platz`, ein Fach ohne Motiv gibt es
>    nicht.
>
> **Am Abend des 27. August: Menü zum Wischen, Sammlungsseite, Kühlung.**
> Ganzer Bauplan: **`docs/MEMEMORY-HEIM.md`**. Vier Dinge daran gelten auch
> für andere Bildschirme:
>
> 1. **Seiten zum Wischen gehören auf eine Rollfläche mit Rastpunkten**
>    (`scroll-snap`), nicht auf nachgebauten Fingercode — Schwung und
>    Rückfederung kommen so vom Gerät. Die Falle ist die Startseite: Eine
>    Rollfläche steht beim Aufbau links, und die Mitte lässt sich erst
>    einstellen, wenn die Breite feststeht. `Heim.tsx` setzt so lange nach,
>    bis es einmal geklappt hat.
> 2. **Ein Schriftzeichen im Knopf lässt sich nicht zentrieren.** Der Browser
>    zentriert nach VORSCHUBBREITE, nicht nach Tinte; was links und rechts vom
>    Strich Luft ist, entscheidet die Schrift. Gemessen: `✕` 3,4 px nach
>    rechts (von 34), `×` 2,2 px zu tief, `♪` 2,3 px zu tief. Symbole sind
>    jetzt Pfade in `client/src/zeichen.tsx`. Die gelieferten BILDdateien
>    unter `public/hub/` waren dagegen alle in Ordnung — und drei von Hand
>    geschriebene SVG-Umrisse desselben Tages saßen alle daneben. Wer einen
>    Umriss schreibt, misst ihn nach.
> 3. **Eine Sperre, die man sieht, braucht die Uhr im `setTimeout`** und nicht
>    in der Animation: Eine CSS-Animation friert im verdeckten Tab ein, ein
>    `setTimeout` wird nur gedeckelt. Die Kreisbewegung selbst sind zwei
>    gedrehte Halbscheiben (reines `transform`) und kein `conic-gradient` —
>    dessen Winkel bewegt sich nur mit `@property`, und wo die fehlt, bliebe
>    der Film für immer stehen.
> 4. **Ein verlassener KI-Tisch wird geschlossen, ein Online-Tisch nicht.**
>    Maßgeblich ist die BESETZUNG (genau ein Konto, sonst Bots), nicht die
>    Sichtbarkeit. Die Partie wird weggeworfen (`verwirf`) und nicht
>    abgerechnet — sonst wäre Aufgeben eine Abkürzung zu Trophäen.
>
> **Am selben Nachmittag kam das Spiel dazu: 2 bis 4 Sitze sind jetzt echt.**
> `SEAT_COUNTS` steht auf `[2, 3, 4]`. Ganzer Bauplan:
> **`docs/MEMEMORY-MEHRSPIELER.md`**. Drei Dinge daran sind für andere
> Spiele interessant:
>
> 1. **Mehr Spieler heißt nicht größeres Brett.** Vier Spalten sind auf einem
>    Handy die Grenze, also warten die zusätzlichen Karten (acht je Spieler
>    ab dem dritten) auf einem **Stapel** und kommen nach, sobald acht Plätze
>    frei sind — und dabei wird das ganze Brett neu gemischt. Damit dauert
>    eine Partie für jeden gleich lang, egal zu wie vielen.
> 2. **Eine Bewegung, die den ganzen Zustand umbaut, braucht einen eigenen
>    Pausenzustand.** `Pause` hat den Wert `mischen` bekommen: Die Plattform
>    misst 2200 ms, in denen der Client die Karten zusammenschiebt und neu
>    austeilt. Läge das Mischen in `beendePause`, spränge das Brett in einem
>    einzigen Bild um.
> 3. **`fill: forwards` ist eine Falle, wenn die Uhr stehenbleiben kann.**
>    Eine Animation, die nicht zu Ende läuft (gesperrtes Telefon,
>    Hintergrund-Tab, nicht zeichnender Sitzungsbrowser), hält die Elemente
>    fest, wo sie aufgehört hat — und die nächste Messung liest genau diese
>    Stelle. Wer misst, bricht vorher ab. Hat einen halben Nachmittag
>    gekostet.
>
> Die Online-Suche hat dafür **getrennte Töpfe** je Gegnerzahl bekommen
> (eins gegen eins, zwei oder drei), der KI-Bildschirm eine Zeile je Gegner
> mit eigener Stufe, und der Wartebereich eines Drei- oder Vierertisches den
> Knopf „Mit Bots auffüllen".
>
> **Gesammelt wird nur noch das SELBST geholte Paar.** Vorher zählte jede
> umgedrehte Karte, auch die des Gegners — damit war die Sammlung nach drei
> Partien voll und bedeutete nichts. Jetzt kostet ein Bild einen Punkt, und
> im Spiel blitzt „Gesammelt" unter dem Namen auf. **Ein Meme je Sekunde**
> statt vier: Emojis bleiben bei vier, ein Bild quer über das Brett bekommt
> einen eigenen Deckel (Client und Gateway).

> **Die Tür ist auf (27. August 2026, abends, auf `staging`).** Drei Dinge
> für die Öffnung von `main`:
>
> 1. **Registrierung ohne Einladungscode.** `inviteCode` ist überall optional
>    (Schema, Service, Client); ein EINGEGEBENER Code wird weiter geprüft und
>    verbraucht — ein Tippfehler soll ein Fehler bleiben, kein stilles
>    Ignorieren. Der Beta-Clan-Beitritt gilt weiterhin für jedes neue Konto.
> 2. **Anmelden mit Google.** Neue Spalte `account.google_sub` (Migration
>    `0022`), `POST /api/auth/google` prüft das ID-Token über Googles
>    tokeninfo-Endpunkt (`aud` gegen die eigene Client-ID — DAS ist die
>    Sicherung, nicht die Signatur allein). Zuordnung: erst `sub`, dann
>    bestätigte E-Mail (verknüpft), sonst neues Konto ohne Passwort und ohne
>    Bestätigungsmail. **Der Knopf erscheint nur, wenn der Server über
>    `GET /api/auth/google/config` eine Client-ID nennt** — sie kommt aus der
>    Railway-Variablen `GOOGLE_CLIENT_ID` und ist bewusst KEINE
>    Build-Variable. Achtung CSP: `accounts.google.com` steht jetzt in
>    `script-src`, `frame-src`, `style-src`, `connect-src` — auf dem
>    Vite-Entwicklungsserver fällt ein Fehler dort nie auf (keine
>    Richtlinie), dieselbe Falle wie beim Runner-Worker. **Offen:** Google-
>    Konten haben keinen Geburtstag (Spalte bleibt null, die 16-Jahre-Frage
>    stellt sich dort nicht), und die Client-ID muss in der Google Cloud
>    Console angelegt und auf Railway gesetzt werden, sonst bleibt der Knopf
>    einfach weg.
> 3. **Poker: Start ab zwei Spielern.** Neue Nachricht `startNow` →
>    `schrumpfeAufBesetzte` (tables/service): leere, nicht mit Bots belegte
>    Plätze fallen weg, die restlichen rücken lückenlos auf 0..n-1 auf, die
>    Rundenzahl geht aufs nächste Vielfache der Rotationsgröße, danach
>    startet `ensureStarted` wie immer. Im Wartebereich steht der Knopf
>    „Jetzt starten" ab zwei Anwesenden. Dazu der Tisch neu sortiert: Gegner
>    in ZWEI REIHEN (drei oben, zwei darunter an den Kanten) statt auf 38 %
>    Höhe — dort lagen sie auf den Brettkarten, auf 375 px bleiben neben fünf
>    Karten keine 96 px je Seite. Einsatz-Pille auf −24 px (bei −8 verdeckte
>    sie die Jetonzahl), Geber-Marke bricht um statt über die Sitzkante zu
>    ragen. Geprüft am Gerät 375×812 mit 2, 3 und 6 Sitzen und zwei echten
>    Konten (Wartebereich → „Jetzt starten" → Partie zu zweit). **Merke beim
>    Prüfen im Sitzungsbrowser: Ein VERDECKTER Tab pausiert CSS-Animationen —
>    halb transparente, versetzt hängende Karten sind dann kein Fehler,
>    sondern die eingefrorene Austeil-Animation.**

> **Poker ist neu auf `staging` (25. August 2026), noch nicht in der
> Produktion.** Texas Hold'em zu zweit bis sechst, für ein Hochkant-Handy
> entworfen: zwei Handkarten, fünf Gemeinschaftskarten, vier Setzrunden —
> und genau **vier Schaltflächen** (Fold · Check · Call · Bet). Anzeigename
> „Poker“ (interne Kennung bleibt `easypoker`). Neues Paket
> `@brauweg/game-easypoker`, `EasyPoker.tsx` im Client, ein Eintrag mehr in
> `MODULES`. Spielauswahl-Banner liegt unter `hub/spielwahl-easypoker.webp`.
>
> **Online ist 6-max.** „Online-Tisch suchen" setzt sich an einen wartenden
> Tisch oder macht einen mit sechs Plätzen auf; wer nicht warten will, füllt
> die freien Sitze mit Computern. „Sofort spielen" nimmt 2–6 Plätze gegen
> Bots. Die Engine kennt Nebentoepfe: Wer all-in weniger setzen kann als die
> anderen, spielt nur um den Topf bis zu seinem Beitrag.
>
> **Der Einstieg hat zwei Knöpfe, nicht einen.** „Sofort spielen" macht einen
> Tisch mit `fillWithBots` auf und ist nach zwei Sekunden im Spiel; „Online-Match
> suchen" geht den Mememory-Weg über die gewöhnliche Tischliste. Der Bot-Tisch
> wird mit `visibility: 'on_request'` angelegt — ein öffentlicher stünde in der
> Lobbyliste, und wer nach einem Menschen sucht, landete mitten in einer
> Botpartie.
>
> **Vier Dinge daran sind für andere Spiele interessant:**
>
> 1. **Der Betrag steht IN der erlaubten Aktion.** `legalActions` liefert
>    `{typ:'mitgehen', betrag:12}` und `{typ:'setzen', betrag:30}` — der
>    Bildschirm schreibt die Zahl auf den Knopf, ohne zu rechnen, und der
>    Server prüft sie beim Ausführen gegen seine eigene Rechnung. Damit kommt
>    ein Setzspiel ohne Schieberegler und ohne Regelwissen im Client aus.
> 2. **Die Schaupause macht das Zeigen** (`interludeMs`/`advanceInterlude`,
>    wie bei Mememory): 1,6 s nach einer Aufgabe, 3,4 s nach einem Zeigen,
>    danach wird von selbst neu gegeben.
> 3. **Der Zufall JE HAND, nicht je Partie.** Die Handnummer steht dabei
>    **vorne** in der Hexkette: `worte()` liest nur die ersten 32 Hexzeichen,
>    eine hinten angehängte Nummer fiele bei einer langen Basis lautlos heraus
>    — und dann bekäme jede Hand dieselben Karten.
> 4. **Die Jetons sind Partiepunkte, keine Währung.** `docs/SPIELE-IDEEN.md`
>    führt Poker unter „Vorsicht geboten", und der Grund steht in `game-api`,
>    Grundsatz 4: Regelwerk und Währung bleiben getrennt. Es gibt deshalb
>    keinen Kauf, keinen Umtausch und keine Verbindung zu Münzen oder
>    Edelsteinen — und die Bildbestellung verbietet ausdrücklich Geld- und
>    Spielbank-Motive.
>
> **Zwei Fallen, die beim Prüfen aufgeflogen sind:**
>
> - **`main { padding: 1rem }` trifft auch diesen Vollbild-Bildschirm.**
>   Gemessen lag der Tisch 16 px vom Rand und war 358 statt 390 px breit. Das
>   Hauptmenü sah richtig aus, weil es eine eigene Polsterung setzt — der
>   Tisch nicht. Dieselbe Falle wie bei Mememory, und sie kommt wieder.
> - **Eine Zahl, die per `requestAnimationFrame` läuft, friert im verdeckten
>   Tab ein.** Topf und Jetonstand klebten über vier Hände hinweg auf ihrem
>   ersten Wert. Der Lauf ist jetzt Zierde mit Sicherheitsnetz: keine
>   Bewegung, wenn `document.visibilityState !== 'visible'`, und eine Uhr, die
>   nach der Laufzeit in jedem Fall auf den Zielwert setzt.
>
> **Geprüft** mit dem gebauten Client auf PGlite, Port 3000, in fünf Formaten
> (360 × 640 · 360 × 800 · 375 × 812 · 390 × 844 · 412 × 915): nichts rollt,
> nichts wird abgeschnitten, die Aktionsleiste bleibt überall im Bild. Dazu
> ganze Partien gegen den Bot — die Summe beider Jetonstände plus Topf blieb
> in jeder Stichprobe genau 400. **Nicht geprüft: das Aussehen.** Im
> Sitzungsbrowser lässt sich kein Bildschirmfoto machen; belegt sind Aufbau,
> Maße, Farben, Kontraste und Verhalten, nicht der Auftritt. Vor `main`
> gehört das einmal an ein echtes Handy.
>
> **BroJetons (27. August 2026).** Poker hat eine eigene Chip-Währung:
> `account.bro_jetons`, Startstapel 1000, im Shop gegen Münzen (40/100/280
> für 500/1.500/5.000). Zurück in Münzen gehen sie nicht. Wer den Tisch
> aufmacht, stellt Mindest-Einsatz und Blinds. Die Plattform zieht den
> Buy-in beim Partiestart ein und zahlt den Reststapel am Ende aus
> (`chip_lock`); das Spielmodul sieht weiter nur Zahlen (`chipStackField`).

> **Skat ist neu auf `staging` (10. August 2026), noch nicht in der
> Produktion.** Das volle Spiel: Reizen nach Reizwert, Skataufnahme oder
> Hand, Drücken, Ansage (Farbe, Grand, Null, Ouvert, Hand, Schneider/Schwarz),
> Kontra/Re, Abrechnung mit Spitzen und Überreizt. Neues Paket
> `@brauweg/game-skat` (**43 eigene Tests**, grün), eigener `SkatTable` im
> Client, ein Sitz mehr in der Registrierung (`MODULES`). Vor `main` gehört
> das eine Runde Probespielen — die Bot-Reizlogik ist bewusst zurückhaltend
> und noch nicht am echten Tisch erprobt.
>
> **Elf schaltbare Tischvarianten** stehen im datengetriebenen Regel-Editor:
> Nur Buben sind Spitze, Patrouillen (beide Buben einer Couleur, je eine
> Spielstufe), Sächsische Spitze (eigene Spielart: wie Grand, aber die ganze
> Ordnung gedreht — Karo-Bube oben, Sieben schlägt Ass, Grundwert 20), Hand
> wird nicht bestraft, Kontra/Re, Hirsch (dritte Stufe der Kette, ×8), Ramsch,
> Schieberamsch, Jungfrauen, Bockrunde, Training.
>
> **Reizrechner:** Der Server liefert in `viewFor` je Spielart Grundwert,
> Spitzen (mit/ohne) und den höchsten ohne Zusatzansage tragbaren Wert
> (`reizHilfe`) sowie die Leiter der jetzt erlaubten Gebote (`reiz.stufen`).
> Der Client malt daraus nur Zeilen und Knöpfe — er rechnet nichts nach, sonst
> stünde die Reizleiter an zwei Stellen. `reizWeiter` nimmt einen Zielwert und
> erlaubt damit das Überspringen von Stufen, wie am echten Tisch.
>
> **Bekannte Lücke (Grafik):** Die Bildblätter reichen nur von Neun bis Ass
> (Doppelkopf-Bereich); Skat braucht auch **Sieben und Acht**. Sie sind seit
> dem 10. August trotzdem **für Skat freigegeben** (`decks.ts`), weil das
> Textblatt im Hochformat die schlechtere Wahl war: Fehlt die Datei, fällt
> genau diese Karte auf die Textdarstellung zurück (`CardFront`, `onError`)
> statt ein kaputtes Bild zu zeigen. Wer Skat mit einem Bildblatt spielt,
> sieht Neun bis Ass gemalt und Sieben/Acht als Textkachel gemischt. Sauber
> wird es erst mit einer Bestellung der fehlenden 7/8-Flächen je Bildblatt
> (`docs/ASSETS-*.md`); die Lücke steht als `DECK_LUECKE` in `decks.ts`.
>
> **Die Textkarte ist jetzt ein SVG mit fester viewBox** statt einer Zeile in
> fester Schriftgröße. Der alte Stand war am Rechner in Ordnung und im
> Hochformat unlesbar — die Karte ist dort keine 50 Pixel breit, die Schrift
> blieb aber bei 1,15 rem und wurde vom Kartenrand abgeschnitten. Der Index
> sitzt oben links, weil in der Hand nur ein schmaler Streifen sichtbar ist;
> das große Farbzeichen steht weit genug rechts, dass es nicht in den Streifen
> der Nachbarkarte ragt. Gilt für alle Spiele, nicht nur für Skat.

Doppelkopf hat außerdem seit dem 10. August **keinen Dreiertisch mehr in der
Lobby** (er war ohnehin vier mit Dauerbot); die Engine kann drei weiterhin.

## Am 19. September: Die Sichten gehen komprimiert über die Leitung

Nachgeprüft wurde, was das Zusehen bei **Tafelrunde** kostet: Seit dem
06.09.2026 bekommt jeder Spieler **alle** Kämpfe der Runde mit vollem
Ablaufprotokoll (`packages/game-tafelrunde/src/sicht.ts`), und die Frage war,
ob das am Handy und im Mobilfunk vertretbar ist.

**Gemessen** wird das ab jetzt mit
`node packages/game-tafelrunde/werkzeug/sichtgroesse.mjs [--sitze 8]`. Es
spielt eine Bot-Partie und legt drei Schnitte nebeneinander — die Sicht wie
heute (`voll`), nur mit dem eigenen Kampf (`eigen`, der Stand vor dem
06.09.2026) und ganz ohne Protokoll (`ohne`) —, jeden roh und gepackt.
Bot-Partie zu acht, Saat 7:

| | größte Sicht | ganze Partie je Spieler |
|---|---|---|
| voll | 60,0 kB roh / **6,6 kB gepackt** | 595 kB roh / **69 kB gepackt** |
| eigen | 23,0 kB / 3,0 kB | 207 kB / 30 kB |
| ohne | 6,8 kB / 1,2 kB | 77 kB / 15 kB |

**Der billigste Schnitt war nicht in der Sicht, sondern im Gateway.** `ws`
lässt `permessage-deflate` (RFC 7692) ab Werk aus, also ging bis zum
19.09.2026 jede Sicht **jedes** Spiels als roher JSON-Text heraus. Jetzt wird
alles über einem Kilobyte gepackt
(`packages/server/src/realtime/gateway.ts`). Ein Ablaufprotokoll ist
tausendfach dasselbe Dutzend Feldnamen und schrumpft deshalb auf ein Neuntel.
6,6 kB einmal je Runde sind auch im Mobilfunk keine Sekunde, und die
Kampfphase dauert länger als das.

Eingestellt ist **kein Kontextübertrag** (`serverNoContextTakeover`), damit
ZLIB nicht je offener Verbindung ein Fenster hält — bei vielen Tischen sind
das sonst Hunderte Kilobyte, die niemand zurückgibt. Die Zahlen oben sind
genau so gemessen, also je Nachricht für sich. Dass die Erweiterung wirklich
ausgehandelt wird, hält `packages/server/test/ws-kompression.test.ts` fest:
Fällt sie weg, steht die Verbindung weiter und die Sichten kommen an — sie
sind nur wieder neunmal so groß, und das merkt niemand, der nicht misst.

**Nachliefern auf Anforderung ist damit vom Tisch.** Es stand als billigerer
Schnitt im Raum, bräuchte einen neuen Weg im Protokoll (die Sicht geht als
Ganzes heraus) und spart nach der Kompression 3,6 kB je Runde — bezahlt mit
einer Rückfrage samt Laufzeit bei jedem Blick auf einen fremden Kampf und mit
einem Zuschauer, der seinen Kampf erst nach einem Umweg sieht.

## Am 11. August: Bot-Spielstärken (Doppelkopf)

**Der Bot hat drei Stufen: Anfänger, Standard, Experte** — eine
Tischeinstellung, gewählt auf einem eigenen Zwischenschirm (`doko-sheet`) im
Wartebereich, und **nur beim Doppelkopf sichtbar**. Anlass war, dass der eine
bisherige Bot für eine ganze Runde zu schwach war.

- **Anfänger** legt immer die billigste erlaubte Karte — verschenkt Augen,
  spart keine Trümpfe. Absichtlich schwach.
- **Standard** ist der bisherige Vereinsspieler (unverändert): Ässe früh,
  Trümpfe halten, dem Partner schmieren, knapp stechen.
- **Experte** zieht bei klarer Trumpfmacht die Trümpfe (führt einen hohen
  Trumpf an statt ein Ass zu cashen) und **sagt Re/Kontra an, wenn das Blatt
  es trägt** — nur die Ansage selbst, nie die Absagenkette (keine 90/60/…).

**Wie die Stufe fließt:** `filters.botLevel` am Tisch (jsonb, **keine
Migration**) → beim Partiestart in `LiveParty.botLevel` übernommen → `playBot`
reicht sie an `module.botAction(view, level)`. Die `botAction`-Signatur im
`game-api` hat dafür einen **optionalen** zweiten Parameter bekommen; die
übrigen Module ignorieren ihn. Gesetzt wird über die neue WS-Nachricht
`setBotLevel` (nur wer am Tisch sitzt, nur solange gewartet wird). Die
Ansage-Legalität rechnet der Server: neues `announceOptions` in der
`PlayerView`, damit der Experte-Bot keine Regel nachbaut und mit einer
illegalen Ansage den Tisch wirft.

> **Offen für den Live-Deploy — Trophäen in Bot-Runden raus.** Aktuell zählt
> ein aufgefüllter Tisch weiter für die Rangliste (`countsForRanking` schließt
> nur *Training* aus, Bots nicht mehr — siehe Kommentar dort). Gewünscht:
> Runden mit Bots geben keine Trophäen. Beim Testen egal, **vor dem echten
> Live-Deploy** aber erledigen. Noch nicht umgesetzt.

**Prüfstand danach:** 149 Doppelkopf, 286 Server, 117 Zauberer, 82 Cambio,
44 Skat, 15 Feldherr — alle grün, `npm run build` sauber.

**Vorsicht beim ersten Bauen in einem frischen Arbeitsbaum:** `npm run build`
im Wurzelverzeichnis, nicht `--workspace @brauweg/server`. Die `.d.ts` von
`@brauweg/game-api` ist sonst der alte Stand, und `tsc` meldet Felder als
fehlend, die im Quelltext längst stehen (`xpBasis`, `interludeMs`).

**Stand der Zweige am Ende des 4. August 2026:** `staging` trägt jetzt auch
den Edelstein-Umbau. Auf `staging` und noch **nicht in der Produktion**
liegen: Währungen, Truhen, Tagesaufgaben, der **gemalte** anziehbare Pinguin,
Clanchat, Clankrieg, Zurufe am Tisch, der erweiterte Shop und der Edelstein
als universelle Währung. Ob und wann das nach `main` geht, entscheidet, wer in
der Sitzung anweist — es braucht keine bestimmte Person (siehe `CLAUDE.md`,
Regel 1).

**Die Historie ist am 4. August umgeschrieben worden** (`git filter-repo`),
um die Bildoriginale aus der Vergangenheit zu entfernen: 977 MB → 143 MB, ein
frischer Klon dauert 7 statt vieler Sekunden. **Alte Klone von vor diesem Tag
sind unbrauchbar — neu klonen, nicht pullen.** Erhalten sind alle 194 Commits
und alle 51 Zweige; `staging` ist dateiweise unverändert geblieben, auf `main`
sind nur die Originale verschwunden.

> **Was dabei fast schiefging, zum Nachlesen:** Der erste Spiegel kam vom
> *lokalen* Repo, dessen `main` auf einem uralten Commit stand — ein
> Spiegel-Push hätte die Produktion zurückgerollt. Und der erste Schnittplan
> hätte die Kartenrückseiten mitgenommen, die `main` noch als PNG
> referenziert. Beides fiel nur auf, weil vor dem Push Zweigstände und
> Dateibäume verglichen wurden. **Vor einem `push --force --mirror` immer
> gegen `git ls-remote` prüfen, nie gegen den lokalen Stand.**

**Der Edelstein-Umbau ist eingearbeitet.** Er entstand in einer Sitzung auf
einer Windows-Maschine ohne Node und war dort nie übersetzt oder getestet;
beim Übernehmen lief beides nach und war grün. Die Einzelheiten und die
Begründungen stehen in [UEBERGABE-EDELSTEINE.md](UEBERGABE-EDELSTEINE.md) —
lesenswert vor allem der Abschnitt über die gewürfelten Kauftruhen, der vor
einem echten Bezahlweg noch einmal auf den Tisch gehört.

`staging` ist an diesem Tag einmal auf ausdrückliche Anweisung nach `main`
gebracht worden (Fast-Forward über 17 Commits), damit Stufen, Testkonten,
Cursors Rundenabschluss und die Doppelkopf-Nachbesserungen gemeinsam auf dem
Produktivsystem zu sehen sind. **Das war eine Ausnahme** — die Regel unten gilt
weiter: `main` wird aus einer Sitzung heraus nicht angefasst.

**Bilder:** `packages/client/public/` liegt bei 39 MB — `karten/` 24 MB,
`hub/` 10 MB. Gemaltes wird als **WebP** ausgeliefert.

**Die Originale liegen seit dem 4. August in einem eigenen Repository:
[`moodsteppi/brauweg-art`](https://github.com/moodsteppi/brauweg-art).**
`packages/client/art/` steht in `.gitignore` und gehört hier nicht mehr
hinein. Grund war der Deploy: Railway lädt bei jedem Bauen das ganze
Repository, und die Originale waren über 800 MB, die weder der Build noch
ein Nutzer je anfasst. Der Weg für neue Bilder steht in `docs/DESIGN.md`
unter „Wo die Originale liegen"; die Umwandlungsanleitung samt Richtwerten
in der README des Archivrepos.

> **Achtung beim Einbauen einer Lieferung:** Zuerst die Dateigröße ansehen.
> Eine Spielkarte liegt bei ~80 kB. Kommt sie mit 1,7 MB, ist es das
> Original und gehört gewandelt — genau das ist zweimal live gegangen.

**Der Ablauf steht in [JETZT-AUSFUEHREN.md](JETZT-AUSFUEHREN.md)** — von der
Lieferung bis zum Push, mit dem eingerichteten Werkzeug und den drei Fehlern,
die dabei schon passiert sind.

**Kein WebP-Werkzeug auf diesem Mac.** Weder `cwebp` noch `magick` noch
`sharp` ist installiert, und `sips` kann WebP zwar lesen, aber nicht
schreiben. Eingerichtet ist es unter `~/bildwerkzeug/`, samt Skript:
`node ~/bildwerkzeug/wandeln.mjs <quelle> <ziel> [karten|szene|wappen]`.
Es liegt außerhalb beider Repositories, weil es zum Rechner gehört und nicht
zum Projekt; eine Kopie liegt im Archivrepo.

---

## Wie hier gearbeitet wird

> **Kurzfassung steht in [`CLAUDE.md`](../CLAUDE.md) im Wurzelverzeichnis.**
> Sechs Regeln auf einer Seite — Agenten lesen die Datei automatisch, diesen
> Abschnitt hier findet nur, wer 800 Zeilen weit kommt. Wer eine Regel
> aendert, aendert beide Stellen.

**Gearbeitet wird gegen `staging`, nicht gegen `main`** (seit 4. August
2026): Zweig von `origin/staging`, Änderung, Zweig pushen, nach `staging`
mergen, `staging` pushen. **Ein Push nach `main` braucht keine bestimmte
Person mehr** — wer in der Sitzung anweist, gibt ihn frei (kurze
Sicherheitsrückfrage, da schwer rückholbar; siehe `CLAUDE.md`, Regel 1).

Der Grund: `main` löst den Deploy aus. Bis dahin lag jede Änderung nach
zwei Minuten auf dem Produktivsystem, auch die, die man erst noch ansehen
wollte.

**Das Testsystem läuft** unter **staging.brauweg-spielen.de** — als eigene
Railway-*Umgebung* im selben Projekt, mit eigenem Postgres. Einzelheiten in
[STAGING.md](STAGING.md). Wichtigste Falle: Variablen gehören in Railway
je Umgebung; wer `STAGE` in der Produktion setzt, hat es auf staging nicht
gesetzt.

**Testkonten** (`account.is_staff`) haben alles: Premium, vollen
Münzstand, alles Kaufbare. Gesetzt wird das ausschließlich über
`STAFF_EMAILS` beim Start — kein Endpunkt, keine Oberfläche. Gefragt wird
an einer einzigen Stelle: `src/entitlements.ts`.

Vor dem Mergen immer `git fetch` — auf den Zweigen landen auch Commits aus
Cursor.

**Ob `gh` geht, hängt am Rechner.** Bis zum 07.09.2026 stand hier, `gh` sei
nicht installiert und das Remote laufe über SSH — beides gilt nicht überall
(auf dem Mood-XPS liegt `gh` 2.97.0, angemeldet, Remote über HTTPS). Erst
`gh auth status && git remote -v` fragen, dann entscheiden: Meldet das ein
angemeldetes Konto, gehen Pull Requests aus der Sitzung heraus. Sonst nicht —
zusammengeführt wird trotzdem nicht am Menschen vorbei, und ein Worker im
Orchestrator merged ohnehin nie. Einzelheiten in `CLAUDE.md` unter „Bauen und
prüfen".

**Fragen vorab bündeln**, dann bis fertig durchbauen — nicht mittendrin
nachfragen.

**Bildbestellungen als Datei.** Neue Grafik wird nicht beschrieben, sondern
bestellt: eine Datei `docs/ASSETS-*.md` mit Maßen, Freihalte-Zonen,
Abnahmekriterien und einer Liste, was **nicht** ins Bild gehört. Der Nutzer
generiert danach und legt die Dateien unter `packages/client/public/hub/`
ab. Bis dahin laufen Platzhalter unter denselben Namen, damit der
Bildschirm vollständig funktioniert.

Drei Fehler sind dabei schon passiert und stehen deshalb in jeder
Bestellung: Schachbrett statt Alphakanal, eingebrannter Text, und
Originalauflösung unter `public/`.

**Sichtproben bei 1400 px: Brauweg hat dort kein Element über die volle
Breite.** Jeder Bildschirm ist `position: fixed` und höchstens 30rem breit
(`.hb`, `.spe`, die Anmeldung 60rem). Dadurch haben `html`, `body` und
`#root` die Höhe 0, und das Sichtprobe-Werkzeug meldet für sie „Kein Element
gefunden“. Alles Schmalere gilt bei 1400 als Ausschnitt und zählt nicht, und
der Server schickt die Fertigmeldung zurück. Bei DreckBro ist das im November
2026 dreimal passiert. **Der Weg, der funktioniert:** In beiden Arbeitsbäumen
(Ausgangsstand und eigener Zweig) vor `</head>` von
`packages/client/index.html` eine Messhilfe einfügen, **nicht committen**:
`<style data-messhilfe>html,body{min-height:100dvh}</style>`. Dann ist `body`
so groß wie das Fenster (1400 × 900). Fixed-Bildschirme malen ohnehin in das
Fenster, das Bild zeigt also genau, was ein Nutzer sieht. Alle vier Proben
mit `--selektor body` auf derselben Seite aufnehmen und die Messhilfe danach
mit `git checkout -- packages/client/index.html` zurücknehmen. In die App
gehört sie nicht: Dort ändert sie nichts Sichtbares, wäre aber eine Zeile, die
nur für ein Werkzeug da ist. Die Probeseite von DreckBro hat zusätzlich einen
eigenen Rahmen `[data-probe-seite]` (Vorbild
`packages/client/src/proben/dreckbro/ProbeDreckBro.tsx`); er ersetzt die
Messhilfe aber nicht für das Vorher, weil der Ausgangsstand ihn nicht kennt.

**Migrationen** laufen in der Produktion automatisch (`MIGRATE_ON_BOOT` ist
gesetzt). Die Drizzle-Snapshots sind nicht durchgängig gepflegt —
`db:generate` erzeugt deshalb Anweisungen für längst vorhandene Spalten.
Migrationen werden von Hand geschrieben und im Journal eingetragen; zuletzt
`0012_waehrungen_truhen_aufgaben` (`account.gems` plus vier Tabellen:
`chest_claim`, `quest_progress`, `account_cosmetic`, `account_avatar`).
Durchgehend mit `IF NOT EXISTS` und einem `DO $$`-Block für den Enum-Typ — sie
darf zweimal laufen, ohne zu brechen. Davor `0011_erfahrung` (`account.xp`) und
`0010_testkonten` (`account.is_staff`).

Die 0009 legt `account_game_theme` an und übernimmt die bisherigen Werte
aus `account.card_deck` und `account.table_scene` nach `doppelkopf`. **Die
beiden alten Spalten stehen absichtlich noch da** und werden nicht mehr
gelesen: Fällt ein Deploy zurück, läuft die vorige Fassung damit weiter.
Sie dürfen weg, sobald dieser Stand eine Weile stabil läuft.

---

## Zwei Währungen, Truhen, Tagesaufgaben, Pinguin

Steht seit dem 4. August auf `staging`, geprüft an der laufenden Anwendung:
Truhe geöffnet, Aufgabenstand gelesen, Hut für 120 Münzen und Krone für 40
Edelsteine gekauft, angezogen, ausgezogen — dazu die Fehlerpfade (zweimal
öffnen, gesperrte Stufentruhe, zu wenig Münzen, Geschenk kaufen).

**Zwei Währungen, einseitiger Umtausch.** **Münzen** (`account.coins`) fallen
aus Truhen und Tagesaufgaben, **Edelsteine** (`account.gems`) nur aus Kauf oder
Geschenk. Seit dem Edelstein-Umbau gilt: **Geld kauft nur Edelsteine,
Edelsteine kaufen alles andere** — zum Kurs von 15 Münzen je Edelstein.

**Der Umtausch läuft nur in eine Richtung, und das ist keine Regel in einem
Kommentar, sondern eine fehlende Funktion:** Es gibt `edelsteineZuMuenzen()`
und bewusst nichts daneben. Solange aus Münzen keine Edelsteine werden, ist
keine Truhe und keine Tagesaufgabe ein Weg zu etwas, das Geld kostet. **Wer
`muenzenZuEdelsteinen()` ergänzt, bricht das Wirtschaftsmodell.**

**Jede Buchung läuft über `src/waehrung.ts`** — die einzige Stelle, an der ein
Guthaben sich ändert. Die Deckungsprüfung steht in der WHERE-Klausel und nicht
davor: `select` und danach `update` sind zwei Schritte, und zwischen ihnen passt
ein zweiter Kauf. So kann ein Stand bauartbedingt nie unter Null geraten.
Testkonten (`is_staff`) zahlen nicht, und ihr Stand schrumpft dabei nicht.

**Der VIP-Platz oben rechts ist jetzt der Edelstein.** VIP ist kein Guthaben,
sondern ein Zeitraum, und steht deshalb im Shop-Regal. So bleiben es drei
Pillen wie bisher — vier wären auf einem Hochkant-Handy eine zu viel.

**Truhen** (`src/truhen.ts`): eine **Tagestruhe** je Kalendertag (Holz, 1 bis 3
Münzen) und **elf Stufentruhen** bei den Stufen 2, 3, 5, 8, 12, 16, 20, 25, 30,
40, 50, in fünf Graden bis Diamant (60 bis 100 Münzen). **Nur Münzen drin** —
Truhen mit Kosmetik wären Zufallsboxen, und die schließt Plan 11 aus.

Zwei Dinge sind dort Absicht: **Gewürfelt wird genau einmal**, das Ergebnis
steht in `chest_claim` — würde die Anzeige neu würfeln, bekäme jeder mit genug
Neuladen die 3. Und der Eintrag kommt **vor** der Gutschrift, mit
`onConflictDoNothing`: Nur wer die Zeile wirklich angelegt hat, schreibt Münzen.
Andersherum zahlt ein doppelter Tipp zweimal.

**Tagesaufgaben** (`src/quests.ts`): sechs, **jeden Tag dieselben**. Ein
täglich wechselnder Satz bräuchte eine Auswahlregel, eine Verteilung über
Schwierigkeiten und eine Antwort darauf, was um Mitternacht mit halb erledigten
Aufgaben passiert; feste Aufgaben brauchen davon nichts. Zusammen 50 Münzen am
Tag. Gezählt wird am **Partie-Ende** (`countQuests` in `runtime/party.ts`),
auch an Tischen mit Bots — Aufgaben sind eine Belohnung fürs Spielen, keine
Wertung. Der Tag läuft in Europe/Berlin.

**Der Pinguin ist anpassbar:** **sechs Plätze** (Kopf, Augen, Oberteil,
Schuhe, Flosse, Aura), **33 Stücke**, je Platz eines zum Preis 0. Der Server kennt Kennung, Platz
und Preis (`src/kosmetik.ts`), das Aussehen kennt nur der Client — dieselbe
Trennung wie bei Kartenblatt und Szenerie. Getragen wird über
`account_avatar` (eine Zeile je belegtem Platz, kein Spaltensatz: ein sechster
Platz ist damit ein Katalogeintrag und keine Migration).

**Der Kauf gegen Münzen und Edelsteine läuft wirklich.** Alles, was echtes Geld
kostet — Münz- und Edelsteinpakete, VIP, Season Pass —, zeigt Preis und Inhalt
und sagt beim Antippen „Kommt bald": **Es gibt dafür keinen Endpunkt.** Die
Cent-Beträge in `src/shop.ts` sind Platzhalter; Plan 13 führt die Preise noch
als offenen Punkt.

**Das Geburtstagsoutfit ist jetzt tragbar.** `hut-partyhut` und
`aura-konfetti` sind `herkunft: 'geschenk'`, stehen in keinem Regal und sind
nur über die Geburtstagsbelohnung zu bekommen. Wären sie kaufbar, wäre der
Geburtstag belanglos. `account.hasBirthdayOutfit` bleibt stehen — die Spalte
trägt die Anzeige im Profil.

**Aufgaben und Truhen liegen auf einem Vollbild, nicht in einem sechsten Tab.**
Die Tab-Leiste hat laut DESIGN.md fünf Plätze mit „Spielen" mittig und größer;
ein sechster nimmt die Mitte weg und damit die einzige Stelle, die ein Daumen
ohne Hinsehen trifft. Der Weg hinein ist die Truhe am rechten Rand des
Startbildschirms — dort stand vorher „Der Tagesbonus, bald". Ein roter Punkt
daran sagt, dass etwas bereitliegt; die Zahlen dafür kommen als `bereit` aus
`/api/me`, mit zwei schlanken Zählabfragen statt der vollen Listen.

**Der Pinguin ist gemalt — geliefert und eingebaut.** Alle 34 Bilder (Basis
und 33 Stücke) liegen als 3D-Render im Stil des Ritter-Pinguins vor, gewandelt
532 kB für alles, im Schnitt 14 kB je Stück. Die **Zeichnungen bleiben als
Rückfall** stehen, auch die der Basis (`PinguinBasisGezeichnet`): Fällt eine
Datei aus, ist der Pinguin schlicht statt weg.

**Der sechste Platz „Augen" ist neu.** Eine Sonnenbrille hätte sonst am Hut
gehangen — wer sie aufsetzt, müsste die Mütze abnehmen. Beim Zeichnen liegt
die Brille **unter** dem Hut, damit ein breiter Hutrand darüberfällt.

**Was bei der Abnahme wirklich zählt** (die Prüfungen sind in
`ASSETS-PINGUIN.md` festgehalten und haben sich bewährt): alle 480 × 512 mit
echtem Alpha und **durchsichtigen Ecken** — eine undurchsichtige Ecke löscht
beim Stapeln alles darunter; jedes Stück in seiner Zone; die **Stapelprobe**
mit sieben Ebenen; die **Hut-über-Brille-Probe**. Ein Skript dafür steht nicht
im Repo, die Prüfung lief über `sharp` (Maße, Alphakanal, Eckentransparenz,
Begrenzungsrahmen je Stück).

**Der Basis-Pinguin ist bewusst nicht `pinguin.png`.** Der ist ein Ritter mit
Helm, Schwert, Panzer und Umhang — also mit vier von sechs Plätzen belegt, und
ein Hut auf einem Helm sieht aus wie ein Fehler. Der Ritter bleibt, wo er steht
(Trophäenweg, Vorgabe fürs Profilbild); der Basis-Pinguin ist **dieselbe
Figur ohne alles**. Die **Passvorlage** liegt im Archivrepo unter
`pinguin/pinguin-zonen.png` samt Quelle; sie gehört als Referenzbild in jede
Bildgenerierung — zusammen mit `pinguin.png` als Stilvorgabe.

**Noch nicht gemalt:** Truhen, Edelstein und Aufgaben-Zeichen. Sie bleiben
SVGs im Bundle; die Bestellungen `ASSETS-TRUHEN.md`, `ASSETS-WAEHRUNGEN.md`
und `ASSETS-AUFGABEN.md` liegen bereit.

**Was bewusst nicht gebaut ist:** Kartenblätter und Szenerien bleiben im
Themen-Tab und sind nicht ins Shop-Regal kopiert — dort gibt es sie schon, mit
Vorschau in Tischgröße, und ein zweiter Weg dorthin wäre einer ohne Vorschau.
Der Shop verlinkt sie deshalb nur.

**Prüfstand damals: 211 Servertests** (54 neue in `waehrung`, `truhen`, `quests`,
`shop`, `waehrung-http`), Doppelkopf und Zauberer unverändert bei 128 und 117.

---

## Der Edelstein als universelle Währung — angefangen, NICHT fertig

**Nichts davon liegt auf einem Zweig.** Der Umbau ist als nicht committete
Arbeitskopie in einem zweiten Klon entstanden (`Documents\Claude\brauweg` auf
dem Windows-Rechner), 13 Dateien, +1.386/−138. Alle Einzelheiten,
Aufrufstellen und die noch fehlenden Tests stehen in
[UEBERGABE-EDELSTEINE.md](UEBERGABE-EDELSTEINE.md) — hier nur, was man wissen
muss, um es nicht zweimal zu bauen oder versehentlich dagegen zu arbeiten.

**Die neue Ordnung:** Echtes Geld kauft **nur Edelsteine**. Edelsteine kaufen
**alles andere** — Münzpakete, Truhen, Kosmetik. Der Kurs ist **15 Münzen je
Edelstein** (`MUENZEN_JE_EDELSTEIN` in `src/waehrung.ts`), abgeleitet aus den
Cent-Platzhaltern der kleinsten Pakete.

**Der Umtausch läuft einseitig: Edelsteine werden zu Münzen, Münzen nie zu
Edelsteinen.** Die alte Begründung gegen einen Wechselkurs — sonst wäre jede
Truhe indirekt eine Geldquelle — gilt weiter, trifft aber nur die
Gegenrichtung. Erspieltes bleibt erspielt. Im Code ist die Einseitigkeit
deshalb keine Regel in einem Kommentar, sondern eine **fehlende Funktion**: es
gibt `edelsteineZuMuenzen()` und bewusst nichts daneben. **Wer
`muenzenZuEdelsteinen()` ergänzt, bricht das Modell.**

Was sich sonst ändert:

- **Kosmetik hat zwei Preise**, Münzen und Edelsteine; bezahlt wird mit einer,
  der Käufer wählt. Gepflegt wird nur eine Zahl je Stück, die zweite leitet der
  Kurs ab — aufgerundet, damit der direkte Edelsteinpreis nie billiger ist als
  derselbe Betrag über den Umtausch. `Stueck.preis` ist damit ein Objekt
  (`{coins, gems}`) statt einer Zahl, und `Stueck.waehrung` fällt weg. **Das
  ist die einzige wirklich brechende Änderung.**
- **Die legendären Stücke sind dadurch erspielbar** (Krone 40 Edelsteine = 600
  Münzen). Bewusst hingenommen: teuer, aber nicht mehr unerreichbar für den,
  der nicht zahlt.
- **Die Münzpakete kosten Edelsteine** (500/1.500/4.000 für 35/100/250) und
  laufen wirklich, über `POST /api/shop/pakete/:paketId/buy`.
- **Drei Kauftruhen** gegen Edelsteine (`truhe-silber/-gold/-diamant`, 25/60/150
  Edelsteine, Spannen 250–500 / 650–1.150 / 1.700–2.800), über
  `POST /api/shop/truhen/:truheId/buy`. Gekauft ist geöffnet.
- **Season Pass bekommt einen Edelsteinpreis** (150), der VIP-Pass behält den
  Geldpreis. Beide bleiben „bald".
- **Keine Migration.** Der Doppelpreis lebt im Katalog, die Kauftruhen benutzen
  `chest_claim` samt bestehender `chest_grade`-Aufzählung unverändert. Wer eine
  `0015` dafür anlegt, hat etwas anders gebaut als beschrieben.

**Die Kauftruhen würfeln** — ausdrücklicher Wunsch, nachdem der Einwand vorlag.
Entschärft ist es an zwei Stellen: Die Spanne steht dran, und ihre Mitte ist
genau der Kurs, das Würfeln kostet im Erwartungswert also nichts; daneben steht
ein Münzpaket mit fester Zahl. **Vor dem Anschluss eines echten Bezahlwegs
gehört das trotzdem noch einmal auf den Tisch:** Eine gewürfelte Ausschüttung
auf eine mit Geld gekaufte Währung ist derselbe Grenzbereich, wegen dem Plan 11
Einsätze und Zufallsboxen schon ausschließt. Der Hinweis steht auch im Kopf von
`src/truhen.ts`.

### Was dem Einarbeiten im Weg steht

**Es ist nicht gebaut und nicht getestet.** Auf dem Rechner, auf dem der Umbau
entstand, ist **kein Node.js installiert** — kein `npm install`, kein
`npm run build`, kein `tsc`. Jede Aufrufstelle der geänderten Signaturen ist
von Hand durchsucht, aber Handarbeit ist kein Compiler. Erwartbar sind
Kleinigkeiten, die eine Übersetzung in Sekunden findet.

**Sechs Dateien überschneiden sich mit der zweiten Sitzung dieses Tages:**
`server/src/shop.ts`, `server/src/http/app.ts`, `client/src/api.ts`,
`client/src/i18n.ts` (heute `client/src/i18n/`), `client/src/screens/GameSelect.tsx`,
`client/src/styles.css`. Ein Merge ohne Nacharbeit gibt es hier nicht.

**Die schwerste Stelle ist `tischware.ts`.** Der neue Katalog für Szenerien,
Rückseiten, Wappen und Zurufe trägt das **alte Ein-Währungs-Modell**
(`preis: number` plus `waehrung`) und läuft durch dasselbe `kaufen()`, das der
Umbau um einen Währungsparameter erweitert. Beides zusammen heißt: **Tischware
braucht denselben Doppelpreis wie die Pinguin-Kosmetik**, sonst gilt „mit
Edelsteinen ist alles zu haben" für die halbe Auslage nicht. Das ist der Teil,
der in der Übergabe noch fehlt — sie wurde geschrieben, bevor `tischware.ts`
existierte.

Reihenfolge, die sich daraus ergibt: erst Node installieren und den Umbau für
sich übersetzen und testen, dann `tischware.ts` auf `Preis` umstellen, dann auf
`origin/staging` mergen — nicht umgekehrt.

---

## Am 5. August: Ansageregeln, Feigling und die Zuruf-Überdeckung

Alles im Doppelkopf-Modul und im Client, **keine Migration**, keine Änderung am
Schema. Prüfstand danach: **146 Doppelkopf**, 117 Zauberer, 259 Server.

### Die Pflichtansage ist eine Kette geworden

Vollständig in [doppelkopf-spec.md](doppelkopf-spec.md) 3.7. Das Wichtigste:

**Jeder Auslöser hebt um genau eine Stufe**, gefordert wird die *nächste offene
Stufe der Partei*. Damit ergibt sich die Kette von selbst — Hochzeit + Schweine +
zwei fette Stiche sind Re, keine 90, keine 60, keine 30 —, ohne dass irgendwo
eine Zahlenfolge gepflegt werden muss.

**Vier neue Schalter:** `pflichtansageFolge` (der Stich nach dem Bezugsstich),
`pflichtansageHochzeit`, `pflichtansageArmut`, `pflichtansageSchweine`. Alle aus
in der Vorgabe. Der Validator verlangt zu jedem die Grundregel, an der er hängt —
ein Schweine-Auslöser ohne Schweinchen ist ein Haken, der nie greift, und damit
eine Falle beim Tischbau.

**Drei Fehler dabei behoben:**

1. **Die Pflichtansage feuerte bei Hochzeit mehrfach.** `hochzeitResolved` bleibt
   bis zum Rundenende wahr; die alte Bedingung löste deshalb bei *jedem* weiteren
   fetten Stich erneut aus. Geprüft wird jetzt der **Übergang** — „wurde gerade
   jetzt geklärt" —, nicht der Dauerzustand.
2. **Die Pflicht handelte die Stufe nicht hoch.** In `applyPflichtansage` stand
   eine feste `0`. Hatte die Partei schon Re gesagt, lief die Pflicht in „Re steht
   schon" und **verfiel**.
3. **Der Partner konnte ein zweites Re sagen.** `legalActions` bot es nie an
   (`made` fragt die Partei ab), die Engine nahm es aber an: Es stand doppelt in
   der Anzeige und verdoppelte den Spielwert nur einmal.

**Gefunden hat das der Bot-Fuzz, nicht ein Mensch.** Nach dem Hochhandeln stand
`reAbsage` auf 1 statt 0, und daran hing das Mehrfach-Feuern. Der Test über 1000
Partien schaltet die neuen Regeln jetzt mit zu und hält eine Obergrenze fest:
höchstens vier Auslöser je Partei, also nie mehr als keine 30. Ein höherer Wert
heißt, dass eine Pflicht wieder nachfeuert.

### Feigling

Neue Hausregel `feigling`, Vorgabe aus. Wer hoch gewinnt, ohne es angesagt zu
haben, verliert stattdessen. Tabelle und Begründung in der Spec (3.7a).

Zwei Festlegungen, die nicht aufgeweicht werden sollten: Der **Abstand ist
durchgehend zwei Stufen** (ein knapper Sieg verlangt nichts, schwarz verlangt
keine 60), und die **Sonderpunkte bleiben beim Erspieler** — dreht der Sieg,
dreht ihr Vorzeichen mit, statt mitzuwandern. Ein gefangener Fuchs ist gefangen,
auch wenn die Ansage zu leise war.

`RoundResult.feigling` trägt den Hinweis, und die Auswertung benennt ihn. Ohne
diesen Satz sieht ein Ergebnis, das dem Augenstand widerspricht, wie ein
Rechenfehler aus.

### Das Zuruf-Blatt lag unter den Handkarten

Dieselbe Falle wie bei den Blättern, nur eine Ebene tiefer.
`.doko > *:not(.doko-bg):not(.doko-sheet)` setzt `position: relative; z-index: 1`
und macht damit **jedes direkte Kind zum Stapelkontext**. Der Zuruf-Knopf sitzt in
der Kopfzeile, das Blatt liegt also in `.doko-top` — sein `z-index: 320` galt nur
*innerhalb* der Kopfzeile. `.doko-me` und `.doko-hand` tragen dasselbe `1`, stehen
aber später im Baum und malten darüber; die unterste Zuruf-Reihe war nicht
antippbar.

Die Ausnahmeliste half nicht, sie greift nur für direkte Kinder. Also steigt der
Kontext selbst: `.doko-top` liegt jetzt auf 40. Sichtbar ändert das nichts, weil
Kopfzeile und Handkarten sich nie überlappen. **Der Selektor ist absichtlich so
lang** — er muss die Spezifität der Regel darüber erreichen, sonst greift er nicht.

### Solo-Vorschau und Pflichtsolo-Anzeige

Wer beim Vorbehalt ein Solo antippt, sieht seine Hand **schon nach dessen
Trumpfordnung**, bevor er bestätigt; Zurück stellt sie wieder her. Bei Damen- oder
Bubensolo ist genau diese Umsortierung die Entscheidung, und sie im Kopf
vorzustellen ist die eigentliche Hürde.

**Die Ordnung kommt vom Server** (`soloVorschau` in der Sicht, je wählbarem Solo
eine `CardOrder`), nicht aus dem Client. Ein Client, der Solo-Trumpfordnungen
selbst nachbaut, wäre die zweite Wahrheit — Grundsatz 6. Gerechnet wird sie nur in
der Vorbehaltsabfrage und nur für Sitze, die ihre Antwort noch schulden.

Dazu `pflichtsoloOffen`: welche Sitze ihr Pflichtsolo noch offen haben. Stand
bisher nirgends, obwohl es mitentscheidet, ob man freiwillig ein Solo wählt oder
auf die Vorführung wartet.

### Die Vorbehaltsabfrage läuft gleichzeitig (25. August 2026)

Bisher wurde reihum gefragt: „Bist du gesund?" — vier Mal hintereinander, und
drei Spieler sahen jeweils zu. Jetzt erklären **alle gleichzeitig**, mit einer
gemeinsamen Frist von **30 Sekunden**; wer bis dahin nichts sagt, gilt als
gesund.

**Die Gewichtung ändert sich dadurch nicht.** Welcher Vorbehalt gewinnt,
entscheidet weiterhin `resolveVorbehalte` an Gewicht und Vorhand-Nähe — nicht
daran, wer zuerst getippt hat. Die Reihenfolge steckt in der Auflösung, nicht
im Ablauf der Frage.

**Getragen wird die Frist von der Schaupause der Plattform**, nicht von einer
neuen Mechanik: `interludeMs` liefert die 30 Sekunden, `advanceInterlude` füllt
die offenen Antworten mit „gesund" und löst auf. Dort steht schon alles, was es
dafür braucht — eine Frist ab Phasenbeginn, Bots, die ihre Antwort selbst
geben, und ein Weiterlaufen von selbst. Das Modul bleibt uhrlos.

Neu in der Engine: `vorbehaltOffen(state)` (wer schuldet noch) und
`vorbehalteAblaufen(state)` (Frist abgelaufen). `vorbehaltTurn` gibt es
weiterhin, aber **nur noch für die Vorführung** — dort ist genau ein Sitz am
Zug, sein Solo ist Pflicht, und es gilt der normale Zugtimer samt
Bot-Übernahme. Eine Frist mit „dann eben gesund" gäbe es dort nicht.

**Fremde Antworten bleiben bis zum Ende der Abfrage verdeckt**, und zwar auch
das „gesund". Vorher war nur die *Art* eines Vorbehalts verborgen; das reichte,
solange reihum gefragt wurde. Gleichzeitig gefragt hätte sonst, wer sich Zeit
lässt, erst die Antworten der anderen gesehen und sich danach entschieden. In
der Sicht steht deshalb bei fremden Sitzen `'geheim'` — sichtbar bleibt nur,
DASS jemand geantwortet hat. Mit dem Ende der Phase liegt alles offen, und der
Client lässt dann erst die Zurufe aufblitzen.

Zweimal antworten weist die Engine ab: Sonst könnte man seine Erklärung
zurücknehmen, nachdem man an den Zurufen der anderen gehört hat, wie sie
stehen.

**Neu am Protokoll:** `interludeDeadline` in der Sichtnachricht. Der Zugtimer
`turnDeadline` gilt einem Sitz, die Schaupause allen — ohne sichtbaren Zähler
wüsste niemand, dass eine Uhr läuft, und das Blatt verschwände plötzlich.

**Neu am Prüfstand:** `interludeMaxMs` in den Laufzeitoptionen deckelt jede
Schaupause. Ohne die Grenze säße jeder Test, der auf die Zeit NACH einer Pause
zielt, je Runde 30 Sekunden ab. Die Harness setzt 250 ms — **nicht kürzer**:
Darunter lief die Frist ab, während die Antwort eines Testclients noch
unterwegs war, und der Test scheiterte an einem `actionRejected`, das mit der
geprüften Sache nichts zu tun hatte. Nur unter Last, also flatterig.

### Armut-Blatt: durchscheinend und über der Hand

Ob man eine Armut annimmt, entscheidet sich an den eigenen Karten. Das Blatt
saß aber wie jedes andere `doko-sheet` am unteren Rand — genau auf der Hand —
und verdunkelte den Tisch dazu. `.doko-sheet--armut` lässt den Hintergrund
frei, setzt das Blatt oberhalb der Handreihe ab (dieselbe Rechnung wie bei
`.doko-error`) und macht es durchscheinend. `pointer-events` liegen nur auf dem
Blatt selbst, nicht auf der ganzen Fläche — sonst hinge eine unsichtbare Sperre
über dem Bildschirm.

### Aufspiel wandert nicht mehr

Das Abzeichen hing an `view.currentActor` und sprang deshalb während der
Vorbehaltsabfrage reihum mit der Frage „bist du gesund?" von Sitz zu Sitz,
obwohl Aufspiel damit nichts zu tun hat. Jetzt steht es fest bei der Vorhand
und nur bis zum Ende der Abfrage; sobald gespielt wird, sieht man am laufenden
Stich ohnehin, wer angespielt hat.

### Trophäen: die Untergrenze bei 0 ist gewollt

Gemeldet als „kein Abzug, obwohl 9 Trophäen da sind". Kein Fehler:
[`trophies.ts:104`](../packages/server/src/trophies.ts) klemmt mit
`Math.max(floor, raw, 0)`. Trophäen liegen **je Spiel** in `account_game_stat`,
die Kopfzeile zeigt die **Summe** — beim Zauberer stand der Zähler auf 0, der
Abzug hatte nichts zum Abziehen.

**Bleibt so.** Anfänger sollen keine roten Zahlen sehen. Die Nebenwirkung gehört
aber gewusst: **Wer bei 0 steht, verliert in einem Zweitspiel nichts.** Wer viel
verloren hat, kann also gefahrlos weiterspielen. Das ist der Preis der
Untergrenze; wer ihn nicht zahlen will, muss gegen den Gesamtstand rechnen und
verliert dafür die spielweise Rangliste.

### Offen geblieben

- **Die Feigling-Kachel hat kein gemaltes Bild**, sie läuft auf dem Emoji `🙈`
  wie die übrigen Regelkacheln ohne Lieferung.
- **Die neuen Ansagen klingen nicht.** Der Ton ist am selben Tag in einer anderen
  Sitzung gebaut worden (Abschnitt „Ton" weiter unten, Einzelheiten in
  `docs/KLANG.md`) — die Pflichtansage-Kette und der gedrehte Feigling-Sieg haben
  dort aber noch keinen Klang. Beides gehört nach `tisch/klangtisch.ts` und
  **nicht** in `Table.tsx`: Wer einen Klang dort einbaut, hat ihn beim Zauberer
  vergessen.

> **Achtung beim Lesen dieses Abschnitts:** Er ist vor dem Ton geschrieben worden
> und stand kurz mit „es gibt keinen einzigen Sound" darin — falsch, sobald die
> beiden Zweige zusammenlagen. Für den Ton gilt ausschließlich der Abschnitt
> weiter unten.

---

## Stufen und Erfahrungspunkte

Steht seit dem 4. August. Zwei Regeln, mehr nicht:

1. **Eine gelegte Karte, ein Punkt.** Belohnt wird Mitspielen, nicht
   Gewinnen — wer verliert, geht nie leer aus.
2. **Doppelt für jeden mit positivem Trophäengewinn.** Bewusst am
   Vorzeichen festgemacht und nicht am Platz: Damit braucht die Plattform
   kein Spielwissen. Beim Doppelkopf trifft es die Plätze eins und zwei,
   beim Skat den Sieger, beim Zauberer jeden mit positivem Ergebnis.

**Keine Tabelle, eine Formel** (`packages/server/src/level.ts`). Der
Aufwand je Stufe wächst linear, die Summe damit quadratisch: 40, 60, 80 …
1000 für Stufe 50, insgesamt 25.480 Punkte. Eine Doppelkopf-Partie über
vier Runden gibt 48 Punkte, 96 für die vordere Hälfte — Stufe 50 sind also
rund 350 Partien. Die Kurve ist nach oben offen; eine Tabelle bis 50 wäre
bis Stufe 50 richtig und danach falsch.

**Die Stufe wird gerechnet, nicht gespeichert.** Sonst gäbe es zwei
Wahrheiten. In der Datenbank steht nur `account.xp` (Migration
`0011_erfahrung`). Der Client bekommt Stufe und Fortschritt fertig — wird
die Kurve nachjustiert, gilt das sofort und nicht erst nach dem nächsten
App-Update.

**Wie viele Karten eine Partie hatte, weiß nur das Modul.** Dafür gibt es
`GameModule.xpBasis`: Doppelkopf rechnet Blattgröße mal abgerechnete
Runden, der Zauberer die Summe der Rundennummern. Fehlt der Haken, gibt es
keine Punkte statt geratener. Nur abgerechnete Runden zählen — sonst wäre
Abbrechen kurz vor Schluss eine Rechenaufgabe statt einer Entscheidung.

Angezeigt wird es als Balken oben im Profil; angetippt öffnet sich die
Leiter (`/api/me/levels`, eigener Endpunkt, weil `/api/me` bei jedem Laden
läuft). Bildbestellung dafür: `docs/ASSETS-STUFEN.md` — bis dahin sind
Plakette und Balken einfache Farbflächen.

**Zum Ausprobieren einen Punktestand setzen** (es gibt bewusst keinen
Endpunkt dafür — ein Weg, sich selbst Punkte zu geben, wäre der lohnendste
Angriffspunkt der App):

```sql
UPDATE account SET xp = 330 WHERE email = 'DEINE-ADRESSE';
```

330 ergibt Stufe 5 mit 50 von 120 Punkten, also einem halb gefüllten
Balken. Die Grenzen: Stufe 2 ab 40, Stufe 3 ab 100, Stufe 4 ab 180,
Stufe 5 ab 280, Stufe 6 ab 400.

**Zum Ausprobieren Guthaben setzen** — auch dafür gibt es bewusst keinen
Endpunkt, aus demselben Grund:

```sql
UPDATE account SET coins = 2000, gems = 200 WHERE email = 'DEINE-ADRESSE';
```

Mit `xp = 330` stehen zugleich drei Stufentruhen offen (Stufe 2, 3 und 5).
Wer alles auf einmal sehen will, nimmt lieber ein Testkonto: `STAFF_EMAILS`
setzen und neu starten — dann ist alles besessen und nichts wird abgebucht.

## Am 5. August fertig geworden: Ton

**Ausführlich in `docs/KLANG.md`** — hier nur, was man beim Weiterbauen
wissen muss. Keine Migration; die Warenarten `klang` und `musik` sind eine
Datei, wie es `tischware.ts` verspricht.

**Einstellungen gibt es jetzt als eigenes Blatt** im Profil-Tab, oben mit dem
Zahnrad. Darin nur die zwei Regler: Sounds 0–100, Musik 0–100. Bisher gab es
überhaupt keinen Ort für Einstellungen — Sprache und Benachrichtigungen können
dort nachrücken.

**Was man hört, steht in der Klanghalle**, einem eigenen Bildschirm neben dem
Kleiderschrank im Profil. Dort liegen die gekauften Musikstücke und
Klangpakete, jedes mit einem Abspielknopf. Die Trennung ist Absicht: Zwei
Regler sind eine Einstellung, eine wachsende Sammlung ist Besitz — läge beides
im selben Blatt, schöbe die Sammlung die Lautstärke immer weiter nach unten.

**Vorgehört wird auch im Shop**, an der Kaufrückfrage. Klang und Musik kauft
man nach Gehör und nicht nach Namen; der Knopf steht deshalb vor der
Währungsfrage.

**23 Töne, 123 kB zusammen**, alle CC0 von Kenney, plus ein zweites Paket
„Glas" mit 8 Dateien. Die Originale liegen im Archivrepo unter `klang/`.
Gewandelt wird mit `~/klangwerkzeug/wandeln.mjs` — auf diesem Mac ist weder
`ffmpeg` noch `lame` noch `sox` installiert, und `afconvert` kann kein MP3.

**Was am Tisch klingt, steht in `tisch/klangtisch.ts`, nicht in den Tischen.**
Derselbe Grundsatz wie bei den Emotes: Der Haken bekommt nur Zahlen und
Wahrheitswerte, kennt kein Spiel, und ein neuer Klang gilt sofort für beide.
Wer einen Klang in `Table.tsx` einbaut, hat ihn beim Zauberer vergessen.

> **Die eine Zeile, um die es beim Ton wirklich ging:**
> `navigator.audioSession.type = 'ambient'`. Ohne sie hält iOS beim ersten
> eigenen Ton die Musik in jeder anderen App an — man startet eine Partie,
> und Spotify ist weg. Der Preis steht auch in den Einstellungen, weil man es
> sonst für kaputt hält: Am iPhone schaltet der Klingelschalter uns mit stumm.

**Vibration war kurz gebaut und ist am selben Tag wieder herausgeflogen.**
Safari kennt `navigator.vibrate` nicht, weder am Handy noch am Rechner. Ein
Schalter, den die halbe Beta nur abgeblendet sieht, wirft Fragen auf, statt
etwas einzustellen. Wie er zurückkäme, steht in `docs/KLANG.md`.

**Vier Musikstücke**, alle CC0 von OpenGameArt, zusammen 5,2 MB. `stube` ist
kostenlos, die anderen drei kosten. Die Lizenz wurde auf jeder Einzelseite
nachgesehen und nicht der Sammlung geglaubt, in der sie stehen.

**Zwei Dinge sind bewusst offen und keine Vergesslichkeit:**

- **Beim fünften Musikstück steht der Umzug an.** 5,2 MB sind die Obergrenze
  dessen, was ich noch im Repo lassen würde; `VITE_KLANG_BASIS` ist dafür
  eingebaut und kostet keine Codeänderung, weil Musik über ein einfaches
  `<audio>` läuft und deshalb keine CORS-Kopfzeilen braucht.
- **`sieg`, `niederlage`, `stufe`** sind nach Länge und Instrument gewählt,
  nicht nach Gehör — in keinem Dateinamen steht, welcher Jingle nach Sieg
  klingt. Einmal anhören, notfalls Datei desselben Namens drüberlegen.
- **Klang und Musik haben keine Grafik.** Im Shop steht ♪ beziehungsweise ♫
  statt eines Bildes. `WareRegal` nimmt dafür jetzt `bild: () => null` — ein
  `<img>` auf eine fehlende Datei wäre ein weißer Kasten, und genau das ging
  beim Clan-Krieg schon einmal fast live.

## Am 5. August, nachmittags: gemaltes Holz und 3D

**Die sechzehn bestellten Bilder sind drin.** Knöpfe, Tafel, Kopfleiste,
Erfahrungsbalken, Namensschild und sieben Symbole — 1,7 MB PNG wurden 0,2 MB
WebP. Der Hub besteht damit erstmals aus Material und nicht aus
CSS-Verläufen. Der Abnahmepunkt hat diesmal gehalten: neben `menue-blatt.webp`
gelegt sieht es nach demselben Haus aus.

**Die 3D-Modelle wogen 7,9 MB und wiegen jetzt 0,7 MB** (−92 %). Der Ballast
waren zwei 4096×4096-Texturen für eine Figur, die auf dem Handy 200 px hoch
ist. Gewandelt mit dem neuen `~/modellwerkzeug/schrumpfen.mjs` — dasselbe
Muster wie Bild- und Klangwerkzeug. **Als JPEG, nicht als WebP:**
WebP-Texturen setzen `EXT_texture_webp` als *Pflicht* in die Datei, und ein
Ladeprogramm, das die Erweiterung nicht kennt, lädt dann gar nichts mehr.

**`three` liegt nicht mehr im Hauptbündel.** Es kam als gewöhnlicher Import
über `main.tsx` herein und hätte jeden Spieler 900 kB gekostet, auch die, die
nie 3D sehen. Jetzt lädt es über `React.lazy` in ein eigenes Stück; das
Hauptbündel bleibt bei 408 kB. `leva` war als Abhängigkeit eingetragen und
wurde nirgends benutzt — entfernt.

**Die Mütze sitzt.** `-0,007 / 0,736 / 0,013`, Größe 1,09, im Ausrichter von
Hand eingestellt und im Browser gegengeprüft. **Nicht** der rechnerische
Kopfansatz aus `avatar_normalize.json` (y = 0,988) — damit schwebt sie
sichtbar über dem Kopf.

**Die Werkstatt steht im Profil** — vierte Kachel unter dem Pinguin: Figur
drehen, Mütze auf und ab.

> **Der schwarze Kasten und wie er weg ist.** Die Bühne blieb beim ersten
> Aufbau leer; die Figur kam erst, wenn sich die Fenstergröße änderte. Fünf
> Erklärungen waren einzeln geprüft und **alle falsch**: `frameloop`
> (`demand` wie `always`), von Hand nachgeforderte Bilder, R3Fs Vermessung
> (`resize={{scroll:false}}`), die Modelle vor der Leinwand laden, die
> Einblend-Animation des Blattes.
>
> Es half genau eines: **nach dem Aufbau ein echtes `resize` am `window`
> feuern.** Der entscheidende Unterschied zu meinem Fehlversuch — ich hatte
> die *Höhe des Containers* verstellt, was nur den `ResizeObserver` am
> Element anspricht. R3F vermisst über `react-use-measure`, und das horcht an
> **beidem**: am Element und am Fenster. Nur der zweite Weg wirkt.
>
> Steht als `anstossen()` in `Avatarwerkstatt.tsx`, ausdrücklich als Notnagel
> benannt. Die eigentliche Ursache im Zusammenspiel von Leinwandaufbau und
> Layout ist damit nicht erklärt, nur umgangen.

**Ein Fund am Rande:** Die Lichtwerte waren zusätzlich zu niedrig — mit
Werten um 1 ist die Figur kaum zu erkennen. Jetzt 2,2 / 1,6 / 3,2 / 1,2.
**Nicht zu verwechseln mit der r155-Umstellung von three:** Die betrifft
Punkt- und Spotlichter (Candela, vierstellige Werte). Umgebungs-, Halbraum-
und Richtungslichter bleiben einstellig. Der Ausrichter täuscht auch hier —
er hat niedrige Werte und sieht gut aus, weil dort `<Environment>` die
Beleuchtung macht.

## Am 5. August, abends: die Figur wird bemalbar

**Der weiße Pinguin auf staging war eine Zeile in der Sicherheitsrichtlinie.**
`img-src` stand auf `'self' data:` — ohne `blob:`. Die Texturen stecken als
JPEG **im** GLB; three packt sie aus und lädt sie über eine `blob:`-Adresse,
und genau die war gesperrt. Die Datei war völlig in Ordnung: 200, gültiges
glTF, und `createImageBitmap` konnte sie von Hand entpacken. Auf dem
Entwicklungsserver fällt das nie auf, weil es dort diese Kopfzeile nicht gibt.
**Was mit Bildern zu tun hat, gehört am ausgelieferten Stand geprüft.**

**Die Figur steht jetzt groß im Profil**, an der Stelle des gemalten
Daumennagels, und ist selbst der Knopf in die Werkstatt. Preis: Wer den
Profil-Tab öffnet, lädt `three` nach — rund 900 kB, einmal je Sitzung. Bis es
da ist, steht der gemalte Pinguin als Rückfall.

**Zwei Designs und ein Pinsel.** „Original" ist der Pinguin wie gemalt,
„Anmalen" gibt ihm einen hellen Grundton zum Arbeiten. Zwölf Farben, drei
Breiten, Zurücknehmen und Alles-weg. **Zubehör bleibt immer in seinen
Originalfarben** — angefasst wird nur das Material der Figur.

**Gespeichert werden Striche, kein Bild.** `{design, striche}` als Text in
`account.figur_bemalung` (Migration 0015). Ein bemaltes PNG wären selbst in
512 × 512 hundert Kilobyte je Konto bei jedem Laden des Profils; ein Strichzug
sind ein paar Zahlen, und daraus entsteht das Bild jedes Mal neu. Der Server
prüft Form und Obergrenzen (`src/bemalung.ts`), kennt aber keine Farbe — wie
sie aussieht, weiß allein der Client.

> **Zwei Fallen, die viel Zeit gekostet haben, und beide sind Fallen für
> jeden, der hier weiterbaut:**
>
> **1. Malen in Texturkoordinaten springt über Nahtstellen.** Die Oberfläche
> der Figur liegt in der Textur nicht am Stück, sondern in Inseln. Wer mit dem
> Finger über eine Naht fährt, springt von einer Insel zur anderen, und eine
> gerade Linie dazwischen zieht quer über alles, was dazwischenliegt — der Zug
> landet gleichzeitig auf Kopf, Bauch und Flanke. Abgefangen über `SPRUNG` in
> `bemalung.ts`: Verbunden wird nur, was auch auf der Figur nebeneinanderliegt.
>
> **2. Der Anstoß muss AUSSERHALB der Leinwand stehen.** Als Bauteil innerhalb
> von `<Canvas>` läuft er im Reconciler von R3F und damit vor dem Moment, in
> dem der Browser die Leinwand zusammensetzt — die Bühne bleibt schwarz.
> Dazu hat die Bühne jetzt eine **feste Höhe**: Klappte der Pinselkasten auf,
> änderte sich ihre Größe, und derselbe Fehler traf erneut. Eine Leinwand,
> deren Größe sich nie ändert, kann ihn gar nicht erst haben.

**Was NICHT am gebauten Stand geprüft ist:** die Figur im Profil selbst (dafür
braucht es eine Anmeldung) und ob ein Zug mit einem echten Finger sauber
durchzieht. Das Browserwerkzeug erzeugt beim Ziehen nur drei, vier
Zeigerereignisse; die liegen weiter auseinander als `SPRUNG` und bleiben
deshalb Tupfer. Ein Finger liefert sechzig je Sekunde. **Sollte ein Strich in
der Hand zerfallen, ist `SPRUNG` die Zahl, an der man dreht.**

## Am 5. September: die Anordnung im Profil

Der Profil-Tab hatte seit dem 5. August die richtigen Bausteine, aber nicht
die Reihenfolge, die er sich selbst aufgeschrieben hatte. Im Quelltext stand
als Rangfolge „erst wer ich bin, dann was mir gehört, dann was ich geleistet
habe, dann meine Leute — und ganz zum Schluss, was man ein Mal im Jahr
braucht"; auf dem Bildschirm stand es anders. Drei Dinge sind gerichtet:

**Das Namensschild steht jetzt vor dem Stufenbalken.** Vorher war das Erste
im eigenen Profil ein Fortschrittsbalken, und die Zahl, die er erklärt, kam
als Stufenplakette erst darunter im Schild. Jetzt stehen Plakette und Balken
beieinander. Der Fortschritt geht dabei nirgends verloren: Die Kopfleiste
zeigt ihn auf **jedem** Tab (`front-xp`) — das Profil muss ihn nicht als
Erstes wiederholen.

**Die Geburtstagstafel wandert.** An 364 Tagen im Jahr ist sie eine
Ankündigung („noch 87 Tage") und stand trotzdem mitten im Profil, oberhalb
von Trophäen und Freunden. Sie sitzt jetzt unten, direkt über dem Konto — bei
den anderen Sachen, die man ein Mal im Jahr braucht. **An dem einen Tag, an
dem es etwas abzuholen gibt, springt sie nach ganz oben**, unter das
Namensschild. Der Grund ist konkret: Auf den Profil-Reiter zeigt kein Punkt,
der auf ein Geschenk hinwiese — läge die Tafel an diesem Tag unten, müsste
man am eigenen Geburtstag durch das ganze Profil rollen, um sie zu finden.

**Der Countdown steht nur noch einmal auf dem Bildschirm.** Er stand
wortgleich zweimal da: unter dem Namen im Schild und noch einmal als Zusatz
der Geburtstagstafel. Der Zusatz sagt beim Warten jetzt „Einmal im Jahr".

**Die Anordnung ist von jetzt an geprüft** —
`packages/client/src/screens/Profil.test.tsx`, vier Tests. Sie rendern den
echten Startbildschirm, wechseln auf den Profil-Tab und vergleichen die
Reihenfolge der Tafelüberschriften im Baum. Eine Rangfolge, die nur als
Kommentar existiert, fällt beim nächsten Umbau unbemerkt zurück: Man schiebt
eine Tafel ein und liest den Kommentar zwanzig Zeilen weiter oben nicht mit.
Genau das war ja passiert.

> **Nebenbei gebraucht:** `vitest.setup.ts` hat jetzt einen stummen
> `ResizeObserver`. jsdom kennt keinen, der Trophäenpfad legt beim Aufbau
> einen an (`Pfad.tsx`) — ohne Ersatz stirbt **jeder** Test, der den
> Startbildschirm rendert, an einer Stelle, die mit dem Geprüften nichts zu
> tun hat. Messen muss der Ersatz nichts: In jsdom hat ohnehin alles die
> Größe null.

## Am 5. August: Profil-Tab und die Sache mit den Knöpfen

**Der Profil-Tab war der einzige, der den Tafel-Baustein nicht benutzt hat.**
Jeder Abschnitt ein eigener Kasten aus CSS-Verlauf mit goldenem Strich und
`box-shadow: 0 4px 0`. `DESIGN.md` sagt seit jeher „Neue Hub-Inhalte gehören
in eine Tafel, nicht in einen eigenen Kasten"; der Shop hält sich daran, das
Profil hielt sich nicht daran. Jetzt schon: Deine Sachen, Geburtstag,
Trophäen, Freunde, Konto.

**Alles Konto-artige liegt jetzt an einem Ort und als richtige Knöpfe.**
Vorher standen Einstellungen ganz oben allein, Benachrichtigungen und Abmelden
irgendwo unter der Freundesliste, und „Konto löschen" war eine nackte
Textzeile — drei Bauformen für dieselbe Art Sache. Reihenfolge in der Tafel
ist Absicht: harmlos oben, endgültig unten, Löschen allein in der letzten
Zeile.

**Der Klangschrank heißt jetzt Klanghalle.** Datei, Bauteil, CSS-Klassen,
Texte.

> **Die eigentliche Ursache steht in `docs/ASSETS-PROFIL.md`:**
> `menue-knopf-holz.webp` heißt Holz, ist aber eine flache blassolive Pille
> mit dünnem Strich — keine Maserung, keine Standfläche, keine Tiefe. Die
> Bestellung dafür (`ASSETS-MENUE.md`) hatte „gemaltes Holz, warme Töne"
> verlangt; geliefert wurde etwas anderes, und es ist so eingebaut worden.
> `menue-blatt.webp` und `menue-feld.webp` aus derselben Bestellung **sind**
> richtig gemaltes Holz mit Messingnieten. Die Knöpfe sind die Ausreißer, und
> sie stehen auf jedem Bildschirm der App.
>
> Der Abnahmepunkt, der das verhindert hätte und jetzt in jeder Bestellung
> steht: **das neue Bild neben `menue-blatt.webp` legen und fragen, ob es nach
> demselben Haus aussieht.**

Bis die neuen Bilder da sind, leihen sich die drei Profilkacheln vorhandene
Symbole. Das sieht ungenau aus, aber nicht kaputt — ein `<img>` auf eine
Datei, die es nicht gibt, wäre ein weißer Kasten.

## Am 5. August, spät: der Stilbruch unten und die grüne Insel

Eine Gestaltungsdurchsicht von außen hat vier Dinge benannt. Drei waren echt,
eines war keins.

**Die Tab-Leiste war die letzte blaue Fläche im Hub.** Darüber gemalte Szenen,
Holztafeln, Messingnieten — darunter eine flache, knallblaue Leiste mit
blauem Leuchten am offenen Reiter. Jetzt ist sie ein Holzbrett: dunkle Fuge
zur Szene, Lichtkante, warmes Holz, und „Spielen" trägt dieselbe Goldplatte
wie jeder Hauptknopf. Die Fuge ist der Punkt — ohne sie stießen Bild und
Leiste ohne Übergang aneinander, und genau das las sich wie zwei
zusammengesteckte Bauteile.

**„Konto löschen" und die Rechtstexte erbten `var(--muted)`** — ein kühles
Blaugrau aus der flachen Grundgestaltung, gelesen auf dunkelbraunem Holz.
Rechnerisch bestand es knapp, in der Hand war es ein grauer Fleck, der
aussah, als wäre er ausgegraut. Jetzt warmes Rot mit dunklem Saum. Es bleibt
Text und wird kein Knopf: Löschen ist unumkehrbar und soll sich nicht
anfühlen wie „Abmelden" eine Zeile darüber.

**„Partien und Siege zählen alles"** sagt so niemand und ließ offen, was
alles. Jetzt: „Trophäen gibt es nur an Tischen ohne Bots. Partien und Siege
werden überall gezählt, auch gegen Bots." An beiden Stellen wortgleich.

**„Mood-Admin" ist kein Tippfehler.** Es ist der Anzeigename des Kontos, mit
dem geprüft wird — `me.displayName` im Tafelkopf. Da steht bei jedem sein
eigener Name.

### Die Spielauswahl sieht jetzt aus wie der Themen-Tab

Zwei Bildschirme stellten dieselbe Frage („welches Spiel?") und beantworteten
sie verschieden: Der Themen-Tab mit gemalten Bannern auf Holztafeln in einer
Szene, die Spielauswahl unter „Spielen" mit gezeichneten SVG-Stillleben auf
lila Verlauf und einer grünen Pille.

Jetzt teilen sie sich die Bausteine — `HubSzene`, `Tafel`, `.hub-themenspiel`
— und über `spielBanner()` in `hub.tsx` **dieselbe Bildzuordnung**. Wer ein
neues Banner einträgt, trägt es einmal ein. Die 190 Zeilen SVG (`SpielBild`)
sind gelöscht; die drei Abschnitte sind jetzt drei Tafeln (Jetzt spielbar,
Kommt bald, Modus) statt einer Rolle mit Zwischenüberschrift.

### Der grüne Hauptknopf ist Gold — und die Platten waren unterschiedlich breit

`.hub-knopf--a-gold` hieß Gold und war gemalt grün. Der Knopf davor, vor den
gemalten Bildern, war ein Goldverlauf mit dunkler Schrift — die Absicht stand
also im Klassennamen, nur das Bild kam grün.

`menue-knopf-gold.webp` ist die grüne Platte mit vergoldetem Feld:
`~/bildwerkzeug/vergolden.mjs` dreht **nur** den Farbton dessen, was wirklich
grün ist (70°–190°), das Messing bleibt unangetastet. Eine Drehung über das
ganze Bild hätte den Rahmen rosa gemacht. Die Schrift wandert mit: Auf hellem
Gold ist Creme nicht lesbar, dunkelbraun mit Lichtsaum liest sich wie
graviert.

**Dabei ist der eigentliche Fehler aufgefallen** — gemessen am Alphakanal auf
der Mittelzeile, alle drei Dateien 512 × 160:

| Datei | Motiv liegt bei x | belegt |
|---|---|---|
| Holz | 21 … 490 | 92 % |
| Rot | 59 … 451 | 77 % |
| Grün/Gold | 93 … 417 | **63 %** |

Alle drei werden mit demselben Randmaß geschnitten, also fiel die Luft in die
gestreckte Mitte: Der Hauptknopf sah schmaler aus als seine Nachbarn, obwohl
alle `width: 100 %` haben, und „Spielen" stand über die Platte hinaus.
Behoben durch Beschneiden der Goldplatte auf 325 × 160 plus eigenes Randmaß.
Das ist ein Notnagel — die Bestellung für richtig gemalte, gleich aufgebaute
Platten steht in `docs/ASSETS-KNOEPFE.md`.

**Geprüft** ohne Anmeldung über ein Prüfblatt unter `public/`, das die echte
`styles.css` lädt und die Markup-Bausteine von Hand setzt (danach gelöscht).
Am laufenden Client gesehen: Tab-Leiste, Konto-Tafel mit allen drei
Knopffarben, Spielauswahl mit beiden Bannern und beiden Bald-Zuständen.

> **Offen und bewusst nicht angefasst:** Die „Bald"-Marke ist lila. Laut
> `DESIGN.md` heißt Lila „kommt bald", das ist eine Festlegung und kein
> Versehen — auf dem Holz sticht sie trotzdem heraus. Wenn sie weg soll,
> braucht es erst eine neue Festlegung in `DESIGN.md`.

## Am 5. August, nachts: Pro-Subway-Generalpass

Der Endlos-Lauf (Cursors Rohbau) hat den großen Logik- und Feel-Pass
bekommen — Einzelheiten und offene Reste stehen in **docs/PRO-SUBWAY.md,
Abschnitt 1b**. Kurzfassung: Hitboxen je Prop mit Drahtgitter-Debug
(`?dev=runner&hitbox=1`), faire Muster über eine wandernde freie Spur,
Meter aus aufintegriertem Tempo, Punkte = Meter + 10·Münzen offen
vorgerechnet, Geräterekord, Pause (auch automatisch bei verstecktem Tab),
Anlauf statt Geisterlobby, Treffer-/Münz-/Rekord-Feedback, Menüs als
Holztafeln, **GLBs 62 → 5,9 MB**.

**Nachschlag derselben Nacht:** Biome-Zonen alle 220 m (Pfad-Reihe, Himmel
gleitet), drei Kräfte (Magnet/Schild/Doppel) als Fund auf der freien Spur,
Tagesliste (`runner_best`, Migration 0017, `POST /api/runner/lauf` +
`GET /api/runner/rangliste`), zwei neue Tagesaufgaben (Messarten
`runnerLaeufe`/`runnerMuenzen`), Steuerung: Wisch beim Ziehen +
170-ms-Spurkurve. Sechs neue Servertests (jetzt 265).

Zwei Fallen für später:

- **Lerp-Faktoren immer mit gekapptem `delta`.** Nach einem Tab-Wechsel ist
  `delta` sekundengroß, `8 × delta` liegt über 1, und `MathUtils.lerp`
  schießt dann über das Ziel hinaus statt zu dämpfen — die Kamera flog ins
  Nichts. Gilt für jede `useFrame`-Glättung, nicht nur die Kamera.
- **Der eingebettete Prüf-Browser versteckt die Seite zwischen den
  Werkzeugaufrufen** („Browser pane is currently hidden"): rAF steht, Läufe
  kriechen, Screenshots zeigen alte Bilder. Spielgefühl und Tod/Pause-Blätter
  lassen sich dort nicht ehrlich prüfen — nur am echten Gerät. Genau diese
  Drosselung hat aber den Lerp-Fehler sichtbar gemacht.

## Am 4. August später fertig geworden (zweite Sitzung)

Alles auf `staging`, Stand `66b6d25`. Migrationen **0013** (Clanchat und
Clankrieg) und **0014** (Kartenrückseiten).

### Clanchat

Nachrichten, Systemzeilen, Löschen. `packages/server/src/clubs/chat.ts`,
Ansicht in `packages/client/src/screens/ClanChat.tsx`.

- **Zwei Sorten Zeile:** was Mitglieder schreiben (`text`) und was der
  Server selbst vermerkt (`system` — Beitritt, Kriegsbeginn, Kriegsergebnis).
  Die Systemzeilen tragen kein Konto; damit kann sie niemand einem Mitglied
  unterschieben, und der Chat ist nebenbei die Chronik des Clans.
- **Gelöscht wird nie wirklich.** `deletedAt` markiert, der Text bleibt in
  der Zeile stehen, ausgeliefert wird er nicht mehr. Das hält die
  Reihenfolge stabil und macht eine Löschung nachvollziehbar. Löschen darf
  der Verfasser und die Leitung; **Systemzeilen lassen sich nicht löschen** —
  eine Chronik, die sich frisieren lässt, ist keine.
- **Abgleich per Polling, alle 3 s, mit `seit`-Parameter** — es kommt nur
  Neues über die Leitung. Ein WebSocket wäre sparsamer, aber der bestehende
  hängt an einem Tisch; ihn dafür umzubauen hieße, die Zustellung am
  Spieltisch anzufassen, und die funktioniert.

### Clankrieg

`packages/server/src/clubs/war.ts`, Ansicht in `ClanKrieg.tsx`. Die Regel
steht sichtbar auf dem Bildschirm, nicht in einer Hilfe:

1. **Platz 1 = 3 Punkte, Platz 2 = 1**, sonst nichts.
2. **Je Mitglied zählen höchstens 10 Partien.** Ohne Deckel entschiede der
   Vielspieler den Krieg allein.
3. **Nur Partien mit mindestens zwei Menschen am Tisch.** Trophäen gibt es
   inzwischen auch gegen Bots — einen Krieg gegen drei Bots zu farmen wäre
   das Gegenteil dessen, wofür ein Clankrieg da ist.

Dauer **48 Stunden**. Ein Krieg entsteht auf zwei Wegen: Gegnersuche (der
Server paart zwei suchende Clans) oder gezielte Herausforderung, die der
andere annehmen muss. Ein laufender Krieg lässt sich nicht absagen — sonst
zöge die unterlegene Seite kurz vor Schluss den Stecker.

- **Kein Hintergrunddienst.** Fällige Kriege werden **beim Lesen und beim
  Punkteschreiben** abgerechnet (`settleDueWars`). Ein Zeitgeber im
  Arbeitsspeicher überlebt keinen Neustart, und Railway startet den
  Container bei jedem Deploy neu.
- Angebunden am Partie-Ende über `recordWar` in `runtime/party.ts`. Die
  Regel liegt im Kriegsdienst, nicht dort: Die Datei kennt kein einzelnes
  Spiel und soll auch keine Wettbewerbsregel kennen.

### Zurufe (Emotes) an beiden Tischen

Gab es vorher an **keinem** Tisch. Jetzt an beiden, mit derselben Mechanik:
`server/src/emotes.ts`, `client/src/emotes.ts`, Bausteine in
`client/src/tisch/emote.tsx`.

- **Ein Zuruf ist kein Zustand.** Nicht gespeichert, in keiner Sicht,
  überlebt kein Neuladen. Wer zu spät hinsieht, hat ihn verpasst — wie am
  echten Tisch. Die `EmoteMessage` trägt deshalb auch keine Revision.
- **Feste Liste statt Freitext** ist der ganze Grund, warum es Zurufe gibt
  und keinen Tischchat: Aus fünf Sprüchen lässt sich niemand beleidigen.
  Damit braucht dieser Weg **keine Moderation**.
- **Doppelt gebremst**, Client und Server je 2 s, und **still**. Eine
  Fehlermeldung wäre genau die Aufmerksamkeit, auf die es der Dauerklicker
  abgesehen hat. Zuschauer dürfen nicht rufen.

### Shop: Szenerien, Rückseiten, Zurufe, Wappen

Neuer Katalog `packages/server/src/tischware.ts` — eine Datei, ein Kaufweg,
vier Sorten (`szene`, `ruecken`, `emote`, `wappen`; `blatt` steht bereit).

- **Besitz liegt in `account_cosmetic`**, derselben Tabelle wie die
  Pinguin-Kosmetik. Sie trägt eine freie Kennung und keinen Fremdschlüssel
  auf einen Katalog — deshalb war für die vier neuen Sorten **keine
  Migration** nötig. Die Präfixe (`szene-`, `ruecken-`, `emote-`, `wappen-`)
  halten die Kennungen auseinander.
- **Preis 0 heißt „gehört allen"** und erzeugt keine Besitzzeile. Die zehn
  Szenerien und acht Wappen der ersten Stunde bleiben kostenlos: Wer sich an
  seinen Filz gewöhnt hat, soll ihn nicht plötzlich kaufen müssen. Zwei
  Zurufe sind frei, damit auch ein neues Konto lachen und loben kann.
- **Geprüft wird beim Benutzen, nicht nur beim Kaufen** (`darfBenutzen`).
  Sonst wäre ein Aufruf mit fremder Kennung der Weg, eine gekaufte Szenerie
  zu benutzen, ohne sie zu haben.
- **Unbekannte Kennungen gelten als erlaubt.** Sie sind schon durch die
  Liste in `scenes.ts`/`decks.ts` gegangen; sperren hieße, dass ein
  vergessener Katalogeintrag eine bestehende Einstellung unbrauchbar macht.

**Kartenrückseiten sind eine eigene Kosmetik, getrennt vom Blatt.** Die
Rückseite sehen alle am Tisch, die Vorderseiten nur die eigene Hand. Damit
sind die zehn gelieferten Blätter schon verkaufbar, obwohl von ihnen erst
die Rückseite gemalt ist. Technisch hängt sie am **Deck-Objekt**
(`deckMitRuecken`, Feld `backSrc`) und nicht als Prop an jeder Karte — sonst
hätte jede der sechs Zeichenstellen einen weiteren Durchreiche-Prop
bekommen.

**Wappen kosten, aber geprüft wird der Besitz des Setzenden, nicht des
Vereins.** Ein Wappen gehört einem Menschen, ein Verein hat kein Konto. Wer
austritt, nimmt es dem Clan nicht wieder weg.

**Preise (vorläufig, alle in `tischware.ts`):** Szenerien 250–900, Rückseiten
200–900, Wappen 250–800, Zurufe 80–150.

### Doppelkopf-Nachbesserungen

- **Scharfer Doppelkopf** (ohne Neunen) ist als Regelkachel schaltbar. Die
  Engine konnte das Blatt längst (`deck: 'without9'`), es war nur nirgends
  einstellbar. 50 volle Partien ohne Neunen laufen sauber durch.
- **Botzüge im 0,8-Sekunden-Takt** statt 250 ms — man sieht jede Karte
  einzeln fallen.
- **Rundenpause**: Die fertige Runde bleibt liegen, bis alle anwesenden
  Sitze „Weiter" getippt haben oder 15 s um sind. Erst dadurch erscheinen
  Auswertung und Zwischenstand überhaupt.
- **Karten vormerken:** Wer nicht am Zug ist, tippt eine Karte an (goldener
  Rand); sobald er dran und die Karte zulässig ist, spielt sie von selbst.
- **Trophäen auch an Bot-Tischen.** Die alte Sperre ist raus — solange es
  wenige Mitspieler gibt, sollen auch aufgefüllte Tische zählen. Gebucht
  wird ohnehin nur auf Sitze mit Konto; wer ohne Wertung spielen will,
  stellt Training an.

---

## Am 4. August fertig geworden

**Das zweite Spiel: Zauberer** (intern `wizard`, das international als
„Wizard" bekannte Stichspiel). Vollständig — Engine, Adapter, Server,
eigener Tisch, Bildbestellung. Regelwerk in `docs/wizard-spec.md`,
Gestaltung in `docs/DESIGN-WIZARD.md`.

- **Der Name ist Absicht.** „Wizard" ist eine eingetragene Marke (Ken
  Fisher / US Games Systems, hier Amigo). Regeln sind nicht schützbar, ein
  Produktname schon — und die App soll in den App Store. Die interne
  Kennung bleibt `wizard`, weil sie in Datenbankzeilen steht.
- **Die Trennung hat gehalten.** Für das zweite Spiel war am Server genau
  eine Zeile in der Registrierung nötig. Kein Schema, keine Migration:
  `game_id` ist eine Textspalte.
- **Zwei Plattform-Lücken sind dabei aufgefallen** und behoben:
  `PLACEMENT_TROPHIES` kannte nur drei bis fünf Sitze und hätte am Ende
  jeder Sechserpartie geworfen; und die Filterknöpfe der Tischauswahl waren
  fest auf „3er/4er" verdrahtet — sie kommen jetzt aus `seatCounts` des
  Moduls.
- **`rotationSize` ist beim Zauberer 1.** Die kanonische Rundenzahl
  (60 Karten / Spieler = 20/15/12/10) geht durch keine Sitzzahl auf, die
  Plattform verlangt aber ein Vielfaches der Geberrotation. Es weicht die
  Gleichverteilung, nicht die Spiellänge; die Begründung steht ausführlich
  in `ruleset.ts` und im Spec.
- **Der Spieltisch ist zerlegt.** Was jedes Kartenspiel braucht — Sitzplan,
  Avatar, Handkarte, Stichstapel, Zugtimer, letzter Stich, Regelblatt,
  Wartebereich, Partie-Ende — liegt jetzt in `packages/client/src/tisch/`.
  `Table.tsx` (Doppelkopf) und `WizardTable.tsx` bauen darauf auf.
  Doppelkopf blieb dabei unverändert: dieselben 127 Tests, gleicher Ablauf.
- **Acht Hausregeln** sind schaltbar: Der letzte sticht, Es darf nicht
  aufgehen, Bonus für angesagte Null, verdeckt ansagen, blinde erste Runde,
  Geber wählt blind, trumpffrei, Narr = Geber wählt. Der Kern (Bedienpflicht,
  Zauberer schlägt alles, 20 + 10 / −10) ist fest.
- **„Der letzte sticht"** dreht die Reihenfolge um: Dann gewinnt der zuletzt
  gelegte Zauberer statt des ersten, und ein Stich aus lauter Narren geht an
  den letzten Narren. Trumpf und Farbe bleiben unberührt — dort entscheidet
  die Höhe. Im Standard lohnt es, früh zuzustechen; mit der Regel lohnt es,
  abzuwarten.
- **Am laufenden Server geprüft**, nicht nur in Tests: Sechsertisch mit
  fünf Bots, komplette Runden, Punktetafel, und die blinde erste Runde.
- **Bildbestellung `docs/ASSETS-WIZARD.md`:** volles gemaltes Blatt
  (52 Zahlenkarten, vier verschiedene Zauberer, vier verschiedene Narren,
  Rücken), zwei Zauber-Szenerien, Trumpf-Plakette. Bis zur Lieferung läuft
  alles auf dem Textblatt — **kein Platzhalter nötig**, weil `cardImage`
  unbekannte Karten von selbst als Text zeigt.

**Die Bilder sind geliefert und eingebaut** (noch am selben Tag):

- **Blatt „Zauberwald"** unter `public/karten/zauberwald/`, 61 WebP-Dateien
  bei 360 × 523, zusammen 1,8 MB. Originale in `art/zauberwald/`.
- **Zwei Szenerien** (`zauberturm`, `sternenwiese`) — bewusst für **alle**
  Spiele wählbar: Eine Szenerie ist der Untergrund, keine Regel.
- **Trumpf-Plakette** als Hintergrundbild von `.wiz-trumpf`.
- **Blätter sind jetzt spielgebunden** (`Deck.games`). Der Wähler zeigt nur
  Passendes, und `deckForGame()` fällt auf Text zurück, falls im Konto ein
  unpassendes Blatt steht. Beides ist nötig: Ein Zauberblatt hat keine Dame,
  ein Doppelkopfblatt keine Sieben — auch die Minimal-Blätter nicht, die
  deshalb ebenfalls auf Doppelkopf beschränkt sind.
- **Themen werden jetzt groß vorgeführt.** Ein Tipp auf Blatt oder Szenerie
  übernimmt die Wahl **und** öffnet eine Vorschau im Tischformat: gewählte
  Szenerie, ein Stich in der Mitte, die eigene Hand am unteren Rand, alles in
  den Größen des echten Tisches. Der Grund: Auf zu dunklem Untergrund
  verschwinden Kreuz und Pik, und ein Daumennagel verrät das nicht.

**Nach den ersten echten Runden am Handy nachgebessert** — vier Sachen fielen
sofort auf, eine davon war größer als sie aussah:

1. **Blätter stahlen dem Filz ein Drittel der Höhe.** `.doko > *:not(.doko-bg)`
   setzte `position: relative` und holte damit auch die Blätter zurück in den
   Fluss; als Flex-Kind nahm ein offenes Blatt Höhe weg. Am Zaubertisch ist
   fast durchgehend eines offen (Ansage), deshalb fiel es dort auf — **beim
   Doppelkopf war derselbe Fehler nur unsichtbar**, weil Vorbehalt und
   Pflichtansage nur Sekunden stehen. Gemessen: Filz 285 statt 585 Pixel.
2. **Die Trumpf-Plakette lag auf dem linken Mitspieler.** Sie stand auf halber
   Höhe — genau dort sitzt in jeder Verteilung jemand. Jetzt unten links, wo
   in keiner Sitzverteilung etwas liegt.
3. **Der Plakettenrahmen passte nicht zur Karte.** Das Bild wurde auf eine
   Fläche gezogen, deren Seitenverhältnis nicht stimmte, und die Beschriftung
   lag auf der Karte. Jetzt trägt der Rahmen die Bildränder als Polsterung
   (9,2 % seitlich, 4,2 % oben) und die Karte sitzt in seinem Fenster.
4. **Drei Handkarten lagen übereinander**, obwohl die halbe Breite frei war.
   Der Kartenabstand hing an der festen Zwölf des Doppelkopfs; er hängt jetzt
   an der Handgröße.

Dazu: In der blinden Runde wird die verdeckte Karte **angetippt** statt über
einen Knopf gespielt, und sie zeigt den Rücken des gewählten Blattes statt des
Textblatt-Musters.

**Was das kostet:** `packages/client/art/` wächst um 25 MB (die gelieferten
PNG-Originale). Das folgt der Regel aus `DESIGN.md` — Originale gehören ins
Repository, nicht unter `public/`. Wer den Klon klein halten will, muss diese
Regel ändern, nicht diese Dateien einzeln löschen.

### Startbildschirm nachgebessert (nach Handy-Rückmeldung)

- **Zwischen den Tabs wird gezogen, nicht nur getippt** (`GameSelect.tsx`,
  `.front-viewport`/`.front-track` in `styles.css`). Beim waagerechten Ziehen
  folgt der Inhalt dem Finger, die Nachbarseite schaut herein, beim Loslassen
  rastet sie ein oder federt zurück. Der laufende Zug steuert den Track
  **direkt über eine Referenz** — kein Rendern je Fingerbewegung, sonst
  ruckelt es; gerendert wird nur bei Zugbeginn (um die Nachbarn zu hängen) und
  beim Einrasten. **Nachbarn hängen nur während eines Zugs am Baum**, damit
  der Startbildschirm nicht alle fünf Tabs auf einmal lädt. Nur klar
  waagerechte Züge zählen, am Rand ohne Nachbar gibt es Gummiband, und in
  einer Vollbild-Auswahl (Spielwahl, Vorschau, Kommt-bald) steuert der Zug die
  Auswahl statt den Tab. Zwei Stellschrauben, falls das Gefühl am Gerät nicht
  stimmt: die Einrast-Schwelle (`Math.min(72, breite * 0.22)`) und die
  Rand-Dämpfung (`* 0.32`).
- **Der Pinguin steht im unteren Drittel, nicht mittig** (`Pfad.tsx`,
  `FIGUR_VON_OBEN = 2/3`). Er startet unten und steigt höchstens bis an die
  Grenze des unteren Drittels — gemessen 63 % von oben bei 550 Trophäen.
- **Große Zahlen in der Kopfzeile abgekürzt** (`kompakteZahl` in `client/src/i18n/index.ts`):
  `550 · 1,5K · 12K · 10M`. Der siebenstellige Testkonto-Münzstand (9.999.999)
  schob sonst Name und Level ineinander. Zusätzlich gibt der Name bei Enge
  zuerst nach (`front-spieler { flex: 1 1 auto }`), die Anzeigen rechts
  behalten ihre Breite.
- **Checkpoint-Marke tritt zurück, wenn der Pinguin darauf steht.** Bei genau
  500 saßen Pinguin und Feuerberg-Marke auf derselben Mittellinie; jetzt
  blendet sich die Marke aus, solange die Figur näher als eine Drittelkachel
  darauf steht (`is-verdeckt`).

Alles am laufenden Server mit einem Staff-Konto (550 Trophäen, 9.999.999
Münzen) durchgemessen: Münzen „10M+" ohne Überlappung, Pinguin bei 63 %,
Zug mit Nachbar-Vorschau, Einrasten, Zurückfedern, senkrechtes Ziehen ohne
Wechsel, Rand-Gummiband, Guard in der Spielauswahl.

---

## Am 3. August fertig geworden

- **Gemalte Hintergründe** für Tischauswahl, Tisch erstellen und Spieltisch.
- **Clans vollständig** (Plan 9.3): gründen, suchen, beitreten — offen oder
  auf Anfrage mit Warteschlange —, Mitgliederliste, Rangstufen
  (Anführer, Vize, Ältester, Mitglied), Rauswurf, Austritt,
  Admin-Nachfolge bei Kontolöschung.
- **Acht Tischszenerien**, persönlich wählbar wie das Kartenblatt, mit
  Vorschau auf echten Karten.
- **Abschlussbildschirm** gestaltet, mit gemalten Medaillen.
- **Startseite** randlos, gemalte Wegpunkte und Ortsschilder, Knöpfe über
  dem Bild.
- **Handkarten** als gerade Reihe von Rand zu Rand, die mit jeder gespielten
  Karte zusammenrückt; Legeanimation beim Tippen, Schütteln bei gesperrten
  Karten, keine Hervorhebung.
- **Fehler behoben:** Der Erstellen-Bildschirm schaltete jede Regel ab, auch
  Hochzeit und Armut — wer zwei Kreuz-Damen hielt, bekam sie nicht
  angeboten.
- **Kontolöschung** in der Oberfläche, mit Passwortabfrage. `DELETE /api/me`
  verlangt jetzt das Passwort im Rumpf; vier neue Servertests decken
  richtig, falsch, fehlend und nicht angemeldet ab.
- **Impressum und Datenschutzerklärung** als eigenständige Seiten unter
  `packages/client/public/rechtliches/`, verlinkt aus Anmeldung und Profil.
  Echte Adressen statt eines Blattes in der App, weil App Store Connect
  eine aufrufbare Datenschutz-Adresse verlangt und die Impressumspflicht
  auch den trifft, der sich nie anmeldet.
- **Bildbestellung `docs/ASSETS-MENUE.md`:** sieben dehnbare Bausteine für
  alle Menüblätter — Blattgrund, Eingabefeld, drei Knöpfe, Umschalter an
  und aus. Bewusst **ohne** Platzhalter, siehe die Begründung am Ende der
  Bestellung. Geliefert und eingebaut: `border-image` mit `fill`, das
  Randmaß im Bild wird über `border-image-width: 1` auf die tatsächliche
  `border-width` heruntergerechnet.
- **Anmeldung gestaltet.** Sie war der einzige Bildschirm ohne eine
  einzige CSS-Regel. Erbt jetzt den gemalten Satz aus den Menüblättern,
  dazu der bestellte Hintergrund. Der zweite Knopf ist eine Textzeile — er
  wechselt den Modus und ist keine Handlung wie „Anmelden".
- **Trophäenpfad aus sechs Biom-Kacheln**, angetippt scrollbar im
  Vollbild, öffnet an der Stelle des Pinguins. Die zwanzig von Hand
  vermessenen Stützpunkte sind **weg**: Nachgemessen weicht der Weg auf
  den gelieferten Kacheln im Mittel 1,4 bis 2,9 % von der Mittellinie ab,
  höchstens 9,8 % — auf einem Handy wenige Pixel. Der Weg ist die Mitte.
  Ein siebtes Biom ist ein Bild plus eine Zeile in `BIOME`.
- **Mails mit HTML-Fassung** (`src/mail/vorlage.ts`). Tabellen und Stile
  am Element, weil Outlook über die Word-Engine rendert. Kopfbild als
  **JPEG**, nicht WebP — Outlook zeigt WebP nicht an. Überschrift und Link
  stehen zusätzlich als Text da, weil viele Programme Bilder erst nach
  Bestätigung laden.

---

## iOS

**Berichtigt am 23.09.2026:** Hier stand, die App stehe in einem eigenen
Repository `Brauweg-spiel-ios` und laufe im Simulator. Das Repository gab es
nie (Robin). Seit dem 23.09.2026 liegt die Hülle in **`apps/ios` dieses
Repos** — Swift, ein `WKWebView`, der den gebauten Client aus dem App-Paket
ausliefert, das Xcode-Projekt per XcodeGen. **Geschrieben, noch nie
übersetzt**; der erste Build auf Toms Mac steht in `docs/APP-RELEASE.md`,
Abschnitt 7. **Kein Capacitor** — die Begründung steht in `docs/APPSTORE.md`.

Der eine Eingriff hier im Repository ist die **Anmeldung**: Für den Server ist
die App eine fremde Herkunft und bekommt kein Cookie. Sie trägt ihr Token
selbst, per `Authorization`-Kopf und am WebSocket als Unterprotokoll. Die
frühere Empfehlung `sameSite: none` trägt nicht — für `fetch` ließe sie sich
noch retten, für den WebSocket nicht, und dort hängt der Spieltisch. Siehe
`docs/SICHERHEIT.md`.

**Im Browser ändert sich dadurch nichts.** `packages/client/src/laufzeit.ts`
fällt ohne `window.BRAUWEG_APP` auf das bisherige Verhalten zurück.

**Der Shop erscheint im App-Paket nicht** (`zeigeKaufbares` in
`GameSelect.tsx`) — im Browser bleibt er sichtbar, dort gilt weiter die Regel
aus `DESIGN.md`.

**Vor jedem Bauen der App einmal `npm run build --workspace @brauweg/client`
laufen lassen**; die Build-Phase „Client ins Paket" (`apps/ios/werkzeug/web-einbauen.sh`)
legt ihn dann ins App-Paket. Ohne das zeigt ein Debug-Bau den Hinweis im
Klartext, statt weiß zu bleiben, und ein Release-Bau bricht ab.

**Prüfstand jetzt: 118 Engine-Tests, 125 Servertests** (acht neue für die
Token-Anmeldung, `test/app-huelle.test.ts`).

---

## Was offen ist

### Vor dem App-Store-Release zwingend

1. ~~Kontolöschung in der Oberfläche~~ — **erledigt.** Profil-Tab ganz
   unten, kleiner Textknopf unter „Abmelden", dann ein Blatt mit Warnung
   und Passwortabfrage. Das Passwort ist Absicht: Die Sitzung hält dreißig
   Tage, ohne die Frage genügte ein kurz aus der Hand gelegtes Handy.
2. Versanddienst für E-Mail — **eingerichtet, aber in der Produktion
   vermutlich nicht aktiv** (23.09.2026: Bestätigungsmails kamen nicht an,
   Robin holte die Codes aus dem Log; der Wert von `RESEND_API_KEY` ist dort
   wohl leer). Klärt die Startzeile bzw. die Diagnose, Schritte in
   `docs/MAIL.md`. Resend über die
   verifizierte Domain `brauweg-spielen.de`, DKIM und SPF als TXT bei
   Strato, der MX für den Return-Path auf der eigens angelegten Subdomain
   `send`.

   **Zwei Strato-Eigenheiten, die Zeit gekostet haben:** Die MX-Maske der
   Hauptdomain kennt kein Präfix und keine Zahl als Priorität, nur
   „niedrig"/„hoch". Deshalb die Subdomain `send` mit eigener
   MX-Einstellung — der MX der Hauptdomain darf **nicht** angefasst
   werden, dort hängt eine aktive Mailbox. Und Resend wollte Priorität 10,
   Strato macht daraus 20; das stört nicht, bei einem einzigen MX-Eintrag
   ist die Zahl bedeutungslos. Die Meldung „Invalid SPF MX" verschwand von
   selbst, sobald der MX propagiert war.

   **Merke fürs nächste Mal:** Steht im Log `=== MAIL an …`, läuft der
   Server ohne Versanddienst — das ist der `ConsoleMailer`. Seit dem
   23.09.2026 sagt die Startzeile `Mailversand: …`, welcher Mailer läuft und
   warum („gesetzt, aber leer" war der Fall in der Produktion — die alte
   Warnung sagte dort „fehlt"), jeder Resend-Fehlschlag steht als
   `MAILFEHLER` im Log, und Testkonten haben die Mail-Diagnose unter
   `/aufsicht/mail`. Alles in `docs/MAIL.md`.
3. **Rechtstexte: Gerüst steht, Angaben fehlen.** `/rechtliches/impressum.html`
   und `/rechtliches/datenschutz.html` sind angelegt und aus Anmeldung und
   Profil verlinkt. Die offenen Stellen sind **rot umrandet** — Name,
   Anschrift, Support-Adresse, Datenbankanbieter, Aufbewahrungsdauer der
   Protokolle. **Solange Platzhalter drinstehen, erfüllen die Seiten die
   Pflicht nicht.** Der Datenschutztext beschreibt, was die Anwendung
   tatsächlich tut (am Code geprüft), ersetzt aber keine Rechtsberatung.
4. Demokonto für die Prüfer — Einzelheiten in `docs/APPSTORE.md`. Wichtig
   ist der Hinweis, dass die Prüfer freie Plätze mit Bots füllen können; wer
   allein in einer leeren Lobby steht, meldet „App funktioniert nicht".
5. ~~Capacitor-Hülle und getrennte API-Adresse~~ — **erledigt**, aber anders
   als geplant: eigene Swift-Hülle statt Capacitor. Siehe oben und
   `docs/APPSTORE.md`.

### Aus dem Plan noch nicht gebaut

- **Vereinseigener Regelsatz je Spiel.** Das Schema hat nur eine einzelne
  Spalte; ohne zweites Spiel ist nicht entscheidbar, wie die Zuordnung
  aussehen soll.
- **Vereinspunkte und die zwei Ranglisten.** Die Berechnungsformel steht in
  `docs/plattform-plan.md` selbst noch unter den offenen Fragen.
- **Clanchat, Clantruhe, Clankrieg.** Stehen als Knöpfe da und melden
  „kommt bald" — so gewollt. Chat braucht Moderation (M8).
- **Bild-Upload für Szenerien.** Bewusst zurückgestellt: ein hochgeladenes
  Vollbild braucht Moderation, und die steht aus.

### Rund um das zweite Spiel noch offen

- ~~Die Rangliste zeigt nur Doppelkopf.~~ **Erledigt.** Das Ranglisten-Blatt
  hat jetzt Reiter: „Gesamt" (Summe über alle Spiele, `/api/rankings`) und je
  spielbarem Spiel einen (`/api/rankings/:gameId`). Die Reiter kommen aus den
  spielbaren Spielen, nicht aus fester Verdrahtung — ein drittes Spiel steht
  von selbst dort; bei nur einem Spiel bleiben sie weg (`RanglisteBlatt` in
  `GameSelect.tsx`, `.front-ranking-tabs`).
- **„Neu hier?" bleibt eine Bald-Attrappe** — bewusst so: Die Beta-Spieler
  kennen alle Spiele, ein Tutorial braucht es dafür nicht. Der frühere feste
  Doppelkopf-Text ist raus, der Knopf ist jetzt spielneutral („So funktioniert
  Brauweg").
- **Bot mit Kartengedächtnis** für den Zauberer ist bewusst zurückgestellt
  (Spec Abschnitt 14). Der jetzige Bot spielt solide auf sein Soll, merkt sich
  aber keine gespielten Zauberer/Trümpfe.

### Zauberer-Tisch: dieselben Animationen wie Doppelkopf

Der Zauberer-Tisch teilt Bausteine und CSS mit dem Doppelkopf, hatte aber drei
Tisch-Bewegungen noch nicht. Jetzt angeglichen:

- **Austeil-Zeremonie, verkürzt.** `DealCeremony` gibt es jetzt in zwei
  Taktungen (`VOLL`/`KURZ`); der Zauberer nutzt die kurze, weil er jede der bis
  zu zwanzig Runden neu gibt. Ausgelöst am Rundenbeginn (volle Hände, kein
  Stich, `roundNumber` als Schlüssel), einmal je Runde, Beitritt mitten in der
  Runde zeigt sie nicht. Die zwei hohen Sechser-Sitze (`to-left-high`/
  `to-right-high`) fehlten in den Flugbahnen und sind ergänzt.
- **Trumpf dreht sich auf.** Solange ausgeteilt wird, liegt an der Plakette ein
  Rücken; danach dreht sich die aufgedeckte Karte einmal auf (`wiz-trumpf-auf`).
- **Stich zieht zum Gewinner.** Nutzt Cursors `tc-sweep` (auf staging schon für
  Doppelkopf gebaut), erweitert um die zwei hohen Sechser-Sitze
  (`sweep-left-high`/`sweep-right-high`).

### Rund um Shop und Clan noch offen

- **Die 24 Vorderseiten je Blatt fehlen.** Von den zehn neuen Blättern ist
  nur die Rückseite gemalt; die wird als „Kartenrückseite" verkauft und
  funktioniert. Als **Blatt** stehen sie noch nicht zur Wahl — ohne
  Vorderseiten wäre die eigene Hand ein Feld aus kaputten Bildern.
  Bestellung liegt fertig: `docs/ASSETS-BLATT-VORDERSEITEN.md`.
  **Blattweise liefern lassen**, nicht kartenweise: Ein halbes Blatt lässt
  sich nicht freischalten. Einbauen ist danach je Blatt eine Zeile in
  `client/src/decks.ts`, `server/src/decks.ts` und `server/src/tischware.ts`.
- **Die Clantruhe** ist weiter eine ehrliche Bald-Attrappe — der einzige
  verbliebene Platzhalter in der Clanhalle.
- **Chat und Krieg haben keine eigenen Bilder.** Beide kommen mit dem aus,
  was da ist (Wappen, `icon-krieg`). Wenn sie eigene bekommen sollen,
  braucht es eine Bestellung; nötig ist sie nicht.
- **Kriegspunkte sind nirgends historisch.** Nach dem Ende steht nur der
  letzte Krieg im Chat und auf dem Kriegsbildschirm. Eine Chronik über
  mehrere Kriege gibt es nicht.

### Kleinkram

- Die Rolle **„Ältester"** hat noch keine Sonderrechte; sie verhält sich wie
  „Mitglied" und ist bisher nur eine Auszeichnung.
- **`pinguin-geburtstag.png`** und die Symbolvorlage liegen unter
  `packages/client/art/`.
- **Tab-Leiste am Spieltisch: entschieden — sie kommt nicht.** Der Entwurf
  zeigte sie, der Tisch bleibt trotzdem Vollbild. Drei Gründe: Ein
  Fehlgriff mitten im Stich lässt drei Leute sitzen und kostet nach drei
  Zeitüberschreitungen zehn Trophäen; der Tisch ist ein konzentrierter
  Modus, der Weg hinaus soll eine Entscheidung sein; und die Handkarten
  reichen seit „gerade Reihe von Rand zu Rand" bis an die untere Kante —
  eine Leiste dort schnitte genau in die Fläche, deren Abschneiden erst
  kürzlich als Fehler behoben wurde. Wer zwischendurch in den Clan will,
  nimmt Zurück; der Server schickt beim Zurückkommen die volle Sicht.

---

## Was in der letzten Sitzung schieflief

Damit es nicht zweimal passiert:

- **`drizzle-kit generate` erzeugt Migrationen, die auf der echten Datenbank
  scheitern.** Der Schnappschuss unter `drizzle/meta/` ist veraltet — es
  liegen nur `0001`, `0002` und `0006` dort, alles seither wurde von Hand
  geschrieben. `generate` diffft deshalb gegen einen Stand von vor zehn
  Migrationen und schreibt `CREATE TABLE`/`ADD COLUMN` für Dinge, die längst
  existieren. **Migrationen in diesem Projekt von Hand schreiben** und den
  Eintrag in `drizzle/meta/_journal.json` selbst ergänzen. Wer `generate`
  benutzt, muss die Ausgabe auf das wirklich Neue zusammenstreichen.
- **Zwei Sitzungen vergaben dieselbe Migrationsnummer.** Beim Merge lagen
  `0012_clan_chat_krieg` und `0012_waehrungen_truhen_aufgaben` nebeneinander.
  Vor dem Anlegen einer Migration prüfen, was auf `origin/staging` schon
  liegt — nicht nur, was lokal da ist.
- **Ein React-Effekt mit dem Sichten-Objekt in der Abhängigkeitsliste hat
  den Rundenabschluss unsichtbar gemacht.** Der Effekt lief bei jedem
  Serverfunk neu, räumte seinen Timer ab, und der Frühausstieg oben stellte
  ihn nie wieder. Auswertung und Zwischenstand erschienen deshalb nie. **An
  einen Schlüssel hängen, nicht an das Objekt** — dieselbe Falle steht schon
  bei den Ansage-Blasen im Quelltext beschrieben.
- **`send()` im Client verwarf Aktionen stumm, wenn die Verbindung gerade
  weg war.** Am Handy stirbt sie genau dann, wenn man kurz woanders
  hinschaut — die Armut-Abgabe ging so verloren, ohne dass es jemand merkte.
  Jetzt hält eine kurze Warteschlange sie fest und reicht sie nach dem
  Wiederverbinden nach.

- **Railway lieferte stundenlang einen alten Stand aus, ohne zu meckern.**
  Ins Feld „Watch Paths" im Dienst war der komplette Inhalt von
  `railway.json` hineinkopiert worden. Das Feld erwartet Glob-Muster, eine
  Zeile je Pfad — es bekam `{`, `"$schema": …`, `"builder": "NIXPACKS"`.
  Keines dieser „Muster" trifft je auf eine Datei zu, also fand Railway
  bei jedem Push null Änderungen und übersprang still mit „No changes to
  watched files". **Das Feld gehört leer**; dann greift `watchPatterns`
  aus `railway.json`, und dort steht `["**"]` bereits richtig.
- **Ein Redeploy holt keinen neuen Commit.** Er wiederholt die bestehende
  Auslieferung — im Zweifel also genau den alten Stand, den man loswerden
  wollte. Er meldet trotzdem „Deployment successful". Nach einer solchen
  Panne hilft ein frischer Push, nicht der Redeploy-Knopf.
- **Woran man es von außen erkennt**, ohne Zugang zu Railway: Die
  ausgelieferte `index.html` nennt die gehashten Bundlenamen. Weichen sie
  von denen aus dem eigenen `npm run build` ab, läuft dort ein anderer
  Stand — und die Dateigrößen unter `/hub/` lassen sich genauso
  vergleichen. Das beantwortet in zehn Sekunden, ob es am Server liegt
  oder am Browser.
- **Bilder vor dem Umwandeln auf den Zeitstempel prüfen.** Eine
  nachgebesserte Kachel lag bereits auf der Platte, während ich noch die
  neun Minuten ältere Fassung beurteilt und ausgeliefert habe.
- **In einem git-Arbeitsbaum liegt kein eigenes `node_modules`.** Node
  sucht nach oben und findet `C:\Brauweg\node_modules` — dort zeigt
  `@brauweg/game-api` auf die Pakete des **Hauptcheckouts**. Eine Änderung
  am Paket im Arbeitsbaum ist für den Server dort also unsichtbar, und
  `tsc` meldet Typfehler, die im Quelltext längst behoben sind. Abhilfe:
  einmalig Verzeichnis-Junctions von `<arbeitsbaum>/node_modules/@brauweg/*`
  auf die eigenen `packages/*` legen. `node_modules` ist ignoriert, das
  bleibt lokal.

- **`git add -A` sammelt ein, was gerade im Ordner liegt.** So sind 13,9 MB
  gelieferte Original-PNGs in `public/` gelandet und ausgeliefert worden.
  `.gitignore` kennt jetzt `tmp-*/`; die Regel steht in `docs/DESIGN.md`.
- **PNG8 mit 200 Farben kostet sichtbar Tiefe.** Die Weltkarte hatte 4 %
  mittlere Abweichung; WebP bei Qualität 85 war halb so groß und doppelt so
  genau. Deshalb WebP.
- **ImageMagick füllt beim SVG-Rendern weiß**, wenn `-background none`
  fehlt. Zwei Platzhalter gingen mit weißem Kasten live.
- **CSS-Regeln werden oft von späteren überschrieben.** Vor jeder Änderung
  prüfen, ob es eine zweite, spezifischere Regel gibt — sonst greift die
  Änderung nicht und man sucht an der falschen Stelle.
