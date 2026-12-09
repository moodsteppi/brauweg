# Eisberg-Gletscher – Bauplan und Stand

Dritte Strecke im **Stern-Cup** (Pokal Zwei), gebaut am 09.12.2026.
Kennung `eisberg`, Welt `gletscher`, Plan in
`packages/client/src/minispiele/kart/strecken.ts` (`EISBERG`, `EB`), Welt in
`buehne/Gletscherwelt.tsx`, Prüfung in `eisberg.test.ts`.

## 1. Vorgabe

- Robin wollte „mehr Strecken bis zu einem Cup 3“ und ließ offen, welche.
  Gewählt wurden Eisberg und Vulkan, wie die Golf-Expertenkurse. Gebaut
  wurde zuerst der Eisberg, die Heimat der Pinguine. Danach entschied Robin
  um: „Lass Vulkan und mach eis in Cup 2 dann hat der 4 volle Rennen“. Der
  Eisberg wurde damit das dritte Rennen im Stern-Cup, Göttingen soll das
  vierte werden.
- Inhalt: Eisschollen, Gletscherspalten mit Brücken, eine Eishöhle mit
  Kristallen, eine Rutschpassage auf Eis, Polarlichter und ein Iglu-Dorf.
- Rundenzeit wie Sofie und Weihnachtsmarkt: 80–90 s, drei Runden.
- Dicht wie eine Häuserschlucht. Kein leeres Weiß, der Horizont ist
  kaschiert (siehe `kart-szenerie-dicht`).

## 2. Die Runde (Bot ≈ 85 s, drei Runden)

Der Plan ist in Rohmaßen gezeichnet und mit `EB_MASS = 1,6` gestreckt.

1. **Iglu-Dorf** mit Start und Ziel. Festgefahrener Schnee (`schnee`)
   zwischen Iglus, Fischerhütten und Pinguin-Fans. Das Starttor ist aus Eis.
2. **Eisschollen-Brücke** (`bruecke`): Bohlen in weitem Bogen über die Bucht
   (Wasser bei −1,2), daneben Schollen mit Robben, Walrossen, Eisbergen und
   einer Walflosse.
3. **Ostufer:** Schneepiste, dann die **Serpentine** den Gletscher hinauf
   auf 26 m (`PLATEAU`). Bergseits stehen Eiswände, talseits Wehen, Kristalle,
   Eisnadeln und zwei Reihen Tannen.
4. **Gletscherplateau** nach Westen mit zwei **Spalten** (`SPALTEN`, 30 m
   tief), über jede führt eine Holzbrücke. In den Spalten leuchten Kristalle,
   oben stehen ein Holzturm, ein Festzelt und ein Eisbär.
5. **Kristallhöhle** (`tunnel`): eine Linkskurve unter einem Gewölbe mit
   Eiszapfen und leuchtenden Kristallen, der Boden ist blankes Eis. Die
   Szene dunkelt darin auf 38 % ab (`Hoehlenlicht`).
6. **Eisrutsche** (`eis`, `griffVon` = 0,28) in Steilkurven von 24 m hinunter
   auf 16 m, mit Rutschwänden aus Eis.
7. **Schanze** am Rutschenende und **Gleitflug** über die zugefrorene Lagune.
8. **Landung** am Dorfrand, zurück auf den Dorfplatz.

## 3. Was neu ist

- **Abschnittsart `schnee`** (`strecke.ts`): Belag aus festgefahrenem Schnee,
  Griff wie eine Straße. `eis` gibt es seit dem Weihnachtsmarkt.
- **Welt `gletscher`** (`Gletscherwelt.tsx`):
  - Höhenfeld nach dem Muster der Bergwelt (Zelle 4, `fest`/`kein`/`loch`),
    darin Schelf, Gletschermassiv, Meer und Lagune, die Spalten und der
    Eisrücken über der Höhle mit Deckel.
  - Fahrbahnbänder: Piste, Eis, Höhlenboden, Schneewall und Rutschwände.
  - Kristallhöhle mit Zapfen und Kristallen (instanziert).
  - Meer und Schollen. Der Meeresradius folgt `eisHorizont()`, so endet das
    Wasser am Panorama und nicht an der Sichtweite von 1000.
  - Polarlicht: drei Shader-Vorhänge, die sich mitbewegen.
  - Die Aufstellung (`aufstellung()`) setzt alles in Zonen, so wie der
    Weihnachtsmarkt.
- **Stimmung `POLARNACHT`** (`Glanzlicht.tsx`). Das Panorama liegt unter
  `public/kart/eis/kulisse/panorama-1|2.webp`: Eisberge, Gletscher und Meer
  bei Polarlicht.
- **Strassenbau:** Am Eisberg legt der Strassenbau im Tunnel keinen Belag und
  baut keinen Steinkasten. Das Gewölbe und den Eisboden baut die Welt
  (Rundgang 09.12.: vorher lag in der Kristallhöhle rotes Pflaster).
- **Abendlicht:** Auch Iglus, Fischerhütte, Festzelt, Holzturm und Starttor
  haben leuchtende Fenster.

## 4. Modelle (Tripo, 09.12.2026)

Es sind 24 Modelle. Gemalt wurden sie mit codex, modelliert mit
`tripo_image_to_model` (hd, v3.1, Textur `detailed`, PBR) und in drei
Fassungen exportiert (Handy, `_fern`, `_hd`) mit
`entwuerfe/kartrennen/tripo/eis/export.sh name[:dreh[:dreiecke[:hd]]]`.
Liste und Aufträge stehen in `entwuerfe/kartrennen/tripo/eis/`
(`liste.txt`, `auftraege.txt`).

iglu, iglu_gross, fischerhuette, fischgestell, fischkisten, pinguin_fan,
pinguin_fan2, robbe, walross, eisbaer, eisscholle, eisberg_spitz,
eisberg_tafel, eiswand_breit, eiswand_hoch, eisnadel, kristall_gross,
kristall_klein, starttor, holzturm, festzelt, schneewehe, lastschlitten,
walflosse. Aus anderen Welten kommen dazu: Tanne und Schneemann
(Weihnachtsmarkt) und die Laterne (Burghof).

| Fassung | Größe je Modell | zusammen |
| --- | --- | --- |
| Handy | 195–622 kB | 9 MB |
| `_fern` | 99–196 kB | 3 MB |
| `_hd` | 0,55–1,9 MB | 29 MB |

Die Ladeliste (`ladeliste.json`) hat 83 Dateien je Stufe. Aufgenommen wurde
sie mit `/probe/kart?strecke=eisberg&qualitaet=hoch|ultra`.

Schrift kommt nie aus Tripo. Das Zielbanner am Starttor ist kariert und
trägt keinen Text.

## 5. Bilder

- Spielart: `public/hub/spielarten/kart-eisberg.webp`.
- Ladebild: `public/kart/laden/eisberg.webp`.
- Panorama: zwei Hälften, oben auf 1983 × 531 beschnitten.

## 6. Im Stern-Cup

Der Stern-Cup steht als `CUPS.stern = ['sofie', 'weihnachtsmarkt', 'eisberg']`
in `game-kart/src/partie.ts`. `POKALE` in `pokal.ts` hat dieselbe Liste,
`pokal.test.ts` vergleicht die beiden. Einen eigenen Gipfel-Cup gab es nur
im ersten Entwurf, er ist samt Wappen wieder raus. „Allein“ bietet den
Eisberg auch als Einzelrennen an. Als viertes Rennen soll Göttingen folgen
(Zweig `kart/goettingen`), es hängt sich hinten an.

## 7. Prüfung

`eisberg.test.ts` prüft vier Dinge:

- Eine Bot-Runde dauert 80–95 s, ohne Rettungsmöwe und ohne Stehenbleiben,
  und das Plateau wird erreicht.
- Auf Eis ist der Griff kleiner als 0,5.
- Alle Abschnittsarten sind dabei.
- Der Eisberg ist das dritte Rennen im Stern-Cup.

Den Rundgang im Browser macht man mit `/probe/kart?strecke=eisberg&auto`.

## 8. Offen

- **BroRemote** kennt den Eisberg noch nicht (`BROREMOTE_STRECKEN`).
- Bewegte Tiere: Robben, die ins Wasser gleiten, und Pinguine, die rutschen.
- Ein eigenes Hindernis, zum Beispiel Schneebälle oder eine rollende Scholle
  auf der Rutsche.
