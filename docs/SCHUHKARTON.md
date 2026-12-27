# Schuhkarton

Rundenspiel für einen bis vier Leute, eigene Seite `/schuhkarton`, kein `GameModule` und kein Kartentisch.
Ein riesiges, freundliches Alien hat ein Papphaus auf dem Schreibtisch. In dessen Ecke steht ein offener Schuhkarton, und darin
beginnen einer bis drei kleine Menschen. Sie sammeln im Haus Schlüssel, knacken einen Ausgang und fliehen in den Garten. Das Alien
fischt nach ihnen, hebt Tische hoch, pustet Büsche weg und stellt alle, die es erwischt, unter Gläser; zwischendurch muss es immer
wieder weg. Leere Plätze spielen Bots.

Im Code heißt das Spiel **Fangjagd** und liegt in `jagd/`. Seine drei Fassungen: bis zum 25.12.2026 eine offene Schachtel, aus der
man mit gebauten Leitern kletterte; dann ein Haus mit fünf Zimmern ([`SCHUHKARTON-HAUS-PLAN.md`](SCHUHKARTON-HAUS-PLAN.md)); seit
dem 27.12.2026 ein einziger großer Raum mit Verstecken, Knackspielen und Spuren
([`SCHUHKARTON-OFFENES-HAUS-PLAN.md`](SCHUHKARTON-OFFENES-HAUS-PLAN.md)). Die Pläne sagen, warum, das Alte liegt im Verlauf. Die
Zahlen sind mit Bots eingestellt und noch nicht mit Leuten erspielt.

Sichtbar ist das Spiel auf Staging und in der Entwicklung, in der Produktion nicht
(`packages/server/src/umfang.ts` und `packages/client/src/umfang.ts`, Kennung `schuhkarton`).

## Regeln

Jede Zahl steht in `packages/schuhkarton-kern/src/jagd/werte.ts`, jedes Maß in `jagd/arena.ts`, sonst nirgends. Die Tabellen
hier sind zum Nachlesen; weichen sie ab, gilt der Code.

### Ziel

- Eine Runde dauert höchstens 210 s, die letzten 45 s heißen **Endspurt**. Mit Bots ist sie meist nach gut anderthalb Minuten entschieden.
- **Die Menschen** gewinnen, wenn alle draußen sind.
- **Das Alien** gewinnt mit Ablauf der Zeit oder wenn es dieselbe Person zum dritten Mal fängt. Fällt die letzte Flucht in
  denselben Takt, zählt die Flucht. Steigt gerade jemand durch einen Ausgang ins Freie, wartet das Ende auf ihn.

### Das Haus

Ein Raum, 48 × 30 m, ohne Innenwände. Nur der Schuhkarton in der Ecke hat eigene, und dort beginnt man bloß.

```
 x 0                    20 Klappe           45 Luke   48
 z 0  +----------------------^---------------------v----+   vorn ist unten: dort sitzt das Alien
      |  Spielecke        Eingang          Küche        |
 z 7  < Gitter                             (Schnee)     |
      |  (Schnee)                                       |
      |                  Werkstatt                      |
      |                  (Farbe)          Wohnecke      > z 19 Fenster (über die Kommode)
 z 22 +--Loch---+                                       |
      | Schuh-   Tür                                    |
      | karton  |                                       |
 z 30 +---Brett ~~~> (Kriechgang) ----------------------+
```

- **Aus dem Karton** führen drei Wege, alle offen: durch Tür und Mauseloch läuft man einfach hindurch, unter dem losen Brett kriecht
  man hinaus. Ein zweiter **Geheimgang** führt unter dem Boden von der Werkstatt in die Küche (3 s, die Hand kommt nicht heran).
- **Schlüssel zuerst.** Im Haus stehen verschlossene Kästchen; über ihnen schwebt ein Schlüssel. Sind genug gesammelt, lassen sich die
  Ausgänge knacken, vorher nicht. Es sind immer ein bis zwei Kästchen mehr da als nötig.
- **Ausgänge** sind Katzenklappe, Fenster (von der Kommode aus), Kellerluke und Lüftungsgitter, an jeder Seite des Hauses höchstens
  einer. Je Runde gehen **drei von vier**, der vierte ist zugenagelt. Einmal geknackt, bleibt ein Ausgang für alle offen.

| Menschen | Kästchen mit Schlüssel | davon nötig | Riegel je Kästchen | Riegel je Ausgang |
| --- | --- | --- | --- | --- |
| 1 | 5 | 3 | 2 | 2 |
| 2 | 7 | 6 | 2 | 3 |
| 3 | 9 | 8 | 3 | 4 |

### Knacken

Wer am Kästchen, am Ausgang oder am besetzten Glas den großen Knopf drückt, bekommt ein kurzes Geschicklichkeitsspiel, je Riegel eins.
Loslaufen bricht ab, was geschafft ist, bleibt. Alle, die daran arbeiten, zählen zusammen, jede Person mit ihrer eigenen Aufgabe.

| Spiel | Aufgabe | Ein Riegel ist auf nach |
| --- | --- | --- |
| `schloss` | tippen, wenn der Zeiger im grünen Feld ist | 3 Treffern |
| `hebel` | links und rechts im Wechsel tippen | 12 Zügen |
| `pfeile` | die gezeigte Folge nachtippen | 5 Pfeilen |
| `schraube` | halten und im grünen Feld loslassen | 2 Schrauben |

- Ein Fehler sperrt 0,7 s und **scheppert**: Das hört das Alien bis 26 m weit. Bereits Geschafftes geht dabei nicht verloren.
- Ist das Glas dran, ist es immer der Hebel, 14 Züge. Wer darin sitzt, hilft mit, sobald außen jemand anfasst.

### Verstecken

Im ganzen Haus stehen 38 **Dinge**, von jeder freien Stelle ist das nächste höchstens 6,5 m entfernt (`VERSTECKWEITE`, geprüft in
`jagd-arena.test.ts`). Wer darunter oder darin steckt, fehlt in der Sicht des Alien; nur wer eben erst hineinläuft, ist noch 0,8 s zu sehen.

| | Was | Das Alien |
| --- | --- | --- |
| schwer | Tisch, Bett, Bank, Hocker, Karton | **hebt** es hoch. Solange es etwas hält, fängt es niemanden; loslassen stellt es dort ab, wo die Hand ist, 0,35 s später greift sie wieder |
| leicht | Busch, Papierhaufen, Zeitung | **weht** es 4 bis 7 m weit weg und wartet danach 1 s |

Kästchen, Gläser, Sofa, Kommode und die übrigen massiven Möbel bleiben stehen; darauf klettert man, darunter kommt niemand.

### Spuren

- Im **Schnee** (vor der Truhe in der Küche und in der Spielecke) bleibt jeder Tritt 25 s stehen.
- Wer durch eine **Lache** läuft (umgekippte Farbeimer, Mehl), hinterlässt danach überall 14 farbige Tritte; die sind 20 s zu sehen.
- Das Alien sieht sie wie alles andere nur im Licht seiner Hand. Springen lässt Lücken.

### Alien

- **Sehen.** Einen Lichtkreis von 8,5 m um seine Hand, sonst ist das Haus dunkel. Nur darin gibt es für es Menschen, Spuren und den
  Stand eines Ausgangs. Die Übersicht zeigt das ganze Haus, aber nicht mehr Licht.
- **Hören.** Was es nicht sieht, hört es, bis zu 1,8 m daneben: Schritte bis 13 m von der Hand, Poltern bis 14 m, Arbeiten am Riegel bis
  12 m, einen aufspringenden Riegel bis 22 m, einen Fehler dabei bis 26 m. Wer schleicht (bis 2,7 von 4,8 m/s), ist still. Liegt die
  Stelle im Bild, laufen dort Wellen über den Boden, sonst zeigt ein Pfeil am Rand dorthin.
- **Greifen.** 0,4 s Anlauf, für alle zu sehen, dann packt die Hand im Umkreis von 0,7 m. Daneben kostet 1,2 s. Neben einem
  besetzten Glas dauert der Anlauf doppelt so lange, sonst lohnte es sich, dort zu lauern. Zeigt der Finger auf ein Ding und nicht auf
  einen Menschen, hebt oder weht sie es (0,35 s Anlauf). Ein Finger genügt für alles.
  Ruht er am Bildrand, fährt das Bild weiter durchs Haus; gegriffen wird dort erst, wenn es steht.
- **Tragen.** Höchstens 6 s. Wer schnell tippt, kommt bis auf 2,2 s herunter: Weit weg von den Gläsern lohnt es sich. Entwischt
  jemand, greift die Hand 1,2 s nicht.
- **Glas.** Zwei Stück mitten im Haus. Von selbst geht es nach 25 s auf; ist niemand mehr frei, schon 8 s nach dem letzten Fang.

## Das Alien muss weg

Beim Anpfiff ist das Alien schon weg und spielt sein erstes Minispiel, mindestens 8 s lang: der Vorsprung, um aus dem Karton und ins
erste Versteck zu kommen. Danach ruft sein Alltag rund alle halbe Minute wieder. Es steht auf, erledigt ein Minispiel und kommt zurück.
Solange haben die Menschen freie Bahn. Danach hängt seine Hand über der Hausmitte, und es muss alle neu suchen. Regeln in `jagd/pflicht.ts`, Zahlen in `WEG`.

| Stufe | Dauer | Das Alien | Was gilt |
| --- | --- | --- | --- |
| `ruf` | 4 s | hört es, sieht und greift noch | |
| `geht` | 2 s | steht auf | Hände leer (ein Tisch darin wird abgestellt), das Haus ist aus seiner Sicht verschwunden |
| `weg` | 5 bis 16 s | spielt das Minispiel | Ist es fertig, kommt es, aber nie vor 5 s; nach 16 s lässt es alles liegen |
| `kommt` | 2,5 s | setzt sich | sieht noch nichts |

- Der nächste Ruf kommt 30 bis 42 s nach jeder Rückkehr. In den letzten 40 s ruft nichts mehr.
- Wen es beim Weggehen in der Hand hat, der ist frei (`entwischt`, Grund `losgelassen`). Das zählt nicht als Fang.
- In weniger als 8 s fertig: Es hört beim Zurückkommen von allen ein Flüstern und weiß damit ungefähr, wo sie sind.
- Ein Fehler im Minispiel sperrt 0,8 s.
- Es sind fünf Spiele, je Ruf eins, nie zweimal hintereinander dasselbe.

| Spiel | Anlass | Aufgabe | Fehler | Zahlen (`SPIEL`) |
| --- | --- | --- | --- | --- |
| `kessel` | Teekessel pfeift | dreimal halten und im grünen Feld loslassen | daneben oder übergelaufen, der Becher ist wieder leer | 0,55 bis 0,75 Füllungen je Sekunde, Feld 0,18 breit |
| `fliege` | Fliege nervt | fünfmal treffen | danebenschlagen | Umkreis 0,12 der Feldbreite, je Treffer 1,25-mal so schnell |
| `suppe` | Suppe kocht über | sechs Runden rühren, egal wie herum | mehr als 1,3 Runden je Sekunde, mit 0,5 Runden Spielraum | |
| `kabel` | Licht ist aus | vier Kabel in den passenden Stecker, Farbe **und** Form | falscher Stecker | 0,25 s zwischen zwei guten Zügen |
| `socken` | Waschmaschine ist fertig | vier Paare aus neun Socken, Farbe **und** Muster | kein Paar | 0,25 s zwischen zwei guten Zügen |

Gemessen mit einem gerechneten Spieler (20 Runden, siehe Messwerkzeuge): Er ist im Mittel 6,5 s im Minispiel, das Alien sieht
je Mal 10,5 s und in vollen dreieinhalb Minuten 42 s nichts. Wer gar nicht spielt, ist jedes Mal 20 s blind, zusammen 64 s.

### Vertrag

- **Zustand.** `Alien.pflicht` ist `null` oder `{ stufe, spiel, seit, aufgabe, nr, zugUm, gesperrtBis, fertigUm, stand }`.
  `aufgabe` gibt es nur in der Stufe `weg`.
- **`istWeg(welt)`** in `jagd/sicht.ts` ist wahr in `geht`, `weg` und `kommt`, beim `ruf` noch nicht. Solange weist
  `runde.ts` die Hand ab. Jede Runde beginnt in `weg`. Wer wissen will, ob das Alien da ist, fragt diese Funktion und nicht die Stufe.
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
  tun.ts                                      was der große Knopf gerade tut; Regeln und Anzeige fragen beide hier
  durchgang.ts  kasten.ts                     Wege und Ausgänge; Kästchen und Schlüssel
  knacken.ts  knackspiele.ts                  wer woran arbeitet; die vier Geschicklichkeitsspiele
  dinge.ts  spuren.ts  geraeusch.ts           heben und wegwehen; Abdrücke; was das Alien hört
  spiele/  bots/                              fünf Minispiele des Alien, zwei Bots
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
  jagd/freiblick.ts               was wegfällt oder dunkel ist: Wände vor der Figur, alles außerhalb des Lichts
  jagd/modelle/haus.ts            das Haus aus den Listen des Kerns; ausgaenge.ts, schloesser.ts und moebelbau.ts gehören dazu
  jagd/modelle/dinge.ts, spuren.ts   was sich bewegt, und die Abdrücke
  jagd/anschluss.ts               Szene, Klang und Steuerung auf einer Fläche
  jagd/Spielflaeche.tsx           dieselbe Fläche mit Anzeige und Minispiel darüber
  jagd/eingabe/                   Laufen, Umsehen, Hand; alle Knöpfe und übrigen Tasten gehören oberflaeche/tasten.ts
  jagd/oberflaeche/               Anzeige, Knöpfe, Anleitung, Übung, Ergebnis
  jagd/knackspiel/                die vier Knackspiele als Karte über dem Bild
  jagd/minispiele/  jagd/modelle/  jagd/klang/  jagd/proben/
```

Der Server nimmt den Kern aus `dist`, der Client aus der **Quelle** (Alias in `vite.config.ts`, `vitest.config.ts` und
`tsconfig.json`), weil der Bau im Wurzelverzeichnis alphabetisch läuft und `client` vor `schuhkarton-kern` kommt. Der
Client importiert nur Unterpfade wie `@brauweg/schuhkarton-kern/jagd/arena`.

Maße: 1 Einheit = 1 Meter, y nach oben, x nach rechts, z zum Alien hin. Das Haus reicht von 0 bis 48 und 0 bis 30, die Wände sind
3,2 m hoch. Orte und Maße stehen nur im Kern (`arena.ts`, `werte.ts`), die Modelle lesen sie von dort; `modelle/haus.test.ts` hält
die gebaute Geometrie dagegen. Welche Dinge gerade im Weg stehen, rechnet `festmacher()` aus der Sicht: Regeln, Vorhersage, Kamera und
Zeiger des Alien nehmen alle diese Liste.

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
ergänzt den Test. Das Alien bekommt nur Figuren und Spuren aus dem Lichtkreis seiner Hand und erfährt auch nur dort, wie weit ein
Kästchen oder Ausgang ist. Wer versteckt ist, fehlt ganz. Ist es weg, sind Figuren und Spuren leer, Gläser, Kästchen und Ausgänge
neutral, und die Dinge stehen, wo es sie zuletzt sah. Das ist Schutz und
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
- **Knackspiele entscheidet der Server**, das Gerät zeigt sie nur voraus (`jagd/knackspiel/knackbuch.ts`). Bei Schloss und Schraube
  schickt es mit, welche Serverzeit auf dem Bild stand (`um`); gewertet wird, was man sah, höchstens 0,35 s zurück. `puffer` in
  `KNACK` verzeiht, wenn die Leitung mehrere schnelle Züge auf einmal bringt.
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

| Was | Womit | Zuletzt (27.12.2026) |
| --- | --- | --- |
| Serverlast und Leitung, durch das echte Gateway mit Bots | `node packages/server/dist/test/schuhkarton-rechenzeit.js [Runden]` | 1,9 ms Prozessorzeit je Takt (3,8 % eines Kerns), 2,8 kB/s je Leitung |
| Wie oft und wie lange das Alien weg ist | `node packages/schuhkarton-kern/dist/test/jagd-weg-simulation.js [Runden] [gespielt\|niemand\|kosten]` | siehe „Das Alien muss weg“ |
| Siegquote, Bots gegen Bots, je Besetzung, mittlere Stärke | `node packages/schuhkarton-kern/dist/test/jagd-ausgleich-simulation.js 300 --ab 20001` | Menschen gewinnen allein 61 %, zu zweit 67 %, zu dritt 66 % (je 120 Runden, ± 9) |
| Zeichenaufrufe, Dreiecke, Bilder je Sekunde | `probe.szene.messung` in der Konsole von `runde.html` | 16 bis 21 Aufrufe, 94.000 bis 109.000 Dreiecke bei `niedrig` |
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
Knacken, Befreien, Zappeln …) und fehlt, wenn es nichts zu tun gibt. Ein Knackspiel legt sich als Karte darüber. Wer etwas Neues anzeigen will, ersetzt dafür etwas: Diese
Grenze ist der Sinn der Anzeige. Alles gilt hochkant wie quer, auch die Minispiele.

| | Handy | PC |
| --- | --- | --- |
| Mensch läuft / sieht sich um | linker Daumen / rechts wischen | WASD oder Pfeile / Maus ziehen |
| Mensch schleicht | Stick nur halb ziehen, der Knauf wird grün | Umschalt halten |
| Mensch springt | kleiner Knopf | Leertaste |
| Mensch tut (hindurch, knacken, befreien, zappeln) | großer Knopf | E |
| Knackspiel | in die Karte tippen oder halten | Pfeiltasten; Leertaste oder E |
| Alien führt die Hand | ein Finger, die Hand liegt etwas darüber | Maus |
| Alien greift, hebt, weht weg | Finger kurz ruhen lassen, loslassen öffnet oder stellt ab | linke Maustaste halten |
| Alien sieht das ganze Haus | kleiner Knopf oder zwei Finger zusammen | 1 oder Mausrad |

Das Menü an der Uhr öffnet zwei Regler, Musik und Geräusche. Sie stellen die gemeinsame Ton-Einstellung aus
`packages/client/src/klang.ts`; sie gilt also in allen Spielen und bleibt nach dem Neuladen.
