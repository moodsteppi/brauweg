# Schuhkarton

Rundenspiel für einen bis vier Leute, eigene Seite `/schuhkarton`, kein `GameModule` und kein Kartentisch.
Ein riesiges, freundliches Alien hat im Wohnzimmer ein kleines Haus aus Pappe stehen, und darin beginnen einer bis drei kleine Menschen.
Sie brechen aus, kommen im Haus des Alien heraus, sammeln dort Schlüssel, suchen einen Ausgang und das Werkzeug dafür, brechen aus und rennen durch den
Garten zum Tor. Das Alien läuft durch seine vier Zimmer, springt über die Mauern und ihnen in den Garten nach, greift nach ihnen, hebt Tische hoch, haut mit der Faust auf den Boden und stellt alle, die es erwischt, unter
Gläser. Wen es dreimal fängt, den behält es als Haustier. Unterdessen geht in seinem Haus ab und zu etwas kaputt, manches davon mit Absicht. Leere Plätze spielen Bots.

Im Code heißt das Spiel **Fangjagd** und liegt in `jagd/`. Seine vier Fassungen: bis zum 25.12.2026 eine offene Schachtel, aus der
man mit gebauten Leitern kletterte; dann ein Haus mit fünf Zimmern ([`SCHUHKARTON-HAUS-PLAN.md`](SCHUHKARTON-HAUS-PLAN.md)); dann ein
einziger großer Raum mit Verstecken, Knackspielen und Spuren ([`SCHUHKARTON-OFFENES-HAUS-PLAN.md`](SCHUHKARTON-OFFENES-HAUS-PLAN.md));
seit dem 27.12.2026 das kleine Haus im Riesenhaus, mit Faustschlag, Zerstörung und Pannen
([`SCHUHKARTON-RIESENHAUS-PLAN.md`](SCHUHKARTON-RIESENHAUS-PLAN.md)). Seit dem 28.12.2026 kann man unter dem Boden laufen, und
geflohen ist erst, wer durch das Gartentor ist; dazu kamen an dem Tag die sieben Ausgänge mit ihren Werkzeugen und der Weg des Alien über die Mauern. Die Pläne sagen, warum, das Alte liegt im Verlauf. Die
Zahlen sind mit Bots eingestellt und noch nicht mit Leuten erspielt.

Sichtbar ist das Spiel auf Staging und in der Entwicklung, in der Produktion nicht
(`packages/server/src/umfang.ts` und `packages/client/src/umfang.ts`, Kennung `schuhkarton`).

## Regeln

Ein Alien gegen einen bis fünf Menschen, also **zwei bis sechs Plätze**; voreingestellt sind vier (`PLAETZE_VORGABE` in `jagd/protokoll.ts`). Leere Plätze spielen Bots.

Jede Zahl steht in `packages/schuhkarton-kern/src/jagd/werte.ts`, jedes Maß in `jagd/arena.ts`, `jagd/grund.ts` (Garten) und `jagd/tunnel.ts`, sonst nirgends. Die Tabellen
hier sind zum Nachlesen; weichen sie ab, gilt der Code.

### Ziel

- Eine Runde dauert höchstens 300 s, die letzten 45 s heißen **Endspurt**.
- **Die Mehrheit entscheidet.** Sind am Ende mehr Menschen durch ein Gartentor als nicht, gewinnen die Menschen, und zwar alle, auch wer es
  selbst nicht geschafft hat. Hat das Alien mehr behalten, gewinnt es. Bei genau der Hälfte ist es **unentschieden** (`sieger: 'unentschieden'`).
- **Wer zum dritten Mal gefangen wird, ist raus**, und zwar nur er: Das Alien behält ihn als Haustier, für alle zu sehen in einem Körbchen auf dem
  Riesensofa. Die anderen spielen weiter und brauchen ab da nur noch so viele Schlüssel, wie zu so wenigen nötig wären; schon geholte bleiben.
- Gespielt wird, bis niemand mehr im Haus ist, auch wenn die Mehrheit schon feststeht. Läuft vorher die Zeit ab, zählt für das Alien, wer noch
  drin ist. Beides rechnet `siegerVon` in `wertung.ts`.
- Ist beim Abpfiff noch jemand im Garten oder steigt gerade hinaus, läuft die Runde bis zu 24 s weiter.

### Das Haus

68 × 46 m, vier Zimmer im Ring, dazwischen zwei dicke Mauern über Kreuz. Im Wohnzimmer steht das kleine Haus, 16 × 12 m, und dort beginnt man bloß.

```
 x 0                          34                          68
 z 0  +------------------------+--------------------------+
      |  Mauerloch (x 14)      o  Werkstatt    Klappe (x 50, z 0), Oberlicht (x 62)
      |  Schlafzimmer (Schnee) Tür (Farbe)                |
      |  Luke (x 2, z 19)      |                          |
 z 23 +-o----------- Tür ------+--------- Tür ----------o-+
      |  Wohnzimmer            |  Küche       (Schnee)    > Fenster (x 67, z 26, über die Kommode)
      <  Gitter (z 29)         |                          |
      |  +------------+       Tür                         |
      |  | kleines    |        |            (Mehl)        |
      |  | Haus       Haustür  |                          > Abfluss (x 67, z 45)
 z 46 +--+------------+--------o--------------------------+   vorn ist unten; o ist ein Mauseloch
```

- **Aus dem kleinen Haus** führen vier Wege, alle offen: Haustür, Hintertür und Mauseloch, und die beiden Löcher in die Tunnel.
- **Tunnel.** 15 Löcher führen unter den Boden, zwei davon im kleinen Haus und **eines dicht neben jedem Glas** (`GLASLOECHER` in `arena.ts`). Dort unten **läuft** man frei herum, doppelt so schnell wie oben, und
  sucht sich aus, wo man wieder hinaufklettert. Die Löcher gehören zu vier Netzen, jedes mit seiner Farbe am Rand; zwischen den Netzen gibt es
  keinen Weg. Zwei sind eine Reihe aus vier Löchern, eines eine Gabel mit dreien, und unter der Mitte liegt eine Kreuzung mit je einem Loch in jedem Zimmer. Die Hand kommt nicht hinunter, aber beim Horchen spürt das Alien
  jeden, der dort ist. Durch jedes Loch fällt Licht; lauert die Hand darüber, wird es rot.
  Die Löcher an den Gläsern gibt es, weil das Alien sonst neben einem vollen Glas wartete, jeden beim Herauskommen umwarf und gleich wieder hineinsteckte.
  Wer frei wird, steht deshalb auf der Seite zum Loch und ist mit einem Druck auf den großen Knopf unten.
- Durch die dicken Mauern führen außerdem vier **Mauselöcher**. Die Türen sind so groß wie das Alien.
- **Schlüssel zuerst.** Im Haus stehen verschlossene Kästchen; über ihnen schwebt ein Schlüssel. Ohne alle nötigen
  Schlüssel lässt sich kein Ausgang knacken. Es sind immer zwei bis drei Kästchen mehr da als nötig.
- **Sieben Ausgänge, drei gehen.** Welche drei, würfelt jede Runde neu; die anderen vier sind zugenagelt. Die Menschen wissen es am Anfang nicht: Überall
  hängt ein gelbes Fragezeichen, auf der Karte auch. Wer auf 7,5 m herankommt und freie Sicht hat, sieht, ob es hinausgeht, und ab da wissen es alle.
  Sind alle drei gefunden, die gehen, oder alle vier, die nicht gehen, ist der Rest klar. Das Alien weiß es von Anfang an, es wohnt dort.
- **Jeder Ausgang braucht sein Werkzeug** (Tabelle). Es liegt in einem anderen Zimmer als der Ausgang, an einer von 16 Ablagen (`ABLAGEN`), und schwebt dort über einem gelben Ring. Ab 11 m
  fällt es einem auf und steht dann bei allen auf der Karte; wer darüberläuft, hat es, und zwar für alle, wie die Schlüssel. Wer es aufhebt, erfährt
  nebenbei, wo der Ausgang dazu ist. Neben dem Schild jedes Ausgangs hängt ein Bild des Werkzeugs. Regeln in `jagd/erkunden.ts`, Zahlen in `ERKUNDEN`.
- Einmal geknackt, bleibt ein Ausgang für alle offen.
- **Vor dem Haus** liegt links, oben und rechts ein **Garten**, ringsum ein Zaun mit drei Toren. Von keinem Ausgang ist ein Tor geradeaus zu
  erreichen: Dazwischen liegen Hecken, Zäune, Kästen und Bäche mit Trittsteinen; wer danebentritt, watet mit 0,42-fachem Tempo. Ein geübter Läufer
  braucht 14 bis 18 s, damit das Alien auch von der anderen Seite des Hauses noch hinkommt.
- **Klettern** muss man an Rankhecke, Efeumauer und Holzstoß, auf jedem Weg mindestens dreimal: dagegenlaufen, dann geht es mit 0,9 m/s nach oben und
  sonst nirgendwohin, je Hecke knapp drei Sekunden. **Wer den großen Knopf drückt („Ziehen“), ist schneller oben:** Im Takt gedrückt (0,40 bis 0,65 s nach dem
  letzten Zug, dann ist der Ring am Knopf und der Knopf grün) bringt ein Zug 28 cm, wild gehämmert 4,5 cm; mit gutem Takt dauert eine Hecke rund ein Drittel
  kürzer. Zahlen in `KLETTERN.zug`, Regeln in `bewegung.ts`. Springen heißt loslassen. Die Hand braucht 0,95 s, um einen abzupflücken, doppelt so lange wie
  sonst, und genau so lange hat man Zeit, sich fallen zu lassen. Greift sie daneben, hängt sie 3,6 s in den Ranken. Das Alien selbst steigt darüber weg.
- **Im Garten ist man immer zu hören.** Tritt jemand hinaus, bekommt das Alien einen Alarm, und solange er dort ist, zeigt ein Pfeil auf ihn.
  Es läuft ihm durch Haustür, Balkontür oder Werkstatttor nach und kann ihn bis zum Tor fangen.

| Ausgang | Wo | Werkzeug | Was man sieht |
| --- | --- | --- | --- |
| `klappe` | Werkstatt | Schraubenzieher | Katzenklappe in der Haustür |
| `fenster` | Küche, von der Kommode aus | Brechstange | |
| `luke` | Schlafzimmer | Bolzenschneider | Kellerluke im Boden |
| `gitter` | Wohnzimmer | Säge | Lüftungsgitter |
| `mauerloch` | Schlafzimmer | Spitzhacke | ein Loch in der Wand voller Trümmer; aufgehackt liegen sie daneben |
| `oberlicht` | Werkstatt | Greifhaken | ein Fenster in 4,2 m Höhe; danach hängt ein Seil herunter, an dem man in 1,7 s hinaufklettert |
| `abfluss` | Küche | Pömpel | ein dickes Rohr mit einem Pfropfen darin |

| Menschen | Kästchen mit Schlüssel | davon nötig | Riegel je Kästchen | Riegel je Ausgang |
| --- | --- | --- | --- | --- |
| 1 | 6 | 3 | 3 | 1 |
| 2 | 7 | 5 | 3 | 2 |
| 3 | 9 | 7 | 3 | 3 |
| 4 | 9 | 7 | 4 | 4 |
| 5 | 9 | 7 | 4 | 5 |

Wer allein ist, muss alles selbst ablaufen und braucht deshalb weniger Schlüssel; an den Ausgängen sind es weniger Riegel als früher, weil das Suchen dazugekommen ist.
Mehr als neun Kästchen gibt es nicht. Zu viert und zu fünft hat deshalb jedes einen Riegel mehr, und mehrere knacken zusammen an einem.
Drei bis vier Spiele je Kästchen heißt: Meist horcht das Alien einmal dazwischen. Dann bricht man ab und macht danach weiter.

### Knacken

Wer am Kästchen, am Ausgang oder am besetzten Glas den großen Knopf drückt, bekommt ein kurzes Geschicklichkeitsspiel, je Riegel eins.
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
| `hebel` | links und rechts im Wechsel tippen, nur am Glas: 14 Züge | |

- **Jedes Spiel hat seine eigene Bewegung**, keine kommt zweimal vor: Zeitpunkt treffen, rubbeln, Reihenfolge sehen, führen, suchen, merken,
  ausgleichen. Wer eines dazunimmt, prüft das zuerst. Eines dauert einen geübten Menschen zwei bis dreieinhalb Sekunden; länger ist
  niemand vor der Hand sicher.
- Ein Fehler sperrt 0,7 s, gerechnet ab dem Fehler auf dem eigenen Bildschirm, und **scheppert**: Das hört das Alien, erfährt aber nicht, wo. Wer weiterknackt, ist beim Horchen ohnehin zu hören; wer abbricht, ist sofort still, auch gleich nach einem Fehler.
- Wer im Glas sitzt, hilft am Hebel mit, sobald außen jemand anfasst.

### Verstecken

Im ganzen Haus stehen 61 **Dinge**, von jeder freien Stelle ist das nächste höchstens 7,5 m entfernt (`VERSTECKWEITE`, geprüft in
`jagd-arena.test.ts`). Wer darunter oder darin steckt, fehlt in der Sicht des Alien; nur wer eben erst hineinläuft, ist noch 0,8 s zu sehen.

| | Was | Das Alien |
| --- | --- | --- |
| schwer | Tisch, Bett, Bank, Hocker, Karton, Schuh, Tasse, Kissen | **hebt** es hoch. Solange es etwas hält, fängt es niemanden. Tippt es irgendwohin, stellt es das Ding dort ab und kann 0,7 s später wieder greifen |
| leicht | Busch, Papierhaufen, Zeitung | **weht** es 4 bis 7 m weit weg und wartet danach 1 s |

- **Hinein und heraus geht es mit einem Satz** (`jagd/schluepfen.ts`, Zahlen in `SCHLUPF`): 0,2 s lang führt das Spiel die Figur über den Rand, lenken, springen
  und den großen Knopf drücken kann man so lange nicht. In Busch und Papierhaufen springt sie, in den Schuh klettert sie, Karton, Tasse und Kissen hebt sie an,
  unter Möbel und Zeitung rutscht sie (`WEISE` in `jagd/schlupf.ts` des Clients). Das Ding bewegt sich mit, das sieht auch das Alien, wenn es hinschaut.
  - Fangen und umwerfen kann es einen auch mitten im Satz. Wer herauskommt, ist sofort zu sehen; hinein gelten die 0,8 s wie bisher.
  - Wer nur eine Ecke streift oder dahinter keinen Platz hat (Tischbein, Wand), läuft einfach weiter. Hebt das Alien das Ding weg, endet der Satz.
  - Wie hoch sie dabei springt, ist nur Bild: Für die Regeln bleibt sie am Boden. Der Übungslauf kommt ohne den Satz aus.
- Hat es ein Ding in der Hand und tippt auf den, der darunter saß, stellt es das Ding **daneben** ab und greift gleich nach ihm.
- Kästchen, Gläser und Möbel bleiben stehen. Auf Möbel in Menschengröße klettert man, die Riesenmöbel sind zu hoch.

### Krachmacher

Im Haus liegen 49 Dinge am Boden, die Töne machen (`jagd/krach.ts`). Wer darauftritt, den hört das Alien, aber nur ganz grob: Auf der Seite, aus der es
kam, leuchtet 2,4 s lang der Bildrand, eine von acht Himmelsrichtungen, ein wenig verwackelt. Wo genau, was und wer, erfährt es nicht. Man selbst ist
danach 1,5 s laut, eine Schallwelle fände einen also auch im Stehen.

| Leise kommt man daran vorbei | |
| --- | --- |
| nur mit einem Sprung oder außen herum | Quietscheente, Luftpolsterfolie, Schnur mit Glöckchen, Dosenturm, Klaviermatte, Murmeln |
| auch schleichend | knarrende Diele, Krümel |

- In jeder Tür liegt etwas, und in jeder bleibt eine schmale Stelle frei. Leise zu sein soll Mühe machen, aber es soll gehen (`jagd-krach.test.ts`).
- Ist das Alien gerade beim Reparieren, hört es nichts.

### Spuren

- **Jeder Tritt bleibt stehen**, überall im Haus, in der Farbe dessen, der lief: 40 s lang, blasser gegen Ende. Zu dritt wird es schnell
  bunt; das ist so gedacht. Springen lässt Lücken; unter dem Boden und auf Möbeln bleibt nichts zurück.
- Im **Schnee** (vor dem Kühlschrank in der Küche und um die Schneekugel im Schlafzimmer) und 16 Tritte lang nach einer **Lache**
  (umgekippte Farbeimer, Mehl) sind sie kräftiger und halten 80 s.
- Das Alien sieht sie wie alles andere nur im Licht seiner Hand. Der Blaue hinterlässt ein helleres Blau als seine Jacke, sonst
  verschwände er auf dem blauen Teppich.
- Platz ist für 360 Abdrücke, danach überschreibt der neue den ältesten.

### Alien

- **Über alle Mauern.** Die Hand fährt geradeaus dorthin, wohin der Finger zeigt, auch in ein anderes Zimmer und in den Garten; Türen braucht sie nicht. Sehen, greifen,
  schlagen und reparieren kann sie weiterhin nur, wovon sie keine Mauer trennt. Der Körper kommt nach: durch die Tür, wenn das kaum länger ist, sonst mit einem Satz über die
  Mauer. Den sehen die Menschen kommen, und wo es landet, staubt und bebt es.
- **Sehen.** Einen Lichtkreis von 9,5 m um seine Hand, sonst ist das Haus dunkel; durch Mauern reicht er nicht, durch Türen schon. Nur
  darin gibt es für es Menschen, Spuren und den Stand eines Ausgangs. Die Übersicht zeigt das ganze Haus, aber nicht mehr Licht.
- **Horchen.** Eine Fähigkeit mit eigenem Knopf und 8 s Pause: Es klopft auf den Boden, **eine** kleine Welle läuft voraus und findet niemanden, 0,52 s später kommt die große **Schallwelle**,
  durchs ganze Haus, auch durch Mauern, 24 m in der Sekunde. Sie verrät, wer sich in dem Augenblick bewegt oder an etwas arbeitet, in dem sie bei ihm ankommt, und nur die
  Stelle, an der er da war: im Bild als Ringe auf dem Boden, sonst als Gesicht mit Pfeil am Rand, jeweils in seiner Farbe, 3 s lang.
  - **Dagegen hilft:** stillhalten, schleichen (bis 2,7 von 4,8 m/s), in einem Versteck stecken, im Mauseloch sein. **Unter dem Boden hilft nichts:** Dort spürt es jeden, auch wer
    stillhält. Auch wer in der Luft ist, wird gehört.
  - **Arbeit hört es immer** (`amWerk` in `jagd/horchen.ts`): Wer an einem Kästchen, einem Ausgang oder einem Glas sitzt, wird gefunden, auch wenn er gerade nichts antippt. Da hilft nur,
    abzubrechen und stillzuhalten; was schon geknackt ist, bleibt. Nach einem Streich ist man 3 s lang zu hören, auch wer danach stillhält.
    Computergegner brechen deshalb ab, kurz bevor die Welle da ist, und machen danach weiter.
  - **Die Menschen sehen und hören die Wellen kommen.** Erst steht da, dass es horcht, höchstens 1,1 s vor der großen „Stehen bleiben!“, groß und am
    ganzen Bildrand: rot, solange man sich rührt, grün, sobald man steht. Wer gerade arbeitet, liest sofort „Abbrechen und stillhalten!“, und der Knopf dafür drängt. Danach steht da, ob es gut ging. 0,2 s verzeiht das Spiel für Leitung und Daumen.
  - Sonst erfährt das Alien über niemanden etwas, den es nicht sieht, außer im Garten. Dauerhafte Pfeile im Haus gibt es nicht mehr: Vor ihnen war niemand versteckt.
- **Greifen: einmal tippen.** Gemeint ist, wer im Umkreis von 1,7 m um den Finger am nächsten steht. Die Hand schießt hin, holt 0,45 s aus,
  für alle zu sehen, und zielt dorthin, wo er dann wäre: Wer steht oder geradeaus rennt, hängt also darin. Entkommen kann, wer beim Schatten
  sofort einen Haken schlägt oder verschwindet. Daneben kostet 0,8 s. Neben einem besetzten Glas dauert das Ausholen doppelt so lange,
  sonst lohnte es sich, dort zu lauern. Steht dort niemand, aber ein Ding, hebt oder weht sie das.
- **Faustschlag.** Nach 0,45 s Ausholen kracht die Faust dort auf den Boden, wo die Hand ist. Die Welle wirft alle im Umkreis von 5,5 m
  um, auch wer im Versteck sitzt, aber nicht durch Mauern. Wer liegt, liegt gut eine Sekunde; die Hand greift schon nach 0,4 s wieder.
  Der nächste Schlag geht erst nach 9 s.
- **Zerstörung.** Was die Faust direkt trifft (bis 1,1 m daneben), geht kaputt und bleibt es bis zum Ende der Runde: jedes Ding und jedes
  Stück Wand des kleinen Hauses. Im Boden bleibt eine Delle mit Rissen. Mit den Dingen verschwinden Verstecke, durch die Wände entstehen neue Wege.
- **Die Hand** schafft 10,4 m/s, gut doppelt so viel wie ein Mensch. Schneller (bis 28.12.2026 waren es 13) war sie in einem Zimmer überall zugleich.
- **Tragen.** Wer in der Hand hängt, wird von allein zum nächsten Glas gebracht, höchstens 10 s lang. Wer rast, kommt bis auf
  5,5 s herunter. Das reicht selten, denn von fast überall ist die Hand vorher am Glas: Es gelingt, wenn das Alien trödelt oder jemanden aus der
  letzten Ecke des Gartens holt. Entwischt jemand, greift die Hand 1,2 s nicht.
- **Glas.** Vier Stück, in jedem Zimmer eins. Von selbst geht es nach 25 s auf; ist niemand mehr frei, schon 10 s nach dem letzten Fang.
  - **Das Spiel im Glas.** Auf der Scheibe leuchten nacheinander zehn Stellen auf (fünf, wenn alle fest sitzen), um jede zieht sich ein Ring
    zusammen. Wer sie trifft, wenn er sitzt, schlägt einen Sprung hinein: höchstens 0,12 s daneben zählt ganz, bis 0,26 s zu 60 %. Fehlerlos
    gespielt springt das Glas ein Viertel früher auf. Hilft jemand von außen, tippt man stattdessen mit.

### Karte und Wegpunkt

Damit Menschen sich in vier Zimmern zurechtfinden: Oben rechts liegt eine kleine **Karte** (Antippen macht sie groß) mit Zimmern, Kästchen, die
noch zu sind, Werkzeugen, die man liegen sah, Ausgängen (Fragezeichen, solange niemand dort war, rotes Kreuz, wenn vernagelt), Mitspielern, Gläsern und immer den Tunneln samt ihren Löchern, jedes Netz in seiner Farbe; groß oder unter dem Boden sind sie kräftiger gezeichnet;
im Garten rückt sie weg, bis die Tore darauf sind. Über der nächsten Stelle, zu der man muss, schwebt ein
**Zeichen** mit den Metern bis zum Ziel. Es führt von Tür zu Tür zum nächsten Kästchen. Sind genug Schlüssel da, führt es zu einem Ausgang, an dem nichts mehr fehlt, sonst zu einem Werkzeug, das daliegt, sonst zu einem
Ausgang, vor dem noch niemand stand; im Garten zum Tor, unter dem Boden zum günstigsten Loch. Wo ein Werkzeug liegt, das noch keiner gesehen hat, sagt es nicht. Es klebt am
Bildrand, wenn man woanders hinsieht. Beides verrät nichts über das Alien, und das Alien hat beides nicht.

**Kleine grüne Pfeile** zeigen beiden Rollen, wo es hinausgeht: zu jedem Ausgang, von dem man weiß, dass er geht, blass, solange Schlüssel oder Werkzeug fehlen, hell,
wenn er offen ist. Den Menschen zeigen gelbe runde Pfeile dazu jedes Werkzeug, das sie liegen sahen. Ist jemand im Garten, zeigen sie auf die Tore. Wohin schon das Zeichen führt, zeigt kein zweiter Pfeil.
**Trägt das Alien jemanden,** zeigen stattdessen blaue Zeichen zu allen vier Gläsern, das nächste groß und golden; die Pfeile zu den Ausgängen sind so lange weg.

## Pannen

Im Haus des Alien geht hin und wieder etwas kaputt und stört **nur das Alien**, die Menschen nie. Es darf bleiben und damit weiterspielen. Heil
wird es erst, wenn es **selbst hinläuft**, dort den großen Knopf drückt und ein Minispiel schafft. Solange ist es weg: Die Menschen haben freie Bahn. Jedes Spiel hat
seinen festen Ort im Haus, das Rohr in der Küche, den Lichtschalter im Schlafzimmer; ein rotes Zeichen zeigt die Richtung, und steht die Hand davor
(3,2 m), wird es grün. Das Spiel geht genau dort auf, wo das kaputte Ding steht. Danach muss es alle neu suchen. Regeln in `jagd/pflicht.ts`, Zahlen in `PANNE` und `WEG`, die Orte in `STATIONEN` (`arena.ts`).

| Störung | Spiele | Was es das Alien kostet |
| --- | --- | --- |
| `dunkel` | `kabel` (das Licht ist aus), `lampe` (Sicherungen durch), `schalter` (jemand hat das Licht ausgemacht) | halber Lichtkreis; die Menschen sehen so gut wie vorher |
| `spurlos` | `suppe` (alles voller Rauch), `rohr` (Rohrbruch, alles nass) | keine Spuren am Boden, bei Rauch dazu drei Viertel des Lichtkreises |
| `taub` | `kessel` (er pfeift ohne Ende), `teller` (es klirrt) | es kann nicht horchen |
| `zaeh` | `fliege` (sie kitzelt), `muell` (klebt an den Fingern) | jede Pause der Hand dauert 1,6-mal so lange |
| `langsam` | `socken` (nasse, kalte Füße), `katze` (hängt am Bein) | nur noch 68 % so schnell |
| `faustlos` | `buecher` (das Regal wackelt) | es kann nicht schlagen |

- Zwölf Spiele, aber nur sechs Störungen: Sonst müsste man für jedes eine neue Regel lernen. Es ist nie zweierlei auf einmal kaputt, und
  ein Spiel kommt erst wieder, wenn fünf andere dran waren. Das Licht geht in jeder Runde als Erstes oder Zweites aus.
- Beim Anpfiff repariert es schon etwas (nie das Licht), 8 bis 12 s lang: der Vorsprung, um aus dem kleinen Haus und ins erste Versteck zu kommen.
- **Selten.** Von allein kommt die erste Panne 45 bis 60 s nach seiner ersten Rückkehr, jede weitere 100 bis 130 s nach der letzten Reparatur, auch nach der eines Streichs. In den
  letzten 30 s geht nichts mehr kaputt. Wer das Alien spielt, will jagen: Vorher kam es aus den Minispielen kaum heraus.

**Streiche** (`jagd/streich.ts`): Drei Pannen können die Menschen selbst auslösen, zusätzlich zu denen, die von allein kommen. Über der Stelle schwebt ein
lila Pfeil, solange es geht, und auf der Karte steht ein Blitz. Das Alien sieht beides nicht.

| Stelle (`STREICHE`) | Was man tut | Panne |
| --- | --- | --- |
| Lichtschalter, Schlafzimmer | an der Schnur ziehen | `schalter`, es wird dunkel; das gibt es nur als Streich |
| Tellerregal, Wohnzimmer | an der Kordel ziehen | `teller`, es klirrt, und das Alien kann nicht horchen |
| Wasserhahn, Küche | aufdrehen | `rohr`, alles wird nass, und die Spuren sind weg |

- Alle Menschen zusammen haben **zwei Streiche je Runde**, jede Stelle geht nur einmal. Bereit ist sie erst, wenn 45 s lang nichts kaputt war und das Alien nicht repariert hat.
- Umsonst ist es nicht: Man ist danach 3 s laut, und das Alien weiß, wo eben jemand war. Horcht es in dieser Zeit, hat es ihn.

| Stufe | Dauer | Das Alien | Was gilt |
| --- | --- | --- | --- |
| `geht` | 0,6 s | hockt sich davor, hingelaufen ist es schon | Hände leer (ein Tisch darin wird abgestellt), das Haus ist aus seiner Sicht verschwunden |
| `weg` | 4 bis 15 s, beim Anpfiff 8 bis 12 s | spielt das Minispiel | Ist es fertig, kommt es zurück, und die Panne ist behoben; nach 15 s kommt es auch so, aber die Panne bleibt. Nach 1,5 s kann es mit „Weggehen“ aufhören, dann bleibt sie ebenfalls |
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
| `schalter` | vier Lichtschalter alle anmachen; jeder legt seine Nachbarn mit um | gibt es nicht | zwei oder drei Züge genügen immer |

Auch hier gilt: Keine zwei Spiele mit derselben Bewegung, weder untereinander noch mit einem Knackspiel.

Gemessen mit einem gerechneten Spieler, der jede Panne sofort repariert, ohne Streiche (40 Runden, siehe Messwerkzeuge): Er ist im Mittel 6,3 s im
Minispiel, das Alien ist je Mal 8,2 s weg, in vollen fünf Minuten zweimal, mit dem Anpfiff zusammen 25 s. Wer hingeht und gar nicht spielt, ist jedes Mal 17 s weg.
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
- **Aktion.** `{ art: 'reparieren', spiel }` gilt nur, wenn die Hand vor `STATIONEN[spiel]` ist; ob sie es ist, sagen Regeln und Knopf gemeinsam `vorPanne()`. `{ art: 'aufhoeren' }` lässt es liegen. `{ art: 'spiel', nr, zug }` spielt. `nr` steigt mit jedem Zug, auch ein abgewiesener verbraucht seine Nummer. Der Server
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
  durchgang.ts  kasten.ts  erkunden.ts        Wege und Ausgänge; Kästchen und Schlüssel; welche Ausgänge gehen und wo das Werkzeug liegt
  grund.ts  tunnel.ts                         Garten mit Zaun, Toren und Hindernissen; Löcher, Netze und Laufen unter dem Boden
  knacken.ts  knack/                          wer woran arbeitet; die acht Knackspiele, je eine Datei
  alien-hand.ts  fangen.ts  schlag.ts          führen, greifen, tragen; Gläser; Faust, Welle und Zerstörung
  glas.ts  glasspiel.ts                       wann ein Glas aufgeht; das Spiel darin
  pflicht.ts  streich.ts  krach.ts            Pannen und Reparieren; was die Menschen anstellen; was Krach macht
  dinge.ts  schluepfen.ts                     heben und wegwehen; der Satz ins Versteck und heraus
  spuren.ts  horchen.ts                       Abdrücke; Schallwelle und Echo
  spiele/  bots/                              zwölf Minispiele des Alien, zwei Bots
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
  jagd/schlupf.ts                 wie es aussieht, wenn jemand ins Versteck schlüpft: Haltung, Höhe, was das Ding dabei tut
  jagd/modelle/haus.ts            das Haus aus den Listen des Kerns; zimmer.ts, riesenmoebel.ts, kleinhaus.ts, garten.ts, ausgaenge.ts und schloesser.ts gehören dazu
  jagd/modelle/raumblick.ts       was von welcher Kamera aus zu sehen ist
  jagd/modelle/dinge.ts, truemmer.ts, risse.ts, spuren.ts   was sich bewegt, was davon übrig bleibt, Risse im Boden, Abdrücke
  jagd/modelle/wirkung.ts, welle.ts   Einschlag: Staub, Splitter, Schockwelle; die Schallwellen beim Horchen
  jagd/modelle/werkzeug.ts, schilder.ts   die sieben Werkzeuge; Fragezeichen, Fluchtschild und Werkzeugtafel an den Ausgängen
  jagd/modelle/tunnelbau.ts, gartentueren.ts   was man unter dem Boden sieht; die drei Türen, durch die das Alien hinausläuft
  jagd/modelle/krachzeug.ts, streichzeug.ts, koerbchen.ts   Krachmacher; Schnüre und Hahn mit ihren Pfeilen; die Körbchen auf dem Sofa
  jagd/anschluss.ts               Szene, Klang und Steuerung auf einer Fläche
  jagd/Spielflaeche.tsx           dieselbe Fläche mit Anzeige und Minispiel darüber
  jagd/eingabe/                   Laufen, Umsehen, Hand; alle Knöpfe und übrigen Tasten gehören oberflaeche/tasten.ts. steuerung.ts merkt, womit man steuert, stick.ts ist der Stick
                                  samt Lauftasten für beide Rollen, nachlauf.ts lässt die Figur dem Finger folgen
  jagd/oberflaeche/               Anzeige, Knöpfe, Karte, Wegpunkt, Anleitung, Übung, Ergebnis; wegweiser.ts rechnet den Weg von Tür zu Tür
  jagd/oberflaeche/Laermbogen.tsx   der leuchtende Rand, wenn es gekracht hat
  jagd/oberflaeche/Auswege.tsx, Horchwarnung.tsx   die Pfeile zu den Ausgängen und zu dem, was kaputt ist; „Stehen bleiben!“, gerechnet in horchwarnung.ts
  jagd/knackspiel/  jagd/glasspiel/   die acht Knackspiele als Karte über dem Bild; das Spiel im Glas auf derselben Karte
  jagd/minispiele/  jagd/modelle/  jagd/klang/  jagd/proben/
```

Der Server nimmt den Kern aus `dist`, der Client aus der **Quelle** (Alias in `vite.config.ts`, `vitest.config.ts` und
`tsconfig.json`), weil der Bau im Wurzelverzeichnis alphabetisch läuft und `client` vor `schuhkarton-kern` kommt. Der
Client importiert nur Unterpfade wie `@brauweg/schuhkarton-kern/jagd/arena`.

Maße: 1 Einheit = 1 Meter, y nach oben, x nach rechts, z in der Übersicht nach unten. Das Haus reicht von 0 bis 68 und 0 bis 46, der Garten von −15 bis 83 und ab −14, die Tunnel liegen 2,2 m tief, die Mauern sind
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
- Das Wegenetz der Bots (`netz()` in `jagd/bots/gemeinsam.ts`) kostet eine halbe Sekunde Rechenzeit, einmal je Programm. Der Server rechnet es gleich nach dem Start in
  Stücken von meist unter einer Millisekunde (`netzWeiter()`), sonst stünden zu Beginn der ersten Runde alle Spiele still. Wer das Grundstück vergrößert, misst das nach.
- Bots sehen nur, was ein Gerät auf ihrem Sitz sähe. Ihre Zahlen (`jagd/bots/werte.ts`) sind keine Spielregeln.

### Was verborgen bleibt

`jagd/sicht.ts` ist die **einzige** Stelle, die etwas aus der Welt herausgibt, als Liste des Erlaubten. Wer ein Feld ergänzt,
ergänzt den Test. Das Alien bekommt nur Figuren und Spuren aus dem Lichtkreis seiner Hand, dazu das Echo derer, die das Horchen verraten hat oder die durch den Garten laufen, und erfährt auch nur dort, wie weit ein
Kästchen oder Ausgang ist und wo ein Werkzeug liegt. Den Menschen steht ein Ausgang, vor dem noch keiner war, als `unbekannt` da, und ein Werkzeug, das keiner gesehen hat, fehlt. Wer versteckt ist, fehlt ganz. Ist es weg, sind Figuren und Spuren leer, Gläser, Kästchen und Ausgänge
neutral, und die Dinge stehen, wo es sie zuletzt sah. Das ist Schutz und
nicht Gestaltung: Auch wer die Leitung mitliest, erfährt nichts.

### Festlegungen, die man nicht im Code sucht

- Wer nach 45 s nicht zurück ist, dessen Platz spielt ein Bot. Kommt die Person später in derselben Runde zurück, bekommt
  sie ihn wieder.
- „Alien auslosen“ würfelt über alle Plätze, auch die der Bots.
- **Mit der Gruppe von der Startseite** gibt es keinen Code: Startet, wer führt, öffnen alle `/schuhkarton?gruppe=<Gruppe>.<Nummer>`
  und landen im selben Warteraum. Wer die Gruppe führt, wird Gastgeber, auch wenn sein Gerät langsamer lädt; der Raum wächst
  von vier bis sechs Plätze mit. Jeder Start hat eine neue Nummer und damit einen neuen Raum. Die Wahl selbst liegt in der Gruppe
  (`GRUPPENZIELE` in `server/src/gruppe/dienst.ts`, `gruppenziel` im Client); ein Spiel mit eigener Seite, das dort fehlt, kann
  eine Gruppe nicht wählen und bleibt auf dem Modus davor.
- **Knackspiele entscheidet der Server**, das Gerät zeigt sie nur voraus (`jagd/knackspiel/knackbuch.ts`). Die ganze Aufgabe
  liegt von Anfang an auf dem Gerät und läuft dort mit denselben Regeln; auch was hinter den Klappen steckt, ist kein Geheimnis, es ist ja die eigene Aufgabe. Es schickt mit, welche Serverzeit auf dem Bild stand (`um`); gewertet wird, was man sah, höchstens 0,45 s zurück. Schneller als in 0,8 s geht
  kein Riegel auf, auch nicht mit einem veränderten Gerät.
- **Das Spiel im Glas** läuft genauso: Der ganze Plan (`ich.glasspiel`) liegt von Anfang an auf dem Gerät, geschickt wird je Schlag `{ art: 'glasschlag', stelle, um }`.
  Wann die nächste Stelle kommt, hängt nur am Beginn, nicht am Können: Schneller als vorgesehen geht es also auch mit einem veränderten Gerät nicht.
- **Unter dem Boden** entscheidet allein die Höhe (`untenDrin(y)`), ob Tunnelregeln gelten; einen eigenen Zustand gibt es nicht. Hinein und hinaus geht es über
  dieselben Durchgänge der Art `brett`, der Weg dazwischen ist normales Laufen (`bewegung.ts`), nur auf den Tunnel begrenzt.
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
  durch Türen, nie durch Mauern und Riesenmöbel, und wo das 5 m Umweg wären, mit einem Satz darüber hinweg (`SATZ`). Es stößt niemanden um und verrät dem Alien nichts.
- **Es sieht von sich nur Hand und Unterarm.** Dafür wird der vordere Teil desselben Netzes gezeichnet (`nurHand`); was es von sich sehen soll, muss vor `vonSich`
  gebaut werden. Schwebt die Hand, ist sie durchscheinend, packt sie zu, ist sie fest.
- **Ist das Alien in der Nähe, spürt man es** (nur Menschen, `BEBEN` und `BLICKFANG` in `jagd/szene.ts`). Bei jedem Schritt wackelt das Bild und ein dumpfer Tritt ist zu hören, ab
  25 m leise, nah kräftig, durch Mauern hindurch. Ab 21 m zieht es die Kamera sacht zu sich, aber nur, wenn man es sehen könnte: im Laufen höchstens 20 Grad weit und ohne dass sich
  der Stick mitdreht, im Stehen ganz herum. Wer selbst dreht, hat immer Vorrang: Solange der Finger liegt, steht der Blick still, auch wenn er nicht zieht (`Menschkamera.halte`), und noch 4 s danach zieht es nicht wieder. Mit „weniger Bewegung“ zieht es gar nicht.
- **Der Schlag wartet auf das Bild.** `schlag` und kaputte Dinge zeigt die Szene erst, wenn die Faust im verzögerten Bild unten ist, sonst bräche der Tisch vorher.
- **Gezeichnet wird nur, was zu sehen ist** (`jagd/modelle/raumblick.ts`): Mauern und Pappwände verdecken, und was dahinter liegt, fällt weg. Wer ein bewegliches Teil baut,
  gibt in `fertig(…)` aus `modelle/stil-haus.ts` seinen `bereich` an, sonst wird es immer gezeichnet. Kurze Striche und Schatten fallen in der Ferne weg.
- **Blick beim Knacken** (`Menschkamera.platz`): Quer liegt die Karte rechts und verdeckte die eigene Figur. Die Kamera schwenkt so weit, dass sie links daneben steht; Stick und Karte des Hauses merken davon nichts.
- **Freier Blick** (`jagd/freiblick.ts`): Was zwischen Kamera und Figur steht, löst sich auf, der Boden nie. Was an einer Wand des
  kleinen Hauses hängt, geht mit ihr.
- Wer im System „weniger Bewegung“ eingestellt hat (`prefers-reduced-motion`), sieht nur noch 15 % des Wackelns und keinen Blitz, und das Alien zieht den Blick nicht zu sich.
- **Unter dem Boden** (`jagd/modelle/tunnelbau.ts`) sieht man nur das eigene Netz, aufgeschnitten wie in einem Ameisenkasten; Haus und Garten werden so lange nicht
  gezeichnet. Ob ein Bildpunkt Gang oder Erde ist, rechnet der Stoff aus den Strecken des Kerns. Für das Alien gibt es die Tunnel im Bild nicht.
- **Der Garten** wird aus dem Haus heraus nur gezeichnet, wo ein Fenster oder eine offene Tür hinausschaut (`wechsel.garten()`).
- **Sprünge im Glas** hängen je an einem Knochen, der auf Null geschrumpft ist, bis sie da sind: Das kostet keinen Zeichenaufruf.
- **Die Schallwelle** (`jagd/modelle/welle.ts`) ist ein Zeichenaufruf, die kleine eingeschlossen. Wie weit sie ist, sagt `wellenweite()` aus dem Kern: Bild und Regel dürfen nie auseinanderlaufen.

`jagd/modelle/vorrat.ts` baut sie im Warteraum Stück für Stück, in der Runde werden sie nur noch genommen. Damit nichts beim
ersten Auftauchen stockt, zeichnet `waermeVor()` in `jagd/szene.ts` alles einmal vor der Runde. Neue Modelle gehören in beide.

Ziel am Handy: höchstens 60 Zeichenaufrufe und 120.000 Dreiecke im ganzen Bild. Schafft ein Gerät die Bilder nicht, schaltet
die Szene von selbst auf `niedrig` (ohne Schattenkarte); ein Handy beginnt dort. `?guete=hoch|niedrig` legt es fest.

## Messwerkzeuge

| Was | Womit | Zuletzt (29.12.2026) |
| --- | --- | --- |
| Serverlast und Leitung, durch das echte Gateway mit Bots | `node packages/server/dist/test/schuhkarton-rechenzeit.js [Runden] [Plätze]` | zu sechst 4,2 ms Prozessorzeit je Takt (8,5 % eines Kerns), zu viert 2,9 ms (5,9 %); 3 bis 4 kB/s je Leitung |
| Wie oft und wie lange das Alien weg ist | `node packages/schuhkarton-kern/dist/test/jagd-weg-simulation.js [Runden] [gespielt\|niemand\|kosten]` | siehe „Pannen“ |
| Siegquote, Bots gegen Bots, je Besetzung, mittlere Stärke | `node packages/schuhkarton-kern/dist/test/jagd-ausgleich-simulation.js 24 --ab 700` | Menschen / unentschieden / Alien: allein 20 / 0 / 80 % (40 Runden, ± 13), zu zweit 25 / 30 / 45 % (40, ± 14), zu dritt 80 / 0 / 20 % (30, ± 15), zu viert 50 / 33 / 17 % (24, ± 20), zu fünft 60 / 0 / 40 % (20, ± 22). Zu einer ungeraden Zahl gibt es kein Unentschieden; zu dritt genügen zwei, das ist für die Menschen die leichteste Besetzung. Eine Runde dauert im Schnitt 119 bis 211 s |
| Zeichenaufrufe, Dreiecke, Bilder je Sekunde | `probe.szene.messung` in der Konsole von `runde.html` | 8 bis 43 Aufrufe; 7.000 (Tunnel) bis 88.000 Dreiecke bei `niedrig`, bis 118.000 bei `hoch`; schräg durchs ganze Haus bei `hoch` einzelne Blicke bis 131.000 |
| Lautheit der Klänge | `aussteuern()` aus `jagd/klang/probe.ts`, Aufruf steht im Kopf der Datei | Tafel in `jagd/klang/aussteuerung.ts` |

Die ersten drei brauchen vorher `npm run build`. Zeiten hängen am Rechner; verglichen wird nur auf demselben.

### Proben

Seiten ohne Server, mit laufendem Client unter `http://localhost:5173/src/schuhkarton/jagd/proben/`. Die Schalter stehen im Kopf
der gleichnamigen `.ts` oder `.tsx`.

| Seite | Zeigt |
| --- | --- |
| `runde.html?rolle=alien&menschen=3&lage=pflicht` | eine ganze Runde zum Spielen, jeder Raum, jeder Weg, Garten (`garten`, `hindernis`, `tor`, `ausbruch`), Tunnel (`tunnel`, `tunnellang`, `loch`), Glas (`glas`), Horchen (`lage=horchen`), Spuren (`lage=spuren`), Ausgänge (`ausgang` mit `art=mauerloch\|…` und `stand=frage\|nichts\|gefunden\|bereit\|offen`, `hinaus`), Werkzeuge (`werkzeuge`), Klettern (`klettern`, mit `zieht=1` im Takt), Krachmacher und Streiche (`krach`, `streich`, mit `nr=`), Verstecke (`versteck` mit `art=busch\|schuh\|…`, `nr=`, `quer=1`, `ruht=` Sekunden darin), Reparieren am Ort (`station`, `davor`) und Behaltene (`raus`, `selbstraus`) als gestellte Lage, auch mit Verzug und Verlust auf der Leitung |
| `minispiele.html?spiel=socken` | die zwölf Minispiele des Alien mit Zeit und Fehlern; `ab=geht\|weg`, `anpfiff=1` |
| `knacken.html` | die Knackspiele der Menschen, einzeln oder alle nebeneinander |
| `spiel.html?bild=anleitung` | Anleitung, Übung, Warteraum und Ergebnis mit festem Inhalt; `bild=ergebnis&menschen=4&frei=2` für unentschieden, `zeit=1` für abgelaufene Zeit, `bild=warteraum&menschen=5` zu sechst |
| `mensch.html?bild=jagd` | die Menschen in jedem Zustand, `bild=springt_hinein` und so weiter einzeln |

## Anzeige und Steuerung

In der Runde stehen auf dem Bild: oben **eine** kleine Pille (Uhr, Schlüssel, eigene Leben; Antippen öffnet das Menü), für Menschen daneben die
kleine Karte und unter der Pille eine Zeile mit den Werkzeugen, die sie brauchen (blass: fehlt, hell: liegt da, grün: dabei), darunter höchstens **ein** Hinweis (horcht das Alien, steht dort stattdessen „Stehen bleiben!“), am Rand die kleinen Pfeile zu den Ausgängen, und unter dem rechten Daumen für Menschen höchstens **zwei** Knöpfe, für das Alien vier: Greifen
groß, Horchen, Schlag und Übersicht klein. Horchen und Schlag zeigen ihre Pause als Ring. Der große der Menschen richtet sich nach der Lage (Durch, Knacken, Befreien, Zappeln …) und fehlt, wenn es nichts zu tun gibt.
Ist beim Alien etwas kaputt, zeigt ein rotes Zeichen dorthin; steht es davor, wird aus „Greifen“ ein grünes „Reparieren“. Ein Knackspiel legt sich als Karte darüber. Wer etwas Neues anzeigen will, ersetzt dafür etwas: Diese
Grenze ist der Sinn der Anzeige. Alles gilt hochkant wie quer, auch die Minispiele.

| | Handy | PC |
| --- | --- | --- |
| Mensch läuft / sieht sich um, mit **Stick** (voreingestellt) | linker Daumen / rechts ziehen, auch von einem Knopf aus | WASD oder Pfeile / Maus ziehen |
| … mit **Finger** oder Maus | sie läuft dem Finger nach, ein kurzer Tipp schickt sie hin / rechts ziehen, auch von einem Knopf aus, oder zweiter Finger | linke Maustaste halten oder klicken / mit der rechten ziehen; WASD geht weiter |
| Mensch schleicht | Stick nur halb ziehen, der Knauf wird grün; mit Finger: nah an der Figur bleiben, der Ring wird grün | Umschalt halten |
| Mensch springt | kleiner Knopf | Leertaste |
| Mensch tut (hindurch, knacken, befreien, zappeln, ziehen, Streich) | großer Knopf | E |
| Mensch klettert | gegen die Hecke laufen, dabei im Takt auf den großen Knopf; springen heißt loslassen | ebenso, der große Knopf ist E |
| Mensch schaut auf die Karte | die kleine Karte antippen | M |
| Knackspiel | auf der Karte tippen, ziehen oder halten; „Abbrechen“ darüber | ebenso mit der Maus, Q bricht ab; Tasten stehen in `jagd/knackspiel/` |
| Spiel im Glas | die Stelle antippen, wenn der Ring zu ist | ebenso, oder Leertaste |
| Alien führt die Hand, mit **Finger** oder Maus (voreingestellt) | Finger ziehen, die Hand liegt genau darunter und ist durchsichtig | Maus |
| … mit **Stick** oder Tasten | linker Daumen schiebt sie, wie ein Mensch läuft; getippt wird, wie sonst auch, irgendwo | WASD oder Pfeile, Umschalt für langsam; geklickt wird wie sonst |
| Alien greift, hebt, weht weg, stellt ab | dorthin tippen, oder großer Knopf (nimmt den Nächsten bis 6 m) | linke Maustaste oder E |
| Alien haut auf den Boden | Knopf „Schlag“, die Hand bleibt dabei unter dem anderen Finger | rechte Maustaste oder Leertaste |
| Alien horcht | Knopf „Horchen“ | Q |
| Alien repariert | hinlaufen, dann großer Knopf | hinlaufen, dann E |
| Alien sieht das ganze Haus | kleiner Knopf oder, wenn der Finger führt, zwei Finger zusammen | 1 oder Mausrad |

Getippt wird großzügig: Ein Mensch zählt bis 56 Pixel neben dem Finger als getroffen, denn unter einem Daumen sieht ihn niemand genau.

**Zwei Arten zu steuern** (`jagd/eingabe/steuerung.ts`): Jede Rolle kann auch das, was die andere voreingestellt hat. Umgestellt wird im Menü an der Uhr, auch mitten in der Runde, oder unter der Anleitung;
jede Rolle merkt sich ihre Wahl für sich, auf diesem Gerät. Der Server erfährt davon nichts, er bekommt dieselben Befehle `laufen` und `hand`.

- **Dem Finger nach** (`nachlauf.ts`): Sie läuft, solange er liegt, und steht, sobald er abhebt; sonst wäre niemand rechtzeitig still. Wie schnell, sagt der Abstand auf dem Bildschirm, nicht am Boden:
  Den sieht man flach von hinten. Wer in den rechten 40 % des Bilds aufsetzt (`DREHSEITE`), dreht den Blick; links aufgesetzt darf der Finger zum Laufen überallhin. Ein Tipp schickt sie bis zur Stelle; steht etwas im Weg, gibt sie nach 0,4 s auf. Der Ring am Boden zeigt, wohin.
- **Hand mit Stick** (`Handfuehrung.schiebe`): Das Ziel läuft ihr höchstens 0,6 m voraus, damit sie beim Loslassen sofort steht, und an Schränken springt sie auf die andere Seite. Die Kamera bleibt
  dabei enger an ihr (`Alienkamera.eng`), weil kein Finger sie mehr im Bild hält.
- In beiden Arten bleiben alle Knöpfe, wie sie sind.

Das Menü an der Uhr öffnet zwei Regler, Musik und Geräusche, und den Schalter für die Steuerung. Sie stellen die gemeinsame Ton-Einstellung aus
`packages/client/src/klang.ts`; sie gilt also in allen Spielen und bleibt nach dem Neuladen.
