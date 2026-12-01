# Golf neu — Plan

**Abgestimmt mit Robin am 28.11.2026** (per Pop-up, mit Claude). Vorbild ist
der Umbau von Tafelrunde (`docs/TAFELRUNDE-NEU-PLAN.md`, PRs #429–#446): das
Spiel bleibt, wie es läuft, aber es sieht und fühlt sich neu an.

**Golf geht nicht in den nächsten Release.** Alles Neue liegt hinter dem
Schalter `?golf=neu`; ohne ihn läuft das heutige Golf unverändert weiter.
Der Schalter kippt erst nach Robins letzter Abnahme.

Den Ist-Stand beschreibt `docs/GOLF-PLAN.md` (Bauweise, Gleichschritt,
Fun-Modus, Bahnwerkstatt). Dieses Blatt sagt nur, was sich ändert.

---

## 1. Was entschieden ist

| Frage | Entscheidung |
| --- | --- |
| Bahnen | **18 neue statt 60 alter**: drei Themen-Kurse mit je sechs durchgestalteten Bahnen, von leicht bis knifflig (Robin: „lieber weniger Bahnen und dafür gute“). Die alten 60 bleiben nur für das alte Golf und gehen mit ihm. |
| Höhe | **echte Höhe**: Rampen, Hügel, Mulden, Brücken, Sprungschanzen (Robin). Dafür bekommt die Physik eine dritte Achse, aber **nur an neuen Tischen** (Abschnitt 2). |
| Fähigkeiten | **auf der Bahn einsammeln** wie bei Mario Kart: Rollt der Ball durch eine Kiste, bekommt man eine Fähigkeit und setzt sie ein, wann man will (Robin). Ersetzt die heutigen Power-ups und Störschläge. |
| Loch-Effekte | **bleiben**, aber neu inszeniert (Wind mit Blättern, Regen mit Pfützen …). Was sich nicht gut anfühlt, fliegt raus (Robin). |
| Darstellung | **schräge 3D-Ansicht** statt Draufsicht (Robin). |
| Kamera | **beim Zielen hinter den Ball** in Schlagrichtung, während der Ball rollt zurück in die Schrägsicht (Robin). |
| Figur | **fester Golf-Pinguin** mit Schiebermütze und Weste, für alle gleich, in der Spielerfarbe eingefärbt (Robin). |
| Mitspieler | **ihre Bälle mit Namensfähnchen**, nur der eigene Golfer steht auf der Bahn (Robin). |
| Einstieg | **gemeinsamer Spieleinstieg bleibt** (Kurse als Karten, Quick-Play), dazu ein gemaltes Titelbild und gemalte Kursbilder statt der Linienminiatur (Robin). |
| Vorgehen | **erst eine Stilprobe**, dann der Rest (Robin). |
| Format | Handy hochkant, ein Aufbau für Webseite und iOS-App. |

## 2. Warum gerade so

- **Neue Physik nur an neuen Tischen.** Die Physik ist das Protokoll: Jede
  Änderung bricht den Gleichschritt (`GOLF-PLAN.md`, „Woran man sich stößt“).
  Das alte Golf geht aber unverändert in den nächsten Release. Deshalb läuft
  das Neue als **eigener Regelsatz** (`bahnsatz: 'neu'` in der Tischkonfig,
  eigene Spielarten und damit ein eigener Suchtopf, siehe `spielarten`). Ein
  altes Gerät an einem neuen Tisch bekommt einen klaren Hinweis statt einer
  kaputten Partie. Die alte Physik bleibt Byte für Byte, wie sie ist.
- **Höhe als zweieinhalb D.** Der Ball bekommt eine Höhe und eine
  Fallgeschwindigkeit, der Boden eine Höhe je Ort aus den Bahnteilen (Rampe
  steigt gerade an, Hügel und Mulde rund, Brücke ist eine zweite Ebene mit
  Auffahrten, Schanze endet in einer Kante, und der Ball fliegt). Am Hang
  zieht die Schwerkraft. Gerechnet wird weiter im festen Takt und
  deterministisch, wie heute.
- **Die Bahnen bleiben Daten.** Eine Bahn ist weiter eine Datei mit Wänden,
  Zonen und jetzt Höhenteilen (`karte.ts` wird erweitert, nicht ersetzt). Die
  3D-Bühne baut sich daraus automatisch: Boden, Banden, Loch, Rampen. Die
  Bahnwerkstatt lernt die Höhenteile später.
- **Fähigkeiten zum Einsammeln.** Kisten liegen fest in der Bahndatei. Was in
  einer Kiste steckt, zieht jedes Gerät aus Saat, Loch und Spieler, wie heute
  die Power-ups. Einsetzen ist ein eigener Zug über die Leitung (wie heute
  `art: 'ausloesen'`). Die Fairness-Grenzen der Störschläge (nicht gegen den
  Führenden, Schild wehrt ab) werden übernommen und neu abgewogen.
- **Nur der eigene Golfer, die anderen als Bälle.** Golf läuft gleichzeitig
  für bis zu acht. Acht animierte Figuren auf einer kleinen Bahn wären
  unübersichtlich und auf alten Handys zu schwer.

## 3. Kurse, Bahnen, Fähigkeiten

### Drei Kurse (Vorschlag, Namen und Themen noch offen)

| Kurs | Stufe | Thema | Typische Teile |
| --- | --- | --- | --- |
| Burghof | leicht | Burg in Holz und Stein, Laternen | Zugbrücke, Burggraben, Torbogen, sanfte Rampen |
| Piratenbucht | mittel | Strand, Steg, Schiffswrack | Sandbunker, Wasser, Schiffsrampe, Fässer als Hindernis |
| Eisberg | knifflig | Gletscher, Iglus, Pinguinkolonie | Eisflächen, Schanzen, Mulden, Brücke über eine Spalte |

Je Kurs sechs Bahnen mit steigender Schwierigkeit (Par 2 bis 4). Jede Bahn
hat eine Idee, nicht zehn: ein Hindernis, das man verstehen und meistern
kann. Die Bahnen werden von Hand gestaltet, nicht erzeugt, und jede muss die
heutige Prüfung bestehen (`karten-pruefen.ts`: Erreichbarkeit, Par gegen den
besten Bot).

### Fähigkeiten zum Einsammeln (Vorschlag)

| Fähigkeit | Wirkung |
| --- | --- |
| Turbo | nächster Schlag mit mehr Kraft |
| Magnet | das Loch zieht den Ball beim nächsten Schlag an |
| Geist | der nächste Schlag geht durch Banden |
| Schild | wehrt die nächste Störung ab |
| Bombe | stößt Bälle in der Nähe eines Ziels weg |
| Eisblock | friert einen Gegnerball für einen Schlag ein |

Höchstens eine Fähigkeit in der Hand, die Kiste erscheint nach dem
Einsammeln für die anderen neu. Nur im Fun-Modus, klassisch bleibt ohne.

## 4. Die 3D-Bühne

Gebaut mit dem, was schon im Projekt ist: `three` und `@react-three/fiber`
(Runner, Avatarwerkstatt). Neue Bausteine unter
`packages/client/src/minispiele/golf/neu/`, nicht in `Golf.tsx` (1905 Zeilen).

- **Boden:** je Kurs eine gemalte, kachelbare Textur. Sand, Eis und Wasser als eigene Flächen darüber, Wasser leicht
  bewegt. Beschleuniger, Portal, Strudel, Sprungfeld, Bumper und Drehkreuz
  als eigene kleine Modelle bzw. Flächen mit Zeichen.
- **Banden:** Holz mit Messingkappen, im Stil der Startseite. Schrägwände
  genauso.
- **Loch:** echte Mulde mit Fahne in der Kursfarbe, Fahne weht.
- **Rand:** Deko je Kurs außerhalb der Bahn (Laternen, Büsche, Steine,
  Schneehaufen, Pinguin-Zuschauer als flache Bilder). Freihalten: nichts
  davon darf in die Bahn ragen oder die Sicht auf den Ball verdecken.
- **Bälle:** Kugeln mit Glanz und weichem Blob-Schatten, in Spielerfarbe.
  Mitspieler mit Namensfähnchen. Fun-Modus (Riesen-, Miniball, Geist, Schild)
  verändert Größe bzw. Material.
- **Licht:** eine feste Sonne plus Umgebungslicht, Nachtkurs mit Laternen.
  Keine Echtzeit-Schatten, nur Blob-Schatten (Leistung).
- **Rückfall:** Gibt es kein WebGL oder geht der Kontext verloren, zeigt
  eine schlichte Draufsicht die Bahn weiter (ohne Höhe nur als Linien und
  Schattierung). Replay läuft in der 3D-Bühne mit, die Bahnwerkstatt bleibt
  vorerst 2D.

### Kamera und Zielen

- **Rollt der Ball:** Schrägsicht von etwa 50°, folgt dem eigenen Ball weich
  und bleibt am Bahnrand stehen (`kamera.ts` als Vorlage).
- **Beim Zielen:** Die Kamera fährt hinter den Ball in die aktuelle
  Schlagrichtung, etwas erhöht, das Loch voraus. Seitlich ziehen dreht die
  Richtung, nach unten ziehen ist die Kraft, Loslassen schlägt. Eine
  Kraftanzeige am Rand und eine gestrichelte Linie auf dem Boden zeigen
  Richtung und Stärke. Wie weit die Linie reicht, verrät nichts, was das
  heutige Zielen nicht auch verrät.
- **Übersicht:** Ein Knopf (oder Zusammenziehen mit zwei Fingern) zeigt die
  ganze Bahn von oben, solange man ihn hält.
- Die Eingabe übersetzt am Ende in denselben Schlag (Richtung und Kraft,
  `eingabe.ts`) wie heute.

## 5. Der Golf-Pinguin

Ein fester Golf-Pinguin für alle: Schiebermütze, Weste, Schläger. Mütze und
Weste sind eine eigene Materialgruppe und nehmen die Spielerfarbe an.

Bewegungen: **stehen** (atmet, wippt), **ausholen** (folgt der Kraft beim
Ziehen), **schlagen**, **jubeln** (Loch), **ärgern** (Wasser, Schlaglimit).

Weg, wie bei Tafelrunde: Konzeptbild über `codex` → 3D-Modell → Skelett und
Bewegungen → eine `.glb` unter `public/golf/`, Ziel unter 1 MB. Anders als
bei Tafelrunde wird **nicht** vorgerendert: In einer 3D-Bühne steht er als
echtes Modell. Das ist hier tragbar, weil es nur eine Figur gibt.

**Rechenlast:** Das 3D-Modell und das Riggen laufen lokal und sind schwer.
Sie laufen nur, wenn der Rechner frei ist (nicht im Sparmodus). Bis dahin steht
ein Platzhalter aus dem vorhandenen `penguin_base.glb` mit einfacher Mütze
und Schläger.

## 6. Oberfläche

Im Holz-und-Messing-Stil der Startseite und von Tafelrunde neu. Wo Tafelrunde
schon Teile hat (Timer-Medaille, Plaketten, Schilder unter
`public/tafelrunde/neu/ui/`), werden sie mitbenutzt, nicht neu bestellt.

| Bildschirm | Neu |
| --- | --- |
| Einstieg | gemeinsamer Spieleinstieg, oben ein Golf-Titelbild, Kurskarten mit gemalten Bildern (3 Kurse). |
| Suche | zeigt die Wartenden mit Bild und Namen (das Serverfeld `wartende` gibt es seit #429). |
| Wartesaal | Einladen-Blatt (#419) und Link teilen statt der Partykisten-Einladung, Farbwahl bleibt. |
| Ladebild | solange Bühne, Texturen und Pinguin laden. |
| Kopfband | Spielerschilder mit Farbe, Name und Schlägen, Plakette für Loch und Par, Timer-Medaille, Zurück als Messingknopf statt „←“. |
| Kraftanzeige | neu, am Rand beim Zielen. |
| Fun-Modus | Ansage, Power-ups und Störschlag-Knopf im neuen Stil, Verhalten unverändert. |
| Zwischen den Löchern | Scorekarte aus Holz statt HTML-Tabelle, Bahnrekord und Replay bleiben. |
| Abschluss | Podest, Trophäen, „Noch einmal“, Replays je Loch. |
| Regelblatt | im Spiel aufrufbar, Deutsch **und Englisch** (die englischen Regeln fehlen heute). |

## 7. Grafik

Bestellung nach Regel 5 als `docs/ASSETS-GOLF-NEU.md`. Sie ersetzt die
veraltete `ASSETS-GOLF.md` (Stand 22.09., „nichts geliefert“).

- Je Kurs eine kachelbare Bahntextur (Burgrasen, Strandrasen, Gletschereis)
  und die Flächen Sand, Wasser, Eis, Stein, Holzbande, 512 × 512, auf Nähte
  gemessen.
- Deko je Kurs als freigestellte Bilder (Alpha auf Rot prüfen).
- Titelbild Golf und 3 Kursbilder im Stil der Spielart-Karten.
- Konzeptbild des Golf-Pinguins (Vorlage für das 3D-Modell).
- Erzeugt lokal über `codex exec`, gewandelt mit `wandeln.mjs`, Originale
  ins Archiv `brauweg-art`.

## 8. Reihenfolge

Jeder Schritt ist ein eigener Pull Request nach `staging`, alles hinter
`?golf=neu`.

1. **Stilprobe.** Die erste Burghof-Bahn in der 3D-Bühne mit Boden, Banden,
   Loch und Rand, die Kamera mit Zielen hinter dem Ball und der
   Platzhalter-Pinguin. Noch flach, die Höhe kommt in Schritt 3. Bilder bei
   375 × 812 und 430 × 932.
2. **ANHALTEN: Abnahme 1.** Robin sieht die Probe. Erst dann der Rest.
3. **Höhe in der Physik:** neuer Regelsatz, Höhenteile in `karte.ts`, Bot und
   Bahnprüfung lernen sie, Tests für Determinismus.
4. **Die 18 Bahnen** mit Höhenteilen, Kisten und Kursbildern.
5. **Fähigkeiten und Loch-Effekte** im neuen Fun-Modus, mit Bot.
6. **Golf-Pinguin:** Konzeptbild, Modell und Bewegungen.
7. **Oberfläche:** Kopfband, Kraftanzeige, Scorekarte, Abschluss, Regelblatt,
   Suche, Wartesaal, Ladebild.
8. **Grafik-Serie** einbauen, sobald geliefert.
9. **Feinschliff:** Leistung auf altem Handy, Übergänge, Klänge, Sichtprobe an
   drei Größen, Tests, beide Sprachen, `GOLF-PLAN.md` nachziehen.
10. **ANHALTEN: Abnahme 2.** Robin spielt auf `staging` am Handy.
11. **Nach dem Release:** Der Schalter kippt, das alte Golf mit den 60 Bahnen
    geht.

## 9. Was schiefgehen kann

- **Leistung.** 3D mit acht Bällen auf einem alten iPhone. Dagegen: ein
  Canvas, keine Echtzeit-Schatten, Texturen höchstens 512er, kein `clone()`
  je Ball (`CLAUDE.md`, Context Lost), nach dem Aufbau ein `resize` am
  `window`.
- **Zielen hinter dem Ball ist ungewohnt.** Heute zieht man auf dem Ball, neu
  dreht man die Richtung. Das muss sich in der Stilprobe gut anfühlen, sonst
  ist es der erste Punkt für Abnahme 1.
- **Verdeckung.** Hohe Banden können den Ball in der Schrägsicht verdecken.
  Dagegen niedrige Banden und Banden zwischen Kamera und Ball halb
  durchsichtig.
- **Zwei Wahrheiten.** Die Bühne darf keine Regel nachrechnen. Was sie braucht
  und die Sicht nicht hat, wird ein Feld in der Sicht.
- **Die Höhe kippt das Gleichgewicht.** Rampen und Schanzen machen Schläge
  schwerer berechenbar. Dagegen: Der Bot lernt die Höhe, bevor die Bahnen
  entstehen, und jede Bahn muss ihn in Par plus zwei schaffen.
- **Ein altes Gerät landet an einem neuen Tisch.** Dagegen: eigener Suchtopf
  und ein Hinweis statt einer Partie mit falscher Physik.
