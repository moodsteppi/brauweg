# Bestellung: Startbühne in 2D statt 3D (für Robin, bis 02.12. früh)

**Stand 01.12.2026 nachts, Tom.** Die scharfen 3D-Renderings (`docs/ASSETS-LOBBY-PINGUIN-SCHARF.md`) gehen gerade nicht. Damit der Adventskalender schnell in den App Store kommt, stellen wir die Pinguine auf der Startbühne auf **gemalte 2D-Figuren** um. 3D kommt mit einem späteren Update zurück.

**Was die App daraus macht** (habe ich über Nacht gebaut): je Figur und Pose **ein** scharfes Standbild. Bewegt wird es in der App mit CSS: Atmen im Stand, Hüpfer und Wippen bei den Emotes, Wechsel zwischen den Posen. Ein Daumenkino brauchen wir also nicht.

## Stil — das Wichtigste

- **Derselbe Malstil wie die Spielbanner und Robins Kalenderbilder** (`public/kalender/enthuellung-*.webp`, `public/hub/banner-*.webp`): gemalter, weicher 3D-Look, warmes Licht, saubere Kanten. Für die Größe auf dem Handy etwas **klarer und grafischer**, mit kräftigen Kanten zwischen Weiß und Schwarz.
- **Gleicher Pinguin wie heute**, nur gemalt: rund, kurze Flossen, großer Kopf, große glänzende Augen, oranger Schnabel und Füße. Vorlage sind die heutigen Bühnenbilder (`public/start/gruppe/buehne/basis-neu/stand.webp`, erstes Bild) und die Portraits (`public/start/gruppe/portraits/*-neu.webp`).
- Leicht von vorn-rechts gesehen (wie heute), **frontal zur Kamera**, Füße auf derselben Höhe.

## Die drei Regeln, an denen der Einbau hängt

1. **Gleiche Leinwand für alles:** **1200 × 1500 px** (4 : 5), PNG mit echtem Alphakanal. Jede Pose und jedes Teil auf genau dieser Fläche.
2. **Die Füße stehen immer auf derselben Linie:** Unterkante der Füße bei **y = 1410 px** (94 %), Figur waagerecht mittig (Bauchmitte bei x = 600). Die Figur ist etwa **1250 px hoch** (von den Füßen bis zur Kopf-Oberkante, ohne Kappe).
3. **Der Kopf steht in allen Posen an derselben Stelle**, in Größe, Neigung und Lage. Nur Flossen, Körperhaltung unterhalb des Halses und Mund/Augen-Ausdruck ändern sich. Nur so passen Kappe, Brille und Münze als je **eine** Ebene auf jede Pose.

## Lieferliste

### A — Basis-Pinguin (Pflicht, nackt: ohne Kappe, Brille, Münze)

| Datei | Pose |
|---|---|
| `basis/stand.png` | ruhig stehend, Flossen leicht abgespreizt, freundlich |
| `basis/winken.png` | rechte Flosse hoch, winkt |
| `basis/jubeln.png` | beide Flossen hoch, Mund offen, Augen fröhlich |
| `basis/lachen.png` | Augen zugekniffen, lacht, Flossen am Bauch |
| `basis/daumen.png` | rechte Flosse nach vorn, „Daumen hoch“-Geste |
| `basis/tanzen.png` | Hüfte zur Seite, eine Flosse oben, eine unten |
| `basis/verbeugen.png` | Oberkörper leicht nach vorn, Flosse vor dem Bauch. **Ausnahme zu Regel 3:** Kopf etwas tiefer, die Teile sitzen hier nicht. |
| `basis/schneeball.png` | hält einen Schneeball zum Werfen bereit |

### B — Die getragenen Teile (Pflicht, je eine Ebene, passt auf jede Pose außer verbeugen)

| Datei | Was |
|---|---|
| `teile/kappe.png` | grüne Basecap (wie heute) |
| `teile/brille.png` | runde Brille mit dunklem Rand (wie heute) |
| `teile/muenze.png` | goldene „BG“-Münze auf der Brust (wie heute). **Kein lesbarer Text außer „BG“**, genau wie heute. |

Alles außer dem Teil selbst ist **transparent**. Kein Kopf darunter, kein Schatten auf der Leinwand.

### C — Die Freunde-Skins (Pflicht: stand und winken; jubeln gern)

Je Skin `eisvogel`, `robin`, `mia`, `tom`, `lea` (interne Kennungen; angezeigt heißen `mia` „Anne“ und `lea` „Luisa“ — „Lea“ ist als Name gesperrt, siehe `DESIGN.md`), `jonas`: **`<skin>/stand.png`**, **`<skin>/winken.png`**, optional `<skin>/jubeln.png`. Aussehen wie die heutigen Portraits (`public/start/gruppe/portraits/<skin>-neu.webp`), **mit** ihrer festen Ausstattung (die Skins tragen sie fest, keine Teile-Ebenen). Fehlende Posen ersetzt die App durch `stand`.

## Was NICHT ins Bild gehört

- **Kein Hintergrund**, kein Boden, kein Schatten auf einer Fläche. Den Bodenschatten zeichnet die Bühne.
- **Kein Schachbrettmuster** statt Alphakanal, und die Ecken müssen leer sein (die Teile liegen übereinander).
- **Kein Text**, keine Namen, keine Rahmen.
- Keine abweichende Fußlinie und kein wandernder Kopf (Regeln 2 und 3). Sonst springt die Figur beim Emote.
- Keine Originale unter `public/`. PNG ins Archiv `brauweg-art`, ins Repo kommen nur meine WebP.

## Abnahme (prüfe ich morgen früh)

1. Alle Dateien sind 1200 × 1500 und haben Alpha. Auf rotem Grund sieht man keinen Rand und keine undurchsichtigen Ecken.
2. Alle Posen übereinandergelegt: Füße auf einer Linie, Kopf deckungsgleich (außer verbeugen).
3. Kappe, Brille und Münze sitzen auf stand, winken, jubeln, lachen, daumen, tanzen und schneeball ohne Versatz.
4. Bildschirmfoto im iPhone-16-Plus-Simulator: Der Pinguin ist scharf (gewandelt auf 900 px Höhe, WebP 88, ≤ 120 kB je Pose).

## Einbau (mache ich)

Die Ablage ist vorbereitet (`public/start/gruppe/2d/`, Schalter `PINGUIN_2D` in `startseite/lobby.ts`). Ich wandle die Dateien mit `~/bildwerkzeug/wandeln.mjs` und trage sie ein. Fehlt etwas, bleibt dafür die heutige Figur stehen, damit kein leerer Kasten erscheint.
