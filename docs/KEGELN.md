# Pinguin-Kegeln

Stand: 02.12.2026 (fertig für das Update am 07.12.). Bowling in 3D, bei dem die Kegel Pinguine sind. Drei
Spielweisen mit denselben Regeln und derselben Physik:

1. **An einem Gerät**: allein, gegen Bots oder mit Freunden, die sich das Handy
   weiterreichen (`minispiele/kegeln/Lokal.tsx`).
2. **Online reihum** über Quick-Play, Freundestisch (Tischcode) oder die
   Gruppe auf der Startseite (`screens/Kegeln.tsx`, Spielmodul `game-kegeln`).
3. **BroRemote**: Der Fernseher zeigt die Halle, alle werfen mit dem Handy
   (`broremote/kegeln/`).

Freigabe: In `FREIGABE` (`packages/server/src/games/registry.ts`) steht
Kegeln seit dem 02.12.2026 für Web **und** App auf „spielbar“. Die Produktion
hat `UMFANG` gesetzt; dort kommt `,kegeln` erst am Update-Tag (07.12.2026)
dazu, zusammen mit der App 1.3 (`docs/release/2026-12-07-update.md`). Bis
dahin fehlt es in der Produktion in `/api/games`, in der Gruppenwahl
(`imUmfang('kegeln')` in `StartGruppe.tsx`) und in der BroRemote-Auswahl
(`useKegelnFrei` in `broremote/spiele.ts`). Der Deep-Link `?spiel=kegeln`
steht in `Huelle.swift` und braucht den nativen Build 1.3.

## Aufbau

| Teil | Ort | Wozu |
| --- | --- | --- |
| Wertung | `packages/game-kegeln/src/wertung.ts` | 10 oder 5 Durchgänge, Strike/Spare, Zusatzwürfe im letzten, `maximal` |
| Bahn | `game-kegeln/src/bahn.ts` | Maße (echte Bowlingmaße), Kegelplätze, Kegelumriss, Wurfeingabe, Bahnvorschau `ballBahn` |
| Physik | `game-kegeln/src/physik.ts` | Rapier 0.12 als WebAssembly, `Wurf` in Häppchen, `wurfRechnen` am Stück |
| Partie | `game-kegeln/src/partie.ts` | reihum für 1–8, Durchgang je Spieler, wer geht wird übersprungen, Rangliste |
| Bot | `game-kegeln/src/bot.ts` | zielt mit `ballBahn` auf die Tasche bzw. die stehenden Kegel, Streuung je Stufe |
| Modul | `game-kegeln/src/adapter.ts` | `GameModule` für den Server, lädt die Physik per Top-Level-await |
| Bühne | `client/src/minispiele/kegeln/Buehne.tsx`, `szene.ts`, `abspiel.ts` | Halle, Kamera, Abspielen mit Anlauf, Zeitlupe, Abräumen |
| Geste | `minispiele/kegeln/Zielen.tsx`, `wisch.ts` | Wischen: Aufsetzpunkt = Start, Tempo = Kraft, Schräge = Richtung, Bogen = Drall |
| Klang | `minispiele/kegeln/ton.ts` | gerechnet per WebAudio, folgt dem Sound-Regler |

Der Client importiert nur Unterpfade (`@brauweg/game-kegeln/wertung`,
`/partie`, `/bahn`, `/bot`, `/physik`). Der Einstieg `@brauweg/game-kegeln`
lädt Rapier mit Top-Level-await und gehört dem Server. Die Aliase stehen in
`vite.config.ts`, `vitest.config.ts` und `tsconfig.json` (`paths`). Weil der
Client die Sicht direkt aus `partie.ts` typisiert, gibt es keine zweite
Beschreibung in `protocol.ts` und keinen Vertrag unter `src/vertrag/`: Ein
umbenanntes Feld bricht das Übersetzen sofort.

## Physik und Gleichlauf

- **Rapier läuft als WebAssembly.** WebAssembly rechnet Gleitkomma nach Norm
  gleich, also sollte dieselbe Welt in derselben Reihenfolge auf jedem Gerät
  dasselbe ergeben. **Geprüft ist das nur in Node** (zwei Läufe bitgleich). Für die
  Wertung ist es egal: Online gewinnt immer das Serverergebnis, eine Abweichung
  am Gerät wäre nur in der Anzeige. Die Welt wird je Wurf frisch gebaut und freigegeben.
- Die **Eingabe besteht aus ganzen Zahlen** (Startpunkt in mm, Richtung als
  Steigung in 1/10 000, Kraft 0–1000, Drall ±1000). Startwerte entstehen nur
  mit + − × ÷ und √, nie mit sin/cos.
- **Drall** ist kein Reibungseffekt, sondern eine seitliche Beschleunigung, die
  auf dem trockenen hinteren Teil der Bahn einsetzt (`haken` in `bahn.ts`).
  Die Kugel hat Reibung 0 mit Regel „Minimum“ und ist drehfest. Dadurch läuft
  `ballBahn` (Vorschau, Bots) bis zu den Kegeln genau wie die Physik
  (geprüft in `partie.test.ts`). Gedreht wird die Kugel nur in der Anzeige.
- **Kegel** sind konvexe Hüllen des gemessenen Pinguin-Umrisses (`KEGEL_UMRISS`,
  gemessen am codex-Konzept, auf 12,1 cm Bauch gestaucht), 1,53 kg. Ein Kegel
  zählt als gefallen, wenn er mehr als ~30° kippt oder das Bett verlässt.
- **Nach dem ersten Wurf** werden die stehen gebliebenen Kegel wieder auf
  ihre Plätze gestellt (der Aufsteller hebt sie an). Deshalb genügt eine
  Bitmaske als Zustand, und jeder Wurf startet aus bekannten Plätzen.
- Abstimmung (`ABSTIMMUNG` in `physik.ts`): Gerade mitten drauf lässt oft
  einen Split, die Tasche (≈ 6 cm neben Kegel 1, mit Haken) bringt Strikes.
  Messraster: `node packages/client/art/kegeln/raster.mjs` nach dem Bauen.

**Online rechnet der Server jeden Wurf nach.** Das Gerät schickt
`{ art: 'wurf', eingabe, nr, anfrage }`: `nr` ist die Nummer, die der Wurf
bekommen soll (Pflicht, sonst zählte ein wiederholter Auftrag beim nächsten Wurf
desselben Sitzes), `anfrage` eine Kennung, an der das Gerät seinen Wurf im
Protokoll wiedererkennt (steht nur bei Menschen im Eintrag). `act` zählt mit
`wurfRechnen` ohne Bildaufzeichnung. Bot-Würfe (Bot-Sitz
oder Vertretung nach der Zugzeit von 90 s) rechnet nur der Server. Der
Werfende sieht seinen Wurf sofort. Alle anderen spielen ihn aus dem
Protokoll nach, und dabei gewinnt das Serverergebnis (`erzwungen`): Weicht es
ab, kippt ein Kegel im Staunen noch um oder wird beim Abräumen aufgestellt.
`vomGeraet` streicht ein mitgeschicktes `bot: true`.

Das Protokoll ist append-only (`viewCursor`) und wird im Client **je
Nachricht** im `beiSicht`-Rückruf zusammengesetzt, nicht beim Zeichnen.
Kommen sonst zwei Nachrichten zwischen zwei Renderläufen, fehlt ein Wurf.
Eine Lücke löst einmal ein Neuverbinden aus (der Beitritt liefert die volle
Sicht ab 0). Der Zeiger `gespielt` rückt genau einmal je Eintrag vor: für fremde Würfe in
`ende`, für den eigenen bei seiner Bestätigung (Anfrage-ID). Auflösen und
Nachspielen laufen in einem Effekt, sonst lief der eigene Wurf doppelt. Geworfen werden darf nur, wenn Zeiger, Puffer und Sicht übereinstimmen.
Der eigene Wurf wird sofort gezeigt. Kommt für seine Nummer ein fremder Eintrag
(Bot-Vertretung), wird der nachgespielt. Kommt 4 s nach dem Ende keiner
(abgelehnt), darf man neu werfen. Während nachgespielt wird, zeigt der Kopf
den Stand vor dem Wurf.

**Kein Spiel ohne gleichzeitiges Online-Sein.** Die Plattform kennt keinen
Briefmodus (Golf übrigens auch nicht, es ist live). Wer weg ist, wird nach 90 s
Zug für Zug vom Bot vertreten. Sind alle Menschen 5 min weg, schließt der
Tisch (Plattformregel `absenceMs`).

## Abspielen und Bühne

`abspiel.ts` ist die reine Zeitrechnung: Ausholen 0,32 s, die Kugel rollt in
Echtzeit, rund um die Ankunft Zeitlupe 0,3, danach Nachlauf 1,6-fach,
Staunen 1,5 s, Abräumen 1,7 s. Die Bühne rechnet den Wurf in Häppchen von
höchstens 5 ms je Bild voraus. Am Handy gibt es beim Loslassen also keinen
Ruck, und der Rest steht lange vor dem Einschlag fest. Tippen spult mit 2,6-fach vor.

Am Online-Tisch rechnet der Server Bot-Würfe sofort, die eigene Zugzeit läuft
also schon, während hier noch nachgespielt wird. Stehen mehr als zwei Würfe aus,
kommen sie deshalb von selbst im Schnelllauf (`aufholen.ts`), und unten steht die
eigene Restzeit. Der eigene Wurf und die letzten zwei laufen normal. Reicht die
Zugzeit auch so nicht, etwa nach langer Abwesenheit, fallen die älteren Würfe
weg (`faelltWeg`). Ist die Partie schon zu Ende, läuft noch höchstens der letzte
Durchgang der anderen, dann kommt der Endstand (`faelltWegAmEnde`).

- Halle (`szene.ts`): fünf Bahnen, Neon zwischen den Bahnen, Anzeigetafel
  (Leinwand), Blende mit dem codex-Wandbild **vor** dem Kegelbett (verdeckt den
  Aufsteller), Lichtkegel als additive Kegel, Tribünen mit Publikum.
- Kein Werfer mehr (Robin, 02.12.2026: „reicht eigentlich, wenn man nur die
  Kugel sieht“). Die Kugel liegt an der Foullinie und rutscht dorthin, wo der
  Finger aufsetzt; beim Wurf holt sie kurz aus. Bis zum 02.12. warf der
  Golf-Pinguin mit Anlauf (siehe Git-Verlauf von `Buehne.tsx`).
- Zwischensequenzen (Robin: Spielstart und je Ergebnis): Zur Eröffnung fährt
  die Kamera 3,4 s vom Kegelbett, wo die Kegel nacheinander einfallen, über die
  Bahn zur Kugel. Würfe (auch von Bots) warten so lange. Strike schwenkt auf die
  linke Tribüne, die springt; Spare kurz auf die rechte; bei der Rinne fährt die
  Kamera seitlich neben der Kugel her, danach hüpfen die stehenden Kegel
  hämisch. Das Ergebnis steht fest, sobald die Physik fertig ist
  (`Lauf.ergebnis`), also lange vor dem Einschlag.
- Publikum: Golf-Zuschauer, mit Blender auf 1 320 Dreiecke verkleinert
  (`/kegeln/zuschauer-klein.glb`, `art/kegeln/zuschauer_klein.py`), als
  ein Instanzennetz. Sie springen beim Strike und lassen bei Pech den Kopf hängen.
- Leistung (Dev-Server, `window.__kegelnGl.info.render`): 97 Zeichenaufrufe,
  ~101 000 Dreiecke je Bild, 6 Lichter, Pixeldichte höchstens 1,5. Am Anfang waren es
  397 000 Dreiecke mit dem unverkleinerten Golf-Zuschauer. Die Renderzeit wächst mit
  der Pixelzahl (gemessen mit erzwungenem GPU-Abschluss: 2,9 ms bei Dichte 1, 4,5 ms
  bei 2 auf der RTX 3070). Teuer sind also Pixel, nicht Dreiecke: Dichte höchstens 1,5,
  drei einseitige Lichtkegel statt sieben, Lambert für die Hallenflächen, zwei
  farbige Punktlichter weniger. Zuschauer auf 900 Dreiecke, keine unsichtbare Bank
  hinter der Kamera. Im Dev-Modus liegen `__kegelnGl`, `__kegelnSzene` und
  `__kegelnKamera` am Fenster zum Nachmessen. Eine CPU-Drosselung bietet der
  eingebaute Browser nicht; die echte Abnahme am iPhone steht weiter aus.
  Schatten sind weiche Scheiben statt Schattenkarten.
- Instanzennetze, deren Instanzen wandern (Vorschau, Funken, Publikum),
  brauchen `frustumCulled = false`. Sonst schneidet three sie nach der ersten
  Hülle weg, und die Vorschau blieb anfangs unsichtbar.

## BroRemote

Am Raumkern (`broremote-kern`) nur die Registrierung, kein Umbau:

- `Spiel` um `'kegeln'`, `Layout` um `'kegeln'`, Spielwahl nimmt `kegeln`.
- Aktionen `kegelziel` (Vorschau auf dem Fernseher, Handy schickt höchstens
  10 je Sekunde) und `kegelwurf` (mit Wurfnummer `zug`). Beide gelten nur im
  Layout `kegeln`, Ganzzahlen in den Grenzen von `bahn.ts`.
- Privater Block `kegel` (`KegelPrivat`): Phase, wer dran ist, Wurfnummer,
  stehende Kegel, Durchgang, Punkte, Platz. Wird wie `arti` Feld für Feld
  geprüft und kopiert.

Der Gastgeber (`KegelArena.tsx`) führt die Partie und prüft, ob der Absender
dran ist und die Wurfnummer stimmt. Ein Wurf wird synchron reserviert, damit
zwei Nachrichten vor dem nächsten Render nicht beide zählen. Fehlt der Bro am
Zug 20 s (getrennt) bzw. 60 s (verbunden, aber untätig), wirft ein Bot für ihn.
Geht der Werfer während der Animation, verfällt sein Wurf. Der Stand liegt im
`sessionStorage` des Fernsehers (mit Sitzordnung) und übersteht ein Neuladen;
ein angenommener, noch nicht gewerteter Wurf geht dabei verloren und wird
neu geworfen. Fällt die 3D-Bühne aus, geht es ohne Bild weiter (Ergebnis aus
der Physik bzw. vom Server). Ohne Physik wird nichts erfunden: Online endet die
Anzeige und der Server wertet, lokal und am Fernseher wird der Wurf abgebrochen
und ein Fehler gezeigt. Die Länge (5/10) wählt der Gastgeber in den Rundeneinstellungen.
Sie bleibt auf dem Gastgeber und steht nicht im Raumkern. „Solo Play“ öffnet
das Spiel an einem Gerät.

## Fertiges Spiel (02.12.2026)

Vom One-Shot zum Spiel fürs Update, ohne die Halle umzubauen:

- **Menü** (`screens/Kegeln.tsx`): Länge oben (Standard: kurz, 5 Durchgänge),
  darunter Quick-Play, „Allein“, „An einem Gerät“, Freundestisch, Tischcode
  und BroRemote. Die eigene Bestleistung steht als Abzeichen im Kopf. Eine
  aufklappbare Anleitung (`Anleitung`) erklärt Geste, Drall und Wertung.
- **Allein** ist ein Server-Tisch mit einem Sitz (`visibility: 'on_request'`).
  Damit zählt die Bestleistung **am Konto**: Das Modul meldet in `standings`
  je Sitz `bestleistungen: [{ inhaltId: 'kurz' | 'klassisch', wert, richtung: 'hoch' }]`,
  die Plattform verbucht sie in der vorhandenen Tabelle `bestleistung` (keine
  Migration). Wer gegangen ist, meldet nichts. Am Ende vergleicht der Client
  mit dem Stand vor der Runde und zeigt „Neue Bestleistung!“. „An einem Gerät“
  (Bots, Weiterreichen) bleibt beim Gerätewert im `localStorage`
  (`brauweg.kegeln.best`), weil dort mehrere Menschen an einem Konto werfen.
- **Wischen statt Schleuder** (Robin, 02.12.2026): Mit Schleuder, Bahnlinie und
  Reglern ließ sich dieselbe perfekte Einstellung immer wieder werfen. Jetzt
  entsteht der Wurf aus einem Wisch (`wisch.ts`, mit Tests): Aufsetzpunkt =
  Startpunkt, Tempo der letzten 90 ms = Kraft, Schräge der Sehne = Richtung
  (in der Mitte mit Potenz 1,6 gestaucht, damit ein schiefer Daumen noch gerade
  wirft), Winkel der zweiten Wegeshälfte gegen die erste = Drall. Keine Linie,
  keine Regler, keine Tastatur; auch der BroRemote-Controller zeigt keine
  Bahnlinie mehr. Zu kurz, zu langsam oder nach unten wirft nicht und zeigt
  einen Hinweis. Der Server prüft weiter nur die Grenzen der Eingabe: Ein
  umgebauter Client könnte perfekte Werte schicken (wie vorher auch).
- **Anleitung beim ersten Wurf** (`Zielen.tsx`): Eine Hand zeigt den Wisch,
  drei Zeilen erklären Wischen, Schräg, Bogen. Verschwindet nach dem ersten
  echten Wurf, Merker `brauweg.kegeln.coach.v2` je Gerät.
- **Endbildschirm** (`Endstand.tsx`), gleich für Lokal, Online und Fernseher:
  Siegertreppchen (Zweiter, Erster, Dritter), übrige Plätze als Liste, Zettel,
  Konfetti bei klarem Sieger bzw. neuer Bestleistung. Online allein gibt es
  „Nochmal“ (öffnet sofort den nächsten Ein-Personen-Tisch).
- **Ton** (`ton.ts`): leises Hallengemurmel mit gelegentlichem Abräumen auf
  einer Nachbarbahn, eine kurze Fanfare bei Strike (vier Töne) und Spare (zwei).
  Alles folgt dem Sound-Regler.
- **Kachel**: `public/kegeln/kachel.webp` (codex, Golf-Pinguin mit Kugel vor
  den Pinguin-Kegeln) für die Startseite (`bannerFuer` in `StartNeu.tsx`) und
  die BroRemote-Auswahl.
- **Bock** bleibt aus (`BOCK_FORMAT`). Geschätzt dauern fünf Durchgänge zu
  viert ~6 min (je Wurf mit Abspielen 8–10 s), das würde passen. Aber es gab
  noch keinen Abend mit echten Spielern, und die Bot-Vertretung am Online-Tisch
  (Zugzeit) ist im Bock nicht erprobt. Einschalten nach dem ersten Abend.

### Leistung am Handy (gemessen 02.12.2026)

Playwright mit Handy-Emulation (390×844, Pixeldichte 3, Touch, iPhone-UA),
Bot-Partie `/probe/kegeln?fall=bots` am **Dev-Server** (React im Dev-Modus,
also eher zu pessimistisch für die CPU), 20 s je Stufe, CPU-Drosselung per
CDP `Emulation.setCPUThrottlingRate`. Die Leinwand ist 585×1266 (Dichte auf
1,5 gedeckelt).

| CPU-Drosselung | Bilder/s | Median | p95 | p99 | Bilder > 33 ms |
| --- | --- | --- | --- | --- | --- |
| 1× | 138 | 6,9 ms | 7,0 ms | 7,1 ms | 0,2 % |
| 4× | 119 | 7,0 ms | 13,9 ms | 34,7 ms | 1,0 % |
| 6× | 68 | 13,8 ms | 34,8 ms | 76,5 ms | 6,2 % |

Ohne Werfer (gleicher Abend, nach dem Umbau aufs Wischen): 58 statt 97
Zeichenaufrufe, ~69 000 statt ~101 000 Dreiecke; die Bildzeiten bleiben gleich
(4×: p95 14 ms, p99 28 ms; 6×: 67 Bilder/s, p95 35 ms), sie hängen also an der CPU.

Bei 4× läuft es flüssig, bei 6× (grob ein älteres Mittelklasse-Android) gibt es
einzelne Ruckler, vermutlich beim Vorausrechnen des Wurfs. **Ehrlich dazu:**
Die GPU war dabei ungedrosselt (RTX 3070 über ANGLE/D3D11), ein echtes iPhone
gab es nicht. Wärme, Akku und Safari-WebGL sind damit nicht abgenommen. Das
Messskript liegt nicht im Repo; es ist eine Schleife über `requestAnimationFrame`
nach `Emulation.setCPUThrottlingRate`.

## Grafik

| Datei | Herkunft | Größe |
| --- | --- | --- |
| `public/kegeln/kegel.webp` | Rundum-Textur, gerechnet aus dem codex-Konzept `art/kegeln/modelle/konzept/kegel-pinguin.png` (`art/kegeln/kegel_textur.py`) | 15 kB |
| `public/kegeln/wand.webp` | codex, Blende über dem Kegelbett (`art/kegeln/bilder/wand.prompt.txt`) | 84 kB |
| `public/kegeln/kachel.webp` | codex, Kachel der neuen Startseite und von BroRemote (`bilder/kachel.prompt.txt`, Stil wie `brobluff/icon.webp`) | 61 kB |
| `public/hub/banner-kegeln.webp` | codex, Kachel und Titel (`bilder/titel.prompt.txt`) | 104 kB |
| `public/kegeln/zuschauer-klein.glb` | Golf-Zuschauer (TripoSG), verkleinert | 157 kB |

**Warum der Kegel kein TripoSG-Modell ist:** Der Lauf für `kegel-pinguin`
(`art/kegeln/modelle/mit-sperre.sh`, mit GPU-Sperre) lief am 29.11.2026 nachts,
und während der Diffusion stürzte der PC mit einem Bluescreen ab (später ein
zweiter, 0xEF, Verdacht: Lastspitze der Grafikkarte, RTX 3070 seitdem auf
150 W begrenzt). Der Kegel ist rotationssymmetrisch. Ein Drehkörper mit dem
gemessenen Umriss und der Rundum-Textur sieht aus wie das Konzept, passt
genau zur Physik-Hülle und kostet nur ~2 600 Dreiecke. Das Publikum stammt
aus der TripoSG-Strecke von Golf.

Originale liegen gitignored unter `packages/client/art/kegeln/`. Ins Archiv
`moodsteppi/brauweg-art` sind sie noch nicht übertragen.

## Prüfen

```bash
cd packages/game-kegeln && npx tsc -p . && node --test "dist/test/**/*.test.js"
cd packages/broremote-kern && npx tsc -p . && node --test dist/test/raum.test.js
cd packages/client && npx vitest run src/minispiele/kegeln src/screens/SpieleNeu
```

Ohne Server: `/probe/kegeln?fall=menue|spiel|bots|kurz` (nur Dev-Server).
BroRemote mit zwei Tabs: `/broremote?spiel=kegeln`, Lobby eröffnen,
Einladungslink im zweiten Tab öffnen.

## Offen

- Abnahme am echten iPhone: fps, Wärme, Ton (WebAudio braucht eine erste Geste).
  Die Messung oben ersetzt sie nicht.
- Am Update-Tag `,kegeln` an `UMFANG` der Produktion hängen (steht in
  `docs/release/2026-12-07-update.md`).
- Bock: `BOCK_FORMAT` hat `aus`, bis ein Abend mit echten Spielern gezeigt hat,
  wie lange fünf Durchgänge dauern (Schätzung oben).
- „An einem Gerät“ speichert die Bestleistung weiter nur im `localStorage`.
- Kein Briefmodus (siehe oben). Die Plattform müsste lange Zugzeiten ohne Bot-Vertretung kennen.
- Server: Die Physik läuft synchron im Hauptthread (~20–80 ms je Wurf ohne
  Aufzeichnung). Bei vielen gleichzeitigen Tischen messen und gegebenenfalls in
  einen Worker verlagern. Scheitert das WebAssembly beim Start, bleibt Kegeln
  registriert, und jeder Wurf meldet „Physik nicht geladen“.
- Restpunkte aus dem codex-Prüflauf, am 30.11.2026 nachgezogen: `kegelziel` trägt
  optional `zug`, der Fernseher verwirft Vorschauen für einen anderen Wurf; eine
  leere Spielerliste bei bestehender Leitung zählt als „alle gegangen“; der Stand
  des Fernsehers liegt im `localStorage` (12 h, übersteht auch ein geschlossenes
  Fenster); fehlt die Physik dauerhaft, hält die Runde lokal und am Fernseher an.
- BroRemote: Die Staging-Sperre ist eine Sichtbarkeitsregel im Client (Auswahl
  und Direktlink); der Raumkern nimmt `spielwahl: kegeln` an. Belohnungen gibt
  es in BroRemote nicht.

## TAFEL

- Neues Spielmodul `game-kegeln`: Physik Rapier/WASM bitgleich, Server rechnet
  jeden Wurf nach (anders als Golf, das nur die Schlagliste hält).
- BroRemote trägt ein drittes Spiel `kegeln` (Raumkern: Layout, zwei Aktionen,
  privater Block `kegel`).
- Freigabe: `FREIGABE` web und app spielbar (seit 02.12.2026), Produktion über
  `UMFANG` ab dem Update-Tag 07.12.2026.
- Bestleistung allein am Konto: `standings[].bestleistungen` mit `kurz`/`klassisch`,
  vorhandene Tabelle `bestleistung`, „Allein“ ist ein 1-Sitz-Tisch.
