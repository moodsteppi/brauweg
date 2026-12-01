# Release 02.12.2026: Adventskalender in den App Store

Drehbuch für morgen früh. Was vorbereitet ist und was in welcher Reihenfolge passiert.

## Schon fertig (auf staging)

- Adventskalender: Türchen 1–5 (Doppelkopf, Browort, Skat, BroChess, Kartenmanufaktur), Robins Tür-Film und Spielbilder, Tür beim App-Start.
- **Streng:** In der App ist nur spielbar, was hinter offenen Türchen steht. Alles andere ist ausgeblendet und gesperrt, auch die Shop-Angebote je Spiel.
- **Belohnung je Türchen:** Der erste Sieg schaltet ein Accessoire frei, das man im Kalender abholt. Doko-Doktorhut, Lesebrille, Frack, Monokel, Meisterrobe.
- Startseite: Spielen startet direkt, Bots/Online wählt man im Modus-Menü, „Aufgaben“ und „Belohnungen“ sind ein Knopf, der Kalender-Knopf trägt eine Girlande.
- iOS: Die Bilder der neuen Startseite sind im Paket, die App-Version steht auf **1.2**.
- 2D-Startbühne vorbereitet (`PINGUIN_2D`, aus bis zur Lieferung).

## Morgen früh, in dieser Reihenfolge

1. **Robins 2D-Lieferung einbauen** (falls da):
   ```bash
   cd packages/client && node src/figuren3d/lokal/pinguin-2d-einbauen.mjs <lieferordner>
   ```
   Das Skript prüft Maße, Alpha, Ecken und Fußlinie, wandelt nach WebP und trägt alles in `lobby.ts` ein. Was durchfällt, listet es auf. Danach Bildschirmfoto im Simulator, PR, Merge.
   **Fehlt die Lieferung, geht der Release trotzdem.** Es bleibt dann der heutige 3D-Pinguin.
2. **Release staging → main** (PR „Release: Adventskalender“). Danach den Rückfluss-PR als **Merge-Commit** freigeben.
3. **Variablen in Railway, Produktion, Dienst `@brauweg/server`**, beide **vor** dem Deploy:
   - `UMFANG`: `,startseite-gruppe` anhängen. Ohne diesen Eintrag zeigt die App die alte Startseite und keinen Kalender-Knopf.
   - `UMFANG_KALENDER=doppelkopf,browort,skat,brochess,kartenmanufaktur`
   - Prüfen: Die Startzeile im Log muss lauten `Kalender (5 Tuerchen, nur App, heute Tag 2)`.
4. **Store-Build gegen die Produktion**: `werkzeug/app/ios-testflight.sh` mit `API_BASE` **leer** in `ios-lokal.env` (heute steht dort staging).
5. **App Store Connect:** Version 1.2 anlegen, Build wählen, Text „Neu in 1.2“ eintragen, „Zur Prüfung einreichen“. Das macht Tom.

## Vorschlag „Neu in 1.2“

> Der BroweGGames-Adventskalender ist da! Jeden Tag öffnet sich ein Türchen mit einem neuen Spiel. Gewinne einmal und hol dir ein passendes Accessoire für deinen Pinguin. Außerdem: neue Startseite mit Gruppe, Spielen mit einem Tipp.

## Bekannt und offen

- Ab Türchen 6 ist noch nichts eingeplant (kommt mit dem nächsten Update).
- Android hat dieselbe `start/`-Liste in `web-uebernehmen.mjs`, die Bilder fehlen dort also auch.
- Die Webseite bleibt ohne Kalender. So gewollt: Der Kalender gilt nur in der App.
