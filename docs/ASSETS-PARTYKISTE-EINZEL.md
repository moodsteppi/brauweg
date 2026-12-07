# Bildbestellung: Banner für die Partykiste-Einzelspiele

Robin, 27.09.2026: Die Minispiele der Partykiste sollen zusätzlich als
**Einzelspiele** unter der Rubrik „Trinkspiele" stehen, damit die Rubrik
gefüllt ist; die gemischte Partykiste bleibt. Auf Nachfrage: alle außer der
Regel-Karte (14 Stück), jedes mit eigenem Banner.

Das Banner steht in der Spieleliste als Karte und auf der Spielseite und im
Spieleinstieg als Kopf (`bannerFuer` in `screens/StartNeu.tsx`,
`SpielRahmen` in `screens/SpielEinstieg.tsx`). Titel und Zurück-Knopf setzt
die App darüber.

Bestellt am 27.09.2026 bei ChatGPT (GPT Image), mit `banner-partykiste` und
`banner-brocooked` als Stilvorlage, verteilt auf vier Chats nebeneinander.
**Geliefert am selben Tag**, alle 14. „Ich hab noch nie" kam im ersten Anlauf
mit den Stirnzetteln aus „Wer bin ich?" und wurde neu bestellt. Originale in
`moodsteppi/brauweg-art` #5.

## Verbindlich

- **Querformat 3 : 2**, Original 1536 × 1024 PNG; ausgeliefert als WebP
  1200 × 800 wie die übrigen Banner (`wandeln.mjs … szene`, danach auf
  1200 × 800 gerechnet).
- **Stil wie die vorhandenen Banner:** 3D-Comic, Mobile-Game, kräftige
  Farben, warmes Licht, Pinguine mit großen blauen Augen. Nachts, Nachtblau
  und Gold als Grundstimmung, dazu die Farbe des Spiels.
- **Unten links ruhig:** Das untere Drittel links trägt den Titel. Dort keine
  Gesichter und keine wichtigen Dinge, nur Tisch, Boden oder weicher Grund.
- **Nicht ins Bild:** Schrift, Buchstaben, Zahlen, Logos, Rahmen.
  **Kein Alkohol:** keine Bierflaschen, keine Etiketten, keine Weingläser —
  Becher und Gläser bunt und neutral.

| Datei | Minispiel | Motiv |
| --- | --- | --- |
| `banner-pk-imposter.webp` | Imposter | Pinguine im Kreis mit verdeckten Karten; einer schielt verdächtig zur Seite und versteckt seine Karte, Detektivhut-Stimmung, lila Licht |
| `banner-pk-quiz.webp` | Quiz | Ein Pinguin als Quizmaster am Pult mit großem Buzzer, dahinter vier leuchtende Antwortfelder in Rot, Blau, Gelb, Grün, schwebende Fragezeichen |
| `banner-pk-werbinich.webp` | Wer bin ich | Pinguine mit Zetteln auf der Stirn, auf den Zetteln nur Bilder (Krone, Banane, Rakete), einer grübelt, die anderen kichern |
| `banner-pk-niemals.webp` | Ich hab noch nie | Pinguine am Tisch heben bunte Becher, einer hält sich verlegen den Flügel vor den Schnabel, die anderen lachen |
| `banner-pk-wereher.webp` | Wer würde eher | Mehrere Pinguine zeigen gleichzeitig mit den Flügeln auf einen überraschten Pinguin im Scheinwerferlicht |
| `banner-pk-busfahrer.webp` | Busfahrer | Pinguin mit Busfahrermütze, vor ihm Spielkarten als Pyramide auf dem Tisch, ein kleiner Spielzeugbus, Karten fliegen |
| `banner-pk-schaetzen.webp` | Schätzen | Ein großes Glas voller Bonbons und Münzen in der Mitte, Pinguine schauen gebannt, einer mit Lupe, Zielscheibe im Hintergrund |
| `banner-pk-entweder.webp` | Entweder-oder | Szene geteilt in zwei Hälften, links warmes Rot, rechts kühles Blau, Pinguine laufen auf beide Seiten, eine Waage in der Mitte |
| `banner-pk-wahrheitpflicht.webp` | Wahrheit oder Pflicht | Eine sich drehende Flasche (bunt, ohne Etikett) auf dem Tisch, großer Würfel mit Symbolen, ein Pinguin zögert mutig |
| `banner-pk-kategorien.webp` | Kategorien-Battle | Pinguine in einer Reihe, über ihnen Sprechblasen mit Bildern (Apfel, Katze, Auto, Gitarre), Karten wirbeln |
| `banner-pk-mehrheit.webp` | Mehrheitsraten | Eine Menge Pinguine hält Stimmkellen hoch, Daumen hoch und Daumen runter, einer zählt aufgeregt |
| `banner-pk-bombe.webp` | Bombe | Eine Comic-Bombe mit brennender Lunte wird von Flügel zu Flügel gereicht, Funken, Pinguine schreien lachend |
| `banner-pk-zehnsekunden.webp` | 10 Sekunden | Eine große goldene Stoppuhr, ein Pinguin redet hastig mit Schweißtropfen, die anderen feuern an |
| `banner-pk-koenigsbecher.webp` | Königsbecher | Ein großer goldener Pokal mitten auf dem Tisch, darum ein Ring aus Spielkarten, ein Pinguin mit Krone zieht eine Karte |

## Nachbestellung 06.12.2026: Wellenlänge und Zeitstrahl

Die beiden Minispiele kamen mit der neuen Partykiste (#615) dazu. Sie stehen
**nicht** unter „Trinkspiele“, das Banner läuft nur als Bühnenbild über dem
Tisch (`Szene.tsx`, `OHNE_BANNER`). Dieselben verbindlichen Punkte wie oben.

Erzeugt lokal mit `codex exec` (ChatGPT-Bildmodell), Stilvorlage je ein
vorhandenes Banner (`banner-pk-quiz` bzw. `banner-pk-schaetzen`). Die Farbe
des Spiels kommt aus `szenen.css`.

| Datei | Minispiel | Motiv |
| --- | --- | --- |
| `banner-pk-wellenlaenge.webp` | Wellenlänge | Großes leuchtendes Halbkreis-Skalenrad mit bunten Segmenten und goldenem Zeiger, links eine Flamme, rechts eine Schneeflocke (nur Zeichen). Ein Pinguin verdeckt das Rad zwinkernd, die anderen raten, Türkis als Akzent |
| `banner-pk-zeitstrahl.webp` | Zeitstrahl | Goldenes Zeitband wie eine Wäscheleine mit Bildkarten (Dino, Pyramide, Ritterhelm, Glühbirne, Rakete, Handy), ein Pinguin klemmt eine neue Karte in die Lücke, große Sanduhr, Flieder als Akzent. **Keine Jahreszahlen** |

## Ablage

Originale nach `moodsteppi/brauweg-art`, Ordner `hub-nachtblau/partykiste/`.
