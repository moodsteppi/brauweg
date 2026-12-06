# Pinguin-Kartrennen: Spielplan für die volle Fassung

Entwurf vom 06.12.2026 nach der ersten Probe (#616). Das hier ist der Bau-Prompt. Jede Sitzung, die am Kartrennen baut, liest ihn zuerst. Was Robin per Pop-up entscheidet, wird hier eingetragen.

## 0. Robins Entscheidungen (Pop-ups vom 06.12.2026)

- **Erst den Burghof richtig bauen:** die lange Vorzeigestrecke. Danach Online, danach Piratenbucht, Eisberg und Vulkan.
- **Rennlänge:** 3 Runden à ~60 s.
- **Fahrer:** der eigene Spind-Skin. Bots tragen andere Skins.
- **Spielarten:** Online-Rennen, Pokal (4 Rennen mit Podest) und Zeitfahren mit Geist. Keine Arena.
- **Drift:** über den Drift-Knopf, den man hält. Er ist weicher und lässt sich lange gegensteuern.
- **Items:** die 8 aus Abschnitt 4.
- **Musik:** selbst komponiert per Code (WebAudio), eine Melodie je Welt.
- **Bremse:** kleiner Knopf, der auch rückwärts fährt.
- **Format:** nur quer (Pop-up 06.12. mittags). Links lenken, rechts Drift und Item. Hochkant hält das Rennen an und bittet ums Drehen.
- **Freigaben:** Robin will keine einzelnen Freigaben. Wir bauen durch, zeigen Proben und Bilder und fragen per Pop-up.

## 1. Was es werden soll

Ein Fun-Racer am Handy mit unseren Pinguinen in den Golf-Welten:
- **Online:** gegen Freunde und gegen Bots.
- **Strecken:** lang, groß und abwechslungsreich, mit vielen Ereignissen. Man fährt durch die Burg, springt aus dem Tor, gleitet über den Burggraben und rutscht über Eis.
- **Grafik:** wie bei Golf neu, also helles Licht, gemalte Kacheln, viel Deko.

Es ist ein eigenes Spiel und kein Nachbau. Es gibt keine Pilze, Bananen, Panzer, Fragezeichen-Boxen oder Ballons und keine fremden Figuren. Dass es Driften, Items und Gleiter gibt, ist Genre, die Ausführung ist unsere eigene.

**Maßstab für „fertig“:** Ein Freund bekommt den Link, fährt drei Rennen online gegen uns und will danach ein viertes.

## 2. Fahrgefühl

### Driften (Robins Rückmeldung zur Probe)
Bisher reißt der Drift sofort scharf ein. Neu soll er so laufen:
- **Weich rein:** Beim Druck auf Drift macht das Kart einen kleinen Hüpfer. Die Driftkurve baut sich in rund 0,25 s auf, statt sofort voll einzuschlagen.
- **Lang und gegensteuerbar:** Mit Gegenlenken wird der Drift weit, fast geradeaus, mit Mitlenken eng. Gegenlenken beendet den Drift nie, beendet wird er nur durch Loslassen. Ein Drift kann eine ganze lange Kurve halten.
- **Rutschen:** Das Kart zeigt in die Kurve, die Fahrt läuft aber auf einem weiteren Bogen, weil die Bewegungsrichtung hinter der Blickrichtung herzieht. Das sieht man und spürt man.
- **Stufen:** blau, orange, lila. Lila braucht einen langen Drift. Mitlenken lädt schneller, Gegenlenken langsamer, damit gutes Fahren belohnt wird.
- Am Ende des Drifts rastet der Körper weich zurück, ohne Ruck.

### Sonstiges
- **Gas automatisch.** Dazu ein kleiner Knopf zum **Bremsen und Rückwärtsfahren**, damit man an einer Wand nie feststeckt.
- **Gelände:** Neben der Strecke bremsen Gras, Sand und Schnee, auf Eis gibt es weniger Grip. Wer in Lava, Wasser oder Wolkenloch fällt, wird von der **Rettungsmöwe** zurückgetragen (rund 2 s Verlust).
- **Sprünge:** Absprung von Kanten und Schanzen. Wer in der Luft den Drift-Knopf antippt, macht einen **Trick** und bekommt bei der Landung Schub.
- **Hüpfer (seit 06.12. abends):** Drift antippen ist ein echter kleiner Sprung (rund 0,3 s Luft, `HUEPF_VY`), die Driftseite steht beim Abheben fest. Ein flacher Hüpfer gibt keinen Schub. Wer aber an einer Schanze oder Kante hüpft, fliegt höher und bekommt bei der Landung den Trick-Schub. Bots nutzen das an den Schanzen der Hauptstrecke.
- **Aufblitzen beim Schub:** Setzt ein Schub ein, leuchtet das Kart kurz in der Farbe der Driftstufe (sonst Gold) auf, mit einem Schein drumherum; solange er läuft, flackert es leicht. Der Fahrer leuchtet nicht mit, weil sich alle Pinguine seine Stoffe teilen.
- **Gleiter:** An großen Abgründen geht ein Rampenring auf, darüber klappt ein **Pinguin-Gleitschirm** aus. Man lenkt in der Luft, steigt über Aufwindfelder auf und landet weich.
- **Windschatten:** Wer dicht hinter einem anderen fährt, lädt einen kleinen Schub.
- **Startturbo:** Wer im richtigen Moment der Ampel Gas gibt, bekommt Schub, wer zu früh drückt, dreht durch.

## 3. Strecken

### Baukasten (Strecke 2.0)
Eine Strecke bleibt eine Spline, bekommt aber mehr Möglichkeiten.
- **Höhe** je Stützpunkt, so dass es bergauf, bergab und über Brücken geht. Brücken über die eigene Strecke gehen auch, `lageAuf` sucht dafür nur in der Nähe.
- **Breite** und **Querneigung** je Stützpunkt, für Steilkurven.
- **Abschnitte** über einen Anteilsbereich mit einer Art:
  - `tunnel`: Burgdurchfahrt mit Wänden, Decke, Fackeln und Echo.
  - `bruecke`: Holz- oder Steinbrücke, daneben Abgrund.
  - `abgrund`: Am Rand fällt man runter, in Wasser, Lava oder Wolken.
  - `eis`: wenig Grip.
  - `sand`, `matsch`: bremsen.
  - `gleiter`: Gleitflug-Abschnitt.
  - `wasser`: flach, mit Gischt und etwas langsamer.
- **Nebenwege:** Abkürzungen als eigene kurze Spline. Sie zweigen ab und kommen wieder zurück, der Fortschritt rechnet auf die Hauptstrecke um.
- **Hindernisse** mit Zeitplan, damit Online alle Geräte dasselbe sehen. Sie laufen nach der Rennuhr und nicht nach Zufall. Beispiele:
  - Fallgitter, das hoch- und runtergeht
  - rollende Fässer
  - schwingende Glocke
  - Kanonenkugeln vom Piratenschiff
  - Lava-Fontänen
  - Eisschollen, die treiben
  - Schneemann-Kugeln
  - Krabben, die quer laufen
  - Windböen

  Treffer bedeuten einen Dreher oder einen Rempler, nie einen Totalausfall.
- **Prüfpunkte** in Reihenfolge. Sie zählen die Runde, damit niemand über das Gras abkürzt, und der Server prüft sie online.
- **Deko** je Welt aus den Golf-Modellen, dazu Zuschauerreihen, Fahnen, Wimpel, Feuerwerk im Ziel und Tiere am Rand.

### Länge
Eine Runde soll rund **50–70 s** dauern, die Probe hatte 22 s. Das entspricht etwa 1.200–1.600 Einheiten Weg. Ein Rennen hat 3 Runden und dauert also rund 3 Minuten.

### Die Strecken (Golf-Welten)
1. **Burghof-Ring** (Neubau, länger; seit dem Abend des 06.12. rund 1.800 Einheiten, gut 65 s je Runde):
   - Start auf dem Vorplatz, die Startgerade zielt aufs Burgtor (Robin: „man fährt erst Richtung Burg").
   - Durchs Burgtor, durch den Burghof und durch die Halle mit Rittern als Zuschauern (Tunnel).
   - Aus dem Turmfenster über eine Schanze auf die Mauerkrone.
   - Spirale runter, über die Zugbrücke mit Fallgitter.
   - Gleiter über den Burggraben.
   - Feldweg mit Heuwagen und Abkürzung durch die Scheune.
   - **Kuhweide** (Robin: „Felder mit Weiden … die Kühe"): zwei Kuppen, Holzzaun statt Stroh, Kühe trotten über den Weg und grasen mitten darauf (Treffer = kurzer Dreher, „Muh!"), Herde hinter dem Zaun, Windmühle an der Haarnadel (`buehne/Weide.tsx`).
   - Holzbrücke über den Fluss, Marktplatz mit Ständen, Gassen-Schikane, bergauf zum Vorplatz mit rollenden Fässern.
   - Festschmuck wie im Konzeptbild: Wimpelketten über Vorplatz, Markt und Gasse, Fahnenmasten mit Bannern (`buehne/Festschmuck.tsx`), goldeneres Licht als beim Golf-Burghof.
   - Dichtere Ränder (`buehne/Rand.tsx`): Jeder dritte Platz der Strohreihe auf Feld, Weg und Markt ist ein Blumenbusch, die Felder säumt dahinter ein Holzzaun.
2. **Piratenbucht:**
   - Strandkurven, Holzstege über Wasser, Kanonenkugeln.
   - Abkürzung durch die Schmugglerhöhle.
   - Fahrt durchs Wrack.
   - Sprung über die Brandung.
3. **Eisberg:**
   - Eisflächen mit Rutschkurven, Schneewehen, Eistunnel mit Leuchten.
   - Abfahrt in Serpentinen.
   - Eisschollen-Brücke.
   - Gleiter über die Gletscherspalte.
4. **Vulkangipfel:**
   - Basaltbrücken über Lava, Fontänen, Aschewolken.
   - Auffahrt im Krater.
   - Großer Sprung über den Lavasee.
5. **Wolkeninseln:**
   - Fliegende Inseln, viel Gleiten, Aufwindfelder, Regenbogenbrücken, Windböen.
   - Abgründe überall.
   - Die Expertenstrecke.

**Pokale:** Pokal Eins hat 4 Strecken, Pokal Zwei kommt mit den nächsten Welten. Strecken auch **rückwärts** zu fahren verdoppelt den Inhalt fast umsonst.

## 4. Items (eigene, 8 Stück)

Die Item-Würfel sind Eiskristalle: gemalte Seiten mit Kristallkante und Eisblume, glühender Kern, Lichtfleck auf der Fahrbahn und Glitzerfunken (`buehne/Bewegtes.tsx`). Im Item-Fach und auf dem Item-Knopf stehen gezeichnete Bilder nach dem Konzeptbild (`ItemBild.tsx`, SVG), keine Emojis. Wer weiter hinten fährt, bekommt stärkere Items, und je Platz gilt eine eigene Tabelle.

| Item | Wirkung | Wer bekommt es |
| --- | --- | --- |
| Fischrakete | Schub, als ×1 oder ×3 | alle, hinten öfter |
| Schneeball | geradeaus nach vorn, Ziel mit Zielhilfe, oder nach hinten; Treffer bedeutet einen Dreher | vorn und Mitte |
| Schneeball-Dreier | drei Bälle, die um das Kart kreisen | Mitte |
| Ölfleck | wird hinten hingelegt; wer drüberfährt, rutscht | vorn |
| Eisring | Schild gegen einen Treffer | vorn und Mitte |
| Quallenbombe | Wurf nach vorn, sie wackelt dort und trifft alles im Umkreis | Mitte |
| Regenwolke | jagt dem Ersten nach und bremst ihn kurz | hinten |
| Sturmflosse | ein paar Sekunden Turbo-Wirbel, der jeden wegschubst, den man berührt | ganz hinten |

Bots werfen ebenfalls mit Absicht: nach vorn, wenn jemand vor ihnen ist, nach hinten zur Abwehr.

## 5. Spielarten

1. **Online-Rennen:** Gruppe von der Startseite oder Suche. Bis zu 8 Fahrer, Bots füllen auf. Das ist der Standard, wie bei Golf.
2. **Pokal:** 4 Rennen mit Punkten (10-8-6-5-4-3-2-1), Siegerpodest und Trophäen. Allein gegen Bots oder online.
3. **Zeitfahren:** allein, mit drei Fischraketen. Dazu ein **Geist** der eigenen Bestzeit und Bestenliste je Strecke.
4. *(später)* **Schneeballschlacht-Arena:** Kampfmodus.

## 6. Fahrer und Karts

- **Fahrer:** der eigene 3D-Pinguin mit dem Skin aus dem Spind. Die Bots tragen andere Skins.
- **Kart:** wie im Konzeptbild: Holzwanne, Kotflügel über jedem Rad, runde Haube in Fahrerfarbe, Messinggrill, Scheinwerfer, goldener Fisch, Lenkrad, Ledersitz, zwei Auspuffrohre (`buehne/Karts.tsx`). Farbe und Teile sind später ein Shop-Thema.
- **Fahrerwerte:** keine, alle Karts sind gleich, damit online nur das Können zählt.

## 7. Bildschirm und Klang

- **Oben:** Platz, Runde, Item-Fach. **Links:** eine Mini-Karte mit allen Fahrern. **Unten:** die Steuerung, im Hochformat und im Querformat.
- **Ablauf:** Vorschau-Flug über die Strecke, Ampel, Rennen, Zieleinlauf mit Kamerafahrt, Ergebnis, Siegerpodest.
- **Klang:**
  - Motorbrummen (WebAudio, aus Tempo und Drift)
  - Driftquietschen, Funken, Schub, Item-Töne, Treffer
  - Zuschauerjubel, Ampel, Zielfanfare
  - Musik je Welt
  - Lautstärke über `brauweg.klang`

## 8. Technik

- **Logik bleibt reine Funktion mit Tests:** `physik.ts`, `strecke.ts`, `rennen.ts`, `items.ts`, `hindernisse.ts`, `bots.ts`. Die Bühne liest nur.
- **Netz:** Jedes Gerät fährt sein Kart selbst und funkt mit 15 Hz. Bots fährt der Gastgeber. Ob ein Treffer zählt, entscheidet das Opfer. Der Server verwahrt im Modul `game-kart` Sitze, Strecke, Saat und Zielzeiten mit Prüfpunkt-Plausibilität. Ob die Positionen über eine Echtzeit-Leitung laufen (wie bei Feldherr/Golf) oder über Aktionen, klärt der Bau: zuerst nachsehen, was Feldherr nutzt.
- **Leistung:**
  - Ziel sind 60 fps auf dem iPhone 12.
  - Die Strecke wird in Stücke geteilt, nur Sichtbares wird gezeichnet.
  - Deko läuft über Instanzen, dazu Nebel. Eine Leinwand, keine geklonten Texturen.
- **Probe-Route** `/probe/kart`, bis die Online-Fassung steht. Danach kommt das Spiel unter Allein in die Spieleliste und hinter `FREIGABE` auf web/staging.

## 9. Schnitte

Jeder Schnitt wird nach staging gemergt. Dazu eine Probe und ein Bild für Robin.

1. **Drift neu und Fahrgefühl:** weicher Drift, Rutschen, Bremse und rückwärts, Startturbo, Trick-Sprung, Windschatten.
2. **Strecke 2.0:** Höhe, Breite, Neigung, Abschnitte, Abgrund mit Rettungsmöwe, Gleiter, Nebenwege, Prüfpunkte, Hindernisse.
3. **Burghof-Ring neu:** die lange Strecke mit Burg, Tunnel, Sprung, Gleiter, Abkürzung und Fallgitter. Eine Runde dauert ~60 s.
4. **Alle 8 Items** und Bots, die sie benutzen. Platz-Tabelle, Mini-Karte.
5. **Fahrer im Skin, Klang und Musik per Code.**
6. **Online:** `game-kart`, Wartesaal, Gruppe, Suche, Trophäen.
7. **Pokal und Zeitfahren mit Geist.**
8. **Piratenbucht, Eisberg, Vulkangipfel.** Damit ist Pokal Eins fertig.
9. **Feinschliff:** Leistung am iPhone, Vorschau-Flug, Siegerpodest.

**Stand 06.12.2026:** Schnitt 1 (#619), 2+3 (#620), 4 (#621, Items, Mini-Karte) und 5 (#624, Skin, Klang, Musik) sind auf staging, dazu die längere Runde mit Kuhweide und Festschmuck, Hüpfer und Power-up-Bilder (#629). Schnitt 6 (Online) folgt mit dem PR `kart/online`. Weiter mit Schnitt 7 (Pokal, Zeitfahren).

**Schnitt 6 im Kurzen (Online):**
- **Modul `game-kart`** (Echtzeit wie Golf: `currentActor` null, `legalActions` leer). Es verwahrt nur Saat, Sitze, Bereit-Meldungen, Start, Zielzeiten und den Endstand. Zielzeiten prüft es: drei Runden, jede ≥ 30 s, Summe = Gesamtzeit. Bot-Ziele darf jedes Gerät melden, die erste Meldung zählt. Punkte 10-8-6-5-4-3-2-1, 30 XP je Rennen.
- **Startfrist:** Gestartet wird, wenn alle Menschen „Bereit!“ getippt haben, spätestens nach 25 s. Die Plattform verschiebt eine einmal gestellte Schaupausenfrist nicht. Deshalb nimmt ihr Ablauf bei einem schon laufenden Rennen nur `startFrist` weg, erst danach läuft die Stillstandsfrist (2,5 min je Runde plus 2 min, bei drei Runden 9,5 min). Vorher schloss sie das Rennen drei Sekunden nach LOS ab.
- **Kartfunk** (`kartfunk` im Gateway, am Modul vorbei): Jedes Gerät funkt sein Kart 15-mal je Sekunde (34 Zahlen je Kart, `funk.ts`). Das Gerät mit dem kleinsten menschlichen Sitz fährt die Bots und funkt sie mit. Ein Mensch, der geht, fährt dort als Bot weiter.
- **Ferne Karts** werden mit 0,15 s Verzug zwischen zwei Funkständen eingeblendet (Uhrversatz je Absender geschätzt). Für sie rechnet das Gerät nichts: keine Treffer, kein Item, bei Stößen weicht nur das eigene Kart. Gezündete Items gehen als Ereignis mit und fliegen überall, treffen lässt sich jeder auf seinem eigenen Gerät.
- **Online hält nichts an:** Hochkant zeigt nur die Bitte ums Drehen, die Uhr läuft weiter. Ein verdeckter Tab bleibt dagegen stehen, sein Kart fällt zurück (offen).
- **Bildschirm** `screens/Kartrennen.tsx`: Quick-Play (Vierertisch, Bots füllen auf), allein gegen Bots (ohne Server, wie die Probe) und Freundestisch für 2–8 mit Code. Dazu Warteraum, Bereit-Blatt mit Aufstellung und Endstand vom Server. Bühne und Steuerung teilen Probe und Online (`Rennbild.tsx`).
- **Spieleliste:** Echtzeit-Reihe und Moduswahl der Startseite, Banner `hub/banner-kart.webp` (aus `entwuerfe/kartrennen/roh/a-burghof.png`). `FREIGABE`: web spielbar, App bald (iPhone-Leistung erst in Schnitt 9).
- **Noch offen:** Trophäen und Bestzeiten (Schnitt 7), Vertragstest `src/vertrag/` für die Sicht, Prüfung mit zwei echten Handys. Wer neu lädt und an den Tisch zurückkehrt, startet sein Kart wieder an der Ampel: Den eigenen Stand verwahrt niemand. Abhilfe wäre ein Funkstand des Gastgebers für das zurückgekehrte Kart.

**Schnitt 5 im Kurzen:**
- **Skin als Fahrer:** Die Skins gibt es nur als 2D-Bildfolgen. Deshalb trägt der Golf-Pinguin je Skin Hut, Schal, Fliege oder Brille als Körper an Kopf- und Rumpfknochen (`buehne/Skinteile.tsx`). Die fest eingebaute Golfkappe wird für alle Skins außer `basis` in den Kopf gezogen und über Eckfarben auf Kopffarbe umgefärbt (`kappeAb`). Bots tragen die übrigen Skins, die Ergebnisliste zeigt die Porträts.
- **Klang** (`klang.ts`): alles WebAudio, keine Dateien. Motor nach Tempo, Drift-Quietschen, Stufen-Ping, Schub, Ampel, Items, Treffer (fremde nach Abstand), Runden, Zielfanfare.
- **Musik:** ein Tanz in D-Dorisch als Sequencer, in der letzten Runde schneller. Während des Rennens schweigt die Plattformmusik.
- Regler aus `brauweg.klang`. `hoerprobe()` nimmt alles offline auf (Hördatei für Robin).
- Entwicklung: `?skin=<figur>` und `?nah` (Kamera dicht am Fahrer).

**Prüfen je Schnitt:**
- Tests grün, `tsc` sauber.
- Ein ganzes Rennen mit `?auto` im Browser gefahren.
- Bilder an Robin.
- Am iPhone fahren kann nur Robin, das steht offen in der Meldung.
