# Schuhkarton

Rundenspiel für einen bis vier Leute, eigene Seite `/schuhkarton`, kein `GameModule` und kein Kartentisch.
Ein riesiges, freundliches Alien hält einen bis drei kleine Menschen in einer offenen Bastelschachtel. Sie sammeln Teile,
bauen sich Leitern und klettern hinaus. Es fischt nach ihnen und stellt sie unter Gläser. Leere Plätze spielen Bots.

Im Code heißt das Spiel **Fangjagd** und liegt in `jagd/`. Das frühere Spiel mit Puppenhaus und Wünschen ist seit dem
24.12.2026 gelöscht; wer es nachlesen will, findet es im Verlauf vor diesem Tag. Die Zahlen sind Startwerte und noch nicht mit
Leuten erspielt.

Sichtbar ist das Spiel auf Staging und in der Entwicklung, in der Produktion nicht
(`packages/server/src/umfang.ts` und `packages/client/src/umfang.ts`, Kennung `schuhkarton`).

## Regeln

Jede Zahl steht in `packages/schuhkarton-kern/src/jagd/werte.ts`, jedes Maß in `jagd/arena.ts`, sonst nirgends. Die Tabellen
hier sind zum Nachlesen; weichen sie ab, gilt der Code.

### Ziel

- Eine Runde dauert 360 s. In den letzten 60 s, dem **Endspurt**, kommt der Nachschub doppelt so schnell.
- **Menschen** gewinnen, sobald genug entkommen sind: allein 1, zu zweit 1, zu dritt 2.
- **Das Alien** gewinnt mit Ablauf der Zeit, wenn für dieses Ziel nicht mehr genug Menschen übrig sind, oder wenn ab zwei
  Menschen alle übrigen zugleich im Glas sitzen. Fällt eine Flucht in denselben Takt, zählt die Flucht.
- **Hinaus** geht es über drei Ebenen: 2,5 m, 5 m und der Sims auf 7,5 m. Dort „Raus!“ eine Sekunde halten.

### Nachschub

| Weg | Wann | Was |
| --- | --- | --- |
| Klappen (vier, in den Wänden) | alle 16 s eine, klappert 4 s vorher | 2 Teile, 0,8 s öffnen |
| Zug (drei Wagen, 3 m/s) | hält alle 40 s für 5 s | 1 Teil je Wagen, auch im Fahren zu nehmen |
| Knopfautomat (auf der ersten Ebene) | jederzeit, liefert nach 2 s | 3 Knöpfe für 1 von 3 Teilen |
| Tasche des Alien (3 Teile) | bei Fehlgriff und Befreiung | je 1 Teil |

Der Zug schiebt, wer auf dem Gleis steht, ohne Schaden zur näheren freien Seite. Die Lok zählt dabei wie ein Wagen, trägt aber
kein Teil. Aus der Tasche fällt ein Teil je geöffnetem Glas, egal wie viele darin saßen, und nur, wenn Mitspieler es öffnen.
Wer gefangen wird, verliert alles, auch die Knöpfe. Höchstens 24 Teile liegen lose da (ohne Knöpfe), sonst weicht das älteste.

Vier kleine Teile passen in die Tasche, ein großes (Brett, Ballon) in die Arme. Federn und Ballons gibt es ab 40 s, Haken
und Batterien ab 140 s, alles andere von Anfang an. Liegengebliebenes verschwindet nach 60 s.

### Bauwerke

| Bauwerk | Teile | Bauen | Abreißen | Wirkung |
| --- | --- | --- | --- | --- |
| Leiter | 2 Bretter, 1 Schnur | 4 s | 1,5 s | eine Ebene hinauf, zwei zugleich |
| Hakenseil | 1 Haken, 2 Schnüre | 5,5 s | 0,8 s | eine Ebene hinauf, einer, nicht mit großem Teil |
| Sprungfeder | 1 Feder, 1 Klebeband | 2 s | 0,8 s | wirft 3,4 m hoch, dann 1,5 s Pause |
| Rampe | 3 Bretter, 2 Klammern | 6 s | 2,5 s | eine Ebene hinauf, auch mit großem Teil im Laufen |
| Ballonkorb | 2 Ballons, 1 Schnur | 5 s | 0,6 s | trägt zwei mit 1,4 m/s nach oben |
| Blinklampe | 1 Batterie, 1 Klammer | 2 s | 0,8 s | blendet die Hand in 3 m Nähe für 2,5 s, dann verbraucht |
| Pappdach | 1 Brett, 1 Klebeband | 3 s | 1,0 s | verdeckt und fängt ein Klopfen ab |

Höchstens sechs zugleich. Wer mitbaut, bringt 0,6 dazu. Beim Abreißen kommt die Hälfte der Teile zurück, aufgerundet.

### Alien

- **Greifen.** 0,45 s Anlauf, für alle zu sehen, dann packt die Hand im Umkreis von 0,55 m. Daneben kostet 1,2 s. Neben einem
  besetzten Glas dauert der Anlauf doppelt so lange, sonst lohnte es sich, dort zu lauern.
- **Tragen.** Höchstens 4 s. Wer schnell tippt, kommt bis auf 2 s herunter. Entwischt jemand, greift die Hand 1,2 s nicht.
- **Glas.** Zwei Stück. Von außen 3 s anheben, von selbst geht es nach 25 s auf (allein 12 s). Beim dritten Fang bleibt es zu.
- **Klopfen.** Alle im Umkreis von 2,5 m sind 1 s benommen, auch unter der Platte. Pause 9 s.
- **Schütteln.** 1,5 s Ankündigung, 2 s lang fällt, wer klettert, und niemand springt. Pause 60 s.
- **Verdeckt.** Wer unter einer Plattform oder einem Pappdach steht, fehlt dem Alien ganz.

## Das Alien muss weg

Drei- bis viermal in einer vollen Runde ruft der Alltag des Alien. Es steht auf, erledigt ein Minispiel und kommt zurück. Solange
haben die Menschen freie Bahn. Regeln in `jagd/pflicht.ts`, Zahlen in `WEG`.

| Stufe | Dauer | Das Alien | Was gilt |
| --- | --- | --- | --- |
| `ruf` | 4 s | hört es, sieht und greift noch | Schütteln geht nicht mehr |
| `geht` | 2 s | steht auf | Hände leer, die Arena ist aus seiner Sicht verschwunden |
| `weg` | 5 bis 16 s | spielt das Minispiel | Ist es fertig, kommt es, aber nie vor 5 s; nach 16 s lässt es alles liegen |
| `kommt` | 2,5 s | setzt sich | sieht noch nichts |

- Der erste Ruf kommt nach 50 bis 65 s, jeder weitere 55 bis 75 s nach der Rückkehr. In den letzten 40 s ruft nichts mehr.
  Läuft gerade ein Schütteln, wartet der Ruf.
- Wen es beim Weggehen in der Hand hat, der ist frei (`entwischt`, Grund `losgelassen`). Das zählt nicht als Fang.
- In weniger als 8 s fertig: Die Klopfpause ist weg. Sonst läuft sie weiter, sobald es zurück ist.
- Ein Fehler im Minispiel sperrt 0,8 s.
- Es sind fünf Spiele, je Ruf eins, nie zweimal hintereinander dasselbe.

| Spiel | Anlass | Aufgabe | Fehler | Zahlen (`SPIEL`) |
| --- | --- | --- | --- | --- |
| `kessel` | Teekessel pfeift | dreimal halten und im grünen Feld loslassen | daneben oder übergelaufen, der Becher ist wieder leer | 0,55 bis 0,75 Füllungen je Sekunde, Feld 0,18 breit |
| `fliege` | Fliege nervt | fünfmal treffen | danebenschlagen | Umkreis 0,12 der Feldbreite, je Treffer 1,25-mal so schnell |
| `suppe` | Suppe kocht über | sechs Runden rühren, egal wie herum | mehr als 1,3 Runden je Sekunde, mit 0,5 Runden Spielraum | |
| `kabel` | Licht ist aus | vier Kabel in den passenden Stecker, Farbe **und** Form | falscher Stecker | 0,25 s zwischen zwei guten Zügen |
| `socken` | Waschmaschine ist fertig | vier Paare aus neun Socken, Farbe **und** Muster | kein Paar | 0,25 s zwischen zwei guten Zügen |

Gemessen mit einem gerechneten Spieler (100 Runden, siehe Messwerkzeuge): Er ist im Mittel 5,9 s im Minispiel, das Alien sieht
je Mal 10,4 s und je Runde 41 s nichts. Wer gar nicht spielt, ist jedes Mal 20,5 s blind, je Runde 67 s.

### Vertrag

- **Zustand.** `Alien.pflicht` ist `null` oder `{ stufe, spiel, seit, aufgabe, nr, zugUm, gesperrtBis, fertigUm, stand }`.
  `aufgabe` gibt es nur in der Stufe `weg`.
- **`istWeg(welt)`** in `jagd/sicht.ts` ist wahr in `geht`, `weg` und `kommt`, beim `ruf` noch nicht. Solange weist
  `runde.ts` Hand, Klopfen und Schütteln ab. Wer wissen will, ob das Alien da ist, fragt diese Funktion und nicht die Stufe.
- **Sicht.** Die Menschen erfahren nur `stufe` und `spiel`; wie lange es noch dauert, sollen sie nicht ausrechnen können.
  Das Alien bekommt zusätzlich `eigen` mit Beginn, letzter Zugnummer, Sperre und dem, was von der Aufgabe zu sehen sein darf:
  bei der Fliege, wo sie ist, nicht wohin sie fliegt.
- **Aktion.** `{ art: 'spiel', nr, zug }`. `nr` steigt mit jedem Zug, auch ein abgewiesener verbraucht seine Nummer. Der Server
  entscheidet jeden Zug, das Gerät zeigt ihn nur schon vorher an (`jagd/minispiele/zugbuch.ts`).
- **Leitung.** Kessel, Fliege und Suppe rechnen bis zu 0,2 s Weg oder Spielraum zugunsten des Spielers.
- **Ereignisse.** `alienRuf(spiel)`, `alienGeht`, `alienKommt`, `alienDa` für alle, `spielZug(gut)` und
  `spielFertig(schnell)` nur für das Alien.
- **Ein neues Spiel** braucht: Art, Aufgabe, Zug und Sicht in `typen.ts`, Zahlen in `werte.ts`, den Zug in `protokoll.ts`,
  den Eintrag in `spielSicht`, eine Datei in `jagd/spiele/` und ihr Bild in `jagd/minispiele/`.

## Starten in der Entwicklung

```bash
npm install && npm run build                                  # im Wurzelverzeichnis
DATABASE_URL=pglite PORT=3000 node packages/server/dist/src/index.js
npm run dev --workspace @brauweg/client                       # http://localhost:5173/schuhkarton
```

Zum Ausprobieren zu zweit zwei Browserprofile oder ein normales und ein privates Fenster nehmen. Der Platz liegt im
`sessionStorage`, zwei Reiter desselben Fensters sind also auch zwei Leute; ein **duplizierter** Reiter übernimmt
dagegen den Platz des ersten.

```bash
npm test --workspace @brauweg/schuhkarton-kern
npm run build --workspace @brauweg/server && node --test packages/server/dist/test/schuhkarton.test.js
cd packages/client && npx vitest run src/schuhkarton
```

## Aufbau

```
packages/schuhkarton-kern/src/jagd            Regeln: ohne Netz, ohne Uhr, ohne Browser; Zufall nur aus dem Startwert
  runde.ts  typen.ts  werte.ts  arena.ts      Reihenfolge, Vertrag, Zahlen, Maße
  sicht.ts  protokoll.ts  sichtpost.ts        was hinausgeht, was hereindarf, wie es verschickt wird
  nachschub/  spiele/  bots/                  vier Wege, fünf Minispiele, zwei Bots
packages/server/src/realtime/schuhkarton.ts   Räume, Plätze, Takt, Wiederkommen
packages/client/src/schuhkarton
  Schuhkarton.tsx                 Eingang, Warteraum, Runde, Ergebnis
  netz.ts                         Leitung, Wiederkommen, setzt die Sicht aus den Änderungen zusammen
  modelle/alien, modelle/mensch   Alien und Menschen
  modelle/werkbank, modelle/stil-haus.ts   Netze, Papptöne und Schraffur, aus denen alles gebaut ist
  klang/                          Pult, Messen und Musikgerüst; was klingt, steht in jagd/klang
  oberflaeche/rahmen/             Eingang, Warteraum, Freunde einladen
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
Orte und Maße stehen nur im Kern (`arena.ts`, `werte.ts`), die Modelle lesen sie von dort; `modelle/arena.test.ts` hält die gebaute Geometrie dagegen.

## Vertrag der Regelteile

Jede Regeldatei exportiert eine Fabrik für ein Objekt nach `Regelteil` in `jagd/typen.ts`:

| | |
| --- | --- |
| `name` | daran hängen Reihenfolge und eigener Zufall |
| `start(k)` | einmal vor dem ersten Takt |
| `schritt(k, dt)` | in jedem Takt |
| `handeln(k, sitz, aktion)` | eine geprüfte Aktion; `true` heißt: hat gewirkt |
| `sicht(k)` | Zusatz für die Anzeige oder `null`; darf nichts verändern, er läuft je Sitz und Takt |

Im Kopf jeder Datei steht, welche Aktionen sie nimmt, was sie schreibt und was sie meldet. Wer das ändert, ändert den Kopf mit.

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

## Modelle

Die Signaturen stehen in `modelle/schnittstellen.ts`, welche Modelle das Spiel benutzt, in `jagd/modelle/auswahl.ts`. `gruppe`
liegt im Ursprung und wird von der Szene bewegt, `entsorgen()` gibt Geometrien und Materialien frei. Alles entsteht im Code,
es wird keine Modelldatei geladen.

`jagd/modelle/vorrat.ts` baut sie im Warteraum Stück für Stück, in der Runde werden sie nur noch genommen. Damit nichts beim
ersten Auftauchen stockt, zeichnet `waermeVor()` in `jagd/szene.ts` alles einmal vor der Runde. Neue Modelle gehören in beide.

Ziel am Handy: höchstens 60 Zeichenaufrufe und 120.000 Dreiecke im ganzen Bild. Schafft ein Gerät die Bilder nicht, schaltet
die Szene von selbst auf `niedrig` (ohne Schattenkarte); ein Handy beginnt dort. `?guete=hoch|niedrig` legt es fest.

## Messwerkzeuge

| Was | Womit | Zuletzt (24.12.2026) |
| --- | --- | --- |
| Serverlast und Leitung, durch das echte Gateway mit Bots | `node packages/server/dist/test/schuhkarton-rechenzeit.js [Runden]` | 0,95 ms Prozessorzeit je Takt, 3,8 kB/s je Leitung |
| Wie oft und wie lange das Alien weg ist | `node packages/schuhkarton-kern/dist/test/jagd-weg-simulation.js [Runden] [gespielt\|niemand\|kosten]` | siehe „Das Alien muss weg“ |
| Siegquote, Bots gegen Bots, je Besetzung, mittlere Stärke | `node packages/schuhkarton-kern/dist/test/jagd-ausgleich-simulation.js 300 --ab 20001` | 25.12.2026: Menschen gewinnen allein 44 %, zu zweit 56 %, zu dritt 47 % (je 300 Runden, ± 6). Am Hakenseil hängen 38, 53 und 58 % der Fluchten, in die Zeit ohne Alien fallen 43, 36 und 43 % |
| Zeichenaufrufe, Dreiecke, Bilder je Sekunde | `probe.szene.messung` in der Konsole von `runde.html` | Ziel siehe Modelle |
| Lautheit der Klänge | `aussteuern()` aus `jagd/klang/probe.ts`, Aufruf steht im Kopf der Datei | Tafel in `jagd/klang/aussteuerung.ts` |

Die ersten drei brauchen vorher `npm run build`. Zeiten hängen am Rechner; verglichen wird nur auf demselben.

### Proben

Seiten ohne Server, mit laufendem Client unter `http://localhost:5173/src/schuhkarton/jagd/proben/`. Die Schalter stehen im Kopf
der gleichnamigen `.ts` oder `.tsx`.

| Seite | Zeigt |
| --- | --- |
| `runde.html?rolle=alien&menschen=3&lage=pflicht` | eine ganze Runde zum Spielen, auch mit Verzug und Verlust auf der Leitung |
| `minispiele.html?spiel=socken` | die fünf Minispiele mit Zeit und Fehlern |
| `spiel.html?bild=anleitung` | die Anzeige mit fester Sicht, Anleitung, Übung, Ergebnis |
| `arena.html`, `bauwerke.html` | Schachtel mit Nachschub und Tisch; Teile, Bauwerke, Gläser |
| `mensch.html?bild=jagd` | die Menschen in jedem Zustand |
| `alien.html`, `alien.html?ort=pflicht` | die Gesten der Hand; Aufstehen, Wegsein, Zurückkommen |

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
