# BroLegends

Pinguin gegen Pinguin auf zwei Lanes — ein kleines MOBA fürs Handy, hochkant.
Erster Wurf vom 08.12.2026 (Tom: „eine Art League of Legends, aber mobile“).
Auf `staging` spielbar; in der Produktion steht es nicht im `UMFANG`, in der
App auf „Bald“ (`registry.ts`, `FREIGABE`).

## Regel: keine Emojis

Tom, 08.12.2026: „Ganz wichtige Regel in dem Spiel hier: keine Emojis. Wenn
du ein Icon brauchst, generiere es selber oder gib eine Bestellung ab.“

Jedes Bildchen — Fähigkeit, Ausrüstung, Münze, Knopf, Regelzeile — ist eine
eigene Zeichnung in `packages/client/src/minispiele/brolegends/Zeichen.tsx`
(SVG, 24 × 24, in Schriftfarbe). Fähigkeiten und Waren finden ihre Zeichnung
über ihre Kennung. Reicht eine Strichzeichnung nicht: ein gemaltes Bild
bestellen (CLAUDE.md), kein Emoji nehmen. `kern/zeichen.test.ts` schlägt
fehl, sobald in einer Quelldatei des Spiels ein Emoji steht oder einer
Fähigkeit die Zeichnung fehlt.

## Gewand: magisch, nicht schlicht

Tom, 08.12.2026: „ein cleaner, magischer Shop … Fantasy … nicht so plain
Graphic User Interfaces, sondern thematisch zum Spiel, so wie es in
BroweGGames sonst auch ist.“ Nachtblau und Violett, Gold an den Kanten,
Sterne im Grund — dieselbe Welt wie die goldenen Rahmen im Spind.

- **Händler** (`Haendler` in `Magie.tsx`, `laden.module.css`, seit
  14.12.2026): links die Grundteile als Seitenleiste, rechts die
  Meisterstücke als große Karten mit Element-Ecke, daneben (am Handy
  darunter, klebend) die Einzelansicht mit Wirkung, Bauteilen und Kaufen
  oder Verkaufen. Seit dem 14.12.2026 steht das Regal nach Art geordnet
  (Angriff, Magie, Abwehr, Stiefel, je nach Preis), und jedes fehlende
  Bauteil hat in der Einzelansicht seinen eigenen Kaufknopf — man muss nicht
  mehr umklicken. Oben die Tasche mit sechs
  Plätzen und der Wachposten. Eine goldene Ecke markiert die Tipps für das
  eigene Hauptelement. Doppelklick kauft.
- **Draft** (`Auswahl.tsx`, `auswahl.module.css`): drei große Karten mit
  Siegel, Element, Text und der Vorschau, was das Element danach bringt.
  Hochkant untereinander, quer nebeneinander.
- **Übersicht** (`Uebersicht.tsx`, `uebersicht.module.css`, Tom,
  14.12.2026): am Rechner, solange Tab gehalten wird, am Handy über den
  Knopf „Übersicht“. Links die eigene Seite, rechts der Gegner: Werte,
  Elemente, die vier Fähigkeiten als Karten mit Rang und Knopf zum Ausbauen,
  das Inventar. In der Mitte der Vergleich — Kills, Vasallen, verdiente
  Münzen, Lager, Drachen, umgeworfene Türme — und welche Türme noch stehen.
  Ist ein Platz frei, steht unten hervorgehoben der Draft (1, 2, 3 wählen).
  Sie ersetzt die Fähigkeitenkarte (P) und die Infokarte (I). Der Draft geht
  nicht mehr von selbst auf (nur die allererste Wahl am Brunnen); ein
  Stufenruf oben links sagt, dass ein Punkt frei ist.
- **Start, Laden, Ende** (`Bildschirme.tsx`, `bildschirme.module.css`, Tom,
  14.12.2026): Das Startbild zeigt ein großes Bild, den goldenen Schriftzug,
  einen Hauptknopf „Gegen den Bot" und die anderen Wege als Karten. Solange
  die Bühne lädt, liegt das Ladebild darüber (Balken, wechselnde Tipps) und
  blendet aus. Am Ende kommt das Endbild: Sieg oder Niederlage, Stand,
  Spielzeit, Auszeichnungen (meiste Kills, Vasallen, Münzen, Drachen,
  Lager) und darunter die Gegenüberstellung wie in der Übersicht. Die großen
  Bilder sind bestellt (Bildbestellung 3, Ordner `kunst/`); bis dahin malt
  das Spiel eine Nacht über dem Eis als SVG.
- **Siegel** (`Siegel.tsx`): gemaltes Bild aus `bilder/`, sobald es da ist
  (docs/brolegends-bildbestellung.md), sonst die Zeichnung aus `Zeichen.tsx`
  — mit Glühen, Schimmer und Funken.
- Kopfzeile, Knöpfe, Infokarte und Blätter tragen dasselbe Gewand (Ende von
  `brolegends.module.css`).

## Was es ist

- **1 gegen 1** oder **2 gegen 2** (seit dem 08.12.2026, Tom: „und 2v2 bitte
  mit rein“), gegen Bots oder Freunde. Sieg: **7 Kills** — im 2 gegen 2
  zählt das Team zusammen — oder der **Nexus** des Gegners fällt.
- **2 gegen 2:** Team = Sitz % 2, also Sitze 0 und 2 gegen 1 und 3. Dieselbe
  Karte; Erfahrung und Münzen für Vasallen teilen sich, wer dabeisteht
  (je 65 %), ein Kill geht an den letzten Treffer, der Partner daneben
  bekommt die Hälfte, das Drachenfeuer das ganze Team. Bots teilen sich auf
  die beiden Lanes auf. Geht ein Mitspieler, spielt ein Bot seinen Pinguin
  weiter; geht der Letzte eines Teams oder der Gastgeber, gewinnt das andere
  Team. Solo zum Ausprobieren: `/probe/brolegends?zu=4`.
- **Karte** (neu seit 14.12.2026, Tom: „nicht 2 Geraden, sondern so ein
  bisschen schräg“, `kern/karte.ts`): Die beiden Lanes verlassen die Basis
  schräg und schwingen in einer flachen S-Kurve über das Feld — jede läuft
  in der eigenen Hälfte weit außen und in der gegnerischen eng am Dschungel,
  die andere Lane genau umgekehrt; am Fluss liegen sie 18 m auseinander, an
  den Basen 16 m. Den Fluss kreuzen sie schräg über Stege, der Fluss selbst
  zieht als flaches S durch die Drachengrube. Die Karte ist nicht mehr an
  der Querachse gespiegelt, sondern um die Mitte gedreht (Punktspiegelung):
  Beide Teams sehen aus ihrer Kamera dieselbe Karte, und alle vier Wege sind
  gleich lang (110,4 m von Basis zu Basis). 600 Bot-Runden (Saat 7000):
  302 Siege unten, 297 oben, eine ohne Sieger, Median 11,3 Minuten. Je Lane und Team zwei Türme
  hintereinander, mitten auf der Lane bei z ±12 und ±32; der innere fällt
  erst nach dem äußeren, der Nexus erst nach einem inneren. Dschungel,
  Lager und Büsche sind im alten geraden Grundriss entworfen und mit den
  Lanes mitgebogen (`biege`), so bleiben Gassen und Kammern eng und kein
  Fels ragt in den Belag. Neu ist die Bucht außen an der Lane, die eng am
  Dschungel läuft: ein Busch neben der Lane zwischen zwei Felsen, dahinter
  ein freier Streifen am Ufer.
- **Eistürme** (`buehne/Eisturm.tsx`, alles gezeichnet, nichts geladen):
  bereifter Felssockel mit Schneehaube, Runenband in Teamfarbe und Eisblumen
  am Boden; darauf eine gedrehte, sechskantige Eissäule mit Adern in
  Teamfarbe, oben eine Krone aus Eisspitzen um einen leuchtenden Kern,
  vier kreisende Splitter und eine schwebende Spitze. Beim Schuss pulsieren
  Kern, Krone und Band, der Turm schießt einen Frostsplitter (Geschossart
  `frost`) im Bogen vom Kern. Fällt er, fliegen Krone und Splitter weg,
  übrig bleibt ein abgebrochener, trüber Stumpf. Alle acht Türme zusammen
  sind zehn Instanznetze (zehn Zeichenaufrufe).
- **Vasallen** kommen alle 25 s je Lane: drei Nahkämpfer, ein Fernkämpfer,
  mit der Zeit Belagerer. Sie werden zäher, Türme nicht — jede Runde kippt.
- **Dschungel:** je Seite Robbe (heilt) und Yeti (45 s mehr Schaden), in der
  Mitte ab 1:30 der Eisdrache (bleibendes Drachenfeuer, bis drei Stapel).
- **Elemente und Draft** (Tom, 14.12.2026, statt der Champions): Alle spielen den Pinguin. Wird ein Platz frei, wählt
  man aus drei Fähigkeiten aus drei Elementen; gleiche Elemente verstärken
  sich ab 2, richtig stark mit 3 und 4. Alles dazu in
  [BROLEGENDS-ELEMENTE.md](BROLEGENDS-ELEMENTE.md).
- **Meisterstücke auf 1 bis 4** (Tom, neunte Runde, 14.12.2026): höchstens
  vier große Stücke, die meisten mit einer Wirkung zum Auslösen (lange
  Abklingzeit). Der Engel des Lebens muss in 3 s gerufen werden. Neu: der Ring
  der Macht und das sechste Element Dunkel. Abschnitt 12 im Konzept.
- **Katalog** (`kern/faehigkeiten.ts`): Im Draft stehen 20 Fähigkeiten
  (`VORRAT` in `kern/elemente.ts`). Die übrigen aus früheren Fassungen
  (Eiswand, Spiegeleis, Maulsperre, Eiswirbel, Kaiserpinguin, Halsschwung,
  Galopp, Bambussnack, Riesenpanda, Scherenhaken) kann der Kern weiter; sie
  sind getestet, aber nicht im Angebot.
- **Fähigkeiten** (zweite Fassung, 08.12.2026, nach Toms Vorbildern aus
  Valorant und Clash Royale): normal **Zap**, **Glutfeld** (Gegner brennen,
  man selbst heilt darin), **Eisloch** (setzen, mit demselben Knopf
  zurückspringen); mittel **Blitz**, **Eiswand** (30 s, hat Leben, muss
  kaputt geschlagen werden; breit genug für einen Gang im Dschungel, nicht
  für eine ganze Lane), **Frostschock**; Ult **Riesenbrocken**, **Lawine**,
  **Kaiserpinguin**. Eiszapfen, Bauchrutscher, Fischwurf und Schneesturm der
  ersten Fassung sind dafür gestrichen.
- **Dritte Fassung** (Tom nach dem ersten Spiel, 08.12.2026: „mehr
  Fähigkeiten, stunnen, blockieren“): dazu normal **Schneeball** (weit,
  macht langsam) und **Flossenhieb** (Rundumschlag aus der Nähe, macht
  schwach); mittel **Maulsperre** (macht stumm) und **Spiegeleis** (die
  nächste gegnerische Fähigkeit prallt ab); Ult **Eisharpune** (über die
  halbe Karte, friert fest und macht verwundbar) und **Eiswirbel** (dreht
  sich um den Pinguin). Jede Fähigkeit hat eine eigene Reichweite, von 4,5 m
  bis 22 m; der Pfad nennt sie in Worten („nah“, „kurz“, „mittel“, „weit“).
- **Bauchrutscher** (Toms Idee vom 08.12.2026, hieß bis 12.12. „Pinguin-Rutscher“): auf den Bauch
  werfen und bis zu 4 s schlittern, schneller als man läuft (10,5 statt
  6 m/s), mit dem Stick lenkbar. Der Aufprall auf Pinguin oder Monster macht
  Rammschaden, betäubt kurz und beendet den Rutscher; Vasallen kegelt er um.
  Noch einmal tippen: aufstehen.
- **Dschungel mit Gassen** (Tom, 08.12.2026: „dichter, richtige Gassen,
  teilweise richtig eng“): Felsreihen trennen ihn von den Lanes und teilen
  ihn in Kammern (`HINDERNISSE` in `kern/karte.ts`, punktgespiegelt). Breite
  Eingänge sind 4,5 m, enge Gassen 2 m. Der Bot findet seinen Weg über ein
  Raster von 0,5 m (`kern/pfad.ts`).
- **Sicht** (`kern/blick.ts`): Ein Team sieht nur, was im Umkreis seiner
  Pinguine (13 m), Vasallen, Bauten und Wachposten liegt und nicht hinter
  einem Felsen. Was es nicht sieht, zeichnet die Bühne nicht, die Minikarte
  nicht, und es lässt sich nicht anvisieren — Flächenschaden trifft trotzdem.
  Der Boden außerhalb der Sicht liegt im Nebel (`buehne/Sicht.tsx`). Bauten
  und Monster sieht jeder immer.
- **Büsche sind hohes Gras** (Tom: „grasiger, dass man erkennt, dass man
  da reingehen kann“): rund 1500 Halme, die sich im Wind wiegen.
- **Der Bot bekommt 72 % der Erfahrung und Münzen** (`BOT_ERTRAG`; Tom:
  „der farmt zu gut, immer ein Level höher“), denkt etwas langsamer und
  zielt ungenauer. Gemessen: Wer so gut farmt wie der Bot, ist nach fünf
  Minuten 1,7 Stufen voraus und gewinnt 41 von 60 Runden.
- **Büsche** (`BUESCHE`): Wer darin steht, ist unsichtbar, bis ein Gegner
  oder dessen Wachposten im selben Busch steht (oder 2 m nah). Über dem
  Lebensbalken steht dann „Versteckt“.
- **Wachposten:** im Laden 70 Münzen, zwei passen in die Tasche, drei stehen
  je Pinguin. Der Knopf mit dem Auge stellt einen 4 m voraus; er sieht 11 m
  weit, bis der Gegner ihn kaputt schlägt (160 Leben, 30 Münzen Lohn).
- **Der Pinguin ist der Skin aus der Lobby**, ohne Ritterrüstung darüber
  (Tom, 08.12.2026). Ein 3D-Modell gibt es für die sechs Fahrer des
  Kartrennens; jeder andere Skin zeigt den Start-Pinguin.
- **Felsen, Büsche und Gebirge** kommen aus dem Fels-Bausatz des
  Kartrennens (`/kart/berg/modelle/`, die `_fern`-Fassungen).
- **Zustände** stehen als Wort über Pinguin und Monster, solange sie wirken
  (`ZUSTAENDE` in `kern/faehigkeiten.ts`, `buehne/Zustandsschilder.tsx`):
  Betäubt · Stumm · Festgehalten · Langsam · Schwach (−30 % Schaden) ·
  Verwundbar (+25 % Schaden) · Brennt · Geladen · Gefroren · Zauberschild.
  (Bis 12.12. „Festgefroren“ und „Spiegeleis“ — seit die Krabbe mit der
  Zange festhält und sich in den Panzer zurückzieht, passen die Eiswörter
  nicht mehr für alle.)
  Der Zap betäubt eine halbe Sekunde. Deutsch, weil im Spiel alles Deutsch
  ist — Tom hatte „stunned“ und „weak“ als Beispiele genannt.
- **Laden** (`kern/laden.ts`): Münzen gibt es von selbst (1 je s), für
  Vasallen, Monster, Türme und Kills. Am eigenen Stützpunkt (goldene
  Punktlinie, 20 m um den Brunnen) und solange man liegt, kauft und baut
  man Gegenstände — siehe „Laden: Gegenstände bauen“ unten.
- **Gegnerleiste:** Unter der Kopfzeile steht immer, was der Gegner hat —
  Elemente, Leben, Fähigkeiten mit Rang, Tascheninhalt, Zustände. Antippen
  öffnet die Übersicht.
- **Angriffsknopf:** Wer stehen bleibt, greift von selbst an, was in
  Reichweite ist. Den Knopf **halten** heißt nachsetzen: Der Pinguin läuft
  dem nächsten Gegner bis 6 m über seine Reichweite hinaus nach.
- **Kulisse** (`buehne/Kulisse.tsx`, `kern/kartenbild.ts`): gepflasterte
  Lanes, die der S-Kurve folgen, schräge Stege über den Fluss, Laternen
  am Lanerand; Meer mit Schaum, Schollen und Eisbergen, wiegende Tannen
  mit Schnee, pulsierende Kristalle, flackernde Laternen, Schneefall.
  Boden, Fels, Zeichen, Himmel und Licht sind seit dem 18.12.2026 neu:
  siehe „Kartenbild“ weiter unten.
- **Kombos** sind Marken, die eine Fähigkeit setzt und eine andere ausnutzt
  (`KOMBO` in `kern/welt.ts`): Zap lädt auf → Blitz +60 %. Frostschock
  friert ein → Meteor und Lawine +35 %. Glutfeld setzt in Brand →
  Grundangriffe +25 %. Über markierten Vasallen schwebt ein farbiger Kristall.
- **Vasallen** sind kleine Pinguinritter in den Farben des alten Icons, der
  eigene Pinguin ein Champion-Ritter mit Helm, Federbusch und Umhang.
  Seit dem 09.12.2026 (Tom: „richtige Pinguine … richtige Ritter, noch viel
  besser animiert") stehen sie in `buehne/Vasallen.tsx`: Rumpf, Kopf, weißer
  Bauch, Gesicht mit Augen und Schnabel, Flossen und Füße, dazu Helm mit
  Nasenschutz und Helmbusch, Umhang, Schwert und Rundschild (Nahkämpfer),
  Lanze mit Wimpel (Fernkämpfer) oder Kanonenrohr (Belagerer). Sie watscheln
  im Takt der gelaufenen Strecke, holen zum Schlag aus, wachsen aus dem Boden
  und kippen um, wenn sie fallen. Alles Instanznetze, neun Zeichenaufrufe.
- **Runde:** 5–8 Minuten sind das Ziel. Zwei Bots gegeneinander brauchen im
  Mittel rund zehn (gemessen über acht Saaten, 08.12.2026).

## Champions (12. bis 13.12.2026) und alter Laden

Vom 12. bis 13.12.2026 gab es vier Champions (Pinguin, Panda, Giraffe,
Krabbe) mit festen Kits und einen Laden mit acht Grundteilen und elf
Gegenständen aus je zwei Teilen. Beides ist seit dem 14.12.2026 ersetzt:
Draft mit Elementen und der neue Händler, siehe
[BROLEGENDS-ELEMENTE.md](BROLEGENDS-ELEMENTE.md). Kopfnuss und Stampfer
(von der Giraffe) gehören jetzt zum Element Tier; aus Bambussprung,
Zange, Krabbenpanzer und Mahlstrom wurden Flammensprung, Wurzelgriff,
Steinhaut und Treibsand.

- **Plätze und Punkte** bleiben: vier Plätze Q, E, F, R. Neun Stufen
  bringen neun Punkte, jede Fähigkeit hat drei Ränge. Q, E und F gibt es ab
  Stufe 1, die Ult ab 5, ihre Ränge ab 7 und 9 (`rangAb`). Der erste Punkt
  auf einen leeren Platz wählt im Draft.
- **Rechnung:** Rüstung dämpft Grundangriffe, Magieresistenz Fähigkeiten,
  beide über `100 / (100 + Wert)` — 100 Punkte halbieren den Schaden. Der
  Pinguin bringt von beidem 10 mit (`PINGUIN` in `kern/welt.ts`).
  Zauberstärke hebt den Schaden der Fähigkeiten um 1 % je Punkt,
  Fähigkeitstempo kürzt Abklingzeiten auf `100 / (100 + Wert)`.

## Am Rechner: Maus und Tastatur (Tom, 09.12.2026)

Wer eine Maus hat (`(hover: hover) and (pointer: fine)`, `rechner.ts`),
bekommt eine andere Bedienung; am Handy ändert sich nichts.

| Eingabe | Wirkung |
| --- | --- |
| W A S D / Pfeile | laufen — und jeden Mausbefehl abbrechen |
| Rechtsklick auf den Boden | dorthin laufen, mit Wegsuche um Felsen und Türme; gehalten folgt der Pinguin dem Zeiger |
| Rechtsklick auf die Minikarte | dorthin laufen, auch weit außerhalb des Bildes; eine goldene Linie zeigt den Weg (seit 14.12.2026, die Karte steht groß unten rechts) |
| Linksklick auf Vasall, Monster, Gegner, Turm | anvisieren: Er läuft in Reichweite und greift an, bis das Ziel fällt oder außer Sicht ist (Rechtsklick auf einen Gegner tut dasselbe) |
| Q · E · F · R | Fähigkeit bereit machen; die Zielhilfe folgt dem Mauszeiger, Linksklick wirft. Noch einmal dieselbe Taste wirft sofort |
| 1 · 2 · 3 · 4 | Meisterstück auf diesem Platz auslösen, auch den Engel im Fenster nach dem tödlichen Treffer (seit 14.12.2026; vorher lagen hier die Fähigkeiten) |
| Shift + Q/E/F/R | einen Punkt auf diesen Platz setzen (ist der Platz leer, öffnet der Draft) |
| 5 | Wachposten bereit machen, Linksklick stellt ihn |
| Tab (halten) | Übersicht: beide Seiten, Vergleich, Draft unten; 1 · 2 · 3 wählen darin |
| B | Händler |
| Esc / Rechtsklick beim Zielen | abbrechen |
| Leertaste (halten) | dem nächsten Gegner nachsetzen, wie der rote Knopf am Handy |
| Mausrad | Kamera näher oder weiter |

- Der Kern kennt weiterhin nur `eingabe` (Laufrichtung, Ziel). Den
  Mausbefehl setzt `folgeMaus` in `Spielbild.tsx` in Laufrichtung um — so
  geht dasselbe allein, als Gastgeber und als Gast, ohne neuen Funk.
- Die Wegsuche für den Klick ist die des Bots (`kern/pfad.ts`), mit
  `mitBauten`: Für die Maus versperren auch Türme und Nexus die gerade Bahn.
  `freierPunkt` legt einen Klick in einen Felsen auf die nächste freie Stelle.
- Stick und Angriffsknopf fallen weg; die Fähigkeiten stehen als Leiste unten
  in der Mitte, mit ihren Tasten. Das Inventar steht unten links mit allen
  sechs Fächern, die Meisterstücke mit 1 bis 4 (Tom, 14.12.2026). Händler
  und Übersicht sind Tafeln in der Mitte, die alles auf einmal zeigen, mit
  ausführlichem Text (`breit` in `Magie.tsx`, `wozu` in `kern/laden.ts`).

## Kartenbild: Boden, Fels, Zeichen, Himmel (Tom, 18.12.2026)

Tom: „Dafür muss die Map auch noch viel besser werden“ und „nutz
higgsfield jetzt für die map“. Geändert ist nur das Aussehen: Aufbau der
Karte, Regeln und Protokoll sind dieselben.

**Die acht Bilder** sind am 18.12.2026 mit Higgsfield erzeugt. Die
Originale (PNG, 2048 × 2048, das Panorama 3120 × 1328) liegen in
`~/Desktop/brolegends-bilder/karte-higgsfield/`. Ins Spiel bringt sie
`python3 werkzeug/brolegends-kartenbilder.py ~/Desktop/brolegends-bilder/karte-higgsfield`
(braucht Pillow, numpy, scipy): Es macht die Kacheln nahtlos, schneidet bei
den Zeichen das Schwarz weg, blendet das Panorama oben und unten aus und
legt alles als WebP nach `…/brolegends/bilder/karte/`. Zusammen 1,17 MB:

| Bild | Größe | Gewicht | wofür |
| --- | --- | --- | --- |
| `schnee` | 1024 × 1024 | 38 kB | Boden: Grundfläche |
| `pflaster` | 1024 × 1024 | 215 kB | Boden: Lanes |
| `eis` | 1024 × 1024 | 114 kB | Boden: Fluss, Brunnen, Drachengrube |
| `waldboden` | 1024 × 1024 | 210 kB | Boden: Dschungel |
| `eisfels` | 768 × 768 | 97 kB | Felsen und Gebirge |
| `drachensiegel` | 1024 × 1024, mit Durchsicht | 230 kB | Zeichen in der Drachengrube |
| `basisplatte` | 1024 × 1024, mit Durchsicht | 183 kB | Platte unter jedem Nexus |
| `panorama` | 2048 × 872 | 78 kB | Himmel, Spiegelbild im Meer |

- **Boden** (`buehne/Grund.tsx`): Früher lag das gemalte Kartenbild als
  eine Textur auf der Fläche, aus der Nähe weich. Jetzt mischt ein Shader
  die vier Kacheln nach einer Maske. Die Maske (`maleMaske` in
  `kern/kartenbild.ts`, 512 × 1024: Rot die Lanes, Grün das Eis, Blau der
  Dschungel) entsteht aus denselben Formen wie die Karte, der Aufbau bleibt
  also genau der alte. Die Kacheln wiederholen sich alle 12 bis 19 m und
  sind aus jeder Nähe scharf. An den Übergängen verschiebt die Helligkeit
  der Kachel die Kante: Am Lanerand stehen einzelne Steine aus dem Schnee,
  der Waldboden franst aus. Was auf dem Boden liegt (Schlagschatten, Stege,
  Turmsockel und Reichweiten, Teamfarben, Ladenlinie, Buschflecken,
  Lagerkreise, Schneekanten an Lane und Fluss), malt `maleAuflage` auf eine
  durchsichtige Leinwand darüber: 1024 × 2048, mit Maus und großer
  Grafikkarte 2048 × 4096. Gemaltes Pflaster, Risse und Parkett gibt es dort
  nicht mehr, das übernehmen die Kacheln.
- **`maleKarte` bleibt** das ganze, deckende Bild: für die Minikarte, für
  die Tests (läuft ohne Browser) und als einfacher Boden.
- **Einfacher Boden:** Wer weniger als acht Textureinheiten hat, wem eine
  Kachel fehlt oder wer die Bühne nicht flüssig schafft, bekommt den alten,
  nur gemalten Boden. Gemessen wird einmal, 4 bis 10 Sekunden nach dem
  ersten Bild; unter 25 Bildern je Sekunde schaltet `Grund` zurück und
  bleibt dabei. Im Schaukasten erzwingt `einfach=1` diesen Boden.
- **Scholle:** Die Bodenfläche hat die Form der Scholle und endet an ihrer
  Kante, das bewegte Meer reicht bis ans Eis. Tipps nimmt weiter das ganze
  Rechteck entgegen (eine unsichtbare Fläche).
- **Fels** (`Felsen` in `buehne/Kulisse.tsx`): Felsen und Gebirge tragen
  `eisfels` statt der sandfarbenen Textur aus dem Kartrennen, im Weltraster
  von drei Seiten aufgelegt (nichts verzerrt, egal wie ein Brocken gedreht
  und gestreckt ist), und Schnee auf allem, was nach oben zeigt. Weiter
  fünf Instanznetze, fünf Zeichenaufrufe.
- **Zeichen:** das Runensiegel (15 m) in der Drachengrube, seine Runen
  pulsieren leise; die gemeißelte Platte (18,6 m) unter jedem Nexus, blau
  oder rot getönt.
- **Himmel und Dunst** (`buehne/Himmel.tsx`): Das Panorama liegt auf einer
  Kugel um die Kamera, gespiegelt wiederholt, damit es rundum ohne Naht
  anschließt. **Die Spielkamera sieht es nie:** Sie schaut so steil nach
  unten, dass ihr oberer Bildrand rund 26° unter dem Horizont liegt, im
  Hochformat wie im Querformat und am Rechner. Zu sehen ist der Himmel nur
  aus flachen Kameras (`fall=turm` im Schaukasten). Im Spiel kommen seine
  Farben an: Hintergrund und Nebel haben die Farbe seines Dunstbands
  (`#13274a`, ab 62 m), das Meer ist nachtblau (`#1a4478`) und spiegelt
  das Polarlicht (ein Texturzugriff je Bildpunkt Wasser).
- **Winterwelt:** Die Tannen tragen Schnee (Shader auf dem alten Modell),
  das Gras in den Büschen ist frostig mit hellen Spitzen. Fässer und Kisten
  aus dem Kartrennen sind weg, an den Türmen stehen kleine Kristalle; statt
  der Dorfbanner hängen an den Stützpunkten gezeichnete Wimpel in
  Teamfarbe (drei Zeichenaufrufe).
- **Licht:** kühles Himmelslicht (`#dce9ff` von oben, `#6c8ec4` von unten:
  blaue Schatten) und ein warmes Hauptlicht von der Seite (`#ffe9c9`). Von
  der Seite, damit beide Teams dieselbe Zeichnung sehen; die gemalten
  Schlagschatten fallen passend dazu.
- **Kosten:** kein Nachbearbeiten des Bildes, keine Vollbild-Effekte. Der
  Boden ist ein Zeichenaufruf mit sieben Texturzugriffen je Bildpunkt,
  dazu Siegel, zwei Platten und der Himmel (je einer). Im Rechner-Browser
  rund 70 Zeichenaufrufe je Bild am äußeren Turm, 60 Bilder je Sekunde.

## Wo was liegt

| Teil | Ort |
| --- | --- |
| Modul (Start, Ausgang) | `packages/game-brolegends/` |
| Spielkern (Welt, Schritt, Fähigkeiten, Bot) | `packages/client/src/minispiele/brolegends/kern/` |
| Funk Gastgeber ↔ Gast | `packages/client/src/minispiele/brolegends/funk.ts` |
| 3D-Bühne | `…/brolegends/Buehne.tsx`, `…/brolegends/buehne/` |
| Steuerung und Anzeigen | `…/brolegends/Spielbild.tsx` |
| Allein gegen den Bot | `…/brolegends/Allein.tsx`, auch `/probe/brolegends` |
| Menü und Online-Duell | `packages/client/src/screens/BroLegends.tsx` |
| Elemente, Vorrat, Angebot, Boni | `…/brolegends/kern/elemente.ts` |
| Draft, Händler, Siegel | `…/brolegends/Auswahl.tsx`, `…/brolegends/Magie.tsx`, `…/brolegends/Siegel.tsx` |
| Gemalte Bilder | `…/brolegends/bilder/` (alle 58 der ersten Bestellung da, 14.12.2026), Bestellung in `docs/brolegends-bildbestellung.md`, einbauen mit `werkzeug/brolegends-bilder.sh` |
| Kartenbilder (Boden, Fels, Zeichen, Panorama; Higgsfield, 18.12.2026) | `…/brolegends/bilder/karte/`, Originale in `~/Desktop/brolegends-bilder/karte-higgsfield/`, einbauen mit `werkzeug/brolegends-kartenbilder.py` |
| Boden, Himmel und Licht der Bühne | `…/brolegends/buehne/Grund.tsx`, `…/brolegends/buehne/Himmel.tsx`, `…/brolegends/buehne/kartenbilder.ts`; Karte, Auflage und Maske malt `…/brolegends/kern/kartenbild.ts` |
| Schaukasten (Draft, Händler, Magie ohne Spiel; `fall=spiel` zeigt das angehaltene Spielbild mit Leiste und Engel-Fenster, `fall=karte` die ganze Karte von oben, `fall=turm` einen Eisturm aus der Nähe, mit `kaputt=1` gefallen; `einfach=1` zeigt beide mit dem nur gemalten Boden) | `packages/client/brolegends-schaukasten.html`, `src/proben/brolegends/Schaukasten.tsx` |
| Balance messen | `werkzeug/brolegends-balance.ts` |

## Wer rechnet

Wie Kartrennen und Golf eine Echtzeitgattung: `currentActor` ist immer null,
`legalActions` leer. Das Modul verwahrt nur Saat, Sitze, Startfreigabe und
den Ausgang.

**Allein** rechnet das eigene Gerät alles, ohne Server.

**Online** rechnet der **Gastgeber** — der kleinste menschliche Sitz — die
ganze Welt und funkt sie fünfzehnmal je Sekunde über das Gateway (`kartfunk`,
derselbe Kanal wie beim Kartrennen, mit eigener Obergrenze von 640 Zahlen).
Der **Gast** bewegt nur seinen eigenen Pinguin (sonst hinge der Stick eine
Funkrunde nach) und schickt Würfe und Pfad-Punkte als Befehl. Leben, Schaden,
Abklingzeiten und Stufen entscheidet der Gastgeber.

Das Ende meldet jedes Gerät, das es sieht; der Server nimmt die erste
Meldung und prüft nur die Form. **Das ist Vertrauen, kein Schutz** — für
Trophäen in der Produktion reicht es nicht.

## Balance, gemessen

Die aktuelle Messung (Elemente, Draft, neuer Laden, 14.12.2026) steht in
[BROLEGENDS-ELEMENTE.md](BROLEGENDS-ELEMENTE.md), Abschnitt „Balance“, und
lässt sich mit `npx tsx werkzeug/brolegends-balance.ts` wiederholen. Die
Tabellen hier sind ältere Fassungen.

Zwei Bots gegeneinander, je Runde zufällige Fähigkeiten (08.12.2026). Die
Zahl ist die Siegquote des Bots, der die Fähigkeit hatte — 50 % wäre
ausgeglichen. Sie misst auch, wie gut der **Bot** eine Fähigkeit einsetzt:
Das Eisloch nutzt er schlecht.

| Fähigkeit | erste Messung (2600 Runden) | nach Korrektur (2000 Runden) |
| --- | --- | --- |
| Glutfeld | 73,8 % | 66,0 % |
| Zap | 52,7 % | 57,2 % |
| Brocken | 53,2 % | 56,1 % |
| Blitz | 53,8 % | 55,5 % |
| Frostschock | 54,1 % | 53,0 % |
| Kaiserpinguin | 48,6 % | 47,1 % |
| Lawine | 48,3 % | 46,8 % |
| Eiswand | 41,6 % | 40,9 % |
| Eisloch | 24,3 % | 27,2 % |

Korrektur: Glutfeld mit weniger Schaden (30/42/54 je s) und Heilung
(12/17/22 je s), eine Sekunde mehr Abklingzeit; Eisloch klingt schneller ab
(12/10,5/9 s), und der Rücksprung heilt (70/105/140). Das Glutfeld ist damit
immer noch die stärkste normale Fähigkeit, das Eisloch die schwächste.

Rundenlänge Bot gegen Bot: Median 10,9 Minuten (80 % zwischen 8,0 und 14,6).

### Dritte Fassung (15 Fähigkeiten, Laden)

Gemessen am 08.12.2026 über 300 Runden, je Fähigkeit rund 120 Runden — die
Zahlen schwanken also um etwa ±9 Punkte.

| Fähigkeit | erste Messung | nach zwei Korrekturen |
| --- | --- | --- |
| Glutfeld | 73 % | 63 % |
| Blitz | 60 % | 59 % |
| Kaiserpinguin | 61 % | 59 % |
| Zap | 67 % | 57 % |
| Riesenbrocken | 61 % | 56 % |
| Schneeball | 50 % | 53 % |
| Maulsperre | 46 % | 53 % |
| Lawine | 49 % | 52 % |
| Frostschock | 48 % | 50 % |
| Spiegeleis | 57 % | 48 % |
| Flossenhieb | 31 % | 47 % |
| Eisharpune | 46 % | 45 % |
| Eiswand | 40 % | 41 % |
| Eiswirbel | 35 % | 39 % |
| Eisloch | 26 % | 29 % |

Korrekturen: Zap und Glutfeld schwächer und mit längerer Abklingzeit;
Flossenhieb, Eiswirbel, Schneeball und Eisloch stärker; der Bot geht für
Flossenhieb und Eiswirbel nah heran. Das Eisloch bleibt hinten — der Bot
nutzt es als Fluchtweg schlecht, die Zahl sagt wenig über Menschen.

Laden: Die Bots kaufen im Mittel 13,6 der 24 Stufen je Runde (erste Preise:
18,5 — zu viel; danach Preise rauf, Lohn runter).

Rundenlänge Bot gegen Bot: Median 11,6 Minuten (80 % zwischen 8,8 und
15,4) — über Toms Ziel von 5–8 Minuten.

## Zauberbilder (Tom, 08.12.2026: „eigene Effekte, nicht alles gleich“)

Jede Fähigkeit hat ihre Farbe und ihre Form. Drei Dateien in
`packages/client/src/minispiele/brolegends/buehne/`:

- `zauberbilder.ts` malt die Bilder beim ersten Gebrauch auf eine Leinwand
  (Flocke, Splitter, Flamme, Eisring mit Schneeflocken, Zauberkreis,
  Blitzspuren, Risse …). Keine Dateien, keine Emojis.
- `vorrat.ts` hält Teilchen, Bodenzeichen und Blitze — nur Zahlen.
  `Funken.tsx` zeichnet sie: je Teilchenart ein Zeichenaufruf.
- `Zauber.tsx` ist die Regie: Sie liest Ereignisse, Geschosse, Felder,
  Mauern und Zustände und setzt die Bilder dazu. Sie rechnet nichts am
  Spiel und braucht keinen eigenen Funk.

Wer eine Fähigkeit ergänzt, gibt ihr dort ein eigenes Bild. Der Boden ist
hell: Helle Zeichen brauchen einen dunkleren Rand, additives Mischen sieht
man auf Eis nicht.

In der Entwicklung lässt sich jeder Zauber von Hand auslösen:
`broLegendsWirke(sitz, platz, x, z, id)` in der Browser-Konsole
(`/probe/brolegends`).

## Offen

- **Draft und Elemente** (14.12.2026): Online ist die Wahl per Test
  geprüft (Befehl `waehle` vom Gast an den Gastgeber), nicht mit zwei
  echten Geräten. Die gemalten Bilder (58 Stück) sind bestellt, bis dahin
  stehen die Zeichnungen aus `Zeichen.tsx`.
- **Beim Gast** fehlt die Kette des Scherenhakens, wenn die Welt den Werfer
  nicht kennt — die Schere fliegt dann frei.
- **Zauberbilder nicht am Handy gemessen**: im Rechner-Browser 60 Bilder mit
  Glutfeld, Eiswand und Eiswirbel zugleich; am echten Handy offen.
- **Beim Gast** fehlen das Seil der Harpune und Zustandsbilder an Vasallen
  (die Welt kennt dort Werfer und Zustände nicht).
- **Nicht am Handy gemessen.** Die Bühne lief im Rechner-Browser; ob sie am
  echten iPhone 60 Bilder hält, ist offen (deshalb „Bald“ in der App).
- **Geht der Gastgeber, ist das Duell aus** (das andere Team gewinnt durch
  Aufgabe). Eine Übernahme wie beim Kartrennen gibt es nicht.
- **2 gegen 2 ist online nicht mit echten Geräten gespielt**, nur per Test
  (Funk mit vier Pinguinen, mehrere Gäste) und solo mit drei Bots. „Gegner
  suchen“ bleibt 1 gegen 1; 2 gegen 2 geht über einen Tisch mit Code.
- **Bilder je Sekunde mit der neuen Kulisse sind nicht gemessen** — Felsen,
  Büsche und Gebirge bringen rund 250 000 Dreiecke dazu.
- **Der neue Boden ist nicht am Handy gemessen** (18.12.2026). Er kostet
  sieben Texturzugriffe je Bildpunkt statt einem; im Rechner-Browser hält
  die Bühne 60 Bilder. Ob ein älteres Handy das schafft, ist offen — für
  den Fall schaltet `Grund` auf den gemalten Boden zurück (siehe
  „Kartenbild“). Die Schwelle (25 Bilder je Sekunde) ist geschätzt, nicht
  an Geräten erprobt.
- **Schneewehen und Laternen** sind noch die alten Körper: Die Wehen sind
  glatte weiße Flächen neben dem nun gezeichneten Schnee, die Laternen
  stammen aus dem Kartrennen. Eigene Modelle: bestellen.
- Mit Dschungel, Sicht und Wachposten (08.12.2026): 100 Duelle Bot gegen
  Bot im Median 9,5 Minuten, 50 zu 50; 40 Runden 2 gegen 2 im Median 7,9.
- **Der Rutscher ist nicht in der Balance-Messung** oben. 2 gegen 2 mit
  vier Bots, 60 Runden (08.12.2026): Median 7,9 Minuten (80 % zwischen 6,2
  und 11,1), 30 zu 30 Siege, 14 davon über den Nexus.
- **Balance** ist ein erster Stand: Zahlen in `kern/welt.ts` (Kopf) und
  `kern/faehigkeiten.ts`.
- **Töne** kommen aus dem Oszillator (`klang.ts`), Monster und Vasallen sind
  aus Grundkörpern gebaut. Eigene Modelle und Klänge: bestellen
  (CLAUDE.md, Regeln 4 und 5).
- **Vertragstest** (`src/vertrag/`) fehlt, wie bei Kegeln und Kartrennen.
- Nur **ein Bot-Niveau**.
- **Zustände der Vasallen und Monster** gehen nicht durch den Funk: Der Gast
  sieht die Wörter nur über den Pinguinen (und „Betäubt“ über Monstern).
