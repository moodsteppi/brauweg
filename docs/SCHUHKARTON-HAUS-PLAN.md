# Fangjagd: Flucht aus dem Haus (Entscheidungen)

Stand 25.12.2026, umgesetzt und am 27.12.2026 vom offenen Haus abgelöst
([`SCHUHKARTON-OFFENES-HAUS-PLAN.md`](SCHUHKARTON-OFFENES-HAUS-PLAN.md)). Wie das Spiel heute ist, steht in
[`SCHUHKARTON.md`](SCHUHKARTON.md). Hier steht, was entschieden wurde, von wem und warum.

## Der Auftrag

Die Welt soll größer sein. Man beginnt in einem Startraum, muss dort heraus und dann aus dem Haus. Es gibt verschiedene
Ausgänge (Tür einen Spalt offen, Loch in der Wand, Loch im Boden). Das Alien muss zwischendurch seine Aufgaben machen; in der
Zeit läuft man weg, und danach muss es einen wiederfinden. Die Anzeige soll am Handy deutlich einfacher und kleiner werden.

## Freigegeben (vom Auftraggeber mit „Ja“ bestätigt)

- **Bauen raus:** nur noch laufen, verstecken, entkommen. Tasche, Baumenü, Knöpfe-Währung und Zug fallen weg.
- **Haus:** Startraum, Kinderzimmer, Flur, Küche, Wohnzimmer, dann der Garten als Ziel.
- **Ausgänge:** Türspalt, Loch in der Wand, loses Bodenbrett mit Kriechgang. Aus dem Haus: Katzenklappe, gekipptes Fenster,
  Kellerluke. Welche offen sind, wechselt jede Runde.
- **Alien:** Es sieht nur den Raum, in dem seine Hand gerade ist. Rennen und knarrende Türen verraten einen kurz, Schleichen
  nicht. Nach jeder Aufgabe beginnt es wieder im Startraum.
- **Gefangen:** wie bisher unters Glas im Startraum, andere können befreien.
- **Anzeige:** oben klein Zeit und Leben, links laufen, rechts ein großer Knopf, der sich der Lage anpasst, und ein kleiner zum
  Springen. Hochkant und quer.
- **Bots** lernen das Haus mit; der Ausgleich wird neu gemessen.

## Eigene Festlegungen (beim Bauen entschieden, jede lässt sich einzeln ändern)

- **Schütteln fällt weg.** Es warf Kletternde ab; ohne Leitern hat es keine Wirkung. Klopfen bleibt und scheucht Versteckte auf.
- **Klettern an Leiter, Netz und Seil fällt weg**, ebenso die Zeichen-Auswahl (acht Gesten): In der neuen Anzeige ist kein Platz.
- **Grundriss:** steht in `SCHUHKARTON.md`. Die Ausgänge ins Freie liegen in Flur, Wohnzimmer und Küche, keiner neben dem Startraum:
  Man muss immer erst durchs Haus.
- **Durchgänge** laufen geführt ab (wie das Hochziehen an Kanten): ein Druck auf den großen Knopf, dann dauert es seine Zeit.
  Je Runde sind zwei von drei Wegen aus dem Startraum und zwei von drei aus dem Haus offen; verschlossene sieht man als solche.
- **Ausgänge ins Freie klemmen** und müssen aufgedrückt werden (26 bis 33 s allein). Ohne das war die Runde nach der ersten Aufgabe
  des Alien vorbei: Alle liefen in einem Zug hinaus. Was geschafft ist, bleibt; Helfer machen es schneller. Es genügt ein Druck,
  Weglaufen bricht ab. Dauerhaftes Tippen wäre am Handy die Hälfte der Runde.
- **Alle müssen raus.** Vorher genügte zu dritt, dass zwei entkamen. Jetzt lohnt es sich zurückzugehen und jemanden zu befreien.
- **Der dritte Fang derselben Person beendet die Runde.** Dass alle zugleich im Glas sitzen, beendet sie nicht mehr; dann geht das
  erste Glas nach 8 s auf. Sonst wäre eine Runde zu zweit oft nach 30 Sekunden verloren.
- **Unter dem Boden** kann die Hand niemanden greifen. Im Türspalt, im Loch, in Klappe und Fenster schon.
- **Klopfen scheucht auf:** 2,5 s lang schützt danach kein Versteck. Sonst säße man unter dem Tisch die Zeit ab.
- **Zu Beginn klopft es 24 s lang nicht,** also bis zum ersten Ruf. Ein nachgestellter Neuling, der sich versteckt, solange die
  Hand im Zimmer ist, saß sonst in 40 von 100 Runden im Glas, bevor das Alien auch nur einmal weg war. Jetzt in keiner, und er
  gewinnt 71 von 100 Runden gegen das Alien der mittleren Stärke.
- **Der erste Hinweis heißt „Versteck dich, bis es weg muss!“,** nicht „Raus aus dem Zimmer!“. Derselbe Neuling, der sofort losrennt,
  gewinnt nur 15 von 100 Runden. Den Satz zum Zimmer gibt es, sobald das Alien weg ist.
- **Zappeln** lohnt sich weit weg von den Gläsern: Vom fernsten Ausgang kommt man gerade noch los, aus dem Flur nicht.
- **Läuft die Zeit ab,** während jemand durch einen Ausgang ins Freie steigt, wartet das Ende auf ihn.
- **Der erste Ruf zur Aufgabe** kommt nach 14 bis 22 s, damit die Flucht aus dem Startraum schnell losgeht. Bis dahin bewacht das
  Alien diesen Raum.
- **Runde:** 240 statt 360 s, Endspurt 45 statt 60 s.
- **Die Kamera der Menschen** schaut steiler hinab; Wände zwischen ihr und der Figur fallen weg wie bei einem Puppenhaus. Für das
  Alien sind alle Wände auf Kniehöhe abgeschnitten.
- **Anzeige:** Der große Knopf ist nur da, wenn es etwas zu tun gibt. Der zum Springen sitzt fest in der Ecke, damit der Daumen ihn
  blind findet. Beim Alien liegt dort die Übersicht. Schleichen ist kein Knopf, sondern der halbe Ausschlag am Stick. Was das Alien
  außerhalb des Bilds hört, zeigt ein Pfeil am Rand. Die fünf Aufgaben des Alien haben eine eigene Anordnung für hochkant.
- **Name:** Das Spiel heißt weiter „Schuhkarton“, obwohl es jetzt ein Haus aus Pappe ist. Umbenennen war nicht gefragt.

## Aufbau

| Teil | Datei | Was |
|---|---|---|
| Karte | `schuhkarton-kern/src/jagd/arena.ts` | Räume, Wände, Möbel, Gläser, Durchgänge, Geometrie-Helfer |
| Durchgang | `.../durchgang.ts` (neu) | Wer darf hinein, Weg und Dauer, Ende (Garten = entkommen), Knarren |
| Geräusche | `.../geraeusch.ts` (neu) | Rennen und Knarren als ungenauer Ort für das Alien |
| Sicht | `.../sicht.ts` | Das Alien sieht nur den Raum seiner Hand |
| Bots | `.../bots/*` | Wege durch Räume, Verstecken, Suchen |
| Haus | `client/.../jagd/modelle/haus.ts` | Räume, Möbel, Garten und Ausgänge; ersetzt `arena.ts` |
| Bild | `client/.../jagd/{szene,kamera,freiblick}.ts` | Aufgeschnittene Wände, dunkle Räume, Geräuschringe |
| Anzeige | `client/.../jagd/oberflaeche/*` | wenige kleine Teile, hochkant und quer |

## Ausgleich

Im Spiel laufen Bots immer auf mittlerer Stärke, also zählt vor allem die. Gemessen mit Bots gegen Bots (`jagd-ausgleich-simulation.js
300 --ab 20001`, je Besetzung 300 Runden). In der Schachtel gewannen die Menschen zuletzt allein 44 %, zu zweit 56 %, zu dritt 47 %.

| Besetzung | Siege der Menschen | Dauer im Mittel | Fluchten, während das Alien weg ist |
|---|---|---|---|
| allein | 63 % ± 6 | 117 s | 36 % |
| zu zweit | 54 % ± 6 | 130 s | 39 % |
| zu dritt | 56 % ± 6 | 134 s | 29 % |

Zusammen 58 % ± 3. Keine Runde endete durch die Uhr und keine vor 60 s, die kürzeste dauerte 71 s. Das Alien ist je Runde etwa zweimal weg.
Leicht und schwer liegen bei 55 % und 50 % (je 240 Runden, ± 6). Den kleinen Vorsprung der Menschen lassen wir stehen: Wer neu ist,
spielt schwächer als ein Bot. Mit Menschen ist das noch nicht erspielt; die Stellschrauben stehen in `werte.ts`.

## Worauf zu achten ist

- Zwei Finger zugleich: laufen und den großen Knopf drücken.
- Verbindung weg, während jemand im Kriechgang steckt: Er kommt am anderen Ende heraus und bleibt nicht unter dem Boden.
- Alle sitzen im Glas, während das Alien fort ist: Die Runde endet nicht vorzeitig, Gläser gehen von selbst auf.
- Zeit läuft ab, während jemand durchs Fenster steigt.
- Handy wird mitten in der Runde gedreht: Anzeige und Kamera passen sofort, nichts hängt unter dem Finger fest.
