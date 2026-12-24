> **Werkstatt-Kopie (23.12.2026, Aufgabe 1bf3c3bb).** Die vier Dateien stammen unverändert aus brauweg
> `packages/client/raid/grafik/` (PR #1000, Merge 3e89ae89). Sie liegen hier unter `src/grafik/`, damit
> `src/client/haupt.ts` und `src/client/stadt.ts` mit denselben Importen (`'../grafik/…'`) laufen wie in brauweg.
> `werkzeug/nach_broweg.py` überträgt diesen Ordner **nicht**: In brauweg bleibt `raid/grafik/` die gepflegte
> Fassung. Wer hier etwas ändert, trägt es von Hand nach brauweg (und umgekehrt), sonst laufen die Kopien auseinander.
> Werkstatt nutzt three 0.187: Dort prüft der Schattenpass zusätzlich die Ebenen der Schattenkamera, wenn sie mehr als
> Ebene 0 hat. Der Umweg in `schatten.ts` (Ebene an der Hauptkamera) funktioniert in beiden Fassungen.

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
- Vite prüft keine Typen. Dafür gibt es seit dem 23.12.2026 `raid/tsconfig.json`; der Bau des
  Clients (und damit die CI) bricht bei Typfehlern unter `raid/` ab. Einzeln:
  `npx tsc --noEmit -p raid` in `packages/client`. Vorher ist der Fehler mit `aoAn` genau so
  durchgerutscht. Nach einem Abgleich aus der Werkstatt zuerst das laufen lassen: Er
  überschreibt auch die Typangabe in `client/einblenden.ts` (`Material.id`), solange sie dort fehlt.
