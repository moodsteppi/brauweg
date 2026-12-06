# Filler – Überarbeitung vom 06.12.2026

Gesammelt mit Niklas am 06.12.2026, analysiert gegen `origin/staging` (027f8b57).
Alle Entscheidungen unten sind **getroffen** – nicht neu verhandeln. Ziel: heute
Abend alles auf `staging`, dazu ein neuer iOS-Release.

**Reihenfolge bei Zeitnot** (alles soll fertig werden; die Reihenfolge sagt nur,
was zuerst kommt): Pflicht → Regeln/Balance → Kür.

Arbeitsteilung (je Paket eine Sitzung, eigener Zweig, PR nach `staging`):

| Paket | Inhalt | Dateien (Schwerpunkt) |
|---|---|---|
| A Regeln | 5, 11 (Modul-Teil), 20, 21, 24 (Modul-Teil), Balance-Simulation | `packages/game-filler/**`, Server-Tests zu Filler |
| B Oberfläche | 1–4, 6, 8–10, 11 (Palette), 12–19, 22, 23 (Client-Teil), 24 (Anzeige) | `packages/client/**` (Filler.tsx, startseite/, styles, i18n, minispiele/filler) |
| C Verlassen-Fehler | 7 | `StartAblauf.tsx`, Server `tables/` + `http/app.ts` (leave) |
| D iOS-Rumpeln | 23 (App-Teil) | `apps/ios/**` |

Schnittstellen zwischen den Paketen stehen jeweils beim Punkt.

---

## Pflicht – Fehler und Darstellung

**2. Modusname doppelt im Dialog „Modus wählen“.** `StartGruppe.tsx`, Block
`sg-artvorschau`: das `<strong>` mit dem Namen entfernen, nur der Erklärtext
bleibt. Für Golf (Auswahlfeld statt Knöpfe) den Namen behalten.

**3. Gewählter Spielart-Knopf schiebt die anderen.** `startgruppe.css`:
`.sg-chips button[data-an]` hat 12 px Goldrand statt 10 px Holz und eine Platte
mit anderem Motivanteil (vgl. CLAUDE.md, border-image). Gleiche Randbreite in
beiden Zuständen, festes Raster, alle Knöpfe gleich breit; mit dem neuen
fünften Knopf (Punkt 6) sauber umbrechen (z. B. 3 + 2 zentriert oder 5 gleich).

**4. Erklärtexte als Lernstufen** (`i18n/de/spielarten.ts`, auch die
`filler.*`-Fassungen prüfen). Kurz halten, keine Stufen-Angabe:
- Nebel: „Du siehst nur dein Gebiet und dessen Rand. Ideal zum Einstieg.“
- Normal: „Das ganze Brett liegt offen. Der Standard: Reagiere auf deinen Gegner.“ (das „wie im Original“ fällt weg)
- Build: „Offenes Brett mit Mauern. Herausfordernd: Blockiere deinen Gegner.“
- Extreme: „Großes Brett, sieben Farben, Sterne und viele Mauern. Der schwerste Modus.“
- Zu viert (neu, Punkt 6): sinngemäß „Extreme gegen drei Gegner, mit neun Farben. Die Königsklasse.“ – gleicher Ton, eine Zeile.

**6. Extreme zu viert fehlt in der Auswahl.** Die Startseite nimmt die
Sitzzahl aus `standard.seatCounts` (Filler: nur 2; die 4 steht in
`SITZE_NUR_MIT_REGELSATZ`), siehe `StartGruppe.tsx:1292`. **Entscheidung:
eigener fünfter Knopf**, Name „Zu viert“, kein Umschalter. Er startet Extreme
mit `sitze: 4`. Auch eigenes Vorschaubild (Vorschaubrett mit vier Ecken).
Wie der Knopf technisch entsteht (eigene Spielart-Kennung im Client, die auf
`extreme` + 4 Sitze abbildet, oder echte Spielart im Modul) entscheidet die
Umsetzung – Hauptsache: Schnellsuche/Bots/Freunde landen am richtigen Tisch,
und der Server prüft weiter `SITZE_JE_SPIELART`.

**7. „Der Tisch ließ sich nicht verlassen“** (Startseite, X am Banner „Filler –
Zurück an den Tisch“, Tisch gegen einen Bot). → Paket C. Ursache noch **nicht
belegt**. Server-Weg `POST /api/tables/:id/leave` (`http/app.ts`): bei
laufendem Tisch mit einem Menschen + Bots sollte `verlasseKiTisch` greifen.
Kandidaten: Tisch in einem Status, in dem kein Zweig greift und `leaveLobby`
mit `tableAlreadyStarted` wirft; veralteter Status in der Startseite
(`StartAblauf.tsx`, `verlassen`). **Erst auf Staging nachstellen** (Gastkonto,
Filler gegen Bot, zur Startseite, X), Antwortcode/Fehlercode lesen, dann
fixen + Test. Staging darf frei benutzt werden.

**8. Pinguin statt Buchstabe im Spielerkopf.** `Filler.tsx`, `Spielerstand`:
zeigt nur `avatarUrl`, sonst den ersten Buchstaben des *angezeigten* Namens
(„Du“ → D, „KI“ → K). Neu: Porträt des getragenen Skins wie BroBluff/DreckBro
(`figurenAmTisch` in `kartentisch/pinguine.ts`, `portraitVon`); Bots
Grundpinguin. Rückfall nur ohne Skin: Anfangsbuchstabe des **echten**
Kontonamens (N für Niklas).

**9. Wer dran ist, deutlich zeigen** (1v1 und zu viert). Heute nur
`scale(1.09)` auf der Zahl. Neu: klarer Goldring/Leuchtrahmen ums Porträt des
Aktiven plus Balken/Marke darunter, Nicht-Aktive leicht gedämpft.
Ausgeschiedene (zu viert) deutlich: abgedunkelt + Kreuz – heute ist das
Durchstreichen im kleinen Kreis nicht zu sehen.

**10. Reihenfolge im Kopf = Zugfolge.** Heute „ich, dann die anderen nach
Sitznummer“ (`Filler.tsx` ~1258). Neu: von mir aus im Kreis
(`[ich, ich+1, …] mod n`), passend zu `naechsterNach` im Modul. Rechts neben
mir steht immer, wer nach mir dran ist.

**16. Weiße Gegnerkanten im Nebel an falscher Stelle – Ursache gefunden.**
`gegnerKante(platz, seite)` rechnet die Seite in Modul-Koordinaten, der
Schatten wird aber auf die **gespiegelte** Zelle gemalt (`SPIEGEL_JE_SITZ`,
Sitz 1 an beiden Achsen, zu viert Sitz 2/3 an je einer). Für Sitz 1 landet
„oben“ unten – weiße Linien im eigenen Gebiet und im Nebel. Fix: Seite beim
Zeichnen mitspiegeln (x gespiegelt: links↔rechts, y gespiegelt: oben↔unten).
Test je Sitz (0–3): Die weiße Kante liegt auf dem Bildschirm genau zwischen
sichtbarem Gegnerfeld und Nicht-Gegnerfeld. Ziel laut Niklas: Alle für mich
sichtbaren Gegnerfelder sind weiß umrandet, sonst nichts.

**22. Namen in allen Modi + eigener Name.** Zu zweit ist `.fl-name` unter
420 px ausgeblendet. Neu: 1v1-Kopf im Aufbau der Viererreihe (Bild + Zahl,
Name darunter), passt auch auf 360 px; lange Namen mit „…“. **Unter dem
eigenen Bild steht der eigene Name, nicht „Du“** (Entscheidung Niklas).
Ergebnistexte („Du 31 · …“) dürfen „Du“ behalten.

## Regeln und Balance (Paket A, Anzeige-Anteile Paket B)

**1. Mauern in der Vorschau zu groß.** (B) Mauern in festen Pixeln (5 px +
Ring, `.fl-vorschau-brett .fl-wand`), das Brett ist im neuen Dialog nur ~80 px
breit. Dicke relativ zur Feldgröße, dünnerer Ring; Build-Vorschau mit weniger
Mauern (passend zu 6 statt 10). Vergleich: alte Vorschau im Filler-Menü
(Commit 3a288498), dort wirkte es richtig.

**5. Build: weniger Mauern.** (A) `barrieren` für Build **6**, Nachziehender
+1 (also 7) – `AUSGLEICH_JE_SPIELART.build.barrierenZuschlagSitz1` bleibt 1,
aber per Simulation neu bestätigen. Bestehende Tische behalten ihren
Regelsatz (Snapshot!) – Build braucht dafür vermutlich einen
`aufbauJeSpielart`-Eintrag statt der globalen Vorgabe zu ändern.

**21. Build: Mauern später.** (A) Mauerfreie Eröffnung in Build **8 Züge**
(4 eigene je Spieler; heute 3 über beide). Zusammen mit 5 und 20 simulieren.

**20. Mauerregel lockern.** (A) Heute (`moeglicheBarrieren`, Regel 2):
verboten ist jede Mauer, nach der irgendein Sitz irgendein freies Feld
verliert, das er vorher erreichte. **Neu (Build und Extreme):**
- verboten, wenn danach ein freies Feld für **niemanden** mehr erreichbar ist,
- verboten, wenn ein **anderer** Spieler danach **gar kein** freies Feld mehr erreicht (komplett abgeschnitten),
- **erlaubt**, wenn ich mich selbst schwäche/abschneide, solange der Gegner das Feld noch erreicht („kein Kinderschutz, man darf Fehler machen“ – Niklas),
- erlaubt, einzelne Felder für einen Spieler abzuriegeln, solange sie noch jemand erreicht.
Regel 1 (Kante muss an ein freies Feld grenzen) und Regel 3 (`mauernJeFeld`,
Extreme) bleiben. Kommentarblock in `partie.ts` neu schreiben (Warum + Datum).
Bot muss mit der neuen Menge klarkommen.
**20a (B):** Tippen/Ziehen auf eine gesperrte Kante: **kein Text**. Stattdessen
leuchtet der Bau-Knopf kurz rot / zeigt ein X, dazu kurze Fehler-Vibration.

**11. Extreme zu viert: 9 Farben.** (A) Farbzahl hängt künftig von der
Sitzzahl ab, nur Extreme mit 4 Sitzen = 9 (heute 7 → nur 3 wählbar). Alte
Tische behalten `farben`. (B) Palette in `minispiele/filler/farben.ts` um
Türkis und Pink erweitern (auf Farbenblindheit und Abstand zu Blau/Lila/Rot/
Orange prüfen, notfalls Braun statt Pink), Farbknöpfe für 9 am Handy.
Schnittstelle: Die Sicht trägt die Farbzahl wie heute; der Client liest sie
nur.

**24. Automatisches Ende, sobald der Sieg feststeht.** (A) Heute endet die
Partie erst, wenn kein freies Feld mehr umkämpft ist (`autoEndeVerteilung`).
Neu zusätzlich: *Sicher(s)* = eigene + nur von s erreichbare freie Felder;
*Höchstens(s)* = eigene + alle von s erreichbaren freien Felder. Ist für einen
Sitz *Sicher* > *Höchstens* jedes anderen, ist die Partie entschieden und
endet. Sterne (×2), Punktzuschlag Sitz 1 (Klar +2), zu viert gegen alle,
Ausgeschiedene beachten. **Umkämpfte Felder bleiben neutral** und werden nicht
verteilt. Schnittstelle zu B: die Sicht muss neutrale Restfelder erkennbar
machen (z. B. Liste in `autoEnde` mit Besitzer `null` oder eigenes Feld);
(B) zeichnet sie **grau**. Tests: ein umkämpftes Feld übrig, einmal
entschieden, einmal offen.

**Balance-Simulation (A):** Bot gegen Bot über viele Saaten, für Build neu
(6/7 Mauern, 8 mauerfreie Züge, neue Regel 20) und Extreme (Regel 20).
Messen: Gewinnquote je Sitz (Ziel ≈ 50/50, vgl. Zahlen in `regeln.ts`),
durchschnittliche Partielänge, Anteil Partien, die durch frühes Abschneiden
entschieden werden. Ergebnisse als Kommentar an die Konstanten (wie bisher).

## Kür – Animation, Ziehen, Haptik (Paket B, Rumpeln Paket D)

**Vorab-Recherche (Pflicht für B):** online nach Vorbildern für
Drag-and-drop/Einrasten in Brettspiel-Apps und iOS sowie nach typischen
Merkmalen „KI-generierter“ UI suchen (generische Verläufe, Emoji als Icons,
zu viele Schatten/Rundungen, Erklärtexte überall, uneinheitliche Abstände …)
und diese vermeiden. Niklas will professionelles Spieldesign, nichts soll
nach KI aussehen. Bestehende Gestaltung (`docs/DESIGN.md`) einhalten.

**12. Stern bringt +1 Mauer – sichtbar machen.** Beim Schlucken eines Sterns
fliegt ein Mauersymbol vom Feld zum Bau-Knopf, „+1“, Knopf pulsiert; bei
Gegnern zum Namensschild. Auslöser: Vergleich zweier Sichten
(`barrierenUebrig`, Sternfeld neu im Gebiet), keine Regel im Client.

**13. Bau-Knopf beim Gegnerzug ausgegraut statt unsichtbar.** Heute ein
unsichtbarer Platzhalter mit „0“ (`Warteband`). Neu: echter Knopf, gedimmt,
nicht klickbar, echte Zahl; Mauerpause sichtbar (Schloss/„Pause“ wie im
eigenen Zug). Höhe bleibt gleich.

**14. Aufgeben und Spielart-Schild tiefer.** `.fl-aufgeben`, `.fl-art`: mehr
Abstand zur Namensreihe, Platz für die Markierung aus 9. Auf 360 px mit vier
Spielern prüfen.

**15. Mauer per Ziehen setzen** (zusätzlich zum Antippen). Finger auf den
Bau-Knopf, ziehen: erlaubte Kanten erscheinen, eine halbtransparente
Vorschau-Mauer rastet an der nächsten erlaubten Kante ein, Loslassen setzt,
Loslassen daneben bricht ab. Vorschau über dem Finger gut sichtbar.
Pointer-Events + Capture; Trefferflächen = vorhandene `fl-kantenziel`-Rauten,
keine zweite Erlaubt-Rechnung.

**18. Animationen.** Setzen: Mauer wächst ~200 ms aus der Kantenmitte, leichtes
Nachfedern, Kante leuchtet kurz; Gegnermauern genauso. Ziehen: Mauer „hebt
sich“ (größer, Schatten), Knopfzahl vorläufig −1, federndes Einrasten, beim
Abbruch zurückfedern. CSS-Transforms, Feder-Kurven, keine neue Bibliothek.
`prefers-reduced-motion`: nur Ein-/Ausblenden.

**19. Setzmodus ruhiger.** Heute steht an jeder erlaubten Kante ein hohler
Mauerumriss – das Brett wird zum Gitter. Neu: erlaubte Kanten nur dezent
(dünne helle Linie/Punkte); voller Umriss nur an der Kante unter dem Finger
bzw. an der Einrast-Kante.

**17. Haptik.** `navigator.vibrate` wird in der iOS-App schon auf die Taptic
Engine gebrückt (`apps/ios/Brauweg/Haptik.swift`, ≤20 ms Tick, <60 ms leicht,
sonst stark; max. 10 Pulse/5 s). Eine gemeinsame Hilfsfunktion
(`fuehlen(anlass)`) statt verstreuter Millisekunden:
Einrasten 4 · Mauer gesetzt 30 · gesperrte Kante (20a) kurzer Doppel-Tick ·
Stern [30,60,30] · Du bist dran 30 (nur im Vordergrund) · Gewonnen
[120,80,120,80,200] · Verloren nichts. Gibt es einen globalen Haptik-Schalter,
beachten.

**23. Sieg-„Erdbeben“.** Beim automatischen Ende Felder als Welle von meinem
Gebiet aus, je paar Felder ein Tick, zum Ende dichter, Abschluss kräftig;
optisch kurzes, gedämpftes Brett-Wackeln + Aufleuchten.
- **Paket D (iOS):** neuer Brücken-Befehl `rumpeln` (über
  `window.webkit.messageHandlers.brauweg`, wie `summen`) mit
  `CHHapticEngine`: anschwellendes Rumpeln, Parameter Dauer (ms) und Stärke
  (0–1); Rückfall auf die vorhandene Haptik, wenn `CHHapticEngine` fehlt.
  Kein neuer Release-Prozess-Schritt hier, nur Code + Test.
- **Paket B (Client):** ruft `rumpeln` auf, wenn die Brücke ihn kennt, sonst
  gebündelte `navigator.vibrate`-Ticks (Grenze 10 Pulse beachten).
