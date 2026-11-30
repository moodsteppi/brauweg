# Bestellung: Scharfer Pinguin auf der Startseite

**Stand 30.11.2026, Tom.** Der Pinguin auf der Startbühne ist auf dem iPhone zu unscharf („muss viel besser werden“). Robin hat am selben Tag schon nachgeschärft (Bühnenblatt, Kantenbetonung, PR #499). Das reicht nicht, weil zwei Ursachen im Ausgangsmaterial liegen und nicht im Code.

## Warum er unscharf ist (gemessen)

1. **Zu wenig Pixel.** Das Bühnenblatt hat **768 px je Pose** (`BUEHNE_KANTE` in `packages/client/src/startseite/lobby.ts`, gebaut mit `src/figuren3d/lokal/buehnenblatt.mjs`). Auf dem iPhone 16 Plus steht der Pinguin aber rund **1000 Gerätepixel** hoch, auf einem Pro Max noch mehr. Der Browser vergrößert also um etwa das 1,3-fache, und das sieht man.
2. **Weiche Textur.** Die Figur kommt aus der lokalen Pipeline: Konzeptbild, dann TripoSG (Form), dann TripoSR/`texturieren.py` (Farbe), dann Blender. Bauch, Flossen und Kappe sind schon im Modell verwaschen; auch ein größeres Rendering macht daraus keine Kanten.

## Was ich brauche

### P1 — Pose „stand“ und „winken“ in doppelter Auflösung (Pflicht)

| | |
|---|---|
| Was | Die Basisfigur (`basis-neu`) und die getragenen Teile (`basis-kappe`, `basis-brille`, `basis-muenze`), Bewegungen **stand** (6 Bilder) und **winken** (8 Bilder) |
| Zellkante | **1536 px** (statt 768), gleiche Kamera, gleicher Fußpunkt (`FUSS = 0.928`), gleiche Bildzahl je Bewegung |
| Rendern | `bildfolgen-rendern.mjs --satz lobby --kante 1536 --ueberabtastung 2`, danach `kanten-betonen.py` mit **halbem** Radius (bei 1536 wirken die bisherigen Werte doppelt so dick) |
| Liefern | PNG mit echtem Alphakanal, je Bewegung eine Zeile: `basis-neu-stand-1536.png` (9216 × 1536) usw. Wandeln mache ich (`buehnenblatt.mjs` bekommt `--kante 1536`). |
| Größe | Nach dem Wandeln ≤ 350 kB je Zeile (WebP 86). Ist es mehr, liegt Rauschen in der Textur, siehe P2. |

### P2 — Saubere Textur (Pflicht, sonst bringt P1 wenig)

Eins von beiden, Robin entscheidet:

- **a) Textur neu backen**, mindestens **2048 × 2048**, aus einem **scharfen Konzeptbild in 2048** (nicht 1024). Bauch rein weiß mit weichem Schatten, Flossen und Rücken tiefes Blauschwarz ohne Schlieren, Kappe mit sichtbarer Naht, Brillengläser klar mit Glanzpunkt, Schnabel und Füße sattes Orange.
- **b) Figur über Tripo neu erzeugen** (`docs/TRIPO.md`, kostet Credits), mit PBR-Textur in 2048. Dann wie bisher riggen (`riggen-lobby.py`).

### P3 — Die anderen Bewegungen (Kür)

tanzen, jubeln, lachen, verbeugen, daumen, schneeball: gern auch in 1536, sonst bleiben sie bei 768. Man sieht sie nur kurz, und dort fällt die Unschärfe weniger auf.

## Was NICHT ins Bild gehört

- Kein Hintergrund, kein Boden, kein Schatten auf einer Fläche. Den Schatten zeichnet die Bühne.
- **Kein Schachbrett** statt Alphakanal. Die Ecken müssen leer sein, weil die Teile übereinandergestapelt werden (CLAUDE.md: „undurchsichtige Ecke löscht alles darunter“).
- Keine andere Kamera und kein anderer Fußpunkt als heute, sonst springt die Figur beim Wechsel zwischen den Blättern.
- Keine Originale unter `public/`: Die PNG kommen ins Archiv `brauweg-art`, ins Repo nur WebP.

## Abnahme (prüfe ich)

1. Bildschirmfoto im iPhone-16-Plus-Simulator (1290 px breit): Brillenrand, Kappenschirm und Flossenkanten sind scharf, auf dem Bauch keine Schlieren.
2. Teile auf Basis, auf rotem Grund: kein Rand, keine Lücke, keine undurchsichtige Ecke.
3. Kein Sprung beim Wechsel stand → winken → stand.
4. Ladezeit: Die 1536er-Zeile kommt nur, wenn die Figur wirklich groß steht (das macht `useBuehnenBlatt` schon so).

## Einbau (mache ich)

`BUEHNE_KANTE` je Bewegung, dazu `buehnenblatt.mjs --kante 1536` und neue Ordner `public/start/gruppe/buehne-1536/…`. Bis die Lieferung da ist, bleibt der heutige Stand.
