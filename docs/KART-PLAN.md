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

6. **Sofies Bauernhof** (Robins Idee, 08.12.2026; erste Strecke für Pokal Zwei, noch nicht gebaut). **Ausführlicher Bauplan mit neuer Streckenführung (90 s, drei Ebenen, Heuboden und Stall zum Durchfahren): `docs/KART-SOFIE.md`.** Erste Fassung:
   - **Stimmung:** sonniger Spätsommer-Nachmittag, warmes Licht, alles etwas kleiner und gemütlicher als der Burghof. Kein Schloss, dafür ein lebendiger Hof: Hühner, Kühe, Schweine, Traktor.
   - **Runde** (~1.700 Einheiten, gut 60 s):
     1. Start auf dem gepflasterten **Hofplatz** zwischen Bauernhaus (Fachwerk, Blumenkästen) und Hofladen, Wimpelkette quer.
     2. **Durch die große Scheune** (Tunnel: Heuballen-Stapel innen, Lichtstreifen durch die Bretter), hinten raus über eine **Heuballen-Schanze**.
     3. **Hühnerhof:** enge Schikane zwischen Zäunen, Hühner flattern über den Weg (wie die Kühe: Treffer = kurzer Dreher, „Gack!“).
     4. **Maisfeld-Labyrinth:** hoher Mais als Wände (Häuserschlucht-Maßstab, siehe „Kart-Szenerie dicht“), zwei Wege, der kürzere ist enger. Abkürzung ~1 s.
     5. **Schweinesuhle:** Matschfeld neben der Fahrbahn, wer reinfährt, rutscht (wenig Griff wie Eis), Schweine suhlen am Rand.
     6. **Silo-Wendel:** Fahrbahn schraubt sich außen um zwei Getreidesilos hinauf (Drift-Stelle für Lila), oben über ein Förderband-Gerüst.
     7. **Gleitflug** vom Silo über den Ententeich und die Obstwiese.
     8. **Kuhweide** mit Kuppen (wie Burghof, `buehne/Weide.tsx` wiederverwenden), Traktor mit Anhänger kreuzt im Takt.
     9. **Bachfurt:** flache Holzbrücke über den Bach, daneben Wassermühle.
     10. Zurück über den Feldweg an Sonnenblumen vorbei auf den Hofplatz.
   - **Hindernisse:** Hühner (Hühnerhof), Traktor (Weide), Strohballen rollen den Silo-Hang herunter. Jedes im festen Takt mit Ankündigung.
   - **Technik:** eigene Welt `welt: 'hof'` nach dem Muster `buehne/Bergwelt.tsx`/`Buchtwelt.tsx` (drei Schichten 3D / Aufsteller + Kulissenring / Panorama). Gelände, Rand, Weide und Festschmuck vom Burghof wiederverwenden. Neue Abschnittsarten nur wo nötig: `mais` (Wände aus Maisreihen), `suhle` (Matsch, wenig Griff). Silo-Wendel mit `wendel()` wie die Turm-Wendel.
   - **Modelle (Tripo, je drei Fassungen Handy/_fern/_hd wie der Fels-Bausatz):** Bauernhaus Fachwerk, große Scheune, Hofladen, zwei Silos, Traktor mit Anhänger, Huhn, Schwein, Ente, Heuballen rund/eckig, Maispflanzen-Reihe, Sonnenblume, Wassermühle, Obstbaum, Vogelscheuche, Melkkannen. Kuh und Windmühle gibt es schon.
   - **Spielarten:** eigene Kachel `kart.sofie` (Name „Sofies Bauernhof“) mit Streckenbild; in `streckewunsch.ts` und `BROREMOTE_STRECKEN` aufnehmen.
   - **Reihenfolge beim Bau:** Streckenverlauf mit Platzhaltern und Rundgang → Tripo-Modelle → Dichte/Kulisse → Hindernisse → Spielart und Bild.

7. **Weihnachtsmarkt** (Robins Wahl, 09.12.2026; zweite Strecke für Pokal Zwei, gebaut). Verschneite Altstadt bei Abendlicht, Fahrt durch eine sich drehende Weihnachtspyramide, Lebkuchenhaus-Tunnel, zugefrorener Marktplatz als Rutschfläche (neue Abschnittsart `eis`), Glühweingassen, Abkürzung über die Dächer; Bot-Runde ≈ 85 s. Bauplan und Stand: `docs/KART-WEIHNACHTSMARKT.md`, Welt `buehne/Marktwelt.tsx`.
8. **Göttingen** (Robins Wahl, 09.12.2026; vierte Strecke des Stern-Cups nach dem Eisberg, gebaut). Sonniger Sommertag: vom Brauweg an der Zentrale (Brauweg 23, mit Schild) vorbei durchs Freibad, über den Kiessee, auf dem Stadtwall durch die Lindenallee und mit einem Sprung hinunter in die Altstadt zum Gänseliesel; Abkürzung durchs Palmenhaus des Botanischen Gartens; Bot-Runde ≈ 116 s. Bauplan und Stand: `docs/KART-GOETTINGEN.md`, Welt `buehne/Goettingenwelt.tsx`.

8. **Eisberg-Gletscher** (09.12.2026; dritte Strecke im Stern-Cup, gebaut). Heimat der Pinguine: Iglu-Dorf mit Start, Eisschollen-Brücke über die Bucht, Serpentine auf das Gletscherplateau, zwei Spalten mit Holzbrücken, Kristallhöhle, Eisrutsche in Steilkurven (`eis`), Schanze und Gleitflug über die Lagune, dazu Polarlicht. Neue Abschnittsart `schnee`; Bot-Runde ≈ 85 s. Bauplan und Stand: `docs/KART-EISBERG.md`, Welt `buehne/Gletscherwelt.tsx`.

**Wasserstrecke** (Robin, 09.12.2026: „Gleiter-Abschnitte an großen Schanzen und Wasserstrecken mit Propeller“). Gleitabschnitte gab es schon auf Burghof, Wolkeninsel, Piratenbucht und Sofie. Neu ist die Abschnittsart `unterwasser`, eine Sandpiste unter der Wasserlinie. In der Piratenbucht führt der Gleitflug vom Steg jetzt hinab in die Bucht, und über den Meeresgrund geht es an Riffelsen, Wrack, Anker und Truhe vorbei die Sandrampe hinauf zum Strand. Im Autopiloten sind das knapp 3 s unter Wasser. Der Aufwind ist dafür raus, weil er das Kart auf 16 m trug und es über den Tauchgang hinwegsegelte.
   - **Physik:** `Kart.tauchen`, sobald das Kart in `unterwasser` unter der Wasserlinie ist. Die Schwere sinkt dann auf 38 %, Sprünge schweben also, und das Höchsttempo auf 92 %; Schub bleibt Schub. Die Notbremse misst unter Wasser an der Fahrbahn statt an der Wasserlinie, damit die Rettungsmöwe nicht kommt.
   - **Bild:** Propeller am Heck mit Blasen statt Auspuffflamme, Spritzer an der Wasserlinie, Seegras, Korallen und aufsteigende Blasen (`buehne/Riff.tsx`). Taucht die Kamera, wird der Dunst kurz und blaugrün (`Unterwasserdunst`). Über der Anzeige liegt dann ein Schimmer mit wanderndem Lichtnetz (`.unterwasser`), und die Wasserfläche ist von unten sichtbar.
   - **Online:** Das Merkerbit 32 im Flaggenfeld funkt den Tauchzustand mit.
   - **Tests:** `wasser.test.ts`.

**Pokale:** Pokal Eins hat 4 Strecken, Pokal Zwei ist der **Stern-Cup** (`stern` in `CUPS`, `game-kart/src/partie.ts`): seit dem 09.12.2026 mit drei Rennen, Sofie, Weihnachtsmarkt und Eisberg (Robin: „Lass Vulkan und mach eis in Cup 2 dann hat der 4 volle Rennen“), Göttingen kommt als viertes dazu. Einen dritten Pokal und den Vulkangipfel gibt es vorerst nicht. Strecken auch **rückwärts** zu fahren verdoppelt den Inhalt fast umsonst.

## 4. Items (eigene, seit 09.12.2026 zwölf)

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
| Bauchrutscher | 3 s auf dem Bauch: das Rennen lenkt (Bot-Eingabe ohne Drift), Turbo, unverwundbar, mäht um, wen es berührt | hinten, ganz hinten |
| Möwen-Klau | eine Möwe fliegt zum Vordermann (wer vorn liegt: zum Zweiten), klaut sein Item und bringt es zurück; der Eisring wehrt sie ab | Mitte, hinten |
| Schneegestöber | allen vor einem vereist 4,5 s der Bildrand (Mitte bleibt frei); Bots fahren solange ohne Drift | hinten, ganz hinten |
| Sprungfeder | hoher Sprung (vy 12, ~3 m) mit Salto, die Landung gibt den Trick-Schub; nur vom Boden | vorn, Mitte |

Bots werfen ebenfalls mit Absicht: nach vorn, wenn jemand vor ihnen ist, nach hinten zur Abwehr.

**Die vier vom 09.12.2026 online:** Die Item-Kodes im Funk-Ereignis sind für die alten neun ihr Platz in `ITEMS`, die neuen liegen ab 20 (`itemKode`/`itemAusKode` in `funk.ts`), weil 9–11 schon Kreisel, Hupe und Klau sind; ältere Geräte überspringen sie. Der Bauchrutscher geht im Sturm-Feld über den Funk, mit dem Merker 16 im Flaggenfeld (ältere Geräte sehen ihn als Sturmflosse). Möwen-Klau: Das Item eines Karts kennt nur sein eigenes Gerät, also entscheidet das Gerät des Opfers, wenn die Möwe dort ankommt, und meldet die Beute als Ereignis `[dieb, KLAU, itemKode, vorrat]`; das Gerät des Diebs legt sie ins Fach (`beuteGeben`). Ziel der Möwe geht wie bei der Regenwolke im Zünd-Ereignis mit. Bilder: `public/kart/items/{rutscher,moewe,gestoeber,feder}.webp` (codex, freigestellt), Modelle `items/modelle/{moewe,feder}.glb` (Tripo HD v3.5, 6.000/4.000 Dreiecke). Tests: `items-neu.test.ts` (u. a. Sprungfeder alle 25 m auf jeder Strecke ohne Rettungsmöwe).

## 5. Spielarten

1. **Online-Rennen:** Gruppe von der Startseite oder Suche. Bis zu 8 Fahrer, Bots füllen auf. Das ist der Standard, wie bei Golf.
2. **Pokal:** Rennen nacheinander mit Punkten (15-12-10-9-8-7-6-5), Siegerpodest und Trophäen. Allein gegen Bots oder online.
   - **Allein mit Sternen** (seit 09.12.2026): „Allein gegen Bots“ öffnet erst eine Wahl, Pokal oder Einzelrennen auf jeder Strecke (`Allein.tsx`). Ein Pokal fährt seine Strecken nacheinander gegen dieselben Bots, nach jedem Rennen die Zwischenwertung. Am Ende gibt es Sterne: 3 für Platz 1, 2 für Platz 2, 1 für Platz 3. Je Pokal bleibt das Beste, im Gerät; dazu eine Krone für Gold gegen schwere Bots (`pokal.ts`). Die Bot-Stärke gilt ab dem ersten Rennen für den ganzen Pokal.
   - **Freischaltung:** Den nächsten Pokal gibt es allein erst mit einem Stern im vorigen (Stern-Cup nach dem Bro-Cup, ein Cup 3 hängt sich hinten an). Einzelrennen, Zeitfahren und alles online bleiben immer offen.
   - Strecken und Punkte stehen im Modul; `pokal.test.ts` hält die Abschrift gegen `CUPS`/`CUP_PUNKTE`.
3. **Zeitfahren** (seit 09.12.2026, eigener Menüeintrag): allein, ohne Item-Würfel, drei Runden. Dazu fährt ein **Geist** der eigenen Bestzeit mit, gespeichert je Strecke im Gerät (`geist.ts`, `Zeitfahren.tsx`). Das Rundenband zeigt den Abstand zum Geist an der Linie. Eine Bestenliste über den Server fehlt noch.
4. *(später)* **Schneeballschlacht-Arena:** Kampfmodus.

## 6. Fahrer und Karts

- **Fahrer:** der eigene 3D-Pinguin mit dem Skin aus dem Spind. Die Bots tragen andere Skins.
- **Kart:** seit Grafik G2 ein Tripo-Modell nach dem Kart-Blatt (Holz, Messing, goldener Fisch, Ledersitz, ein Auspuff), `public/kart/kart.glb`. Alle Karts tragen die Originalfarben; eine Spielerfarbe als Lasur gab es kurz, Robin hat sie am 06.12.2026 wieder herausgenommen („gibts in echt ja auch nicht“, die Optik litt). Ein kleines Fähnchen in Spielerfarbe wäre die Alternative, vorerst ohne. Farbe und Teile sind später ein Shop-Thema.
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
- **Netz:** Jedes Gerät fährt sein Kart selbst und funkt mit 30 Hz (bis 08.12.2026: 15 Hz, Einzelheiten in Abschnitt 11). Bots fährt der Gastgeber. Ob ein Treffer zählt, entscheidet das Opfer. Der Server verwahrt im Modul `game-kart` Sitze, Strecke, Saat und Zielzeiten mit Prüfpunkt-Plausibilität. Ob die Positionen über eine Echtzeit-Leitung laufen (wie bei Feldherr/Golf) oder über Aktionen, klärt der Bau: zuerst nachsehen, was Feldherr nutzt.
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
- **Kartfunk** (`kartfunk` im Gateway, am Modul vorbei): Jedes Gerät funkt sein Kart 15-mal je Sekunde (seit 08.12.2026 30-mal, Abschnitt 11) (34 Zahlen je Kart, `funk.ts`). Das Gerät mit dem kleinsten menschlichen Sitz fährt die Bots und funkt sie mit. Ein Mensch, der geht, fährt dort als Bot weiter.
- **Ferne Karts** werden mit 0,15 s Verzug zwischen zwei Funkständen eingeblendet (Uhrversatz je Absender geschätzt; seit 08.12.2026 mit Laufzeitausgleich und kleinem Puffer, Abschnitt 11). Für sie rechnet das Gerät nichts: keine Treffer, kein Item, bei Stößen weicht nur das eigene Kart. Gezündete Items gehen als Ereignis mit und fliegen überall, treffen lässt sich jeder auf seinem eigenen Gerät.
- **Online hält nichts an:** Hochkant zeigt nur die Bitte ums Drehen, die Uhr läuft weiter. Ein verdeckter Tab bleibt dagegen stehen, sein Kart fällt zurück (offen).
- **Bildschirm** `screens/Kartrennen.tsx`: Quick-Play (Vierertisch, Bots füllen auf), allein gegen Bots (ohne Server, wie die Probe) und Freundestisch für 2–8 mit Code. Dazu Warteraum, Bereit-Blatt mit Aufstellung und Endstand vom Server. Bühne und Steuerung teilen Probe und Online (`Rennbild.tsx`).
- **Spieleliste:** Echtzeit-Reihe und Moduswahl der Startseite, Banner `hub/banner-kart.webp` (aus `entwuerfe/kartrennen/roh/a-burghof.png`). `FREIGABE`: web spielbar, App bald (iPhone-Leistung erst in Schnitt 9).
- **Noch offen:** Trophäen und Bestzeiten (Schnitt 7), Vertragstest `src/vertrag/` für die Sicht, Prüfung mit zwei echten Handys. Wer neu lädt und an den Tisch zurückkehrt, startet sein Kart wieder an der Ampel: Den eigenen Stand verwahrt niemand. Abhilfe wäre ein Funkstand des Gastgebers für das zurückgekehrte Kart.

**Schnitt 5 im Kurzen:**
- **Skin als Fahrer:** Die Skins gibt es nur als 2D-Bildfolgen. Deshalb trägt der Fahrer je Skin Hut, Schal, Fliege oder Brille als Körper an Kopf- und Rumpfknochen (`buehne/Skinteile.tsx`). Seit G3 ist der Fahrer der Werkstatt-Pinguin ohne Golfkappe; das Umfärben der Kappe (`kappeAb`) ist entfallen. Bots tragen die übrigen Skins, die Ergebnisliste zeigt die Porträts.
- **Klang** (`klang.ts`): alles WebAudio, keine Dateien. Motor nach Tempo, Drift-Quietschen, Stufen-Ping, Schub, Ampel, Items, Treffer (fremde nach Abstand), Runden, Zielfanfare.
- **Musik:** ein Tanz in D-Dorisch als Sequencer, in der letzten Runde schneller. Während des Rennens schweigt die Plattformmusik.
- Regler aus `brauweg.klang`. `hoerprobe()` nimmt alles offline auf (Hördatei für Robin).
- Entwicklung: `?skin=<figur>` und `?nah` (Kamera dicht am Fahrer).

**Prüfen je Schnitt:**
- Tests grün, `tsc` sauber.
- Ein ganzes Rennen mit `?auto` im Browser gefahren.
- Bilder an Robin.
- Am iPhone fahren kann nur Robin, das steht offen in der Meldung.

## 10. Grafik-Plan (AAA-Fun-Racer-Look, ab 06.12.2026)

Robin will den Look eines AAA-Fun-Racers. Fahrdynamik und Strecke bleiben, geändert wird nur die Grafik. Die Vorstellung mit allen Entscheidungen ist das Artefakt „Kartrennen: neuer Look“, Quelle und Bilder liegen unter `entwuerfe/kartrennen/vorstellung/`. Zielbilder: `roh/z1-kart-blatt.png` (Kart), `roh/z2-rennen-ziel.png` (Gesamtbild), `roh/z3-effekte.png` (Effekte).

**Entschieden:** Look „weich & glänzend“ (goldene Stunde, satt, Glanz, Bloom, farbige weiche Schatten). Eigenes Holz-Messing-Kart über Tripo. Neuer Fahrer-Pinguin, erst ein Skin für alle. Drift-Funken Blau → Orange → Lila. Vermeiden fürs Handy: SSAO, SSR, DOF, Motion Blur, Schattenkaskaden.

| Phase | Inhalt | Stand |
| --- | --- | --- |
| G1 | Licht und Nachbearbeitung | auf staging (#645) |
| G2 | Kart über Tripo | auf staging (#646) |
| G3 | Fahrer-Pinguin mit Rig, Bewegung im Spiel gerechnet | auf staging (#650) |
| G4 | Effekte und Kamera (Funken, Flammen, Staub, Stauchen, Blickfeld) | auf staging (#652) |
| G5 | Gelände, Gras und Deko aus Tripo (Häuserschlucht, Baumwände, Hänge) | auf staging (#653) |
| G6 | iPhone-Leistung (Qualitätsstufen, Kachel-Culling, LOD, Leistungswächter) | auf staging (siehe unten) |

**Burghof-Ring ist damit abgeschlossen** (Robin, 06.12. abends): grafisch weiter zu verfeinern lohnt nicht. Die nächste Strecke ist die **Wolkeninsel**, als von vorn geplante Map: hohe Häuser direkt an der Kante (nur Fassaden, die Kamera blickt nicht darüber), dazwischen offene Inseln mit Abgrund und Horizont, Inselsprünge über Luftröhren/Kanonen, Schanzen mit Gleiten und Wolken-/Regenbogenbrücken, Abschnitte gemischt (Himmelsstadt, Gärten, Ruine). Prinzip für jede neue Map: ein riesiges, früh sichtbares Ziel (z. B. eine Burg), auf das man zufährt und in das man dann wirklich hineinfährt.

**Wolkeninsel (Probe seit 06.12. abends, `?strecke=wolkeninsel`):** Marktplatz-Start mit Blick nach Norden → Himmelsstadt (Häuserschlucht) → Messingkanone → Hängende Gärten mit Heckengang → Regenbogenbrücke ohne Geländer → Ruine → Gleitflug mit Aufwind → Wolkenburg (Zugbrücke, Torhaus, Thronhalle, Turm-Wendel, Wehrgang) → Burgbrücke zurück. Rund 1.816 Einheiten, in der Simulation 66–70 s je Runde, ohne Stürze. Im echten Kartrennen fährt man weiter nur den Burghof (`Kartrennen.tsx` fest).
- **Strecke** (`strecken.ts`, `WOLKENINSEL`): neue Arten `stadt`, `garten`, `regenbogen`, `ruine`, `burg`, `kanone`; dazu `welt: 'wolke'` und `abgrund: -30`. Wer von einer Kante fällt, stürzt bis zum Abgrund ins Wolkenmeer, dann holt ihn die Rettungsmöwe. Der Regenbogen ist flach profiliert und 13 breit: Auf der Kuppe hüpfte das Kart sonst in die Luft, lenkte dort nur mit 0,4 und flog in der Kurve ab.
- **Kanone** (`physik.ts`, `kanonenFlug`): ohne Steuern (Robin: reine Show). Die Bahn folgt der Mittellinie von der Mündung bis zur Landung, die Höhe ist ein Bogen (4·hoehe·t(1−t)). Ferne Karts brauchen kein neues Funkfeld, sie bekommen x/y/z wie immer.
- **Bühne** (`buehne/Wolkenwelt.tsx`): statt Deko, Weide, Festschmuck und Rand. Wolkenmeer, Inselkiele unter jedem Fahrbahnstück (Querschnitt und runde Brocken, Felsbild gemalt), hohe Häuser an der Inselkante, Gärten, Ruine, Burg mit Ringmauer, ferne Inseln, Luftschiffe, Rauch beim Abschuss. `Strassenbau` verzweigt nach `welt` (Regenbogen- und Kiesbelag, keine Pfeiler, kein Gelände und Wasser). Eigenes Licht `WOLKENTAG`, Himmel ohne Land-Panorama.
- **Modelle:** 31 neue Tripo-Modelle (HD v3.5, Ablauf wie G5) unter `public/kart/wolke/modelle`, ~11 MB, nur für diese Strecke geladen. Die Vorlagen liegen in `entwuerfe/kartrennen/tripo/wolke`. `deko.py` schiebt jetzt den Sockel zurück, den der meshopt-Überlauf über das Dach geklappt hatte (Ausgabe „UMGEKLAPPT“). Die Kanone hat die Mündung bei −Z und ist darum um 180° gedreht.
- **Lehren:** Das Burghof-Glühen (Bloom ab 1,0) machte über dem sonnigen Wolkenmeer alles milchig, deshalb Bloom 0,22 erst ab 1,4. Tiefe Wolken-Sprites müssen mindestens 440 von der Streckenmitte weg sein, sonst fährt man durch weiße Wände. Eine Kanone auf der Fahrbahn sah gut aus, aber beim Abschuss steckte die Kamera im Rohr; jetzt stehen zwei Kanonen neben der Bahn.
- **Offen:** Streckenwahl im echten Kartrennen. Burginsel innen weiter füllen. Ferne Fassungen (`_fern`) auch für Burg und Gärten. Leistung auf dem iPhone messen (11 MB Modelle, viele Scharen).

**G1 Licht** (`buehne/Glanzlicht.tsx`): Alle Stellschrauben stehen im Objekt `GOLDENE_STUNDE`. Im Dev-Server überschreibt `?licht={…}` Teile davon. Die erste Probe war „komisch hell“, weil viel Füllicht, früher heller Dunst und ACES zusammenkamen. Jetzt gilt: Neutral-Tonemapping, wenig und kühles Füllicht, Dunst ab 150, Farbpass mit S-Kurve und Split-Toning, Bloom erst ab 1,0. Die Himmelskuppel (`Himmel.tsx`) färbt das mittagsblaue Golf-Panorama oben in den Abendverlauf ein.

**G2 Kart** (`buehne/Karts.tsx`, Modell `public/kart/kart.glb`):
1. Tripo Mehransicht aus drei Ausschnitten des Kart-Blatts (vorn, Seite, hinten), HD v3.5 mit 4K-PBR-Textur. Den Rauch vorher wegretuschieren, aber **nicht mit einem Farbkasten**: Tripo baut den Kasten als weißen Klotz mit.
2. In Blender (`tools/3d-lokal/blender-4.5.17…`): **erst Ecken verschweißen** (der glTF-Import trennt sie an UV-Nähten, sonst reißt das Reduzieren dort weiße Spalten auf), dann von 2 Mio. auf ~16.800 Flächen reduzieren.
3. Teile nach Ort und Texturfarbe trennen: In die dunklen Reifenflächen je Viertel einen Kreis legen, daraus die Räder bestimmen. Dazu das Lenkrad über seine Kranzebene und den Auspuff über einen Kasten. Den Klotz löschen, den Auspuff oben glatt abschneiden und mit einem Fächer in Reifenfarbe schließen.
4. Maßstab 2,6 (Länge wie das alte Kart), Boden auf 0, +X vorn, Räder mit Ursprung in der Nabe. Texturen als 1024er-WebP, gesamt ~670 kB.
Die Skripte liegen unter `entwuerfe/kartrennen/tripo/skripte/` (Reihenfolge schritt1 → klassen → teile → bauen → export; `shot.cjs` macht Spielbilder per Playwright mit GPU). Die Werte (Radorte, Radien) stehen in `entwuerfe/kartrennen/tripo/kart-info.json`, das rohe HD-Modell daneben.
- **Lack (entfallen):** Ein Shader tönte das Holz in Spielerfarbe. Robin fand die Optik damit schlechter, seit G4 fahren alle Karts in den Tripo-Farben. Falls er zurückkommt: Jede Farbe braucht einen eigenen Programmschlüssel (`customProgramCacheKey`), sonst ruft three `onBeforeCompile` für den zweiten Stoff nicht auf.
- **Bewegung:** Die Räder rollen nach Tempo. Vorderräder und Lenkrad schlagen nach der Drehgeschwindigkeit ein, das gilt auch für ferne Karts, deren Lenkung niemand funkt.

**G3 Fahrer** (`buehne/Karts.tsx`, Modell `public/kart/fahrer.glb`, 276 kB): der Grundpinguin aus der Pinguin-Werkstatt (`entwuerfe/pinguin3d`, eine Haut aus Abstandsfeldern, Farben je Ecke).

**Seit 07.12.2026 fahren die Tripo-Bros** (`public/kart/fahrer/{basis,lebkuchen,astronaut}.glb`, je 0,6–1 MB): die gerigten Lobby-Bros, mit `entwuerfe/kartrennen/bros/kart-bro.py` auf ~10.000 Flächen und eine 1024er-Farbtextur reduziert, Knochen umbenannt auf wurzel/rumpf/kopf/flosse_l/flosse_r. `bewegeFahrer` blieb gleich. Bots tragen reihum Lebkuchen und Astronaut, nie den Standard-Bro (wie am Kartentisch, #703). Die alten Figuren und `Skinteile.tsx` sind raus.
1. Skript `entwuerfe/pinguin3d/skripte/fahrer-kart.py` (Blender headless, Aufruf im Kopf der Datei): `aus/haut.ply` laden, auf 7.000 Flächen reduzieren, Augen, Glanzpunkte und Schnabel aus `aus/teile.json` mit wenigen Segmenten ins selbe Netz. Zwei Stoffe (Plüsch matt, Augen glänzend), keine Textur.
2. Den Kopf um die Werkstatt-Kopfdrehung (3°) zurückdrehen: Im Kart schaut der Pinguin geradeaus.
3. Fünf Knochen `wurzel`, `rumpf`, `kopf`, `flosse_l`, `flosse_r`. Die Gewichte setzt das Skript von Hand nach der bekannten Form (Kopf ab Kinnhöhe, Flossen als Kapsel um Ansatz und Spitze), weil Bone-Heat an den weich verschmolzenen Flossen unberechenbar ist.
- **Bewegung** (`bewegeFahrer`, jedes Bild aus dem Kartzustand, nur bis 45 m zur Kamera): Flossen am Lenkrad gehen mit dem Einschlag gegenläufig auf und ab, der Rumpf lehnt in die Kurve (im Drift stärker), der Kopf schaut hinein, beim Schub lehnt er sich zurück. Bei Trick und Ziel jubelt er mit winkenden Flossen, schräg nach vorn oben: Senkrecht verschwinden sie im Kopf, der breiter ist als die Schultern, waagerecht hinter der Sitzwange.
- **Sitz:** `FAHRER_SITZ` so, dass die Flossen den Lenkradkranz erreichen und der Kopf nicht hineinragt. Die Skin-Teile sind am Golf-Pinguin gemessen; eine Versatzgruppe je Knochen setzt sie an dieselbe Stelle am Körper.
- **Prüfen:** `?nah` zeigt vor dem Start die Garage dicht am Fahrer. Das Startblatt deckt sie zur Hälfte ab, für Bilder blendet es das Playwright-Skript aus (`entwuerfe/kartrennen/tripo/skripte/garage.cjs`).

**G4 Effekte und Kamera** (`buehne/Effekte.tsx`, eingebunden in `Karts.tsx` und `Kamera.tsx`; Vorlage `roh/z3-effekte.png`):
- **Teilchen:** drei Pools mit je einem Zeichenaufruf für alle Karts: Glut (additiv), Sterne (additiv) und Wolke (normal, halb durchsichtig). Eigener Punkt-Shader, weil `PointsMaterial` nur eine Größe für alle kennt. Größe in Weltmetern, Ausblenden je Teilchen. Andere Karts sprühen nur bis 60 m zur Kamera.
- **Drift:** Die Hinterräder bekommen einen Glühring in der Stufenfarbe (Blau → Orange → Lila), dazu Funken nach hinten und zur Seite, je Stufe mehr und größer. In der lila Stufe fliegen Sterne mit.
- **Schub:** zwei Flammenkegel mit Verlaufs-Shader aus dem Auspuff, schräg nach hinten oben, dazu Glut. Tempolinien ziehen beim eigenen Schub an der Kamera vorbei, nur am Rand und oben, weil unten das eigene Kart fährt. Das Blickfeld +9° gab es schon.
- **Landen:** Das Kart staucht sich und federt nach. Staub und Kamerastoß kommen nur nach echten Sprüngen (Fallgeschwindigkeit ab ~4 m/s), sonst zog der Hüpfer vor jedem Drift eine Dauerspur.
- **Treffer:** eine weiße Wolke, Sterne kreisen über dem Kopf, solange der Dreher läuft, und die Kamera wackelt. **Wasser:** ein Platscher, wenn die Möwe ein Kart aus dem Wasser holt.
- **Kamerastoß:** `kameraStoss` ist ein Modulobjekt statt React-Zustand. Die Kamera zittert um Blick- und Querachse, verschiebt sich aber nicht, sonst springt das eigene Kart im Bild.
- **Prüfen:** `entwuerfe/kartrennen/tripo/skripte/drift.cjs` startet das Rennen mit Tasten und driftet nach 2,5 s links (Bilder je 0,7 s).

**G5 Gelände und Deko** (`buehne/Gelaende.tsx`, `buehne/Deko.tsx`, Modelle `public/kart/modelle/*.glb`). Robin am 06.12. mit Vergleichsvideos: Das Grün war knallig, zwischen Fahrbahn und Kulisse lag leere Wiese, die Häuser waren zu klein, und die Kante zwischen Boden und gemaltem Panorama war hart. Gewählt hat er „Zonen dicht füllen“.
- **Gelände statt Ebene:** ein Höhenfeld (Zelle 4, ±400 um die Streckenmitte). Der Abstand zu jeder Fahrbahn (Haupt- und Nebenweg) und zum Wasser kommt aus einer Abstandstransformation auf dem Gitter. Bis 20 hinter dem Rand bleibt der Boden flach, bis 62 steigen Böschungen an, dahinter ist er wellig. Zum Panorama hin (r 215–345) steigt ein Kamm, der die Naht verdeckt. **Der Kamm wird nahe jeder Fahrbahn abgeflacht:** Die Weide reicht bis r ≈ 260, dort stand er sonst als Decke über der Strecke. Am Wasser läuft der Boden flach aus. `gelaendeVon(strecke)` rechnet einmal je Strecke; Deko, Herde und Mühle stellen sich mit `hoehe(x, z)` auf den Hang (Deko nimmt die tiefste Stelle unter dem Fuß).
- **Gras:** Die Wiesenkachel liefert nur noch die Zeichnung (Helligkeit relativ zu ihrem Mittel), der Farbton kommt aus Eckfarben: gelbgrün, Kuppen oliv, Senken satter, große Flecken. Ein Farbfaktor auf der Kachel allein macht sie nur heller, nie weicher. Die Grasstreifen am Rand bekommen dieselben Eckfarben (`einfaerben`), sonst sähe man ihre Kante.
- **Deko aus Tripo:** 34 Modelle im Stil des Karts (Häuser, Taverne, Gildehaus, Kapelle, Turm, Stände, Pavillon, Heu, Blumen, Fässer, Karren, Bäume, Sonnenblumen, Vogelscheuche, Wachturm, Torhaus, Bergfried, Boot, Ballon). Ablauf: Bildblatt mit codex (`malen.sh`, 4×2-Raster), zuschneiden, Tripo HD v3.5 mit PBR, dann `entwuerfe/kartrennen/tripo/skripte/deko.py` (Ansicht zum Ausrichten, Export: Front nach glTF +Z, also −90°, reduzieren, auf Höhe 1 normen, WebP, **ohne meshopt**, weil `useModelle` keinen Decoder hat). `kursordner` nimmt dafür absolute Ordner (`/kart`).
- **Füllung:** Gasse in zwei Häuserreihen (vorn 7,5–11 hoch, dahinter 10–14,5, Kapelle und Türme ragen darüber). Hinter den Marktständen eine Häuserreihe. Felder mit Sonnenblumen hinter dem Zaun, auf Feld, Weg und Weide Baumwände in zwei Reihen, die Hänge mit Wäldchen in Gruppen. Das Torhaus steht über der Tunneleinfahrt (`gradAus` legt lokal X an die Fahrbahn, der Durchgang läuft entlang Z, also +90°), der Bergfried in der Wendel. Boote auf dem Wasser, fünf Ballons am Himmel.
- **Leichte Bäume:** `eiche_fern`/`tanne_fern` haben 1000 statt 4000–6000 Dreiecke, sonst kosteten die rund 1.300 Bäume mehr als die ganze Stadt. Die Szene liegt trotzdem bei mehreren Millionen Dreiecken: **G6 muss LOD, Teilung der Scharen nach Kacheln (Frustum-Culling je Kachel) und leichtere Heu-/Blumenmodelle bringen**, bevor das aufs iPhone geht.
- **Prüfen:** `shot.cjs` (Playwright, 844 × 390) bei denselben Rennuhr-Sekunden wie vorher; ein Loch im Gelände zeigt sich als beiger Hintergrund.

**G6 iPhone-Leistung** (`buehne/qualitaet.ts`, `buehne/Kachelschar.tsx`, `buehne/Leistung.tsx`):
- **Stufen:** `hoch` (Rechner: dpr 1,5, Schatten 2048, volle Dichte, Sicht 520), `mittel` (Handy: dpr 1,25, Schatten 1024, 60 % Wald, Sicht 380), `niedrig` (wenig Speicher/Kerne: dpr 1, keine Schatten, kein Leuchten, 25 % Wald, Sicht 260). Geraten nach Gerät, `?qualitaet=` überschreibt.
- **Kachelschar statt Modellschar:** Die Golf-`Modellschar` zeichnet alle Aufstellungen eines Modells in einem Aufruf ohne Culling. Hier je Modell und Kachel (70 × 70) eine eigene Schar mit Hülle, also wirft three ganze Kacheln hinter der Kamera und außerhalb des Schattenkastens weg. Ab 140 zur Kachelmitte zeigt sie die `_fern`-Fassung (2.000 Dreiecke), jenseits der Sicht nichts. Kleinkram (Heu, Fässer, Zuschauer …) endet bei 150.
- **Leichter:** Häuser vorn 4.500 statt 8.000–9.000 Dreiecke, Eiche 3.500, Tanne 2.500, Stand 3.000, Heu/Blumen/Fässer 700–1.500. Golf-Zuschauer (94 Stück à 6.000!) und Mauerstücke als eigene Kart-Fassungen mit 1.400/1.200 (das Golf-Mauerstück ist auf Breite 1 genormt, daher `mass` × 0,61). Kühe aus vier statt 23 Teilen (ein Stoff mit Eckfarben, Fell über die Fleckentextur), Fallgitter als eine Geometrie.
- **Schatten:** Die `_fern`-Modelle werfen keinen; `SchattenAn` (Glanzlicht) respektiert `userData.keinSchatten`.
- **Leistungswächter:** misst nach 4 s je 2,5 s die Bildrate; unter 40 fps erst dpr in 0,25-Schritten bis 1, dann Leuchten aus, zuletzt Schatten aus (einmal ein Ruck, weil die Stoffe neu übersetzt werden).
- **Messung** (RTX 3070, beide Durchgänge zusammen, `renderer.info` mit `autoReset=false`), Rennuhr 40/62/74 s: vorher 669/603/532 Aufrufe und 1,6/4,9/4,0 Mio. Dreiecke; jetzt `mittel` 408/547/439 und 0,9/2,3/1,8 Mio., `niedrig` 220/311/260 und 0,5/1,4/1,0 Mio. **Unter 150 Aufrufe kommt man nur mit einem Textur-Atlas über alle Modelle** (je Modell und Kachel ein Aufruf); das lohnt erst für die neue Map, die von vorn mit wenigen, großen Fassaden geplant wird. KTX2/meshopt ist nicht drin: `useModelle` hat keinen Decoder, und die 512er-WebP-Texturen sind klein genug.
- **Messen:** in `Glanzlicht` vorübergehend `window.kartGl = gl` usw. setzen (nicht committen), dann die Playwright-Skripte im Scratchpad-Muster (`mess.cjs`: `renderer.info` je Rennuhr-Sekunde; Aufschlüsselung nach `netz.name` je Schar).

**Online-Start** (06.12. abends, Niklas lud spät, kam nebeneinander sitzend 3 s später ins Ziel und gewann): Jedes Gerät zählt seine Rennuhr selbst ab der Ampel in seiner Sicht, und nur, solange es zeichnet. Jetzt: „Bereit!“ erst, wenn die Bühne zehn Bilder gezeichnet hat (`onGeladen`). Liegt die eigene Uhr mehr als 0,5 s hinter dem Median der anderen (ungeglätteter Versatz aus dem Funk), springt sie vor: Nachzügler, verdeckter Tab und Wiedereinstieg fahren mit Rückstand statt mit eigener Uhr (`Funk.uhrAngleichen`). Der kleinste Sitz übernimmt die Bots erst, nachdem sie einmal auf dem gefunkten Stand standen (`LAUSCHEN` 0,5 s, sonst sprangen sie auf allen Geräten an den Start). **Offen:** Der Server prüft Zielzeiten weiter nicht gegen eine Serveruhr (dafür bräuchte das Modul einen Startzeitpunkt).


**Vorladen** (08.12.2026, Robin: „praktisch schon fertig geladen auf die Map joinen“): Die Strecke lädt, solange noch gesucht wird, nicht erst am Tisch (`minispiele/kart/vorladen.ts`). Ziel ist `THREE.Cache` — dort fragen `GLTFLoader` und `TextureLoader` vor jedem Abruf nach, also auch `useModelle`, `useKacheln`, Kulisse, Himmel und Karts, ohne dass einer davon umgebaut werden musste. Cache nimmt nur die Vorladeschlüssel (sonst hielte er jede Datei jedes Spiels fest), es liegt höchstens eine Strecke im Speicher (Handy 18–23 MB, ultra 33–45 MB). Gemessen in der Probe: nach dem Vorladen 0 Modell- und Bildanfragen ab dem Aufbau der Bühne (Bergwerk `mittel`, Wolkeninsel `ultra`).
- **Wann:** Startseite-Gruppe ab „Bereit“, Countdown oder Suche · Schnellsuche im Kart-Menü · Warteraum am Freundestisch (nur Gemeinsames) · im Cup die nächste Strecke, sobald man im Ziel ist · BroRemote-Fernseher in der Lobby. In den Apps gar nicht, dort liegen die Dateien im Bündel.
- **Zufall:** Der Server macht beim Einreihen aus `strecke: 'zufall'` eine echte Strecke (`server/src/suche/vorentscheid.ts`, Spielart bleibt `zufall`), der Suchstand nennt den Regelsatz des Fensters (`config`). Ohne Suche (Gruppe mit Bots, Freundestisch) zieht weiter das Modul beim Tischbau; dann lädt vorab nur Kart, Fahrer, Items. BroRemote: Zufall würfelt der Fernseher schon in der Lobby.
- **Welche Dateien:** `ladeliste.json` je Strecke und Stufe (`normal`/`hd`). Jede Bühne schneidet zusätzlich mit, was sie in den ersten 20 s lädt, und legt es im Gerät ab (`brauweg.kart.ladeliste`); ab dem zweiten Rennen stimmt die Liste also auch, wenn eine Welt neue Modelle bekommt. Neu aufnehmen: `/probe/kart?strecke=<kennung>&qualitaet=hoch` bzw. `ultra` öffnen (im versteckten Browserbereich `resize` am `window` feuern, sonst zeichnet die Leinwand nicht), 20 s warten, `localStorage['brauweg.kart.ladeliste']` auslesen. Der Test `vorladen.test.ts` prüft, dass jede genannte Datei unter `public/` liegt.

## 11. Netz (08.12.2026)

**Anlass:** Robin hat online mit Freunden gefahren (Handy und PC), und jeder sah einen anderen Stand: „einer scheint vorne, ist es aber nicht“. Erst im Gespräch fiel auf, dass jeder etwas anderes sieht. BroRemote-Kart hat das Problem nicht, weil dort ein Gerät (der Fernseher) alles rechnet. Der Server steht schon in Amsterdam (Railway `europe-west4`), an der Region liegt es also nicht. Robins Entscheidungen (Pop-up): Netz-Anzeige auf staging, Verzug ausgleichen, Platz aus dem eigenen Funk, Funk 30 statt 15 je Sekunde. **Keine Direktverbindung (WebRTC)**, nichts Kostenpflichtiges.

**Was falsch war:**
- `empfange` schätzte den Uhrversatz als `zeit − r.zeit` beim Empfang. Die Einweg-Laufzeit Absender → Amsterdam → Empfänger steckte damit im Versatz und wurde nie ausgeglichen. Dazu kamen 0,15 s fester `VERZUG`. Jeder sah die anderen etwa 0,2–0,35 s alt, und zwar jeder um seine eigene Laufzeit verspätet.
- Den Platz rechnete jedes Gerät aus dieser verspäteten Sicht (`reihenfolge` über die gezeigten Karts). Darum widersprachen sich die Plätze zwischen den Geräten.
- Bei Funklücken rechnete `mische` bis 0,3 s geradeaus weiter: bei 25 m/s 7,5 m, in Kurven also durch die Wand.
- Das Gateway warf jeden Funk weg, der weniger als 40 ms nach dem letzten ankam, auch die, die nach einem Stocken im Handynetz gebündelt eintreffen. Dazu gehörten Funke mit gezündeten Items, die dann drüben nie flogen.

**Wie es jetzt geht** (`minispiele/kart/funk.ts`, `server/src/realtime/gateway.ts`):
- **Ping per Echo:** Zweimal je Sekunde hängt ein Gerät `echo` (seine Uhrzeit in ms) an den Funk. Der Server schickt sie sofort als `kartecho` nur an den Absender zurück, und das Gerät misst daran die Strecke zum Server und zurück (geglättet, `Funk.echo`).
- **Laufzeit mitfunken:** Jeder Funk trägt `l` (halber eigener Ping, ms). Der Empfänger rechnet `l` plus seinen eigenen halben Ping in den Versatz ein. Der Versatz ist damit der echte Uhrunterschied, und „jetzt beim Absender“ heißt auf jedem Gerät dasselbe. Ältere Clients senden kein `l`; dann gilt die eigene Hälfte für beide.
- **Kleiner Puffer statt 0,15 s:** Gezeigt wird „jetzt beim Absender minus Puffer“, der Puffer ist das doppelte gemessene Zittern, zwischen 15 und 100 ms. Was über den letzten Funk hinausgeht, rechnet `voraus` hoch, höchstens 0,25 s.
- **Hochrechnen entlang der Fahrbahn:** `voraus` zerlegt das Tempo in längs und quer zur Strecke, schiebt längs auf der Strecke weiter und quer höchstens bis an den Rand. Richtung und Höhe drehen mit der Fahrbahn. Auf einem Nebenweg geht es genauso, an seinem Ende auf der Hauptstrecke weiter. In der Luft geradeaus, quer über eine Wiese nur 0,1 s.
- **Glätten:** Kommt ein neuer Funk und das hochgerechnete Kart lag daneben, springt es nicht, sondern behält den Rest als Versatz, der mit 0,1 s abklingt (`glaette`). Über 3 m wird gesetzt.
- **Platz aus eigenem Funk:** `rangfolge(r)` (physik.ts) fragt den Netzanschluss nach `rangStand`: der Weg aus dem neuesten Funk des Karts plus Tempo mal (jetzt beim Absender − Funkzeit), höchstens 0,5 s. Damit kommen alle Geräte auf dieselbe Reihenfolge, auch für Item-Wahl, Regenwolke und den Rest beim Zielmelden.
- **30 Hz:** `FUNK_HZ` 30 (Nachsicht 3 ms, sonst käme bei 60 fps nur jedes dritte Bild dran). Das Gateway bremst mit einem Guthaben statt Mindestabstand: alle 25 ms ein Funk dazu, höchstens 8 auf Vorrat. Ein kurzer Stoß kommt durch, Dauerfeuer nicht. Ereignisse gehen frühestens 20 ms nach dem letzten Funk raus. BroLegends nutzt denselben Kanal, funkt aber weiter mit seinem eigenen Takt; seine Obergrenze (800 Zahlen) ist unverändert.

**Netz-Anzeige (nur staging, nie in Prod):** oben rechts im Rennen (`minispiele/kart/Netzanzeige.tsx`, Weiche `netzAnzeigeAn`: staging-Host, `localhost` oder Entwicklung). Sie zeigt den Ping (geglättet, in Klammern der letzte Wert) und je Mitspieler: wie alt sein letzter Funk ist (`alt`), das Zittern (`±`), den Puffer (`P`), seine Laufzeit zum Server (`L`) und die Zahl der Aussetzer über 150 ms (`✕`). Alle Werte in ms.

**Gemessen im Test** (`funk.test.ts`, zwei Geräte, 0,2 s Leitung je Richtung): A sieht das Kart von B im Mittel unter 1 m und höchstens 1,5 m neben der Stelle, an der B es gerade fährt. Vorher waren es rund 0,35 s, also etwa 8 m.

**Gleiches WLAN bringt ohne Direktverbindung kaum etwas:** Jeder Funk geht über den Server in Amsterdam, auch wenn zwei Geräte nebeneinander sitzen. Was im selben WLAN hilft, ist nur ein stabileres Netz (weniger Zittern, kleinerer Puffer).

**Offen:** Die Zielzeiten prüft der Server weiter nicht gegen eine Serveruhr. Wer sehr ungleich weit vom Server weg ist (z. B. 20 ms gegen 150 ms im Mobilnetz), bekommt einen schiefen Laufzeitanteil, weil Hin- und Rückweg als gleich lang angenommen werden.

## 12. Klang (08.12.2026)

**Anlass:** Robin: „man hat nicht immer die Motorsounds, oder nicht auf allen Maps“. Dazu wollte er mehr Abwechslung: andere Musik, andere Motoren, Hoch- und Runterschalten, Turbo, Boost, Items.

**Warum der Motor fehlte:**
- Der AudioContext entstand nur in `klangWecken()` (Los- oder Bereit-Tippen) und wurde danach nie wieder angestoßen. Online nach Neuladen oder Wiederverbinden gibt es kein Bereit-Tippen mehr (der Server weiß „schon bereit“). Dann blieb das ganze Rennen stumm, auch der Rest des Cups.
- BroRemote weckte den Ton in einem Effekt, nicht aus einer Geste. Safari und Fernseh-Browser lassen ihn dann angehalten. Außerdem klang dort nur der Motor von Fahrer 1.
- Nach Sperre, Anruf oder App-Wechsel steht der Kontext auf iOS auf `suspended`/`interrupted`. Ein `resume()` ohne Geste wird oft abgelehnt, dann kam bis zum Ende kein Ton mehr.
- Der alte Motor lag bei 48–150 Hz, fast nur Bass. Handy-Lautsprecher geben das kaum wieder, bei langsamer Fahrt (Bergwerk-Pass, nach Treffern) war er am Handy praktisch weg.

**Was jetzt gilt** (`klangweg.ts`): Jedes Bild prüft `wachHalten()`, ob der Kontext läuft, und stößt ihn sonst höchstens einmal je Sekunde an. Fehlt er ganz, wird er gebaut. Während des Rennens weckt jedes Tippen und jede Taste ihn (`gestenWecker`). Ein geschlossener Kontext wird neu gebaut, die Wache baut ihre Knoten dann neu (`generation`). Die Musik startet nicht mehr nur an der Flanke bei 0 s, sondern sobald das Rennen läuft. Wer später einsteigt, hört sie also auch. Abgesichert in `klang.test.ts` mit einem WebAudio-Nachbau: jede Strecke allein, online ohne Bereit-Tippen, iOS-Unterbrechung, geschlossener Kontext, StrictMode, BroRemote, Neustart, Regler auf 0.

**Aufbau:**
- `klangweg.ts`: Kontext, Regler-Wege (Töne, Musik, Umgebung), Selbstheilung, `ton`/`rausch`/`rauschBett`.
- `klangmotor.ts`: sechs Motorprofile (Flitzer, Zweitakter, Bollern, Renner mit Lader, Traktor, Turbine). Die Figur bestimmt den Motor, auf jedem Gerät gleich (Kuh = Traktor, Astronaut = Turbine, Rennfahrer = Renner). Dazu ein Getriebe mit 1–6 Gängen und Rückschaltluft: Beim Hochschalten knickt die Kraft kurz ein und es klackt, mit Lader zischt das Abblasventil. Hartes Zurückschalten (Wand, Bremse) knallt im Auspuff. Ansaugrauschen gibt Mitten fürs Handy, dazu Laderpfeifen und eine Schubflamme. Die zwei nächsten Gegner klingen leise mit, links oder rechts.
- `klangmusik.ts`: zehn Stücke, je Welt zwei im Wechsel, mit eigener Besetzung je Welt (Tabelle im Kopf der Datei). Burghof: Spielleute-Tanz, Ritter-Galopp. Nacht: Laternenlied, Nachtwache. Wolkeninsel: Wolkenwalzer, Himmelsleiter. Bucht: Seemannslied, Hafenpolka. Bergwerk: Hammerlied, Lorenfahrt. Neue Welten (Sofies Hof) spielen erst einmal Burghof (`besetzungFuer`).
- `klangwelt.ts`: Hintergrund je Welt. Vögel (Burghof), Grillen und Eule (Nacht), Wind und Windspiel (Wolke), Wellen, Möwen und Schiffsglocke (Bucht), Tropfen, Grollen und ferne Hämmer (Bergwerk).
- `klang.ts`: Einzelklänge und Wache. Neu sind Drift-Funken, Quietschen beim Dreher, Wand schleifen (Dauerklang) und krachen (Stroh, Fels, Holz oder Wolke je Welt; dafür `Kart.wand` aus der Physik), Trick, Kanone, eine Landung nach Fallhöhe (Hüpfer nur ein Tupfer), Leerlauf-Aufheulen beim Raketenstart und Jubel auf dem Treppchen.

**Größe und Lizenz:** Alles wird beim Spielen gerechnet (WebAudio), es gibt keine Datei und keine fremde Quelle. Das iOS-Bundle wächst nur um den Code. Die Musik ist selbst komponiert.

**Hörprobe:** `hoerprobe()` rendert offline alle Stücke (je 8 s), jeden Motor beim Durchschalten und alle Einzelklänge.

### Ansagen, letzte Runde, Hupe (09.12.2026)

Robin hat in der Abstimmung „Ansagen + Rundenmusik“ gewählt.

- **Countdown:** Ein Ton je ganzer Sekunde, so viele, wie `COUNTDOWN` zählt
  (nicht fest drei). Die letzten drei klingen voll, die davor leiser und
  tiefer, LOS hoch mit etwas Blech. Gezählt wird wie die Einblendung
  (`Math.ceil(-zeit)`), damit Ton und Zahl zusammenfallen.
- **Runde 2:** So viele helle Tupfer, wie die Runde zählt, dann ein
  Quartsprung. **Letzte Runde:** Blechfanfare „ta-ta-ta taaa“ mit Wirbel. Die
  Musik schweigt dafür 1,5 s und kommt dann von vorn wieder, 15 % schneller und
  einen Ganzton höher (`Spielleute.anziehen`). Wer erst in der letzten Runde
  einsteigt, hört sie gleich so.
- **Ziel:** drei Fanfaren (`zielArt`): Sieg (Platz 1), Mittelfeld (bis zur
  vorderen Hälfte) und hinten, ein freundliches „wah-wah“. Ab Platz 3 jubeln
  wie bisher die Zuschauer.
- **Neue Bestzeit:** `KLANG.bestzeit` liegt bereit fürs Zeitfahren und wird
  noch nirgends ausgelöst.
- **Keine Sprachansagen:** Die Sprachausgabe der Geräte klingt je Handy
  anders und blechern. Deshalb gibt es Jingles, und die Text-Einblendungen
  bleiben, wie sie sind.
- **Hupe:** Taste H, am Controller der gedrückte linke Stick (L3). Beides ist
  unter Einstellungen → Tastenbelegung umstellbar, und die Belegung gilt nur
  im Kart. Jeder Motor hat seine eigene Hupe, mit zwei Tönen zugleich wie bei
  einer echten: der Traktor tief, das Zweitakt-Mofa zweimal kurz, die Turbine
  gleitet nach oben. Gezählt wird in `hupe.ts` (WeakMap je Fahrer, keine
  Felder in `Fahrer`). Zwischen zwei Hupern liegen mindestens 0,3 s.
  - Online geht jeder Druck als Funk-Ereignis (Kode 10) an die anderen. Ältere
    Geräte finden dazu kein Item und überspringen es.
  - Fremde Hupen werden mit dem Abstand leiser.
  - Am BroRemote-Fernseher hupt jeder Controller für seinen Fahrer.
  - Handys haben noch keinen Hupknopf.

## 13. Kart-Baukasten und Wahlphase (09.12.2026)

Robins Vorgaben vom 09.12.2026: Karts bestehen aus drei Teilen — **Karosserie, Reifen, Gleiter**. Je Gruppe drei Standardteile, die jeder hat; weitere gibt es **nur im Shop** (Münzen oder Edelsteine, nicht erspielt). Jedes Teil hat Werte für Tempo, Beschleunigung, Gewicht und Kurvenlage, und die Summe ist ausgeglichen: keine Bestwahl, nur Spielstile.

- **Katalog** `minispiele/kart/baukasten.ts`: je Teil vier Verschiebungen von −2 bis +2, Summe je Teil 0 (Test `baukasten.test.ts`). Der Holzflitzer mit Messingrädern und Streifenschirm ist das alte Kart, lauter Nullen. Shop-Teile tragen im Server-Katalog die Kennung `kartteil-<id>`.
- **Physik:** genau eine Stelle, `Kart.werte` (`Fahrwerte`, Faktoren um 1): `tempo` auf das normale Höchsttempo (±1 % je Punkt; nicht Gras, nicht Schub), `beschleunigung` aufs normale Gas (±6 % je Punkt), `lenkung` auf Lenkrate und Drift-Grunddrehung (±3,5 % je Punkt), `gewicht` (1 ± 5 % je Punkt) für das Rempeln. Wer an der Fahrt baut, liest `werte`, nie Teile-Kennungen.
- **Bots** tragen Standardteile nur fürs Auge (`botWahl` aus Sitz und Saat), ihre Fahrwerte bleiben neutral — ihre Stärke hängt an `motor` und den Bot-Stufen.
- **Online:** Die Wahl steckt im `bereit` (`{ art: 'bereit', teile }`), das Modul `game-kart` legt sie je Sitz in `teile` ab und verteilt sie mit der Sicht. Es prüft nur die Form (Kennungen `[a-z0-9-]`), unbekannte Teile fahren auf dem Gerät als Standard (`wahlPruefen`). Den Besitz prüft niemand: Alle Teile sind gleich stark, ein erschummeltes Teil ist nur Aussehen. Die Geräte setzen die Wahl bis Los ins wartende Rennen ein (`teileSetzen`).
- **Startfrist** `BEREIT_MS` 25 → 35 s, weil vor dem Bereit jetzt die Wahlphase steht.
- **Ampel** 5-4-3-2-1-Los (`COUNTDOWN` = 5), der Ampelton zählt mit.
- Die letzte Wahl merkt sich das Gerät (`brauweg.kart.teile`); ein nicht gekauftes Shop-Teil fällt dabei auf den Standard zurück.

### 13.1 Teile in der Bühne (`buehne/bausatz.ts`)

- Die Teile sind Tripo-Modelle (HD aus Bildvorlage, je Teil `<id>.glb` fürs Handy, `_fern` für weite Bots, `_hd` für Qualität „hoch“) unter `public/kart/teile/`. Holzflitzer, Messingräder, Streifen- und Regenbogenschirm kommen ohne Datei aus (alte `kart.glb` bzw. gebaut).
- Zusammengesetzt wird zur Laufzeit: Räder auf die **gemessenen Achsstummel** jeder Karosserie (`KAROSSEN`), die Karosserie wird angehoben und höchstens 0,05 rad geneigt, bis alle vier Räder aufsetzen (`karosseLage`). Die Sitzhöhe misst ein Strahl aufs Polster, abgeglichen am Holzflitzer — so sitzt jeder Skin in jeder Karosserie gleich.
- Je Kart ein eigener Stoff (Schubglühen), linke Räder gespiegelt über eine eigene Gruppe (sonst dreht das Rad falsch herum).
- Der Gleiter hängt über dem Sitz und ist im Flug sichtbar; Möwe und Drachen sind Modelle, die Schirme gebaut.
- **Prüfseite** `/probe/kart-baukasten`: Raster Karosserie × Reifen (Gleiter je Spalte) oder mit `?skins` Karosserie × Skin. Parameter stehen im Kopf von `ProbeBaukasten.tsx`; `?bild=<id>` rendert die Teile-Bilder (`public/kart/teile/bild/*.webp`, je ~13 kB) für Shop und Wahl.

### 13.2 Shop

Vier Shop-Teile in `server/src/tischware.ts` (WareArt `kartteil`): Goldfisch-Racer und Weihnachtsschlitten (900, selten), Goldfelgen und Regenbogenschirm (450). Gekauft über den normalen `kaufen`-Weg; Kisten und Tagesmarkt ziehen nur aus ihren eigenen Listen, Kart-Teile kommen dort nicht vor. Im Shop eine eigene Abteilung „Kart-Teile“ mit Münz- und Edelstein-Knopf.

### 13.3 Wahlphase statt Startblatt und Kameraflug

`Wahlphase.tsx` ersetzt das Startblatt — allein, gegen Bots und online derselbe Ablauf: Suche → Gegner da → Wahlphase → alle bereit → Ampel 5-4-3-2-1. Drehteller mit dem eigenen Kart (eigene kleine Leinwand), drei Teilzeilen mit Pfeilen, Wertebalken, Lenkwahl bzw. Tastenzeile und eine Ein-Satz-Anleitung. Der **Bereit-Knopf ist der Ladebalken**: Die Strecke lädt verdeckt dahinter (`abrufstand`), erst wenn die Bühne steht, wird er klickbar. Im Hintergrund das gemalte Ladebild der Strecke.

- **Kameraflug entfällt.** Er lief, während man nichts tun konnte, und zeigte die Strecke, die man gleich fährt. Die Wartezeit hat jetzt einen Zweck, und nichts Ungeladenes ist je zu sehen. Die `vorspann`-Fähigkeit von `Rennbild` bleibt bestehen, ruft aber niemand mehr auf.
- Nicht gekaufte Shop-Teile darf man in der Vorschau ansehen (Schloss, „Im Shop“), gefahren wird dann der Standard der Gruppe. Besitz kommt aus `api.shop()`.
- Allein: „Bereit!“ setzt die Teile ins wartende Rennen (`teileSetzen`), die Bühne bleibt — ein neues Rennen hieße alles neu laden. „Nochmal“ baut ein neues Rennen und zeigt die Wahlphase wieder.
- **BroRemote-Kart:** Menschen fahren die Standardteile (keine Wahl am Handy-Controller); einfacher Weg nach Robins Vorgabe.
- Ohne lokalen Server (Port 3000 bleibt für Tripo frei) wurde online nicht mit zwei Tabs geprüft; der Server-Teil (`teile` im `bereit`) ist durch die Modultests von `game-kart` gedeckt.
