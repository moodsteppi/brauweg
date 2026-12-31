# Fangjagd: das offene Haus (Plan)

Stand 27.12.2026, umgesetzt. Löst das Haus mit fünf Zimmern (`SCHUHKARTON-HAUS-PLAN.md`) ab. Die gültigen Regeln stehen in
`SCHUHKARTON.md`; dieses Blatt sagt, was gewünscht war und was daraus folgt.

## Gewünscht

1. Kurze Geschicklichkeitsspiele (Quick-Time) statt Herumstehen, etwa beim Schloss knacken.
2. Die Karte deutlich größer, die einzelnen Etappen aber schneller.
3. Verstecken geht immer irgendwo. Das Alien kann den Tisch (oder sonst etwas) hochheben, dann steht man ungeschützt da. Es muss
   das Ding erst abstellen, bevor es wieder greift. Weht es einen Busch weg, wartet es rund eine Sekunde.
4. Manches verrät einen durch Spuren: ein umgekippter Farbeimer, Schnee am Boden.
5. Alles spielt im ganzen Haus des Alien, und das ist EIN Raum. Der Raum der Menschen ist nur der Start.

## Was daraus wird

| Thema | Lösung |
| --- | --- |
| Karte | 48 × 30 m ohne Innenwände (vorher 30 × 18 m mit fünf Zimmern). In der Ecke steht der Schuhkarton, nur zum Loslaufen; seine drei Wege sind alle offen, durch Spalt und Loch läuft man einfach hindurch. |
| Beginn | Das Alien ist beim Anpfiff schon weg und erledigt sein erstes Minispiel: Vorsprung für die Menschen. |
| Sicht des Alien | Ein Lichtkreis um die Hand statt eines Zimmers. Außerhalb hört es nur und sieht nichts, auch keine Spuren. |
| Verstecke | Rund 35 bewegliche Dinge. Von jeder freien Stelle ist das nächste höchstens 6,5 m weg (Test). |
| Heben | Tisch, Bett, Bank, Hocker, Karton: zugreifen hebt, loslassen stellt ab. Solange etwas in der Hand ist, fängt sie niemanden. |
| Wegwehen | Busch, Papierhaufen, Zeitung: fliegen ein paar Meter weiter, danach eine Sekunde Pause. |
| Ausgänge | Katzenklappe, Fenster, Kellerluke, Lüftungsgitter; je Runde sind drei davon möglich. Jeder hat sein eigenes Knackspiel: Schloss (im grünen Feld tippen), Hebel (links, rechts im Wechsel), Pfeilfolge, Schrauben (halten und loslassen). |
| Schlüssel | Die Ausgänge lassen sich erst knacken, wenn genug Schlüssel aus verschlossenen Kästchen gesammelt sind. Viele kurze Etappen quer durchs Haus statt eines langen Drückens an einer Stelle. |
| Fehler dabei | Es scheppert, und das hört das Alien weit. |
| Spuren | Fußabdrücke im Schnee; wer durch Farbe oder Mehl läuft, hinterlässt danach überall ein paar Tritte. Sie verblassen. |
| Klopfen | Entfällt. Heben und Wegwehen ersetzen es, und das Alien braucht nur noch einen Finger. |
| Schnell erledigte Aufgabe | Statt der Klopfpause: Das Alien hört beim Zurückkommen ungefähr, wo jemand ist. |

## Reihenfolge

Kern (Regeln, Bots, Ausgleich messen) → Bild (Haus, Dinge, Spuren, Licht, Kamera) → Anzeige (Knackspiele, Übung, Anleitung, Texte
de/en) → Doku → Browserläufe hochkant und quer → `npm run build`, `npm run test:ci` → `staging`.
