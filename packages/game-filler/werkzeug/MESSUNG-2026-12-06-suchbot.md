# Messung 06.12.2026: Suchbot gegen Grundbot

```
npm run build --workspace @brauweg/game-filler
node packages/game-filler/werkzeug/suchbot-duell.mjs --nebel 100 --klar 100 --build 100 --extreme 100 --viert 50 --faeden 11
```

Saaten 0 bis 99 (`saatHex`, dieselben wie bot-duell.mjs). Zu zweit jede Saat
zweimal, der Suchbot einmal auf jedem Sitz — 50 % hieße gleich stark. Zu
viert ein Suchbot gegen drei Grundbots, reihum auf jedem Sitz — gleich stark
hieße 25 %. Regeln: Vorgabe vom 06.12.2026 (Build B+1 mit Startstern,
gelockerte Mauerregel, Extreme zu viert mit neun Farben, Auto-Ende).

| Spielart | Partien | Siege Suchbot | Siege Grundbot | remis | p | Punkte Such/Grund | Mauern je Partie Such/Grund |
|---|---|---|---|---|---|---|---|
| nebel | 200 | 51,0 % | 41,0 % | 8,0 % | 0,161 | 27,1 / 26,2 | – |
| klar | 200 | 89,5 % | 7,0 % | 3,5 % | < 0,001 | 29,9 / 23,0 | – |
| build | 200 | 79,0 % | 21,0 % | 0,0 % | < 0,001 | 29,8 / 22,2 | 4,0 / 4,1 |
| extreme | 200 | 74,5 % | 25,0 % | 0,5 % | < 0,001 | 82,4 / 50,0 | 13,5 / 14,2 |
| extreme zu viert (1 gegen 3) | 200 | 37,0 % | 63,0 % (alle drei) | 0,0 % | < 0,001 (gegen 25 %) | 41,7 / 32,0 | 11,8 / 10,0 |

p: exakter Binomialtest — zu zweit Siege gegen Niederlagen (Remis fallen
heraus), zu viert Siege gegen 25 %.

## Je Persönlichkeit

| Persönlichkeit | Partien zu zweit | Siege | Partien zu viert | Siege |
|---|---|---|---|---|
| Blocker | 208 | 69,2 % | 50 | 42,0 % |
| Gierig | 208 | 76,9 % | 50 | 36,0 % |
| Mauersparer | 192 | 70,3 % | 50 | 32,0 % |
| Sternjäger | 192 | 77,6 % | 50 | 38,0 % |

Alle vier schlagen den Grundbot. Mauern zurückzuhalten kostet in Extreme
Partien: Mit stärkerer Frühmarge (3 bzw. 6 Felder statt 1,5) fiel der
Mauersparer dort auf 44 bzw. 34 % — Extreme entscheidet sich im frühen
Mauerkrieg. 1,5 ist der Kompromiss: Er baut bis Zug 24 sichtbar weniger als
der Blocker (Test `suchbot.test.ts`) und gewinnt trotzdem.

## Rechenzeit

Je Aufruf von `suchZug`, Suchbot gegen Suchbot, ein Faden, Windows-Rechner
(Mood-XPS), drei Partien je Zeile:

| Spielart | Schnitt | 95 % | max |
|---|---|---|---|
| nebel | 0,2 ms | 0,3 ms | 3 ms |
| klar | 14 ms | 19 ms | 29 ms |
| build | 14 ms | 21 ms | 30 ms |
| extreme | 36 ms | 52 ms | 78 ms |
| extreme zu viert | 15 ms | 22 ms | 29 ms |

Unter Last (elf Fäden der Messung oben) lag Extreme bei 63 / 109 / 301 ms —
der Höchstwert enthält das Aufwärmen der JIT. Ein Handy rechnet grob drei-
bis fünfmal langsamer: im Schnitt deutlich unter 0,3 s, auch im
schlechtesten gemessenen Zug unter einer Sekunde. Begrenzt ist die Suche
nach Knoten (`KNOTEN` = 9000 je Zug), nie nach Zeit.

## Was unterwegs gemessen wurde (Einstellung)

Kleinere Läufe, 30 bis 60 Saaten, Saaten 0 ff.:

- **Nebel.** Tiefe 3 nur über eigene Züge: 14 % Siege — die Vorausschau
  schiebt gute Züge vor sich her, weil Warten ohne Gegner nichts kostet.
  Mit Abschlag je Zug und engerem Gleichstandsfenster 32 %, Tiefe 2 immer
  noch 35,5 %, **Tiefe 1 mit Randerwartung 51 %**. Im Nebel trägt
  Vorausrechnen nicht; deshalb dort ein Zug plus Schätzung.
- **Extreme ohne Wegterm**: 51 % (Klar schon 91 %). Endstände wie 10 zu 130
  nach 14 Zügen: Extreme ist ein Mauerkrieg. Die gegnerischen Mauern im
  ersten Gegenzug mitzuspielen (`drohungen`) allein brachte wenig, erst der
  Wegterm (Gewicht 0,3, Tiefe 4) hob auf 75–78 %.
- **Mauerkandidaten**: fünf statt acht je Zug — acht teilten sich das
  Restbudget so knapp, dass der Blocker in Extreme von 68 auf 56 % fiel.
- **Zu viert**: Gegner als stärkster allein 37,5 %, als Schnitt 44 %, als
  1,5 × Schnitt 50 % (120 Partien je Einstellung). Die große Messung oben
  liefert 37 % — die kleinen Läufe streuten nach oben, der Abstand zu 25 %
  bleibt deutlich.
