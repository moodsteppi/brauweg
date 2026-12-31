# Göttingen Raid: aufgewertete Häuser um den Brauweg 16

Gemeinsame Regeln für alle, die an `packages/client/raid/client/hausdetail/` arbeiten. Was hier steht, gilt für alle Teile.
Wer etwas Gemeinsames festlegt oder ändert, trägt es hier ein, **bevor** er es baut.

## Ziel

Alle normalen Häuser im Umkreis von 500 m um den Brauweg 16 (`gebiet.ts`) bekommen Fassaden mit echter Oberflächentiefe, plastische
Fenster, richtige Haustüren mit Animation und die Anbauten, die ein Haus glaubhaft machen. Stimmung: Göttingen im Sommer, verlassene
Stadt, realistisch, leicht verwittert. Kein Comic, keine bunten Akzente. Alle Teile sollen aussehen, als kämen sie aus einer Hand.

## Aufteilung

| Teil | Dateien | Aufgabe |
| --- | --- | --- |
| wand | `wand.ts`, `werkzeug/hausdetail_texturen.py`, `packages/client/public/raid/hausdetail/` | Oberflächen: Putz, Backstein, Naturstein, Holz, Beton, Metall mit Normalen, Rauheit, Verwitterung |
| fenster | `fenster.ts` (Shader), `fensterteile.ts` (Geometrie) | Glas mit Spiegelung und Raum dahinter, Vorhänge, plastische Rahmen, Fensterbänke, Läden, Rollladenkästen |
| tueren | `tueren.ts`, `tuerform.ts` | Türblätter mit Beschlägen, Animation, Klang, Zargen, Oberlicht, Stufen; auch für die aufgemalten Türen |
| anbauten | `anbauten.ts` | Fallrohre, Dachrinnen, Hausnummern, Klingeln, Briefkästen, Leuchten, Vordächer, Balkone, Kellerfenster, Lüftungsgitter |
| Gerüst | alles andere (`stadt.ts`, `haupt.ts`, `index.ts`, `raster.ts`, `bauer.ts`, `nahfeld.ts`, `stil.ts`, `shader.ts`, `gebiet.ts`, `klang.ts`) | Einhängepunkte, Raster, Bauer, Nahfeld |

## Gemeinsame Regeln

1. **Lage nur aus `raster.ts`** (`oeffnungen`, `abschnitte`, `geschossHoehe`, `wandPunkt`, `aufWand`, `wand.tueren`). Geprüft: Das Raster
   sitzt genau auf den gemalten Fenstern (`?detailraster` zeigt es). Der Zufall je Haus kommt aus `s` (Stil-Samen des Abschnitts) über
   `fract(s * k)` oder `h21`, nie aus `Math.random`: Online müssen alle dasselbe sehen.
2. **Feste Geometrie nur über `wand(w, b)`** mit dem gemeinsamen `Bauer`. Kein eigenes Mesh, kein eigenes Material. Ausnahme: Türblätter.
3. **Farben sind linear** wie im Shader, gemeinsame stehen in `stil.ts`.
4. **Tiefen:** Wandfläche a = 0. Fensterglas −0,16 m, Türblatt −0,10 m. Die Wand ist eine Fläche ohne Dicke und hat nur an echten Haustüren
   ein Loch. Geometrie hinter a = 0 ist deshalb verdeckt, Fenstertiefe entsteht im Shader.
5. **Vorsprünge:** Fensterbank höchstens 0,14 m, Läden 0,05 m, Rohre 0,12 m, Vordach 1,0 m, Balkon 1,3 m. Unter 2,3 m Höhe nichts, was
   weiter als 0,25 m vorsteht. Es gibt dafür keine Kollision.
6. **Freihalten:** vor jeder Haustür Breite + 0,5 m je Seite bis 2,8 m Höhe gehört dem Teil `tueren`. Je Öffnung gehört der Streifen
   0,3 m rundum dem Teil `fenster` (bei Läden zusätzlich deren Breite).
7. **Leistung (PC):** alle Teile zusammen im Schnitt höchstens 25 Dreiecke je Quadratmeter Wand, kein Bauen über 4 ms je Feld. Shader: höchstens vier
   zusätzliche Texturzugriffe je Teil, Detail ab etwa 60 m ausblenden (kein Flimmern in der Ferne). Schleifen klein halten: Der
   Windows-Übersetzer rollt sie aus.
8. **Deutsch** in Bezeichnern und Kommentaren. Kommentare erklären das Warum.
9. Beweglich sind nur Türen. Kein Teil ändert Kollision oder Spielregeln.

## Schnittstellen

- `Teil` und `TeilUmfeld` in `index.ts`; `wand(w, b)` läuft einmal je Wand, sobald sie in die Nähe kommt (95 m, Handy 45 m).
- Shader-Stücke laufen im Fassaden-Shader (`stadt.ts`, `fassadenMaterial`, Zweig `detail`):
  - `FENSTER_STUECK` am Ende des Fensterblocks. Sichtbar sind u. a. `ru rv b hh sohle iu stock s ft drin rahmen bank laibung laeden unten
    laden tuerHier spalte rahmenF putz parU parV modern block bodentief` und `u v L`.
  - `WAND_STUECK` ganz am Ende. Es liest `dMat` und verändert `farbe`, `rau`, `dN`.
  - `dMat`: 0 keiner (Plakat, Stoff), 1 Putz, 2 Backstein, 3 Naturstein, 4 Holz, 5 Beton/Platte, 6 Metall, 10 Glas, 11 Fensterrahmen.
  - `dN` = Normale im Wandsystem (x längs u, y hoch, z nach außen). `fenster` setzt sie bei 10/11, `wand` bei 1–6.
  - Funktionsnamen im Kopf beginnen mit `wd` (Wand) oder `fe` (Fenster), Uniforms mit `uWd`/`tWd` bzw. `uFe`/`tFe`.
- Die Umgebungskarte ist sehr schwach (`environmentIntensity` 0,06): Spiegelungen im Glas selbst rechnen (Himmelsfarbe, Fresnel) und
  über `farbe`/`leuchten` ausgeben, bei Nacht mit `uNacht` abdunkeln.

## Prüfen

- Im Browser: `?ohnedetail` zeigt den alten Stand, `?detailohne=wand,fenster,tueren,anbauten` schaltet einzelne Teile ab, `?detailraster`
  zeichnet das Fensterraster als Rahmen (rot = Fenster, blau = Schaufenster und gemalte Türen), `?shaderpruefen` meldet Shader-Fehler.
- Gemessen am 22.12.2026 über alle 8.187 Wände im Gebiet (305.000 m²): Türen 6,4, Fenster 3,6, Anbauten 5,1 Dreiecke je m². Bildzeit im Umfeld
  des Brauwegs bei 1080p auf dem Mac 27 auf 30 ms (Mittelwert beim Gang durch die Straßen), Zeichenaufrufe 450 auf 535.

## Verbindliche Entscheidungen

- **Gebiet:** Mitte und Umkreis stehen in `gebiet.ts`. Größerer Umkreis = mehr Häuser, sonst ist nichts zu tun.
- **Handy:** kein Detail-Shader, nur Geometrie bis 45 m.
- **Gemalt und gebaut:** Bis 88 m nimmt der Shader gemalte Läden, Bankenden und Bogenverdachungen weg, weil dort die Geometrie steht. Wer den
  Radius in `nahfeld.ts` (95 m) senkt, muss die 88 in `fenster.ts` mitziehen. Wer im Fensterblock von `stadt.ts` Maße ändert, muss `wdRelief` in
  `wand.ts` mitziehen; wer die Plakatregel (`fract(s*59.1) < 0.14`) ändert, `Lage` in `anbauten.ts`.
- **Schlagschatten im Shader:** `dN -= S * max(dot(dN, S), 0.0) * schatten` mit der Sonne im Wandsystem. Das nimmt nur das direkte Licht weg,
  im Baumschatten wird nichts doppelt dunkel. `dN` nie überschreiben, nur stören.
- **Glas in der Geometrie:** `metall = 2` im `Bauer`. Eigene Materialien hängen sich mit `teilShader(sh)` an.
- **Türen:** rein optisch, Kollision und Kugeln bleiben wie vorher (Kugeln gehen durch ein geschlossenes Blatt). Sie öffnen, bevor man ankommt.
- **Hausnummern** sind bis auf Brauweg 16 erfunden.

## Offen

- Übersetzungszeit der Detail-Shader unter Windows/D3D11 ist nicht gemessen.
- Bei Sonne von hinten haben Oberseiten knapp vor der Wand einen dünnen Lichtsaum (Schatten-`normalBias` 0,6 m).
- Sichtbacksteinfassaden kommen im Gebiet nicht vor, dieser Zweig ist nur in den Abplatzungen zu sehen.
- Von innen ist neben manchen Türen noch das gemalte Fenster zu sehen (Innenmaterial in `stadt.ts`, war vorher schon so).
- Die Häuser 985 und 578 haben eine Trennwand in der Ladentür, dort öffnet nur ein Flügel.
