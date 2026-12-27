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


## Regelwerk vor dem Spiel (Tom, 19.12.2026)

Tom: „so ein Hilfe-Tab-Regelwerk … alle Fähigkeiten, Elemente, Auto-Attacks, Item-Shops … wo man so eine Übersicht hat, bevor man queued."

- **Wo:** der Knopf „Regelwerk" auf dem Startbild unter den Spielarten, und klein auf dem Blatt vor jedem Spiel — vor dem Online-Duell und vor dem Spiel gegen den Bot, also auch unter `/probe/brolegends` (`RegelwerkKnopf` in `minispiele/brolegends/Regelwerk.tsx`). Er ersetzt das alte Aufklappfeld „Fünf Elemente · so wird gespielt".
- **Was:** eine Seite mit sieben Reitern — So geht's, Elemente (Bonus je Stufe 2 bis 6), Fähigkeiten (je Element und Platz, Rang 1 bis 3 umschaltbar), Auto-Angriffe, Händler (Regeln, Wachposten, Grundteile, Meisterstücke je Element), Karte (Lanes, Dschungel mit Robbe, Yeti, Eisdrache), Wirkungen (alle Marken erklärt).
- **Woher die Zahlen kommen:** alles aus dem Kern (`kern/elemente.ts`, `kern/faehigkeiten.ts`, `kern/autoangriff.ts`, `kern/laden.ts`, `kern/welt.ts`, `kern/wirkarten.ts`). Eine neue Fähigkeit oder ein neues Meisterstück steht von selbst drin. Von Hand geschrieben sind nur die drei Sätze zu den Dschungelmonstern (`MONSTER_TEXT`) und die Sätze zu Lanes und Gras: Wer Robbe (15 % Heilung), Yeti (45 s, 20 %) oder Drachenfeuer (10 % je Drache, höchstens 3) im Kern ändert, ändert sie dort mit.
- **Was fehlt, zu Recht:** Gezeigt wird, was im Draft kommen kann (`VORRAT`), 39 Fähigkeiten. Spiegeleis und Riesenpanda stehen im Kern, liegen aber in keinem Vorrat.
- **Test:** `regelwerk.test.tsx` — jede Fähigkeit aus dem Vorrat steht genau einmal drin, jeder Reiter hat seinen Inhalt, Knopf, Escape und „Schließen" gehen.
- **Schaukasten:** `fall=regelwerk&reiter=<id>&was=<element>`.
- **Nicht geprüft:** echtes Handy; im laufenden Spiel gibt es den Knopf nicht (dort ist die Übersicht auf Tab).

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
  Stufenruf links sagt, dass ein Punkt frei ist (hochkant unter 540 px Höhe
  nur die golden pulsierende „Übersicht“).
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

- **Start auf Stufe 0** (seit dem 19.12.2026): Vor dem Kampf wählt jeder
  einen von sechs Auto-Angriffen, je Element einen, mit eigenen Zahlen und
  eigener Wirkung. Die erste Fähigkeit gibt es auf Stufe 1. Der
  Auto-Angriff zählt für sein Element mit, und ein Element geht jetzt bis 6
  statt bis 4. Alles dazu steht in `docs/BROLEGENDS-ELEMENTE.md`,
  Abschnitt 14.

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
  öffnet die Übersicht. Bei zwei Gegnern hochkant bis 690 px Höhe fehlen die
  Zustände in der Leiste; mit Restzeit stehen sie dann in der Übersicht.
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
- **Wirkzeit** (seit 18.12.2026): Fähigkeiten holen erst aus, sagen sich am
  Boden an und wirken dann. Wer aus der Fläche läuft, wird nicht getroffen;
  Betäubung bricht den Wurf ab. Schilde, Sprünge und Verwandlungen bleiben
  sofort. Alles dazu im Abschnitt „Wirkzeit“ weiter unten.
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

## Außendschungel (Tom, 19.12.2026)

Tom: „Der Dschungel links und rechts der Lanes soll tiefer gehen, die Map
soll größer werden.“ Das Feld ist seitdem **84 m breit statt 50**
(`HALB_X = 42`), die Länge ist geblieben (116 m). Lanes, Türme, Basen und
der innere Dschungel stehen, wo sie standen — neu ist je Seite ein Streifen
von 17 m außerhalb der Lane (`OST_AUSSEN` in `kern/karte.ts`, die andere
Seite ist das Spiegelbild).

- **Aufbau:** Wo die Lane eng am inneren Dschungel läuft, ist der
  Außendschungel tief (bis 26 m): hinter dem alten Vorfeld mit der Bucht
  steht eine Felswand mit einem breiten Eingang und einer engen Gasse,
  dahinter drei Kammern hintereinander (Busch, Yeti, offen zum Fluss) und
  ganz außen ein Schleichweg am Rand. Wo die Lane weit außen läuft, ist er
  schmal: die Kammer der Robbe mit breitem Eingang zwischen den Türmen und
  eine hintere Kammer mit Busch.
- **Lager:** vier neue, je Seite ein Yeti und eine Robbe, zusammen neun
  statt fünf. Jedes Team hat in der eigenen Hälfte außen einen Yeti und
  eine Robbe. Die neuen stehen hinten in `LAGER`, die Kennungen der alten
  (20 bis 24) bleiben. Dazu zehn neue Büsche.
- **Zu den Basen hin ist er zu:** Neben jedem Stützpunkt füllt ein
  Felsmassiv die Ecke der Scholle. Die letzte Öffnung zur Lane liegt vor
  dem inneren Turm. `kern/pfad.test.ts` prüft, dass kein Weg um die Türme
  in eine Basis führt, dass kein Fleck eingeschlossen ist und dass ein
  Klick in ein Massiv auf freiem Boden landet.
- **Bild:** Das Kartenbild ist 102 × 136 m, also 3:4 statt 1:2
  (`BILD_X = HALB_X + 9`). Minikarte (114 und 186 px breit) und die Karte
  der Übersicht haben dieses Verhältnis. Der Fluss läuft durch den
  Außendschungel bis über den Rand der Scholle. Die Kamera folgt dem
  Pinguin seitlich bis 6 m vor den Rand.
- **Ansehen:** `fall=aussen` im Schaukasten zeigt einen Streifen von oben
  (`rand=-1` den anderen), `fall=blick&x=31&z=-22` die Yetikammer von
  innen. Die Felsen sind Modelle und brauchen ein paar Sekunden zum Laden.
- **Protokoll 12:** Die gepackte Welt hat andere Längen.
- **Balance:** 600 Bot-Runden (Saat 7000) auf der breiten Karte: 309 Siege unten,
  289 oben, zwei ohne Sieger, Median 11,7 Minuten (80 % zwischen 8,3 und
  16,9). Die Bots räumen die äußeren Lager ihrer Hälfte mit.
- **Nicht geprüft:** zwei echte Geräte online; ob Menschen die Gassen am
  Handy gut treffen. Am Handy quer liegt die Minikarte weiterhin hinter den
  Fähigkeitsknöpfen (war schon vorher so, jetzt etwas breiter).

## Begleiter (Tom, 19.12.2026)

Tom: „Mach andere Fähigkeiten, verrücktere Sachen. Du könntest zum Beispiel
kleine Minions bauen: ein Erde-Item oder eine Fähigkeit, die Wurzeln
schlägt, und dann kommen kleine Holzkrabben aus dem Boden. Dinge mit
Tieren, dass man Dinge spawnen kann."

Ein Begleiter ist eine echte Einheit. Er steht in derselben Liste wie die
Vasallen der Wellen, hat Leben, lässt sich treffen und erschlagen, zieht
Turmschüsse auf sich wie ein Vasall, gilt für Busch und Nebel und
verschwindet, wenn seine Zeit um ist. Wer ihn erschlägt, bekommt nur wenig
Erfahrung und Münzen; was ein Begleiter erschlägt, zählt für seinen
Pinguin. Krabben und Möwen gehen mit ihrem Pinguin, wenn er stirbt; der
Schneemann bleibt stehen. Bauten greifen Begleiter nicht an. Der Kern liegt
in `kern/begleiter.ts` (Tabelle `BEGLEITER` mit allen Zahlen), gezeichnet
wird in `buehne/Begleiter.tsx`.

| Begleiter | Woher | Leben | Schaden | Takt | Reichweite | Tempo | Zeit | Verhalten |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Holzkrabbe | Wurzelbrut (Erde, E), Krabbennest | 150 | 11 | 0,85 s | 1,5 m | 6,6 | 9 s | Läuft dem Pinguin nach, greift sein Ziel an, sonst den nächsten Gegner; bleibt innerhalb von 10 m |
| Möwe | Möwenschwarm (Tier, E) | 80 | 22 / 31 / 40 | 2,4 s | 6 m um den Pinguin | 11 | 10 s | Kreist um den Pinguin und stürzt sich auf Gegner, die ihm nahe kommen |
| Schneemann | Schneemann (Eis, F) | 300 | 24 / 34 / 44 | 1,2 s | 8 m | steht | 14 s | Turm: wirft Schneebälle, die 1,2 s langsam machen |
| Irrlicht | Irrlichter (Feuer, E) | 60 | 55 / 80 / 105 | einmal | 4,5 m um den Pinguin | 10 | 8 s | Kreist; fliegt auf den ersten nahen Gegner und platzt im Umkreis von 2,2 m, dazu 3 s Nachbrennen (40 % des Treffers) |
| Fledermausschwarm | Fledermausschwarm (Dunkel, Q) | 110 | 70 / 100 / 130 | je Weg einmal | 9 m geradeaus | 13 | bis zur Heimkehr | Fliegt hinaus und zurück, beißt jeden Gegner hin und zurück je einmal und heilt den Pinguin bei der Heimkehr um 50 % des Schadens |

Leben wachsen mit dem Rang der Fähigkeit auf das 1,3- und 1,6-Fache, bei
der Krabbe auch der Schaden. **Wurzelbrut** (Wirkzeit 0,6 s, Kreis von
3 m, 18 / 17 / 16 s): Wurzeln brechen aus dem Boden, 45 / 70 / 95 Schaden
und 1 / 1,2 / 1,4 s festgehalten; dann schlüpfen drei Holzkrabben, die eine
halbe Sekunde brauchen, bis sie aus dem Boden sind. **Möwenschwarm**
(0,3 s, im Lauf, 18 / 17 / 16 s): drei Möwen. **Schneemann** (0,5 s, 6 m
weit setzbar, 20 / 19 / 18 s): einer. **Irrlichter** (0,3 s, im Lauf,
16 / 15 / 14 s): drei, jedes platzt nur einmal. **Fledermausschwarm**
(0,3 s, in eine Richtung, 9 / 8,5 / 8 s): ein Schwarm als eine Einheit —
wer ihn abschießt, nimmt dem Pinguin die Heilung. **Krabbennest** ist ein
Erde-Meisterstück für 1500 Münzen (+250 Leben, +25 Rüstung, +15 Angriff);
ausgelöst ruft es alle 90 s zwei Holzkrabben, so zäh wie auf Rang 3.

Online reisen Begleiter als Vasallen mit eigenem Typ durch den Funk; bei
sehr großen Schlachten gilt für sie dieselbe Obergrenze wie für Vasallen.
Im Schaukasten: `fall=begleiter&was=wurzelbrut`, `moewen`, `schneemann`,
`irrlichter` oder `fledermaeuse`.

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
| Schaukasten (Draft, Händler, Magie ohne Spiel; `fall=spiel` zeigt das angehaltene Spielbild mit Leiste und Engel-Fenster, `fall=karte` die ganze Karte von oben, `fall=turm` einen Eisturm aus der Nähe, mit `kaputt=1` gefallen; `einfach=1` zeigt beide mit dem nur gemalten Boden; `fall=wirkt&was=<Kennung>` zeigt eine Fähigkeit mitten im Ausholen — siehe „Wirkzeit“) | `packages/client/brolegends-schaukasten.html`, `src/proben/brolegends/Schaukasten.tsx` |
| Wirkzeit: Ansagen am Boden, Aufbau am Werfer | `…/brolegends/buehne/Ansagen.tsx`, `…/brolegends/buehne/aufbau.ts` (Regeln: `WIRK` in `kern/welt.ts`) |
| Balance messen | `werkzeug/brolegends-balance.ts` |
| Texte des Kerns je Sprache (Namen und Sätze zu Fähigkeiten, Elementen, Zuständen, Gegenständen) | `packages/client/src/i18n/<sprache>/brolegends-kern.ts`, eingehängt über `…/brolegends/kern/texte.ts`; der deutsche Wortlaut steht fest in `…/brolegends/proben/deutsch.json` |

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
lässt sich mit `npx vite-node werkzeug/brolegends-balance.ts` wiederholen. Die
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

## Wirkzeit: Fähigkeiten holen erst aus (Tom, 18.12.2026)

Tom: „Die Fähigkeiten sind alle instant, das ist das Problem. Die brauchen
unterschiedliche Cooldowns und eine Aktivierung: erst eine Animation, ein
Kreis, der sich bildet, und dann kommt der Schaden.“ Seitdem hat jede
Fähigkeit eine **Wirkzeit** (`wirkzeit` in `kern/faehigkeiten.ts`, Sekunden,
0 = sofort). Das Modell ist das übliche aus Lane-Spielen dieser Gattung:
ausholen, ansagen, wirken. Namen, Figuren und Fähigkeiten sind unsere.

### Ablauf

1. `wirke` (kern/welt.ts) prüft wie bisher (Rang, Abklingzeit, Reichweite,
   stumm, betäubt) und **beginnt** den Wurf: Der Pinguin dreht sich zum
   Ziel, die Abklingzeit läuft los, die Bühne bekommt `E.wirkt`.
2. `wirkSchritt` zählt die Wirkzeit herunter. Der Pinguin **steht** und
   greift nicht an. Nur Flossenhieb und Eiswirbel wirken **im Lauf**
   (`imLauf`) — beide treffen um den Werfer herum, der Kreis wandert mit.
3. Ist die Zeit um, kommt die Wirkung (`loeseAus`, Ereignis `E.wurf`):
   Schaden, Geschoss, Feld — alles wie vorher, nur später.

Fähigkeiten mit Wirkzeit 0 überspringen Schritt 2 und wirken im selben
Augenblick wie früher.

### Regeln

| Frage | Regel |
| --- | --- |
| Was steht fest? | **Ort und Richtung** ab dem Beginn. Wer aus der Fläche oder aus der Bahn läuft, wird nicht getroffen. |
| Ziel auf einen Gegner | Der Wurf **folgt dem Ziel**. Er **verpufft**, wenn das Ziel stirbt, nicht mehr zu sehen ist (Busch, Nebel, unsichtbar) oder weiter weg gerät als Reichweite + Körper + 4 m (`WIRK.leine`). Weglaufen reicht dafür nicht, ein Sprung oder Rutscher schon. |
| Was bricht ab? | **Betäubung** ab 0,2 s, **Stummheit**, **Tod** und die Rettung durch den Engel. Die Entladung des Blitz-Bonus (0,15 s) hält die Wirkzeit nur kurz an. Festhalten, Verlangsamen und Rückstoß brechen nicht ab. |
| Abklingzeit | Beginnt **mit dem Ausholen**, nicht mit der Wirkung. Nach Abbruch oder Verpuffen bleibt höchstens ein **Viertel** der vollen Abklingzeit, mindestens 1,5 s (`WIRK.abbruchAnteil`, `WIRK.abbruchMindestens`). Wer unterbricht, gewinnt also Zeit, aber nicht die ganze Fähigkeit. |
| Zweite Fähigkeit | Während des Ausholens geht keine andere Fähigkeit. **Meisterstücke** lassen sich weiter auslösen (Steinform, Heilung …). |
| Zauberschild | Steinhaut und Spiegeleis sind sofort da und fangen ab, was erst danach wirkt — die Antwort auf eine Ansage. |
| Unsichtbar | Wer ausholt, wird sichtbar (Schattenschritt, Ring der Macht). |
| Zweiter Tipp, Boni | Der zweite Tipp bleibt sofort (Eisloch-Rückweg, Aufstehen aus dem Rutscher). Frosthand und Felshaut zählen ab der Wirkung, nicht ab dem Ausholen. |

### Alle Fähigkeiten

Richtwerte: **sofort** bleibt, was nur den Pinguin selbst betrifft (Schild,
Sprung, Tempo, Verwandlung, zweiter Tipp). **0,2–0,35 s** für Geschosse und
schnelle Stiche — dort warnt schon der Flug. **0,4–0,8 s** für Flächen am
Boden und für Kontrolle, die sicher trifft. **Ults** warnen am längsten;
gezählt wird die Zeit bis zum Schaden: Der Meteor holt 0,5 s aus und fällt
dann 0,9 s, der Wirbelsturm zieht nach 0,8 s noch 1,2 s, Lawine und
Donnerspeer fliegen nach dem Ausholen.

| Element | Taste | Fähigkeit | Wirkzeit | Abklingzeit (Stufe 1/2/3) | Warum |
| --- | --- | --- | --- | --- | --- |
| Eis | Q | Schneeball | 0,25 s | 5,5 / 5 / 4,5 s (vorher 6 / 5,5 / 5) | Stichelwurf: Der Flug ist schon die Warnung, der Ausholer zeigt nur die Richtung. |
| Eis | E | Frostschock | 0,4 s | 12 / 11 / 10 s (vorher 13 / 12 / 11) | Sichere Betäubung auf ein Ziel: braucht ein Fenster für Schild, Sprung oder Unterbrechen. |
| Eis | E | Maulsperre | 0,5 s | 15 / 14 / 13 s | Stumm in der Fläche ohne Flugzeit: Der Kreis muss sich erst füllen. |
| Eis | F | Eisloch | sofort | 10 / 9 / 8 s | Fluchtwerkzeug mit zweitem Tipp, kein Schaden: bleibt sofort. |
| Eis | F | Eiswand | 0,5 s | 18 / 16 / 14 s (vorher 20 / 18 / 16) | Sperrt einen Gang: Wer hinsieht, kommt noch durch. |
| Eis | R (Ult) | Lawine | 0,6 s | 50 / 45 / 40 s | Ult auf breiter Bahn mit Mitreißen: deutliche Ansage, danach rollt sie noch bis zu 0,8 s. |
| Eis | R (Ult) | Eiswirbel | 0,5 s (im Lauf) | 50 / 45 / 40 s (vorher 55 / 50 / 45) | Ult um den Werfer; er läuft dabei weiter (Nahkampf), der Kreis wandert mit. |
| Feuer | Q | Feuerball | 0,25 s | 6 / 5,5 / 5 s | Stichelwurf wie der Schneeball: kurz ausholen, dann fliegt er. |
| Feuer | E | Glutfeld | 0,5 s | 14 / 13 / 12 s | Bodenfläche mit Dauerschaden: eine halbe Sekunde zum Rauslaufen. |
| Feuer | E | Entzünden | 0,25 s | 12 / 11 / 10 s | Schwaches Brandmal ohne Kontrolle: kurz, nur damit man es kommen sieht. |
| Feuer | F | Flammensprung | sofort | 13 / 12 / 11 s | Sprung: Beweglichkeit bleibt sofort, die Flugbahn ist die Ansage. |
| Feuer | R (Ult) | Meteor | 0,5 s | 50 / 45 / 40 s | Ult: kurz ausholen, dann fällt er 0,9 s — zusammen 1,4 s Warnung am Boden. |
| Blitz | Q | Zap | 0,4 s | 9 / 8,5 / 8 s (vorher 8 / 7,5 / 7) | Kleiner Kreis ohne Flugzeit mit Mini-Betäubung: braucht ein kurzes Fenster. |
| Blitz | E | Blitz | 0,4 s | 9 / 8,5 / 8 s | Trifft die ganze Bahn ohne Flug: deshalb länger als ein Geschoss. |
| Blitz | F | Blitzsprung | sofort | 16 / 15 / 14 s (vorher 14 / 13 / 12) | Blink: bleibt sofort, sonst taugt er nicht als Flucht. |
| Blitz | R (Ult) | Donnerspeer | 0,6 s | 50 / 45 / 40 s | Ult-Geschoss über die halbe Karte mit Festhalten: deutliches Ausholen. |
| Blitz | R (Ult) | Wirbelsturm | 0,8 s | 55 / 50 / 45 s | Ult-Fläche mit Sog und Betäubung: die längste Ansage unter den Flächen. |
| Tier | Q | Kopfnuss | 0,3 s | 9 / 8,5 / 8 s | Betäubendes Geschoss: etwas länger als ein Stichelwurf. |
| Tier | Q | Halsschwung | 0,3 s | 10 / 9 / 8 s | Nahkampf-Bogen mit Rückstoß: kurz, sonst trifft er nie. |
| Tier | E | Flossenhieb | 0,25 s (im Lauf) | 7 / 6,5 / 6 s | Rundumschlag aus der Nähe; im Lauf, sonst käme der Nahkämpfer nie heran. |
| Tier | F | Bauchrutscher | sofort | 16 / 15 / 14 s | Fortbewegung mit zweitem Tipp: bleibt sofort. |
| Tier | F | Galopp | sofort | 14 / 13 / 12 s | Tempo-Schub auf sich selbst: bleibt sofort. |
| Tier | R (Ult) | Kaiserpinguin | sofort | 60 / 55 / 50 s (vorher 55 / 50 / 45) | Verwandlung mit Schild auf sich selbst: bleibt sofort. |
| Tier | R (Ult) | Stampfer | 0,9 s | 55 / 50 / 45 s | Ult, riesiger Kreis, alle fliegen hoch: die längste Wirkzeit im Spiel, fast eine Sekunde zum Rauslaufen. |
| Erde | Q | Felsspalt | 0,35 s | 7 / 6,5 / 6 s | Riss ohne Flugzeit auf kurzer Bahn: etwas mehr als ein Geschoss. |
| Erde | Q | Felshaken | 0,35 s | 10 / 9 / 8 s | Greifhaken, der heranzieht: Ausholen, dann fliegt er noch. |
| Erde | E | Wurzelgriff | 0,4 s | 11 / 10 / 9 s | Sicheres Festhalten auf ein Ziel: Fenster wie beim Frostschock. |
| Erde | F | Bambussnack | sofort | 16 / 15 / 14 s | Heilung und Schild auf sich selbst: bleibt sofort. |
| Erde | F | Steinhaut | sofort | 18 / 16 / 14 s | Zauberschild: muss sofort sein, er ist die Antwort auf einen Ausholer. |
| Erde | R (Ult) | Treibsand | 0,7 s | 55 / 50 / 45 s | Ult-Fläche mit Sog: Wer am Rand steht, kommt noch heraus. |
| Dunkel | Q | Seelenstrahl | 0,25 s | 7 / 6,5 / 6 s (vorher 8 / 7,5 / 7) | Saugstrahl als Stichelei: kurz, das Abreißen bei 11 m ist der Konter. |
| Dunkel | E | Fluch | 0,3 s | 11 / 10 / 9 s (vorher 12 / 11 / 10) | Schwächung auf ein Ziel: kurzes Fenster für den Schild. |
| Dunkel | F | Schattenschritt | sofort | 14 / 13 / 12 s (vorher 16 / 15 / 14) | Unsichtbar werden: bleibt sofort. |
| Dunkel | R (Ult) | Seelenernte | 0,5 s | 50 / 45 / 40 s (vorher 55 / 50 / 45) | Ult, hält fest und heilt: halbe Sekunde zum Unterbrechen oder Wegspringen. |
| — | — | Spiegeleis | sofort | 18 / 16 / 14 s | Zauberschild (nicht im Draft): sofort, wie die Steinhaut. |
| — | — | Riesenpanda | 0,4 s | 55 / 50 / 45 s | Verwandlung mit Brüllen im Umkreis (nicht im Draft): das Brüllen kündigt sich an. |

### Abklingzeiten nach Rolle

Die Abklingzeiten waren schon gestaffelt; geändert ist nur, was durch die
Wirkzeit schief stand (in der Tabelle mit „vorher“):

| Rolle | Abklingzeit Stufe 1 | Beispiele |
| --- | --- | --- |
| Sticheln (Q, Geschoss oder Riss) | 5,5–7 s | Schneeball, Feuerball, Felsspalt, Seelenstrahl |
| Q mit Kontrolle (Betäubung, Rückstoß, Heranziehen) | 9–10 s | Zap, Kopfnuss, Halsschwung, Felshaken |
| Fläche, Schwächung, harte Kontrolle (E) | 9–15 s | Blitz, Fluch, Wurzelgriff, Frostschock, Glutfeld, Maulsperre (der Flossenhieb als Nahkampf-Rundumschlag: 7 s) |
| Beweglichkeit und Schutz (F), alle sofort | 10–18 s | Eisloch, Flammensprung, Blitzsprung, Steinhaut |
| Ult | 50–60 s | Lawine, Meteor, Stampfer, Kaiserpinguin |

**Was sich geändert hat und warum** (alles in `kern/faehigkeiten.ts`):

- **Sofort-Knöpfe kosten mehr.** Sprung und Verwandlung sind jetzt die
  einzige Antwort ohne Ausholen, also mehr wert: Blitzsprung 16/15/14 s
  (vorher 14/13/12), Kaiserpinguin 60/55/50 s (vorher 55/50/45). Der Zap
  betäubt und steht deshalb bei den Kontroll-Q: 9/8,5/8 s (vorher 8/7,5/7).
- **Eis und Dunkel bekommen zurück, was die Wirkzeit sie kostet.** Beide
  leben nur von Fähigkeiten und stehen beim Ausholen am längsten; in der
  ersten Messung mit Wirkzeit fiel Eis auf 37 %. Kürzer: Schneeball
  5,5/5/4,5 s, Frostschock 12/11/10 s, Eiswand 18/16/14 s, Eiswirbel
  50/45/40 s, Seelenstrahl 7/6,5/6 s, Fluch 11/10/9 s, Schattenschritt
  14/13/12 s, Seelenernte 50/45/40 s.
- **Dazu etwas mehr Wirkung** (Rang I/II/III): Schneeball 120/165/210
  (vorher 110/155/200), Frostschock 115/160/205 (100/140/180), Eisloch
  heilt 150/210/270 (130/185/240), Eiswirbel 125/175/225 je s
  (110/155/200), Seelenstrahl 155/220/285 (140/200/260), Fluch 105/150/195
  (90/130/170), Seelenernte 320/450/580 (300/420/540). Die Lawine rollt mit
  20 statt 16 m/s, damit sie nach dem Ausholen noch jemanden erreicht.

### Ansagen und Aufbau auf der Bühne

Beide Teams sehen, was kommt — drei Dateien in `…/brolegends/buehne/`:

- `Ansagen.tsx` zeichnet die **Warnung am Boden**: ein Netz mit bis zu 12
  Vierecken und einem Shader, ein Zeichenaufruf. Fünf Formen: Kreis (füllt
  sich von innen), Bahn mit Pfeilspitze (füllt sich vom Werfer weg), Bogen
  (Halsschwung), Marke auf einem anvisierten Gegner (ein Ring zieht sich
  zu) und Balken (Eiswand). **Das eigene Team sieht die Farbe der
  Fähigkeit, der Gegner Rot mit Streifen und Pulsen.** Alle haben einen
  dunklen Saum, weil der Boden hell ist. Der Meteor-Kreis füllt sich über
  Ausholen und Fall zusammen.
- `aufbau.ts` ist der **Aufbau am Werfer**: Funken sammeln sich in der
  Farbe der Fähigkeit an der Flosse, ein Zauberkreis schließt sich über die
  Wirkzeit, zum Schluss ein Blitz. Jede Fähigkeit hat ihr eigenes Rezept
  (Flocken, Glut, Blitzadern, Steinbrocken, Schatten …). Alles aus dem
  Vorrat der Teilchen (`vorrat.ts`), keine neuen Zeichenaufrufe.
- `Einheiten.tsx` zeigt den **Wirkbalken** unter dem Lebensbalken (eigene
  in der Farbe der Fähigkeit, gegnerische orange) und die Pose: Flosse
  hoch, Körper lehnt zurück.

Dazu ein ansteigender Ton (`klang.aufbau`), ein dumpfer beim Abbruch
(`klang.abbruch`), und der Knopf der Fähigkeit leuchtet, solange sie
ausholt.

**Nebel:** Eine Ansage sieht nur, wer den Werfer sieht. Aus dem Busch
gewirkt, kommt sie ohne Warnung — wie der Werfer selbst.

### Online

Der Gastgeber rechnet. Je Pinguin gehen drei Zahlen mehr durch den Funk
(`funk.ts`, 70 statt 67 je Pinguin): Platz und Restzeit des laufenden
Wurfs, dazu das Ziel (Kennung des Gegners oder Ort). Der Gast sagt seinen
eigenen Wurf voraus: Er steht sofort und sieht seine Ansage, auch wenn die
Antwort des Gastgebers erst eine Funkrunde später kommt. Lehnt der
Gastgeber ab, läuft er nach 0,35 s weiter (`EIGENWURF_FRIST`).
**Protokoll 8** an allen vier Stellen (Adapter, `client/src/protocol.ts`,
zwei Tests).

### Der Bot

- Er **hält vor**: Auf Ort und Richtung zielt er dorthin, wo der Gegner
  nach der Wirkzeit steht (80 % von dessen Lauf).
- Er wirft lange Ausholer nicht auf der Flucht und zündet Rundum-Ults erst,
  wenn der Gegner tief genug im Kreis steht.
- Er **weicht aus**: Bei 40 % der gegnerischen Ansagen (`BOT_AUSWEICHEN`),
  nach 0,12–0,24 s Schreck, auf dem kürzesten Weg aus der Fläche — wenn
  der reicht und nicht unter einen Turm führt. Reicht er nicht, zündet er
  Steinhaut oder Spiegeleis.

### Im Schaukasten

`brolegends-schaukasten.html?fall=wirkt&was=<Kennung>` hält eine Fähigkeit
mitten im Ausholen an. `stand=0.6` wählt den Fortschritt (0 bis 1),
`stand=lauf` lässt sie in Schleife laufen, `seite=1` zeigt dieselbe Szene
aus der Sicht des Gegners (rote Ansage), `d=` den Abstand, `sturz=` den
fallenden Meteor.

### Nicht geprüft

- **Bilder je Sekunde am echten Handy** mit Ansagen und Aufbau (im
  Rechner-Browser unauffällig; die Ansagen sind ein Zeichenaufruf, der
  Aufbau nutzt den Teilchen-Vorrat).
- **Online mit zwei echten Geräten.** Der Funk ist per Test geprüft
  (Ansage beim Gast für Ort, Gegner, Richtung und Rundum; Vorhersage und
  Ablehnung), nicht mit echtem Netz und echter Verzögerung.
- **Töne** nur als Code, nicht gehört.
- Gegen Menschen ist nichts gemessen: Die Wirkzeiten sind begründete
  Richtwerte, kein Ergebnis aus Spielrunden.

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

## Effektbilder (Tom, 19.12.2026: „Nutzt die Credits … Effekte oder Minions aufwerten“)

Tom hat die restlichen Higgsfield-Credits freigegeben, um Effekte, Vasallen und die neuen Fähigkeiten aufzuwerten. 3D-Modelle erzeugt Higgsfield im Probeabo nicht, darum sind es Bilder (Seedream 5.5, sieben Bögen von 2048 × 2048, zusammen 10,5 Credits). Die Originale liegen in `~/Desktop/brolegends-bilder/higgsfield-runde13/`, `werkzeug/brolegends-effektbilder.py` baut daraus alles neu.

- **Fähigkeiten:** zwei Bögen mit je neun Bildern im Stil der gemalten Icons (der Stilbogen der alten Icons war die Vorlage). Daraus kommen die sechs Auto-Angriffe (`auto-eis` bis `auto-dunkel`) und die Bilder der neuen Fähigkeiten (`wurzelbrut`, `golem`, `schneemann`, `moewen`, `orca`, `irrlichter`, `vulkan`, `kugelblitz`, `gewitterwolke`, `zwilling`, `fledermaeuse`) nach `bilder/faehigkeiten/`, das `krabbennest` nach `bilder/gegenstaende/`. Ein Bild darf vor seiner Fähigkeit da sein; das Spiel nimmt es, sobald es die Kennung gibt.
- **Effekte** (`bilder/effekte/`, zusammen rund 0,9 MB): vier Bögen, die als Atlas zusammenbleiben, und vier Einzelbilder. `funken` (16 Leuchtteilchen auf Schwarz, additiv), `stuecke` (16 gemalte Brocken, freigestellt), `siegel` (neun Runensiegel auf Schwarz: je Element eins, Beschwörung, Warnring, Stern), `wesen` (Möwen, Fledermäuse, Wolke, Irrlichter, Kugelblitz mit durchsichtigem Grund), dazu `wappen-blau`, `wappen-rot`, `stahl` und `rinde`.
- **Im Code:** `effektUrl(name)` in `bilder.ts` gibt die Adresse, `buehne/effektbilder.ts` sagt, welches Feld eines Bogens was zeigt (`feld('siegel', 'erde')`).

### Wo sie zu sehen sind (seit dem 19.12.2026 vormittags)

- **Runensiegel unter dem Werfer:** Wer eine Fähigkeit wirkt, steht auf dem gemalten Siegel ihres Elements statt auf dem gezeichneten Runenkreis — während der Wirkzeit schließt es sich (`anheben` in `buehne/aufbau.ts`), ohne Wirkzeit stößt es einmal auf (`buehne/Zauber.tsx`). Wurzelbrut legt das Beschwörungssiegel dazu, ein Stufenaufstieg den Stern in Gold. Die Siegel sind Bodenzeichen mit den Namen `siegel-<element>`, `siegel-beschwoerung` und `siegel-stern` (`buehne/zauberbilder.ts`); sie bringen ihre Farbe mit, beim Zeichnen also weiß lassen.
- **Gemalte Funken:** die neue Teilchenart `gemalt` (`buehne/vorrat.ts`) zeichnet Felder des Bogens `funken`, additiv gemischt, in einem Zeichenaufruf. Welches Feld, sagt `feld: funke('flamme')`. Genutzt für den Einschlag der Auto-Angriffe (Froststern und Eissplitter, Flamme und Glut, Blitzring und Blitz, Funkenstern mit Kieseln, Schattenwisch und Seelenkugel), für harte Treffer, gefallene Vasallen (Stern in Teamfarbe), besiegte Monster und den Stufenaufstieg.
- **Vasallen:** das Wappen des Teams auf dem Umhang und auf dem Schild der Nahkämpfer (`wappen-blau`, `wappen-rot`), der Helm aus bereiftem Stahl (`stahl`, im Material aufgehellt, weil das Bild mittelgrau ist). Vier Zeichenaufrufe mehr.
- **Wie die Bilder ins Spiel kommen:** `zauberbild()` holt Bogen oder Feld beim ersten Gebrauch auf eine Leinwand und macht aus Schwarz Durchsicht (Helligkeit wird Deckkraft). Bis das Bild geladen ist, bleibt das Zeichen unsichtbar.
- **Noch nicht genutzt:** der Bogen `stuecke` (Brocken, Rauch, Splitter), `rinde`, und von `funken` die Felder `ring`, `lichtstreif`, `heilung`, `blattwirbel`, `schneeflocke`, `glimmen`. Der Auto-Angriff Tier (Nahkampf, kein Geschoss) hat keinen gemalten Einschlag.
- **Nicht geprüft:** das Wappen vorn auf dem Schild war in keinem Bild von vorn zu sehen (nur gerechnet); echte Geräte; Bildrate am Handy.

## Offen

- **Wirkzeit** (18.12.2026): Bilder je Sekunde am echten Handy, Online mit
  zwei echten Geräten und die neuen Töne sind nicht geprüft (Abschnitt
  „Wirkzeit“, „Nicht geprüft“). Dunkel bleibt in der Bot-Messung das
  schwächste Element (`docs/BROLEGENDS-ELEMENTE.md`, Abschnitt 13).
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
