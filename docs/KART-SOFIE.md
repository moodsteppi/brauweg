# Sofies Bauernhof – Bauplan

Stand: 08.12.2026. Robins Idee und Vorgaben aus dem Kart-Chat. Ergänzt den Kurzeintrag in `docs/KART-PLAN.md` (Strecke 6).

## 1. Ziel

**Die krasseste Map, die wir haben.** Das sind die Leitlinien:

- **Von Anfang an im richtigen Maßstab:**
  - `KART_MASS` 0,65.
  - Häuser, Ställe und Bäume im Häuserschlucht-Maßstab.
  - Dicht füllen, kein leeres Grün, den Horizont kaschieren (siehe Burghof-Lehren).
- **Neue Streckenführung, nicht nur neue Umgebung.**
  - Bisher sind alle Karten flache Bänder mit derselben Zielkurve auf einen Platz.
  - Hier gibt es drei Höhenebenen. Man fährt in Gebäude hinein und durch sie hindurch.
  - Die Strecke kreuzt sich selbst zweimal (einmal oben, einmal unten).
  - Man landet oben in der Scheune statt unten.
- **Rundenzeit ~90 s** (≈ 2.450 Einheiten, gut 3 Rennminuten für 2 Runden bzw. 4,5 für 3). Danach richtet sich, ob die Runden auf 2 sinken.
- **Bauernhof bleibt Bauernhof.** Der Bezug zu Sofie (studiert Tiermedizin) steckt in den Tieren und in kleinen Details, ohne Uni oder Klinik.
- **Ablauf:**
  - Alles in einem Rutsch abstimmen.
  - Dann bauen, selbst Probe fahren und Robins Screenshots aus dem Notizen-Ordner abarbeiten.

## 2. Höhenebenen

| Ebene | Höhe y | Was liegt dort |
|---|---|---|
| Bachtal | 0–2 | Bach mit Furt, Wassermühle, Ententeich, Schafweide unten |
| Hofebene | 8 | Hofallee, Hofplatz, Ställe, Koppel, Maisfeld, Suhle |
| Heuboden | 14 | Obergeschoss der Bergscheune (Tenne) |
| Silo-Krone | 26 | Oberkante der Silo-Wendel, Förderband-Brücke |

Die Bergscheune steht wie im echten Allgäu mit der Rückseite am Hang. Eine Erdrampe mit Natursteinmauer führt zur Hocheinfahrt im Obergeschoss.

## 3. Die Runde (≈ 2.450 Einheiten, ≈ 90 s)

| # | Abschnitt | s (ca.) | Höhe | Was passiert | Art (Code) |
|---|---|---|---|---|---|
| A | **Hofallee mit Start/Ziel** | 0–190 | 8 | Lange Lindenallee, Start unter dem Holzbogen „Sofies Hof“. Die Gerade zielt auf die Bergscheune. Zuschauer sind Hofleute auf Heuballen. | `weg` (neu: `allee`?) |
| B | **Hofplatz** | 190–330 | 8 | Kopfsteinpflaster, Fachwerk-Bauernhaus links, Hofladen rechts, Rechtskehre um die alte Linde mit Bank. Der Tierarzt-Pick-up steht vor dem Haus. | `platz` |
| C | **Scheunen-Hocheinfahrt** | 330–420 | 8 → 14 | Erdrampe mit Natursteinmauer zum großen Tor oben, Bremsspur-taugliche Steigung. | `rampe` (neu) |
| D | **Heuboden** | 420–520 | 14 | **Innen fahren:** Gang zwischen Heuballen-Stapeln, Lichtstreifen durch die Bretterfugen, Schwalben, Staub im Licht, eine S-Kurve um die Heugabel-Ecke. | `scheune` innen (neu gebaut wie Thronhalle) |
| E | **Heuluke** | 520–545 | 14 → 8 | Pflichtsprung durch die offene Bodenluke hinunter in den Stall. Das Heu fliegt auf. | `kante` |
| F | **Kuhstall-Futtergang** | 545–650 | 8 | Durch den Futtergang, links und rechts Kühe am Fressgitter (Köpfe ragen leicht in den Gang). Kälberboxen am Ende, raus durchs Stalltor. | `stall` (neu, innen) |
| G | **Kälberwiese** | 650–760 | 8 | Kälber-Iglus als Schikane, der Hofhund (Border Collie) rennt am Zaun mit. | `weide` |
| H | **Hühnerhof** | 760–880 | 8 | Enge Zaun-Schikane, Hühnermobil, Gänse-Trupp quert im Takt (Hindernis). | `gasse`-ähnlich mit Zaun |
| I | **Pferdekoppel** | 880–1060 | 8 | Sandweg an der Reitbahn, zwei Cavaletti als Hüpfer-Schanzen, Pferde galoppieren parallel, Hufschmied-Unterstand. | `weg` (Belag `sand`) |
| J | **Maisfeld-Labyrinth** | 1060–1300 | 8 | Hohe Maiswände (5–6 m im Spielmaß), zwei Wege. Der rechte ist enger und spart ~1 s (Nebenweg). Vogelscheuche an der Gabelung. | `mais` (neu) |
| K | **Schweinesuhle** | 1300–1400 | 8 | Kurve mit Matschrand: Wer hineinfährt, rutscht. Schweine suhlen, Ferkel am Trog. | `suhle` (neu, wenig Griff) |
| L | **Silo-Wendel** | 1400–1600 | 8 → 26 | Die Fahrbahn schraubt sich außen um zwei Zwillingssilos hinauf (Drift-Stelle für Lila). | `mauer`-ähnlich, Belag Stahl/Holz |
| M | **Förderband-Brücke** | 1600–1690 | 26 | Gitterbrücke vom Silo quer **über die Hofallee** (Kreuzung 1: oben). Man sieht unten das Startfeld. | `bruecke` |
| N | **Gleitflug** | 1690–1880 | 26 → 2 | Vom Bandende über Obstwiese und Ententeich ins Bachtal. Aufwind über dem Teich. | `gleiter` |
| O | **Bachfurt** | 1880–1990 | 1 | Landung, dann durch die flache Furt (Gischt, etwas langsamer) neben der Wassermühle mit Mühlrad. | `furt` (neu: Wasser flach) |
| P | **Schafhang** | 1990–2250 | 1 → 8 | Serpentinen den Hang hinauf, zwei Haarnadeln. Die Schafherde quert mit Schäferhund (Hindernis), Bienenstöcke am Rand. | `weide` |
| Q | **Obstgarten und Unterführung** | 2250–2450 | 8 | Apfelbaum-Reihe, der Traktor mit Heuanhänger kreuzt im Takt, **unter der Förderband-Brücke durch** (Kreuzung 2: unten). Dann von der Seite in die Allee und ins Ziel. | `weg` |

**Neu gegenüber allen Karten:**

- **Zielkurve:** Man kommt nicht über einen Platz ins Ziel, sondern biegt aus dem Obstgarten seitlich in die Allee ein.
- **Höhe:** drei Ebenen, Landung oben im Gebäude, Fall durch die Luke nach unten.
- **Gebäude:** zwei Innenstrecken (Heuboden, Stall).
- **Kreuzung:** Die Strecke kreuzt sich selbst (Förderband oben, Unterführung unten).

**Abkürzungen** (je ~1 s, schwerer als der Normalweg):

1. Der enge Maisweg (J).
2. Ein Sprung über den Heuballen-Stapel neben der Hocheinfahrt (C), wenn man genau trifft.

## 4. Tiere und Tiermedizin-Bezug

Die Tierarten im Tiermedizin-Studium sind auch Hoftiere. Sie stehen alle auf dem Hof, möglichst viele davon belebt:

- **Rind:** Kuh (gibt es), Kalb in Iglus.
- **Pferd:** Koppel, galoppiert. Dazu ein Pony oder ein Esel.
- **Schwein:** Sau und Ferkel in der Suhle.
- **Schaf und Ziege:** Herde am Hang. Die Ziege steht auf einem Strohballen.
- **Geflügel:** Huhn, Hahn auf dem Misthaufen, Gänse (Hindernis), Enten auf dem Teich.
- **Hund und Katze:** Border Collie (Hofhund und Schäferhund), Hofkatze auf dem Scheunenbalken.
- **Kaninchen:** Stall am Bauernhaus.
- **Bienen:** Bienenstöcke am Schafhang (Bienenkunde ist echtes Tiermedizin-Fach).
- **Alpakas:** kleine Gruppe an der Koppel, beliebt und im Studium vertreten.
- **Fische:** Karpfen im Ententeich (sieht man beim Gleiten).

**Kleine Bezüge ohne Uni:**

- **Sofies Tierarzt-Pick-up** vor dem Bauernhaus: Geländewagen mit Tierarztkoffer auf der Ladefläche. Ein Pfoten-Aufkleber, sonst keine Schrift im Modell; der Text kommt als eigene Tafel.
- **Klauenpflegestand** im Stall, **Hufschmied** an der Koppel, **Viehwaage** am Schweinestall.
- **Stalltafel mit Namen:** Am Futtergang hängt über jedem Platz ein Kreideschild mit einem Kuhnamen. Die Abschnitte bekommen Holzwegweiser („Zum Heuboden“, „Lottes Weide“ …).
- **Hoftor-Bogen** „Sofies Hof“ am Start (Schrift als eigene Tafel, nicht ins Modell gebacken, Regel 5).

## 5. Hindernisse (alle im festen Takt, angekündigt, Treffer = kurzer Dreher)

| Hindernis | Abschnitt | Ankündigung |
|---|---|---|
| Gänse-Trupp quert | H Hühnerhof | Geschnatter, Gänse sammeln sich am Rand |
| Border Collie läuft quer | G / P | Bellen |
| Schafherde quert | P Schafhang | Glöckchen |
| Traktor mit Heuanhänger | Q Obstgarten | Motor, Warnlicht |
| Heuballen rollen | C Rampe (vom Stapel) | Ballen wackelt vorher |
| Kuhkopf am Fressgitter | F Stall | Kopf nur im Rand, nie mitten im Gang |

## 6. Bauweise

- **Neue Welt `hof`** nach dem Muster von `buehne/Bergwelt.tsx` und `Buchtwelt.tsx`, mit drei Schichten:
  - 3D-Modelle nah.
  - Aufsteller und Kulissenring.
  - Gemaltes Panorama: Hügel, Felder, Waldrand, ferne Kirchturmspitze.
- **Gebäude zum Durchfahren** (Bergscheune mit Heuboden, Kuhstall): Sie werden aus Kacheln gebaut wie die Thronhalle (Wände, Balkenjoche, Bretterdach mit Lichtfugen). Tripo-Modelle sind geschlossene Hüllen, durch die man nicht fahren kann. Tripo liefert dafür die Ausstattung innen (Heuballen, Fressgitter, Kühe, Boxen) und die Fassaden-Anbauten.
- **Neue Abschnittsarten:**
  - `rampe`: Erdrampe mit Mauer.
  - `stall`: Innenraum mit niedriger Decke.
  - `mais`: Maiswände statt Bande.
  - `suhle`: Griff wie Eis, Matsch-Partikel.
  - `furt`: Wasser flach, Gischt, Tempo 0,85.
- **Kreuzungen** über `lageAuf` (sucht in der Nähe, das kann es schon). Die Förderband-Brücke braucht Pfeiler, die die Allee nicht blockieren.
- **Tiere mit Bewegung:** Tripo rig und retarget für Pferd (Galopp), Hund (Rennen), Gans (Watscheln), Schaf (Laufen), Huhn (Flattern) und Kuh (Kauen, Kopf). Die übrigen Tiere stehen mit leichtem Wippen.
- **Fassungen:** Jedes Modell in drei Fassungen wie der Fels-Bausatz: Handy (3–8k Dreiecke), `_fern`, `_hd` (nur Stufe ultra, nicht in die iOS-App).

## 7. Bestellliste Tripo

Kosten je Modell: Schätzung 50–80 Credits (HD, detailliert, 4K-Textur). **Die erste Bestellung misst den echten Preis**, dann wird die Liste darauf skaliert. **Gemessen am 09.12.2026** (Tripo-Verbrauchsübersicht, Weihnachtsmarkt-Aufträge HD v3.1): 45 Credits je Modell, aufgeteilt in Modell 30, Textur „detailed“ 10 und PBR 5. Ohne PBR sind es 40. Abgelehnte Aufträge (`concurrency_limit`) kosten nichts.

**Gebäude und große Teile (12):**

1. Bauernhaus Fachwerk
2. Hofladen
3. Bergscheune als Außenhülle für die Fernsicht
4. Zwillingssilos
5. Wassermühle mit Rad
6. Hühnermobil
7. Pferdestall bzw. Unterstand
8. Kälber-Iglu
9. Bienenstock-Reihe
10. Hoftor-Bogen
11. Förderband-Gerüst
12. Hufschmied-Unterstand

**Fahrzeuge (3):**

1. Traktor
2. Heuanhänger
3. Tierarzt-Pick-up

**Requisiten (18):**

1. Heuballen rund
2. Heuballen eckig (Stapel)
3. Milchkannen
4. Futtertrog
5. Tränke
6. Cavaletti
7. Vogelscheuche
8. Schubkarre
9. Brunnen
10. Misthaufen
11. Holzwegweiser
12. Kreidetafel
13. Fressgitter-Stück
14. Klauenpflegestand
15. Viehwaage
16. Kaninchenstall
17. Kürbis-Haufen
18. Gemüsebeet

**Pflanzen (6):**

1. Linde
2. Apfelbaum
3. Maisreihe
4. Sonnenblumen-Reihe
5. Hecke mit Feldsteinen
6. Schilf am Teich

**Tiere (16):**

1. Kalb
2. Pferd
3. Pony oder Esel
4. Sau
5. Ferkel
6. Schaf
7. Ziege
8. Huhn
9. Hahn
10. Gans
11. Ente
12. Border Collie
13. Katze
14. Kaninchen
15. Alpaka
16. Karpfen

Die Kuh gibt es schon und wird nur neu geriggt.

**Summe:** 55 Modelle × ~65 = **~3.600 Credits**. Dazu **Riggen und Bewegungen** für 6 Tiere, **~500**.

**Mitgeben zum Nachbestellen:** **1.500 Credits**. Damit lässt sich bestellen, wenn beim Probefahren etwas fehlt oder ein Modell misslingt; jede Nachbestellung steht im PR-Text.

**Gesamtrahmen ≈ 5.600 von 7.800**, ~2.200 bleiben unangetastet.

## 8. Demobilder (codex) zum Abstimmen vor dem Bau

Sieben Bilder im Stil der bisherigen Konzeptbilder (gemalter 3D-Cartoon-Look, der Bro im Holzkart), Ablage `D:/Claude/entwuerfe/kartrennen/sofie/`:

1. Übersicht von oben schräg: die ganze Runde, Ebenen und Kreuzungen sichtbar.
2. Start in der Hofallee unter dem Bogen, Blick auf die Bergscheune.
3. Hocheinfahrt und Heuboden innen.
4. Kuhstall-Futtergang nach dem Sprung durch die Luke.
5. Pferdekoppel mit Cavaletti und Alpakas.
6. Silo-Wendel und Blick von oben über Förderband und Teich.
7. Bachfurt mit Wassermühle und Schafhang.

**Robin hat den Look am 08.12.2026 abgenommen („Ja, passt“).** Die Bilder liegen unter `D:/Claude/entwuerfe/kartrennen/sofie/` (JPG), die Originale unter `roh/sofie-*.png`, und sind die Vorlage für Tripo-Bestellungen, Panorama und Rundgang. Der Look ist wärmer und voller als bei den bisherigen Karten: goldenes Nachmittagslicht, Blumenkästen überall, Laternen, Wimpel.

## 9. Reihenfolge beim Bau

1. **Streckenverlauf mit Platzhaltern:** alle Abschnitte, Höhen, Kreuzungen, Innenräume als Kachelbau. Selbst Probe fahren (Rundenzeit messen, Ziel 85–95 s), Bot-Linie prüfen.
2. **Tripo:** erst 2 Modelle zum Preis- und Maßstabstest, dann die ganze Liste, Fassungen erzeugen.
3. **Bestücken und dicht machen:** Zonen füllen, Panorama, Kulissenring.
4. **Hindernisse und belebte Tiere.**
5. **Rundgang mit Bildern an allen Abschnitten** und Robins Screenshot-Runde.
6. **Spielart `kart.sofie`, Streckenbild, BroRemote-Liste, i18n.**

## 10. Offen für Robin

- **Echte Tiernamen** von Sofie (Haustiere, Lieblingstiere) für Stalltafeln und Wegweiser?
- **Tageszeit:** sonniger Spätsommer-Nachmittag als Standard, Abend später als Variante wie beim Burghof?
- **Runden:** bei 90 s je Runde 2 statt 3?

## 11. Stand des Baus (08.12.2026, abends)

- **Freigeschaltet** als Spielart `kart.sofie` (Modul `game-kart`: `STRECKEN` und Zufall, noch in keinem Cup), Texte de/en, Zeichen 🐄 in der Streckenwahl. BroRemote-Kart kennt die Karte noch nicht: Die Lobby schickt dort `karte` als Rest durch 4 (`BROREMOTE_STRECKEN`), eine fünfte Karte braucht auch den Raum.
- **Modelle:** 74 Tripo-Modelle (HD, v3.1) unter `public/kart/hof/modelle/`, je drei Fassungen wie der Fels-Bausatz (Handy 1024er-Textur, `_fern` 1500 Dreiecke, `_hd` nur Stufe ultra). Werkstatt mit Vorlagen, Rohdateien und Ansichten: `D:/Claude/entwuerfe/kartrennen/tripo/hof/` (`auftraege.txt`, `modelle.txt`, `export3.sh`). Bergscheune und Kuhstall baut der Code aus Kästen (Tripo-Hüllen kann man nicht durchfahren).
- **Platzierung** in `buehne/Hofwelt.tsx`: Fußballplatz mit Flutlicht, Bänken und Anzeigetafel; Pferde, Ponys, Esel und Cavaletti in der Koppel, Kälberiglus, liegende Kühe und Alpakas auf der Innenweide, Schafe mit Lämmern und Ziegen am Hang, Sau mit Ferkeln am Misthaufen, Hühner mit Küken und Hahn an den Hühnermobilen, Gänse und Enten am Teich, Schilf am Ufer, Holzzaun mit Gattern an allen Weidestrecken, Hecken im Obstgarten, Storchennest auf dem Wohnhaus.
- **Durchfahrten geprüft** (Strahltest entlang Haupt- und Nebenweg: waagrechte Strahlen auf 0,7 und 1,6 m Höhe nach vorn und quer bis zur Fahrbahnkante): Im Fahrraum stehen nur noch Karts und Item-Würfel. Dafür ist die Bergscheune 38 statt 34 breit, die Rampe kommt mittig durch die Hocheinfahrt, und die Remise liegt im Süden der Scheune, damit die Dammmauer der Rampe nicht in ihr steht. Bot-Rennen: 91–98 s je Runde, keine Rettung.
- **Offen:** eigenes Panorama (noch das des Burghofs), Tiere mit Bewegung (rig/retarget), Ball als rollendes Hindernis (Idee), `ladeliste.json` nach jedem neuen Modell neu aufnehmen.

## 12. Tiere und Wiesen nachgezogen (08.12.2026, spät)

Robin hat vor der Abnahme „erst nachziehen“ gewählt: Aus dem Kart waren kaum Tiere zu sehen, und mehrere Wiesen waren leer.

- **Herden direkt hinter den Weidezäunen.** Die Zäune stehen bei halb+5, die Tiere bei halb+8 bis +13. Jede Gruppe ist eine Tierart. Auf der Ostweide stehen Kühe und Kälber (s 505–600), danach Pferde, Ponys, Esel und Alpakas (600–685). Auf der Westweide stehen Schafe, Lämmer, Ziegen und Gänse (1600–1925). An der Hofallee laufen Hühner hinter den Linden.
- **Tiere größer.** Die Herdentiere sind rund ein Drittel größer als die Tiere weiter draußen, denn im ersten Bildblatt waren Pferde aus dem Kart nur 20 Pixel hoch.
- **Bewegung.** `Kachelschar` hat den neuen Schalter `lebendig` mit drei Arten: `grasen` (langsames Nicken und Drehen), `picken` (schnelles Nicken bei Geflügel) und `huepfen` (Ferkel, Kaninchen). Dazu kommt ein kaum sichtbares Atmen. Es bewegen sich nur Kacheln innerhalb von 90 der Kamera; ferne Kacheln und die leichte Fassung stehen still. Welches Tier wie lebt, steht in `LEBENDIG` in `Hofwelt.tsx`.
- **Wiesen.** Auf die Innenwiese und den Westhang kommen mehr Blumenbüsche und Rundballen, außerdem Feldgehölze und Ballenreihen. Neu ist ein **Lückenfüller**: Er sucht entlang der Strecke Stellen in halb+12 bis +45, an denen im Umkreis von 7 noch nichts steht, und setzt dort eine Gruppe. Das geschieht vor dem Wald, damit der die Lücken nicht schon besetzt.
- **Cup.** Sofie ist die erste Strecke des **zweiten Cups**. In `CUPS` kommt er erst, wenn er vier Strecken hat. Sein Name ist noch offen.

Noch offen: Die Schanzen sind keine Cavaletti. Sofie fehlt in BroRemote, und ein eigener Kulissenring fehlt auch. Sofies echte Tiernamen stehen noch aus.

## 13. Feinschliff nach Robins Probefahrt (08.12.2026, nachts)

Robin war nach der Probefahrt insgesamt zufrieden: Die Strecke ist abwechslungsreich, und vom Maislabyrinth über die Silos bis zum Ziel passt alles. Bemängelt hat er vier Stellen.

- **Hinter dem Stall und den Koppeln war es zu leer.** Im Osten bei x = 392 und hinter dem Stall bei z = −250 steht jetzt ein Grenzzaun aus Holz mit Gattern. Dahinter liegen Nachbarweiden mit Kühen und Pferden, außerdem Feldgehölze, Ballenreihen und Schober (`gruppe(…, weide)`). Der Lückenfüller teilt sich jetzt diese Gruppen-Funktion.
- **Gabelung und Zusammenführung waren „aus vielen Winkeln komisch“.**
  - Neben dem Rampendamm zog das 4er-Raster das Gelände auf Rampenhöhe hoch. Die Schrägen ragten als braune Dreiecke durch die Mauer zum Nebenweg. Jetzt liegt das Gelände auf der Mauerseite unten. Den Streifen zwischen Fahrbahn und Mauer deckt eine Dammkrone, und die Mauer hat eine Krone.
  - Dasselbe galt neben dem Heuboden am Remisentor.
  - Die Fallkante an der Luke wurde als graue Rutsche mit Kiesstreifen auf dem Stallboden gezeichnet. Die Karts fliegen dort ohnehin, das ist im Botlauf geprüft, deshalb hat `kante` jetzt kein Fahrbahnband mehr (`Strassenbau.tsx`).
- **Innen keine Einrichtung.**
  - Heuboden: echte Ballenmodelle statt gelber Kästen. Dahinter stehen Ballenstapel, ein alter Traktor, Wagen, Fässer, Kisten und Holz.
  - Remise: Traktor, Heuwagen und Gerät.
  - Kuhstall: Kühe und Kälber liegen schräg hinter dem Fressgitter, dazu Einstreu bis zur Wand, wo vorher Gras durchschien.
  - Jedes Stockwerk hat eine eigene Belegung, weil die Ballen oben sonst die Remise blockiert hätten.
- **Fußballplatz.** Er hat jetzt eine eigene Rasenfläche auf einer Leinwand: zwölf Mähstreifen, Halm- und Kleeflecken, abgespielte Torräume und alle Linien im Maßstab 0,59. Die Fahrbahn ist ausgeschnitten (Alpha 0 + `alphaTest`), sonst lag die Fläche über ihr.
- **Sprung im Erdgeschoss.** Nach dem 6-m-Sturz an der Luke schwang die Spline im Stall bis auf 7,56 durch, der Nebenweg kommt aber auf 8,0 herein. Wer unten durch die Remise fuhr, fiel deshalb beim Wechsel auf die Hauptbahn und „landete“. Jetzt bleibt ein `scheune`-Abschnitt zwischen zwei gleich hohen Stützen eben (`taste` in `strecke.ts`), und der Stallboden liegt durchgehend auf 8,0.

## 14. Wandschmuck und Schilder (08.12.2026, nachts)

Robin wollte nach der Probefahrt Leben an den Wänden: „ein Schild oder noch irgendwas, was da hängt“.

- **Sechs Tripo-Wandteile** (`public/kart/hof/modelle`, je Handy/`_fern`/`_hd`, 6000/1500/25000 Dreiecke): Wagenrad, Wandlaterne, Werkzeugbrett, Kummet-Tafel, Blumenkasten und Erntekranz.
  - Die Vorlagen hat codex gemalt (`entwuerfe/kartrennen/tripo/hof/p`, „flat back side as it would hang on a wall“). Alle haben die Front wie üblich bei Drehung -90.
  - Den Kranz hat Tripo um 20° schief geliefert. Er wurde vor dem Export in Blender um die Tiefenachse gerade gedreht (`kranz-roh.glb` ist die gerade Fassung, die schiefe liegt daneben).
- **Aufhängen** (`aufstellung`, Block „Wandschmuck“): Jedes Teil zeigt mit der Front in die Wandnormale. Der Mittelpunkt sitzt eine halbe Modelltiefe vor der Wandfläche (`WAND_DICKE`).
  - Die Teile hängen reihum: an beiden Heubodenwänden über der Ballenbande alle 6,5, in der Remise Laternen und Werkzeug, in der Stallgasse über den Kühen.
  - Außen hängen Laternen neben dem Remisentor sowie Blumenkästen und Räder an der Südwand zum Hofplatz.
  - Die Größen sind gut anderthalbfach: In Wagenradgröße wirkten sie aus dem Kart wie Briefmarken.
- **Schilder** (`Schilder`, `public/kart/hof/schilder/*.webp`): „Sofies Hof“ steht groß im Westgiebel über der Hocheinfahrt, „Frische Milch“ über dem Remisentor und in der Stallgasse, „Tierarztpraxis“ ebenfalls im Stall.
  - Die Schrift ist gemalt und wurde freigestellt; sie liegt als Fläche mit `alphaTest` dicht vor der Wand. In einem Tripo-Modell würde Schrift zu Krakeln.
  - Das Milchschild hing zuerst neben dem Remisentor auf der Rampenseite, dort hat es die Dammmauer verdeckt.

## 15. Cavaletti und Reitbahn (09.12.2026)

Robin hatte die „eigene Schanze“ noch nicht gesehen, und an einer Stelle wurde der Boden „gelblich“ und war leer.

- **Cavaletti.** Auf Sofies Hof (`welt === 'hof'`) zeichnet `Strassenbau.tsx` die Schanzen als Sandwall. Auf der Absprungkante liegt eine rot-weiße Stange auf zwei Holzkreuzen, die seitlich über den Wall hinausstehen. Daneben liegen je zwei Rundballen. Die Stange liegt auf der Kante, nicht darüber: Das Kart hebt sichtbar über sie ab und fährt nie hindurch. Die Physik ist unverändert (`schanzenMass`).
- **Koppel.**
  - Der Sandweg lief links und rechts in 9 breite Sandstreifen aus. Jetzt ist der Sandsaum nur noch 3,5 breit, dahinter beginnt die Wiese.
  - Am Weg stehen Holzzäune (`strand` zählt wie `weide`), dahinter Pferde, Ponys und Esel (`herde(680, 830, …, 'strand')`).
  - Innen in der Kurve liegt die **Reitbahn** (`REITBAHN` in `Hofwelt.tsx`): Sandviereck mit Zaun und Gattern, acht Hindernisse in zwei Reihen, Pferde und Ponys, Tränke, Trog, Eckfahnen, eine Tribüne als Richterstand und Heustapel.
  - Die Bahnfläche wird danach als belegt gemerkt, damit Herden und Lückenfüller nicht hineinstreuen. Der Heuschober bei (280, 20) ist dafür entfallen.
