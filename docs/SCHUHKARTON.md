# Schuhkarton

Rundenspiel für einen bis acht Leute, eigene Seite `/schuhkarton`, kein `GameModule` und kein Kartentisch.
Ein riesiges, freundliches Alien hat im Wohnzimmer einen Schuhkarton stehen, und darin beginnen ein bis sechs kleine Menschen. Ab sechs Plätzen wohnt dort noch ein zweites.
Sie springen darin von einer Sache zur nächsten hinauf, kommen durch ein Loch oder an einem Seil hinaus, klettern im Haus des Alien auf Tische, Sofa und Küchenzeile, sammeln Schlüssel,
suchen einen Ausgang und das Werkzeug dafür, brechen aus und rennen durch den Garten zum Tor. Das Alien läuft durch seine vier Zimmer, das Bad, den Terrarienraum und die Garage, geistert durch die Wände und ihnen in den Garten nach,
greift nach ihnen, hebt Schuhe und Töpfe hoch, haut mit der Faust auf den Boden und steckt alle, die es erwischt, zurück in den Schuhkarton. Wen es dreimal fängt, den behält es in einem Einmachglas.
Unterdessen geht in seinem Haus ab und zu etwas kaputt, manches davon mit Absicht. Leere Plätze spielen Bots.

Im Code heißt das Spiel **Fangjagd** und liegt in `jagd/`. Seine fünf Fassungen: bis zum 25.12.2026 eine offene Schachtel, aus der
man mit gebauten Leitern kletterte; dann ein Haus mit fünf Zimmern ([`SCHUHKARTON-HAUS-PLAN.md`](SCHUHKARTON-HAUS-PLAN.md)); dann ein
einziger großer Raum mit Verstecken, Knackspielen und Spuren ([`SCHUHKARTON-OFFENES-HAUS-PLAN.md`](SCHUHKARTON-OFFENES-HAUS-PLAN.md));
seit dem 27.12.2026 das kleine Haus im Riesenhaus, mit Faustschlag, Zerstörung und Pannen
([`SCHUHKARTON-RIESENHAUS-PLAN.md`](SCHUHKARTON-RIESENHAUS-PLAN.md)). Seit dem 28.12.2026 kann man unter dem Boden laufen, und
geflohen ist erst, wer durch das Gartentor ist; dazu kamen an dem Tag die sieben Ausgänge mit ihren Werkzeugen und der gerade Weg des Alien durch die Mauern.
Seit dem 29.12.2026 ist es ein gewöhnliches Wohnhaus in Riesengröße, in dem man fast überall hinaufkommt, und der Schuhkarton ist zurück: Er ersetzt das kleine Haus **und** die Gläser. Die Pläne sagen, warum, das Alte liegt im Verlauf. Die
Zahlen sind mit Bots eingestellt und noch nicht mit Leuten erspielt.

Sichtbar ist das Spiel auf Staging und in der Entwicklung, in der Produktion nicht
(`packages/server/src/umfang.ts` und `packages/client/src/umfang.ts`, Kennung `schuhkarton`).
Steht die Kennung in der Produktion im `UMFANG`, gibt es ihn auf der Webseite und in jeder App, deren `PROTOKOLL`-Fassung genau
die des Servers ist. Der Server nennt ihn der App immer in `nichtHier` (`/api/me`) und dazu seine `schuhkartonFassung`; passt sie,
hebt der Client die Sperre auf (`setzeNichtHier`). App 1.4 kennt das Feld nicht und zeigt ihn nie. **Geht eine neue Fassung ohne
neue App nach `main`, verschwindet der Schuhkarton aus der App**, bis eine App aus demselben Stand im Store ist. Im Blatt „Modus wählen“ und im Spiele-Reiter (alte Startseite) steht er unter „Alle“ ganz oben im
Abschnitt „Neu“, unter „Echtzeit“ an seinem alten Platz.

## Regeln

**Zwei bis acht Plätze**, voreingestellt vier (`PLAETZE_VORGABE` in `jagd/protokoll.ts`). Bis fünf Plätze jagt ein Alien, **ab sechs jagen zwei** (`SITZE` und `aliensFuer` in `jagd/werte.ts`):

| Plätze | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Aliens | 1 | 1 | 1 | 1 | 2 | 2 | 2 |
| Menschen | 1 | 2 | 3 | 4 | 4 | 5 | 6 |

Leere Plätze spielen Bots.

Wer man ist, sucht man sich im Warteraum aus: Schal, Dutts, Mütze, Regenhut, Locken, Pinguin, Dino, Kochmütze, Astronaut, Rennfahrer, Pilot, Kuh, Ritter oder Churro. Jede Figur gibt es je Raum nur einmal; spielen können alle dasselbe.

Jede Zahl steht in `packages/schuhkarton-kern/src/jagd/werte.ts`, jedes Maß in `jagd/arena.ts`, `jagd/grund.ts` (Garten), `jagd/tunnel.ts` und `jagd/rohre.ts`, sonst nirgends. Die Tabellen
hier sind zum Nachlesen; weichen sie ab, gilt der Code.

### Ziel

- Die Spielzeit dauert 300 s, die letzten 45 s heißen **Endspurt**. Danach gibt es höchstens 180 s **Verlängerung** (`RUNDE`, gerechnet in `jagd/uhr.ts`).
- **In der Verlängerung ist jeder Fang der letzte**: Wen das Alien in den Schuhkarton steckt, der ist sofort Haustier, egal wie viele Leben er noch hatte. Wer bei ihrem Anpfiff nicht frei ist, also im
  Schuhkarton sitzt (auch wenn er noch nie draußen war) oder in der Hand hängt, ist es im selben Augenblick (`abpfiff` in `fangen.ts`). Aus der Hand loszappeln darf man sich weiterhin. Ist danach niemand mehr im
  Haus, endet die Runde gleich. `phase` heißt dann `verlaengerung`, `rest` zählt bis zu ihrem Ende; wer wissen will, wie lange die Runde noch dauern kann, fragt `bisEnde`.
  Zu sehen ist es an der roten Uhr mit einem Plus davor und am **roten Rand** (`Verlaengerungsrand.tsx`): Er pulsiert mit 0,5 Schlägen je Sekunde und bis zum Ende immer schneller mit 2,4, dabei kräftiger und
  weiter ins Bild. Über drei darf es nie gehen, großes Blinken kann Anfälle auslösen. Bei „weniger Bewegung“ pulsiert nichts, er wird nur stärker. Wer am Ende des Endspurts noch im Karton sitzt, wird gewarnt.
- **Die Mehrheit entscheidet.** Sind am Ende mehr Menschen durch ein Gartentor als nicht, gewinnen die Menschen, und zwar alle, auch wer es
  selbst nicht geschafft hat. Hat das Alien mehr behalten, gewinnt es. Bei genau der Hälfte ist es **unentschieden** (`sieger: 'unentschieden'`).
- **Wer zum dritten Mal gefangen wird, ist raus**, und zwar nur er: Das Alien behält ihn, für alle zu sehen in einem Einmachglas auf dem
  Couchtisch. Er selbst sieht einmal, wie er hineinfällt und der Deckel zugeht, danach schaut er zu. Die anderen spielen weiter und brauchen ab da nur noch so viele Schlüssel, wie zu so wenigen nötig wären; schon geholte bleiben.
- Gespielt wird, bis niemand mehr im Haus ist, auch wenn die Mehrheit schon feststeht. Läuft vorher die Zeit ab, zählt für das Alien, wer noch
  drin ist. Beides rechnet `siegerVon` in `wertung.ts`.
- Ist beim Abpfiff noch jemand im Garten oder steigt gerade hinaus, läuft die Runde bis zu 24 s weiter.
- **Am Ende steht ein Siegertreppchen** (`plaetze` in `oberflaeche/Ergebnis.tsx`). Gewinnen die Menschen, steht oben, wer zuerst draußen war, danach die anderen in der Reihenfolge ihrer Flucht (`zusatz.wertung.entkommen`).
  Gewinnt das Alien, steht es oben und dahinter, wer trotzdem entkam. Beim Unentschieden genauso: Jeden Platz gibt es nur einmal, also immer 1, 2, 3. Die Stufen sind Schuhkartons. Wer keinen Platz hat, bekommt
  daneben (hochkant darunter) eine kleine Karte: Figur links, Name, Ergebnis und Auszeichnung rechts, zu acht in zwei Spalten. Die Figur darin hat immer eine feste Höhe (`--bild` in `rahmen.css`): Hat ein SVG mit
  `overflow: visible` die Höhe null, malt Safari es in voller Größe über alles. Die Auszeichnungen stehen bei dem, der sie bekommen hat.

### Das Haus

Ein gewöhnliches Wohnhaus, in dem alles zum Alien passt und für einen Menschen riesig ist: 68 × 46 m, vier Zimmer im Ring, dazwischen zwei dicke Mauern über Kreuz.
Rechts neben der Küche steht die Garage mit dem Raumschiff, siehe „Die Garage“, und hinter der Küche liegt der Terrarienraum, siehe „Der Terrarienraum“. Hinter dem Wohnzimmer hängen Bad und Heizraum.
Wohnzimmer mit Sofa, Couchtisch, Fernseher und Sessel, Küche mit Esstisch, Stuhl, Küchenzeile und offenem Kühlschrank, Schlafzimmer mit Bett, Nachttisch und Kleiderschrank (innen ein Labyrinth), Flur mit Kommode, Schuhregal und Bücherregal.

```
 x 0                          34                          68 69,2           86
 z 0  +------------------------+--------------------------+
      |  Mauerloch (x 14)      |  Grabung (x 42,6) unter dem Boden nach Norden, Klappe (x 50), Oberlicht (x 62)
      |  Schlafzimmer (Schnee) Tür  Flur (Farbe)          > Fenster (z 12,6, 5,5 m hoch über der Kommode)
      |  Luke (x 2, z 19)      |                          | Bach ^ Abfluss (x 73)
 z 23 +-o----------- Tür ------+--------- Tür ----------o-++====Rolltor=====+ 20,3
      |  Wohnzimmer            |  Küche       (Schnee)   Tür                |   Tür (z 24 bis 30): nur das Alien
      <  Gitter (z 29)         |                          |  Garage         |   Zugänge für Menschen: Rohr (z 32,7),
      |              +-----+   |                          |   Raumschiff    |   Rutsche (z 44,9) und Bretterloch
      |              |Schuh|   Tür           (Mehl)       |                 |   (z 43,9), beide am Vorratsschrank
      |              |kart.|   |                          |  1,5 m tiefer   |
      |              +-----+   o         Vorratsschrank > =                 |
 z 46 +---- Tür ------- Tür ---+------------ offen -------++----------------+ 48,3
      |  Bad         | Heiz-  |  Terrarienraum         |       vorn ist unten; o ist ein Mauseloch
      |              | raum   |   Spledermaus, Aquarium|
      |              +=Tunnel=+                        |       Spinnentunnel vom Bad in den Terrarienraum
 z 64 +--------------+--------+------------------------+       x 36 bis 64, auf einer Höhe mit dem Haus
```

- **Der Schuhkarton** (9 × 7,3 m, 4,1 m hoch, `KARTON` und `PAPPE` in `arena.ts`) steht frei im Wohnzimmer und ist Startplatz und Gefängnis in einem. Die Pappe ist zu hoch zum Springen und zu glatt zum Klettern.
  - **Am Anfang geht es ebenerdig hinaus** (`STARTLOCH`): In der Südwand klafft ein Loch, durch das man einfach hinausläuft, ohne Knopf und ohne Sprung. Alle schauen beim Anpfiff darauf, und davor liegt nichts, was Krach macht.
    Ist niemand mehr drin, klebt es zu und bleibt es für den Rest der Runde; auch wer vorher hineingetragen wird, macht es zu (`jagd/karton.ts`). Ab dann gelten die Wege darunter: Ein Gefangener soll es schwer haben, der Start nicht.
    Ein Alien, das gerade repariert, erfährt erst bei seiner Rückkehr, dass alle draußen sind.
  - **Danach geht es oben hinaus.** Ringsum stehen acht Sachen als Wendeltreppe (`KARTONSACHEN`): Würfel, Knopfturm, Streichholzschachtel, Korken, Garnrolle, Papprolle, Schachtelstapel, Papprolle. Vom Boden kommt man
    nur auf den Würfel, von dort Sprung für Sprung weiter; wer danebentritt, fängt unten wieder an.
  - **Jedes Mal ein anderer Weg** (`KARTONWEGE`): zwei Löcher im Boden, erreichbar von oben durch eine Papprolle und gleich im Tunnel, zwei Löcher in der Wand, ein Seil über den Rand. Einer gilt, welcher, wird
    ausgelost, sobald das Alien jemanden in den **leeren** Karton steckt, und jedes Mal ein anderer als zuvor; sitzt noch jemand darin, bleibt er, damit niemand kurz vor dem Ziel umkehren muss. Regeln in `jagd/karton.ts`.
  - **Der schwere Weg** hängt allein am Laufen und Springen: Wer jeden Sprung trifft, ist in fünf bis neun Sekunden draußen, wer oft danebentritt, braucht ein Vielfaches.
    Wer gut zielt, spart sich vom Würfel aus eine Sache.
  - **Der leichte Weg ist die Leiter** (`LEITER`). Sie steht in jeder Runde an derselben Stelle, und wer sie anfasst, klettert von allein hinaus, langsam und ohne dass etwas schiefgehen kann:
    neun Sprossen, zusammen 15 s (`KARTONWERTE.leiter`). Wer dabei im Takt „Ziehen“ drückt, ist in rund 9 s oben (`KARTONWERTE.zug`), derselbe Ring wie beim Klettern; danebenliegen kostet nichts. So kommt jeder heraus, auch wer keinen Sprung trifft; wer springen kann, ist zwei- bis dreimal so schnell. Als einziger Weg hier hat sie einen Knopf:
    Wer nur vorbeiläuft, soll nicht 15 s festhängen.
  - **Oben springt man hinunter.** Ob Leiter, Seil, Rolle, Fenster oder Oberlicht: Man zieht sich auf die Kante und springt von dort im Bogen ab, so schnell wie bei jedem Fall (`DURCHGANG.absprung`, `gangpunkte` in `arena.ts`).
    Der Weg bleibt trotzdem fest, sonst fiele wieder in den Karton, wer nach der ganzen Leiter aus Versehen zurücklenkt. Wie die Figur dabei aussieht, sagt Stück für Stück `gangHaltung()`.
  - **Zwei große Schilder** hängen im Schuhkarton über den Wegen: EASY über der Leiter, HARD über dem offenen Weg, zu dem man springen muss; solange das Loch vom Anfang offen ist, keines von beiden. Was nicht im Bild ist, zeigen sie vom Rand aus.
    Wer schon auf einer der Sachen steht, sieht nur noch HARD.
  - **Der Blick geht von selbst zum nächsten Sprung** (`sprungziel` in `kamera.ts`): Sobald man auf dem Würfel oder einer anderen Sache steht, dreht die Kamera zur nächsten, von der letzten aus zum Weg
    hinaus. Im Flug bleibt sie auf dem Ziel, das Alien zieht sie dabei nicht zu sich. Wer selbst wischt, behält den Blick, solange der Finger liegt, und knapp eine Sekunde danach.
  - **Loch, Rolle und Seil brauchen keinen Knopf**: Wer hineinläuft oder hineinspringt, ist hindurch (`laeuftHinein` in `tun.ts`).
  - Wer hinauskommt, ist unterwegs und 2 s danach nicht zu greifen, und **auf jeder Seite des Kartons liegt ein Loch** in ein anderes Zimmer, höchstens 2,1 m vom Weg entfernt. Davor zu warten lohnt sich für das Alien also nicht.
- **Was offen steht, da läuft man einfach hindurch** (seit 01.01.2027, `einstieg.ts`, Zahlen in `EINSTIEG`): Kippfenster, aufgebrochene Ausgänge, Löcher im Boden, Kellerluke, Mauerloch hinter dem Schrank, Rutsche, Luke am Raumschiff, Leiter, Toilette, Eichhörnchen,
  Rasenmäher, Papierboot. Einen Knopf gibt es dafür nicht mehr. Den großen Knopf braucht nur noch, wer etwas **tut**: Werkzeug ansetzen, Schlösser knacken, sabotieren, gießen, fahren, auf die Kreatur steigen, die Hakenkanone abfeuern.
  - **In einer Wand** zählt, dass man 0,1 s einigermaßen gerade gegen die Öffnung läuft; wer an der Wand entlangrennt, kommt vorbei. Die Leiter will 0,25 s, sie hält einen lange fest. **Ein Loch, ein Tier oder ein Gefährt** läuft man an, gleich von welcher Seite; was man nur
    streift (mehr als 45 cm neben der Mitte), nimmt einen nicht mit.
  - **Unten im Tunnel** geht es hinauf, wo man unter einem Loch gegen die Erde weiterläuft: am Ende eines Gangs nach 0,15 s, wo er weiterführt, nach 0,25 s. Dort steht zusätzlich der Knopf „Hoch“, denn das Loch ist über einem und nicht vor einem.
  - **Wer den Stick weiter festhält,** landet nicht gleich wieder auf der anderen Seite. Auf den schmalen Brettern am Kippfenster bleibt er stehen, bis er loslässt oder umlenkt (`Lauffigur.haelt`), sonst liefe er hinten wieder hinunter.
  - Gerechnet wird in `menschSchritt`, also auch im Gerät voraus (`gelaufen` am Ereignis `durchgang`: Geräusch und Bild hatte es dann schon). Steht jemand ratlos vor einer offenen Stelle, sagt ein leiser Hinweis „Einfach weiterlaufen!“. Computergegner laufen genauso. Wer eine neue Art
    von Durchgang baut, trägt in `ANSATZ` ein, von wo man sie anläuft; `jagd-einstieg.test.ts` geht durch alle, in beide Richtungen, und prüft, dass keiner aus Versehen darin landet.
- **Tunnel.** 18 Löcher führen unter den Boden, vier davon rund um den Schuhkarton. Dort unten **läuft** man frei herum, doppelt so schnell wie oben, und
  sucht sich aus, wo man wieder hinaufklettert. Die Löcher gehören zu vier Netzen, jedes mit seiner Farbe am Rand; zwischen den Netzen gibt es
  keinen Weg. Die drei Netze mit je fünf Löchern reichen bis an den Schuhkarton und führen zusammen in alle vier Zimmer. Die Hand kommt nicht hinunter, aber beim Horchen spürt das Alien
  jeden, der dort ist. Durch jedes Loch fällt Licht; lauert die Hand darüber, wird es rot.
  - **Über einem Loch ist kein Boden** (`DURCHGANG.loch`). Wer es nur streift, läuft am Rand entlang daran vorbei (`amLochVorbei` in `bewegung.ts`), und wer im Sprung darüber herunterkommt,
    fällt hinein (`fallen`, ebenda). Wer auf die Mitte zuläuft, springt vom Rand aus mit einem Satz hinein, heraus landet man links daneben (`ankunft` in `arena.ts`), bei der Kellerluke genauso. Bis 30.12.2026 lief man
    über Löcher hinweg und stand nach dem Hochkommen mitten darüber in der Luft. Wer ein Loch dazustellt, lässt `jagd-loch.test.ts` laufen: Es prüft, dass daneben Platz ist und kein Krachmacher liegt.
  - **Das Alien kann ein Loch zudecken** (seit 31.12.2026): Es nimmt ein Buch, einen Karton oder etwas anderes Großes und lässt es höchstens 1,8 m neben der Mitte los, dann rutscht es genau darauf. Solange die Hand
    dort schwebt, zieht sich ein Ring um das Loch zusammen, und der Hinweis sagt es. Was geht, sagt `machtDicht` in `arena.ts`: alles, was man heben muss und was keine Beine hat. Unter Hocker und Bank liefe man
    ja hindurch, und Papier weht weg. Das Loch gilt dann als `verriegelt` mit einem Riegel, von oben ist es fort, von unten fällt kein Licht mehr hinein.
    - **Von unten stemmt man es weg** (Knopf „Stemmen“, ein Knackspiel, keine Schlüssel nötig: `MIT_HAENDEN` in `tun.ts`). Das Ding fliegt beiseite und kracht dabei so laut (`aufgestemmt`), dass das Alien die Stelle
      auf den Punkt genau erfährt. Hinauf klettert man danach selbst, oder man läuft unten weiter.
    - Nimmt das Alien das Ding wieder weg oder zerschlägt es, ist das Loch offen. Computergegner suchen zuerst ein anderes Loch und stemmen nur, wenn es näher keines gibt. Tests: `jagd-deckel.test.ts`.
  - **Jedes Netz sieht anders aus**, oben am Eingang (`modelle/loecher.ts`) wie unten im Gang (`modelle/tunnelbau.ts`, `modelle/gangschmuck.ts`); welches wie, sagt `GANGARTEN`. **Schacht:** ein Lüftungsschacht aus Blech, oben
    ein aufgeklapptes Gitter. **Stollen:** Balken und Bretter, oben eine Falltür. **Loch:** ein gegrabener Gang mit Wurzeln, oben nur aufgebrochene Dielen. **Kanal:** Ziegel, Moos und Wasser, oben ein Gullydeckel.
  - Im Kanal ist bei x 53, z 24,6 eine kleine runde **Nische** in der Wand (`NISCHE`), darin sitzt ein uraltes, bemoostes Skelett. Sie ist nur Bild: Hinein kommt niemand, und die Regeln kennen sie nicht.
- **Rohre.** Durch neun runde Öffnungen in Möbeln und Wänden, in jedem Zimmer zwei und eine in der Garage, läuft man in ein Netz aus Blechrohren in den Mauern; siehe „Die Rohre“.
- Durch die dicken Mauern führen außerdem vier **Mauselöcher**. Die Türen sind so groß wie das Alien.
- **Schlüssel.** Im Haus stehen verschlossene Kästchen; über ihnen schwebt ein Schlüssel. Ohne alle nötigen
  Schlüssel lässt sich kein Ausgang knacken. Es sind immer zwei bis drei Kästchen mehr da als nötig.
- **Sieben Ausgänge im Haus, drei gehen.** Welche drei, würfelt jede Runde neu; die anderen vier sind zugenagelt. Die Menschen wissen es am Anfang nicht. Sobald irgendein Mensch einmal auf 9 m herankommt, wissen es alle, auch durch eine Wand und ohne hinzusehen.
  Sind alle drei gefunden, die gehen, oder alle vier, die nicht gehen, ist der Rest klar. Das Alien weiß es von Anfang an, es wohnt dort.
- **Angezeigt wird ein Ausgang den Menschen erst, wenn er freigeschaltet ist** (`freigeschaltet` in `tun.ts`): Sein Werkzeug ist eingesammelt, oder er steht offen. Bis dahin gibt es dort weder Pfeil noch Zeichen auf der Karte noch Fluchtschild,
  nur die kleine Tafel, welches Werkzeug hier fehlt. Vorher standen lauter Ziele da, an denen noch nichts auszurichten war. Das Alien sieht seine Ausgänge immer.
- **Jeder der drei hat eine Farbe:** Blau, Orange oder Pink (`HAUSFARBEN` in `modelle/formen.ts`), jede Runde neu verteilt. Schild, Tafel und Bodenring am Ausgang tragen sie, die Zeichen im Bild, die Karte
  und die Zeile mit den Werkzeugen auch, und genauso der Ring unter seinem Werkzeug. Ausgänge sind dabei eckig, Werkzeuge rund.
- **Jeder Ausgang braucht sein Werkzeug** (Tabelle). Es liegt in einem anderen Zimmer als der Ausgang, an einer von 24 Ablagen (`ABLAGEN`), und schwebt dort über einem Ring in seiner Farbe. War irgendein Mensch
  einmal auf 14 m heran, steht es bei allen auf der Karte, ob er hingesehen hat oder nicht; wer darüberläuft, hat es, und zwar für alle, wie die Schlüssel. Mit dem Werkzeug kennt man
  auch den Ausgang dazu. Neben dem Schild jedes Ausgangs hängt ein Bild des Werkzeugs. Regeln in `jagd/erkunden.ts`, Zahlen in `ERKUNDEN`.
- **Werkzeug und Schlösser, in beliebiger Reihenfolge.** Das Werkzeug setzt man mit einem Druck an („Ansetzen“), auch wenn noch Schlüssel fehlen; die Schlösser knackt man mit allen Schlüsseln, auch wenn das Werkzeug
  noch fehlt. Auf geht der Ausgang erst, wenn beides getan ist (`drin` und `auf` in `DurchgangStand`). Das Alien sieht wie bei den Schlössern nur aus der Nähe, was schon geschafft ist.
- Einmal geknackt, bleibt ein Ausgang für alle offen.
- **Dazu gräbt man sich einen achten selbst** (`grabung`). Er geht in jeder Runde, zusätzlich zu den dreien, und ist immer grün. Der Erdgang hat einen Arm, der vom Loch im Flur (x 37,4, z 20,6) unter dem Flur nach Norden führt und neben der Haustür vor der Außenwand aufhört
  (`sackgasse` in `jagd/tunnel.ts`, `GRABSTELLE` bei x 42,6, z 1,2). Dort setzt man die **Schaufel** an und braucht alle Schlüssel wie überall, nur sind es **doppelt so viele Riegel** (`DURCHGANG.grabung`). Dafür kommt die Hand nicht hinunter;
  gehört wird man beim Horchen trotzdem. Hinaus führt ein Loch gleich hinter der Nordwand (`GRABLOCH`), und ab da kann das Alien einen im Garten fangen wie jeden anderen.
  - Bis 31.12.2026 ging er unter der Küche nach Osten. Dort steht jetzt die Garage.
  - Entdeckt wird er nur von unten, auf 9 m im selben Tunnel, oder mit der Schaufel. Wegpunkt und Pfeil zeigen von oben auf ein Loch, das in diesen Tunnel führt, dem Alien auf das Erdloch draußen.
  - Das Alien sieht nicht, wie weit gegraben ist; es erfährt es erst, wenn das Loch da ist, dann aber sofort. Bild: `modelle/grabung.ts`.
- **Vor dem Haus** liegt links, oben und rechts ein **Garten**, ringsum ein Zaun mit drei Toren und einer Schranke nur für den Flitzer (Die Autostrecke). Von keinem Ausgang ist ein Tor geradeaus zu
  erreichen: Dazwischen liegen dicke Hecken, Gras, Büsche, Zäune, Kästen und Bäche mit Trittsteinen; wer danebentritt, watet mit 0,42-fachem Tempo. Ein geübter Läufer
  braucht 12 bis 16 s, damit das Alien auch von der anderen Seite des Hauses noch hinkommt.
- **Offen und gedeckt im Wechsel** (seit dem 31.12.2026, `jagd/gruen.ts`). Auf jedem der acht Wege ist man den größeren Teil der Zeit, 60 bis 75 %, für das Alien zu sehen; dazwischen liegen zwei bis vier Deckungen
  von mindestens zwei Arten. Vorher war man bis zum Tor durchgehend zu sehen, und das Klettern war das Einzige, was dort geschah: Es gab nichts zu entscheiden.
  - **Hohes Gras** ist eine Fläche, durch die man läuft, mit 0,7-fachem Tempo (`GARTENWERTE.gras`). Wo der Weg hindurchführt, reicht es von einer Seite bis zur anderen. Wer darin hüpft, schaut heraus.
  - **Ein Busch** steht mitten auf dem Weg, und man läuft in vollem Tempo hindurch. Er ist kein Ding: Man duckt sich nicht hinein, und das Alien kann ihn nicht ausreißen.
  - **Eine dicke Hecke** (`DICKHECKEN` in `grund.ts`) ist 3,4 m hoch und zu dick zum Klettern. Hindurch führt nur ein Gang, 1,7 m breit und 1,75 m hoch, mit 0,7-fachem Tempo. Auf jeder Gartenseite gibt es mindestens einen.
  - **Darin sieht das Alien niemanden**, auch nicht dicht unter der Hand. Es entscheidet dieselbe Stelle wie bei Möbeln und Baumstämmen, `gedeckt()` in `deckung.ts`; `sicht.ts` lässt Figur, Sprünge, Landungen und Spuren weg.
    Greift die Hand genau dorthin, fängt sie in Gras und Busch trotzdem. In den Heckengang kommt sie nicht (`greifbar` in `alien-hand.ts`), sie muss am Ende warten.
  - **Ewig sitzt dort niemand.** Horchen findet auch hier jeden, der sich bewegt, und wer 6 s in derselben Deckung bleibt, raschelt (`rascheln.ts`): Das Alien hört es wie einen Krachmacher aus einer von acht Richtungen.
    Es zählt das Bleiben, auch schleichend, sonst genügte ein Schritt hin und her.
  - Wer gedeckt ist, sieht das am selben Schild wie hinter einem Möbel.
- **Verstecken im Garten.** 18 Sträucher (`strauch`, Dinge 62 bis 79) sind Verstecke wie der Busch im Haus: Man springt hinein und ist weg. 14 Bäume (`baum` in `jagd/grund.ts`) stehen im Weg und verdecken, wer dahintersteht
  (`STAEMME` in `jagd/deckung.ts`). Der Computergegner sucht dort weiter, wo er jemanden zuletzt gesehen hat: im Strauch, im Gras, im Busch und am anderen Ende eines Heckengangs. Blind greift er selten ins Grüne (`JAGD.greiftInsGruene`). Steht ein Baum vor der Figur, wird er durchscheinend,
  und die Kamera bleibt vor der Krone stehen (`KRONE`).
- **Klettern im Haus.** Hinauf kommt man an jedem Tisch- und Stuhlbein, an Tischtuch, Sofa, Fernsehbank, Bett, Nachttisch, Küchenzeile, Kommode und Schuhregal
  (`GRIFFIG` in `arena.ts`): dagegenlaufen, dann geht es mit 1,8 m/s hinauf, am Esstisch in gut drei Sekunden, und „Ziehen“ macht auch hier schneller. Oben läuft und springt
  man wie am Boden; hinunter genügt ein Schritt über die Kante, das Fallen tut nichts. Unter Tisch und Stuhl läuft man weiter hindurch. Kühlschrank, Schrank, Bücherregal und Fernseher sind glatt und bleiben zu hoch.
  - **Es lohnt sich:** Fünf Kästchen, vier Ablagen für Werkzeug und das Fenster sind oben. Der Wegpunkt zeigt dann „↑“ und zählt die Höhe mit. Verstecke gibt es oben keine, nur Topf, Kessel, Schale und Vase als Deckung.
  - **Die Hand** schwebt von selbst über alles, was massiv ist, bis 5,7 m (`HANDHOCH`). Unter einen Tisch greift sie, solange oben niemand ist; sieht sie jemanden in 4 m Umkreis darauf
    (`ALIEN.umschau`), geht sie darüber (`suchhoehe` in `alien-hand.ts`). Genauso zeigt der Finger (`zeigeflaechen` in `kamera.ts`): Bild und Regel dürfen nie auseinanderlaufen.
  - Das Alien sieht Tische und Stühle als durchscheinende Platten (`modelle/tischglas.ts`): Es muss sehen, wer darunter läuft, und auch, worauf jemand steht.
- **Klettern** muss man im Garten an Rankhecke, Efeumauer und Holzstoß, auf jedem Weg höchstens einmal: dagegenlaufen, dann geht es mit 0,9 m/s nach oben und
  sonst nirgendwohin, je Hecke knapp drei Sekunden. **Wer den Knopf drückt („Ziehen“), ist schneller oben:** Im Takt gedrückt (0,40 bis 0,65 s nach dem
  letzten Zug, dann liegt der Ring im grünen Streifen um den Knopf und der Knopf ist grün; wer nicht drückt, für den beginnt er nach 0,8 s von selbst wieder) bringt ein Zug 28 cm, wild gehämmert 4,5 cm; mit gutem Takt dauert eine Hecke rund ein Drittel
  kürzer. Zahlen in `KLETTERN.zug`, Regeln in `bewegung.ts`. Zurücklaufen heißt loslassen (`KLETTERN.weg`), denn der eine Knopf zieht ja schon; schräg bleibt man hängen. Die Hand braucht 0,95 s, um einen abzupflücken, doppelt so lange wie
  sonst, und genau so lange hat man Zeit, sich fallen zu lassen. Greift sie daneben, hängt sie 3,6 s in den Ranken. Das Alien selbst steigt darüber weg.
- **Die Hauswand ist die Grenze.** In dem Takt, in dem jemand sie in einem Ausgang hinter sich lässt, liest jedes Alien „Jemand bricht aus!“ und sieht **2 s lang seinen Ort** (`GARTENWERTE.meldung`, `Sicht.ausbrecher`): im Bild ein Ring,
  der mitgeht, und das Gesicht darüber, sonst ein Pfeil am Rand mit den Metern. Das gilt auch, wenn er dabei schon gedeckt ist oder das Alien gerade repariert. Danach schickt der Server den Ort nicht mehr, und auch der Vorfall `ausbruch` wird nicht
  nachgereicht. Noch einmal gibt es die Meldung erst, wenn er wieder im Haus war. Bis zum 31.12.2026 zeigte ein Pfeil bis zum Tor auf ihn: Mit ihm wäre keine Deckung etwas wert.
- **Im Garten ist es hell.** Wer dort in nichts steckt und hinter nichts steht, den sieht das Alien, wo auch immer seine Hand ist, aber nur im Bild: Ohne Pfeil muss es selbst hinschauen. Es läuft ihm durch Haustür, Balkontür oder Seitentür nach und kann ihn bis zum Tor fangen.

| Ausgang | Wo | Werkzeug | Was man sieht |
| --- | --- | --- | --- |
| `klappe` | Flur | Schraubenzieher | Katzenklappe in der Haustür |
| `fenster` | Flur, Ostwand über der Kommode (z 12,6) | Brechstange | 5,5 m über dem Boden: Man klettert auf die Kommode, tritt auf das Fensterbrett und steigt von dort in den Garten |
| `luke` | Schlafzimmer | Bolzenschneider | Kellerluke im Boden |
| `gitter` | Wohnzimmer | Säge | Lüftungsgitter |
| `mauerloch` | Schlafzimmer | Spitzhacke | ein Loch in der Wand voller Trümmer; aufgehackt liegen sie daneben |
| `oberlicht` | Flur | Greifhaken | ein Fenster in 4,2 m Höhe; danach hängt ein Seil herunter, an dem man in 1,7 s hinaufklettert |
| `abfluss` | Garage, am Boden unter dem Rolltor, zwischen Waschmaschine und Werkbank (72,9 \| 20,7) | Pömpel | ein dickes Rohr mit einem Pfropfen darin; heraus kommt man am Bach |
| `toilette` | Bad, auf dem Tritthocker vor dem Klo | Klobürste | das Klo mit einem Deckel, der drei Augen hat; heraus kommt man aus einem Rohr links vom Haus |
| `grabung` | unter dem Flur, am Ende des Erdgangs nach Norden | Schaufel | eine Erdwand; das Loch darin wächst mit jedem Riegel |
| `filter` | im Aquarium, 7,6 m hoch in der Südwand hinter den Quallen | Kiesel | eine Filterklappe mit Rad; der Kiesel klemmt zwischen den Zähnen. Wie ein Weg aus dem Wildgarten: gleich frei, ohne Gartentor |
| `wurmloch` | an der Scheibe des kleinen Planeten, auf dem Tischrand über der Büchertreppe | Sternring | ein Ring aus dunklem Metall mit drei Marken; offen dreht sich darin ein Strudel. Geht jede Runde, gleich frei, ohne Gartentor; während der Inkursion gesperrt |

| Menschen | Kästchen mit Schlüssel | davon nötig | Riegel je Kästchen | Riegel je Ausgang (Grabung doppelt) |
| --- | --- | --- | --- | --- |
| 1 | 6 | 3 | 3 | 1 |
| 2 | 7 | 5 | 3 | 2 |
| 3 | 9 | 7 | 3 | 3 |
| 4 gegen ein Alien | 9 | 7 | 4 | 4 |
| 4 gegen zwei Aliens | 9 | 5 | 3 | 3 |
| 5 gegen zwei Aliens | 9 | 7 | 3 | 4 |
| 6 gegen zwei Aliens | 9 | 7 | 4 | 5 |

Wer allein ist, muss alles selbst ablaufen und braucht deshalb weniger Schlüssel; an den Ausgängen sind es weniger Riegel als früher, weil das Suchen dazugekommen ist.
Mehr als neun Kästchen gibt es nicht, bei 22 Plätzen (`KAESTEN` in `arena.ts`): Dreizehn oder mehr bleiben leer, und das kann auch der im Kleiderschrank sein. Wo mehr Arbeit nötig ist, hat deshalb jedes einen Riegel mehr, und mehrere knacken zusammen an einem.
Gegen zwei Aliens ist es weniger: Wer dauernd wegrennen muss, kommt seltener zum Arbeiten. Mit den Zahlen für ein Alien gewannen vier Bots dort nur 2 von 12 Runden, mit diesen 6.
Drei bis vier Spiele je Kästchen heißt: Meist horcht das Alien einmal dazwischen. Dann bricht man ab und macht danach weiter.

### Knacken

Wer am Kästchen oder am Ausgang den Knopf drückt, bekommt ein kurzes Geschicklichkeitsspiel, je Riegel eins.
**Abbrechen** geht jederzeit, mit dem Knopf über der Karte (am PC Q) oder durch Weglaufen; was geschafft ist, bleibt. Mit dem Knopf (`{ art: 'lassen' }`) steht man
im selben Augenblick still davor und ist nicht mehr zu hören. Solange eine Schallwelle unterwegs ist, wird er groß und rot. Alle, die daran arbeiten, zählen zusammen, jede Person mit ihrer eigenen Aufgabe.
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
| `trennen` | an drei Drehreglern eine Linie einstellen, die Sterne und Kugeln trennt, und kurz so lassen | gibt es nicht |
| `knoten` | sechs Knöpfe, durch die eine Schnur läuft, auseinanderziehen, bis sich nichts mehr kreuzt | gibt es nicht |
| `welle` | eine Schnur in Wellen in die Rille ziehen, quer die Länge, hoch die Höhe, und kurz so lassen | gibt es nicht |
| `kippkasten` | ein Kästchen vierteldrehen, bis der Schlüssel darin zum Loch hinausfällt | im grünen Schleim hängen geblieben: von vorn |
| `echo` | auf die Platte treten, zurückgespult werden und mit dem eigenen Echo zusammen durch die Tür | gegen die geschlossene Tür gelaufen |
| `halbieren` | zwei krumme Kleckse Wackelpudding mit je einem Schnitt in gleich schwere Hälften teilen | eine Hälfte hat weniger als 44 % |
| `schatten` | drei Dinge vor einer Lampe so stellen, dass ihr Schatten die Hand des Alien ergibt, und kurz so lassen | gibt es nicht |
| `kaefer` | am Bügel feilen, solange der Wachkäfer schnarcht | weitergefeilt: Er wacht auf, ein Teil ist weg |

Ein elftes, `giessen`, gibt es nur an der Pflanze, siehe „Der Fensterplatz“.

Bei jedem Fehler wackelt die Karte und wird rot, darüber steht groß ein Wort („Daneben!“, „Berührt!“, `RUF` in `Knackspiel.tsx`), auf ihr der Satz, woran es lag.

- **Jedes Spiel hat seine eigene Bewegung**, keine kommt zweimal vor: Zeitpunkt treffen, rubbeln, Reihenfolge sehen, führen, suchen, merken,
  ausgleichen, drehen, entwirren, strecken, kippen, mit sich selbst zusammenarbeiten, teilen, Schatten werfen, lauschen. Wer eines dazunimmt, prüft das zuerst. Eines dauert einen geübten Menschen zwei bis viereinhalb Sekunden; länger ist
  niemand vor der Hand sicher.
- **`trennen` ist ein Perzeptron zum Anfassen**: `w1·x + w2·y + b > 0` heißt, die Stelle gehört den Sternen. Das Feld geht in beiden Richtungen von −1 bis 1, die drei Regler sind `w1`, `w2` und `b`,
  und die Formel steht klein darunter; ein Fachwort kommt im Spiel nicht vor. Das Vorzeichen zählt: Liegt die Linie richtig, aber falsch herum, sind alle Punkte falsch. Die Aufgabe entsteht aus einer Lösung, neben deren Linie Platz bleibt,
  und ein einzelner Regler genügt am Anfang praktisch nie (in 3000 gemessenen Aufgaben kein einziges Mal). Gedreht wird am Rand im Kreis oder mit einem Strich quer oder hoch, was der Finger meint, erkennt `drehgriff.ts`; am PC auch mit dem Mausrad.
- Was man einstellt (`tresor`, `trennen`, `knoten`, `welle`, `schatten`), geht erst auf, wenn es eine Drittelsekunde so bleibt (`knack/einstellen.ts`): Im Vorbeiziehen gewinnt niemand.
- **Tasten in den dreien**: Bei `trennen` sucht hoch und runter den Regler aus (ebenso der Druck), quer dreht ihn je Druck einen Schritt von 0,1, und wer liegen lässt, dreht weiter; jede Aufgabe geht auch in solchen Schritten auf. Am PC hat dazu jeder Regler zwei
  Ziffern, eine für weniger und eine für mehr. Bei `knoten` nimmt der Druck den nächsten Knopf, eine Ziffer genau diesen, und die Pfeile ziehen ihn; bei `welle` ziehen nur die Pfeile. Was liegt, liest `pfeilhand.ts`: Schräg ist nicht schneller, halb gezogen zählt halb.
- **`kippkasten`** nimmt eines von zehn geprüften Kästchen (`KAESTCHEN` in `knack/kippkasten.ts`), auch gespiegelt; die Anfangslagen sucht der Kern beim Laden selbst: drei bis fünf Drehungen, mindestens zwei Richtungswechsel, sodass stures
  Weiterdrehen nie genügt. Von überall geht es noch hinaus. Neben dem Kästchen gilt ein Tipp sofort, auf ihm wird gewischt wie an einem Rad.
- **`echo`** ist rundenweise und braucht keine Uhr: Das Echo geht je eigenem Schritt einen, und die Tür ist offen, sobald es vor dem Schritt schon auf der Platte steht. Auf etwa der Hälfte der elf Felder ist man auf dem kurzen Weg zu früh da und muss
  noch zwei Schritte gehen. Der Finger tippt ein Feld an; von selbst bleibt die Figur vor der geschlossenen Tür stehen, erst ein neuer Tipp stößt an.
- **`halbieren`**: Gut ist 44 bis 56 %. Bei einem Klecks ohne Buchten trifft das jeder Schnitt durch den Schwerpunkt, gleich in welcher Richtung. Einfach in der Mitte seiner Breite geteilt, liegt man beim ersten 3 bis 11 Punkte daneben, beim zweiten 9 bis 22. Bild und Kern rechnen mit demselben Vieleck.
  Wer am ersten 1,4 s lang nichts tut, sieht einen Finger den richtigen Schnitt vormachen.
- **`kaefer`** läuft in festen Schritten wie die Wippe. Schnarcher (0,7 bis 1,3 s, der erste etwas länger, da liest man noch) und Pausen (0,4 bis 0,7 s) sind ausgelost; 0,4 s vor jeder Pause wird die Blase an seiner Nase groß und orange, und ein Auge zuckt. Aufwecken kostet alles aus diesem Schnarcher und 0,3 s dazu:
  Wer nie loslässt, kommt nie hinein, wer sich einmal vertut, behält das meiste.
- Bei `kippkasten` und `halbieren` geht es erst auf, wenn man das Ergebnis gesehen hat (0,4 und 0,5 s). Das Gerät fragt so lange mit einem leeren Zug nach (`bleibt` in `knackbuch.ts`), damit der Server es ohne Umweg wertet.
- Ein Fehler sperrt 0,7 s, gerechnet ab dem Fehler auf dem eigenen Bildschirm, und **scheppert**: Das hört das Alien, erfährt aber nicht, wo. Wer weiterknackt, ist beim Horchen ohnehin zu hören; wer abbricht, ist sofort still, auch gleich nach einem Fehler.

### Verstecken

Im ganzen Haus liegen 62 **Dinge** in Alien-Größe herum (dazu 18 Sträucher im Garten), von jeder freien Stelle ist das nächste höchstens 7,5 m entfernt (`VERSTECKWEITE`, geprüft in
`jagd-arena.test.ts`). Wer darunter oder darin steckt, fehlt in der Sicht des Alien; nur wer eben erst hineinläuft, ist noch 0,8 s zu sehen.

| | Was | Das Alien |
| --- | --- | --- |
| schwer | Schuh, Stiefel, Pantoffel, Tasche, Wäschekorb, Topf, Tasse, Buch, Kissen, Karton, Hocker, Bank, Betttablett | **hebt** es hoch. Solange es etwas hält, fängt es niemanden. Tippt es irgendwohin, stellt es das Ding dort ab und kann 0,7 s später wieder greifen |
| leicht | Socke, Mütze, Klorolle, Müslischachtel, Zeitung, Papierhaufen, Zimmerpflanze, Strauch | **weht** es 4 bis 7 m weit weg und wartet danach 1 s |

- **Hinein und heraus geht es mit einem Satz** (`jagd/schluepfen.ts`, Zahlen in `SCHLUPF`): 0,2 s lang führt das Spiel die Figur über den Rand, lenken, springen
  und den Knopf drücken kann man so lange nicht. In Busch und Papierhaufen springt sie, in den Schuh klettert sie, Karton, Tasse und Kissen hebt sie an,
  unter Möbel und Zeitung rutscht sie (`WEISE` in `jagd/schlupf.ts` des Clients). Das Ding bewegt sich mit, das sieht auch das Alien, wenn es hinschaut.
  - Fangen und umwerfen kann es einen auch mitten im Satz. Wer herauskommt, ist sofort zu sehen; hinein gelten die 0,8 s wie bisher.
  - Wer nur eine Ecke streift oder dahinter keinen Platz hat (Tischbein, Wand), läuft einfach weiter. Hebt das Alien das Ding weg, endet der Satz.
  - Wie hoch sie dabei springt, ist nur Bild: Für die Regeln bleibt sie am Boden. Der Übungslauf kommt ohne den Satz aus.
- Hat es ein Ding in der Hand und tippt auf den, der darunter saß, stellt es das Ding **daneben** ab und greift gleich nach ihm.
- Kästchen, Möbel und der Schuhkarton bleiben stehen. Hinauf kommt man auf fast alle, siehe „Klettern im Haus“.

### Der Kleiderschrank

Er steht offen und ist innen ein **Labyrinth** (`SCHRANK` in `arena.ts`): 10,5 × 5,4 m, sechs mal drei Fächer von 1,4 m, dazwischen Wände aus gefalteter Wäsche, Schuhkartons und Pappe,
1,9 m hoch und zu glatt zum Klettern. Jede Wand ist ein gewöhnliches Möbel in `MOEBEL`; Laufen, Kamera, Licht und Wegsuche brauchen dafür nichts Eigenes.

- **Zwei Zugänge:** vorn der Spalt an der Schiebetür, hinten ein Loch in der Rückwand, zu dem der Gang zwischen Schrank und Mauer führt. Aus beiden fällt Licht. Drinnen gibt es mehrere Wege zwischen ihnen
  und zwei Sackgassen; in der einen ist ein Platz für ein Kästchen (Nummer 9), und nicht in jeder Runde steht dort eines.
- **Der Mensch** sieht hinein: Die Kamera steht darin näher und steiler (`IRRGANG` in `kamera.ts`), sodass sie über die Stapel hinwegschaut, und was zwischen ihr und der Figur steht, löst sich auf.
- **Für das Alien ist er ein Umweg, kein Hindernis.** Seine Hand greift von oben zwischen den Mänteln hinein und kommt darin nur so langsam voran wie in einer Mauer (`bremst` in `arena.ts`, 42 %). Es sieht alle
  Gänge, aber wer darin ist, zeigt ihm der Server erst, wenn die Hand auf 2,4 m heran ist. Der Fangkreis geht durch die Wäsche, die Faust wirft auch dort alle um, und beim Horchen gilt, was überall gilt:
  Wer sich bewegt oder am Kästchen arbeitet, ist zu hören. Sicher ist man also nur, solange es nicht nachsieht, und am Kästchen nicht einmal das.
- Auf der Karte ist er mit seinen Gängen eingezeichnet.

### Unter dem Bett

Unter dem Riesenbett im Schlafzimmer liegt das zweite und größere **Labyrinth** (`BETT` in `jagd/bett.ts`): 11,3 × 11 m, sechs mal sechs Fächer von 1,5 m. Seine Wände sind Bücherreihen, Umzugskisten und altes Gerät vom
Alien (Bildschirm, Boxen, Platinen, Kabelrollen und mittendrin ein Rechner, so groß wie ein Schuppen). Der Grundriss steht als Zeichnung in der Datei; `ausPlan` in `irrgang.ts` macht daraus Wände, und auch der Kleiderschrank
misst seine Fächer damit (`gitter`). Wo für beide dasselbe gilt (Kamera, Licht, langsame Hand, Deckung), fragt der Code `imIrrgang` statt nach einem von ihnen.

- **Drei Zugänge**, ohne Knopf: vorn in der Mitte ist der Saum der Decke hochgeklammert, vorn rechts ist sie bis auf das Bett zurückgeschlagen, und am Fußende hängt sie über einem dritten. Vor allen dreien liegt ein Schein auf dem
  Boden. Drinnen kommt man zu Fuß von jedem zu jedem, es gibt mehrere Wege und drei Sackgassen.
- **Klettern kürzt ab.** Zwei Bücherstapel (1,3 m) tragen ein quer liegendes Buch: Oben geht es über den Gang hinweg, unten läuft man darunter hindurch. Zu den Stapeln führt je eine flache Stufe. Rechts sperrt ein Stapel von 0,8 m
  den Gang nur für den, der nicht springt. Alles andere ist 1,9 m hoch und glatt.
- **Ein Platz für ein Kästchen** (Nummer 12) ist ganz hinten in der Ecke. Wie bei jedem Platz entscheidet die Runde, ob dort eines steht. Bots laufen dafür hinein und wieder hinaus.
- **Es ist dunkel.** Hell sind nur die Lämpchen am Gerät, vier am Kabel, die Eingänge und ein paar Streifen durch die Ritzen (`jagd/bettlicht.ts` im Client). Figuren bleiben hell. Ein Licht der Szene ist das nicht, es wird je Bildpunkt
  gerechnet und kostet nur unter dem Bett etwas.
- **Für das Alien** gilt, was im Kleiderschrank gilt: Die Hand kommt darin nur mit 42 % voran, und wen sie sucht, zeigt der Server erst ab 2,4 m. Will sie
  nur daran vorbei, zieht sie ungebremst über das Bett hinweg. Das Bett selbst sieht es durchscheinend wie eine Tischplatte (`tischglas.ts`), darunter die
  Gänge. Wer oben auf dem Bett ist, ist wie bisher zu sehen und zu greifen.
- Von außen klettert man an der Decke hinauf auf das Bett, außer über den Eingängen und hinter dem Nachttisch. Der Flitzer kommt nicht darunter.
- Verloren und vergessen: ein einzelner Socken, eine Murmel, Staubmäuse und ein Tagebuch in Alien-Schrift, in das es sich mit einem kleinen Menschen an der Hand gemalt hat.

### Deckung

Hinter Fernsehbank, Kleiderschrank, Bücherregal, Kühlschrank und Kommode ist zwischen Möbel und Wand gut ein Meter Platz (`GAENGE` in `jagd/deckung.ts`). Hinter der Kommode führt der Gang an beiden Enden hinaus: unten ist zur Mauer hin ein Durchschlupf,
oben die Gartentür. Hinter dem Vorratsschrank ist er eine Sackgasse, bis jemand die Bretter zur Garage abmacht. Wer dahintersteht, ist **nicht versteckt, aber verdeckt**: Der Server
schickt dem Alien die Figur nicht (`gedeckt`), solange

- ein hohes Möbel (`DECKMOEBEL`) zwischen Hand und Figur liegt und die Figur höchstens 1,6 m dahinter steht (`DECKUNG.dicht`); wer sich weiter entfernt, steht wieder im Licht,
- und die Hand weiter als 2,4 m weg ist (`DECKUNG.nah`).

Von der offenen Seite schaut es also hinein, über einer Fernsehbank sieht es auf beiden Seiten hinunter (alles bis `HANDHOCH`), und gleich daneben sieht es immer. Es bleibt ein halber Schutz: Greifen, Faust, Horchen und Krach
gelten unverändert, die Hand kommt in jeden Spalt, und Spuren führen hinein. Wer verdeckt ist, liest unten „In Deckung“, mit demselben Zeichen wie „Versteckt“; auch das hängt daran, wo die Hand gerade ist. Computergegner schauen auf ihrer Runde
in jeden Spalt und in den Schrank.

### Die Garage

Rechts neben der Küche, 16,8 × 28 m (`GARAGE` in `jagd/grund.ts`, x 69,2 bis 86, z 20,3 bis 48,3). Ihr Rolltor schaut nach Norden in den Garten. Darin steht das Raumschiff des Alien, dazu Werkbank, Waschmaschine mit einem Strudel darin, Regal mit bewohnten Einmachgläsern, Gewitter im Glas, ein ausgeschalteter
Roboter und eine alte Antriebsspule. Zwei Wege führen von hier hinaus: der Abfluss unter dem Rolltor, wenn er gelost ist, und das Papierflugzeug. Und es lohnt sich: Zwei Plätze für Kästchen (im Raumschiff und auf dem obersten Regalbrett), zwei Ablagen für Werkzeug und sechs Dinge zum Verstecken.

**Sie ist gedreht, nicht neu gebaut** (`jagd/garagenplan.ts`). Bis 31.12.2026 hing sie hinten an der Küche, und so steht sie noch in ihrem **Bauplan**: x 36 bis 64, z 47,2 bis 64, die Wand zur Küche oben, das Rolltor rechts.
Ins Haus kommt sie um eine Vierteldrehung nach links, von oben gesehen.

- **Was auf `_MASS` endet, zählt im Bauplan**, alles andere im Haus. Hinüber geht es mit `ortIn`, `rechteckIn`, `feldIn`, `richtungIn` und `winkelIn`, zurück mit `ortImPlan` und `richtungImPlan`.
- **Regeln, Bots und Karte nehmen nur Orte im Haus.** Das Bild baut im Bauplan und dreht die fertige Gruppe (`GARAGENLAGE`), sonst müsste jede Schraube umgerechnet werden.
- Aus der Nordwand im Plan wird dabei die Westwand, aus Ost Nord, aus Süd Ost und aus West Süd. Himmelsrichtungen in diesem Abschnitt gelten im Haus.

**Aus der Küche haben Menschen drei Wege hinein, das Alien einen.** Einen Schlüssel oder Werkzeug braucht keiner davon. Der Spinnentunnel führt seit der Drehung nicht mehr hierher.

| Weg | Wo | Was man tut |
| --- | --- | --- |
| Rohr | Küche, im Schrank unter der Spüle (63,6 \| 37,6) und in der Südwand (46 \| 46) | hineinlaufen wie in jedes andere (Öffnungen 6 und 7 in der Küche, 8 in der Garage) |
| Bretterloch (`bretterloch`) | Küche, am Boden hinter dem Vorratsschrank (68 \| 43,9) | zwei Bretter mit je einem Knackspiel abmachen (`DURCHGANG.bretter`, das erste ist immer das mit den Latten), von beiden Seiten; danach ist es für alle offen |
| Rutsche (`rutsche`) | Küche, oben auf dem Vorratsschrank (5,4 m) | hinaufklettern, durch die Klappe und in 3,1 s hinunter; zurück geht es nicht |
| Tür (`GARAGENTOR`) | Küche, Ostwand, z 23,9 bis 29,9 | nur das Alien; die Flügel fahren von selbst auf, sobald es hindurchwill |

- **Die Rutsche** ist eine kaputte Antriebsspule des Alien (`RUTSCHE`, `RUTSCHBAHN` in `arena.ts`): Von der Klappe führt ein Blech geradeaus auf eine Spirale, die sich gut einmal um einen gesprungenen Glaskern windet und kurz über dem
  Boden abgerissen ist. Unterwegs lenkt man nicht, und die Hand bekommt einen erst unten.
- **Hinauf kommt man** an den Beinen der Werkbank, und an der Ostwand springt man von der Werkzeugkiste aus ein Regalbrett nach dem anderen hinauf.
- **Das Raumschiff** (`RAUMSCHIFF`, `RUMPF`) steht auf drei Beinen, man läuft darunter hindurch. Hinein führt eine Luke in seiner Unterseite (`schiffsluke`). Sie ist geheim: kein Schild, kein Zeichen, nur ein Lichtspalt und
  Kratzer. Drinnen steht man hinter einem Rand, der einen verdeckt; das Alien schaut und langt von oben durch die Haube. Dort steht auch der **Motor**, den man sabotieren kann, siehe „Pannen“.
- **Computergegner** nehmen Rohr, Rutsche und Luke, wenn dort etwas zu holen ist. Bretter machen sie nicht ab, durch das Loch gehen sie erst, wenn jemand es geöffnet hat.

**Sie liegt 1,5 m tiefer als das Haus, aber nur im Bild** (`GARAGENTIEFE`). Der Kern rechnet überall mit Boden auf 0, denn `y < 0` heißt dort schon „im Gang“. Was gezeichnet wird und worauf Kamera und Finger zielen, geht
durch `insBild()` oder `bildhoehe()` in `jagd/ebene.ts`; `tiefe({x, z})` sagt, um wie viel. In der Mauer zur Küche fällt es schräg ab, deshalb geht es im Bretterloch bergab. Das Modell der Garage baut in den Höhen des
Kerns und hängt als Ganzes tiefer (`modelle/haus.ts`). **Wer dort etwas Neues zeichnet, das nicht zum Hausmodell gehört, nimmt diese Funktionen**, sonst schwebt es 1,5 m über dem Boden.

- **Die Treppe des Alien** gibt es dagegen auch im Kern (`TREPPE`, `GARAGENTREPPE`): hinter der Tür ein Podest und vier Stufen. Das Podest ist dort 1,5 m hoch, im Bild also genau so hoch wie die Küche. Menschen klettern hinauf wie auf ein
  Möbel; durch die Tür kommen sie nicht. Wie hoch die Füße des Alien stehen, sagt `bodenhoehe()`.

**Der Spinnentunnel** (`VERBINDUNG` in `jagd/grund.ts`, x 27,7 bis 36, z 52,55 bis 54,25) führt vom Bad in den Terrarienraum. Er ist klein, rund und niedrig (1,75 m): gerade so groß, dass die Kreatur mit einem Reiter hindurchpasst.
Im Bad fängt er hinter der Heizung an, im Terrarienraum kommt er in der Westwand neben dem Glashaus heraus. Auf der Leine darin hängen acht gleiche Mini-Socken: Hier wohnt die Spledermaus, und jeder ihrer acht Füße bekommt eine.

- **Nur für Kleine.** Bis in den Heizraum laufen Menschen einfach hinein, ohne Knopf und ohne Bildwechsel; weiter hinten hängt das Lasernetz. Die Hand und der Flitzer passen nicht hinein, und wer darin steckt, den sieht und greift niemand (`imSpinnentunnel`).
- **Die Luke** (`TUNNELLUKE`, x 29,2 bis 30,9) auf halbem Weg geht in den Heizraum. Auch in ihr ist man sicher.
- **Er ist ganz eben**, in den Regeln wie im Bild: Beide Räume an seinen Enden liegen auf 0. Die Rampe, die er bis 31.12.2026 im Bild hatte, gehörte zur tieferen Garage. Seine Decke steht für die Kamera in
  `GANGDECKE` (`kameraarm.ts`).
- **Die Kamera bleibt darin** (`jagd/gangkamera.ts`), genauso in der Luke und in jedem Heckengang. Nach hinten ist dort Platz, zur Seite nicht: Wer quer schaut, dem rückt sie näher (etwa 1,1 m), und was zur Seite
  fehlt, holt sie sich längs des Gangs. So sieht man immer die Figur und nie hinter die Ziegel, auch im Sprung. Das Bild zeigt deshalb nicht ganz dorthin, wohin der Finger dreht; der Stick richtet sich nach dem Bild
  (`blickgier`). `gangkamera.test.ts` dreht sich in jedem dieser Gänge einmal herum. Ein neuer enger Gang gehört in die Liste `ENGEN`.
- **Es muss frei bleiben**, was vor den drei Öffnungen liegt (`FREIHALTEN` in `arena.ts`): Dort liegt weder Werkzeug noch ein Krachmacher. `jagd-verbindung.test.ts` läuft und drückt sich in beide Richtungen hindurch.
- **Das Lasernetz** (`jagd/lasernetz.ts`, Zahlen: `NETZ` in `werte.ts`) hat die Spledermaus zwischen der Luke und dem anderen Ende gesponnen (x 31,35 bis 35,35): fünf Ebenen quer über den Gang, 0,8 m auseinander, davor,
  dazwischen und dahinter je ein Platz. Zu Fuß kommt man nur mit dem Knopf hindurch. Auf der Kreatur, für die Kreatur selbst und im Flitzer gilt es nicht; im Bild weichen die Fäden ihnen aus.
  - Die Lücke geht im Takt auf und zu, zum ersten Mal 0,42 s, nachdem man sich hingestellt hat, und dann jede Sekunde wieder. Anders als auf den Blättern der Liane verpasst also nichts, wer wartet. Der Takt zählt für jeden von seinem
    eigenen Halt an; so braucht der Kern dafür keine Uhr, und mehrere stören sich nicht.
  - Gedrückt, solange sie weit offen ist (±0,15 s): eine Ebene weiter. Ganz genau (±0,045 s): zwei in einem Fluss. Jeder Treffer hintereinander macht alles etwas schneller. Fehlerlos dauert es rund fünf Sekunden.
  - Daneben zuckt man am Faden, und das Alien hört es wie einen Krachmacher (`bad.ts`, mit Pause). Zweimal hintereinander wirft es einen eine Ebene zurück.
  - Der Stick sagt nur, in welche Richtung; an beiden Enden läuft man damit hinaus. Wer mittendrin landet oder absteigt, steht auf dem nächsten Platz.
  - Im Kern bleiben die Füße dabei am Boden, und es geht nur vorwärts. Wie man an einer Lücke vorbeikommt, ist allein Sache des Bildes: fünf Bewegungen in `modelle/mensch/netzhaltungen.ts`, drüber, bäuchlings drunter durch, mit einer
    Drehung seitlich vorbei, ein Hecht mit Rolle und ein Limbo. Wie die Lücken geformt sind und wo die Fäden hängen, steht in `jagd/netzform.ts`.
  - **Wer an Lücken oder Bewegungen etwas ändert**, fährt danach `netzprobe.test.ts`: Es misst alle Figuren gegen alle Fäden, in beide Richtungen, über die ganze Dauer. Ein neuer Hut genügt, und jemand streift das Netz.
  - Gezeichnet wird alles mit einem Aufruf (`modelle/lasernetz.ts`), ohne Licht und ohne Nachleuchten. Steht man selbst darin, treten die Ebenen dahinter zurück, sonst sähe man die nächste Lücke nicht.
  - Computergegner drücken nach `bots/netzhand.ts`; im Wegenetz sind die Meter dort so langsam, wie sie dauern (`NETZ.wegtempo`).
- **Gebaut** ist er in `modelle/verbindung.ts`, die Bögen an seinen Enden in `modelle/gangbogen.ts`. Das Alien sieht oben einen Deckel und nur die Mundlöcher.

**Der Terrarienraum** (`TERRARIENRAUM` in `jagd/terrarienraum.ts`, x 36 bis 64, z 47,2 bis 64) liegt hinter der Küche, wo bis 31.12.2026 die Garage war. Sein Boden liegt auf 0, auf einer Höhe mit Küche und Bad.

- **Hinein** geht es für alle durch die Tür zur Küche (`TERRARIENTUER`, x 54,4 bis 60,4). Sie steht **immer offen**, auch für die Spledermaus, wenn sie frei ist. Menschen kommen außerdem durch den Spinnentunnel aus dem Bad.
- **Alle Terrarien stehen auf Tischen**, unten läuft man hindurch. Das Glashaus der Spledermaus steht links auf dem großen (`MOMOTISCH`, 2,4 m hoch), siehe „Aquarium und Spacarium“ und „Das Terrarium und die Kreatur“.
- **Drei kleine Welten** (`WELTBECKEN`: Dünen, Kristalle, Pilzwald, jede höher als die davor) stehen rechts auf ihrem Tisch (`BECKENTISCH`, 2,4 m). Was darin lebt, ist nur Bild.
- Die Ecke vorn rechts füllt das **Aquarium** vom Boden bis zur Decke; darin schwimmt man, siehe „Aquarium und Spacarium“. Links daneben steht der **Futtertisch** (`FUTTERTISCH`, 3 m) mit dem Spacarium darauf, unter dem man hindurchläuft und an dessen Beinen man hinaufklettert.
- **Zu holen** gibt es etwas auf vier Plätzen für Kästchen (drei im Aquarium, einer unter dem Futtertisch) und zwei Ablagen für Werkzeug (auf dem Futtertisch und in der Südwestecke). Dazu liegen acht Dinge herum. Bei der Panne `katze`
  füttert das Alien sie hier. Hinaus geht es durch den Filter im Aquarium.
- **Bereich:** `imTerrarienraum`, `bereichBei` meldet `terrarien`. Hineinsehen kann die Hand nur durch die offene Tür (`freieSicht`), nicht durch den Spinnentunnel.

**Der Heizraum** (`HEIZRAUM` in `jagd/badezimmer.ts`, x 28,3 bis 35,4, z 47,2 bis 51,95) nimmt dem Bad die Ecke vorn rechts. Darin steht der Kessel, der das ganze Haus heizt (`KESSEL` in `badmoebel.ts`).

- **Hinein** kommt das Alien vom Wohnzimmer durch seine große Kupfertür (`HEIZTUER`, x 28,9 bis 32,9), sie schwingt von selbst auf. Menschen nehmen das Loch unten darin (`BADLOECHER`) oder die Luke im Spinnentunnel.
- **Am Kessel** kann man die Heizung sabotieren, siehe „Sabotagen“. Repariert wird sie an derselben Stelle.
- **Bereich und Ton:** Heizraum und Tunnel sind zusammen ein eigener Bereich (`imHeizraum`, `bereichBei`). Schritte klingen dort nach Stein, oben auf dem Kessel nach Blech (`klang/untergrund.ts`).
- **Dahinter ist zu:** Südlich vom Tunnel liegt die Rohrgasse (`ROHRGASSE` in `formen.ts`) mit Rohren, Heizschlange und Speicher. Hinein kommt niemand; hineinschauen kann nur, wer von oben aufs Haus sieht, und nur für den wird sie gezeichnet.
  Nach Süden hat sie eine Hauswand, darüber ein Blechdach mit Kamin. Dass kein Spalt bleibt, prüft `heizraum.test.ts` mit Strahlen von oben und von draußen.
- **Auf der Karte** sind beide eingezeichnet, der Tunnel lila wie die Kreatur (`Heizplan` und `Spinnentunnel` in `Minikarte.tsx`).

**Das Dach** (`jagd/dach.ts`, `DACH`): zwei große Klappen über dem Raumschiff. Auf dem Pult an der Ostwand (`DACHPULT`, z 32,4) sitzt ein dicker Knopf. Ein Mensch drückt ihn mit dem einen Knopf („Dach“), das Alien tippt ihn an. In 5 s
gehen die Klappen auf oder zu, dazu blinken Warnlichter; bis 1 s danach rührt sich der Knopf nicht.

- **Es hat keine Folgen, und das soll so bleiben:** kein Ausgang (hinauf kommt niemand), keine Panne, kein Lärm. Drückt ein Mensch, bekommt das Alien das Ereignis nur, wenn es das Pult gerade im Licht hat, und zu hören ist es
  für es auch dann nicht. `lautBis` ändert sich nicht.
- **Der Stand** steht in `sicht.dach` (`auf`, `seit`), für alle gleich. Wie weit es offen ist, rechnet `dachweite()` daraus; wer später dazukommt, sieht es deshalb sofort richtig. Der Himmel fragt `haus.dachOffen()` (0 bis 1).
- **Offen schaut der Himmel herein**, so weit, wie es offen ist: dieselben Wolken und Berge wie draußen (`Umgebung.dach`). Geschlossen kostet die Umgebung in der Garage nichts.
- **Von oben** sieht das Alien vom Dach nur einen Hauch Glas (`dachglas` in `modelle/garagendach.ts`), sonst läge es über allem, was darunter läuft.

**Die Wände** sind gemauert, nicht gemalt (`modelle/steinwand.ts`): unregelmäßige Bruchsteine, verschieden tief und schief, dazwischen Fugen bis 30 cm, Nischen, wo einer fehlt, geflickte Stellen aus Ziegeln und Risse, die durch die Steine
gehen. In den Rissen wächst etwas (`steingruen.ts`); Farn, Efeu, Gras und Blüten wiegen sich im Luftzug, bei ruhigem Bild stehen sie still. Es ist reine Darstellung.

- **Vor der Wandfläche des Kerns steht kein Stein**, das Mauerwerk liegt ganz dahinter (`TIEFEN`). So stecken weder Figuren noch Kamera darin, und was an der Wand hängt, sitzt wie vorher. Hinter jedem Schild und jedem Brett liegen glatte
  Steine: Wer etwas Neues aufhängt, trägt es in `BEHANG` ein.
- **Eine Tür oder Klappe** ist ein Eintrag mehr in `OEFFNUNGEN` (`modelle/zimmer.ts`). Daraus wird ein Rechteck in der Liste der Aussparungen; darum herum schneidet sich das Mauerwerk selbst zu, alle anderen Steine bleiben liegen.
- **Die gesprühte Spinne** (`steinspinne.ts`) ist ein Zeichenbild, Zeile für Zeile nach der Vorlage, mit der Bildschirmschrift darin. Jeder Strich ist Geometrie und wird auf die Steine zugeschnitten: In Fugen und Rissen ist keine Farbe. Groß
  hängt sie an der Ostwand über dem Pult. Dem Alien sind die Wände abgeschnitten; damit es sie auch kennt, gibt es einen kleinen ersten Versuch unten an der Westwand neben der Tür.

**Der Farbeimer** (`jagd/eimer.ts`, Maße in `eimerplatz.ts`, Zahlen in `FARBEIMER`): Neben der Treppe hängt in 4,6 m Höhe ein Brett an der Wand zur Küche, und darauf steht ein Eimer, größer als ein Mensch. Wer ihn kippt, macht Chaos.

- **Hinauf durch das Rohr an der Treppe.** Gleich hinter der Öffnung in der Garage (Öffnung 8) zweigt in der Leitung ein Schacht mit Sprossen nach oben ab. Wer dort gegen das Blech an der Westseite läuft (`umkehrbar` in `arena.ts`,
  Durchgang `farbrohr`), steigt hinauf, kommt über der Öffnung durch die Wand und klettert in einem Glasrohr auf das Brett. Ein Druck kehrt um. Zurück läuft man wieder hinein oder springt hinunter, das tut nicht weh. Die Leitung
  selbst führt weiter wie bisher. Greifen kann einen das Alien oben auf dem Brett, im Glasrohr nicht.
- **„Kippen“** am großen Knopf: Er stemmt sich 0,9 s dagegen, dann fällt der Eimer 0,6 s und knallt in der Lücke zwischen Wäschekorb und Treppe auf. Bis er über die Kante geht, kann das Alien es verhindern, indem es ihn packt.
  Danach tritt er an die Kante und schaut ihm nach. Wer drückt, sieht dabei von der Seite zu (`FARBFILM` in `sabotagefilm.ts`), sonst verschwände der Eimer nur hinter dem Brett.
- **Der Knall ist Krach** wie von einem Krachmacher (`laermt`): Jedes Alien hört die Richtung. Kaputt geht nichts, eine Panne gibt es nicht.
- **Trifft er die Hand** (2,2 m um den Aufschlag), lässt sie los, was sie hält, und tut 1,5 s nichts. Ihrem Alien klebt 2,5 s lang Farbe am Rand des Bildes, die Mitte bleibt frei (`oberflaeche/Farbrand.tsx`; `alien.eigen.bekleckst`).
  **Trifft er einen Menschen** (1,5 m), haut es den um wie ein Schlag daneben, und er ist danach 12 s bunt (`bunt` in der Sicht).
- **Die Farbe bleibt 25 s liegen.** Wer hindurchläuft, rutscht (`glatt`, in der Vorhersage genauso) und hinterlässt danach 18 bunte Tritte. Vier Farben wechseln sich ab.
- **38 s nach dem Druck steht der nächste da:** Ein Haken senkt sich von der Seilwinde, richtet den leeren auf und zieht ihn voll wieder hinauf. Bis dahin zählt der Knopf herunter wie bei den Dominosteinen. Wo der Eimer gerade ist,
  rechnet `eimerlage()` allein aus dem Augenblick des Drucks (`sicht.eimer`), darum sehen ihn alle gleich.
- **Computergegner** steigen ab und zu hinauf, wenn die Hand in der Garage nah an der Stelle ist, und kippen, sobald sie darunter ist. Lohnt es sich nicht mehr, springen sie hinunter.

### Das Badezimmer

Südlich vom Wohnzimmer, x 4 bis 32 und z 47,2 bis 64 (`BAD` in `jagd/badezimmer.ts`), auf derselben Höhe wie das Haus. Das Alien kommt durch die Tür in der Südwand vom Wohnzimmer (`BADTUER`, x 17,4 bis 21,8), sie schwingt von
selbst auf. Menschen nehmen das Loch unten darin (`BADLOECHER`). Vorn rechts fehlt dem Bad eine Ecke, dort steht der Heizraum; hinter der Heizung fängt der Spinnentunnel in den Terrarienraum an, siehe oben. Beide Kästchen (auf dem Schiff in der Wanne und hinter dem Klo), zwei Ablagen, Dinge zum Verstecken.

- **Die Wanne** ist gekachelt eingemauert (`WANNE`, Rand 4,2 m). Unten in der Front fehlt eine Fliese (`KACHELLOCH`, x 10,5): Durch sie sieht man in die Tropfstadt, und man läuft einfach hinein.
- **Auf den Rand** führen vor allem zwei Pflanzen aus den Blumentöpfen (`RANKEN`). Vorn klettert man an einer Ranke hinauf wie an einer Hecke, mit demselben Taktring; das ist der einfache Weg. An der Seite wächst die Liane mit den
  großen Blättern (nächster Punkt). Beide hängen innen bis ins Wasser, also geht es dort auch wieder heraus. Außerdem gehen Duschvorhang, Badetuch und innen eine Leiter aus Wattestäbchen.
- **Von Blatt zu Blatt** (`jagd/blattsprung.ts`, Zahlen: `BLATT` in `werte.ts`): Sechs Blätter stehen wie eine Treppe abwechselnd links und rechts an der Liane, das oberste knapp unter dem Rand. Man springt ins unterste, es gibt tief nach,
  und wer drückt, wenn es unten umkehrt, den schleudert es ins nächste; das letzte wirft einen auf den Rand. Ein ganz genauer Druck überspringt ein Blatt, und mit jedem Treffer hintereinander geht es höher und schneller. Zu früh oder zu spät ist
  nur ein Hopser auf der Stelle, zweimal hintereinander daneben rutscht man ein Blatt hinunter. Wer nicht drückt, steht, sobald es ausgeschwungen ist, und holt mit dem nächsten Druck neu Schwung. Von der Liane weg heißt abspringen. Daneben klatscht
  das Blatt, und das Alien hört es wie ein lautes Platschen; greifen kann es einen dort auch.
  - Die Feder ist eine gedämpfte Schwingung, der Flug eine Wurfparabel mit der Schwerkraft jedes Sprungs. Der Kern rechnet beides, Server und Gerät dasselbe, und das Bild hängt daran: Das Blatt ist immer so tief wie die Füße
    (`modelle/lianenleben.ts`), und die Hocke folgt der Tiefe und nicht der Uhr (`modelle/mensch/blatthaltungen.ts`). Nur die Spitze, die nachkommt, das Auszittern und das Zittern der Nachbarn gibt es bloß im Bild.
  - Der Ring am Knopf läuft schon vor der Landung los (`blattzug` in `jagd/blattbild.ts`). Die Kamera steht neben der Liane und fährt mit den Blättern hinauf, nicht mit den Füßen; sonst wippte das ganze Bild.
- **Boote** (`BOOTE` in `jagd/wanne.ts`): Segelboot, Seifenschale, Floß, Schwamm und Ente treiben langsam umher, unter Last sinken sie ein wenig ein. Wo sie sind, folgt allein aus der Zeit; niemand schickt es. Das Schiff in der Mitte
  (`SCHIFF`) liegt fest, denn darauf steht ein Kästchen.
- **Schwimmen** (`jagd/schwimmen.ts`, `SCHWIMMEN`): Wer hineinfällt, paddelt von selbst, langsam. Mit dem großen Knopf zieht man durch, im selben Takt wie beim Klettern. Sitzt der Zug, gleitet man schnell und lautlos. Geht er daneben,
  platscht es, und das Alien hört es wie einen Krachmacher.
- **Schaum** (`SCHAUM`): Wer darin schwimmt, den sieht das Alien nicht. Wer herauskommt, trägt noch kurz eine Haube aus Schaum.
- **Der Wasserhahn** ist eine Sabotage, siehe „Pannen“. Wie weit die Wanne übergelaufen ist, steht als eine Zahl in `sicht.wanne.ueber`, 0 bis 1: Bis 0,2 steigt das Wasser an den Rand, danach wächst die Pfütze (`LACHE`, `inPfuetze`), nach
  22 s ist sie ganz da. Ist der Hahn zu, trocknet alles in 30 s (`UEBERLAUF`).
- **Nasse Füße** (`Mensch.nass`): Nach der Wanne oder der Pfütze bleiben fünf nasse Abdrücke zurück; sie trocknen in 14 s. Der Badeteppich (`TEPPICH`) macht die Füße sofort trocken, und unter seinen Rand kann man kriechen.
- **Verstecke** (`BADVERSTECKE`): zwischen den Rippen der Heizung, in den Falten vom Vorhang, unter dem Teppich und in der größten Topfpflanze.
- **Der Spiegel** über dem Waschbecken spiegelt wirklich (`modelle/spiegel.ts`): Man sieht das Alien hinter sich. Er rechnet nur für Menschen, nur in hoher Güte, nur aus der Nähe und wenn er im Bild ist, mit 256 Punkten und 24 Bildern
  je Sekunde. Sonst hängt dort ein ruhiges Glas.
- **Das Klo** ist ein Ausgang (`toilette`): Man klettert den Tritthocker hinauf, stemmt mit der Klobürste den Deckel auf und springt hinein. Der Strudel dreht einen dreimal, und im Garten links vom Haus kommt man aus einem Rohr
  (`AUSLASS`). Der Weg steht in `strudel()` in `arena.ts`, Deckel, Schilder und Rohr in `modelle/kloausgang.ts`.
- **Computergegner** kommen hinein und heraus und klettern über die Ranken zum Kästchen auf dem Schiff. Den Hahn drehen sie auf wie die anderen Stellen auch, wenn sie in der Nähe sind, und im Heizraum das Ventil.
  Im Wasser gilt ihr Wegenetz nicht: Wer hineinfällt, schwimmt zum nächsten Halt am Rand und klettert dort hoch (`bots/wasser.ts`).

### Der Wildgarten

Ein Zimmer unter freiem Himmel, x −15 bis 34 und z 47,4 bis 86, im Westen und Süden um das Bad herum. Alle Maße und Orte stehen in `jagd/wildgarten.ts`, wer dort etwas verschiebt, verschiebt es für Regeln und Bild.

- **Regeln** (`jagd/wildflaechen.ts` sagt, worauf man steht und woran man sich stößt)
  - Er zählt als drinnen: Wer hineinkommt, ist nicht entkommen, und das Alien sieht auch hier nur seinen Lichtkreis. Ringsum steht eine Hecke, über die niemand klettert. Das Alien geht vom Bad aus durch die Wand.
  - **Hinein und heraus** kommen Menschen nur durch das Kippfenster (Durchgang 48), das nie zugeht. Innen führen zwei Ablagen oder das Handtuch vom Wannenrand hinauf (`FENSTERWEG`), außen klettert man am Spalier. Hinunter springt man in zwei Sätzen über den
    Blumenkasten; in einem wäre es zu tief, und man läge benommen da.
  - **Der Fluss** bremst wie der Bach und trägt einen sacht mit (`STROEMUNG`). Sie ist immer gleich, auch wenn der Damm offen ist: Das Gerät rechnet seine Figur voraus und dürfte sonst nichts anderes annehmen als der Server. Trocken hinüber geht es auf Steinen und dem Stamm.
  - **Der Baum** ist innen hohl und ein Versteck (`baumloch`). Die Hand passt nicht durch das Loch; haut das Alien gegen den Stamm, fliegt heraus, wer darin sitzt, und liegt kurz davor. Außen führen Pilze bis auf den Ast mit dem Eichhörnchen.
  - **Grün** (`WILDGRUEN`) ist Gras, Busch, Farn, Laub und Schilf mit denselben Regeln wie im Garten. In `GRUEN` trägt es `wild`, damit der Garten es nicht mitzeichnet.
  - **Drei Ausgänge**, je Runde sind ein oder zwei davon dabei. Hinter jedem ist man sofort frei, ein Gartentor braucht man nicht mehr.

    | Ausgang | Nr. | Werkzeug | aufmachen | Waffe dagegen |
    | --- | --- | --- | --- | --- |
    | `eichhorn` oben auf dem Ast | 49 | Nuss | Schlösser knacken | `harz` |
    | `maeher` vor der Hecke | 50 | Laserzelle | Schlösser knacken | `dornen` |
    | `papierboot` am Damm | 51 | Kurbel | Schlösser knacken, zuletzt kurbeln (`knack/kurbeln.ts`) | `biber` |

  - **Der Damm** (`jagd/damm.ts`) steht für alle in `sicht.damm`: `zu`, `kurbelt` oder `offen`, seit wann und wie weit. Das Alien erfährt „kurbelt“ nur, wenn es hinsieht; offen hört und sieht es jeder.
  - **Aufkurbeln** (`knack/kurbeln.ts`, Zahlen in `KNACK.kurbeln`) heißt: so schnell wie möglich drehen. Zwölf Umdrehungen öffnen den Damm, zügig gedreht sind das sechs bis acht Sekunden; nichts rutscht zurück, und wer neu ansetzt, macht am selben Schieber weiter.
    Wird man nach gut einer Sekunde Anlauf zu langsam oder hört auf, **quietscht** es: Jedes Alien, das da ist und nicht gerade übertönt wird, hört die Richtung (`laermt`), höchstens alle 2,5 s. Gesperrt ist dabei nichts, und wer ganz stillsteht, macht keinen Lärm mehr.
    Ein Zug nennt den ganzen Stand, höchstens sechsmal je Sekunde (`KURBELTAKT` in `knackbuch.ts`): Jeder bewegt auch Riegel und Schieber, und die gehen an alle hinaus. Mehr als 2,6 Umdrehungen je Sekunde zählen nicht, gleich was ein Gerät schickt: Unter viereinhalb Sekunden geht es nie. Computergegner kurbeln je nach Stärke schneller oder langsamer und kommen manchmal ins Stocken.
  - **Computergegner** kennen den Weg durchs Fenster, die Pilze und alle drei Ausgänge. Das Alien sucht hier, wenn es im Wildgarten etwas rascheln hört.
  - Welcher Weg es war, sagt `ausbruch.durchgang`; das Tor ist bei diesen dreien −1.
- **Welt** (`jagd/modelle/wildgarten/`, zusammengesetzt in `index.ts`; die Gruppe heißt `wildwelt`)
  - **Boden und Wasser** rechnen mit demselben Feld (`feld.ts`): eine Textur mit den Abständen zu Ufer und Weg. So liegen Kies, Schaum und Wegrand genau dort, wo auch die Regeln den Fluss haben. Sein Bett ist nur im Bild vertieft (`fluss.ts`), in den Regeln bleibt der Boden eben.
  - **Grün** (`laubwerk.ts`) steckt in wenigen großen Netzen mit Wind im Shader und wird mit der Entfernung einfacher. Wer hindurchläuft, biegt es zur Seite (`fuesse`).
  - **Der Baum** wird als Ganzes durchsichtig, wenn er die Figur verdeckt. Der Gehweg auf dem Ast ist ein eigenes Stück und bleibt fest, sonst verschwände der Boden unter den Füßen.
  - **Das Kippfenster** (`modelle/kippfenster.ts`) schwingt nach, wenn jemand hindurchgeklettert ist. Ablagen und Handtuch folgen `FENSTERWEG`.
  - **Leben**: Entenfamilie, Fische, Vögel, Frosch und Schnecke (`leben.ts`), dazu Falter, Libellen, Leuchtkäfer und fallendes Laub (`luft.ts`). Die Enten schnattern, wenn ihnen ein Mensch nahe kommt; das Alien hört davon nichts, sonst verriete ihm der Klang, wo jemand ist.
  - **Kamera und Karte**: `wildkamera.ts` hält die Kamera in der Hecke und zeigt den hohlen Baum von innen, `oberflaeche/Wildplan.tsx` zeichnet den Garten auf der Karte.
  - **Griffe von außen** (`haus.wildwelt`): `damm(0..1)` senkt das Wasser und lässt es schießen (stellt allein `haus.ts`, nach dem Schieber, wie er zu sehen ist), `harzloch(true)` nimmt den Boden über der Harzhöhle weg. In der Hecke bleibt an `SCHNEISE` eine Lücke, und der Steg fehlt: Beides stellen die Fluchtwege hinein.

### Der Terrarienraum

Südlich der Küche, wo früher die Garage war. Maße und Orte stehen in `jagd/terrarienraum.ts`, das große Terrarium der Kreatur hat einen eigenen Abschnitt.

- **Bild** (`jagd/modelle/terrarien/`, zusammengesetzt in `raum.ts`): `baueTerrarienraum` baut alles Feste in das Netz des Zimmers, `Terrarienleben` bewegt Wurm, Kristall und Schnecken an Gelenken darin.
- **Glas, Nebel, Glitzern und Lampenschein** sind ein einziges Netz (`luft.ts`), also ein Zeichenaufruf. Lichtquellen gibt es keine eigenen: Dunkel wirkt der Raum nur durch seine Farben und die hellen Flecken vor den Becken.
- **Auf den Deckeln steht man.** Ihre Oberkante kommt aus dem Kern. `terrarien.test.ts` prüft das, dazu Kosten, Flackern und dass nichts aus seinem Hindernis ragt.
- **Auf „niedrig“** bekommt nur Großes einen Umriss aus Tusche (`spare` in `bauteile.ts`): Bei Rundem kostet er so viel wie das Ding selbst.
- **Nachsehen:** `proben/terrarien.html`, mit `sicht=alien` und `regeln=1`.

### Aquarium und Spacarium

**Der kleine Planet** (`PLANETARIUM` und `PLANETENSTUFE` in `jagd/terrarienraum.ts`, Bild in `jagd/modelle/planet/`). Mitten im Terrarienraum steht auf einer Konsole voller Technik ein Glaskasten von 2,7 m, in dem mehr Raum ist, als hineinpasst.

- **Hinauf** geht es für Menschen über den Bücherstapel auf der Seite zur Tür (0,9 m) und von dort auf die Platte (2,4 m). Um das Glas bleibt ein Rand von 55 cm. Das Glas ist `spitz`: kein Halt. Unter dem Tisch läuft man hindurch.
- **Die Scheiben** (`fenster.ts`, `shader.ts`) sind ein Netz aus zehn Dreiecken. Für jeden Bildpunkt läuft ein Strahl zum Planeten; es wird nichts zweimal gezeichnet, und es kostet nur, was von den Scheiben im Bild ist. Alle Scheiben teilen sich ein gedachtes Auge, das in derselben Richtung viel weiter weg steht als das wirkliche (`9 + 1,9 × Abstand`): Der Planet wirkt fern und riesig, und wer nah herangeht, sieht wie durch ein Bullauge hinein.
- **Zu sehen:** Kontinente, Meer mit Tiefe und Sonnenglanz, Gebirge, Wüsten, Wälder, Eiskappen, ziehende Wolken mit vier Wirbelstürmen samt Schatten, blauer und an der Dämmerung roter Saum, Städte bei Nacht, Gewitter, Polarlicht, Mond, Sterne und Nebel. Aus der Nähe: ein Satellit, alle 26 s ein Raketenstart und fünf Schiffe mit Kielwasser.
- **Texturen** rechnet `python3 scripts/fangjagd-planet-bauen.py` selbst (nichts aus dem Netz): `public/spiele/schuhkarton/planet/` mit `farbe.webp` 172 kB, `hoehe.webp` 57 kB, `wolken.webp` 33 kB, `lichter.webp` 14 kB, zusammen rund 280 kB (Grenze 600 kB, `planet.test.ts`). Geladen werden sie erst, wenn die Scheiben zum ersten Mal gezeichnet werden.
- **Für das Alien** sind Scheiben und Platte weg (wie bei jedem Tisch bleibt Glas), stehen bleiben die dünnen Pfosten, der Deckelrahmen und der Hebel. Während der Inkursion sieht es die Scheiben.
- **Inkursion** (Sabotage): Alles hängt an einer Zahl `u` von 0 bis 1, vorwärts beim Auslösen, rückwärts beim Reparieren. Der Zeitplan steht allein in `verlauf.ts` (Phasen, Portal, Orte, 192 Raketen, `TAKTE` für den Ton), den Platz im Kasten für echte Körper sagt `rahmen.ts`. In den Scheiben (`inkursion-shader.ts`): flache Portalscheibe mit anderem Raum dahinter, zweite Erde hindurch, Treffer aus einer einmal gebackenen Karte (`treffer.ts`, je u gleich teuer), Gezeiten, Stoßwelle, ein verschmolzener kochender Körper, Kern, Sog, Implosion, ein Ring und Glut. Raketen (`raketen.ts`) und Trümmer (`truemmer.ts`) sind echte Körper. Auf niedriger Güte in 0,55 der Kantenlänge gerechnet (`sparbild.ts`), mit weniger Schritten. „Weniger Bewegung“: kein Flackern, schwächere Blitze.
  - **Trümmer** (`truemmer.ts`, Programme in `truemmer-shader.ts`): zwei Aufrufe, Körper und Punkte, zusammen rund 46.000 Stücke (niedrig 8.900). Die Grafikkarte rechnet jeden Flug aus `u`: Auswurf aus der Naht in Strahlen und Stößen, Anziehung
    beider Erden in 20 Schritten (niedrig 12), Rückfall mit Aufblitzen, eine Walze dicht über dem Boden, eine Scheibe, die sich dreht, ab `PHASE.sog` der Sturz auf Spiralen in den Punkt und ab `PHASE.ring` ein Kranz Funken (`ringweite`).
    Die größten Brocken bestehen aus Schollen, gebrochen wie eine Scheibe (`gebrochen`): oben Reste der Erdoberfläche, am Rand glühend, nach unten schief wie Fels. Sie zerfallen kurz nach dem Auswurf. Die Farbe folgt der Hitze, Kleines kühlt schneller. `proben/truemmer.html?u=0.7` zeigt sie allein, `?laeuft=1` als Schleife.
- **Kosten:** Die Scheiben und was während der Inkursion dahinter fliegt (`teile` in `fenster.ts`) fragen vor jedem Bild, ob man sie sehen kann, Rahmen, Konsole und Hebel stehen immer da; sonst rechnete die Grafikkarte Raketen und Trümmer auch für den mit, der im Wohnzimmer sitzt. Auf niedriger Güte zeigt der Kasten immer
  ein kleineres Bild (`sparbild.ts`), und je mehr vom Bildschirm er füllt, desto gröber. Nachmessen: `scripts/fangjagd-kosten-messen.mjs` zählt Aufrufe, Dreiecke und wie oft jeder Bildpunkt gerechnet wird, an sechs Stellen im Haus.
- **Lufthülle** (`shader.ts`, auch im heilen Zustand): eine dünne Schicht mit Streuung, blau auf der Tagseite, warm an der Grenze zur Nacht.
- **Rahmen und Konsole** (`technik.ts`): Um die Scheiben steht ein gefaster Rahmen aus Silber, unter der Platte ein Block von 2,6 × 2,6 m (`KONSOLE` in `jagd/technik.ts`) voller Knöpfe, Schalter, Lichter, Bildschirme, Zeigerinstrumente, Gitter und Buchsen. Rahmen, Zierkante und Blenden sind ein Netz mit eigenem Programm: Das Silber spiegelt ein gerechnetes Zimmer und das Licht vom Planeten, die Lichter rechnet der Schatter aus Farbe, Zahl je Ecke und Zeit. Heil hängt alles an `uZeit`; in der Inkursion an `u` (hektisch und rot, bei der Implosion kurz dunkel, rückwärts genau zurück). Fürs Alien verschwindet oben Fassung, Kante und Schild. Der Körper der Konsole und die Platte sind Pappe (`tisch.ts`). Der Hebel hat denselben Werkstoff.
- **Kabel** (`kabel.ts`): folgen `KABEL` und `KLETTERKABEL` aus `jagd/technik.ts`; nur die Ecken sind rund gezogen. Dazu dünne Beikabel, Binder, Stecker und Schlaufen, ein zweites Netz mit demselben Werkstoff. Ab und zu läuft ein Lichtpuls von der Konsole weg (in der Inkursion öfter und rot). Am Kletterkabel leuchten alle halbe Meter Griffringe. Was höher als 2,9 m hängt, sieht das Alien nicht, dort sind seine Wände abgeschnitten.
- **Anschluss:** `Hausmodell.inkursion(u, hebel, zeit)` je Bild. Der silberne Hebel steht bei `PLANETARIUM.hebel` auf dem Rand neben den Büchern (`hebel.ts`, Stellung 0–1); er ist kein Hindernis. Bots finden den Weg auf den Tisch.
- **Ansehen:** `npx vite` in `packages/client`, dann `/src/schuhkarton/jagd/proben/planet.html`, mit `?u=0.5` an einer Stelle, mit `?film=1` als Schleife (19,5 s: vier Einstellungen und zurück).

**Das Wurmloch** (`WURMLOCH` in `arena.ts`, Maße in `WURMLOCHRING`, Regeln in `jagd/wurmloch.ts`). Ein Ausgang an der Scheibe des kleinen Planeten, auf der Seite zur Büchertreppe. Wer hindurch ist, ist frei, ohne Gartentor.

- **Gelost wird er nicht:** Er geht jede Runde und hat eine eigene Farbe (Türkis, `Ausgangfarbe` 5). Dafür liegt sein Werkzeug, der **Sternring**, immer mindestens 42 m weit weg (`ERKUNDEN.ringWeit`).
- **Öffnen:** Ring ansetzen und Schlösser knacken wie überall; das letzte Schloss ist der Ring selbst (`knack/marken.ts`, `knackspiel/Marken.tsx`). Drei Sterne kreisen um ihn, man dreht ihn mit dem Finger mit und lässt los,
  wenn jede Marke auf ihrem Stern steht, dreimal, jedes Mal schneller und andersherum. Daneben summt er, und das Alien hört es; verloren geht nichts. Die Kamera tritt dafür heran (`planet/ringblick.ts`).
- **Hinein** läuft man einfach. Das Alien näht ihn mit der **Nähkanone** wieder zu (`faden`): fünf kreisende Ösen, immer in die übernächste, am Ende steht ein Stern.
- **Computergegner** rechnen den Weg zum Sternring zehn Sekunden kürzer, als er ist (`VORHABEN.ring`). Sonst holte ihn kaum einer, denn mit irgendeinem fertigen Ausgang suchen sie nicht weiter: In 240 Runden flohen sie ohne das in 6 von hundert hindurch,
  damit in 10; durch Eichhörnchen, Mäher und Papierboot sind es zusammen rund 13 von hundert, in denen sie gehen.
- **Der Weg hinein endet dicht vor der Scheibe**, nicht dahinter: Wer auch nur mit einer Schulter im Glas ist, für den macht `freiblick.ts` den ganzen Kasten durchsichtig, und mit ihm das Wurmloch. Danach übernimmt der Film (`flucht/wurm.ts`); sein
  Strudel sitzt genau im Ring. Weil der Weg an keiner Hauswand endet, meldet `runde.ts` den `ausbruch` hier eigens, sonst wüsste das Gerät nicht, welcher Film läuft.
- **Auf der Kreatur** geht es nicht hinein, sie passt nicht in die Kapsel. Der Hinweis sagt es (`wurmloch.ritt`), der Knopf heißt dort „Absitzen“.
- **Wegweiser:** Der Ring liegt über Büchertreppe und Tischfuß. Die Treppe zählt deshalb nur als Hindernis, solange man nicht hinaufwill (`BUECHERTREPPE` in `wegweiser.ts`).
- **Während der Inkursion** ist er gesperrt, offen wie zu: kein Ansetzen, kein Knacken, kein Hindurch. Gefragt wird danach nur in `sperre` (`wurmloch.ts`), alle anderen lesen `gesperrt` am Durchgang, auch das Gerät für seinen Hinweis. Was geschafft war, bleibt. Im Bild weicht es ganz, solange sie läuft oder zurückläuft (`weiche` in `modelle/planet/wurmloch.ts`): Die Scheibe stand sonst im Film groß vor beiden Erden. Nach der Implosion hängt es rot gesperrt wieder da.
- **Bild** (`planet/wurmloch.ts`, Programm in `wurmloch-shader.ts`): Ring, Strudel, Wiese dahinter, Sterne, Staub und Faden sind ein einziger Aufruf. Zu sehen ist davon nichts, bis er freigeschaltet ist. Klänge: `klang/wurmlochklaenge.ts`, alle gerechnet.
- **Ansehen:** `runde.html?rolle=mensch&lage=ausgang&art=wurmloch&stand=bereit|offen&oben=1`, der Ring mit `lage=marken`, die Waffe mit `rolle=alien&lage=waffe&art=wurmloch&stand=spielt`.

**Das Spacarium** (`SPACARIUM` in `jagd/terrarienraum.ts`, `modelle/spacarium/`) steht auf dem Futtertisch: ein Becken, in dem ein Stück Weltall ist, größer als das Becken selbst.

- **Das Dunkel** (`weltall.ts`) zeichnet nur die Rückseiten des Kastens, und jeder Bildpunkt rechnet aus, wohin der Blick dort hinausginge. Die Sterne liegen auf drei gedachten Kugeln, 5, 10 und 26 m weit,
  und verschieben sich beim Vorbeigehen gegeneinander. So gibt es von keiner Seite und auch nicht von oben eine Rückwand. Der Nebel ist einmal beim Bauen gemalt (`nebelbild`, sechs Bilder zu 96 × 96).
  Der Planet mit dem Ring hängt wirklich im Becken, aber auch ihn rechnet der Bildpunkt: Das Ganze sind 12 Dreiecke.
- **Die Wanne ist innen hohl und ohne Strich.** Striche rücken ein Stück zur Kamera, damit sie nicht in ihrer Fläche verschwinden; hinten schienen sie durch das Weltall, und man sah wieder eine Wand.
- **Die Wesen** (`nervennetz.ts`, nur Rechnen) treiben, suchen den Nächsten und strecken ihm einen Faden entgegen, der sich auf halbem Weg gabelt. Trifft er, hält er 8 bis 16 s. Feuert eines, läuft ein Impuls
  durch Arme und Faden, teilt sich an der Gabel und lässt die anderen feuern; danach ist jedes eine halbe Sekunde erschöpft, deshalb läuft die Welle nicht zurück. Steht jemand am Glas (bis 3,4 m), wenden
  sie sich hin, kommen näher, feuern rund doppelt so oft, und der Impuls läuft weiter.
- **Gezeichnet** werden sie in einem Aufruf (`nervenbild.ts`), zusammen mit Glanz und Schein auf dem Tisch. Addiert wird ohne Umrechnung in den Farbraum: Mit ihr summierten sich die Höfe zu Weiß.
- Solange niemand hinsieht, steht alles still. Ansehen: `proben/terrarien.html`. Gemessen: rund 2.000 Dreiecke, bei Güte niedrig 830.

**Aquarium in der Anzeige** (`jagd/oberflaeche/`):

- **Der Weg** (`beckenweg.ts`): Der Wegweiser rechnet sonst nur am Boden; im Aquarium zählt auch die Höhe. Hinein geht es durch die Wasserhaut, die schneller erreicht ist, vom Boden also fast immer die
  untere, von Momos Tisch aus die obere. Drinnen führt er um das Riff herum, in die Höhle durch ihren Mund. Liegt das Ziel höher, sagt die Anzeige „hinaufschwimmen“ (`Ziel.schwimmt`) statt „hinaufklettern“.
- **Die Sätze** (`beckenhinweis.ts`) kommen nur die ersten ein, zwei Male: Man ertrinkt nicht, Knopf halten heißt hinauf, am Fisch lässt kurzes Tippen los. Qualle und die Lücke vor dem offenen Filter stehen jedes Mal da.
- **Auf der Karte** rückt das Kästchen auf dem Riff zur Seite (`kastenplatz`), es läge sonst genau auf dem in der Höhle. Aquarium, Spacarium und der kleine Planet sind Zeichen zum Antippen, in der Legende unter „Orte“.

Das **Aquarium** (Maße in `jagd/aquarium.ts`, x 47 bis 64, z 57,6 bis 64) steht in der Ecke des Terrarienraums und reicht bis dicht unter die Decke: Sein Deckel liegt auf 10,8 m (`DECKEL`), das Wasser steht bis 10,2. Man geht hinein, schwimmt in alle Richtungen und kommt durch den Filter nach draußen.

- **Hinein und hinaus** läuft man ohne Knopf durch zwei Wasserhäute in der Nordscheibe: unten auf dem Boden (x 57 bis 58,6) und oben auf Höhe der Tische (x 50,2 bis 51,8), wohin ein Brett führt (`STEG`). Drinnen bildet sich in 0,35 s eine Luftblase um den Kopf, ertrinken kann
  niemand. Draußen hinterlässt man nasse Spuren. Will jemand hinaus, zieht ihn die Haut auf die richtige Höhe: Sonst stieße er sich an einem Rand, den er von innen kaum sieht.
- **Obenauf** kommt man am dicken Kabel (`KLETTERKABEL` in `jagd/technik.ts`), das an der Nordscheibe zwischen den Wasserhäuten hinaufläuft. Es ist griffig wie das Spalier: gut acht Sekunden hinauf, mit Zügen im Takt deutlich weniger. Oben geht man auf einem Gitter (`DECKELWEG` in
  `beckenkoerper.ts`) und springt durch die Luke hinter den Quallen ins Wasser, gleich vor den Filter oder auf ihn: Sein Kasten ist fest (`FILTERKASTEN`), man steht kurz darauf und schwimmt von dort weiter. Das ist der Lohn fürs Klettern; zurück hinauf geht es dort nicht. Das Alien packt einen am Kabel wie auf dem Deckel (`amDeckelweg`), seine Hand muss aber erst hinauf.
  Computergegner klettern dort nicht; springt einer für jemanden ein, der oben steht, geht er durch die Luke.
- **Schwimmen** (`jagd/tauchen.ts`, Zahlen in `TAUCHEN`): Der Stick lenkt waagerecht, der große Knopf gehalten heißt hinauf, losgelassen sinkt man langsam, und auf dem Boden geht man zu Fuß. Es ist Teil von `menschSchritt`, also rechnet das Gerät damit voraus. In der Figur heißt es
  `taucht` (Blase, Fisch, wie lange der Knopf schon unten ist, Rest vom Stromschlag).
- **Vier Fische zum Reiten** und **sieben Quallen** sind reine Rechnung aus der Rundenzeit (`fischlage`, `quallenlage` in `beckenleben.ts`) und gehen deshalb nie über die Leitung. In der Welt steht nur, wer auf welchem Fisch sitzt und welcher gerade zu seiner Runde zurückschwimmt
  (`Welt.fische`, `fischort`). Festhalten ist die Aktion `tun`, loslassen ein Druck unter 0,22 s. Die Quallen hängen vor dem Filter: Wer eine berührt, zuckt eine Sekunde, verliert Fisch und Schloss, und das Alien hört es.
- **Die Hand** ist darin halb so schnell, packt aber in jeder Höhe; nur durch die Scheibe greift sie nicht. In der Höhle im Riff sieht sie jemanden erst dicht davor. Haut die Faust ins Wasser oder dicht vor die Scheibe, treibt eine **Druckwelle** alle darin davon (`druckwelle` in `becken.ts`).
  Geworfen wird wie sonst: Das Wasser fängt jeden auf, und er schwimmt weiter.
- **Drei Kisten** stehen in der Höhle, am Wrack und auf dem Sims. Wer darin knackt, hält sich dort fest, auch schwebend vor dem Filter. Hinter der Höhlenkiste ist der Fels so hoch wie sie (`HOEHLENECKE`), sonst klemmt man dort beim Absinken. Jede Kiste im Haus zeigt ihre Schlösser dorthin, wo Platz ist: `kastenschau` in `moebelbau.ts` dreht sie um, wenn sie vorn dicht vor einer Wand steht.
- **Der Filter** (`filter`, Werkzeug `kiesel`, Waffe `algen`; gearbeitet wird vor dem Kasten, auf `FILTERPLATZ`, und so weit reicht keine Qualle) gehört zu den Wegen, die gleich ganz frei machen (`WILDWEGE`), und wird mit ihnen ausgelost: ein bis zwei von vieren je Runde.
  Im Bild (`modelle/aquarium/filter.ts`) steht das Rad, sobald der Kiesel zwischen seinen Zähnen steckt, und die Klappe schwingt auf. Macht das Alien zu, wachsen Algen darüber (`filteralgen.ts`, 1,5 s), und geht er
  wieder auf, reißen sie ab und treiben davon. Farbe und Schlösser erscheinen erst, wenn der Ausgang freigeschaltet ist. Gezeichnet wird davon nur, was gerade da ist. Was man am Filter hört, liefert `hole()` mit den Lauten aus dem Wildgarten (`klang/filterklaenge.ts`).
- **Der Algenwerfer** (`spiele/waffen/algen.ts`, `werkfeld/waffen/algen.ts`): Wohin es gerade strömt, sieht man an den Wasserpflanzen und an dem, was im Wasser treibt. `sporenziel` sagt, wohin man jetzt schießen muss;
  das nehmen Bot, Fingerzeig und Prüfung. Der Bot vergisst beim Patzen die Strömung, so wie ein Mensch.
- **Der Fluchtfilm** (`modelle/flucht/beutel.ts`, gebaut in `beutelbau.ts`, 8,9 s): durch den Schlauch in einen prallen Wasserbeutel, in dem schon ein kleiner Kugelfisch wohnt, die Wiese hinunter, zwischen Nachbar und
  Eiswagen über die Straße und in den Bach. Dort holt der Fisch tief Luft, der Beutel platzt, und der Rest davon sitzt als Haube auf dem Kopf. Mit der Spledermaus hat er eine eigene Nummer (`FILTER_MIT_MOMO`): Sie reitet obenauf.
  Der Film beginnt am Haus und nicht an einem Gartentor. Der Bach quert dafür nur im Film die Wiese hinter der Straße (`QUERBACH`), der echte liegt an dieser Stelle tief im Hang.
- **Die Klänge** dazu (`klang/filterklaenge.ts`: Kiesel klemmt, Algen wachsen, Algen reißen, Beutel hüpft, Beutel platzt) sind gerechnet wie die übrigen Rezepte, es steckt keine fremde Aufnahme darin.
- **Computergegner** (`bots/schwimmer.ts`) kennen im Wegenetz nur die Stelle hinter der unteren Wasserhaut und vier Plätze: die drei Kisten und den Filter. Dazwischen schwimmen sie nach Gefühl, um Wrack und Quallen herum, und nehmen auch einmal einen Fisch.
- **Für die Kamera** sagt `freierWeg(a, b, rand)` in `beckenkoerper.ts`, wie weit es von a nach b frei ist. Woran man sich stößt, steht dort in einer Liste (`BECKENKOERPER`); ein neuer Fels gehört da hinein, dann kennen ihn Figur, Bots und Kamera.

**Die Figur unter Wasser** (`modelle/mensch/wasserhaltungen.ts`). Geschwommen wird im Kern (`jagd/tauchen.ts`), hier steht, wie es aussieht.

- **Eine Haltung für alles:** `taucht` schaut nicht nach einem Zustand, sondern nach der gemessenen Bewegung (`steigt`, `dreht` in `Lauf`). Der Leib zeigt dorthin, wohin es geht: waagerecht gestreckt, hinauf aufrecht, beim Sinken mit den Füßen
  voran. Deshalb gibt es dazwischen keinen Wechsel, an dem etwas rucken könnte. Pinguine schlagen mit den Flossen, der Churro schlängelt sich. Haare, Zipfel und Schwänze treiben (`treibt` in `pose.ts`, `Nachschwung`).
- **Dazu** `laeuft_am_grund`, `haengt_am_fisch`, `elektrisiert` (Qualle), `wirbelt` (Druckwelle), `zappelt_nass` (in der Hand), `knackt_nass` (an einer Kiste) und `schuettelt`, sobald man wieder draußen steht. Welche gilt, sagt `haltungAus`.
- **Die Hand an der Flosse:** Die Figur greift immer nach `FLOSSENGRIFF`; `haenge()` in `figuren.ts` rückt sie so, dass dort der Griff dieses Fischs ist (`FISCHGRIFF`). Der Fisch, auf dem man selbst reitet, löst sich vor der Kamera nicht auf
  (`amReitfisch` in `modelle/aquarium/stoff.ts`).
- **Die Luftblase** (`modelle/luftblase.ts`) ploppt beim Hineingehen auf, wackelt und lässt Bläschen steigen; draußen platzt sie, und man tropft noch knapp drei Sekunden. Wie groß sie sein muss, steht je Figur in `BLASENMASS`: Eine neue Figur
  braucht dort eine Zeile. Alle zusammen kosten zwei Zeichenaufrufe.
- **Der Knopf:** gehalten geht es hinauf („Hinauf“), neben einem Fisch greift er zu („Greif zu“), auf ihm lässt ein kurzer Tipp los („Lass los“), und gehalten trägt der Fisch einen hinauf. `wirktGehalten` in `oberflaeche/tun.ts` sagt, wo der Druck wie
  ein Sprung mit der Eingabe hinausgeht. Finger, Leertaste, Maus und Controller laufen alle durch denselben Griff.
- **Vorhersage:** Schwimmen und Loslassen rechnet das Gerät mit `menschSchritt` voraus, also sofort; nur das Zugreifen wartet auf den Server. `becken.test.ts` misst beides mit 150 ms je Richtung: unter 2 cm daneben.
- **Ansehen:** `proben/wasser.html` zeigt jede Haltung mit Blase (`?bild=fisch&skins=1` für alle Figuren).

**Das große Aquarium im Bild:**

- **Bild** (`jagd/modelle/aquarium/`, zusammengesetzt in `index.ts`): ein eigenes Modell neben dem Haus wie der Wildgarten, höchstens acht Aufrufe. Gezeichnet und gerechnet wird es nur, wenn man in den Terrarienraum hineinsieht und das Becken im Bild ist. Es kostet bei voller Güte höchstens 60.000 Dreiecke, bei wenig 24.000, auch mit Algen und Kiesel am Filter (`aquarium.test.ts`).
- **Deckel** (`deckel.ts`): ein silberner Rahmen mit Gitter in Höhe von `DECKEL.hoehe`, die offene Luke mit leuchtendem Rand, darüber Pfosten und Lampen bis zur Zimmerdecke. Was hier liegt, ist flach oder steht am Rand, denn bis zur Decke passt gerade eine Figur. Das Silber (`silber.ts`) ist für alles Silberne im Terrarienraum gedacht. Für das Alien ist der Deckel weg, `luft.ts` zeichnet ihm nur seinen Umriss. Nass ist er nur, wo Blech ist, auf dem offenen Gitter sähe eine Pfütze aus wie eine Scherbe. Es spritzt (`platsch`), sobald die Füße den Spiegel treffen: Das Ereignis `wasserhaut` kommt erst, wenn einer ganz unter Wasser ist, dann wäre die Kamera schon unten. Die Blase um den Kopf bildet sich, sobald das Gesicht eintaucht (`GESICHT` in `figuren.ts`).
- **Kamera am Kabel und auf dem Deckel** (`jagd/deckelkamera.ts`): Die gewohnte stünde hier höher als die Wände und sähe in den Wald. Ab 6 m am Kabel rückt eine eigene heran und bleibt im Zimmer und unter der Decke. Springt jemand durch die Luke, bleibt sie oben, bis die Kamera im Wasser (`wasserkamera.ts`) ganz übernommen hat.
- **Licht nach draußen** (`aussen.ts`): Vor den Scheiben liegt ein Netz aus Kringeln auf Boden, Ostwand und Decke, durch das die Schatten der großen Fische ziehen.
- **Wasser** (`stoff.ts`): Jeder Bildpunkt rechnet, wie viele Meter Wasser zwischen ihm und dem Auge liegen, und geht danach in die Farbe des Wassers über. So stimmt dieselbe Rechnung für den, der darin schwimmt, für den vor der Scheibe und für das Alien über dem Haus. Auf allem, was nach oben schaut, tanzt ein Lichtnetz. Figuren haben ihren eigenen Stoff und werden nicht trüb.
- **Durchsichtiges** (`luft.ts`) ist ein einziges Netz: Scheiben, Wasserhäute, Spiegel, Strahlen, Blasen. Die Haut wölbt sich, wenn jemand davorsteht (`beule`), und schlägt Ringe, wenn jemand hindurchgeht (`hindurch`).
- **Pflanzen, Anemonen und Röhrenaale** (`wald.ts`) sind ein Streifen Papier, viele Male gesetzt; gebogen werden sie auf der Grafikkarte. Sie weichen Schwimmenden und großen Fischen aus, die Aale verschwinden im Kies.
- **Reitfische** (`fische.ts`): Koffer, Segler, Wels und Tangdrache, in der Reihenfolge ihrer Nummern. Wo sie sind, sagt `fischort` im Kern; wie schnell sie schlagen und sich in die Kurve legen, lesen sie am eigenen Weg ab. `FISCHGRIFF` nennt die Stelle zum Festhalten.
- **Schwarm** (`schwarm.ts`) und **Kleintiere** rechnet jedes Gerät für sich, sie sind Zierde. Der Schwarm stiebt vor Menschen, großen Fischen und der Hand davon.
- **Ansehen:** `proben/aquarium.html`, mit `sicht=alien`, `leute=x,y,z,gier` und `fisch=0…3`.

**Die Technik unter dem Planeten** (`jagd/technik.ts`): Statt auf einem Fuß steht der Tisch des Planeten auf einem silbernen Block (`KONSOLE`). Von ihm laufen Kabel (`KABEL`) über den Boden zu den Terrarien, zum Aquarium, an die Decke und zur Tür. Sie sind nur Bild, man läuft darüber.
Ein Hindernis ist allein das dicke Kabel am Aquarium. Wer ein Möbel umstellt, lässt `jagd-technik.test.ts` laufen: Es meldet jedes Kabel, das danach in etwas steckt.

### Die Rohre

In den Mauern und hinter den Schränken liegt **ein** Netz aus Lüftungsrohren für alle vier Zimmer und die Garage (`ROHRE` und `ROHRLOECHER` in `jagd/rohre.ts`): durch die Außenwände um das Haus herum und quer durch die lange Mauer in der Mitte.
Die Tunnel führen von der Mitte ins nächste Zimmer, die Rohre außen herum und weiter.

```
 +------Schrank------------Schuhregal-+     Öffnungen: hinten im Labyrinth im Kleiderschrank (23,6 | 1,5), Wand beim Nachttisch (8,4 | 22,4),
 |                                    |     Außenwand vor dem Fernseher (0 | 40,5), Wand neben der Tür zur Küche (33,4 | 28,2),
 +-----Wand--------+----Wand----------+     unterstes Fach vom Schuhregal (58 | 3,4), Wand neben der Tür zur Küche (43,4 | 22,4),
 |                 |             Spüle|     Schrank unter der Spüle (63,6 | 37,6), Südwand der Küche (46 | 46), Garage (69,2 | 32,7)
Wand             Wand     Wand--------+
```

- **An zwei Stellen ist es verstopft** (`STOPFEN`, seit 31.12.2026): in der Nordwand vom Flur mit einem Knäuel aus Kabeln, Lüfter und Platinen, in der Mittelwand zwischen Schlafzimmer und Wohnzimmer mit Socken, Löffel, Garnrolle und
  Schwamm. Das Netz hat dadurch zwei Hälften, West mit den Öffnungen 0 bis 2 und Ost mit allen anderen; `rohrweg` meldet für die andere Hälfte unendlich weit. Auf der Karte steht dort ein Kreuz. Bild: `modelle/rohrstopfen.ts`.
- **Hinein und heraus läuft man**, ohne Knopf (`rohrVoraus`): Es zählt, dass man auf die Öffnung zuläuft. Wer an der Wand entlangläuft, kommt an ihr vorbei, und wer herauskommt und weiterläuft, steckt nicht gleich wieder darin.
- **Drinnen läuft man frei**, 1,4-mal so schnell wie im Zimmer (im Tunnel doppelt), und sucht sich an jeder Abzweigung aus, wohin.
- **Das Alien** sieht darin niemanden und kommt mit der Hand nicht hinein. **Aber Blech dröhnt:** Horcht es, findet die Welle jeden, der sich darin bewegt, auch den leisesten Schritt; wer stillsteht, ist sicher. Im Tunnel findet sie jeden.
  Vor der Öffnung ist man wieder dran wie überall. Lauert die Hand davor, leuchtet die Öffnung von innen rot.
- **Man ahnt den Verlauf:** Über jeder Öffnung in einer Wand geht ein Stück Leitung in die Mauer, über den beiden Türen zwischen Nord und Süd hängt sie frei, und außen läuft sie unter dem Dach ums Haus.
- **Computergegner** nehmen Rohre als Weg, wenn es der kürzeste ist, und bleiben darin stehen, solange die Welle unterwegs ist. Seit das Netz zwei Hälften hat, ist das selten; meist ist es für sie ein Umweg.

### Tropfstadt

Unter der Badewanne haben Käfer einen Markt gebaut, in den Hohlraum, den es dort wirklich gibt: 13,8 m lang, 6,2 m breit, und darüber hängt das Becken (`STADTRAND`, `BAUCH` in `jagd/stadt.ts`). Unter seinem Bauch bleiben 2,5 m, ringsum bis unter den Wannenrand 4,6 m. Damit das reicht, liegt das Pflaster 60 cm tiefer als die Fliesen im Bad. Von überall sieht man, dass man unter einer Wanne steht: Email mit Kalk und Rost, der Abfluss, die Füße, an den Wänden die Rückseiten der Fliesen.

**Hinein** geht es ohne Knopf und ohne Schnitt, wie durch eine offene Tür: Unten in der gefliesten Wannenfront fehlt eine Fliese (`STADTEINGANG`; wer sie versetzt, versetzt die ganze Stadt). Für die Regeln liegt die Stadt auf einer eigenen Ebene, `STADTEBENE`, tiefer als Tunnel und Rohre: So steht nie jemand zugleich in der Wanne und darunter. Wer über die Schwelle läuft, wechselt sie mitten im Schritt (`stadtwechsel`), mit derselben Stelle, demselben Tempo und demselben Schwung; geführt wird niemand, und einen Durchgang mit Nummer gibt es dafür nicht. Im Bild liegt die Stadt, wo sie hingehört (`jagd/ebene.ts`). Drinnen läuft, klettert und springt man wie oben im Haus, nur gegen die Körper der Stadt (`STADTFEST`).

**Zwei Viertel** (`Viertel`, `ARMENVIERTEL`, `enge()`): Am Rand, neben dem Becken und am Steigrohr, wohnen die Reichen in hohen, schmalen Häusern aus Seife, Flakons, Fliesen und Messing, mit Balkonen, großen Laternen und Platz vor der Tür. Am begehrtesten sind die Türmchen auf dem Hof am Steigrohr und die Wohnungen, die daran hängen, alle zum Becken hin, damit man das Rohr selbst bis oben sieht (`ROHRHOF`, `ROHRWOHNUNGEN`). Die Armen sind unter den Bauch gequetscht, in niedrige, schiefe Hütten aus Schachteln, Watte, Batterien und Folie, eine auf der anderen, wo es dunkel ist und auf Planen und in Becher tropft. Die drei Völker leben in beiden.

**Das Rohr** (`LEITUNG`) ist die Wasserleitung der Wanne: Es kommt vor dem Pumpwerk aus dem Boden, führt durch das Wasserwerk, läuft unter dem Bauch zum Rand neben dem Eingang und steigt dort senkrecht hinauf, durch den Wannenrand genau in den Fuß des Wasserhahns. Das **Wasserwerk** ist ein Stück aus Glas zwischen Flanschen aus Messing (`WASSERWERK`); darin dreht der Strom das Rad (`WASSERRAD`), dessen Welle draußen über Zahnräder den Stein und das Pumpwerk treibt. `wasserdruck(welt)` folgt dem Hahn: Läuft er (`welt.wanne`), ist er 1, das Rad dreht schnell und alle Laternen werden heller; ist er zu, fließt ein Rest, 0,4. Das Bild blendet dazwischen weich über. Der **Abfluss** ist ein zweites Rohr und geht mitten im armen Viertel in den Boden. Er ist undicht.

Der **leuchtende Stein** ist beim Absturz aus dem Raumschiff gefallen, dort ist seine Fassung leer. Die Käfer haben eine Maschine darum gebaut, an ihr hängt jede Laterne.

Drei Völker leben dort, jedes in fünf Farben: **Glimmer** hüten den Stein, **Rüssler** und **Falter** schrauben, schleppen und verkaufen. Bleibt ein Mensch stehen, schauen sie ihn an und winken. Woraus ein Haus ist, welche Farbe und welchen Laden es hat, sagt `stadtplan(wurf)` aus einer Zahl, die jede Runde neu gewürfelt und allen geschickt wird, für jedes Viertel aus seinem eigenen Vorrat (`BAUSTOFFE`); die Körper bleiben dabei gleich. Auf die niedrigen Dächer kommt man über die Filmdosen am Abfluss, von Dach zu Dach führen Bretter und eine Nagelfeile.

- **Kein Versteck für die ganze Runde.** Das Alien sieht dort niemanden und kann nicht hineingreifen; horcht es, hört es jeden, der sich bewegt, und wer stillsteht, ist wie im Rohr sicher. Nach 28 Sekunden tuscheln die Käfer, nach 40 schlagen sie Lärm und dann alle 7 Sekunden wieder. Das hört das Alien als Krach am Loch. Draußen vergessen sie einen nur anderthalbmal so schnell (`STADTWERTE` in `jagd/stadtleben.ts`).
- **Ein Handel je Runde.** Irgendwo liegt etwas Glänzendes: Knopf, Murmel oder Münze. Wer darüberläuft, hat es; wer damit vor den richtigen Laden tritt (eine Blase mit Stern steht über der Theke), erfährt, wo ein Werkzeug liegt, das noch niemand gesehen hat, oder, wenn alle bekannt sind, einen Ausgang.
- **Bots** gehen nicht hinein. Geraten sie doch dorthin, kennt `jagd/stadtnetz.ts` von jeder Stelle den Weg hinaus.
- **Die Karte** zeigt klein die Stadt, solange man darin ist, und groß weiter das Haus.
- **Zu hören** sind leise und jedes an seinem Ort die Schaufeln des Rads im Glas, das Leck am Abfluss, Zahnräder und Türglöckchen (`jagd/klang/stadtklang.ts`), gemischt aus vorhandenen Klängen; unter dem Bauch tropft es lauter, am Rand klingelt es mehr. Das Klatschen folgt dem Rad: `radtempo(druck)` dreht es auch im Bild.

**Den Stamm hinauf dreht die Kamera von selbst** (`baumziel` in `jagd/baumblick.ts`): Die Baumpilze stehen wie eine Wendeltreppe. Auf jedem zeigt sie den nächsten, vom obersten den Ast und auf ihm das Eichhörnchen, und im Flug bleibt sie auf dem Ziel. Es ist dieselbe Drehung wie im Schuhkarton (`zumSprung` in `kamera.ts`): Wer selbst wischt, hat Vorrang.

**Zu den Kästchen hinauf ebenso** (`Steigblick` in `jagd/steigblick.ts`): in der Garage von der Werkzeugkiste über die Regalbretter, in der Küche vom Stuhl das Tischtuch hinauf, im Bad vom Wannenrand aufs Schiff. Dazu zwei Wege, an deren Ende ein Werkzeug liegen kann: die Schubladen zum Waschtisch und vom Couchtisch aufs Sofa.

- **Kein Weg steht von Hand da.** `absaetze()` geht von `KAESTEN` und `ABLAGEN` rückwärts durch `FEST`: Was gleich hoch ist und sich berührt, ist ein Absatz, und von einem führt es zum nächsten, wenn ein Sprung so weit und so hoch trägt (`MENSCH`, `KANTE`), nichts dazwischensteht oder etwas Griffiges hinaufführt. Ein neues Brett oder Kästchen ist damit von selbst dabei. Karton, Baum, Raumschiff, Glashaus und alles unter dem Bett bleiben außen vor.
- **Wann sie nicht dreht:** wenn ein Finger wischt, wenn er vom Ziel wegläuft oder hinabsteigt (bis er wieder hinschaut), auf breiten Absätzen wie dem Wannenrand, solange er nicht hinschaut, und weiter als 3,6 m vor dem nächsten Absatz. Am Boden fängt sie erst 1,5 m vor der untersten Stufe an, und nur, wenn er darauf zuläuft.
- **Oben** schaut sie gut eine Sekunde zum Kästchen, wenn darin noch ein Schlüssel steckt. Dann ist Ruhe. Der Weg hinauf bleibt derselbe, auch wenn es leer ist.
- `steigblick.test.ts` lässt eine Figur mit den echten Regeln immer nur dorthin laufen, wohin die Kamera zeigt: In Garage und Küche kommt sie so oben an.

### Die drei Wege aus dem Wildgarten

Alle drei führen gleich ganz in die Freiheit, ohne Weg zum Gartentor. Schlüssel und Werkzeug gelten wie überall.

- **Eichhörnchen** (`eichhorn`, Werkzeug `nuss`): Es sitzt vor seinem Kobel am Ende des Asts, schaut dem nach, der ihm am nächsten ist, und schimpft, wenn man dicht herankommt. Mit der Nuss nagt es, ist der Weg offen, setzt es die Fliegerbrille auf und duckt sich. Die Harzspritze (`harz`) klebt das Törchen zu.
- **Rasenmäher** (`maeher`, Werkzeug `laserzelle`): Geht der Weg auf, zeichnen seine Laser den eigenen Umriss samt Fahrer und Antenne in die Hecke (`DAUER` in `fluchtorte.ts`), dann kippt das Stück hinaus. Die Hecke des Gartens lässt dort genau diese Breite frei, das Stück dazwischen baut `schneise.ts`; für das Alien sinkt es mit ihr. Der Dornenwerfer (`dornen`) lässt es zuwachsen.
- **Papierboot** (`papierboot`, Werkzeug `kurbel`): Es liegt vertäut am Steg. Das letzte Schloss ist der Damm: Die Aufgabe `kurbeln` wird an der Welle in der Welt gespielt, die Kamera tritt dafür heran (`kurbelblick.ts`). Um die Kurbel liegt ein Ring (`knackspiel/Kurbeln.tsx`): Darin kreist der Finger, in welcher Richtung er will, und die Kurbel folgt ihm im selben Bild (`EIGENE_HAND`). Der Ring ist auch die einzige Anzeige fürs Tempo: grün heißt schnell genug, rot und zitternd heißt, gleich quietscht es, und das Ohr daran heißt, ein Alien hat es gehört. Wer lieber tippt, tippt auf die Karte, die Leertaste oder A. Schieber und Wasser gehen mit hoch. Wer nur zusieht, dem dreht sich die Kurbel mit dem Schieber. Wer kurbelt, hat beide Hände am Griff und geht mit dem Körper mit (Haltung `dreht_kurbel`): Die Szene dreht erst die Kurbel (`Wildfluchten.drehe`) und stellt dann mit genau diesem Winkel die Figuren auf. Dafür tritt er im Bild weich vor die Kurbel (`KURBELPLATZ`); kurbeln mehrere zugleich, hält einer den Griff. Wie groß sie ist und wo der Griff läuft, steht nur in `kurbelmass.ts`, so bemessen, dass auch die kürzesten Arme ganz herumreichen. Die Stammkanone (`biber`) schießt den Damm wieder zu, sehr zur Freude des Bibers, der ihn bewacht.

`Wildfluchten` (`jagd/modelle/wildgarten/fluchtorte.ts`) ist ein eigenes Modell neben Haus und Garten, mit drei Zeichenaufrufen; jeder Ort fällt für sich weg, wenn er nicht im Bild ist. Seine Klänge (`klang/wildklaenge.ts`) hängen an der Bewegung und kommen nur bei den Menschen an: Die Kurbel ratscht, je schneller, desto dichter, und quietscht mit dem Klang vom Wasserhahn (`hahn_quietscht`). Das Alien hört davon nur die Richtung, wie bei jedem Krach. Die drei Fluchtfilme rechnet `modelle/flucht/wild.ts`, ihre neun Bühnen baut `wildkulisse.ts`.

### Krachmacher

Im Haus liegen 49 Dinge am Boden, die Töne machen (`jagd/krach.ts`). Wer darauftritt, den hört das Alien, aber nur ganz grob: Auf der Seite, aus der es
kam, leuchtet 2,4 s lang der Bildrand, eine von acht Himmelsrichtungen, ein wenig verwackelt. Wo genau, was und wer, erfährt es nicht. Man selbst ist
danach 1,5 s laut, eine Schallwelle fände einen also auch im Stehen.

| Leise kommt man daran vorbei | |
| --- | --- |
| nur mit einem Sprung oder außen herum | Quietscheente, Luftpolsterfolie, Schnur mit Glöckchen, Dosenturm, Klaviermatte, Murmeln |
| auch schleichend | knarrende Diele, Krümel |

- In jeder Tür liegt etwas, und in jeder bleibt eine schmale Stelle frei. Leise zu sein soll Mühe machen, aber es soll gehen (`jagd-krach.test.ts`).
- Ist das Alien gerade beim Reparieren, hört es nichts, ebenso, solange Fernseher oder Motor dröhnen.
- **Was klingt, sieht man auch** (`jagd/modelle/krachbewegung.ts`), und alles springt vom Fuß weg, der es traf: Die Ente wird platt, hüpft, kippt um, kullert und richtet sich auf. Auf der Folie platzt eine Blase
  nach der anderen, die Ecken schlagen hoch. Die Glöckchen schwingen einzeln an der zuckenden Schnur, die Diele schnellt am anderen Ende hoch, samt Nagel. Krümel spritzen im Bogen, Murmeln rollen bis an ihren
  Fadenring, prallen ab und kullern zurück. Vom Turm fällt jede Dose für sich, rollt aus, liegt und hüpft wieder an ihren Platz.
- **Die Klaviermatte folgt den Füßen** (`jagd/modelle/klaviatur.ts`). Sie spielt keine Szene ab: Es leuchten in jedem Bild genau die Tasten, auf denen jemand steht, meist eine, an der Fuge zwei, und so lange er steht. Wer
  darüberläuft, spielt sie der Reihe nach, wer darüberspringt, keine. Jede hat ihre Farbe und ihren Ton und klingt einmal, wenn sie hinuntergeht. Gezählt werden alle, die man selbst gerade sieht, deshalb verrät sie dem Alien
  niemanden, der ihm verborgen ist. Was das Alien hört, entscheidet weiter allein der Kern, für die ganze Matte.
- Eine Szene ist immer kürzer als die Pause des Kerns (`KRACHARTEN`): Bis es wieder losgehen kann, liegt alles, wo es hingehört.

### Der Fensterplatz

Westwand vom Wohnzimmer, z 31 bis 38 (`jagd/fensterplatz.ts`): ein großes Fenster mit Vorhängen, darunter eine breite Fensterbank (3,6 m hoch) mit drei Blumentöpfen, klein, mittel und groß, und einer Gießkanne. Durch die Scheibe
sieht man hinaus, hinaus kommt man nicht: Das Fenster, das ein Ausgang ist, sitzt im Flur über der Kommode.

- **Die Pflanze im großen Topf lässt die Blätter hängen, bis jemand sie gießt.** Vorher führt nur der mühsame Weg hinauf: Garnrolle, umgedrehter Topf, Fensterbank, drei Sprünge ohne Deckung.
- **Gießen** (`jagd/pflanze.ts`) geht nur von oben, neben Kanne oder großem Topf, mit dem einen Knopf („Gießen“). Dann kommt ein Knackspiel, das es an keinem Schloss gibt (`knack/giessen.ts`, Zahlen `GIESSEN`): Halten kippt die
  Kanne, und das Wasser im Topf soll im grünen Streifen bleiben, zusammen 2,4 s lang. Die Pflanze trinkt abwechselnd kleine und große Schlucke, also muss man nachfüllen; ist der Topf voll, läuft er über, und das kostet eine Sekunde.
  Geübt dauert es vier bis fünf Sekunden, blindes Halten führt nie zum Ziel. Wer dabei ist, ist beim Horchen zu hören wie beim Knacken.
- **Danach wächst sie** (2,6 s), und eine Ranke hängt bis zum Boden. Daran klettert man wie an jedem Möbel, nur viel schneller als über die Töpfe. Fest wird sie erst, wenn dort niemand mehr im Weg steht. So bleibt sie bis zum
  Ende der Runde.
- **Oben zwischen den Blättern** (`BLATTWERK`) sieht einen das Alien nicht, mit derselben Frist wie bei jedem Versteck. Es kann hineingreifen: Dann ist es kein Fehlgriff, sondern die Blätter schlagen für 2,6 s zum Stiel hoch, und wer darin
  sitzt, steht so lange frei da und ist zu fangen (`schuettle` in `pflanze.ts`). Computergegner als Alien schauen auf ihrer Runde auch dort nach; Menschen, die der Computer spielt, gießen nicht.

### Die Post

In der Haustür ist ein **Briefschlitz** (`jagd/briefschlitz.ts`, `jagd/post.ts`), hoch im rechten Flügel über der Katzenklappe. Ein- bis zweimal je Runde klappert er, und sechs Briefe für das Alien rutschen einzeln hindurch auf die
Fußmatte: die erste Lieferung 55 bis 125 s nach dem Anpfiff, in jeder zweiten Runde 65 bis 115 s später noch eine. Zeit und Inhalt lost der Zufall der Runde aus.

- **Das Klappern ist Krach** an dieser Stelle: Das Alien hört es wie einen Krachmacher, also die Richtung und sonst nichts, und kann darauf hereinfallen. Repariert es gerade oder dröhnt der Fernseher, hört es auch das nicht.
- **Der Stapel ist danach ein Versteck** (`poststapel`, Dinge 86 und 87): zwei Plätze, einer je Lieferung. Leicht wie eine Zeitung, die Hand weht ihn also weg. Bis die Briefe liegen, hat das Ding die Lage `fehlt`: Niemand sieht es,
  niemand stößt daran, und sein Platz bleibt frei.
- **In sechs von zehn Runden steckt ein Werkzeug darin.** Es kommt keines dazu und keines fehlt: Ein Werkzeug, das noch niemand entdeckt hat, zieht von seiner Ablage auf die Matte um (`FUNDPLATZ`), nie vor den Augen des Alien. Ist
  schon jedes entdeckt, sind es nur Briefe. Dass eines da ist, erfahren die Menschen sofort, das Alien erst, wenn es hinsieht.

### Der Flitzer

Ein gelbes Spielzeugauto, mit dem Menschen durchs Haus fahren (`jagd/flitzer.ts`, Zahlen `FLITZER`). **Es steht in jeder Runde irgendwo anders** auf freiem Boden, nie an einem Loch, einem Kästchen,
einer Sabotage-Stelle, einem Ausgang oder dicht am Schuhkarton.

- **Fahren:** Daneben heißt der Knopf „Fahren“, darin „Raus“. Der Stick sagt wie beim Laufen, wohin; die Schnauze braucht einen Augenblick, bis sie dorthin zeigt. Höchstens 7,6 m/s, zu Fuß sind es 4,8. Springen,
  klettern, knacken und verstecken geht darin nicht, und in Mauselöcher und unter Schuhe passt es nicht. Hinaus kommt es nur durch die Katzenklappe (siehe Autostrecke). Wer in Fahrt aussteigt, lässt es weiterrollen; es wirft um, wem es dabei zu nahe kommt.
- **Es ist laut:** Wer damit fährt, wird vom Horchen gefunden wie einer, der rennt, und jeder Krachmacher unter den Rädern geht los. Ein Zusammenstoß (`rumms`) verrät nichts: Ihn hört nur, wer hinsieht.
- **Das Alien hebt es hoch** wie ein Ding. Sitzt jemand darin, hat es ihn mit: Er zappelt sich frei wie sonst, oder es lässt ihn in den Schuhkarton fallen und behält das Auto.
- **Es schlägt darauf:** Die Schockwelle wirft den Fahrer hinaus wie jeden anderen, und das Auto bekommt einen Stoß.
- **Es wirft das Auto,** mit Fahrer oder leer, mit demselben Knopf wie einen Menschen. Beim ersten Aufprall fliegt der Fahrer in hohem Bogen hinaus; wie lange er liegt, läuft da schon. Kaputt geht es nie.
- Computergegner fahren nicht. Ein Bot-Alien greift nach dem, der darin sitzt, und wirft das leere Auto gleich wieder weg.
- **Auf der Karte** der Menschen steht es, solange es dasteht. Fährt jemand, sieht man ihn; hat es die Hand, steht es nirgends, sonst verriete es, wo sie ist. Das Alien sieht es nur im Licht seiner Hand.

### Die Autostrecke

Ist die **Katzenklappe** offen, passt auch der Flitzer hindurch: einfach hineinfahren, niemand muss dafür aussteigen (`jagd/autostrecke.ts`, dort steht auch der Plan). Das Loch (`TUERLOCH`) ist dafür 2,2 m breit und 1,5 m
hoch. Für das Auto ist die Hauswand dort offen, solange es der Ausgang ist (`flitzerKoerper` in `arena.ts`); zu ist zu, auch für das Auto. Zu Fuß läuft man wie durch jeden offenen Ausgang einfach hinein.

- **Die Gabelung:** Links geht es weiter zu Fuß, am Weg dorthin hat sich nichts geändert. Rechts liegt eine Strecke nur für das Auto, eingefasst von rot-weißen Kieselreihen, über die kein Rad kommt; zu Fuß hüpft man darüber.
- **Die Strecke** (`FAHRLINIE`): Slalom um zwei Töpfe und zwei Hütchen, Kehre, durch einen Busch, über vier Äste (`HOLPERN`, 42 % Tempo), eng um den Baum, auf Brettern Anlauf nehmen und über die Schanze. Wer dafür zu langsam ist, landet in
  der Pfütze dahinter, und die bremst auf ein Viertel. Auf dem Rasen rollt das Auto mit zwei Dritteln des Tempos.
- **Anstoßen** wirft niemanden hinaus: Das Auto schlingert 0,7 s lang (`FLITZER.schlingern`) und verliert so lange Tempo.
- **Die Schranke** (`AUTOTOR`, Nummer 3 nach den drei Gartentoren) geht hoch, solange ein Auto davorsteht, und braucht dafür 2 s. Dahinter ist man entkommen, und das Auto ist mit weg. Zu Fuß geht dort niemand hinaus.
- **Zeiten** ab der Haustür: zu Fuß rund 14 s bis zum nächsten Tor, gut gefahren knapp 9 s, ordentlich 9 bis 11 s, schlecht 12 bis über 14 s. Geprüft in `jagd-autostrecke.test.ts`.
- **Das Alien** darf auch hier zugreifen: Es hebt das Auto mit dem Fahrer auf, schlägt ihn hinaus oder wirft es. Beim Ausbruch gilt dasselbe wie zu Fuß: 2 s Standort und eine Meldung, danach nichts mehr.
- **Ein leeres Auto** bleibt im Garten stehen, und jeder kann es dort nehmen. Braucht es 30 s lang niemand, steht es wieder an seinem Platz vom Anfang der Runde (`flitzerHeim`), nach einer Flucht nach 20 s. Es taucht nie auf, solange jemand
  näher als 2 m an diesem Platz ist.
- **Pfeil, Karte, Hinweise:** Im Auto führt der Pfeil zur offenen Klappe und draußen die Strecke entlang, zu Fuß zu den Toren (`fahrweg` und `klappenweg` in `oberflaeche/lage.ts`). Auf beiden Karten sind Bahn, Kiesel, Schanze und Pfütze
  eingezeichnet, die Schranke hat ein eigenes gelbes Zeichen.
- Computergegner gehen zu Fuß und machen um die Strecke keinen Bogen: Für sie ist sie Garten, in dem ein paar niedrige Steine liegen.

### Der Weg durch die Luft

Der neunte Fluchtweg, in **jeder** Runde zusätzlich zu den drei gelosten Ausgängen, und der schwerste. Er führt aus der Garage über alles hinweg: Käfig auf, Haken an die Decke, am Seil hinauf, ins Papierflugzeug
und durch ein Loch im Rolltor davon, ohne Gartentor. Regeln in `jagd/flieger.ts`, `luftweg.ts` und `fehlstart.ts`, Maße in `fliegerplatz.ts`, Zahlen in `werte.ts` (`FLIEGER`, `KANONE`, `SEIL`, `FLUG`, `FEHLSTART`, `BRETT`, `STURZ`).

| Schritt | Was man tut | Was danebengehen kann |
| --- | --- | --- |
| **Käfig** | alle Schlüssel da, dann knacken wie jeden Ausgang; ein Schloss mehr als dort, dafür kein Werkzeug | |
| **Hakenkanone** | Fadenkreuz auf den Ring an der Decke, großer Knopf | es schwankt; daneben: Krach, 1,4 s nachladen |
| **Seil** | hineinlaufen, dann hängt man daran (`greiftZu` in `fliegerlage.ts`); im Takt ziehen, derselbe Ring wie beim Zappeln, 15 s fehlerfrei, bis rund 25 s mit Fehlern | beim **dritten** Verfehlen (daneben oder ausgelassen) `seilkrach`: Alle hören es, das Alien sieht wo |
| **Papierflugzeug** | hineinlaufen und lenken: links, rechts, Nase hoch oder runter. Ist im Tor noch kein Loch oder steckt Kaugummi darin, startet es nur auf Knopfdruck | gegen Wand oder Möbel: Absturz, benommen, Krach, das Flugzeug ist weg |
| **Loch** | hindurch, über die Grundstücksgrenze, egal wohin | wer im Garten landet, läuft zu Fuß weiter zum Tor |

- **Seil und Loch bleiben bis zum Ende** der Runde, für alle. Nur verstopfen kann das Alien das Loch, mit der Kaugummikanone (`Fliegerstand.gummi`, siehe „Ausgänge wieder zumachen“). Dann fliegt niemand mehr hindurch: Wer trotzdem einsteigt, gleitet nur hinunter. Käfig, Seil und Schlüssel bleiben, wie sie sind.
  Wer beim Verstopfen schon in der Luft war, kommt noch hinaus (`Luftweg.loch`). **Wieder auf** geht es mit der Hakenkanone: Hängt das Seil und steckt Kaugummi im Loch, zielt sie statt auf den Ring auf ihn, mit demselben Schwanken und demselben Knopf (`zielstelle` in `fliegerplatz.ts`). Ein Treffer, und er platzt (`geplatzt`).
  Das Papierflugzeug trägt einen; 40 s nach dem Abflug hängt ein neues da.
- **Ein Durchgang wie die anderen, aber kein Ausgang:** Der Käfig steht als `flieger` in `DURCHGAENGE` (`FLIEGERWEG`), damit Schlösser, Karte und Pfeile ihn von selbst kennen. In `AUSGAENGE` fehlt er: Er wird nicht gelost,
  braucht kein Werkzeug, und durch ihn hindurch kommt man nirgendwohin. Seine Farbe ist die fünfte (`Ausgangfarbe` 4, Violett).
  Auf der Karte steht er wie jeder Ausgang erst, wenn ihn jemand gefunden hat (`erkunden.ts`).
- **Wo das Alien noch hinkommt:** am Seil bis 4 m, im Flug unter 3 m, auf dem Boden immer. Darüber greift und schlägt es ins Leere (`ausserReichweite` in `fliegerlage.ts`). Es sieht einen aber, und Horchen findet einen dort wie überall, sobald man sich rührt.
- **Was das Alien erfährt:** jeden Fehlschuss, jedes dritte Verfehlen am Seil, jeden Absturz und harten Aufprall mit der Richtung wie bei jedem Krach, den Abflug einmal mit Ort. Einen dauerhaften Ort bekommt es nie.
  Vom Loch wissen alle; ob das Seil hängt, das Flugzeug fehlt oder ein Brett knarrt, sieht es nur, wo es gerade hinschaut (`fliegerSicht` in `sicht.ts`).
- **Fliegen ist Gleiten** (`fliege` in `luftweg.ts`): Es sinkt immer. Nase hoch kostet Tempo, Nase runter kostet Höhe, geschenkt gibt es nichts. Wird es zu langsam, sackt die Nase weg. Geradeaus sind es vom Brett bis zum Loch gut fünf Sekunden.
- **Zielen, Hangeln und Fliegen laufen über die Vorhersage** wie Laufen und Auto: `Lauffigur.luftweg` trägt den ganzen Zustand samt Keim, Server und Gerät rechnen dieselben Schritte. Gezielt und geflogen wird **vom Bild aus** (rechts ist rechts,
  `jagd/flieger/bedienung.ts` im Client), nicht vom Haus aus wie beim Laufen.
  Wer zielt, hangelt oder fliegt, sieht nur noch das Zeichen dieses Wegs; die der anderen Ausgänge nähmen ihm die Sicht. Unter dem Flugzeug läuft sein Schatten mit: Daran liest der Pilot die Höhe ab, und das Alien, wo es fliegt.
- **Computergegner** nehmen ihn kaum: `VORHABEN.flieger`, im Mittel wollen 3 % der Bots überhaupt, je mutiger und geschickter, desto eher (`nimmtDenFlieger` in `bots/wesen.ts`). Dabei treffen sie so oft daneben wie beim Zappeln. Ohne Loch gehen sie oben eine halbe Minute auf und ab und fliegen dann trotzdem; danach nehmen sie einen gewöhnlichen Ausgang.
- Wer so entkommt, bekommt die Auszeichnung „Flugkapitän“. Das Ereignis dazu ist `ausbruch` mit dem Durchgang 47 und danach `entkommen` mit `tor: -1` (`DARUEBER`).

**Der Fehlstart.** Das Loch entsteht erst, wenn der Motor im Raumschiff in dieser Runde zum **zweiten** Mal läuft. Dann stottert es, zündet, hebt ab und kracht ins große Rolltor an der Nordseite. Es fällt auf seinen Platz zurück und liegt dort schief,
mit eingeknicktem Bein, und raucht weiter; begehbar bleibt es wie vorher. `Sicht.flieger.start` ist der Augenblick, aus dem Server und Gerät alles andere rechnen (`jagd/flieger/schiffslage.ts`). Wer später dazukommt, sieht darum dasselbe wie alle.

- Wer im Schiff, darunter oder in seiner Bahn ist, fliegt hinaus wie geworfen: benommen, nie verloren. Wer den Motor angelassen hat, sieht einen Film bis zum Loch (`STARTFILM` in `sabotagefilm.ts`).
- Die Panne „Motor“ läuft dabei wie jedes Mal: Das Alien hört so lange nichts anderes und muss danach die Stecker ziehen, sobald das Schiff wieder liegt. Ein drittes Mal gibt es nicht (`STREICH.motor`).
- Ob das Dach offen ist, macht keinen Unterschied.

**Das Steigrohr** steht in der Ecke gegenüber. Unten läuft man hinein wie in jedes Rohr, klettert ein paar Sekunden und kommt auf einem kleinen Brett unter dem Dach heraus, mit Blick auf das Flugzeug. Hinüber reicht kein Sprung.
Es ist ein eigener Durchgang (`steigrohr`) und gehört nicht zum Netz in `rohre.ts`. Im Rohr und auf dem Brett greift einen niemand, durch das Glas sieht einen das Alien aber.
Oben dreht die Kamera von selbst zum Flugzeug (`brettziel` in `jagd/flieger/kamera.ts`). Auf beiden Brettern schaut sie einem dicht über die Schulter; die gewohnte stünde hinter der Mauer oder über dem Dach.

- **Niemand sitzt die Runde aus:** Beide Bretter kippen, das kleine nach 20 s, das am Flugzeug nach 45 s. Sechs Sekunden vorher knarren und zittern sie.
- **Aus großer Höhe schlägt man auf** wie geschleudert: Beben, Staub, Sterne, benommen, mit schnellem Drücken früher wieder auf den Beinen, und das Alien hört es. Das gilt ab 7 m (`STURZ`); Regal und Werkbank sind niedriger, da bleibt alles beim Alten.

### Aquarium und Spacarium

**Die Tische** (Maße in `jagd/terrarienraum.ts`, Bild in `jagd/modelle/terrarien/tische.ts`):

- **Hinauf** klettert man an jedem Tischbein (`TISCHBEINE`), auf den großen Tisch bequemer über Sandsack und Bücher, auf den kleinen über den Futtersack. Computergegner nehmen dieselben Wege. Hinten an der Wand haben die Tische keine Beine, und der kleine schließt an die Ecke an: In einen Spalt dahinter fiele jemand hinein.
- **Vor dem Schlupfloch** ragt ein Brett über die Tischkante, sonst stünde man dort im Leeren. Östlich vor der großen Klappe sind gut 3 m frei, dort wartet die Spledermaus auf einer Matte.
- **Unter dem großen Tisch** sieht die Hand niemanden (`unterGlashaus` in `deckung.ts`): Darüber liegt das ganze Terrarium. Hineingreifen kann sie wie unter jeden Tisch. Über dem Glashaus schwebt sie auf dem Deckel in 8 m Höhe (`obersteFlaeche`), und die Spledermaus klettert und fliegt um alles herum, auch mit Reiter.
- **Der Wegweiser** kennt das Glas nur für den, der darin ist. Alle anderen führt er unter dem Tisch hindurch.
- Die drei kleinen Welten sind groß gezeichnet und kommen verkleinert auf ihren Tisch (`beckenstand` in `mass.ts`).

### Das Terrarium und die Kreatur

Im Terrarienraum hinter der Küche steht auf einem 2,4 m hohen Tisch ein Glashaus, 11 × 8,4 m groß und 5,6 m hoch (`GLASHAUS` in `jagd/biosphaere.ts`; dort stehen alle Maße, `terrarium.ts` und `kreatur.ts` halten die Regeln, die Zahlen
`TERRARIUMWERTE`, `KREATUR` und `KNACK.schnitt` bis `KNACK.gloeckchen`). Darin lebt die **Spledermaus** (en „spiderbat“): halb Spinne, halb Fledermaus, dunkel, flauschig, mit riesigen Augen.

- **Sein Platz:** dicht an der Wand zur Küche (x 39,6 bis 50,6, z 47,5 bis 55,9), der Weg aus dem Spinnentunnel führt unter dem Tisch hindurch. Bis 31.12.2026 stand es im Schlafzimmer vor dem Bett; dort ist jetzt eine Spielecke mit Bauklötzen. Verschoben wird es im Ganzen mit `VERSATZ`, auch in der Höhe; alles darin ist in seinem eigenen
  Maß gezeichnet (`modelle/terrariummass.ts`). Was darum herum liegt, zieht man von Hand nach: `KREATURNETZ`, Krachmacher und Dinge.
- **Hinein und hinaus** geht es für Menschen immer durch das **Schlupfloch** unten in der Südscheibe, ohne Knopf und ohne Aufgabe. Die Kreatur passt da nicht durch. Solange sie frei ist, steht dazu die große **Klappe** in der
  Ostscheibe offen. Kommt sie heim, geht die Klappe zu; wer noch drin ist, nimmt das Schlupfloch, und wer gerade in der Öffnung steht, wird nicht eingeklemmt.
- **Das Alien schaut durch das Glas, greift aber nicht hindurch**, auch nicht durch die offene Klappe: Hand und Faust hören an der Scheibe auf. Sicher ist man darin trotzdem nur vor der Hand. Horcht es, findet es einen wie überall.
- **Die kleine Welt darin:** ein dunkler Bonsai, dessen Stamm sich fast waagrecht um einen Felsen legt und auf dem man bis zum Ausguck hinaufläuft (13 flache Stufen, kein Sprung nötig), eine Höhle im Felsen mit leuchtenden Pilzen,
  Tropfwasser und dem Nest, ein Tümpel mit Wasserfall, ein Ameisenhügel mit Gängen hinter der Scheibe und einer Straße, auf der sie Blattstücke tragen und jedem Fuß ausweichen. In der Höhle rückt die Kamera heran wie im Kleiderschrank, und das
  Dach verschwindet. Das Alien sieht dort niemanden.
- **Befreien heißt drei Aufgaben lautlos schaffen.** Der Glaskasten mit der Kreatur steht in der Höhle. Alle drei gehen auf Genauigkeit, keine auf Tempo, und jede dauert einen geübten Menschen vier bis sieben Sekunden. Sie sollen leicht sein (seit 01.01.2027), Momo zu befreien ist ein Spaß und keine Prüfung:

  | Aufgabe | Was zu tun ist | Was Lärm macht | Was ein Fehler kostet |
  | --- | --- | --- | --- |
  | `schnitt` | mit dem Glasschneider langsam einer geschwungenen Linie nachfahren | viel zu schnell oder weit neben der Linie: Es quietscht | nichts, es geht an derselben Stelle weiter |
  | `haken` | an einem pendelnden Haken den Riegelstift durch eine verwinkelte Rinne ziehen | der Stift berührt die Wand | zurück an die letzte Ecke |
  | `gloeckchen` | den Deckel so neigen, dass die rollende Glöckchenkugel dem Rand fernbleibt | sie rollt an den Rand | vom Halten zählen noch 60 % |

  Ein Balken zeigt vorher, wie laut es gleich wird. **Ein Fehler ist ein Krachmacher** (`terrariumLaerm`): Das Alien bekommt die Richtung. Von vorn beginnt die Aufgabe danach nicht mehr, und geschaffte bleiben. Aufhören geht jederzeit.
- **Lautlos geschafft erfährt das Alien nichts.** Wer sie befreit hat, sieht einen kurzen Film (`KREATURFILM`). Dann **wartet** sie bis zu 8 s (`KREATUR.wartet`) oben auf dem Tisch vor der Klappe (`WARTEPLATZ`), still und in einer goldenen Hülle: Sie schaut sich um und putzt sich, und weder Griff noch Faust noch ein Wurf tun ihr etwas. Aufsteigen kann man schon; tut es jemand, geht es sofort los. Das Alien erfährt davon nur, wenn es hinschaut, und liest dann, dass die Hülle sie noch schützt. Danach springt sie hinunter und läuft durch alle Zimmer (`KREATURNETZ`, der Weg folgt allein dem Rundenzufall) und flitzt weg, wenn eine Hand nahe kommt.
- **Solange sie frei ist, hört das Alien nur sie** (`nurKreatur` in der Sicht): Krachmacher, Schritte, Fernseher, Motor, Dominosteine, Post, Platschen, ein Deckel, der von einem Loch auffliegt, und das Echo beim Horchen kommen nicht an, und sein Gerät spielt sie auch nicht ab (`dringtDurch` in `klang/anschluss.ts`).
  Dafür trippelt und fiept sie, und ein Pfeil mit ihrem Gesicht zeigt, wo. Sehen kann es wie immer, und bricht jemand in den Garten aus, wird es gewarnt. Dass sie fort ist, liest es, sobald es sie zum ersten Mal hört.
- **Einfangen** geht mit demselben Griff wie bei einem Menschen. Damit endet die Taubheit sofort; in einer Blase schwebt sie heim, und so lange ist die Hand beschäftigt. Bei zwei Aliens darf jedes sie fangen. Von selbst geht sie nie: Ohne Fang bleibt
  das Alien bis zum Ende der Runde taub für alles andere. Nach ihrer Heimkehr hat das Terrarium 45 s Pause, die am Knopf steht wie bei den Sabotagen, und je Runde geht es höchstens zweimal.
- **Reiten** (`jagd/ritt.ts` die Bewegung, `reiten.ts` was daraus für die Runde folgt, Zahlen in `RITT`): Läuft sie frei herum und man steht höchstens 2,5 m neben ihr, heißt der große Knopf „Reiten“. In der Nähe eines Menschen wird sie langsam und
  setzt sich, vor einer Hand flitzt sie. Es reitet immer nur einer.
  - **Tempo:** am Boden 7,2 m/s, schneller als zu Fuß und langsamer als die Hand; Niedriges überspringt sie. Wer gegen etwas Höheres läuft, klettert es ohne Knopf hinauf (5 m/s), um Ecken und auf Schränke. An der Wand heißt der Knopf „Segeln“:
    Sie lässt los und gleitet mit offenen Flügeln hinunter. In Verstecke, Tunnel und Mauselöcher passt sie mit Reiter nicht.
  - **Hinaus** geht es auf ihr **nur durch Ausgänge, die schon offen sind** (`rittOffen`, Orte in `RITTAUSGAENGE`): Sie öffnet nichts. Das kaputte Rolltor zählt, sobald das Loch da ist und kein Kaugummi darin steckt; was das Alien mit einer Waffe
    zugemacht hat, ist auch für sie zu. Man lenkt sie einfach hinein (`rittHinaus` in `ritt.ts`), einen Knopf gibt es dafür nicht. Wer hinausreitet, ist sofort entkommen, ohne den Weg durch den Garten, und sie fliegt allein heim. Pfeile und Karte zeigen beim Reiten nur diese offenen Ausgänge, ist keiner offen, dann nichts.
  - **Abgeworfen** wird man, wenn die Hand nur sie erwischt oder die Faust daneben einschlägt; man liegt kurz benommen da. Trifft die Hand genau den Reiter (0,8 m), ist er gefangen, und sie läuft allein weiter. Laut ist sie die ganze Zeit.
  - **Im Bild** kommt der eigene Ritt aus der Vorhersage. Für die Regeln ist sie auch an der Wand ein stehender Zylinder; dass ihr Körper kippt, weiß nur `modelle/kreatur.ts`. An der Wand steht die Kamera schräg daneben (`rittkamera.ts`), und der Stick zählt nach
    der Wand statt nach dem Blick. Die Kreatur hat ihren eigenen Freiblick (`tierfrei` in `szene.ts`), sonst löste sich ihr Kopf auf, wenn die Kamera dicht davorsteht.
- **Computergegner:** Menschen versuchen es manchmal, mit Fehlern, und umso öfter, je neugieriger und geschickter sie sind (`WESEN.unfug`, `WESEN.zutrauen`). Ein näheres Kästchen geht vor, dem Geschickten auch ein weiteres; Aliens laufen ihr nach. In das Glashaus gehen Bots nur dafür (`bots/knacker.ts`, `bots/alien.ts`).
- **Wo es liegt:** Bild `jagd/modelle/biosphaere.ts` (was steht), `biosphaerenleben.ts` (was sich bewegt: ein Netz mit Shader und die Ameisen als Instanzen, zusammen zwei Zeichenaufrufe, ab 19 m Abstand keiner), `terrarium.ts` (Kasten, Deckel, Klappe),
  `kreatur.ts` (die Figur), `jagd/kreaturfuehrung.ts` (wo sie im Bild ist und was sie dort tut). Die Aufgaben liegen in `jagd/terrarium/` und spielen am echten Kasten (`werkfeld/`), geprüft werden sie im Kern unter `knack/`.
  Die Geräuschkulisse (`klang/biosphaerenklang.ts`) mischt vorhandene Aufnahmen: Wasserfall, Tropfen, Farn.

### Die Ameisenstadt im Riesenbaum

Der Riesenbaum ist hohl. Drinnen steht man auf einem klaren Stück Harz (`HARZBODEN`), und darunter liegt eine Stadt der Ameisen, aufgeschnitten wie in einem Ameisenkasten. Sie ist nur zum Ansehen: Der Kern kennt keine Ameisen, und das Alien sieht sie nicht (erschreckte Ameisen verrieten ihm sonst, wo jemand steht).

**Von oben auf einen Blick:** In der Mitte der Platz mit der Statue, dahinter steigt die Stadt an wie ein Theater. Hinten der Thronsaal der Ameisenkönigin mit ihren Antennen, links Brut (Wärmelampen, Nester) und Werkstatt, rechts Pilzfarm und Zuckerreaktor, vorn jenseits des Harzstroms Müll, Wiese und das Tor mit dem Tautropfen als Aufzug. Jede Kammer hat ihre Bodenfarbe, jede Ameise einen Anzug in der Farbe ihres Berufs. Die **Statue** zeigt eine menschliche Königin, eine erfundene Figur. Ihre Krone leuchtet wirklich, pulsiert sacht und wird bei Alarm heller; Ameisen klettern zu ihr hinauf und putzen sie, legen Blüten an den Sockel und laufen in Bögen darum.

**Der Schwarm** (`modelle/wildgarten/schwarm.ts`) ist gerechnet, nicht gefilmt: 352 Ameisen, zwölf Schritte je Sekunde, je Schritt rund 0,1 ms.

- **Duft:** Wer sucht, legt eine Heimspur, wer Futter trägt, eine Futterspur, je länger er schon läuft, desto dünner. Andere folgen ihr dorthin, wo sie stärker wird. Straßen, die Abkürzung und das Verwaisen, wenn die Quelle leer ist, ergeben sich daraus. Damit die kürzere Straße gewinnt, muss sich jede am Futter und im Nest einmal umschnuppern (`schnuppere`): Ohne das läuft jede den Weg zurück, den sie kam. Die Futterspur leuchtet am Boden türkis (`uSpur`).
- **Verkehr:** Sie weichen nach rechts aus, betasten sich, füttern einander, stauen sich, und wo es voll ist, zieht der Duft weniger. Ein schweres Stück bewegt sich erst, wenn fünf daran ziehen.
- **Lebende Brücke:** Vor der Lücke im Strom (`LUECKE`) wird gedrängelt; drängeln genug, haken sich fünfzehn ein, bis die anderen hinüberkönnen. Kommt niemand mehr, lassen sie los.
- **Berufe:** Wo Arbeit liegen bleibt, wächst der Reiz, und wer dafür empfänglich ist, wechselt hin; ihr Licht wechselt die Farbe.
- **Alarm** läuft von Zelle zu Zelle durch die Gänge, wenn jemand auf dem Harz landet oder die Faust den Baum trifft (`Ameisenfuehrung.ereignis`). Wachen sammeln sich, Larven kommen in den Thronsaal und danach zurück ins Nest.
- **Überall dasselbe:** Startwert der Runde (`wurf` von Tropfstadt), fester Zeitschritt, kein `Math.random` und im Schritt auch kein `Math.sin`, denn dessen letzte Stelle ist je Browser verschieden. Weit weg wird nicht gerechnet; ab 26 m holt `Schwarmuhr` die Zeit nach, höchstens 40 Schritte je Bild.

**Im Bild** gehört alles zusammen in `modelle/wildgarten/`: `ameisengrund.ts` ist der Grundriss, aus dem Bild und Schwarm lesen, `ameisenerde.ts` zieht daraus Böden und Wände, `ameisenlicht.ts` backt das Licht (das Gold der Krone getrennt, weil es pulsiert), `ameisenbau.ts` richtet ein und bewegt, `ameisentier.ts` zeichnet Ameisen und Lasten, `koenigin.ts` ist die Statue, `ameisenglas.ts` alles Durchsichtige, `baumraum.ts` der Raum im Baum samt Harz.

- **Ein Fenster ohne Loch im Rasen:** Die Stadt wird als Allererstes gezeichnet, danach legt ein unsichtbarer Deckel (`harzdeckel`) 4 mm über dem Rasen die Tiefe darüber. Was später dort kommt, bleibt verdeckt. Deshalb gilt auch das Durchscheinende der Stadt für three.js als deckend (`MISCHT`): Sonst käme es erst nach dem Deckel an die Reihe und fehlte.
- **Die Wand des Raums schaut nur nach innen.** Von draußen ist sie nicht da; den Stamm davor zeichnet die Landschaft und nimmt ihn weg, wenn er vor der Figur steht.
- **Örtlich** ist die Mitte des Harzes 0, seine Oberseite y = 0, und +z zeigt zum Loch (`insBau`).
- **Last:** 29 Zeichenaufrufe und 193.000 Dreiecke, auf „niedrig“ 124.000. `ameisenstadt.test.ts` hält die Grenze und sucht, was flackert.

**Draußen** führt eine Ameisenstraße (`ameisenstrasse.ts`) aus Ritzen im Stamm die Rinde hinunter, auf Zweigen über die Steine im Fluss und auf dem umgestürzten Stamm zu Kekskrümeln, eine kürzere zu einer Himbeere. Hin laufen sie leer, zurück mit Blattstücken wie Segeln. Steht ein Mensch im Weg, fließt die Straße um ihn herum und schließt sich wieder (`weicheAus`).

**Zu hören** ist am Harz leises Krabbeln und Surren, bei Alarm schneller, dazu ein Glöckchen (`klang/ameisenklang.ts`), alles aus vorhandenen Klängen.

### Spuren

- **Jeder Tritt bleibt stehen**, überall im Haus, in der Farbe dessen, der lief: 40 s lang, blasser gegen Ende. Zu dritt wird es schnell
  bunt; das ist so gedacht. Springen lässt Lücken; unter dem Boden und auf Möbeln bleibt nichts zurück.
- Im **Schnee** (vor dem Kühlschrank in der Küche und um die Schneekugel im Schlafzimmer) und 16 Tritte lang nach einer **Lache**
  (umgekippte Schuhcreme, Mehl) sind sie kräftiger und halten 80 s.
- Das Alien sieht sie wie alles andere nur im Licht seiner Hand. Der Blaue hinterlässt ein helleres Blau als seine Jacke, sonst
  verschwände er auf dem blauen Teppich.
- Aus der Badewanne oder der Pfütze davor bleiben fünf **nasse** Abdrücke, siehe „Das Badezimmer“.
- Aus der Farbe vom großen Eimer in der Garage bleiben 18 **bunte** Tritte, 30 s lang, siehe „Die Garage“.
- Platz ist für 360 Abdrücke, danach überschreibt der neue den ältesten.

### Alien

- **Durch alle Wände, als Geist.** Die Hand fährt geradeaus dorthin, wohin der Finger zeigt, auch in ein anderes Zimmer und in den Garten; Türen braucht sie nicht. Solange sie
  in einer Wand oder im Kleiderschrank steckt (`bremst`), ist sie langsamer (`ALIEN.geistern`, 42 %): Eine Mauer kostet gut 0,3 s, eine Tür nichts. Sehen, greifen,
  schlagen und reparieren kann sie weiterhin nur, wovon sie keine Mauer trennt. Der Körper kommt nach: durch die Tür, wenn das kaum länger ist, sonst selbst als
  Geist geradeaus hindurch. Das sehen und hören alle: Es wird hellblau und durchscheinend, auf beiden Seiten der Wand laufen Ringe auseinander, und es heult.
- **Sehen.** Einen Lichtkreis von 9,5 m um seine Hand, sonst ist das Haus dunkel; durch Mauern reicht er nicht, durch Türen schon, und hinter hohen Möbeln liegt ein Schatten (siehe „Deckung“). Nur
  darin gibt es für es Menschen, Spuren und den Stand eines Ausgangs. Die Übersicht zeigt das ganze Haus, aber nicht mehr Licht.
- **Horchen.** Eine Fähigkeit mit eigenem Knopf und 14 s Pause (bei 8 s standen die Menschen mehr still, als sie liefen): Es klopft auf den Boden, **eine** kleine Welle läuft voraus und findet niemanden, 0,52 s später kommt die große **Schallwelle**,
  durchs ganze Haus, auch durch Mauern, 24 m in der Sekunde. Sie verrät, wer sich in dem Augenblick bewegt oder an etwas arbeitet, in dem sie bei ihm ankommt, und nur die
  Stelle, an der er da war: im Bild als Ringe auf dem Boden, sonst als Gesicht mit Pfeil am Rand, jeweils in seiner Farbe, 3 s lang.
  - **Dagegen hilft:** stillhalten, schleichen (bis 2,7 von 4,8 m/s), in einem Versteck stecken, im Mauseloch sein. **Unter dem Boden hilft nichts:** Dort spürt es jeden, auch wer
    stillhält. In den Rohren umgekehrt: Wer stillhält, ist sicher, aber auch Schleichen dröhnt. Auch wer in der Luft ist, wird gehört.
  - **Arbeit hört es immer** (`amWerk` in `jagd/horchen.ts`): Wer an einem Kästchen oder einem Ausgang sitzt, wird gefunden, auch wenn er gerade nichts antippt. Da hilft nur,
    abzubrechen und stillzuhalten; was schon geknackt ist, bleibt. Bei einer Sabotage ist man 3 s lang zu hören, auch wer danach stillhält.
    Computergegner brechen deshalb ab, kurz bevor die Welle da ist, und machen danach weiter.
  - **Die Menschen sehen und hören die Wellen kommen.** Erst steht da, dass es horcht, höchstens 1,1 s vor der großen „Stehen bleiben!“, groß und am
    ganzen Bildrand: rot, solange man sich rührt, grün, sobald man steht. Wer gerade arbeitet, liest sofort „Abbrechen und stillhalten!“, und der Knopf dafür drängt. Danach steht da, ob es gut ging. 0,2 s verzeiht das Spiel für Leitung und Daumen.
  - Sonst erfährt das Alien über niemanden etwas, den es nicht sieht, außer in den 2 s nach einem Ausbruch. Dauerhafte Pfeile gibt es nirgends mehr: Vor ihnen war niemand versteckt.
- **Greifen: der Fangkreis.** Um die Hand liegt am Boden ein Kreis von 1,9 m Halbmesser (`ALIEN.griffWeite`). Er zeigt genau, wen die Hand bekommt: **Wer beim Zupacken darin steht und nicht versteckt ist, ist
  gefangen**, bei mehreren der Nächste an der Mitte. Gezeichnet und gerechnet wird mit derselben Zahl; wer sie anders zeichnet, lässt das Spiel lügen.
  - Einmal tippen genügt. Ist jemand schon im Kreis, bleibt er liegen, wo er ist; sonst schießt die Hand dorthin, wohin getippt wurde, einem Menschen hinterher. Dann kommt sie in **0,2 s** herunter (`ALIEN.anlauf`).
  - **Die Menschen sehen den Kreis auch**, vom Tippen bis zum Zupacken (`alien.greift` in der Sicht). Wer am Rand steht oder vor der Hand wegrennt, kommt noch hinaus; wer stehen bleibt oder unter der Mitte steckt, nicht.
    Bis 29.12.2026 holte sie 0,45 s aus und zielte dorthin, wo jemand gleich wäre: Das sah aus, als finge sie Leute außerhalb des Kreises.
  - Daneben kostet 1,1 s. Steht dort niemand, aber ein Ding, hebt oder weht sie das. An der Hecke dauert es 0,95 s, siehe Klettern.
- **Faustschlag.** Nach 0,45 s Ausholen kracht die Faust dort auf den Boden, wo die Hand ist. Die Welle wirft alle im Umkreis von 5,5 m
  um, auch wer im Versteck sitzt, aber nicht durch Mauern. Wer liegt, liegt gut eine Sekunde; die Hand greift schon nach 0,4 s wieder.
  Der nächste Schlag geht erst nach 9 s.
  - **Auf ein Loch im Boden** (`SCHLAG.loch`, seit 31.12.2026): Trifft sie höchstens 1,6 m neben die Mitte, fährt der Druck hinunter. Wer direkt darunter steht (1,4 m) oder gerade hindurchklettert, fliegt oben heraus, liegt
    2,6 s und lässt sich greifen. Wer bis 5 m weit im selben Gang steht, prallt gegen die Erdwand, bleibt unten kurz liegen und sieht Sterne; davon erfährt das Alien nichts. Hört ein Computergegner beim Horchen jemanden nah an
    einem Loch, haut er dort zu.
- **Was sie tut, bindet sie an eine Stelle, den Spieler nicht.** Holt die Hand aus oder packt sie zu, liegt sie so lange fest. Wer dabei weiterlenkt, sieht einen **zweiten Kreis**: gestrichelt,
  mit einem gelben Punkt und einer Spur aus Punkten zeigt er, wohin sie danach geht, und läuft sofort mit dem Stick oder dem Finger mit. Danach gleitet sie dort in einem Zug hinüber.
- **Werfen.** Trägt die Hand jemanden, heißt der Schlag-Knopf „Werfen“ (`WURF`): Er fliegt auf den nächsten anderen zu, den das Alien im
  Umkreis von 9 m sieht, sonst dorthin, wohin die Hand gerade läuft oder, wenn sie steht, zuletzt lief. Er liegt 7 s ab dem Abwurf, und schnelles Tippen kürzt das (siehe „Aufstehen“); wen er im Flug streift, liegt so lange wie
  nach dem Faustschlag. So hält es am Ausgang mehrere zugleich auf. Dafür ist die Hand leer, und wer nicht gleich wieder gepackt wird, ist frei.
  Packt es ihn binnen 8 s wieder, zählt sein Zappeln weiter. Der Computergegner wirft nur nach jemandem, der schon durch den Garten rennt, und **wen er
  geschleudert hat, lässt er liegen, bis der wieder steht** (`warf` in `bots/alien.ts`): Sonst schwebte die Hand über ihm, bis sie wieder greifen darf, und bei 7 s hätte er nie eine Wahl.
- **In den Schuhkarton werfen.** Liegt der Karton in Wurfrichtung und höchstens 8 m weg, fliegt der Getragene im Bogen über den Rand und landet darin: Das zählt wie dort abgestellt. Der Knopf ist dann gelb und heißt
  „Rein!“. Ein Wurf knapp daneben (bis 1,2 m) geht auch noch hinein. Er hat Vorrang vor dem nächsten Menschen im Umkreis. Ob es klappt, rechnet `wurfplatz` in `tun.ts`, für Kern und Knopf dieselbe Funktion; Zahlen in `WURF.karton`.
- **Aufstehen: schnell tippen.** Wen das Alien geschleudert hat, dessen Knopf heißt „Aufstehen“ und pocht viermal je Sekunde. Jeder Druck spart 0,2 s, bis er bestenfalls **4 s nach dem Abwurf** steht
  (`WURF.aufrappeln`): 15 Drücke, knapp vier je Sekunde. Zwei in weniger als 0,07 s zählen als einer. Nach dem Faustschlag und wer nur mitgerissen wurde (gut eine Sekunde) gibt es das nicht.
  - **Eine Rechnung für alle**: `rappleAuf` in `jagd/bewegung.ts`. Der Druck reist als `{ art: 'zappeln', um }` wie der in der Hand, mit der Uhr des Geräts; so zählt jeder, auch wenn die Leitung mehrere bündelt. Die
    Vorhersage kürzt sofort (`rapple` in `jagd/vorhersage.ts`) und wendet auf jeden neuen Stand vom Server die Drücke noch einmal an, die er noch nicht kennt. Wer bei `um` schwindelt, steht trotzdem nie vor den 4 s,
    und springt die Uhr des Geräts einmal zurück, zählen seine Drücke weiter.
  - **Was man sieht**: Der Ring um den Knopf füllt sich mit jedem Druck, der Knopf zuckt, und die Figur stemmt sich ein Stück hoch; lässt man nach, sackt sie zurück; ist alles gespart, bleibt sie oben, bis sie steht. Das sehen auch alle anderen, denn die Figur liest es
    allein daran ab, dass die Restzeit ruckweise fällt (`Aufrappeln` in `modelle/mensch/aufprall.ts`), und die Sterne um den Kopf werden entsprechend schneller weniger.
  - Computergegner treffen je nach Stärke 45, 65 oder 90 % der Drücke (`rappelt` in `bots/werte.ts`): leicht liegen sie rund 5,6 s, mittel 5,2 s, schwer 4,6 s.
  - Zum Ansehen: `runde.html?lage=wurf&tippt=5`, mit `rolle=alien` aus seiner Sicht, ohne `tippt` bleibt er die vollen 7 s liegen.
- **Zerstörung.** Was die Faust direkt trifft (bis 1,1 m daneben), geht kaputt und bleibt es bis zum Ende der Runde: jedes Ding, in dem man sich verstecken kann. Im Boden bleibt eine Delle mit Rissen.
  Möbel und Schuhkarton halten.
- **Die Hand** schafft 9,4 m/s, knapp doppelt so viel wie ein Mensch. Schneller (bis 28.12.2026 waren es 13, bis 30.12.2026 10,4) war sie in einem Zimmer überall zugleich.
- **Tragen und zappeln.** Wer in der Hand hängt, wird zum Schuhkarton gebracht, höchstens 12 s lang; dann wird die Hand von allein müde. Freizappeln geht im Takt (`TRAGEN`), und **jeder Takt ist
  anders lang**: 0,55 bis 1,1 s, dazwischen etwa jeder fünfte schnell, 0,4 bis 0,48 s. Die letzten 40 % eines Taktes ist der Knopf grün, und ein Druck darin zählt. In einem schnellen Takt wird es also früher und kürzer grün, aber nie unter 0,16 s.
  **Sechs Treffer machen frei**; wer keinen Takt danebenliegt, ist im Mittel nach 4,3 s frei, neun von zehn Malen nach 3,7 bis 5 s.
  - **Warum ungleich:** Bis 31.12.2026 wurde der Knopf genau alle 0,75 s grün, und nach zwei Takten konnte man blind weitertippen (davor vier Treffer im Takt von 1,5 s, das fühlte sich nach Warten an). Die Zahlen sind so gewählt, dass es im Mittel gleich lang dauert.
    Der erste Takt ist nie schnell, zwei schnelle folgen nie aufeinander, und zwei Takte hintereinander sind immer mindestens 0,1 s verschieden. Klettern, Leiter und Aufrappeln bleiben gleichmäßig.
  - **Eine Rechnung für alle:** Die Längen folgen allein aus der Figur und dem Augenblick, in dem sie gepackt wurde (`zappellaengen` in `jagd/tun.ts`). Server, Gerät und Zuschauer kommen so auf denselben Takt, und in der Sicht steht nichts Neues.
  - **Man sieht es kommen:** Die Figur zieht sich zusammen, solange der Knopf noch nicht grün ist, und streckt sich mit einem Ruck, sobald er es wird, im schnellen Takt entsprechend schneller (`modelle/strampeln.ts`). Die Hand des Alien gibt dabei nach.
  - **Computergegner treffen nicht immer** (`zappelt` in `bots/werte.ts`): mittel rund 85 % der langen Takte und 55 % der schnellen; daneben drücken sie mal zu früh, mal zu spät. In der Übung sind die ersten drei Takte ruhig.

  In jedem Takt zählt nur ein Druck, wildes Tippen bringt nichts. Derselbe Ring wie beim Klettern zieht sich um den Knopf zusammen. Von den Ecken des Hauses
  bis zum Schuhkarton braucht die Hand 3 bis 6 s, aus dem Garten bis 9 s: Aus drei Vierteln des Hauses schafft sie es auch gegen den, der keinen Takt danebenliegt; aus den hinteren Ecken oder wenn das Alien trödelt, kommt so einer frei.
  **Ging es daneben**, steht beim Zappeln, Klettern und auf der Leiter groß „Zu früh!“ oder „Zu spät!“ über dem Knopf (`Zug.patzer`, `Knoepfe.tsx`). Derselbe Ruf steht in
  jedem Knackspiel und jedem Minispiel, in dem etwas danebengehen kann (`oberflaeche/Patzer.tsx`): ein Wort, dazu wackelt es und brummt kurz.
  Beide sehen es: Um den Knopf füllen sich sechs Stücke, beim Menschen wie beim Alien, und bei jedem Treffer reißt es an der Hand, das Bild ruckt. Ab der Hälfte warnt das Alien ein Hinweis. Entwischt jemand, greift die Hand 1,2 s nicht. Hinein fällt man in die Mitte, unten, wo der Weg hinaus von vorn beginnt.

### An der Wand kleben

- **Wirft das Alien jemanden gegen eine Wand, bleibt er 3 s daran kleben**, betäubt und mit dem Rücken in einer Delle, die seine Form hat. Danach kippt er 1,2 s lang nach vorn herunter und
  liegt höchstens 1,6 s auf dem Bauch; mit schnellem Drücken sind es 0,6 s (`WURF.klebt`, `loest`, `danach`, `spart` in `werte.ts`, die Regeln in `jagd/wandkleben.ts`). Hängend hilft kein Knopf.
- **Nur der Wurf aus der Hand klebt**, im Flug, mit mindestens 6 m/s in die Wand hinein (`klebtAb`). Der Faustschlag, ein Sturz und das Auto werfen um wie immer.
- **Wände sind Zimmerwände, Garagenwände und außen die Pappwände des Kartons.** An Türen und ihren Rahmen, Fenstern, Klappen, Glas und Möbeln prallt er ab wie bisher, ebenso wo davor kein freier
  Boden ist oder ein Loch. Von allen Treffern auf irgendetwas Senkrechtes klebt deshalb knapp die Hälfte. Er hängt zwischen 0,7 und 1,9 m über dem Boden, dort sehen ihn beide Seiten.
- **Greifen darf ihn das Alien wie einen Liegenden.** Ein Faustschlag daneben holt ihn nicht herunter, und stellt es ihm etwas unter die Füße, fällt er davor zu Boden.
- **Die Dellen bleiben bis zum Ende der Runde**, die letzten sechs (`Welt.dellen`). Im Bild ist es ein fester Vorrat und ein Zeichenaufruf (`modelle/dellen.ts`): an der Mauer Putz und Risse, an der
  Pappe Knicke.
- **Wer klebt, sieht sich selbst**: Die Kamera fliegt vor ihn in den Raum und schaut auf die Wand zurück (`wandkamera.ts`), folgt ihm hinunter und ist zurück, ehe er aufstehen kann. Den Platz sucht sie
  einmal beim Einschlag, nie hinter einem Möbel; in engen Ecken geht sie näher heran und das Bild weiter auf. Bei weniger Bewegung springt sie dorthin, statt zu fliegen.
- **Für das Alien sind die Wände abgeschnitten.** Solange jemand hängt, schießt hinter ihm ein ausgezacktes Stück Wand hoch, sonst schwebte er. Hängt er auf der abgewandten Seite, ist es bis auf den
  Rand und ein paar Striche durchsichtig.
- Über die Leitung geht nur `klebt` mit dem Ort der Delle, solange er noch nicht steht, dazu die Ereignisse `klebt` und `pelltAb`.
- Probe: `runde.html?lage=klebt&wand=kueche|flur|garage|karton`, mit `fremd=1` für den, der danebensteht.

### Zwei Aliens

Das zweite ist grün, sonst können beide dasselbe. Sie sind ein Team und gewinnen oder verlieren zusammen.

- **Jedes für sich:** Hand, Licht, Faust, alle Pausen und das Spiel, an dem es gerade repariert. Wen das eine in der Hand hat, den bekommt das andere nicht, und was das eine in seinem Licht sieht, sieht das andere
  nicht. Ein Mensch steht hinter einem Schrank erst gedeckt, wenn er es vor beiden Händen ist.
- **Zusammen:** das Haus mit allem, was darin kaputtgeht. Eine Panne stört beide, eines repariert sie, das andere jagt weiter; vor derselben hocken nie beide. Beim Anpfiff repariert jedes etwas anderes, so bleibt der Vorsprung
  derselbe. Neues geht erst kaputt, wenn niemand mehr repariert.
- **Horchen:** Jedes klopft für sich, was die Welle findet, erfahren beide. Dafür wartet jedes danach 1,7-mal so lange (`HORCHEN.zuZweit`), sonst stünden die Menschen doppelt so oft still. Laufen zwei Wellen zugleich, warnt das Spiel vor der dringenderen.
- **Computergegner** teilen sich auf: Wen das andere näher hat, den überlassen sie ihm, auf der Runde halten sie Abstand, und das Kaputte nimmt, wer näher daran ist (`ueberlaesst`, `verteilt`, `wartetAufAnderes` in `bots/werte.ts`).
- **Auf dem Treppchen** stehen beide zusammen auf einer Stufe, daneben hat jedes seine eigene Karte. Eines bekommt „Meiste Fänge“, das andere „Schnellster Fang“.
- **Im Code:** `welt.aliens` sind alle, `welt.alien` ist das, für das gerade gerechnet wird (`alsAlien` in `welt.ts`): Die Teile `pflicht`, `schlag`, `alienHand`, `fangen` und `horchen` laufen je Alien einmal, mit eigenen Merkern und eigenem
  Zufall. Wer eine Regel für alle schreibt, geht über `welt.aliens`. In der Sicht ist `alien` beim Alien es selbst und bei den Menschen das erste, `weitere` sind die übrigen; `aliensIn(sicht)` gibt alle. Ereignisse tragen ab zwei Aliens dessen Nummer (`alien`).
  Mit nur einem Alien rechnet das Spiel Takt für Takt dasselbe wie vorher.

### Ausgänge wieder zumachen

Ist ein Ausgang aufgebrochen, ist er nicht für immer offen: Das Alien kann ihn wieder zumachen, mit der Waffe, die nur zu diesem Ausgang gehört. Regeln in `jagd/waffen.ts`, Zahlen in `WAFFE`, Orte in `WAFFENPLAETZE` und `STATIONEN` (`arena.ts`).

- **Sie erscheint, sobald er aufgeht**, und zwar am anderen Ende des Hauses: je Ausgang ein fester, freier Platz, dessen Weg zum Ausgang mindestens 40 m lang oder nah am längsten möglichen ist (`jagd-waffen.test.ts` rechnet das nach). Sind mehrere Ausgänge
  offen, liegen mehrere da. Sie leuchtet in der Farbe ihres Ausgangs.
- **Aufheben wie ein Ding**, tragen und ablegen auch. Mit ihr in der Hand kann das Alien niemanden greifen, nicht zuschlagen, und die Hand ist drei Zehntel langsamer (`WAFFE.tempo`). Abgelegt bleibt sie liegen, wo sie hinfiel, und bei zwei Aliens darf sie auch das andere nehmen;
  tragen kann sie immer nur eines.
- **Vor dem passenden Ausgang** (3,4 m) heißt der große Knopf „Zumachen“, in seiner Farbe. Vor einem falschen offenen steht dort grau „Falsch“, und es geschieht nichts. Abgelegt wird dort mit dem kleinen Knopf daneben, der sonst „Schlag“ heißt.
- **Dann schießt man**, siehe unten. Schneller als in 2,5 s ist keiner zu, nach 12 s auf jeden Fall. Geht das Alien vorher weg, bleibt der Ausgang offen und die Waffe in der Hand. Solange es zielt, ist es weg wie beim Reparieren: Es greift niemanden und sieht niemanden.
- **Die Menschen verlieren nichts.** Schlüssel und Werkzeug haben sie noch, der Ausgang bleibt bekannt und behält seine Farbe. Sie setzen das Werkzeug neu an und knacken wieder, aber zwei Riegel weniger als vorher, mindestens einen (`WAFFE.morsch`): Er ist schon einmal
  aufgegangen. Sobald das Alien zielt, lesen sie „Schnell durch!“ und sehen den Strahl; hindurch kommt man, bis er zu ist.
- **Niemand wird eingeklemmt.** Wer schon im Ausgang steckt oder draußen ist, kommt weiter; so lange bleibt der Ausgang auch im Bild offen (`nochOffen` in `jagd/waffenlage.ts`). Hinein kommt danach niemand mehr.
- **Danach ist die Waffe verbraucht.** Geht derselbe Ausgang noch einmal auf, liegt nach frühestens 20 s wieder eine da.
- **Ihre Spur bleibt am Ausgang kleben**, bis er wieder aufgeht (`geflickt`, `modelle/waffenspur.ts`): Bleche an der Klappe, Eis am Fenster, Nägel auf der Luke, Pömpel auf dem Klodeckel. Nur der gegrabene Gang braucht keine, der ist danach ein Haufen Erde.
- **Wer was erfährt.** Das Alien liest „Ausgang offen. Hol die Waffe!“, ein großes Zeichen in der Ausgangsfarbe führt zu ihr und danach, wenn es sie trägt, zum Ausgang; in der Übersicht steht es an derselben Stelle.
  Ist die Hand dort, verschwindet es, damit es die Waffe nicht verdeckt. Die Menschen bekommen eine liegende Waffe nur geschickt, wenn sie im selben Zimmer sind (`sicht.ts`), und nie ein Zeichen dorthin; die in der Hand sieht man wie die Hand selbst.
- **Ein Ausgang ohne Eintrag in `WAFFE_FUER` bleibt offen.** So darf ein neuer Fluchtweg dazukommen, der sich nicht schließen lässt, ohne dass hier etwas fehlt.
- **Der Weg durch die Luft** hat die Kaugummikanone. Sie erscheint erst, wenn das Loch da ist und das Seil hängt: Vorher kommt dort niemand hinaus. Zugemacht wird nur das Loch, der Käfig bleibt offen, und wer in der Luft ist, den fängt auch sie nicht ab. Auf der Karte klebt dann ein rosa Klecks am Rolltor.
  Menschliche Computergegner, die hinaufwollten, schießen den Kaugummi weg oder nehmen einen anderen Ausgang; wer schon oben steht, fliegt nach ein paar Sekunden dafür hinunter (`GUMMIGEDULD` in `bots/flieger.ts`).
- **Computergegner** holen sie nicht immer (`WAFFENBOT` in `bots/werte.ts`): nur wenn niemand zum Greifen nah ist und der Weg lohnt, mittel in zwei von drei Fällen. Wie gern und wie weit sie dafür laufen, gehört zu ihrem Wesen (`riegelt` in `bots/wesen.ts`). Kommt jemand der vollen Hand zu nah oder rennt schon einer durch den Garten, lassen sie sie fallen. Zum
  Zielen brauchen sie 5 bis 8 s und schießen auch daneben. Die Menschen brechen denselben Ausgang wieder auf oder nehmen einen anderen, je nachdem, was näher ist.
- **Ausgleich** (31.12.2026, Bots gegen Bots, jede Runde zweimal: einmal holt kein Bot je eine Waffe, einmal schon): Menschen 48 → 51 %, unentschieden 26 → 24 %, Alien 26 → 25 %, also 2,5 ± 3 Punkte zugunsten der Menschen aus 80 Paaren. Es liegt am Weg: Wer eine Waffe holt, jagt so
  lange nicht. Gedreht wird an `WAFFENBOT.nutzt` und `laesst` für die Bots, an `WAFFE.tempo` und `morsch` für alle.

**Vierzehn Waffen, eine Bedienung** (`spiele/waffen/` im Kern, `minispiele/Waffe.tsx` und `werkfeld/waffen/` im Client). Das Fadenkreuz folgt dem Finger, der Maus oder dem Stick, Loslassen (A, Leertaste) schießt; ein Strahl brennt, solange man hält. Gespielt wird wie bei den
Pannen in der Welt am echten Ausgang, mit demselben Flug dorthin, derselben Leiste und denselben Regeln für Züge und Leitung. Grün wird das Fadenkreuz, wenn ein Schuss jetzt träfe, und solange noch niemand etwas tat, macht eine Hand es vor.
Ein Strahl datiert seine Züge einen Takt zurück (`Waffe.tsx`): Der Server steht immer auf seinem letzten Takt und kürzt, was danach liegt; sonst wäre bei kurzer Leitung auf dem Gerät schon zu, was dort noch ein Haar offen ist.

| Waffe | Ausgang | Aufgabe | Fehler |
| --- | --- | --- | --- |
| `magnet` Magnetkanone | Katzenklappe | drei Metallplatten pendeln am Strahl, jede hängt anders schief: gegenhalten und loslassen, wenn sie vor der Klappe ist | daneben |
| `frost` Froststrahler | Fenster im Flur | die Scheibe in Bahnen zufrieren; der Strahl läuft dem Finger nur gemächlich nach | gibt es nicht, aber nach 7 s taut es |
| `nagler` Plasma-Nagler | Bodenluke | vier Ecken des Deckels nageln, der auf dem Loch schwankt; mit jedem Nagel weniger | daneben |
| `schweiss` Schweißstrahler | Lüftungsgitter | der krummen Naht folgen; der Brenner fährt von allein, man führt ihn auf und ab | viel zu weit neben der Naht |
| `schaum` Schaumkanone | Mauseloch | fünf Ritzen, die nacheinander aufbrechen, die großen brauchen zwei Kleckse | auf Stein |
| `netz` Netzwerfer | Oberlicht | vier Haken über Kreuz treffen; der Faden fliegt im Bogen, und der Wind treibt ihn ab | daneben |
| `pfropfen` Pfropfenschießer | Abfluss | drei Pfropfen gegen das Wasser, dessen Richtung sich langsam dreht; man hält dagegen vor | weggespült |
| `schwerkraft` Schwerkraftkanone | gegrabener Gang | vier Erdbrocken fangen, die um das Loch kreisen, und darüber loslassen | gibt es nicht, der Brocken schwebt zurück |
| `kaugummi` Kaugummikanone | Loch im Rolltor | drei Risse im Blech, jeder anders groß: Halten bläst die Blase auf, loslassen, wenn sie so groß ist wie der Riss | zu klein fällt durch, zu groß platzt sie, wer gar nicht loslässt, dem auch |
| `harpune` Pömpelharpune | Klo | drei Saugnäpfe auf den Deckel, den der Strudel hochwirft: Der Schuss ist 0,35 s unterwegs, also schießt man, sobald er fällt; jeder Treffer hält ihn ein Stück fest | ins Wasser oder daneben |
| `harz` Harzspritze | Eichhörnchen | vier Kleckse um das Astloch, einer nach dem anderen; frisches Harz leckt das Eichhörnchen ab, also wartet man, bis es drinnen ist | daneben oder abgeleckt |
| `dornen` Dornenwerfer | Schneise vom Mäher | eine Ranke Samen für Samen hinüberwachsen lassen, jeder in Reichweite ihrer Spitze und um die Glut herum | zu weit weg oder verbrannt |
| `biber` Stammkanone | Damm | drei Reihen Äste mit einer Lücke, die im Wasser hin und her treibt; der Stamm braucht eine Weile, also zielt man vor | neben der Lücke |
| `algen` Algenwerfer | Filter im Aquarium | drei Schlitze, unter jedem steigen Blasen auf: Trifft die Spore eine Blase, fährt sie darin hinauf und wächst oben fest; die Strömung schiebt jeden Schuss zur Seite, einmal links, einmal rechts | an der Blase vorbeigetrieben, am Schlitz weggeblasen |
| `faden` Nähkanone | Wurmloch | fünf Ösen kreisen am Rand, geschossen wird immer in die übernächste, die leuchtet; die Nadel braucht 0,35 s, also zielt man vor | in den Strudel |

Ein geübter Finger braucht 2,5 bis 3,7 s. **Eine neue Waffe** braucht: ihre Art in `typen.ts`, Einträge in `WAFFE_FUER`, `WAFFENPLAETZE` und `STATIONEN`, Zahlen in `WAFFENSPIEL`, ein Spiel in `spiele/waffen/`, eine Form in `modelle/waffenform.ts`, wenn sie etwas zurücklässt, eine Spur in `modelle/waffenspur.ts`, einen `Waffenbau` in
`werkfeld/waffen/`, eine Station in `werkfeld/lage.ts` und ihre Texte in `i18n`. Die Tests gehen die Listen durch und sagen, was fehlt.

### Karte und Wegpunkt

Damit Menschen sich in vier Zimmern zurechtfinden: Oben rechts liegt eine kleine **Karte** (Antippen macht sie groß; groß trägt sie ein Kreuz in der Ecke, und jeder Tipp macht sie wieder klein) mit Zimmern, Kästchen, die
noch zu sind, entdeckten Werkzeugen und freigeschalteten Ausgängen, beide in der Farbe des Ausgangs (heller Rand, wenn nichts mehr fehlt), Mitspielern, dem Schuhkarton, den Gängen im Kleiderschrank, den Stellen zum Sabotieren (Blitz) und immer den Tunneln samt ihren Löchern, jedes Netz in seiner Farbe, und den Rohren, gestrichelt in Türkis (`Rohrplan` in `Minikarte.tsx`, `ROHRFARBE`); groß oder unter dem Boden und in den Rohren sind sie kräftiger gezeichnet;
im Garten rückt sie weg, bis die Tore darauf sind. Über der nächsten Stelle, zu der man muss, schwebt ein
**Zeichen** mit den Metern bis zum Ziel. Es führt von Tür zu Tür zum nächsten Kästchen. Sind genug Schlüssel da, führt es zu einem Ausgang, an dem nichts mehr fehlt, sonst zu einem Werkzeug, das daliegt, sonst zu einem
Ausgang, vor dem noch niemand stand; im Garten zum Tor, unter dem Boden zum günstigsten Loch, in den Rohren um die Ecken zur günstigsten Öffnung (`rohrweg`). Wo ein Werkzeug liegt, das noch keiner gesehen hat, sagt es nicht. Es klebt am
Bildrand, wenn man woanders hinsieht. Beides verrät nichts über das Alien, und das Alien hat beides nicht.

**Kleine Pfeile in der Farbe des Ausgangs** zeigen beiden Rollen, wo es hinausgeht: den Menschen zu jedem freigeschalteten Ausgang, dem Alien zu jedem, der geht, etwas blasser, solange Schlüssel oder Werkzeug fehlen, pulsierend,
wenn er offen ist. Den Menschen zeigen runde Pfeile in derselben Farbe dazu jedes entdeckte Werkzeug. Ist jemand im Garten, zeigen sie auf die Tore. Wohin schon das Zeichen führt, zeigt kein zweiter Pfeil.
**Trägt das Alien jemanden,** zeigt stattdessen ein goldenes Zeichen zum Schuhkarton; die Pfeile zu den Ausgängen sind so lange weg.

## Pannen

Im Haus des Alien geht hin und wieder etwas kaputt und stört **nur das Alien**, die Menschen nie. Es darf bleiben und damit weiterspielen. Heil
wird es erst, wenn es **selbst hinläuft**, dort den großen Knopf drückt und ein Minispiel schafft. Solange ist es weg: Die Menschen haben freie Bahn. Jedes Spiel hat
seinen festen Ort im Haus, das Rohr in der Küche, den Lichtschalter im Schlafzimmer, den Motor in der Garage; ein rotes Zeichen zeigt die Richtung, und steht die Hand davor
(3,2 m), wird es grün. Die Kamera fliegt dorthin, und das Spiel geht aus dem kaputten Ding heraus auf (siehe „Der Flug zum Kaputten“). Danach muss es alle neu suchen. Regeln in `jagd/pflicht.ts`, Zahlen in `PANNE` und `WEG`, die Orte in `STATIONEN` (`arena.ts`).

| Störung | Spiele | Was es das Alien kostet |
| --- | --- | --- |
| `dunkel` | `kabel` (das Licht ist aus), `lampe` (Sicherungen durch), `schalter` (jemand hat das Licht ausgemacht) | halber Lichtkreis; die Menschen sehen so gut wie vorher |
| `spurlos` | `suppe` (alles voller Rauch), `rohr` (Rohrbruch, alles nass) | keine Spuren am Boden, bei Rauch dazu drei Viertel des Lichtkreises |
| `taub` | `kessel` (er pfeift ohne Ende), `teller` (es klirrt), `fernseher` (er plärrt), `motor` (er dröhnt), `heizung` (sie hämmert in allen Rohren) | es kann nicht horchen; bei Fernseher und Motor überhört es dazu jeden Krachmacher |
| `zaeh` | `fliege` (sie kitzelt), `muell` (klebt an den Fingern) | jede Pause der Hand dauert 1,6-mal so lange |
| `langsam` | `socken` (nasse, kalte Füße), `katze` (hängt am Bein), `wanne` (sie läuft über, alles ist glitschig), `planet` (Inkursion: die Zeit hakt) | nur noch 68 % so schnell |
| `faustlos` | `buecher` (das Regal wackelt) | es kann nicht schlagen |

- Siebzehn Spiele, aber nur sechs Störungen: Sonst müsste man für jedes eine neue Regel lernen. Es ist nie zweierlei auf einmal kaputt, und
  ein Spiel kommt erst wieder, wenn fünf andere dran waren. Das Licht geht in jeder Runde als Erstes oder Zweites aus.
- Beim Anpfiff repariert es schon etwas (nie das Licht): erst der Flug dorthin, dann 8 bis 12 s das Spiel. Das ist der Vorsprung, um aus dem Schuhkarton und ins erste Versteck zu kommen.
- **Ab und zu.** Von allein kommt die erste Panne 30 bis 40 s nach seiner ersten Rückkehr, jede weitere 65 bis 85 s nach der letzten Reparatur, auch nach der einer Sabotage. In den
  letzten 30 s geht nichts mehr kaputt. Wer das Alien spielt, will jagen: Alle 20 bis 30 s kam es aus den Minispielen kaum heraus, alle zwei Minuten merkte man kaum etwas davon.

**Sabotagen** (`jagd/streich.ts`, im Code heißen sie Streiche): Sieben Pannen können die Menschen selbst auslösen, zusätzlich zu denen, die von allein kommen, und mit den Dominosteinen locken sie das Alien weg. Über der Stelle schwebt ein
lila Pfeil, solange es geht. Auf der Karte steht dort von Anfang an ein Blitz: grau, solange es noch nicht geht, gelb und größer, sobald es geht, und weg, wenn in dieser Runde nichts mehr
geht (`vorbei` in `streicheAus`). Beim ersten gelben steht einmal da, was er heißt. Das Alien sieht nichts davon.

| Stelle (`STREICHE`) | Was geschieht | Panne |
| --- | --- | --- |
| Aufziehauto, Schlafzimmer | Man zieht es auf und lässt los; es rast über die Rampe und steckt im Lichtschalter | `schalter`, es wird dunkel; das gibt es nur als Sabotage |
| Dominosteine, neben dem Schuhkarton | Man stemmt den kleinsten um; sieben Sekunden später kracht der letzte um, viermal so hoch wie ein Mensch | keine: ein **Köder**, siehe unten |
| Riesenlaser, Küche | Man hängt sich an den Abzug; er lädt, feuert quer durch die Küche und trifft das Rohr unter der Spüle | `rohr`, alles wird nass, und die Spuren sind weg |
| Fernseher, Wohnzimmer | Man klettert auf die Fernsehbank und drückt den roten Knopf; es läuft der Film mit der Untertasse, viel zu laut | `fernseher`, das Alien kann nicht horchen und überhört die Krachmacher; das gibt es nur als Sabotage |
| Motor, im Raumschiff in der Garage | Man klettert durch die Luke hinein und reißt dreimal am Seil; er springt an, außen fliegt die Motorplatte auf, und es raucht | `motor`, wie beim Fernseher: Das Alien hört gar nichts mehr; das gibt es nur als Sabotage |
| Wasserhahn, auf dem Rand der Badewanne | Man dreht ihn auf; die Wanne läuft über, und das Bad wird nass | `wanne`, das Alien ist langsam; das gibt es nur als Sabotage |
| Ventil am Heizkessel, Heizraum | Man dreht das große Rad zu weit auf; der Zeiger steigt ins Rote, das Überdruckventil springt auf, es dampft, und im ganzen Haus hämmern die Rohre | `heizung`, das Alien kann nicht horchen; das gibt es nur als Sabotage |
| Hebel am Sockel des kleinen Planeten, Terrarienraum | Man zieht den Hebel: Im Glaskasten geht ein Portal auf, eine zweite Erde schiebt sich hindurch, beide beschießen sich mit Raketen, stoßen zusammen und stürzen in einen Punkt; übrig bleibt Glut | `planet`, das Alien ist langsam; das gibt es nur als Sabotage |

- **Die Inkursion** hängt mit allem Sichtbaren und Hörbaren an einer Zahl `u`, 0 heil bis 1 zusammengestoßen (`inkursionU` in `jagd/inkursion.ts` des Kerns): ab dem Zug am Hebel läuft sie vorwärts, solange es kaputt ist, bleibt sie 1,
  und beim Zurückdrehen läuft sie rückwärts. Deshalb sehen alle, wie weit das Alien schon ist (`sicht.planet.zurueck`), anders als bei den anderen Spielen: Der Planet steht mitten im Raum. Was bei welchem `u` geschieht, steht einmal in
  `TAKTE` (`modelle/planet/inkursion.ts`); Bild und Ton lesen dieselbe Liste.
  Die Filmuhr (`FILMVERLAUF` in `verlauf.ts`, gespiegelt in `jagd/inkursion.ts` des Kerns) läuft 13,4 s ab dem umgelegten Hebel: Stoß bei 7,8 (ab da ist es kaputt), Implosion bei 11,8. Der Film zeigt erst den Raum, dann nur die
  Scheibe mit den beiden Welten und zuletzt den dunklen Kasten; er lässt sich wegdrücken. Während des Zurückdrehens wird das Haus weiter gezeichnet statt als Standbild gehalten.
- **Die Dominosteine sind ein Köder.** Wer sie anstößt, läuft in die andere Richtung; nach 8 s (`STREICH.ablauf`) fällt der große, und jedes Alien hört dort denselben Lärm wie von einem Krachmacher, mit der groben
  Richtung am Bildrand (`laermt` in `krach.ts`). Es sieht nicht, ob dort jemand ist. Kaputt ist nichts, deshalb geht es vom Anpfiff an, auch neben einer Panne, und sooft man will: 22 s liegen die Steine, dann
  stehen sie in gut 2 s wieder auf (`STREICH.domino`). Dröhnen Fernseher oder Motor oder repariert das Alien, hört es nichts. Bis 30.12.2026 krachte der letzte Stein ins Tellerregal, und das Alien konnte nicht horchen.
- **Hat eine Stelle Pause, sagt es der Knopf.** Wer davorsteht, sieht ihr Bild blass auf dem Sprungknopf und darunter „in 12 s“ mit einem Ring, der sich füllt. Repariert das Alien noch oder ist etwas kaputt, weiß niemand,
  wann es weitergeht: Dann steht dort „Später“. Was in dieser Runde nicht mehr geht, heißt „Benutzt“. Der Knopf springt dabei weiter, das sagt das kleine Zeichen in seiner Ecke. Die Zeit kommt vom Kern (`wieder` in `streicheAus`),
  und nur die Menschen erfahren sie.
- Auto und Laser gehen je Runde nur einmal. Der Fernseher geht dreimal an (`STREICH.fernseher`): Ist er aus, sieht ihm niemand an, dass er schon lief. Der Motor geht zweimal (`STREICH.motor`), denn er ist der weiteste Weg. Der Wasserhahn, die Heizung und der Planet gehen auch zweimal (`STREICH.wanne`, `STREICH.heizung`, `STREICH.planet`). Bereit ist eine dieser sieben Stellen erst, wenn 25 s lang nichts kaputt war und das Alien nicht repariert hat.
- Umsonst ist es nicht: Man ist 3 s laut, und das Alien weiß, wo eben jemand war. Horcht es in dieser Zeit, hat es ihn.
- **Läuft der Fernseher oder der Motor,** warnt er das Alien alle 2,5 s aus seiner Richtung, mit demselben Zeichen wie ein Krachmacher (`KRACH.droehnt`), und zwar jedes, das weiter als 6 m weg ist. Der Motor wird mit
  fünf Steckern wieder still, außen an der offenen Motorplatte. Der Fernseher wird mit einem einzigen Druck auf den roten Knopf. Das ist kein Rätsel, deshalb gelten hier weder die 2,5 s Mindestzeit noch das Horchen zur Belohnung: Nach dem Druck fällt noch das Bild zusammen (`WEG.knopf`, 0,5 s), dann geht es zurück.
- **Der Ablauf** (`STREICH.ablauf`): Bis `los` ist man gebunden und wird an die Maschine geführt. Packt einen das Alien vorher oder wirft es einen um, war nichts, und die Stelle ist
  wieder bereit. Danach läuft alles von allein, und erst bei `trifft` ist etwas kaputt. Bewegung, Klang, Staub und Beben rechnen mit denselben Zeiten (`modelle/sabotage/ablauf.ts`).
- **Der Film** (`sabotagefilm.ts`): Wer auslöst, sieht bis `ende` zu; die Kamera folgt dem Auto oder dem Strahl. Beim Motor steigt sie zwischen den Rippen der Haube hinaus und sieht von draußen zu, wie die Platte auffliegt. Bei den Dominosteinen ist er kurz, denn dort muss man rennen. Alle anderen sehen dasselbe im Haus, aber mit ihrer
  eigenen Kamera. Ab `los` darf man weg: Den Stick loslassen und neu drücken beendet ihn, ebenso ein neuer Druck auf den großen Knopf, mit Finger, Taste, Maus oder
  Controller. Wer nur weiter drückt, bleibt stehen, sonst liefe er blind los. Wen das Alien packt oder umwirft, der hat sein Bild sofort zurück. Bei „weniger Bewegung“ stehen die Einstellungen still, und es wird überblendet.

| Stufe | Dauer | Das Alien | Was gilt |
| --- | --- | --- | --- |
| `geht` | 1,5 s | hockt sich davor, hingelaufen ist es schon; so lange fliegt die Kamera hin, und die Leiste oben geht auf. Auch die Runde beginnt damit | Hände leer (ein Schuh darin wird abgestellt), das Haus ist aus seiner Sicht verschwunden |
| `weg` | 2,5 bis 12 s, beim Anpfiff 8 bis 12 s | spielt das Minispiel | Ist es fertig, kommt es zurück, und die Panne ist behoben. Nach 12 s (`WEG.hoechstens`) gilt jede Aufgabe von selbst als geschafft, nur nicht als schnell: Es soll jagen und nicht festsitzen. Nach 1,5 s kann es mit „Weggehen“ aufhören, dann bleibt die Panne |
| `kommt` | 1,25 s (bis 30.12.2026 1,9 s: Man wartete, statt zu spielen) | dreht sich um: erst das Ergebnis, dann geht die Leiste zu, und die Kamera fliegt zurück | sieht noch nichts |

- Wen es beim Weggehen in der Hand hat, der ist frei (`entwischt`, Grund `losgelassen`). Das zählt nicht als Fang.
- In weniger als 8 s fertig: Beim Zurückkommen kann es sofort horchen, auch wenn die Pause noch liefe.
- Ein Fehler im Minispiel sperrt 0,8 s, auch hier ab dem Fehler und nicht erst, wenn der Server davon erfährt. So lange steht groß da, was es war („Zu früh!“, „Falsche Tonne!“, `RUF` in
  `Minispiel.tsx`). Läuft die Zeit ab, ist es geschafft, also steht dann auch kein Tadel da.

**Der Flug zum Kaputten** (`jagd/anflug.ts`). Zwischen Jagd und Minispiel gibt es keinen Schnitt: Die Kamera fliegt in 1,05 s von genau dort, wo sie im letzten Bild stand, im Bogen über
Mauern und Möbel vor den Gegenstand und steht am Ende so nah davor, dass das Kaputte gerade ganz im Bild ist. Dort wird es repariert, mitten im Haus. Danach ist die Kamera in 0,83 s wieder über der
Hand. Schneller ruckte der Flug (`anflug.test.ts`). Das gilt für alle siebzehn Spiele, auch für das erste beim Anpfiff, und für die vierzehn Waffen.

- **Wann**, sagt allein der Server mit der Stufe; `FLUG` füllt nur `WEG.dauer`. Wer das eine ändert, prüft das andere (`anflug.test.ts`). Kommt die Meldung spät, fliegt sie schneller, und bis sie
  da ist, bleibt die Leiste zu, auch wenn das Spiel schon läuft.
- **Was am Ende im Bild ist**, steht je Spiel in `STATION` (`werkfeld/lage.ts`), quer und hochkant getrennt. Ein neues Spiel braucht dort eine Zeile. Der Test fliegt jede Strecke aus jeder Richtung und in vier Bildformaten ab: kein Sprung, nichts im Weg, und der
  Gegenstand wandert im Bild stetig zur Mitte.
- Die abgeschnittenen Wände wachsen dabei wieder hoch (`Hausmodell.heben`), sonst hinge der Sicherungskasten in der Luft. Das Licht wandert mit, die eigene Hand löst sich auf.
- **Verraten** wird nichts: Solange `pflicht` gesetzt ist, schickt der Server dem Alien keine Menschen, keine Spuren und keine offenen Kästchen (`sicht.ts`).
- Wer „weniger Bewegung“ eingestellt hat, sieht statt des Flugs die alte Ansicht in 0,3 s in die neue übergehen.

**Repariert wird in der Welt** (`jagd/werkfeld/`). Es geht keine Karte auf: Rohre, Stecker, Teller, Socken stehen als Modelle aus derselben Pappe wie das Haus an ihrem Platz, und man fasst sie dort an.
Darüber liegt nur eine schmale Leiste mit Satz, Fortschritt, Zeit und „Weggehen“, dazu der Ruf nach einem Fehler. Die anderen sehen weiter nur, dass das Alien davor hockt.

- **Das Werkfeld** ist eine Ebene an der Station, zur Kamera gewandt, 720 × 360 Einheiten quer, hochkant ein schmales hohes Feld. Mit diesen Koordinaten rechnen die Spiele; `lage.ts` legt sie in die Welt. Der Finger
  wird zum Strahl der Kamera, und wo der die Ebene trifft, ist seine Stelle (`durchblick`). Getroffen wird großzügig, im Umkreis von mindestens 64 Einheiten.
- **Logik und Bild sind getrennt:** `minispiele/<Spiel>.tsx` weiß, was gerade gilt, und stellt in jedem Bild die Teile; gebaut werden sie in `werkfeld/<spiel>.ts` mit `Modell` (`modell.ts`): Umriss als Pfad, daraus
  Pappe, Schlauch oder Band. Alles aus einer `schicht` teilt sich drei Netze, gleich wie viele Teile sich darin bewegen. Ein Werkfeld kommt so mit höchstens 24 Zeichenaufrufen aus.
- **Das Haus kostet dabei nichts** (`werkbild.ts`): Das Werkfeld ist eine eigene Szene und wird mit derselben Kamera über das Haus gezeichnet. Steht die Kamera, hält die Grafikkarte das Haus als Bild fest; danach
  wird nur noch das Werkfeld gezeichnet, mit einem dunklen Rand darum. Deshalb bewegt sich im Haus währenddessen auch nichts.
- **Nichts steht doppelt da:** Was das Werkfeld selbst baut (Kessel, Suppentopf, Tellerregal, Tonnendeckel, das kaputte Rohrstück), blendet `ERSETZT` in `werkbild.ts` am Haus so lange aus.
- **Ein neues Spiel** braucht eine Station in `lage.ts`, einen Bau in `werkfeld/`, seine Logik in `minispiele/` und einen Lösungsweg in `minispiele.test.tsx`. `werkfeld.test.tsx` prüft dann von selbst, dass es nichts
  im Speicher zurücklässt, sparsam zeichnet und seine Teile dort stehen, wo der Finger sie trifft.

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
| `schalter` | vier Lichtschalter alle anmachen; jeder legt seine Nachbarn mit um | gibt es nicht | zwei oder drei Züge genügen immer |
| `fernseher` | den roten Knopf drücken, fertig | gibt es nicht | ein Druck |
| `motor` | fünf Stecker aus dem Motor ziehen, immer nur einen, der gerade nicht funkt | an einem gezogen, der Funken sprüht: Er bleibt stecken | Takt je Stecker 1,5 bis 2,3 s, gut die Hälfte davon funkt er |
| `wanne` | sechsmal an dem Griff drehen, an dem das Wasser gerade rüttelt | am anderen gedreht, es spritzt | höchstens 12 s, dann ist es von allein zu |
| `heizung` | vier Steigrohre gleich hoch stellen: Jedes der drei Ventile dazwischen schiebt etwas vom volleren ins leerere | gibt es nicht; wer falsch herum dreht, braucht nur länger | 5 bis 7 Drehungen |
| `planet` | Zeit zurückdrehen: den Zeitring um beide Erden mit dem Finger gegen den Uhrzeigersinn ziehen (oder Pfeil links, Stick) | gibt es nicht; loslassen oder falsch herum lässt die Zeit langsam wieder vorlaufen | drei Umdrehungen, höchstens 1,1 je Sekunde |

Auch hier gilt: Keine zwei Spiele mit derselben Bewegung, weder untereinander noch mit einem Knackspiel.

Gemessen mit einem gerechneten Spieler, der jede Panne sofort repariert, ohne Streiche (40 Runden, siehe Messwerkzeuge): Er ist im Mittel 6,2 s im
Minispiel, das Alien ist je Mal 9,6 s weg, in vollen fünf Minuten dreimal, mit dem Anpfiff zusammen 38 s (ohne den Flug waren es 8,1 und 33 s). Wer hingeht und gar nicht spielt, ist jedes Mal 18 s weg.
Wer gar nicht hingeht, ist nur beim Anpfiff weg und lebt mit dem Schaden.

### Vertrag

- **Pannen.** `Alien.pannen` ist die Liste dessen, was gerade kaputt ist, `{ spiel, seit }`. Jeder sieht sie. Wie weit das Licht dann noch reicht, sagt
  `lichtWeite(pannen)`, und nur diese Funktion.
- **Zustand.** `Alien.pflicht` ist `null` oder `{ stufe, spiel, seit, aufgabe, nr, zugUm, gesperrtBis, fertigUm, stand }`.
  `aufgabe` gibt es nur in der Stufe `weg`.
- **`istWeg(welt)`** in `jagd/sicht.ts` ist wahr, solange es repariert. So lange weist `runde.ts` die Hand ab. Jede Runde beginnt in `geht`, aber ohne `alienGeht`. Wer wissen will, ob das Alien da ist, fragt diese Funktion und nicht die Stufe.
- **Sicht.** Die Menschen erfahren von `pflicht` nur `stufe` und `spiel`; wie lange es noch dauert, sollen sie nicht ausrechnen können.
  Das Alien bekommt zusätzlich `eigen` mit Beginn, letzter Zugnummer, Sperre und dem, was von der Aufgabe zu sehen sein darf:
  bei der Fliege, wo sie ist, nicht wohin sie fliegt.
- **Aktion.** `{ art: 'reparieren', spiel }` gilt nur, wenn die Hand vor `STATIONEN[spiel]` ist; ob sie es ist, sagen Regeln und Knopf gemeinsam `vorPanne()`. `{ art: 'zumachen' }` tut dasselbe mit der Waffe vor ihrem Ausgang (`vorOffenem()`, `waffePasst()`). `{ art: 'aufhoeren' }` lässt es liegen. `{ art: 'spiel', nr, zug }` spielt. `nr` steigt mit jedem Zug, auch ein abgewiesener verbraucht seine Nummer. Der Server
  entscheidet jeden Zug, das Gerät zeigt ihn nur schon vorher an (`jagd/minispiele/zugbuch.ts`).
- **Leitung.** Kessel, Fliege und Suppe rechnen bis zu 0,2 s Weg oder Spielraum zugunsten des Spielers. Bei Müll, Tellern und Büchern schickt das Gerät mit, welche
  Serverzeit auf dem Bild stand (`um`), wie beim Knacken. Wie eine Panne stört, sagt nur `STOERT` in `werte.ts`.
- **Ereignisse.** `panne(spiel)`, `behoben(spiel)`, `alienGeht`, `alienKommt`, `alienDa`, `zumachen(durchgang)`, `ausgangZu(durchgang)`, `waffeHoch`, `waffeHin` für alle, `waffeDa`, `spielZug(gut)` und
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
  skins.ts                                    die Figuren und wer welche bekommt
  irrgang.ts  bett.ts                         aus einer Zeichnung werden Wände (Kleiderschrank und Bett); das Labyrinth unter dem Riesenbett
  sicht.ts  protokoll.ts  sichtpost.ts        was hinausgeht, was hereindarf, wie es verschickt wird
  tun.ts                                      was der große Knopf gerade tut; Regeln und Anzeige fragen beide hier
  einstieg.ts                                 von wo und wie man in einen offenen Durchgang hineinläuft
  durchgang.ts  kasten.ts  erkunden.ts        Wege und Ausgänge; Kästchen und Schlüssel; welche Ausgänge gehen und wo das Werkzeug liegt
  garagenplan.ts  terrarienraum.ts            Bauplan der Garage und wie er ins Haus gedreht ist; Maße vom Terrarienraum
  grund.ts  tunnel.ts  rohre.ts               Garten mit Zaun, Toren und Hindernissen, Grundriss der Garage mit Tür und Treppe; Löcher, Netze und Laufen unter dem Boden; Öffnungen und Laufen in den Rohren
  knacken.ts  knack/                          wer woran arbeitet; die sechzehn Knackspiele, je eine Datei; Zahlen, Aufgaben und Leitung der fünf jüngsten in zahlen.ts, aufgaben.ts, leitung.ts
  alien-hand.ts  fangen.ts  schlag.ts          führen und Fangkreis; tragen und in den Karton; Faust, Welle und Zerstörung
  handlauf.ts                                 wie die Hand läuft, für Kern und Gerät dieselbe Rechnung
  karton.ts                                   welcher Weg aus dem Schuhkarton gerade gilt, und wann das Loch vom Anfang zugeht
  uhr.ts                                      Spielzeit, Endspurt, Verlängerung
  pflicht.ts  streich.ts  krach.ts            Pannen und Reparieren; was die Menschen anstellen; was Krach macht
  gruen.ts  rascheln.ts                       Gras, Büsche und Heckengänge; wer zu lange darin bleibt
  dinge.ts  schluepfen.ts  deckung.ts         heben und wegwehen; der Satz ins Versteck und heraus; wen ein hohes Möbel vor dem Alien verdeckt
  spuren.ts  horchen.ts                       Abdrücke; Schallwelle und Echo
  eimer.ts  eimerplatz.ts                     der große Farbeimer: kippen, treffen, Farbe auf dem Boden, Seilwinde; seine Maße und wie er fällt
  dach.ts  tanz.ts                            das Dach der Garage: auf und zu, ohne Folgen; Tanzen, nur zum Spaß
  badezimmer.ts  badmoebel.ts                 Grundriss vom Bad und was darin fest steht
  wanne.ts  schwimmen.ts  bad.ts              Wasserstand, Boote, Schaum und Pfütze; wie ein Mensch schwimmt; wie das Wasser steigt und fällt
  blattsprung.ts  bots/blatthand.ts           die Blätter der Liane: Feder, Zeitfenster und Flug; wie Computergegner darauf drücken
  aquarium.ts  beckenkoerper.ts  beckenleben.ts   das große Aquarium: Maße; Glas, Höhle, Riff und Wrack; wo Wasser ist, Runden der Fische und Quallen
  technik.ts                                  der Technikblock unter dem Planeten, seine Kabel und das zum Klettern
  tauchen.ts  becken.ts  bots/schwimmer.ts    Schwimmen darin; Reiten, Stromschlag und Druckwelle; wie Computergegner schwimmen
  lasernetz.ts  bots/netzhand.ts              das Lasernetz im Spinnentunnel: Plätze, Takt, Treffer; wie Computergegner sich hindurchdrücken
  waffen.ts                                   womit das Alien Ausgänge wieder zumacht: erscheinen, tragen, verbrauchen
  wildgarten.ts  wildflaechen.ts  damm.ts     Grundriss vom Wildgarten; Stamm, Pilze, Steine und Wände darin; der Zustand vom Damm
  terrarium.ts  kreatur.ts  biosphaere.ts     die lautlosen Aufgaben; die Kreatur auf der Flucht und in der Hand; das Glashaus mit allem, worauf man darin steht
  flitzer.ts  autostrecke.ts                  das Auto: einsteigen, heben, werfen, ausrollen, heimkommen; wie es fährt, steht in bewegung.ts. Die Strecke vor der Haustür in Zahlen
  fensterplatz.ts  pflanze.ts                 Fensterbank, Töpfe und Ranke in Zahlen; gießen, wachsen, das Versteck zwischen den Blättern
  briefschlitz.ts  post.ts                    Briefschlitz und Fußmatte in Zahlen; wann Post kommt und ob ein Werkzeug darin steckt
  flieger.ts  luftweg.ts  takt.ts             der Weg durch die Luft: was daraus für die Runde folgt; zielen, hangeln, fliegen; der Takt am großen Knopf
  fehlstart.ts  fliegerplatz.ts  fliegerlage.ts   das Raumschiff kracht ins Rolltor; Maße; wer gerade außer Reichweite ist und was der Knopf dort tut
  spiele/  bots/                              siebzehn Minispiele des Alien und vierzehn mit den Waffen (spiele/waffen/), zwei Bots
packages/server/src/realtime/schuhkarton.ts   Räume, Plätze, Takt, Wiederkommen
packages/client/src/schuhkarton
  Schuhkarton.tsx                 Eingang, Warteraum, Runde, Ergebnis
  netz.ts                         Leitung, Wiederkommen, setzt die Sicht aus den Änderungen zusammen
  modelle/alien, modelle/mensch   Alien und Menschen; alien/koerperweg.ts und gangart.ts: wo das Alien steht und wie es geht
  modelle/mensch/benommen.ts, aufprall.ts   Sterne, Spiralaugen und grüne Wangen; wie sie beim Aufschlagen platt wird und danach noch schwankt
  modelle/stil-haus.ts            Netze, Papptöne und Schraffur, aus denen alles gebaut ist
  klang/                          Pult, Messen und Musikgerüst; was klingt, steht in jagd/klang
  oberflaeche/rahmen/             Eingang, Warteraum, Figurenwahl, Freunde einladen
  skin.ts                         welche Figur auf einem Platz sitzt, und die auf dem Gerät gemerkte Wahl
  gleiten.ts                      Übergänge ohne Sprung: `Gleiter` für Orte, `Feder` für Höhen und Größen
  jagd/spielablauf.ts             Zeitabgleich + Verlauf + Vorhersage = ein Bild
  jagd/szene.ts, jagd/kamera.ts   three.js im Bildtakt, ohne React; auch Wackeln, Trefferstopp und Blitz
  jagd/anflug.ts                  der Flug zu dem, was das Alien repariert, und zurück; nur Rechnung
  jagd/werkfeld/                  das Kaputte als Modell an seiner Station: lage.ts sagt, wo es steht und wohin der Finger zeigt, modell.ts baut, werkbild.ts legt es über das Haus, je Spiel eine Datei
  jagd/baumblick.ts               wohin die Kamera beim Hinaufspringen am Riesenbaum schaut; nur Rechnung
  jagd/zuschauerkamera.ts         Übersicht, freier Flug und Folgen für alle, die nicht mehr mitspielen; nur Rechnung
  jagd/freiblick.ts               was wegfällt oder dunkel ist: Wände vor der Figur, alles außerhalb des Lichts; dazu bettlicht.ts, das Licht unter dem Bett
  jagd/schlupf.ts                 wie es aussieht, wenn jemand ins Versteck schlüpft: Haltung, Höhe, was das Ding dabei tut
  jagd/modelle/haus.ts            das Haus aus den Listen des Kerns; zimmer.ts, riesenmoebel.ts, moebelbau.ts, schrank.ts (der Kleiderschrank mit dem Labyrinth), bett.ts und bettdecke.ts (das Labyrinth unter dem Bett und was darauf liegt), tischglas.ts, karton.ts, garten.ts, ausgaenge.ts und schloesser.ts gehören dazu
  jagd/modelle/gruenzeug.ts, gras.ts, jagd/laub.ts   dicke Hecken mit ihrem Gang und Büsche; das hohe Gras, das sich biegt; was sich regt, wenn jemand hindurchläuft
  jagd/modelle/raumblick.ts       was von welcher Kamera aus zu sehen ist
  jagd/modelle/dinge.ts, truemmer.ts, risse.ts, spuren.ts   was sich bewegt, was davon übrig bleibt, Risse im Boden, Abdrücke
  jagd/modelle/waffen.ts, waffenform.ts, waffenspur.ts, jagd/waffenlage.ts   die vierzehn Waffen des Alien samt Strahl; wie sie aussehen; was sie am Ausgang zurücklassen; wo sie im Bild gerade sind
  jagd/modelle/wirkung.ts, welle.ts   Einschlag und Aufprall: Staub (dicht vor der Kamera nie groß), Splitter, Schockwelle, Brandfleck; die Schallwellen beim Horchen
  jagd/modelle/werkzeug.ts, schilder.ts   die zwölf Werkzeuge; Fluchtschild und Werkzeugtafel an den Ausgängen
  jagd/modelle/tunnelbau.ts, gartentueren.ts   was man unter dem Boden sieht; die drei Türen, durch die das Alien hinausläuft
  jagd/modelle/rohrbau.ts, rohrloecher.ts   die Rohre von innen; Öffnungen und Leitungen, wie man sie im Haus und von außen sieht
  jagd/modelle/rohrstopfen.ts     womit die Rohre an zwei Stellen verstopft sind
  jagd/modelle/ziegeldach.ts      das Dach über Haus und Bad, nur von außen da
  jagd/modelle/autobahn.ts        die Autostrecke im Vorgarten: Bahn, Kiesel, Hütchen, Äste, Schanze, Schilder an der Gabelung und die Schranke
  jagd/modelle/wildgarten/        der Wildgarten; darin fluchtorte.ts: die drei Wege hinaus mit eichhorn.ts, maeher.ts, schneise.ts, damm.ts, boot.ts, tiere.ts (Enten, Biber), waffen.ts und werkzeuge.ts; kurbelblick.ts: Kamera und Druck am Damm; kurbelmass.ts: Maße der Kurbel für Modell, Kamera und Hände
  jagd/modelle/umgebung.ts        Straße, Wald, Bach und Berge hinter dem Zaun, nur zum Ansehen
  jagd/modelle/flucht/, jagd/filmweg.ts, jagd/abspann.ts   die Fluchtfilme: Ablauf (tor.ts: wie jeder am Gartentor anfängt), Requisiten, schneise.ts (wo dafür nichts wachsen darf), weiche Wege für Kamera und Figuren, wann danach das Ergebnis kommt
  jagd/ebene.ts                   oben, Tunnel oder Rohr, und auf welcher Höhe man jemanden dafür zeichnet; um wie viel die Garage tiefer liegt
  jagd/modelle/garage.ts          Wände, Boden und Schmuck der Garage; garagenmoebel.ts, raumschiff.ts, antriebsspule.ts (die Rutsche), garagentuer.ts (Tür, Podest, Treppe) und eckspinnen.ts gehören dazu
  jagd/modelle/gummimaennchen.ts zwei Kletterer aus Gummi an der Wand über dem Sofa: Sie kleben, purzeln ab und zu ein Stück hinunter und robben zurück. Reine Zier, nur Menschen sehen sie
  jagd/modelle/steinwand.ts       das Mauerwerk der Garage: erst der Plan der Steine, dann der Bau; steingruen.ts (was in Rissen und Fugen wächst) und steinspinne.ts (das Gesprühte) gehören dazu
  jagd/modelle/garagenwege.ts     was sich an ihren Zugängen rührt: Bretter, Klappe der Rutsche, Luke, Tür; garagenleben.ts bewegt, was sonst noch lebt
  jagd/modelle/garagendach.ts     das Dach mit Klappen, Zylindern und Pult, und der Hauch davon für das Alien
  jagd/modelle/farbeimer.ts, rohraufstieg.ts, farbhaube.ts, eimerfarben.ts   Brett, Glasrohr, Eimer, Seilwinde und Klecks; der Abzweig im Rohr; wer getroffen wurde, ist bunt; die vier Farben
  jagd/modelle/krachzeug.ts       Krachmacher
  jagd/modelle/badezimmer.ts      Wände, Mosaik und Fenster vom Bad; badtuer.ts, wannenbau.ts, badmoebel.ts gehören dazu, badleben.ts bewegt, was sich rührt
  jagd/modelle/verbindung.ts, gangbogen.ts   der Spinnentunnel zwischen Bad und Terrarienraum: Ziegel, Luke, Wäscheleine; wie sein Bogen verläuft
  jagd/modelle/heizraum.ts        der Heizraum mit dem Kessel, dahinter die Rohrgasse mit Wand und Blechdach
  jagd/modelle/wannenleben.ts, badwasser.ts, schaumhaube.ts   Boote, Strahl und Pfütze; das Wasser selbst; der Schaum auf dem Kopf
  jagd/modelle/lianenleben.ts, jagd/blattbild.ts   die Liane mit ihren federnden Blättern; Haltung, Taktring und Kamera dazu
  jagd/modelle/lasernetz.ts, jagd/netzform.ts, jagd/netzbild.ts   das Lasernetz im Spinnentunnel; wie Lücken und Fäden liegen; Haltung und Taktring dazu
  jagd/modelle/spiegel.ts, kloausgang.ts   das Spiegelbild über dem Waschbecken; der Ausgang durch das Klo samt Rohr im Garten
  jagd/modelle/fensterplatz.ts, post.ts   Fenster, Fensterbank, Töpfe und die Pflanze, die wächst; Schlitz, Briefe im Fall, Stapel und Umschlag
  jagd/modelle/flitzer.ts, jagd/flitzerfuehrung.ts   das Auto samt Rädern, Federn und Überschlag; woran es im Bild gerade hängt: am Fahrer, an der Hand oder an nichts
  jagd/flieger/                   Weg durch die Luft auf dem Gerät: bedienung.ts, kamera.ts, szene.ts (Haken, Flugzeug, Wind, Trümmer), schweben.ts, schiffslage.ts und lochform.ts (nur Rechnung)
  jagd/modelle/fliegerecke.ts, hakenkanone.ts, papierflieger.ts, rolltor.ts, schiffsflug.ts   Käfig, Seil, Bretter und Steigrohr; Kanone; Flugzeug; Tor mit Loch; das Schiff beim Fehlstart und als Wrack
  jagd/modelle/haustierglas.ts, glaslage.ts   die Einmachgläser auf dem Couchtisch; was darin wann geschieht und klingt
  jagd/modelle/sabotage/          Aufziehauto, Dominosteine, Riesenlaser, Fernseher, Motor, Wasserhahn, Heizkessel: ablauf.ts und badablauf.ts rechnen, wo was wann ist, der Rest baut es
  jagd/sabotagefilm.ts            die Kamerafahrten beim Sabotieren und die ins Einmachglas
  jagd/modelle/klaviatur.ts       Klaviermatte: welche Tasten unter den Füßen liegen
  jagd/modelle/krachbewegung.ts   die Szenen der Krachmacher als reine Rechnung über die Zeit, und wann darin etwas aufschlägt (`AUFPRALL`)
  jagd/modelle/klappern.ts        was lose steht oder hängt und bei einem Beben klappert; das Nachfedern von Türen und Deckeln
  jagd/anschluss.ts               Szene, Klang und Steuerung auf einer Fläche
  jagd/Spielflaeche.tsx           dieselbe Fläche mit Anzeige und der Leiste des Minispiels darüber
  jagd/eingabe/                   Laufen, Umsehen, Hand; alle Knöpfe und übrigen Tasten gehören oberflaeche/tasten.ts. steuerung.ts merkt, womit man steuert, stick.ts ist der Stick
                                  samt Lauftasten für beide Rollen, nachlauf.ts lässt die Figur dem Finger folgen
  jagd/gefuehl/                   was man bei welchem Ereignis spürt, am Handy und am Controller
  jagd/oberflaeche/               Anzeige, Knöpfe, Karte, Wegpunkt, Anleitung, Übung, Ergebnis; wegweiser.ts rechnet den Weg von Tür zu Tür
  jagd/oberflaeche/Patzer.tsx     der große Ruf, wenn etwas danebenging, für Knöpfe, Knackspiele und Minispiele
  jagd/oberflaeche/Laermbogen.tsx   der leuchtende Rand, wenn es gekracht hat
  jagd/oberflaeche/Auswege.tsx, HorchwarnungAnzeige.tsx   die Pfeile zu den Ausgängen und zu dem, was kaputt ist; „Stehen bleiben!“, gerechnet in horchwarnung.ts
  jagd/knackspiel/                die sechzehn Knackspiele und das Gießen als Karte über dem Bild
  jagd/terrarium/                 die drei Aufgaben am Terrarium: griff.ts führt mit Finger, Tasten und Stick, nahblick.ts ist die Kamera davor
  jagd/kreaturfuehrung.ts         wo die Kreatur im Bild ist, ihre Haltung, Deckel und Klappe
  jagd/klang/rezepte.ts           jeder Klang der Fangjagd: Name, Stufe, Reichweite und die gerechnete Fassung; schritte.ts, bildklaenge.ts, krachklaenge.ts und filmklaenge.ts gehören dazu
  jagd/klang/echt.ts, spur.ts, aufnahmen.ts   welche Klänge aus echten Aufnahmen kommen, das Laden der Tonspur, was wo darin liegt (erzeugt)
  jagd/klang/untergrund.ts, bildklang.ts, bildtakt.ts   worauf jemand steht; was das Bild klingen lässt; was auf das Bild wartet
  jagd/klang/tanzlied.ts, tanzklang.ts   das Lied zum Tanz des Churros: wo die Datei liegt und wie lang ihre Schleife ist; laden, abspielen, an der richtigen Stelle einsteigen
  jagd/klang/krachklang.ts        jeder Aufschlag der Krachmacher und das Geklirr bei einem Beben
  modelle/mensch/tritte.ts        wann ein Fuß aufsetzt und eine Hand zugreift
  jagd/minispiele/  jagd/modelle/  jagd/proben/
```

Der Server nimmt den Kern aus `dist`, der Client aus der **Quelle** (Alias in `vite.config.ts`, `vitest.config.ts` und
`tsconfig.json`), weil der Bau im Wurzelverzeichnis alphabetisch läuft und `client` vor `schuhkarton-kern` kommt. Der
Client importiert nur Unterpfade wie `@brauweg/schuhkarton-kern/jagd/arena`.

Maße: 1 Einheit = 1 Meter, y nach oben, x nach rechts, z in der Übersicht nach unten. Das Haus reicht von 0 bis 68 und 0 bis 46, die Garage daneben von 69,2 bis 86 und 20,3 bis 48,3, der Terrarienraum dahinter von 36 bis 64 und bis 64, der Garten von −15 bis 83 und ab −14, die Tunnel liegen 2,2 m tief, die Mauern sind
12 m hoch, der Schuhkarton 4,1 m. Orte und Maße stehen nur im Kern (`arena.ts`, `werte.ts`), die Modelle lesen sie von dort; `modelle/haus.test.ts` hält
die gebaute Geometrie dagegen. Welche Dinge gerade im Weg stehen, rechnet `festmacher()` aus `dinge` der Sicht: Regeln, Vorhersage, Kamera und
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
- Das Wegenetz der Bots (`netz()` in `jagd/bots/gemeinsam.ts`) kostet gut eine Sekunde Rechenzeit, einmal je Programm. Der Server rechnet es gleich nach dem Start in
  Stücken von meist unter einer Millisekunde (`netzWeiter()`), sonst stünden zu Beginn der ersten Runde alle Spiele still. Wer das Grundstück vergrößert, misst das nach.
- Bots sehen nur, was ein Gerät auf ihrem Sitz sähe. Ihre Zahlen (`jagd/bots/werte.ts`) sind keine Spielregeln.
- **Jeder Bot hat sein eigenes Wesen** (`jagd/bots/wesen.ts`, Spannen in `WESEN` in `bots/werte.ts`), gezogen zu Beginn der Runde aus deren Zufall. Bis 31.12.2026 spielten alle gleich, und nach einer Runde kannte man sie.
  Null ist die Stärkestufe, wie sie dasteht; das Wesen kommt obendrauf. Gezogen wird eher deutlich als halb und halb.
  - **Menschen:** *Geschick* (knackt bis 2,6-mal so schnell oder so langsam, mit entsprechend weniger oder mehr Fehlern; der Geschickte geht zuerst an die Kästchen, der andere sucht lieber Werkzeug),
    *Mut* (wie nah am Licht er weiterarbeitet, wie bald er aus dem Versteck kommt), *Neugier* (geradewegs zum nächsten Kästchen, oder Umwege, Streiche, Terrarium, Klavier und Quietscheenten)
    und *Teamgeist* (setzt sich dazu, wo schon jemand knackt, oder geht woandershin).
  - **Aus dem Schuhkarton** läuft er am Anfang durchs Loch wie alle. War er gefangen, nimmt er mal die Leiter (EASY), mal den Sprungweg (HARD), jedes Mal neu gewürfelt: im Schnitt halb und halb, der Geschickte und Mutige springt öfter. Ist er nach 12 s noch drin, ist ihm jeder Weg recht.
    Vorher sprangen sie fast immer, weil es der schnellere Weg ist.
  - **Aliens** unterscheiden sich weniger: wie oft sie horchen, wie lange sie an jemandem dranbleiben, wie genau und schnell sie zupacken, wie gern sie offene Ausgänge wieder zumachen. Ihre Minispiele bleiben davon unberührt.

### Was verborgen bleibt

`jagd/sicht.ts` ist die **einzige** Stelle, die etwas aus der Welt herausgibt, als Liste des Erlaubten. Wer ein Feld ergänzt,
ergänzt den Test. Das Alien bekommt nur Figuren und Spuren aus dem Lichtkreis seiner Hand, dazu das Echo derer, die das Horchen verraten hat, und wer im Garten offen steht, und erfährt auch nur dort, wie weit ein
Kästchen oder Ausgang ist und wo ein Werkzeug liegt. Nur dass ein Ausgang offen ist, weiß es überall, solange dafür eine Waffe bereitliegt. Den Menschen steht ein Ausgang, vor dem noch keiner war, als `unbekannt` da, und ein Werkzeug, das keiner gesehen hat, fehlt. Wer versteckt ist oder hinter einem hohen Möbel steht, fehlt ganz. Ist es weg, sind Figuren und Spuren leer, Kästchen und Ausgänge
neutral, und die Dinge stehen, wo es sie zuletzt sah. Das ist Schutz und
nicht Gestaltung: Auch wer die Leitung mitliest, erfährt nichts.

### Festlegungen, die man nicht im Code sucht

- **Einen Namen fragt das Spiel nicht.** Er kommt aus dem Konto von Brauweg Spielen; wer als Gast spielt, heißt dort schon irgendwie.
- **Eingang, Raum und Freunde-Fenster passen immer ganz auf den Schirm**, hochkant und quer, ab 320 × 568. Wird es eng, gibt zuerst das Bild nach, dann entfallen Beschriftungen, nie ein Knopf; seitlich wischen lässt sich nur die
  Reihe der Figuren, und die Freunde blättern, statt zu rollen. `node werkzeug/schuhkarton-passt.mjs` misst das im Browser an `proben/raum.html`, in allen Größen und Zuständen, deutsch und englisch, mit und ohne Kerbe. Wer dort etwas
  dazustellt, lässt es laufen. Safari vor 16 kann sich nicht an der eigenen Fläche messen, dort darf die Seite weiter rollen.
- **Das Titelbild** im Eingang (`rahmen/Bilder.tsx`, Teile in `Titelszene.tsx`, das Bad in `Titelbad.tsx`, die Terrarien in `Titelterrarien.tsx`) zeigt das Haus, wie es im Spiel liegt: hinten vier Zimmer, rechts an der Küche die Garage, vorn links das Bad, daneben der Terrarienraum mit Momo. Die Kacheln von
  Brauweg nehmen dieselbe Zeichnung als Datei (`public/schuhkarton/titel.svg`); wer am Bild etwas ändert, schreibt sie mit `renderToStaticMarkup(<Titelbild />)` neu, `rahmen.test.tsx` vergleicht beide. Alien, Haus, Bad und Garage passen
  ganz in die quadratische Kachel. In der breiten (16:9) fehlen oben die Fühler und unten der Saum.
- **Plätze** stellt man mit einem Regler ein, der sich ziehen und wischen lässt und einrastet (`Platzregler.tsx`). Jeder Knopf im Eingang, Warteraum und Ergebnis hat ein Symbol (`Symbole.tsx`).
- Wer nach 45 s nicht zurück ist, dessen Platz spielt ein Bot. Kommt die Person später in derselben Runde zurück, bekommt
  sie ihn wieder.
- **Sitz und Skin sind zweierlei.** Der Sitz (`MenschId`, 0 bis 5) ist die Nummer in den Regeln, der Skin (`SkinId`, 0 bis 12) nur, wie jemand aussieht: Modell,
  Leitfarbe (`SKINFARBE`), Gesicht, Warteraumbild. Keine Regel fragt nach dem Skin, Größe und Kollision sind für alle gleich. Die Zuordnung kommt vom Server und steht
  in der Lobby (`leute[].skin`, `bots`) und in der Sicht (`sitze[].skin`); im Client fragt jede Farbe und jedes Gesicht `skinVon(sitze, id)`, nie die Sitznummer.
- **Wer welche Figur bekommt** (`verteileSkins` in `jagd/skins.ts`): Wünsche zuerst, bei gleichen der frühere Platz; wer keinen hat, und die Bots nehmen die niedrigste freie. Was ein Bot
  im Warteraum gerade hätte, ist also frei. Auch das Alien darf wählen, es gilt, sobald es Mensch ist. Während der Runde steht die Wahl fest, wer wiederkommt, hat seine Figur noch.
- Das Gerät merkt sich nur, was man selbst angetippt hat (`schuhkarton-skin`), und wünscht es sich in jedem neuen Raum. Ist es belegt, bekommt man eine freie, die Wahl bleibt gemerkt.
- **Wer Alien wird,** tippt der Gastgeber an. Ab sechs Plätzen sind es zwei: Antippen nimmt dazu oder weg, ein drittes löst das zuerst gewählte ab. „Aliens auslosen“ würfelt über alle Plätze, auch die der Bots, und wen niemand gewählt hat, den lost der Start aus. Nach der Runde sind die Nächsten dran.
- **Mit der Gruppe von der Startseite** gibt es keinen Code: Startet, wer führt, öffnen alle `/schuhkarton?gruppe=<Gruppe>.<Nummer>`
  und landen im selben Warteraum. Wer die Gruppe führt, wird Gastgeber, auch wenn sein Gerät langsamer lädt; der Raum wächst
  von vier bis acht Plätze mit; eine Gruppe mit neun weist der Server beim Wählen ab (`ZIEL_MAX`). Jeder Start hat eine neue Nummer und damit einen neuen Raum. Die Wahl selbst liegt in der Gruppe
  (`GRUPPENZIELE` in `server/src/gruppe/dienst.ts`, `gruppenziel` im Client); ein Spiel mit eigener Seite, das dort fehlt, kann
  eine Gruppe nicht wählen und bleibt auf dem Modus davor.
- **Knackspiele entscheidet der Server**, das Gerät zeigt sie nur voraus (`jagd/knackspiel/knackbuch.ts`). Die ganze Aufgabe
  liegt von Anfang an auf dem Gerät und läuft dort mit denselben Regeln; auch was hinter den Klappen steckt, ist kein Geheimnis, es ist ja die eigene Aufgabe. Es schickt mit, welche Serverzeit auf dem Bild stand (`um`); gewertet wird, was man sah, höchstens 0,45 s zurück. Schneller als in 0,8 s geht
  kein Riegel auf, auch nicht mit einem veränderten Gerät.
- **Der Weg aus dem Schuhkarton** ist ein Durchgang wie jeder andere (`karton: true`), nur geht er allein in eine Richtung. Ob jemand darin ist, sagt `imKarton()` aus dem Ort; einen eigenen Zustand gibt es nicht.
- **Unter dem Boden** entscheidet allein die Höhe (`untenDrin(y)`), ob Tunnelregeln gelten; einen eigenen Zustand gibt es nicht. Hinein und hinaus geht es über
  dieselben Durchgänge der Art `brett`, der Weg dazwischen ist normales Laufen (`bewegung.ts`), nur auf den Tunnel begrenzt.
- **Die Rohre liegen für die Regeln auf einer eigenen Ebene** 6 m unter dem Haus (`ROHREBENE`, `imRohr(y)`), der Grundriss ist genau der von Mauern und Möbeln. So steht nie jemand zugleich in der Wand und im Zimmer, und was `untenDrin` ist,
  gilt dort auch: Hand, Faust, Licht und Spuren reichen nicht hinein. Gezeichnet werden sie auf Höhe der Dielen (`bildhoehe` in `jagd/ebene.ts`); niemand darf zwischen den beiden Ebenen gleiten. Die Durchgänge der Art `rohrloch` stehen hinten in
  `DURCHGAENGE`, gehen nie zu und stehen nicht in `tun.ts`; losgeschickt wird man beim Laufen (`bewegung.ts`), auf dem eigenen Gerät also sofort.
- **Greifen und schlagen sind einzelne Befehle**, `hand` führt nur. So hängt nichts daran, ob ein Finger noch liegt, und ein verlorenes Bild kostet keinen Griff.
- Ein Tipp auf einen Schrank oder neben das Haus meint die nächste Stelle, an die die Hand kommt.
- Wer beim Abstellen im Weg stünde, wird nie zugestellt: Das Ding landet auf dem nächsten freien Platz.

## Protokoll `/ws/schuhkarton`

JSON über WebSocket; Typen in `jagd/protokoll.ts`. `PROTOKOLL` (`jagd/fassung.ts`) hochzählen, sobald ein altes Gerät die Änderung nicht versteht; was jede Nummer brachte, steht in `jagd/protokoll.ts` im Kommentar.

| Gerät → Server | Bedeutung |
| --- | --- |
| `neu {name, plaetze}`, `beitreten {name, code}`, `gruppe {name, gruppe, chef}`, `weiter {code, schluessel}` | erste Nachricht der Leitung; die ersten drei auch mit der gewünschten Figur `skin` |
| `skin {skin}` | jeder für sich, nur im Warteraum; belegt → `fehler {grund: 'skinVergeben'}` |
| `plaetze`, `aliens {wer}`, `start`, `nochmal` | nur Gastgeber; `wer` sind Kennungen oder `bot`, höchstens so viele, wie es Aliens gibt, leer heißt auslosen |
| `tun {a}` | eine Aktion der Runde |
| `ping {z}`, `verlassen` | |

| Server → Gerät | Bedeutung |
| --- | --- |
| `zugang {code, schluessel, ich}` | Platz zugeteilt; mit dem Schlüssel kommt man wieder |
| `lobby {lobby}` | bei jeder Änderung |
| `sicht {voll, s}` | 20-mal je Sekunde; `voll` steht nur an der ersten Sicht einer Leitung |
| `fehler {grund, fatal}`, `pong {z}` | |

- **Sichten sind Änderungen** (`jagd/sichtpost.ts`). Beide Seiten rechnen dieselbe letzte Sicht einen Takt weiter (Uhr,
  Pausen), geschickt wird nur, worin die echte davon abweicht. Ganze oberste Felder zu schicken kostete rund 41 kB/s je
  Mensch, so sind es 2 bis 4. Kommt ein Feld dazu, das jeden Takt anders ist, gehört es in `laufeWeiter`, sonst wächst das still.
  Richtung und Tempo der eigenen Figur kürzt `menschSchritt` auf sechs Nachkommastellen, den Ort eines Ereignisses die Sicht auf Millimeter: Mit vollen
  Nachkommastellen lag ein Mensch in der schnellsten gemessenen Runde über den erlaubten 6 kB/s, so bei 5,6.
- Schließcode `4002`: Derselbe Platz wurde auf einem anderen Gerät geöffnet, das alte verbindet nicht neu.
- `leseAktion` prüft jede Aktion auf Form und Wertebereich, `rolleVon` die Rolle, `Runde.handeln` den Zustand.
- Der Client rechnet das Laufen mit derselben `jagd/bewegung.ts` voraus wie der Server. Wer es verändert, ändert es **nur**
  dort, sonst ruckelt die eigene Figur.

## Modelle

Die Signaturen stehen in `modelle/schnittstellen.ts`, welche Modelle das Spiel benutzt, in `jagd/modelle/auswahl.ts`. `gruppe`
liegt im Ursprung und wird von der Szene bewegt, `entsorgen()` gibt Geometrien und Materialien frei. Alles entsteht im Code,
es wird keine Modelldatei geladen.

- **Eine weitere Figur** braucht: ihre Nummer in `SKINS` und `SkinId`, eine Farbe in `SKINFARBE` und eine für ihre Fußspuren (`spuren.ts`), einen Eintrag in `FIGUREN` (`modelle/mensch/figuren.ts`) und, was nur sie trägt,
  in `koerper.ts`, dazu Gesicht (`Bilder.tsx`), Warteraumbild (`Figuren.tsx`) und Namen in `i18n`. Die Haltungen rechnen in Bein- und Armlängen und gelten dann von selbst; `mensch.test.ts` prüft jede in jedem Zustand.
- **Der Pinguin** ist dieselbe Figur mit kurzen Beinen: Flossen statt Hände, Schwimmfüße, Schnabel. Statt beim Gehen gegenzuhalten, kippt er über den Fuß, der trägt (`watschelt`).
- **Verkleidete Pinguine:** Astronaut, Rennfahrer, Pilot, Kuh und Ritter sind derselbe Pinguin, Leib, Gang und Haltungen gibt es nur einmal (`PINGUIN` in `figuren.ts`). Was einer anhat, steht als Kluft in `modelle/mensch/pinguine.ts`, auch der
  Frack des ersten. Ein weiterer Pinguin ist in 3D ein Name in `Kluft`, eine Zeile in `FIGUREN` mit seinen Farben und ein Eintrag in `KLUFTEN`; gezeichnet ist er ein Eintrag in `TRACHTEN` (`oberflaeche/rahmen/Pinguine.tsx`), und sein Gesicht
  kommt von selbst daher. Dazu Nummer, Leitfarbe, Fußspur und Name wie bei jeder Figur.
  - Muster und Abzeichen sind **Aufträge** (`auftrag` in `netz.ts`): dünne Felder auf der Haut ohne Rückseite und ohne Umriss. Sie kosten fast nichts und stehen nirgends ab.
  - Was weit absteht, weicht aus: Frackschöße und Umhang heben sich vom Boden und legen sich an, wo es eng ist, der Umhang schwingt nur nach außen, damit er nie durch den Leib sticht, und der Federbusch fällt nach hinten, sonst schaute er im Kriechgang oben heraus. Die Antenne schiebt der Astronaut zusammen.
  - Der **Glashelm** (`kuppel.ts`) ist das einzige durchsichtige Teil und deshalb ein eigenes Netz, also ein Zeichenaufruf mehr. Hände und Boden bleiben außerhalb der Kugel (`Huelle`), die Sterne der Benommenheit kreisen darum herum.
- **Dino und Kochmütze** weichen ebenso aus: Zacken legen sich flach, der Schwanz geht zu den Füßen hin weg und klemmt im Türspalt zwischen den Beinen, die weiche Haube wird dort schmal. Bund und Haube sind ein Netz
  zwischen Kopf und eigenem Knochen, deshalb biegt sich der Stoff, statt zu knicken. Leitfarbe der Kochmütze ist Königsblau, weil ein gewöhnliches Orange auf Karte und Boden zwischen Terrakotta und Senf läge.
- **Der Churro** ist eine einzige gerippte Teigstange: Kopf und Leib gehen ineinander über, die Knopfaugen sitzen auf zwei seitlichen Beulen, die Arme sind dünn, die Beine kurz. Wenn er jubelt, tanzt er: `tanz.ts` spielt gemessene Kurven ab (`tanzkurven.ts`, 24 Werte je Sekunde, gerechnet und nicht von Hand geändert).
  **Als Churro tanzt man auch mitten in der Runde** (`jagd/tanz.ts`): Neben dem Sprungknopf sitzt ein kleiner, „Tanzen“. Er dreht sich dabei zur Kamera und tanzt, bis man noch einmal drückt, losläuft, springt oder gepackt wird. Alle sehen es, das Alien auch, und beim Horchen gilt er als laut (`istLaut`). Dazu spielt sein eigenes Lied, von dort, wo er tanzt (siehe „Das Tanzlied“ unter „Klang“). Die Regeln fragen nicht, wer tanzt, denn der Skin ist reine Ansicht: Nur das Gerät zeigt den Knopf allein dem Churro (`tanz` in `oberflaeche/lage.ts`). In Verstecken geht es nicht.
  Gezeichnet steht er in `oberflaeche/rahmen/Churro.tsx`, sein kleines Gesicht ist das obere Stück derselben Stange. Seine Leitfarbe ist ein grelles Orange, die Fußspur geht noch weiter ins Rote: Karamell, wie er
  aussieht, wäre von Senf, Leder und Terrakotta nicht zu unterscheiden.

- **Der Körper des Alien ist Zierde.** Die Regeln kennen nur seine Hand. Wo es steht, rechnet jedes Gerät selbst aus dem Weg der Hand (`modelle/alien/koerperweg.ts`):
  durch Türen, nie durch Mauern und Riesenmöbel, und wo das 5 m Umweg wären, als Geist geradeaus hindurch (`GEISTERWEG`). Es stößt niemanden um und verrät dem Alien nichts.
- **Nichts an der Hand springt.** Gerät und Kern rechnen sie mit derselben Funktion (`handTakt` in `jagd/handlauf.ts` im Kern), Takt für Takt mit genau dem Ziel, das hinausgeht; der Schlag trifft deshalb dort, wo sie beim
  Drücken gezeichnet war. Nach einem Schlag oder Griff gibt das Gerät sie um den Weg der Nachrichten früher frei (`binde` in `vorhersage.ts`), sonst liefe der Kern ihr ein Stück voraus. Was seine Vorgabe wechselt, geht durch
  `Gleiter`: der gezeigte Ort in `alienfuehrung.ts`, der rote Kreis der Menschen in `szene.ts`. Die Gesten (`jagdgesten.ts`) sagen nur, wie weit die Hand **neben** der geführten Stelle ist, und gehen mit ihr mit; wer eine neue baut,
  beginnt beim jetzigen Abstand (`abstand()`) und endet im Schweben. `jagd/handsprung.test.ts` misst jede Handlung Bild für Bild: nie schneller als 30 m/s, nie mehr als 12 m/s Unterschied von einem Bild zum nächsten.
- **Der Flitzer hängt im Bild immer an etwas** (`jagd/flitzerfuehrung.ts`): an der eigenen Figur, die vorausgerechnet wird, an der gezeichneten Hand oder an seinem eigenen Weg. Wechselt das, gleitet er in
  einer Zehntelsekunde hinüber. Die Figur sitzt umgekehrt auf ihm (`Autositz` in `figuren.ts`) und kippt mit. Nase, Schräglage, Räder und Überschlag rechnet das Modell aus der Bewegung. Er hat seinen eigenen
  Freiblick (`autofrei` in `szene.ts`): Vor der Figur wird er durchscheinend, sitzt sie darin, bleibt er ganz.
- **Als Geist** (`geist` in `alienfuehrung.ts` für die Hand, in `modelle/alien.ts` für Körper und Arm) macht der Freiblick aus dem Tintenstrich einen hellen und die Haut
  durchscheinend (`geistere`); die Ringe auf der Wand rechnet `jagd/geisterwellen.ts`.
- **Es sieht von sich nur Hand und Unterarm.** Dafür wird der vordere Teil desselben Netzes gezeichnet (`nurHand`); was es von sich sehen soll, muss vor `vonSich`
  gebaut werden. Schwebt die Hand, ist sie durchscheinend, packt sie zu, ist sie fest.
- **Ist das Alien in der Nähe, spürt man es** (nur Menschen, `BEBEN` und `BLICKFANG` in `jagd/szene.ts`). Bei jedem Schritt wackelt das Bild und ein dumpfer Tritt ist zu hören, ab
  25 m leise, nah kräftig, durch Mauern hindurch. Ab 21 m zieht es die Kamera sacht zu sich, aber nur, wenn man es sehen könnte: im Laufen höchstens 20 Grad weit und ohne dass sich
  der Stick mitdreht, im Stehen ganz herum. Wer selbst dreht, hat immer Vorrang: Solange der Finger liegt, steht der Blick still, auch wenn er nicht zieht (`Menschkamera.halte`), und noch 4 s danach zieht es nicht wieder. Mit „weniger Bewegung“ zieht es gar nicht.
- **Der Schlag wartet auf das Bild.** `schlag` und kaputte Dinge zeigt die Szene erst, wenn die Faust im verzögerten Bild unten ist, sonst bräche der Tisch vorher.
- **Wer umgeworfen aufschlägt, schlägt ein** (`Szene.pralle`). Das Ereignis `landung` trägt dafür `wucht`, das Tempo beim Aufkommen in m/s, und `wand`, wenn er im Flug oder im Rutschen gegen etwas prallt; wer nur springt, hat
  keine. Nach dem Faustschlag sind es sieben bis acht, aus der Hand geschleudert 13 bis 20. Daraus wird eine Zahl von 0 bis 1 (`WUCHT`), und an ihr hängt alles: Zackenblitz, Druckwelle, Staub, Splitter und Sterne
  (`wirkung.aufprall`), der verblassende Fleck mit Rissen, wie weit Möbel hüpfen und Loses klappert, das Wackeln (`BEBEN.aufprall`) und ab der Hälfte der kurze Halt des Bilds. Die Figur wird platt, prallt ab und zieht beim Rutschen eine
  Staubfahne. Bei anderen wartet das auf das Bild, bei der eigenen Figur kommt es sofort aus der Vorhersage. Mit „weniger Bewegung“ bleiben Staub und Splitter, aber nichts wackelt, blitzt oder hält an.
- **Wer liegt, dem ist schlecht** (`modelle/mensch/benommen.ts`): fünf Sterne, Spiralaugen, grüne Wangen, wackelnder Kopf. Das Netz dafür hängt neben der Figur und wird nur gezeichnet, solange es gebraucht wird. Je kürzer er noch
  liegt, desto weniger Sterne sind es. Steht er wieder, schwankt er noch 1,3 s, darf dabei aber schon laufen. Wer von oben zuschaut, sieht die Sterne größer (`STERNE_VON_OBEN`).
- **Gezeichnet wird nur, was zu sehen ist** (`jagd/modelle/raumblick.ts`): Mauern und der Schuhkarton verdecken, und was dahinter liegt, fällt weg. Wer ein bewegliches Teil baut,
  gibt in `fertig(…)` aus `modelle/stil-haus.ts` seinen `bereich` an, sonst wird es immer gezeichnet. Kurze Striche und Schatten fallen in der Ferne weg.
- **Was wegfällt, kostet auch keine Leitung zur Grafikkarte.** Die Dreiecksliste eines Netzes liegt ein für alle Mal dort; das Sieb nennt nur noch die Abschnitte, die zu zeichnen sind (`Dreiecksliste` in `modelle/stil-haus.ts`). Vorher ging
  sie in jedem Bild, in dem sich die Kamera drehte, neu hinüber, 3 bis 6 MB statt jetzt rund 0,1 MB: Daran ruckelte es. Wer zählen will, was wirklich gezeichnet wird, fragt `gezeichneteEcken(netz)` und nie die Länge der Liste (Wächter: `modelle/zeichenliste.test.ts`).
- **Türen gehören zum Zimmer dahinter.** Wird das nicht gezeichnet, bleiben geschlossene Flügel und Laibung trotzdem stehen (`nurTuer` in `raumblick.ts`), sonst schaut man durch das Türloch auf die Wiese. Jede Laibung ist so
  tief wie ihre Mauer, und auch ein Guckloch in einem Tor (`BULLAUGEN`) ist eine Öffnung, durch die man das Zimmer dahinter sieht. Im Garten gehen die Türen des Alien nur auf, wenn seine Hand wirklich davor ist.
- **Blick in die Laufrichtung** (`LEHNEN` in `kamera.ts`): Läuft man quer zum Bild, schaut die Kamera in gut einer halben Sekunde bis zu 14 Grad dorthin hinüber. Das ist nur das Bild: Der Stick dreht sich nicht mit, sonst liefe man im Bogen.
  Bleibt man stehen, bleibt auch das Bild, wo es ist. Wer selbst dreht, hat Vorrang, und wer auf sie zuläuft, dreht nichts.
- **Blick beim Knacken** (`Menschkamera.platz`): Quer liegt die Karte rechts und verdeckte die eigene Figur. Die Kamera schwenkt so weit, dass sie links daneben steht; Stick und Karte des Hauses merken davon nichts.
- **Die Kamera bleibt vor den Dingen stehen** (`jagd/kameraarm.ts`). Steht der Mensch dicht an einem Möbel oder einer Wand, rückt sie an ihn heran, statt darin zu stecken: heran schnell, zurück gemächlich. Näher als 2,1 m
  (hochkant 2,6 m) kommt sie nicht (`HERAN` in `kamera.ts`), und dabei schaut sie etwas steiler hinab. Kleines hält sie nicht auf, sonst ruckte sie an jedem Stuhlbein.
- **Freier Blick** (`jagd/freiblick.ts`): Was dann noch zwischen Kamera und Figur steht, geht im Ganzen, nie als Loch: **Ein Gegenstand wird durchscheinend** und behält seinen Umriss, **eine Wand fällt weg** bis auf einen
  niedrigen Sockel und sieht an der Schnittkante aus wie massive Pappe. Der Boden bleibt immer, und auch der Tisch, auf dem man steht. Was an einer Wand hängt, geht mit ihr.
  - Damit die Grafikkarte weiß, was zusammengehört, trägt jede Ecke Mitte und Größe ihres Gegenstands (`aStueck`, `aHalb` in `modelle/stil-haus.ts`). **Wer ein neues Ding baut, fasst es in `k.stueck(() => …)` ein**, sonst
    verschwinden nur einzelne Bretter davon. Wände gehören in `KOERPER`, mit allem, was davor vorsteht (Türrahmen).
  - **Schilder** (Fluchtmann, Werkzeugtafel, `modelle/schilder.ts`) weichen vor **jedem** Menschen, den dieses Gerät gerade zeigt, nicht nur vor der eigenen Figur, und auch beim Alien: Sie hängen genau dort, wo sich alle
    treffen. Jedes trägt in `aHalb.w` seine Nummer (`Bastler.schild`), die Grafikkarte bekommt je Schild eine Zahl von 0 bis 1, und `jagd/freihalten.ts` rechnet aus, vor wem. Mehr als `SCHILDER_HOECHSTENS` kennt sie nicht.
- Wer im System „weniger Bewegung“ eingestellt hat (`prefers-reduced-motion`), sieht nur noch 15 % des Wackelns und keinen Blitz, und das Alien zieht den Blick nicht zu sich.
  Krachmacher zucken dann nur, statt umzufallen, Loses zittert höchstens, und nichts federt nach.
- **Was klingt, rührt sich auch.** Bewegt wird nur das Bild: Für den Kern steht der Topf fest, auch wenn er kippelt, und ein Krachmacher liegt immer an derselben Stelle.

  | Klang | Was sich dabei bewegt |
  | --- | --- |
  | Krachmacher | die ganze kleine Szene (`Krachzeug.macht`) |
  | Einschlag der Faust, das Holz, der Stoff, das Blech | Splitter, Staub und Schockwelle; Möbel hüpfen (`dinge.huepfe`), und bis 14 m weit klappert alles Lose: Töpfe, Vase, Lampenschirme, Bilder, Teller, Bücher, Mäntel, Krachmacher (`haus.beben`) |
  | Schritt des Alien | bis 8 m weit klirrt, was lose steht und hängt; Krachmacher bleiben liegen, sonst sähe es aus, als träte jemand hinein |
  | Erdbeben beim Horchen | Staub, hüpfende Möbel, alles Lose |
  | etwas abgestellt oder hingeflogen | es kippelt nach (`kippeln`), Staub, ringsum klappert es |
  | eine Panne | was an ihrer Station lose ist: Kessel, Topf, Teller, Katzenkopf, Tonnendeckel, Rohr |
  | Versteck | das Ding beult, klappt oder raschelt (`schlupf.ts`), Laub und Fusseln fliegen (`wirkung.geraschel`); ebenso, wenn die Hand in der Hecke hängen bleibt |
  | Durchgang | Klappe, Fenster, Gitter, Luke, Oberlicht, Dielen und Seile schwingen hinter einem aus, die Leiter klappert (`haus.durch`); an einem bloßen Loch staubt es |
  | Schloss, Riegel, Ausgang offen, Schlüssel | das Schloss zittert und fällt, der Balken fällt, es geht auf und federt nach; der Deckel des Kästchens schlägt an, der Schlüssel steigt heraus |
  | Gartentür | beide Flügel schlagen an und federn (`nachfedern`) |
  | Griff, Fang, Wurf, Sprung, Landung | Hand und Figuren selbst |
  | Ausbruch | beim Alien 2 s lang ein roter Ring, der sich zusammenzieht, um die Stelle, an der er gerade ist |
  | jemand läuft durch Gras, Busch oder Hecke | die Halme weichen aus und wackeln, aus dem Laub fliegen Blätter (`laub.ts`) |
  | ein Geschleuderter schlägt auf | Staub, Splitter und Schockwelle, Möbel hüpfen, bis 9 m weit klappert alles Lose |
  | Scheppern und Lärm beim Alien | nichts, mit Absicht: Es darf nicht wissen, wo es war. Nur der Bildrand leuchtet |

- **Etwas Loses bauen:** `lose(k, traeger, …)` aus `klappern.ts` statt `k.an(traeger, …)`. Es bekommt ein eigenes Gelenk, wird mit seinem Träger für das Alien gestaucht oder weggelassen und klappert von selbst mit. Jedes Gelenk
  kostet je Bild zwei Matrizen; im ganzen Haus sind es rund 630 (niedrige Güte 585), höchstens 179 in einem Zimmer. Eine feste Obergrenze gibt es nicht, three.js legt sie in eine Textur.
- **`AUFPRALL`** (`krachbewegung.ts`) nennt je Krachmacher, wann etwas aufschlägt, in Sekunden seit dem Tritt, und wie kräftig (0 bis 1). Bild und Liste rechnen aus denselben Zahlen, und `klang/krachklang.ts` setzt die Töne darauf: Wer eine Szene ändert, ändert damit auch, wann es klingt.
- **Nichts liegt in einer Ebene mit etwas anderem.** Zwei verschieden gefärbte Flächen am selben Ort flackern, sobald sich die Kamera rührt: Welche vorn ist, entscheidet dann der Rundungsfehler der Grafikkarte. `modelle/flackern.test.ts` geht
  alle Netze durch (Haus, Dinge, Garage, Schrank, Garten, Tunnel, Rohre, Flitzer; heil, kaputt, vom Alien hochgehoben, offen, zu, während der Sabotagen, für Menschen und Alien) und nennt jede Stelle mit Ort, Farben und Fläche; gesucht wird in `modelle/flackersuche.ts`. Wer
  eine findet, lässt weg, was hinten liegt, oder rückt es ein, zwei Zentimeter ab (unter 1,5 mm reicht es quer durchs Haus nicht). Einen Versatz im Stoff gibt es nur für eines: Wo etwas auf dem Boden steht oder an der Wand lehnt, berühren sich zwei Flächen, und
  sobald sich davor etwas auflöst, sieht man beide. Die, die man von hinten sieht, weicht dann 0,5 bis 2,5 mm zurück (`RUECKSEITE_GLSL` in `modelle/stil-haus.ts`). Was für das Alien ganz flachgedrückt
  wäre, wird gar nicht gezeichnet (`flach` in `modelle/sabotage/maschinen.ts`). **Schatten und Scheine** (`k.fleck`) rückt ihr Stoff je nach Blickwinkel 1 bis 9 mm zur Kamera hin: Sie gehören über das, worauf sie fallen, oder
  mehr als 7 mm darunter (`KNAPP`), sonst schieben sie sich beim Umsehen darüber und wieder darunter.
- **Zwischen „weg“ und „wieder da“ liegt ein Abstand** (`HALT` in `jagd/freiblick.ts`): Was der freie Blick weggenommen hat, kommt erst wieder, wenn man 12 cm daran vorbeischaut. Sonst zuckte eine Wand bei jedem Zittern des Fingers.
  Einzelne Gegenstände werden über 20 cm hinweg durchscheinend (`SACHT`), je nachdem, wie weit der Blick seitlich in sie hineinreicht.
- **Steckt die Kamera selbst in etwas**, verschwindet nur das, worin sie steckt. An der Wanne hielt sie sich dann für einen Gast der Tropfstadt, und das ganze Haus fiel weg: In der Stadt ist sie nur, wenn auch die Figur dort ist oder
  der Blick wirklich durch das Loch geht (`ausDerStadt`, `durchsLoch` in `stadtblick.ts`).
- **Mauern hören am Haus auf.** `modelle/raumblick.ts` lässt weg, was sie verdecken; wer im Garten steht, schaut aber daran vorbei. Vorher rechnete es sie dort endlos weiter, und beim Umsehen fehlten ganze Stücke Wald (`modelle/gartenblick.test.ts`).
- **Das Rolltor sieht man vom ganzen Vorgarten aus** (`vorDemTor()` in `raumblick.ts`), solange das Haus nicht im Weg steht, und durch das Loch darin die Garage. Davor läuft der Bach vorbei: Eine gepflasterte Einfahrt führt zu ihm,
  der Gully darin ist das Ende vom Abfluss, und draußen hinter dem Zaun geht der Bach um die Garage in den Wald. Einfahrt, Rinne und Reifenspuren sind nur Bild, niemand stößt daran.
- **Das Licht des Alien** rechnet der Freiblick mit derselben Regel wie der Server, auch den Schatten hinter hohen Möbeln (`freiDeckung`): Wo es dunkel ist, wird niemand gezeigt. Der Kleiderschrank ist
  für das Alien auf 0,9 m zusammengedrückt wie die Mauern (`NIEDRIG` in `modelle/formen.ts`) und wirft innen keinen Schatten.
- **Unter dem Boden** (`jagd/modelle/tunnelbau.ts`) sieht man nur das eigene Netz, aufgeschnitten wie in einem Ameisenkasten; Haus und Garten werden so lange nicht
  gezeichnet. Ob ein Bildpunkt Gang oder Erde ist, rechnet der Stoff aus den Strecken des Kerns. Für das Alien gibt es die Tunnel im Bild nicht.
- **Tropfstadt** (`jagd/modelle/stadt/`) gehört zum Bad und wird gezeichnet, sobald man etwas davon sehen kann: aus dem Bad nur, was durch das Loch passt, drinnen, was im Bild ist (je Haus und Maschine ein Gelenk). Wird sie nicht gezeichnet, liegt ein Deckel unter der Wanne (`wannenloch.ts`). Hohlraum, Rohre und Maschinen entstehen mit den übrigen Modellen, Licht, Häuser und Käfer in kleinen Schritten ab dem Anpfiff (`bereite`), damit nichts stockt, wenn jemand hineinläuft. Sie hat eigene Werkstoffe (`stoff.ts`), die statt Sonne und Schatten ein einmal gebackenes Lichtvolumen lesen (`licht.ts`): Jede Lampe aus `lampen.ts` leuchtet darin, ohne in jedem Bild etwas zu kosten. Die Häuser kommen aus einem Baukasten je Viertel (`haeuser.ts`) und achtzehn Läden (`laeden.ts`). Die Käfer (`kaefer.ts`, ihr Verhalten in `kaeferleben.ts`) zeichnet die Grafikkarte je Volk auf einmal: Eine Tafel sagt ihr, wo jedes Teil jedes Käfers gerade ist; von weitem bekommen sie eine gröbere Form. Glas, Strömung und Blasen am Wasserwerk sind mit dem übrigen Wasser zwei Netze (`wasser.ts`); hinter dem Rad ist das Wasser satt, davor fast klar, sonst sähe man das Rad auf dem Handy nicht. Die Kamera folgt durch das Loch und bleibt drinnen unter dem Becken (`stadtblick.ts`); Häuser zwischen ihr und der Figur lösen sich im Ganzen auf, bis auf die Striche; steckt die Kamera selbst in einem, bleibt davon nichts stehen. Das Email bleibt dagegen immer stehen, dahinter wäre nichts mehr (`EMAILLICHT`), und die Wannenfront geht nur weg, solange sie zwischen Kamera und Figur steht (`frontWeg`). Dass dabei weder Bild noch Kamera springen, prüft `stadtgang.test.ts` Bild für Bild.
- **In den Rohren** (`jagd/modelle/rohrbau.ts`) sieht man das Haus aufgeschnitten wie auf einem Bauplan: dunkle Zimmer, Mauern aus Ziegeln und darin das Blechrohr, oben offen, mit Nähten und Nieten. Es ist ein einziges Netz und ein
  Zeichenaufruf. Jede Strecke bringt ihre ganze Rinne mit, und was in eine andere hineinragt, lässt der Stoff weg; so gehen Kreuzungen ohne Naht ineinander über. Der Kopf schaut über den Schnitt (`ROHRSCHNITT`).
- **Der Garten** wird aus dem Haus heraus nur gezeichnet, wo ein Fenster oder eine offene Tür hinausschaut (`wechsel.garten()`).
- **Die Umgebung** (`jagd/modelle/umgebung.ts`) liegt hinter dem Zaun und ist nur zum Ansehen: im Norden die Straße mit Laternen, Auto, Bus, Briefkasten und Haltestelle, ringsum Wald mit drei Lichtungen, Stämmen, Steinen und
  einem Bach, dahinter Berge mit Schnee, darüber Wolken und Vögel. Der Kern kennt davon nichts. Drei Zeichenaufrufe; der Wald hängt je Feld an einem Gelenk, und nur Felder im Bild werden gezeichnet. Berge, Wolken und
  Vögel gibt es nur für den, der draußen ist: Drinnen ragten sie über die Mauern, dorthin, wo das Haus seine Decke hätte.
- **Das Ziegeldach** (`jagd/modelle/ziegeldach.ts`) gibt es nur von außen: ein Walmdach über den vier Zimmern, zwei kleinere über Bad und Terrarienraum, die darin einlaufen, dazu Gauben, Schornstein und Regenrinne. Die Garage behält ihr eigenes. Reine Darstellung,
  der Kern kennt es nicht.
  - **Zu sehen ist es**, wenn die Kamera vor dem Haus steht und die Figur, der sie folgt, auch: im Garten, in den Fluchtfilmen, für Zuschauer auf der Straße. **Nie** sieht es das Alien, und niemand, der im Haus, in Rohr, Garage, Tunnel oder Tropfstadt ist
    oder von oben hineinschaut, auch nicht auf der Karte in 3D. Was „im Haus“ heißt, sagt `imHaus()` in `raumblick.ts`; ob die Figur drin ist, trägt die Szene in `auskunft(kamera).drin` ein.
  - Entschieden wird das erst beim Zeichnen: Nach einem Schnitt stimmt so schon das erste Bild. Wer hinausläuft, für den klappt es in 0,4 s auf; kommt die Kamera ins Haus, ist es im selben Bild weg.
  - Die Traufe liegt bei 12,8 m, das Holz darunter bei 12,4 m und höher: Gleich daneben liegt die Decke der Garage (bis 12,2 m). Wer sie höher baut oder einen Film höher als 12 m am Haus entlangführt, den hält `ziegeldach.test.ts` auf.
  - Ein Ziegel liegt unten 20 cm über der Fläche und oben fast darauf, so streiten nie zwei um dieselbe Ebene. Drei Zeichenaufrufe; Seiten, die von der Kamera wegschauen, bleiben weg. Einen Schatten wirft es nicht, er läge über dem ganzen Haus.
- **Fluchtfilme** (seit 31.12.2026): Wer durch ein Gartentor ist, sieht einen kurzen Film, wie er entkommt, je Ausgang ein anderer: Klappe: im Spielzeugauto unter der Schranke hindurch und über die Straße; denselben sieht jeder, der über die Autostrecke flieht, egal, durch welchen Ausgang er vorher hinauskam. Fenster: auf einer Gans davon. Luke: unter der Straße
  durch und aus dem Gully. Gitter: an einer Pusteblume durch die Luft. Mauerloch: auf der Maus durchs hohe Gras in den Wald. Oberlicht: am Bügel die Wäscheleine hinunter. Abfluss: im Papierboot den Bach hinab. Erdloch: durch die Erde. Toilette: auf einem Stück Seife aus dem Rohr, den Rinnstein entlang und quer über die Straße. Papierflugzeug: mit einem Looping über den Wald und in ein Vogelnest; hier fängt der Film an, sobald man über die Grenze ist. Die Runde ist für ihn da schon vorbei, die Regeln wissen davon nichts, und nur er sieht ihn.
  - **Durch das Wurmloch** (`flucht/wurm.ts`, Kulisse `wurmbau.ts`, Schatter `wurmstoffe.ts`; 9,85 s): Sog am Glas des kleinen Planeten, Tunnel aus Sternenlicht, Schleuse mit Rettungskapsel, Faust auf den Knopf, Sturz mit glühendem
    Schild, Taschentuch als Fallschirm, Wiese, und am Himmel drückt das Alien das Gesicht an die Scheibe. Beim Sturz rechnet der Himmel mit den Funktionen aus `planet/shader.ts` und denselben Bildern; die Kontinente sind also dieselben.
    Deren `main` heißt hier `scheibe` und wird nicht gerufen. Ab dem Tunnel spielt er in `WURMSTUDIO`, weit weg vom Haus. `WURMWEG` ist die Nummer des Ausgangs `wurmloch`. Wo der Strudel auf dem Glas ist, steht in
    `STRUDEL`. Wegen seiner Länge wartet das Ergebnis jetzt bis zu 11 s (`ABSPANN`). Klänge: `klang/wurmklaenge.ts`, jeder eine eigene Marke auf seinem Bild.
    `proben/kapsel.html` zeigt alle Figuren in der Kapsel nebeneinander: ob jede Faust den Knopf trifft und jedes Gesicht im Bullauge ist. Kurze Arme gleicht `haut_drauf` aus.
  - **Jeder fängt an dem Gartentor an, durch das man gerade gelaufen ist** (`flucht/tor.ts`, seit 01.01.2027): Man kommt herausgerannt, und dort wartet schon, womit es weitergeht, die Gans, die Maus, das Auto, der Gully. Früher sah man sich noch einmal aus dem
    Haus klettern, obwohl man längst am Zaun war. Je Ausgang und Tor ist es deshalb ein eigener Film (`fluchtweg(durchgang, tor)`).
  - `jagd/modelle/flucht/ablauf.ts` rechnet ohne three.js aus den Sekunden seit dem Tor, wo alles ist und wo die Kamera steht (`jagd/filmweg.ts`), `requisiten.ts` baut, was nur dort vorkommt, `sabotagefilm.ts` spielt ihn ab
    wie die Sabotagen. Tippen überspringt ihn. Ist weniger Bewegung eingestellt, steht je Einstellung ein Bild.
  - Wer auf etwas sitzt, wird über `aufgesessen` gesetzt, sonst löst sich die Figur bei jeder Neigung vom Sitz. Der Wald wird gewürfelt; damit dabei nichts vor eine Filmkamera oder in einen Flugweg gerät, geht `filmschneise` (`flucht/schneise.ts`) alle Filme einmal ab, und was dort zu hoch würde, bleibt weg (`umgebung.test.ts` schaut mit Strahlen nach). Für Büsche am Platz einer Kamera gibt es außerdem `KAMERAPLAETZE` (`umgebung.ts`). Uhr, Schlüssel und
    Taschen sind während des Films weg, „Überspringen“ bleibt. `ablauf.test.ts` prüft, dass Figur und Kamera über dem Boden bleiben, außer an Schnitten nichts springt und die Figur quer und hochkant im Bild ist.
  - **Nach jedem Schnitt zählt `zeichneHaus` (`szene.ts`) `info.render.frame` weiter.** Die Freistellung zeichnet zweimal je Bild, und three.js rechnet die Gelenke einer Figur je Bild nur einmal: Nach einem Schnitt fehlte sie sonst oder stand noch am alten Ort.
  - Entkommt der Letzte, wartet das Ergebnis auf seinen Film (`jagd/abspann.ts`), höchstens 11 s.
  - **Auf der Spledermaus hinaus** gibt es statt des Films vom Ausgang einen eigenen (`flucht/momo.ts`, 8,2 s): Sprung aus der Öffnung, im Gleitflug über Vorgarten und Straße, ein Looping vor dem Mond, Landung am Waldrand, und er drückt sie.
    Fünf Anfänge (`ANFAENGE`: Fenster, Loch im Rolltor, Mauerloch, Oberlicht, sonst der allgemeine im Vorgarten; aufgestemmt wird nichts, hinaus geht es nur, wo offen ist), ab der Straße ist es derselbe. Gewählt wird er in `szene.ts` aus `entkommen`: `tor` ≤ −2 (`rittausgangVon`) oder
    `mitMomo`, dann zählt der Durchgang aus `ausbruch`. Nur dieser Film spielt am Abend (`abend`). Ansehen: `runde.html?rolle=mensch&menschen=2&lage=momofilm&art=fenster`. Womit alle Filme gebaut sind, steht in `flucht/drehbuch.ts`.
- **Im Heckengang** fährt die Kamera des Menschen bis 1,2 m hinter den Kopf, unter das Laub, und öffnet den Blick um 12° (`HECKENGANG` in `kamera.ts`): Links, rechts und oben ist Laub im Bild. In Gras und Busch rückt sie um ein Fünftel heran.
  Wer weniger Bewegung eingestellt hat, dem kommt sie früher und langsamer nach. Jede Hälfte der Hecke, ihr Dach, der Kranz um jeden Eingang und jeder Busch sind je ein Gegenstand (`k.stueck`): Was zwischen Kamera und Figur gerät, wird im Ganzen durchscheinend. Der Kranz gehört nicht zum Dach, weil er bis zum Boden reicht: Sonst stünde die Kamera im Kasten des Dachs, und es fehlte.
- **Das hohe Gras** (`jagd/modelle/gras.ts`) ist ein Zeichenaufruf; die Halme biegen sich auf der Grafikkarte um die nächsten sechs Füße und wackeln nur, wenn dort jemand schneller als `MENSCH.leise` ist.
  Beim Alien bewegt sich davon nichts, weil es keine Füße im Gras geschickt bekommt: Wackelte es dort, wüsste es, wo jemand ist.
- **Die Schallwelle** (`jagd/modelle/welle.ts`) ist ein Zeichenaufruf, die kleine eingeschlossen. Wie weit sie ist, sagt `wellenweite()` aus dem Kern: Bild und Regel dürfen nie auseinanderlaufen.

`jagd/modelle/vorrat.ts` baut sie im Warteraum Stück für Stück, in der Runde werden sie nur noch genommen. Damit nichts beim
ersten Auftauchen stockt, zeichnet `waermeVor()` in `jagd/szene.ts` alles einmal vor der Runde. Neue Modelle gehören in beide.
Auch was in einer `Sichtgruppe` liegt (Aquarium, Wildgarten, Dach, kleiner Planet), kommt dabei dran, obwohl man es von dort nicht sieht.
Trägt ein Netz im Lauf der Runde einen anderen Stoff, hängt es ihn als `userData.spaeter` an (Muster: `modelle/planet/fenster.ts`); der
Test „beim Aufwärmen kommt jeder Stoff der Welt einmal dran“ findet, was vergessen wurde, solange es als Stoff an einem Netz hängt.

Ziel am Handy: höchstens 60 Zeichenaufrufe und 120.000 Dreiecke im ganzen Bild. Schafft ein Gerät die Bilder nicht, schaltet
die Szene von selbst auf `niedrig` (ohne Schattenkarte); ein Handy beginnt dort. `?guete=hoch|niedrig` legt es fest.

## Klang

**Was es in echt gibt, klingt aus echten Aufnahmen; was nur das Spiel kennt, ist aus Aufnahmen, Orchester und selbst gebauten Klängen übereinandergelegt.** Alles liegt in EINER Datei, der Tonspur
(`public/klang/fangjagd/aufnahmen.mp3`, rund 1,2 MB, 48 kbit/s mono: kleiner als sonst üblich, weil es kurze Geräusche sind). Woraus jedes Stück gemischt ist, steht in
[schuhkarton/klang-herkunft.md](schuhkarton/klang-herkunft.md); laut den Sammlungen ist alles CC0, was davon noch einzeln nachzusehen ist, steht dort.

- **Nie Stille, nie ein Fehler.** Die Spur lädt mit der Szene, das Spiel wartet nicht darauf. Solange sie fehlt (offline, langsames Netz, kaputte Datei), spielt dasselbe Ereignis seine
  gerechnete Fassung aus `rezepte.ts`. Beide sind gleich laut ausgesteuert. Deshalb braucht **jeder** Klang ein gerechnetes Rezept, auch wenn er in `echt.ts` steht.
- **Nie zweimal dasselbe hintereinander.** Was oft klingt, hat mehrere Fassungen; `greifer()` nimmt nie die vorige und dreht Tempo und Höhe ein wenig.
- **Abgenommen wird nach Gehör.** Der Auftraggeber hat am 01.01.2027 alle Klänge einzeln durchgehört und 61 abgelehnt. 60 davon sind neu gemischt (je zwei bis zehn Schichten), `waffe_summt` ist nur länger. Was er nicht
  beanstandet hat, bleibt, wie es ist.
- **Selbst gebaut** sind die Schichten, die es nirgends frei gibt: tiefe Schläge, Sirene, Hupe, das Schnurren und die Töne des Aliens (`SELBST` in `scripts/fangjagd_klang_werkstatt.py`). Das Skript ruft sie mit `Q + name` wie jede Aufnahme.
- **Bass kostet am Handy.** Wo er den Klang trägt (`BASS` im Skript, `TIEF` in `echt.test.ts`), liegen Obertöne darüber, damit ein kleiner Lautsprecher ihn wenigstens andeutet, und es darf mehr verloren gehen als sonst.
- **Für das Alien sind Menschen klein.** Schritte, Griffe, Sprung, Aufkommen, Zappeln und Schwimmen hört es um `KLEIN` (1,35) höher und kürzer (`VON_MENSCHEN` in `zuordnung.ts`); Menschen hören sich in Lebensgröße, Dinge klingen für alle gleich.
- **Die Warnung gehört der Hand.** Langes Ansteigen hat nur `griff_anlauf`. `laser_laedt` darf es auch, ist aber leiser und klar elektrisch.

| Klänge | Woher |
| --- | --- |
| Schritte auf Holz, Teppich, Fliesen, Schnee, Wasser, Gras, Erde (hallt), Blech (dröhnt), Pappe, Polster (`schritt_*`) | Aufnahme |
| `sprung`, `landung`, `aufprall`, `klettern`, `klettern_holz`, `klettern_stoff`, `versteck_*`, `bekleckst` | Aufnahme; beim Sprung und beim Aufprall liegt Selbstgebautes darunter |
| `zappeln` | Aufnahmen und eine selbst gebaute Stimme („meh, mäh“), vier Fassungen |
| Wege: `dielen`, `klappe`, `gitter`, `broeckeln`, `seil`, `seil_kracht`, `brett_knarrt`, `rohr_rutscht`, `rolle_rutscht`, `pappe_schlupf`, `tuer_auf`, `tuer_zu`, `zugenagelt`, der Enterhaken (`haken_*`) | Aufnahme; das Knarren selbst gebaut |
| Schloss: `nesteln`, `knack_gut`, `knack_fehler`, `riegel`, `knopf_klackt` | Aufnahme, zum Treffer ein Ping, zum Patzer ein Knurren |
| Krachmacher (`krachklaenge.ts`): `ente_quietscht`, `diele_knarrt`, `diele_klappt`, `gloeckchen`, `folie_knallt`, `kruemel_knirschen`, `dose_scheppert`, `dosen_rollen`, `murmel_klickt`, `murmeln_rollen`; dazu `scheppern` | Aufnahme, jede nur ein Aufschlag |
| `klirren`: Geschirr und Bilderrahmen, wo der Boden bebt | Aufnahme |
| Hand und Faust: `einschlag`, `fehlgriff`, `ranken_halten`, `geworfen`, `weggeweht`, `moebel_*`, `karton_*`, `klebeband`, `holz_bricht`, `pappe_reisst`, `tasse_zerspringt`, `stoff_platzt`, `blech_beult` | Aufnahme |
| Das Alien: `alien_schritt`, `alien_schritt_selbst`, `alien_da`, `alien_geht`, `alien_kommt`, `alien_geist`, `schlag_anlauf`, `horchen`, `echo`, `echo_unten`, `laerm` | Aufnahmen mit selbst gebautem Bass, Luftzug und Tönen |
| Pannen `panne_*` außer `panne_socken`, und `kessel_pfeift` | Aufnahme |
| Filme (`filmklaenge.ts`): Laser, Rohr, Domino, Teller, Aufziehauto, Strom, Einmachglas (`glas_rein`, `deckel_schraubt`, `glas_klopft`) | Aufnahme |
| Heizkessel: `panne_heizung` (dumpfer Schlag, dann beult Blech), `heizung_klopft` | Aufnahmen, tiefer gespielt; `heizung_gluckert` und die Musik zum Reparieren (`bett_heizung`) sind gerechnet |
| Im Aquarium (`wasserklaenge.ts`): `wasser_hinein`, `wasser_hinaus`, `wasser_blubbert`, `fisch_gepackt`, `fisch_los`, `qualle_schlaegt`, `druckwelle` | gerechnet. Wer selbst schwimmt, hört Haus und Musik nur dumpf (`unterWasser` in `klang.ts`); diese Klänge und der Anlauf der Hand gehen daran vorbei |
| Inkursion (`inkursionsklang.ts`, `inkursionstoene.ts`): Portal, Raketen, Einschläge, Stoß mit Hall, weißer Kern, Implosion; beim Zurückdrehen dieselben Puffer rückwärts. Ein Aufruf je Bild: `szene.inkursion(u, richtung, ort?)` | gerechnet, keine Aufnahmen und nichts aus einem Film |
| Motoren: `motor_hustet`, `motor_an`, `motor_laeuft`, `flitzer_faehrt`, `maeher_tuckert`, `schiff_startet`; dazu `tor_reisst`, `waffe_schuss`, `spuelung`, `deckel_knarrt`, `fernseher_an` | Aufnahmen und Selbstgebautes |
| Zeichen des Spiels mit Orchester (Bläser, Streicher, Harfe, Glocken, Becken): `schluessel`, `schluessel_alle`, `behoben`, `entkommen`, `sieg_mensch`, `sieg_alien`, `unentschieden`, `endspurt`, `verlaengerung` | gespielt mit einzeln aufgenommenen Tönen |
| `ausbruch` (Sirene), `ausgang_zu` (Hupe), `kreatur_los` (sie schnurrt), `kreatur_gefangen`, `kreatur_fluegel` | selbst gebaut und mit Aufnahmen unterlegt |
| `dach_faehrt` | gerechnet: Es läuft so lange wie das Bild |
| `ausgang_offen`, `gegriffen`, `entwischt` (dazu je ein paar Töne), `panne_socken` (Pieper des Trockners) | Mischung |
| `griff_anlauf`, `waffe_da`, `waffe_summt`, `ausgang_entdeckt`, `werkzeug_blinkt`, `werkzeug_geholt`, `niederlage_*`, `spiel_*`, Musik | gerechnet: Das sind Zeichen des Spiels |
| `klavier_taste` | gerechnet: In den verwendeten Sammlungen ist kein Klavier |
| Kreatur und Terrarium (`kreaturklaenge.ts`): die übrigen `kreatur_*`, `glas_quietscht`, `gloeckchen_rasselt` | gerechnet: So ein Tier gibt es nicht |

**Auf das Bild gesetzt.** Drei Wege, und jeder Klang hat genau einen:

1. **Das Bild selbst ruft** (`klinge` in `jagd/szene.ts`, `beiKlang` nach außen): Füße, Griffe, Aufprall, Gartentüren, Filme. `modelle/mensch/tritte.ts` meldet einen Fuß in dem Bild, in dem er
   aufsetzt, aus derselben Phase, die auch das Bein bewegt; so stimmt es bei jedem Tempo. Zu hören ist nur, wen dieses Gerät gerade sieht, und man selbst: Der Klang verrät nie mehr als das Bild.
   - **Krachmacher und Geklirr** (`krachklang.ts`) laufen mit der Uhr des Hauses: Jeder Aufschlag aus `AUFPRALL` klingt in seinem Bild, die oberste Dose am lautesten, jede Taste der Matte mit ihrem eigenen Ton. Was näher
     als 45 ms beieinander liegt, wird ein Schlag; prasselt viel zugleich, ist alles zusammen so laut wie einer allein. Klirren meldet `haus.beben()`: das Geschirr, das es am stärksten trifft, wenn das Beben dort ankommt, und so laut wie das Beben stark.
   - **Sabotagen und Gläser** klingen über ihre Marken (`MARKEN` in `modelle/sabotage/ablauf.ts`, `glasklaenge` in `modelle/glaslage.ts`). `hoehe` macht Großes tiefer: Jeder Dominostein klingt dunkler als der vorige.
   - Deshalb sind die Vorfälle `krach` und `streich` selbst stumm. Hat eine Sabotage etwas kaputt gemacht, bleibt bei den Menschen auch der Alarm der Panne weg (`ebenSabotiert`, bis 0,5 s nach dem Einschlag), denn den
     Einschlag haben sie eben gehört. Das Alien bekommt ihn immer.
2. **Ein Vorfall des Servers wartet auf das Bild** (`bildtakt.ts`): Fremdes zeigt das Bild ein Zehntel später, also klingt es auch erst dann. Der eigene Sprung und die eigene Hand warten nicht.
3. **Warnungen und Nachrichten klingen sofort**, ohne Bild.

Innerhalb eines Stücks liegt der Hauptschlag dort, wo er im Bild ist: Der Balken am Ausgang fällt nach 0,5 s, die Papprolle setzt nach 1,0 s auf, die Tasse kippt nach 0,26 s zu, die Gartentür fällt nach 0,38 s
ins Schloss. Wer eine dieser Bewegungen ändert, ändert die Zeit in `PARTITUR` mit.

**Worauf jemand tritt**, sagt allein `untergrundBei()` in `jagd/klang/untergrund.ts`, aus Räumen, Möbeln, Lachen, Schnee und Bach des Kerns. Ein neues Möbel ist aus Holz, solange es dort nicht anders steht. Ist das Rohr
geplatzt, platscht es 4 m um den Hahn. Schleichen ist 10 dB leiser als Rennen, tiefe Landungen sind lauter.

**Die Inkursion am kleinen Planeten** (`klang/inkursionsklang.ts`, Töne in `klang/inkursionstoene.ts`) klingt vorwärts und rückwärts. Alles ist selbst gerechnet: keine Aufnahme, keine Datei, auch das musikalische Gerüst darunter (Stimmen, tiefes Blech, Trommeln, der Akkord am Ende) ist eine eigene Arbeit ohne Melodie.

- **Eine Funktion:** `szene.inkursion(u, richtung, ort?)`, je Bild. `richtung` ist 1 (es läuft), 0 (es steht) oder -1 (die Zeit wird zurückgedreht); `inkursion(null, 0)` heißt vorbei. Ohne `ort` ist es der Film: direkt, breit, in einem großen Raum. Mit `ort` hören es die anderen im Haus: aus der Richtung des Kastens, dumpf durch das Glas und mit weniger Raketen. Mit `inkursion(0, 0)` werden die Töne schon vorher gerechnet.
- **Die Zeiten stehen nicht im Klang.** Er liest dieselben Listen wie das Bild (`TAKTE`, `FLUEGE`, `PHASE` in `modelle/planet/verlauf.ts`). Wer dort etwas verschiebt, verschiebt den Ton mit. Zu jedem Eintrag gehört genau ein Ton.
- **So viele Raketen sind kein Summen:** Einzeln klingen nur die Treffer, die auch voll aufblitzen (`EINZELN`), und je Salve zwei Vorbeiflüge von Seite zu Seite. Alle anderen Treffer sind der `teppich` darunter, so laut, wie sie gerade dicht fallen; Abgefangene sind ein trockener Knall.
- **Was dem Bild folgt** (`folgt`), ist immer dort, wo `u` ist, egal wie schnell der Film läuft: der singende Ring des Portals, die Vorbeiflüge, das Ächzen der Gezeiten und der Sog.
- **Groß klingt, was aus der Stille kommt:** 0,35 s vor dem Erstkontakt und 0,15 s vor dem weißen Kern wird alles andere leise. Mit der Implosion reißt alles ab, auch der Hall, und bis zum Ring ist wirklich nichts zu hören (`imNichts`), in beiden Richtungen. Im Film treten dafür auch Musik und Geräusche zurück, im Haus fast nur die Musik. Der Anlauf der Hand bleibt immer vorn.
- **Rückwärts** läuft derselbe Puffer umgedreht, so schnell, wie gedreht wird, und hört in dem Bild auf, in dem sein Eintrag steht. Dazu tickt ein Uhrwerk; bei 0 rastet es ein, und der Akkord steht in Dur.
- **Eigene Stimmen:** Die Töne zählen nicht zu den 16 am Pult, sonst nähmen sie der Hand und den Schritten den Platz weg. Höchstens `STIMMEN` laufen zugleich, es sind fertige Puffer.
- **Vibration:** `inkursionsstoss` in `gefuehl/zuordnung.ts`, nach denselben Listen.
- **Anhören:** `proben/inkursion-mischung.mp3` ist der ganze Film (13,4 s nach `FILMVERLAUF`), 0,8 s Leere, 4 s Zurückdrehen und der Ausklang, aufgenommen mit `nimmInkursion()` in `klang/probe.ts`. Dort dreht `inkursionsregler()` von Hand an der Zeit.

**Eine Aufnahme ändern oder ergänzen:** Rezept in `PARTITUR` in `scripts/fangjagd-klang-bauen.py`, bauen (Aufruf im Kopf der Datei; es bricht ab, wenn ein Stück später als 15 ms einsetzt oder am Handy zu viel verliert), den Namen
in `echt.ts` eintragen, dann `aussteuern()` und beide Tafeln übernehmen. Das Skript braucht einen Ordner mit allen vier Quellen aus der Tafel in `klang-herkunft.md`.

### Das Tanzlied

Tanzt der Churro, spielt der Originalton des Videos, von dem auch sein Tanz abgenommen ist (`public/klang/fangjagd/tanzlied.mp3`, rund 188 kB, 112 kbit/s mono). Der Auftraggeber hat das Video geliefert und die Freigabe
für die Tonspur am 31.12.2026 bestätigt; anders als die übrigen Aufnahmen ist sie **nicht** CC0. Das Video selbst liegt nicht im Repo.

- **Eine Schleife ohne Naht,** 12,847 s, gebaut von `scripts/fangjagd-tanzlied-bauen.py <video.mp4>`. Die Musik wiederholt sich nach 6,4 s. Das Video hat davon knapp zwei Runden, danach kommt das Schlussgeräusch der App;
  der fehlende Rest stammt deshalb aus der Runde davor. Wer neu baut, trägt die gedruckten Zahlen in `tanzlied.ts` ein und misst `TANZLIED_DB` neu; `tanzlied.test.ts` merkt es, wenn Datei und Zahlen nicht zusammenpassen.
- **Der Tanz springt mit.** Nach dem Vorbild (11,375 s) gehen Musik und Tanz an dieselbe frühere Stelle zurück (`LIEDSPRUNG`), beide Runden sind gleich lang. So macht er zu jeder Stelle der Musik, was er im Video dazu macht, auch in der zehnten Runde.
- **Geladen wird sie erst, wenn ein Churro am Tisch sitzt.** Vor und hinter der Schleife stehen in der Datei noch 0,25 s von ihr: Jeder Browser lässt anders viel Vorlauf stehen, und so ist es gleich, wo er beginnt. Fehlt die Datei, tanzt er still.
- **Bild und Lied fragen dieselbe Uhr:** gezeigte Serverzeit minus `Mensch.tanzt`. Danach richtet sich auch die Figur (`zustand('tanzen', seit)`). Wer später dazukommt, sieht und hört dieselbe Stelle; laufen beide mehr als 70 ms auseinander, setzt das Lied neu ein.
- **Für alle in der Nähe,** aus der Richtung des Tanzenden und bis `TANZWEITE` (30 m); das Alien hört es unter seiner Hand. Neu verraten wird damit nichts: Zu hören ist nur, wer in der Sicht dieses Geräts steht. Sich selbst hört man voll und ohne Richtung.
- **Tanzen mehrere,** ist nur einer zu hören, der eigene oder der nächste. Wer in Hörweite eines anderen anfängt, übernimmt im Kern dessen `tanzt` und tanzt damit im selben Takt.
- **Die Musik des Spiels** tritt so weit zurück, wie das Lied hier zu hören ist, höchstens um 26 dB, und kommt danach zurück. Seit 01.01.2027 ist es 7 dB lauter (`ZIEL_TANZLIED`): Solange er tanzt, soll es die Hauptsache sein. Hört er auf oder verschwindet er aus dem Blick, verklingt es.
- **Regler:** Es zählt zu den Geräuschen, denn es ist etwas im Haus wie der Fernseher. Repariert das Alien oder ist seine Kreatur los, hört es auch das nicht.
- **Auf dem Treppchen** tanzt der entkommene Churro ohne Lied. Bis 01.01.2027 spielte es dort; das war beim Lesen des Ergebnisses zu viel.

## Messwerkzeuge

| Was | Womit | Zuletzt (29.12.2026) |
| --- | --- | --- |
| Serverlast und Leitung, durch das echte Gateway mit Bots | `node packages/server/dist/test/schuhkarton-rechenzeit.js [Runden] [Plätze]` | zu sechst 3,1 ms Prozessorzeit je Takt (6,3 % eines Kerns), zu viert 2,2 ms (4,4 %); 3 bis 4 kB/s je Leitung |
| Wie oft und wie lange das Alien weg ist | `node packages/schuhkarton-kern/dist/test/jagd-weg-simulation.js [Runden] [gespielt\|niemand\|kosten]` | siehe „Pannen“ |
| Siegquote, Bots gegen Bots, je Besetzung, mittlere Stärke | `node packages/schuhkarton-kern/dist/test/jagd-ausgleich-simulation.js 20 --ab 9101`, dasselbe mit `--ab 9001` | Menschen / unentschieden / Alien, je 40 Runden aus beiden Läufen (31.12.2026, mit Garage, Bad, Waffen, Terrarium und Startloch): allein 23 / 0 / 78 %, zu zweit 30 / 45 / 25 %, zu dritt 63 / 0 / 38 %, zu viert 65 / 15 / 20 %, gegen zwei Aliens zu viert 58 / 18 / 25 %, zu fünft 53 / 0 / 48 %, zu sechst 55 / 18 / 28 % (je etwa ± 15). Über alle Besetzungen zusammen 49 / 14 / 37 % (± 6). Zu einer ungeraden Zahl gibt es kein Unentschieden. Eingestellt wird das mit `JAGD.atem` in `jagd/bots/werte.ts`. Eine Runde dauert im Schnitt 190 bis 299 s, bis in die Verlängerung kommen Bots also selten; am Anfang sind sie nach rund 2 s aus dem Schuhkarton |
| Zeichenaufrufe, Dreiecke, Bilder je Sekunde | `probe.szene.messung` in der Konsole von `runde.html` | Güte niedrig, hochkant, einmal im Kreis gedreht, im Mittel / höchstens (01.01.2027): Bad 117.000 / 169.000 Dreiecke, im Spinnentunnel 66.000 / 142.000, Garage 109.000 / 195.000, Wohnzimmer 69.000 / 157.000, überall 43 bis 54 Aufrufe und rund 0,12 MB, die je Bild zur Grafikkarte gehen. Bevor die Dreiecksliste dort liegen blieb, waren es an denselben Stellen 156.000 bis 235.000 Dreiecke und 3,2 bis 4,7 MB. Das ganze Haus hat 294.000 bis 479.000 Dreiecke (Grenzen in `modelle/haus.test.ts`), gezeichnet wird davon nur, was im Bild ist |
| Lautheit der Klänge | `aussteuern()` aus `jagd/klang/probe.ts`, Aufruf steht im Kopf der Datei | Tafeln in `jagd/klang/aussteuerung.ts`: `KLANG_DB` gerechnet, `ECHT_DB` mit Aufnahmen; alle binnen 0,6 dB am Ziel. Das Tanzlied misst `messeTanzlied()`: −17,0 LUFS, Spitze −4,4 dB, am Handy −20,9 |
| Wie weit die Hand alles andere übertönt | `messeAnlauf(20, await tonspur())` ebenda; ohne Tonspur die gerechneten Klänge | 8,5 bis 11 dB (gerechnet 11 bis 14), im besten Terzband der ersten 100 ms nie unter 14 (01.01.2027, mit den neuen Klängen) |

Die ersten drei brauchen vorher `npm run build`. Zeiten hängen am Rechner; verglichen wird nur auf demselben.

### Proben

Seiten ohne Server, mit laufendem Client unter `http://localhost:5173/src/schuhkarton/jagd/proben/`. Die Schalter stehen im Kopf
der gleichnamigen `.ts` oder `.tsx`.

| Seite | Zeigt |
| --- | --- |
| `runde.html?rolle=alien&menschen=3&lage=pflicht` | eine ganze Runde zum Spielen, jeder Raum, jeder Weg, Garten (`garten`, `hindernis`, `tor`, `ausbruch`, `gruen` mit `x=`, `z=`, `winkel=`, `strecke=`, `meldung=1`), Tunnel (`tunnel`, `tunnellang`, `loch`), Rohre (`rohreingang` mit `nr=0…8`, `weit=`, `seite=`, `hinein=1` läuft hinein; `rohr` mit `x=`, `z=`, `winkel=`, `horcht=1`), Kleiderschrank (`schrank` mit `spalte=0…5`, `reihe=0…2`), jede andere Stelle (`ort` mit `x=`, `z=`, `winkel=`, die Hand bei `ax=`, `az=`; ohne Angabe hinter dem Fernseher), Flitzer (`flitzer` mit `faehrt=1`, `aus=<Sekunden>`; `flitzerhand` mit `faehrt=1`, `wirft=<Sekunden>`; `flitzerschlag`; `autostrecke` mit `x=`, `z=`, `winkel=`, `faehrt=1` fährt sie bis zum Ende ab), Schuhkarton (`karton` mit `weg=0…4` für die Art des Auswegs und `auf=` für die Sache, auf der man steht, `einwurf`), Zimmer (`wohn`, `kueche`, `schlaf`, `flur`), oben auf den Möbeln (`oben`), Horchen (`lage=horchen`), Spuren (`lage=spuren`), Ausgänge (`ausgang` mit `art=mauerloch\|…` und `stand=frage\|nichts\|gefunden\|bereit\|offen`, `hinaus`), Durchgänge in Schleife (`hindurch` mit `nr=` oder `kartonweg=0…4`, `rueck=1`), Werkzeuge (`werkzeuge`), Klettern (`klettern`, mit `zieht=1` im Takt), Krachmacher (`krach` mit `nr=`), Schleudern und Aufstehen (`wurf`, alle elf Sekunden, `tippt=` Drücke je Sekunde, `fremd=1` schleudert einen anderen auf einen), Sabotagen (`streich` mit `nr=0…2`, `los=1` löst sie aus, `fremd=1` tut es jemand anderes; `inkursion` mit `nach=<Sekunden>`: als Mensch zieht man den Hebel am Planeten, als Alien dreht man die Zeit zurück), Verstecke (`versteck` mit `art=busch\|schuh\|…`, `nr=`, `quer=1`, `ruht=` Sekunden darin), Reparieren am Ort (`station`, `davor` mit `spiel=` und `dx=`, `dz=` für die Stelle der Hand; `pflicht` mit `spiel=`) und Behaltene (`raus`, mit `alle=1` alle anderen; `selbstraus`; mit `gleich=1` erst nach zwei Sekunden, dann sieht man das Hineinfallen) als gestellte Lage, auch mit Verzug und Verlust auf der Leitung |
| `minispiele.html?spiel=socken` | die siebzehn Minispiele des Alien und die vierzehn mit den Waffen (`spiel=magnet`) mit Zeit und Fehlern, nur das Werkfeld ohne das Haus dahinter; `ab=geht\|weg`, `anpfiff=1`, `punkte=` für einen Zwischenstand, `fehler=1`, `guete=hoch`; im Haus zeigt sie `runde.html` mit `lage=pflicht`, die Waffen mit `lage=waffe&art=klappe&stand=liegt\|hand\|davor\|falsch\|spielt` |
| `knacken.html` | die Knackspiele der Menschen, einzeln oder alle nebeneinander |
| `spiel.html?bild=anleitung` | Anleitung, Übung, Warteraum und Ergebnis mit festem Inhalt; `bild=ergebnis&menschen=4&frei=2` für unentschieden, `zeit=1` für abgelaufene Zeit, `bild=warteraum&menschen=5` zu sechst, `bild=uebung&rolle=alien&schritt=4` für eine Aufgabe der Übung |
| `ameisen.html` | die Ameisenstadt allein, zum Ansehen und Messen; Ziehen dreht, Doppelklick erschreckt sie, `guete=`, `startwert=`, `zeit=` |
| `mensch.html?bild=jagd` | die Menschen in jedem Zustand, `bild=springt_hinein` und so weiter einzeln, `nur=5` nur eine Figur; in `runde.html` spielt man sie mit `skin=5` |

## Anzeige und Steuerung

In der Runde stehen auf dem Bild: oben **eine** kleine Pille (Uhr, Schlüssel, eigene Leben; Antippen öffnet das Menü), für Menschen daneben die
kleine Karte und unter der Pille eine Zeile mit den Werkzeugen, die sie brauchen (jedes in der Farbe seines Ausgangs; blass: fehlt, hell: liegt da, ausgefüllt: dabei, mit Haken: steckt schon), darunter höchstens **ein** Hinweis (horcht das Alien, steht dort stattdessen „Stehen bleiben!“), am Rand die kleinen Pfeile zu den Ausgängen, und unter dem rechten Daumen für Menschen **ein einziger** Knopf, für das Alien vier: Greifen
groß, Horchen, Schlag und Übersicht klein. Mit Tastatur oder Controller steht an jedem Knopf, was ihn drückt. Horchen und Schlag zeigen ihre Pause als Ring. Der Knopf der Menschen springt; ist etwas in Reichweite, tut er stattdessen genau das (Runter, Knacken, Sabotage, Dach, Zappeln, Ziehen …) und zeigt es mit Bild und Wort.
Ist beim Alien etwas kaputt, zeigt ein rotes Zeichen dorthin; steht es davor, wird aus „Greifen“ ein grünes „Reparieren“, mit der Waffe vor ihrem Ausgang „Zumachen“ in dessen Farbe. Ein Knackspiel legt sich als Karte darüber. Wer etwas Neues anzeigen will, ersetzt dafür etwas: Diese
Grenze ist der Sinn der Anzeige. Alles gilt hochkant wie quer, auch die Minispiele.

| | Handy | Tastatur und Maus | Controller |
| --- | --- | --- | --- |
| Mensch läuft, mit **Stick** (voreingestellt) | linker Daumen | WASD oder Pfeile | linker Stick |
| … mit **Finger** (nur am Handy zu wählen) | sie läuft dem Finger nach, ein kurzer Tipp schickt sie hin | – | – |
| Mensch sieht sich um | rechts ziehen, auch von einem Knopf aus | Maus; ein Klick fängt sie, Esc gibt sie frei. Ungefangen: ziehen | rechter Stick |
| Mensch schleicht | Stick nur halb ziehen, der Knauf wird grün; mit Finger: nah an der Figur bleiben, der Ring wird grün | Umschalt halten | Stick halb, LT halten oder Stick drücken (rastet ein, bis man steht) |
| Mensch springt oder tut etwas (hindurch, knacken, zappeln, aufstehen, ziehen, Sabotage) | der eine Knopf unten rechts | Leertaste oder linke Maustaste; E tut nur, was in Reichweite ist, und springt nie | A oder RT |
| Mensch klettert | gegen Tischbein, Möbel oder Hecke laufen, dabei im Takt auf den Knopf; zurücklaufen heißt loslassen | ebenso | ebenso |
| Mensch lässt Seil oder Hakenkanone los; der Churro tanzt | kleiner Knopf neben dem großen | Q | X |
| Mensch schaut auf die Karte | die kleine Karte antippen | M | Y |
| Knackspiel | auf der Karte tippen, ziehen oder halten; „Abbrechen“ darüber | Leertaste, Pfeile, Maus; Q bricht ab | A, linker Stick oder Steuerkreuz; B bricht ab |
| Alien führt die Hand, mit **Finger** (voreingestellt) | Finger ziehen, die Hand liegt genau darunter und ist durchsichtig | Maus, oder WASD und Pfeile (Umschalt: langsam) | linker Stick (LT: langsam) |
| … mit **Stick** (nur am Handy zu wählen) | linker Daumen schiebt sie, wie ein Mensch läuft; getippt wird, wie sonst auch, irgendwo | – | – |
| Alien greift, hebt, weht weg, stellt ab, repariert | dorthin tippen, oder großer Knopf (greift dort, wo die Hand ist). Knapp neben einem Knopf zählt der Tipp für den nächsten, außer dort steht jemand (`eingabe/daneben.ts`) | linke Maustaste oder E | A oder RT |
| Alien haut auf den Boden, mit jemandem in der Hand wirft es ihn | Knopf „Schlag“ oder „Werfen“, die Hand bleibt dabei unter dem anderen Finger | rechte Maustaste oder Leertaste | X |
| Alien horcht | Knopf „Horchen“ | Q | Y |
| Alien sieht das ganze Haus | kleiner Knopf oder, wenn der Finger führt, zwei Finger zusammen | M, 1 oder Mausrad | B |
| Minispiel des Alien | tippen, ziehen, halten | Pfeile und Leertaste, oder Maus; Q geht weg | linker Stick und A; B geht weg |
| Menü, Eingang, Warteraum, Ergebnis | tippen | Pfeile und Eingabetaste, Esc zurück | Steuerkreuz oder Stick, A, B zurück; Start öffnet das Menü |

Die Buchstaben gelten für Xbox; auf dem Bild steht, was auf dem Controller in der Hand steht (PlayStation: Kreuz, Kreis, Quadrat, Dreieck; bei Nintendo liegt A rechts, und A bleibt „ja“).

**Nichts steht vor einem Menschen** (`oberflaeche/platzmachen.ts`). Die Szene sagt in jedem Bild, wo jemand zu sehen ist (`leute()`, beim Alien auch der Kreis, in dem es zupackt; wer an einem Schloss arbeitet, bekommt Platz
für das Schloss dazu), und was über dem Bild liegt, richtet sich danach. Zeichen zu den Ausgängen und der Wegpunkt rücken zur Seite und zeigen von dort hin, am Rand rutschen sie daran entlang und bleiben am Rand. Hinweise
rücken hinunter, sonst hinauf (`Freihalter.tsx`). Ist kein Platz, wird das Zeichen klein und blass (`data-blass`); Uhr, Karte und die Knöpfe unter dem Daumen werden nur durchscheinend und lassen sich weiter drücken;
fest bleibt der Knopf, an dem man gerade zappelt oder zieht, und die Karte beim Knacken.

- **Kein Zittern:** Weg geht es bei Berührung, zurück erst mit deutlich mehr Abstand, und solange es fort ist, bleibt es, wo es ausgewichen ist. Bei den Schildern im Haus gilt dasselbe in Metern.
- **Es verrät nichts:** Ein blasses Zeichen sagt „hier ist jemand“. Deshalb zählt nur, wen der Server diesem Gerät gemeldet hat, wen das Bild auch zeichnet und von dem man etwas sieht (`gezeigte` in `freihalten.ts`). Wer knapp neben dem Bild steht, zählt nicht (`Rahmen`).
  Für Menschen verdecken Mauern und große Möbel, außer durch Glastür und Fenster (`FENSTERGLAS`), für das Alien nur die Möbel, denn seine Wände sind abgeschnitten. Wer etwas
  Neues ausweichen lässt, nimmt diese Liste und nie die Welt; `szene.test.ts` prüft es mit einer echten Runde.
- **Ein neues Feld über dem Bild** kommt in `FELDER` in `Freihalter.tsx`. Bewegt es sich, muss sein `translate` in `jagd.css` `--weg-x` und `--weg-y` dazurechnen.

Getippt wird großzügig: Ein Mensch zählt bis 56 Pixel neben dem Finger als getroffen, denn unter einem Daumen sieht ihn niemand genau.

**Anleitung** (`jagd/oberflaeche/Lernbilder.tsx`): drei Bildfolgen je Rolle zu vier Bildern, dazu ein Titel und ein Satz mit höchstens zwölf Wörtern. Sie sind ein Papiertheater im Pappausschnitt
(`Papier.tsx`): Hintergründe sind flache Bögen ohne Tinte (`Bogen`), nur worauf es ankommt, ist eine ausgeschnittene Figur mit hellem Rand (`Puppe`). Das Umblättern macht allein das CSS (`skj-folge-bild`),
wer weniger Bewegung eingestellt hat, sieht alle vier nebeneinander. Mehr als diese drei Sachen je Rolle gehören in die Übung oder in die Hinweise im Spiel.
Quer am iPhone liegt das Bild fest hinter dem Text (`position: absolute` samt `grid-row: 1 / 2`): Safari rechnet die Höhe eines SVG in einer Rasterzeile sonst nach seiner Breite und schiebt es über die Schrift.

**Kurz üben.** Die Übung ist das echte Spiel: dieselbe Szene, dieselben Knöpfe, dieselben Regeln. Auf dem Gerät läuft dafür eine `Runde` aus dem Kern ohne Server (`uebungslauf.ts`), und
`Uebung.tsx` hängt sie an dieselbe `Spielflaeche` wie eine Runde. Übungsplatz ist das Wohnzimmer mit dem Schuhkarton: ein Kästchen mit einem Schloss, die Säge und das Gitter in ihrer Farbe, sonst ist alles zu.
Die Uhr steht still, nichts geht von selbst kaputt, und gefangen zu werden kostet keine Leben. Der Mensch hat acht Aufgaben (hinaus, zappeln, verstecken, stillhalten, ablenken, Kästchen, Säge, Ausgang), das Alien
sieben (horchen, greifen, in den Schuhkarton, Schlag, benommen greifen, werfen, reparieren). Den Gegner führt ein Drehbuch; was misslingt, beginnt von vorn, und „Überspringen“ steht immer da. Statt des Hinweises
steht der Satz zur Aufgabe, statt der Uhr die Nummer. `uebungslauf.test.ts` spielt beide Rollen ganz durch. Wer im Haus etwas verstellt, sieht dort, ob die Übung noch aufgeht.

- **Als Ladebild:** Wer einen Raum betritt, sieht sie, während `vorrat.ts` baut; unten läuft ein Balken mit, und „Los“ geht erst, wenn alles da ist (höchstens 8 s, `LAEDT_HOECHSTENS`). „Nicht mehr anzeigen“ merkt sich das Gerät
  (`anleitungAus()` in `Anleitung.tsx`), danach gibt es sie nur noch im Eingang, für jede Rolle.
- **Karte ansehen** (`Kartenschau.tsx`) zeigt im Eingang das ganze Haus mit Zimmernamen, Schuhkarton, Ausgängen, Kästchen, Gartentoren, Stellen zum Sabotieren und Dachknopf. Die Legende darunter
  hat fünf Einträge aus Zeichen und ein, zwei Wörtern (`LEGENDE` in `kartendinge.ts`): Start, Schlüssel, Ausgänge (samt Gartentoren), Sabotage (samt Dachknopf), Geheimwege (Tunnel und Rohre). Mehr sollen es nicht werden, eine neue Sorte gehört in einen
  davon. Angetippt steht nur noch da, was dazugehört, größer. Die Geheimwege sieht man nur so, sonst liegt alles übereinander. **Auch jedes Zeichen auf der Karte ist zum Antippen**: Darunter stehen
  dann Titel und Satz genau zu diesem Ding, zum Beispiel was der Riesenlaser anrichtet. Was es gibt, wie es heißt und welches Zeichen ein Finger meint, steht in `kartendinge.ts`; eine neue Sabotage oder ein neuer
  Ausgang braucht dort nichts, nur die Texte `schuhkarton.karte.*`, und ohne sie schlägt der Test an.
  - **Näher heran** (`kartengriff.ts` liest die Finger, `kartenzoom.ts` rechnet, beides ohne React): von 1, dann ist der ganze Garten bis zum Zaun zu sehen, bis 6. Zwei Finger zoomen um den Punkt dazwischen, einer schiebt, ein Doppeltipp
    geht hinein und wieder hinaus, Mausrad und Trackpad zoomen um den Zeiger, dazu + − 0, die Pfeile und zwei Knöpfe. Über die Kante geht es nie hinaus. Wer mehr als 8 Bildpunkte schiebt, tippt nichts an. Die Zeichen wachsen dabei nur ein
    wenig mit (`zeichenmass`), so rücken sie auseinander. Näher heran gehören die Pfeile der Karte (`data-pfeile`), bei 1 und auf den Knöpfen daneben wandern sie wie überall.
  - **Plan oder Echt**: „Echt“ zeigt die Welt des Spiels von oben (`jagd/kartenwelt.ts`), aus denselben Modellen wie in der Runde, mit abgeschnittenen Wänden wie beim Alien und überall hell. Was in `haus.ts` oder `dinge.ts` dazukommt, steht
    damit auch hier. Wie groß die Karte ist, sagt `PLAN` in `kartendinge.ts` aus `GRUND` und `AUSSENWAENDE`. Beide Ansichten zeigen denselben Ausschnitt in Metern, und die Zeichen liegen in derselben Zeichnung darüber. Geladen wird die echte
    Welt erst beim ersten Antippen, bis zu ihrem ersten Bild bleibt der Plan stehen. Gezeichnet wird nur, wenn sich der Ausschnitt ändert, und beim Schließen wird alles frei. Kann das Gerät kein WebGL, bleibt der Plan, und darunter steht,
    warum. Gemerkt wird die Ansicht auf dem Gerät (`schuhkarton-karte`). In der Runde gibt es sie nicht; dort bleibt die kleine Karte, wie sie ist.

**Finger, Tasten oder Controller** (`jagd/eingabe/geraet.ts`): Es gilt, was zuletzt benutzt wurde, und danach richtet sich, was auf den Knöpfen steht: der Name der Taste, das Zeichen des Controllers, beim Finger
nichts (`Zeichen.tsx`). Der Bildschirm-Stick ist nur beim Finger da. Anstecken geht jederzeit, auch mitten in der Runde; der erste Knopf schaltet dabei nur um und tut noch nichts. Der Server erfährt davon nichts,
er bekommt dieselben Befehle `laufen` und `hand`.

- **Wer gerade zuhört** (`padquelle.ts`): Der Controller wird an einer Stelle abgefragt und geht immer an den obersten Empfänger, erst das Fenster, dann das Knack- oder Minispiel, dann die Runde. Ein Knopf, der beim Wechsel noch
  unten ist, zählt erst nach dem Loslassen: So springt niemand, weil er gerade ein Menü bestätigt hat. Wer etwas Neues baut, das Knöpfe braucht, ruft `empfangePad({ rang, bild })`.
- **Kurven** (`padwerte.ts`): Totzone als Kreis; der Laufstick steigt flach, damit halb gezogen sicher leise ist, der Blickstick ist in der Mitte fein und am Rand schnell.
- **Wandern** (`navigation.ts`): In Menüs und außerhalb der Runde springen Pfeile, Steuerkreuz und Stick zum nächsten Knopf in dieser Richtung. Ein Fenster markiert mit `data-pad-haupt`, wo der Rahmen anfängt, und mit
  `data-pad-zurueck`, was B oder Esc drückt.
- **Zeiger in den Minispielen** (`Buehne.tsx`): Ein Spiel, das auf das Bild tippen lässt, gibt der Bühne `zeiger={{ ab, halte }}`. Damit führen Stick oder Pfeile einen Zeiger von Halt zu Halt (ohne `halte` fliegt er frei),
  und das Spiel bekommt dieselben Aufrufe wie vom Finger. `minispiele.test.tsx` spielt alle siebzehn mit Controller und mit Tasten durch, `Waffe.test.tsx` die vierzehn Waffen.
- **Kamera drehen**: ein Regler im Menü, neun Stufen von 0,4- bis 2,4-mal so schnell, für Finger, Maus und Blickstick, je Gerät gemerkt (`empfindlichkeit.ts`). Er steht nur beim Menschen da: Das Alien dreht seine Kamera nicht.

**Zwei Arten zu steuern** (`jagd/eingabe/steuerung.ts`) gibt es nur am Touchscreen: Jede Rolle kann auch das, was die andere voreingestellt hat. Umgestellt wird im Menü an der Uhr, auch mitten in der Runde, oder unter der Anleitung;
jede Rolle merkt sich ihre Wahl für sich, auf diesem Gerät. Überall ist es dieselbe Wahl aus zwei Symbolen, Stick und Finger, unter der Überschrift „Steuerung“ (`Steuerungswahl.tsx`). Mit Tasten oder Controller steht an derselben Stelle kurz, was welche tut (`Belegung.tsx`).

- **Dem Finger nach** (`nachlauf.ts`): Sie läuft, solange er liegt, und steht, sobald er abhebt; sonst wäre niemand rechtzeitig still. Wie schnell, sagt der Abstand auf dem Bildschirm, nicht am Boden:
  Den sieht man flach von hinten. Wer in den rechten 40 % des Bilds aufsetzt (`DREHSEITE`), dreht den Blick; links aufgesetzt darf der Finger zum Laufen überallhin. Ein Tipp schickt sie bis zur Stelle; steht etwas im Weg, gibt sie nach 0,4 s auf. Der Ring am Boden zeigt, wohin.
- **Hand mit Stick** (`Handfuehrung.schiebe`): Das Ziel läuft ihr gerade so weit voraus, dass sie nicht schon wieder bremst (`vorlauf`), bei vollem Ausschlag so weit, dass sie rechtzeitig über Möbel steigt.
  Lässt man los, gleitet sie auf dem kürzesten Bremsweg aus (`auslauf`, knapp 1 m), und an Schränken springt sie auf die andere Seite. Die Kamera bleibt dabei enger an ihr (`Alienkamera.eng`), weil kein Finger sie mehr im Bild hält.
- In beiden Arten bleiben alle Knöpfe, wie sie sind.

**Zuschauen.** Wer entkommen ist oder für immer gefangen, spielt nicht mehr mit und schaut frei zu (`jagd/zuschauerkamera.ts`, reines Rechnen; die Szene stellt sie nur hin). Drei Arten, ohne Menü dazwischen:

- **Ganzes Haus**: dieselbe Übersicht wie beim Alien. Damit beginnt es, nach einem Flug von der eigenen Figur hinauf. Wen das Alien behält, der sieht erst zu Ende, wie er ins Einmachglas kommt (`glasfilm` in `sabotagefilm.ts`);
  von dort fliegt die Kamera hinauf, und erst dann stehen Knöpfe und Hinweis da.
- **Fliegen**: Sobald man den Stick bewegt oder am Bild zieht, fliegt man, dorthin, wohin man schaut, dicht am Boden mit 8 m/s, ganz oben mit 30. Es geht durch alles hindurch, aber nicht unter den Boden und nicht weit
  über den Garten hinaus; wer in einem Möbel stehen bleibt, gleitet hinaus.
- **Folgen**: die Kamera hängt hinter dem Alien oder einem Mitspieler wie sonst hinter der eigenen Figur. Der Stick löst sie wieder. Ist er weg, geht es zurück über das Haus.
  Sie geht auch mit unter die Dielen, in die Rohre und zu einem Ausgang hinaus: Gezeichnet wird immer die Ebene dessen, dem man zuschaut, und sein Ring liegt dort, wo er steht.

| Zuschauen | Handy | Tastatur und Maus | Controller |
| --- | --- | --- | --- |
| Fliegen | linker Daumen | WASD oder Pfeile, Leertaste hinauf, Umschalt hinab | linker Stick, RT hinauf, LT hinab |
| Umsehen | rechts ziehen | Maus | rechter Stick |
| Vor und zurück | zwei Finger auseinander und zusammen | Mausrad | – |
| „Ganzes Haus“ oder „Fliegen“ | Knopf | M | B |
| „Folgen“, reihum: das Alien oder beide, dann jeder, der noch da ist | Knopf, oder ein Gesicht unter der Uhr antippen | E | Y |

Weit oben sind die Wände abgeschnitten und vom Alien ist nur die Hand mit dem Unterarm da, weiter unten steht beides ganz; dazwischen liegen zwei Meter Abstand (`UMSCHALTEN`), damit an der Grenze nichts flackert. Um jeden
Mitspieler liegt ein Ring in seiner Farbe, von weitem größer. Am Protokoll ändert das nichts: Wer nicht mehr mitspielt, bekam schon immer alles zu sehen. Eingabe: `eingabe/zuschauer.ts`; Anzeige: `oberflaeche/Zuschauen.tsx`.
Zum Ansehen: `runde.html?lage=selbstraus`, mit `nach=5` spielt man vorher noch fünf Sekunden und sieht Film und Flug.

Das Menü an der Uhr öffnet zwei Regler, Musik und Geräusche, den Schalter für die Vibration und die Steuerung. Die Regler stellen die gemeinsame Ton-Einstellung aus
`packages/client/src/klang.ts`; sie gilt also in allen Spielen und bleibt nach dem Neuladen. Die Vibration merkt sich das Gerät; der Schalter steht nur da, wo auch etwas vibrieren kann. Wer sie am Handy selbst abgestellt hat, spürt auch hier nichts.

**Vibration** (`jagd/gefuehl/`): am Handy über `fuehlen.ts`, mit dem Controller in der Hand über dessen Motoren. `zuordnung.ts` sagt zu jedem Ereignis, was man spürt, wie `klang/zuordnung.ts` für den Ton; die Tafel ist vollständig, still
bleibt eines nur mit Grund. Eigenes ist stark, Fremdes höchstens ein Tick, und die Entfernung zählt nur bei dem, was dieses Gerät ohnehin zeigt oder hören lässt: Rütteln darf niemanden verraten.

- **Nie zu viel** (`motor.ts`): Je Sekunde ist nur ein kleines Stück erlaubt. Jedes Gefühl hat einen Rang von 0 (eigener Knopf) bis 3 (entscheidet die Runde); Wichtiges bekommt mehr und unterbricht Unwichtiges, nie umgekehrt.
- **Neues Ereignis im Kern:** eine Zeile in `zuordnung.ts`; ohne sie bricht die Typprüfung.
- **Die Filme**: Was im Bild ein Geräusch macht (`beiKlang` in `szene.ts`), steht in `FILMSTOESSE`, ebenfalls vollständig, und kommt im selben Augenblick wie der Ton. Im eigenen Film spürt man alles, von der Sabotage eines anderen nur den
  Einschlag und nur in der Nähe. Das Alien spürt davon nichts, es bekommt die Panne.
- **Ein Augenblick in einer Szene**, den weder der Server noch `beiKlang` meldet: `ruettle('einschlag')` aus `stoesse.ts`, genau dann, wenn es im Bild geschieht. Es gibt `klick`, `schuss`, `einschlag` und `beben`; ein zweiter Wert macht es schwächer.
- **Am eigenen Knopf** (gelungen, daneben): die kurzen Muster aus `schuhkarton/oberflaeche/fuehlbar.ts`.
