# Bilder und Modelle für Brosiedler — Bestellung und Lieferung

Bestellung nach `CLAUDE.md`, Regel 5. Gehört zu `docs/BROSIEDLER-PLAN.md` und
`docs/BROSIEDLER-UMSETZUNG.md` (Vertrag: Gebäude-Ids, Feldgrößen, Ordner).
Erzeugt in der Nacht 28./29.11.2026 auf dem Mood-XPS, alles lokal und
kostenlos: Bilder mit `codex exec` (ChatGPT-Bildmodell), Modelle mit TripoSG,
TripoSR und Blender auf der RTX 3070 (Strecke aus `docs/ASSETS-GOLF-NEU.md`
auf `origin/golf-neu`, Abschnitt 8).

**Planwechsel in derselben Nacht:** Bestellt waren zuerst gemalte Gebäude aus
vier Blickrichtungen (r = 0..3). Um 1:40 Uhr hat Robin auf echte 3D-Modelle
umgestellt (`BROSIEDLER-UMSETZUNG.md`, Abschnitt „Neu am 29.11.2026“). Seitdem
gilt:

- Von jedem Gebäude und Schiff gibt es **ein** Konzeptbild (r = 0). Daraus
  entsteht das Modell. Das Bild wird außerdem als Sprite ausgeliefert, etwa für
  die Bauleiste.
- Die Ansichten r = 1..3 werden **nicht** mehr erzeugt. Sechs Gebäude hatten
  sie schon, die liegen nur im Archiv (Abschnitt 6).

---

## 1. Was für alle Bilder gilt

**Stil:** wie die sechs freigegebenen Probe-Gebäude
(`public/brosiedler/probe/geb/`). Ein polierter, stilisierter 3D-Render mit
warmem, handgemaltem Anstrich, wie ein gemütliches Miniatur-Diorama: weiche
Low-Poly-Formen mit leicht gerundeten Kanten, warmes Sonnenlicht von oben
links, weiche Umgebungsverdeckung, leicht gesättigte, freundliche Farben,
Messingbeschläge. Märchenhaft-mittelalterliche Inselwelt.

**Vorlage über `--image`:** Für Gebäude dient ein Probe-Gebäude ähnlicher Art
als Stilvorlage (Wohnhäuser: Bürgerhaus der Probe; Werkstätten: Kontor,
Mühle oder Holzfäller; Felder: Hütte). Schiffe nehmen den Fischer. Für Waren
dient das Bürgerhaus, für Titel und Einstieg das jeweilige Zielbild. Für
Bodentexturen gilt das Zielbild ausdrücklich **nur für die Maltechnik**, nicht
für die Farben.

**Kamera der Konzeptbilder:** Dreiviertelansicht, eine Ecke zum Betrachter,
Dach und zwei Seiten gut sichtbar, der Eingang auf der linken Vorderseite.
Das ist dieselbe Seite, die im Modell nach +Z zeigt. Verlangt waren für die
Formschätzung etwa 25° Drehung und 20° von oben. codex orientiert sich aber
stark an der Probe-Vorlage und malt fast immer nahe an 45°/35° (Abschnitt 7).

**Erzeugen** (Skripte im Archiv, Abschnitt 6):

```bash
codex exec --skip-git-repo-check --sandbox read-only --image <vorlage.png> - < prompt.txt
```

Der Prompt kommt über stdin. Das Bild liegt danach unter
`~/.codex/generated_images/<session-id>/`. codex liefert 1254 × 1254
(Quadrat), 1024 × 1536 (Hochformat) oder 1536 × 1024 (Querformat), freigestellt
mit echtem Alpha, wenn der Prompt es verlangt. Je Bild 55–80 s, höchstens drei
gleichzeitig.

## 2. Was NICHT ins Bild gehört

- **Kein Schachbrett statt Alphakanal.** Geprüft wird bei jedem Rohbild und
  jeder ausgelieferten Datei: Alpha vorhanden, alle vier Ecken Alpha 0,
  mindestens 15 % leer. Dazu ein Blick auf rotem Grund.
- **Kein eingebrannter Text**: keine Buchstaben auf Schildern (Wirtshaus,
  Bäckerei und Goldschmied haben Bildschilder: Krug, Brezel, Ring), keine
  Zeichen auf Wimpeln und Münzen.
- **Keine Originalauflösung unter `public/`.** Dort liegen nur WebP in
  Sollgröße und die `.glb`.
- Kein Boden, kein Schlagschatten und kein Wasser unter Gebäuden und Schiffen.
  Der Grund der Felder und Gruben gehört zum Objekt und füllt die Grundfläche.
- Bei Texturen keine Perspektive, kein Lichtabfall, keine Vignette und kein
  einzelnes Merkmal, das beim Kacheln als Muster auffällt.

## 3. Abnahmekriterien

1. **Alpha:** Ecken Alpha 0, auf Rot sauber, kein Saum.
2. **Größe:** Sprites 1×1 (256 px breit) und 2×2 (384 px) unter 80 kB,
   3×3 (512 px) unter 120 kB, Schiffe (384 px) unter 80 kB. Warensymbole
   96 × 96. Bodentexturen 512 × 512, unter 120 kB.
3. **Nähte:** Nahtfaktor (mittlerer Kantenabstand gegen mittleren
   Nachbarabstand im Inneren, Messung aus `ASSETS-GOLF-NEU.md`) unter 2 in
   beiden Richtungen, gemessen am ausgelieferten WebP. Dazu eine 2 × 2-Vorschau.
4. **Modelle:** glTF 2.0 binär, Y oben, Eingang nach +Z, Fuß auf y = 0, in X
   und Z mittig. Die größere Kante der Grundfläche ist 1, 2 oder 3 Einheiten
   (= Feldgröße), Schiffe sind 2,0 lang. 4000–8000 Dreiecke, eine Textur als
   JPEG, höchstens etwa 400 kB. Jede Vorschau (von vorn und von hinten) ist
   angesehen worden.

## 4. Geliefert: Bilder

### 4.1 Gebäude-Sprites (Konzept r = 0)

`public/brosiedler/geb/<id>-0.webp`, Profil `wappen` (q90, Alpha 100), auf
das Motiv zugeschnitten, 2 px Rand. Alle 38 haben die Ecken bei Alpha 0 und
sehen auf Rot sauber aus. Zusammen 2,3 MB.

| Id | Maß | kB | | Id | Maß | kB |
| --- | --- | --- | --- | --- | --- | --- |
| `huette` | 256 × 278 | 29,2 | | `imkerei` | 384 × 382 | 60,4 |
| `fachwerkhaus` | 256 × 322 | 31,7 | | `goldmine` | 384 × 381 | 60,2 |
| `buergerhaus` | 256 × 394 | 48,5 | | `erzmine` | 384 × 378 | 54,2 |
| `stadtpalais` | 384 × 527 | 71,4 | | `lehmgrube` | 384 × 293 | 44,3 |
| `kontor` | 512 × 538 | 99,2 | | `sandgrube` | 384 × 304 | 40,5 |
| `lagerhaus` | 384 × 362 | 51,5 | | `mosterei` | 384 × 384 | 54,5 |
| `marktplatz` | 512 × 462 | 84,2 | | `muehle` | 384 × 478 | 64,4 |
| `kapelle` | 384 × 531 | 64,3 | | `baeckerei` | 384 × 416 | 62,6 |
| `wirtshaus` | 384 × 382 | 58,7 | | `weberei` | 384 × 424 | 62,5 |
| `badehaus` | 384 × 448 | 69,5 | | `brauerei` | 384 × 406 | 65,6 |
| `holzfaeller` | 384 × 401 | 50,7 | | `kelterei` | 384 × 387 | 68,2 |
| `foerster` | 256 × 257 | 33,2 | | `kerzenzieher` | 384 × 415 | 58,7 |
| `fischer` | 384 × 441 | 74,5 | | `goldschmied` | 384 × 437 | 60,6 |
| `obstgarten` | 384 × 385 | 56,0 | | `saegewerk` | 384 × 382 | 55,6 |
| `schaffarm` | 384 × 382 | 50,4 | | `ziegelei` | 384 × 416 | 56,8 |
| `weizenfeld` | 384 × 328 | 49,0 | | `schmelze` | 384 × 404 | 62,0 |
| `hopfengarten` | 384 × 389 | 63,1 | | `schmiede` | 384 × 399 | 61,4 |
| `weinberg` | 384 × 350 | 55,2 | | `glashuette` | 384 × 405 | 64,1 |
| `werft` | 512 × 505 | 107,9 | | `wachturm` | 256 × 501 | 42,5 |

`foerster` (Försterhütte, 1×1) kam in der Nacht als 38. Gebäude dazu und steht
noch nicht in der Tabelle von `BROSIEDLER-UMSETZUNG.md`.

Die Ids folgen dem Vertrag. Das Probe-„Bürgerhaus“ (Fachwerk, zwei Etagen)
ist jetzt `fachwerkhaus`. `buergerhaus` (Stufe 3) ist ein neues, prächtigeres
Kaufmannshaus aus Stein und Fachwerk mit Treppengiebel und Erker.
`stadtpalais` ist ein kleines Sandstein-Palais mit Mansarddach, Kuppel und
Ziergarten auf 2×2. Die sechs Probe-Gebäude (`huette`, `fachwerkhaus`,
`kontor`, `holzfaeller`, `fischer`, `muehle`) sind unverändert übernommen.
Der alte Ordner `public/brosiedler/probe/` bleibt liegen, wird aber nicht mehr
gebraucht.

### 4.2 Schiffe

`public/brosiedler/schiff/<id>-0.webp`, 384 px breit, Profil `wappen`.
Freigestellt, ohne Wasser, der Bug zeigt nach links und leicht nach vorn, eine
Längsseite zum Betrachter.

| Id | Maß | kB | Was |
| --- | --- | --- | --- |
| `handelsschiff` | 384 × 388 | 64,7 | Kogge, cremeweiße Segel, Kisten und Fässer an Deck, hellblauer Wimpel |
| `kriegsschiff` | 384 × 383 | 71,7 | Galeone, Stückpforten mit Bronzekanonen, Segel mit rotem Streifen, roter Wimpel |
| `piratenschiff` | 384 × 388 | 66,8 | Brigantine, geflickte dunkelgraue Segel, schwarzer Wimpel ohne Zeichen |

### 4.3 Warensymbole

`public/brosiedler/ui/<ware>.webp`, 96 × 96 (Motiv in 88 × 88, 4 px Rand),
Profil `wappen`, mit Alpha. 26 Dateien, zusammen 134 kB (je 3–8 kB):
`fisch`, `obst`, `most`, `weizen`, `mehl`, `brot`, `wolle`, `kleidung`,
`hopfen`, `bier`, `trauben`, `wein`, `wachs`, `kerzen`, `gold`, `schmuck`,
`holz`, `bretter`, `lehm`, `ziegel`, `erz`, `eisen`, `werkzeug`, `sand`,
`glas`, `taler`.

Erzeugt als drei Blätter mit je 3 × 3 Feldern ohne Raster und ohne Text. Die
Felder sind danach geschnitten und auf das Motiv zugeschnitten worden. Kein
Motiv ragte über seine Zelle. Die Taler haben glatte Flächen ohne Zeichen.

### 4.3a Gebäudesymbole

`public/brosiedler/ui/geb-<id>.webp`, 128 × 128 (Motiv in 120 × 120, 4 px
Rand), Profil `wappen`, mit Alpha. 38 Dateien, je 6–12 kB, zusammen rund
0,3 MB. Kein eigenes Bild, sondern das Konzeptbild (r = 0), auf das Motiv
zugeschnitten. Damit passen Bauleiste und Modell zusammen. Vorher zeigte
`GebaeudeSymbol` (`oberflaeche/symbole.tsx`) mangels Datei das Ersatzzeichen,
beim Marktplatz ein modernes „24H“-Ladenzeichen. Mit den Dateien greift das
Zeichen nicht mehr. Ebenfalls gelesen, aber **nicht** geliefert:
`ui/stufe-<stufe>.webp`. Dort bleibt das Zeichen in der Messingfassung.

### 4.4 Titel und Startmenü

| Datei | Maß | kB | Einstellung | Inhalt |
| --- | --- | --- | --- | --- |
| `public/brosiedler/titel.webp` | 900 × 1200 | 173,1 | sharp q70, `effort` 6 | Hafenstadt auf grüner Insel im Abendlicht, zwei Segelschiffe, Mühle, Weinberge. Oberes Viertel ist ruhiger Abendhimmel für den Schriftzug |
| `public/brosiedler/einstieg.webp` | 1200 × 800 | 134,5 | sharp q76, `effort` 6 | Blick über türkises Meer mit Inseln, Hafenstädtchen rechts, Handelsschiff vorn links. Die Mitte ist offenes Meer für die Menüknöpfe |

Beide ohne Alpha. Das Titelbild ist sehr detailreich und liegt mit q70 bei
173 kB. Unter 150 kB (Grenze von `ASSETS-GOLF-NEU.md`) käme es erst mit q55,
dann wird es sichtbar matschig. Darum q70. `szene` (q85) ergab 275 bzw. 210 kB.

### 4.5 Bodentexturen

`public/brosiedler/boden/`, 512 × 512, kein Alpha, streng von oben, kachelbar.
Aufbereitet mit `verarbeiten-512.mjs` (aus `werkzeug-1024/verarbeiten-1024.mjs`
von Golf neu: Lanczos auf 512, Farbe nachziehen, Heilen per
Halbversatz-Überblendung nur dort, wo das Rohbild 1,7 reißt). Gemessen am
ausgelieferten WebP:

| Datei | kB | Naht x / y | Gefälle | Profil | Anmerkung |
| --- | --- | --- | --- | --- | --- |
| `gras.webp` | 97,5 | 0,94 / 1,00 | 1,4 | `szene` | frisches Wiesengrün, vereinzelt Klee und weiße Blüten. Sättigung × 0,85, kam fast neongrün |
| `gras-dunkel.webp` | 64,9 | 1,30 / 1,44 | 0,3 | `szene` | dunkler, dichter Waldrand-Rasen mit Moos |
| `sand.webp` | 30,9 | 1,35 / 1,27 | 0,4 | `szene` | heller Strandsand mit weichen Windrippeln |
| `fels.webp` | 41,6 | 1,75 / 1,55 | 0,9 | `szene` | grauer, warm getönter Fels mit Rissen |
| `erde.webp` | 42,2 | 1,62 / 1,46 | 0,2 | `szene` | trockene braune Erde mit Krümeln |
| `feld.webp` | 65,9 | 1,68 / 1,35 | 0,2 | sharp q92, `smartSubsample` | Ackerfurchen waagerecht, Sättigung × 0,85. Mit `szene` stieg die Naht x auf 2,11 (wie beim Golf-Holz: längs der Furchen ist der Innenabstand klein) |
| `pflaster.webp` | 74,5 | 1,41 / 1,24 | 0,4 | `szene` | graues Kopfsteinpflaster, Moos in den Fugen |
| `weg.webp` | 52,8 | 1,56 / 1,57 | 1,2 | `szene` | festgefahrener Erdweg. Sättigung × 0,78, kam orange |
| `wolken.webp` | 67,3 | 1,00 / 0,88 | 3,2 | verlustfrei | weiche Wolkenschatten, Graustufe (Sättigung 0). Verlustbehaftet zerfällt der glatte Verlauf in Blöcke, die Naht stieg dann auf 3,4–5,8 |

Nur `feld` (x) und `wolken` (x und y) mussten geheilt werden, alle anderen
kamen nahtlos. Gefälle = größter Unterschied der vier Viertel im Grauwert.

## 5. Geliefert: 3D-Modelle

`public/brosiedler/modelle/<id>.glb` (nah), `<id>-mittel.glb` (seit 05.12.2026,
siehe 5.5) und `<id>-fern.glb` (fern), für alle 38 Gebäude und 3 Schiffe. Strecke und Skripte unter
`art/brosiedler/modelle/` (gitignored), abgeleitet von
`art/golf-neu/modelle/` (Golf-Arbeitsbaum, dort unverändert):

```
konzept/<id>.png   Konzeptbild r = 0 (Kopie aus geb/ bzw. schiff/)
teile.txt          eine Zeile je Teil mit den Schaltern für teil.sh
alle.sh [id…]      arbeitet teile.txt ab, überspringt Fertiges (werk/<id>/fertig.txt)
teil.sh <id> …     ein Teil: putzen, TripoSG, verkleinern, färben, Export, Vorschau
fern.sh [id…]      Fern-Fassung aus der fertigen Form (900 Dreiecke, 256 px)
mittel.mjs         Mittelstufe und Quantisierung aus dem fertigen glb (siehe 5.5)
sperre.sh <befehl> führt einen Befehl unter der GPU-Sperre aus
fern.py            (verworfen) Blender-Verkleinern des texturierten Netzes, siehe fern.sh
seite.py           Seitenansicht auf Augenhöhe (Prüfung, ob flache Teile waagerecht liegen)
tabelle.mjs        die Lieferliste in 5.3
vorschau/<id>.png  links von schräg vorn, rechts von schräg hinten (Grundfarbe)
```

**Grafikkarte:** Jedes Teil holt sich vorher `D:/Claude/tools/3d-lokal/GPU.lock`
(Inhalt `brosiedler`), hält sie nur für dieses eine Teil (Form, Farbe,
Export, Vorschau; 1–11 Minuten) und gibt sie per `trap` wieder frei. Vor jedem
Teil warten die Skripte 20 s, damit Golf abwechselnd drankommt.

### 5.1 Konvention

- glTF 2.0 binär, **Y oben**, ein Netz, ein Material (rau 0,85, kein
  Metall), Grundfarbe als JPEG im glb. Kein Draco, kein Meshopt. Volle und
  mittlere Fassung sind seit dem 05.12.2026 quantisiert (`KHR_mesh_quantization`,
  siehe 5.5), die Fernfassung nicht.
- **Eingang nach +Z** (die Seite aus dem Konzeptbild), Fuß auf y = 0, in X
  und Z mittig.
- **Grundfläche:** Die größere Kante in X/Z ist 1, 2 oder 3 Einheiten (=
  Feldgröße). Bei Schiffen ist die größere Grundkante 2,0, **Bug nach −X**,
  die im Konzept sichtbare Längsseite nach +Z. Beim Piratenschiff stehen
  Rahen und Segel weiter über, als der Rumpf lang ist, sodass der Rumpf nur
  1,6 lang ist. Die Höhe folgt aus der Form.
- **Leuchtfenster** (nur 19 Häuser und Werkstätten, Liste in 5.3): eine
  `emissiveTexture` (512 px nah, 128 px fern) mit `emissiveFactor` 1.
  Fenster, Laternen und Feuer sind warm gelb (1,0 / 0,78 / 0,38), alles
  andere schwarz. Die Bühne regelt die Stärke nachts selbst.
- **Atlas mit Rand:** 32 px Abstand zwischen den UV-Inseln bei 2048, also 16 px
  bei 1024 und 12 px bei 768. Die Lücken sind mit der Farbe des nächsten Texels
  gefüllt, damit Mipmaps nicht fleckig werden.
- **Nah:** 4000 Dreiecke (1×1), 5000 (2×2), 6500 (3×3), 6000 (Schiffe),
  höchstens 450 kB. Die Textur ist 1024 px, wenn es passt, sonst 768 px
  (siehe 5.4).
- **Fern:** rund 850–900 Dreiecke, Textur 256 px, unter 80 kB. Dieselben
  Schalter wie nah (Drehung, eben, Schnitt, Maß). Die Hülle weicht nur um
  wenige Prozent ab, Normierung und Ursprung sind gleich. Geprüft bei
  Wirtshaus, Hütte, Kontor und Marktplatz: Auf 64 px verkleinert (etwa 40
  Felder Abstand) sind nah und fern nicht zu unterscheiden.

### 5.2 Ablauf je Teil

```
Konzeptbild      1254 × 1254 mit Alpha (Abschnitt 4.1)
   ↓ putzen.py   Alpha ab 250 voll, unter 24 leer
Form             TripoSG, Octree-Tiefe 9, 80 000 Flächen         100–640 s
   ↓ verkleinern.py  ohne Topologieschutz, ohne planarquadric, qualitythr 0,3
Farbe            faerben.py: Konzept vorn, gespiegelt hinten, Rest TripoSR;
                 Atlas 2048 mit 32 px Rand; --leuchten backt emissive.png  25–75 s
   ↓ web_export.py   Blender: ausrichten, [eben], [Schnitt], [drehen], normieren,
                     Textur als JPEG (1024 → 768 → 512 bis zur Grenze)  3–11 s
Vorschau         vorschau.py (Workbench, flach, Grundfarbe aktiv)
Fern             fern.sh: dieselbe Form auf 900 verkleinert, neu gefärbt, 256 px
```

**Was gegenüber Golf neu dazukam** (alle Änderungen in den Skripten
kommentiert):

- **Octree-Tiefe 9** statt 8 (`--tiefe 9`): Bei Tiefe 8 bekamen das Strohdach
  der Hütte und die dünnen Rückwände Löcher. TripoSG braucht dann bis zu
  5,9 GB.
- **Verkleinern ohne Topologieschutz:** Mit Schutz blieb die Hütte bei 16 000
  statt 4 000 Flächen hängen und zerfiel in Splitter. Von vier Varianten war
  diese am saubersten.
- **`--normiere grund`:** Die größere Grundkante kommt auf `--mass`.
- **`--eben`** (nur flache Teile): TripoSG legte Felder, Gruben und Gärten
  11–24° schief, weil das Konzept von oben schaut. Gemessen wird die
  Oberkante am äußeren Ring (Zaun, Mauer, Grubenrand), darauf eine Ebene.
  Diese wird waagerecht gedreht.
- **`--schnitt`** (nur flache Teile): TripoSG erfindet unter Feldern einen
  Keil oder Zapfen. Weil die Bühne den Fuß auf den tiefsten Punkt setzt,
  schwebte das Feld sonst. Geschnitten wird auf der tiefsten Höhe, auf der die
  Form schon 80 % der Breite ihrer unteren Hälfte hat, höchstens bei 35 %.
  **Nicht für Häuser:** Beim Fachwerkhaus (vorkragendes Obergeschoss) und
  beim Goldschmied (Dachüberstand) fiel in frühen Fassungen das Erdgeschoss
  weg.
- **`--drehen`:** TripoSG legt die Fassaden an die Achsen. Bei den Konzepten
  in 45°-Schrägsicht ist dann offen, welche Seite vorn ist. In den Vorschauen
  lag der Eingang meist auf +Z. Gedreht werden musste das Fachwerkhaus
  (`--drehen 180`) und das Piratenschiff (`--drehen 90`, stand mit dem Bug zum
  Betrachter), jeweils aus Probe-Exporten in mehreren Drehungen ermittelt.
  Bei Teilen ohne klare Tür (Felder, Gruben, Minen) ist „vorn“ die Seite aus
  dem Konzeptbild.
- **Startwert 7** statt 42 bei Hütte (Löcher im Strohdach), Fachwerkhaus
  (zerrissene Wände) und Badehaus (verschmierte Form); jeweils deutlich
  besser. Die alten Formen liegen unter `werk/<id>-s42/` bzw.
  `werk/badehaus-v1/`.

### 5.3 Geliefert

Gemessen an den ausgelieferten Dateien mit `tabelle.mjs` (liest das glb selbst, ohne Blender). B × H × T in Einheiten, Textur = Kantenlänge der Grundfarbe in px. Jede Vorschau unter `art/brosiedler/modelle/vorschau/` ist angesehen.

| Id | Dreiecke | Textur | kB | B × H × T | Leuchten | fern: Dreiecke | fern: kB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `huette` | 3966 | 1024 | 404 | 1,00 × 1,10 × 0,99 | – | 879 | 61 |
| `fachwerkhaus` | 3899 | 768 | 352 | 1,00 × 1,50 × 0,99 | ja | 862 | 68 |
| `buergerhaus` | 3935 | 768 | 359 | 1,00 × 1,63 × 0,97 | ja | 866 | 67 |
| `stadtpalais` | 4922 | 768 | 399 | 2,00 × 2,18 × 1,98 | ja | 840 | 70 |
| `kontor` | 6473 | 768 | 421 | 3,00 × 3,01 × 2,59 | ja | 876 | 67 |
| `lagerhaus` | 4947 | 768 | 392 | 1,13 × 1,22 × 2,00 | ja | 868 | 68 |
| `marktplatz` | 6459 | 768 | 420 | 2,79 × 0,76 × 3,00 | – | 871 | 74 |
| `kapelle` | 4965 | 768 | 378 | 2,00 × 2,86 × 1,81 | ja | 895 | 67 |
| `wirtshaus` | 4918 | 768 | 409 | 1,80 × 2,09 × 2,00 | ja | 855 | 67 |
| `badehaus` | 4881 | 768 | 409 | 1,96 × 2,26 × 2,00 | ja | 854 | 75 |
| `holzfaeller` | 4989 | 1024 | 443 | 2,00 × 1,90 × 1,62 | – | 894 | 65 |
| `fischer` | 4970 | 768 | 377 | 1,91 × 2,25 × 2,00 | – | 883 | 68 |
| `obstgarten` | 4838 | 768 | 378 | 1,80 × 0,97 × 2,00 | – | 886 | 67 |
| `schaffarm` | 4850 | 1024 | 430 | 1,93 × 1,13 × 2,00 | – | 886 | 66 |
| `weizenfeld` | 4731 | 1024 | 421 | 2,00 × 0,83 × 1,93 | – | 879 | 66 |
| `hopfengarten` | 4621 | 768 | 401 | 2,00 × 1,26 × 1,85 | – | 879 | 72 |
| `weinberg` | 4882 | 768 | 346 | 1,60 × 0,98 × 2,00 | – | 882 | 65 |
| `imkerei` | 4827 | 1024 | 445 | 1,95 × 1,03 × 2,00 | – | 863 | 61 |
| `goldmine` | 4998 | 1024 | 429 | 2,00 × 1,98 × 1,91 | – | 891 | 66 |
| `erzmine` | 4961 | 768 | 355 | 2,00 × 1,78 × 1,92 | – | 868 | 67 |
| `lehmgrube` | 4856 | 1024 | 398 | 1,98 × 0,63 × 2,00 | – | 878 | 66 |
| `sandgrube` | 4924 | 1024 | 399 | 1,91 × 0,70 × 2,00 | – | 878 | 68 |
| `mosterei` | 4973 | 768 | 363 | 2,00 × 1,81 × 1,81 | – | 890 | 65 |
| `muehle` | 4922 | 768 | 381 | 2,00 × 2,48 × 1,83 | ja | 849 | 67 |
| `baeckerei` | 4984 | 768 | 368 | 2,00 × 2,25 × 1,76 | ja | 885 | 66 |
| `weberei` | 4961 | 768 | 386 | 1,80 × 2,17 × 2,00 | ja | 869 | 70 |
| `brauerei` | 4901 | 768 | 384 | 1,87 × 2,20 × 2,00 | ja | 831 | 69 |
| `kelterei` | 4968 | 768 | 381 | 2,00 × 1,88 × 1,58 | ja | 872 | 68 |
| `kerzenzieher` | 4985 | 768 | 380 | 1,90 × 2,45 × 2,00 | ja | 879 | 66 |
| `goldschmied` | 4946 | 768 | 386 | 1,80 × 2,04 × 2,00 | ja | 868 | 67 |
| `saegewerk` | 4995 | 768 | 370 | 1,88 × 1,80 × 2,00 | – | 880 | 72 |
| `ziegelei` | 4970 | 768 | 356 | 1,98 × 1,74 × 2,00 | ja | 887 | 64 |
| `schmelze` | 4961 | 768 | 381 | 2,00 × 1,98 × 1,97 | ja | 863 | 68 |
| `schmiede` | 4926 | 768 | 400 | 2,00 × 2,20 × 2,00 | ja | 853 | 70 |
| `glashuette` | 4980 | 768 | 382 | 2,00 × 2,18 × 1,94 | ja | 868 | 68 |
| `werft` | 6481 | 512 | 372 | 2,25 × 1,83 × 3,00 | – | 863 | 69 |
| `foerster` | 3995 | 1024 | 401 | 1,00 × 0,91 × 0,99 | – | 899 | 63 |
| `wachturm` | 3999 | 1024 | 364 | 0,94 × 2,14 × 1,00 | – | 896 | 65 |
| `handelsschiff` | 5972 | 768 | 433 | 2,00 × 1,85 × 1,28 | – | 843 | 68 |
| `kriegsschiff` | 5911 | 768 | 435 | 2,00 × 1,69 × 0,75 | – | 852 | 70 |
| `piratenschiff` | 5964 | 768 | 432 | 1,60 × 2,17 × 2,00 | – | 843 | 67 |

Zusammen: nah 16,1 MB, fern 2,8 MB (41 Teile).

### 5.4 Mängel und offene Punkte

1. **Dachspitzen sind die Schwachstelle.** Bei Walmdächern mit Spitze
   (Fachwerkhaus, Bürgerhaus, Goldschmied, Kerzenzieher) sind First und
   Spitze zerfasert: TripoSG baut dort kleine Splitter, und die Textur
   reißt an ihnen. Aus Spielentfernung fällt es kaum auf, von nah schon. Mehr
   Startwerte oder ein Konzept mit schlichterem Dach (ohne Knauf und
   Gaube an der Spitze) wären der nächste Versuch.
   **Seit dem 05.12.2026 für Fachwerkhaus, Bürgerhaus, Goldschmied und
   Wirtshaus gelöst** (Abschnitt 5.6). Der Kerzenzieher sah von nah sauber
   genug aus und blieb, wie er war.
2. **Rückseiten sind gespiegelt** (Vorgabe von `faerben.py`). Viele
   Gebäude haben deshalb hinten eine zweite Tür. Die Rückseite ist außerdem
   unschärfer, wo TripoSR färbt: Netze am Fischer, Seitenwände vom Lagerhaus,
   Kranarme.
3. **Schiffe sind die schwächsten Modelle.** Segel und Takelage sind dünn,
   TripoSG liefert dort Fetzen, und von vorn wirken die Segel löchrig. Als
   Ersatz für das bisherige Ersatzschiff reicht es, für Nahansichten nicht.
   Besser wäre ein Rumpf aus TripoSG mit Segeln als eigenen Flächen in der
   Bühne.
4. **Imkerei** liegt trotz `--eben` noch etwa 8° schief (die Form selbst ist
   verzogen, die Hütte sitzt tiefer als der Zaun). Startwert 7 hat daran
   nichts geändert.
5. **Größe gegen Textur:** Bestellt waren eine 1024er-Textur und höchstens
   rund 400 kB. Beides zusammen geht mit 4000–8000 Dreiecken nicht: Als
   float32 wiegt die Geometrie rund 37 Byte je Dreieck (6000 Dreiecke sind
   etwa 270 kB). Darum gilt hier 450 kB, die Textur ist meist 768 px.
   `KHR_mesh_quantization` würde die Geometrie halbieren, verträgt sich aber
   nicht mit `buehne/gebaeude.ts`: `geo.applyMatrix4` auf normierte
   Int16-Attribute schneidet Werte über 1 ab.
6. **Mühle, Sägewerk:** Flügel und Wasserrad sind fest im Netz und lassen
   sich in der Bühne nicht drehen.
7. **Werft:** Die Helling zeigt nach +Z (vorn links im Konzept). Liegt die
   Werft am Ufer, muss die Bühne sie so drehen, dass +Z zum Wasser zeigt.
8. **Leuchtfenster** nur bei den 19 Gebäuden mit `--leuchten` in
   `teile.txt`. Die Maske (hell, satt gelb-orange, flächig, mindestens
   400 px im Konzept) trifft bei Strohdächern, Blockhäusern und Feldern
   Lichtkanten. Hütte, Holzfäller, Förster, Fischer, Sägewerk, Werft,
   Imkerei, Mosterei, Felder, Gruben, Minen und Wachturm haben deshalb
   keine. Bei den 19 leuchten teils auch Messingkappen an den Dachecken als
   kleine Punkte mit.

Punkt 5 ist seit dem 05.12.2026 gelöst: `alsFloat` in `buehne/geometrie.ts`
wandelt die quantisierten Attribute vor dem Einpassen zurück in float.

### 5.5 Mittelstufe (05.12.2026)

Robin: „die KI-Grafik nochmal überprüfen und glätten“. Die Fernfassung aus
`fern.sh` ist neu eingefärbt (Rückseite TripoSR, matschig) und hat Splitter und
Löcher im Dach, weil 900 Dreiecke ohne Topologieschutz zu wenig für die Form
sind. Man sah sie nicht nur weit draußen: Sobald die 90 vollen Modelle
vergeben waren, stand sie schon ab Kameraabstand 10 im Bild, auf „niedrig“
sogar überall.

`mittel.mjs` vereinfacht deshalb das **fertige volle Modell mit seiner
Textur** (meshoptimizer über gltf-transform, UV-Nähte bleiben heil) auf rund
45 % der Dreiecke und verkleinert nur die Textur (höchstens 512 px, Leuchtkarte
halb so groß). Farben und Rückseite sind dieselben wie nah.

```
node mittel.mjs <voll.glb> <ziel-mittel.glb> r0.45 512   # Mittelstufe
node mittel.mjs <voll.glb> <voll.glb> 0 0                # nur quantisieren
```

- Weniger geht nicht: Der Atlas aus `faerben.py` hat so viele Inseln, dass
  das Vereinfachen bei rund 45–50 % an den Nähten hängen bleibt. Über die
  Nähte hinweg (meshoptimizer „Permissive“) kam man auf 30 %, die Textur
  zerfiel dabei aber in Streifen.
- Mittelstufe 1.800–3.200 Dreiecke, 512 px, 130–230 kB. Die Bühne zeigt sie
  hinter den vollen Modellen bis `abst/√n` 64 (hoch), 50 (mittel) bzw. 34
  (niedrig), höchstens 220/140/70 Stück. Ganz draußen bleibt die alte
  Fernfassung: Dort kostete die Mittelstufe doppelt so viele Dreiecke
  (gemessen 5,0 statt 2,4 Mio. bei Kameraabstand 90) und war nicht zu
  unterscheiden.
- Die vollen Modelle sind nur quantisiert (Lage 14 Bit, Normalen 10, UV 14),
  rund 17 % kleiner. Zusammen wuchs der Ordner von 19 auf 23 MB.
- Schatten werfen volle und mittlere Modelle über den Stellvertreter der
  Fernfassung (`Stufe.schatten`, jetzt 800 Plätze je Art).

### 5.6 Glatte Dächer (05.12.2026)

Robin: „Dachsplitter Brosiedler“. Die Splitter aus 5.4 Punkt 1 stecken schon
in der rohen TripoSG-Form: Sie baut Schindeldächer als Buckel, Spalten und
lose Balken, und das Vereinfachen auf 4000–5000 Dreiecke macht daraus
Scherben, an denen die Textur reißt.

`modelle/dach.py` ersetzt deshalb vor dem Vereinfachen die Dachhaut durch ein
glattes Walmdach und lässt den Rest der Form stehen:

1. Grundriss: kleinstes umschließendes Rechteck der oberen Hälfte, daraus
   Lage und Drehung des Daches.
2. Traufe: Von der obersten Schicht, die mindestens 80 % der größten Breite
   hat, nach unten, solange die Form noch breiter wird. (Von 50 % aus blieb
   die Suche am Schornstein hängen, und beim Goldschmied ist das Schild
   breiter als das Haus.) `--traufe X` setzt sie von Hand als Anteil der Höhe.
3. Neigung: aus einer Höhenkarte (80 × 80, Median 7 × 7) je Richtungspaar
   symmetrisch geschätzt und auf ±30 % der mittleren Neigung begrenzt. Vier
   freie Neigungen machten das Dach schief (2,19 gegen 0,58).
4. Alles, was im neuen Dach oder knapp darüber liegt, fliegt raus, dazu flache
   Reste dicht unter der Dachfläche. Von den abgetrennten Teilen bleibt nur,
   was deutlich übersteht und überwiegend senkrecht ist (Schornsteine,
   Türmchen); Gauben und Giebelbrocken verschwinden. `--hart` schneidet in
   einem breiteren Band (Bürgerhaus mit Stufengiebel).
5. Dachflächen, Traufbrett und Unterseite werden neu gebaut, fein unterteilt
   (Kante höchstens 4 % der kurzen Seite), damit `faerben.py` genug Texel hat.
   Gauben und Stufengiebel kommen danach als Farbe aus dem Konzeptbild zurück.

In `teile.txt` heißt das `--dach` (dazu `--dach-traufe X`, `--dach-hart`);
`teil.sh` legt `form-dach.obj` neben `form.obj`, und `fern.sh` nimmt sie, wenn
sie da ist. Neu gebaut sind voll, mittel und fern für Fachwerkhaus,
Bürgerhaus, Goldschmied und Wirtshaus (voll 309–396 kB, mittel 163–186 kB,
fern 66–70 kB). Die alten Werkstände liegen unter `werk/<name>-vordach/`.

Was nicht geholfen hat:

- **Andere Startwerte.** 22–39 Startwerte je Haus durchprobiert: Die Splitter
  wandern, sie verschwinden nicht.
- **Voxel-Remesh** vor dem Vereinfachen: glättet, reißt aber Löcher in dünne
  Wände.
- **Glätten (Taubin) vor dem Vereinfachen:** Die Spalten bleiben, nur weicher.

Offen:

- An manchen Traufen bleibt ein heller Saum (kommt aus `faerben.py`, steht
  so an allen Modellen).
- Die Rückseite des Goldschmieds ist etwas blass (TripoSR).
- Der Knauf auf der Spitze des Fachwerkhauses ist weg.
- Am iPhone noch nicht angesehen.

## 6. Archiv (gitignored, noch nicht nach `brauweg-art` übertragen)

Alles unter `packages/client/art/brosiedler/`:

| was | wo |
| --- | --- |
| Konzeptbilder roh von codex (1254 × 1254, Alpha) | `geb/<id>-0.png`, `schiff/<id>-0.png` |
| Ansichten r = 1..3, wo sie vor dem Planwechsel schon entstanden waren | `geb/<id>-<r>.png` (huette, fachwerkhaus, buergerhaus, stadtpalais, kontor alle drei; lagerhaus r = 1, 2; kapelle r = 1) |
| die sechs Probe-Originale und Zielbilder | direkt im Ordner (`buergerhaus.png` = jetzt `fachwerkhaus`) |
| Warenblätter (3 × 3) | `ui/waren1..3.png` |
| Titel und Einstieg roh | `titel/titel.png`, `titel/einstieg.png` |
| Bodentexturen: Rohbilder und aufbereitete 512er-PNGs | `boden/roh/`, `boden/*.png` |
| 3D-Strecke: Skripte, Konzepte, Zwischenstufen, Vorschauen | `modelle/` (Abschnitt 5) |

Die Bildskripte der Nacht (Prompt-Erzeugung `gen.mjs` mit der Gebäudeliste
`liste.txt`, `lauf.sh`, `stueck.sh`, `extra.sh`, `pruef.mjs`, `kontakt.mjs`,
`ausliefern.mjs`, `symbole.mjs` für die Gebäudesymbole, `maske_test.py` für die Fenstermaske, `fernvergleich.py`, `tex/verarbeiten-512.mjs`, `tex/pruef-tex.mjs`) liegen unter
`art/brosiedler/werkzeug/`.

## 7. Was aufgefallen ist

- **Die Drehung um 90° klappt mit codex überraschend gut.** Für Hütte,
  Fachwerkhaus, Bürgerhaus, Stadtpalais und Kontor passen r = 1..3 zum
  Original (Tür wandert richtig, gleiche Farben). Der Prompt beschreibt dafür,
  welche Fassade wohin wandert („die rechte Vorderseite ist jetzt links“),
  nicht nur den Winkel. Seit dem Planwechsel wird das nicht mehr gebraucht.
- **Der Kamerawinkel folgt der Vorlage, nicht dem Text.** Auch mit „25°
  gedreht, 20° von oben“ und dem Satz „NOT its camera angle“ malt codex nahe
  an der 45°/35°-Probe. Für TripoSG hat das gereicht: Die Formkamera wurde
  bei der Hütte mit Azimut 44 und Höhenwinkel 30 gefunden (Deckung 0,96), und
  der Eingang landete auf +Z.
- **Codex-Limit:** 41 Konzeptbilder, 18 Drehansichten (vor dem Stopp), 3
  Warenblätter, 2 Titelbilder und 9 Texturen sind zusammen 73 Läufe. Keiner
  musste wiederholt werden, jedes Rohbild bestand die Alpha-Prüfung im ersten
  Versuch.
  Für die Modelle (Form, Farbe, Fern-Fassung, Neuversuche mit Startwert 7)
  brauchte es keinen einzigen weiteren codex-Lauf. Gebäudesymbole sind
  zugeschnittene Konzeptbilder.
- **Gesamtgröße unter `public/brosiedler/`** (ohne den alten Ordner
  `probe/`, 1,3 MB): rund 23 MB, davon 19 MB Modelle (nah 16,1 MB, fern
  2,8 MB). Wenn das fürs Repo zu viel ist, gehören die nahen Modelle zuerst
  hinter eine eigene Adresse, wie die Musik hinter `VITE_KLANG_BASIS`
  (`docs/KLANG.md`).
