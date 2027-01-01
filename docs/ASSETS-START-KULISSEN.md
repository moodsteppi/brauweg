# Startseite im Look des gewählten Spiels (01.01.2027)

Wer auf der Startseite Golf oder Schuhkarton wählt, steht in der Welt dieses
Spiels: eigene Bühne, eigene Plätze für die Kisten, Aufgaben, Freunde, Spielen
und Spielmodus im selben Stil. Bei jedem anderen Spiel bleibt die Taverne.

**Die Leiste oben (Profil, Pokale, Münzen, Edelsteine) und die Reiter unten
(Shop, Cup, Start, Sammlung, Clan) sehen bei jedem Spiel gleich aus.** Das war
die Bedingung bei der Abnahme. Darum hängt alles an `.sg[data-kulisse]`, und
`kulisse.test.tsx` lässt in `kulisse.css` keine Regel für `.hb-kopf` oder
`.hb-tabs` durch. Überlagerungen (Spielwahl, Freunde, Emote-Rad, Sprechblasen)
bleiben ebenfalls, wie sie sind.

**Der Übergang dazwischen gehört zur Kulisse.** Oben und unten schließt die Szene
mit einer Leiste aus ihrem eigenen Material ab (`--k-kante…` je Spiel): Wellpappe
mit Tuschelinie beim Schuhkarton, eine Holzbande mit Gras davor beim Golf. Vorher lag
dort ein dunkler Verlauf, der auf hellem Holz und heller Tapete wie Schmutz
aussah. Hinter der Kopfleiste steht, solange eine Kulisse zu sehen ist, das ruhige
Dunkelgrün der App statt der Spielstube: Deren Laternen schnitt die Szene
mittendurch.

## Wie es gebaut ist

| Datei | wofür |
|---|---|
| `src/startseite/kulisse.ts` | welches Spiel eine Kulisse hat, ihre Bilder, und ab wann sie zu sehen ist |
| `src/startseite/kulisse.css` | Farben und Formen je Kulisse, oben das Gemeinsame |
| `src/startseite/Kulissenleben.tsx`, `kulissenleben.css` | was sich darin bewegt |
| `src/startseite/kulisse-teile.ts`, `kulisse-<spiel>.json` | welche Teile das sind und wo sie liegen (die JSON schreibt `teile.py`) |
| `public/start/gruppe/kulisse/<spiel>/` | die Bilder |
| `werkzeug/kulisse/` | womit sie entstanden sind |

- **Umgeschaltet wird erst, wenn das Bühnenbild und die beweglichen Teile geladen
  sind** (`useKulisse`), beim Schuhkarton dazu die eigene Figur. Ein Teil, das
  fehlt, hält nichts auf. Bis dahin steht, was vorher dastand;
  ohne Netz bleibt es bei der Taverne.
- **Zwei Bilder je Kulisse**, dieselbe Szene im selben Maßstab: `buehne-hoch` für die
  Handyspalte (1170 × 2808), `buehne-quer`, wenn neben der Bühne Platz ist (2746 × 1802:
  Tablet und Handy quer, breiter Hub am PC). Geladen wird nur das passende.
- **Ausgerichtet wird an der Breite der Bühne** (`cqw`), wie beim Regal der
  Taverne. Podest und Kistenplätze im Bild liegen deshalb auf jedem Gerät da, wo
  `podestPlaetze` Figuren und Kisten hinstellt. Die Maße stehen in `kamera.ts`.
- **Golf** behält die gewohnten Figuren, sie passen in die gemalte Welt. Der
  **Schuhkarton** hat eigene im Look des Spiels (`figuren/<figur>/<bewegung>.webp`,
  Zellen 768 px hoch, Raster wie in `lobby.ts`). Geladen wird der Stand, jede
  Bewegung erst, wenn sie jemand macht.

## Was sich bewegt

Im Bühnenbild fehlen die beweglichen Teile. Jedes liegt als kleines Bild genau in
seiner Lücke, in denselben `cqw` wie Podest und Kisten, darum passt es auf jedem
Gerät und in beiden Formen. CSS verschiebt und dreht sie; es läuft kein JavaScript
je Bild und keine zweite WebGL-Fläche.

- **Golf** (Runde 15 s): Die Mühle dreht sich und die Fahne weht durchgehend. Der
  Schläger holt aus, der Ball rollt hinter der Figur durch ins Loch, die beiden
  Pinguine am Rand hüpfen, ein neuer Ball fällt herein. `vorn` (Baum, Laterne,
  Fahnenstange, Bande) und `lochrand` (Rasen vor dem Loch) sind Ausschnitte der
  Bühne, hinter denen Flügel und Ball verschwinden.
- **Schuhkarton** (Runde 13 s): Das Alien wiegt sich über dem Kartonrand, schaut
  nach rechts, nach links und heraus, blinzelt, wippt mit den Fühlern und trommelt
  mit den Fingern. Was unter dem Kartonrand läge, schneidet `.kl-alien` ab. Am
  Tablet quer reicht die Bühne nicht bis zum Rand hinauf: Dort sieht man es nicht.
- In Ruhe steht jedes Teil da, wo es gerendert wurde. „Weniger Bewegung“ im Gerät
  schaltet deshalb einfach alle Animationen ab. Auf den anderen Reitern des Hubs
  hält die Kulisse an.

## Bilder neu rendern

Der Client läuft dafür als Vorschau (`npx vite`, Port in `PORT`), `playwright`
muss auffindbar sein. Alles vom Wurzelverzeichnis aus:

```bash
K=packages/client/werkzeug/kulisse

# Nur für den Schuhkarton: Das Alien über dem Kartonrand ist das aus dem Spiel, in einer Fassung, die sich stellen lässt.
# Nach dem Rendern wieder löschen, es gehört nicht ins Spiel.
M=packages/client/src/schuhkarton/modelle
patch -o $M/alien-tanz.ts $M/alien.ts < $K/alien-tanz.patch

# Bühne (`leer`) und bewegliche Teile, alle im selben Ausschnitt; danach zuschneiden, messen, ablegen.
node $K/teile.cjs golf g leer,vorn,fluegel,ball,ballschatten,schlaeger,pinguin-l,pinguin-r,fahne:0,fahne:1,…,fahne:15
node $K/teile.cjs golf g leer quer
python3 $K/teile.py g golf
node $K/teile.cjs schuh s leer,kopf,fuehler-l,fuehler-r,finger-00,finger-01,finger-02,augen:ruhig,augen:links,augen:rechts,augen:vorn,augen:ruhig+halb,augen:ruhig+zu
node $K/teile.cjs schuh s leer quer
python3 $K/teile.py s schuhkarton

# Die ganze Szene in einem Bild, zum Ansehen und für das Medaillon (oder golf; quer: 1248 819 2.2 '{"breit":true}')
node $K/szene.cjs schuh hoch.png 390 936 3

# Figuren: Zielordner, Zellenhöhe, Figuren, Bewegungen
node $K/blaetter.cjs packages/client/public/start/gruppe/kulisse/schuhkarton/figuren 768 basis,lebkuchen stand,winken

node $K/szene.cjs freunde freunde.png 120 112 4
python3 $K/texturen.py freunde.png                               # Holz und Rasen der Golf-Knöpfe, Freunde-Bild
python3 $K/medaillon.py hoch.png                                 # rundes Bild im Spielen-Knopf
node $K/zeichen.mjs                                              # die kleinen Zeichen als SVG
```

Die Bühnen sind in 3D gebaut: der Schuhkarton aus den Bausteinen des Spiels
(`modelle/stil-haus.ts`), der Golfplatz aus Modellen und Texturen unter
`public/golf/neu` und `public/kart/modelle`. Es ist nichts zugekauft. Mühle und
Flügel sind dort EIN Netz; `muehle.ts` trennt sie und füllt die Löcher dahinter.

## Ein weiteres Spiel

1. Bühne bauen, am besten mit `kamera.ts` als Vorlage: Podest, darunter vier
   Kistenplätze, darunter ruhiger Grund für die Knöpfe. `buehne-hoch.webp`
   und `buehne-quer.webp` ablegen, was sich bewegen soll als eigenes Teil.
2. In `kulisse.ts` den Namen in `Kulisse` und `KULISSEN`, in `kulisse-teile.ts` die
   beweglichen Teile von hinten nach vorn (in `Kulissenleben.tsx` steht, wie sie
   zusammenhängen), eigene kleine Bilder in
   `ZEICHEN`, das Bild im Spielen-Knopf in `kulissenMedaillon`.
3. In `kulisse.css` einen Abschnitt wie die beiden vorhandenen: erst die Farben
   (`--k-…`, `--kulisse-oben`, `--kulisse-unten`), dann die Formen der Knöpfe.
4. Ansehen: 360 × 640, 390 × 844 und 430 × 932, Tablet hoch und quer, PC mit
   `?hubbreit=an`; allein, zu viert und zu acht, mit Kisten, bei „Bereit?“ und in
   der Suche, auf Deutsch und Englisch. `/?dev=hub` zeigt die Startseite ohne Anmeldung.
