# BroLegends: Elemente, Fähigkeiten-Draft, neuer Laden

Stand 14.12.2026. Toms Auftrag: Champions raus, stattdessen wählt man jede
Fähigkeit selbst aus drei Angeboten, und gleiche Elemente stapeln sich wie bei
Merge Tactics. Dazu ein großer Laden mit Spezial-Gegenständen und eigene
Bilder für alles. Tom: „Vollende mal meine Gedanken."

**So ist die Datei markiert:**

- **[Tom]** steht vor allem, was Tom vorgegeben hat. Das bleibt fest.
- **[Vorschlag]** steht vor dem, was ich ergänzt oder erfunden habe. Das darf
  Tom ändern.
- Alle **Zahlen** sind ein erster Stand und änderbar. Sie stehen an drei
  Stellen im Code: `kern/elemente.ts` (Elemente und Boni),
  `kern/faehigkeiten.ts` (Fähigkeiten), `kern/laden.ts` (Gegenstände und
  Preise). Pfade ab `packages/client/src/minispiele/brolegends/`.

## Auf einen Blick

1. **Keine Champions mehr.** [Tom] Jeder spielt den Pinguin aus der Lobby,
   alle mit denselben Grundwerten (Abschnitt 5).
2. **Draft:** [Tom] Wer einen leeren Platz (Q, E, F oder R) zum ersten Mal
   lernt, bekommt einen großen Auswahl-Bildschirm mit drei Fähigkeiten. Jede
   zeigt Bild, Element, Wirkung und was sie an Element-Bonus bringt.
3. **Sechs Elemente:** Eis, Feuer, Blitz, Tier [Tom], Erde [Tom nannte
   Erde, die Ausgestaltung ist ein Vorschlag] und seit der neunten Runde
   Dunkel [Tom: „dunkle Magie"]. Je Platz und Element gibt es eine oder zwei
   Fähigkeiten, zusammen 34 (Abschnitte 3 und 12). [Tom, 14.12.2026: „von den
   Fähigkeiten insgesamt gerne noch ein bisschen mehr Abwechslung"]
4. **Synergie:** [Tom] Ein Element allein bringt nichts. Ab 2 gleichen gibt
   es einen kleinen Bonus, die starken Boni kommen bei 3 und 4. Die fünf
   Meisterstücke mit Element zählen wie eine Fähigkeit mit (Abschnitt 6).
5. **Neuer Laden:** [Tom] Links die Grundteile, rechts große
   Spezial-Gegenstände mit eigener Wirkung, darunter **Riesenmorgenstern**
   und **Engel des Lebens**. Seit der neunten Runde trägt man höchstens vier
   davon; sie liegen auf den Tasten 1 bis 4, und die meisten lassen sich
   auslösen (Abschnitt 12).
6. **Eigene Bilder:** [Tom] Jede Fähigkeit, jeder Gegenstand, jedes Element
   und jeder Zustand bekommt ein gemaltes Bild mit leichter Animation. Die
   Bestellung steht in `docs/brolegends-bildbestellung.md`; die ersten 58
   sind seit 14.12.2026 im Spiel. Wo ein Bild fehlt (die zehn
   nachbestellten Fähigkeiten), zeigt das Spiel das SVG-Zeichen aus
   `Zeichen.tsx`.

## 1. Der Draft

- **Wann:** [Tom] sobald man einen Platz freischaltet. Konkret: Der erste
  Punkt auf einen leeren Platz öffnet die Auswahl für diesen Platz. Das geht
  über das Plus am Knopf, über Shift + Q/E/F/R am Rechner oder über die
  Magierkarte. Die Ränge danach laufen wie bisher: 9 Stufen bringen 9 Punkte,
  jede Fähigkeit hat 3 Ränge, die Ult gibt es ab Stufe 5.
- **Zum Start** öffnet sich die Wahl für Q von selbst. [Vorschlag] Man steht
  da noch am Brunnen, und der erste Punkt ist sofort da.
- **Angebote:** [Tom] drei Fähigkeiten aus drei verschiedenen Elementen. Je
  Element kommt eine aus dessen Vorrat für diesen Platz; hat das Element dort
  zwei, wird gelost.
- **Das eigene Element kommt oft, aber nicht immer** [Tom, 14.12.2026: „Nicht
  die Fähigkeit, die man am häufigsten dabei hat, ist immer dabei … ab und zu
  gar nicht die, die man schon hat, dass man was Neues nehmen muss"]. Hat man
  schon Fähigkeiten, gilt bei jeder Wahl eine von drei Arten
  (`MISCHUNG` in `kern/elemente.ts`):
  - **50 %:** Das Element, von dem man am meisten hat, ist sicher dabei, die
    beiden anderen sind zufällig.
  - **25 %:** nur Neues. Kein Element, das man schon hat; hat man schon drei
    oder mehr Elemente, wird mit eigenen aufgefüllt.
  - **25 %:** ganz zufällig, drei aus fünf.

  So liegt das eigene Element in gut 6 von 10 Angeboten. Vier gleiche
  Fähigkeiten gibt es damit seltener; wer auf 4 will, kann mit dem passenden
  Meisterstück auffüllen.
- **Gewählt ist gewählt.** [Vorschlag] Kein Tauschen im Spiel, kein
  Neu-Würfeln. Beides ließe sich später ergänzen (z. B. einmal neu würfeln
  für 100 Münzen).
- **Das Spiel läuft weiter**, solange der Auswahl-Bildschirm offen ist. Wer
  ihn schließt, behält den Punkt und kann später wählen.
- **Gleiche Angebote auf allen Geräten:** Die Angebote rechnen sich aus der
  Saat der Partie, dem Sitz und dem Platz. Online muss dafür nichts gefunkt
  werden; der Gastgeber prüft nur, ob die gewählte Fähigkeit wirklich
  angeboten war.
- **Bots** wählen das Angebot ihres häufigsten Elements, ab und zu bewusst
  ein anderes, damit nicht jeder Bot vier gleiche hat.

## 2. Elemente und Synergien

Gezählt wird, wie viele der vier gewählten Fähigkeiten zu einem Element
gehören (die Ult zählt mit). Es gilt immer nur die höchste erreichte Stufe
eines Elements. Bei 2 + 2 hat man also zwei kleine Boni, bei 3 + 1 einen
starken, bei 4 den stärksten.

| Element | 2 gleiche | 3 gleiche | 4 gleiche |
| --- | --- | --- | --- |
| **Eis** [Tom, Zahlen angehoben, siehe Balance] | Fähigkeitstreffer verlangsamen zusätzlich um 15 % | 30 %. Dazu **Frosthand:** Nach jeder gewirkten Fähigkeit friert die nächste Auto-Attacke das Ziel ein (1,0 s) | 45 %. Einfrieren 1,5 s [Vorschlag] |
| **Feuer** [Tom, Schaden angehoben, siehe Balance] | +15 % Fähigkeitsschaden, +5 Magieresistenz | +25 %, +10 Magieresistenz. Dazu **Nachbrennen:** Jeder Fähigkeitstreffer brennt 5 s nach | +35 %, +15 Magieresistenz |
| **Blitz** [Tom: Tempo, bei 4 zappt jede Auto-Attacke] | +5 % Tempo | +10 % Tempo, +10 % Angriffstempo [Vorschlag] | +15 % Tempo, +10 % Angriffstempo. Dazu **Entladung:** Jede Auto-Attacke zappt: Zusatzschaden und ganz kurz betäubt |
| **Tier** [Vorschlag] | +8 % Leben | +12 % Leben, +10 % Lebensraub | +20 % Leben, +15 % Lebensraub. Dazu **Urinstinkt:** Fällt das Leben unter 35 %, gibt es 4 s einen Schild von 25 % des Lebens (alle 40 s) |
| **Erde** [Vorschlag] | +7 Rüstung, +5 Magieresistenz | +14 Rüstung, +10 Magieresistenz. Dazu **Felshaut:** Jede gewirkte Fähigkeit gibt 3 s einen Schild von 4 % des Lebens | +20 Rüstung, +15 Magieresistenz, Felshaut 7 %. Dazu **Standfest:** Betäubung, Festhalten und Verlangsamung auf dir enden 25 % früher |

Genauer, damit sich nichts falsch liest:

- **Eis, Verlangsamen:** Jeder Treffer einer eigenen Fähigkeit macht das Ziel
  2 s „unterkühlt": 15/30/45 % langsamer. Das kommt zu einer Verlangsamung
  der Fähigkeit selbst dazu. Ein Schneeball (−40 %) mit 3 Eis macht also
  zusammen −58 % (0,6 × 0,7).
- **Eis, Frosthand:** Nach einer gewirkten Fähigkeit wartet 4 s lang ein
  Frostschlag. Die nächste Auto-Attacke friert das Ziel ein: betäubt und
  „gefroren" (Lawine und Meteor treffen Gefrorene um 35 % härter). Der Drache
  schüttelt wie immer die Hälfte ab.
- **Feuer, Magieresistenz:** Tom schrieb „5 % Magieresistenz". Im Spiel ist
  Magieresistenz ein Punktwert wie bei League, deshalb +5/+10/+15 Punkte. Das
  sind rund 5/9/13 % weniger Schaden von Fähigkeiten.
- **Feuer, Nachbrennen:** [Vorschlag für die Zahl] Der Brand macht über 5 s
  zusammen 40 % des Treffers. Ein neuer Brand ersetzt den alten, wenn er
  stärker ist (kein Aufstapeln). Wer brennt, nimmt dazu 25 % mehr von
  Auto-Attacken (die alte Glutfeld-Kombo).
- **Blitz, Entladung:** [Vorschlag für die Zahlen] +15 Schaden + 3 je Stufe
  als Fähigkeitsschaden, 0,15 s betäubt, und das Ziel ist 5 s „geladen"
  (der Blitz trifft Geladene um 60 % härter). Die Betäubung ist bewusst
  winzig: Der Pinguin greift alle 0,7 s an, länger wäre Dauerbetäubung.

## 3. Die Fähigkeiten

Zahlen je Rang I/II/III. Reichweite in Metern. **Neu** heißt: gab es noch
nicht. **Umgebaut** heißt: Mechanik von früher, neues Element, neuer Name.
Welche Fähigkeiten Tom genannt hat, steht dabei.

Seit dem 18.12.2026 hat jede Fähigkeit eine **Wirkzeit** (ausholen, ansagen,
wirken); die Tabelle dazu mit Begründung steht in `docs/BROLEGENDS.md`,
Abschnitt „Wirkzeit“. Die Zahlen hier sind der Stand danach (Abschnitt 13).

| Slot | Element | Name | Ziel | Reichweite | Abklingzeit | Wirkung (Rang I/II/III) | Rolle | Herkunft |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Eis | **Schneeball** | Richtung | 14 | 5,5/5/4,5 | 120/165/210 Schaden am Ersten, 2/2,5/3 s langsam | Schaden, Kontrolle | Pinguin |
| Q | Feuer | **Feuerball** | Richtung | 12 | 6/5,5/5 | 105/150/195 Schaden am Ersten, brennt 3 s | Schaden | neu [Vorschlag] |
| Q | Blitz | **Zap** | Ort, Ø 5,2 | 6,5 | 9/8,5/8 | 40/58/76 im Umkreis, 0,5 s betäubt, 5 s geladen | Kontrolle | [Tom] vorhanden |
| Q | Tier | **Kopfnuss** | Richtung | 11 | 9/8,5/8 | 80/115/150 am Ersten, 0,7/0,9/1,1 s betäubt | Kontrolle, Schaden | [Tom] Giraffe |
| Q | Erde | **Felsspalt** | Richtung | 9 | 7/6,5/6 | 75/110/145 an allen auf der Linie, 1,5/1,75/2 s langsam | Schaden, Kontrolle | umgebaut aus Bambushieb |
| E | Eis | **Frostschock** | Gegner | 7 | 12/11/10 | 115/160/205, 1,0/1,3/1,6 s betäubt, gefroren | Kontrolle | vorhanden |
| E | Feuer | **Glutfeld** | Ort, Ø 6,4 | 7 | 14/13/12 | 4 s Feuer: 20/28/36 je s, du heilst darin 8/12/16 je s | Schaden, Schutz | vorhanden |
| E | Blitz | **Blitz** | Richtung | 13 | 9/8,5/8 | 90/130/170 an allen auf der Linie, Geladene +60 % | Schaden | [Tom] vorhanden |
| E | Tier | **Flossenhieb** | um dich, Ø 9 | – | 7/6,5/6 | 90/130/170 rundum, 3/3,5/4 s schwach | Schaden | Pinguin |
| E | Erde | **Wurzelgriff** | Gegner | 6 | 11/10/9 | 70/105/140, 1,0/1,3/1,6 s festgehalten, 3 s schwach | Kontrolle | umgebaut aus Zange |
| F | Eis | **Eisloch** | Ort | 8 | 10/9/8 | Loch setzen; noch einmal tippen: zurückspringen und 150/210/270 heilen | Mobilität, Schutz | Pinguin |
| F | Feuer | **Flammensprung** | Ort, Ø 6 | 8 | 13/12/11 | Sprung, auch über Felsen. Landung: 70/100/130 im Umkreis, brennt 3 s | Mobilität | umgebaut aus Bambussprung |
| F | Blitz | **Blitzsprung** | Ort, Ø 4,8 | 9,5 | 16/15/14 | Teleport ans Ziel. Ankunft zappt: 50/75/100, 0,25 s betäubt, geladen | Mobilität | [Tom] Idee „Zap mit Teleport" |
| F | Tier | **Bauchrutscher** | Richtung | 10 | 16/15/14 | bis 4 s schlittern, lenkbar. Aufprall 90/130/170, 0,6/0,8/1 s betäubt | Mobilität, Kontrolle | [Tom] Pinguin |
| F | Erde | **Steinhaut** | du selbst | – | 18/16/14 | 3/3,5/4 s: die nächste gegnerische Fähigkeit prallt ab, du heilst 80/120/160 | Schutz | umgebaut aus Krabbenpanzer |
| R | Eis | **Lawine** | Richtung | 16 | 50/45/40 | 300/420/540 an allem auf dem Weg, 4 m mitgerissen. Gefrorene +35 % | Schaden, Kontrolle | [Tom] Pinguin |
| R | Feuer | **Meteor** | Ort, Ø 9 | 12 | 50/45/40 | nach 0,5 s Ausholen und 0,9 s Fall: 300/420/540 im Feld, 0,6 s betäubt, brennt 3 s. Gefrorene +35 % | Schaden, Kontrolle | umgebaut aus Riesenbrocken |
| R | Blitz | **Donnerspeer** | Richtung | 22 | 50/45/40 | trifft den ersten Pinguin oder das erste Monster: 200/280/360, 1,5/1,8/2,1 s festgehalten, 5 s verwundbar | Schaden, Kontrolle | [Tom] „Ult weiterverwenden", umgebaut aus Eisharpune |
| R | Tier | **Stampfer** | um dich, Ø 16 | – | 55/50/45 | 200/280/360 im großen Umkreis, alle fliegen hoch, 1/1,25/1,5 s betäubt | Kontrolle | [Tom] Giraffe |
| R | Erde | **Treibsand** | Ort, Ø 10 | 9 | 55/50/45 | 4 s Sog: 65/95/125 je s, langsam, zur Mitte gezogen | Kontrolle, Schaden | umgebaut aus Mahlstrom |

**Jedes Element hat über die vier Plätze Schaden, Kontrolle und Mobilität
oder Schutz** [Tom]:

| Element | Schaden | Kontrolle | Mobilität / Schutz |
| --- | --- | --- | --- |
| Eis | Schneeball, Lawine | Frostschock, Verlangsamen | Eisloch |
| Feuer | Feuerball, Glutfeld, Meteor | Meteor (betäubt) | Flammensprung, Glutfeld heilt |
| Blitz | Blitz, Donnerspeer | Zap, Donnerspeer | Blitzsprung |
| Tier | Flossenhieb, Kopfnuss | Kopfnuss, Rutscher, Stampfer | Bauchrutscher |
| Erde | Felsspalt, Treibsand | Wurzelgriff, Treibsand | Steinhaut |

**Kombos über Elemente hinweg** (gab es schon, bleiben): Zap und Blitzsprung
laden auf, der Blitz trifft Geladene härter. Frostschock und Frosthand frieren
ein, Lawine und Meteor treffen Gefrorene härter. Was brennt, nimmt mehr von
Auto-Attacken. Eis + Feuer ist damit eine eigene kleine Mischung.

### Seit 14.12.2026: zehn weitere im Angebot

[Tom, 14.12.2026] wollte mehr Abwechslung, „etwas in Richtung Ignite", einen
Haken, mit dem man Gegner zu sich oder sich selbst an Wände zieht, und einen
Strudel, der „alle Sachen zusammenzieht auf einen Fleck, so Tornado-mäßig".
Drei davon sind neu, sieben kommen aus dem alten Vorrat zurück. Sie liegen
neben den 20 oben im selben Platz und Element:

| Slot | Element | Name | Ziel | Reichweite | Abklingzeit | Wirkung (Rang I/II/III) | Herkunft |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Tier | **Halsschwung** | Richtung | 6 | 10/9/8 | Bogen nach vorn: 80/115/150, 3/3,5/4 m zurückgeworfen, 1,5 s langsam | Giraffe, zurück |
| Q | Erde | **Felshaken** | Richtung | 12 | 10/9/8 | Packt den ersten Gegner: 80/115/150, 0,4/0,5/0,6 s betäubt, zu dir gezogen. Schlägt er vorher in Fels oder eine Eiswand ein, zieht er dich hin (Türme nicht: sonst landet man unter dem gegnerischen Turm) | neu [Tom], aus dem Scherenhaken |
| E | Eis | **Maulsperre** | Ort, Ø 6 | 9,5 | 15/14/13 | 50/75/100 im Feld, 1,8/2,2/2,6 s stumm | zurück |
| E | Feuer | **Entzünden** | Gegner | 6,5 | 12/11/10 | Brand: 150/210/270 über 5 s; was brennt, nimmt mehr von Auto-Attacken | neu [Tom: „Ignite"] |
| F | Eis | **Eiswand** | Ort | 8 | 18/16/14 | Wand aus Eis, 30 s, 400/550/700 Leben | zurück |
| F | Tier | **Galopp** | du selbst | – | 14/13/12 | 3/3,5/4 s 40 % schneller, nächster Angriff +40/60/80 und 1,5 s langsam | zurück |
| F | Erde | **Bambussnack** | du selbst | – | 16/15/14 | heilt 70/100/130, 4 s Schild 60/90/120 | zurück |
| R | Eis | **Eiswirbel** | um dich, Ø 11 | – | 50/45/40 | 5 s Wirbel: 125/175/225 je s, langsam | zurück |
| R | Blitz | **Wirbelsturm** | Ort, Ø 11 | 10 | 55/50/45 | 1,2 s Sog, aus dem keiner herauskommt; dann fliegen alle in der Mitte hoch: 150/220/290, 1/1,25/1,5 s betäubt | neu [Tom: „Strudel … Tornado"] |
| R | Tier | **Kaiserpinguin** | du selbst | – | 60/55/50 | 8 s groß: Schild 250/400/550, mehr Schaden, schnellere Würfe | zurück |

- **Wirbelsturm oder Treibsand?** Der Treibsand (Erde) zieht 4 s langsam,
  man kann herauslaufen, er macht Schaden über Zeit. Der Wirbelsturm (Blitz)
  zieht kurz und so stark, dass keiner entkommt, und endet mit einem
  Schlag. Er ist der Aufbau für Meteor, Lawine oder Stampfer eines
  Mitspielers.
- **Der Felshaken an der Wand** zieht nur den Werfer, nie Gegner, und nicht,
  wenn der Werfer betäubt oder festgehalten ist. Online setzt sich der Gast
  selbst um (`E.zug`), so wie beim Eisloch.
- **Online:** Der Wirbelsturm ist ein neues Feld (`sturm`); das Gerät des
  Gasts zieht seinen Pinguin selbst, wie beim Treibsand.
- Die Bilder für alle zehn stehen als Nachbestellung in
  `docs/brolegends-bildbestellung.md`.

**Im Vorrat** (bleiben im Code und in den Tests, liegen in keinem Platz):
Spiegeleis und Riesenpanda. Jede lässt sich mit einer Zeile in einen Platz
legen (`VORRAT` in `kern/elemente.ts`).

## 4. Feuerball, Flammensprung, Blitzsprung: was neu ist

- **Feuerball** [Vorschlag]: wie der Schneeball, aber er setzt in Brand
  statt zu verlangsamen und macht etwas mehr Schaden.
- **Flammensprung** [Vorschlag]: die Bewegung des Bambussprungs mit
  Feuerlandung.
- **Blitzsprung** [Tom: „ein Zap, bei dem man sich mit etwas mehr Reichweite
  dorthin teleportiert"]: 9,5 m statt 8 m beim Flammensprung, dafür kein
  Bogen, sondern sofort da. Felsen und Türme kann man nicht als Ziel nehmen,
  der Sprung landet am nächsten freien Punkt.

## 5. Der Pinguin für alle

[Vorschlag] Ohne Champions spielen alle denselben Pinguin mit dem Skin aus
der Lobby. Grundwerte (Werte des bisherigen Pinguins, etwas mehr Abwehr, weil
die Spezial-Gegenstände teurer sind):

| Leben | je Stufe | Angriff | je Stufe | Reichweite | Takt | Tempo | Rüstung | Magieresistenz |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 700 | +90 | 66 | +8 | 7 m (Fernkampf) | 0,72 s | 6 m/s | 10 | 10 |

Panda, Giraffe und Krabbe verschwinden als Figuren. Ihre Fähigkeiten leben
in den Elementen weiter (Kopfnuss, Stampfer, Felsspalt, Wurzelgriff …).

## 6. Der Laden

### Grundteile (links in der Seitenleiste)

[Tom: „Schwert, Rüstung, Magieresistenz, Leben, Zauberbuch …"; die Namen und
Zahlen sind Vorschläge]

| Bild | Name | Wert | Preis |
| --- | --- | --- | --- |
| schwert | Schwert | +12 Angriff | 300 |
| morgenstern | Morgenstern | +20 Angriff | 450 |
| kettenhemd | Kettenhemd | +15 Rüstung | 250 |
| runenmantel | Runenmantel | +15 Magieresistenz | 250 |
| lebenskristall | Lebenskristall | +150 Leben | 300 |
| zauberbuch | Zauberbuch | +20 Zauberstärke | 300 |
| windstiefel | Windstiefel | +5 % Tempo | 250 |
| sanduhr | Sanduhr | +10 Fähigkeitstempo | 250 |
| kampfhandschuh | Kampfhandschuh | +15 % Angriffstempo | 250 |

Dazu wie bisher der **Wachposten** (70 Münzen, eigene Tasche).

### Spezial-Gegenstände (rechts, groß)

[Tom: „teuer, je nach Stärke"] Jeder hat neben den Werten eine eigene
Wirkung. Teile, die schon in der Tasche liegen, werden verbaut und vom Preis
abgezogen (wie bisher). Die Tasche fasst 6.

| Name | Element | Rezept | Werte | Wirkung | Preis |
| --- | --- | --- | --- | --- | --- |
| **Riesenmorgenstern** [Tom] | – | 3 × Schwert + Morgenstern | +65 Angriff | Auto-Attacken treffen alle Gegner im Umkreis von 2,5 m um das Ziel mit 60 % Schaden | 2100 |
| **Engel des Lebens** [Tom] | – | Lebenskristall + Runenmantel | +300 Leben, +35 Magieresistenz | Zweites Leben, siehe Abschnitt 7 | 1900 |
| Frostzepter | Eis | 2 × Zauberbuch + Sanduhr | +60 Zauberstärke, +20 Fähigkeitstempo | Fähigkeitstreffer verlangsamen 2 s um 20 % (mit Eis-Bonus zählt der stärkere) | 1500 |
| Glutfoliant | Feuer | 3 × Zauberbuch | +75 Zauberstärke | Brennende Gegner nehmen 25 % mehr Schaden von deinen Fähigkeiten | 1800 |
| Donnerklinge | Blitz | Schwert + Kampfhandschuh + Windstiefel | +25 Angriff, +30 % Angriffstempo, +7 % Tempo | Jede dritte Auto-Attacke entlädt einen Blitz: +50 Schaden, das Ziel ist geladen | 1700 |
| Wildherz | Tier | 2 × Lebenskristall + Schwert | +350 Leben, +20 Angriff, +10 % Lebensraub | Unter 40 % Leben: +30 % Angriffstempo | 1700 |
| Felsenpanzer | Erde | 2 × Kettenhemd + Lebenskristall | +55 Rüstung, +250 Leben | Dornen: 25 % des Schadens gegnerischer Auto-Attacken gehen an den Angreifer zurück | 1600 |
| Sternenmantel | – | 2 × Sanduhr + Runenmantel | +30 Fähigkeitstempo, +30 Magieresistenz | Die Ult ist 20 % schneller wieder bereit | 1400 |
| Sturmstiefel | – | Windstiefel + Kampfhandschuh | +12 % Tempo, +25 % Angriffstempo | – | 900 |
| Eisenstiefel | – | Windstiefel + Kettenhemd | +10 % Tempo, +25 Rüstung | Betäubungen auf dir enden 20 % früher | 900 |

Alle außer Riesenmorgenstern und Engel sind [Vorschlag].

**Wie teuer ist teuer?** Ein Pinguin verdient in einer Runde von 8–10
Minuten grob 4000–5000 Münzen (1 je Sekunde von selbst, dazu Vasallen,
Monster, Türme, Kills). Das reicht für zwei, drei Spezial-Gegenstände. Mehr
nicht: Man muss sich entscheiden. Die Zahl wird mit Bot-Runden geprüft und
die Preise danach angepasst.

## 7. Engel des Lebens: die Regeln

> **Seit der neunten Runde gilt Abschnitt 12.2:** Man liegt 3 s, niemand kann
> einem etwas tun, und man muss den Engel selbst rufen (Taste oder Knopf).
> Die Regeln unten waren die erste Fassung.

[Tom] „Wenn man stirbt, liegt man etwa 5 s still und lädt langsam HP auf. In
der Zeit kann man Schaden bekommen, ist aber nicht tot."

1. Ein tödlicher Treffer tötet nicht, wenn der Engel in der Tasche liegt und
   bereit ist. Stattdessen fällt man hin: 1 Leben, 5 s liegen.
2. Beim Liegen kann man nichts tun (nicht laufen, nicht angreifen, nicht
   wirken). Über dem Pinguin steht „Engel", goldene Flügel leuchten.
3. In den 5 s lädt das Leben langsam auf, bis 40 % des Höchstwerts.
4. Gegner, Türme und Vasallen können weiter treffen. Fällt das Leben dabei
   auf 0, ist man wirklich tot, und der Kill zählt für den, der zuletzt
   getroffen hat.
5. Übersteht man die 5 s, steht man mit dem aufgeladenen Leben auf.
6. **Abklingzeit: 180 s** [Vorschlag]. Tom ließ offen, ob einmal pro Spiel
   oder 2–3 min. Ich empfehle 3 Minuten: Eine Runde dauert 8–11 Minuten, so
   wirkt er zwei-, höchstens dreimal. „Einmal pro Spiel" machte ihn spät
   gekauft fast wertlos, und kürzer als 2 Minuten wäre bei 7 Kills zum Sieg
   zu stark.
7. Verkaufen und neu kaufen setzt die Abklingzeit nicht zurück.

## 8. Skizzen

### Auswahl-Bildschirm (Querformat)

```
+----------------------------------------------------------------------------+
|  ~ Wähle deine Q-Fähigkeit ~                          Deine Elemente: [E1] |
|                                                                            |
|  +-------------------+   +-------------------+   +-------------------+    |
|  |   (  BILD  )      |   |   (  BILD  )      |   |   (  BILD  )      |    |
|  |   Eis-Siegel      |   |   Feuer-Siegel    |   |   Blitz-Siegel    |    |
|  |   SCHNEEBALL      |   |   FEUERBALL       |   |   ZAP             |    |
|  |   Richtung · 14 m |   |   Richtung · 12 m |   |   Ort · 6,5 m     |    |
|  |   6 s             |   |   6 s             |   |   8 s             |    |
|  |   110 Schaden,    |   |   105 Schaden,    |   |   40 Schaden,     |    |
|  |   2 s langsam     |   |   brennt 3 s      |   |   0,5 s betäubt   |    |
|  |  ---------------  |   |  ---------------  |   |  ---------------  |    |
|  |  Eis 1 -> 2:      |   |  Feuer 0 -> 1:    |   |  Blitz 0 -> 1:    |    |
|  |  +15 % langsamer  |   |  noch kein Bonus  |   |  noch kein Bonus  |    |
|  |  [   Wählen   ]   |   |  [   Wählen   ]   |   |  [   Wählen   ]   |    |
|  +-------------------+   +-------------------+   +-------------------+    |
|                       später wählen (Punkt bleibt)                         |
+----------------------------------------------------------------------------+
```

Hochformat: die drei Karten untereinander, jede als breite Zeile (Bild links,
Text rechts), der Bonus darunter. Gold an den Kanten, Sterne im Grund, die
Karte im Farbton ihres Elements.

### Laden (Querformat)

```
+----------------------------------------------------------------------------+
|  ~ Händler ~                           Münzen 1240      Tasche [][][][][][] |
+--------------+-------------------------------------------------------------+
| GRUNDTEILE   |  SPEZIAL-GEGENSTÄNDE                                        |
| [] Schwert   |  +-------------+ +-------------+ +-------------+            |
|    +12 · 300 |  | (BILD gross)| | (BILD gross)| | (BILD gross)|            |
| [] Morgenst. |  | Riesen-     | | Engel des   | | Frostzepter |            |
|    +20 · 450 |  | morgenstern | | Lebens      | |   1500      |            |
| [] Kettenh.  |  |   2100      | |   1900      | +-------------+            |
| [] Runenm.   |  +-------------+ +-------------+  ...                       |
| [] Lebenskr. |  +-----------------------------------------------------+    |
| [] Zauberb.  |  | Riesenmorgenstern            Rezept:                 |    |
| [] Windst.   |  | +65 Angriff                  [Schwert][Schwert]      |    |
| [] Sanduhr   |  | Auto-Attacken treffen alle   [Schwert][Morgenstern]  |    |
| [] Kampfh.   |  | im Umkreis von 2,5 m.        Rest: 1650  [ Kaufen ]  |    |
| [] Wachposten|  +-----------------------------------------------------+    |
+--------------+-------------------------------------------------------------+
```

Hochformat: die Grundteile als Leiste oben zum Wischen, darunter die
Spezial-Gegenstände zweispaltig, die Einzelansicht mit Rezept und Kaufknopf
als Blatt von unten.

## 9. Bilder und Animation

- Jede Fähigkeit, jeder Gegenstand, jedes Element und jeder Zustand bekommt
  ein eigenes Bild (Bestellung: `docs/brolegends-bildbestellung.md`, 58
  Bilder).
- Tom legt die Bilder in einen Ordner, ein Skript macht daraus kleine WebP
  im Spielordner. Das Spiel findet sie von selbst (per `import.meta.glob`).
  Fehlt ein Bild, steht dort das SVG aus `Zeichen.tsx`.
- **Animation** macht das Spiel selbst, nicht das Bild: Die Siegel glühen im
  Farbton ihres Elements, ein Schimmer läuft über bereite Fähigkeiten, die Ult
  und die Spezial-Gegenstände haben aufsteigende Funken. Alles CSS, auch für
  die SVG-Platzhalter.

## 10. Für Tom zu entscheiden

Alles oben ist so gebaut. Diese Punkte sind Vorschläge, die Tom ändern kann:

1. Erde als fünftes Element mit Rüstung, Schild und „Standfest".
2. Tier-Boni: Leben, Lebensraub, Urinstinkt-Schild.
3. Engel des Lebens mit 180 s Abklingzeit (statt einmal pro Spiel).
4. Ein eigenes Element ist in jedem Angebot sicher dabei.
5. Die Namen der Grundteile und der acht weiteren Spezial-Gegenstände.
Entschieden:

- Eis und Feuer bleiben stärker als zuerst vorgegeben (Tom, 14.12.2026):
  Eis verlangsamt 15/30/45 % statt 10/20/35 %, Feuer gibt +15/25/35 %
  Fähigkeitsschaden statt +10/20/30 % (Abschnitt 11). Mit den ersten Zahlen
  gewann Eis nur jede fünfte Runde.

Entschieden (14.12.2026, Tom wählte „A: fünf Meisterstücke"): Teure
Gegenstände tragen ein Element und zählen für die Synergie mit. Gebaut so:

- Frostzepter (Eis), Glutfoliant (Feuer), Donnerklinge (Blitz), Wildherz
  (Tier) und Felsenpanzer (Erde) zählen je wie eine Fähigkeit ihres
  Elements.
- Je Element zählt höchstens eins, zwei Frostzepter sind also nicht zwei
  Eis. Seit dem 19.12.2026 geht es bis 6 (Abschnitt 14); davor war bei 4
  Schluss.
- Verkauft man es, ist der Bonus wieder weg (Leben werden neu gerechnet).
- Zu sehen: im Draft (Vorschau „Eis 2 auf 3" zählt das Stück mit), im
  Zähler unten (ein kleiner Stein neben der Zahl), auf der Elementtafel
  („+1 Meisterstück") und beim Händler („Zählt als eine Eis-Fähigkeit. Eis 3
  auf 4.").

## 11. Balance, gemessen

Gemessen mit `npx vite-node werkzeug/brolegends-balance.ts [Runden] [Saat]`: Bot
gegen Bot, 1 gegen 1, alle 20 Paarungen aus zwei verschiedenen Elementen
reihum. Jeder Bot wählt im Draft sein Element, wenn es im Angebot ist, und
kauft das passende Meisterstück. Gezählt wird die Siegquote nach
Hauptelement (Spiegelpaarungen gibt es nicht).

**Erste Fassung** (600 Runden, Zahlen wie in Abschnitt 2 ursprünglich
geplant): Blitz 69 %, Erde 62 %, Tier 58 %, Feuer 37 %, Eis 20 %. Eis und
Feuer machten zu wenig Schaden, Blitz und Erde waren zu zäh.

**Was geändert wurde** (vier Runden, je 400 bis 600 Partien gemessen):

- Eis: Verlangsamen 15/30/45 %, Frosthand friert 1,0/1,5 s ein; Schneeball,
  Frostschock, Lawine und Eisloch mehr Schaden oder Heilung.
- Feuer: +15/25/35 % Fähigkeitsschaden, Nachbrennen 40 % statt 25 %;
  Feuerball mehr Schaden.
- Zauber-Gegenstände: Zauberbuch +20, Frostzepter +60, Glutfoliant +75
  Zauberstärke, Glut 25 %.
- Blitz: Angriffstempo-Bonus 10 % statt 15 %, Entladung schwächer, Blitz
  und Donnerspeer etwas weniger Schaden, Donnerklinge-Entladung 50.
- Tier: Leben 8/12/20 % statt 10/15/25 %.
- Erde: Rüstung 7/14/20 statt 10/20/30, Felshaut 4/7 %, Standfest 25 %.
- Die Eis- und Feuer-Bots kaufen Eisenstiefel statt Sturmstiefel.

**Ergebnis** (600 neue Runden ab Saat 7000, Median 11,3 Minuten je Runde):

| Hauptelement | Siegquote | Runden |
| --- | --- | --- |
| Blitz | 53,4 % | 206 |
| Feuer | 52,0 % | 198 |
| Erde | 49,5 % | 214 |
| Tier | 48,6 % | 216 |
| Eis | 47,1 % | 238 |

Bei rund 200 Runden je Element schwankt eine Quote zufällig um etwa ±3,5
Punkte. Alle fünf liegen also im Rauschen. Die einzelnen Fähigkeiten liegen
zwischen 44 % (Schneeball) und 53 % (Zap). Fast jeder Bot kommt auf 4
Fähigkeiten seines Elements (rund 190 von 230 je Element).

Bei den Meisterstücken stehen Riesenmorgenstern (69 %, nur 42 Runden) und
Eisenstiefel (63 %) oben. Das heißt wenig: Den Riesenmorgenstern schafft nur,
wer schon vorn liegt, und die Stiefel kauft fast jeder früh. Engel des Lebens
53 %, die übrigen zwischen 49 und 58 %.

Bots spielen nicht wie Menschen. Die Zahlen sagen, dass kein Element von
selbst gewinnt, nicht, wie es sich in der Hand anfühlt.

## 12. Neunte Runde: Meisterstücke zum Auslösen, Ring der Macht, dunkle Magie

Toms Wunsch vom 14.12.2026 (unterwegs, per Sprache):

> „… wenn man so Sachen kauft im Shop, die ganz teuren, dass man die auch
> usen kann, dass die auch eine Ability haben, die dann also deutlich länger
> braucht. Ja, irgendwie 2 Minuten oder so. Zum Beispiel, dass man geheilt
> wird. … nachdem man stirbt, irgendwie ein 3-Sekunden-Window … 4 Sachen
> kaufen … von den Big Items, dass wir da irgendwie auf 1, 2, 3 und 4
> machen. … Ring der Macht … die ganze Zeit 1 Damage pro Sekunde … usen und
> dann wird man so 5 Sekunden unsichtbar … dunkle Magie … Leben ziehen. So
> ein Strahl, Point-and-Click … wie so ein Dementor."

### 12.1 Vier Meisterstücke auf den Tasten 1 bis 4

- [Tom] Ein Pinguin trägt höchstens **vier Meisterstücke**. Sie liegen in
  der Reihenfolge der Tasche auf den Plätzen 1 bis 4. Am Rechner lösen die
  Tasten 1 bis 4 sie aus. Am Handy steht eine Leiste mit vier kleinen
  Knöpfen über der Lebensleiste.
- Die Tasche hat weiter sechs Plätze. Die zwei übrigen nehmen Grundteile.
  Ein Grundteil, das zu einem Meisterstück verbaut wird, verschwindet wie
  bisher.
- Wer ein fünftes Meisterstück kaufen will, sieht beim Händler „Schon 4
  Meisterstücke" statt des Kaufknopfs. Er muss erst eins verkaufen.
- Ein Stück ohne Auslöser (Glutfoliant, Donnerklinge, die Stiefel) steht
  matt in der Leiste. So passen die Tasten immer zu den Plätzen.
- Fähigkeiten liegen am Rechner nur noch auf Q, E, F und R (früher auch auf
  1 bis 4).

### 12.2 Was man auslösen kann

[Tom] Die teuren Stücke bekommen eine Wirkung zum Auslösen, die lange
abklingt. Nicht jedes hat eine. Die Zahlen stehen in `kern/laden.ts`
(`AKTIV` und je Gegenstand `aktiv`).

| Meisterstück | Auslösen | Abklingzeit | Herkunft |
| --- | --- | --- | --- |
| **Engel des Lebens** | Ein tödlicher Treffer wirft einen hin. **3 s** liegt man, niemand kann einem etwas tun. Ruft man den Engel in der Zeit, steht man mit 40 % Leben auf. Verpasst man es, ist man tot; der Kill zählt für den, der getroffen hat, und der Engel bleibt geladen | 180 s, ab dem Aufstehen | [Tom] Fenster nach dem Tod; „niemand kann einem etwas tun" ist ein Vorschlag |
| **Wildherz** | Heilt 30 % der fehlenden Leben, danach 3 s schneller (Galopp-Tempo) | 120 s | [Tom] „dass man geheilt wird" |
| **Ring der Macht** (neu) | 5 s unsichtbar. Der erste Angriff oder die erste Fähigkeit beendet es | 120 s | [Tom] |
| **Riesenmorgenstern** | Erdstoß: Alle Gegner im Umkreis von 5 m nehmen das Anderthalbfache des Angriffs, fliegen 2,5 m zurück und sind 0,6 s betäubt | 90 s | [Vorschlag] |
| **Frostzepter** | Frostnova: Alle Gegner im Umkreis von 6 m sind 1,2 s eingefroren | 100 s | [Vorschlag] |
| **Felsenpanzer** | Steinform: 4 s lang 40 % weniger Schaden, nichts schiebt einen weg | 100 s | [Vorschlag] |
| **Sternenmantel** | Sternensprung: 8 m in Laufrichtung, auch über Felsen | 90 s | [Vorschlag] |

Glutfoliant, Donnerklinge und die Stiefel haben keinen Auslöser. Sie
wirken nur mit ihren Werten und ihrer Passiven. [Vorschlag]

Die Bots lösen ihre Stücke selbst aus: Heilung, wenn es eng wird; Erdstoß
und Frostnova, wenn der Gegner nah ist; Steinform im Schlagabtausch; Ring
und Sternensprung zur Flucht. Den Engel rufen sie nach einer kurzen
Schrecksekunde.

### 12.3 Ring der Macht

[Tom] „ein bisschen aus Herr der Ringe angelehnt".

- **Werte:** +60 Zauberstärke, +15 Fähigkeitstempo. [Tom: „ein bisschen
  Fähigkeitsstärke", die Zahlen sind ein Vorschlag; erst +40/+10, nach der
  Messung angehoben]
- **Last:** [Tom] Solange man ihn trägt, kostet er 1 Leben je Sekunde.
  Daran stirbt man nicht: Bei 1 Leben hört es auf. [Vorschlag] Bei vollem
  Leben gleicht die normale Erholung das aus; spürbar ist die Last, sobald
  man angeschlagen ist.
- **Auslösen:** [Tom] 5 s unsichtbar. Gegner sehen den Pinguin nicht, Bots
  und Türme verlieren ihn als Ziel. Ein Wachposten in der Nähe deckt ihn
  auf, ebenso wer ihm auf den Füßen steht (2,2 m). Das eigene Team sieht ihn
  als blassen Schemen. [Vorschlag]
- **Element:** Dunkel. Er zählt wie eine Dunkel-Fähigkeit für den Bonus.
- **Preis:** 1500, aus Zauberbuch und Runenmantel. [Vorschlag]

### 12.4 Sechstes Element: Dunkel

[Tom] „dunkle Magie … ein paar schwarze Sachen machen, wie Leben ziehen".
Farbe: tiefes Violett mit Schwarz. Die Fähigkeiten und Zahlen sind
Vorschläge, der Seelenstrahl ist Toms Idee.

| Platz | Name | Ziel | Wirkung (Rang I/II/III) | Abklingzeit |
| --- | --- | --- | --- | --- |
| Q | **Seelenstrahl** [Tom] | Gegner, 8 m | Ein schwarzer Strahl hängt 2 s am Ziel und saugt 155/220/285 Leben ab, die Hälfte heilt dich. Er reißt, wenn das Ziel weiter als 11 m weg ist oder du betäubt oder stumm wirst | 7/6,5/6 s |
| E | **Fluch** | Gegner, 8 m | 105/150/195 Schaden, dazu 2,5/3/3,5 s verwundbar und schwach | 11/10/9 s |
| F | **Schattenschritt** | du selbst | 1,5/2/2,5 s unsichtbar und schneller. Der nächste Angriff oder die nächste Fähigkeit holt dich heraus | 14/13/12 s |
| R | **Seelenernte** | Gegner, 7 m | Hält das Ziel 1,5 s fest und zieht 320/450/580 Leben, die Hälfte heilt dich. Stirbt das Ziel dabei, ist die Ult zur Hälfte wieder bereit | 50/45/40 s |

Boni:

| Stufe | Bonus |
| --- | --- |
| 2 | Fähigkeiten heilen dich um 20 % ihres Schadens |
| 3 | 30 % Heilung · Seelenhunger: Wer unter 30 % Leben ist, nimmt 20 % mehr Fähigkeitsschaden |
| 4 | 40 % Heilung · Seelenhunger 30 % · ein Kill heilt 15 % deiner Leben |

Die erste Fassung (8/14/20 % Heilung, Seelenstrahl 120/170/220, Fluch
60/90/120, Ring +40/+10) gewann nur 18 % der Bot-Runden (Abschnitt 12.7).

Im Draft gibt es damit sechs Elemente und 20 mögliche Dreier statt 10. Die
Regeln aus Abschnitt 1 bleiben. Mit sechs Elementen kommt das eigene etwas
seltener zufällig dazu; die feste Hälfte (`MISCHUNG.eigenes`) bleibt.

### 12.5 Weitere Elemente: Vorschläge für später

Tom fragte nach weiteren Ideen. Nicht gebaut, nur zur Wahl:

- **Licht** als Gegenstück zu Dunkel: Schilde für den Mitspieler, Blenden
  (der Gegner trifft 2 s nicht), ein Heilstrahl im 2 gegen 2. Gut fürs
  Zusammenspiel.
- **Wind:** Rückstoß, Sprünge und ein Rückenwind, der den Mitspieler
  schneller macht. Das Element für Bewegung.
- **Wasser:** Wellen, die Gegner wegspülen, und Blasen, die festhalten. Passt
  zur Eiswelt der Pinguine und könnte mit Eis zusammenspielen (Nasses
  friert schneller).

### 12.6 Online

Der Funk trägt je Pinguin zehn Zahlen mehr (unsichtbar, Steinform,
Seelenstrahl, Abklingzeiten der Meisterstücke) und einen neuen Befehl
„auslösen". Darum steigt das Protokoll von 4 auf 5: Geräte mit altem Stand
finden kein gemeinsames Duell mehr.

### 12.7 Balance der neunten Runde

600 Bot-Runden (`werkzeug/brolegends-balance.ts 600 7000`), alle 30
Paarungen aus sechs Elementen, Bots mit vier Meisterstücken, die sie
auslösen:

| | erste Fassung | nach dem Nachschärfen von Dunkel und Ring |
| --- | --- | --- |
| Blitz | 64,6 % | 62,3 % |
| Tier | 58,5 % | 57,4 % |
| Erde | 56,6 % | 46,2 % |
| Feuer | 51,1 % | 45,2 % |
| Eis | 49,7 % | 44,6 % |
| Dunkel | 18,3 % | 43,9 % |

Vor der neunten Runde lag die Spanne bei 38–62 %, jetzt bei 44–62 %. Blitz
bleibt vorn, wie schon vorher. Der Felshaken gewinnt weiter nur rund 31 %,
der Ring der Macht 44 %. Eine Runde dauert im Median 10,9 Minuten.

### 12.8 Bilder dazu

Bestellung in `docs/brolegends-bildbestellung.md`, Abschnitt „Nachbestellung
2": das Element Dunkel, seine vier Fähigkeiten, der Ring der Macht und die
Zustände „unsichtbar" und „Steinform". Bis sie da sind, zeigt das Spiel die SVG-Zeichen aus
`Zeichen.tsx`.

## 13. Wirkzeit: Balance davor und danach (18.12.2026)

Seit dem 18.12.2026 holen Fähigkeiten erst aus, sagen sich am Boden an und
wirken dann (`docs/BROLEGENDS.md`, Abschnitt „Wirkzeit“). Gemessen wie in
Abschnitt 11, jedes Mal `node_modules/.bin/tsx werkzeug/brolegends-balance.ts
600 7000`:

| | vorher (staging) | mit Wirkzeit, Zahlen unverändert | nach dem Nachstellen |
| --- | --- | --- | --- |
| Runden ohne Sieger | 1 | 1 | 2 |
| Länge, Median | 11,3 min | 11,3 min | 11,2 min |
| 80 % der Runden zwischen | 8,4 und 16,3 min | 8,6 und 16,4 min | 8,4 und 16,7 min |
| Siege unten / oben | 302 / 297 | 285 / 314 | 313 / 285 |
| Blitz | 60,0 % | 60,6 % | 59,2 % |
| Tier | 54,6 % | 57,4 % | 54,4 % |
| Eis | 46,7 % | **37,4 %** | 49,2 % |
| Feuer | 51,4 % | 54,3 % | 47,8 % |
| Erde | 45,5 % | 48,3 % | 46,8 % |
| Dunkel | 40,5 % | 42,1 % | 41,5 % |

**Was die Wirkzeit verschob:** Eis fiel unter 40 %. Es lebt von Fähigkeiten,
und fünf seiner sieben holen im Stehen aus — der Bot steht dabei, während
Blitz und Tier weiter zuschlagen. Dunkel stand schon vorher an der unteren
Grenze.

**Nachgestellt** (Zahlen in `kern/faehigkeiten.ts`; die Liste mit Gründen
steht in `docs/BROLEGENDS.md`, „Abklingzeiten nach Rolle“): kürzere
Abklingzeiten und etwas mehr Wirkung für Eis und Dunkel, längere für die
Sofort-Knöpfe Blitzsprung und Kaiserpinguin und für den Zap; Lawine und
Maulsperre holen 0,1 s kürzer aus als in der ersten Fassung, die Lawine
rollt schneller.

**Wie fest die Zahlen stehen:** Ein Element hat in 600 Runden rund 180
Partien, eine Quote schwankt damit von Lauf zu Lauf um gut ±7 Punkte.
Deshalb dieselbe Fassung auf drei Saaten (7000, 8200, 9400, zusammen 1800
Runden): Blitz 57,8 %, Tier 55,5 %, Feuer 50,5 %, Erde 46,7 %, Eis 46,6 %,
Dunkel 42,9 %. In allen drei Läufen liegt jedes Element zwischen 40 und
62 % (kleinster Wert Dunkel 40,8 %, größter Blitz 59,2 %). Die Seiten
standen in den drei Läufen zusammen 933 zu 861 — über alle Messungen
dieser Runde (14 Läufe, 8372 Partien) 50,5 % für unten, also kein fester
Vorteil.

**Dunkel bleibt das Schlusslicht.** Eine stärkere Fassung (Seelenernte
340/480/620, Schattenschritt 2/2,5/3 s) brachte über drei Saaten 45,7 %,
auf Saat 7000 allein aber Dunkel 39,3 % und Blitz 62,1 % — das ist die
Streuung, kein Befund. Sie ist nicht eingebaut. Schwach sind bei Dunkel
vor allem Seelenernte und Schattenschritt (je rund 40 % als einzelne
Fähigkeit), beim Rest Felshaken (rund 30 %) und Halsschwung.

Der Bot hält seit der Wirkzeit vor, weicht vier von zehn Ansagen aus und
wirft lange Ausholer nicht auf der Flucht (`kern/bot.ts`). Gegen Menschen
ist nichts gemessen.

## 14. Auto-Angriffe, Stufe 0 und bis zu sechs eines Elements (19.12.2026)

Tom: „Es sollen unterschiedliche Auto-Angriffe sein. Man startet auf Level 0
und kann keine Fähigkeit wählen, nur einen Auto-Angriff. Und der hat schon
ein Element." Und: „Ich hatte ein Bild, auf dem ich 5 Erde hatte. Sorg
dafür, dass das geht."

### Die Startwahl

Vor dem Kampf wählt jeder einen von sechs Auto-Angriffen, aus allen sechs
Elementen. Solange gewählt wird, steht die Welt: keine Vasallen, keine Uhr.
Es geht los, sobald alle gewählt haben. Online läuft dabei eine Frist von
20 Sekunden; wer sie verstreichen lässt, bekommt einen Auto-Angriff
zugelost, damit niemand das Spiel aufhält. Allein gegen Bots gibt es keine
Frist. Bots wählen sofort, in drei von vier Fällen den Auto-Angriff ihres
Elements. Online ist die Wahl ein Befehl an den Gastgeber wie jede andere
Eingabe.

Der Pinguin beginnt auf Stufe 0, ohne Fähigkeit und ohne Punkt, mit den
Grundwerten von Stufe 1. Stufe 1 kostet 50 Erfahrung, etwa eine halbe
Welle; dort gibt es den ersten Punkt und den ersten Draft wie bisher.
Stufe 2 kommt nach insgesamt 110 Erfahrung, also genau dann, wann sie
immer kam, und alle späteren Stufen ebenso. Es bleiben neun Punkte für die
Stufen 1 bis 9. Gemessen kommt Stufe 1 auf der Lane 5 bis 14 Sekunden nach
dem ersten Kontakt der Vasallen. Später geht es nicht, ohne Stufe 2 zu
verschieben.

### Die sechs Auto-Angriffe

| Element | Name | Schaden (je Stufe) | Takt | Reichweite | Besonderheit |
| --- | --- | --- | --- | --- | --- |
| Eis | Eissplitter | 62 (+8) | 0,72 s | 7 m | Jeder dritte Treffer verlangsamt 1,5 s um 25 % |
| Feuer | Glutwurf | 52 (+7) | 0,74 s | 7 m | Brennt 3 s nach, 30 % des Schadens; stapelt nicht |
| Blitz | Funkenschlag | 48 (+6) | 0,6 s | 6 m | Jeder vierte Treffer springt mit 60 % auf einen zweiten Gegner im Umkreis von 4,5 m |
| Tier | Flossenklatscher | 82 (+10) | 0,76 s | 2,6 m, Nahkampf | Trifft sofort, 8 % Lebensraub |
| Erde | Kieselwurf | 88 (+10) | 0,92 s | 5,5 m | 30 % mehr Schaden an Türmen und Nexus |
| Dunkel | Schattenbiss | 60 (+8) | 0,72 s | 6,5 m | Heilt um 12 % des Schadens |

Der Auto-Angriff zählt für sein Element wie eine Fähigkeit: Eissplitter und
eine Eis-Fähigkeit sind schon Eis 2. Frosthand, Entladung, die Kombo auf
Brennende und die Gegenstände wirken auf jeden Auto-Angriff wie bisher.
Glutwurf macht weniger Grundschaden, weil Brennende ohnehin 25 % mehr von
Auto-Angriffen nehmen; er verlängert keinen stärkeren Brand. Die Bilder
kommen aus `bilder/faehigkeiten/auto-<element>.webp`, sobald sie da sind,
sonst aus den Zeichnungen in `Zeichen.tsx`.

### Stufen 5 und 6

Gezählt wird jetzt an einer Stelle (`zaehleHeld` in `kern/elemente.ts`):
vier Fähigkeiten, der Auto-Angriff und höchstens ein Meisterstück je
Element, zusammen also bis zu 6. Die Stufen stehen in `STUFEN`, alle Texte
kommen aus `bonusText`.

| Element | 5 gleiche | 6 gleiche |
| --- | --- | --- |
| Eis | Verlangsamen 55 %, Frosthand friert 1,75 s | 60 %. Dazu **Eiszeit:** Wen die Frosthand einfriert, der ist 4 s verwundbar |
| Feuer | +42 % Fähigkeitsschaden, +20 Magieresistenz | +50 %, +25. Dazu **Feuersbrunst:** Das Nachbrennen macht 70 % des Treffers statt 40 % |
| Blitz | +18 % Tempo, +20 % Angriffstempo | +20 %, +25 %. Dazu **Kettenblitz:** Die Entladung springt auf bis zu 2 weitere Gegner über |
| Tier | +25 % Leben, +18 % Lebensraub | +30 %, +22 %. Dazu **Rudelinstinkt:** Urinstinkt alle 20 s statt 40 s und heilt 10 % der Leben |
| Erde | +26 Rüstung, +20 Magieresistenz, Felshaut 9 % | +32, +25, Felshaut 11 %. Dazu **Urgestein:** Solange ein Schild hält, 15 % weniger Schaden |
| Dunkel | Heilung 45 % des Fähigkeitsschadens, Seelenhunger +35 % | 50 %, +40 %. Dazu **Unersättlich:** Der Seelenhunger gilt schon unter 50 % Leben |

### Gemessen und offen

Bot gegen Bot, 600 Runden: siehe den Bericht zu diesem Stand. Die
Auto-Angriffe liegen noch nicht gleichauf (Feuer und Eis vorn, Blitz, Tier
und Erde hinten); die Zahlen sind eine erste Fassung und noch nicht
nachgestellt. Eigene Flugbilder und Einschläge je Auto-Angriff sowie der
sichtbare Schwung des Flossenklatschers fehlen noch; die Geschosse haben
bisher nur eigene Form und Farbe.
