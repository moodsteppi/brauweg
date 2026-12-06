# Brosiedler — Umsetzung (One-Shot, Nacht 28./29.11.2026)

Gehört zu `docs/BROSIEDLER-PLAN.md`. Robin hat die Proben am 29.11.2026
freigegeben und folgende Vorgaben gemacht:

- **Gebäude Weg A**, gemalt, aus **4 Blickrichtungen**. Die Kamera dreht in
  90°-Schritten.
- Alles als **ein PR**.
- Die Wirtschaftsregeln **Steuer-Sockel 40 %** und **Vorhut 2 Häuser** sind
  abgesegnet.

Diese Datei ist der Vertrag zwischen den Teilen, die parallel entstehen.

## Neu am 29.11.2026, 1:40 Uhr (Robin, per Pop-up). Gilt vor allem anderen hier

Robins Ziel: „das marktführende Siedlerspiel auf dem Handymarkt“, grafisch auf
einem richtig hohen Niveau.

- **Gebäude sind echte 3D-Modelle** (`.glb`) und keine gemalten Bilder mehr.
  Der Weg ist derselbe wie bei Golf neu (`docs/ASSETS-GOLF-NEU.md` auf
  `origin/golf-neu`, Abschnitt 8): codex malt EIN Konzeptbild, TripoSG baut
  daraus lokal auf der Grafikkarte die Form, gefärbt wird aus dem Konzept,
  Blender exportiert. Werkzeuge unter `D:/Claude/tools/3d-lokal`. Damit
  gelten echtes Licht, Schatten, freie Drehung und Animation. Der Abschnitt
  „Blickrichtung r“ unten ist damit hinfällig.
- **Grafik-Standards (alle gewählt):**
  - **Lebendige Welt:** Wind in den Bäumen, Rauch aus Schornsteinen, Wellen und
    Schaum an der Küste, Vögel, Wolkenschatten, Träger mit Waren,
    Bau-Animation mit Gerüst.
  - **Tag/Nacht und Wetter:** Fenster und Laternen leuchten, dazu Regen und
    Nebel.
  - **Kino-Look:** Miniatur-Unschärfe am Rand, Bloom, Farbabstimmung, weiche
    Schatten, Wasser mit Tiefenfarbe und Spiegelung.
  - **Weiches Gelände:** Höhenfeld mit gemalten, kachelbaren Bodentexturen
    (Splat), keine Klötze.
  - Alles in Qualitätsstufen, damit es auf schwächeren Handys herunterregelt.
- **Inseln groß:** Welt 256×256. Die Startinsel hat rund 70×70 Felder
  Bauland, große Inseln 50–80, mittlere 30–45, kleine 15–25, insgesamt 10–14
  Inseln.
- **Codex sparsam:** Das Limit ist knapp. Bilder gehen vor, codex prüft am
  Ende mit `codex exec review --base origin/staging` und einer Spielbewertung
  („ist das releasefertig?“). Robin will, dass Claude und codex sich einig
  sind, dass es ein fertiges Spiel auf Top-Niveau ist.
- **Grafikkarte:** Brosiedler und Golf teilen sich die RTX 3070 die ganze
  Nacht gleichberechtigt (Robin, an die Golf-Sitzung). Die Sperre gilt immer
  nur für EIN Modell (rund 4 Minuten), danach wird sie freigegeben. Sie gilt
  auch vor Blender-Schritten. Wer TripoSG startet, legt vorher
  `D:/Claude/tools/3d-lokal/GPU.lock` mit Inhalt „brosiedler“ an, und gibt
  es eine solche Datei schon, wartet er, bis sie weg ist.

## Abweichung vom Plan

Der Kern wohnt vorerst **im Client** unter
`packages/client/src/minispiele/brosiedler/kern/` und nicht als eigenes
Paket `packages/game-brosiedler`. Es ist trotzdem eine reine Logikbibliothek:
kein DOM, kein React, kein three, kein `Math.random`, keine Uhr. Ein Umzug in
ein Paket ist später reines Verschieben. Der Grund: Ein neues Workspace-Paket
braucht `npm install` auf jedem Rechner (CLAUDE.md, fehlender Symlink). Das
war für eine Nacht ohne Aufsicht zu riskant.

Gespeichert wird **auf dem Gerät** (`localStorage`, drei Plätze). Seit dem
05.12.2026 sichert `oberflaeche/wolke.ts` zusätzlich am Server (Tabelle
`siedlung_stand`, Migration 0050, Route `/api/brosiedler` als Funktion
`brosiedler` im Umfang). Das Gerät bleibt maßgeblich: Hochgeladen wird 20 s
nach einer Sicherung und sofort beim Wechsel in den Hintergrund, gzip-gepackt
(Demo-Siedlung: 535 kB roh, 60 kB gepackt). Beim Öffnen des Menüs gewinnt je
Platz der neuere Stand; Löschen bleibt am Server als Grabstein, damit ein
zweites Gerät den Platz nicht wieder hochlädt. Anders als im Plan: Der Stand
liegt als gepackter Text, nicht als jsonb — der Server liest ihn nie.

Klänge (`oberflaeche/klaenge.ts`, seit 05.12.2026) nehmen nur vorhandene Töne
aus `klang.ts`: Bauen, Abriss, Fehler, Blätter, Aufstieg, Inseln, Piraten. Je
Auffrischen klingt nur der wichtigste Ton, derselbe höchstens alle 1,5 s.

## Ordner

```
packages/client/src/minispiele/brosiedler/
  kern/          reine Logik + Tests (Agent „Kern")
  buehne/        R3F-Bühne: Gelände, Wasser, Gebäude-Sprites, Leute, Schiffe
  oberflaeche/   React-Oberfläche: Bauleiste, Tafeln, Leisten, Menüs
  Brosiedler.tsx Einstieg (Spielstand wählen, Spiel)
packages/client/public/brosiedler/
  geb/<id>-<r>.webp   Gebäude, r = 0..3 (Blickrichtung)
  schiff/<id>-<r>.webp
  ui/…                Symbole der Waren (<ware>.webp)
```

## Gebäude-Ids (verbindlich für Kern, Bilder und Oberfläche)

| Gruppe | Id | Größe | Hinweis |
| --- | --- | --- | --- |
| Wohnen | `huette` | 1 | Stufe 1 Bauern |
| Wohnen | `fachwerkhaus` | 1 | Stufe 2 Bürger |
| Wohnen | `buergerhaus` | 1 | Stufe 3 Kaufleute |
| Wohnen | `stadtpalais` | 2 | Stufe 4 Adel |
| Öffentlich | `kontor` | 3 | am Ufer; Lager, Einfluss, Hafen |
| Öffentlich | `lagerhaus` | 2 | Lager + Einfluss im Binnenland |
| Öffentlich | `marktplatz` | 3 | Dienst |
| Öffentlich | `kapelle` | 2 | Dienst |
| Öffentlich | `wirtshaus` | 2 | Dienst |
| Öffentlich | `badehaus` | 2 | Dienst |
| Rohstoff | `holzfaeller` | 2 | fällt je Holz einen Baum im Umkreis 5; ohne Wald steht er still |
| Rohstoff | `foerster` | 1 | pflanzt Bäume im Umkreis 5 (seit 29.11.2026) |
| Rohstoff | `fischer` | 2 | am Ufer |
| Rohstoff | `obstgarten` | 2 | ⚑ obst |
| Rohstoff | `schaffarm` | 2 | |
| Rohstoff | `weizenfeld` | 2 | |
| Rohstoff | `hopfengarten` | 2 | ⚑ hopfen |
| Rohstoff | `weinberg` | 2 | ⚑ wein (Südinseln) |
| Rohstoff | `imkerei` | 2 | |
| Rohstoff | `goldmine` | 2 | ⚑ gold, am Berg |
| Rohstoff | `erzmine` | 2 | ⚑ erz, am Berg |
| Rohstoff | `lehmgrube` | 2 | |
| Rohstoff | `sandgrube` | 2 | am Strand |
| Werkstatt | `mosterei` | 2 | obst → most |
| Werkstatt | `muehle` | 2 | weizen → mehl |
| Werkstatt | `baeckerei` | 2 | mehl → brot |
| Werkstatt | `weberei` | 2 | wolle → kleidung |
| Werkstatt | `brauerei` | 2 | hopfen + weizen → bier |
| Werkstatt | `kelterei` | 2 | trauben → wein |
| Werkstatt | `kerzenzieher` | 2 | wachs → kerzen |
| Werkstatt | `goldschmied` | 2 | gold → schmuck |
| Werkstatt | `saegewerk` | 2 | holz → bretter |
| Werkstatt | `ziegelei` | 2 | lehm → ziegel |
| Werkstatt | `schmelze` | 2 | erz + holz → eisen |
| Werkstatt | `schmiede` | 2 | eisen → werkzeug |
| Werkstatt | `glashuette` | 2 | sand + holz → glas |
| Hafen/Wehr | `werft` | 3 | am Ufer; baut Schiffe |
| Hafen/Wehr | `wachturm` | 1 | Kampf: schützt Kontor/Küste |

Schiffe: `handelsschiff`, `kriegsschiff`, `piratenschiff`.

**Blickrichtung r (HINFÄLLIG seit 1:40 Uhr, siehe oben):** Die Bilder zeigen das Gebäude aus der Schrägsicht (etwa
35° von oben), mit einer Ecke zum Betrachter. r = 0 ist die Ansicht der Probe.
r = 1, 2 und 3 sind jeweils um 90° weiter gedreht, und zwar die
**Kamera gegen den Uhrzeigersinn um das Gebäude**, von oben gesehen. Der
Eingang zeigt bei r = 0 nach vorn links.

Ein Gebäude mit Drehung d (0–3), angesehen aus Kamerarichtung k (0–3),
nimmt das Bild `r = (k - d + 4) % 4`. Robin legt mit der Drehung beim Bauen
fest, wohin der Eingang zeigt, die Kamera dreht dazu.

## Kern-Schnittstelle (Agent „Kern" legt sie in `kern/index.ts` fest)

- `neuesSpiel(einstellungen): Spielstand`: Saat, Zahl der Bots (0–3), Stärke,
  Kampf an/aus.
- `befehl(stand, spieler, befehl): Ergebnis`: Bauen, Abreißen, Straße,
  Stilllegen, Route anlegen/ändern, Schiff bauen, Ware kaufen/verkaufen beim
  Händler, Angriff.
- `takt(stand, n = 1): Spielstand`: n Spielsekunden weiter. Deterministisch.
- `nachrechnen(stand, sekunden)`: der grobe Offline-Pfad, höchstens 8 h,
  unter 1 s.
- `sichtFuer(stand, spieler)`: alles, was die Oberfläche braucht (Lager je
  Insel, Bedarf je Haus, Bilanz, Ziele). Seit dem 29.11.2026 auch die
  Ursachen: je offenem Bedürfnis ein `grund` (`kein_markt`,
  `nicht_hergestellt`, `lager_leer`, `nicht_gebaut`, `stillgelegt`,
  `keine_strasse`, `ausser_reichweite`), je Haus `engpass`,
  `zufriedenheitSteigt` und `steueranteil`, und `eigen.engpass` für die
  ganze Stadt. Die Oberfläche rechnet diese Regeln nicht nach.
- `speichern(stand): string` / `laden(text): Spielstand`, mit
  Versionsnummer.

Die Oberfläche liest nur aus `sichtFuer` und schreibt nur über `befehl`.
