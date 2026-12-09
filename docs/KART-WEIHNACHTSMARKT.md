# Weihnachtsmarkt – Bauplan und Stand

Zweite Strecke von Pokal Zwei (nach Sofies Bauernhof), gebaut am 09.12.2026.
Kennung `weihnachtsmarkt`, Welt `markt`, Plan in
`packages/client/src/minispiele/kart/strecken.ts`, Welt in
`buehne/Marktwelt.tsx`, Prüfung in `weihnachtsmarkt.test.ts`.

## 1. Robins Wahl (Abstimmung 09.12.2026)

- Verschneite Altstadt bei Abendlicht (blaue Stunde, warme Fenster).
- Durchfahrt durch eine **riesige, sich drehende Weihnachtspyramide**, deren
  Stockwerke sich mitdrehen.
- **Lebkuchenhaus-Tunnel**.
- **Zugefrorener Marktplatz** als Rutschfläche.
- **Gassen mit Glühweinbuden**.
- **Abkürzung über die Dächer**.
- Rundenzeit wie bei Sofie, 80–90 s.
- Dicht bebaut wie eine Häuserschlucht: kein leeres Grün, Horizont
  kaschiert, Häuserreihen lückenlos mit Eck- und Endhäusern.

## 2. Die Runde (Bot ≈ 85 s, drei Runden)

Der Plan ist in Rohmaßen gezeichnet und mit `WM_MASS = 1,4` gestreckt:
ungestreckt fuhr der Bot die Runde in 60 s.

1. **Start** auf dem Kirchplatz, Marktgasse nach Norden.
2. **Pyramidenplatz:** Die Fahrbahn führt mitten durch die Pyramide (Radius 15,
   feste Pfosten außerhalb der Fahrbahn, vier drehende Stockwerke darüber).
3. **Glühweingasse** (Gasse, Breite 13) nach Osten, Buden dicht an dicht.
4. **Lebkuchenhaus-Tunnel** nach Süden. Darüber endet die Abkürzung.
5. **Eisplatz** (Abschnittsart `eis`, Breite 24) um den großen Christbaum:
   Die Fahrt folgt der Nase nur träge (`griffVon` = 0,28).
6. **Rathausplatz**, dann durch das **Stadttor** (Tunnel).
7. **Untere Gasse** mit Fässern im Takt und parkenden Kisten/Fässern.
8. **Kirchplatz** mit Schanze, zurück zum Start.

**Abkürzung über die Dächer** (Nebenweg): zweigt in der Glühweingasse ab,
eine Holzrampe hinauf auf den First des Lebkuchenhauses (`DACHSTEG` = 11),
über das Dach und hinunter mitten auf den Eisplatz. Gemessen ist sie knapp
schneller als die Hauptspur, aber riskanter: Wer von der Rampe fällt, landet
in der Gasse.

## 3. Was neu ist

- **Abschnittsart `eis`** (`strecke.ts`): Belag `eis`, `griffVon()` liefert
  den Griff je Art. `physik.ts` nimmt ihn in einer Zeile mal (nur am Boden,
  nicht im Gleiter). Wände wie üblich.
- **Welt `markt`** (`Marktwelt.tsx`): Schneeboden, Eisfläche als Vieleck aus
  `EISPLATZ`, Lebkuchenhaus (Wände, Giebel, Schneedach mit Zuckerdrops), das
  Stadttor, die Pyramide (eigene Geometrie, die Figuren als Tripo-Modelle in
  den drehenden Stockwerken), Lichterketten quer über Gassen und Plätze,
  Schneefall um die Kamera, dazu die Aufstellung: Häuserzeilen mit Eck- und
  Endhäusern, zweite Reihe dahinter, Dachlandschaft bis 110 von der Fahrbahn,
  Buden, Laternen, Krippe, Karussell, Schwibbogen über der Fahrbahn.
- **Stimmung `WINTERABEND`** (`Glanzlicht.tsx`) und eigenes Panorama
  (`public/kart/markt/kulisse/panorama-1|2.webp`: Schloss, Stadtmauer,
  verschneite Hügel, Dachband unten).
- **Abendlicht:** Fenster leuchten auch bei Rathaus, Kirche, Stadttor,
  Karussell, Krippe, Christbaum, Kerze, Stern, Lichterkette und Schwibbogen.

## 4. Modelle (Tripo, 09.12.2026)

39 Modelle, gemalt mit codex (Vorlage: Konzeptbild
`entwuerfe/kartrennen/roh/markt-1-uebersicht.png`), modelliert mit
`tripo_image_to_model` (hd, v3.1, Textur `detailed`), exportiert mit
`entwuerfe/kartrennen/tripo/markt/export3.sh` in drei Fassungen (Handy,
`_fern`, `_hd`). Liste und Prompts: `entwuerfe/kartrennen/tripo/markt/`
(`liste.txt`, `auftraege.txt`, `modelle.txt`).

Größen: Handy 150–630 kB, `_fern` 95–185 kB, `_hd` 0,44–1,9 MB je Modell.
Der Christbaum hat keine `_fern`-Fassung (einzeln, von überall zu sehen —
die Fernfassung wirkte wie zerknülltes Papier). Ladeliste: 111 Dateien je
Stufe, Handy rund 35 MB (Sofie 56 MB).

**Falle:** Tripo liefert die GLB seit Dezember mit
`EXT_meshopt_compression`, das Blenders Importer nicht kennt.
`export3.sh` entpackt darum vorher mit `tripo/skripte/entpacken.mjs`.

**Falle:** codex-Bilder nie als „neuestes Bild“ einsammeln, wenn andere
Sitzungen parallel malen — einmal landete ein Fisch-Kart als Pyramide.
`markt/malen-sid.sh` sucht das Bild über die codex-Sitzungskennung.

## 5. Bilder

- Spielart: `public/hub/spielarten/kart-weihnachtsmarkt.webp` (Original
  `roh/markt-spielart.png`).
- Ladebild: `public/kart/laden/weihnachtsmarkt.webp` (Original
  `roh/laden-weihnachtsmarkt.png`).
- Panorama: `roh/pano-markt-1|2.png`, oben auf 1983 × 531 beschnitten.

## 6. Pokal Zwei

`CUP_ZWEI = ['sofie', 'weihnachtsmarkt']` steht in `game-kart/src/partie.ts`,
kommt aber erst mit der vierten Strecke nach `CUPS` (Robins Regel: kein Pokal
unter vier Strecken). BroRemote kennt die Strecke wie Sofie noch nicht.

**Falle:** Punktwolken (`PointsMaterial`) ohne `map` zeichnet WebGL als
Quadrate — die Lichterketten hingen in der ersten Probe als helle Kästen über
der Gasse. Lichterketten und Schnee nehmen darum `rundVerlauf` aus
`Abendlicht.tsx`.

**Eisplatz:** rund 190 × 220 m, die Strecke streift nur die Ostseite. Der
Rest ist ein Budendorf (Buden zum Christbaum gedreht, Tannen, Schneemänner,
Stehtische) mit 7 m Abstand zur Fahrbahn. Das Lebkuchenhaus hat innen eine
Decke in Traufhöhe; ohne sie las sich die weiße Dachunterseite wie Himmel.

## 7. Offen

- Bewegte Schlittschuhläufer auf dem Eis, Rentiere mit Bewegung.
- Ein eigenes Hindernis für den Eisplatz (z. B. rutschender Schneemann).
