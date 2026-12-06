# Kartentisch neu — Grafiken (Stand 30.11.2026)

Der neue Kartentisch (`packages/client/src/kartentisch/`) zeigt jedes
Kartenspiel in einer eigenen, gemalten Stube. Die Mitspieler sitzen dort als
Pinguin hinter der fernen Tischkante. Diese Datei beschreibt die Grafiken: was
es gibt, wie es gemessen ist und wie man es nachliefert. Gemalt wurde mit
codex (Stilvorlagen `public/hub/banner-<spiel>.webp`), hochgerechnet mit
Real-ESRGAN (x4plus), gewandelt mit `~/bildwerkzeug/wandeln.mjs`. Die Originale
liegen in `moodsteppi/brauweg-art` unter `kartentisch/`.

## Je Spiel: `public/kartentisch/<spiel>/`

| Datei | Maß | Inhalt | Freihalten |
|---|---|---|---|
| `raum-hoch.webp` | 1440 × 2160 | Stube hochkant (Handy) | 22–78 % der Höhe ruhig und dunkel: dort steht der Tisch |
| `raum-quer.webp` | 2160 × 1440 | Stube quer (PC) | Mitte 22–78 % × 30–85 %: dort steht der Tisch |
| `rand.webp` | 800 × 800 (Skat 800 × 797) | Tischrand von oben, Alpha | Innen und außen durchsichtig; Ecken sind die Neun-Teilung |
| Requisiten | ≤ 360 px, Alpha | Doko: `bierkrug`, `bierdeckel`, `brezel`; Skat: `block`, `tasse`; Cambio: `kompass`, `kakao`; Zauberer: `sanduhr` (links unten liegt dort der Trumpf) | — |

**Der Rand ist neun-geteilt** (`border-image-slice` in `kartentisch.css`):
Doko 112 px (Randdicke 80 px), Skat 104 px (88 px). Die vier Seitenstücke
zwischen den Ecken werden in Maserungsrichtung gestreckt. **Deshalb darf dort
kein Ornament sitzen** — der Skat-Rand hatte mittig eine Lilie und Sternchen,
die vor dem Einbau durch ein sauberes Stück des Lederbands ersetzt wurden;
sonst hätten sie sich je nach Tischbreite verzerrt.

**Cambio wiederholt statt zu strecken** (`border-image-repeat: round`,
Rand 498 × 498, Ecken 140 px): Am inneren Rand läuft ein Tau, und gestreckt
verschmiert dessen Verdrillung. Die Seitenstücke sind deshalb genau sechs
Seildrehungen lang (Periode ≈ 36 px, gemessen per Autokorrelation) und aus
Abschnitten ohne Plankenstoß geschnitten — so laufen die Kacheln ohne Knick
ineinander. Wer den Rand neu malt, schneidet ihn genauso.

**Zauberer:** Der Rand ist violettes Ebenholz und liegt farblich nah an
Magenta. Er wurde deshalb mit `freistellen-streng.mjs` freigestellt (Abstand
zu reinem #FF00FF statt Magenta-Anteil), sonst wäre das Holz mit verschwunden.

## Gemeinsam: `public/kartentisch/`

- `treppchen.webp` (1000 × 407, Alpha): Siegertreppchen 2 – 1 – 3 mit Silber-,
  Gold- und Bronzemedaillon, **ohne Zahlen**. Oberkanten der Podeste bei
  17,9 / 0,2 / 34,9 % der Höhe, Mitten bei 16,9 / 49,9 / 83,1 % der Breite —
  die Zahlen stehen in `kartentisch.css`. Wer das Bild tauscht, misst nach.
- `pinguine/<figur>.webp` (2400 × 1250): Tisch-Bildfolgen der Skins, **nicht
  gemalt, sondern geschnitten** aus den Lobby-Blättern
  (`public/start/gruppe/figuren/`) mit
  `node packages/client/src/kartentisch/tischpinguine.mjs`. Warum eigene
  Blätter: ein Lobby-Blatt ist entpackt 56 MB, vier davon am Handy-Tisch
  wären über 200 MB Grafikspeicher. **Wer die Lobby-Figuren neu rendert, lässt
  das Skript danach laufen.**

## Was nicht ins Bild gehört

Text, Buchstaben, Zahlen, Logos (auch nicht auf Wimpeln, Uhren, Bierdeckeln
oder dem Block); Personen oder Pinguine in der Stube (die kommen als
Bildfolge); ein Tisch oder Karten in der Raummitte; Schachbrett statt Alpha
(freigestellt wird von reinem Magenta `#FF00FF`, mit Entfärbung für Glas).

## Nachliefern für ein weiteres Spiel

1. Raum hoch/quer, Rand, zwei Requisiten malen — eigene Farbwelt, damit sich
   die Spiele unterscheiden (Doko: rote Kreuz-Banner und Kneipe, Skat: grüne
   Tapete, Kachelofen, Eichel-Wimpel).
2. `KtSpiel` und `REQUISITEN` in `Kartentisch.tsx` ergänzen, ggf. die
   Rand-Teilung in `kartentisch.css` (`.kt--<spiel> .kt-rand`).
3. Im Tisch `ktNeu` wie in `screens/Table.tsx` einbauen.

## DreckBro: kein Tisch, sondern die Schlammbucht

DreckBro hat kein Kartentisch-Brett: `KtRaum spiel="dreckbro"` liefert nur die
Bucht (Eis in der Mitte, Schlamm unten), alles andere liegt in
`public/kartentisch/dreckbro/`:

| Datei | Inhalt |
| --- | --- |
| `pinguin-0/1/2.webp` | Spielpinguin blitzblank / fleckig / ganz im Schlamm (300 px breit, Füße unten) |
| `iglu.webp` | Eisbogen, liegt **hinter** dem Pinguin (davor deckte er Kopf und Brust) |
| `karte-<art>.webp`, `karte-ruecken.webp` | sieben Kartenmotive und das Rückseiten-Emblem, freigestellt |
| `scholle.webp`, `kiste.webp` | Eisscholle je Spieler, Fischkiste für den Stapel |

Aussehen in `minispiele/dreckbro/bucht.css` (neuer Look) und `bilder.css`
(Bilder, beide Looks). Damit ist auch die Bildbestellung
`docs/ASSETS-DRECKBRO.md` (Nr. 1–11) erfüllt; das Banner kommt seit dem Ausbau
aus `public/broremote/ausbau/dreckbro.webp`. Originale:
`brauweg-art/kartentisch/dreckbro`.

## BroBluff: die Pfahlbau-Taverne

`public/kartentisch/brobluff/`: Raum hoch/quer (Taverne auf Stelzen bei Nacht,
Bullaugen, Netze, Falltür), `rand.webp` (Schiffsholz mit Tau, **601 × 627,
Ecken 190 px, `border-image-repeat: round`** — wie bei Cambio würde das Tau
gestreckt verschmieren; die Seitenstücke sind mit
`kartentisch-art/werkzeug/rand-kachel.mjs` so lang geschnitten, dass Ende und
Anfang nahtlos aneinanderpassen), `filz.webp` (Kompassrose), Kartenmotive
`motiv-krone/anker/diamant/joker/ruecken.webp`, Requisiten `laterne`,
`kakao` und `rettungsring` (wer ins Wasser fiel). Aussehen:
`minispiele/brobluff/taverne.css`; Fernrohr und Platsch-Spritzer liegen nur
im Archiv.

## Bauernskat: die Bauernstube

`public/kartentisch/bauernskat/`: Raum hoch (1440 × 2160) und quer
(2160 × 1440) — Holzstube im Winter mit Sprossenfenster, rot karierten
Vorhängen, Petroleumlampe, Kuhglocke und bemalten Tellern; `rand.webp`
(Kiefernholz, **800 × 800, `border-image-slice: 100`** — der gemalte Rand
belegt rund 74 px, die Ecken bis 90 px, gemessen am Alphakanal), Requisiten
`krug` (Steinkrug, links) und `aepfel` (Apfelschale, rechts). Kein eigenes
Tuch: Der Filz kommt wie überall aus der gewählten Szenerie. Gemalt mit
codex nach dem Stil der vorhandenen Räume, vergrößert mit Real-ESRGAN,
freigestellt über Magenta-Schlüssel, gewandelt mit `wandeln.mjs szene`.
Originale samt Aufträgen unter `kartentisch-art/bauernskat`; Kerze und
Brezel sind gemalt, aber nicht eingebaut. Aussehen:
`minispiele/bauernskat/bauernskat.css` — hochkant zwei Reihen zu vier je
Auslage, quer eine Reihe zu acht mit Schildern links und Stich rechts.
