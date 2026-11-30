# Bestellung: Adventskalender in der App (für Robin)

**Stand 30.11.2026, Tom.** In der App zeigt der Adventskalender jeden Tag ein neues Spiel.
Code: `packages/client/src/startseite/Adventskalender.tsx`, Schalter: `UMFANG_KALENDER` (`docs/APP-RELEASE.md`).

**Was es heute schon gibt:** Alles ist mit CSS gezeichnet (Holztüren, Goldzahlen, Lichterkette, Funken). Hinter den Türen stehen die vorhandenen Spielbanner. Diese Fassung geht am 1.12. raus.

**Was diese Bestellung ersetzt:** den Moment, in dem man die App öffnet und die Tür von heute aufgeht. Er soll hochwertig produziert aussehen wie in den Advents-Reels (`reel-fabrik/veo/adventskalender.md`), nicht nach CSS.

**Ablauf in der App.** Am ersten App-Start eines Tages, solange das Türchen zu ist:

1. Vollbild: dunkle Holzwand, Lichterkette oben, Titel „Hey, dein Türchen wartet!“, in der Mitte die große Tür mit der Tageszahl.
2. Man tippt, und die Tür schwingt nach links auf. Licht und Funken fallen heraus. → **A1**
3. Das Spiel des Tages erscheint hinter der Tür, mit Namen und den Knöpfen „Jetzt spielen“ und „Weiter zum Hauptmenü“. → **A2**

Die Knöpfe, die Zahl auf der Tür, den Titel und den Spielnamen setzt die App selbst als Text darüber. **Nichts davon gehört ins Bild.**

---

## A1 — Tür geht auf (Animation, 1 Stück für alle Tage)

| | |
|---|---|
| Inhalt | Geschnitzte dunkle Holztür (Stil wie in den Advents-Reels: Eiche, Goldrand, Goldknauf rechts) schwingt um die **linke** Kante nach links auf. Dahinter warmes goldenes Licht, Funken und ein paar Schneeflocken fliegen nach vorn heraus. Am Ende ist die Öffnung frei und fast leer: nur weiches Licht, durch das das Spielbild darunter sichtbar wird. |
| Format | **16 : 10, 1600 × 1000 px**, 30 fps, **1,2–1,6 s**, keine Schleife |
| Liefern | **WebM (VP9) mit Alphakanal** (`tuer-oeffnen.webm`, ≤ 1,5 MB) **und** MP4 (H.264, ohne Alpha, auf Schwarz, `tuer-oeffnen.mp4`, ≤ 1,5 MB). Safari spielt kein WebM mit Alpha, deshalb braucht es beide. Zusätzlich das erste Bild als `tuer-oeffnen-start.webp` (die geschlossene Tür als Standbild). |
| Freihalten | Die **Mitte** der Tür (etwa 40 % × 30 %): Dort legt die App die Tageszahl darüber, bevor die Tür aufgeht. Also keine Zahl, kein Ornament, kein Knauf in der Mitte. |
| Alpha | Außerhalb von Tür und Lichtschein ist es **echt transparent**, nicht schwarz und kein Schachbrett. Abnahme: auf rotem Grund ansehen (CLAUDE.md, „Bilder mit Alpha auf rotem Grund prüfen“). |
| Letztes Bild | Tür voll offen (ca. 110° nach links, nur noch als schmale Kante am linken Rand sichtbar), Öffnung transparent bis auf einen leichten Goldschimmer am Rand. |

## A2 — das Spiel kommt heraus (Standbild je Spiel, für die ersten 5 Tage)

Je Spiel ein Bild, das hinter der aufgehenden Tür sitzt. Gleicher Stil wie die Hub-Banner (`public/hub/banner-*.webp`), aber **weihnachtlich**: Lichterkette, etwas Schnee, warmes Licht, der Ritter-Pinguin Bro mit Mütze oder Schal.

| Tag | Kennung | Motiv |
|---|---|---|
| 1 (Di) | `doppelkopf` | Bro hält einen Fächer Doppelkopf-Karten, die Kreuz-Dame vorn, am Tisch mit grünem Filz |
| 2 (Mi) | `browort` | Bro mit Holzbuchstaben-Klötzen, die ein Fünf-Buchstaben-Wort legen. **Kein lesbares Wort**, die Klötze sind leer oder von hinten zu sehen |
| 3 (Do) | `skat` | Bro mit drei Skatkarten, zwei verdeckte Karten (der Skat) in der Mitte |
| 4 (Fr) | `brochess` | Bro als Springer auf einem Schachbrett aus Holz, goldene Figuren |
| 5 (Sa) | `kartenmanufaktur` | Bro in der Kartenwerkstatt an der Druckerpresse, Karten fliegen aus der Maschine |

| | |
|---|---|
| Format | **1600 × 1000 px** (16 : 10), WebP, **≤ 180 kB** je Bild (gewandelt mit `node ~/bildwerkzeug/wandeln.mjs <quelle> <ziel> szene`). Original ins Archiv `brauweg-art`, nicht ins Repo. |
| Freihalten | **Unteres Viertel** ruhig halten. Auf dem kleinen Türchen in der Kalenderwand steht dort der Spielname. |
| Dateinamen | `public/kalender/enthuellung-<kennung>.webp` |
| Optional | Dasselbe Motiv als kurze Schleife (2–3 s, MP4 ohne Alpha, ≤ 1 MB, `enthuellung-<kennung>.mp4`), z. B. Schnee und leichte Bewegung. Falls nur Zeit für eins bleibt: lieber gute Standbilder. |

Die Tage 6–24 kommen mit dem nächsten Update. Für sie gilt dieselbe Vorlage; die Liste folgt.

## Was NICHT ins Bild gehört

- **Kein Text**: keine Zahl, kein Spielname, kein „Türchen“, kein Logo, kein lesbares Wort (auch nicht auf Browort-Klötzen). Das setzt alles die App. Eingebrannter Text ist hier schon passiert.
- **Kein Schachbrettmuster** statt Alphakanal (dreimal passiert).
- **Keine Knöpfe, Rahmen oder Schilde** um das Bild. Den Goldrahmen zeichnet die App.
- Keine echten Marken und keine Personen, nur Pinguine.
- **Keine Originalauflösung** unter `public/`: 4K-Renderings bleiben im Archiv.

## Abnahme (prüfe ich beim Einbau)

1. Dateigröße wie oben (eine Spielkarte liegt bei 80 kB, nicht bei 1,7 MB).
2. A1 auf rotem Grund: kein schwarzer Kasten, kein Schachbrett, die Ränder sauber.
3. A1 und A2 übereinander im Simulator: Die Tür gibt das Spielbild ohne Sprung frei.
4. Die Mitte der Tür ist frei für die Zahl, das untere Viertel von A2 ist ruhig.
5. Auf einem iPhone SE (375 pt breit) ist alles lesbar.

## Einbau (mache ich)

Die Dateien kommen nach `packages/client/public/kalender/`. Eingetragen werden sie in `KALENDER_BILDER` in `Adventskalender.tsx`, eine Zeile je Datei. Bis dahin läuft die gezeichnete Fassung, damit keine leeren Kästen auftauchen.
