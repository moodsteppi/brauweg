# Raid-Grafik: Schatten, Relief, Nachbearbeitung

Dieser Ordner gehört dem Repo. Die Dateien unter `client/` kommen dagegen aus der
Werkstatt (`entwuerfe/pc-spiel/spiel`, übertragen per `werkzeug/nach_broweg.py`).
**Der nächste Abgleich überschreibt die Einhängestellen dort.** Wer abgleicht,
übernimmt sie vorher in die Werkstatt – sonst verschwinden die Effekte still, ohne
Fehlermeldung.

| Datei | Was sie tut |
| --- | --- |
| `schatten.ts` | Hauswände wieder im Schattenpass; zweite, ferne Schattenkarte (±380 m, nur PC) |
| `relief.ts` | Neigung für Pflaster, Platten, Asphalt, Putz, Rahmen, Ziegel; spiegelndes Glas; Umgebungsbild mit Häuserzeile |
| `nachbild.ts` | Umgebungsverdeckung aus der Tiefe, Lichtschein, Tonabbildung, Farbkorrektur (nur PC) |

## Einhängestellen

- `client/haupt.ts` und `br/haupt.ts`
  - `Nachbild as Verdeckung` statt `client/verdeckung.ts` (die Datei entfällt)
  - `new Schatten(renderer, szene, …)` direkt **nach** `szene.add(sonne, …)`: Die
    Lichtschleife erwartet die Sonne als erstes Licht
  - `schatten.folgen(…)` am Anfang von `schattenFolgen`
  - `umgebungsbild(renderer, sonneRichtung)` statt des nackten Himmels
  - nur `br/haupt.ts`: `aoAn` ist eine Funktion. Als Wahrheitswert übergeben, brach das Menü
    beim Bauen ab und Battle Royale blieb beim Laden stehen (20. bis 22.12.)
- `client/stadt.ts`
  - `SCHATTEN_EBENE` kommt aus `schatten.ts`; Schattenwand und Dächer zusätzlich auf `FERN_EBENE`
  - `fassadenMaterial`, `bodenMaterial`, `dachMaterial`: die `R.…`-Einschübe; im Boden
    je Klasse `neig` und `kornMass`

## Drei Fallen

- three (0.185) prüft im Schattenpass die Ebenen der **Haupt**kamera, nicht die der
  Schattenkamera. `schattenkamera.layers.enable()` bewirkt deshalb nichts.
- Die Zahl der Lichter mit Schatten steckt in jedem Shaderprogramm. Den Fernschatten
  zur Laufzeit ein- oder auszuschalten übersetzt die ganze Stadt neu. Zum Vergleichen
  gibt es `?ohnefernschatten` in der Adresse, die Nachbearbeitung entfällt mit `?ohneao`.
- `packages/client/tsconfig.json` erfasst `raid/` nicht: `tsc` und der Bau melden dort
  keinen einzigen Typfehler. Genau so ist der Fehler mit `aoAn` durchgerutscht.
