# Golf neu — Umsetzung

**Stand 28.11.2026.** Robin hat die Stilprobe abgenommen (`/probe/golf-neu`,
PR #451) und will den Rest als **einen großen Pull Request** wie bei
Tafelrunde. Was entschieden ist, steht in `docs/GOLF-NEU-PLAN.md`; dieses
Blatt sagt, wie es gebaut wird und wer welche Dateien anfasst.

**Golf geht nicht in den nächsten Release.** Ohne den Schalter `?golf=neu`
bleibt alles, wie es ist: dieselben Bildschirme, dieselben 60 Bahnen,
dieselbe Physik. Das ist die wichtigste Abnahmebedingung für jedes Paket.

---

## 1. Was schon steht (Zweig `golf-neu`)

| Datei | Was |
| --- | --- |
| `minispiele/golf/hoehe.ts` | Bodenhöhe und Gefälle aus den Höhenteilen einer Bahn. Reine Rechnung, nur Grundrechenarten. |
| `minispiele/golf/karte.ts` | Neue, optionale Felder der `Karte`: `hoehen` (Plateau, Rampe, Hügel), `kisten`, `kurs`. |
| `minispiele/golf/neu/quelle.ts` | `Buehnenquelle`: woher die Bühne ihre Partie bekommt (örtlicher Lauf oder Tisch). |
| `minispiele/golf/neu/lauf.ts` | Örtlicher Lauf mit der echten Physik, erfüllt `Buehnenquelle`. |
| `minispiele/golf/neu/Buehne.tsx` | Die 3D-Bühne: Bahn, Bälle, Vorschau, Licht, Kamera. |
| `minispiele/golf/neu/Umgebung.tsx` | Himmel, Panorama, Wiese, Hofplatz, Kulisse, Fahnen, Wimpel. |
| `minispiele/golf/neu/stoffe.tsx` | Kacheln und Modelle laden, Körper bekacheln. |
| `minispiele/golf/neu/GolfPinguin.tsx` | Der Golfer mit Skelett (`stand`, `schlag`) und Schläger. |
| `minispiele/golf/neu/kamera3d.ts` | Zielblick, Schrägsicht, Übersicht, Zielen. |
| `public/golf/neu/` | Kacheln, Panorama und 18 Modelle des Kurses Burghof. |

## 2. Die Regeln, an denen sich alle Pakete halten

1. **Altes Golf bleibt Byte für Byte.** Eine Bahn ohne `hoehen` und ohne
   `kisten` rechnet genau wie vorher. Jeder neue Zweig in der Physik ist an
   diese Felder gebunden. Die vorhandenen Tests (`physik.test.ts`,
   `replay.test.ts`, `netz.test.ts`, `bot.test.ts`) bleiben unverändert grün;
   wer dort eine Erwartung ändern muss, hat das alte Golf verändert.
2. **Determinismus.** In Physik, Höhe und Fähigkeiten nur `+ − × ÷` und
   `Math.sqrt`, Zufall nur aus Saat, Loch und Sitz (wie `powerup.ts`), keine
   Uhr. Kein `Math.sin`, `Math.exp`, `Math.pow` mit krummem Exponenten.
3. **Der Client bildet keine Regel nach.** Die Bühne liest Zustand und Bahn;
   was ihr fehlt, wird ein Feld im Zustand oder in der Quelle.
4. **Alles auf Deutsch**, Kommentare erklären das Warum (`CLAUDE.md`).
5. **Rechner schonen.** Robin spielt nebenher. Nur gezielte Tests mit einem
   Worker (`npx vitest run <pfad> --pool=forks --poolOptions.forks.maxForks=1`)
   und `npx tsc --noEmit -p .` im Client, alles mit `nice -n 19`. Kein voller
   `npm test`, kein `npm run build`, kein Dev-Server, nichts auf der
   Grafikkarte. Den vollen Lauf macht die CI.
6. **Nicht committen in fremden Dateien.** Jedes Paket hat seine Dateien
   (Abschnitt 4). Braucht ein Paket etwas aus einem anderen, steht es als
   offener Punkt im Bericht.

## 3. Der Schalter

`?golf=neu` schaltet ein, `?golf=alt` aus, gemerkt in `localStorage` (wie
`?tafelrunde=neu`, siehe Git-Verlauf von `screens/Tafelrunde*.tsx`). Standard
ist **alt**.

- Mit Schalter öffnet Golf den neuen Bildschirm `screens/GolfNeu.tsx` und
  zeigt im Einstieg die drei neuen Kurse.
- Ohne Schalter sieht der alte Einstieg die neuen Kurse nicht: Die neuen
  Spielarten tragen in der Meta ein Kennzeichen, und der alte Bildschirm
  filtert sie heraus. Quick-Play ohne Schalter landet nie an einem neuen
  Tisch (eigene `variante`, also eigener Suchtopf).
- Landet ein altes Gerät doch an einem neuen Tisch, kennt es die Bahnen
  nicht und zeigt den vorhandenen Hinweis „neu laden“ (`Golfnetz.fehlend`).

## 4. Die Pakete

### A — Physik, Fähigkeiten, Modul, Bot

**Dateien:** `packages/game-golf/**`, im Client `minispiele/golf/`
`physik.ts`, `karte.ts`, `hoehe.ts`, `karten-pruefen.ts`, `bot*.ts`,
`powerup.ts`, `stoerschlag.ts`, `modifikator.ts`, `eingabe.ts`, `replay.ts`,
`sicht.ts`, neu `faehigkeit.ts`, jeweils mit Tests; `src/vertrag/` für Golf.
**Nicht:** `minispiele/golf/neu/`, `screens/`, `i18n/`.

**Höhe.** Der Ball bekommt `z` und `vz` (nur gesetzt, wenn die Bahn Höhe
hat). Am Hang beschleunigt ihn das Gefälle bergab (`gefaelle` aus
`hoehe.ts`), mit einer Stärke, bei der eine Rampe von 1 auf 4 Einheiten einen
mittleren Schlag spürbar bremst und ein zu schwacher Ball zurückrollt.
An einer **Stufe** (Höhensprung zwischen Nachbarorten): von oben fällt der
Ball und fliegt weiter (`z` über dem Boden, Schwerkraft, kein Rollwiderstand,
Landung mit etwas Tempoverlust); von unten ist die Stufe eine Bande, sobald
sie höher ist als ein Viertel des Balldurchmessers. Über eine **Schanze**
(Rampe, an deren hoher Kante es hinuntergeht) fliegt der Ball mit dem Tempo,
das er mitbringt. Im Flug gelten Banden nur, wenn der Ball tiefer ist als
ihre Oberkante (Bahnmauern 1,0, Randbande 0,5 Einheiten). Das Loch fängt nur
einen Ball, der am Boden ist. Ein Ball, der auf einem Hang liegen bleibt,
muss zur Ruhe kommen können (Haftgrenze), sonst darf niemand schlagen.

**Fähigkeiten zum Einsammeln** (ersetzen an Bahnen mit `kisten` die
gewürfelten Power-up-Felder und die Störschläge des Fun-Modus; klassisch
bleibt ohne):

| Kennung | Wirkung | Einsatz |
| --- | --- | --- |
| `turbo` | nächster Schlag mit mehr Kraft | scharf schalten, wirkt mit dem nächsten Schlag |
| `magnet` | das Loch zieht den Ball an | wie Turbo |
| `geist` | der nächste Schlag geht durch Bahnmauern | wie Turbo |
| `schild` | wehrt die nächste Störung ab | hält, bis er etwas abwehrt |
| `bombe` | stößt Bälle um den Zielort weg | gezielt wie ein Schlag |
| `eisblock` | friert den nächsten Schlag eines Gegners ein (er setzt einmal aus) | trifft den Führenden unter den anderen |

Rollt ein Ball durch eine Kiste, bekommt er eine Fähigkeit (höchstens eine
in der Hand; welche, kommt aus Saat, Loch, Kiste und Sitz). Die Kiste ist
dann für alle weg und kommt nach einer festen Zahl Takte wieder. Eingesetzt
wird, **wann der Spieler will**: ein eigener Zug über die Leitung (wie heute
`ausloesen`), auch während der eigene Ball liegt. Die Fairness-Grenzen der
Störschläge gelten weiter. Die Loch-Effekte des Fun-Modus (Wind, Regen,
Riesenball, Miniball, Gummiwände, Zeitlupe, Schwerelos) bleiben; wer einen
davon für die neuen Bahnen streichen will, begründet es im Bericht.

**Modul.** Drei neue Kurse (`burghof`, `piratenbucht`, `eisberg`) mit je
sechs Bahnkennungen `neu-<kurs>-<nr>-<name>`, als Spielarten mit eigener
`variante` und einem Kennzeichen „neu“ in der Meta. Bahnprüfung
(`pruefeKarte`) lernt die neuen Felder: Höhenteile innerhalb der Bahn, kein
Abschlag und kein Loch auf einer Stufe, Kisten erreichbar. Der Bot rechnet
mit der Höhe (er probiert Schläge in der echten Physik) und setzt
Fähigkeiten ein.

**Tests:** alte Tests unverändert grün; neu: Rollen bergauf und zurück,
Liegenbleiben am Hang, Sturz von der Stufe, Flug über die Schanze, Stufe als
Bande, jede Fähigkeit, Kiste weg und wieder da, zwei Geräte rechnen dieselbe
Partie (Prüfsumme), Vorschau stimmt mit dem Schlag überein.

### B — 3D-Bühne

**Dateien:** `minispiele/golf/neu/` `Buehne.tsx`, `Umgebung.tsx`,
`stoffe.tsx`, `GolfPinguin.tsx`, `kamera3d.ts`, neu `gelaende.tsx`,
`zonen3d.tsx`, `kulisse.ts`, `kurse3d.ts`, `effekte3d.tsx`;
`proben/golf-neu/`. **Nicht:** Physik, `screens/`, `quelle.ts` (nur lesen).

- **Gelände:** Boden aus `bodenhoehe` als Netz (feines Raster, Normalen aus
  `gefaelle`), Plateaus und Rampen mit Seitenwänden aus Mauerwerk, Hügel und
  Mulden weich. Die Rasenkachel läuft über das Gelände.
- **Ball:** steht auf `quelle.hoch(sitz)`; im Flug ein Schatten am Boden.
- **Alle Zonenarten in 3D:** Sand, Eis, Wasser (bewegt), Beschleuniger
  (laufende Pfeile), Portal (Ring mit Leuchten, Paarfarbe), Bumper,
  Strudel, Sprungfeld, Drehkreuz (dreht sich im Takt der Physik).
- **Kisten** und **Fähigkeiten** sichtbar: Kiste dreht sich und fehlt, wenn
  sie eingesammelt ist; Wirkung am Ball (Turbo-Schweif, Magnetlinie, Geist
  halb durchsichtig, Schild-Blase, Bombe, Eisblock).
- **Loch-Effekte:** Wind (Blätter in Windrichtung), Regen, Riesen- und
  Miniball (Größe aus `ballRadius`), Zeitlupe, Schwerelos.
- **Kulisse je Kurs** (`kurse3d.ts`): Kacheln, Panorama, Licht (Burghof am
  Tag, ein anderer Kurs am Abend), Modelle. `kulisseFuer(karte)` stellt die
  Teile selbst rund um die Bahn auf (Blickfang hinter dem Loch, Reihen an
  den Seiten, Bäume hinter dem Abschlag), aus der Größe der Bahn und einer
  festen Saat je Bahn. Keine Koordinaten von Hand je Bahn. Fehlt ein Kurs
  oder ein Modell, bleibt die Bühne spielbar.
- **Kamera:** bleibt über dem Gelände, schaut beim Zielen nie durch eine
  hohe Kulisse (Teile zwischen Kamera und Ball werden durchsichtig oder die
  Kamera hebt sich).
- **Rückfall:** ohne WebGL oder nach „Context Lost“ eine schlichte Draufsicht
  mit demselben Zielen; Meldung an den Aufrufer über eine Prop.
- **Leistung:** ein `Canvas`, Schattenkarte höchstens 2048, Modelle teilen
  Geometrie und Material, nichts je Bild neu anlegen.

### C — Spiel, Oberfläche, Schalter

**Dateien:** neu `screens/GolfNeu.tsx`, `minispiele/golf/neu/`
`tischquelle.ts`, `Kopfband.tsx`, `Kraftanzeige.tsx`, `Faehigkeitsknopf.tsx`,
`Scorekarte.tsx`, `Abschluss.tsx`, `Regelblatt.tsx`, `Ladebild.tsx`,
`Zielflaeche.tsx`, `neu.module.css`; `screens/Golf.tsx` (nur Schalter und
Filter); `i18n/de|en/golf-neu.ts`, `i18n/en/regeln-golf.ts`; Routing.
**Nicht:** Physik, `Buehne.tsx` und `Umgebung.tsx` (nur benutzen).

- **Tischquelle:** `Buehnenquelle` über `Golfnetz`/`Gleichschritt`, mit
  denselben weichen Ballorten wie der örtliche Lauf.
- **Bildschirm:** Einstieg (gemeinsamer Spieleinstieg mit Titelbild und den
  drei Kursen), Suche mit den Wartenden, Wartesaal mit Einladen-Blatt und
  Link teilen, Ladebild, Partie mit der Bühne, Scorekarte zwischen den
  Löchern, Abschluss mit Podest, Trophäen und „Noch einmal“, Regelblatt.
- **In der Partie:** Kopfband (Loch, Par, Timer-Medaille, Spielerschilder
  mit Farbe, Name, Schlägen), Kraftanzeige, Fähigkeitsknopf (zeigt, was man
  hält; Tippen setzt ein), Ansage der Loch-Effekte, Übersichtsknopf,
  Verlassen. Das Zielen aus der Probe wird ein eigenes Bauteil
  (`Zielflaeche`), das Probe und Partie teilen.
- **Texte** Deutsch und Englisch; die englischen Golf-Regeln fehlen bisher.
- **Schalter** nach Abschnitt 3.

### D — Die 18 Bahnen (nach A)

**Dateien:** `minispiele/golf/karten/neu/*.ts`, Katalog, Tests. Je Kurs
sechs Bahnen von leicht bis knifflig, Par 2 bis 4, jede mit EINER Idee, mit
Höhenteilen und zwei bis drei Kisten. Jede besteht `pruefeKarte` und wird
vom besten Bot in höchstens Par plus zwei gelöst. Die Probebahn „Das
Burgtor“ wird Burghof 1.

### E — Grafik für Piratenbucht und Eisberg

Kacheln, Panorama (einer der Kurse am Abend), je rund ein Dutzend Modelle,
Titelbild, drei Kursbilder. Erzeugt lokal wie beim Burghof
(`docs/ASSETS-GOLF-NEU.md`); die Modelle brauchen die Grafikkarte und
laufen nur, wenn Robin es freigibt.

## 5. Reihenfolge

A, B und C laufen gleichzeitig in eigenen Arbeitsbäumen vom Zweig `golf-neu`.
D beginnt, wenn A steht. E läuft nebenher. Am Ende wird alles in `golf-neu`
zusammengeführt, gegen `staging` geprüft und als ein Pull Request gestellt.
