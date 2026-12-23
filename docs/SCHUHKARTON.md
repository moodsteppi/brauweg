# Schuhkarton

Rundenspiel für zwei bis vier Leute, eigene Seite `/schuhkarton`, kein `GameModule` und kein Kartentisch.
Ein riesiges, freundliches Alien hält einen bis drei kleine Menschen im Puppenhaus. Es will ihnen Wünsche
erfüllen, sie wollen hinaus.

Stand: Alle Regeln sind gefüllt, und Bots spielen beide Rollen in einer Stufe. Eine Person allein kann sofort eine
volle Runde spielen. Der Ausgleich zwischen Alien und Menschen ist noch nicht eingestellt.

Sichtbar ist das Spiel auf Staging und in der Entwicklung, in der Produktion nicht
(`packages/server/src/umfang.ts` und `packages/client/src/umfang.ts`, Kennung `schuhkarton`).

## Das Spiel

- **Ziel.** Menschen gewinnen, sobald genug über die Tischkante sind (allein 1, zu zweit 1, zu dritt 2) oder das
  Alien nach vier Tagen weniger als 6 Herzen hat. Das Alien gewinnt mit genug Menschen und mindestens 6 Herzen.
- **Zeit.** 4 Tage zu 75 s, 3 Nächte zu 40 s, danach höchstens 60 s Tischflucht. Offen sind am Tag 1 ein Zimmer,
  ab Tag 2 zwei, ab Tag 3 drei.
- **Wünsche.** Morgens wählen die Menschen zwei von vier Wünschen, sonst entscheidet der Zufall. Zu jedem Wunsch
  hat das Alien drei Dinge, von brav bis gefährlich. Der Griff ins Regal kostet 4 s Wegschauen.
- **Nacht.** Das Alien schläft. Lärm weckt es, dann hat es 5 s Taschenlampe.
- **Sicht.** Das Alien sieht nur einen Bereich scharf, und seine eigene Hand verdeckt ihn. Decke, Vorhang und Schrank
  verstecken. Es kann Decken wegnehmen, eine Wand abheben und das Haus drehen.
- **Prüfen und Heben.** 1, 2 oder 2 Prüfungen am Tag (bei 1, 2, 3 Menschen), eine falsche kostet ein Herz. Jeden
  Menschen darf es einmal am Tag hochheben, Zappeln verkürzt das. Einmal je Runde kippt es das Haus.
- **Drei Wege hinaus.** Turm (drei Möbel und Seil), Tunnel (Löffel oder Feder, unter Bett oder Teppich, 30/45/60 s
  Grabzeit), Paket (leere Lieferkiste, eine Person; das Alien kann schütteln).
- **Tischflucht.** Rennen zur Kante, Tasse, Bücher und Lampe geben Deckung. Das Alien fängt mit dem Becher; wer
  gefangen ist, sitzt wieder im Haus, und sein Weg ist zu.

## Starten in der Entwicklung

```bash
npm install && npm run build                                  # im Wurzelverzeichnis
DATABASE_URL=pglite PORT=3000 node packages/server/dist/src/index.js
npm run dev --workspace @brauweg/client                       # http://localhost:5173/schuhkarton
```

Zum Ausprobieren zu zweit zwei Browserprofile oder ein normales und ein privates Fenster nehmen. Der Platz liegt im
`sessionStorage`, zwei Reiter desselben Fensters sind also auch zwei Leute; ein **duplizierter** Reiter übernimmt
dagegen den Platz des ersten.

Ohne Server: `http://localhost:5173/src/schuhkarton/proben/runde.html?rolle=alien&menschen=3&ab=200`. Alle Schalter
stehen im Kopf von `proben/runde.tsx`. `probe.szene.messung` in der Konsole nennt Zeichenaufrufe, Dreiecke und Bilder je
Sekunde.

```bash
npm test --workspace @brauweg/schuhkarton-kern
npm run build --workspace @brauweg/server && node --test packages/server/dist/test/schuhkarton.test.js
cd packages/client && npx vitest run src/schuhkarton
```

## Aufbau

```
packages/schuhkarton-kern/src     Regeln: ohne Netz, ohne Uhr, ohne Browser; Zufall nur aus dem Startwert
packages/server/src/realtime/schuhkarton.ts   Räume, Plätze, Takt, Wiederkommen
packages/client/src/schuhkarton
  Schuhkarton.tsx                 Eingang, Lobby, Ende
  netz.ts                         Leitung, Wiederkommen, verteilt Sichten und Ereignisse
  spielablauf.ts                  Zeitabgleich + Verlauf + Vorhersage = ein Bild
  szene.ts, kamera.ts             three.js im Bildtakt, ohne React
  warnung.ts                      liest Griff-Anlauf und Kippankündigung aus der Sicht, für Bild, Text und Klang
  eingabe/  modelle/  klang/  proben/
  oberflaeche/rahmen/             Eingang, Warteraum, Ergebnis
  oberflaeche/spiel/              alles, was während der Runde über dem Bild liegt
```

Der Server nimmt den Kern aus `dist`, der Client aus der **Quelle** (Alias in `vite.config.ts`, `vitest.config.ts` und
`tsconfig.json`), weil der Bau im Wurzelverzeichnis alphabetisch läuft und `client` vor `schuhkarton-kern` kommt. Der
Client importiert nur Unterpfade wie `@brauweg/schuhkarton-kern/haus`.

### Maße

1 Einheit = 1 Hausmeter, y nach oben. Drei Zimmer nebeneinander, je 6 breit (x) und 5 tief (z), Wandhöhe 3. Der
Schreibtisch reicht von x −11 bis 29 und z −8 bis 16 auf Höhe 0; der Hausboden liegt 0,2 darüber. Das Alien sitzt bei
z > 9. Alle Maße stehen in `haus.ts`, alle Spielzahlen in `werte.ts`. **In einer Regeldatei steht keine Zahl**, sonst findet
sie beim Ausbalancieren niemand.

## Vertrag der Regelteile

Jede Datei exportiert eine Fabrik für ein Objekt mit `name`, `start`, `schritt`, `handeln` und `sicht`
(`Regelteil` in `typen.ts`). Ihr Kopfkommentar sagt, welche Aktionen sie annimmt, welche Felder der Welt sie schreibt und
welche Ereignisse sie meldet. Daran hält sich jede Aufgabe, sonst schreiben zwei Teile dasselbe Feld.

- `runde.ts` ruft die Teile in fester Reihenfolge: `phasen, wuensche, geschenke`, dann die Bots, dann die Bewegung,
  dann `handeln-mensch, moebel, alien-hand, pruefen, hochheben, kippen, turm, tunnel, paket, tischflucht, alien-blick, laerm,
  wertung`.
- `handeln` fragt in **anderer** Reihenfolge, das Besondere vor dem Allgemeinen. Wer `true` liefert, beendet die Suche;
  deshalb nur dann `true`, wenn die Aktion wirklich gewirkt hat.
- Zustand gehört in `k.welt`, private Merker in die Fabrik. Eine Variable auf Modulebene teilten sich alle Räume.
- Zufall nur über `k.zufall()`, nie `Math.random`, `Date` oder `performance`.
- Lärm nur über `k.geraeusch(...)`, Vorfälle nur über `k.melde(...)`.
- „Morgens“ heißt `welt.uhr.frisch && welt.uhr.phase === 'tag'`.
- Wer etwas in der Hand des Alien hat (Mensch, Möbel), führt `x`, `y`, `z` selbst mit. Die Szene zeigt gehaltene Menschen
  und Möbel dort, wo der Server sie sagt; nur Geschenke hängen am Modell der Hand.
- Bots sehen die Welt nur durch `sichtFuer(sitz)`, also so viel wie ein Mensch auf demselben Sitz. Für fremde Sitze
  wirft der Aufruf. `test/bots.test.ts` hält das fest.

### Bots

- Jeder Bot-Sitz hat einen eigenen „Kopf“ mit dem, was er sich gemerkt hat. Er schaut vier- bis fünfmal je Sekunde hin und
  drückt höchstens alle 0,3 bis 0,6 s einen Knopf. Übernimmt ein Bot mitten in der Runde, beginnt der Kopf leer.
- **Mensch:** erst zappeln oder rennen, dann vor der Hand ins Versteck, dann abstimmen, sonst **ein** Vorhaben mit dem
  höchsten Nutzen (`vorschlaege()`): Weg fertig benutzen, Turm, Kiste, graben, helfen, Material, schieben, schlendern.
- **Alien:** erst der Becher, nachts die Lampe, dann Angefangenes zu Ende, schenken, prüfen ab genug Verdacht, sonst
  schweift der Blick. Hochheben und Kippen bleiben selten.
- Ihre Zahlen stehen in `bots/werte.ts`. Das sind keine Spielregeln: Sie ändern, wie gut der Bot spielt, nicht das Spiel.
- Messen: `node dist/test/bot-runden.js 200` im Kern rechnet 200 Runden nur mit Bots (Siege, Dauer, Fluchtwege,
  hängende und verharrende Bots), auf einem freien Rechner in etwa einer Minute. „Schleifen“ muss 0 sein: Sonst zieht ein
  Bot auf der Stelle am selben Möbel. `node dist/test/schuhkarton-rechenzeit.js` im Server
  misst einen Takt durch das echte Gateway mit vier Bots.

### Was verborgen bleibt

`sicht.ts` ist die **einzige** Stelle, die etwas aus der Welt herausgibt. Der Server ruft nur `sichtFuer`. Angebotene
Wünsche, Tunnel, Material und versteckte Figuren stehen nicht in der Sicht des Alien, auch nicht als leeres Feld; Figuren
außerhalb des scharfen Bereichs kommen grob gerundet und mit `unscharf`. Wer ein Feld ergänzt, ergänzt den Test in
`test/sicht.test.ts`. Der dunkle Schleier im Client ist Gestaltung, kein Schutz.

Eine **stehende Pappfigur** bekommt das Alien als Menschen mit `id` 0 unter `menschen`, unter `moebel` fehlt sie ihm. Es können
also zwei Einträge dieselbe `id` haben: Wer für das Alien zeichnet, ordnet nach Ort zu, nicht allein nach `id`. Erst wenn
jemand sie trägt oder die Hand sie hält, ist sie auch für das Alien ein Möbel. Menschen sehen sie immer als Möbel.

### Festlegungen, die man nicht im Code sucht

- Auf den Tisch kann ein Mensch in **jeder** Phase. Die Phase `tischflucht` gibt es nur nach Tag 4, und nur wenn dann noch
  jemand draußen ist. Sie endet nach 60 s oder sobald niemand mehr draußen ist.
- `ergebnis` bleibt `null`, bis `wertung.ts` gefüllt ist; die Oberfläche zeigt dann „Runde zu Ende“ ohne Sieger.
- Wer nach 45 s nicht zurück ist, dessen Platz spielt ein Bot. Kommt die Person später in derselben Runde zurück, bekommt
  sie ihn wieder.
- „Zufall“ beim Alien würfelt über alle Plätze, auch die der Bots.
- Dreht das Alien das Haus, bleibt die Welt stehen, und Alien samt Kamera wandern darum herum. Regeln rechnen also nie mit
  der Drehung.

## Protokoll `/ws/schuhkarton`

JSON über WebSocket; Typen in `protokoll.ts`. `PROTOKOLL` hochzählen, sobald ein altes Gerät die Änderung nicht versteht.

| Gerät → Server | Bedeutung |
| --- | --- |
| `neu {name, plaetze}`, `beitreten {name, code}`, `weiter {code, schluessel}` | erste Nachricht der Leitung |
| `plaetze`, `alien`, `start`, `nochmal` | nur Gastgeber |
| `tun {a}` | eine Aktion der Runde |
| `ping {z}`, `verlassen` | |

| Server → Gerät | Bedeutung |
| --- | --- |
| `zugang {code, schluessel, ich}` | Platz zugeteilt; mit dem Schlüssel kommt man wieder |
| `lobby {lobby}` | bei jeder Änderung |
| `sicht {voll, s}` | 20-mal je Sekunde, nur die obersten Felder, die sich geändert haben |
| `fehler {grund, fatal}`, `pong {z}` | |

- Schließcode `4002`: Derselbe Platz wurde auf einem anderen Gerät geöffnet, das alte verbindet nicht neu.
- `leseAktion` prüft jede Aktion auf Form und Wertebereich, `rolleVon` die Rolle, `Runde.handeln` den Zustand.
- Laufschritte tragen eine `folge`, die Sicht bestätigt sie als `ich.ack`. Der Client rechnet mit derselben Bewegung wie
  der Server voraus und spielt nach jeder Sicht die unbestätigten Schritte nach. Wer das Laufen verändert, ändert
  `bewegung.ts` und **nur** dort, sonst ruckelt die eigene Figur.

## Wer welche Datei füllt

| Thema | Dateien |
| --- | --- |
| Wünsche, Geschenke | `wuensche.ts`, `geschenke.ts` |
| Mensch und Möbel | `handeln-mensch.ts`, `moebel.ts` |
| Alien | `alien-hand.ts`, `alien-blick.ts`, `pruefen.ts`, `hochheben.ts`, `kippen.ts` |
| Nacht | `laerm.ts` |
| Wege | `turm.ts`, `tunnel.ts`, `paket.ts` |
| Schluss | `tischflucht.ts`, `wertung.ts` |
| Bots | `bots/mensch.ts`, `bots/alien.ts`, Zahlen in `bots/werte.ts` |
| Modelle | je eine Datei in `modelle/`, dann **eine Zeile** in `modelle/auswahl.ts` tauschen |
| Klang | `klang/`; `netz.beiEreignis(f)` liefert jeden Vorfall genau einmal |
| Oberfläche | `oberflaeche/`; Regal, Wunschwahl, Zeichenwahl, Ergebnis |

`typen.ts`, `werte.ts`, `sicht.ts`, `runde.ts`, `protokoll.ts` und `welt.ts` benutzen alle. Fehlt dort etwas, gehört es in die
Fertigmeldung und wird abgesprochen.

### Modelle

Die Signaturen stehen in `modelle/schnittstellen.ts`. Gilt für alle: `gruppe` liegt im Ursprung und wird von der Szene
bewegt, `entsorgen()` gibt Geometrien und Materialien frei, `guete` ist `hoch` oder `niedrig`. Beim Haus darf
`ansicht('alien'|'mensch')` dazukommen; damit blendet es die Vorderwand aus, wenn das Alien hineinschaut. Kippt das Haus,
rechnen Haus und Bewohner mit derselben `kipplage()`.

Figuren, Möbel, Geschenke und Becher kommen aus `modelle/vorrat.ts`. Der Vorrat baut sie im Warteraum Stück für Stück, in
der Runde werden sie nur noch genommen. Neue Modelle gehören deshalb in `auswahl.ts` und in den Vorrat, nicht in den
Bildtakt.

Ziel am Handy: höchstens 60 Zeichenaufrufe und 120.000 Dreiecke im ganzen Bild.

Gemessen am 23.12.2026 in einer ganzen Runde (vier Spieler, bis 18 Möbel, Chrome auf einem PC mit RTX 3060, 844x390 mit
vierfacher CPU-Bremse): höchstens 33 Aufrufe und 85.000 Dreiecke. Am PC in `hoch` sind es 56 und 228.000, Schatten
mitgezählt. Ein echtes Handy ist damit nicht gemessen.

Damit nichts beim ersten Auftauchen stockt, zeichnet `waermeVor()` in `szene.ts` vor der Runde alles einmal, auch
Verborgenes. Wer etwas in die Szene hängt, das erst später sichtbar wird, hängt es davor ein, mit `visible = false`. Im
Bildtakt keine Maße aus dem DOM lesen (`clientWidth`, `getBoundingClientRect`): Das erzwingt jedes Mal einen Umbruch. Das
Bildverhältnis steht in `szene.seiten`.

## Steuerung

| | Handy (quer) | PC |
| --- | --- | --- |
| Mensch läuft | linker Daumen, der Stick entsteht unter ihm | WASD oder Pfeile |
| Mensch benutzt / zieht | großer Knopf tippen / halten | E tippen / halten |
| Mensch gibt Zeichen | kleiner Knopf | Q |
| Alien führt die Hand | ein Finger, die Hand liegt etwas darüber | Maus |
| Alien greift | Finger kurz ruhen lassen, loslassen öffnet | linke Maustaste halten |
| Alien dreht das Haus | zwei Finger | rechte Maustaste ziehen |
| Geschenk / Prüfen | zwei Knöpfe | 1 / 2 |
| Kippen / Schütteln / Wand | je ein Knopf unten links, nur sichtbar, solange die Regel es erlaubt | 3 / 4 / 5 |

Der Knopf mit dem Lautsprecher in der Kopfzeile öffnet zwei Regler, Musik und Geräusche. Sie stellen die gemeinsame
Ton-Einstellung aus `packages/client/src/klang.ts`; sie gilt also in allen Spielen und bleibt nach dem Neuladen.

Schafft ein Gerät keine 36 Bilder je Sekunde, schaltet die Szene von selbst auf `niedrig`; `?guete=hoch|niedrig` legt es
fest.
