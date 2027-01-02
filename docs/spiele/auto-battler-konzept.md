# Auto-Battler mit Merge-Mechanik — Konzept für ein neuntes Spiel

Vorlage ist ein ausführlicher Entwurf von Robin (04.09.2026), inspiriert vom
Genre „Auto Chess / Merge Tactics". Eigenständiges Konzept mit eigenen Namen
und Grafiken — **keine** Assets, Figuren oder Markennamen von Supercell oder
aus Clash Royale.

---

## Zuerst: was aus der Vorlage NICHT gilt

Der Entwurf empfahl einen eigenen Technik-Stapel — React, PixiJS, Colyseus,
Socket.io, ein eigenes Monorepo mit `/apps/client` und `/apps/server`. **Davon
gilt hier nichts.** Brauweg ist bereits eine Plattform mit acht Spielen, einem
Server, einer Lobby und einem Client. Ein neues Spiel ist hier ein **Paket**,
kein Projekt.

Wer den Entwurf liest, überspringt seine Abschnitte 3 (Tech-Stack) und 4
(Projektstruktur) vollständig. Alles andere — Mechanik, Datenmodelle,
Balancing, Bildschirme, Phasen — ist die Vorgabe.

Was stattdessen gilt, steht in `packages/game-api/src/index.ts`:

1. Ein Spielmodul ist eine **reine Logikbibliothek**. Kein Netzwerk, keine
   Datenbank, keine Uhr, kein Zufall außer dem übergebenen Seed. Gleicher
   Zustand plus gleiche Aktion ergibt immer dasselbe Ergebnis.
2. Sichtbarkeit entsteht **ausschließlich in `viewFor`**. Der Client bekommt
   nie den vollen Zustand und blendet nichts selbst aus.
3. Trophäen sind **nicht** Teil des Moduls. Es liefert Platzierungen, die
   Plattform rechnet die Wertung — deshalb gilt dieselbe Rangliste über alle
   Spiele.
4. Der Regelsatz enthält **niemals** Einsatz, Topf oder Preise.

Der erste Grundsatz trifft sich glücklich mit der Vorlage: Sie verlangt
ohnehin eine deterministische Kampfsimulation („gleicher Seed = gleiches
Ergebnis"), damit der Client nur abspielt. Genau so ist die Plattform gebaut.

---

## Das Spiel

Rundenbasiert, acht Spieler in einer Lobby. Die Kämpfe laufen **automatisch**
ab; entschieden wird zwischen den Runden.

### Spielfeld

Hexagonales Raster, versetzt. Die eigene Hälfte zum Platzieren hat **4 Reihen
zu 5 Spalten**; das gegnerische Brett wird für die Vorschau gespiegelt.
Unterhalb eine Reservebank mit 5–9 Plätzen.

Im Kampf werden beide Hälften zu einer Arena von **5 × 10** zusammengelegt —
vier Reihen je Seite und **zwei leere Reihen dazwischen**. Das Konzept nannte
ursprünglich vier Reihen für die ganze Arena; geändert am 06.09.2026, nachdem
gemessen war, dass 68,4 % der Einheiten dort schon im ersten Takt in
Reichweite standen und Schützen und Magier praktisch nie liefen
(`docs/TAFELRUNDE-LAUFWEGE.md`). Seither läuft jede Einheit mindestens einen
Schritt.

### Einheiten und Verschmelzen

Einheiten haben **Stufe 1 bis 3** (Sterne). Drei gleiche Einheiten derselben
Stufe verschmelzen automatisch zur nächsten. Jede Einheit trägt: Typ
(Wache, Schütze, Magier, Meuchler, Beistand), Kosten 1–5 Gold, Grundwerte
(Leben, Angriff, Angriffstempo, Reichweite, Rüstung) und eine Fähigkeit, die
sich über Mana auflädt.

Zum Start reichen 15 Einheiten über drei Kostenstufen; für eine
Veröffentlichung sind 30–40 über fünf Stufen gedacht.

**Die Fähigkeit gibt es bis heute nicht.** Der Kampf rechnet mit Leben,
Angriff, Tempo, Reichweite und Rüstung, sonst nichts (`kampf.ts`); Mana,
Aufladen und ein Fähigkeitstext je Einheit stehen im Konzept und nirgends im
Katalog. Wer eine Anzeige baut, die eine Fähigkeit nennt, erfindet sie.

Seit dem 06.09.2026 schlägt ein Tipp auf eine gesetzte Einheit ihr **Blatt**
auf — dasselbe Muster wie beim Blatt einer Marke: Bildnis, Name, Rolle, ihre
Marken mit deren Sätzen, das Leben als Zahl und die vier Kampfwerte, dazu
Verschieben, Ablegen und Verkaufen mit dem Erlös daneben. Die Werte gelten für
die **Sternstufe, auf der die Einheit steht**, und werden dafür nicht im
Bildschirm hochgerechnet: Dass nur Leben und Angriff mit der Stufe wachsen und
dass ein Verkauf den vollen Preis aller steckenden Karten erstattet, sind
Regeln des Moduls. Beides kommt deshalb fertig in der Sicht (`stufenwerte`,
einmalig mit dem Katalog).

### Synergien

Jede Einheit trägt ein bis zwei Klassen-Marken (etwa Krieger, Elementar,
Meuchler, Wächter, Naturwesen). Je mehr Einheiten einer Marke gleichzeitig auf
dem Feld stehen, desto stärker der Bonus — Schwellen bei 2, 3 und 5 (das
Konzept nannte 2/4/6; warum daraus 2/3/5 wurde, steht unter „Gemessen:
Ausgewogenheit“, sechste Messung). Die
aktiven Boni gehören **sichtbar** in die Oberfläche.

Seit dem 06.09.2026 reicht dafür nicht mehr der Zähler allein: Ein Tipp auf ihn
schlägt das **Blatt der Marke** auf — was sie bewirkt (ein Satz je Marke, er
steht im Modul neben den Boni), alle drei Stufen mit ihren Werten (die
erreichte hervorgehoben, die kommenden blass) und alle Einheiten des Katalogs,
die die Marke tragen, mit ihren Kosten. Letzteres ist der eigentliche Zweck:
Die Frage am Zähler lautet nicht „was habe ich", sondern „was müsste ich noch
kaufen".

### Wirtschaft

Gold je Runde: Grundeinkommen, Zins (1 Gold je 10 auf der Hand, höchstens 5),
Bonus bei Sieges- oder Niederlagenserie. Der Laden zeigt fünf zufällige
Einheiten; die Wahrscheinlichkeit teurer Einheiten steigt mit dem Spielerlevel.
Neu würfeln ist seit dem 05.09.2026 **kostenlos** (Robin: „wir wollen nicht
mehr, dass man fürs Rollen Geld ausgeben soll"), und **ein Kauf zieht den
ganzen Laden neu** — nicht nur den gekauften Platz (Robin: „Nicht nur der
gekaufte, dein ganzer Shop aktualisiert sich wenn du etwas kaufst, du musst
dich also immer entscheiden. Es darf dann auch weniger Optionen geben."). Zwei
Einheiten aus demselben Laden zu holen geht damit nicht mehr: Wer kauft, gibt
die übrigen Angebote auf. Der Laden ist danach wieder voll, solange der Vorrat
reicht — reicht er nicht, bleibt er kleiner. Gold gibt man nur noch für
Einheiten und Aufstiege aus; was das Nachziehen begrenzt, ist allein der
Vorrat. Das Feld `neuwuerfelnKosten` steht weiterhin im Regelsatz, damit ein
selbstgebauter Tisch den Preis wieder setzen kann. Level steigern kostet Gold
und bringt Feldplätze.

### Rundenablauf

1. **Vorbereitung** (ca. 30 s): kaufen, setzen, verschmelzen. Sie endet,
   sobald der letzte Sitz „Bereit" tippt — spätestens aber nach
   `vorbereitungMs` (45 s, seit dem 06.09.2026); danach gelten offene Sitze
   als bereit. Gemessen dauert sie im Median 15,5 s, siehe
   `docs/TAFELRUNDE-SPIELZEIT.md`.
2. **Kampf** (ca. 15–20 s): läuft automatisch, wird nur zugesehen.
   Gemessen 17,3 s — erreicht wird das über den Zeitraffer, siehe unten.
3. **Ergebnis**: Schaden am Verlierer nach verbliebenen Gegnereinheiten.
4. Bei 0 Leben scheidet ein Spieler aus. Der Letzte gewinnt.

Dazwischen alle paar Runden neutrale Monsterrunden für Bonusgold.

### Balancing — Startwerte, ausdrücklich zum Nachjustieren

| Kosten | Typen | Leben (⭐1) | Angriff (⭐1) | Kopien im Vorrat |
|---|---|---|---|---|
| 1 Gold | 8 | 550 | 40 | 30 |
| 2 Gold | 8 | 700 | 55 | 25 |
| 3 Gold | 6 | 900 | 70 | 18 |
| 4 Gold | 5 | 1100 | 90 | 12 |
| 5 Gold | 3 | 1400 | 120 | 8 |

Verschmelzen skaliert **nicht linear**: Stufe 2 etwa 1,8-fach, Stufe 3 etwa
3,2-fach — sonst lohnt es sich nicht.

Diese Startwerte sind inzwischen **gemessen** worden; geändert wurde an ihnen
nichts. Die Zahlen und die Befunde stehen unten unter „Gemessen:
Ausgewogenheit".

### Bildschirme

Spielfeld mittig mit Ziehen und Ablegen, Bank darunter, Ladenleiste unten mit
Neu-Würfeln und Level-Auf. Kopfzeile mit eigenem Leben, Gold, Runde, Uhr und
einer Übersicht der sieben Gegner. Seitlich die Synergien mit Fortschritt.

**Der Auftritt folgt der bestehenden App.** Startbildschirm, Spielauswahl,
Farben, Schriften und Abstände wie bei den acht vorhandenen Spielen — das neue
Spiel soll sich nicht wie ein Fremdkörper anfühlen. Vorlage sind die
vorhandenen Bildschirme unter `packages/client/src/screens/`.

---

## Zuschnitt für den ersten Schritt

Die Vorlage nennt fünf Phasen. Gebaut wird **zuerst Phase 1**, und zwar
vollständig lauffähig:

- Hex-Brett mit Platzieren per Ziehen und Ablegen
- Laden mit fünf zufälligen Einheiten aus mindestens 15, drei Kostenstufen
- Verschmelzen (drei gleiche → nächste Stufe)
- Gold mit Kaufen, Neu-Würfeln, Level-Auf
- Reservebank

Noch **nicht** in Phase 1: Kampfsimulation, Synergie-Boni, Mehrspieler.
Die Kampfphasen 2 bis 5 folgen als eigene Aufträge.

Auch in Phase 1 gilt der Determinismus: Der Ladeninhalt kommt aus dem Seed,
nicht aus `Math.random()`. Sonst ist die Simulation später nicht nachbaubar
und keine Probe reproduzierbar.

---

## Woran sich der Bau hält

- **Neues Paket** `packages/game-<name>`, aufgebaut wie die vorhandenen:
  `src/index.ts` (Modul), `adapter.ts`, `partie.ts`, `regeln.ts`, `sicht.ts`,
  `bot.ts`, dazu Proben unter `test/`.
- **Client**: ein Bildschirm unter `packages/client/src/screens/`, eingetragen
  in `App.tsx`, `GameSelect.tsx`, `i18n/de/` (eigene Bereichsdatei) und `protocol.ts` — genau wie
  `Filler.tsx` es vormacht.
- **Alles auf Deutsch**: Bezeichner, Kommentare, Commit-Nachrichten,
  Oberflächentexte (CLAUDE.md, Regel 2).
- **Gegen `staging`**, nie direkt nach `main` (Regel 1).
- Kommentare erklären das **Warum**, nicht das Was.

---

## Gemessen: tragen die Boni von Elementar und Drache? (21.09.2026, zwölfte Messung — kein Katalogeingriff)

**Warum es eine zwölfte gibt.** Die Board-Karte, die sie ausgelöst hat, fragt,
ob die Synergieboni von Elementar und Drache angehoben gehören „oder ob es
wieder an der Zusammensetzung liegt" — und nennt dazu Zahlen der **achten**
Messung (Wächter ×1,46, Drache ×0,67). Die sind überholt; gültig ist die
zehnte. Die Frage selbst ist es nicht: Elementar und Drache stehen weiter in
der unteren Hälfte, und ob ihr Bonus trägt, war seit dem 05.09.2026 nicht mehr
nachgemessen.

**Die Antwort ist diesmal eine andere als die letzten drei Male, und das ist
der Grund, warum dieser Abschnitt hier steht:** Der Bonus trägt. Bei Elementar
und bei Drache, auf beiden Saatbasen, deutlich und einsinnig. Drei lebende
Quelltext-Kommentare behaupten das Gegenteil.

### Der Stand, von dem aus gemessen wurde

5.000 Partien zu viert, `ausgewogenheit-v1`, `--mindest 150` — unverändert der
Stand der zehnten Messung, hier mit der normierten Spalte der elften daneben:

| Marke | roh | normiert |
|---|---|---|
| Wächter | ×1,54 | ×1,55 |
| Krieger | ×1,48 | ×1,49 |
| Untot | ×1,03 | ×1,11 |
| Naturwesen | ×0,80 | ×0,96 |
| **Elementar** | **×0,77** | **×0,82** |
| **Drache** | **×0,75** | **×0,89** |
| Meuchler | ×0,64 | ×0,65 |

### Der Bonus trägt — anders als 2026-09-05 und anders als bei Naturwesen

Je 1.500 Partien zu viert auf `ausgewogenheit-v1`, in Klammern die Gegenprobe
auf `ausgewogenheit-v2`. Die letzte Spalte ist **Meuchler**, die unterste
Zeile des Katalogs — sie steht hier, weil sie die ganze Rechnung entscheidet:

| Elementar-Bonus | Elementar roh | normiert | Antritte | an der Höchstdauer | Spielzeit | Meuchler |
|---|---|---|---|---|---|---|
| 0/0/0 | ×0,49 (×0,37) | ×0,67 (×0,52) | 618 | 2,5 % | 6:01 | ×0,76 |
| **15/25/40 (gebaut)** | ×0,80 (×0,72) | ×0,84 (×0,76) | 1.613 | 1,5 % | 5:48 | ×0,68 |
| 20/32/52 | ×0,94 | ×0,96 | 1.857 | 1,4 % | 5:46 | ×0,61 |
| 25/40/65 | ×1,13 (×1,08) | ×1,08 (×1,01) | 2.035 | 1,2 % | 5:41 | ×0,59 |
| 45/70/110 | ×1,73 | ×1,36 | 2.528 | 0,8 % | 5:21 | ×0,40 |

| Drache-Bonus | Drache roh | normiert | Antritte | an der Höchstdauer | Meuchler |
|---|---|---|---|---|---|
| 0/0/0 | ×0,42 (×0,31) | ×0,69 (×0,65) | 562 | 1,9 % | ×0,75 |
| **10/5 · 20/8 · 35/15 (gebaut)** | ×0,77 (×0,69) | ×0,90 (×0,84) | 1.178 | 1,5 % | ×0,68 |
| nur Schwelle 2 auf 15/8 | ×0,80 | ×0,91 | 1.264 | 1,5 % | ×0,65 |
| 15/8 · 25/12 · 45/20 | ×0,83 | ×0,93 | 1.352 | 1,5 % | ×0,64 |
| 20/10 · 35/15 · 60/25 | ×1,32 (×1,29) | ×1,30 (×1,27) | 1.502 | 1,3 % | ×0,58 |
| 35/18 · 60/25 · 100/40 | ×1,53 | ×1,43 | 1.872 | 1,3 % | ×0,59 |

**Beide Basen zeigen dasselbe, es ist also kein Wurf.** Mit Bonus null fällt
Elementar von ×0,80 auf ×0,49 und Drache von ×0,77 auf ×0,42; normiert stehen
beide dann bei ×0,67 und ×0,69, auf der zweiten Basis Elementar sogar bei
×0,52. Zum Vergleich die Zahl, gegen die das steht: Am 05.09.2026 blieb
Elementar mit Bonus null bei 6,1 % statt 6,0 % Siegquote — **damals bewegte
der Bonus nichts, heute trägt er rund ein Drittel der Marke.**

**Warum die alte Antwort damals richtig war und heute falsch ist.** Sie stand
nie allein: „Ein Angriffsbonus trägt nur, wenn seine Träger lange genug
stehen, um ihn auszuspielen, und genau das konnten sie nicht." Am selben
05.09.2026 ist genau das repariert worden — das Irrlicht kam in die
Vorderreihe. **Der Kommentar hat die Reparatur überlebt, die ihn falsch
gemacht hat**, und mit ihm die Verallgemeinerung „der Bonus ist nie schuld",
die sich über die sechste, siebte und zehnte Messung eingeschliffen hat.

### Angriffsbonus und Lebensbonus sind nicht dasselbe Werkzeug

Die Verallgemeinerung war schon deshalb keine, weil die beiden Fälle
gegenläufig an der Uhr ziehen — Naturwesen (Leben) gegen Elementar (Angriff):

| | Bonus | Marke | an der Höchstdauer | Spielzeit |
|---|---|---|---|---|
| Naturwesen (Leben), 18.09.2026 | 15/25/40 → 45/70/110 | ×0,57 → ×0,87 | 1,7 % → **3,4 %** | 5:50 → **6:15** |
| Elementar (Angriff), heute | 15/25/40 → 20/32/52 | ×0,80 → ×0,94 | 1,5 % → **1,4 %** | 5:48 → **5:46** |

**Ein Lebensbonus macht die Marke häufiger, ein Angriffsbonus macht sie
besser.** Mehr Leben verlängert jeden Kampf doppelt, weil beide Seiten länger
stehen; mehr Angriff beendet ihn früher. Elementar auf 45/70/110 drückt die an
der Höchstdauer abgebrochenen Kämpfe auf 0,8 % und die Spielzeit auf 5:21 —
die Uhr ist hier also keine Gegenkraft, sondern läuft mit. Wer die nächste
Marke ansieht, fragt deshalb zuerst, **worauf** ihr Bonus geht.

### Drache: die Zusammensetzung, aber anders als bei Naturwesen

Für Drache gilt die Bonus-Antwort auch — und trotzdem liegt hier zusätzlich
ein Befund über die Zusammensetzung, den die Schwellen-Tabelle des Werkzeugs
zeigt (5.000 Partien, Nenner 168.385 Antritte):

| Marke | Träger | ab 2 | ab 3 | ab 5 | Schwelle 3 je Schwelle 2 |
|---|---|---|---|---|---|
| Krieger | 5 | 28.214 | 19.506 | 243 | 69 % |
| Elementar | 5 | 19.076 | 13.738 | 121 | **72 %** |
| Wächter | 6 | 32.041 | 11.504 | 102 | 36 % |
| Naturwesen | 5 | 12.796 | 2.182 | 7 | 17 % |
| Meuchler | 4 | 28.528 | 4.537 | 12 | 16 % |
| Untot | 3 | 6.523 | 348 | 0 | 5,3 % |
| **Drache** | **2** | 16.862 | 759 | **0** | **4,5 %** |

**Drache hat praktisch nur seine erste Stufe.** Die Schwelle 3 verlangt bei
zwei Trägern eine dritte Kopie, die Schwelle 5 ist in 168.385 Antritten kein
einziges Mal gehalten worden. Was die Marke im Spiel wirklich gibt, ist
deshalb allein der Zwei-Träger-Bonus — +10 % Angriff und +5 % Tempo, der
schwächste erste Schritt der ganzen Tabelle (Elementar gibt dort +15 %
Angriff, Meuchler +15 % Tempo, Naturwesen +15 % Leben).

**Nur diesen ersten Schritt zu heben, bringt nichts** — auf 15/8 gesetzt
kommt die Marke von ×0,77 auf ×0,80. Damit ist ausgeschlossen, dass die Zahl
die Bremse ist: Es ist die Zahl der Träger. Vier Kandidaten für einen dritten,
je 1.500 Partien, ohne einen einzigen Wert zu ändern:

| dritter Träger | Drache | Elementar | oberste Zeile | Meuchler | Antritte Drache |
|---|---|---|---|---|---|
| **gebaut (zwei Träger)** | ×0,77 | ×0,80 | ×1,53 | ×0,68 | 1.178 |
| Irrlicht (1 Gold, Wache) | **×1,08** | ×1,09 | **×1,35** | ×0,65 | 1.895 |
| Sturmrufer (3 Gold, Magier) | ×0,91 | ×0,84 | ×1,50 | ×0,66 | 1.284 |
| Grimmbart (2 Gold, Wache) | ×0,85 | ×0,79 | ×1,52 | ×0,65 | 1.300 |
| Frostweberin (2 Gold, Magier) | ×0,84 | ×0,84 | ×1,51 | ×0,63 | 1.589 |

Der Weg steht also offen und ist gemessen. Das Irrlicht wäre die stärkste
Bewegung — es hebt aber Elementar gleich mit auf ×1,09 und drückt die oberste
Zeile von ×1,53 auf ×1,35, verschiebt also die halbe Tabelle. **Die beiden
Marken hängen ohnehin aneinander:** Funkenlehrling und Drachenkind tragen
beide, jede Anhebung der einen bewegt die andere sichtbar mit (Elementar auf
25/40/65 hebt Drache von ×0,77 auf ×1,17, ohne dass an Drache etwas geändert
wurde). Wer an einer dreht, misst beide.

### Die Träger sind nicht schwach — das unterscheidet den Fall von Naturwesen

`tauschprobe.mjs --partien 1000 --kontexte 2000`, dieselben Bretter, ein Platz
reihum besetzt. Die fünf Elementar- und Drache-Träger stehen in der Mitte
ihrer Kostenstufe:

| Träger | Gold | Index | Beste / Schlechteste der Stufe |
|---|---|---|---|
| Funkenlehrling | 1 | ×1,01 | ×1,37 / ×0,74 |
| Irrlicht | 1 | ×0,85 | ×1,37 / ×0,74 |
| Frostweberin | 2 | ×1,06 | ×1,28 / ×0,68 |
| Sturmrufer | 3 | ×1,04 | ×1,12 / ×0,82 |
| Drachenkind | 3 | ×1,00 | ×1,12 / ×0,82 |

**Keine einzige Zeile unter dem Schnitt ihres Preises außer dem Irrlicht.** Bei
Naturwesen war es genau umgekehrt — dort waren zwei von vier Trägern die
letzten Zeilen des Katalogs, und die Marke maß die Armut ihrer Bretter. Diese
Erklärung greift hier nicht: Normiert kommt Naturwesen auf ×0,96, Elementar
nur auf ×0,82. Der Rest ist weder der Brettwert noch die einzelne Einheit.

### Warum trotzdem nichts geändert wird

Weil jeder gemessene Hebel dasselbe tut: **Er nimmt es der untersten Zeile
ab.** Die Marken-Indizes sind Verhältnisse zum Schnitt — wer eine Marke hebt,
senkt alle anderen, und der Bot verschiebt zusätzlich seine Einkäufe dorthin.
Meuchler steht heute bei ×0,64 und hat damit 0,14 Luft bis zur Schranke ×0,5
der Probe. Auf der Saatbasis der Probe selbst (400 Partien,
`ausgewogenheit-probe`, `--mindest 100`):

| | Elementar | Drache | Meuchler | Untot |
|---|---|---|---|---|
| **gebaut** | ×0,77 | ×0,80 | **×0,69** | ×1,17 |
| Elementar 20/32/52 | ×0,82 | ×0,81 | ×0,61 | ×0,96 |
| Elementar 25/40/65 | ×1,12 | ×1,16 | **×0,45** | unter der Zählschwelle |
| Drache 20/10 · 35/15 · 60/25 | ×1,23 | ×1,32 | ×0,56 | ×0,80 |

**`test/ausgewogenheit.test.ts` bleibt bei 25/40/65 grün — und das ist kein
Entwarnungssignal, sondern der Befund.** Nachgemessen und nicht geschlossen:
Der Lauf ist grün, obwohl Meuchler dort mit ×0,45 **unter** der Schranke
steht. Gehalten wird die Zeile allein vom Standardfehler-Zugeständnis, das die
Probe seit dem 06.09.2026 macht — sie schlägt erst an, wenn eine Marke die
Schranke um mehr als die Messungenauigkeit reißt, und die trägt bei diesen
Stichproben rund 0,07. Ein Katalogstand, dessen unterste Zeile nur noch von
der Messungenauigkeit im Rahmen gehalten wird, ist schlechter als der heutige,
in dem keine Zeile auch nur in die Nähe kommt. Nebenbei fällt Untot dort unter
die Zählschwelle — dieselbe Falle wie bei den Naturwesen-Bonusvarianten der
zehnten Messung.

Dazu kommt die Ansage, unter der seit dem 05.09.2026 jede dieser Messungen
steht: **eine Meta ist gewollt, angefasst wird, was die Schranke reißt.**
Elementar ×0,77 und Drache ×0,75 reißen nichts; beide haben über ein Viertel
Luft. Geändert wird deshalb **keine Zahl im Katalog und keine in der
Synergietabelle** — geändert werden die drei Kommentare, die etwas anderes
behaupten.

### Was daraus folgt

1. **Der Bonus gehört ab jetzt wieder auf die Verdächtigenliste.** „Bei
   Elementar war es der Bonus nicht" galt für einen Stand, den es seit dem
   05.09.2026 nicht mehr gibt. Wer eine Marke ansieht, misst den Bonus nach,
   statt die alte Antwort zu übernehmen.
2. **Wonach der Bonus geht, entscheidet, was er kann.** Angriff und Tempo
   heben die Marke und kürzen die Uhr; Leben und Rüstung machen sie vor allem
   häufiger und verlängern jeden Kampf doppelt.
3. **Drache bleibt der Sonderfall mit zwei Trägern** und ist damit auf seine
   erste Schwelle festgelegt. Ein dritter Träger ist gemessen und liegt bereit
   (Sturmrufer ×0,91, mit dem geringsten Beiwerk), falls die Marke je unter
   Druck gerät. Heute gerät sie es nicht.
4. **Die nächste Zeile ist weiterhin Meuchler**, und sie ist es nach dieser
   Messung deutlicher als vorher: Jeder Eingriff an Elementar oder Drache
   verschlechtert sie. Ihre Ursache ist seit der neunten Messung benannt (die
   Nachbarordnung je Seite kostet den Meuchler sein schnelles Ankommen) und
   nicht mit einem Bonus zu beheben. (Nachtrag 25.09.2026: Das mit dem Bonus
   stimmt, die Ursache nicht. Behoben über das Leben der Einheiten, siehe
   `docs/TAFELRUNDE-MEUCHLER-WERTE.md`.)

---

## Gemessen: das Messverfahren (21.09.2026, elfte Messung — kein Katalogeingriff)

**Warum es eine elfte gibt, und warum sie keine Zeile am Katalog anfasst.** Die
neunte Messung endete mit einem Befund, der nicht gegen den Katalog zu
verrechnen war: Die Lichtwahrerin steht mit ×2,03 (jetzt ×2,11) an der Spitze
der Spalte „Siegquote je Einheit auf dem letzten Brett", und **schwächt man
sie, steigt diese Zahl** (82,4 → 82,8 → 88,5 % bei Angriff 50 → 44 → 40). Die
Spalte beantwortet die Frage, für die sie gelesen wird, also nachweislich
nicht. Geprüft wurde deshalb zuerst das Verfahren und nicht der Katalog.

**Der Fehler ist keiner der Zahl, sondern des Nenners.** Wer auf einem Brett
steht, steht dort, weil ein Bot ihn gekauft hat — und wer teuer ist, steht auf
teuren Brettern. Die Bänder unten zeigen, wie hart das durchschlägt: Ein
Schlussbrett unter 10 Gold gewinnt in 5.000 Partien **kein einziges Mal**, eines
über 24 Gold in vier von fünf Fällen. Die rohe Quote misst also in erster Linie
den Wohlstand des Bretts und erst danach die Einheit darauf.

| Brettwert (Gold, Sternstufen eingerechnet) | Antritte | Siegquote |
|---|---|---|
| 7 bis 9 | 5.372 | 0,0 % |
| 10 bis 12 | 4.744 | 10,4 % |
| 13 bis 15 | 3.475 | 23,7 % |
| 16 bis 18 | 3.145 | 47,9 % |
| 19 bis 21 | 2.058 | 62,8 % |
| 22 bis 24 | 887 | 69,9 % |
| 25 bis 27 | 248 | 81,5 % |
| 28 bis 33 | 71 | 84,5 % |

(5.000 Partien zu viert, Saatbasis `ausgewogenheit-v1`. Die Bänder werden aus
dem Lauf selbst geschnitten — gleich viele Antritte je Band, getrennt wird nur
zwischen zwei verschiedenen Brettwerten.)

### Kandidat 1: gegen Bretter gleicher Kostensumme normieren — gebaut, aber nicht die Antwort

Gebaut ist er (`einheitenNormiert` und `markenNormiert` in `test/messen.ts`,
zwei zusätzliche Tabellen in `werkzeug/ausgewogenheit.mjs`): Jeder Antritt
bekommt die Siegquote seines Brettwert-Bandes als Erwartung, der Index ist
`Siege / erwartete Siege`. ×1,00 heißt „so oft gewonnen wie gleich teure
Bretter".

**Für die Marken taugt er.** Naturwesen steht roh bei ×0,80 und normiert bei
×0,96, Untot bei ×1,11 — die Marken unten im Feld messen also zu einem guten
Teil die Armut ihrer Bretter, genau wie es die zehnte Messung für Naturwesen
schon hergeleitet hat. Meuchler bleibt auch normiert unten (×0,65) und ist
damit der einzige echte Ausreißer der Markenliste.

**Für eine einzelne Einheit taugt er nicht, und das ist gemessen.** Die
Lichtwahrerin steht normiert bei **×2,20** und damit *höher* als roh (×2,11).
Der Grund ist der alte, eine Stufe feiner: Auch innerhalb eines Bandes sind die
Bretter mit ihr die, deren Besitzer überhaupt bis zu einer Drei-Gold-Einheit
gekommen ist. Die Spalte bleibt deshalb im Werkzeug — als Hinweis und für die
Marken —, aber sie entscheidet keinen Katalogeingriff. Das steht so auch über
`Normzeile` in `test/messen.ts`, damit es niemand ein zweites Mal herleiten muss.

### Kandidat 2: die Tauschprobe — dieselben Bretter, eine Einheit getauscht

`packages/game-tafelrunde/werkzeug/tauschprobe.mjs` (Kern `test/tauschprobe.ts`,
Proben `test/tauschprobe.test.ts`). Sie nimmt **echte Schlussbretter** aus einem
Botlauf, sucht darauf den ersten Platz einer Kostenstufe und besetzt ihn
**reihum mit jeder Einheit dieser Stufe**. Gegner ist jeweils das Brett mit dem
nächstliegenden Brettwert; gekämpft wird auf beiden Seiten, mit derselben Saat
für alle Zeilen. Damit haben alle Einheiten einer Kostenstufe dieselben
Bretter, dieselben Gegner, dieselben Saaten und **Ziffer für Ziffer dieselbe
Zahl Kämpfe** — die Auswahl des Bots ist aus der Rechnung heraus.

Zwei Entwurfsentscheidungen, beide gemessen und beide nötig:

- **Der Gegner ist wohlstandsgleich.** Gegen ein beliebiges Brett aus dem Topf
  gewinnen die Drei-Gold-Kontexte zu über 85 %, und ein Platz, der fast nie
  entscheidet, trennt die Zeilen nicht mehr (Spanne ×0,96 bis ×1,06). Gegen den
  nächstliegenden Brettwert steht der Kampf auf der Kippe und die Spanne geht
  auf ×0,82 bis ×1,12.
- **Die Saat nennt die eingesetzte Einheit nicht.** Sonst bekäme jede Zeile
  einen anderen Erstzieher, und der Vergleich wäre keiner mehr.

Dazu eine zweite Spalte, den **Saldo**: zugefügter minus erlittener
Rundenschaden je Kampf. Er behält den Unterschied zwischen knapp und deutlich,
den die Quote wegwirft, und ist die Größe, um die es im Spiel geht —
ausgeschieden wird nach Leben, nicht nach Siegen.

**1.000 Partien zu viert, bis zu 2.000 Bretter je Kostenstufe, 68.164 Kämpfe,
7 Sekunden. Saatbasis `tausch-v1`, in Klammern die Gegenprobe auf `tausch-v2`:**

| 1 Gold | Quote | Index | Saldo |
|---|---|---|---|
| Dorfwache | 56,9 % | ×1,37 (×1,35) | +0,43 |
| Schildknappe | 54,9 % | ×1,32 (×1,29) | +0,26 |
| Funkenlehrling | 41,7 % | ×1,01 (×1,02) | −0,57 |
| Steinschleuderer | 39,8 % | ×0,96 (×0,96) | −0,66 |
| Astschütze | 36,4 % | ×0,88 (×0,91) | −0,86 |
| Moosheiler | 36,2 % | ×0,87 (×0,89) | −0,86 |
| Irrlicht | 35,3 % | ×0,85 (×0,85) | −0,98 |
| Gassendieb | 30,6 % | ×0,74 (×0,73) | −1,26 |

| 2 Gold | Quote | Index | Saldo |
|---|---|---|---|
| Runenpriester | 49,0 % | ×1,28 (×1,22) | +0,05 |
| Bogenmeisterin | 46,1 % | ×1,20 (×1,22) | −0,25 |
| Frostweberin | 40,8 % | ×1,06 (×1,07) | −0,61 |
| Hainwächterin | 39,7 % | ×1,04 (×1,05) | −0,73 |
| Nachtpfeil | 39,2 % | ×1,02 (×1,02) | −0,72 |
| Grimmbart | 34,4 % | ×0,90 (×0,92) | −1,08 |
| Schattenklinge | 31,1 % | ×0,81 (×0,81) | −1,25 |
| Knochenspäher | 26,1 % | ×0,68 (×0,68) | −1,58 |

| 3 Gold | Quote | Index | Saldo |
|---|---|---|---|
| **Lichtwahrerin** | 65,1 % | **×1,12 (×1,10)** | +1,11 |
| Wurzelriese | 61,6 % | ×1,06 (×1,06) | +0,63 |
| Sturmrufer | 60,4 % | ×1,04 (×1,08) | +0,59 |
| Drachenkind | 58,0 % | ×1,00 (×1,01) | +0,44 |
| Klingentänzerin | 55,0 % | ×0,95 (×0,93) | +0,24 |
| Grabfürstin | 47,8 % | ×0,82 (×0,82) | −0,20 |

**Beide Basen zeigen dasselbe, es ist also kein Wurf.** Der Schnitt einer Stufe
liegt nicht bei 50 % (41,5 / 38,3 / 58,0 %), und das ist kein Fehler: Bretter,
die eine Ein-Gold-Einheit tragen, sind bei gleichem Goldwert schwächer als
Bretter, die dasselbe Gold in wenige teure Einheiten gesteckt haben. Verglichen
wird deshalb innerhalb der Stufe.

### Die Probe aufs Exempel: reagiert das neue Verfahren auf eine Schwächung?

Dieselben drei Stände wie in der neunten Messung, je 1.000 Partien und bis zu
2.000 Bretter:

| Angriff der Lichtwahrerin | rohe Siegquote (alt) | Tauschprobe Quote | Index | Saldo |
|---|---|---|---|---|
| **50 (gebaut)** | 85,8 % | 65,1 % | ×1,12 | +1,11 |
| 44 | 86,3 % | 61,9 % | ×1,07 | +0,90 |
| 40 | 88,1 % | 59,4 % | ×1,06 | +0,69 |

**Das ist der ganze Punkt.** Die alte Spalte steigt, wenn man die Einheit
schwächt; die Tauschprobe fällt — in Quote, Index und Saldo, und zwar monoton.
Der Saldo fällt am deutlichsten (+1,11 → +0,69) und ist damit auch als die
empfindlichere der beiden Zahlen bestätigt. Festgehalten ist die Eigenschaft in
`test/tauschprobe.test.ts`: Eine Lichtwahrerin ohne Heilung (`heilungFaktor: 0`)
muss auf demselben Platz schlechter abschneiden als eine mit.

### Und was heißt das nun für die Lichtwahrerin?

**Am Katalog ist nichts zu tun.** Sie ist mit ×1,12 die oberste Zeile ihrer
Kostenstufe, aber der Abstand nach unten ist dort mit ×0,82 der **kleinste
aller drei Stufen** — bei einem Gold reicht die Spanne von ×1,37 bis ×0,74, bei
zwei Gold von ×1,28 bis ×0,68. Eine Einheit, die 12 % über dem Schnitt ihres
Preises liegt, ist keine Auffälligkeit, sondern die obere Hälfte. Zum Vergleich
die dritte Zahl, das Monokultur-Turnier (9 Saaten je Paarung): Dort steht sie
mit 40,0 % auf Platz vier von sechs.

**Die ×2,03 waren nie eine Aussage über ihre Stärke**, sondern über die
Bretter, auf denen ein Bot sich eine Drei-Gold-Einheit leisten kann. Der
Auswahleffekt, vor dem die achte Messung gewarnt hat, ist damit nicht mehr nur
benannt, sondern herausgerechnet.

**Die nächsten Fragen stellt die neue Tabelle selbst**, und sie sind andere als
die alte gestellt hätte:

1. **Knochenspäher ×0,68 und Gassendieb ×0,74** sind die untersten Zeilen ihrer
   Stufen — beide Meuchler, und Meuchler ist auch die unterste Marke (roh
   ×0,64, normiert ×0,65). Drei Messungen zeigen auf dieselbe Rolle; die
   Ursache ist seit der neunten Messung benannt (die Nachbarordnung je Seite
   kostet den Meuchler sein schnelles Ankommen).
   **Nachtrag 25.09.2026:** Diese Ursache trägt nicht. Schnelleres Ankommen
   drückt die Marke auf ×0,55 und ändert die Tauschprobe nicht. Gebaut ist
   stattdessen mehr Leben: Gassendieb 585, Schattenklinge 745, Knochenspäher
   950. Tauschprobe danach ×0,92 / ×0,92 / ×0,89, keiner mehr in der letzten
   Zeile seiner Stufe, Marke ×0,86. Tempo und Markenbonus sind mitgemessen
   und verworfen. Alle Zahlen: `docs/TAFELRUNDE-MEUCHLER-WERTE.md`.
2. **Dorfwache ×1,37 und Schildknappe ×1,32** stehen weit über ihrer Stufe. Roh
   fallen sie nicht auf (×0,98 und ×0,83) — genau der umgekehrte Fehler: Sie
   stehen auf armen Brettern, weil sie billig sind.
   **Nachtrag 25.09.2026:** Die Probe misst hier keinen Fehler. Auch nach
   dem Platz aufgeschlüsselt liegen beide vorn. Gebaut ist die Dorfwache mit
   550 statt 650 Leben: Tauschprobe ×1,12, Wächter und Krieger fallen von
   ×1,28/×1,27 auf ×1,11/×1,10, Untot steigt in der Probe von 122 auf 175
   Antritte. Der Schildknappe bleibt bei ×1,34, weil jede Schwächung, die ihn
   bewegt, Untot unter die Zählschwelle fallen lässt. Alle Zahlen:
   `docs/TAFELRUNDE-WACHEN-WERTE.md`.

Beides gehört aufs Board und nicht in diese Messung: Hier ist das Verfahren
geklärt, nicht der Katalog geändert.

### Die drei Werkzeuge nebeneinander

| Werkzeug | Frage, die es beantwortet | Was es nicht kann |
|---|---|---|
| `ausgewogenheit.mjs` | Wie geht eine Partie aus, in der diese Einheit/Marke vorkommt? Wie oft kommt sie vor? | „Ist sie zu stark" — der Nenner hängt am Einkauf des Bots |
| `tauschprobe.mjs` | Ist sie ihren Platz wert, verglichen mit allem, was für dasselbe Gold darauf könnte? | Wie oft sie vorkommt, und ob der Preis stimmt |
| `turnier.mjs` | Wie steht sie im reinen Kampf da, ohne Laden, Gold und Bot? | Alles über gemischte Bretter — drei Kopien baut niemand |

Wer nur eines liest, zieht den falschen Schluss. Die Antritte aus dem ersten
und der Index aus dem zweiten gehören in jede Begründung für einen
Katalogeingriff.

---

## Gemessen: Ausgewogenheit (Stand 18.09.2026, zehnte Messung — der gültige Stand des Katalogs)

**Warum es eine zehnte gibt.** Die neunte hinterließ eine Wackelzeile:
**Naturwesen** fiel mit der Beistand-Wirkung von ×0,71 auf ×0,54 und nach der
Nachbarordnung je Seite auf ×0,52 — die unterste Zeile des Katalogs, zwei
Hundertstel über der Schranke ×0,5, die `test/ausgewogenheit.test.ts` zieht.
Die Karte auf dem Board nannte zwei Wege: **ein fünfter Träger, der die Marke
nicht nach unten zieht** (das Muster des Schildknappen für Untot), oder **ein
stärkerer Naturwesen-Bonus**. Beide sind gemessen worden; gebaut ist der erste.

Geändert ist **eine Zeile**: Die Bogenmeisterin (2 Gold, Schützin) trägt neben
Krieger jetzt auch Naturwesen. Kein Wert, keine Kosten, keine Rolle.

### Warum nicht der Bonus

Dieselbe Frage wie bei Elementar am 05.09.2026 — und dieselbe Antwort. Der
Naturwesen-Bonus (Leben 15/25/40) wurde angehoben und gemessen, je 1.500
Partien zu viert auf der Saatbasis `ausgewogenheit-v1`:

| Naturwesen-Bonus | Antritte | zum Schnitt | an der Höchstdauer | Spielzeit | Untot |
|---|---|---|---|---|---|
| **15/25/40 (gebaut)** | 977 | ×0,57 | 1,7 % | 5:50 | 422 |
| 25/40/65 | 1.734 | ×0,62 | 2,1 % | 5:55 | 378 |
| 45/70/110 | 2.590 | ×0,87 | **3,4 %** | **6:15** | **295** |

**Ein Lebensbonus macht die Marke häufiger, nicht besser.** Fast das Doppelte
an Bonus bringt fünf Hundertstel; erst das Dreifache holt sie aus der
Wackelzone — und verdoppelt dabei die an der Höchstdauer abgebrochenen Kämpfe
(dieselbe Falle wie bei Rüstung und Heilung: Leben verlängert jeden Kampf
doppelt, weil beide Seiten länger stehen). Die letzte Spalte ist der zweite
Grund: Untot verliert Anteile, weil der Bot statt seiner auf Naturwesen
hinspielt, und fällt über 400 Partien unter die Zählschwelle der Probe.

### Warum die Bogenmeisterin

**Die Ursache lag nicht im Bonus, sondern in der Trägerliste.** Von vier
Trägern waren zwei die beiden letzten Zeilen des ganzen Katalogs — Astschütze
(×0,23) und Moosheiler (×0,24), beide für ein Gold. Wer Naturwesen zu zweit
haben wollte, kam praktisch immer über sie, und eine Ein-Gold-Einheit steht auf
dem letzten Brett vor allem dann, wenn ihr Besitzer nicht aufgestiegen ist
(der Preisgraben, neunte Messung). Die Marke maß also nicht ihren Bonus,
sondern die Armut ihrer Bretter.

Vier Kandidaten, je 1.500 Partien zu viert, gleiche Saat — vorher steht
Naturwesen bei ×0,57, die oberste Zeile bei ×1,56, die Höchstdauer bei 1,7 %:

| fünfter Träger | Naturwesen | oberste Zeile | an der Höchstdauer | Untot |
|---|---|---|---|---|
| **Bogenmeisterin (2 Gold, Schützin)** | **×0,84** | ×1,53 | **1,5 %** | 401 |
| Runenpriester (2 Gold, Beistand) | ×0,81 | ×1,55 | 2,1 % | 394 |
| Steinschleuderer (1 Gold, Schütze) | ×0,90 | **×1,70** | 1,2 % | **272** |
| Grimmbart (2 Gold, Wache) | ×0,68 | ×1,50 | 1,8 % | 405 |

- Der **Steinschleuderer** hebt die Marke am weitesten und reißt dafür die
  Spanne oben auf (Wächter ×1,70): Er ist die dritte billige Einheit und
  verstärkt damit genau das, was hier das Problem war.
- Der **Runenpriester** ist ein zweiter Heiler, und Heilung kostet Kampfdauer
  (1,7 → 2,1 %) — bei der Marke mit der längsten Uhr der schlechteste Tausch.
- **Grimmbart** lässt Naturwesen die unterste Zeile bleiben.
- Die **Bogenmeisterin** hebt die Marke aus der Wackelzone, ohne die Uhr oder
  die obere Kante zu bewegen. Sie passt auch ins Bild: Die Figur ist eine Elfe
  in Grün, und die Marke bekommt mit ihr einen Schützen, der etwas aushält.

### Was sich im Spiel geändert hat

**5.000 Partien zu viert, Besetzung `normal`, `--mindest 150`**, dieselben
Saaten vorher und nachher, beide Basen — es unterscheidet sie nur die eine
Zeile im Katalog:

| Marke | v1 vorher → nachher | v2 vorher → nachher |
|---|---|---|
| Wächter | ×1,57 → ×1,54 | ×1,59 → ×1,55 |
| Krieger | ×1,52 → ×1,48 | ×1,55 → ×1,50 |
| Untot | ×1,05 → ×1,03 | ×1,02 → ×0,98 |
| **Naturwesen** | ×0,53 → **×0,80** | ×0,56 → **×0,81** |
| Elementar | ×0,83 → ×0,77 | ×0,80 → ×0,75 |
| Drache | ×0,81 → ×0,75 | ×0,77 → ×0,73 |
| Meuchler | ×0,68 → ×0,64 | ×0,71 → ×0,67 |

**Beide Basen zeigen dasselbe, es ist also kein Wurf.** Die Spanne reicht jetzt
von ×1,54 bis ×0,64 statt von ×1,57 bis ×0,53: Sie ist an **beiden** Enden
enger geworden, obwohl nur unten etwas angefasst wurde — die anderen Marken
geben den Anteil ab, den Naturwesen dazugewinnt.

**Die neue unterste Zeile ist Meuchler** (×0,64 / ×0,67) und steht damit rund
ein Siebtel über der Schranke, wo Naturwesen ein Zwanzigstel darüber stand. Sie
ist die nächste, die anzusehen ist; ihre Ursache ist schon benannt — die
Nachbarordnung je Seite kostete sie ×0,79 → ×0,67, weil ihre ganze Rechnung am
schnellen Ankommen hängt (Nachtrag der neunten Messung).

Die Einheiten dahinter:

| Einheit | Antritte vorher → nachher | zum Schnitt vorher → nachher |
|---|---|---|
| Bogenmeisterin | 1.589 → **2.525** | ×1,19 → ×1,16 |
| Hainwächterin | 1.614 → 1.717 | ×1,07 → ×1,15 |
| Astschütze | 5.282 → 5.675 | ×0,23 → ×0,25 |
| Moosheiler | 1.214 → 1.168 | ×0,24 → ×0,24 |

**Der Befund steckt wieder in den Antritten.** Die Bogenmeisterin wird
anderthalbmal so oft gekauft, weil sie für zwei Marken zählt — und das ist der
ganze Hebel: Naturwesen kommt auf 4.643 statt 3.487 Antritte, und die
dazugekommenen Bretter sind die, auf denen jemand aufgestiegen ist. Ihre eigene
Quote sinkt dabei leicht (×1,19 → ×1,16), weil sie jetzt auch auf ärmeren
Brettern steht; die Hainwächterin steigt aus dem umgekehrten Grund.

Die höchste Schwelle erreicht Naturwesen jetzt siebenmal statt dreimal in 5.000
Partien — selten, aber nicht mehr ein Zufall.

Und die Uhr:

| | vorher | nachher |
|---|---|---|
| Spielzeit im Median | 5:49 | 5:48 |
| einzelner Kampf im Median | 14,5 s | 14,5 s |
| Kämpfe an der Höchstdauer abgebrochen | 1,8 % | **1,6 %** |
| Runden im Median | 9 | 9 |

**Die Uhr bewegt sich nicht**, und das ist der Unterschied zu beiden
Bonus-Varianten: Eine zweite Marke auf einer vorhandenen Einheit verschiebt,
**wer** gekauft wird, und nicht, wie lange jemand steht.

### Auf der Saatbasis der Probe

`test/ausgewogenheit.test.ts` misst 400 Partien auf `ausgewogenheit-probe`.
Dort steht Naturwesen bei ×0,69 (376 Antritte) und Meuchler ebenfalls bei
×0,69; alle sieben Marken zählen weiter. Die knappste Zeile ist **Untot mit
105 Antritten** — sie hat achtzehn abgegeben, weil die Bogenmeisterin öfter
gekauft wird, und ist die Zeile, die als nächste unter die Zählschwelle fällt.
Die Probe verlangt sechs von sieben und hält das noch aus; wer den Katalog
anfasst, sieht dort nach.

---

## Überholt: die neunte Messung (Stand 06.09.2026, Naturwesen noch mit vier Trägern)

> Der gültige Stand steht darüber unter „Gemessen: Ausgewogenheit (zehnte
> Messung)". **Überholt sind allein die Marken-Tabellen**: Naturwesen stand
> hier bei ×0,52 und ist seit der Bogenmeisterin bei ×0,80. Alles über die
> **Beistand-Wirkung** — der Heilfaktor 1,5, die Beistandsprobe, die zwei
> gemessenen und verworfenen Eingriffe an Moosheiler und Lichtwahrerin —
> beschreibt weiter den gebauten Stand und ist der Grund, warum es diesen
> Abschnitt noch gibt.

**Warum es eine neunte gibt, und wieder ohne eine Zeile am Katalog.** Geändert
wurde die **Kampfregel**: Ein `beistand` heilt jetzt, statt zu schlagen
(`HEILUNG_FAKTOR` und `sucheWunde` in `packages/game-tafelrunde/src/kampf.ts`),
und der Bot bewertet diese Heilung als seine Leistung (`leistung` in `bot.ts`).
Anlass war Punkt 5 der fünften Messung: Moosheiler, Runenpriester und
Lichtwahrerin gewannen im Monokultur-Turnier **null** ihrer Kämpfe.

**Zur Wahl standen zwei Wege**, und die Karte nannte beide: dem Kampf eine
Beistand-Wirkung geben, oder den drei Einheiten Werte auf Stufenniveau geben
und die Rolle zum bloßen Aufstellungshinweis erklären. Genommen wurde der
erste. Der Grund ist nicht Geschmack: Der Laden **zeigt die Rolle an**, und das
Konzept führt sie als Kampfart. Eine angezeigte Eigenschaft, die nichts tut,
ist schlimmer als keine.

### Das Werkzeug ist diesmal mitgeliefert

Das Monokultur-Turnier der fünften Messung war ein **Wegwerf-Lauf**. Es steht
jetzt als `packages/game-tafelrunde/werkzeug/turnier.mjs` (Kern in
`test/turnier.ts`, Proben in `test/turnier.test.ts`) im Repo — drei Kopien
einer Einheit gegen drei einer anderen, alle geordneten Paarungen je
Kostenstufe. Es beantwortet die eine Frage, die `werkzeug/ausgewogenheit.mjs`
**nicht** beantworten kann: wie eine Einheit im Kampf dasteht, unabhängig
davon, ob der Bot sie kauft. Genau das war beim Moosheiler der Punkt — er kam
in der Ausgewogenheits-Messung auf 74 Antritte und galt als „zu dünn".

Der alte Befund reproduziert sich Ziffer für Ziffer: **0 Siege aus 114
Kämpfen** für die Rolle, in jeder Kostenstufe die letzte Zeile.

### Wie stark heilt ein Beistand?

Die Heilung ist **Heilfaktor × Angriff**, gedeckelt am fehlenden Leben des
Ziels. Am Angriff und nicht an einem sechsten Grundwert, weil der Angriff bei
einem Beistand ohnehin brachlag (26 / 38 / 50 — je der niedrigste seiner Stufe)
und weil er schon mit Sternstufe und Synergie-Bonus skaliert.

Entschieden hat den Faktor **nicht** die Rollenquote im Turnier, sondern die
**Beistandsprobe**: zwei Kopien einer Einheit plus ein Beistand gegen drei
Kopien derselben Einheit — die Frage, die ein Spieler sich stellt. Lohnt der
Brettplatz? Je 190 Kämpfe:

| Heilfaktor | Platz gut angelegt? |
|---|---|
| 0 (der alte Zustand) | 21,1 % |
| 1,0 | 28,9 % |
| 1,25 | 37,4 % |
| **1,5 (gebaut)** | **46,3 %** |
| 1,6 | 53,7 % |
| 2,0 | 64,7 % |
| 3,0 | 74,2 % |

**Warum die Rollenquote dafür untauglich ist:** Drei Heiler gegeneinander
können gar nicht anders enden als an der Uhr — sie machen kaum Schaden und
füllen sich gegenseitig auf. Bei Faktor 1,5 sind **alle** Turniersiege des
Moosheilers Zeitentscheidungen. Ein Beistand ohne jemanden, dem er beisteht,
ist ein Widerspruch in sich, und eine Zahl daraus ist keine Aussage über die
Rolle.

**1,5 liegt knapp unter dem Gleichstand, mit Absicht.** Die Probe gibt dem
Heiler zwei Verbündete, das Spiel gibt ihm bis zu acht. Gegengeprüft mit vier
und fünf Einheiten je Seite steht sie bei 55,3 % und 42,1 % — kein Trend nach
oben, aber ein Gleichstand rund um 50 %. Ab 1,6 ist der Heilerplatz die bessere
Wahl als ein dritter Kämpfer, und dann steht in jedem Heer ein Heiler.

### Was sich im Spiel geändert hat

**5.000 Partien zu viert, Besetzung `normal`, `--mindest 150`, Saatbasis
`ausgewogenheit-v1`** — dieselbe Saat vorher und nachher, es unterscheidet sie
nur die Beistand-Wirkung.

| Einheit | Antritte vorher → nachher | Quote vorher → nachher |
|---|---|---|
| Moosheiler | 135 → **1.168** | 1,5 % *(zu dünn)* → 8,6 % (×0,22) |
| Runenpriester | 134 → **945** | 44,0 % *(zu dünn)* → **61,7 % (×1,58)** |
| Lichtwahrerin | 66 → **536** | 75,8 % *(zu dünn)* → 79,5 % (×2,03) |

**Der Befund steckt in den Antritten, nicht in den Quoten.** Alle drei waren
vorher unter der Zählschwelle — die Rolle war im Messstand schlicht nicht
vorhanden. Jetzt kauft der Bot sie, weil `staerke` ihre Heilung als Leistung
zählt; ohne diese Zeile in `bot.ts` wäre die Rolle repariert und die Reparatur
nirgends zu sehen.

Marken, gleicher Lauf:

| Marke | zum Schnitt vorher | nachher |
|---|---|---|
| Wächter | ×1,49 | ×1,54 |
| Krieger | ×1,48 | ×1,54 |
| Untot | ×0,96 | ×0,88 |
| Elementar | ×0,83 | ×0,87 |
| Drache | ×0,80 | ×0,84 |
| Meuchler | ×0,74 | ×0,79 |
| **Naturwesen** | ×0,71 | **×0,54** |

Die Spanne hält die Schranke der Probe (×0,5 bis ×2), aber **Naturwesen ist die
neue Wackelzeile**. Die Ursache ist benannt und nicht geraten: Der Moosheiler
trägt Naturwesen und steht jetzt neunmal so oft auf einem Schlussbrett — mit
8,6 % Siegquote. Die Marke bekommt Bretter dazu, die sie vorher nicht hatte,
und die verlieren.

Und die Uhr:

| | vorher | nachher |
|---|---|---|
| Spielzeit im Median | 5:56 | 5:58 |
| davon Kampf | 3:22 | 3:27 |
| einzelner Kampf im Median | 14,5 s | 14,8 s |
| Kämpfe an der Höchstdauer abgebrochen | 0,7 % | **1,7 %** |
| Runden im Median | 10 | 10 |

**Heilung verlängert jeden Kampf doppelt**, weil beide Seiten länger stehen —
dieselbe Falle wie bei der Rüstung. Die Verdopplung von 0,7 auf 1,7 % ist
bezahlbar; wie schnell sie das nicht mehr ist, steht im nächsten Abschnitt.

### Zwei Eingriffe, die gemessen und dann NICHT gemacht wurden

**Den Moosheiler stärker machen.** Er bleibt mit ×0,22 die letzte Zeile des
Katalogs. Der naheliegende Griff — sein Angriff und damit seine Heilkraft
hoch — wurde gemessen und verworfen:

| Angriff des Moosheilers | Antritte | zum Schnitt | an der Höchstdauer | Spielzeit |
|---|---|---|---|---|
| **26 (gebaut)** | 363 | ×0,21 | **1,7 %** | 5:59 |
| 30 | 1.132 | ×0,31 | 4,0 % | 6:04 |
| 34 | 2.611 | ×0,66 | **15,7 %** | **6:54** |

(1.500 Partien.) Bei 34 wäre die Probe in `test/spielzeit.test.ts` gefallen —
sie lässt höchstens 10 % zu. Ein Heiler ist der stärkste einzelne Hebel auf die
Kampfdauer, den der Katalog hat. Dazu kommt: ×0,22 ist kein Ausreißer, sondern
das untere Ende des **Preisgrabens** — Astschütze steht bei ×0,25, Gassendieb
bei ×0,41, Irrlicht bei ×0,44. Eine Ein-Gold-Einheit steht auf dem letzten
Brett vor allem dann, wenn ihr Besitzer nicht aufgestiegen ist.

**Die Lichtwahrerin schwächer machen.** Sie steht mit ×2,03 an der Spitze des
Katalogs. Auch das wurde gemessen — und es lässt sich so nicht reparieren:

| Angriff der Lichtwahrerin | Antritte | Quote |
|---|---|---|
| **50 (gebaut)** | 159 | 82,4 % (×2,10) |
| 44 | 99 | 82,8 % *(zu dünn)* |
| 40 | 52 | 88,5 % *(zu dünn)* |

(1.500 Partien.) **Ihre Siegquote sinkt nicht, wenn man sie schwächt — sie
steigt.** Der Bot kauft sie nur seltener, und je seltener, desto mehr sind die
verbleibenden Bretter genau die reichen Bretter, die ohnehin gewinnen. Das ist
kein Machtproblem, sondern der Auswahleffekt, vor dem die achte Messung schon
warnte („Nicht an den Quoten … sondern an den Antritten"): Ihre 75,8 % standen
**vor** dieser Änderung genauso da, nur mit 66 Antritten unter der
Zählschwelle. Ein Wertabschlag würde die Zahl wieder unsichtbar machen, nicht
kleiner. Gehört auf das Board, nicht in den Katalog.

> **Nachtrag 21.09.2026: erledigt, und zwar am Messverfahren.** Die Karte hat
> zur **elften Messung** ganz oben geführt. Kurz: Die Spalte taugt für die
> Frage nicht, gebaut ist stattdessen die **Tauschprobe** (dieselben Bretter,
> eine Einheit getauscht), und dort steht die Lichtwahrerin bei ×1,12 — die
> oberste Zeile ihrer Kostenstufe, mit dem kleinsten Abstand nach unten von
> allen drei Stufen. **Am Katalog ist nichts zu tun.**

### Nachtrag 06.09.2026: jede Seite bricht den Gleichstand jetzt in ihrer eigenen Ordnung

**Die Tabellen oben stammen von vor dieser Änderung.** Angefasst wurde keine
Katalogzeile, sondern eine Zeile Geometrie — die Verschiebung ist trotzdem
messbar und gehört deshalb hierher.

**Der Anlass war eine Zusicherung, die nicht zutraf.** Der Kopf von `arena.ts`
versprach: Tauscht man die beiden Aufstellungen, läuft derselbe Kampf
gespiegelt ab. Gemessen über 500 vertauschte Paare (Erstzieher mitgetauscht)
liefen **498 auseinander**, und die erste Abweichung war jedes Mal ein
Ausweichschritt in die andere Richtung. Ursache: `schrittZiel` bricht den
Gleichstand zwischen zwei gleich guten Zielfeldern über die Reihenfolge von
`arenaNachbarn`, und die hängt im odd-r-Raster an der **Parität der Reihe** —
die Punktspiegelung, mit der Seite 1 in die Arena kommt, wechselt sie.

**Geändert wurde die Ordnung, nicht die Regel:** Seite 1 fragt ihre Nachbarn
jetzt punktgespiegelt ab (`arenaNachbarnFuer(platz, seite)`). Die *Menge* der
Nachbarn ist unverändert, nur ihre Reihenfolge; danach sind es 500 von 500.

**Was das im Spiel verschiebt** — 5.000 Partien zu viert, `--mindest 150`,
dieselben Saaten vorher und nachher, beide Basen:

| Marke | v1 vorher → nachher | v2 vorher → nachher |
|---|---|---|
| Wächter | ×1,54 → **×1,58** | ×1,51 → **×1,59** |
| Krieger | ×1,54 → ×1,56 | ×1,48 → ×1,56 |
| Untot | ×0,88 → ×0,98 | ×0,94 → ×1,02 |
| Elementar | ×0,87 → ×0,85 | ×0,87 → ×0,82 |
| Drache | ×0,84 → ×0,84 | ×0,85 → ×0,82 |
| **Meuchler** | ×0,79 → **×0,67** | ×0,79 → **×0,67** |
| **Naturwesen** | ×0,54 → **×0,52** | ×0,55 → ×0,52 |

**Beide Basen zeigen dasselbe, es ist also kein Wurf.** Die Richtung hat einen
Grund: Vorher wichen beide Seiten in dieselbe *absolute* Richtung aus und
blieben dabei in Deckung. Symmetrisch heißt, dass jede Seite relativ zum
eigenen Brett ausweicht — und damit in entgegengesetzte absolute Richtungen.
Die Hälften schieben sich also eher aneinander vorbei, der Anmarsch dauert
länger. Davon leben Wächter und Krieger, dagegen verliert der Meuchler, dessen
ganze Rechnung am schnellen Ankommen hängt.

**Nachgeprüft am 23.09.2026: Die Erklärung mit dem Ankommen trägt nicht.** Die
Verschiebung selbst ist echt. Aber wer dem Meuchler das Ankommen erleichtert
(halbe oder gar keine Schrittpause, eine Sekunde Startvorsprung), drückt ihn
weiter, auf ×0,55–0,63. Was ihn hebt, ist Leben (+25 % ergibt ×1,00–1,06) oder
die Zielwahl „Fernkämpfer" (×0,81–0,88). Zahlen und die offene Entscheidung
stehen in `docs/TAFELRUNDE-MEUCHLER-ANKOMMEN.md`.

**Die Schranke der Probe (×0,5 bis ×2) hält**, aber die Spanne geht auf beiden
Seiten leicht auf: ×0,52 bis ×1,59 statt ×0,54 bis ×1,54. **Naturwesen bleibt
die Wackelzeile** und steht jetzt zwei Hundertstel näher am Boden. Die Uhr
bewegt sich kaum — Spielzeit im Median 5:58 → 5:52, davon Kampf 3:27 → 3:24,
Runden im Median 10 → 9.

**Was die Zusicherung NICHT sagt, und heute so wenig wie vorher:** dass im
Spiegelkampf der Erstzieher gewinnt. Er gewinnt in 280 von 489 entschiedenen
Spiegelkämpfen (57,3 %); der Rest geht an den Zweitzieher, weil beide Seiten
sich eine Belegungskarte teilen und wer den Schritt in die Reichweite macht,
sich dafür den ersten Schlag einfängt. Keine **Seite** ist im Vorteil (234 :
255) — und nur das ist die Fairness, die zählt.

## Überholt: die achte Messung (Stand 06.09.2026, Kampf ohne Beistand-Wirkung)

**Warum es eine achte gibt, und diesmal ohne eine Zeile am Katalog.** Geändert
wurde allein die Bot-Bewertung `staerke` in `packages/game-tafelrunde/src/bot.ts`:
Sie rechnete Leben × Rüstung × (Angriff × Tempo) und ließ die **Reichweite**
ausdrücklich weg, mit dem Vermerk, die Stellung (Schützen nach hinten) fange
das ab. Das tut sie nicht — wohin eine Einheit gestellt wird, ändert nichts
daran, **welche** gekauft wird.

**Gemessen wurde auf einem Brett von 5 × 4 Feldern je Seite** (Arena 5 × 10 mit
zwei leeren Reihen dazwischen). Das steht vor den Zahlen und nicht hinter
ihnen. Ein erster Anlauf war gegen das alte Brett gemessen — 5 × 2 je Seite,
Arena 5 × 4 — und kam auf ein Gewicht von 0,15; dort stand fast jede Einheit
vom ersten Takt an im Ziel, und Reichweite war entsprechend wenig wert. Auf dem
tieferen Brett wird wirklich gelaufen, und der Wert steigt.

### Wie viel ein Feld Reichweite wert ist

Gemessen mit `werkzeug/gangarten.mjs --schraube reichweitenGewicht=…`: Alle
vier Sitze spielen `normal`, nur Sitz 0 rechnet mit dem Faktor. Die Saat hängt
nicht an der Schraube — zwei Läufe spielen also **dieselben** Partien. Je 400
Partien über sechs Saatbasen, gezählt werden die eindeutigen Siege von Sitz 0.

**Diese Schraube gibt es im gebauten Stand nicht**, und wer den Aufruf oben
abtippt, bekommt `--schraube kennt "reichweitenGewicht" nicht`. `--schraube`
kann nur Felder von `Gangart` verstellen; für die Messung bekam `Gangart` ein
Feld `reichweitenGewicht`, das `botZug` an `staerke` durchreichte, und
danach ist es wieder heraus — eine Stellschraube, die niemand stellt, gehört
nicht in den gebauten Stand. **Wer nachmisst, braucht sie nicht mehr:** Seit dem
02.01.2027 lässt `werkzeug/botduell.mjs` zwei gebaute Fassungen des Bots
gegeneinander antreten (Zahl in `bot.ts` ändern, neu bauen, gegen den vorher
kopierten Bau spielen). Für `ZAEHIGKEIT_HOCHZAHL` (22.09.2026) gilt dasselbe.
Gepaart messen ist dabei keine Feinheit: Der Unterschied ist kleiner als die
Streuung zwischen zwei Stichproben.

| Gewicht | Siege von 2.400 |
|---|---|
| 0 (Kontrolllauf) | 645 |
| 0,15 | 808 |
| 0,20 | 823 |
| **0,25 (gebaut)** | **804** |
| 0,30 | 817 |
| 0,35 | 805 |
| 0,50 | 701 |
| 0,70 | 520 |
| 1,00 | 373 |

**Von 0,15 bis 0,35 ist das eine Ebene und keine Kurve.** Die fünf Werte liegen
innerhalb eines Standardfehlers (rund 22 Siege auf 2.400 Partien).
Unterscheidbar wird es erst darüber: Ab 0,50 fällt der Faktor ab, bei 0,70
liegt er unter dem Kontrolllauf, bei 1,00 ist er ein Desaster — dort kauft der
Bot Fernkämpfer, wo er eine Wache bräuchte. **0,25 ist die Mitte der Ebene und
nicht ihr höchster Punkt**, und zwar absichtlich: Die Ebene ist gemessen, ihr
Maximum ist Rauschen, und die Mitte hat nach beiden Seiten gleich viel Luft für
die nächste Änderung an Brett oder Katalog.

### Die Deckung kostet inzwischen eher, als sie bringt

Der Faktor gilt nur so weit, wie das eigene Heer eine Vorderreihe hat
(`deckungIm`: `min(1, 2 × Nahkämpfer / Fernkämpfer)`). Gemessen wie oben, bei
Gewicht 0,25:

| Deckkraft | Siege von 2.400 |
|---|---|
| 1 (eine Wache deckt einen Fernkämpfer) | 742 |
| **2 (gebaut)** | **804** |
| ohne Bremse (Faktor gilt immer voll) | 819 |

Der Abstand zwischen 2 und „ohne Bremse" ist ein Standardfehler, also keine
Aussage — aber die Richtung war schon bei der Messung gegen das alte Brett
dieselbe. **Die Bremse bleibt trotzdem, und mit dem höheren Gewicht mehr denn
je:** Sie verhindert das Brett, an dem Elementar in der siebten Messung mit
×0,25 gescheitert ist. Dass sie heute nichts abfängt, liegt am Katalog
derselben Messung — seit Irrlicht und Schildknappe hat jede Marke einen Träger
in der Vorderreihe. Deckkraft 1 ist dagegen messbar zu streng.

### Siegquote je Marke

**5.000 Partien zu viert, Besetzung `normal`, `--mindest 150`, Saatbasis
`ausgewogenheit-v1`** — dieselbe Saat vorher und nachher, es unterscheidet sie
nur der Bot. Schnitt der gezählten Zeilen 30,2 % vorher, 27,5 % nachher.

| Marke | Antritte vorher → nachher | zum Schnitt vorher | nachher |
|---|---|---|---|
| Wächter | 11.340 → 7.499 | ×0,85 | **×1,49** |
| Krieger | 8.960 → 7.730 | ×1,01 | **×1,48** |
| Untot | 3.400 → 1.509 | ×0,76 | ×0,96 |
| Elementar | 3.492 → 6.053 | ×0,98 | ×0,83 |
| Drache | 2.073 → 4.476 | ×1,19 | ×0,80 |
| Meuchler | 6.442 → 5.441 | ×0,92 | ×0,74 |
| Naturwesen | 1.103 → 2.605 | ×1,29 | **×0,71** |

**Die Spanne ist von ×0,76…×1,29 auf ×0,71…×1,49 aufgegangen.** Sie hält die
Schranke der Probe (×0,5 bis ×2) weiter. Nachgedreht wurde nichts: Eine Meta
ist gewollt, und was hier passiert, ist keine kaputte Zeile, sondern eine
schärfere Linse — ein Bot, der besser spielt, trennt stärkere von schwächeren
Marken deutlicher. Die Folgerung gehört auf das Board.

In der kleinen Probe (400 Partien, `test/ausgewogenheit.test.ts`) zählen
seitdem **alle sieben Marken**: Naturwesen ist mit 85 → 190 Antritten über die
Schwelle gekommen. Untot ist dafür von 295 auf 123 gefallen und damit die neue
Wackelzeile — zwei seiner drei Träger sind Nahkämpfer.

### Siegquote je Einheit — woran man den Eingriff wirklich sieht

Nicht an den Quoten (die sind auf dem letzten Brett verzerrt: Eine
Ein-Gold-Einheit steht dort vor allem dann, wenn ihr Besitzer nicht
aufgestiegen ist), sondern an den **Antritten**. Sie sagen, was der Bot kauft:

| Einheit | Reichweite | Antritte vorher → nachher |
|---|---|---|
| Astschütze | 3 | 1.141 → **4.761** |
| Steinschleuderer | 3 | 2.259 → **5.457** |
| Funkenlehrling | 3 | 3.346 → **6.887** |
| Bogenmeisterin | 3 | 930 → 1.837 |
| Nachtpfeil | 3 | 916 → 1.644 |
| Frostweberin | 3 | 706 → 1.414 |
| Drachenkind | 3 | 435 → 858 |
| Sturmrufer | 4 | 286 → 738 |
| Schildknappe | 1 | 8.166 → **3.638** |
| Dorfwache | 1 | 11.649 → 8.314 |
| Schattenklinge | 1 | 3.279 → 1.767 |
| Knochenspäher | 1 | 1.346 → 765 |

**Der Gassendieb bleibt, wo er war** (8.785 → 8.284 Antritte, ×0,57 → ×0,41).
Er hat Reichweite 1, der Faktor rührt ihn nicht an. Dass der Bot ihn trotzdem
am zweithäufigsten kauft, ist der **andere** Befund über `staerke`: Aushalten
mal Austeilen behandelt beides als austauschbar (Karte „die Bot-Bewertung
`staerke` sagt die Rangfolge im Kampf nicht vorher"). Diese Messung räumt ihn
nicht ab.

### Was noch mit gekippt ist

| | vorher | nachher |
|---|---|---|
| Spielzeit im Median | 6:48 | **6:06** |
| davon Kampf | 4:02 | **3:22** |
| einzelner Kampf im Median | 17,8 s | **14,5 s** |
| Kämpfe an der Höchstdauer abgebrochen | 4,1 % | **0,7 %** |
| vorzeitig einseitig | 31,9 % | 27,8 % |
| Runden im Median | 10 | 10 |

Mehr Fernkämpfer heißt mehr Schaden in derselben Zeit: Die Kämpfe laufen aus,
statt in die Höchstdauer zu laufen. Die Rundenzahl bleibt gleich — kürzer
geworden ist der einzelne Kampf, nicht die Partie.

Die Gangart-Reihenfolge `hart > normal > sanft` steht in allen vier gemessenen
Spalten; der Abstand zwischen `hart` und `normal` ist kleiner geworden (228 auf
183 Siege je 400 Partien), weil ein Bot, der besser einkauft, einen Teil dessen
aufholt, was `hart` sich über Tempo verschafft. Tabelle und Kontrolllauf stehen
bei `GANGARTEN` in `bot.ts`.

## Überholt: die siebte Messung (Stand 05.09.2026, Bot ohne Reichweitenfaktor)

**Warum es eine siebte gibt.** Die sechste Messung hinterließ zwei Zeilen, die
nicht in Ordnung waren. Sie sind unabhängig voneinander gefunden und am selben
Tag behoben worden:

* **Elementar stand bei ×0,25** — nicht knapp neben der Schranke (×0,5 bis ×2),
  sondern um das Doppelte darunter. Wer auf Elementar spielte, verlor.
* **Untot trat 35-mal an** und war damit gar nicht messbar; die Zeile stand
  seit drei Messungen als „zu dünn" in der Tabelle.

**Es sind zwei verschiedene Krankheiten mit derselben Wirkung**, und deshalb
stehen sie hier nebeneinander und nicht übereinander:

| | Elementar | Untot |
|---|---|---|
| Was fehlte | eine **Vorderreihe** — alle fünf Träger waren Fernkämpfer | ein **dritter Träger** — die Marke war nur über zwei Kopien derselben Einheit zu haben |
| Was man sah | 757 Antritte bei ×0,25: die Marke wurde gespielt und verlor | 35 Antritte: die Marke kam gar nicht erst zustande |
| Was nicht half | der Bonus (auf null gesetzt: 6,1 % statt 6,0 %) | der Bonus (er misst dann die Einheit, nicht die Marke) |
| Der Eingriff | das **Irrlicht** wird Wache mit Reichweite 1 | der **Schildknappe** trägt Untot mit |

Beide hatten dieselbe Vorgeschichte: Sie waren älter als ihre Sichtbarkeit.
Vorher hatte keine der beiden Marken genug Antritte, um gezählt zu werden.

### Elementar: erst die Ursache, dann die Zahlen

Drei Verdächtige, einzeln gemessen, **bevor** irgendetwas geändert wurde:

| Verdacht | Probe | Ergebnis |
|---|---|---|
| Der Bonus ist zu klein | Elementar-Bonus auf **null** gesetzt | Siegquote **6,1 %** statt 6,0 % — der Bonus bewegt nur, wie oft der Bot die Marke wählt, nicht ob sie trägt |
| Die Träger sind zu schwach | alle vier auf die **Mitte ihrer Kostenstufe** gehoben | ×0,54 bis ×0,60 — besser, aber weiter draußen |
| Die Träger passen nicht zusammen | **ein** zäher Träger für die Vorderreihe, **kein Wert geändert** | ×0,78 |

**Die dritte war es.** Alle fünf Elementar-Träger waren Fernkämpfer mit
Reichweite 3 oder 4 — kein einziger stand vorn. Ein Brett, das auf Elementar
setzte, hatte niemanden, der die Linie hält; die Magier wurden erreicht und
niedergemacht, bevor ihr Angriffsbonus etwas eintrug. Der Vergleich über alle
Marken ist fast monoton in dieser einen Zahl:

| Marke | Träger vorn (Reichweite 1) | zum Schnitt (sechste Messung) |
|---|---|---|
| Wächter | 4 von 6 | ×1,23 |
| Krieger | 2 von 5 | ×1,40 |
| Meuchler | 3 von 4 | ×1,09 |
| Naturwesen | 2 von 5 | ×1,04 |
| **Elementar** | **0 von 5** | **×0,25** |

Ein zweiter Befund fiel dabei ab und erklärt, warum die Träger auch einzeln zu
schwach waren: **Der Magier zahlte sein niedriges Tempo nie ein.** Ein Magier
bekommt laut Konzept mehr Angriff und weniger Leben als seine Stufe — er hatte
zusätzlich das niedrigste Tempo (0,6) und die niedrigste Rüstung (10) des
Katalogs. Aus 50 Angriff bei Tempo 0,6 werden 30 Schaden je Sekunde, weniger
als beim Astschützen mit 45 bei Tempo 0,8. Der Angriffsvorteil stand nur auf
dem Papier. Alle fünf Magier lagen deshalb 22 bis 34 % unter der Mitte ihrer
Kostenstufe, und Elementar ist die Marke der Magier.

### Untot: die Marke war nur über Kopien zu haben

Die Marke trugen **Knochenspäher** (2 Gold) und **Grabfürstin** (3 Gold). Die
Grabfürstin stand über 5.000 Partien zu viert aber nur 19-mal auf einem
Schlussbrett — „Untot zu zweit" hieß damit praktisch immer „zwei
Knochenspäher". Eine Marke, die nur über Kopien einer einzigen Einheit zu haben
ist, misst nicht sich selbst, sondern diese Einheit; genau das war schon bei
Drache der Befund, und dort half auch nur der zweite Träger und nicht der Bonus.

**Sechs Kandidaten für den dritten Träger wurden über je 1.500 Partien
gegengemessen**, bevor einer genommen wurde:

| Kandidat | Antritte der Marke | zum Schnitt |
|---|---|---|
| **Schildknappe** (1 Gold, Wache) | **1.801** | **×1,20** |
| Gassendieb (1 Gold, Meuchler) | 2.726 | ×1,36 |
| Steinschleuderer (1 Gold, Schütze) | 660 | ×1,57 |
| Nachtpfeil (2 Gold, Schütze) | 103 | zu dünn |
| Moosheiler (1 Gold, Beistand) | 48 | zu dünn |
| Runenpriester (2 Gold, Beistand) | 22 | zu dünn |

Der Knappe bringt als einziger beides mit: Er steht oft genug auf einem Brett,
dass die Marke überhaupt zustande kommt, und er zieht sie nicht aus der Mitte.
Dazu passt die Rolle — Knochenspäher und Grabfürstin teilen aus, keiner von
beiden hält etwas aus. „Zäh und unerbittlich" (der Untot-Bonus auf Leben und
Angriff) bekommt mit einer Wache zum ersten Mal eine Front. Das ist derselbe
Gedanke wie beim Irrlicht, nur aus dem anderen Grund: Elementar brauchte eine
Vorderreihe, damit die Marke trägt; Untot brauchte sie, damit es die Marke
überhaupt gibt.

**Die Figur zeigt weiter den lebenden Knappen im Kettenhemd.** Der Name trägt
es notdürftig — ein Knappe, der seinen Posten auch dann nicht verlassen hat,
als er gefallen war —, improvisiert wurde nichts: Grafik wird bestellt. Es
liegt als Karte auf dem Board.

*Nachtrag 06.09.2026:* Die Pixelfigur ist inzwischen eine Wächtermumie, aber
das ist seit demselben Tag nur der Rückfall. Am Tisch steht das 3D-Blatt der
**Rolle** — der Ritter der Wache, fünf Blätter für 22 Einheiten —, und das
gilt für alle drei Träger der Marke. Was ein untotes Blatt je Rolle kostet
und warum keine CSS-Färbung: `docs/ASSETS-TAFELRUNDE-UNTOT.md`.

### Was geändert wurde

Nur der Katalog, in beiden Fällen. **Nichts** an Startleben, Zeitraffer,
Schwellen, Synergieboni oder am Bot.

Für Elementar — die Werte sind am selben Tag nach eigener Messung
festgelegt worden:

| Einheit | vorher | jetzt |
|---|---|---|
| Irrlicht | Magier, Reichweite 3, 430 / 52 / 0,6 / R10, Elementar + Naturwesen | **Wache, Reichweite 1, 560 / 34 / 0,7 / R35, nur Elementar** |
| Funkenlehrling | 450 / 50 / 0,6 / R10 | **470 / 56 / 0,65 / R15** |
| Frostweberin | 580 / 70 / 0,6 / R10 | **600 / 80 / 0,65 / R20** |
| Sturmrufer | 760 / 92 / 0,6 / R15 | **800 / 104 / 0,65 / R20** |

**Warum ausgerechnet das Irrlicht die Vorderreihe wird:** Es ist der billigste
Elementar-Träger, und billig muss die Vorderreihe sein — sonst hält sie erst ab
Level 4. Und es ist die einzige Figur der Reihe, die kein Werkzeug in der Hand
hält (`public/tafelrunde/irrlicht.webp` ist eine Kugel), also die einzige, die
vorn nicht falsch aussieht. Ein **neuer** Träger kam nicht in Frage: Jede
Einheitenkennung braucht eine ausgelieferte `.webp`, und Grafik wird bestellt,
nicht erfunden.

Die Frostweberin bleibt Magier — eine Marke aus lauter Wachen wäre derselbe
Fehler mit umgekehrtem Vorzeichen.

Für Untot:

| Einheit | vorher | jetzt |
|---|---|---|
| Schildknappe | Marken `waechter`, Rüstung 45 | **Marken `waechter` + `untot`, Rüstung 42** |

**Die drei Punkte Rüstung gehören zur selben Änderung.** Mit der zweiten Marke
wird der Knappe öfter gekauft und lebt länger, und beides verlängert die
Kämpfe: Auf dem Stand vor der Elementar-Arbeit stiegen die an der Höchstdauer
abgeschnittenen Kämpfe allein durch die Marke von 9,5 auf 12,9 % und die
Spielzeit von 7:24 auf 7:43 — die Probe in `test/spielzeit.test.ts` fängt genau
das ab (Schranke 10 %), und sie hat es getan. Der Effekt ist nach dem
Zusammenführen nicht kleiner geworden, sondern größer: Setzt man den Knappen
heute wieder auf 45, stehen 10,6 % und 7:32 statt 5,6 % und 6:50.

Am Untot-Bonus zu drehen half dagegen kaum — rein auf Angriff gelegt
(15/25/40) blieb er bei 10,6 % und hätte der Marke ihren eigenen Charakter
genommen, sie wäre ein zweites Elementar geworden. Rüstung wirkt dagegen auf
**jeden** eingehenden Treffer und verlängert einen Kampf doppelt, weil beide
Seiten länger stehen.

### Siegquote je Marke

**Einmal gemessen, nachdem beide Änderungen zusammengeführt waren** — nicht die
Zahlen einer der beiden. 1.500 Partien zu viert, Besetzung `normal`,
`--mindest 100`, zweite Saatbasis (`ausgewogenheit-v2`) in Klammern. Schnitt
der gezählten Zeilen 27,9 % (28,4 %).

| Marke | Antritte | Quote | zum Schnitt | sechste Messung |
|---|---|---|---|---|
| Krieger | 2.623 (2.617) | 33,1 % | ×1,18 (×1,18) | **×1,40** |
| Naturwesen | 351 (339) | 30,8 % | ×1,10 (×1,17) | ×1,04 |
| Wächter | 3.320 (3.303) | 28,1 % | ×1,00 (×1,01) | ×1,23 |
| Meuchler | 1.917 (1.954) | 26,7 % | ×0,95 (×0,88) | ×1,09 |
| **Elementar** | **1.056 (1.021)** | **25,8 %** | **×0,92 (×0,87)** | **×0,25** |
| **Untot** | **982 (1.016)** | **25,7 %** | **×0,92 (×0,95)** | **zu dünn (8)** |
| Drache | 622 (609) | 25,6 % | ×0,92 (×0,94) | zu dünn (75) |

**Zum ersten Mal sind alle sieben Marken zählbar, und die Spanne ist ×0,92 bis
×1,18** (Gegenprobe ×0,87 bis ×1,18) gegen ×0,25 bis ×1,40 vorher. Damit hält
sie das engere Ziel — keine Zeile über ×1,4, keine unter ×0,7 — und nicht nur
die Schranke ×0,5 bis ×2.

Über 5.000 Partien (dieselbe Saatbasis) sieht es genauso aus: Naturwesen
×1,20, Krieger ×1,18, Wächter ×1,00, Drache ×0,93, Meuchler ×0,92, Untot
×0,90 bei 3.422 Antritten, Elementar ×0,87. Untot ist damit von 35 auf 3.422
Antritte gekommen, und seine beiden alten Träger stehen mit: Knochenspäher
535 → 1.315, Grabfürstin 19 → 40.

**Die Spielzeit ist dabei gefallen, nicht gestiegen:** 6:50 im Median (6:47 auf
der zweiten Saatbasis) gegen 7:21 vorher, einzelner Kampf 16,9 s, und **5,6 %
der Kämpfe werden von der Uhr entschieden** statt 9,4 %. Robins Vorgabe von
durchschnittlich höchstens acht Minuten hält mit Abstand.

### Was auffällt

1. **Krieger ist von selbst heruntergekommen**, von ×1,40 auf ×1,18. An ihm
   wurde nichts geändert: Er stand nur deshalb so weit oben, weil der Schnitt,
   an dem er gemessen wird, von zwei kaputten Zeilen nach unten gezogen wurde.
   Das war die Sorge bei beiden Aufträgen — sie hat sich in die Gegenrichtung
   aufgelöst.
2. **Drache ist ohne eigenen Eingriff zählbar geworden** (75 → 622 Antritte)
   und liegt bei ×0,92. Der Funkenlehrling trägt beide Marken; was Elementar
   hilft, hilft ihm mit.
3. **Naturwesen hat einen Träger abgegeben** (5 → 4, das Irrlicht) und wird
   seltener gespielt (633 → 351 Antritte). Über 1.500 Partien bleibt es
   zählbar; in der kleinen Probe in `test/ausgewogenheit.test.ts` (400 Partien)
   fällt es mit 91 Antritten unter die Schwelle. Die Probe zählt dort jetzt
   **sechs** Marken statt vier und verlangt das auch.
4. **Die höchste Schwelle steht bei Untot und Naturwesen weiter bei null.** Bei
   Untot ist die Ursache dieselbe wie vorher, nur eine Stufe später: Drei
   Träger reichen für die Schwellen 2 und 3 (13.679 bzw. 793 Antritte), fünf
   wären wieder nur über Kopien zu haben. Das ist kein neuer Befund und keine
   Frage der Schwellenhöhe.
5. **Der Beistand ist die nächste kaputte Rolle.** Im Monokultur-Turnier (drei
   Kopien einer Einheit gegen drei einer anderen, jede mit ihren eigenen
   Marken) gewinnen Moosheiler, Runenpriester und Lichtwahrerin **null** ihrer
   Kämpfe — in jeder Kostenstufe die letzte Zeile. Der Kampf kennt keine
   Rollen, nur `reichweite`; ein Beistand ist dort schlicht eine schwache
   Einheit ohne Ausgleich. Nicht angefasst, gehört zur offenen Karte über den
   Moosheiler.
   **ERLEDIGT am 06.09.2026** — der Kampf hat eine Beistand-Wirkung bekommen
   (Heilen), siehe die neunte Messung ganz oben. Das Turnier, mit dem dieser
   Punkt gefunden wurde, liegt seitdem als `werkzeug/turnier.mjs` im Repo.
6. **Die Bot-Bewertung überschätzt Schaden gegenüber Zähigkeit.** `staerke` in
   `bot.ts` multipliziert Aushalten mal Austeilen und behandelt beides als
   austauschbar. Im Monokultur-Turnier sagt diese Zahl die Rangfolge nicht
   vorher: Astschütze (×1,01 der Stufe) gewinnt 28,6 %, Irrlicht (×0,74)
   dagegen 42,9 %; Dorfwache (×1,05) gewinnt 89,3 %, Steinschleuderer (×0,98)
   nur 57,1 %. Wer stirbt, teilt nicht mehr aus — Zähigkeit ist in einem
   Gruppenkampf mehr wert als das Produkt hergibt. Das erklärt beide Eingriffe
   dieser Messung: Ein zäher Körper in der Vorderreihe (×0,78) brachte mehr,
   als die Träger auf Stärkegleichstand zu heben (×0,54) — und die Wache war
   auch für Untot der Kandidat, der die Marke in die Mitte holte.
   **ERLEDIGT am 22.09.2026, mit einem anderen Ergebnis als erwartet.** Der
   Punkt stimmt in der Richtung: `staerke` hat seitdem eine
   `ZAEHIGKEIT_HOCHZAHL` von 1,20 statt eines glatten Produkts, und das ist
   rund 6 von 100 Siegen wert (zwanzig Saatbasen zu je 400 Partien zu viert,
   gepaart). In der **Größe** stimmt er nicht: Der naheliegende quadratische
   Griff ist der schlechteste Wert im ganzen Feld — bei 2,00 verliert der Bot
   38 von 100 Siegen, mehr als ganz ohne Hochzahl. Getragen wird die Zahl nur
   zwischen 1,05 und 1,35.
   **Nachgemessen am 01.01.2027** auf der Wirtschaft von Ende November (wieder
   zwanzig Saatbasen zu je 400 Partien, gepaart): Die 6 Siege Vorsprung sind
   nicht mehr nachzuweisen. 1,00 / 1,10 / 1,20 / 1,30 holen 96,4 / 97,9 /
   97,8 / 94,7 Siege je 400, keiner hebt sich von 1,00 ab. 1,20 bleibt stehen,
   weil kein anderer Wert klar besser ist; die Tabelle steht bei der
   Konstanten in `bot.ts`.
   Und die **Begründung** ist verfallen: Die Rangfolge oben wurde auf dem
   flachen Brett gemessen. Seit der Arenaumstellung vom 06.09.2026 (vier
   Reihen je Seite, zwei leere dazwischen) steht sie fast umgekehrt — bei
   1 Gold gewinnt der Funkenlehrling (`magier`) alle Kämpfe und das Irrlicht
   (`wache`) keinen, bei 3 Gold führt der Sturmrufer (96 %) vor dem
   Wurzelriesen (20 %). Es wird jetzt gelaufen, und wer läuft, kassiert dabei.
   **Die eigentliche Falle lag woanders** und hat ein eigenes Werkzeug
   bekommen (`werkzeug/bewertungsprobe.mjs`, siehe unten): Gegen das
   Monokultur-Turnier sagt `staerke` die Rangfolge gut vorher (Spearman
   +0,84) — aber nur **mit** Deckung. In der Vorgabe `KEINE_DECKUNG`, also
   genau so, wie man die Funktion zum Vergleichen zweier Einheiten aufruft,
   sind es **−0,29**. Die ganze Vorhersagekraft steckt im Reichweitenfaktor,
   und der ist dort abgeschaltet.

### Nachtrag 06.09.2026: die Gangart `hart` hat ihre Tempo-Schrauben getauscht

**Die Tabelle oben ist davon nicht betroffen.** Die Katalogmessung besetzt alle
Sitze mit `normal` — sonst misst sie die Gangarten statt der Marken. Was hier
steht, betrifft nur den Gegner auf den Stufen *Experte* und *Genie*.

**Der Befund war richtig, die Folgerung zu vorsichtig.** Am 05.09.2026 stand in
`bot.ts`, `hart` spiele „auf TEMPO", und die Zerlegung zeigte: Es trägt allein
die fehlende Patzerquote. Die beiden Tempo-Schrauben — `aufstiegsReserve` 0 und
`nurBeiVollemBrett` false — lagen innerhalb eines Standardfehlers, und deshalb
wurde nichts verstellt (Punkt 7 in der überholten fünften Messung, Karte auf dem
Board). Auf dem heutigen Stand sind sie es nicht mehr: Die zweite ist **kein
Nullwert, sondern ein Minus**.

Sechs unabhängige Saatbasen zu je 400 Partien zu viert, Sitz 0 hart gegen drei
normale, Schnitt der Siege je 400 (100 wäre unentschieden). Die Läufe sind
**gepaart** — `gangarten.mjs` baut die Saat aus Basis und Gangart-*Namen*, nicht
aus ihren Werten, also sehen alle Zeilen dieselben Partien:

| Stand von `hart` | Siege je 400 |
|---|---|
| wie vorher: Polster 4, ohne volles Brett | 133 |
| nur das volle Brett wieder gefordert | 190 |
| nur das Polster auf 2 | 156 |
| **beides — der neue Stand** | **221** |

**Geändert wurde deshalb zweierlei:** `nurBeiVollemBrett` steht bei `hart` jetzt
auf `true` wie bei den anderen beiden, und `polster` fällt von 4 auf 2. Die
`aufstiegsReserve` bleibt bei 0 — sie ist die Schraube, die das Tempo trägt (auf
3 gesetzt fällt `hart` auf 166, auf 5 auf 32). Damit hat jede der vier Schrauben
eine messbare Wirkung; die Zerlegung steht bei `GANGARTEN` in `bot.ts`.

**Das Polster hat ein Optimum und keine Richtung** — 0/1/2/3/4 ergeben
175/193/221/208/190. Wer bis auf den letzten Goldtaler kauft, füllt seine Bank
mit Kleinkram, und eine volle Bank lässt nur noch Verschmelzungskäufe zu. „Nicht
sparen" ist also nicht dasselbe wie „alles ausgeben".

**Die Rangfolge steht jetzt deutlich** (je 400 Partien, zwei Saatbasen):

| Paarung | gebaut (12 Leben, x2) | langer Stand (20 Leben, x1) |
|---|---|---|
| hart : normal | 228 : 57,3 · 231 : 56,3 | 190 : 70,0 · 201 : 66,3 |
| hart : sanft | 386 : 4,7 · 389 : 3,7 | 384 : 5,3 · 385 : 5,0 |
| normal : sanft | 372 : 9,3 · 367 : 11,0 | 362 : 12,7 · 349 : 17,0 |

Auch das **Duell zu zweit** trägt sie inzwischen (315 : 84,5). Dort war `hart`
nach der Kürzung des Lebensbalkens einmal durchgefallen (96 : 104) — das war der
Grund, aus dem zu viert gemessen wird. Der Grund ist weg, die Besetzung bleibt.

**Der Kontrolllauf ist wieder neutral, und das korrigiert eine ältere Zahl.**
Alle vier Sitze gleich besetzt gewinnt Sitz 0 über sechs Basen 98,7 mal mit
`normal`, 100,2 mit `hart` und 107,5 mit `sanft`. Am 05.09.2026 standen dort 110
bis 116 mit `normal` — gemessen über drei Basen, und das war eine Stichprobe;
über sechs sind es 101,7 bei 14 Leben und 98,7 bei 12. Die Ursache (gemeinsamer
Vorrat, Sitze rüsten der Reihe nach) besteht fort und kann wiederkommen; dass
ausgerechnet `sanft` über 100 liegt, passt dazu — wer hortet, kauft später.

**Neu am Werkzeug:** `gangarten.mjs` kennt `--schraube name=wert` und stellt
damit eine einzelne Schraube der starken Gangart um, ohne dass `bot.ts` angefasst
und neu gebaut werden muss. Genau daran war die Frage „was trägt `hart`
eigentlich?" zweimal liegengeblieben.

```bash
node packages/game-tafelrunde/werkzeug/gangarten.mjs --partien 400 --schraube polster=0
```

## Überholt: die sechste Messung (Stand 05.09.2026, Schwellen 2/3/5, Elementar noch bei ×0,25)

**Warum es eine sechste gibt.** Die fünfte Messung endete mit zwei offenen
Folgerungen, und beide sind jetzt abgearbeitet — in der Reihenfolge, die dort
verlangt wurde:

1. **Der Bot spielte gar nicht auf Marken hin.** Sein einziger Markenbegriff
   war ein Aufschlag von 25 Punkten je schon vertretenem Gefährten
   (`MARKEN_GEWICHT` in `bot.ts`), gegen Einheitenstärken von 130 bis 970 —
   und linear, wo die Synergietabelle Stufen kennt. Er hat deshalb nie
   entschieden, ob eine Schwelle sich lohnt; er hat sie nur zufällig getroffen.
2. **Erst danach war entscheidbar, ob die Schwellen zu hoch stehen.** Sie
   standen zu hoch.

Dazu kam ein dritter Schritt, der aus den ersten beiden folgte und **eine
Entscheidung von Robin** war, keine Messung: Ein Bot, der auf Synergien spielt,
baut stärkere Bretter, und stärkere Bretter kämpfen länger — die Partie wuchs
von 7:27 auf 8:25 und lag damit über den acht Minuten. Zur Wahl standen, die
Marken wieder abzuschwächen oder die Partie über die Startleben zu kürzen.
Entschieden wurden **die Startleben (14 auf 12)**, weil die Marken gerade erst
repariert worden sind.

**Was geändert wurde** — Katalog, Wirtschaft, Leveln und Zeitraffer sind
unangetastet:

| Datei | Stelle | vorher | jetzt |
|---|---|---|---|
| `bot.ts` | Markengewicht beim Kauf | `MARKEN_GEWICHT = 25`, linear | **`heerStaerke`: der gerechnete Synergie-Zuwachs des ganzen Heeres** |
| `bot.ts` | welche Einheit aufgestellt wird | die stärkste Einzelne | **die, die das ganze Brett am meisten hebt** |
| `synergien.ts` | `SCHWELLEN` | 2 / 4 / 6 | **2 / 3 / 5** |
| `synergien.ts` | die Boni der beiden oberen Stufen | — | **um den Trägeranteil gekürzt (¾ bzw. ⅚)** |
| `regeln.ts` | `DEFAULT_REGELN.startLeben` | 14 | **12** |

Gemessen mit demselben Werkzeug und derselben Saatbasis wie die Messungen
davor, **5.000 Partien zu viert, Besetzung `normal`, `--mindest 100`**, dazu
eine Gegenprobe auf der zweiten Saatbasis (`gegenprobe-b`).

### Die drei Schritte, einzeln gemessen

Alle fünf Spalten über 2.000 Partien zu viert, gleiche Saatbasis, damit sie
vergleichbar sind. **A** ist der Stand der fünften Messung, **B** nur das
Markengewicht des Bots, **C** zusätzlich die Schwellen 2/3/5 mit den
unveränderten Boni, **D** dieselben Schwellen mit gekürzten Boni, **E** der
ausgelieferte Stand (zusätzlich 12 statt 14 Startleben).

| | A (vorher) | B (Bot) | C (+ 2/3/5, alte Boni) | D (Boni gekürzt) | **E (ausgeliefert)** |
|---|---|---|---|---|---|
| Startleben | 14 | 14 | 14 | 14 | **12** |
| erste Schwelle | 83,6 % | 111,6 % | 60,5 % | 80,4 % | **79,3 %** |
| mittlere Schwelle | 1,2 % | 11,2 % | 60,9 % | 42,5 % | **35,4 %** |
| höchste Schwelle | **0,0 % (0 Fälle)** | 0,0 % (6 Fälle) | 1,1 % | 0,9 % | **0,3 %** |
| Runden (Median) | 10 | 11 | 11 | 11 | **9** |
| Spielzeit (Median) | 7:27 | 8:24 | 8:55 | 8:23 | **7:24** |
| Kämpfe an der Höchstdauer | 4,4 % | 8,8 % | 16,5 % | 9,6 % | **9,5 %** |
| zur Halbzeit entschieden | 42,5 % | 35,7 % | 32,3 % | 38,0 % | **33,4 %** |

Vier Dinge stehen in dieser Tabelle, die man einzeln nicht sähe:

- **Der Bot allein (A→B) hat die mittlere Schwelle wiederbelebt** — von 1,2 %
  auf 11,2 % —, aber die höchste nicht. Sechs Fälle in 75.096 Antritten sind
  keine Schwelle, sondern ein Zufall. Damit war die Frage der fünften Messung
  beantwortet: Die Zahlen selbst stehen zu hoch.
- **Die Schwellen mit den alten Boni (C) waren zu billig.** Jeder sechste Kampf
  lief in die Höchstdauer, und die Partie wuchs auf 8:55. Ursache sind die
  Rüstungsboni: Sie verlängern jeden Kampf doppelt, weil beide Seiten länger
  stehen.
- **Die gekürzten Boni (D) nehmen das wieder zurück**, ohne die Schwelle zu
  verlieren: 42,5 % statt 60,9 % in der Mitte, 0,9 % statt 1,1 % oben, und die
  Kampfdauer liegt wieder auf dem Wert, den der Bot allein schon gekostet hat.
- **Die zwei Startleben (D→E) holen die Minute zurück, und sie kosten oben.**
  7:24 statt 8:23 ist genau der Betrag, den der Bot vorher gekostet hatte. Die
  Rechnung dafür steht in der Spalte darüber: zwei Runden weniger, und mit
  ihnen fällt die höchste Schwelle von 0,9 % auf 0,3 %. Die **Kampfdauer** ist
  dabei unberührt geblieben (9,5 % gegen 9,6 %) — die Startleben nehmen
  Runden, nicht Sekunden. Ob neun Runden reichen, steht unten in einem eigenen
  Abschnitt.

### Warum 2/3/5 und nicht 2/4/6

Der Grund ist arithmetisch. Ein Brett fasst so viele Einheiten, wie der Sitz
Level hat (`LEVEL_TABELLE` in `regeln.ts`, `feldplaetze` = `level`). Über 400
Partien zu viert verteilt sich das so:

| Level (= Felder auf dem Brett) | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Anteil der Antritte, 14 Leben | 10,7 % | 32,1 % | 33,1 % | 21,4 % | 2,7 % | **0,04 %** |
| Anteil der Antritte, 12 Leben | 12,1 % | 36,4 % | 35,3 % | 15,2 % | 0,9 % | **0 %** |

Sechs Träger einer Marke setzen mindestens Level 6 voraus. Die Schwelle 6 war
damit nicht selten, sondern in 99,96 % aller Antritte **unmöglich** — an ihr zu
messen hieß, an einer Zahl zu messen, die es nicht geben kann. Bei neun bis elf
Runden je Partie ist das keine Frage des Spielstils mehr.

Dieselbe Tabelle erklärt auch, was die Kürzung auf 12 Startleben gekostet hat:
Sie nimmt nichts am unteren Ende weg, sondern am oberen. Ein Brett mit vier
Einheiten steht in 15,2 % statt 21,0 % der Antritte, eines mit fünf in 0,9 %
statt 2,7 % — und an der Fünf hängt die höchste Schwelle.

### Wie oft eine Schwelle überhaupt stand

165.054 Antritte. Gezählt werden (Antritt, Marke)-Paare; ein Brett hält immer
nur seine höchste Schwelle, die Spalten schließen sich also aus.

| Marke | ab 2 | ab 3 | ab 5 | Träger im Katalog |
|---|---|---|---|---|
| Krieger | 41.836 | 13.808 | 156 | 5 |
| Elementar | 2.094 | 272 | 0 | 5 |
| Meuchler | 31.308 | 9.761 | 30 | 4 |
| Wächter | 47.776 | 32.954 | 353 | 6 |
| Naturwesen | 6.144 | 1.286 | 0 | 5 |
| Untot | 76 | 1 | 0 | 2 |
| Drache | 1.021 | 40 | 0 | 2 |
| **zusammen** | **130.255 (78,9 %)** | **58.122 (35,2 %)** | **539 (0,3 %)** | |

Zweite Saatbasis: 79,1 % / 35,0 % / 0,4 % — die Zahlen hängen nicht am Wurf. Zu
acht (500 Partien) steht die höchste Schwelle in 2,0 % der Antritte, weil dort
zwölf statt neun Runden gespielt werden.

Zum Vergleich derselbe Stand mit 14 Startleben: 80,0 % / 42,4 % / 0,9 %. Die
mittlere Schwelle kostet die kürzere Partie also ein Sechstel, die höchste zwei
Drittel. **Beide leben, und das ist die Aussage, auf die es hier ankommt** — vor
dieser Arbeit stand die mittlere bei 1,2 % und die höchste bei null.

**Drei Marken erreichen die höchste Schwelle weiterhin nie**: Elementar, Untot
und Drache. Bei Untot und Drache ist die Ursache der Katalog — je zwei Träger,
die fünfte Einheit wäre nur über Kopien zu haben, und Kopien verschmelzen. Das
ist derselbe Befund, der schon als Karte auf dem Board liegt, und keine Frage
der Schwellenhöhe.

### Reichen neun Runden?

Die Frage steht seit Langem in `kampf.ts` und in `regeln.ts`, bisher als Satz
ohne Zahl: *Vor Runde 10 steht kein ausgebautes Brett, wer da ausscheidet, hat
nicht verloren, sondern nicht gespielt.* Weil die Partie jetzt neun Runden hat,
ist der Satz nachgezählt worden — 500 Partien zu viert, 1.500 Ausscheiden:

| | 14 Leben | **12 Leben** |
|---|---|---|
| Brett beim Ausscheiden, im Schnitt | 3,67 Einheiten | **3,35 Einheiten** |
| davon mit höchstens 2 Einheiten | 0 | **0** |
| Ausscheiden in Runde, im Schnitt | 8,9 | **7,8** |
| frühestes Ausscheiden überhaupt | Runde 5 | **Runde 5** |

**Der Satz trifft nicht zu.** Niemand scheidet mit einem halb leeren Brett aus;
das früheste Ausscheiden liegt in Runde 5, und bis dahin stehen drei Einheiten.
Was die Kürzung wirklich kostet, ist das obere Ende der Brettgrößen und damit
die höchste Synergieschwelle — nicht der Fall, den der Satz beschreibt.

**Wo die Grenze wirklich liegt:** bei 10 Startleben. Dort sind es acht Runden,
und die Markenspanne wird mit ×0,79–1,21 spürbar unruhiger, weil weniger
Antritte zusammenkommen (`werkzeug/spielzeit.mjs`). Zehn ist zugleich die untere
Schranke aus `pruefeRegeln`.

### Siegquote je Marke

Schnitt der gezählten Zeilen 21,7 %; die zweite Saatbasis in Klammern.

| Marke | Antritte | Quote | zum Schnitt | bei 14 Leben |
|---|---|---|---|---|
| Krieger | 10.718 | 33,9 % | **×1,56** (×1,63) | ×1,49 |
| Wächter | 12.978 | 29,4 % | ×1,36 (×1,42) | ×1,32 |
| Meuchler | 6.832 | 26,4 % | ×1,22 (×1,20) | ×1,14 |
| Naturwesen | 2.047 | 24,0 % | ×1,11 (×1,13) | ×1,29 |
| Drache | 227 | 11,9 % | ×0,55 (×0,44) | ×0,52 |
| Elementar | 658 | 4,7 % | **×0,22** (×0,17) | ×0,24 |
| Untot | 35 | 45,7 % | zu dünn | zu dünn |

### Was auffällt — zum Nachrechnen, nicht nachjustiert

1. **Die Spanne der Marken ist weiter geworden, nicht enger** — ×1,56 bis ×0,22
   gegen ×1,32 bis ×0,80 in der fünften Messung. Das ist zum größten Teil kein
   neuer Schaden, sondern ein sichtbar gewordener: Elementar und Drache standen
   vorher mit 175 bzw. 43 Antritten unter der Zählschwelle und waren schon
   damals die schwächsten Zeilen. Jetzt spielt der Bot sie — 658 bzw. 227
   Antritte —, und man sieht, wie schlecht sie sind. **Folgerung:** Der Befund
   gehört zum Katalog, nicht zu den Schwellen. Elementars Träger sind zugleich
   die schwächsten Einheiten des Spiels (Irrlicht ×0,08, Funkenlehrling ×0,23);
   solange das so ist, ist ein Angriffsbonus auf sie verschenkt.
2. **Krieger steht mit ×1,56 über der ×1,4-Kante**, die die fünfte Messung als
   obere Grenze notiert hat, und er ist mit der kürzeren Partie noch einmal
   gestiegen (×1,49 bei 14 Leben). Der Rüstungsbonus ist in diesem Kampfmodell
   der stärkste — er wirkt auf jeden eingehenden Treffer —, und seit die
   mittlere Schwelle mit drei Trägern statt vier zu haben ist, steht er in
   35 % der Antritte. Dass er bei kürzerer Partie zulegt, passt dazu: Wer nur
   neun Runden hat, kommt seltener an ein großes Brett, und ein billiger
   Frühbonus wiegt dann mehr. **Folgerung:** die erste Zeile, die man ansieht,
   wenn als Nächstes am Balancing gedreht wird. Der Bonus ist hier bewusst nur
   um den Trägeranteil gekürzt worden und nicht zusätzlich — sonst wären zwei
   Änderungen in einer Messung. Es steht als Karte auf dem Board.
3. **Die Spielzeit ist wieder da, wo sie war** — 7:23 im Median gegen 7:27 vor
   dieser Arbeit, bei 9 statt 10 Runden. Den Umweg zeigt die Schritt-Tabelle:
   Der Bot hatte die Partie auf 8:25 getrieben (stärkere Bretter kämpfen
   länger), die zwei Startleben holen das zurück. **Was NICHT zurückkam, ist
   die Kampfdauer:** 9,5 % der Kämpfe laufen in die Höchstdauer von 45 s, vor
   dieser Arbeit waren es 4,4 %. Ein solcher Kampf ist kein Unentschieden — die
   Wertung entscheidet nach Punkten (`entscheideNachZeit` in `kampf.ts`) —,
   aber jeder zehnte Kampf, der die 45 Sekunden ausreizt, ist die Stelle, an
   der man das Spiel als zäh empfindet. Die Startleben können daran nichts
   ändern: Sie nehmen Runden, nicht Sekunden. **Folgerung:** Wenn diese Zahl
   weiter steigt, ist der Rüstungsbonus das Ziel und nicht `HOECHSTDAUER_MS` —
   die Begründung steht bei der Konstante selbst.
4. **Die Partien werden seltener früh entschieden** — 42,5 % → 34,1 % standen
   spätestens zur Halbzeit fest. Das ist die Zeile, die sich am deutlichsten
   verbessert hat, und beide Änderungen ziehen hier in dieselbe Richtung: Wer
   zurückliegt, kann über eine Synergie aufholen, und eine kurze Partie gibt
   einem Vorsprung weniger Zeit, sich auszubauen.

---

## Überholt: die fünfte Messung (Stand 05.09.2026, Bot ohne Markengewicht, Schwellen 2/4/6)

> Dieser Abschnitt beschreibt den Stand VOR dem 05.09.2026 abends. Der gültige
> Stand steht darüber unter „Gemessen: Ausgewogenheit (sechste Messung)“.
> Was hier als Folgerung steht, ist inzwischen abgearbeitet — insbesondere die
> Punkte 2 und 3.

**Warum es eine fünfte gibt.** Am 05.09.2026 sind vier Zahlen geändert worden,
aber auf zwei getrennten Zweigen — und jede der beiden Messungen davor hat nur
die eigene Hälfte gesehen:

- Die **dritte Messung** stand für Zeitraffer x2 und 14 Startleben. Sie wurde
  mit dem **alten Laden** gerechnet (Würfeln kostet 2 Gold, ein gekaufter Platz
  bleibt leer).
- Die **vierte Messung** stand für das kostenlose Würfeln und den Laden, der
  sich bei jedem Kauf ganz erneuert. Sie wurde **ohne Zeitraffer und mit 20
  Leben** gerechnet.

Beide waren richtig, und beide sind seit dem Zusammenführen falsch: Auf
`staging` steht seitdem der Zustand mit **allen vier** Änderungen, und den hatte
niemand gemessen. Dieser Abschnitt ist dieser Lauf. Was hier steht, ist der
gültige Stand; die Zahlen der Messungen davor stehen unten unter
„Vorgeschichte".

**Was zusammen gemessen wurde** — sonst nichts, Zins, Serienbonus, Leveln,
Katalog und Schwellen sind unangetastet:

| Datei | Stelle | vorher | jetzt |
|---|---|---|---|
| `kampf.ts` | `STANDARD_REGLER.zeitraffer` | 1 | **2** |
| `regeln.ts` | `DEFAULT_REGELN.startLeben` | 20 | **14** |
| `regeln.ts` | `DEFAULT_REGELN.neuwuerfelnKosten` | 2 | **0** |
| `partie.ts` | Laden nach dem Kauf (`fuelleLaden`) | nur der gekaufte Platz | **der ganze Laden** |

Gemessen mit demselben Werkzeug und derselben Saatbasis wie die Messungen
davor, **5.000 Partien zu viert, Besetzung `normal`, `--mindest 100`**. Die
Vergleichsspalten heißen durchweg **dritte** (Zeitraffer, alter Laden) und
**vierte** (neuer Laden, kein Zeitraffer).

### Wie lange eine Partie dauert

| | jetzt | dritte | vierte |
|---|---|---|---|
| Runden ⌀ | 10,6 | 11,1 | 14,1 |
| Median | 10 | 11 | 14 |
| kürzeste / längste | 8 / 16 | 8 / 17 | 10 / 21 |
| an der Grenze geendet | 0,0 % | 0,0 % | 0,0 % |
| erstes Ausscheiden | Runde 7,4 | Runde 7,8 | Runde 10,1 |
| **zur Halbzeit entschieden** | **43,0 %** | 30,6 % | 47,3 % |
| Spielzeit im Median | **7:25** | 7:21 | nicht festgehalten |
| einzelner Kampf im Median | 17,3 s | 17,3 s | nicht festgehalten |
| von der Uhr entschieden | **4,3 %** | 1,8 % | nicht festgehalten |
| Antritte insgesamt | 187.730 | 196.314 | 250.329 |

Die vierte Messung hat Spielzeit und Kampfdauer zwar mitgedruckt, aber nicht
ins Dokument geschrieben; die Felder bleiben deshalb leer statt geraten.

Die Spielzeit steht hier bei 7:25, in `docs/TAFELRUNDE-SPIELZEIT.md` bei 7:34.
Das ist kein Widerspruch, sondern derselbe Stand auf zwei Stichproben: Dort
rechnet `werkzeug/spielzeit.mjs` 500 Partien auf der Saatbasis `spielzeit-v1`,
hier `werkzeug/ausgewogenheit.mjs` 5.000 auf `ausgewogenheit-v1`. Neun
Sekunden Abstand sind die Streuung zwischen zwei Stichproben und keine Wirkung
von irgendetwas.

**Die beiden Änderungen ziehen die Partie in dieselbe Richtung und die
Halbzeit-Zeile in entgegengesetzte.** Die Dauer sinkt weiter — zehn Runden
statt elf (dritte) bzw. vierzehn (vierte): Ein Brett steht schneller, wenn der
Laden nichts kostet und bei jedem Kauf frisch ist. Die Zeile „zur Halbzeit
entschieden" landet mit 43,0 % zwischen den beiden Vorgängern: Der neue Laden
treibt sie hoch (dort 47,3 %), die kürzere Partie drückt sie herunter (dort
30,6 %). Wer den Laden bei jedem Kauf neu sieht, holt einen Rückstand schwerer
auf; wer nur zehn Runden hat, kann einen Vorsprung schlechter ausbauen. Unterm
Strich steht es schlechter als nach dem Zeitraffer allein und besser als nach
der Ladenregel allein.

**Von der Uhr entschiedene Kämpfe steigen wieder**, von 1,8 % auf 4,3 %
(`werkzeug/spielzeit.mjs` misst auf seiner eigenen Saatbasis 4,6 %). Das ist
die Kehrseite des neuen Ladens: Er baut stärkere Bretter, und zwei starke
Bretter brauchen länger als zwei schwache. Die Größenordnung ist die, für die
`HOECHSTDAUER_MS` gedacht ist — ein Rettungsseil und kein Regelfall —, aber sie
ist die Zahl, die man beim nächsten Eingriff zuerst nachsieht: Bei 27,7 % (vor
dem Zeitraffer) entschied nicht mehr das Brett, sondern die Uhr.

### Andere Sitzzahlen

Der **Normalfall sind vier Sitze**: Der Bildschirm sucht ausschließlich Tische
zu viert, gemessen wird deshalb zu viert. Die übrigen Sitzzahlen sind
mitgemessen, damit ein selbstgebauter Tisch nicht ins Leere läuft — zu zweit
und zu dritt je 1.000 Partien, zu sechst und zu acht je 500.

| Sitze | Partien | Runden ⌀ | Median | Spielzeit (Median) | an der Grenze | erstes Ausscheiden | zur Halbzeit entschieden |
|---|---|---|---|---|---|---|---|
| 2 | 1.000 | 8,1 | 8 | 4:51 | 0,0 % | Runde 8,1 | 40,6 % |
| 3 | 1.000 | 9,5 | 9 | 6:18 | 0,0 % | Runde 7,7 | 44,5 % |
| **4** | **5.000** | **10,6** | **10** | **7:25** | **0,0 %** | **Runde 7,4** | **43,0 %** |
| 6 | 500 | 12,5 | 12 | 9:22 | 0,0 % | Runde 7,2 | 32,8 % |
| 8 | 500 | 13,7 | 13,5 | 10:39 | 0,0 % | Runde 7,0 | 26,0 % |

Keine einzige Partie endete an der Rundengrenze von 30, zu keiner Sitzzahl; die
längste von allen lief 19 Runden (zu acht).

„Zur Halbzeit entschieden" heißt: Der spätere Sieger lag spätestens ab der
halben Partie ununterbrochen beim meisten Leben.

### Siegquote je Marke

5.000 Partien zu viert. Gezählt wird ein Sitz, dessen **letztes** Brett die
Marke mindestens zweimal trug (erste Schwelle) — nicht der Endzustand, denn wer
ausscheidet, gibt sein Brett vollständig in den Vorrat zurück. Schnitt der
gezählten Zeilen: 32,0 %.

| Marke | Antritte | Siege | Quote | zum Schnitt | zweite Saat | dritte | vierte |
|---|---|---|---|---|---|---|---|
| Untot | 42 | 27 | 64,3 % | zu dünn | zu dünn (33) | zu dünn (32) | ×1,42 |
| Drache | 43 | 27 | 62,8 % | zu dünn | zu dünn (54) | ×1,13 | zu dünn |
| Krieger | 4.928 | 2.091 | 42,4 % | **×1,32** | ×1,37 | ×1,27 | ×1,04 |
| Naturwesen | 1.494 | 523 | 35,0 % | ×1,09 | ×1,09 | ×0,92 | ×1,09 |
| Meuchler | 10.597 | 3.177 | 30,0 % | ×0,94 | ×0,93 | ×0,77 | ×0,77 |
| Wächter | 10.612 | 2.865 | 27,0 % | ×0,84 | ×0,86 | ×1,13 | ×0,76 |
| Elementar | 175 | 45 | 25,7 % | ×0,80 | ×0,75 | ×0,78 | ×0,93 |

**Das Ziel war: keine gezählte Marke über ×1,4 und keine unter ×0,7.** Der
gemessene Bereich ist **×0,80 bis ×1,32** und bleibt damit innerhalb — enger
als nach der Ladenregel allein (×0,76–1,42, dort oben gerissen) und in etwa so
weit wie nach dem Zeitraffer allein (×0,77–1,27). Der Krieger ist mit ×1,32 die
Zeile, die man zuerst ansieht; auf der zweiten Saatbasis steht er auf ×1,37 und
damit dicht an der Kante. Geändert wurde am Katalog nichts.

Der Schnitt ist nicht 1/4: Ein Brett trägt in der Regel drei bis fünf Marken
gleichzeitig, die Quoten summieren sich deshalb nicht auf 100 %.

### Siegquote je Einheit auf dem letzten Brett

5.000 Partien zu viert, Schnitt der gezählten Zeilen 34,8 %. Gekürzt auf die
Ränder; die volle Tabelle druckt das Werkzeug.

| Einheit | Gold | Antritte | Quote | zum Schnitt |
|---|---|---|---|---|
| Sturmrufer | 3 | 129 | 55,8 % | ×1,60 |
| Drachenkind | 3 | 600 | 54,8 % | ×1,57 |
| Klingentänzerin | 3 | 2.779 | 54,5 % | ×1,56 |
| Wurzelriese | 3 | 2.217 | 53,9 % | ×1,55 |
| Bogenmeisterin | 2 | 2.028 | 48,7 % | ×1,40 |
| … | | | | |
| Dorfwache | 1 | 9.120 | 25,9 % | ×0,74 |
| Gassendieb | 1 | 17.208 | 23,3 % | ×0,67 |
| Schildknappe | 1 | 12.386 | 21,5 % | ×0,62 |
| Astschütze | 1 | 2.902 | 14,9 % | ×0,43 |
| Funkenlehrling | 1 | 315 | 9,2 % | ×0,26 |
| Irrlicht | 1 | 432 | 8,8 % | ×0,25 |

Drei Zeilen fallen unter die Zählschwelle von 100 Antritten und stehen deshalb
nicht in der Wertung: Grabfürstin (80), Moosheiler (74), Lichtwahrerin (72) —
darunter die Einheit, die in der dritten Messung noch die auffälligste Zahl der
ganzen Tabelle war (siehe Befund 6).

**Die Spitze ist reine 3-Gold-Ware, der Boden reine 1-Gold-Ware**, und der
Abstand ist größer als in jeder Messung davor: ×1,60 oben gegen ×0,25 unten.
Wer bei jedem Kauf einen frischen Laden sieht, wartet eher auf die teure Karte,
statt die billige mitzunehmen — dieselbe Bewegung, die schon in der vierten
Messung stand, jetzt zusätzlich durch die kürzere Partie verschärft.

### Wie oft eine Schwelle überhaupt stand

187.730 Antritte (je Runde ein Eintrag für jeden lebenden Sitz). Gezählt werden
(Antritt, Marke)-Paare — ein Brett kann mehrere Schwellen gleichzeitig halten.

| Marke | ab 2 | ab 4 | ab 6 | Träger im Katalog |
|---|---|---|---|---|
| Krieger | 24.954 | 220 | 0 | 5 |
| Elementar | 667 | 0 | 0 | 5 |
| Meuchler | 61.594 | 883 | 0 | 4 |
| Wächter | 62.948 | 1.095 | 0 | 6 |
| Naturwesen | 6.379 | 38 | 0 | 5 |
| Untot | 99 | 0 | 0 | 2 |
| Drache | 202 | 0 | 0 | 2 |
| **zusammen** | **156.843 (83,5 %)** | **2.236 (1,2 %)** | **0 (0,0 %)** | |

Zum Vergleich, jeweils dieselbe Zeile: dritte Messung 76,4 % / 0,6 % / 0 Fälle,
vierte Messung 102,0 % / 3,3 % / 11 Fälle.

### Wie gemessen wurde

`packages/game-tafelrunde/test/messen.ts` spielt vollständige Partien mit Bots
durch, ohne Oberfläche, alles aus dem Seed. Drei Aufrufer benutzen ihn:

- **Das Werkzeug** `packages/game-tafelrunde/werkzeug/ausgewogenheit.mjs` —
  von Hand zu starten, mit der großen Zahl. Es druckt die Tabellen dieses
  Abschnitts:

  ```
  npm run build --workspace @brauweg/game-tafelrunde
  node packages/game-tafelrunde/werkzeug/ausgewogenheit.mjs --partien 5000 --sitze 4 --mindest 100
  ```

  Schalter: `--partien`, `--sitze` (2–8), `--besetzung`
  (`normal`/`sanft`/`hart`/`gemischt`), `--saat`, `--mindest`, `--json`, dazu
  die vier Stellschrauben der Spielzeit (`--leben`, `--teiler`, `--zeitraffer`,
  `--takt`), mit denen sich ein vorgeschlagener Stand ansehen lässt, ohne ihn
  einzubauen.

- **Das Werkzeug für die Gangarten** `werkzeug/gangarten.mjs` — dieselbe
  Partieschleife, aber ein Sitz spielt `hart` und die drei anderen `normal`.
  Es beantwortet die Frage, die `ausgewogenheit.mjs` bauartbedingt offen lässt
  (dort sind alle Sitze gleich besetzt, sonst misst man die Gangarten statt
  des Katalogs):

  ```
  node packages/game-tafelrunde/werkzeug/gangarten.mjs --partien 400 --stark hart --schwach normal
  ```

  Schalter: `--stark`, `--schwach`, `--partien`, `--sitze`, `--saat` sowie
  `--leben`, `--teiler`, `--zeitraffer`, `--takt` und `--wuerfelkosten`. Die
  letzten fünf stellen einen **vorgeschlagenen** Stand nach, ohne ihn
  einzubauen — genau damit ist Befund 7 unten aufgeklärt worden. Seit dem
  06.09.2026 gilt dasselbe für die Schrauben der Gangart selbst
  (`--schraube polster=0`, mehrfach erlaubt); siehe den Nachtrag im gültigen
  Abschnitt.

- **Das Werkzeug für die Aufstellung** `werkzeug/aufstellungsduell.mjs` (Kern
  `test/aufstellungsduell.ts`, seit dem 19.09.2026) — es beantwortet die
  Frage, die alle drei Werkzeuge oben bauartbedingt offen lassen: **spielt
  eine geänderte Bot-Regel stärker?** Dort benutzt jeder Bot am Tisch
  dieselbe Regel, der Unterschied hebt sich also heraus, ehe der erste Takt
  läuft. Hier wird dasselbe Heer zweimal aufgestellt — nach Regel A und nach
  Regel B — und die beiden Aufstellungen treten gegeneinander an, jede einmal
  auf jeder Seite:

  ```
  node packages/game-tafelrunde/werkzeug/aufstellungsduell.mjs --heere 500 --saaten 3
  ```

  Gemessen am 19.09.2026: **71,7 %** für die Wunschreihe je Rolle
  (06.09.2026) gegen die zwei Extreme davor, über 11.874 Kämpfe aus 2.000
  Heeren. Herleitung, Tabelle je Heergröße und je Rolle in
  `docs/TAFELRUNDE-LAUFWEGE.md`, Abschnitt 9.

- **Das Werkzeug für den Bot selbst** `werkzeug/botduell.mjs` (Kern
  `test/botduell.ts`, seit dem 02.01.2027) — Sitzduell zweier gebauter
  Fassungen: ein Sitz neu, die übrigen alt, der neue Sitz geht reihum. Für
  feste Werte in `bot.ts` und geänderten Code; Regeln und Kampf kommen immer
  aus der alten Fassung:

  ```
  node packages/game-tafelrunde/werkzeug/botduell.mjs --alt <alter dist-Ordner> --partien 1200 --saat a --saat b
  ```

- **Das Werkzeug für die Bewertung** `werkzeug/bewertungsprobe.mjs` (Kern
  `test/bewertungsprobe.ts`, seit dem 22.09.2026) — es prüft nicht den
  Katalog und nicht den Bot, sondern die **Zahl, mit der beide verglichen
  werden**: Sagt `staerke` voraus, was im Monokultur-Turnier gewinnt?
  Ausgegeben wird die Rangkorrelation nach Spearman, und zwar in zwei Zeilen,
  weil `staerke` die Deckung als Parameter nimmt:

  ```
  node packages/game-tafelrunde/werkzeug/bewertungsprobe.mjs --tabelle
  ```

  Am 22.09.2026 steht dort **+0,84 mit Deckung** und **−0,29 ohne** — und
  ohne ist die Vorgabe. Wer zwei Einheiten mit einem blanken
  `staerke({ id, stufe: 1 })` vergleicht, bekommt also eine Rangfolge, die
  der Kampfmessung widerspricht. Für den Bot ist die Vorgabe richtig (bei ihm
  kommt die Reichweite über `umfeldGewinn` herein); für einen Menschen ist
  sie eine Falle, und genau daran ist Befund 6 oben zwei Wochen hängen
  geblieben. **Nachgemessen am 01.01.2027** (drei Saatbasen) steht dort
  +0,53 mit und +0,67 ohne Deckung: Den Widerspruch ohne Deckung gibt es am
  heutigen Stand nicht mehr. Eine **schlechte Korrelation heißt nicht, dass der Bot schlecht
  spielt** — das beantwortet allein `werkzeug/gangarten.mjs`.

- **Die Probe** `test/ausgewogenheit.test.ts` — 400 Partien zu viert, rund
  anderthalb Sekunden, läuft bei jedem Testlauf mit. Sie hält nur fest, was
  wirklich kaputt wäre, und ist keine Abnahme des Katalogs.

Die Grundmessung sind **5.000 Partien zu viert**, alle Sitze mit der Gangart
`normal` besetzt (sonst misst man die Gangarten und nicht den Katalog). Der
Lauf kostet rund 33 Sekunden — deshalb fünf- und nicht fünfhundert Tausend, und
deshalb überhaupt so viele: Die dünnen Marken geben sonst gar keine Aussage
her.

**Zwei Gegenproben, und nur eine bestätigt.** Eine zweite Saatbasis über
dieselben 5.000 Partien (`--saat gegenprobe-v2`) liefert dasselbe Bild —
Krieger ×1,37, Naturwesen ×1,09, Meuchler ×0,93, Wächter ×0,86, Elementar
×0,75, Untot und Drache zu dünn. Eine **gemischte Besetzung** (reihum
sanft/normal/hart, ebenfalls 5.000 Partien) liefert dagegen ein ganz anderes:
Untot ×1,93, Meuchler ×1,32, Krieger ×1,19, Wächter ×0,91, Naturwesen ×0,89,
Drache ×0,55, Elementar ×0,21. Das ist keine Gegenprobe des Katalogs, sondern
eine Aussage über die Gangarten — wer die Sitze ungleich besetzt, misst, wie
verschieden gut die Bots spielen. Der frühere Satz, die gemischte Besetzung
bestätige die Grundmessung, gilt für diesen Stand nicht mehr.

**Was diese Zahlen nicht sind:** eine Aussage über die beste Strategie.
Gemessen ist das Spiel, wie die **Bots** es spielen. Alles, was der Bot nicht
tut — gezielt auf eine Schwelle hinspielen, den Vorrat mitzählen, zwischen
zwei Runden umbauen —, fällt heraus.

### Was auffällt — zum Nachrechnen, nicht nachjustiert

Robin rechnet das Balancing selbst durch; hier steht nur, was die Zahlen sagen.

1. **Der Krieger ist mit ×1,32 die stärkste gezählte Marke** und auf der
   zweiten Saatbasis mit ×1,37 dicht an der oberen Kante von ×1,4. Er zieht
   seit dem Zeitraffer an, und zwar aus einem verstandenen Grund: Wo vorher
   jeder dritte Kampf an der Uhr entschieden wurde, gewinnt jetzt das Brett,
   das sonst auf Zeit gespielt hätte. Die Ladenregel hat daran wenig geändert
   (dritte Messung ×1,27). **Folgerung:** nichts tun, aber beim nächsten
   Eingriff diese Zeile zuerst ansehen.
2. **Drei von sieben Marken sind nicht mehr messbar.** Untot 42, Drache 43,
   Elementar 175 Antritte in 5.000 Partien — die ersten beiden fallen unter die
   Zählschwelle, die dritte steht knapp darüber. Der Weg dorthin ging über
   beide Änderungen: Untot 65 → 32 (dritte) bzw. 128 (vierte) → **42**, Drache
   394 → 204 bzw. 63 → **43**, Elementar 1.260 → 924 bzw. 156 → **175**.
   **Folgerung:** unverändert — ein dritter Träger, dann messen. Am Bonus zu
   drehen, solange die Marke nur über zwei Kopien derselben Einheit zu haben
   ist, misst nicht die Marke. Die Karten dazu liegen auf dem Board; die
   kürzere Partie hat das Problem nicht verursacht, macht es aber schlechter
   messbar.
3. **Die Schwelle 6 bleibt tot, die Schwelle 4 steht in 1,2 %.** Von 187.730
   Antritten hält kein einziger irgendeine Marke sechsfach (dritte Messung 0,
   vierte 11 Fälle). Sechs Träger brauchen mindestens Level 6, und dorthin
   kommt in zehn Runden niemand. Dazu die schon bekannte Ursache — der Bot
   spielt gar nicht auf Marken hin (`MARKEN_GEWICHT` in `bot.ts` ist 25 gegen
   Einheitenstärken von 130 bis 970). **Folgerung:** unverändert — erst dem Bot
   ein echtes Markengewicht geben und neu messen; bleibt die Sechs auch dann
   leer, sind die Schwellen zu hoch angesetzt (2/3/5 statt 2/4/6). Die Probe
   prüft die Sechs nicht mehr — sie käme in 400 Partien nicht ein einziges Mal
   vor.
4. **Fast jede zweite Partie steht zur Halbzeit fest** (43,0 %). Das ist die
   Zeile, an der die beiden Änderungen gegeneinander ziehen. Die Reihe: 100
   Leben 43,0 %, 20 Leben 36,7 %, Zeitraffer 30,6 %, Ladenregel allein 47,3 %,
   jetzt wieder 43,0 %. **Der neue Laden hat den Gewinn des Zeitraffers wieder
   aufgezehrt.** Für einen Auto-Battler ist das nicht ungewöhnlich — wer früh
   gewinnt, hat mehr Gold —, aber es ist die Stelle, an der man sieht, dass die
   beiden Änderungen nicht unabhängig sind.
5. **Der Preisgraben ist tiefer als je zuvor**: ×1,60 (Sturmrufer, 3 Gold)
   gegen ×0,25 (Irrlicht, 1 Gold). Funkenlehrling steht bei ×0,26, Astschütze
   bei ×0,43. Beim Funkenlehrling und beim Irrlicht ist die Ursache bekannt und
   unverändert — Ein-Gold-Magier mit 430 bis 450 Leben und 10 Rüstung sterben,
   bevor sie zweimal geschossen haben. Neu ist der Abstand: Der frische Laden
   bei jedem Kauf macht aus „nimm mit, was da ist" ein „warte auf das Gute".
6. **Der Moosheiler ist unter die Zählschwelle gerutscht** — 74 Antritte statt
   541 in der dritten Messung, mit 2 Siegen. Die Board-Karte zu ihm nennt 541
   Antritte bei ×0,15; diese Zahl stammt aus der Messung **ohne** die
   Ladenregel und gilt für den heutigen Stand nicht mehr. Was bleibt: Er
   gewinnt praktisch nie, und die Ursache ist dieselbe — Heilen gibt es in
   `kampf.ts` noch gar nicht, ohne Fähigkeit ist eine Beistand-Einheit nur eine
   schwache Wache. Was sich geändert hat: Der Bot stellt ihn seit dem neuen
   Laden kaum noch auf, weil er sich etwas Besseres aussuchen kann.
7. **Die Gangart `hart` schlägt `normal` wieder — und diesmal ist auch klar,
   woran es lag.** Über 400 Partien zu viert (`imFeld` in `bot.test.ts`, Sitz 0
   hart gegen drei normale) steht es **140 : 86,7** für den harten Sitz; nach
   der dritten Messung stand dieselbe Zahl bei 77 : 107,7, also umgekehrt. Auch
   die beiden anderen Sprossen sind gewandert: `hart` gegen drei sanfte
   341 : 19,7 (vorher 223 : 59), `normal` gegen drei sanfte 359 : 13,7 (vorher
   267 : 44) — der neue Laden nützt den ausbauenden Gangarten weit mehr als der
   sparsamen. Zwei unabhängig gelaufene Messungen kommen hier Ziffer für Ziffer
   auf dieselben Zahlen.

   **Die Ursache ist eingekreist** (`werkzeug/gangarten.mjs`, je 400 Partien).
   Es war weder die kurze Partie — der Zeitraffer allein bewegt die Zahl bei 20
   Leben von 110 auf 114 — noch der Würfelpreis: Mit wieder eingeschaltetem
   Preis gewinnt `hart` auf dem heutigen Stand sogar deutlicher (174 : 75,3).
   Es war die **alte Ladenregel**: Solange ein Kauf nur seinen Platz leerte,
   bekam `hart` die Feldplätze, die es sich früh erkauft, in einer elf Runden
   kurzen Partie nicht mehr voll — sein Aufstieg war Tempo ins Leere. Beleg auf
   demselben Stand: mit gezähmtem Aufstieg (`aufstiegsReserve` 3, nur bei
   vollem Brett) stand es dort 112 : 96,0 statt 77 : 107,7.

   **Gegenprobe über zwei Saatbasen** (`…-feld` und `gegenprobe-b`), je 400
   Partien, alle vier Werte in dieselbe Richtung:

   | Paarung | gebaut (14 Leben, x2) | langer Stand (20 Leben, x1) |
   |---|---|---|
   | hart : normal | 140 : 86,7 · 139 : 87,0 | 169 : 77,0 · 147 : 84,3 |

   Dazu ein Kontrolllauf: `hart` in allem auf `normal` gesetzt ergibt
   102 : 99,3 — die Messung ist unverzerrt, es gewinnt die Gangart und nicht
   der Sitz 0.

   **Folgerung:** Die Board-Karte „`hart` ist schwächer als `normal`" ist auf
   diesem Stand nicht mehr nachstellbar, und die Probe in `bot.test.ts`
   behauptet die Reihenfolge wieder — mit Saatbasis und Partienzahl im
   Kommentar, und ergänzt um eine vierte Probe, die dasselbe beim langen Stand
   prüft. Die frühere Vorsicht („an einem Tag zweimal gekippt") war richtig,
   solange niemand wusste, warum; was beide Male kippte, war der Laden.
   **Wer den Laden das nächste Mal anfasst, misst die Gangarten mit.**

   Was `hart` dabei trägt, ist die fehlende Patzerquote und nicht das Tempo:
   Kontrolllauf 102 : 99,3, nur ohne Patzer 149 : 83,7, mit den Tempo-Schrauben
   obendrauf 140 : 86,7 — die letzten beiden liegen innerhalb eines
   Standardfehlers (rund 10 Siege bei 400 Partien). Nichts verstellt, weil eine
   Änderung auf eine Zahl innerhalb der Streuung geraten wäre; als eigene Karte
   steht es auf dem Board.
8. **Kein Kandidat für einen Katalogeingriff.** Alle gezählten Marken bleiben
   innerhalb ×0,7 bis ×1,4, alle 22 Einheiten werden aufgestellt, jede Marke
   erreicht ihre erste Schwelle, keine Partie endet an der Rundengrenze oder
   ohne eindeutigen Sieger. Was auffällt, sind Befunde über den **Bot** (2, 3,
   7) und über die **Ladenregel** (4, 5, 6) — nicht über die Werte in der
   Tabelle weiter oben.

---

## Vorgeschichte: die Messungen davor

Fünf Messungen sind dieser vorausgegangen, jede nach einem Eingriff. Die ersten
vier stehen hier in Kurzform, weil ihre vollen Tabellen Zustände beschreiben,
die es nicht mehr gibt; wer sie braucht, findet sie in der Geschichte dieser
Datei. Die fünfte steht oben noch vollständig da, weil die sechste sich Zeile
für Zeile mit ihr vergleicht.

| | erste | zweite | dritte | vierte | fünfte | **sechste (gültig)** |
|---|---|---|---|---|---|---|
| Startleben | 100 | 20 | **14** | 20 | 14 | **12** |
| Zeitraffer | x1 | x1 | **x2** | x1 | x2 | **x2** |
| Neu-Würfeln | 2 Gold | 2 Gold | 2 Gold | **0** | 0 | **0** |
| Laden nach dem Kauf | nur der Platz | nur der Platz | nur der Platz | **ganz neu** | ganz neu | **ganz neu** |
| Schwellen | 2/4/6 | 2/4/6 | 2/4/6 | 2/4/6 | 2/4/6 | **2/3/5** |
| Bot spielt auf Marken | nein | nein | nein | nein | nein | **ja** |
| Runden ⌀ zu viert | 26,5 | 14,7 | 11,1 | 14,1 | 10,6 | **9,5** |
| Spielzeit ⌀ zu viert | — | — | — | — | 7:27 | **7:23** |
| an der Grenze geendet | 18,5 % | 0,0 % | 0,0 % | 0,0 % | 0,0 % | **0,0 %** |
| zur Halbzeit entschieden | 43,0 % | 36,7 % | 30,6 % | 47,3 % | 43,0 % | **34,1 %** |
| mittlere Schwelle gehalten | — | — | 0,6 % | 3,3 % | 1,2 % | **35,2 %** |
| höchste Schwelle gehalten | — | — | 0 Fälle | 11 Fälle | 0 Fälle | **0,3 %** |
| Markenspanne (gezählt) | — | ×0,79–1,15 | ×0,77–1,27 | ×0,76–1,42 | ×0,80–1,32 | **×0,22–1,56** |

**Erste Messung (100 Startleben).** Die Werte trugen die Partie nicht: Zu viert
liefen 18,5 % aller Partien in die Rundengrenze von 30, zu acht 72,6 %, ohne
dass jemand gewonnen hatte. Ein Ausscheiden brauchte rund zwanzig verlorene
Kämpfe.

**Zweite Messung (20 Startleben).** Der Lebensvorrat fiel von 100 auf 20, der
Schaden je Niederlage wird seitdem durch drei geteilt
(`SCHADEN_STUFEN_TEILER`), die Marke **Drache** bekam mit dem Funkenlehrling
einen zweiten Träger und ihr Bonus wurde halbiert, das **Drachenkind** ging von
Tempo 0,85 auf 0,75. Anlass war Robins Vorgabe („stell auf 4 Spieler um, das
reicht völlig, und reduzier auf 20 Leben — es soll ja ein kurzes Handyspiel
sein"). Seitdem endet keine Partie mehr an der Rundengrenze. Ein Nebenbefund
von damals gilt weiter: Was bei Drache half, war der zweite Träger und nicht
der Bonus — mit dem Drachen-Bonus auf null stand die Marke immer noch bei
×1,37. Gemessen wurde also gar nicht die Synergie, sondern „ein Brett, auf dem
zwei teure Einheiten stehen".

**Dritte Messung (Zeitraffer x2, 14 Startleben).** Robins Ziel war
„durchschnittlich 8 Minuten maximum"; eine Partie dauerte 13:31 im Median. Der
Zeitraffer ist die einzige Schraube, die kürzt, ohne eine Runde zu streichen:
Der einzelne Kampf fiel von 35,2 s auf 17,3 s, die an der Höchstdauer
abgeschnittenen Kämpfe von 27,7 % auf 1,8 %, die Partie auf 7:25. Welche
Stellschraube wie viel bringt, steht in **`docs/TAFELRUNDE-SPIELZEIT.md`**.
Warum im Kampf kaum gelaufen WURDE — und was Brettbreite, Reihenzahl,
Reichweiten und Startabstand daran ändern — steht in
**`docs/TAFELRUNDE-LAUFWEGE.md`**. Die Empfehlung von dort ist am 06.09.2026
eingebaut (Arena 5×10); Abschnitt 1 der Datei hält den gebauten Stand fest,
die Abschnitte 2 bis 5 sind die Herleitung auf dem alten Brett.

**Vierte Messung (kostenloses Würfeln, Laden zieht beim Kauf ganz neu).**
Robin: „wir wollen nicht mehr, dass man fürs Rollen Geld ausgeben soll" und
„Nicht nur der gekaufte, dein ganzer Shop aktualisiert sich wenn du etwas
kaufst, du musst dich also immer entscheiden." Gemessen wurde vor allem eines:
Die Zeile „zur Halbzeit entschieden" sprang von 36,7 % auf 47,3 %.

Zwischen der dritten und der vierten stand kurz eine Fassung auf einem
Aufgabenzweig, die die Ladenregel falsch umsetzte (kostenloses Würfeln, aber
nur der gekaufte Platz wurde nachbesetzt). Sie ist nie auf `staging` gelandet
und zählt hier nicht mit.
