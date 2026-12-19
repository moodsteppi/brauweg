# Battle Royale: was der Raid-Kern seit 19.12. neu kann – und wie BR es übernimmt

Stand: Werkstatt 19.12. nachmittags (noch nicht auf staging). Der BR-Code (`packages/royale-kern`, `packages/client/raid/br`)
bleibt unangetastet. Hier steht, was im Raid-Kern dazugekommen ist und welche Schritte im BR nötig sind, damit es dort auch greift.

Neue Arten werden in `ARTEN` **hinten angehängt**. Die alten `artNr` bleiben also gleich, Zeilen und Ereignisse bleiben kompatibel.

## 1. Seltenheit (Stufen)

- Datei `raid-kern/src/seltenheit.ts`: `STUFEN` (Gewöhnlich … Legendär, Farben), `mitStufe(waffe, stufe)`, `stufeWuerfeln(zufall, bonus)`, `stufeCss`.
- `Ding.stufe?` und die 7. Zahl in `DingZeile` tragen die Stufe. `kampf.stufeGeben(d, zufall, bonus)` würfelt sie für Waffen.
- **BR-Schritte:**
  - `BrInventar` braucht `stufen: number[]` neben `magazin`.
  - `aufheben` übernimmt `d.stufe`. Ablegen gibt `stufe` mit.
  - Beim Schießen statt `DINGE[a].waffe` `mitStufe(DINGE[a].waffe, stufe)` nehmen.
  - Wo BR Beute erzeugt (Eimer, Häuser, Straße), `stufeGeben` aufrufen.
  - Der Raid-Client zeichnet die Ringfarbe schon aus der 7. Zahl.

## 2. Schadenszahlen

- Das Ereignis `treffer` hat als Feld [9] den gerundeten Schaden.
- Der Client `raid/client/schadenszahlen.ts` (`new Schadenszahlen(document.body)`, `zeigen(...)`, `aktualisieren(dt, kamera, w, h)`) lässt sich im BR-Client 1:1 einbauen. Vorbild ist der Aufruf in `haupt.ts` beim Ereignis `treffer`. Dazu kommt die CSS-Klasse `.schadenszahl` aus `index.html`.

## 3. Neue Waffen

| Art | Schaden | Takt | Magazin | Munition | Weite |
|---|---|---|---|---|---|
| `mp` | 13 | 0,095 s (Dauerfeuer) | 30 | muni_p | 35 m |
| `sturm` | 22 | 0,14 s (Dauerfeuer) | 30 | muni_g | 85 m |
| `revolver` | 58 | 0,55 s | 6 | muni_p | 55 m |

- **Salve:** Wer ohne Absetzen schießt, streut stärker (Raid-`raum.ts`, `t.salve`). Der BR-Raum müsste das nachbauen, wenn gewünscht.
- **BR-Schritte:** `mp`, `sturm`, `revolver` in `BEUTE_HAUS`/`BEUTE_EIMER` aufnehmen.
  - „Spieler sollen alle Waffen haben“ (Robin) heißt: jede Art in den Tabellen, Stufen über §1.
- Modelle, Klang und Rückstoß kommen aus dem Raid-Client, sobald die Art bekannt ist.

## 4. Granate und Molotow

- In `kampf.ts`:
  - Typ `'wurf'`, Arten `granate`, `molotow`.
  - Inventar `granaten?`, `molotows?`; `MAX_GRANATEN = 3`.
  - `GRANATE_R = 6`, `ZUENDUNG = 2`, `MOLOTOW_R = 3.2`, `BRAND_DAUER = 5`.
  - `wurfStart(...)` und `wurfSchritt(...)` sind die gemeinsame Flugrechnung für Server, Flugbild und Vorschau.
- Der Raid-Raum (`werfen`, `wuerfeBewegen`, `wucht`) ist privat im Raid-`Raum`. Der BR-Raum braucht eine eigene Kopie der etwa 60 Zeilen.
- Ereignisse:
  - `['wurf', id, wer, x, y, z, vx, vy, vz, molotow0/1]`
  - `['granate', id, x, y, z]`
  - `['brand', id, x, y, z]`
- Client: `raid/client/granaten.ts` (Flug + Vorschau). Die Ereignis-Fälle stehen in `haupt.ts`.
- Eingabe: `werfen?: boolean` (F / Pad RB / Handy-Knopf „Granate“). Halten zeigt die Vorschau, **Loslassen** wirft.

## 5. Truhenöffnung

- Große Kisten draußen werfen ihren Inhalt im Fächer vor die Vorderseite (Raid-`raum.kisteOeffnen`).
- Der Client (`dinge.ts`) lässt ihn im Bogen fliegen. Ab „Selten“ steigt eine Lichtsäule in der Farbe der besten Stufe auf.
- Geschlossene Munitionskisten und Truhen glimmen (`kisten.ts`). Bewachte Kisten (Bit 7 in `n`) glimmen rotgold bis 70 m.
- **BR-Schritte:** Der Client-Teil greift automatisch, sobald BR Kisten über dieselben Ereignisse zeigt. Für den Fächer muss der BR-Raum die Teile beim Öffnen 1,0–1,5 m vor die Kiste legen, statt in sie hinein (Vorbild `kisteOeffnen`).

## 6. Zombies im BR (offen, Robins Wunsch)

Im Raid bewachen Kolosse große Waffenkisten draußen. Die Kiste hat dann eine Extra-Waffe, mindestens „Selten“.
Für BR wäre das der Einstieg: wenige, starke Wächter an den besten Kisten statt einer Horde. Den Zombie-Teil hat BR heute nicht.
