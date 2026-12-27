# Bestellung: BroweGGames-Cup (Grafiken für ChatGPT)

**Nachtrag 27.12.2026:** Aus dem Weihnachtsturnier ist der Neujahrscup geworden
(1.–7.1.2027, Tom). Der Reiter trägt seitdem die „Drachenparade" aus
eigenen Zeichnungen (`cup/CupKopfbild.tsx`, `public/hub/cup-drache/`), ohne
Weihnachtsschmuck. Die Motive unten sind noch die weihnachtlichen und damit
überholt; vor einer neuen Bestellung klären, ob überhaupt noch etwas fehlt.

**Stand 21.12.2026.** Der Cup-Reiter läuft auf staging (`packages/client/src/screens/Cup.tsx`,
`screens/cup.css`). Heute ist dort alles gezeichnet: Pokal als SVG (`cup/CupPokal.tsx`),
Schnee und Girlande in CSS, Podest aus Kästen, Boost-Kärtchen aus den Spielbannern.
Funktioniert, sieht aber nach Baukasten aus. Diese Bestellung ersetzt die Stellen, an
denen man es merkt.

**Reihenfolge, falls die Zeit knapp wird:** C1 → C2 → C3 → C4 → C7. C5 und C6 sind schön,
aber der Cup läuft auch ohne sie. Einbau, bevor der App-Build für den 1.1. entsteht (docs/APP-RELEASE.md).

---

## Stil für alle Bilder (bei jedem Prompt mitgeben)

> Hochwertige 2D-Spielgrafik im Stil einer Mobile-Game-Oberfläche, gemalt mit weichen
> Verläufen und klaren dunklen Konturen, leicht verspielt, warm beleuchtet. Weihnachtliche
> Winternacht. Farben: tiefes Nachtgrün `#0c1716` / `#172925` als Grund, sattes Gold
> `#f5c02e` mit hellen Lichtern `#fff1b0` und tiefen Schatten `#b9780f`, Weihnachtsrot
> `#d94b55`, Tannengrün `#2e8b57`, Schnee bläulich-weiß `#dbe6ff`. Maskottchen ist ein
> Pinguin („Bro"), rundlich, freundlich, große Augen. Kein Text, keine Zahlen, keine Logos.

**Vorbild zum Hochladen:** ein Screenshot vom Cup-Reiter auf staging und eines der
Hub-Banner (`packages/client/public/hub/banner-doppelkopf.webp`), damit ChatGPT Strich und
Licht trifft. Der Pokal soll aussehen wie der jetzige SVG-Pokal, nur gemalt: goldener
Henkelpokal, **Schneehaube auf dem Rand, Stechpalme mit drei roten Beeren vorn**.

---

## C1 — der große Cup-Pokal (Kopf des Reiters)

| | |
|---|---|
| Inhalt | Der Cup-Pokal allein, leicht von unten gesehen, glänzend. Schneehaube oben, Stechpalme vorn, ein paar Funken und Schneeflocken eng am Pokal. Gerader Sockel unten, ohne Schild. |
| Format | **1024 × 1024 px**, quadratisch, Pokal füllt ca. 80 % der Höhe, mittig |
| Hintergrund | **Echt transparent** (PNG mit Alphakanal). Kein Schachbrett, kein Weiß, kein Schein, der hart am Bildrand endet. |
| Freihalten | Sockelvorderseite glatt: Die App schreibt dort nichts, aber eine Gravur sähe nach Text aus. |
| Datei | `public/cup/pokal.webp` (≤ 120 kB nach dem Wandeln, `karten`-Profil) |
| Wird gezeigt | 72–110 pt im Kopf, links neben „Neujahrscup". Muss auch bei 72 pt als Pokal lesbar sein: klare Silhouette, keine Feinheiten, die verschwimmen. |

Die **kleinen** Pokale neben den Zahlen (16–34 pt) bleiben das SVG. Dafür also kein Bild.

## C2 — Kopfbild hinter dem Titel

| | |
|---|---|
| Inhalt | Winternacht über einer verschneiten Arena oder einem Tannenwald-Platz: oben eine Lichterkette in warmem Gold, dahinter Sterne und Tannen, unten Schnee. Ganz rechts zwei, drei Pinguine mit Mütze und Schal, die jubeln oder einen Wimpel schwenken (klein, nicht Hauptsache). |
| Format | **1600 × 800 px** (2 : 1), WebP, **≤ 180 kB** (`szene`-Profil) |
| Freihalten | **Linke 60 %** ruhig und dunkel: Dort stehen Pokal (C1), Titel, Tagesangabe und Countdown. **Unteres Drittel** ebenfalls ruhig, dort liegt der Status-Kasten. |
| Rand | Unten weich in `#0c1716` auslaufen, damit der Übergang zur Seite ohne Kante ist. |
| Datei | `public/cup/kopf.webp` |

## C3 — Siegerpodest (Top 3)

| | |
|---|---|
| Inhalt | Drei Podeststufen nebeneinander aus Holz mit Goldkante, Schnee auf den Oberseiten. Reihenfolge **links 2 (Silber), Mitte 1 (Gold, am höchsten), rechts 3 (Bronze)**. Jede Stufe vorn mit einer glatten Medaillenplakette in ihrer Farbe (Silber `#d7e1f5`, Gold, Bronze `#d88a4b`). |
| Format | **1200 × 600 px**, transparent |
| Freihalten | **Oberseite jeder Stufe:** Dort stellt die App das Pinguin-Porträt, den Namen und die Pokalzahl hin. Also nichts auf den Stufen außer Schnee. **Plakette vorn:** leer, die App schreibt die Platznummer hinein. |
| Datei | `public/cup/podest.webp` (≤ 120 kB) |
| Maße beachten | Die drei Stufen gleich breit (je ein Drittel), Höhen ungefähr 70 % / 100 % / 55 %. Die App legt die Porträts nach genau diesen Dritteln. |

## C4 — Boost-Abzeichen

Klebt oben rechts auf den Spielbanner-Kärtchen („×2" / „×1,5" setzt die App als Text darauf).

| | |
|---|---|
| Inhalt | **Zwei Varianten:** (a) für ×2 ein goldener Stern mit Flammenrand, kräftig, leuchtend; (b) für ×1,5 dieselbe Form, aber silbern und ruhiger. |
| Format | je **384 × 384 px**, transparent |
| Freihalten | **Mitte ca. 55 %** als ruhige, einfarbige Fläche: Dort steht der Faktor in großer Schrift. |
| Dateien | `public/cup/boost-gold.webp`, `public/cup/boost-silber.webp` (je ≤ 40 kB) |
| Wird gezeigt | 48–64 pt. Bei dieser Größe muss es noch als Abzeichen erkennbar sein, also keine Feinheiten. |

## C5 — Gast-Hinweis

| | |
|---|---|
| Inhalt | Bro-Pinguin mit Weihnachtsmütze hält einen goldenen Pokal hoch und schaut fragend oder auffordernd zum Betrachter. |
| Format | **800 × 800 px**, transparent |
| Datei | `public/cup/gast.webp` (≤ 80 kB) |
| Wird gezeigt | In der Karte für Gäste, die sie bittet, ihr Konto zu sichern, damit sie in der Rangliste stehen. |

## C6 — leere Rangliste

| | |
|---|---|
| Inhalt | Ein leeres, verschneites Podest. Daneben putzt ein Pinguin mit einem Tuch den Pokal. Ruhige Stimmung: „Hier ist noch Platz". |
| Format | **1200 × 750 px**, transparent oder auf `#0c1716` |
| Datei | `public/cup/leer.webp` (≤ 120 kB) |
| Wird gezeigt | Vor dem 1.1. und solange noch niemand Pokale hat. |

## C7 — „+ Pokale" am Partie-Ende

Seit dem 21.12. zeigt die App nach jeder Runde oben „+38 Cup-Pokale"
(`cup/CupPokaleHinweis.tsx`), heute mit dem kleinen SVG-Pokal. Das Bild ersetzt ihn:

| | |
|---|---|
| Inhalt | Der Cup-Pokal (wie C1) klein, mit einem Strahlenkranz und Konfetti in Gold und Rot dahinter. |
| Format | **768 × 768 px**, transparent |
| Freihalten | Nur der Pokal mit Kranz, **kein Platz für Text im Bild**: Die Zahl steht rechts daneben in der Leiste. Gezeigt wird es bei 40–56 pt. |
| Datei | `public/cup/plus.webp` (≤ 80 kB) |

---

## Was NICHT ins Bild gehört

- **Kein Text, keine Zahlen**: kein „Cup", kein „1.", kein „×2", kein „2026", keine Gravur auf Pokal oder Plakette. Das setzt alles die App, in Deutsch und Englisch. Eingebrannter Text ist hier schon passiert.
- **Kein Schachbrettmuster** statt Alphakanal (dreimal passiert). ChatGPT malt das gern, wenn man „transparent" schreibt. Abhilfe: „PNG mit echtem Alphakanal, Hintergrund vollständig durchsichtig", und das Ergebnis auf rotem Grund prüfen.
- **Keine Emojis** und keine Emoji-ähnlichen Flachgrafiken (Vorgabe für den Cup).
- Keine Rahmen, Knöpfe oder Kartenumrandungen um die Motive. Die zeichnet die App.
- Keine echten Marken, keine Menschen, nur Pinguine.
- **Keine Originalauflösung unter `public/`**: Originale ins Archiv `brauweg-art` (Ordner `cup/`), ins Repo nur das gewandelte WebP.

## Lieferung

Einen Ordner mit den PNG-Originalen schicken, Namen wie oben ohne Endung (`pokal.png`,
`kopf.png`, …). Gewandelt wird beim Einbau mit
`node ~/bildwerkzeug/wandeln.mjs <quelle> <ziel> karten|szene`.

## Abnahme (prüfe ich beim Einbau)

1. Dateigrößen wie oben (eine Spielkarte liegt bei 80 kB, nicht bei 1,7 MB).
2. Alle transparenten Bilder auf rotem Grund: kein Kasten, kein Schachbrett, saubere Ränder, auch in den Ecken.
3. C1 bei 72 pt und C4 bei 48 pt im Simulator noch erkennbar.
4. C2: Titel und Countdown stehen auf dem iPhone SE (375 pt) auf ruhigem Grund.
5. C3: Porträts sitzen auf den Stufen, nicht davor oder darüber.

## Einbau (mache ich)

Dateien nach `packages/client/public/cup/`. Eingetragen in `Cup.tsx` und `cup.css`. Bis
eine Datei da ist, bleibt die gezeichnete Fassung stehen, damit keine leeren Kästen
auftauchen (CLAUDE.md: kein `<img>` auf eine Datei, die es noch nicht gibt).
