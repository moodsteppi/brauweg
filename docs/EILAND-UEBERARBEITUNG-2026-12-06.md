# Eiland – Überarbeitung vom 06.12.2026

Mit Niklas abgestimmt am 06.12.2026, analysiert gegen `origin/staging`. Ziel:
**alles heute Abend** auf `staging` (und im iOS-Release). Entscheidungen sind
getroffen, wo nicht ausdrücklich „wartet auf OK“ steht.

Ziel des Umbaus: Eiland soll sich von Filler abheben (Taktik statt Glück) und
fair sein. Heute entscheidet Glück an zwei Stellen: nachrückende Häuser
werden zufällig gezogen (`legeNach`, `nachschub` in `partie.ts`), und
Streitfelder bei Gleichstand per Münzwurf (`kaempfe`).

## Arbeitsteilung

| Paket | Inhalt | Dateien (Besitz) |
|---|---|---|
| E-Karte | E1 (Modul), E3, E5 (Gelände) | `game-eiland/src/karte.ts`, neue `fairness.ts`, `regeln.ts` (nur Karten-Felder), Hausnachschub (`legeNach`/`nachschub` in `partie.ts` – nur diese Funktionen) |
| E-Regeln | E2, E4, E5 (Kosten/Brücke), Bot | `game-eiland/src/partie.ts` (außer Hausnachschub), `sicht.ts`, `bot.ts`, `adapter.ts` |
| E-Oberfläche | E1 (UI), E6–E11, Anzeige für E2/E4/E5 | `packages/client/**` (Eiland.tsx, minispiele/eiland, styles, i18n) |

Wer zuerst merged, gewinnt; die anderen mergen `origin/staging` vor ihrem PR
hinein. Schnittstellen (Sicht-Felder) stehen unten unter „Vertrag“.

## E1. Nur noch die offene Karte

Spielart `nebel` komplett löschen (Modul: `variante`, `sichtweite`,
Grautöne, Nebel-Sicht; Client: Auswahl, „Regeln auswählen“/Zahnrad für
Eiland, Texte). Es gibt keine alten Nebel-Tische (Niklas). `SPIELARTEN` hat
nur noch `klar`; prüfen, dass Server-Test `spielarten.test.ts` und Startseite
damit klarkommen (ein Spiel mit genau einer Spielart).

## E2. Automatisches Ende wie Filler

Sind die Gebiete so getrennt, dass niemand mehr etwas vom anderen erreichen
oder umkämpfen kann, wird der Rest automatisch verteilt (jeder bekommt, was
nur er erreicht) – mit Welle, Vibration und „Erdbeben“ wie Filler (Haptik
über `navigator.vibrate`, iOS-Brücke `rumpeln` über
`window.webkit.messageHandlers.brauweg`, falls vorhanden). Zusätzlich endet
die Partie, sobald der Sieg rechnerisch feststeht (Sicher(s) > Höchstens(jeder
andere); umkämpfte Restfelder bleiben neutral). Mit Erobern (E4) zählt als
„erreichbar“ auch ein eroberbares gegnerisches Feld.

## E3. Zufällige, aber faire Karte (E-Karte)

- Keine Punktsymmetrie mehr. Gelände (Seen, Berge, Flüsse) frei zufällig aus
  der Saat.
- Danach Fairness-Prüfung je Startecke: kürzeste Wege zu den ersten Häusern,
  erreichbare Fläche bis zur Mitte/Voronoi-Anteil (wer ist wo zuerst),
  Engstellen/Flussquerungen. Liegt die Abweichung über einer Schwelle, mit
  abgeleiteter Saat neu würfeln (deterministisch, begrenzte Versuche, dann
  bester Kandidat). Schwellen per Simulation festlegen und als Kommentar
  begründen.
- Häuser (Ornamente): Startpaar und **jedes nachrückende Haus** nur auf
  Feldern, die von beiden Gebieten gleich weit entfernt sind (±1 Schritt,
  Weg über begehbares Gelände, Flusskosten mitgerechnet). Gibt es keins,
  das nächstbeste.
- Client muss die Karte nicht mehr für Sitz 1 um 180° drehen, sofern das
  heute aus der Symmetrie folgt – eigene Ecke unten links weiter
  gewährleisten (Spiegelung wie Filler, siehe deren Fehler mit Kanten!).

## E4. Einnehmen, Verstärken, Erobern

**Wartet auf OK von Niklas: welches Modell.** Bis dahin baut E-Regeln nicht.

Fest entschieden (gilt für beide Modelle):
- Feld frisch eingenommen = **Stufe 1** (eigene Farbe). Verstärkt =
  **Stufe 2**, für immer eigen. Verstärken **überall** erlaubt.
- Ein Feld kann in einer Runde nur eingenommen **oder** verstärkt werden
  (verstärken nur, was zu Rundenbeginn schon eigen war).
- Gegnerisches Feld Stufe 1 erobern kostet 2 Kacheln.
- **Häuser** wechseln beim Erobern den Besitzer samt +1 Kachel je Runde;
  Häuser kann man verstärken.
- Verstärkung wird angegriffen → **Verstärkung schlägt fehl, Feld bleibt
  eigen** (sichtbar: Verstärkung baut sich auf und bricht).
- **Umkämpft** (ersetzt den Münzwurf): Felder können „umkämpft“ sein –
  halb/halb in beiden Farben. Weiter investieren: wer investiert, wenn der
  andere nicht, nimmt es; investieren beide oder keiner, bleibt es umkämpft.

**Entschieden (Niklas, 06.12.2026): Gebote-Modell.**
- Je Runde Kacheln (Kontingent, +1 je Haus) beliebig verteilen auf: freie
  Felder am eigenen Rand, gegnerische Felder am Rand, eigene Felder. Nicht
  gesetzte Kacheln verfallen (das alte „nicht gesetzt = Einsatz“ und der
  Münzwurf entfallen).
- **Freies oder umkämpftes Feld:** mehr gesetzt → nimmt es (Stufe 1).
  Gleichstand (auch 0:0 auf einem umkämpften) → umkämpft (halb/halb).
- **Gegnerisches Feld Stufe 1:** Widerstand = 1 + Kacheln, die der Besitzer
  diese Runde draufgelegt hat. Angriff **größer** → erobert (Stufe 1 für den
  Angreifer). Unverteidigt kostet Erobern also 2.
- **Verstärken:** ≥ 2 Kacheln auf ein eigenes Stufe-1-Feld (schon zu
  Rundenbeginn eigen) und **nicht** angegriffen → Stufe 2, für immer eigen,
  nicht eroberbar. Angegriffen und gehalten → Verstärkung schlägt fehl, Feld
  bleibt eigen (Kacheln dienten als Verteidigung).
- **Flussfeld:** einnehmen kostet 1 mehr (Brücke). **Brücke:** kein
  Eigenwiderstand – der Gegner erobert sie mit mehr als der Besitzer diese
  Runde gesetzt hat (unverteidigt: 1). Nie verstärkbar.
- **Häuser:** wechseln beim Erobern den Besitzer samt Einkommen;
  verstärktes Haus ist sicher.
- Angreifen/Einnehmen nur am eigenen Rand (Nachbarschaft zu Rundenbeginn).

**Bedienung (E-Oberfläche):** Das heutige Wischen bleibt und setzt **1**
Kachel je überstrichenem Feld (Einnehmen). Antippen eines Feldes erhöht um
1 (auch eigene Felder fürs Verstärken/Verteidigen, gegnerische fürs
Erobern); dazu ein einfacher Weg zum Verringern (z. B. Gedrückthalten oder
kleiner Minus-Griff am Zahlenchip). Zahlenchip je Feld, Restkontingent
sichtbar. Ohne Erklärtexte.

## E5. Flüsse und Brücken

- Neues Gelände `fluss`: grünes Feld mit schmalem Flussband; Flüsse ziehen
  sich als Ketten über mehrere Felder (E-Karte erzeugt, mit Verbindung zum
  Nachbarfeld für die Zeichnung: je Flussfeld die Richtungen, in die das Band
  weiterläuft).
- Ein Flussfeld einnehmen kostet **2 Kacheln** (Feld + Brücke). Danach steht
  dort eine **Brücke**.
- Brücken sind **nie verstärkbar**; der Gegner erobert eine Brücke für **1
  Kachel** (Schwachstelle).

## Oberfläche (E-Oberfläche)

**E6. Gelände schöner.** Berg heute grauer Kasten + Symbol, Wasser blaue
Fläche + Strich (`.ei-feld[data-art=…]` in `styles.css`). Neu: Berg als
gezeichnetes Bergfeld ohne Kasten; Wasser mit dezenten Wellen und Uferkante
zu Land; Fluss als Band, das sich mit Nachbarn verbindet; Brücke
gezeichnet. SVG/CSS, nicht hyperrealistisch, professionell, nichts darf nach
KI aussehen (vorher Vorbilder recherchieren). Banner-Skript
`scripts/eiland-banner-zeichnen.py` (Farben BERG) mitziehen, falls nötig.

**E7. Kampf-Animation.** Alle Streit-/Angriffsfelder kämpfen **gleichzeitig**
(Farben ringen, kleine Zusammenstöße), die eingesetzten Kacheln fliegen
sichtbar vom eigenen Zähler (und die des Gegners von seinem) auf die Felder,
dann entscheidet sich jedes Feld. ~1,5–2 s, Vibration. Umkämpfte Felder
bleiben halb/halb sichtbar. Verstärkung baut sich sichtbar auf (und bricht
bei Angriff). Stufe 2 deutlich erkennbar (satter Ton/Rand/Befestigung).

**E8. Spielerkopf wie Filler** (Filler-Punkte 8, 9, 10, 22 – siehe
`docs/FILLER-UEBERARBEITUNG-2026-12-06.md`, Paket B baut sie für Filler; auf
`origin/staging` nachsehen und dieselben Bausteine nutzen): Pinguin-Porträt
(`figurenAmTisch`), Name darunter, eigener Name statt „Du“, Buchstabe aus
echtem Namen als Rückfall. Da beide gleichzeitig ziehen: markieren, **wer
schon abgegeben hat** (Haken/Ring), statt „wer dran ist“.

**E9. Rundentimer sichtbar.** Frist gibt es (`phaseMs`, Plattform), am Tisch
fehlt sie. Ring ums eigene Porträt oder schmaler Balken, letzte Sekunden rot
+ leichtes Ticken.

**E10. Zähler nur mit Symbolen.** Statt „6/Runde“ und „12 Häuser“: „+6“ mit
Runden-Symbol, „12“ mit Haus-Symbol (`eiland.jeRunde` u. a.).

**E11. Rundenanzeige.** Statt „Offen · Runde 5“ nur „5“.

## Vertrag (Sicht) – E-Regeln/E-Karte liefern, E-Oberfläche liest

Bis die Regeln fest sind, baut die Oberfläche tolerant (fehlt ein Feld →
heutiges Verhalten). Geplante Felder (Namen dürfen E-Regeln/E-Karte final
festlegen, dann hier nachtragen und im PR nennen):
- `gelaende[]` um `'fluss'`; `flussRichtungen[platz]` (Bitmaske o. ä.),
  `bruecke[platz]: boolean`

**Festgelegt von E-Karte (06.12.2026):**
- `gelaende: number[]` — `0` Gras, `1` Wasser, `2` Berg, **`3` Fluss**
  (`FLUSS` in `karte.ts`). Nie mehr `null` (kein Nebel). Fluss ist vorläufig
  begehbar wie Gras (`istBegehbar`); Kosten 2 + Brücke setzt E-Regeln.
- `flussRichtungen: number[]` — je Platz Bitmaske, wohin das Flussband
  weiterläuft: `1` oben (Platz − spalten), `2` rechts (+1), `4` unten
  (+spalten), `8` links (−1); `0` auf jedem Nicht-Flussfeld. Jedes Flussfeld
  hat genau zwei Bits. Zeigt ein Bit über den Kartenrand oder auf ein
  Wasserfeld, mündet das Band dort (bis Rand/Ufer zeichnen). Beim Drehen
  der Karte für Sitz 1 um 180° die Bits mitdrehen (1↔4, 2↔8).
- **Weg:** `grau`, `sichtweite`. **Bleibt:** `variante`, immer `'klar'`
  (Spielart-Mechanik der Plattform verlangt `config.variante === id`).
- Karte nicht mehr punktsymmetrisch; Startecken unverändert (Sitz 0 unten
  links, Sitz 1 oben rechts).
- Regelsatz: `seen`/`berge` gelten jetzt für die ganze Karte (Vorgabe 4/7),
  neu optional `fluesse` (Vorgabe 2), `sichtweite` wird nicht mehr gelesen,
  `variante: 'nebel'` wird angenommen und als `'klar'` gespielt.
- `stufe[platz]: 0 | 1 | 2` (0 = frei)
- `umkaempft[platz]: boolean`
- `autoEnde` (wie Filler) inkl. neutraler Restfelder
- Auflösung der letzten Runde je Feld (wer wie viel gesetzt hat, Ergebnis),
  damit E7 die fliegenden Kacheln zeigen kann

### Festgelegt von E-Regeln (06.12.2026, Zweig `claude/eiland-regeln-142325`)

Zweig `claude/eiland-regeln-142325` (Commit 49d958af, gepusht). PR nach `staging` folgt.

## Aktion
`{ typ: 'plan', felder: number[], runde?: number }` — **Multimenge**: ein
Eintrag je Kachel. `[12, 12, 30]` = zwei Kacheln auf 12, eine auf 30.
Summe ≤ `kontingent[ich]`. Jedes Feld muss zu Rundenbeginn am eigenen Rand
liegen, ein eigenes Stufe-1-Feld sein oder als **Kette** ein freies (auch
umkämpftes) Feld genau eine Reihe hinter einem Randfeld desselben Zettels sein
(seit der zweiten Regelrunde). Eine Kette zählt nur, wenn das vordere Feld an
den Bieter geht; hängen gekreuzte Ketten im Kreis aneinander, zählt keine davon.
Was nur an so einem Kreis hängt, ist davon nicht betroffen. Stufe 2 (eigen wie
fremd) wird abgewiesen. `runde` (seit 02.01.2027) ist die Runde, für die der Zettel
ausgefüllt wurde; passt sie nicht zur laufenden, bleibt er ohne Wirkung. Ohne
das Feld (ältere Apps, Bot) gilt er für die laufende Runde.

## Neue Sicht-Felder (`EilandSicht`)
- `gelaende[]`: zusätzlich `3` = Fluss (Konstante `FLUSS` in karte.ts)
- `stufe[platz]`: 0 frei, 1 eingenommen, 2 verstärkt (für immer eigen). Startecken sind Stufe 2.
- `umkaempft[platz]`: boolean, nur bei freien Feldern wahr (halb/halb)
- `bruecke[platz]`: boolean (eingenommenes Flussfeld)
- `flussRichtungen[platz]`: Bitmaske 1 oben, 2 rechts, 4 unten, 8 links (liefert E-Karte in `partie.flussRichtungen`; bis dahin 0)
- `waehlbar`: Einnehmen (freie/umkämpfte Felder am Rand) — wie bisher fürs Wischen
- `angreifbar`: gegnerische Stufe-1-Felder am Rand (Brücken eingeschlossen)
- `verstaerkbar`: eigene Stufe-1-Felder (verteidigen; ab 2 Kacheln verstärken, Brücke nur halten)
- `preis[platz]`: Kacheln ohne Gegenwehr: Einnehmen 1, Fluss ohne Brücke 2 (mit eigener halber Brücke 1), Erobern 2, gegn. Brücke 1, Verstärken 2, sonst 0
- `autoEnde`: `{ platz, sitz, welle }[] | null` — Welle ab 1, sortiert nach welle, platz
- `autoEndeNeutral`: `number[] | null` — freie Felder, die am Ende niemandem gehören (grau)
- `letzte.felder`: `{ platz, gebote: Record<sitz, n>, ergebnis, vorher, nachher, kettenbruch }[]`, aufsteigend nach Platz;
  `ergebnis` ∈ `gebaut | eingenommen | umkaempft | erobert | gehalten | verstaerkt | gebrochen | nichts`;
  `vorher`/`nachher` = `{ besitzer, stufe, umkaempft }`.
- Seit der zweiten Regelrunde dazu: `bau[platz]` (Sitz mit halber Brücke, sonst null), `kette`
  (je Kettenfeld die Randziele, an denen es hängt), Ergebnis `gebaut` (eine halbe Brücke entsteht) und
  `kettenbruch` (Sitze, deren Kettenkacheln dort nichts zählten).
- Weiter vorhanden (Bedeutung angepasst): `letzte.kaempfe` (Felder mit ≥2 Bietern und Sieger),
  `letzte.reserve` (verfallene Kacheln je Sitz), `letzte.genommen`, `letzte.verfallen`, `letzte.ornamente`.

`kontingent[sitz]` = 2 + Häuser (Bauwerke) auf eigenem Land, max 6. `gesammelt` = diese Häuserzahl
(kann sinken, wenn ein Haus erobert wird).

Client-Typ `packages/client/src/minispiele/eiland/sicht.ts` und `vertrag/eiland.test.ts`
habe ich im Zweig schon ergänzt (alle Felder Pflicht).
