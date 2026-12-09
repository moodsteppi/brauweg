# Kartrennen: Göttingen (09.12.2026)

Vierte Strecke des Stern-Cups (nach Sofies Bauernhof, dem Weihnachtsmarkt und dem Eisberg). Robins Wünsche aus der
Abstimmung:

- **Stadt:** Göttingen, **sonniger Sommertag**. Eine Runde darf bis zu zwei Minuten dauern.
- **Orte:** Markt mit Gänseliesel, Universität (Aula, Sternwarte), Wall, Kiessee. Kirchtürme „muss nicht“
  (die Johanniskirche steht trotzdem am Markt, weil sie dort hingehört).
- **Route:** „von Brauweg 3 bis zum Brauweg Freibad fahren und dann zum Kiessee“, „können ja auch durchs
  Freibad fahren“.
- **Höhepunkt:** Fahrt auf dem Stadtwall: Rampe hinauf, Lindenallee über den Dächern, Sprung zurück in die
  Altstadt.
- **Abkürzung:** durch den Botanischen Garten.
- **Die Zentrale:** „Wäre krass wenn die Jungs das Haus Brauweg 23 erkennen mit Schild Zentrale dran aber
  auch so generiert wie es in echt aussieht“. Korrektur: „links daneben ist eine Garage mit Weg nach hinten
  und vorne ist kein Eingangstor“.

## 1. Strecke (`strecken.ts`, `GOETTINGEN`)

In runden Zahlen gezeichnet und mit `GOE_MASS = 1,3` gestreckt (mit 1,1 fuhr der Bot die Runde in 98 s).
Länge rund 2900, Bot-Runde rund 116 s (`goettingen.test.ts` prüft 105–125 s, keine Rettung).

1. **Brauweg** nach Osten (`platz`, Breite 16). Start vor Brauweg 3, die Zentrale gleich links.
2. **Freibad:** rechts hinein, auf dem Holzsteg (`bruecke`, 0,55 hoch) zwischen Schwimmer- und Sprungbecken
   nach Süden, dann über die Liegewiese.
3. **Kiessee:** am Ufer (`weg`) nach Osten, dann über den langen Steg (`bruecke`, 1,2) quer über die
   Nordbucht.
4. **Wall:** Rampe hinauf (1 → 3,5 → 6,5 → 8), oben die Lindenallee (`garten`, Kies, Hecke 1,6) im weiten
   Bogen nach Nordwesten, dann die **Absprungkante** (`kante`) hinunter in die Weender Straße.
5. **Altstadt:** Weender Straße (`gasse`), Markt im Bogen um das Gänseliesel (Altes Rathaus dahinter),
   Wilhelmsplatz mit der Aula.
6. **Zurück:** Bogen an der Sternwarte vorbei nach Süden in den Brauweg.

**Abkürzung:** vom Wilhelmsplatz quer durch den Botanischen Garten (`garten`, Kies) und mittendurch das
Palmenhaus (`tunnel`). Der Kies bremst (`tempo: 0.8`), darum spart sie nur gut zwei Sekunden.

`seen` sind der Kiessee und beide Becken. Das Wasser liegt bei −0,3, wer vom Steg fällt, holt die Möwe.

## 2. Welt (`buehne/Goettingenwelt.tsx`)

- **Höhenfeld** nach dem Muster von Sofies Hof: Nahe der Fahrbahn folgt der Boden ihr. So entsteht der Wall
  von selbst als grüner Damm (Krone 8, Böschung über den Hangbegrenzer). Becken und See sind Mulden, ab rund
  90 von der Strecke steigen bewaldete Hügel an.
- **Die Zentrale (Brauweg 23):** Tripo-Modell nach Street-View-Vorlage: cremefarbene Villa, drei Geschosse auf
  Sandsteinsockel, ockerfarbene Bogenfenster, rotes Walmdach mit Zwerchgiebel. Davor ein Vorgarten mit
  **durchgehendem grauem Stabzaun ohne Tor**, links die **Garage** (rote Ziegel, graues Tor), zurückgesetzt
  und mit gepflasterter Zufahrt, die am Haus vorbei nach hinten führt. Das Schild **„ZENTRALE / BRAUWEG 23“**
  malt der Code (Tripo kann keine Schrift) und hängt es an die Fassade. Gegenüber der weiße Wohnblock mit
  grünen Türen. Am Start steht ein Straßenschild „Brauweg“.
- **Freibad:** türkise Becken mit Fliesenrand und Bahnleinen im Schwimmerbecken, Sprungturm, Rutsche,
  Umkleidehaus, Kiosk, Eiswagen, Sonnenschirme, Schild „Freibad“.
- **Kiessee:** Tretboote, Ruderboote, Schwäne, Enten, Schilf und Trauerweiden am Ufer, Bootsverleih.
- **Wall:** Linden beidseits der Krone, Heckensaum, Bänke.
- **Altstadt:** Fachwerkhäuser Wand an Wand (wie `zeile` der Marktwelt), Junkernschänke, Cafés auf dem Markt,
  Gänseliesel mit Blumen, Altes Rathaus, Johanniskirche, Doktorwagen.
- **Palmenhaus:** Glasgewölbe aus Code über der Abkürzung, darin Tropenpflanzen. Ringsum Beete mit Kakteen,
  Tropenpflanzen und Blumen.
- **Licht:** `SOMMERTAG` (Glanzlicht.tsx): hohe, weiße Mittagssonne, tiefblauer Himmel, kaum Dunst.
- **Kulisse:** `public/kart/goettingen/kulisse/panorama-1|2.webp` (Dächer, Kirchtürme, bewaldete Hügel mit
  Plesse), aus `bild/pano-1|2.png` oben auf 1983 × 531 beschnitten.

Wiederverwendet: Linde, Trauerweide, Ente, Schilf, Blumenbusch, Hecke (Sofies Hof), Eiche, Blumen, Boot
(Burghof).

## 3. Modelle (Tripo, `public/kart/goettingen/modelle`)

Gemalt mit Codex (Stil: das Übersichtsbild `bild/uebersicht.png`), dann Tripo HD v3.1 mit Textur „detailed“
und PBR, je drei Fassungen (Handy, `_fern`, `_hd`) über `export.sh`. Arbeitsordner (nicht im Repo):
`entwuerfe/kartrennen/goettingen/` mit `liste.txt` (Motive), `auftraege.txt` und `modelle.txt` (Kennungen).

zentrale, villa_rot, villa_hell, garage, wohnblock, haus_fachwerk_a, haus_fachwerk_b, junkernschaenke,
haus_altstadt, haus_eck, altes_rathaus, gaenseliesel, johanniskirche, aula, sternwarte, rutsche, sprungturm,
freibad_kiosk, freibad_haus, sonnenschirm, bootsverleih, tretboot, kastanie, fahrradstaender, bank,
laterne_alt, litfasssaeule, cafe_tisch, doktorwagen, eiswagen, kaktus, tropenpflanze, schwan (33 Stück).
Fehlt ein Modell noch, bleibt sein Platz leer (`useModelle` mit leerem Ersatz).

**Guthaben:** 45 je Modell (30 Modell, 10 Textur, 5 PBR). 33 Modelle ≈ 1.485, dazu die abgebrochene erste
Zentrale (mit Eingangstor, falsch).

**Vorlagen:** Street-View- und Ortsfotos (Brauweg 23, Freibad, Kiessee) dienten nur als Vorlage und liegen
ausschließlich in `entwuerfe/kartrennen/goettingen/vorlagen/`, nie im Repo.

## 4. Cup und Lobby

- `game-kart`: `STRECKEN` und `ZUFALL_STRECKEN` um `goettingen`, `CUPS.stern = ['sofie', 'weihnachtsmarkt',
  'goettingen']`. Der Test fährt alle drei Rennen.
- Lobby-Kachel `public/hub/spielarten/kart-goettingen.webp` (Gänseliesel, 256 px, Profil `wappen`), Ladebild
  `public/kart/laden/goettingen.webp` (1280 × 720), Zeichen 🪿, Texte de/en.
- Robin hat den Stern-Cup auf vier Rennen festgelegt: `['sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen']`,
  im Modul (`CUPS.stern`) und in `POKALE` (`pokal.ts`) gleich. Göttingen kam vor dem Eisberg auf `staging`; der
  Eisberg schiebt sich an Stelle 3.

## 5. Erste Probe im Browser (09.12.) — was dabei auffiel

- **Strecke fehlte in `STRECKEN` (Client).** Die Probe-Seite fiel still auf den Burghof zurück. Wer eine Strecke
  anlegt, trägt sie dort ein; `?strecke=` prüft das nicht.
- **Zentrale zugestellt.** Am geplanten Punkt lag zwischen Hausfront und Straße so viel Platz, dass die
  Villenreihe davor rückte; vom Schild sah man „…ENTR…“ zwischen zwei Nachbarn. Das Haus rückt jetzt bis auf
  einen Vorgarten (`VORGARTEN = 9`) an den Fahrbahnrand, und der Vorgarten ist für die Reihe gesperrt.
- **Markt zugestellt.** Häuserreihen und Füllung liefen vor den Wahrzeichen und füllten den Kurveninnenraum;
  Gänseliesel und Rathaus waren unsichtbar. Wahrzeichen stehen jetzt zuerst, ein Platz um den Brunnen, eine
  Sichtachse zur Fahrbahn und der Raum vor dem Rathaus bleiben frei und sind gepflastert.
- **Pflaster sah aus wie Rasen.** Die Grastextur lag über dem ganzen Gelände; Eckfarben tönen sie nur. Ein
  eigenes Merkmal `gras` je Ecke (1 Wiese, 0,45 Wald am Rand, 0 Pflaster/Kies/Fliesen) entscheidet, wie viel
  Textur ankommt. Dabei fiel auf: Der Stoff wurde übersetzt, bevor die Textur geladen war, und danach nie neu —
  deshalb hängt er an einem `key`.
- **Löcher im Horizont.** Panorama 1 war ab Zeile 262 zugeschnitten wie Panorama 2, sein Horizont liegt im
  Original aber 130 Zeilen höher; an den Stößen sprang die Hügellinie und blendete oben ins Leere aus. Neu ab
  Zeile 130. Außerdem reicht die Strecke 470 aus der Mitte, das Panorama steht 640 weit: Die Gegenseite lag über
  der Sichtweite 1000, deshalb rechnet `Buehne.tsx` für Göttingen `sicht` aus.
- **Schwarzer Gürtel am Weltrand.** Waldfarbe × dunkle Grastextur ergab fast Schwarz vor dem Panorama; der
  Wald ist heller und trägt die Textur nur zur Hälfte.
