# Schuhkarton

Rundenspiel für einen bis vier Leute, eigene Seite `/schuhkarton`, kein `GameModule` und kein Kartentisch.
Ein riesiges, freundliches Alien hat im Wohnzimmer ein kleines Haus aus Pappe stehen, und darin beginnen einer bis drei kleine Menschen.
Sie brechen aus, kommen im Haus des Alien heraus, sammeln dort Schlüssel, knacken einen Ausgang und fliehen in den Garten. Das Alien läuft
durch seine vier Zimmer, greift nach ihnen, hebt Tische hoch, haut mit der Faust auf den Boden und stellt alle, die es erwischt, unter
Gläser. Unterdessen geht in seinem Haus dauernd etwas kaputt. Leere Plätze spielen Bots.

Im Code heißt das Spiel **Fangjagd** und liegt in `jagd/`. Seine vier Fassungen: bis zum 25.12.2026 eine offene Schachtel, aus der
man mit gebauten Leitern kletterte; dann ein Haus mit fünf Zimmern ([`SCHUHKARTON-HAUS-PLAN.md`](SCHUHKARTON-HAUS-PLAN.md)); dann ein
einziger großer Raum mit Verstecken, Knackspielen und Spuren ([`SCHUHKARTON-OFFENES-HAUS-PLAN.md`](SCHUHKARTON-OFFENES-HAUS-PLAN.md));
seit dem 27.12.2026 das kleine Haus im Riesenhaus, mit Faustschlag, Zerstörung und Pannen
([`SCHUHKARTON-RIESENHAUS-PLAN.md`](SCHUHKARTON-RIESENHAUS-PLAN.md)). Die Pläne sagen, warum, das Alte liegt im Verlauf. Die
Zahlen sind mit Bots eingestellt und noch nicht mit Leuten erspielt.

Sichtbar ist das Spiel auf Staging und in der Entwicklung, in der Produktion nicht
(`packages/server/src/umfang.ts` und `packages/client/src/umfang.ts`, Kennung `schuhkarton`).

## Regeln

Jede Zahl steht in `packages/schuhkarton-kern/src/jagd/werte.ts`, jedes Maß in `jagd/arena.ts`, sonst nirgends. Die Tabellen
hier sind zum Nachlesen; weichen sie ab, gilt der Code.

### Ziel

- Eine Runde dauert höchstens 270 s, die letzten 45 s heißen **Endspurt**.
- **Die Menschen** gewinnen, wenn alle draußen sind.
- **Das Alien** gewinnt mit Ablauf der Zeit oder wenn es dieselbe Person zum dritten Mal fängt. Fällt die letzte Flucht in
  denselben Takt, zählt die Flucht. Steigt gerade jemand durch einen Ausgang ins Freie, wartet das Ende auf ihn.

### Das Haus

68 × 46 m, vier Zimmer im Ring, dazwischen zwei dicke Mauern über Kreuz. Im Wohnzimmer steht das kleine Haus, 16 × 12 m, und dort beginnt man bloß.

```
 x 0                          34                          68
 z 0  +------------------------+--------------------------+
      |  Schlafzimmer          o  Werkstatt    Klappe (x 50, z 0)
      |  (Schnee)             Tür (Farbe)                 |
      |  Luke (x 2, z 19)      |                          |
 z 23 +-o----------- Tür ------+--------- Tür ----------o-+
      |  Wohnzimmer            |  Küche       (Schnee)    > Fenster (x 67, z 26, über die Kommode)
      <  Gitter (z 29)         |                          |
      |  +------------+       Tür                         |
      |  | kleines    |        |            (Mehl)        |
      |  | Haus       Haustür  |                          |
 z 46 +--+------------+--------o--------------------------+   vorn ist unten; o ist ein Mauseloch
```

- **Aus dem kleinen Haus** führen vier Wege, alle offen: Haustür, Hintertür und Mauseloch, und unter einem losen Brett ein Kriechgang.
- **Geheimwege.** Fünf Kriechgänge verbinden unter dem Boden lose Bretter miteinander, alle vier Zimmer kommen darin vor; dort erreicht
  die Hand niemanden. Durch die dicken Mauern führen außerdem vier Mauselöcher. Die Türen sind so groß wie das Alien.
- **Schlüssel zuerst.** Im Haus stehen verschlossene Kästchen; über ihnen schwebt ein Schlüssel. Sind genug gesammelt, lassen sich die
  Ausgänge knacken, vorher nicht. Es sind immer zwei Kästchen mehr da als nötig.
- **Ausgänge** sind Katzenklappe, Fenster (von der Kommode aus), Kellerluke und Lüftungsgitter, an jeder Seite des Hauses höchstens
  einer. Je Runde gehen **drei von vier**, der vierte ist zugenagelt. Einmal geknackt, bleibt ein Ausgang für alle offen.

| Menschen | Kästchen mit Schlüssel | davon nötig | Riegel je Kästchen | Riegel je Ausgang |
| --- | --- | --- | --- | --- |
| 1 | 6 | 4 | 2 | 2 |
| 2 | 7 | 5 | 2 | 3 |
| 3 | 9 | 7 | 2 | 4 |

### Knacken

Wer am Kästchen, am Ausgang oder am besetzten Glas den großen Knopf drückt, bekommt ein kurzes Geschicklichkeitsspiel, je Riegel eins.
Weglaufen bricht ab, was geschafft ist, bleibt. Alle, die daran arbeiten, zählen zusammen, jede Person mit ihrer eigenen Aufgabe.
Am selben Kästchen oder Ausgang bekommt niemand dasselbe Spiel zweimal.

| Spiel | Aufgabe | Fehler |
| --- | --- | --- |
| `schloss` | dreimal tippen, wenn der Zeiger im grünen Feld ist | daneben getippt |
| `wischen` | zwei Schichten Staub wegrubbeln, bis der Schlüssel frei liegt | gibt es nicht |
| `latten` | vier übereinander genagelte Bretter abnehmen, immer das oberste | es liegt noch eines darauf |
| `draht` | den Draht an seinem Griff durch einen Zickzackschlitz ziehen | an die Wand gekommen: zurück zum letzten Bogen |
| `tresor` | den Regler dorthin schieben, wo alle fünf Striche leuchten, und kurz bleiben | gibt es nicht |
| `merken` | hinter acht Klappen drei Zahnräder kurz sehen, dann wiederfinden | falsche Klappe, die Räder zeigen sich noch einmal |
| `wippe` | den Schlüssel auf einem kippenden Brett zwei Sekunden lang in der Mitte halten | heruntergerutscht, ein Teil der Zeit ist weg |
| `hebel` | links und rechts im Wechsel tippen, nur am Glas: 14 Züge | |

- **Jedes Spiel hat seine eigene Bewegung**, keine kommt zweimal vor: Zeitpunkt treffen, rubbeln, Reihenfolge sehen, führen, suchen, merken,
  ausgleichen. Wer eines dazunimmt, prüft das zuerst. Eines dauert einen geübten Menschen zwei bis dreieinhalb Sekunden; länger ist
  niemand vor der Hand sicher.
- Ein Fehler sperrt 0,7 s, gerechnet ab dem Fehler auf dem eigenen Bildschirm, und **scheppert**: Das hört das Alien, erfährt aber nicht, wo. Horcht es in den nächsten 2,5 s, hat es ihn.
- Wer im Glas sitzt, hilft am Hebel mit, sobald außen jemand anfasst.

### Verstecken

Im ganzen Haus stehen 61 **Dinge**, von jeder freien Stelle ist das nächste höchstens 7,5 m entfernt (`VERSTECKWEITE`, geprüft in
`jagd-arena.test.ts`). Wer darunter oder darin steckt, fehlt in der Sicht des Alien; nur wer eben erst hineinläuft, ist noch 0,8 s zu sehen.

| | Was | Das Alien |
| --- | --- | --- |
| schwer | Tisch, Bett, Bank, Hocker, Karton, Schuh, Tasse, Kissen | **hebt** es hoch. Solange es etwas hält, fängt es niemanden. Tippt es irgendwohin, stellt es das Ding dort ab und kann 0,7 s später wieder greifen |
| leicht | Busch, Papierhaufen, Zeitung | **weht** es 4 bis 7 m weit weg und wartet danach 1 s |

- Hat es ein Ding in der Hand und tippt auf den, der darunter saß, stellt es das Ding **daneben** ab und greift gleich nach ihm.
- Kästchen, Gläser und Möbel bleiben stehen. Auf Möbel in Menschengröße klettert man, die Riesenmöbel sind zu hoch.

### Spuren

- **Jeder Tritt bleibt stehen**, überall im Haus, in der Farbe dessen, der lief: 40 s lang, blasser gegen Ende. Zu dritt wird es schnell
  bunt; das ist so gedacht. Springen lässt Lücken; unter dem Boden und auf Möbeln bleibt nichts zurück.
- Im **Schnee** (vor dem Kühlschrank in der Küche und um die Schneekugel im Schlafzimmer) und 16 Tritte lang nach einer **Lache**
  (umgekippte Farbeimer, Mehl) sind sie kräftiger und halten 80 s.
- Das Alien sieht sie wie alles andere nur im Licht seiner Hand. Der Blaue hinterlässt ein helleres Blau als seine Jacke, sonst
  verschwände er auf dem blauen Teppich.
- Platz ist für 360 Abdrücke, danach überschreibt der neue den ältesten.

### Alien

- **Sehen.** Einen Lichtkreis von 9,5 m um seine Hand, sonst ist das Haus dunkel; durch Mauern reicht er nicht, durch Türen schon. Nur
  darin gibt es für es Menschen, Spuren und den Stand eines Ausgangs. Die Übersicht zeigt das ganze Haus, aber nicht mehr Licht.
- **Horchen.** Eine Fähigkeit mit eigenem Knopf und 8 s Pause: Es klopft auf den Boden, und nach 0,3 s läuft eine **Schallwelle** durchs
  ganze Haus, auch durch Mauern, 24 m in der Sekunde. Sie verrät, wer sich in dem Augenblick bewegt, in dem sie bei ihm ankommt, und nur die
  Stelle, an der er da war: im Bild als Ringe auf dem Boden, sonst als Gesicht mit Pfeil am Rand, jeweils in seiner Farbe, 3 s lang.
  - **Dagegen hilft:** stillhalten, schleichen (bis 2,7 von 4,8 m/s), in einem Versteck stecken, unter dem Boden oder im Mauseloch sein. Wer
    gerade knackt, ist nach jedem Zug 0,4 s zu hören, nach einem Fehler 2,5 s. Auch wer in der Luft ist, wird gehört.
  - **Die Menschen sehen und hören die Welle kommen**, dazu steht „Halt still!“ da. 0,2 s verzeiht das Spiel für Leitung und Daumen.
  - Sonst erfährt das Alien über niemanden etwas, den es nicht sieht. Dauerhafte Pfeile gibt es nicht mehr: Vor ihnen war niemand versteckt.
- **Greifen: einmal tippen.** Gemeint ist, wer im Umkreis von 1,7 m um den Finger am nächsten steht. Die Hand schießt hin, holt 0,45 s aus,
  für alle zu sehen, und zielt dorthin, wo er dann wäre: Wer steht oder geradeaus rennt, hängt also darin. Entkommen kann, wer beim Schatten
  sofort einen Haken schlägt oder verschwindet. Daneben kostet 0,8 s. Neben einem besetzten Glas dauert das Ausholen doppelt so lange,
  sonst lohnte es sich, dort zu lauern. Steht dort niemand, aber ein Ding, hebt oder weht sie das.
- **Faustschlag.** Nach 0,45 s Ausholen kracht die Faust dort auf den Boden, wo die Hand ist. Die Welle wirft alle im Umkreis von 5,5 m
  um, auch wer im Versteck sitzt, aber nicht durch Mauern. Wer liegt, liegt gut eine Sekunde; die Hand greift schon nach 0,4 s wieder.
  Der nächste Schlag geht erst nach 9 s.
- **Zerstörung.** Was die Faust direkt trifft (bis 1,1 m daneben), geht kaputt und bleibt es bis zum Ende der Runde: jedes Ding und jedes
  Stück Wand des kleinen Hauses. Im Boden bleibt eine Delle mit Rissen. Mit den Dingen verschwinden Verstecke, durch die Wände entstehen neue Wege.
- **Tragen.** Wer in der Hand hängt, wird von allein zum nächsten Glas gebracht, höchstens 6 s lang. Wer schnell tippt, kommt bis auf
  2,2 s herunter: Weit weg von den Gläsern lohnt es sich. Entwischt jemand, greift die Hand 1,2 s nicht.
- **Glas.** Vier Stück, in jedem Zimmer eins. Von selbst geht es nach 25 s auf; ist niemand mehr frei, schon 8 s nach dem letzten Fang.

### Karte und Wegpunkt

Damit Menschen sich in vier Zimmern zurechtfinden: Oben rechts liegt eine kleine **Karte** (Antippen macht sie groß) mit Zimmern, Kästchen, die
noch zu sind, Ausgängen, Mitspielern und Gläsern, groß auch mit den Kriechgängen. Über der nächsten Stelle, zu der man muss, schwebt ein
**Zeichen** mit den Metern bis zum Ziel. Es führt von Tür zu Tür zum nächsten Kästchen, sind genug Schlüssel da, zum Ausgang, und klebt am
Bildrand, wenn man woanders hinsieht. Beides verrät nichts über das Alien, und das Alien hat beides nicht.

## Pannen

Im Haus des Alien geht immer wieder etwas kaputt und stört **nur das Alien**, die Menschen nie. Es darf bleiben und damit weiterspielen. Heil
wird es erst, wenn es hingeht und ein Minispiel schafft, und solange ist es weg: Die Menschen haben freie Bahn. Danach steht es dort, wo es
repariert hat, und muss alle neu suchen. Regeln in `jagd/pflicht.ts`, Zahlen in `PANNE` und `WEG`, die Orte in `STATIONEN` (`arena.ts`).

| Störung | Spiele | Was es das Alien kostet |
| --- | --- | --- |
| `dunkel` | `kabel` (das Licht ist aus), `lampe` (Sicherungen durch) | halber Lichtkreis; die Menschen sehen so gut wie vorher |
| `spurlos` | `suppe` (alles voller Rauch), `rohr` (Rohrbruch, alles nass) | keine Spuren am Boden, bei Rauch dazu drei Viertel des Lichtkreises |
| `taub` | `kessel` (er pfeift ohne Ende), `teller` (es klirrt) | es kann nicht horchen |
| `zaeh` | `fliege` (sie kitzelt), `muell` (klebt an den Fingern) | jede Pause der Hand dauert 1,6-mal so lange |
| `langsam` | `socken` (nasse, kalte Füße), `katze` (hängt am Bein) | nur noch 68 % so schnell |
| `faustlos` | `buecher` (das Regal wackelt) | es kann nicht schlagen |

- Elf Spiele, aber nur sechs Störungen: Sonst müsste man für jedes eine neue Regel lernen. Zwei, die gleich stören, gibt es nie auf einmal, und
  ein Spiel kommt erst wieder, wenn fünf andere dran waren. Das Licht geht in jeder Runde als Erstes oder Zweites aus.
- Beim Anpfiff repariert es schon etwas (nie das Licht), 9 bis 14 s lang: der Vorsprung, um aus dem kleinen Haus und ins erste Versteck zu kommen.
- Die erste Panne kommt 10 bis 16 s nach seiner ersten Rückkehr, jede weitere 30 bis 42 s nach der vorigen. Höchstens zwei auf einmal, und in den
  letzten 20 s geht nichts mehr kaputt.

| Stufe | Dauer | Das Alien | Was gilt |
| --- | --- | --- | --- |
| `geht` | 2 s | läuft hin | Hände leer (ein Tisch darin wird abgestellt), das Haus ist aus seiner Sicht verschwunden |
| `weg` | 4 bis 22 s, beim Anpfiff 9 bis 14 s | spielt das Minispiel | Ist es fertig, kommt es zurück, und die Panne ist behoben; nach 22 s kommt es auch so, aber die Panne bleibt |
| `kommt` | 1,5 s | dreht sich um | sieht noch nichts |

- Wen es beim Weggehen in der Hand hat, der ist frei (`entwischt`, Grund `losgelassen`). Das zählt nicht als Fang.
- In weniger als 8 s fertig: Beim Zurückkommen kann es sofort horchen, auch wenn die Pause noch liefe.
- Ein Fehler im Minispiel sperrt 0,8 s, auch hier ab dem Fehler und nicht erst, wenn der Server davon erfährt.

| Spiel | Aufgabe | Fehler | Zahlen (`SPIEL`) |
| --- | --- | --- | --- |
| `kessel` | dreimal halten und im grünen Feld loslassen | daneben oder übergelaufen, der Becher ist wieder leer | 0,55 bis 0,75 Füllungen je Sekunde, Feld 0,18 breit |
| `fliege` | fünfmal treffen | danebenschlagen | Umkreis 0,12 der Feldbreite, je Treffer 1,25-mal so schnell |
| `suppe` | sechs Runden rühren, egal wie herum | mehr als 1,3 Runden je Sekunde, mit 0,5 Runden Spielraum | |
| `kabel` | vier Kabel in den passenden Stecker, Farbe **und** Form | falscher Stecker | 0,25 s zwischen zwei guten Zügen |
| `socken` | vier Paare aus neun Socken, Farbe **und** Muster | kein Paar | 0,25 s zwischen zwei guten Zügen |
| `rohr` | sechs Rohrstücke durch Antippen drehen, bis das Wasser durchläuft | | 8 bis 10 Vierteldrehungen |
| `muell` | acht Stücke nach links oder rechts in die richtige Tonne schnippen, nach vieren tauschen die Tonnen | falsche Tonne, das Stück bleibt | Tausch dauert 0,5 s |
| `katze` | der Katze mit der Schleuder dreimal ein Fischchen in den Napf schießen; nur die Richtung zählt | daneben | der Napf steht nach jedem Treffer woanders |
| `teller` | vier Teller auf Stäben sieben Sekunden lang oben halten: anstoßen, wer wackelt | ein ruhiger angestoßen oder einer gefallen, dann 1,5 s dazu | 1,6 s vom Wackeln bis zum Fallen |
| `buecher` | acht fallende Bücher mit dem Korb auffangen | vorbei; es kommt am Ende noch einmal | alle 0,65 s eines, 1,1 s Fallzeit |
| `lampe` | im Dunkeln mit der Taschenlampe drei Sicherungen finden und antippen | | Lichtkegel 0,2 der kurzen Seite |

Auch hier gilt: Keine zwei Spiele mit derselben Bewegung, weder untereinander noch mit einem Knackspiel.

Gemessen mit einem gerechneten Spieler, der jede Panne sofort repariert (40 Runden, siehe Messwerkzeuge): Er ist im Mittel 6,0 s im
Minispiel, das Alien ist je Mal 9,3 s weg, in vollen viereinhalb Minuten fast siebenmal, zusammen 72 s. Wer hingeht und gar nicht spielt, ist jedes Mal 25 s weg.
Wer gar nicht hingeht, ist nur beim Anpfiff weg und lebt mit dem Schaden.

### Vertrag

- **Pannen.** `Alien.pannen` ist die Liste dessen, was gerade kaputt ist, `{ spiel, seit }`. Jeder sieht sie. Wie weit das Licht dann noch reicht, sagt
  `lichtWeite(pannen)`, und nur diese Funktion.
- **Zustand.** `Alien.pflicht` ist `null` oder `{ stufe, spiel, seit, aufgabe, nr, zugUm, gesperrtBis, fertigUm, stand }`.
  `aufgabe` gibt es nur in der Stufe `weg`.
- **`istWeg(welt)`** in `jagd/sicht.ts` ist wahr, solange es repariert. So lange weist `runde.ts` die Hand ab. Jede Runde beginnt in `weg`. Wer wissen will, ob das Alien da ist, fragt diese Funktion und nicht die Stufe.
- **Sicht.** Die Menschen erfahren von `pflicht` nur `stufe` und `spiel`; wie lange es noch dauert, sollen sie nicht ausrechnen können.
  Das Alien bekommt zusätzlich `eigen` mit Beginn, letzter Zugnummer, Sperre und dem, was von der Aufgabe zu sehen sein darf:
  bei der Fliege, wo sie ist, nicht wohin sie fliegt.
- **Aktion.** `{ art: 'reparieren', spiel }` schickt es hin, sobald die Panne da ist. `{ art: 'spiel', nr, zug }` spielt. `nr` steigt mit jedem Zug, auch ein abgewiesener verbraucht seine Nummer. Der Server
  entscheidet jeden Zug, das Gerät zeigt ihn nur schon vorher an (`jagd/minispiele/zugbuch.ts`).
- **Leitung.** Kessel, Fliege und Suppe rechnen bis zu 0,2 s Weg oder Spielraum zugunsten des Spielers. Bei Müll, Tellern und Büchern schickt das Gerät mit, welche
  Serverzeit auf dem Bild stand (`um`), wie beim Knacken. Wie eine Panne stört, sagt nur `STOERT` in `werte.ts`.
- **Ereignisse.** `panne(spiel)`, `behoben(spiel)`, `alienGeht`, `alienKommt`, `alienDa` für alle, `spielZug(gut)` und
  `spielFertig(schnell)` nur für das Alien.
- **Ein neues Spiel** braucht: Art, Aufgabe, Zug und Sicht in `typen.ts`, Zahlen in `werte.ts`, den Zug in `protokoll.ts`,
  den Eintrag in `spielSicht`, eine Datei in `jagd/spiele/` und ihr Bild in `jagd/minispiele/`. Ein neues Knackspiel ebenso, mit `jagd/knack/` und `jagd/knackspiel/`.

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
  knacken.ts  knack/                          wer woran arbeitet; die acht Knackspiele, je eine Datei
  alien-hand.ts  fangen.ts  schlag.ts          führen, greifen, tragen; Gläser; Faust, Welle und Zerstörung
  pflicht.ts                                  Pannen und Reparieren
  dinge.ts  spuren.ts  horchen.ts             heben und wegwehen; Abdrücke; Schallwelle und Echo
  spiele/  bots/                              elf Minispiele des Alien, zwei Bots
packages/server/src/realtime/schuhkarton.ts   Räume, Plätze, Takt, Wiederkommen
packages/client/src/schuhkarton
  Schuhkarton.tsx                 Eingang, Warteraum, Runde, Ergebnis
  netz.ts                         Leitung, Wiederkommen, setzt die Sicht aus den Änderungen zusammen
  modelle/alien, modelle/mensch   Alien und Menschen; alien/koerperweg.ts und gangart.ts: wo das Alien steht und wie es geht
  modelle/werkbank, modelle/stil-haus.ts   Netze, Papptöne und Schraffur, aus denen alles gebaut ist
  klang/                          Pult, Messen und Musikgerüst; was klingt, steht in jagd/klang
  oberflaeche/rahmen/             Eingang, Warteraum, Freunde einladen
  jagd/spielablauf.ts             Zeitabgleich + Verlauf + Vorhersage = ein Bild
  jagd/szene.ts, jagd/kamera.ts   three.js im Bildtakt, ohne React; auch Wackeln, Trefferstopp und Blitz
  jagd/freiblick.ts               was wegfällt oder dunkel ist: Wände vor der Figur, alles außerhalb des Lichts
  jagd/modelle/haus.ts            das Haus aus den Listen des Kerns; zimmer.ts, riesenmoebel.ts, kleinhaus.ts, garten.ts, ausgaenge.ts und schloesser.ts gehören dazu
  jagd/modelle/raumblick.ts       was von welcher Kamera aus zu sehen ist
  jagd/modelle/dinge.ts, truemmer.ts, risse.ts, spuren.ts   was sich bewegt, was davon übrig bleibt, Risse im Boden, Abdrücke
  jagd/modelle/wirkung.ts, welle.ts   Einschlag: Staub, Splitter, Schockwelle; die Schallwelle beim Horchen
  jagd/anschluss.ts               Szene, Klang und Steuerung auf einer Fläche
  jagd/Spielflaeche.tsx           dieselbe Fläche mit Anzeige und Minispiel darüber
  jagd/eingabe/                   Laufen, Umsehen, Hand; alle Knöpfe und übrigen Tasten gehören oberflaeche/tasten.ts
  jagd/oberflaeche/               Anzeige, Knöpfe, Karte, Wegpunkt, Anleitung, Übung, Ergebnis; wegweiser.ts rechnet den Weg von Tür zu Tür
  jagd/knackspiel/                die acht Knackspiele als Karte über dem Bild
  jagd/minispiele/  jagd/modelle/  jagd/klang/  jagd/proben/
```

Der Server nimmt den Kern aus `dist`, der Client aus der **Quelle** (Alias in `vite.config.ts`, `vitest.config.ts` und
`tsconfig.json`), weil der Bau im Wurzelverzeichnis alphabetisch läuft und `client` vor `schuhkarton-kern` kommt. Der
Client importiert nur Unterpfade wie `@brauweg/schuhkarton-kern/jagd/arena`.

Maße: 1 Einheit = 1 Meter, y nach oben, x nach rechts, z in der Übersicht nach unten. Das Haus reicht von 0 bis 68 und 0 bis 46, die Mauern sind
12 m hoch, die Wände des kleinen Hauses 3,2 m. Orte und Maße stehen nur im Kern (`arena.ts`, `werte.ts`), die Modelle lesen sie von dort; `modelle/haus.test.ts` hält
die gebaute Geometrie dagegen. Welche Dinge und Wandstücke gerade im Weg stehen, rechnet `festmacher()` aus `dinge` und `waende` der Sicht: Regeln, Vorhersage, Kamera und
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
ergänzt den Test. Das Alien bekommt nur Figuren und Spuren aus dem Lichtkreis seiner Hand, dazu das Echo derer, die das Horchen verraten hat, und erfährt auch nur dort, wie weit ein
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
- **Knackspiele entscheidet der Server**, das Gerät zeigt sie nur voraus (`jagd/knackspiel/knackbuch.ts`). Die ganze Aufgabe
  liegt von Anfang an auf dem Gerät und läuft dort mit denselben Regeln; auch was hinter den Klappen steckt, ist kein Geheimnis, es ist ja die eigene Aufgabe. Es schickt mit, welche Serverzeit auf dem Bild stand (`um`); gewertet wird, was man sah, höchstens 0,45 s zurück. Schneller als in 0,8 s geht
  kein Riegel auf, auch nicht mit einem veränderten Gerät.
- **Greifen und schlagen sind einzelne Befehle**, `hand` führt nur. So hängt nichts daran, ob ein Finger noch liegt, und ein verlorenes Bild kostet keinen Griff.
- Ein Tipp auf einen Schrank oder neben das Haus meint die nächste Stelle, an die die Hand kommt.
- Wer beim Abstellen im Weg stünde, wird nie zugestellt: Das Ding landet auf dem nächsten freien Platz.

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

- **Der Körper des Alien ist Zierde.** Die Regeln kennen nur seine Hand. Wo es steht, rechnet jedes Gerät selbst aus dem Weg der Hand (`modelle/alien/koerperweg.ts`):
  durch Türen, nie durch Mauern und Riesenmöbel. Es stößt niemanden um und verrät dem Alien nichts.
- **Es sieht von sich nur Hand und Unterarm.** Dafür wird der vordere Teil desselben Netzes gezeichnet (`nurHand`); was es von sich sehen soll, muss vor `vonSich`
  gebaut werden. Schwebt die Hand, ist sie durchscheinend, packt sie zu, ist sie fest.
- **Der Schlag wartet auf das Bild.** `schlag` und kaputte Dinge zeigt die Szene erst, wenn die Faust im verzögerten Bild unten ist, sonst bräche der Tisch vorher.
- **Gezeichnet wird nur, was zu sehen ist** (`jagd/modelle/raumblick.ts`): Mauern und Pappwände verdecken, und was dahinter liegt, fällt weg. Wer ein bewegliches Teil baut,
  gibt in `fertig(…)` aus `modelle/stil-haus.ts` seinen `bereich` an, sonst wird es immer gezeichnet. Kurze Striche und Schatten fallen in der Ferne weg.
- **Blick beim Knacken** (`Menschkamera.platz`): Quer liegt die Karte rechts und verdeckte die eigene Figur. Die Kamera schwenkt so weit, dass sie links daneben steht; Stick und Karte des Hauses merken davon nichts.
- **Freier Blick** (`jagd/freiblick.ts`): Was zwischen Kamera und Figur steht, löst sich auf, der Boden nie, außer für jemanden, der unter den Dielen kriecht. Was an einer Wand des
  kleinen Hauses hängt, geht mit ihr.
- Wer im System „weniger Bewegung“ eingestellt hat (`prefers-reduced-motion`), sieht nur noch 15 % des Wackelns und keinen Blitz.
- **Die Schallwelle** (`jagd/modelle/welle.ts`) ist ein Zeichenaufruf. Wie weit sie ist, sagt `wellenweite()` aus dem Kern: Bild und Regel dürfen nie auseinanderlaufen.

`jagd/modelle/vorrat.ts` baut sie im Warteraum Stück für Stück, in der Runde werden sie nur noch genommen. Damit nichts beim
ersten Auftauchen stockt, zeichnet `waermeVor()` in `jagd/szene.ts` alles einmal vor der Runde. Neue Modelle gehören in beide.

Ziel am Handy: höchstens 60 Zeichenaufrufe und 120.000 Dreiecke im ganzen Bild. Schafft ein Gerät die Bilder nicht, schaltet
die Szene von selbst auf `niedrig` (ohne Schattenkarte); ein Handy beginnt dort. `?guete=hoch|niedrig` legt es fest.

## Messwerkzeuge

| Was | Womit | Zuletzt (27.12.2026) |
| --- | --- | --- |
| Serverlast und Leitung, durch das echte Gateway mit Bots | `node packages/server/dist/test/schuhkarton-rechenzeit.js [Runden]` | 2,9 ms Prozessorzeit je Takt (5,7 % eines Kerns), 3,7 kB/s je Leitung |
| Wie oft und wie lange das Alien weg ist | `node packages/schuhkarton-kern/dist/test/jagd-weg-simulation.js [Runden] [gespielt\|niemand\|kosten]` | siehe „Pannen“ |
| Siegquote, Bots gegen Bots, je Besetzung, mittlere Stärke | `node packages/schuhkarton-kern/dist/test/jagd-ausgleich-simulation.js 48 --ab 9001` | Menschen gewinnen allein rund 50 %, zu zweit 45 %, zu dritt 45 % (je 48 Runden, ± 14); eine Runde dauert 90 bis 115 s. Gegen ein schwaches Alien (`--alien leicht`) dauerte die kürzeste von 30 Runden zu zweit 75 s |
| Zeichenaufrufe, Dreiecke, Bilder je Sekunde | `probe.szene.messung` in der Konsole von `runde.html` | 36 bis 43 Aufrufe; 58.000 bis 73.000 Dreiecke bei `niedrig`, 69.000 bis 118.000 bei `hoch`; schräg durchs ganze Haus bei `hoch` einzelne Blicke bis 131.000 |
| Lautheit der Klänge | `aussteuern()` aus `jagd/klang/probe.ts`, Aufruf steht im Kopf der Datei | Tafel in `jagd/klang/aussteuerung.ts` |

Die ersten drei brauchen vorher `npm run build`. Zeiten hängen am Rechner; verglichen wird nur auf demselben.

### Proben

Seiten ohne Server, mit laufendem Client unter `http://localhost:5173/src/schuhkarton/jagd/proben/`. Die Schalter stehen im Kopf
der gleichnamigen `.ts` oder `.tsx`.

| Seite | Zeigt |
| --- | --- |
| `runde.html?rolle=alien&menschen=3&lage=pflicht` | eine ganze Runde zum Spielen, jeder Raum, jeder Weg, Horchen (`lage=horchen`) und Spuren (`lage=spuren`) als gestellte Lage, auch mit Verzug und Verlust auf der Leitung |
| `minispiele.html?spiel=socken` | die elf Minispiele des Alien mit Zeit und Fehlern; `ab=geht\|weg`, `anpfiff=1` |
| `knacken.html` | die Knackspiele der Menschen, einzeln oder alle nebeneinander |
| `spiel.html?bild=anleitung` | Anleitung, Übung und Ergebnis mit festem Inhalt |
| `mensch.html?bild=jagd` | die Menschen in jedem Zustand |

## Anzeige und Steuerung

In der Runde stehen auf dem Bild: oben **eine** kleine Pille (Uhr, Schlüssel, eigene Leben; Antippen öffnet das Menü), für Menschen daneben die
kleine Karte, darunter höchstens **ein** Hinweis, und unter dem rechten Daumen für Menschen höchstens **zwei** Knöpfe, für das Alien vier: Greifen
groß, Horchen, Schlag und Übersicht klein. Horchen und Schlag zeigen ihre Pause als Ring. Der große der Menschen richtet sich nach der Lage (Durch, Knacken, Befreien, Zappeln …) und fehlt, wenn es nichts zu tun gibt.
Ist beim Alien etwas kaputt, steht unter der Uhr je Panne eine Plakette mit „Reparieren“, höchstens zwei. Ein Knackspiel legt sich als Karte darüber. Wer etwas Neues anzeigen will, ersetzt dafür etwas: Diese
Grenze ist der Sinn der Anzeige. Alles gilt hochkant wie quer, auch die Minispiele.

| | Handy | PC |
| --- | --- | --- |
| Mensch läuft / sieht sich um | linker Daumen / rechts wischen | WASD oder Pfeile / Maus ziehen |
| Mensch schleicht | Stick nur halb ziehen, der Knauf wird grün | Umschalt halten |
| Mensch springt | kleiner Knopf | Leertaste |
| Mensch tut (hindurch, knacken, befreien, zappeln) | großer Knopf | E |
| Mensch schaut auf die Karte | die kleine Karte antippen | M |
| Knackspiel | auf der Karte tippen, ziehen oder halten | ebenso mit der Maus; Tasten stehen in `jagd/knackspiel/` |
| Alien führt die Hand | Finger ziehen, die Hand liegt genau darunter und ist durchsichtig | Maus |
| Alien greift, hebt, weht weg, stellt ab | dorthin tippen, oder großer Knopf (nimmt den Nächsten bis 6 m) | linke Maustaste oder E |
| Alien haut auf den Boden | Knopf „Schlag“, die Hand bleibt dabei unter dem anderen Finger | rechte Maustaste oder Leertaste |
| Alien horcht | Knopf „Horchen“ | Q |
| Alien repariert | Plakette unter der Uhr | ebenso |
| Alien sieht das ganze Haus | kleiner Knopf oder zwei Finger zusammen | 1 oder Mausrad |

Getippt wird großzügig: Ein Mensch zählt bis 56 Pixel neben dem Finger als getroffen, denn unter einem Daumen sieht ihn niemand genau.

Das Menü an der Uhr öffnet zwei Regler, Musik und Geräusche. Sie stellen die gemeinsame Ton-Einstellung aus
`packages/client/src/klang.ts`; sie gilt also in allen Spielen und bleibt nach dem Neuladen.
