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

## Wie es gebaut ist

| Datei | wofür |
|---|---|
| `src/startseite/kulisse.ts` | welches Spiel eine Kulisse hat, ihre Bilder, und ab wann sie zu sehen ist |
| `src/startseite/kulisse.css` | Farben und Formen je Kulisse, oben das Gemeinsame |
| `public/start/gruppe/kulisse/<spiel>/` | die Bilder |
| `werkzeug/kulisse/` | womit sie entstanden sind |

- **Umgeschaltet wird erst, wenn das Bühnenbild geladen ist** (`useKulisse`),
  beim Schuhkarton dazu die eigene Figur. Bis dahin steht, was vorher dastand;
  ohne Netz bleibt es bei der Taverne.
- **Zwei Bilder je Kulisse**, dieselbe Szene im selben Maßstab: `hoch` für die
  Handyspalte (1170 × 2808), `quer`, wenn neben der Bühne Platz ist (2746 × 1802:
  Tablet und Handy quer, breiter Hub am PC). Geladen wird nur das passende.
- **Ausgerichtet wird an der Breite der Bühne** (`cqw`), wie beim Regal der
  Taverne. Podest und Kistenplätze im Bild liegen deshalb auf jedem Gerät da, wo
  `podestPlaetze` Figuren und Kisten hinstellt. Die Maße stehen in `kamera.ts`.
- **Golf** behält die gewohnten Figuren, sie passen in die gemalte Welt. Der
  **Schuhkarton** hat eigene im Look des Spiels (`figuren/<figur>/<bewegung>.webp`,
  Zellen 768 px hoch, Raster wie in `lobby.ts`). Geladen wird der Stand, jede
  Bewegung erst, wenn sie jemand macht.

## Bilder neu rendern

Der Client läuft dafür als Vorschau (`npx vite`, Port in `PORT`), `playwright`
muss auffindbar sein. Alles vom Wurzelverzeichnis aus:

```bash
K=packages/client/werkzeug/kulisse

# Nur für den Schuhkarton: Das Alien über dem Kartonrand ist das aus dem Spiel, das hier stillsteht und hineinschaut.
# Nach dem Rendern wieder löschen, es gehört nicht ins Spiel.
M=packages/client/src/schuhkarton/modelle
patch -o $M/alien-tanz.ts $M/alien.ts < $K/alien-tanz.patch

node $K/szene.cjs schuh hoch.png 390 936 3                       # oder golf
node $K/szene.cjs schuh quer.png 1248 819 2.2 '{"breit":true}'
python3 $K/buehnenbild.py hoch.png schuhkarton hoch
python3 $K/buehnenbild.py quer.png schuhkarton quer

# Figuren: Zielordner, Zellenhöhe, Figuren, Bewegungen
node $K/blaetter.cjs packages/client/public/start/gruppe/kulisse/schuhkarton/figuren 768 basis,lebkuchen stand,winken

node $K/szene.cjs freunde freunde.png 120 112 4
python3 $K/texturen.py freunde.png                               # Holz und Rasen der Golf-Knöpfe, Freunde-Bild
python3 $K/medaillon.py                                          # rundes Bild im Spielen-Knopf
node $K/zeichen.mjs                                              # die kleinen Zeichen als SVG
```

Die Bühnen sind in 3D gebaut: der Schuhkarton aus den Bausteinen des Spiels
(`modelle/stil-haus.ts`), der Golfplatz aus Modellen und Texturen unter
`public/golf/neu` und `public/kart/modelle`. Es ist nichts zugekauft.

## Ein weiteres Spiel

1. Bühne bauen, am besten mit `kamera.ts` als Vorlage: Podest, darunter vier
   Kistenplätze, darunter ruhiger Grund für die Knöpfe. `hoch.webp` und
   `quer.webp` ablegen.
2. In `kulisse.ts` den Namen in `Kulisse` und `KULISSEN`, eigene kleine Bilder in
   `ZEICHEN`, das Bild im Spielen-Knopf in `kulissenMedaillon`.
3. In `kulisse.css` einen Abschnitt wie die beiden vorhandenen: erst die Farben
   (`--k-…`, `--kulisse-oben`, `--kulisse-unten`), dann die Formen der Knöpfe.
4. Ansehen: 360 × 640, 390 × 844 und 430 × 932, Tablet hoch und quer, PC mit
   `?hubbreit=an`; allein, zu viert und zu acht, mit Kisten, bei „Bereit?“ und in
   der Suche, auf Deutsch und Englisch. `/?dev=hub` zeigt die Startseite ohne Anmeldung.
