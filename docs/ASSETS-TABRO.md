# Bildbestellung Tabro

Stand 27.12.2026. Bis zur Lieferung steht `packages/client/public/tabro/titel.svg`
an beiden Stellen.

## 1. Banner / Kachel

| | |
|---|---|
| Datei | `packages/client/public/tabro/titel.webp` |
| Maß | Original 1536 × 1024 (3:2), ausgeliefert 768 × 512 |
| Gewicht | höchstens 90 kB |
| Einbau | `bannerFuer` in `packages/client/src/screens/StartNeu.tsx` |

**Motiv:** Zwei kleine Gruppen Pinguine in der Hütte des Hauses. Links ein
Pinguin, der wild gestikulierend erklärt und sich den Schnabel zuhält; hinter
ihm raten zwei. Rechts lauert einer mit der Flosse über einem großen roten
Summer. Links blaues, rechts oranges Licht (Teamfarben `#4aa8ff` / `#ff9b3d`).

**Freihalte-Zonen:** unteres Viertel ruhig und dunkel (dort steht der Titel).
Das Motiv sitzt in der Mitte 70 %: Die Kachel schneidet links und rechts ab.

## 2. Hintergrund am Tisch (kann später kommen)

`packages/client/public/tabro/raum.webp`, hochkant 1080 × 1920, höchstens
120 kB: dieselbe Hütte leer, dunkel und unscharf. Mitte ganz ruhig, dort liegen
Karte und Knöpfe.

## Nicht ins Bild

- keine Schrift, keine Buchstaben, keine Zahlen, auch nicht auf Karten oder
  Sprechblasen (Fragezeichen und Punkte ebenso wenig)
- kein Schachbrettmuster anstelle von Transparenz; beide Bilder sind deckend
- kein Alkohol, keine Gläser oder Flaschen (App ist jugendfrei)
- keine Sanduhr zusammen mit gelben Karten, nichts, das an die Verpackung eines
  bestehenden Spiels erinnert
- keine Menschen, keine Marken

## Abnahme

- Bei 160 px Breite sind Erklärer und Summer noch zu erkennen.
- Dateigröße vor dem Einbau ansehen; nur WebP unter `public/`, das Original ins
  Archiv `moodsteppi/brauweg-art`.
