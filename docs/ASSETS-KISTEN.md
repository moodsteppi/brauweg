# Bildbestellung: Kisten-Rework (Weihnachten 2026)

Bestellung nach `CLAUDE.md`, Regel 5. Gehört zum Artefakt „Kisten-Rework
Weihnachten" (Robin, 07.12.2026). Der Server ist gebaut (PR „Kisten-Rework 1/4",
Zweig `kisten/server-kern`). Ein Entwurf der Startseite mit Regal liegt auf
dem Zweig `kisten/startseite-entwurf`.

**Wer malt:** Robin mit `codex exec` (ChatGPT-Bildmodell). Unter jedem Bild
steht ein fertiger Prompt. **Wer einbaut:** Niklas. Robin gibt die Rohbilder
zurück, dann wandelt und prüft Niklas sie.

**Bis zur Lieferung** laufen die heutigen Truhenbilder als Platzhalter
(`public/hub/truhe-*.webp`). Unter den neuen Dateinamen liegt bis dahin
**nichts**: Ein `<img>` auf eine fehlende Datei zeigt einen weißen Kasten.

---

## 0. Was alles bestellt ist (Überblick)

| Teil | Dateien | Muss / Kann |
| --- | --- | --- |
| 1. Kisten: 5 Arten × 3 Zustände | 15 | **Muss** (zu und offen), Kann (aufschließend) |
| 2. Leerer Kistenplatz | 1 | Muss |
| 3. Skin-Teil je Seltenheit | 3 | Muss |
| 4. Emote-Teil | 1 | Muss |
| 5. Joker je Seltenheit | 3 | Muss |
| 6. Boost-Karten | 7 | Muss |
| 7. Bühnen-Hintergrund, unten verlängert | 2 | Muss |
| 8. Neue Emotes (episch, legendär) | 5 | Muss, weil es heute keine gibt |
| 9. Strahlenkranz beim Öffnen | 1 | Kann |

**38 Bilder**, davon 6 optional (die fünf „schließt auf" und der Strahlenkranz).

---

## 1. Was für alle Bilder gilt

**Stil:** genau wie die vorhandenen Hub-Truhen (`public/hub/truhe-holz.webp`,
`-silber`, `-gold`, `-diamant`), die als Vorlage mitgehen. Ein polierter,
stilisierter 3D-Look mit warmem, gemaltem Anstrich: kräftige, leicht runde
Formen, satte Farben, Licht von **oben links**, weiche Schatten im Objekt.
Handyspiel, kein Fotorealismus.

**Vorlage über `--image`:** Jeder Prompt nennt seine Vorlage. Für alle
Kisten-Bilder ist es die Truhe derselben Art bzw. die Goldtruhe. So bleiben
Blickwinkel, Licht und Größe im Bild gleich.

**Erzeugen:**

```bash
codex exec --skip-git-repo-check --sandbox read-only --image <vorlage> - < prompt.txt
```

Das Bild liegt danach unter `~/.codex/generated_images/<session-id>/`, in der
Regel als Quadrat 1254 × 1254 mit Alpha. Höchstens drei gleichzeitig.

**Rückgabe:** die Rohbilder als PNG, **genau so benannt wie unten**, in den
Ordner `kisten/` des Archivs
[`moodsteppi/brauweg-art`](https://github.com/moodsteppi/brauweg-art). Eine
ZIP an Niklas geht genauso. Niklas wandelt sie in WebP auf Sollgröße. **Nichts
davon direkt nach `packages/client/public/`.**

### Was NICHT ins Bild gehört (gilt für alle 38)

Drei dieser Fehler sind hier schon passiert. Deshalb steht dieser Teil in jeder
Bestellung:

1. **Kein Schachbrett statt Alphakanal.** Prüfung: alle vier Ecken Alpha 0, auf
   rotem **und** weißem Grund ohne Saum, gleich hell. Gilt für alles außer dem
   Bühnen-Hintergrund (Teil 7), der ist absichtlich deckend.
2. **Kein eingebrannter Text und keine Zahlen.** Keine Buchstaben, kein „XP",
   kein „x2", keine Ziffern auf Münzen, Uhren oder Karten. Zeit, Preis und Name
   setzt die App als Text darüber, und sie ändern sich.
3. **Keine Originalauflösung unter `public/`.** Die Rohbilder gehen ins Archiv.
4. Kein Rahmen, kein Schlagschatten nach außen, kein Boden unter dem Objekt
   (Ausnahme Teil 2 und 7). Den Schatten setzt die App.
5. **Kein Inhalt in geschlossenen Kisten.** Keine Münzen, die herausschauen.
   Das Bild darf nicht verraten, was drin ist.
6. Keine Bedienelemente (Knöpfe, Pfeile, Uhren-Zeiger mit Zahlen).
7. Kein Alkohol, keine Waffen außer der Ritterrüstung, die die Pinguine schon
   tragen.

### Lesbarkeit

Im Regal ist eine Kiste **etwa 72 px** breit, in Listen 46 px. Die Art muss
auf einen Blick zu erkennen sein, und zwar **an der Form, nicht nur an der
Farbe** (Rot-Grün-Schwäche; Silber gegen Gold ist knapp). Mit steigender Art
wachsen Beschläge, Zierrat und Deckelwölbung.

---

## 1. Die Kisten: 5 Arten × 3 Zustände

**Maße roh:** Quadrat (1254 × 1254), die Kiste mittig, etwa **70 % der Breite**,
unten 8 % Luft. **Ausgeliefert:** 288 × 288 WebP.

| Art | Wofür | Vorlage | Motiv |
| --- | --- | --- | --- |
| `holz` | Sieges-Kiste, häufig (65 %) | `truhe-holz.webp` | Schlichte Holzkiste, zwei Eisenbänder, einfaches Schloss. Freundlich, nicht armselig. |
| `silber` | Sieges-Kiste (27 %) | `truhe-silber.webp` | Kräftigere Silberbeschläge, Deckel leicht gewölbt, feine Gravur. |
| `gold` | Sieges-Kiste, selten (8 %) | `truhe-gold.webp` | Gewölbter Deckel, Goldbeschläge, Zierleisten, großes Schloss, ein Wappen mit Pik. |
| `diamant` | nur Kauf und hohe Stufen | `truhe-diamant.webp` | Nachtblau mit Gold, eingelassene hellblaue Kristalle, ein großer Stein am Schloss. Die prächtigste. |
| `tag` | Tageskiste für 5 von 8 Aufgaben | `truhe-holz.webp` | **Neu und anders als die vier:** grünes Holz mit Goldkanten, eine rote Schleife über dem Deckel, an der ein kleines Pergament mit Siegel hängt (ohne Schrift). Sie soll „Belohnung für heute" sagen, nicht „Sieg". |

**Die drei Zustände** je Art:

| Datei | Zustand | Was zu sehen ist |
| --- | --- | --- |
| `kiste-<art>.png` | **zu** | Geschlossen, Schloss zu. |
| `kiste-<art>-offen.png` | **offen** | Derselbe Blickwinkel, Deckel nach hinten offen, Kiste **leer**, ein warmer Lichtschein aus dem Inneren. Was drin war, zeigt die App. |
| `kiste-<art>-schliesst.png` | **schließt auf** *(Kann)* | Wie „zu", aber das Schlüsselloch leuchtet golden und ein Schlüssel steckt darin. **Keine Uhr ins Bild**, die Zeit setzt die App. |

**Abnahme Kisten:**
- **Zu und offen übereinandergelegt:** Der Korpus sitzt an derselben Stelle,
  sonst springt die Kiste beim Öffnen.
- Nebeneinander ergeben Holz → Silber → Gold → Diamant eine Leiter, die man
  auch in Graustufen liest.
- Die Tageskiste ist neben den vier anderen sofort als „anders" zu erkennen.

**Prompt (Beispiel Gold, zu; für die anderen Art und Motiv tauschen):**

```text
Male eine geschlossene Schatzkiste für ein Handyspiel, im exakt gleichen Stil,
Blickwinkel, Licht (oben links) und Größe im Bild wie die Vorlage. Gold-Kiste:
gewölbter Deckel, Goldbeschläge, Zierleisten an den Kanten, großes Schloss mit
einem Pik-Wappen. Die Kiste füllt etwa 70 % der Bildbreite, mittig, unten etwas
Luft. Freigestellt mit echtem transparentem Hintergrund (Alphakanal), kein
Schachbrettmuster, kein Boden, kein Schatten nach außen, kein Text, keine
Zahlen, kein Inhalt sichtbar. Quadratisch.
```

**Prompt offen:** wie oben, dazu: „Derselbe Blickwinkel und dieselbe Lage der
Kiste wie die Vorlage, aber der Deckel steht nach hinten offen. Die Kiste ist
leer, aus dem Inneren kommt ein warmer goldener Lichtschein. Keine Münzen,
keine Gegenstände." Als `--image` die **geschlossene** Fassung derselben Art
nehmen, damit der Korpus passt.

---

## 2. Leerer Kistenplatz

`kistenplatz-leer.png`. Roh quadratisch, ausgeliefert 288 × 288.

Eine **leere, flache Mulde im Holzregal**, von vorn leicht oben gesehen: ein
dunkler Holzrahmen mit Messingecken, innen ein dunkler Filzboden. Darin ein
**gestrichelter Umriss einer Kiste**, nur angedeutet, wie eingeritzt. So liest
man „hier kommt eine Kiste hin". Gleiches Licht wie die Kisten.

Steht im Regal an der Stelle einer Kiste, darf also **nicht größer wirken als
eine Kiste**. Freigestellt mit Alpha, kein Text.

---

## 3. Skin-Teil je Seltenheit

`teil-selten.png`, `teil-episch.png`, `teil-legendaer.png`. Roh quadratisch,
ausgeliefert 160 × 160 (angezeigt 24–56 px).

Ein **Stoff-Flicken in Puzzleteil-Form** mit Ziernaht am Rand. Er steht für
„ein Stück von einem Skin". Die Seltenheit zeigt sich an Farbe **und** Form:

| Datei | Farbe | Zusatz an der Form |
| --- | --- | --- |
| `teil-selten` | Blau | schlicht |
| `teil-episch` | Lila | goldene Naht, ein kleiner Stern aufgestickt |
| `teil-legendaer` | Gold-Orange | goldene Naht, drei Sterne, leichtes Glitzern am Rand |

Gleiche Puzzle-Grundform bei allen drei. Mittig, etwa 75 % der Fläche, Alpha,
kein Text.

## 4. Emote-Teil

`teil-emote.png`, wie Teil 3: ein **runder Stoff-Flicken in Puzzle-Form** mit
einem aufgestickten lachenden Pinguingesicht, Farbe Türkis. Dasselbe Teil für
alle Emote-Seltenheiten. Die App färbt den Rand nach Seltenheit.

---

## 5. Joker je Seltenheit

`joker-selten.png`, `joker-episch.png`, `joker-legendaer.png`. Roh quadratisch,
ausgeliefert 160 × 160.

Ein Joker ersetzt ein beliebiges Teil seiner Seltenheit. Motiv: **dasselbe
Puzzleteil wie in Teil 3, aber aus glänzendem Metall statt Stoff**, mit einem
Regenbogen-Schimmer an den Kanten und einem eingeprägten Stern in der Mitte. Die
Farbe des Metalls folgt der Seltenheit (Blau-Silber, Lila, Gold). Er muss
neben dem Stoff-Teil derselben Seltenheit klar „besser, aber verwandt" wirken.

Alpha, kein Text, kein „J".

---

## 6. Boost-Karten

Sieben Karten im **Hochformat 2 : 3**, roh 1024 × 1536, ausgeliefert
240 × 360. Alle mit **demselben Kartenrahmen**: dunkles Nachtblau, ein schmaler
goldener Rand, abgerundete Ecken, oben eine leere Zierleiste (dort setzt die
App den Namen). Darin mittig ein Symbol, darunter etwa 25 % frei für Dauer und
Wirkung als Text.

| Datei | Boost | Symbol |
| --- | --- | --- |
| `boost-xp.png` | XP-Boost (doppelte XP, 30 Min) | ein grün leuchtender Stern mit zwei Pfeilen nach oben |
| `boost-muenzen.png` | Münz-Boost (doppelte Münzen, 30 Min) | zwei übereinanderliegende Goldmünzen, eine mit Pik-Prägung, kein Zahlwert |
| `boost-manufaktur-schub.png` | Manufaktur-Schub (+50 %, 15 Min) | ein Zahnrad mit einem Blitz davor |
| `boost-manufaktur-ertrag.png` | Manufaktur-Ertrag (eine Stunde sofort) | eine Sanduhr, aus der Spielkarten statt Sand fallen |
| `boost-siedler-eile.png` | Siedler-Eile (Bauzeit halbiert, 15 Min) | ein Holzhammer mit Bewegungslinien vor einem kleinen Fachwerkhaus |
| `boost-startschild.png` | Startschild (Pro-Subway, ein Lauf) | ein runder Ritterschild mit blauem Schimmer |
| `boost-zweites-leben.png` | Zweites Leben (Flying Bro, ein Flug) | eine weiße Feder mit kleinem Herz |

**Keine Zahl und kein „x2" auf der Karte.** Die App schreibt Dauer und Wirkung
darunter.

Alpha außerhalb der Karte. Alle sieben nebeneinander: gleicher Rahmen, gleiche
Symbolgröße.

---

## 7. Bühnen-Hintergrund, unten verlängert

**Warum:** Auf der Startseite steht künftig das Kistenregal **unter den Füßen
des Pinguins**. Der heutige Hintergrund endet knapp unter der Bühne, die Kisten
stünden dann im Nichts (siehe Entwurf, Bild 2). Der Boden muss bis unter das
Regal reichen.

| Datei | Vorlage (`--image`) |
| --- | --- |
| `buehne-regal.png` | `public/start/gruppe/buehne.webp` (1024 × 1110) |
| `buehne-regal-weihnacht.png` | `public/start/gruppe/buehne-weihnacht.webp` (1024 × 1110) |

- **Maße roh:** Hochformat 1024 × 1536. Ausgeliefert 1024 × 1400 WebP, deckend
  (kein Alpha).
- **Die oberen 1110 px bleiben wie die Vorlage.** Raum, Licht, Baum, Kamin und
  die runde Bühne bleiben an derselben Stelle. Die Pinguine stehen per Code
  genau dort.
- **Neu ist der untere Teil (etwa 290 px):** Die Vorderkante der runden Bühne
  geht in einen breiten, **ruhigen Holzdielenboden** über. Darauf steht ein
  **langes Holzregal-Brett mit Pik-Konsolen** über die ganze Breite, wie
  `public/start/gruppe/regal-brett.webp`.
- **Freihaltezone:** auf dem Brett und 200 px darüber nichts, keine Deko,
  keine Geschenke. Dort setzt die App die vier Kisten.
- Unten weich ins Dunkle auslaufen. Darunter liegen die Knöpfe „Spielen" und
  „Spielmodus wählen".

**Prompt:**

```text
Verlängere dieses Bild nach unten auf das Hochformat 1024 x 1536. Der obere
Teil bleibt exakt wie die Vorlage (gleicher Raum, gleiches Licht, gleiche
Bühne an derselben Stelle). Unten geht die Vorderkante der runden Holzbühne in
einen ruhigen, warmen Holzdielenboden über. Darauf steht über die ganze Breite
ein langes, schlichtes Holzregalbrett mit geschnitzten Pik-Konsolen. Auf dem
Brett und darüber bleibt alles leer, keine Gegenstände, keine Deko. Der Boden
läuft am unteren Rand weich ins Dunkle aus. Gleicher Malstil, kein Text.
```

**Abnahme:** In der Startseite eingesetzt stehen die vier Kisten **auf** dem
Brett, nicht davor oder darüber. Niklas prüft das im Browser mit dem Entwurf.

---

## 8. Neue Emotes: episch und legendär

**Warum:** Im Katalog gibt es 8 sammelbare Emotes, **6 gewöhnliche und 2
seltene, aber kein episches und kein legendäres**. Kisten würfeln Emote-Teile
nach Seltenheit. Ohne epische und legendäre gibt es dort nichts zu sammeln.

Format wie die vorhandenen (`public/hub/emote-prusten.png`, 256 × 256): ein
**runder Goldrahmen-Medaillon** mit dem Ritter-Pinguin als Brustbild. Vorlage
für alle fünf ist `emote-prusten.png`. Roh quadratisch mit Alpha, ausgeliefert
256 × 256 PNG.

| Datei | Seltenheit | Ausdruck |
| --- | --- | --- |
| `emote-jubel.png` | episch | reißt beide Flügel hoch, Konfetti um den Kopf |
| `emote-staunen.png` | episch | große Augen, Schnabel offen, kleine Sterne |
| `emote-cool.png` | episch | Sonnenbrille, lässig grinsend, Daumen hoch |
| `emote-krone.png` | legendär | trägt eine Krone statt des Helms, majestätischer Blick, **Rahmen in Lila-Gold** statt Gold |
| `emote-feuer.png` | legendär | Augen glühen, um den Kopf züngeln stilisierte Flammen, **Rahmen in Lila-Gold** |

Die beiden legendären bekommen den lila-goldenen Rahmen, damit man die
Seltenheit am Rand sieht. Kein Text, keine Sprechblase.

---

## 9. Strahlenkranz beim Öffnen (Kann)

`kiste-strahlen.png`, 1024 × 1024, Alpha. Ein goldener Strahlenkranz, der
hinter der aufgehenden Kiste steht. **Die inneren 40 % bleiben leer**, dort
sitzt die Kiste. Ohne dieses Bild läuft alles. Dann nimmt die App den heutigen
Lichtschein.

---

## Abnahme gesamt

1. Alle Dateien exakt so benannt wie oben (Kleinschreibung, Bindestriche, kein
   Umlaut: `legendaer`, `schliesst`).
2. Alphaprobe: vier Ecken Alpha 0, auf Rot und Weiß ohne Saum (außer Teil 7).
3. Kein Text, keine Zahlen, kein Schachbrett.
4. Kisten: zu und offen deckungsgleich, Leiter auch in Graustufen lesbar.
5. Lesbar bei 46 px (Kisten), 24 px (Teile, Joker).

## Danach (Niklas)

- Wandeln mit `node ~/bildwerkzeug/wandeln.mjs <quelle> <ziel> [szene|wappen]`
  (auf dem Mac). Kisten, Teile und Joker als `wappen`, der Hintergrund als
  `szene`. Ablage: `public/kisten/`, Emotes nach `public/hub/`.
- **Dateigröße vor dem Commit ansehen:** eine Kiste unter 40 kB, eine Boost-Karte
  unter 60 kB, der Hintergrund unter 180 kB.
- Emotes in den Katalog (`packages/server/src/tischware.ts`, `emotes.ts`)
  eintragen. Danach liefert die Kiste sie von selbst als Teile.
