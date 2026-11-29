# Golf neu — Umsetzung

**Stand 28.11.2026.** Robin hat die Stilprobe abgenommen (`/probe/golf-neu`,
PR #451) und will den Rest als **einen großen Pull Request** wie bei
Tafelrunde. Was entschieden ist, steht in `docs/GOLF-NEU-PLAN.md`; dieses
Blatt sagt, wie es gebaut wird und wer welche Dateien anfasst.

**Seit dem 29.11.2026 ist Golf neu das normale Golf** (Robin nach dem Test
auf staging). Das alte Golf bleibt über `?golf=alt` erreichbar und rechnet
unverändert: dieselben Bildschirme, dieselben 60 Bahnen, dieselbe Physik.
Das war die Abnahmebedingung jedes Pakets und gilt weiter, solange es das
alte Golf gibt.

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

`?golf=alt` schaltet aufs alte Golf, `?golf=neu` zurück, gemerkt in
`localStorage` (wie `?tafelrunde=neu`, siehe Git-Verlauf von
`screens/Tafelrunde*.tsx`). Standard ist seit dem 29.11.2026 **neu**; bis
dahin war es alt. Damit das globale Quick-Play ebenfalls am neuen Tisch
landet, stehen die neuen Kurse in `SPIELARTEN` vorn (der Server nimmt die
erste Spielart als Vorgabe).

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

---

## 6. Schnittstelle für Bühne und Oberfläche (Paket A)

**Stand 29.11.2026: gebaut und geprüft. Die Namen stehen; die Zahlen
(Schwerkraft, Haftgrenze, Landung, Kistenzeit) sind Stellgrößen und können
sich beim Spielen noch ändern.** Was hier steht, liest die Bühne (B) und die
Oberfläche (C) aus dem Kern; nichts davon wird im Client nachgerechnet.
Alles liegt unter `packages/client/src/minispiele/golf/`. Zum Ausprobieren
gibt es `testbahnen.ts` (`TESTBAHN_HOEHE`: Rampe, Plateau, Stufe, Schanze,
Hügel, Mulde und drei Kisten; nicht im Katalog).

### 6.1 Wann was gilt

| Bahn hat | Modus | Es gilt |
| --- | --- | --- |
| weder `hoehen` noch `kisten` | egal | das alte Golf, Byte für Byte |
| `hoehen` | egal | Ball mit `z`/`vz`, Hang, Stufe, Flug |
| `kisten` | `fun` | Fähigkeiten zum Einsammeln; die gewürfelten Power-up-Felder und die alten Störschläge fallen an dieser Bahn weg |
| `kisten` | `klassisch` | Kisten liegen nicht da, niemand hält etwas |

Die Loch-Effekte des Fun-Modus (Roulette) gelten an den neuen Bahnen
unverändert. Schwerelos halbiert dort zusätzlich die Schwerkraft.

### 6.2 Der Ball (`Ball` in `physik.ts`)

| Feld | Typ | Bedeutung |
| --- | --- | --- |
| `z` | `number \| undefined` | Höhe der Ballunterseite über Bahnnull. Nur an Bahnen mit `hoehen` gesetzt, sonst `undefined` (dann ist es die 0). |
| `vz` | `number \| undefined` | Steig- bzw. Fallgeschwindigkeit in E/s. |
| `luft` | `boolean \| undefined` | Der Ball ist nach einer Stufe, einer Schanze oder einer Kuppe in der Luft. |
| `flugTakte` | `number` | wie bisher: Resttakte im Sprung eines Sprungfelds. An Bahnen mit Höhe zeigt `z` dabei einen Bogen über dem Boden. |
| `hand` | `Faehigkeit \| null \| undefined` | Was der Ball in der Hand hält (höchstens eine). `undefined` an Bahnen ohne Kisten. |
| `halt` | wie bisher | An Bahnen mit Kisten: was für den NÄCHSTEN Schlag scharf geschaltet ist (`turbo`, `magnet`, `geist`). |
| `wirkung` | wie bisher | Was im LAUFENDEN Schlag wirkt. |
| `eingefroren` | `boolean \| undefined` | Der Ball steckt im Eisblock: Der nächste Schlag zählt, bewegt ihn aber nicht. |

Lesehilfen (reine Funktionen, bitte diese benutzen statt der Felder):

```ts
// physik.ts
imFlug(b: Ball): boolean                      // Sprungfeld ODER in der Luft
ballHoehe(b: Ball, karte: Pick<Karte, 'hoehen'>): number   // z, sonst Bodenhöhe
SCHWERKRAFT, HAFTGRENZE, MAUER_HOCH (1,0), RAND_HOCH (0,5), STUFE_ANTEIL (0,5 × Ballradius)

// faehigkeit.ts
type Faehigkeit = 'turbo' | 'magnet' | 'geist' | 'schild' | 'bombe' | 'eisblock'
type Einsatzweise = 'scharf' | 'passiv' | 'zielen' | 'sofort'
EINSATZWEISE: Record<Faehigkeit, Einsatzweise>
inDerHand(b: Ball): Faehigkeit | null
scharf(b: Ball): Faehigkeit | null            // turbo/magnet/geist, wartet auf den nächsten Schlag
istEingefroren(b: Ball): boolean
```

`MAUER_HOCH` und `RAND_HOCH` gelten über dem Boden an der Stelle der Wand.
Im Flug prallt ein Ball an einer Bahnmauer nur ab, wenn seine Unterseite
tiefer ist als deren Oberkante. Der Bahnrand ist für die Physik in jeder
Höhe zu (kein Ball verlässt die Bahn); 0,5 ist nur die gezeichnete Höhe.

### 6.3 Gelände (`hoehe.ts`)

```ts
bodenhoehe(teile, x, y): number
gefaelle(teile, x, y, ziel): [number, number]
hatHoehe(karte): boolean
hoehenspanne(karte): { tief, hoch }
grundhoehe(teile, x, y): number               // nur Plateaus und Rampen, ohne Hügel
stufenVon(karte): readonly Stufe[]            // alle Kanten, an denen die Höhe springt
interface Stufe { seg: Segment; quer: 'x' | 'y' }   // quer = Achse, über die es hinauf/hinunter geht
```

`stufenVon` liefert achsenparallele Stücke. Wie hoch die Stufe an einer
Stelle ist, sagt `bodenhoehe` einen Hauch links und rechts davon; an der
Seite einer Rampe wächst sie von 0 bis zur vollen Höhe. Die Bühne kann
daraus die Seitenwände von Plateaus und Rampen bauen.

### 6.4 Kisten (`faehigkeit.ts`)

```ts
hatKisten(karte): boolean
mitFaehigkeiten(z: Partiezustand): boolean    // Fun-Modus UND Bahn mit Kisten, in diesem Loch
kisteDa(z: Partiezustand, i: number): boolean
kisteRest(z: Partiezustand, i: number): number   // Takte, bis Kiste i wieder da ist; 0 = liegt da
KISTE_R (0,7), KISTE_TAKTE (200 = 10 s)
```

Im Zustand: `z.aktuell.kistenBis?: readonly number[]` (je Kiste der Takt, ab
dem sie wieder da ist; `z.takt >= kistenBis[i]` heißt „liegt da"). Orte:
`karte.kisten[i]`.

### 6.5 Einsetzen

Einsetzen ist der vorhandene Zug **`ausloesen`** (`GolfZug.art`, Ereignis
`'ausloesen'`); an einer Bahn mit Kisten bedeutet er „die Fähigkeit in der
Hand einsetzen". Am Tisch: `Golfnetz.loeseAus(sitz, rx, ry, kraft)`. Im
örtlichen Lauf: `Lauf.setzeEin(sitz, rx, ry, kraft)`. Für eine ungezielte
Fähigkeit sind Richtung und Kraft ohne Bedeutung (`0, -1, 1`).

| Fähigkeit | `EINSATZWEISE` | Was der Zug tut |
| --- | --- | --- |
| `turbo`, `magnet`, `geist` | `scharf` | Hand → `halt`; wirkt mit dem nächsten eigenen Schlag. Jederzeit, auch während der Ball rollt. |
| `schild` | `passiv` | kein Zug: liegt in der Hand, bis er einen Ballstoß, eine Bombe oder einen Eisblock abwehrt. |
| `bombe` | `zielen` | Zielstelle `kraft · 16 E` vor dem Ball (`zielstelle` in stoerschlag.ts), zündet im nächsten Takt. |
| `eisblock` | `sofort` | trifft den Besten unter den anderen, die das Loch noch spielen (`eisblockZiel`). |

```ts
type Einsatzsperre = 'keine' | 'nichtJetzt' | 'schonScharf' | 'passiv' | 'fuehrt' | 'genutzt' | 'keinZiel'
einsatzsperre(z, sitz): Einsatzsperre | null   // null = darf jetzt
einsetzenErlaubt(z, sitz): boolean
eisblockZiel(z, sitz): number                  // Sitz oder -1
```

Fairness wie bei den Störschlägen: Bombe und Eisblock zieht nur, wer nicht
führt (im ersten Loch also niemand), höchstens eine Störung je Spieler und
Loch, kein Treffer auf einen fertigen Ball oder einen Geist, der Schild
wehrt ab und die Störung ist trotzdem verbraucht.

### 6.6 Effektereignisse (`Effektereignis`, in `quelle.effekte`)

Neu dazu (die alten bleiben):

| `art` | Felder | Wann |
| --- | --- | --- |
| `kiste` | `sitz, kiste, x, y, faehigkeit` | Ball sammelt Kiste `kiste` ein |
| `kisteWieder` | `kiste, x, y` | Kiste liegt wieder da |
| `einsatz` | `sitz, faehigkeit, x, y, ziel` | Fähigkeit eingesetzt; `x, y` ist der Ort der Wirkung (Bombe: Zielstelle), `ziel` der getroffene Sitz oder -1 |
| `eingefroren` | `sitz, von, x, y` | Ball von `sitz` steckt im Eisblock |
| `aufgetaut` | `sitz, x, y` | der ausgefallene Schlag: das Eis bricht |
| `landung` | `sitz, x, y, staerke` | Ball setzt nach einem Flug auf (`staerke` = Aufprall in E/s) |
| `schild` (alt) | `sitz, x, y` | **abgewehrt**: der Schild von `sitz` hat etwas abgefangen |
| `bombe` (alt) | `sitz, x, y` | die Bombe zündet |

### 6.7 Vorschau und Sicht

```ts
// eingabe.ts — letzter Parameter neu und optional
vorschau(zustand, sitz, rx, ry, kraft, karten, ziel, takte?, hoehen?: number[]): number[]
```

`hoehen` bekommt je Vorschaupunkt die Höhe der Ballunterseite (gleich viele
Einträge wie `ziel.length / 2`).

`GolfSicht.bahnsatz?: 'alt' | 'neu'` sagt, ob der Tisch einen neuen Kurs
spielt. Die neuen Spielarten tragen im Modul `neu: true` und in der `config`
`bahnsatz: 'neu'` (die Route `/api/games/golf/spielarten` reicht nur `config`
durch, der Client liest also `config.bahnsatz`). Ihre `config` ist
`{ kurs, bahnsatz: 'neu', modus: 'fun', variante: <kurs> }`, `runden` 6.
`lobbyDaten().neueKurse` liefert Name, Satz und Bahnkennungen der drei
Kurse; `lobbyDaten().kurse` bleibt die alte Liste.

### 6.8 Was B und C noch wissen müssen

- **Im Flug** ist `ball.luft` wahr und `ball.z` liegt über `bodenhoehe`; für
  den Schatten am Boden also `bodenhoehe(karte.hoehen, x, y)` nehmen. Ein
  schneller Ball hüpft auch über eine Kuppe (Ende einer Rampe aufs Plateau)
  ein paar Takte lang um Zentimeter — das ist gewollt und sieht richtig aus,
  eine `landung` meldet sich aber erst ab einem Aufprall von 2 E/s.
- **`Buehnenquelle.hoch`** soll `ball.z` überblenden wie den Ort: `Lauf.hoch`
  gibt heute den Wert des letzten Takts zurück, im Flug ruckelt das mit 20
  Bildern je Sekunde (Paket B/C, `lauf.ts`/`tischquelle.ts`).
- **Der örtliche Lauf** kennt jetzt `modus` (`new Lauf(karte, { …, modus:
  'fun' })`, sonst liegen keine Kisten da) und `setzeEin`. In `quelle.ts`
  fehlt das Gegenstück noch — Vorschlag: `darfEinsetzen(sitz): boolean` und
  `setzeEin(sitz, rx, ry, kraft): boolean`.
- **Der Knopf:** `inDerHand(ball)` zeigt, was er hält; `einsatzsperre(z,
  sitz)` sagt, ob Tippen jetzt etwas tut (`null`) oder warum nicht.
  `EINSATZWEISE[art]`: `scharf` und `sofort` setzen beim Tippen ein, `zielen`
  schaltet erst aufs Zielen, `passiv` hat nichts zu tippen. `scharf(ball)`
  leuchtet, bis der nächste Schlag es mitnimmt; dann steht es in `wirkung`.
- **Eisblock:** `istEingefroren(ball)` zeichnet den Block. Der Spieler muss
  ihn mit einem (beliebigen) Schlag zerbrechen; der zählt und bewegt nichts.
  Die Vorschau zeigt für einen eingefrorenen Ball deshalb keine Bahn.
- **`stoerschlag.ts` (`sperrgrund`, `ausloesenErlaubt`)** gilt nur an den
  alten Bahnen. An einer Bahn mit Kisten ist `ball.halt` nie eine Bombe.
- **Die Wörter** für die neuen Spielarten (`spielart.golf.burghof.name` …)
  stehen schon in `i18n/de|en/golf-neu.ts`; die Verträge
  (`vertrag/spielarten.test.ts`) sind damit grün.

### 6.9 Für Paket D: Bahnen bauen

**Kennungen.** Die 18 Kennungen stehen in `NEUE_KURSE` (kurse.ts) und
`NEUE_BAHNEN` (bahnen.ts) im Modul, mit Schwierigkeit:

| Kurs | Bahnen (Stufe) |
| --- | --- |
| Burghof | `neu-burghof-1-burgtor` (1), `-2-zugbruecke` (1), `-3-wehrgang` (1), `-4-burggraben` (2), `-5-turmtreppe` (2), `-6-thronsaal` (2) |
| Piratenbucht | `neu-piratenbucht-1-strand` (2), `-2-steg` (2), `-3-fasslager` (3), `-4-wrack` (3), `-5-kanonendeck` (3), `-6-schatzinsel` (4) |
| Eisberg | `neu-eisberg-1-eisscholle` (3), `-2-iglu` (3), `-3-gletscherspalte` (4), `-4-schanze` (4), `-5-kolonie` (5), `-6-gipfel` (5) |

Die Namen sind Vorschläge; wer einen ändert, ändert ihn an drei Stellen
(`NEUE_KURSE`, `NEUE_BAHNEN`, `vertrag/golf-neu.test.ts`). Eine Bahn ist eine
Datei `minispiele/golf/karten/neu/<kennung>.ts` mit `export const bahn`, mit
`kurs: '<kurs>'` und derselben `schwierigkeit` wie im Modul. **Wer eine
baut, streicht ihre Kennung aus `NOCH_OHNE_GEOMETRIE` in
`vertrag/golf-neu.test.ts`** — der Vertrag wird sonst rot. Den Katalog, mit
dem „Golf neu" rechnet, sammelt `neu/bahnkatalog.ts` (Paket C).

**Was `pruefeKarte` verlangt** (neben dem Alten): Höhenteile im Feld;
Rampe höchstens 1 auf 2; Hügel/Mulde höchstens 0,3 hoch je Radius; Höhen
zwischen −1,5 und 4; Abschlag und Loch mindestens 1 E von jeder Stufe und an
einem Ort, an dem ein Ball liegen bleibt (Gefälle bis 8 %); Kisten (höchstens
6) nicht in Wand oder Zone außer Sand und Eis, 0,9 E von Wänden, 0,7 E von
Stufen, 2 E von Loch, Abschlag und einander, vom Abschlag aus erreichbar und
von ihnen aus das Loch; keine Grube (seit dem 29.11.2026): Von jeder Stelle,
an die ein Ball von einem Abschlag aus rollen oder fallen kann, führt ein Weg
zum Loch (`grubenVon` in bot.ts).

**Was der Bot kann und was nicht.** Er findet Rampen (das Wegfeld sperrt
Stufen bergauf und führt an ihrer Unterkante einen Radius entfernt vorbei), spielt den Fuß einer Rampe an und dann hinauf, fällt über
Kanten hinunter, wenn das der kürzere Weg ist, und probt an jeder Bahn mit
Höhe jeden Schlag in der echten Physik. Er **plant keine Flüge**: Ein Loch,
das man NUR über eine Schanze erreicht (Insel, andere Seite einer Spalte),
gilt der Prüfung als unerreichbar. Jede Bahn braucht einen rollbaren Weg;
die Schanze ist die Abkürzung für Menschen.

**Faustwerte** (gemessen, Rasen, ohne Loch-Effekt; Kraft 0 bis 1):

| Ebene | Kraft 0,2 | 0,3 | 0,4 | 0,5 | 0,6 | 0,8 | 1,0 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Rollweite in E | 3,6 | 6,0 | 8,4 | 10,9 | 13,3 | 18,4 | 23,5 |

| Rampe (Start 3 E vor dem Fuß) | kleinste Kraft, die oben bleibt | Weite auf dem Plateau bei 0,6 / 0,8 / 1,0 |
| --- | --- | --- |
| 0,5 hoch auf 4 lang | 0,46 | 5,5 / 9,9 / 14,8 |
| 1 auf 6 | 0,58 | 1,6 / 8,3 / 14,0 |
| 1 auf 4 | 0,50 | 4,2 / 11,2 / 17,1 |
| 1 auf 2 (steilste erlaubte) | 0,44 | 8,4 / 15,5 / 24,4 |
| 2 auf 8 | 0,68 | rollt zurück / 6,5 / 13,7 |
| 2 auf 4 | 0,52 | 5,2 / 13,5 / 22,1 |
| 3 auf 6 | 0,60 | 1,5 / 11,0 / 20,1 |

Wer zu schwach schlägt, rollt die Rampe wieder hinunter und über den Fuß
hinaus (aus 2 E davor mit Kraft 0,4 an 1 auf 4: 0,7 E hoch, dann zurück bis
einen halben Schritt hinter den Start).
Eine Rampe mit bis zu 8 % Gefälle (1 auf 12,5) hält den Ball; alles
Steilere nicht. (Bis zum 29.11.2026 hielt sie ihn nur bis 3,9 %, darüber
kroch ein langsamer Ball bis an den Rand — siehe Haftung in `bewege`.)

| Sturz von einer Stufe: Tempo an der Kante → Flugweite | 3,6 E/s | 6,6 | 10 | 15,7 | 23,8 |
| --- | --- | --- | --- | --- | --- |
| Höhe 0,5 | 0,6 | 1,1 | 1,6 | 2,7 | 4,1 |
| Höhe 1 | 0,9 | 1,7 | 2,4 | 3,9 | 6,0 |
| Höhe 2 | 1,3 | 2,4 | 3,4 | 5,5 | 8,6 |
| Höhe 3 | 1,6 | 2,9 | 4,2 | 6,7 | 10,4 |

(Tempo 10 E/s hat ein Schlag mit Kraft 0,5 nach 4 E Rollen. Die Flugweite
ist Tempo mal Fallzeit; die Fallzeit aus der Höhe h ist √(h / 15) Sekunden.)

| Schanze von Bahnnull (Start 3 E vor dem Fuß): Flugweite hinter der Kante | Kraft 0,5 | 0,6 | 0,7 | 0,8 | 1,0 |
| --- | --- | --- | --- | --- | --- |
| 0,8 hoch auf 3 lang | 1,0 | 2,4 | 3,9 | 5,5 | 9,4 |
| 1 auf 4 | rollt zurück | 1,7 | 3,2 | 4,8 | 8,6 |
| 1 auf 3 | 0,7 | 2,5 | 4,2 | 6,4 | 11,1 |
| 1 auf 2 | 1,8 | 4,0 | 6,4 | 9,4 | 16,9 |
| 1,5 auf 3 | rollt zurück | 2,7 | 5,1 | 8,1 | 15,2 |
| 2 auf 4 | rollt zurück | 0,8 | 3,7 | 6,7 | 13,7 |

Der Scheitel liegt bei den flachen Schanzen kaum über der Kante (0,1 bis
0,3 E), bei 1 auf 2 und voller Kraft knapp 2 E darüber. Eine Bahnmauer
(1 E hoch) überfliegt nur, wessen Unterseite an der Mauer noch über ihrer
Oberkante ist — also von einem Podest ab 2 E oder dicht hinter einer steilen
Schanze. Eine Landung kostet bis zu einem Viertel des Tempos (ab einem
Aufprall von 8 E/s, das ist ein Fall aus gut 1 E).

**Sonst:** Ein Sprungfeld wirkt an Bahnen mit Höhe wie an flachen (es trägt
über alles hinweg, `z` zeigt nur einen Bogen) — nicht über eine Stufe werfen
lassen, die Höhe springt dann im Bild. Wasser, Portal und Strudel wirken nur
am Boden: Über einen Teich kann man fliegen, auch wenn er genau an der
Kante der Schanze beginnt (bis zum 29.11.2026 fing ihn das Wasser dort noch
im Unterschritt des Abhebens). Kisten gibt es nur im
Fun-Modus; an einer Bahn mit Kisten fallen die gewürfelten Felder weg.

## 7. Die Bühne (Paket B)

**Stand 29.11.2026: gebaut, Typen und Tests grün — im Browser noch nicht
angesehen** (gebaut wurde, während am Rechner gespielt wurde; die Sichtprobe
steht aus). Alles liegt unter `packages/client/src/minispiele/golf/neu/`.

### 7.1 Aufruf

```tsx
<Buehne quelle karte loch? sitz farben namen ziel onRueckfall? onBereit? flach? />
```

Die Bühne füllt ihr Elternelement und bringt ihre Leinwand selbst mit. **Kein
`key` je Loch und keine eigene `<Canvas>` darum:** Wechselt `karte` oder
`loch`, baut sie nur ihre Szene neu; Leinwand, Kacheln und Modelle des
Kurses bleiben stehen. `onBereit` meldet je Loch, wenn die Modelle da sind,
`onRueckfall` einmal, wenn statt 3D die Draufsicht steht (`'kein-webgl'`,
`'kontext-verloren'`, `'gewuenscht'`, `'fehler'` – ein Fehler in der Szene, den die
Leinwandwache fängt).

### 7.2 Was eine Quelle können muss (`quelle.ts`)

`karten`, `zustand()`, `vor(dtMs)`, `ort(sitz, ziel)`, `hoch(sitz)` (überblendet
wie der Ort), `darfSchlagen`, `schlage`, `darfEinsetzen`, `setzeEin`,
`effekte`, dazu optional `anteil()` (Bruchteil des laufenden Takts — damit
dreht das Drehkreuz zwischen zwei Takten weich weiter).

### 7.3 Was die Bühne aus der Bahn macht — für Paket D

- **`kurs`** der Bahn wählt Kacheln, Panorama, Licht und Kulisse
  (`kurse3d.ts`); ohne Angabe oder bei unbekannter Kennung steht der Burghof.
- **Die Kulisse** stellt `kulisseFuer(karte)` selbst auf, aus Größe, Loch-
  und Abschlagseite und einer Saat aus der Bahnkennung. Niemand setzt mehr
  Koordinaten. Der Blickfang steht hinter der Bahnkante, zu der das Loch vom
  ersten Abschlag aus liegt.
- **Türme** stehen von selbst an freien Enden gerader Mauern (Rechteckwand,
  mindestens 2,5 lang, 0,5 bis 1,4 dick, Ende nicht an der Bande und nicht an
  einer anderen Wand), höchstens vier je Bahn. Der Turm ist Schmuck und
  ragt seitlich rund 0,3 über eine Mauer von 1 Dicke hinaus — die Physik
  kennt nur die Mauer. Wer keinen Turm will, lässt die Mauer an der Bande
  oder an einer anderen Wand enden.
- **Mauern** sind 1 hoch (`MAUER_HOCH`), die Randbande 0,5 (`RAND_HOCH`) und
  folgt dem Gelände; liegt der Boden an der Bahnkante über oder unter dem
  Platz, steht darunter ein gemauerter Sockel.
- **Wasser** steht waagerecht auf der Höhe seines tiefsten Uferpunkts — in
  einer Mulde füllt es sie, an einem Hang sieht es falsch aus.
- **Sprungfeld, Portal, Strudel, Bumper, Drehkreuz** stehen eben auf der
  Bodenhöhe ihrer Mitte: nicht auf eine Rampe oder über eine Stufe legen.

### 7.4 Ablage der Grafik — für Paket E

Burghof: `/golf/neu/<datei>.webp`, `/golf/neu/modelle/<name>.glb`,
`/golf/neu/panorama-1.webp` und `-2`. Jeder weitere Kurs:
`/golf/neu/<kurs>/<rolle>.webp` mit den Rollen `bahn`, `umland`, `platz`,
`bande`, `mauer`, `sand`, `wasser`, `eis`, `dach`;
`/golf/neu/<kurs>/panorama-1.webp` und `-2`;
`/golf/neu/<kurs>/modelle/<name>.glb`. Welche Modelle ein Kurs erwartet und
was einspringt, solange eines fehlt, steht in `kurse3d.ts` (`modelle`,
jeweils `ersatz`). Eine fehlende Datei ist kein Fehler: Es springt die
genannte Burghof-Datei ein, sonst eine Farbe bzw. der Platz bleibt leer.

### 7.5 Ansehen

`/probe/golf-neu?bahn=burgtor|hoehe|zonen&kurs=burghof|piratenbucht|eisberg`,
dazu `&fall=zielen|rollen|uebersicht|jubel|eis|rueckfall`, `&kraft=0.85`,
`&effekt=wind|regen|riesenball|miniball|gummiwaende|zeitlupe|schwerelos`,
`&faehigkeit=turbo|magnet|geist|schild|bombe|eisblock` (Kopf von
`proben/golf-neu/ProbeGolfNeu.tsx`).
