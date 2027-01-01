# Aquarium, Tische, Spacarium – gemeinsamer Auftrag

Basis: Zweig `claude/focused-bohr-wvswgk` (enthält staging 4aebb2f8 und neue Maße). Hol ihn, zweige davon ab. Maße: `packages/schuhkarton-kern/src/jagd/aquarium.ts` (neu) und die drei neuen
Einträge am Ende von `terrarienraum.ts` (MOMOTISCH, BECKENTISCH, SPACARIUM). Sie sind verbindlich; passt etwas nicht, melde es.

## Wunsch des Auftraggebers, wörtlich
> Ich möchte, dass das Terrarium von Momo und die Terrarien generell auf Tische gestellt werden, also höher sind. Und Momo bleibt dann ein bisschen kurz vor dem [Terrarium], oben auf dem Tisch
> stehen, nachdem [man] sie befreit hat, damit man zum Beispiel aufsteigen kann, aber in der Zeit kann sie dann nicht gefangen werden von Alien. Das Aquarium soll von der Decke bis zum Boden
> gehen. Man soll da reingehen können und es soll gefüllt sein. Man soll da drin schwimmen können und man ertrinkt nicht, weil sich so eine Luftblase um den Kopf bildet, wenn man unter Wasser
> geht. Da sollen Kisten unter Wasser sein, die [man knacken] kann. Und Fische, an denen man sich festhalten kann, zum Reiten. Plus eine Höhle, Steine, Pflanzen und so weiter. Also das soll
> sehr equipped sein. Mitsamt eines Exits. So ein bisschen an Findet Nemo orientiert. Da fliehen die ja auch aus dem Aquarium.
> Ich möchte ein Terrarium, was das Thema Space hat, also ein Spacarium. Es soll dunkel von innen sein, wie als wäre das der Weltall, mit so ein paar Sternen. Die Kreaturen sind so lila
> Energiestreifen, die so ein bisschen wie Neuronen aussehen.

„An Findet Nemo orientiert“ heißt Stimmung und Fluchtidee (in einem Wasserbeutel hinaus, über die Straße, ins offene Wasser). Keine Figuren, Namen, Farbmuster, Zitate oder Musik daraus:
keine orange-weiß gestreiften Clownfische, kein blau-gelber Doktorfisch. Eigene Fische, eigene Gags.

## Spielregeln, auf die sich alle verlassen
- Hinein und hinaus durch zwei Wasserhäute (`WASSERHAUT`), ohne Knopf, einfach durchlaufen. Drinnen bildet sich sofort eine Luftblase um den Kopf; draußen platzt sie, man tropft und macht nasse Spuren.
- Schwimmen: Der Stick lenkt waagerecht wie beim Laufen. Großer Knopf GEHALTEN = nach oben, losgelassen = langsam sinken, auf dem Kies läuft man langsam. Kein Ertrinken, keine Luftanzeige.
- Vier große Fische (`REITFISCHE`) ziehen feste Runden, reine Funktion von `welt.zeit` (`fischlage(nr, zeit)`), damit die Leitung klein bleibt. Knopf in ihrer Nähe = festhalten. Dann lenkt der
  Stick den Fisch, Knopf halten = hinauf, er ist gut doppelt so schnell wie ein Schwimmer; kurz tippen = loslassen. Danach schwimmt er zu seiner Runde zurück.
- Quallen vor dem Filter (`QUALLENFELD`), auch Funktion der Zeit: Berührung = kleiner Stromschlag, rund 1 s zappeln, Fisch weg, das Alien hört es. Es gibt immer wieder Lücken.
- Die Hand des Alien kommt ins Wasser, ist dort aber rund halb so schnell, und packt in jeder Höhe. Man sieht ihren Schatten und Blasen vorher. Kein Ort ist ganz sicher.
- Drei Kisten unter Wasser (`UNTERWASSERKISTEN`), mit denselben Knackspielen wie sonst. Die Kiste auf dem alten Aquariumsdeckel zieht in die Höhle um (gleiche Nummer), neue kommen ans Ende.
- Ausgang Nr. 15: `DurchgangArt` `filter` (Filterklappe). Werkzeug `kiesel` (glatter Kiesel, klemmt das Filterrad fest). Waffe zum Zumachen `algen` (Algenwerfer, lässt den Filter zuwachsen).
  Farbe Koralle, sofern noch frei, sonst die am besten unterscheidbare. Wer hindurch ist, ist frei wie bei den Wegen im Wildgarten, ohne Gartentor.
- Momo: neue Lage `wartet` zwischen `raus` und `frei`: Sie sitzt rund 8 s auf dem Tisch vor der Klappe, lautlos, ist nicht zu packen und lässt Menschen aufsteigen. Steigt jemand auf, geht es sofort los.

## Wer was baut (gleichzeitig, jede Sitzung NUR ihren Teil)
1. **Regeln Aquarium** („Wildgarten: Regeln“): Kern und Server. Schick ZUERST ein Gerüst hoch, das übersetzt (Typen, Felder, Namen, `fischlage`, `quallenlage`, Leitung), und melde mir den Commit.
2. **Tische und Momo** („Auf Momo reiten“): Kern UND Bild: Momos Glashaus auf MOMOTISCH (VERSATZ bekommt ein `y`), die drei Weltbecken auf BECKENTISCH, Lage `wartet`, Wege hinauf (Tischbeine, dazu
   ein bequemer Weg über Bücher/Futtersäcke/Kiesbeutel), Wegenetze für Bots und Momo, Hand über dem höheren Glas, Tische im Bild, Übung und Filme, die darauf zeigen.
3. **Aquarium im Bild** („Wildgarten: Welt“): das ganze Becken: Glas, Wasserhaut, Kies, Höhle, Riff, Sims, Wrack, Pflanzenwald, Korallen, Filter und Klappe, Licht und Blasen, Kleinfischschwarm, die vier
   Reitfische, Quallen, das Wasser von innen (Farbe, Lichtstrahlen). Ordner `modelle/aquarium/`. Das alte Aquarium entfällt.
4. **Flucht und Waffe** („Wildgarten: Flucht“): Fluchtfilm `filter`, Kiesel und Algenwerfer als Modelle, Aufgabe am Werkfeld zum Zumachen, Filter in beiden Zuständen, Klänge dazu.
5. **Spacarium und Oberfläche** („Wildgarten: Ameisenstadt“): das Spacarium samt Neuronenwesen (Ordner `modelle/spacarium/`), dazu Karte, Minikarte, Zeichen, Farben, Texte de/en, Wegweiser, Tipps.
6. **Figur unter Wasser** („Fluchtfilm mit Momo“): Schwimmhaltungen in alle Richtungen, Luftblase um den Kopf, Festhalten am Fisch, Stromschlag, Ein- und Austauchen, Knopf halten/tippen auf allen
   Steuerungen (Finger, Stick, Tastatur, Controller) mit Zeichen am Knopf, Vorhersage auf dem Gerät, gedämpfter Klang unter Wasser, Klänge (nur CC0 oder selbst gemacht, in den Docs belegt).
7. Die Hauptsitzung macht die Kamera (enge Gänge und im Becken), führt zusammen, prüft und liefert aus.

## Arbeitsweise
- Wie beim Wildgarten: alles deutsch, Kommentare sagen WARUM, keine Personennamen, keine Modellnamen; Spieltexte de und en. Neues in neue Dateien, in vorhandene nur kleine Haken.
- Kern deterministisch, kein `let` auf Modulebene. Bild: nichts in einer Ebene mit etwas anderem (`modelle/flackern.test.ts`), Dreiecksgrenzen in `modelle/haus.test.ts` einhalten: Ein altes iPhone muss es
  zeichnen. Was niemand sieht, wird nicht gezeichnet. Kein Glas, das Sortieren braucht, außer wie bisher in `luft.ts`.
- Handyspiel: hochkant 390x844 zuerst. Sieh dir jedes Bild an und bessere nach, bis es wirklich schön ist. Maßstab sind Momos Terrarium, Wildgarten und Tropfstadt.
- Fehlt dir ein Name aus Teil 1, ergänze ihn genauso im Typ (nur die Zeile), ich führe es zusammen.
- Docs: dein Absatz in `docs/SCHUHKARTON.md` unter „### Aquarium und Spacarium“.
- Nur auf deinen eigenen `claude/…`-Zweig, früh und mehrmals. Kein Pull Request, kein Merge, nie `main` oder `staging`. Der Ordner `auftrag/` kommt nie in einen Commit.
- Prüfe nur Spieltests, die deine Änderung treffen kann, jede Datei einzeln. Den Gesamtlauf mache ich.
- Melde dich kurz bei Zwischenständen, die andere brauchen, und am Ende: Zweig, Commit, was fertig und geprüft ist, was fehlt, welche Haken ich verbinden muss.
