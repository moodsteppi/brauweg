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

- **Händler** (`Magie.tsx`): ein Regal mit acht Grundteilen und elf
  fertigen Gegenständen, daneben die Tasche mit sechs Plätzen und der Summe
  ihrer Werte. Antippen zeigt Werte, Bauteile („Gebaut aus“), was daraus
  wird, den Restpreis und den Kaufknopf; ein Platz der Tasche zeigt den
  Verkaufsknopf. Eine Ecke markiert die Tipps für den eigenen Champion.
- **Fähigkeitenkarte** (`Magierkarte` in `Magie.tsx`): die vier Fähigkeiten
  des Champions untereinander, jede mit Siegel, Taste, Text, Werten und
  einer Fahne für den Rang in römischen Ziffern. Der Knopf daneben sagt,
  was geht: „Lernen“, „Rang II“, „Ab Stufe 5“, „Kein Punkt“, „Ausgebaut“.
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
- **Karte:** zwei Lanes links und rechts, dazwischen der Dschungel. Je Lane
  und Team zwei Türme hintereinander; der innere fällt erst nach dem
  äußeren, der Nexus erst nach einem inneren. In beiden Achsen spiegelgleich.
- **Vasallen** kommen alle 25 s je Lane: drei Nahkämpfer, ein Fernkämpfer,
  mit der Zeit Belagerer. Sie werden zäher, Türme nicht — jede Runde kippt.
- **Dschungel:** je Seite Robbe (heilt) und Yeti (45 s mehr Schaden), in der
  Mitte ab 1:30 der Eisdrache (bleibendes Drachenfeuer, bis drei Stapel).
- **Champions** (Tom, 12.12.2026: „dass man nicht mehr so frei wählen
  kann“): Jeder spielt einen von vier Champions mit vier festen
  Fähigkeiten — siehe den Abschnitt „Champions“ unten. Die freie Wahl aus
  fünf Fähigkeiten je Platz (bis 11.12.) gibt es nicht mehr.
- **Katalog** (`kern/faehigkeiten.ts`): Die folgenden Fähigkeiten der
  früheren Fassungen stehen weiter im Kern und in den Tests, liegen aber
  nur noch zum Teil in einem Kit (Schneeball, Bauchrutscher, Eisloch und
  Lawine beim Pinguin). Der Rest wartet auf weitere Champions.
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
- **Infokarte:** Unter der Kopfzeile steht immer, was der Gegner hat —
  Champion, Leben, Fähigkeiten mit Rang, Tascheninhalt, Zustände. Antippen
  zeigt beide Seiten im Ganzen, mit allen Werten.
- **Angriffsknopf:** Wer stehen bleibt, greift von selbst an, was in
  Reichweite ist. Den Knopf **halten** heißt nachsetzen: Der Pinguin läuft
  dem nächsten Gegner bis 6 m über seine Reichweite hinaus nach.
- **Kulisse** (`buehne/Kulisse.tsx`, `kern/kartenbild.ts`): gepflasterte
  Lanes, Stege über den Fluss, Turmsockel, Eisparkett an den Stützpunkten;
  Meer mit Schaum, Schollen und Eisbergen, wiegende Tannen, pulsierende
  Kristalle, flackernde Laternen, Schneefall.
- **Kombos** sind Marken, die eine Fähigkeit setzt und eine andere ausnutzt
  (`KOMBO` in `kern/welt.ts`): Zap lädt auf → Blitz +60 %. Frostschock
  friert ein → Riesenbrocken und Lawine +35 %. Glutfeld setzt in Brand →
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

## Champions (Tom, 12.12.2026)

„Es gibt jetzt Champions, dass man nicht mehr so frei wählen kann … vier
Fähigkeiten pro Champion … Pinguin, Panda, Giraffe und noch Krabbe.“ Tom hat
vom Pinguin alle vier Fähigkeiten genannt, von der Giraffe Kopfnuss und
Stampfer, von der Krabbe den Haken; der Rest ist dazuerfunden und darf sich
ändern.

| Champion | Rolle | Q | E | F | R (Ult) |
| --- | --- | --- | --- | --- | --- |
| Pinguin | Fernkampf, Zauberer | Schneeball | Bauchrutscher | Eisloch | Lawine |
| Panda | Nahkampf, zäh | Bambushieb | Bambussprung | Bambussnack | Riesenpanda |
| Giraffe | mittlere Reichweite, Kontrolle | Kopfnuss | Halsschwung | Galopp | Stampfer |
| Krabbe | Nahkampf, Fänger | Scherenhaken | Zange | Krabbenpanzer | Mahlstrom |

- **Wo es steht:** `kern/champions.ts` (Kit, Grundwerte, Kaufreihenfolge des
  Bots), `kern/faehigkeiten.ts` (Zahlen und Texte), `kern/welt.ts`
  (`wirke`, je Fähigkeit ein Zweig).
- **Plätze und Punkte:** vier Plätze Q, E, F, R. Neun Stufen bringen neun
  Punkte, jede Fähigkeit hat drei Ränge — es reicht also nicht für alles.
  Q, E und F gibt es ab Stufe 1, die Ult ab 5, ihre Ränge ab 7 und 9
  (`rangAb`).
- **Wahl:** auf dem Startblatt (`Championwahl.tsx`), die letzte Wahl merkt
  sich das Gerät. Online geht sie mit „bereit“ an den Server
  (`{ art: 'bereit', champion }`, Protokoll 3) und steht in der Sicht
  (`champions`, −1 = noch offen). Schon vorher meldet das Gerät die
  Vorauswahl (`{ art: 'wahl', champion }`): Läuft die Startfrist von 25 s
  ab, bevor jemand „Bereit!“ drückt, spielt er den Champion, der auf seinem
  Schirm markiert war. Bots würfeln ihren Champion aus der Saat
  (`botChampion`). Zum Ausprobieren: `/probe/brolegends?champion=krabbe`
  und in der Konsole `broLegendsChampion(sitz, nr)`.
- **Grundwerte** unterscheiden sich: Leben, Angriff, Takt, Reichweite,
  Tempo, Rüstung und Magieresistenz. Der Pinguin wirft von weit und hält
  wenig aus; Panda und Krabbe müssen hinein und bringen dafür Abwehr mit.
- **Figuren:** Der Pinguin trägt weiter den Skin aus der Lobby. Panda,
  Giraffe und Krabbe sind aus Grundkörpern gebaut (`buehne/Figuren.tsx`) —
  richtige Modelle müssten bestellt werden. Der Stampfer wirft Getroffene
  im Bild hoch (`buehne/huepfer.ts`), der Kern betäubt sie nur.
- **Gemessen** (12.12.2026, Bot gegen Bot, jede Paarung auf beiden Seiten,
  120 Runden): Pinguin 43 %, Panda 50 %, Giraffe 53 %, Krabbe 53 % Siege,
  im Schnitt 11,2 Minuten. Vor dem Angleichen lagen Panda und Krabbe bei
  73 und 80 %, der Pinguin bei 13 %. Die Zahl misst auch, wie gut der Bot
  einen Champion spielt — gegen Menschen ist nichts gemessen.

## Laden: Gegenstände bauen (Tom, 12.12.2026)

„Im Shop machen wir jetzt auch wie bei League of Legends Items, die man
bauen kann … Buch für Zauberstärke, Magieresistenz und so.“

- **Acht Grundteile** (220–250 Münzen), jedes für einen Wert: Fischherz
  (Leben), Eisdolch (Angriff), Lederwams (Rüstung), Wollumhang
  (Magieresistenz), Zauberbuch (Zauberstärke), Flitzeschuhe (Tempo),
  Sanduhr (Fähigkeitstempo), Federhandschuh (Angriffstempo).
- **Elf fertige Gegenstände** (750–850 Münzen), jeder aus zwei Grundteilen:
  Walrosspanzer, Geisterschleier, Bollwerk, Eisklinge (mit Lebensraub),
  Sturmfeder, Kriegshammer, Zauberstab, Frostfoliant, Gletscherkrone,
  Sturmstiefel, Eisenstiefel. Teile, die schon in der Tasche liegen, werden
  verbaut und vom Preis abgezogen (`kaufPlan`) — das geht auch mit voller
  Tasche.
- **Tasche:** sechs Plätze. Verkaufen bringt 60 % zurück.
- **Rechnung:** Rüstung dämpft Grundangriffe, Magieresistenz Fähigkeiten,
  beide über `100 / (100 + Wert)` — 100 Punkte halbieren den Schaden.
  Zauberstärke hebt den Schaden der Fähigkeiten um 1 % je Punkt,
  Fähigkeitstempo kürzt Abklingzeiten auf `100 / (100 + Wert)`.
- Katalog und Texte: `kern/laden.ts` (`GEGENSTAENDE`, `WERT_INFO`).

## Am Rechner: Maus und Tastatur (Tom, 09.12.2026)

Wer eine Maus hat (`(hover: hover) and (pointer: fine)`, `rechner.ts`),
bekommt eine andere Bedienung; am Handy ändert sich nichts.

| Eingabe | Wirkung |
| --- | --- |
| W A S D / Pfeile | laufen — und jeden Mausbefehl abbrechen |
| Rechtsklick auf den Boden | dorthin laufen, mit Wegsuche um Felsen und Türme; gehalten folgt der Pinguin dem Zeiger |
| Linksklick auf Vasall, Monster, Gegner, Turm | anvisieren: Er läuft in Reichweite und greift an, bis das Ziel fällt oder außer Sicht ist (Rechtsklick auf einen Gegner tut dasselbe) |
| Q · E · F · R (oder 1 · 2 · 3 · 4) | Fähigkeit bereit machen; die Zielhilfe folgt dem Mauszeiger, Linksklick wirft. Noch einmal dieselbe Taste wirft sofort |
| Shift + Q/E/F/R | einen Punkt auf diesen Platz setzen |
| 5 | Wachposten bereit machen, Linksklick stellt ihn |
| B · P · I | Händler · Fähigkeitenkarte · Infokarte |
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
  in der Mitte, mit ihren Tasten. Händler und Magierkarte sind Tafeln in der
  Mitte, die alles auf einmal zeigen, mit ausführlichem Text (`breit` in
  `Magie.tsx`, `wozu` in `kern/laden.ts`).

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

- **Champions** (12.12.2026): Panda, Giraffe und Krabbe stehen aus
  Grundkörpern da, nicht als Modelle. Online ist die Champion-Wahl lokal
  mit zwei Gästen in zwei Browser-Tabs durchgespielt (Wahl, „Bereit!“,
  Lernen, Kaufen, Startfrist ohne „Bereit!“), nicht mit zwei echten
  Handys. Die vierte Taste ist F —
  Tom hatte Q, E, R genannt und „wir können auch noch vier draus machen“.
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
