# Messung 06.12.2026: Regeln der Filler-Überarbeitung

Auftrag: `docs/FILLER-UEBERARBEITUNG-2026-12-06.md`, Punkte 5, 20, 21, 24 und
„Balance-Simulation". Werkzeug: `werkzeug/regeln-messung.mjs` (Bot gegen Bot,
Saaten `saatHex(1000..1999)`, n = 1000, Standardfehler je etwa ±1,6 Punkte).
Gespielt wird mit `fuehreAus`, also mit dem Ende, das der Regelsatz trägt.

Spalten: Gewinnquote Sitz 0 (Anziehender) / Sitz 1 / remis, Ø Zugzahl
(`zug`, Farbzüge über beide Sitze), Ø gebaute Mauern je Sitz, Anteil Partien,
die durch die neue Regel 24 vor Schluss endeten (umkämpfte Felder blieben
neutral; dahinter Ø neutrale Felder), Anteil Partien, die durch frühes
Abschneiden entschieden wurden (der Verlierer erreichte ab einem Zug kein
freies Feld mehr, während der Gewinner noch mindestens zehn offen hatte).

## Extreme (12 × 11, 20 Mauern, Sitz 1 +2 Mauern)

| Vorgabe | Sitz 0 | Sitz 1 | remis | Züge | Mauern S0/S1 | entschieden | abgeschnitten |
|---|---|---|---|---|---|---|---|
| alt (strenge Regel 2, altes Ende) | 51,2 | 47,9 | 0,9 | 65,1 | 20,0 / 21,3 | – | 0,0 |
| **neu** (Regel 20 gelockert, Regel 24) | **52,3** | **47,3** | 0,4 | 41,7 | 15,7 / 16,0 | 40,3 (Ø 12,2 neutral) | 0,0 |

Extreme bleibt ausgeglichen; der Mauerzuschlag +2 bleibt bestätigt. Die
Partie wird gut ein Drittel kürzer, vor allem durch das frühe Ende.

## Build (8 × 7)

| Aufbau | Ausgleich Sitz 1 | Sitz 0 | Sitz 1 | remis | Züge | Mauern S0/S1 | entschieden |
|---|---|---|---|---|---|---|---|
| alt: 10 Mauern, 3 freie Züge, strenge Regel | +1 Mauer | 47,2 | 48,4 | 4,4 | 31,0 | 8,7 / 9,5 | – |
| **C beschlossen**: 6 Mauern, 8 freie Züge, Regel 20 | +1 Mauer | **64,2** | **27,3** | 8,5 | 17,6 | 5,0 / 4,5 | 66,6 |
| dto. | +0 Mauern | 66,2 | 25,0 | 8,8 | 17,8 | 5,0 / 4,4 | 67,5 |
| dto. | +2 Mauern | 63,3 | 28,1 | 8,6 | 17,6 | 5,0 / 4,5 | 66,0 |
| dto. | +3 Mauern | 63,1 | 28,3 | 8,6 | 17,5 | 5,0 / 4,5 | 65,4 |
| dto. | +1 Mauer, +2 Punkte | 60,0 | 35,8 | 4,2 | 17,8 | 5,0 / 4,5 | 66,1 |
| dto. | +1 Mauer, +4 Punkte | 54,5 | 40,0 | 5,5 | 17,9 | 5,0 / 4,6 | 64,7 |
| **A**: dto. | +1 Mauer, +5 Punkte | 54,5 | 45,5 | 0,0 | 17,7 | 5,0 / 4,6 | 68,2 |
| 6 Mauern, **9** freie Züge, Regel 20 | +0 Mauern | 50,4 | 38,7 | 10,9 | 18,1 | 4,2 / 4,6 | 63,7 |
| dto. | +1 Mauer | 48,8 | 39,9 | 11,3 | 18,0 | 4,2 / 4,7 | 63,0 |
| dto. | +2 Mauern | 48,3 | 40,2 | 11,5 | 17,9 | 4,2 / 4,7 | 62,4 |
| **B**: dto. | +1 Mauer, +1 Punkt | **48,8** | **51,2** | 0,0 | 17,8 | 4,1 / 4,7 | 67,3 |
| dto. | +1 Mauer, +2 Punkte | 42,9 | 51,2 | 5,9 | 18,0 | 4,1 / 4,7 | 62,6 |
| 7 freie Züge, Regel 20 | +1 Mauer | 48,2 | 41,2 | 10,6 | 17,8 | 4,9 / 5,4 | 61,1 |

### Zerlegung: Was kippt Build?

Je eine der drei Änderungen zurückgenommen (+1 Mauer):

| | Sitz 0 | Sitz 1 | remis |
|---|---|---|---|
| nur Regel 20 (10 Mauern, 3 freie Züge) | 49,1 | 49,0 | 1,9 |
| 10 Mauern, 8 freie Züge, Regel 20 | 67,0 | 25,1 | 7,9 |
| 6 Mauern, 3 freie Züge, Regel 20 | 41,3 | 55,4 | 3,3 |
| 6 Mauern, 3 freie Züge, strenge Regel | 41,9 | 54,8 | 3,3 |
| 6 Mauern, 8 freie Züge, strenge Regel | 62,6 | 29,6 | 7,8 |

Die gelockerte Mauerregel allein ist ausgeglichen. Es kippt die **gerade**
Zahl freier Züge: Bei acht darf zuerst der Anziehende mauern (Zug 8 ist sein
fünfter), bei drei, sieben oder neun der Nachziehende. Der Mauerzuschlag
ändert daran nichts, weil der Vorrat gar nicht ausgeschöpft wird (Ø 4,5 von
7 Mauern) — es zählt, wer die erste setzt. Ein Punktzuschlag hilft nur
teilweise; +5 steht an der Grenze von `pruefeRegeln`.

### Entscheidung (Niklas, 06.12.2026): B+1 als Startstern

Gewählt ist **B+1**: neun mauerfreie Züge, der Nachziehende baut die erste
Mauer. Den Ausgleich (+1 Mauer, +1 Punkt) bekommt er nicht unsichtbar als
Zuschlag im Regelsatz, sondern als **Sternfeld auf seiner Startecke**
(`startSternSitz1` im Aufbau): Ein Stern bringt wie in Extreme einen Punkt
und eine Mauer, also 6 + 1 Mauern und 2 Punkte ab dem ersten Zug — „Bonus
sichtbar machen". Nachgemessen mit der Vorgabe selbst (kein Schalter):

| Build ab 06.12.2026 | Sitz 0 | Sitz 1 | remis | Züge | Mauern S0/S1 | entschieden |
|---|---|---|---|---|---|---|
| 6 Mauern, 9 freie Züge, Regel 20, Startstern | **48,8** | **51,2** | 0,0 | 17,8 | 4,1 / 4,7 | 67,3 (Ø 6,8 neutral) |

Verworfen: **A** (8 Züge, +1 Mauer +5 Punkte: 54,5 : 45,5) und **C** (wie
zuerst beschlossen: 64,2 : 27,3).

Frühes Abschneiden kam in keiner Messung vor (0 von 1000 in jeder Zeile):
Die gelockerte Regel verbietet weiterhin, einen anderen ganz abzuschneiden,
und der Bot schneidet sich nicht selbst ab.

Nachrechnen, z. B.:

    npm run build
    node packages/game-filler/werkzeug/regeln-messung.mjs --variante build
    node packages/game-filler/werkzeug/regeln-messung.mjs --variante extreme --vorgabe alt
