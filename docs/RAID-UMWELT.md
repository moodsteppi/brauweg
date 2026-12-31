# Göttingen Raid: Umwelt (Gebüsch, Tiere, Autos, Apokalypse, Boden, Himmel)

Auftrag Tom, 22.12.2026:

- Gebüsche wirklich dreidimensional mit echter Tiefe, „ultra gut“ und trotzdem sparsam.
- Leben in der Welt: Tauben und was hier sonst lebt, dazu „vielleicht Zombie-Mäuse!!“
- Alle Autos fahrbar, dafür weniger, manche kaputt, deutlich bessere Grafik.
- Motorgeräusche echt und episch wie im Rennspiel, wenn man schnell ist; Raucheffekt beim schnellen Fahren; der Boost soll einen
  Kick geben und dann schieben, nicht nur die Höchstgeschwindigkeit anheben.
- Welt mehr wie im echten Leben, dazu Zeichen der Apokalypse (Ranken und so weiter): an einzelnen Stellen viel, sonst fleckig,
  damit man die Umgebung gut erkennt.
- Später dazu: Rutschen auf Taste, Umlagern im Versteck, Boden mit Tiefe und Rissen, Rammen mit Dellen, Wolken mit Tiefe, Driften.

## Regeln für alle Teile

1. **Nur Bild.** Gebüsch, Tiere und Apokalypse ändern keine Kollision und keine Spielregel und schicken nichts übers Netz.
   Autos sind die Ausnahme (Regeln in `packages/raid-kern/src/fahrzeuge.ts`).
2. **Fester Zufall.** Plätze kommen aus `h2`/`rauschen` in `umwelt/typen.ts`, nie aus `Math.random`. Zufall je Bild (Flattern) ist erlaubt.
3. **Befall.** Wie zugewuchert ein Ort ist, sagt nur `befall(x, y)` aus `umwelt/befall.ts`. Herde stehen dort in einer Liste.
4. **Ein Haken.** `haupt.ts` (Raid und Battle Royale) kennt nur `Umwelt`. Neue Teile hängen sich in `umwelt/index.ts` ein.
5. **Koordinaten.** Daten: x Ost, y Nord, Höhe in m. three: (x, Höhe, −y).
6. **Sparsam.** Zeichenaufrufe sind auf der CPU der teuerste Posten: Instanzen, ein Material je Teil, Nah- und Fernfassung.
   Neue Materialien müssen beim Laden schon in der Szene stehen (auch mit `count = 0` oder als kleines Aufwärmnetz), sonst übersetzt
   der erste Blick das Programm und das Bild steht. Unter Windows (D3D11) dauern lange Schleifen und viele Zweige im Shader besonders
   lang. Instanzfarben gleich beim Anlegen setzen (sonst zweites Programm).
7. **Neusetzen verteilen.** Höchstens 1,5 ms je Bild; größere Mengen über mehrere Bilder.
8. **Licht.** `environmentIntensity` steht auf 0,06, die Umgebung spiegelt kaum. Schattenseiten brauchen etwas eigene Aufhellung, die
   nachts verschwindet (`nacht.value` 0 Tag … 1 Nacht). Nichts darf nachts leuchten, was keine Lampe und kein Auge ist.
9. **Dateien aus der Werkstatt** (Kopfzeile „Übernommen aus der Werkstatt“) überschreibt der nächste Abgleich. Dort nur kleine Haken.
10. Bezeichner und Kommentare deutsch; Kommentare sagen, warum etwas so ist. Texturen im Code malen oder als WebP ausliefern.

## Budget (1080p, PC)

| Teil | Zeichenaufrufe | sichtbare Dreiecke | Zeit je Bild |
|---|---|---|---|
| Gebüsch (Sträucher, Hecken) | 8 | 350.000 | 1,5 ms |
| Tiere | 10 | 60.000 | 0,8 ms |
| Autos | 14 | 250.000 | 1,5 ms |
| Apokalypse | 10 | 200.000 | 1,5 ms |

Handy (`handy`): höchstens ein Drittel davon, keine Schatten.

## Wem gehört was

| Teil | Dateien |
|---|---|
| Gebüsch | `client/gebuesch/`, `client/rasen.ts` |
| Tiere | `client/tiere/` (Stimmen in `tiere/stimmen.ts`) |
| Autobild | `client/autobild/` außer `motorklang.ts`, `client/autos.ts` |
| Motorklang | `client/autobild/motorklang.ts` |
| Apokalypse | `client/apokalypse/`, `client/umwelt/befall.ts` (nur `HERDE`) |
| Leitung | `client/haupt.ts`, `br/haupt.ts`, `client/stadt.ts`, `client/umwelt/`, `packages/raid-kern/`, `client/klang.ts`, Weltdaten, Licht |

## Autos: was fest steht

- In den Kacheln waren 2.571 Autos eingebacken (Kulisse), nur 36 rote Kleinwagen fuhren. Die eingebackenen kommen raus. Neu stehen
  einige Hundert auf denselben Parkplätzen, alle fahrbar bis auf rund ein Viertel Wracks. Die Liste rechnet
  `raid-kern/src/parkplaetze.ts` auf Server und Client gleich aus den Kacheln und Grundrissen aus, es gibt keine eigene Datei dafür.
- Formen und Maße: `FORMEN` in `raid-kern/src/fahrzeuge.ts` (Steilheck, Kombi, Limousine, Geländewagen, Transporter, Kleinstwagen).
  Zeile im Netz (`FahrzeugZeile`): Feld 6 Form, 7 Lackfarbe 0–9, 12 Zustand (0 heil, 1 raucht, 2 brennt, 3 ausgebrannt,
  4 von Anfang an kaputt), 13 Boost 0–1, 14 Lenkeinschlag −1…1.
- Keine echten Marken, Logos oder nachgebauten Modelle.
- Motorklang: `motorKlang(lage: MotorLage | null, dt)` für den eigenen Wagen, `fremdeMotoren(liste, dt)` für andere.

## Rammen, Dellen, Wegstoßen

- Rechnet in `packages/raid-kern/src/rammen.ts`, auf Server und Client gleich. Masse je Form in `MASSE`, Grenzen in `RAMM`.
- Geparkte Wagen und Gegenstände (Laterne, Schild, Poller, Eimer, Bank, Fahrräder, Kasten) lassen sich umfahren und wegstoßen.
  Bäume sind für Autos weiterhin kein Hindernis.
- Dellen stehen als eine Zahl im Netz: acht Zonen je Wagen, je Zone Stufe 0 bis 7 (`delleVon`, `eindellen`). Verformt wird nur im Bild
  (`client/autobild/`), der Grundriss für Treffer bleibt der alte. Unter halber Haltbarkeit zieht der Motor schwächer (`motorKraft`).

## Driften

- `DRIFT` in `packages/raid-kern/src/fahrzeuge.ts`. Handbremse: Leertaste (oder die Rutschtaste), Pad A, am Handy „Springen“ halten.
  Greift ab 5 m/s. Größter Winkel rund 36 Grad.
- Der Wagen hat dafür ein seitliches Tempo `quer`; `FahrzeugZeile` ist deshalb 22 Zahlen lang, die letzte ist `quer`.
- Ein gehaltener Drift lädt den Boost. Rauch, Spuren und Gegenlenken der Vorderräder zeichnet `client/autos.ts`.

## Rutschen

- Taste C (`packages/raid-kern/src/rutschen.ts`, Werte in `RUTSCH`): kurz schneller, bergab weiter beschleunigend, ein Sprung aus dem
  Rutschen fliegt weiter. Pose in `client/rutschbild.ts`. Gilt im Raid und im Battle Royale.

## Versteck

- Umlagern zwischen Taschen, Rucksack, Lager und Fach regelt `packages/raid-kern/src/umlagern.ts` (Ziehen, Doppelklick, Knopf „Holen“).
  Waffen wechseln geht auch bei offenem Menü.

## Boden

- Asphalt, Risse, Flicken und Schlaglöcher legt `client/bodendetail.ts` über den Kachelboden, Bilder aus
  `werkzeug/bodendetail_texturen.py`. Schlaglöcher sind nur Bild, sie bremsen nicht. Das Kopfsteinpflaster kommt aus `grafik/relief.ts`.
- Aus mit `?ohnebodendetail`.

## Wolken, Himmel, Farben

- `client/wolken.ts`: Wolken mit Tiefe, in halber Auflösung gerechnet, dazu ihr Schatten auf der Stadt, Mond und Zirren. Kostet am PC rund 2 ms
  je Bild (1080p, Mac). `client/farbfilm.ts` stimmt Farben und Himmel; ist `grafik/nachbild.ts` aktiv, hält er sich zurück, sonst würde
  zweimal tonabgebildet.

## Offen

- `client/rasen.ts` holt Halme und Blüten aus `gebuesch/gras.ts`. Beim nächsten Abgleich mit der Werkstatt mitnehmen, sonst kommen die alten
  Bildkarten zurück. Dasselbe gilt für alle Haken in Dateien mit der Kopfzeile „Übernommen aus der Werkstatt“ und für `packages/raid-kern`.
- Unter Windows (D3D11) nicht gemessen.
- Alle Wagen einer Form tragen dasselbe Kennzeichen.
- Im Battle Royale gibt es keine fahrbaren Autos.
