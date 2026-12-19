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
  `wurfArt?: number` (1 = Molotow): wer beides hat, wechselt beim Halten mit Q.
- Wände: Server und Client prallen gleich ab (`welt.strahl`, Faktor −0,35). Der Client bekommt die Wandprüfung im Konstruktor von `Granaten`.
- Molotow: Zombies im Feuer fliehen nach außen (`fliehBis/fliehX/fliehY` an der Zombie-Zeile, Horde lenkt) und brennen 2 s nach
  (8 Leben je 0,5 s). Die Zombie-Zeile hat dafür ein optionales 9. Feld `brennt` (1), der Client hängt eine Flamme an.

## 5. Truhenöffnung

- Große Kisten draußen werfen ihren Inhalt im Fächer vor die Vorderseite (Raid-`raum.kisteOeffnen`).
- Der Client (`dinge.ts`) lässt ihn im Bogen fliegen. Ab „Selten“ steigt eine Lichtsäule in der Farbe der besten Stufe auf.
- Geschlossene Munitionskisten und Truhen glimmen (`kisten.ts`). Bewachte Kisten (Bit 7 in `n`) glimmen rotgold bis 70 m.
- Beim Aufschnappen: Kiste hüpft und staucht, Fund-Klang je bester Stufe (`klang.fund`), Funkenstoß in Stufenfarbe (mit der Säule).
- Episch/Legendär am Boden: schmaler Lichtstrahl (2,6 m) in Stufenfarbe, auch fern der Kiste.
- **BR-Schritte:** Der Client-Teil greift automatisch, sobald BR Kisten über dieselben Ereignisse zeigt. Für den Fächer muss der BR-Raum die Teile beim Öffnen 1,0–1,5 m vor die Kiste legen, statt in sie hinein (Vorbild `kisteOeffnen`).

## 6. Zombies im BR (offen, Robins Wunsch)

Im Raid bewachen Kolosse große Waffenkisten draußen. Die Kiste hat dann eine Extra-Waffe, mindestens „Selten“.
Für BR wäre das der Einstieg: wenige, starke Wächter an den besten Kisten statt einer Horde. Den Zombie-Teil hat BR heute nicht.

## 7. Anzeige beim Aufheben

- Hinweis am Boden: „<Stufe> <Name>“ in Stufenfarbe, dahinter ▲ (besser) oder ▼ (schlechter) als die eigene Waffe im selben Platz.
  Vergleich über `waffenWert(art, stufe)` aus `kampf.ts` (Schaden/s × Weite, Stufe eingerechnet).
- Fundkarte: neue Waffe ab „Selten“ → Karte mit Stufe, Name, Schaden, Magazin (1,8 s; am Handy oben unter der Uhr). Steckt in `haupt.ts`
  (`fundZeigen`). **BR-Schritt:** BR hat drei Waffenplätze – die Karte braucht dort den Platz-Wechsel als Auslöser statt `fern`/`nah`.

## 8. Bots und Härte

- Bots tauschen nie schlechter (`waffenWert`) und werfen Granaten/Molotows auf Pulks (≥ 3 Zombies im Kreis, keiner näher als 6 m,
  kein Mitspieler am Ziel). Steckt in `botKaempfen` im Raid-Raum.
- Horde: `horde.haerte` 0…1 je Phase. Nachrücker werden öfter Läufer/Axt/Koloss (`HAERTE_PLUS` in `zombies.ts`).
  Für BR passend: Härte an den Kreis koppeln (je kleiner der Kreis, desto härter).
- 19.12. Abend, Bot-Kampf (gemessen: Bot mit Pistole gegen je eine Art, 10 m, 8 Plätze):
  - Bot schießt mit Fernwaffe auch aus nächster Nähe und weicht unter 4 m zurück (vorher lief er auf 1,9 m heran und boxte –
    gegen den Koloss 16 s Faustkampf, jetzt 6,4 s mit 12 Schuss).
  - Ziel nur mit freier Sicht (`welt.strahl`) und ohne geparktes Auto dazwischen (`autoImWeg`, Abstand Linie–Wagenmitte < 1,2 m).
    Vorher leerte er das Magazin in Wände und Autos.
  - Gegen Westenträger zielt er zu 75 % auf den Kopf.
  Für BR: dieselben drei Regeln gelten 1:1 für Bots gegen Spieler (Sicht, Autos, Abstand halten).

## 9. Koloss: Ansturm und Beute

- Ansturm (`zombies.ts`, Konstanten `STURM_*`): Koloss mit freier Sicht auf sein Opfer in 5–13 m lauert 0,75 s, brüllt
  (`klang.bruellen`), rennt dann geradeaus mit 7,5 m/s bis 2,5 m hinter das Ziel. Treffer 35 + Stoß, Wand = 1 s benommen, 7 s Pause.
  Wer nach dem Lauern zur Seite geht, bleibt heil. Während des Lauerns liegt ein roter Warnstreifen (11 m) am Boden.
- Zombie-Zeile: das 9. Feld ist jetzt eine Bitmaske (1 brennt, 2 lauert, 4 rennt, 8 benommen), nicht mehr nur „brennt“.
- Toter Koloss lässt Beute fallen: Waffe eine Stufe besser + Munition, halb so oft eine Granate (Ereignis `kolossBeute`).
- **BR-Schritt:** passt zu Abschnitt 6 – ein Wächter-Koloss an der besten Kiste ist mit Ansturm ein echter Gegner.

## 10. Wichtig auch ohne Übernahme: Zombie-Clips ohne Root Motion

Die Tripo-Clips „gehen“ und „rennen“ tragen Root Motion (die Hüfte wandert je Schleife mit). Rennende Zombies wurden dadurch
bis zu mehreren Metern vor ihrer Trefferzone gezeichnet: Schüsse auf den sichtbaren Körper gingen daneben.
Behoben in `client/zombies.ts` mit `ohneWurzel()` (Trend der Hüftspur abgezogen, beim Rennen auch der feste Versatz).
Jetzt in allen Zuständen höchstens 0,3 m Abweichung. Wer dieselben Clips anderswo nutzt, braucht denselben Schritt.

## 11. Polizist mit Schutzweste (neuer starker Zombie)

- Art `polizist` (Index 6, `POLIZIST`), Feld `panzer: 0.3` an der Zombie-Art: Kugeln in den Körper machen 30 %, der Kopf zählt voll (×2).
  Granate, Molotow und Nahkampf wirken voll. Tot: Pistolenmunition, ein Drittel der Fälle Pistole/Revolver/Schrot.
- Treffer-Ereignis Feld [10] = 1, wenn die Weste die Kugel abfing: Client zeigt Funken + Blechklang statt Blut, Schadenszahl blaugrau.
- Bots zielen bei Westenträgern meist auf den Kopf.
- **BR-Schritt:** für BR der passende „Elite-Gegner“: zwingt zum Zielen, statt Dauerfeuer auf den Körper.
