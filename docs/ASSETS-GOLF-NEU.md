# Bilder für Golf neu — Bestellung

Bestellung nach `CLAUDE.md`, Regel 5. Gehört zu `docs/GOLF-NEU-PLAN.md`,
Abschnitte 3 (Kurse), 4 (3D-Bühne), 5 (Golf-Pinguin) und 7 (Grafik). Ersetzt
die veraltete `docs/ASSETS-GOLF.md` (Stand 22.09., „nichts geliefert“), die
noch für die alte Draufsicht geschrieben war.

**Stand 28.11.2026:** Die Stilprobe (Abschnitt 2) ist erzeugt und liegt unter
`packages/client/public/golf/neu/`. Die Serie (Abschnitt 3) ist **nicht**
bestellt, sie wartet auf Abnahme 1 (Plan, Abschnitt 8).

---

## 1. Was für alle Bilder gilt

**Stil:** „Holz und Messing“ der Startseite — warm, gemalt, freundlich, mit
weichem Licht von oben links. Vorlagen:

- Umgebung und Flächen: `packages/client/public/hub/start-einstiege/spielen.webp`
  (Tavernenszene) und `packages/client/public/tafelrunde/neu/titel.webp`.
- Figuren und freigestellte Dinge: der Ritter-Pinguin
  `packages/client/public/hub/pinguin.png` — gerendert, rund modelliert,
  glänzende Lichter, keine schwarze Kontur.
- Oberfläche (Plaketten, Schilder, Timer): wird **nicht** neu bestellt,
  sondern aus `packages/client/public/tafelrunde/neu/ui/` mitbenutzt (Plan,
  Abschnitt 6).

**Die Kamera:** Die Bühne steht in einer Schrägsicht von etwa 50° (Plan,
Abschnitt 4). Böden und Flächen liegen flach auf der Bahn und werden deshalb
**streng von oben** gemalt; die Schräge macht die Kamera. Deko steht als
flaches Bild (Billboard) am Rand und wird **von vorn, leicht von oben** (etwa
30°) gemalt.

**Erzeugt wird lokal** über `codex exec` (ChatGPT-Bildmodell), wie bei
FlyingBro und Tafelrunde:

```bash
codex exec --skip-git-repo-check --sandbox read-only --image <vorlage.png> - < prompt.txt
```

Der Prompt kommt über stdin (`-`), sonst frisst `--image` ihn als Dateinamen.
Das Ergebnis liegt unter `~/.codex/generated_images/<session-id>/`, die
Session-ID steht in der Ausgabe. Codex liefert quadratisch 1254 × 1254 und
im Querformat 1536 × 1024, als PNG; freigestellte Bilder mit echtem Alpha,
wenn der Prompt es verlangt. Rund 40–90 s je Bild.

**Ablage:**

| | wo |
| --- | --- |
| Originale (PNG, volle Auflösung) | `packages/client/art/golf-neu/` (gitignored), danach ins Archiv `brauweg-art` unter `golf-neu/` |
| Auslieferung (WebP) | `packages/client/public/golf/neu/` |
| Konzeptbild Pinguin | nur `art/golf-neu/`, nie unter `public/` |

Gewandelt wird mit `node ~/bildwerkzeug/wandeln.mjs <quelle> <ziel> <profil>`
(Ordner, nicht Einzeldateien): Texturen `szene`, freigestellte Bilder
`wappen`. Weicht eine Datei davon ab (Grenze überschritten oder Naht durch
die Kompression), steht die eigene Einstellung in der Lieferliste.

## 2. Stilprobe (zuerst)

Gerade so viel, dass die erste Burghof-Bahn der Stilprobe (Plan, Abschnitt 8,
Schritt 1) mit echten Bildern statt Farbflächen steht.

| Datei unter `public/golf/neu/` | Was | Maß | Grenze |
| --- | --- | --- | --- |
| `burgrasen.webp` | Bahnboden Burghof: gepflegter Minigolf-Rasen, warmes Grün, leichte gemalte Struktur | 512 × 512, kachelbar | ≤ 120 kB |
| `holz.webp` | Holzbohlen für Banden und Schrägwände, warmes Eichenholz, vier Bohlen waagerecht | 512 × 512, kachelbar | ≤ 120 kB |
| `stein.webp` | Burg-Kopfsteinpflaster für Rand und Mauerbanden | 512 × 512, kachelbar | ≤ 120 kB |
| `sand.webp` | Sandfläche (Bunker) | 512 × 512, kachelbar | ≤ 120 kB |
| `wasser.webp` | Wasserfläche (Burggraben), wird in der Bühne leicht bewegt | 512 × 512, kachelbar | ≤ 120 kB |
| `laterne.webp` | Burglaterne auf Holzpfahl, warmes Licht | 256 px hoch, Alpha | 20–40 kB |
| `busch.webp` | runder Burggarten-Busch | 256 px hoch, Alpha | 20–40 kB |
| `fass.webp` | Holzfass mit Eisenreifen | 256 px hoch, Alpha | 20–40 kB |
| `banner.webp` | kleines Burgbanner auf Stange, blau mit Goldstern, **ohne Schrift** | 256 px hoch, Alpha | 20–40 kB |
| `zuschauer.webp` | kleiner jubelnder Pinguin von schräg vorn, Körper wie der Hub-Pinguin, nur roter Schal | 256 px hoch, Alpha | 20–40 kB |

Dazu **nur ins Archiv** (`art/golf-neu/`): `pinguin-konzept.png` —
Konzeptbild des Golf-Pinguins, Vorder- und Seitenansicht nebeneinander, als
Vorlage für das 3D-Modell (Abschnitt 3.4), und daneben
`pinguin-konzept-vorschau.webp` (höchstens 512 px) zum Ansehen.

## 3. Die Serie (nach Abnahme 1)

### 3.1 Bahntexturen je Kurs

| Kurs | Datei | Inhalt |
| --- | --- | --- |
| Burghof | `burgrasen.webp` | aus der Stilprobe |
| Piratenbucht | `strandrasen.webp` | kurzer, etwas trockenerer Rasen mit sandigen Stellen, gleichmäßig verteilt |
| Eisberg | `gletschereis.webp` | festgefahrener Schnee bzw. mattes Gletschereis, kühles Weiß-Blau, eben (kein Glanzeis, das ist die Eisfläche) |

512 × 512, kachelbar, ≤ 120 kB.

### 3.2 Flächen

`sand.webp`, `wasser.webp`, `stein.webp`, `holz.webp` aus der Stilprobe,
dazu neu:

| Datei | Inhalt |
| --- | --- |
| `eis.webp` | glattes, glänzendes Eis mit feinen Rissen und Luftblasen (Zone „Eis“) |
| `steg.webp` | verwitterte Stegbretter für die Piratenbucht |
| `schneemauer.webp` | gepresster Schnee für Banden im Eisberg |

512 × 512, kachelbar, ≤ 120 kB. Zonen mit Zeichen (Beschleuniger, Portal,
Strudel, Sprungfeld, Bumper, Drehkreuz) bekommen **keine** Textur: Sie
werden als kleine Modelle bzw. Flächen mit Zeichen in der Bühne gebaut (Plan,
Abschnitt 4).

### 3.3 Deko je Kurs

Freigestellt, je 256 px hoch, 20–40 kB, Profil `wappen`.

| Kurs | Dateien |
| --- | --- |
| Burghof | `laterne`, `busch`, `fass`, `banner`, `zuschauer` (Stilprobe), dazu `fackel`, `steinhaufen`, `heuballen` |
| Piratenbucht | `palme`, `kiste`, `anker`, `muschelhaufen`, `fass-pirat`, `zuschauer-pirat` (Pinguin mit Kopftuch) |
| Eisberg | `schneehaufen`, `iglu`, `eiszapfen-stein`, `fahne-eis`, `zuschauer-eis` (Pinguin mit Mütze und Schal) |

Die Zuschauer haben alle den Körper des Hub-Pinguins und unterscheiden sich
nur durch ein Kleidungsstück. Die Fahnenfarbe am Loch kommt aus dem Code
(Kursfarbe) und wird **nicht** gemalt.

### 3.4 Golf-Pinguin

Ein Konzeptbild als Vorlage für das 3D-Modell (Plan, Abschnitt 5; Weg wie
`docs/ASSETS-TAFELRUNDE-NEU.md`, Abschnitt 1):

- Körper genau wie der Hub-Pinguin: gedrungen, Kopf fast halbe Höhe,
  schieferblau, cremeweißer Bauch und Gesicht, orange Schnabel und Füße.
- Schiebermütze und Weste in **einem** schlichten hellen Grau ohne Muster,
  denn beide werden im Spiel in der Spielerfarbe eingefärbt.
- A-Haltung: Flossen etwa 45° abgespreizt, frei vom Körper; beide Füße frei.
  Der Putter zeigt schräg nach unten außen und kreuzt weder Körper noch
  Füße.
- Vorder- und Seitenansicht nebeneinander, gleich groß, auf einfarbig
  hellgrauem Grund, gleichmäßiges weiches Licht ohne harte Schatten.

Ergebnis später: eine `.glb` unter `public/golf/`, unter 1 MB.

### 3.5 Titelbild und Kursbilder

| Datei | Maß | Grenze | Inhalt |
| --- | --- | --- | --- |
| `titel.webp` | 900 × 1200 (wie `tafelrunde/neu/titel.webp`) | ≤ 150 kB | Golf-Pinguin schlägt auf einer Burghof-Bahn ein, Laternen, Abendlicht. Oberes Viertel ruhig für den Schriftzug, den der Code setzt |
| `kurs-burghof.webp` | 704 × 1024 (Seitenverhältnis wie `tafelrunde/neu/karten/bild/`) | ≤ 80 kB | Bahn im Burghof mit Zugbrücke und Torbogen |
| `kurs-piratenbucht.webp` | 704 × 1024 | ≤ 80 kB | Bahn am Strand mit Steg und Schiffswrack |
| `kurs-eisberg.webp` | 704 × 1024 | ≤ 80 kB | Bahn auf dem Gletscher mit Iglus und Pinguinkolonie |

Kein Alpha, Profil `szene`. Der Plan nennt an zwei Stellen „7 Kurse“ bzw.
„7 Kursbilder“, entschieden sind aber drei Kurse (Abschnitt 1 und 3) —
bestellt werden deshalb drei Kursbilder.

## 4. Freihalte-Zonen

- **Texturen:** kein einzelnes Merkmal, das beim Kacheln als Muster auffällt
  (Blume, Stein, Astloch in Übergröße). Gleichmäßige Helligkeit über die
  ganze Kachel: kein Lichtabfall, keine Vignette, sonst sieht man das Raster.
- **Deko:** das Motiv steht frei mit kleinem Rand. Nichts davon ragt in die
  Bahn oder verdeckt den Ball; das regelt die Bühne über den Abstand, das
  Bild darf dafür nicht breiter sein als hoch (außer Busch und Fass).
- **Titelbild:** oberes Viertel ruhig, Figur im mittleren Drittel.
- **Kursbilder:** unteres Fünftel ruhig, dort liegt das Namensband der Karte.

## 5. Was NICHT ins Bild gehört

- **Kein Schachbrett statt Alphakanal.** Prüfung: Die vier Ecken haben
  Alpha 0, das Bild wird auf knallrotem Grund angesehen (kein Saum, kein
  Schleier, keine grauen Kästchen).
- **Kein eingebrannter Text**, keine Buchstaben auf Banner und Fahne, kein
  Logo, kein Rahmen, keine UI. Schriftzüge setzt der Code.
- **Keine Originalauflösung unter `public/`.** Dort liegt nur das gewandelte
  WebP in Sollgröße. Originale ins Archiv.
- Kein Boden und kein Schlagschatten unter freigestellter Deko (den
  Blob-Schatten macht die Bühne).
- Keine Perspektive, kein Horizont, keine Kontur in den Texturen.
- Nichts, was Figuren, Bahnen oder Objekten eines fremden Spiels
  nachempfunden ist.
- Kein Konzeptbild unter `public/`.

## 6. Abnahmekriterien

1. **Nähte:** Jede kachelbare Textur hat einen Nahtfaktor (mittlerer
   Kantenabstand links/rechts bzw. oben/unten gegen den mittleren Abstand
   benachbarter Pixel im Inneren) **unter 2** in beiden Richtungen. Über 3
   sieht man die Linie (`CLAUDE.md`, „Kachelbare Texturen“). Dazu eine
   3 × 3-Vorschau ansehen.
2. **Helligkeit:** Die vier Viertel einer Textur weichen im Mittel um
   höchstens 6 Grauwerte voneinander ab.
3. **Alpha:** Ecken Alpha 0, auf Rot sauber.
4. **Größe:** Texturen ≤ 120 kB, Deko 20–40 kB, Maße wie bestellt.
5. **Stil:** Alles sieht aus wie aus einer Hand und passt neben die
   Tavernenszene der Startseite.

## 7. Geliefert (Stilprobe)

Erzeugt am 28.11.2026 auf dem Mood-XPS mit `codex exec`, je Bild 35–61 s,
drei gleichzeitig. Vorlage für Flächen: `spielen.webp`; für Deko und Pinguin:
`hub/pinguin.png`. Gemessen an den fertigen WebP-Dateien (nicht am PNG).

**Texturen** (512 × 512, kein Alpha). Nahtfaktor = Kantenabstand gegen
mittleren Nachbarabstand im Inneren, x = links/rechts, y = oben/unten.
Gefälle = größter Unterschied der vier Viertel im Grauwert.

| Datei | Größe | Naht x / y | Gefälle | geheilt | Profil |
| --- | --- | --- | --- | --- | --- |
| `burgrasen.webp` | 56,2 kB | 1,50 / 1,51 | 0,5 | y | `szene` |
| `holz.webp` | 56,9 kB | 1,77 / 1,43 | 0,3 | x und y | sharp q92 + `smartSubsample` (s. u.) |
| `stein.webp` | 39,4 kB | 1,49 / 1,49 | 2,1 | – (kam nahtlos) | `szene` |
| `sand.webp` | 32,8 kB | 1,55 / 1,42 | 0,7 | – (kam nahtlos) | `szene` |
| `wasser.webp` | 29,9 kB | 1,67 / 1,59 | 0,4 | x und y | `szene` |

**Deko** (Profil `wappen`, auf das Motiv zugeschnitten, 4 % Rand, 256 px hoch):

| Datei | Maß | Größe | Ecken Alpha | Randpixel sichtbar | auf Rot |
| --- | --- | --- | --- | --- | --- |
| `laterne.webp` | 91 × 256 | 8,6 kB | 0/0/0/0 | 0 | sauber, Glas leuchtet leicht durch |
| `busch.webp` | 270 × 256 | 18,6 kB | 0/0/0/0 | 0 | sauber |
| `fass.webp` | 193 × 256 | 14,4 kB | 0/0/0/0 | 0 | sauber |
| `banner.webp` | 120 × 256 | 8,1 kB | 0/0/0/0 | 0 | sauber, keine Schrift |
| `zuschauer.webp` | 215 × 256 | 13,7 kB | 0/0/0/0 | 0 | sauber |

Alle Deko-Bilder liegen **unter** der bestellten Spanne von 20–40 kB. Das ist
kein Fehler: Die Motive sind schmal und flächig, mehr Qualität als `wappen`
gibt es nicht.

**Archiv** (`packages/client/art/golf-neu/`, gitignored, noch nicht nach
`brauweg-art` übertragen): Rohbilder von codex unter `roh/`, die
aufbereiteten 512er-PNGs und Deko-PNGs, `pinguin-konzept.png` (1536 × 1024,
grauer Grund) mit `pinguin-konzept-vorschau.webp` (512 × 341, 13 kB), die
Prompts unter `prompts/` und die Hilfsskripte `erzeuge.sh`,
`verarbeiten.mjs`, `pruefen.mjs`.

**Was beim Aufbereiten aufgefallen ist:**

- **codex liefert das Motiv mit Alpha 253 statt 255.** Fast das ganze Motiv
  ist damit zu 0,8 % durchsichtig. Die Rohbilder sind deshalb mit
  „ab Alpha 250 voll deckend“ gestreckt worden (`verarbeiten.mjs`); die
  weiche Kante bleibt. Wer nachbestellt, macht das wieder.
- **Der Burgrasen hat eine schwache Mittellinie** (Zeile 627 von 1254,
  Faktor 1,47). Unsichtbar, aber nach dem Heilen wandert sie an die Kante;
  deshalb kommt er nicht unter 1,5.
- **Geheilt** wurde durch Überblenden mit der um die halbe Kante
  verschobenen Kachel (Band 22 % je Seite, varianzerhaltend, damit die Zone
  nicht glatter wirkt). `naht-heilen.mjs` liegt nur auf dem Mac.
- **Holz verliert beim WebP-Wandeln an der Kante.** Mit `szene` (q85) stieg
  der Nahtfaktor von 1,02 (PNG) auf 2,81, weil die Maserung waagerecht läuft
  und der Nachbarabstand im Inneren deshalb sehr klein ist; jeder
  Kantenfehler des Encoders wiegt dort schwer. Mit q92 und `smartSubsample`
  sind es 1,77 bei 57 kB. Das ist die einzige Datei mit eigener Einstellung.

**Offen für Abnahme 1:**

1. Holz und Sand sind sehr gesättigt (Orange) — passt das neben die
   Tavernenszene, oder einen Ton gedämpfter?
2. Das Pflaster geht leicht ins Mauve; im warmen Licht der Bühne prüfen.
3. Golf-Pinguin: Die Seitenansicht ist auch im zweiten Anlauf nur fast ein
   Profil, und die Flossen sind eher 30° als 45° abgespreizt. Für TripoSG
   reicht die Vorderansicht; vor dem Riggen gegebenenfalls eine reine
   Vorderansicht in strengerer A-Haltung nachbestellen.

### 7.1 Zweite Runde: Texturen in 1024 (28.11.2026, abends)

**Anlass:** Die erste Probe war in der Bühne „sehr unscharf“ und „nicht
detailreich genug“: 512er-Kacheln, über 3–5 Einheiten gezogen; das Pflaster
stand als orange-lila Steinwüste da, Holz und Sand waren zu orange. Die
Punkte 1 und 2 der Liste oben sind damit beantwortet — alle Flächen sind neu
bestellt, **1024 × 1024, Grenze 220 kB**, knackig und mit klar benannten
Farben. Die Angaben „512 × 512, ≤ 120 kB“ in den Abschnitten 2, 3 und 6
gelten für diese acht Dateien nicht mehr. `burgrasen`, `holz`, `sand` und
`wasser` sind **ersetzt**, `wiese`, `pflaster`, `mauer` und `dach` sind neu.
`stein.webp` (512) liegt noch da, wird aber nicht mehr gebraucht.

Erzeugt auf dem Mood-XPS mit `codex exec`, je Bild 39–55 s, drei
gleichzeitig; codex liefert 1254 × 1254, verkleinert wird mit Lanczos auf
1024. Die Vorlage `spielen.webp` gilt in den Prompts ausdrücklich **nur für
die Maltechnik, nicht für die Farben** — sonst zieht sie alles ins Orange.
Gemessen an den ausgelieferten WebP-Dateien; Größe in kB zu 1024 Byte wie
oben (in Klammern die Bytes). Gefälle = größter Unterschied der vier Viertel.

| Datei | Größe | Naht x / y | Gefälle | Mittelfarbe RGB | geheilt | Profil |
| --- | --- | --- | --- | --- | --- | --- |
| `burgrasen.webp` | 211,4 kB (216 432) | 1,14 / 1,25 | 0,2 | 71, 129, 34 | x und y | sharp q82, `effort` 6 |
| `wiese.webp` | 209,9 kB (214 938) | 1,70 / 1,71 | 0,6 | 36, 82, 10 | – (kam nahtlos) | sharp q77, `effort` 6 |
| `pflaster.webp` | 179,1 kB (183 426) | 1,66 / 1,55 | 1,5 | 145, 134, 123 | – (kam nahtlos) | `szene` |
| `mauer.webp` | 130,9 kB (134 042) | 1,15 / 0,77 | 0,8 | 194, 180, 168 | x und y, gerollt | `szene` |
| `holz.webp` | 202,1 kB (206 978) | 1,83 / 0,74 | 0,5 | 125, 77, 42 | x | sharp q95, `effort` 6, `preset: drawing` |
| `sand.webp` | 212,2 kB (217 278) | 1,65 / 1,45 | 0,2 | 239, 222, 198 | – (kam nahtlos) | sharp q85, `effort` 6 |
| `wasser.webp` | 183,5 kB (187 910) | 1,54 / 1,45 | 0,3 | 19, 213, 223 | x und y | `szene` |
| `dach.webp` | 178,7 kB (182 952) | 1,05 / 0,98 | 0,3 | 192, 54, 39 | x und y, gerollt | `szene` |

Alle acht: 1024 × 1024, kein Alpha, Naht unter 2, Gefälle unter 4.

**Was auf den Kacheln ist (für den Einbau):**

- **`burgrasen`**: gemalte kleine Grasbüschel, darüber **zwei Streifenpaare
  je Kachel** (Streifenbreite 256 px, senkrecht). Die Kachelkante liegt
  mitten in einem dunklen Streifen, die Grenzen bei x = 128, 384, 640, 896.
- **`wiese`**: dunkler als der Bahnrasen (Grauwert 43 gegen 78), rund 30
  Gänseblümchen und 30 Kleeblätter je Kachel, gleichmäßig gestreut.
- **`pflaster`**: rund 14 × 14 rundliche Steine, Grau-Beige, Moos nur in den
  Fugen.
- **`mauer`**: 8 Lagen zu je 128 px, 4 Quader (256 px) je Lage,
  Läuferverband. Die **waagerechten Fugen liegen bei y = 64 + 128·k**, die
  Kachelkante läuft also mitten durch eine Lage (siehe unten, „gerollt“).
  Wer die Mauerkrone auf einer Fuge enden lassen will, versetzt die Textur
  um 1/16 der Kachel.
- **`holz`**: 4 Bohlen zu je 256 px, waagerecht; die Fugen liegen knapp vor
  den Vierteln (gemessen y ≈ 254, 510, 766, 1022), die letzte also direkt an
  der Kachelkante.
- **`sand`**: feine Körnung, 18 waagerechte Harkrillen je Kachel im Abstand
  von rund 56 px.
- **`wasser`**: Kaustik-Netz, Maschenweite rund 50 px.
- **`dach`**: 8 Reihen × 8 Biberschwänze (128 px), jede Reihe um einen
  halben Ziegel versetzt; die Schattenlinie unter den Bögen liegt bei
  y ≈ 70 + 128·k (gemessen 70 bis 963).

**Was beim Aufbereiten aufgefallen ist:**

- **Zwei Bilder wurden einmal neu erzeugt.** Das erste Holz kam als
  rotbraunes Mahagoni (114, 55, 20) mit einer senkrechten Stoßlinie genau in
  der Bildmitte; der zweite Prompt nennt die Farbe als Hex-Werte und
  verbietet jede senkrechte Linie. Der erste Burgrasen war pixelfeines
  Rauschen: schön scharf, aber selbst mit q50 noch 260 kB und in der Bühne
  nur eine grüne Fläche. Der zweite ist gemalt (Halme rund 1/50 der
  Kachelbreite) und passt mit q82 unter die Grenze.
- **Die Mähstreifen sind nicht gemalt, sondern aufgerechnet.** Ein gemalter
  Streifen geht an der Kachelkante nie genau auf. Der Rasen wird deshalb
  streifenlos bestellt, und `verarbeiten-1024.mjs` legt die Streifen als
  Tonwert darüber (hell: R +7,5 %, G +5,5 %, B +1,5 %; dunkel: dasselbe
  abwärts; Übergang 10 px weich). Wer vier statt zwei Paare will, ändert eine
  Zahl und wandelt neu.
- **Farbe nachgezogen** (sharp `modulate`), weil codex trotz Ansage satter
  malt als bestellt: Burgrasen Sättigung × 0,86, Mauer × 0,6 (kam
  rosa-beige, 201/179/159), Dach × 0,92 und 5° Richtung Rot. Wiese,
  Pflaster, Holz, Sand und Wasser sind unverändert.
- **Regelmäßige Muster vertragen die Heilung der ersten Runde nicht.** Die
  breite, varianzerhaltende Überblendung (22 %) legt bei Quadern und Ziegeln
  zwei Raster übereinander und macht Fugen in der Zone dunkler. Für Mauer,
  Dach und Holz sucht das Skript deshalb den Versatz um die halbe Kante, bei
  dem das Bild am besten auf sich selbst passt, und blendet **linear**: bei
  Mauer und Dach in einem schmalen Band (5 %; gefunden 0 bis 1 px, codex
  hält das Raster genau ein), beim Holz in 20 % (längs der Maserung ist der
  Versatz beliebig, die Suche lief dort an ihren Rand von 28 px, und die
  Zone fällt nicht auf). Rasen und Wasser bekommen ebenfalls ein schmales lineares Band
  (6 % bzw. 5 %): Mit dem breiten lagen beim Wasser zwei Kaustik-Netze
  übereinander und liefen an den Lichtern ins Grauweiße.
- **„Gerollt“** heißt: nach dem Heilen zyklisch verschoben (Mauer 56/64 px,
  Dach 32/70 px), verlustfrei. Liegt eine Fuge genau auf der Kachelkante,
  zählt die Nahtmessung sie als Sprung (Mauer 1,79 / 2,41, obwohl nichts zu
  sehen war); mitten durch die Quader gelegt sind es 1,15 / 0,77.
- **Vier Dateien haben eine eigene WebP-Einstellung**
  (`wandeln-eigen.mjs`), alle an der Qualitätsleiter gemessen: Burgrasen
  und Wiese reißen mit `szene` die 220 kB (242 und 300 kB), Sand knapp
  (226 kB; dieselbe Qualität mit `effort` 6 ergibt 212 kB). Holz ist
  derselbe Fall wie in der ersten Runde, nur härter: Naht x 3,0 mit q85,
  2,2 mit q92, 1,9 mit q94, 1,8 mit q95. Die PNG-Vorlage hat 0,94 — die
  Naht kommt allein vom Encoder.
- **Wasser:** In der Heilzone (rund 50 px an jeder Kante) sind die
  Kaustik-Linien eine Spur blasser. In der 2 × 2-Vorschau ist das nur zu
  ahnen; fällt es in der Bühne auf, ist das Wasser der erste Kandidat für
  eine Nachbestellung.

**Archiv** (`packages/client/art/golf-neu/`, gitignored, noch nicht nach
`brauweg-art` übertragen):

| | wo |
| --- | --- |
| Rohbilder von codex (1254 × 1254), dazu die verworfenen `burgrasen-v1.png` und `holz-v1.png` | `roh/1024/` |
| aufbereitete PNGs (1024 × 1024), Quelle der WebP-Dateien | `*.png` direkt im Ordner |
| die 512er-PNGs der vier ersetzten Texturen | `alt-512/` |
| je Textur `<name>-2x2.png` (vier Kacheln, auf 1024 verkleinert) und `<name>-naht.png` (1:1-Ausschnitt um den Punkt, an dem vier Kacheln zusammenstoßen), aus den ausgelieferten WebP gebaut | `vorschau/` |
| Prompts, auch die beiden zweiten Anläufe (`holz2`, `burgrasen2`) | `prompts/1024/` |
| `prompts.mjs`, `erzeuge.sh`, `roh-messen.mjs`, `verarbeiten-1024.mjs`, `wandeln-eigen.mjs`, `pruefen-1024.mjs`, `leiter.mjs`, `messen.mjs` | `werkzeug-1024/` |

`erzeuge.sh <prompt> [zielname]` erwartet einen Arbeitsordner über sich mit
`prompts/`, `logs/`, `roh/` und der Vorlage als `ref-spielen.png`
(`spielen.webp` als PNG; codex bekommt sie über `--image`).

Ablauf zum Nachmachen, in Git Bash aus `werkzeug-1024/`:

```bash
node verarbeiten-1024.mjs ../roh/1024 <aus>            # 1024, Farbe, Heilen, Rollen, Streifen
node ~/bildwerkzeug/wandeln.mjs <aus-nur-szene> <webp> szene   # pflaster, mauer, wasser, dach
node wandeln-eigen.mjs <aus> <webp>                    # burgrasen, wiese, sand, holz
node pruefen-1024.mjs <webp> <vorschau>                # Maß, kB, Naht, Gefälle, Vorschauen
```

**Offen für die Abnahme:**

1. Der Burgrasen besteht aus gemalten Büscheln, nicht aus einem glatten
   Teppich — passt das zum Minigolf-Grün, wenn die Kachel über etwa zwei
   Einheiten liegt?
2. Das Wasser ist sehr satt (Cyan 19/213/223). In der Bühne mit Licht
   ansehen; ein Ton gedämpfter ist eine Zeile in `verarbeiten-1024.mjs`.
3. Das Dach wechselt zwischen Ziegelrot und Orangerot. Wer es ruhiger will,
   bestellt einfarbiger nach.

## 8. 3D-Teile (Burghof)

**Stand 28.11.2026, abends: angefangen, nicht fertig.** Drei Modelle liegen
unter `packages/client/public/golf/neu/modelle/`, für alle übrigen liegen die
Konzeptbilder bereit; es fehlen nur die Schritte auf der Grafikkarte
(Abschnitt 8.5). Abgebrochen wurde, weil am Rechner gespielt wurde.

**Anlass:** Robin fand die erste Probe zu detailarm. Die flachen Deko-Bilder
aus Abschnitt 2 wirkten „wie Sticker“, die aus Grundkörpern gebauten Türme
„weird“. Nah an der Bahn stehen deshalb echte 3D-Teile; die Billboards aus
Abschnitt 1 („Deko steht als flaches Bild am Rand“) gelten dort nicht mehr.

### 8.1 Der Weg

Derselbe wie bei Tafelrunde neu (`docs/ASSETS-TAFELRUNDE-NEU.md`, Abschnitte 1
und 7), nur ohne Skelett und fürs Web verkleinert. Alles lokal, 0 €.

```
Konzeptbild      codex exec, 1254 × 1254 mit Alpha            50–80 s
   ↓ putzen.py   Alpha ab 250 voll, unter 24 leer
Form             TripoSG (triposg_lauf.py), 80 000 Flächen    100–200 s
   ↓ verkleinern.py  auf 6 000 bzw. 8 000 Dreiecke, VOR dem Färben
Farbe            faerben.py: Konzept von vorn, Rückseite gespiegelt,
                 Rest TripoSR; Atlas 2048                     30–65 s
   ↓ web_export.py   Blender ohne Fenster: ausrichten, normieren,
                     Textur als JPEG ins glb                  5–12 s
Vorschau         vorschau.py: die fertige .glb von vorn und hinten
Prüfung          pruefen.mjs: Dreiecke, Textur, Größe, Hülle
```

Die Skripte liegen im Archiv unter `packages/client/art/golf-neu/modelle/`
(gitignored, wie alles unter `art/`): `konzept.sh`, `teil.sh` (ein Teil),
`alle.sh` (alle Teile aus `teile.txt`), `pinguin.sh` (Golf-Pinguin mit
Skelett), dazu `putzen.py`, `verkleinern.py`, `faerben.py`, `web_export.py`,
`vorschau.py`, `ton.py`, `glb_textur.py`, `pruefen.mjs`. Die Bildzeilen stehen
in `prompts/` (`_kopf.txt` + Zeile aus `subjekte.txt` + `_fuss.txt`).

**Was gegenüber `texturieren.py` der Tafelrunde anders ist** (`faerben.py`
ist ein Abkömmling, die Datei unter `src/` ist unverändert):

- **Die Kamera wird gesucht.** Die Teile sind in Dreiviertelansicht leicht von
  oben gemalt (etwa 25° gedreht, 20° von oben), weil ein Haus streng von vorn
  für die Formschätzung keine Tiefe hat. `faerben.py` sucht die Blickrichtung,
  bei der der Umriss der Form den Alphakanal des Konzepts am besten deckt
  (gemessen 0,90–0,96), und projiziert das Bild aus genau dieser Richtung.
- **TripoSG richtet die Form selbst aus:** Die Fassade liegt an den Achsen,
  die Kamera steht 16–20° daneben. Darum zeigt die Vorderseite im fertigen
  Modell einheitlich nach +Z.
- **TripoSR baut dagegen im Rahmen der Bildkamera** (ein von oben gemaltes
  Teil liegt gekippt im Raum). Seine Kamera steht fest; die freie Suche fand
  beim Turm die Rückansicht und färbte ihn spiegelverkehrt.
- **Die Rückseite bekommt das gespiegelte Konzeptbild** statt der
  verwaschenen TripoSR-Farbe (Vorgabe). Turm, Torhaus, Baum und Fass sehen von
  hinten aus wie von vorn. Für Figuren gilt `--rueckseite triposr`, sonst
  hätten sie hinten ein Gesicht.
- **Verkleinert wird vor dem Färben.** Ein fertig texturiertes Netz
  zerreißt beim Verkleinern an den UV-Nähten (Warnung in `riggen.py`).
- **Die Vorschau rendert ohne Licht** (Workbench „flat“). Mit Studiolicht
  sah jede Textur zu dunkel aus, obwohl sie es nicht ist.

**Teile, die mitten in der Bahn stehen** (`turm`, `bahnmauer`), brauchen
rundherum scharfe Farbe:

- **Turm:** Vorn das Konzept, ringsum `konzept/turm-ringsum.png`. Das ist
  dasselbe Bild ohne Tür und Fenster, von codex aus dem Konzept umgemalt
  (Bildzeile `prompts/turm-ringsum.prompt.txt`, Umriss deckt zu 98 %), und es
  wird dreimal im Viertelkreis weitergedreht aufprojiziert
  (`--ansicht bild:90:0` usw.). Tür und Fenster gibt es so nur einmal.
  **Noch nicht gelaufen**, also auch noch nicht angesehen.
- **Bahnmauer:** beide Längsseiten aus demselben Bild (gespiegelt), die eine
  Stirnseite aus der Vorderansicht, die andere aus dem Spiegelbild.
- Für unsymmetrische Teile malt `ton.py` eine graue Ansicht der echten Form
  aus bekannter Richtung, die codex ausmalen kann. Bisher nicht gebraucht und
  nicht erprobt.

### 8.2 Konvention der Modelle

- glTF 2.0 binär (`.glb`), **Y oben**, rechtshändig.
- **Vorderseite nach +Z.** Das ist die Seite aus dem Konzeptbild, also die
  scharfe. Kulisse wird so gedreht, dass +Z zur Bahn zeigt.
- **Fuß auf y = 0**, in X und Z mittig auf dem Ursprung.
- **Höhe 1,0.** Ausnahmen: `mauerstueck.glb` hat **Breite** (X) 1,0,
  `bahnmauer.glb` hat **Länge** (X) 2,0 bei Höhe rund 1,0. Skaliert wird in
  der Bühne.
- Ein Netz, ein Material (rau 0,85, kein Metall), **eine** Textur als JPEG im
  glb, 768 oder 1024 px. Kein Draco, kein Meshopt, kein WebP: Der Lader
  braucht keine Zusätze.
- Das Licht steckt schon in der Farbe (gemaltes Konzept). In der Bühne eher
  weich beleuchten, sonst liegt Schatten auf Schatten.
- Zielgröße ≤ 350 kB, Torhaus und Fachwerkhaus ≤ 500 kB, Turm ≤ 450 kB
  (1024er-Textur), Golf-Pinguin ≤ 900 kB.

### 8.3 Geliefert

Gemessen mit `pruefen.mjs` an den fertigen Dateien.

| Datei | Dreiecke | Textur | Größe | Breite × Höhe × Tiefe | Fuß | Stand |
| --- | --- | --- | --- | --- | --- | --- |
| `torhaus.glb` | 8000 | 1024×1024 JPEG (210 kB) | 486 kB | 1,293 × 1,000 × 0,427 | 0,000 | gut: offener Torbogen mit Fallgitter. Wimpel mit hellem Saum, hinten rechts unten ein verwaschener Fleck |
| `fachwerkhaus.glb` | 7985 | 768×768 JPEG (144 kB) | 468 kB | 0,804 × 1,000 × 0,829 | 0,000 | **misslungen, wird ersetzt:** Die Tür ist als Höhle gebaut und verschmiert, in der Rückwand ist ein Loch. Ein neues Konzept mit bündiger Tür liegt bereit, das alte als `fachwerkhaus-v1` |
| `turm.glb` | 6000 | 768×768 JPEG (111 kB) | 302 kB | 0,606 × 1,000 × 0,606 | 0,000 | **vorläufig:** vorn gut, hinten gespiegelt, also mit zweiter Tür. Die Rundum-Fassung (8000 Dreiecke, 1024er-Textur) steht in `teile.txt` |

### 8.4 Bereit als Konzeptbild (Form und Farbe fehlen)

Alle unter `art/golf-neu/modelle/konzept/`, auf Rot angesehen, Ecken Alpha 0
(vereinzelt 1; `putzen.py` räumt das weg):

`baum`, `marktstand`, `brunnen`, `laterne`, `faesser`, `heuwagen`, `busch`,
`zuschauer`, `mauerstueck`, `fachwerkhaus` (zweite Fassung), `bahnmauer`,
`turm-ringsum` (Rundum-Vorlage), `golf-pinguin` (strenge Vorderansicht in
A-Haltung, ohne Schläger), dazu die Zusatzkulisse `blumenbeet`, `kisten`,
`bank`, `wegweiser`, `strohballen`, `zelt`.

**Golf-Pinguin:** `pinguin.sh` schickt ihn durch `teil.sh` (10 000
Dreiecke, Rückseite TripoSR), liest die Gelenkpunkte mit `punkte_auto.py` am
Konzept ab (liegen schon unter `werk/golf-pinguin/punkte.json`), riggt mit
dem unveränderten `riggen.py` der Tafelrunde und tauscht danach nur die
eingebettete 2048er-PNG gegen ein 1024er-JPEG (`glb_textur.py`; an der
Dorfwache geprüft, Knochen und Bewegungen bleiben erhalten). Zu erwarten
nach `riggen.py`: Höhe 1,8, Ursprung zwischen den Füßen auf y = 0, Blick nach
+Z, Knochen `root`, `hips`, `spine`, `head`, `flipper.R`, `flipper.L`,
`leg.R`, `foot.R`, `leg.L`, `foot.L`, Bewegungen `stand` (1,63 s), `lauf`
(0,83 s), `schlag` (0,79 s), `getroffen` (0,63 s), `tod` (1,33 s). **Der Lauf
selbst ist noch nicht gemacht**, `pinguin.sh` ist als Ganzes ungetestet.

### 8.5 Den Rest erzeugen

Braucht die Grafikkarte ganz (TripoSG 4,9 GB, TripoSR 6 GB, nie beide
zugleich) und läuft deshalb streng nacheinander, je Teil 3–5 Minuten, alles
zusammen gut eine Stunde. **Nicht starten, während jemand am Rechner spielt.**

```bash
bash packages/client/art/golf-neu/modelle/alle.sh
```

Das arbeitet `teile.txt` der Reihe nach ab (Kulisse, dann Turm und
Bahnmauer, dann Golf-Pinguin, dann Zusatzkulisse), überspringt, was schon
fertig ist, und gibt am Ende die Tabelle von `pruefen.mjs` aus. Einzelne
Teile: `alle.sh turm bahnmauer`. Anhalten zwischen zwei Teilen: die leere
Datei `werk/PAUSE` anlegen.

Danach jedes Bild unter `art/golf-neu/modelle/vorschau/` ansehen (links von
vorn, rechts von hinten): Sieht es aus wie das Konzept, gibt es Löcher,
zerlaufene Formen, falsche Farbe? Ein misslungenes Teil einmal mit anderem
Startwert versuchen (`werk/<name>/form.obj` löschen, dann
`teil.sh <name> --seed 7` mit den Schaltern aus `teile.txt`), sonst das
Konzept klarer nachbestellen. Zum Schluss die Tabelle in 8.3 fortschreiben.

## 9. Kurse Piratenbucht und Eisberg

**Stand 29.11.2026:** Kacheln, Panoramen, Titelbild, Kursbilder und alle
Konzeptbilder beider Kurse sind erzeugt und geprüft. Die 3D-Modelle aus den
Konzeptbildern sind **nicht** Teil dieser Lieferung (Grafikkarte, Abschnitt
8.5). Ziel in Farbe und Stimmung sind die abgenommenen Zielbilder
`art/golf-neu/zielbild/zielbild-piratenbucht.png` (goldene Stunde) und
`zielbild-eisberg.png` (klarer Polartag).

Erzeugt mit `codex exec` (ChatGPT-Bildmodell, läuft in der Cloud), je Bild
34–82 s, streng nacheinander (ein Lauf zur Zeit, weil am Rechner gespielt wurde; nur die zwei Nachbestellungen am Schluss liefen gleichzeitig);
aufbereitet mit `sharp`. **Keine Arbeit auf der Grafikkarte.** Die Namen in
den Abschnitten 3.1 bis 3.3 (`strandrasen`, `gletschereis`, `steg`,
`schneemauer`, flache Deko-Bilder) gelten für diese beiden Kurse nicht mehr:
Jeder Kurs hat einen eigenen Ordner mit denselben Dateinamen.

### 9.1 Kacheln

Ablage `public/golf/neu/<kurs>/<name>.webp`, 1024 × 1024, kein Alpha, Grenze
220 kB, Draufsicht bzw. Ansicht von vorn, gleichmäßig beleuchtet. Gemessen an
den ausgelieferten WebP-Dateien (`kurse/werkzeug/pruefen.mjs`); Größe in kB
zu 1024 Byte, in Klammern die Bytes. Naht und Gefälle wie in Abschnitt 7.1.
„roh“ = Naht des Rohbilds vor dem Heilen.

**Piratenbucht** (`public/golf/neu/piratenbucht/`):

| Datei | Inhalt | Größe | Naht x / y | Gefälle | Mittelfarbe RGB | geheilt (roh) | WebP |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bahn.webp` | Minigolfrasen, gelbgrüner als der Burgrasen, Mähstreifen | 211,1 kB (216 146) | 1,11 / 1,25 | 0,3 | 90, 145, 30 | x und y (2,71 / 2,79) | q74 |
| `umland.webp` | heller Strandsand, Rippeln, vereinzelt Muscheln | 190,8 kB (195 356) | 1,49 / 1,08 | 0,2 | 243, 222, 194 | – (kam nahtlos) | q85 |
| `platz.webp` | Stegplanken von oben, 8 Planken, Nagelköpfe | 196,1 kB (200 766) | 1,68 / 1,36 | 0,4 | 156, 110, 68 | x (4,85), gerollt | q90, `drawing` |
| `bande.webp` | dunkles Bohlenholz, 4 Bohlen | 209,0 kB (213 974) | 1,87 / 1,21 | 0,3 | 68, 38, 20 | x (3,89), gerollt | q97 |
| `mauer.webp` | Schiffsplanken, Pechfugen, Eisennieten, 6 Lagen | 191,6 kB (196 234) | 1,76 / 0,83 | 0,5 | 90, 46, 24 | x und y (3,35 / 2,32), gerollt | q90, `drawing` |
| `sand.webp` | Bunkersand, dunkler und gröber als `umland`, Harkrillen | 208,5 kB (213 484) | 1,83 / 1,65 | 0,3 | 207, 163, 100 | – (1,70 / 1,62) | q80 |
| `wasser.webp` | türkises Lagunenwasser mit Kaustik | 184,3 kB (188 728) | 1,59 / 1,45 | 1,0 | 20, 213, 171 | x und y (2,56 / 2,36) | q85 |

**Eisberg** (`public/golf/neu/eisberg/`):

| Datei | Inhalt | Größe | Naht x / y | Gefälle | Mittelfarbe RGB | geheilt (roh) | WebP |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bahn.webp` | festgefahrener matter Schnee, Türkisweiß, feine Kufenspuren | 197,1 kB (201 804) | 1,47 / 1,30 | 0,1 | 185, 229, 233 | x (1,73) | q82 |
| `umland.webp` | Pulverschnee, kleine Wehen, Glitzer | 163,5 kB (167 468) | 1,93 / 1,57 | 0,4 | 227, 239, 249 | – (1,46 / 1,37) | q92, `drawing` |
| `platz.webp` | rundliche Platten aus Schnee und Eis, Fugen | 127,2 kB (130 256) | 1,52 / 1,21 | 1,5 | 186, 210, 227 | x und y (1,94 / 2,25), schmal | q85 |
| `bande.webp` | blaue Eisblöcke, 4 Lagen × 4 Blöcke | 198,2 kB (202 992) | 1,36 / 1,32 | 1,3 | 100, 195, 241 | y (3,48), gerollt | q85 |
| `mauer.webp` | große helle Eisquader, 4 Lagen × 2 Quader | 90,6 kB (92 772) | 1,91 / 1,72 | 0,7 | 192, 230, 247 | – (1,54 / 1,10), gerollt | q90, `drawing` |
| `sand.webp` | tiefer Neuschnee, fast weiß (der „Bunker“) | 188,1 kB (192 618) | 1,73 / 1,41 | 0,1 | 245, 248, 253 | x und y (2,61 / 2,16), fester Versatz | q99 |
| `wasser.webp` | dunkles Polarmeer, kleine Eisschollen | 118,0 kB (120 816) | 1,65 / 1,68 | 0,3 | 3, 71, 100 | x und y (2,20 / 2,13) | q85 |
| `eis.webp` | blankes dunkles Spiegeleis mit Rissen (rutschige Zone) | 209,2 kB (214 170) | 1,56 / 1,23 | 0,9 | 20, 128, 169 | – (kam nahtlos) | q85 |

Alle 15: Naht unter 2, Gefälle unter 2, unter 220 kB. Alle WebP mit
`effort` 6; q85 ist die Qualität des Profils `szene`.

**Was auf den Kacheln ist (für den Einbau)** — Fugenlagen an der fertigen
WebP gemessen (`kurse/werkzeug/fugen.mjs`):

- **Piratenbucht `bahn`**: gemalte Büschel wie der Burgrasen; die
  Mähstreifen sind wieder aufgerechnet, zwei Paare je Kachel, Grenzen bei
  x = 128, 384, 640, 896.
- **Piratenbucht `platz`**: 8 Planken zu 128 px, waagerecht, Fugen bei
  y ≈ 62 + 128·k; je Planke 4 Nagelpaare im Abstand von 256 px.
- **Piratenbucht `bande`**: 4 Bohlen zu 256 px, Fugen bei y ≈ 129 + 256·k.
- **Piratenbucht `mauer`**: 6 Lagen zu rund 171 px, schwarze Pechfugen bei
  y ≈ 97, 270, 447, 610, 775, 940; je Lage 8 Nieten im Abstand von 128 px.
- **Eisberg `bande`**: 4 Lagen zu 256 px im Läuferverband, 4 Blöcke je
  Lage, Frostfugen bei y ≈ 123 + 256·k.
- **Eisberg `mauer`**: 4 Lagen zu 256 px, 2 Quader (512 px) je Lage,
  Frostfugen bei y ≈ 126 + 256·k.
- **Abheben voneinander** (Grauwert aus der Mittelfarbe): Eisberg `bahn`
  216 gegen `eis` 106 und `sand` 249; Piratenbucht `umland` 220 gegen `sand`
  157.

**Was beim Aufbereiten aufgefallen ist:**

- **Der erste Piraten-Rasen ist verworfen** (`roh/kachel-bahn-v1.png`):
  pixelfeines Rauschen in grellem Limettengrün (82/153/10), selbst mit q60
  noch 230 kB — derselbe Fehler wie beim ersten Burgrasen. Die zweite
  Bestellung verlangt „dieselbe Kachel wie die Vorlage, nur wärmer“ und kam
  als gemalte Büschel; Sättigung × 0,92.
- **Stilvorlage ist jetzt das passende Burghof-Rohbild** (`roh/1024/…`)
  statt der Tavernenszene. Farben stehen als Hex-Werte im Prompt. Bis auf
  den Rasen saß damit jede Kachel im ersten Anlauf.
- **Eine Mittellinie im Rohbild** hatte der Eisberg-Neuschnee (wie der
  Burgrasen in Abschnitt 7): Der sture Halbversatz holt sie an die Kante
  (Naht 1,60 nach dem Heilen). Mit festem Versatz neben der Mitte
  (`"versatz": [37, 41]`) sind es 1,05 / 0,98.
- **Sehr glatte Kacheln brauchen hohe WebP-Qualität**, weil der Nachbarabstand
  im Inneren winzig ist und jeder Kantenfehler des Encoders schwer wiegt:
  Neuschnee q85 3,24 → q95 2,04 → q99 1,73; Piraten-Bande q95 1,95 → q97
  1,87. `preset: drawing` half beim Burghof-Holz, hier schadet es bei der
  Bande (q95: 2,18 mit, 1,95 ohne).
- **Eisberg `platz`**: Die breite Überblendung legte in der Heilzone zwei
  Plattenmuster übereinander (doppelte Fugen). Jetzt schmal und linear
  (2,5 % je Seite). Am Punkt, an dem vier Kacheln zusammenstoßen, ist bei
  genauem Hinsehen noch ein blasses Kreuz zu ahnen; fällt es in der Bühne
  auf, ist das der erste Kandidat für eine Nachbestellung.
- **„Gerollt“** legt die Kachelkante selbsttätig mitten in die breiteste
  fugenfreie Strecke (`"rollen": "auto"`), statt wie beim Burghof von Hand.
- Piratenbucht `platz` ist warmes, sauberes Holz und eher frisch als
  verwittert; `wasser` geht deutlich ins Grüne (20/213/171). Beides nur am
  Bild beurteilt, nicht in der Bühne.

### 9.2 Panorama

Je Kurs vier Tafeln (1774 × 887, 2:1) im Aufbau der Burghof-Tafeln: unten
rund 12 % eine durchgehende Reihe naher Dinge, Horizont auf halber Höhe,
ruhige Ränder. Tafel A entstand aus Zielbild (Welt, Farben) plus
Burghof-Tafel A (Aufbau), B bis D aus Zielbild plus der neuen Tafel A.
Zusammengesetzt mit dem unveränderten `panorama/streifen.mjs`.

| Datei | Maß | Größe | Inhalt |
| --- | --- | --- | --- |
| `piratenbucht/panorama-1.webp` | 3378 × 639 | 227,1 kB (232 564) | A: Sonne mit Sonnenweg, Segelschiff, Felseninseln ~ B: Leuchtturm auf Felseninsel mit Bogen |
| `piratenbucht/panorama-2.webp` | 3378 × 639 | 289,6 kB (296 600) | C: Palmenstrand mit Booten und Steg ~ D: Fischerdorf auf Stelzen |
| `eisberg/panorama-1.webp` | 3378 × 639 | 255,9 kB (262 018) | A: Eisberge mit Bogen ~ B: Igludorf |
| `eisberg/panorama-2.webp` | 3378 × 639 | 244,1 kB (249 938) | C: Tannenhang mit Eisfall und Blockhütte ~ D: Forschungsschiff im Eis |

Untere Reihe: Palmenkronen und Hibiskus (Piratenbucht), verschneite
Tannenspitzen (Eisberg). Himmel Piratenbucht orange-rosa-violett, Eisberg
blau mit Wolken und einem blassen Polarlichtband knapp über den Bergen.

- **Der Meereshorizont ist eine gerade Linie**, anders als die Hügel des
  Burghofs; ein Höhenversatz zwischen den Tafeln wäre in der Überblendung
  sofort zu sehen. Gemessen (`kurse/werkzeug/pano-vorbereiten.mjs`): Zeile
  450–451 in allen vier Piraten-Tafeln, 454–455 in allen vier
  Eisberg-Tafeln. Verschoben werden musste nichts; das Skript kann es.
- In der Überblendung liegen in der unteren Reihe zwei Palmwedel bzw.
  Tannen blass übereinander. Die Reihe verschwindet hinter der Kulisse.
- **Der Burghof-Schnitt gilt unverändert:** `streifen.mjs` nimmt oben 20 %
  und unten 8 % weg. Der Horizont liegt im Streifen bei rund 43 % von oben.

### 9.3 Konzeptbilder für die 3D-Modelle

Nur im Archiv: `art/golf-neu/kurse/<kurs>/konzept/<name>.png`, geputzt
(`kurse/werkzeug/putzen.mjs`: Alpha ab 250 voll, unter 24 leer, lose Flecken
weg — dieselbe Regel wie `modelle/putzen.py`, das hier mangels `scipy` nicht
läuft). Alle 30: echtes Alpha, vier Ecken Alpha 0, eine Insel, keine Schrift.
Auf Rot angesehen: `kurse/<kurs>/vorschau/_konzepte-1.png` und `-2.png`.
Maß 1254 × 1254, wo nichts anderes steht.

Gegenüber dem Burghof verlangt der Kopf der Bildzeile ausdrücklich einen
geschlossenen Körper ohne Durchblick und ohne dünne freistehende Stangen,
Seile oder Netze (Lehre aus dem ersten Marktstand).

| Kurs | Teil | Was | Güte am Bild |
| --- | --- | --- | --- |
| Piratenbucht | `schiffswrack` | Blickfang: schiefer Rumpf, gebrochener Mast, Segel als dicke Lappen an kurzer Rah, Rumpf geschlossen | gut (zweite Fassung) |
| | `felswand` | Kulissenwand, rund 1,9 : 1, Farn und Hibiskus | gut |
| | `poller` | steht in der Bahn: dicker Pfahl, Tauwicklung, runde Messinglaterne, drehsymmetrisch (1247 × 1261) | gut |
| | `plankenwand` | Bahn-Modul 2 : 1 : 1, drei Planken, Eisenbänder | gut |
| | `palme` | gedrungen, Krone eine Masse, Kokosnüsse | gut |
| | `strandhuette` | Treibholz, Palmblattdach, Tür bündig, Bullauge, Rettungsring | gut |
| | `ruderboot` | Ruder liegen innen | gut |
| | `schatztruhe` | offen, Goldberg, Deckel fest am Rücken | gut |
| | `faesser` | drei Fässer, Tau | gut |
| | `kisten` | drei Kisten, verschnürt | gut |
| | `anker` | Anker flach am Fels, Kette aufliegend | gut |
| | `steuerrad` | Rad auf Fasssockel, Speichenfelder als dunkle Scheibe | gut |
| | `fischernetz` | Netzhaufen mit Bojen, Fischen, Korb | gut |
| | `laterne` | Laterne sitzt auf dem Pfosten | gut |
| | `wegweiser` | zwei leere Pfeilbretter, geschnitzter Totenkopf | gut |
| | `zuschauer` | rotes Kopftuch mit Punkten, Augenklappe; streng von vorn, A-Haltung | gut |
| Eisberg | `eistor` | Blickfang: Bogen aus Eisblöcken, Schneeflocke, Durchgang als geschlossene dunkelblaue Nische | gut |
| | `eiswand` | Kulissenwand, rund 2,9 : 1 (1983 × 793) | gut, sehr flach |
| | `igluturm` | steht in der Bahn: rund, Tür bündig, ein Fenster | gut |
| | `eismauer` | Bahn-Modul 2 : 1 : 1, zwei Lagen, Schneehaube | gut |
| | `iglu` | Tür, Schornstein, Fenster | gut |
| | `tanne` | drei Stufen, eine Masse | gut |
| | `schneemann` | Pinguinform mit Flossen und Füßen, Mütze, Schal | brauchbar (zweite Fassung) |
| | `schlitten` | Kufen als volle Bretter, drei Pakete, Decke | gut |
| | `angelloch` | Eisscheibe mit Loch, Hocker, Angel, Eimer | gut |
| | `fischgestell` | Plankenwand statt offenem Gestell, fünf Fische | gut |
| | `eiskristall` | sechs dicke Kristalle | gut |
| | `schneehaufen` | Haufen mit roter Schaufel | gut |
| | `laterne` | auf dem Pfosten, Schneehaube, Eiszapfen (1089 × 1444) | gut |
| | `zuschauer` | rot-weiße Bommelmütze, grüner Schal; streng von vorn, A-Haltung | gut |

„Gut“ heißt: am Bild geprüft (kompakt, passt zum Zielbild, keine Schrift,
Alpha sauber). **Ob das Bild-zu-3D gelingt, ist nicht erprobt.**

- **Zwei Teile sind einmal neu bestellt**, die ersten Fassungen liegen als
  `-v1.png` daneben: Das erste `schiffswrack` war ein sauberes Spielzeugboot
  mit einem Lappen an Deck (kompakter, aber kein Wrack — Rückfall, falls die
  Segellappen der zweiten Fassung im Modell zusammenfallen). Der erste
  `schneemann` war ein gewöhnlicher Schneemann ohne Pinguinform.
- **Abweichungen vom Zielbild, mit Absicht:** Laternen sitzen auf dem
  Pfosten statt an einem Arm zu hängen, das Fischgestell hat eine
  geschlossene Rückwand, das Wrack hat weder Takelage noch Mastkorb. Alles
  Dünne und Freihängende fällt beim Bild-zu-3D zusammen.
- **Zuschauer** stehen streng von vorn in A-Haltung (Flossen 45° ab), anders
  als der Burghof-Zuschauer. Für `faerben.py` gilt `--rueckseite triposr`.
- Flache Mulden (Bootsinneres, Wasserloch im `angelloch`) können im Modell
  zulaufen.

### 9.4 Titelbild und Kursbilder

| Datei unter `public/golf/neu/` | Maß | Größe | Alpha | Inhalt |
| --- | --- | --- | --- | --- |
| `titel.webp` | 900 × 1200 | 133,5 kB (136 726), q74 | nein | Golf-Pinguin mit weinroter Mütze und Weste beim Schlag, gelber Ball, Loch mit Fahne; links Burghof, Mitte Piratenbucht im Abendlicht, rechts Eisberg mit Polarlicht. Keine Schrift |
| `kurs-burghof.webp` | 256 × 256 | 17,1 kB (17 482) | ja, Ecken 0 | Turm mit rotem Dach und blauem Wimpel, Rasenstück mit Loch, Fahne, Ball |
| `kurs-piratenbucht.webp` | 256 × 256 | 25,9 kB (26 502) | ja, Ecken 0 | Wrack, Palme, Truhe auf Sandinsel mit Wasserrand, Rasenstück mit Loch |
| `kurs-eisberg.webp` | 256 × 256 | 22,5 kB (23 056) | ja, Ecken 0 | Eistor, Iglu, Tanne auf Eisscholle, Eisbahn mit Loch |

- **Die Kursbilder weichen von Abschnitt 3.5 ab:** nicht 704 × 1024 ohne
  Alpha, sondern freigestellt, 256², im Format der Spielart-Bilder unter
  `public/hub/spielarten/` (q90, `alphaQuality` 100 wie `wappen`). So werden
  sie in den Kurskarten des gemeinsamen Spieleinstiegs gebraucht. Das Motiv
  ist auf seine Hülle zugeschnitten und mit 4 % Rand eingepasst.
- **Titelbild:** Vorlagen waren `modelle/konzept/golf-pinguin.png` und die
  drei Zielbilder nebeneinander. Das obere Viertel ist Himmel (Blau über
  Orange-Rosa zu Türkis mit Polarlicht), aber nicht leer: links ragen Wolke
  und Wimpel hinein. Der Pinguin steht frontal statt in der Dreiviertelansicht.
- Originale: `kurse/gemeinsam/roh/` (Titel 1086 × 1448, Kursbilder
  1254 × 1254), aufbereitete PNGs daneben in `kurse/gemeinsam/`.

### 9.5 Archiv und Ablauf

Alles unter `packages/client/art/golf-neu/kurse/` (gitignored, noch nicht
nach `brauweg-art` übertragen). Die Burghof-Skripte sind unverändert; die
Kurs-Werkzeuge sind parametrisierte Abkömmlinge und nutzen
`werkzeug-1024/messen.mjs` (dieselbe Nahtmessung) und `panorama/streifen.mjs`.

| | wo |
| --- | --- |
| Rohbilder von codex, auch die verworfenen (`-v1`) | `<kurs>/roh/`, `gemeinsam/roh/` |
| Prompts (aus den Generatoren gebaut) und codex-Protokolle | `<kurs>/prompts/`, `<kurs>/logs/` |
| aufbereitete Kachel-PNGs, Quelle der WebP | `<kurs>/kacheln/` |
| Heilplan je Kachel (Band, Art, Rollen, eigene WebP-Stufe) | `<kurs>/kacheln.json` |
| 2 × 2-Vorschau und 1:1-Nahtausschnitt je Kachel, Konzeptbögen auf Rot | `<kurs>/vorschau/` |
| die vier aufbereiteten Panorama-Tafeln | `<kurs>/panorama/pano-a.png` … `-d.png` |
| Konzeptbilder (geputzt) | `<kurs>/konzept/` |
| Liste der fertigen Konzepte für die Modell-Erzeugung | `KONZEPTE-FERTIG.txt` |
| Auftragslisten der codex-Läufe | `reihe-*.txt` |
| Werkzeuge | `werkzeug/` |

```bash
cd packages/client/art/golf-neu/kurse          # Git Bash
node werkzeug/kachel-prompts.mjs .             # Kachel-Prompts schreiben
node werkzeug/weitere-prompts.mjs .            # Titel, Kursbilder, Panorama, Konzepte
node werkzeug/titel-kursbilder.mjs vorlagen . ../../..
bash werkzeug/reihe.sh reihe-1-kacheln.txt     # codex, streng nacheinander
node werkzeug/kacheln.mjs piratenbucht ../../../public/golf/neu/piratenbucht
node werkzeug/titel-kursbilder.mjs wandeln . ../../../public/golf/neu
node werkzeug/pano-vorbereiten.mjs piratenbucht
node ../panorama/streifen.mjs piratenbucht/panorama ../../../public/golf/neu/piratenbucht
node werkzeug/putzen.mjs piratenbucht/roh piratenbucht/konzept konzept-
node werkzeug/pruefen.mjs ../../../public/golf/neu
```

`reihe.sh` überspringt, was unter `roh/` schon liegt; für einen neuen Versuch
das alte Rohbild in `-v1` umbenennen. `kacheln.mjs` wandelt selbst (Leiter
ab q85: abwärts, wenn die Datei zu groß ist, aufwärts, wenn die Naht reißt)
und ersetzt für diese Kurse `wandeln.mjs`, `wandeln-eigen.mjs` und
`pruefen-1024.mjs`.

**Offen für die Abnahme:**

1. Alle Kacheln sind nur als Bild und als 2 × 2-Vorschau angesehen, **nicht
   in der Bühne**. Erste Kandidaten für einen anderen Ton: Piratenbucht
   `wasser` (sehr grün) und `platz` (wenig verwittert), Eisberg `bande`
   (sehr sattes Blau).
2. Die Panoramen sind als Streifen und an der Stoßstelle angesehen, nicht
   auf dem Halbzylinder im Spiel.
3. Aus den Konzeptbildern sind noch keine Modelle gebaut.
