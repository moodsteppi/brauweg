# Bestellung: Startbühne in 2D, erzeugt mit ChatGPT

**Stand 01.12.2026, Tom.** Die 3D-Renderings gehen gerade nicht, und Robin ist dafür nicht verfügbar. Damit der Adventskalender schnell in den App Store kommt, erzeugen wir die Pinguine der Startbühne als **2D-Bilder mit ChatGPT** (Bildgenerierung). 3D kommt mit einem späteren Update zurück.

**Diese Bestellung ersetzt `ASSETS-LOBBY-PINGUIN-2D.md` (die Fassung für Robin).** Sie ist einfacher, weil ChatGPT keine pixelgenauen Ebenen kann:

- **Kappe, Brille und Münze sind fest im Bild**, nicht als eigene Ebenen.
- **Maße, Fußlinie und Ausrichtung musst du nicht treffen.** Das erledige ich beim Einbau: Ich schneide jedes Bild auf die Figur zu, skaliere es auf dieselbe Höhe und stelle die Füße auf eine Linie.
- Bewegt wird die Figur in der App per CSS (Hüpfen, Wippen, Tanzen). Jede Pose ist also nur **ein** Standbild.

---

## So gehst du vor (ein Chat für alles)

1. **Einen** neuen Chat in ChatGPT öffnen und alle Bilder dort erzeugen. So bleibt der Pinguin gleich.
2. Als Vorlage diese Bilder in den Chat ziehen (liegen im Repo, ich schicke sie dir bei Bedarf):
   - `packages/client/public/start/gruppe/portraits/basis-neu.webp` (Kopf mit Kappe und Brille)
   - `packages/client/public/kalender/enthuellung-doppelkopf.webp` (der gewünschte Malstil)
3. Zuerst **Bild 1** erzeugen. Erst wenn es dir gefällt, die anderen, jedes Mal mit dem Satz: „Gleicher Pinguin wie in Bild 1, gleicher Stil, gleiche Größe, nur andere Pose: …“
4. Jedes Bild **als PNG herunterladen** und genau so benennen wie in der Tabelle unten.
5. Alle Dateien in einen Ordner `pinguin-2d/` legen und mir schicken.

## Der Grund-Prompt (für Bild 1 komplett einfügen)

> Erstelle ein Bild im Hochformat 4:5 mit **transparentem Hintergrund** (PNG mit Alphakanal, kein Hintergrund, kein Boden, kein Schatten auf dem Boden).
>
> Motiv: ein niedlicher, runder Cartoon-Pinguin als Spielfigur, **ganzer Körper von Kopf bis Füße**, frontal zur Kamera, leicht von vorn-rechts, steht aufrecht. Großer Kopf, große glänzende dunkle Augen, kurzer oranger Schnabel, orange Füße, weißer Bauch, Rücken und Flossen tiefes Dunkelblau bis Schwarz.
>
> Er trägt: eine **grüne Basecap** (Schirm nach vorn), eine **runde Brille mit dünnem dunklem Rand** und auf der Brust eine **goldene Münze mit den Buchstaben „BG“** (wie in der Vorlage).
>
> Stil: gemalter, weicher 3D-Cartoon-Look wie im angehängten Spielbild, warmes Licht von oben, **klare, scharfe Kanten**, kräftiger Kontrast zwischen Weiß und Dunkelblau, keine Unschärfe, kein Rauschen. Hochwertig wie ein Handyspiel-Charakter.
>
> Pose: steht ruhig und freundlich, Flossen leicht vom Körper abgespreizt, lächelt.
>
> Wichtig: **kein Text** außer „BG“ auf der Münze, keine Umrandung, kein Rahmen, kein Hintergrund, die Figur nicht abschneiden, etwas Luft rundherum.

## Die Lieferliste

**Pflicht (Priorität 1), der eigene Pinguin:**

| Nr | Datei | Pose (für Satz in Schritt 3) |
|---|---|---|
| 1 | `basis/stand.png` | steht ruhig und freundlich (Grund-Prompt) |
| 2 | `basis/winken.png` | hebt die rechte Flosse hoch und winkt fröhlich |
| 3 | `basis/jubeln.png` | reißt beide Flossen hoch, Mund offen, freut sich riesig |
| 4 | `basis/lachen.png` | lacht mit zugekniffenen Augen, Flossen am Bauch |
| 5 | `basis/daumen.png` | streckt eine Flosse nach vorn wie „Daumen hoch“, zwinkert |

**Gern (Priorität 2), fehlende Posen zeigen sonst „stand“:**

| Nr | Datei | Pose |
|---|---|---|
| 6 | `basis/tanzen.png` | tanzt: Hüfte zur Seite, eine Flosse oben, eine unten |
| 7 | `basis/verbeugen.png` | verbeugt sich höflich, Oberkörper nach vorn |
| 8 | `basis/schneeball.png` | hält einen Schneeball in der Flosse, holt zum Wurf aus |

**Gern (Priorität 3), die Freunde auf der Bühne** (je nur `stand.png`; ohne sie bleiben die Freunde vorerst 3D). Vorlage ist jeweils das Portrait `public/start/gruppe/portraits/<name>-neu.webp`. Satz: „Gleicher Stil und gleiche Größe wie Bild 1, aber dieser Pinguin aus der Vorlage mit seiner Ausstattung, steht ruhig.“

| Datei | Vorlage |
|---|---|
| `eisvogel/stand.png` | `portraits/eisvogel-neu.webp` |
| `robin/stand.png` | `portraits/robin-neu.webp` |
| `mia/stand.png` | `portraits/mia-neu.webp` |
| `tom/stand.png` | `portraits/tom-neu.webp` |
| `lea/stand.png` | `portraits/lea-neu.webp` |
| `jonas/stand.png` | `portraits/jonas-neu.webp` |

## Worauf du beim Ansehen achtest (vor dem Herunterladen)

- **Hintergrund wirklich transparent?** Kariert in der ChatGPT-Vorschau ist okay. Ein karierter oder weißer Hintergrund **im heruntergeladenen PNG** ist es nicht. Dann neu erzeugen mit „Hintergrund vollständig transparent, PNG mit Alphakanal“.
- **Ganze Figur sichtbar**, Füße nicht abgeschnitten.
- **Derselbe Pinguin** in allen Bildern: gleiche Kappe, Brille, Münze und Proportionen.
- **Kein Text** außer „BG“, kein Boden, kein Schatten.
- Scharf, nicht verwaschen.

## Was ich daraus mache (morgen früh)

Ich prüfe Alpha und leere Ecken, schneide auf die Figur zu, setze die Füße auf eine Linie, wandle nach WebP und baue die Bilder ein. Danach mache ich ein Bildschirmfoto im Simulator. Was nicht passt, melde ich dir mit genauem Grund, statt es einzubauen.
