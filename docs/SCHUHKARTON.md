# Schuhkarton

Rundenspiel für einen bis vier Leute, eigene Seite `/schuhkarton`, kein `GameModule` und kein Kartentisch.
Ein riesiges, freundliches Alien hat ein Papphaus auf dem Schreibtisch, und darin sitzen einer bis drei kleine Menschen fest. Sie
müssen aus dem Startraum und dann aus dem Haus. Es fischt nach ihnen und stellt sie unter Gläser, muss aber immer wieder weg.
Leere Plätze spielen Bots.

Im Code heißt das Spiel **Fangjagd** und liegt in `jagd/`. Bis zum 25.12.2026 spielte es in einer offenen Schachtel, aus der man mit
gebauten Leitern hinauskletterte; warum daraus ein Haus wurde und was dabei wegfiel, steht in
[`SCHUHKARTON-HAUS-PLAN.md`](SCHUHKARTON-HAUS-PLAN.md), das Alte im Verlauf vor diesem Tag. Die Zahlen sind mit Bots
eingestellt und noch nicht mit Leuten erspielt.

Sichtbar ist das Spiel auf Staging und in der Entwicklung, in der Produktion nicht
(`packages/server/src/umfang.ts` und `packages/client/src/umfang.ts`, Kennung `schuhkarton`).

## Regeln

Jede Zahl steht in `packages/schuhkarton-kern/src/jagd/werte.ts`, jedes Maß in `jagd/arena.ts`, sonst nirgends. Die Tabellen
hier sind zum Nachlesen; weichen sie ab, gilt der Code.

### Ziel

- Eine Runde dauert höchstens 240 s, die letzten 45 s heißen **Endspurt**. Mit Bots ist sie meist nach knapp zwei Minuten entschieden.
- **Die Menschen** gewinnen, wenn alle draußen sind.
- **Das Alien** gewinnt mit Ablauf der Zeit oder wenn es dieselbe Person zum dritten Mal fängt. Fällt die letzte Flucht in
  denselben Takt, zählt die Flucht. Steigt gerade jemand durch einen Ausgang ins Freie, wartet das Ende auf ihn.

### Das Haus

```
      x 0            12     17              30
  z 0  +--------------+-Klappe-+-------------+   vorn ist unten: dort sitzt das Alien (z wächst zu ihm hin)
       | Kinderzimmer    Flur  |   Küche     |
       |              |            (Luke)    |
  z 9  +---Loch-------+        +-------  ----+
       | Startraum   Tür       |  Wohnzimmer | Fenster (über die Kommode)
       | (Gläser)     |            Brett     |
  z 18 +--------------+--------+-------------+
```

| Nr. | Weg | Von → nach | Dauer | Hand kommt heran |
| --- | --- | --- | --- | --- |
| 0 | Türspalt | Startraum ↔ Flur, knarrt durchs ganze Haus | 1,1 s | ja |
| 1 | Loch in der Wand | Startraum ↔ Kinderzimmer | 1,4 s | ja |
| 2 | loses Bodenbrett | Startraum ↔ Wohnzimmer, unter den Dielen | 4,6 s | nein |
| 3 | Katzenklappe | Flur → Garten | 26 s drücken, 1,0 s | ja |
| 4 | gekipptes Fenster | Wohnzimmer → Garten | 33 s drücken, 1,2 s | ja |
| 5 | Kellerluke | Küche → Garten | 32 s drücken, 1,8 s | nein |

- Jede Runde lost aus: **zwei von drei** Wegen aus dem Startraum und **zwei von drei** aus dem Haus sind möglich, die übrigen sind rot
  durchkreuzt. Freie haben grüne Zettel am Boden.
- **Ausgänge ins Freie klemmen.** Ein Druck auf den großen Knopf, dann drückt die Figur von selbst weiter, bis sie wegläuft. Was
  geschafft ist, bleibt. Zu zweit geht es um die Hälfte schneller; dafür klemmt es bei zwei Menschen 1,35-mal und bei dreien
  1,9-mal so lange. Die Zeiten liegen über der längsten Abwesenheit des Alien: In einem Zug ist niemand draußen.
- Durch einen Weg wird man **geführt**. Unterwegs lenkt man nicht, auf der anderen Seite läuft man gleich weiter.

### Alien

- **Sehen.** Nur den Raum, über dem seine Hand hängt; die anderen sind dunkel. Wer dort unter einem Möbel steckt oder unter dem Boden
  kriecht, fehlt ganz. Die Übersicht zeigt das Haus, aber nicht mehr Räume.
- **Hören.** Was es nicht sieht, hört es, bis zu 1,6 m daneben: Schritte und Poltern bis 9 m von der Hand, Rütteln an einem Ausgang
  bis 13 m, die knarrende Tür überall. Wer schleicht (bis 2,4 von 4,2 m/s), ist still. Liegt die Stelle im Bild, laufen dort Wellen
  über den Boden, sonst zeigt ein Pfeil am Rand dorthin.
- **Greifen.** 0,45 s Anlauf, für alle zu sehen, dann packt die Hand im Umkreis von 0,55 m. Daneben kostet 1,2 s. Neben einem
  besetzten Glas dauert der Anlauf doppelt so lange, sonst lohnte es sich, dort zu lauern.
- **Tragen.** Höchstens 6 s. Wer schnell tippt, kommt bis auf 2,2 s herunter: Weit weg von den Gläsern lohnt es sich. Entwischt
  jemand, greift die Hand 1,2 s nicht.
- **Glas.** Zwei Stück, beide im Startraum. Von außen 3 s anheben, von selbst geht es nach 25 s auf. Ist niemand mehr frei, schon 8 s
  nach dem letzten Fang.
- **Klopfen.** Alle im Umkreis von 2,5 m sind 0,7 s benommen, und 2,5 s lang schützt sie kein Versteck. Pause 7 s.
  Zu Beginn der Runde ist das Klopfen 24 s gesperrt: Bis das Alien das erste Mal gerufen wird, ist der Tisch im Startraum sicher.

## Das Alien muss weg

Alle Dreiviertelminute ruft der Alltag des Alien. Es steht auf, erledigt ein Minispiel und kommt zurück. Solange haben die Menschen
freie Bahn. Danach hängt seine Hand wieder über dem Startraum, und es muss alle neu suchen. Regeln in `jagd/pflicht.ts`, Zahlen in `WEG`.

| Stufe | Dauer | Das Alien | Was gilt |
| --- | --- | --- | --- |
| `ruf` | 4 s | hört es, sieht und greift noch | |
| `geht` | 2 s | steht auf | Hände leer, das Haus ist aus seiner Sicht verschwunden |
| `weg` | 5 bis 16 s | spielt das Minispiel | Ist es fertig, kommt es, aber nie vor 5 s; nach 16 s lässt es alles liegen |
| `kommt` | 2,5 s | setzt sich | sieht noch nichts |

- Der erste Ruf kommt nach 14 bis 22 s, damit alle aus dem Startraum können, jeder weitere 38 bis 52 s nach der Rückkehr. In den
  letzten 40 s ruft nichts mehr.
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

Gemessen mit einem gerechneten Spieler (40 Runden, siehe Messwerkzeuge): Er ist im Mittel 5,9 s im Minispiel, das Alien sieht
je Mal 10,4 s und in vollen vier Minuten 39 s nichts. Wer gar nicht spielt, ist jedes Mal 20,5 s blind, zusammen 62 s.

### Vertrag

- **Zustand.** `Alien.pflicht` ist `null` oder `{ stufe, spiel, seit, aufgabe, nr, zugUm, gesperrtBis, fertigUm, stand }`.
  `aufgabe` gibt es nur in der Stufe `weg`.
- **`istWeg(welt)`** in `jagd/sicht.ts` ist wahr in `geht`, `weg` und `kommt`, beim `ruf` noch nicht. Solange weist
  `runde.ts` Hand und Klopfen ab. Wer wissen will, ob das Alien da ist, fragt diese Funktion und nicht die Stufe.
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
  durchgang.ts  geraeusch.ts                  Wege und Ausgänge; was das Alien hört
  spiele/  bots/                              fünf Minispiele, zwei Bots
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
  jagd/freiblick.ts               was wegfällt oder dunkel ist: Wände vor der Figur, Räume ohne Hand
  jagd/modelle/haus.ts            das Haus aus den Listen des Kerns, mit Garten und Ausgängen
  jagd/anschluss.ts               Szene, Klang und Steuerung auf einer Fläche
  jagd/Spielflaeche.tsx           dieselbe Fläche mit Anzeige und Minispiel darüber
  jagd/eingabe/                   Laufen, Umsehen, Hand; alle Knöpfe und übrigen Tasten gehören oberflaeche/tasten.ts
  jagd/oberflaeche/               Anzeige, Knöpfe, Anleitung, Übung, Ergebnis
  jagd/minispiele/  jagd/modelle/  jagd/klang/  jagd/proben/
```

Der Server nimmt den Kern aus `dist`, der Client aus der **Quelle** (Alias in `vite.config.ts`, `vitest.config.ts` und
`tsconfig.json`), weil der Bau im Wurzelverzeichnis alphabetisch läuft und `client` vor `schuhkarton-kern` kommt. Der
Client importiert nur Unterpfade wie `@brauweg/schuhkarton-kern/jagd/arena`.

Maße: 1 Einheit = 1 Meter, y nach oben, x nach rechts, z zum Alien hin. Das Haus reicht von 0 bis 30 und 0 bis 18, die Wände sind
3,2 m hoch. Orte und Maße stehen nur im Kern (`arena.ts`, `werte.ts`), die Modelle lesen sie von dort; `modelle/haus.test.ts` hält
die gebaute Geometrie dagegen.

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

- `runde.ts` ruft sie in fester Reihenfolge: was vor der Bewegung feststehen muss, dann die Bots, dann die Bewegung, dann der Rest.
  Bei Aktionen fragt sie in **anderer** Reihenfolge, das Besondere vor dem Allgemeinen. Beide Listen stehen dort mit Begründung.
- Wer in `handeln` `true` liefert, beendet die Suche; deshalb nur dann, wenn die Aktion wirklich gewirkt hat.
- Zustand gehört in die Welt, private Merker in die Fabrik. Eine Variable auf Modulebene teilten sich alle Räume.
- Zufall nur über `k.zufall()`, nie `Math.random`, `Date` oder `performance`.
- Bots sehen nur, was ein Gerät auf ihrem Sitz sähe. Ihre Zahlen (`jagd/bots/werte.ts`) sind keine Spielregeln.

### Was verborgen bleibt

`jagd/sicht.ts` ist die **einzige** Stelle, die etwas aus der Welt herausgibt, als Liste des Erlaubten. Wer ein Feld ergänzt,
ergänzt den Test. Das Alien bekommt nur Figuren aus dem Raum seiner Hand und erfährt auch nur dort, wie weit ein Ausgang schon
aufgedrückt ist. Ist es weg, stehen in seiner Sicht keine Figuren, Gläser und Ausgänge sind auf neutral gestellt. Das ist Schutz und
nicht Gestaltung: Auch wer die Leitung mitliest, erfährt nichts.

### Festlegungen, die man nicht im Code sucht

- Wer nach 45 s nicht zurück ist, dessen Platz spielt ein Bot. Kommt die Person später in derselben Runde zurück, bekommt
  sie ihn wieder.
- „Alien auslosen“ würfelt über alle Plätze, auch die der Bots.
- **Mit der Gruppe von der Startseite** gibt es keinen Code: Startet, wer führt, öffnen alle `/schuhkarton?gruppe=<Gruppe>.<Nummer>`
  und landen im selben Warteraum. Wer die Gruppe führt, wird Gastgeber, auch wenn sein Gerät langsamer lädt; der Raum wächst
  bis vier Plätze mit. Jeder Start hat eine neue Nummer und damit einen neuen Raum. Die Wahl selbst liegt in der Gruppe
  (`GRUPPENZIELE` in `server/src/gruppe/dienst.ts`, `gruppenziel` im Client); ein Spiel mit eigener Seite, das dort fehlt, kann
  eine Gruppe nicht wählen und bleibt auf dem Modus davor.
- Den Ruf sagt nur die Anzeige an, mit einem Balken für die vier Sekunden. Das Minispiel legt sich erst ab „geht“ darüber.

## Protokoll `/ws/schuhkarton`

JSON über WebSocket; Typen in `jagd/protokoll.ts`. `PROTOKOLL` hochzählen, sobald ein altes Gerät die Änderung nicht versteht.

| Gerät → Server | Bedeutung |
| --- | --- |
| `neu {name, plaetze}`, `beitreten {name, code}`, `gruppe {name, gruppe, chef}`, `weiter {code, schluessel}` | erste Nachricht der Leitung |
| `plaetze`, `alien`, `start`, `nochmal` | nur Gastgeber |
| `tun {a}` | eine Aktion der Runde |
| `ping {z}`, `verlassen` | |

| Server → Gerät | Bedeutung |
| --- | --- |
| `zugang {code, schluessel, ich}` | Platz zugeteilt; mit dem Schlüssel kommt man wieder |
| `lobby {lobby}` | bei jeder Änderung |
| `sicht {voll, s}` | 20-mal je Sekunde; `voll` nur zu Beginn einer Leitung |
| `fehler {grund, fatal}`, `pong {z}` | |

- **Sichten sind Änderungen** (`jagd/sichtpost.ts`). Beide Seiten rechnen dieselbe letzte Sicht einen Takt weiter (Uhr,
  Pausen), geschickt wird nur, worin die echte davon abweicht. Ganze oberste Felder zu schicken kostete rund 41 kB/s je
  Mensch, so sind es 2 bis 4. Kommt ein Feld dazu, das jeden Takt anders ist, gehört es in `laufeWeiter`, sonst wächst das still.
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

| Was | Womit | Zuletzt (25.12.2026) |
| --- | --- | --- |
| Serverlast und Leitung, durch das echte Gateway mit Bots | `node packages/server/dist/test/schuhkarton-rechenzeit.js [Runden]` | 0,54 ms Prozessorzeit je Takt, 2,3 kB/s je Leitung |
| Wie oft und wie lange das Alien weg ist | `node packages/schuhkarton-kern/dist/test/jagd-weg-simulation.js [Runden] [gespielt\|niemand\|kosten]` | siehe „Das Alien muss weg“ |
| Siegquote, Bots gegen Bots, je Besetzung, mittlere Stärke | `node packages/schuhkarton-kern/dist/test/jagd-ausgleich-simulation.js 300 --ab 20001` | Menschen gewinnen allein 63 %, zu zweit 54 %, zu dritt 56 % (je 300 Runden, ± 6); Tabelle im Hausplan |
| Zeichenaufrufe, Dreiecke, Bilder je Sekunde | `probe.szene.messung` in der Konsole von `runde.html` | 11 bis 19 Aufrufe, 55.000 bis 73.000 Dreiecke bei `niedrig` |
| Lautheit der Klänge | `aussteuern()` aus `jagd/klang/probe.ts`, Aufruf steht im Kopf der Datei | Tafel in `jagd/klang/aussteuerung.ts` |

Die ersten drei brauchen vorher `npm run build`. Zeiten hängen am Rechner; verglichen wird nur auf demselben.

### Proben

Seiten ohne Server, mit laufendem Client unter `http://localhost:5173/src/schuhkarton/jagd/proben/`. Die Schalter stehen im Kopf
der gleichnamigen `.ts` oder `.tsx`.

| Seite | Zeigt |
| --- | --- |
| `runde.html?rolle=alien&menschen=3&lage=pflicht` | eine ganze Runde zum Spielen, jeder Raum und jeder Weg als gestellte Lage, auch mit Verzug und Verlust auf der Leitung |
| `minispiele.html?spiel=socken` | die fünf Minispiele mit Zeit und Fehlern |
| `spiel.html?bild=anleitung` | Anleitung, Übung und Ergebnis mit festem Inhalt |
| `mensch.html?bild=jagd` | die Menschen in jedem Zustand |

## Anzeige und Steuerung

In der Runde stehen auf dem Bild: oben **eine** kleine Pille (Uhr, eigene Leben, Mitspieler; Antippen öffnet das Menü), darunter
höchstens **ein** Hinweis, und unter dem rechten Daumen höchstens **zwei** Knöpfe. Der große richtet sich nach der Lage (Durch,
Drücken, Befreien, Zappeln …) und fehlt, wenn es nichts zu tun gibt. Wer etwas Neues anzeigen will, ersetzt dafür etwas: Diese
Grenze ist der Sinn der Anzeige. Alles gilt hochkant wie quer, auch die Minispiele.

| | Handy | PC |
| --- | --- | --- |
| Mensch läuft / sieht sich um | linker Daumen / rechts wischen | WASD oder Pfeile / Maus ziehen |
| Mensch schleicht | Stick nur halb ziehen, der Knauf wird grün | Umschalt halten |
| Mensch springt | kleiner Knopf | Leertaste |
| Mensch tut (hindurch, drücken, befreien, zappeln) | großer Knopf | E |
| Alien führt die Hand | ein Finger, die Hand liegt etwas darüber | Maus |
| Alien greift | Finger kurz ruhen lassen, loslassen öffnet | linke Maustaste halten |
| Alien klopft | großer Knopf | 1 |
| Alien sieht das ganze Haus | kleiner Knopf oder zwei Finger zusammen | 2 oder Mausrad |

Das Menü an der Uhr öffnet zwei Regler, Musik und Geräusche. Sie stellen die gemeinsame Ton-Einstellung aus
`packages/client/src/klang.ts`; sie gilt also in allen Spielen und bleibt nach dem Neuladen.
