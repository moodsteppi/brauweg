# Schuhkarton

Rundenspiel für zwei bis vier Leute, eigene Seite `/schuhkarton`, kein `GameModule` und kein Kartentisch.
Ein riesiges, freundliches Alien hält einen bis drei kleine Menschen in einer offenen Bastelschachtel. Sie sammeln Teile,
bauen sich Leitern und klettern hinaus. Es fischt nach ihnen und stellt sie unter Gläser.

Stand 24.12.2026: Die Seite zeigt das neue Spiel, im Code **Fangjagd** (`jagd/`). Das alte Spiel mit Puppenhaus und
Wünschen ist nur abgehängt: Seine Dateien liegen noch neben `jagd/` und haben eigene Tests, aber niemand ruft sie auf.
Die Zahlen sind Startwerte und noch nicht mit Leuten erspielt.

Sichtbar ist das Spiel auf Staging und in der Entwicklung, in der Produktion nicht
(`packages/server/src/umfang.ts` und `packages/client/src/umfang.ts`, Kennung `schuhkarton`).

## Das Spiel

- **Ziel.** Eine Runde dauert 6 Minuten. Die Menschen gewinnen, sobald genug hinaus sind (allein 1, zu zweit 1, zu dritt 2).
  Das Alien gewinnt mit Ablauf der Zeit oder wenn dafür nicht mehr genug Menschen übrig sind.
- **Hinaus.** Drei Ebenen (2,5 m, 5 m, Sims 7,5 m). Auf dem Sims „Raus!“ eine Sekunde halten.
- **Teile** kommen durch Klappen in der Wand, mit dem Zug, aus dem Knopfautomaten und aus der Tasche des Alien, wenn es
  danebengreift. Vier kleine passen in die Tasche, ein großes (Brett, Ballon) in die Arme.
- **Bauen.** Leiter, Hakenseil, Sprungfeder, Rampe, Ballonkorb, Blinklampe, Pappdach. Höchstens sechs stehen zugleich. Das
  Alien kann sie abreißen.
- **Fangen.** Wer gegriffen wird, zappelt und landet unter einem der zwei Gläser. Andere heben es an, sonst geht es nach einer
  Weile von selbst auf. Beim dritten Fang bleibt es zu.
- **Verdeckt.** Wer unter einer Plattform oder einem Pappdach steht, fehlt dem Alien ganz.
- **Klopfen** macht in der Nähe benommen, **Schütteln** lässt alle Kletternden fallen.
- **Das Alien muss weg.** Etwa jede Minute ruft sein Alltag (Kessel, Fliege, Suppe, Kabel, Socken): 4 s Ruf, 2 s Weggehen,
  5 bis 16 s Minispiel, 2,5 s Rückkehr. Solange sieht es die Schachtel nicht und erfährt nur, wer entkommt.
- **Endspurt.** In der letzten Minute kommt der Nachschub doppelt so schnell.

Jede Zahl steht in `packages/schuhkarton-kern/src/jagd/werte.ts`, jedes Maß in `jagd/arena.ts`, sonst nirgends.

## Starten in der Entwicklung

```bash
npm install && npm run build                                  # im Wurzelverzeichnis
DATABASE_URL=pglite PORT=3000 node packages/server/dist/src/index.js
npm run dev --workspace @brauweg/client                       # http://localhost:5173/schuhkarton
```

Zum Ausprobieren zu zweit zwei Browserprofile oder ein normales und ein privates Fenster nehmen. Der Platz liegt im
`sessionStorage`, zwei Reiter desselben Fensters sind also auch zwei Leute; ein **duplizierter** Reiter übernimmt
dagegen den Platz des ersten.

Ohne Server: `http://localhost:5173/src/schuhkarton/jagd/proben/runde.html?rolle=alien&menschen=3&lage=pflicht`. Alle Schalter
stehen im Kopf von `jagd/proben/runde.tsx`, daneben liegen Proben für Arena, Bauwerke, Oberfläche und Minispiele.
`probe.szene.messung` in der Konsole nennt Zeichenaufrufe, Dreiecke und Bilder je Sekunde.

```bash
npm test --workspace @brauweg/schuhkarton-kern
npm run build --workspace @brauweg/server && node --test packages/server/dist/test/schuhkarton.test.js
cd packages/client && npx vitest run src/schuhkarton
```

## Aufbau

```
packages/schuhkarton-kern/src/jagd            Regeln: ohne Netz, ohne Uhr, ohne Browser; Zufall nur aus dem Startwert
packages/server/src/realtime/schuhkarton.ts   Räume, Plätze, Takt, Wiederkommen
packages/client/src/schuhkarton
  Schuhkarton.tsx                 Eingang, Warteraum, Runde, Ergebnis
  netz.ts                         Leitung, Wiederkommen, setzt die Sicht aus den Änderungen zusammen
  modelle/alien, modelle/mensch   Alien und Menschen
  jagd/spielablauf.ts             Zeitabgleich + Verlauf + Vorhersage = ein Bild
  jagd/szene.ts, jagd/kamera.ts   three.js im Bildtakt, ohne React
  jagd/anschluss.ts               Szene, Klang und Steuerung auf einer Fläche
  jagd/Spielflaeche.tsx           dieselbe Fläche mit Anzeige und Minispiel darüber
  jagd/eingabe/                   Laufen, Umsehen, Hand; alle Knöpfe und übrigen Tasten gehören oberflaeche/tasten.ts
  jagd/oberflaeche/               Anzeige, Baurad, Anleitung, Ergebnis
  jagd/minispiele/  jagd/modelle/  jagd/klang/  jagd/proben/
```

Der Server nimmt den Kern aus `dist`, der Client aus der **Quelle** (Alias in `vite.config.ts`, `vitest.config.ts` und
`tsconfig.json`), weil der Bau im Wurzelverzeichnis alphabetisch läuft und `client` vor `schuhkarton-kern` kommt. Der
Client importiert nur Unterpfade wie `@brauweg/schuhkarton-kern/jagd/arena`.

Maße: 1 Einheit = 1 Meter, y nach oben, x nach rechts, z zum Alien hin. Der Innenboden reicht von 0 bis 24 und 0 bis 12.

## Regelteile

Jede Datei exportiert eine Fabrik für ein Objekt mit `name`, `start`, `schritt` und `handeln` (`Regelteil` in `jagd/typen.ts`).

- `runde.ts` ruft sie in fester Reihenfolge: was sich unter den Füßen bewegt, dann die Bots, dann die Bewegung, dann der Rest.
  Bei Aktionen fragt sie in **anderer** Reihenfolge, das Besondere vor dem Allgemeinen. Beide Listen stehen dort mit Begründung.
- Wer in `handeln` `true` liefert, beendet die Suche; deshalb nur dann, wenn die Aktion wirklich gewirkt hat.
- Zustand gehört in die Welt, private Merker in die Fabrik. Eine Variable auf Modulebene teilten sich alle Räume.
- Zufall nur über `k.zufall()`, nie `Math.random`, `Date` oder `performance`.
- Bots sehen nur, was ein Gerät auf ihrem Sitz sähe. Ihre Zahlen (`jagd/bots/werte.ts`) sind keine Spielregeln.

### Was verborgen bleibt

`jagd/sicht.ts` ist die **einzige** Stelle, die etwas aus der Welt herausgibt, als Liste des Erlaubten. Wer ein Feld ergänzt,
ergänzt den Test. Ist das Alien weg, stehen in seiner Sicht keine Figuren, Teile, Baustellen und Bauwerke; Gläser und
Nachschub sind auf neutral gestellt. Das ist Schutz und nicht Gestaltung: Auch wer die Leitung mitliest, erfährt nichts.

### Festlegungen, die man nicht im Code sucht

- Wer nach 45 s nicht zurück ist, dessen Platz spielt ein Bot. Kommt die Person später in derselben Runde zurück, bekommt
  sie ihn wieder.
- „Alien auslosen“ würfelt über alle Plätze, auch die der Bots.
- Den Ruf sagt nur die Anzeige an, mit einem Balken für die vier Sekunden. Das Minispiel legt sich erst ab „geht“ darüber.

## Protokoll `/ws/schuhkarton`

JSON über WebSocket; Typen in `jagd/protokoll.ts`. `PROTOKOLL` hochzählen, sobald ein altes Gerät die Änderung nicht versteht.

| Gerät → Server | Bedeutung |
| --- | --- |
| `neu {name, plaetze}`, `beitreten {name, code}`, `weiter {code, schluessel}` | erste Nachricht der Leitung |
| `plaetze`, `alien`, `start`, `nochmal` | nur Gastgeber |
| `tun {a}` | eine Aktion der Runde |
| `ping {z}`, `verlassen` | |

| Server → Gerät | Bedeutung |
| --- | --- |
| `zugang {code, schluessel, ich}` | Platz zugeteilt; mit dem Schlüssel kommt man wieder |
| `lobby {lobby}` | bei jeder Änderung |
| `sicht {voll, s}` | 20-mal je Sekunde; `voll` nur zu Beginn einer Leitung |
| `fehler {grund, fatal}`, `pong {z}` | |

- **Sichten sind Änderungen** (`jagd/sichtpost.ts`). Beide Seiten rechnen dieselbe letzte Sicht einen Takt weiter (Uhr, Zug,
  Pausen), geschickt wird nur, worin die echte davon abweicht. Ganze oberste Felder zu schicken kostete rund 41 kB/s je
  Mensch, so sind es 3 bis 5. Kommt ein Feld dazu, das jeden Takt anders ist, gehört es in `laufeWeiter`, sonst wächst das still.
- Schließcode `4002`: Derselbe Platz wurde auf einem anderen Gerät geöffnet, das alte verbindet nicht neu.
- `leseAktion` prüft jede Aktion auf Form und Wertebereich, `rolleVon` die Rolle, `Runde.handeln` den Zustand.
- Der Client rechnet das Laufen mit derselben `jagd/bewegung.ts` voraus wie der Server. Wer es verändert, ändert es **nur**
  dort, sonst ruckelt die eigene Figur.
- `node packages/server/dist/test/schuhkarton-rechenzeit.js` misst Rechenzeit und Bytes durch das echte Gateway.

## Modelle

Die Signaturen stehen in `modelle/schnittstellen.ts`, welche Modelle das Spiel benutzt, in `jagd/modelle/auswahl.ts`. `gruppe`
liegt im Ursprung und wird von der Szene bewegt, `entsorgen()` gibt Geometrien und Materialien frei. Alles entsteht im Code,
es wird keine Modelldatei geladen.

`jagd/modelle/vorrat.ts` baut sie im Warteraum Stück für Stück, in der Runde werden sie nur noch genommen. Damit nichts beim
ersten Auftauchen stockt, zeichnet `waermeVor()` in `jagd/szene.ts` alles einmal vor der Runde. Neue Modelle gehören in beide.

Ziel am Handy: höchstens 60 Zeichenaufrufe und 120.000 Dreiecke im ganzen Bild. Schafft ein Gerät die Bilder nicht, schaltet
die Szene von selbst auf `niedrig` (ohne Schattenkarte); ein Handy beginnt dort. `?guete=hoch|niedrig` legt es fest.

## Steuerung

| | Handy (quer) | PC |
| --- | --- | --- |
| Mensch läuft / sieht sich um | linker Daumen / rechts wischen | WASD oder Pfeile / Maus ziehen |
| Mensch springt | Knopf | Leertaste |
| Mensch tut (aufheben, bauen, befreien, zappeln, raus) | großer Knopf | E |
| Mensch baut | Knopf, dann Baurad | B, dann 1 bis 7 |
| Mensch gibt Zeichen | Knopf | Q |
| Alien führt die Hand | ein Finger, die Hand liegt etwas darüber | Maus |
| Alien greift | Finger kurz ruhen lassen, loslassen öffnet | linke Maustaste halten |
| Alien klopft / schüttelt | zwei Knöpfe | 1 / 2 |
| Alien sieht alles | zwei Finger zusammen | Mausrad |

Das Menü an der Uhr öffnet zwei Regler, Musik und Geräusche. Sie stellen die gemeinsame Ton-Einstellung aus
`packages/client/src/klang.ts`; sie gilt also in allen Spielen und bleibt nach dem Neuladen.
