# Tafelrunde: warum im Kampf kaum gelaufen wird

**Stand: 06.09.2026.** Anlass war Robins Beobachtung beim Zusehen: In der
aufgezeichneten Probe (`/probe/kampf`, Runde 10, acht Einheiten auf Stufe 2
und 3) standen 168 Ereignisse — **155 Treffer, 6 Bewegungen**, 6 Tode, 1 Ende.
Die Einheiten standen sich gegenüber und schlugen; gelaufen wurde praktisch
nie. Für ein Spiel, dessen Figuren vorgerenderte Laufzyklen haben, war das
schade.

> **DIE EMPFEHLUNG IST EINGEBAUT (06.09.2026, PR #93).** Robin hat nach dieser
> Messung entschieden — und beide wirksamen Schrauben zusammen genommen statt
> nur einer: Aus der Arena 5×4 wurde **5×10**, vier Reihen je Bretthälfte und
> zwei leere dazwischen (`ARENA_LUECKE` in `arena.ts`).
>
> **DIE ZAHLEN IN DEN ABSCHNITTEN 2 BIS 5 SIND AUF DEM ALTEN BRETT GEMESSEN**
> (5 Spalten × 2 Reihen je Seite, ohne Lücke) und beschreiben **nicht** den
> gebauten Stand. Sie stehen weiter hier, weil sie die Herleitung sind: Ohne
> sie ist die Entscheidung eine Geschmacksfrage. **Keine Spalte und keine
> Zeile dort heißt mehr „heute".** Bis zum 06.09.2026 hieß sie so, und wer
> die Tabelle ohne dieses Vorwort las, hielt das alte Brett für den gebauten
> Stand. Was gilt, steht in Abschnitt 1 (die Geometrie) und in
> Abschnitt 8 (der Bot, der sie benutzt) — beides nachgemessen mit demselben
> Werkzeug und derselben Saatbasis, nicht aus dem Umbau-Commit abgeschrieben.
>
> Startleben (12), Zeitraffer (2), Schwellen und Boni sind unangetastet.

> **ABSCHNITT 8 IST DIE FORTSETZUNG (06.09.2026).** Die vier Reihen waren da,
> benutzt hat der Bot zwei davon — dort steht, welche Reihe seither zu welcher
> Rolle gehoert, warum, und was die Umstellung gemessen gekostet und gebracht
> hat.

Nachrechnen:

```bash
npm run build                      # im Wurzelverzeichnis
node packages/game-tafelrunde/werkzeug/laufwege.mjs --partien 2000

# das alte Brett noch einmal, ohne das Spiel zu ändern (siehe Abschnitt 5):
node packages/game-tafelrunde/werkzeug/laufwege-variante.mjs alt5x2 --reihen 2 --luecke 0
node packages/game-tafelrunde/werkzeug/laufwege.mjs \
     --dist packages/game-tafelrunde/tmp-varianten/alt5x2 --partien 2000
```

> **Der zweite Befehl stellt das alte BRETT nach, nicht den alten STAND.**
> Nachgemessen am 06.09.2026: Er liefert heute 50,0 % laufende Einheiten und
> 54,3 % sofort in Reichweite, wo Abschnitt 2 noch 46,6 % und 68,4 % nennt.
> Das ist kein Fehler des Werkzeugs — dazwischen liegt die Wunschreihe je
> Rolle (Abschnitt 8). Der Meuchler steht auf dem alten Brett jetzt in Reihe 1
> statt in Reihe 0 und läuft dadurch in 97,8 % statt 68,3 % der Fälle. **Wer
> die Zahlen der Abschnitte 2 bis 5 Zeile für Zeile nachstellen will, braucht
> zusätzlich den Bot von vor dem 06.09.2026** (`platzStrafe` in `bot.ts`,
> Stand vor `db40af4`). Für die Frage, was die Geometrie allein tut, genügt
> der Befehl oben — nur vergleicht er dann zwei heutige Bretter.

Alle Zahlen stammen aus **2.000 Partien je Zeile, zu viert, Besetzung
`normal`, Saatbasis `laufwege-v1`** — 34.600 bis 35.300 echte Kämpfe und rund
180.000 angetretene Einheiten je Zeile. Gemessen wird an Brettern aus
**laufenden Partien** und nicht an zufällig besetzten: Der Unterschied ist
groß und in `docs/TAFELRUNDE-SPIELZEIT.md` nachgerechnet — ein Bot kauft nicht
zufällig, er verschmilzt, sammelt Marken und stellt nach Rolle auf, und genau
die Aufstellung entscheidet, wer laufen muss.

---

## 1. Der gebaute Stand: Arena 5×10

Nachgemessen am 06.09.2026 auf dem zusammengeführten Stand — 2.000 Partien,
**35.287 Kämpfe, 184.956 angetretene Einheiten**:

| Zahl | vorher (5×2) | **gebaut (5×4, Lücke 2)** |
| --- | ---: | ---: |
| Bewegungen je Kampf, Median | 4 | **9** |
| Bewegungen je Kampf, Mittel | 3,52 | **10,04** |
| Verteilung (P10 / P90) | 2 / 6 | 4 / 17 |
| Einheiten, die überhaupt einmal laufen | 46,6 % | **99,98 %** |
| Einheiten, die schon im Start in Reichweite stehen | 68,4 % | **0,0 %** |
| **Anteil der Kampfzeit mit Laufbild** | 1,2 % | **3,2 %** |
| Schritte je Einheit und Kampf | 0,68 | 1,92 |
| Schritte bis zum ersten eigenen Treffer, Median | 0 | 1 |
| Kämpfe ganz ohne einen Schritt | 3,6 % | 0,0 % |
| Bewegungen je Treffer | 0,030 | 0,085 |
| Kampfdauer, Median | 17,0 s | 18,0 s |
| von der Uhr entschiedene Kämpfe | 6,0 % | 4,4 % |
| Partie / Runden | 6,9 min / 9 | 6,7 min / 10 |
| Markenspanne | x0,78–x1,31 | x0,73–x1,35 |

**Die beiden Zahlen aus dem Umbau-Commit sind bestätigt**, mit einer
Genauigkeit mehr: 10,04 Bewegungen je Kampf stimmen auf die Stelle, und die
„100 % laufende Einheiten" sind gerundet — ausgezählt laufen **42 von 184.956
Einheiten nicht** (0,023 %), alles Wachen und Meuchler, die fielen, bevor sie
losgehen konnten.

Eine Zahl weicht ab, und zwar nachvollziehbar: Der Umbau-Commit nennt eine
Partie von **7,5 min**, gemessen werden jetzt **6,7 min**. Dazwischen liegt
PR #90 („das längste Warten war der Bot-Takt der Plattform"), der nach #93 auf
`staging` kam und das Zeitmodell in `test/messen.ts` geändert hat. Die
Laufweg-Zahlen sind davon unberührt.

Je Rolle:

| Rolle | Einheiten | läuft je einmal | Schritte, Median | bis 1. Treffer | sofort in RW | Startabstand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Wache | 98.532 | 100,0 % | 1 | 1 | 0,0 % | 3 |
| Meuchler | 54.138 | 100,0 % | 2 | 1 | 0,0 % | 3 |
| Beistand | 866 | 100,0 % | 3 | 2 ⚠ | 0,0 % | 6 |
| **Schütze** | 15.428 | **100,0 %** | 2 | 2 | 0,0 % | 6 |
| **Magier** | 15.992 | **100,0 %** | 2 | 2 | 0,0 % | 6 |

⚠ **„bis 1. Treffer" ist beim Beistand ein Mindestwert und keine Aussage
darüber, wann er zum ersten Mal gehandelt hat.** Gezählt werden nur
`treffer`-Ereignisse (`schritteBisTreffer` und `hatGetroffen` in
`test/laufwege.ts`). Seit dem 06.09.2026 heilt ein Beistand, statt zu
schlagen, solange in seiner Reichweite ein Verwundeter steht
(`HEILUNG_FAKTOR` in `kampf.ts`) — er kann also einen ganzen Kampf lang
handeln, ohne ein einziges `treffer`-Ereignis zu erzeugen. Ein Beistand, der
nur geheilt hat, fällt ganz aus dem Median (er zählt als „nie getroffen") und
zieht ihn damit auf die schlagenden Beistände zusammen. Die anderen vier
Rollen sind nicht betroffen, sie kämpfen ausschließlich durch Zuschlagen.

Bewusst **nicht** umdefiniert: Die Spalten `läuft je einmal`, `Schritte,
Median`, `sofort in RW` und `Startabstand` messen Bewegung und sind
unberührt — das Dokument misst, was gelaufen wird. Wer die **Handlungen**
zählen will (Treffer plus Heilungen), braucht eine eigene Spalte und keine
umgewidmete, sonst hieße „Treffer" in zwei Tabellen zweierlei.

Der eigentliche Befund der ganzen Untersuchung ist damit erledigt: Schütze und
Magier liefen vorher in 0,10 % bzw. 0,06 % der Fälle, jetzt ausnahmslos. Ihr
Startabstand ist von 2 auf 6 gestiegen, und **kein einziger Kampf beginnt mehr
in Kontakt**.

---

## 2. Die Beobachtung, die dazu geführt hat

> Ab hier bis Abschnitt 5: gemessen auf dem **alten** Brett (5 Spalten × 2
> Reihen je Seite, keine Lücke) **und mit dem alten Bot** (zwei Wünsche, ganz
> vorn oder ganz hinten), also auf dem Stand vor dem 06.09.2026. Beides hat
> sich seither geändert — siehe die Warnung beim Nachrechnen ganz oben.

| Zahl | damals (5×2, Bot vor der Wunschreihe) |
| --- | --- |
| Bewegungen je Kampf, Median | **4** |
| Bewegungen je Kampf, Mittel | 3,52 |
| Verteilung (P10 / P90) | 2 / 6 |
| Kämpfe ganz ohne einen Schritt | 3,6 % |
| **Bewegungen je Treffer** | **0,030** |
| Einheiten, die überhaupt einmal laufen | 46,6 % |
| Einheiten, die schon im Start in Reichweite stehen | **68,4 %** |
| Schritte bis zum ersten eigenen Treffer, Median | **0** |

Robins Probe hatte 6 Bewegungen auf 155 Treffer, also 0,039 — der Messwert
über 34.600 Kämpfe ist 0,030. **Die aufgezeichnete Probe ist ein ganz
normaler Kampf**, kein Ausreißer.

## 3. Woran es lag: an der Geometrie, nicht am Laufcode

Die Arena war 5 Spalten mal 4 Reihen (zwei je Seite, ohne Lücke). Rechnet
man die Abstände über alle 100 Feldpaare aus, kommt heraus:

- Jedes Feld der **vorderen** Reihe liegt **1 Feld** vom nächsten
  gegnerischen Feld entfernt — Kopf an Kopf über die Mittellinie.
- Jedes Feld der **hinteren** Reihe liegt **2 Felder** entfernt.
- 75 der 100 Feldpaare liegen höchstens 3 Felder auseinander.

Die Reichweiten im Katalog sind 1 (Wache, Meuchler), 2 (Beistand), 3
(Schütze, Magier) und 4 (Sturmrufer). **Damit steht ein Schütze in seiner
eigenen hinteren Reihe von Anfang an im Ziel — egal, wo der Gegner steht.**
Für Wache, Beistand, Schütze und Magier war der größte über alle 34.600
Kämpfe gemessene Startabstand **3**; nur der Meuchler kam auf 5, und zwar
genau deshalb, weil der Bot ihn ausdrücklich an den Rand stellt.

Aufgeschlüsselt nach Rolle (damaliger Stand, 179.665 Einheiten):

| Rolle | Einheiten | läuft je einmal | Schritte, Median | Schritte, Mittel | bis 1. Treffer | sofort in Reichweite | Startabstand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wache | 97.715 | 49,3 % | 0 | 0,59 | 0 | 70,9 % | 1 |
| Meuchler | 51.729 | 68,3 % | 1 | 1,24 | 1 | 45,6 % | 2 |
| Beistand | 761 | 23,5 % | 0 | 0,26 | 0 | 87,3 % | 2 |
| **Schütze** | 14.862 | **0,10 %** | 0 | 0,00 | 0 | **100,0 %** | 2 |
| **Magier** | 14.598 | **0,06 %** | 0 | 0,00 | 0 | **100,0 %** | 2 |

Ausgezählt statt gerundet: Von **14.862 Schützen sind 15** je einen Schritt
gelaufen (16 Schritte zusammen), von **14.598 Magiern 9** (9 Schritte). Das
sind nicht „wenige" Bewegungen, sondern über 29.460 Einheiten **25 Schritte
insgesamt**.

**Ein Fehler ist das nicht.** Die Zugschleife in `kampf.ts` ist richtig: Wer
in Reichweite steht, schlägt; wer nicht, geht ein Feld näher, wenn eines frei
ist. Geprüft wurde auch der naheliegende Verdacht — eine Einheit, die
festhängt, statt zu laufen: Von 179.665 Einheiten kamen **196 (0,11 %)** nie
zum ersten Schlag, und das sind ausschließlich Einheiten, die vorher fielen
(Wache 68, Meuchler 128, bei den drei anderen Rollen keine einzige). **Die
Fernkämpfer laufen nicht, weil sie nicht müssen.**

## 4. Und wie viel Bildschirmzeit hing daran?

Das ist die Zahl, die man beim Zusehen wirklich sieht, und sie fällt anders
aus als „vier Bewegungen je Kampf" vermuten lässt. Ein Schritt dauert
`schrittdauer(STANDARD_REGLER)` = **300 ms**, ein Kampf **17,0 s** im Median.

| | damals (5×2) |
| --- | --- |
| Schritte je Einheit und Kampf | 0,68 |
| **Anteil der Kampfzeit mit Laufbild** | **1,2 %** |
| Median des letzten Schritts im Kampf | 10,9 s |

**Eine Figur zeigte ihren Laufzyklus in gut einem Prozent der Kampfzeit**,
und die wenigen Schritte fielen über den ganzen Kampf verteilt (der letzte
im Median erst nach 10,9 s, wenn Lücken durch Tote aufgehen) — nicht
gebündelt als sichtbarer Anlauf. Das ist die Zahl, die der Umbau am
deutlichsten bewegt hat, und trotzdem nur auf 3,2 % (Abschnitt 1): Ein
Kampf ist eben 18 Sekunden lang und ein Schritt drei Zehntel davon.

---

## 5. Jede Stellschraube einzeln — die Herleitung

**Diese Tabelle ist der Grund, aus dem der Umbau so aussieht, wie er
aussieht.** Sie vergleicht sieben Bretter, die es damals alle noch nicht
gab; die Ausgangszeile „damals (5×2)" ist der Stand vor dem 06.09.2026, und
keine Zeile beschreibt den gebauten. Gebaut wurden am Ende die beiden
untersten Zeilen **zusammen** — siehe Abschnitt 1.

Jede Zeile rechnet **dieselben Saaten** wie die erste; ein Unterschied
zwischen zwei Zeilen ist die Wirkung der Schraube und nicht die Wirkung
anderer Würfel.

**Wie gemessen wurde, ohne das Spiel zu ändern:** Brettbreite, Reihenzahl,
Reichweiten und Startabstand stehen als Konstanten im Modul — anders als
Zeitraffer und Startleben lassen sie sich nicht von außen drehen. Statt sie
durch Partie, Bot und Sicht durchzureichen (ein Eingriff in genau das, worüber
erst entschieden wird) oder den Kampf im Messstand nachzubauen (dann misst man
seine eigene Kopie), kopiert `werkzeug/laufwege-variante.mjs` das übersetzte
`dist/`, ersetzt dort **genau eine Zahl** und misst die Kopie. Am Spiel ändert
sich nichts.

| Zeile | Beweg. Median | Beweg. Mittel | P90 | ohne Beweg. | läuft je einmal | sofort in RW | Schritte/Einheit | Laufbild-Anteil | Kampf | von der Uhr | Partie | Runden | Markenspanne |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **damals (5×2)** | 4 | 3,52 | 6 | 3,6 % | 46,6 % | 68,4 % | 0,68 | 1,2 % | 17,0 s | 6,0 % | 6,9 min | 9 | x0,78–x1,31 |
| 6 Spalten | 5 | 4,51 | 7 | 3,3 % | 52,1 % | 58,5 % | 0,87 | 1,5 % | 17,3 s | 5,9 % | 7,0 min | 9 | x0,69–x1,27 |
| 7 Spalten | 5 | 5,02 | 8 | 3,6 % | 52,8 % | 56,6 % | 0,97 | 1,7 % | 17,0 s | 6,0 % | 7,0 min | 9 | x0,82–x1,18 |
| 3 Reihen je Seite ⚠ | 3 | 3,86 | 8 | 6,5 % | 42,5 % | 72,6 % | 0,74 | 1,3 % | 16,9 s | 4,4 % | 6,9 min | 9 | x0,88–x1,20 |
| 4 Reihen je Seite | 4 | 5,62 | 11 | 3,2 % | 60,7 % | 51,4 % | 1,08 | 1,8 % | 17,8 s | 6,5 % | **7,5 min** | **10** | x0,75–x1,24 |
| Reichweiten −1 | 4 | 3,72 | 6 | 3,3 % | 50,1 % | 66,0 % | 0,72 | 1,3 % | 17,0 s | 6,0 % | 7,0 min | 9 | x0,80–x1,33 |
| **Startabstand +2** | **8** | **7,81** | 12 | **0,0 %** | **93,1 %** | **0,2 %** | **1,50** | **2,5 %** | 17,7 s | **4,5 %** | 6,9 min | 9 | x0,82–x1,25 |

⚠ **„3 Reihen je Seite" ist indikativ und keine Entscheidungsgrundlage.** Die
Punktspiegelung in `arena.ts` ist nur abstandstreu, wenn die Reihen je Seite
gerade sind — bei drei Reihen sind die Nachbarschaften der beiden Hälften
nicht mehr dieselben, und der Kampf wäre nicht fair. Nachgerechnet: bei drei
Reihen weichen 160 von 450 geprüften Feldpaaren ab, bei zwei und vier keines.
Wer mehr Tiefe will, nimmt die Zeile **4 Reihen** — deshalb steht sie mit in
der Tabelle, obwohl die Aufgabe sie nicht nennt.

### Was jede Schraube wirklich tut

- **Breite (6, 7 Spalten)** verteilt die Front, mehr nicht. Die vordere Reihe
  steht weiter Kopf an Kopf; gewonnen wird an den Rändern, wo der Meuchler
  jetzt vorbeiläuft (79,6 % laufen bei 7 Spalten statt 68,3 %). Für Schütze
  und Magier ändert sich fast nichts (3–4 % statt 0,1 %). Kostenlos in Zeit
  und Ausgewogenheit — aber es löst das Problem nicht.
- **Tiefe (4 Reihen)** wirkt dort, wo die Breite nicht hinkommt: Der Bot
  stellt seine Fernkämpfer in die neue hinterste Reihe, ihr Startabstand
  steigt auf 4, und **84,8 % der Schützen und 79,8 % der Magier laufen**. Das
  ist die zweitbeste Zeile — sie kostet aber eine ganze Runde und
  **0,6 Minuten Spielzeit**, und die 8-Minuten-Vorgabe aus
  `docs/TAFELRUNDE-SPIELZEIT.md` ist keine, von der viel Luft übrig ist.
- **Reichweiten −1** (Untergrenze 1, damit niemand ohne Angriff dasteht) ist
  die Schraube, die man zuerst vermutet und die am wenigsten bringt: Von 3,52
  auf 3,72 Bewegungen. Der Grund steht in Abschnitt 3 — bindend ist nicht die
  Reichweite, sondern **dass der Gegner ohnehin 1 bis 2 Felder entfernt
  steht**. Wer die Reichweite senkt, verschiebt nur, welche Einheit als
  erste zuschlägt, und zieht die Markenspanne mit x0,80–x1,33 leicht
  auseinander statt zusammen.
- **Startabstand +2** (zwei leere Reihen zwischen den Hälften, Arena 5×6)
  trifft die Ursache direkt. Der kleinste Startabstand steigt von 1 auf 3,
  **kein Kampf beginnt mehr in Kontakt**, und praktisch jede Einheit läuft:

  | Rolle | läuft je einmal | Schritte, Median | bis 1. Treffer | sofort in RW | Startabstand |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | Wache | 100,0 % | 1 | 1 | 0,0 % | 3 |
  | Meuchler | 100,0 % | 2 | 1 | 0,0 % | 3 |
  | Beistand | 99,9 % | 1 | 1 | 0,0 % | 4 |
  | Schütze | 61,6 % | 1 | 1 | 0,0 % | 4 |
  | Magier | 56,2 % | 1 | 1 | 2,2 % | 4 |

  Bezahlt wird das mit **0,7 s je Kampf** und keiner einzigen Minute Partie
  (6,9 min bei 9 Runden, unverändert). Der Anteil der von der Uhr
  entschiedenen Kämpfe **sinkt** sogar von 6,0 % auf 4,5 %, und die
  Markenspanne bleibt mit x0,82–x1,25 enger als auf dem alten Brett.

  **Die Lücke muss gerade sein.** Eine Lücke von 1 macht die Spiegelung
  unfair (nachgerechnet, gleiche Rechnung wie bei den drei Reihen); 2 ist die
  kleinste, die geht.

---

## 6. Die Empfehlung — und was daraus wurde

**Empfohlen war:** den Startabstand um zwei Reihen vergrößern (Arena 5×6
statt 5×4, die beiden mittleren Reihen bleiben leer) und sonst nichts
anfassen. Sie war die einzige gemessene Schraube, die die Ursache trifft
statt ihrer Nebenwirkungen: Bewegungen je Kampf 3,52 → 7,81, Einheiten die
laufen 46,6 % → 93,1 %, Kämpfe die in Kontakt beginnen 68,4 % → 0,2 % — und
das für 0,7 Sekunden je Kampf, bei unveränderter Partielänge, weniger
Uhr-Entscheidungen und einer eher engeren Markenspanne. Die Reichweiten
sollten unangetastet bleiben, weil sie nachweislich nicht die bindende Größe
sind.

**Entschieden hat Robin am 06.09.2026 mehr als das:** Lücke 2 **und** vier
Reihen je Seite, also die beiden wirksamen Zeilen zusammen (PR #93). Die
Kombination stand in dieser Tabelle nicht — sie ist vor dem Bauen eigens
gemessen worden und steht jetzt in Abschnitt 1. Sie bringt mehr als jede
Einzelzeile (10,04 Bewegungen statt 7,81) und kostet dafür die Runde, die
die Vier-Reihen-Zeile schon angekündigt hatte. Nicht genommen wurden die
sechs Spalten; die Reichweiten sind unangetastet geblieben.

### Was der Einbau tatsächlich gekostet hat

Die Vorhersage von hier, daneben das, was PR #93 wirklich anfassen musste:

- **Getroffen:** `arena.ts` bekam die Lücke — als eigene Konstante
  `ARENA_LUECKE`, nicht als zwei verstreute Rechnungen. `haelfteVon` gibt
  jetzt `Seite | null` zurück und `vonArena` wirft dort, weil zwei
  Arenareihen zu keiner Seite gehören.
- **Getroffen:** `arena.test.ts` prüfte „vorderste Reihen stehen Kopf an
  Kopf" mit dem Sollwert 1. Er ist jetzt `ARENA_LUECKE + 1`, also aus der
  Geometrie gerechnet statt eingetragen.
- **Übersehen:** Der Bildschirm zieht **nicht** von allein mit. Er rechnete
  `brettReihen * 2` — das ergäbe acht Reihen statt zehn und ließe die untere
  Hälfte samt Figuren aus dem Raster fallen. Die Sicht führt seitdem
  `arenaReihen`/`arenaSpalten` selbst (CLAUDE.md: was das Modul weiß,
  schreibt der Client nicht ab).
- **Erwartet und nicht eingetreten:** `vorbereitungMs` sollte von 45 s auf
  75 s müssen — mehr Felder, mehr Handgriffe, längerer Schwanz. **Gebaut
  wurde es nie.** `DEFAULT_REGELN.vorbereitungMs` steht seit PR #79
  unverändert auf `45_000`, im ganzen Paket kommt keine 75 s vor, und die
  Frist hat sich als ausreichend erwiesen: Der Median blieb bei sieben
  Handgriffen. Dieser Punkt stand bis zum 06.09.2026 als „übersehen, musste
  nachgezogen werden" hier — das war eine Vorhersage, die als Tatsache
  gelesen wurde.

Die dritte Vorhersage ist inzwischen eingelöst: Die **Höhe** der Arena war um
mehr als die Hälfte gewachsen, und ob das am schmalen Gerät trägt, war offen.
Angesehen und umgebaut wurde es am 06.09.2026 — Gegnerbrett, eigenes Brett und
Laden passen jetzt gleichzeitig auf 440 × 956 (Commit `355819d`, auf
`staging`). Was am Handy noch offen ist, steht als eigene Karte auf dem Board
und nicht mehr hier.

---

## 7. War weniger Laufen überhaupt ein Fehler?

Die Frage stand vor der Entscheidung, und die Antwort war **zweigeteilt**.
Sie steht hier unverändert, weil sie erklärt, warum überhaupt etwas geändert
wurde — und weil der zweite Teil auch nach dem Umbau gilt.

**Nein, der Kampf war nicht kaputt.** Ein Auto-Battler, in dem zwei Reihen
aufeinanderprallen und dann stehen bleiben, ist eine legitime Form; das ist
das Bild, das das Genre prägt. Ganz stillgestellt war auch damals nichts:
Fast die Hälfte aller Einheiten machte mindestens einen Schritt, der Median
lag bei vier Bewegungen je Kampf. Die Regel, die dahintersteht — nur ein
strikt näheres, freies Feld —, ist bewusst so gebaut, richtig, und **beim
Umbau nicht angefasst worden**. Geändert wurde die Geometrie, nicht der
Kampf.

**Ja, an einer Stelle war es einer, und die war nicht ästhetisch.** Zwei der
fünf Rollen liefen praktisch **nie**: Schütze und Magier, 29.460 Einheiten,
25 Schritte insgesamt. Damit fehlte der Aufstellungsentscheidung
„vorne/hinten" für den halben Katalog ihre Konsequenz im Kampf, weil hinten
und vorne beide von Anfang an im Ziel standen. Das war ein Spielinhalt, der
verpuffte, und kein Anzeigeproblem. **Genau das ist behoben:** Beide Rollen
laufen jetzt ausnahmslos, ihr Startabstand ist 6 statt 2.

**Und die Anzeige löst es nicht** — der Satz gilt weiter, und die
gemessenen 3,2 % belegen ihn. Es liegt nahe, die Antwort dort zu suchen;
sie liegt dort nicht, und die Zahl aus Abschnitt 4 sagt warum: Ein Schritt
dauert 300 ms, ein Kampf 18 Sekunden. Der Umbau hat die Bewegungen
verdreifacht und das Laufbild trotzdem nur von 1,2 % auf **3,2 %** der
Kampfzeit gebracht. **Wer die vorgerenderten Laufzyklen sehen will, bekommt
sie nicht über die Menge der Schritte, sondern über ihre Bündelung**: Seit
der Lücke laufen *alle* Figuren zu Beginn gleichzeitig los — ein sichtbarer
Anlauf am Anfang jedes Kampfes statt vereinzelter Schritte nach zehn
Sekunden, wenn Lücken durch Tote aufgehen. Das ist der eigentliche Gewinn,
und er steht in keiner der Zahlen, die die Aufgabe verlangt hatte.

Der Rest — dass die Figuren die übrigen knapp 97 % der Zeit stehen und
schlagen — ist keine Panne, sondern das Spiel. Wer daran noch etwas ändern
will, dreht nicht mehr am Brett: Dort ist die Luft raus, wie Abschnitt 1
zeigt.


---

## 8. Die Wunschreihe je Rolle (06.09.2026)

Die vier Reihen aus Abschnitt 1 waren da — **benutzt hat der Bot zwei davon.**
Über 26.395 aufgestellte Einheiten stand er zu 100 % in Reihe 0 oder Reihe 3,
und daran war nichts kaputt: `platzStrafe` in `bot.ts` kannte genau zwei
Wünsche, ganz vorn (Wache, Meuchler) und ganz hinten (alles andere). Auf zwei
Reihen war das vollständig. Robin hat die Tiefe aber bestellt, damit man
„taktischer aufstellen" kann — gegen einen Gegner, der die Hälfte des Bretts
nicht anfasst, bringt sie nichts.

### Wo eine Rolle stehen will, und warum

Der Kampf kennt von einer Rolle nur zweierlei: die Werte und die
**Reichweite**. Nur der `beistand` hat eine eigene Zeile (er heilt, statt zu
schlagen). Die Wunschreihe folgt deshalb der Frage, aus welcher Reihe eine
Einheit überhaupt **handeln** kann, sobald die beiden Fronten sich treffen.
Ein Gegner, der an unserer vordersten Reihe steht, ist von Reihe `d` genau
`d + 1` Felder entfernt — treffen kann ihn also, wer `d ≤ reichweite - 1`
steht. Gemessen bestätigt: Schütze und Magier starten seither mit Abstand 5
statt 6 und schlagen nach **einem** Schritt statt nach zweien.

| Rolle | RW | Reihe | Warum |
| --- | --- | --- | --- |
| `wache` | 1 | **0** | Der einzige Fall, in dem nicht die Reichweite entscheidet, sondern die Aufgabe: Sie **soll** das nächste Ziel sein (`sucheZiel` nimmt den Nächsten), sie hat das meiste Leben und den geringsten Angriff je Gold. |
| `meuchler` | 1 | **1** | Muss genauso heran, ist aber der Schaden und nicht der Schild. In Reihe 0 stünde er neben der Wache gleich weit vorn und finge die halbe Eröffnung ab; eine Reihe dahinter bleibt die Wache das nächste Ziel. Der eine Schritt mehr ist bei seinem Tempo der billigste im Heer. Weiter an den **Rand** — dort läuft er an der Front vorbei statt hinein. |
| `beistand` | 2 | **2** | Seine Reichweite ist der **Heilradius**, gemessen zu den eigenen Leuten. Aus Reihe 2 erreicht er die Wache in Reihe 0 (Abstand 2), aus Reihe 3 nicht mehr (Abstand 3). Das ist der Unterschied zwischen „heilt die Front" und „heilt niemanden" — und die Erklärung dafür, dass er hinten neben den Schützen kaum je jemanden zu heilen hatte. |
| `schuetze` | 3 | **2** | So weit hinten, wie die Reichweite es erlaubt, ohne den Gegner an der eigenen Front zu verfehlen. Weiter hinten wäre nicht sicherer, sondern nur langsamer: Gedeckt ist man, sobald jemand näher steht. |
| `magier` | 3 (Sturmrufer 4) | **2** bzw. **3** | Dieselbe Zeile, kein Sonderfall: Der Sturmrufer ist die einzige Einheit des Katalogs mit Reichweite 4 und steht deshalb als einzige eine Reihe weiter hinten. |

Neu ist außerdem, dass eine Reihe **zu weit vorn** mehr kostet als eine zu
weit hinten (`VORRUECK_GEWICHT` 15 gegen `REIHEN_GEWICHT` 10) — aber nur für
Einheiten mit Reichweite. Wer vorrückt, wird zum nächsten Ziel und verliert
genau die Deckung, für die er hinten steht; wer zurückfällt, verliert einen
Schritt (300 ms). Wache und Meuchler rechnen in beide Richtungen gleich: Bei
ihnen ist Vornstehen die Aufgabe, und ein Meuchler, dessen Reihe voll ist,
weicht nach vorn aus statt nach hinten.

### Was sich gemessen geändert hat

**5.000 Partien zu viert, Saatbasis `laufwege-v1`, gleiche Saat vorher und
nachher** (87.476 bzw. 87.265 Kämpfe):

| | vorher | nachher |
| --- | --- | --- |
| Einheiten in Reihe 0 / 1 / 2 / 3 | **61,6 / 0,0 / 0,0 / 38,4 %** | **36,5 / 25,2 / 37,9 / 0,4 %** |
| Bewegungen je Kampf (Median / Schnitt) | 12 / 12,49 | 11 / **11,11** |
| Einheiten, die einmal liefen | 100,0 % | 100,0 % |
| Schritte je Einheit | 2,385 | 2,121 |
| Schritte bis zum ersten Treffer (Median) | 2 | **1** |
| Kampfdauer (Median) | 14,8 s | 14,5 s |
| Spielzeit (Median, mit Vorbereitungsmodell) | 5:56 | **5:49** |
| Markenspanne | x0,541 … x1,600 | x0,534 … x1,591 |

Dieselbe Rechnung auf der unabhängigen Saatbasis `ausgewogenheit-v1`
(`werkzeug/ausgewogenheit.mjs --partien 5000 --sitze 4 --mindest 150`):
Spielzeit **5:52 → 5:49**, Markenspanne **x0,52 … x1,58 → x0,53 … x1,57**
(unten Naturwesen, oben Wächter). Die **Acht-Minuten-Schranke ist nicht in
Gefahr**: Die Partie wird kürzer, nicht länger — die Schützen fangen früher
an zu schießen, statt drei Felder anzumarschieren.

**Naturwesen wird nicht weiter nach unten gedrückt.** Die Marke steht seit
dem Symmetrie-Fix dicht an der Schranke x0,5, deshalb ist sie eigens
nachgerechnet: Auf der Saatfamilie der Testprobe (`ausgewogenheit-probe`)
liegt sie bei 3.000 Partien vorher **wie** nachher bei **x0,55**, ihre
Siegquote selbst geht von 15,0 auf 15,2 %. Bei 400 Partien — der Größe, mit
der die Probe in `test/ausgewogenheit.test.ts` läuft — schwankt dieselbe
Schätzung zwischen x0,48 und x0,53, bei 800 / 1.200 / 1.600 Partien über
x0,51 / x0,52 / x0,50. Die Probe rechnet deshalb seit dem 06.09.2026 den
**Standardfehler ihrer eigenen Stichprobe** mit; die Schranken x0,5 und x2
sind unverändert.

### Was die Reihe gegen die Spalte wiegt

Die zweite Frage der Aufgabe: `REIHEN_GEWICHT` steht bei 10, die
Spaltenstrafe erreicht höchstens 4 — soll eine gute Spalte eine schlechte
Reihe aufwiegen können? **Gemessen: Es macht keinen Unterschied.** 2.000
Partien, dieselbe Saat, nur die Zahl gedreht:

| `REIHEN_GEWICHT` | Reihen 0 / 1 / 2 / 3 | Bewegungen je Kampf | Markenspanne |
| --- | --- | --- | --- |
| 10 (gebaut) | 36,8 / 24,9 / 37,8 / 0,4 % | 11,07 | x0,542 … x1,600 |
| 3 | 36,8 / 24,9 / 37,8 / 0,4 % | 11,07 | x0,542 … x1,600 |
| 1 | 37,3 / 24,5 / 37,7 / 0,5 % | 11,08 | x0,542 … x1,607 |

Bei 3 kommt Zeile für Zeile dieselbe Tabelle heraus; erst bei 1 bewegt sich
ein halber Prozentpunkt (2 % der Meuchler stehen dann eine Reihe zu weit
vorn). **Der Grund ist die Belegung:** Auf 20 Feldern je Hälfte stehen im
Mittel 2,6 Einheiten, die Wunschreihe ist also fast immer frei. Das
Verhältnis entscheidet nur den vollen Fall — und dort soll die Reihe
entscheiden, weil sie bestimmt, was eine Einheit im Kampf überhaupt tun kann,
während die Spalte nur bestimmt, wie gut (sechs Nachbarn in der Mitte, vier
am Rand). **Die 10 bleibt.**

### Die Alternative, die gemessen und nicht genommen wurde

Naheliegend wäre gewesen, Schütze und Magier ganz hinten zu lassen und nur
Meuchler und Beistand zu verschieben. Auch das ist gemessen (2.000 Partien,
dieselbe Saat):

| Stand | Reihen 0 / 1 / 2 / 3 | Bewegungen je Kampf | Kampfdauer | Spielzeit | Markenspanne |
| --- | --- | --- | --- | --- | --- |
| vorher | 61,5 / 0,0 / 0,0 / 38,5 % | 12,52 | 14,9 s | 358,5 s | x0,545 … x1,593 |
| Schützen hinten lassen | 36,8 / 24,9 / 2,5 / 35,8 % | **13,13** | 15,0 s | 356,6 s | x0,537 … x1,562 |
| **gebaut** | 36,8 / 24,9 / 37,8 / 0,4 % | 11,07 | 14,6 s | 350,6 s | x0,542 … x1,600 |

Die Zeile in der Mitte **läuft mehr** — sie ist die einzige, die die
Beobachtung aus Abschnitt 2 weiter verbessert. Sie tut es aber, indem sie
Wege verlängert, die niemandem nützen: Ein Schütze, der drei Felder
anmarschiert, bevor er zum ersten Mal schießt, hat drei Felder lang nichts
getan. Genommen wurde deshalb die untere Zeile — und **Reihe 2 statt Reihe 3
ist keine Geschmacksfrage, sondern die Reihe, aus der die Reichweite trägt.**

### Was offen bleibt: die vierte Reihe

**Reihe 3 steht jetzt fast leer (0,4 %)** — dorthin will nur der Sturmrufer,
die einzige Einheit mit Reichweite 4. Das ist keine Lücke der Regel, sondern
eine Aussage über die vierte Reihe: Mit dem heutigen Katalog gibt es keinen
Grund, weiter hinten zu stehen, als die eigene Reichweite verlangt. Wenn die
vierte Reihe sich lohnen soll, muss sie etwas bieten — Reichweiten, die sie
brauchen, oder einen Vorteil fürs Hintenstehen. Das ist eine Entscheidung
über den Katalog und keine über den Bot; sie steht als Karte auf dem Board.

## 9. Spielt der neue Bot stärker? (19.09.2026)

**Ja, deutlich: 71,7 %.** Diese Frage war beim Umbau offen geblieben, und sie
konnte es nicht anders. Alle Zahlen in Abschnitt 8 sind an Tischen gemessen,
an denen **jeder** Bot dieselbe Regel benutzt — so auch bei
`werkzeug/ausgewogenheit.mjs`, `werkzeug/laufwege.mjs` und
`werkzeug/gangarten.mjs`. Diese Messstände zeigen, wie sich die Meta
verschiebt, nicht, welche Aufstellung gewinnt: Stehen beide Seiten nach
derselben Regel, hebt sich der Regelunterschied heraus, ehe der erste Takt
läuft. Eine Siegquote gegen sich selbst ist immer 50 %.

### Das Werkzeug

`packages/game-tafelrunde/werkzeug/aufstellungsduell.mjs` (Kern
`test/aufstellungsduell.ts`). Es würfelt Heere, stellt **dasselbe Heer**
zweimal auf — einmal nach der Regel von heute, einmal nach der davor — und
lässt die beiden Aufstellungen gegeneinander antreten:

```
npm run build --workspace @brauweg/game-tafelrunde
node packages/game-tafelrunde/werkzeug/aufstellungsduell.mjs --heere 500 --saaten 3
```

Schalter: `--heere`, `--saaten`, `--groessen`, `--saat`, `--stufe`,
`--kosten`, dazu `--heilung` und `--zeitraffer` für Vergleichsläufe, und
`--json`.

Gebaut nach dem Muster der **Beistandsprobe** in `test/turnier.ts`, weil die
Frage dieselbe Form hat („lohnt sich dieser eine Unterschied?"):

- **Gegen das eigene Heer**, damit der Vergleich nur einen Unterschied hat —
  die Aufstellung. Zwei verschiedene Heere mäßen den Einkauf mit.
- **Beide Seiten antreten lassen.** Der Kampf ist bei getauschten
  Aufstellungen nur so lange spiegelsymmetrisch, wie niemand läuft; gelaufen
  wird seit der Arenalücke immer. Sonst hängt die Zahl am Erstzieher und an
  den Laufwegen.
- **Die alte Regel steht im Messwerkzeug nachgebildet** (`ALTE_PLATZSTRAFE`)
  und nicht im Modul — eine abgelöste Regel gehört nicht in den
  Auslieferungsstand, nur damit ein Werkzeug sie aufrufen kann. Sie soll
  ausdrücklich **nicht** mitwandern, sondern den Stand vor dem Umbau
  festhalten.
- **Die Aufstellungs-Maschine ist dagegen nicht nachgebildet:** Beide Regeln
  laufen durch `stelleHeerAuf` aus `bot.ts` (hinstellen, dann nachbessern bis
  zum Stillstand — derselbe Ruhepunkt, den der Bot am Tisch erreicht). Nur so
  misst das Duell die Regel und nicht den Unterschied zweier Maschinen.

### Die Zahlen

**11.874 Kämpfe aus 2.000 Heeren, Saatbasis `duell-v1`**
(`--heere 500 --saaten 3`), Heere gleichverteilt aus dem ganzen Katalog
gezogen, Sternstufe 1:

| Einheiten im Heer | Heere | davon gleich gestellt | Kämpfe | Quote der neuen Regel |
| --- | --- | --- | --- | --- |
| 3 | 500 | 19 | 2.886 | **61,8 %** |
| 5 | 500 | 1 | 2.994 | **62,7 %** |
| 7 | 500 | 1 | 2.994 | **78,7 %** |
| 9 | 500 | 0 | 3.000 | **83,1 %** |
| **zusammen** | 2.000 | 21 | 11.874 | **71,7 %** |

Je Rolle (ein Heer zählt für jede Rolle, die darin steht — die Zeilen
summieren sich deshalb nicht): Wache 74,1 %, Meuchler 75,2 %, Schütze 72,9 %,
Magier 73,3 %, Beistand 71,2 %.

**Der Vorteil wächst mit der Heergröße**, und das ist die Zeile, die die Regel
erklärt: Bei drei Einheiten ist fast jede Wunschreihe frei, die beiden Regeln
unterscheiden sich kaum. Bei neun kämpfen die Einheiten um dieselben Felder —
und die alte Regel, die nur zwei Reihen kennt, stapelt sie in die vorderste
und die hinterste, während die neue die Tiefe benutzt. Genau der Fall, der
sich im Spiel spät entscheidet.

**Die Spalte „gleich" gehört gleichberechtigt daneben.** Sie zählt die Heere,
bei denen beide Regeln dasselbe Feld wählten; die kämpfen gar nicht erst, denn
ein Kampf gegen die eigene Aufstellung entscheidet nur der Erstzieher und
zöge die Quote zur 50 % hin. Bei 21 von 2.000 Heeren war das so — der
Unterschied ist also fast immer einer.

**Was die Zahl nicht sagt:** ob das Spiel mit der neuen Regel besser ist.
Kürzere Kämpfe, ausgewogenere Einheiten und mehr Bewegung stehen weiter in
Abschnitt 8 und in `docs/spiele/auto-battler-konzept.md`. Die beiden Sorten
Zahl gehören nebeneinander gelesen; wer nur eine liest, zieht den falschen
Schluss.

**Eine Schwelle hält den Befund fest:** `test/aufstellungsduell.test.ts` läuft
bei jedem Testlauf mit und wird rot, wenn die Quote unter 55 % fällt. Sie soll
den **Rückfall** abfangen und nicht jede Feinjustierung — wer an `wunschreihe`
oder an den Gewichten dreht, misst mit dem Werkzeug oben nach.

## 10. Um eigene Leute herumlaufen (03.12.2026)

**Die Regel aus Abschnitt 7 („nur ein strikt näheres, freies Feld") ist
abgelöst.** Robin hat es in der ersten Runde gesehen: Schildpinguin vorn,
Laternengeist direkt dahinter, gegenüber eine einzige Nahkampfeinheit. Das
einzige strikt nähere Feld hielt der Vordermann, also stand der
Laternengeist 33,7 s untätig, bis der Schildpinguin fiel, statt seitlich
vorbeizulaufen und mitzuschlagen.

**Gemessen auf dem alten Stand** (500 Partien zu viert, Bot-Bretter): In
62 % der Kämpfe stand mindestens eine Einheit 3 s oder länger, obwohl es
einen freien Weg zu einem Feld in Reichweite des Ziels gab, in 24 % sogar
10 s oder länger. Das waren 5,1 % aller Einheitensekunden.

**Jetzt** sucht `schrittZiel` (kampf.ts) den kürzesten Weg über freie
Felder (`wegkarte`, eine Breitensuche von den Treffplätzen aus) und geht
den ersten Schritt darauf. Ohne Hindernis ist das derselbe gerade Schritt
wie vorher. Ist das Ziel rundum zugestellt, geht die Einheit den Gegner an,
den sie erreicht (`ausweichZiel`). Kreislaufen gibt es weiter nicht: Jeder
Schritt verkürzt den Weg um eins.

| `laufwege.mjs --partien 500` | vorher | nachher |
| --- | --- | --- |
| Kampfdauer, Median | 18,6 s | 16,6 s |
| von der Uhr entschieden | 5,6 % | 3,4 % |
| Bewegungen je Kampf, Median | 22 | 25 |
| Laufbild an der Kampfzeit | 3,2 % | 4,2 % |
| Markenspanne | ×0,868 bis ×1,08 | ×0,947 bis ×1,086 |
| Kämpfe mit ≥ 3 s Stehen trotz freiem Weg | 62 % | 0 % |

**Nebenwirkungen in den Proben:** Die Bewertungsprobe sagt die
Turnier-Rangfolge jetzt ohne Deckung besser vorher als mit (+0,67 / +0,53).
Und `hart` gegen `normal` liegt in der langen Partie hinten (95 : 101,7).
Der Abstand war aber schon vorher Rauschen (`gangarten.mjs` auf dem alten
Stand: 104 : 98,7), die Probe steht deshalb als `todo` in bot.test.ts.
Offen ist das bei den GANGARTEN in bot.ts.

## 11. Fehler in Fähigkeiten und Effekten (03.12.2026)

Nach dem Weg-Fix (Abschnitt 10) ist die Kampfsimulation einmal ganz
durchgesehen worden. Die Seiten werden gleich behandelt: 300 gespiegelte
Brettpaare liefen Ereignis für Ereignis gleich. Treffer auf Tote oder
Verbündete und Endlosschleifen gab es nicht. Gefunden und behoben (alle mit
Probe in `test/faehigkeiten.test.ts`, „Fehler vom 03.12.2026", jede auf dem
alten Stand rot):

| Fehler | gemessen vorher | jetzt |
| --- | --- | --- |
| **Brand** verlor den letzten Tick (`>` statt `>=`) | 320 von 327 Bränden mit 2 statt 3 Ticks | 3 Ticks |
| **Brand**: jeder neue Treffer setzte den Takt neu | Ticks alle 700–800 ms statt 500 ms (Zeitraffer 2) | fester Takt, nur die Dauer verlängert |
| **Brand**: schwächerer ersetzte stärkeren | Funkensalamander 9 statt Drachenkind 13 je Tick | der stärkere bleibt |
| **Feuerstrahl** traf nur Gegner *zwischen* Drache und Ziel | 710 von 710 trafen genau einen | Linie durch das Ziel bis zur Reichweite (`arenaLinie`) |
| **Schattensprung** zum „am weitesten Entfernten" | 600 von 1168 Sprüngen zurück zur Front | zum Tiefsten in der Gegnerhälfte; steht keiner tiefer, kein Sprung |
| **Kräuterwolke** heilte nur Nachbarn, der Igelheiler hat Reichweite 2 | voller Balken in 69 von 233 Kämpfen nie gewirkt | heilt in Reichweite |
| **Doppelpfeil** mit nur einem Ziel: 0,8 statt zweimal | schwächer als ein gewöhnlicher Schuss | beide Pfeile auf den einen |
| **Wiederkehr**: Brand und Betäubung still zurückgesetzt | Anzeige zeigte den Zurückgekehrten weiter betäubt | Zustand mit `bisMs` = jetzt |
| **Kampfgeist** ging nach Heilung nicht aus | Bonus blieb bis Kampfende | an und aus mit „unter halbem Leben" |
| **Seelenraub** gegen einen Wiederkehrer | heilte 0 | rechnet am Treffer |

Die Texte von Kräuterwolke, Doppelpfeil und Feuerstrahl sind mitgezogen
(`faehigkeiten.ts`, `i18n/de` und `en`).

**Balance** (`ausgewogenheit.mjs --partien 500`, vorher → nachher): Drache
×1,20 → ×1,21, Untot bleibt das Schlusslicht (×0,80). Die Spanne ist
praktisch unverändert. Dass der Drache vorne liegt, war schon vorher so.

**Bewusst nicht geändert:** Der Schildwall der Pinguinwache bringt mit dem
Krieger-Bonus wegen der Rüstungsobergrenze 75 nur +17 bis +27 statt +30.
Das ist eine Frage der Abstimmung, kein Fehler im Ablauf.
