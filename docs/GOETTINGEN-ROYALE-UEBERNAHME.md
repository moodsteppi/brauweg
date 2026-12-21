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
- 19.12. Abend: Die Weste ist eine aufgeblasene Kopie der Rumpfhaut am selben Skelett (`hautWeste` in `client/zombies.ts`). Sie biegt
  sich mit, und „POLIZEI“ sitzt per Planprojektion auf Brust und Rücken. Das Verfahren passt für jede Ausrüstung am Körper (Westen,
  Gurte, Rucksäcke als Haut).

## 12. Waffengefühl: Modelle, Trommel, Nachladen (19.12. Abend)

- **Tripo-Waffen:** Alle Fernwaffen außer dem Revolver sind jetzt Tripo-Modelle (`WAFFEN_TRIPO` in `client/dinge.ts`, Dateien
  `public/raid/modelle/waffe_*.glb`, je ~0,7–0,95 MB, 6–8 Tsd. Dreiecke). Neu: `waffe_mp`, `waffe_sturm`.
  - **BR-Schritt:** Dateien übernehmen und dieselbe Tabelle nutzen (Länge, Griffpunkt, Drehung).
- **Bewegliche Teile in gebackenen Waffen:** Eine Gruppe mit `userData.trommel` backt `waffeGebacken` getrennt, sie bleibt drehbar.
  Die Figur dreht die Revolvertrommel je Schuss um 60°.
- **Nachladen sichtbar:** `figur.laedt` kippt die Waffe vor die Brust (Langwaffe) bzw. neben den Kopf (kurz), die linke Hand greift
  ans Magazin, am Ende ein kurzer Ruck.
  - Andere Spieler bekommen den Zustand aus `BIT.LAEDT`, das der Raid-Server schon immer sendet.
  - **BR-Schritt:** Hat der BR-Server ein Lade-Bit, reicht eine Zeile im Client (`f.figur.laedt = …`).

## 13. Boss-Zombie „Bahnhofsriese“ (19.12. Abend)

- Art `riese` (Index 7, `RIESE`, `anteil: 0` → erscheint nie zufällig). Der Raum setzt genau einen auf den Bahnhofsplatz, gesetzt aus
  einem dösenden Zombie (`raum.riese`, auch in `RundeInfo.riese` für die Karte).
- Werte: 2.200 Leben, Größe 1,85, Schlag 40, kaum Rückstoß. Angriffe (alle in `gemeinsam/zombies.ts`):
  - **Ansturm** wie der Koloss, läuft aber 7 m übers Ziel hinaus. Ausweichen geht nur zur Seite.
  - **Stampfen**: 1,1 s Ankündigung (Bit 16 in der Zombiezeile), dann Schockwelle 6 m.
  - **Brockenwurf** in 6–30 m: 0,9 s ausholen (Bit 4096), danach Parabel mit Vorhalt, Einschlag 2,6 m.
  - Unter halbem Leben wütend: schneller, kürzere Pausen.
- Leine 38 m: geht heim und wirft dabei. Am Platz erholt er sich, wenn keiner trifft und keiner in der Nähe ist.
- Leben für den Lebensbalken: Bits 5–11 der Zombiezeile (Prozent + 1).
- Ereignisse:
  - `stampf` [x, y, z]
  - `brocken` [x0, y0, z0, x1, y1, z1, Flugzeit]
  - `einschlag` [x, y, z]
  - `riesefaellt` [x, y, wer]
  - dazu `kolossBeute` mit Stufe 4 für Säule und Funken
- Beute: legendäre Waffe, zweite epische/legendäre, Munition, 2 Granaten, Molotow, Erste-Hilfe-Kasten.
- Messung allein mit Sturmgewehr (Selten): Körper 14,5 s, Kopf 7,2 s. Siehe ABHAKLISTE.
- **BR-Schritt:** genau das, was Fortnite mit Bossen macht. Riese an einen festen Ort mit Tresor-Beute setzen, Totenkopf auf die
  Karte. Im BR lohnt ein zweiter Boss pro Runde (anderer Ort). Die Zombie-Logik ist dieselbe Horde-Klasse, es braucht nur den Platz.
- **Eigenes Modell** (Nachtrag 19.12. Abend): `modelle/riese.glb` (Tripo, 849 KB), gleiches 78-Knochen-Skelett wie `zombie.glb`.
  Acht Clips: idle, walk, swagger, run, slash, chop, hit, fall. Der Client lädt die Datei als eigene Vorlage
  (`rieseVorlage` in `client/zombies.ts`). Fehlende Clips kommen vom Zombie, ohne Datei ist der Riese der vergrößerte Zombie.
  Die Augen sitzen an den Knochen `L_Eye`/`R_Eye`. Die Vorlage wird hinter dem Ladebildschirm vorgewärmt, `geladen` wartet darauf.
  Für einen zweiten BR-Boss reicht ein weiteres Tripo-Modell im selben Rig plus eine Zeile im Lader.
- **Bots und der Riese** (`raum.ts`):
  - Sie weichen Brocken-Zielkreisen und dem Stampf-Ring aus und schießen dabei weiter.
  - Zum Riesen halten sie 9 m Abstand.
  - Ohne Fernwaffe ab Selten meiden sie den Bahnhofsplatz.
  - Messung: Siege 20/24 statt 13/24, tote Bots 1/24 statt 8/24.
  - In einer normalen Runde kommt kein Bot in die Nähe. Der Boss bleibt ein Ziel für Spieler.
- **Bots holen Truhen** (`botWache`):
  - Ohne Fernwaffe laufen sie über das Wegenetz eine freie Waffenkiste in bis zu 80 m an.
  - Mit Fernwaffe, Munition und mindestens 60 Leben holen sie bewachte Truhen in bis zu 160 m.
  - Nach 6 min haben 8 statt 3 Bots eine Fernwaffe.
  - Für den BR genau richtig: Bots werden mit der Zeit gefährlicher.

## 14. Eigene Kistenmodelle (19.12. Abend)

- Lattenkiste, Munitionskiste und Truhe sind jetzt Tripo-Modelle: `modelle/lattenkiste.glb`, `munitionskiste.glb`, `truhe.glb`, je ~100 KB und ~2.000–2.700 Dreiecke.
- `KISTEN_MODELLE` in `client/kisten.ts` lädt sie. `truheTeilen()` schneidet jedes Modell an der Deckelfuge in Kasten und Deckel, die Instanzen, das Öffnen, das Glimmen und die Lichtsäule bleiben unverändert. Ohne Datei bleiben die Grundformen.
- Das Material ist beidseitig, die Modelle sind nur Außenhüllen. So sieht man offen Innenwände und Boden.
- **Kistenhöhe je Sorte:** Die Munitionskiste ist jetzt 0,28 m hoch statt 0,52 m (`kisteHoehe` in `gemeinsam/kampf.ts`, im Client `HS`).
- **BR-Schritt:** Die BR-Kistenlogik (Mülleimer in `royale-kern`) kann dieselben drei Modelle nehmen. Für das Fortnite-Gefühl ist die Truhe mit Säule der wichtigste Teil.

## 15. Versorgungsabwurf (19.12. Nacht)

- **Server** (`gemeinsam/raum.ts` `abwurfSchritt`/`abwurfPlatz`, Zeiten `Runde.abwurfZeiten`):
  - Ankündigung `['abwurf', x, y, z, fallzeit, dreh]`.
  - Nach `ABWURF_FALL` (16 s) folgt eine Truhe mit Bit `KISTE_ABWURF` (256) und `['abwurf_da', id, x, y]`.
  - Inhalt: Waffe Stufe 3/4, Munition, 2 Granaten, Medkit.
  - Lärm plus 5 Zombies. Die Truhe steht in `bewacht`, damit bewaffnete Bots sie anlaufen.
- **Client** (`client/abwurf.ts`):
  - Fallschirm (Kugelkappe mit rot-weißen Bahnen) mit 8 Leinen und der Truhe aus `kisten.truheTeile()`.
  - Rauchzeichen aus Sprites, bis die Truhe offen ist.
  - Karte: `rundebild.abwuerfe`. Banner und Klang: `klang.abwurfAn`/`abwurfLandet`.
- **BR-Schritt:** In `royale-kern` passt der Abwurf zum Sturmkreis. Den Platz innerhalb des nächsten Kreises wählen und die Ankündigung an die Kreisphasen hängen. Das Client-Modul kann unverändert mit.

- **Nachtrag 19.12. Nacht:**
  - **Flugzeug:** Ein Transportflugzeug (Tripo, `modelle/flugzeug.glb`, 125 KB) überfliegt den Platz mit 70 m/s. Die Truhe erscheint, wenn es darüber ist. Mit Überflugklang (`klang.flugzeug`) und drehenden Propellerscheiben.
  - **Landeplatz** nahe dem Kern (380 m um die Mitte der letzten sauberen Zelle).
  - **Bots:** Bewaffnete Bots holen Abwürfe aus 450 m, unbewaffnete aus 250 m (Messung `abwurfbots.ts`: 6 von 9 geöffnet statt 0 von 6).
  - **Korrekturen:** NaN bei Fallende behoben; der Rauch blendet nahe der Kamera aus.

## 16. Waffendichte: Truhen mit Waffe (19.12. Nacht)

- **Vorher:** Messung `werkzeug/proben/waffenbestand.ts` (24 Bots, ganze Karte): nur 77 Fernwaffen in 6.764 Kisten, fast alle in Munitionskisten. Nach 3 min hatten 5 von 22 Bots eine Fernwaffe.
- **Jetzt:** Robins Wunsch „Spieler sollen alle Waffen haben“. Wie im BR bekommt eine Truhe zu 75 % eine Fernwaffe samt passender Munition, ein Spind zu 30 %.
  - Gewichte: Pistole 30, Schrot 20, MP 18, Revolver 12, Jagdgewehr 10, Sturmgewehr 10.
  - Die Seltenheit würfelt wie immer beim Öffnen.
  - Eigener Zufall, die Raumfolge bleibt.
- **Ergebnis:** 1.024 Fernwaffen. Nach 1 min sind 10, nach 2 min 17, nach 3 min 19 und nach 5 min 23 von 24 Bots bewaffnet.
- **Bots:** Ohne Fernwaffe laufen sie jetzt auch freie Truhen an, nicht nur Munitionskisten.
- **Für Tom:** Im royale-kern die Truhen-Beute genauso garantieren (Fortnite-Prinzip: Truhe = Waffe).
- **Offen:** Mit fast allen bewaffnet leben nach 8 min noch 23 von 24. Die Zombies müssen dafür später härter werden, oder die Zone muss schneller drücken.
- Munition (Messung `waffenbestand.ts`): Bewaffnete Bots haben über die ganze Runde im Median 32–51 Schuss, nur 1–4 liegen unter einem Magazin.
- **Gegenzug Zombies** (Messung `rundenausgang.ts`): Mit Truhenwaffen starben nur noch 2–4 Bots je Runde durch Zombies statt 9–12.
  - Härtekurve der Nachrücker jetzt 0,3/0,7/1,0/1,4/1,8 je Phase (`Raum.haerteKurve`).
  - Grundanteile: Schlurfer 0,6, Axt 0,13, Koloss 0,045, Polizist 0,06.
  - Ergebnis: 3–6 je Runde.
  - Für Tom: Im BR genauso mitziehen, wenn die Truhen Waffen garantieren.
- **Abwurf am Geschehen:** Er landet 120–280 m neben einem zufälligen Lebenden (Menschen zu 70 %). Ein neuer Abwurf lenkt Bots um. 7 von 9 werden geöffnet.

### Nachtrag 20.12. Nacht: Wer tötet?

`werkzeug/proben/rundenausgang.ts` (Raid-Werkstatt) zählt jetzt Tode je Zombieart.

- **Bisse:** Über eine ganze Runde mit 24 bewaffneten Bots gibt es nur 12–23 Bisse, fast alle von Kolossen.
- **Tote:** Die Zombie-Tode (2–5) gehen auf Koloss und Riese.
- **Folgerung für ein BR mit vollen Waffen:** Die Masse (Schlurfer, Läufer) ist gegen gute Schützen Kulisse. Gefahr entsteht durch Zähe und Bosse. Für Menschen nicht gemessen.
- **Hebel, falls es sich zu leicht anfühlt:**
  - Pulk statt Einzelgänger auf Lärm
  - Läufer-Sprint
  - mehr Kolosse ab Tag 2

### Nachtrag 20.12. Nacht: Bots am Bahnhof

- **Kreislauf:** Bots liefen gegen den Palmenkübel vor dem Bahnhofscafé (1,1 m, auf der Wegkante) und kamen in einen Kreislauf aus Neuplanen und Rücklauf. In einer von drei Runden saßen 18 Bots bis Rundenende fest.
- **Jetzt:** Ein Umweg in Kniehöhe (`botRunde`) und, wenn er doch hängt, das Umsetzen nach dem zweiten Hänger am selben Ziel.
- **Letzter Abwurf:** Zwei von drei Bots holen den letzten Abwurf (Nacht 2), bevor sie zum Ausgang gehen.

## Nachtrag 20.12. (03:25): Klang und Nachladen im gemeinsamen Raid-Client

Der BR-Client (`raid/br/haupt.ts`) nutzt `../client/klang.ts`, `figur.ts`, `effekte.ts` und `stimmung.ts` mit. Seit #898/#899 gilt:

- **Nachladen:** `klang.nachladen(art, dauer, fehlend)` spielt je Waffe ein eigenes Geräusch über die Ladedauer. Ohne Angaben (so ruft BR es heute auf, Zeile ~330) kommt immer das Pistolen-Geräusch über 1,5 s, vorher waren es zwei Klicks. Für BR reicht eine Zeile statt `klang.nachladen()`:
  ```ts
  const fehlt = (DINGE[art].waffe?.magazin ?? 6) - i.magazin; klang.nachladen(art, t, fehlt); figur.ladeStart(art, t, fehlt);
  ```
  Dazu für das fallende Magazin (Pistole/MP/Sturm) nach ~0,2 s `effekte.magazinFaellt(figur.handLage(new THREE.Vector3()).setY(…-0,12), ich.z, art)`, Beispiel in `raid/client/haupt.ts`.
- **Abbruch:** `klang.nachladenAus()` beim Waffenwechsel mitten im Laden.
- **Molotow:** `klang.molotow(abstand, pan)` (Glas plus Wusch) statt `bumm`.
- **Feuer:** `stimmung.naechstesFeuer(x, z)` plus `klang.knistern(d, pan, groesse)` – im Raid alle 0,12–0,40 s für das nächste Feuer bis 14 m.
- **Schrei:** `effekte.schreiWelle(x, y, boden, weite)` zeigt die Ringwelle (BR hat keine Zombies, nur zur Info).
- **Zombie-Looks** (Koloss-Panzer, Bläher-Beulen, Läufer-Shirt, Schreier-Megafon) stecken in `raid/client/zombies.ts`. Diese Datei nutzt BR nicht.
- **Waffe ziehen** (#906): `figur.ts` bewegt die Waffe beim Wechsel von unten hoch, das passiert im BR automatisch mit. Den Klang ruft der Raid in `haupt.ts` beim Wechsel der gehaltenen Art auf: `klang.ziehen(art)`. Der BR-Client braucht die gleiche Zeile.
- **Koloss gepanzert** (`gemeinsam/zombies.ts`, 20.12.):
  - Werte: `panzer: 0.6`, Leben 420. Körpertreffer machen 60 % Schaden mit Metallfunken und Blechklang wie beim Polizisten, Kopftreffer vollen.
  - Bots zielen beim Koloss nicht bevorzugt auf den Kopf (`raum.ts`, Zielwahl).
  - Falls der royale-kern eigene Zombiewerte hat: dort mitziehen.
- **Nachthorde als Pulk** (#911–#913, `gemeinsam/raum.ts` + `zombies.ts`): nur im Raid-Raum, nachts alle 40 s je Mensch 7 Zombies. Sie laufen über das Straßennetz auf den Spieler zu. Neues Ereignis `['pulk', spielerId, richtung, anzahl]`, der Client spielt dazu `klang.pulk(pan)` und zeigt eine rote Meldung mit Himmelsrichtung (`melden(text, true)`). Der BR hat keine Nacht, das gilt dort nur, falls ihr eine Nachtphase einbaut.
- **Zielfernrohr Jagdgewehr** (20.12., `client/haupt.ts` + `index.html` `#fernrohr`):
  - Gewehr voll gezielt ergibt Bildwinkel 13°, runden Ausschnitt, ausgeblendete Figur und Drehen ×0,28.
  - Das Element hängt direkt hinter dem Canvas, damit die HUD darüber bleibt.
  - Für den BR: im eigenen `haupt.ts` den Block mit `fernrohrAnteil` übernehmen (Kamera-Bildwinkel, Drehen, Figur ausblenden).
- **Schuss geht zum Fadenkreuz (`zielG`, 20.12., wichtig auch für den BR):**
  - Die Schulterkamera sitzt beim Zielen 1,55 m rechts. Der Server schoss bisher parallel daneben, jede Kugel lag 1,55 m links vom Fadenkreuz.
  - Neu im Kern: Das Eingabefeld `zielG` (Schussrichtung in rad) gilt, wenn es höchstens 0,6 rad vom Blick abweicht.
  - Der Raid-Client rechnet es in `zielGier()` (`client/haupt.ts`) aus.
  - **Im BR nachgesehen (nur gelesen):** Der BR hat denselben Fehler.
    - `royale-kern/src/raum.ts` Zeile ~405 schießt mit `e.blick`.
    - `br/haupt.ts` hat dieselbe Schulterkamera (`zielRechts` 1,55, bei anderen Skins als der Kuh 1,85 m).
    - Übernahme: im royale-kern `zielG` wie im Raid-Kern (`sg`, gleiche 0,6-rad-Grenze, auch für die Spur), im BR-Client `zielGier()` mit dem dort gültigen `zielRechts` und `e.zielG` beim Zielen und Schießen setzen.
- **Munition sammelt sich von selbst** (20.12., `gemeinsam/raum.ts` `muniEinsammeln`, Schalter `Raum.muniSelbst`): Menschen bekommen Munition in 1 m alle 0,2 s ohne Taste. Für den BR im royale-kern nachbauen, falls gewünscht (Fortnite macht es so).
- **Waffe in der Hand in Stufenfarbe** (20.12., `client/figur.ts` `waffe(nr, stufe)` + `stufeFaerben`): Der Raid-Client übergibt die Stufe der gehaltenen Waffe aus dem Inventar. Im BR genügt derselbe Aufruf mit der Stufe aus dem royale-Inventar.
- **Abschuss-Feld, „N übrig · M erledigt“, Abschuss-Bestätigung** (20.12., `client/haupt.ts` `feldMelden`/`feldEintrag`, `#feld`, `#lebend`, `#erledigt`, `klang.erledigt()`): Das passt zum BR noch besser als zum Raid.
  - Voraussetzung im Kern: Das Ereignis `tot` trägt als 4. Feld die Waffe des Schützen (`artNr(aktiveWaffe(von.inv))`).
  - Am Handy zeigt das Feld nur zwei Zeilen.
- **Spielernamen säubern** (20.12., Raid-Kern `beitreten`): Bisher wurde nur auf 20 Zeichen gekürzt, im Raid landeten Namen in der Endtabelle per `innerHTML`. Ein Name `<svg onload=alert()>` (20 Zeichen) hätte bei allen Skript ausgeführt.
  - Im BR-Client fand ich keine Namen in `innerHTML`.
  - Der royale-kern `beitreten` säubert aber auch nicht. Wer dort das Abschuss-Feld übernimmt, sollte dieselbe Zeile übernehmen: `name = String(name).replace(/[<>&"'\`]/g, '').trim().slice(0, 20) || 'Bro'`.
- **Schutzweste = Schild** (20.12., `gemeinsam/kampf.ts` `weste`, `SCHILD_MAX`/`WESTE_SCHILD`, `schildAbfangen`, Typ `schild`; `raum.ts` an allen Schadensstellen außer Seuche/Sturz; Client `#schild` + `dinge.ts` Modell `weste`): Das ist der Schild aus dem Battle Royale.
  - Für den BR im royale-kern dieselben drei Teile übernehmen: Art hinten anhängen, `aufheben`-Zweig, `schildAbfangen` vor jedem `leben -=`.
  - Im BR passt zusätzlich ein Schild-Trank (klein 25 bis 50, groß 50 bis 100) statt der Weste.

## Raketenwerfer (20.12.)
- Die Arten `werfer` und `muni_r` hängen in `kampf.ts` hinten an ARTEN, die Nummern der übrigen bleiben. Konstanten: `RAKETE_V = 42`, `RAKETE_R = 5`.
- In `raum.ts` wird der Schuss mit `art === 'werfer'` in `handeln` abgezweigt: Es entsteht kein Strahl, sondern ein Eintrag in `raketen`. `raketenBewegen` prüft in 4 Unterschritten Wand, Boden, Zombie und Spieler und ruft dann `wucht()` auf.
- Ereignisse: `rakete` (id, Schütze, Lage, Geschwindigkeit). Beim Aufschlag kommt `granate` mit [5] = 1.
- Client: `granaten.ts` enthält `rakete()` (Flug + Rauchspur), der Klang heißt `klang.rakete`.
- Für Royale: Den Werfer nur in Abwürfen oder seltenen Truhen ausgeben. Bots nehmen ihn nicht, sie würden sich auf kurze Entfernung selbst treffen.

## Warte-Lobby (20.12., Robins Idee wie Fortnite)
- `Raum.warteStarten(sek)`: Bis zum Absprung stehen alle am Markt, Waffen liegen, Zombies stehen in zwei Ecken, Spieler nehmen keinen Schaden und sind nach dem Tod in 2 s wieder da. Danach wird alles zurückgesetzt und alle springen ab.
- Sinn: Shader, Modelle, Effekte und Kacheln laden, während man sich einschießt. Online im Schnitt 45 FPS nach dem Absprung statt 36, kein Einbruch auf 14 in den ersten Sekunden.
- Für Royale: Die Lobby gehört vor den Bus. Dieselben Schalter (kein Spielerschaden, schnelle Wiederkehr, Inventar am Ende leeren) passen in `royale-kern`.
