# Göttingen Battle Royale

Seit dem 19.12.2026, erst nur auf staging. Tom wollte neben dem Zombie-Modus
Göttingen Raid einen zweiten Modus auf derselben Karte: zehn Plätze, jeder
gegen jeden, Absprung aus der Luft mit Gleiter, lila Zone mit Blitzen, drei
Waffenplätze und ein Rucksack, Mülleimer zum Durchsuchen. Fehlende Plätze
füllen Bots. Tom spielt 1 gegen 9 Bots, mit einem Freund 2 gegen 8.

## Wo was liegt

| Teil | Ort |
|---|---|
| Regeln, Ablauf, Inventar, Bots | `packages/royale-kern` (`@brauweg/royale-kern`) |
| Server, eine Runde je Gruppenlink | `packages/server/src/realtime/royale.ts`, WebSocket `/ws/royale` |
| Client | `packages/client/raid/br.html` und `packages/client/raid/br/` |
| Mülleimer | `packages/client/public/raid/welt/muelleimer.json` |
| Kachel auf der Spieleseite | `SpieleNeu.tsx`, Kennung `royale` |

## Warum ein eigenes Paket und ein eigener Client

`raid-kern` und `packages/client/raid/client/` kommen aus Robins Werkstatt
(`werkzeug/nach_broweg.py`). Jede Datei dort trägt den Kopf „dort ändern,
nicht hier“, und der nächste Abgleich überschreibt sie. Battle Royale ändert
deshalb nichts daran. Es benutzt nur, was der Raid schon hat: Welt, Bewegung,
Gleiter, Treffer, Kisten, Figuren, Beutemodelle, Klang und Eingabe.

Eigen sind:

- **`BrRaum`**: Abflug, Zone, Wertung, Inventar mit drei Plätzen und die
  PvP-Bots.
- **Client**: Zonenwand, Blitze, Flugzeug, Minikarte, Warte- und Endbild.

`royale-kern` spricht `raid-kern` als Paket an (`@brauweg/raid-kern/kampf`):

- **Server:** über den Workspace-Link.
- **Browser:** über einen Alias in `raid/vite.config.ts` auf die Quellen.

Beide Seiten nutzen so dieselben Module.

`royale-kern` steht alphabetisch hinter `raid-kern`. Deshalb ist dessen
`dist` beim Wurzel-Build schon da.

## Ablauf einer Runde

1. **Warteraum:** Der erste Mensch öffnet den Link. Dann wartet der Server
   25 s auf Freunde, „Sofort starten“ verkürzt das. Wer denselben Link öffnet
   (`?gruppe=`), kommt in dieselbe Runde. Freie Plätze füllen Bots.
2. **Abflug:** Das Flugzeug quert den Startkreis. Leertaste springt ab, sonst
   springt man am Ende der Strecke automatisch. Unter 185 m öffnet die
   Leertaste den Gleiter, unter 45 m geht er von selbst auf.
3. **Zone:** fünf Stufen, alle Werte in `royale-kern/src/regeln.ts`.
   - Vor dem ersten Schrumpfen schadet sie nicht. Frühe Springer landen oft
     außerhalb des Startkreises.
   - Danach kostet sie 4 bis 25 Leben je Sekunde.
   - Draußen ist der Dunst so dicht, dass man kaum etwas sieht.
4. **Ende:** Wer zuletzt steht, gewinnt. Nach 20 s Wertung beginnt der
   Warteraum neu. „Nochmal“ startet sofort, sobald kein Mensch der Runde mehr
   lebt.

Den Ablauf (Kreise, Flugbahn) würfelt der Server einmal je Runde und schickt
ihn im `start`. Danach geht nur noch die Rundenzeit über das Netz. Zone und
Flugzeug rechnet der Client mit denselben Funktionen nach (`ablauf.ts`).

## Inventar

- **Drei Waffenplätze**, frei belegt. Ist alles voll, ersetzt eine neue Waffe
  die in der Hand, und die alte fällt mit ihrem Magazin daneben.
- **Rucksack:** Munition je Sorte, Verbände und Erste Hilfe, je mit Obergrenze.
  - Ein Verband heilt bis 75.
  - Nur die Erste Hilfe heilt bis 100.
- **Tasten:** 1–3 Waffe, 4 Verband, 5 Erste Hilfe.
- Eine gefundene Waffe hat ein volles Magazin. In `Ding.n` steht dafür 1, ab 2
  ist es eine abgelegte Waffe mit n − 2 Patronen.

## Mülleimer

Die Eimer stecken als Teil der Stadtkacheln im Bild. Es sind die magentafarbenen
Deckel, Material 76.

- **Herkunft der Positionen:** Gewonnen am 19.12. aus allen Kacheln. Vertices
  mit Material 76 nehmen, auf 0,9 m bündeln, mindestens 8 Punkte je Bündel.
  Ergebnis: 688 Eimer, gespeichert als `[x, y, Deckelhöhe]` in
  Datenkoordinaten.
- **Durchsuchen:** E halten, genau wie bei Kisten. Heraus kommen ein bis zwei
  Sachen oder „nur Müll“.
- **Im Bild:** Goldene Funken zeigen, welche Eimer noch nicht durchsucht sind.

Wer die Stadtkacheln neu backt, muss die Datei neu erzeugen. Das Skript lag
nur im Arbeitsordner der Sitzung, die Regel steht oben.

## Prüfen

```bash
npm test --workspace @brauweg/royale-kern   # eine ganze Runde mit 10 Bots bis zum Sieger
npm run dev:raid --workspace @brauweg/client  # dann http://localhost:5175/raid/br.html?offline
```

`?offline` spielt ohne Server gegen neun Bots mit demselben Code. Über
`window.spiel` sind Zustand und Fernsteuerung für Proben erreichbar.

## Noch nicht drin

- Autos. Sie fahren im Raid, hier stehen keine.
- Teams.
- Zuschauen über die Kamera hinaus.
- Ein eigenes gezeichnetes Titelbild. Bis dahin ist `br-titel.webp` ein Bild
  aus dem Spiel.
