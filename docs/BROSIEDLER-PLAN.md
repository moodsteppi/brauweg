# Brosiedler — Plan

Ein Aufbauspiel in 3D: Man gründet auf einer Insel eine Siedlung, erfüllt
den Bewohnern ihre Bedürfnisse über Warenketten, entwickelt sie Stufe für
Stufe weiter und nimmt dafür weitere Inseln ein. Gespielt wird am Handy und
am PC.

Stand 28.11.2026: Der Plan ist mit Robin per Pop-up abgestimmt. Die Proben
liegen unter `/probe/brosiedler` (Abschnitt 10). Gebaut wird erst nach der
Abnahme.

---

## 1. Entscheidungen (28.11.2026, per Pop-up)

| Frage | Entscheidung |
| --- | --- |
| Geräte | **Handy und PC.** Zuerst für Touch gebaut. Am PC kommen Maus und Tasten dazu. Läuft in BroweGGames und in der iOS-App. |
| Technik | **three.js / React Three Fiber**, wie Golf neu. Keine fremde Engine und keine eigene App. |
| Spielmodus | **Allein gegen Bot-Siedler.** Mehrspieler kommt später, deshalb ist die Logik von Anfang an deterministisch (Abschnitt 8). |
| Dauer | **Endlos-Siedlung** mit Spielstand und Meilensteinen, keine Partien mit festem Ende. |
| Welt | **Inselwelt im Märchen-Mittelalter.** |
| Bewohner | **Menschen in Low-Poly**, sichtbar auf den Straßen. |
| Raster | **Quadrate.** Gebäude 1×1 bis 3×3, drehbar. |
| Kampf | **Leicht:** Kriegsschiffe und Türme, fremde Kontore übernehmen, Piraten abwehren. Lässt sich pro Spielstand abschalten. |
| Stufen | **4:** Bauern, Bürger, Kaufleute, Adel. |
| Offline | **Begrenzt weiter:** Was man verpasst, wird bis 8 Stunden nachgerechnet, danach sind die Lager voll. Offline verfällt nichts, und niemand zieht weg. |
| Grafik | **KI-Bilder wie bisher** (`codex exec`, kostenlos). Kein bezahltes Tripo. Es soll trotzdem schön aussehen. Welcher Weg, entscheidet die Gebäude-Probe (Abschnitt 7). |
| Name | **Brosiedler** |

## 2. Die Kernschleife

1. **Bauen:** Wohnhäuser, Betriebe und Straßen auf das Quadratraster setzen.
2. **Versorgen:** Betriebe stellen Waren her. Die Waren gehen ins Lager der
   Insel. Wohnhäuser in Reichweite eines Marktes verbrauchen sie.
3. **Aufsteigen:** Ist ein Haus lange genug voll versorgt, kann es auf die
   nächste Stufe. Das kostet Baustoffe und bringt mehr Bewohner, mehr Steuern
   und neue Bedürfnisse.
4. **Ausdehnen:** Höhere Stufen brauchen Waren, die nur auf anderen Inseln
   wachsen (Fruchtbarkeiten). Dort baut man ein Kontor, Schiffe fahren
   Handelsrouten.
5. **Konkurrenz:** Bot-Siedler nehmen dieselben Inseln ein, handeln und
   greifen später auch an.

Geld (**Taler**) kommt aus Steuern, verbraucht wird es durch den Unterhalt
der Betriebe. Es ist eine Spielwährung und hat nichts mit Münzen oder
Edelsteinen der Plattform zu tun. Der Umtausch ist bewusst gesperrt (CLAUDE.md,
Wirtschaftsmodell).

## 3. Bevölkerung und Warenketten

| Stufe | Haus | Bewohner je Haus | Bedürfnisse (Waren) | Bedürfnisse (Dienste, Reichweite) | Baustoffe zum Aufstieg |
| --- | --- | --- | --- | --- | --- |
| 1 Bauern | Hütte | 2 | Fisch, Most | Marktplatz | – |
| 2 Bürger | Fachwerkhaus | 6 | + Brot, Kleidung | + Kapelle | Holz, Bretter |
| 3 Kaufleute | Bürgerhaus | 12 | + Bier, Wein | + Wirtshaus | Bretter, Ziegel, Werkzeug |
| 4 Adel | Stadtpalais | 20 | + Kerzen, Schmuck | + Badehaus | Ziegel, Werkzeug, Glas |

Ketten (Betrieb → Ware; ⚑ = braucht die Fruchtbarkeit der Insel):

- **Fisch:** Fischerhütte am Ufer
- **Most:** Obstgarten ⚑ → Mosterei
- **Brot:** Weizenfeld → Mühle → Bäckerei
- **Kleidung:** Schaffarm → Weberei
- **Bier:** Hopfengarten ⚑ + Weizenfeld → Brauerei
- **Wein:** Weinberg ⚑ → Kelterei (Weinberg gibt es nur auf Südinseln)
- **Kerzen:** Imkerei → Kerzenzieher
- **Schmuck:** Goldmine ⚑ (nur an Bergen) → Goldschmied
- **Baustoffe:** Holzfäller → Holz → Sägewerk → Bretter · Lehmgrube → Ziegelei
  → Ziegel · Erzmine → Schmelze → Schmiede → Werkzeug · Sandgrube → Glashütte →
  Glas

Die Zahlen (Takte je Ware, Verbrauch je Bewohner, Unterhalt) stehen nicht
hier, sondern im Regelkern. Die Wirtschafts-Probe (Abschnitt 10) rechnet die
ersten zwei Stufen durch und zeigt, ob sich das Hochentwickeln gut anfühlt.

**Mangel:** Fehlt eine Ware, sinkt die Zufriedenheit des Hauses langsam. Bei
null stagniert es. Es zieht niemand weg und es brennt nichts ab. Am Handy soll
Abwesenheit keine Strafe sein.

## 4. Die Welt

- **Archipel aus einer Saat:** 8 bis 12 Inseln in drei Größen. Jede Insel
  hat zwei bis drei Fruchtbarkeiten und einen Klimastreifen (Nord / Mitte /
  Süd). Die Startinsel hat immer Fisch, Holz und Weizen.
- **Raster:** Jede Insel ist ein Quadratraster mit Höhenstufen für Strand,
  Wiese, Hügel und Berg. Gebaut wird auf Strand und Wiese, Minen an Bergen.
- **Einflussgebiet:** Kontor und Marktplatz geben Land frei, wie ein Radius.
  Nur dort darf man bauen.
- **Straßen:** Betriebe und Häuser brauchen eine Straßenverbindung zu einem
  Lager (Kontor oder Lagerhaus). Träger laufen sichtbar. Das ist Teil der
  Optik und kein eigener Rechenaufwand: Die Rechnung kennt nur „angeschlossen
  ja/nein“ und einen Weglängen-Abschlag.
- **Schiffe:** Handelsrouten zwischen eigenen Kontoren laufen automatisch,
  man legt sie mit wenigen Tipps an. Dazu kommt ein fahrender Händler zum
  Kaufen und Verkaufen.

## 5. Bots und Kampf

- **Bot-Siedler:** 1 bis 3, wählbar beim Anlegen des Spielstands, in drei
  Stärken. Sie spielen nach denselben Regeln über dieselbe Befehlsschnittstelle
  wie der Spieler (wie überall in Brauweg: keine Sonderrechte).
- **Kampf (leicht, abschaltbar):** Ab Stufe 3 gibt es Kriegsschiffe und
  Wachtürme. Wer ein fremdes Kontor lange genug beschießt, übernimmt die
  Insel. Piratenüberfälle auf Handelsschiffe sind abwehrbar. Es gibt keine
  Truppen an Land und keine Belagerung.

## 6. Bedienung

**Handy (zuerst):**

- 1 Finger zieht die Karte, 2 Finger zoomen und drehen. Die Kamera ist
  begrenzt wie bei Tafelrunde (Zoomgrenzen, Rand).
- Unten die **Bauleiste** mit Kategorien (Wohnen, Rohstoffe, Werkstätten,
  Öffentlich, Häfen, Straßen). Wählt man ein Gebäude, steht ein Geist in der
  Bildmitte. Ziehen verschiebt ihn, Antippen des Häkchens setzt ihn, ein
  Knopf dreht ihn.
- **Straßen:** Den Finger von Feld zu Feld ziehen, der Weg folgt dem Raster.
- Antippen eines Gebäudes öffnet eine **Tafel** (Bedarf, Produktion,
  Stilllegen, Abreißen).
- Oben eine schmale Leiste: Taler, Bewohner je Stufe und die drei
  knappsten Waren.

**PC:** Linke Maus baut und wählt, rechte Maus oder WASD verschiebt, das
Mausrad zoomt, Q/E dreht, R dreht das Gebäude, Esc bricht ab.

## 7. Grafik

Robins Vorgabe: KI-Grafik wie bisher, kostenlos über `codex exec`, und es
soll schön aussehen. Bestellung nach CLAUDE.md Regel 5 kommt als
`docs/ASSETS-BROSIEDLER.md`, wenn der Weg entschieden ist.

Die Gebäude-Probe zeigt **zwei Wege in derselben Szene**, umschaltbar:

- **A: Gemalte Gebäude.** Jedes Gebäude ist ein freigestelltes KI-Bild aus
  einer festen Schrägsicht (45° gedreht, etwa 35° von oben). Sieht am
  schönsten aus und kostet nichts. Die Kamera darf sich dann aber **nicht
  frei drehen**: Jede weitere Blickrichtung wäre ein weiteres Bild je
  Gebäude. Ausbaustufen, Animation (Mühlenflügel, Rauch) und Bauphasen
  sind jeweils eigene Bilder.
- **B: Gebaute Gebäude.** Low-Poly-Modelle aus einfachen Formen im Code,
  mit gemalten KI-Texturen (Reet, Fachwerk, Ziegel, Holz). Frei drehbar,
  sehr leicht fürs Handy, animierbar, beliebig viele Varianten. Wirkt
  schlichter als ein gemaltes Bild.

Gelände, Wasser, Straßen und Bewohner sind in beiden Wegen echtes 3D.

## 8. Technik

**Regelkern:** `packages/game-brosiedler`, eine reine Logikbibliothek wie
jedes Spielmodul. Kein DOM, keine Uhr, Zufall nur aus der Saat. Der Zustand
schreitet in festen **Takten** voran (1 Takt = 1 Spielsekunde), Eingaben sind
**Befehle** (bauen, abreißen, Route anlegen …). Daraus folgt:

- **Einzelspieler:** Die Simulation läuft auf dem Gerät. Der Server
  speichert nur den Spielstand (alle 30 s und beim Verlassen). Gespeichert
  wird in einer neuen Tabelle `siedlung_stand` (Konto, Platz, Stand als
  jsonb, Takt, Zeitpunkt), die Migration schreiben wir von Hand
  (CLAUDE.md Regel 3).
- **Offline-Nachrechnen:** Beim Öffnen rechnet der Kern die verpassten Takte
  ohne Grafik nach, höchstens 8 h. Dafür muss ein Takt grob rechnen
  (Bilanzen je Insel, keine einzelnen Träger). Ziel: 8 h in unter 1 s am
  iPhone.
- **Mehrspieler später:** Weil der Kern deterministisch ist und nur Befehle
  kennt, geht später ein Gleichschritt wie bei Golf: Der Server verteilt
  die Befehle, jedes Gerät rechnet selbst. Am Kern muss dafür nichts
  umgebaut werden.
- Brosiedler braucht keinen Tisch. Es ist wie BroCooked allein ein Spiel
  ohne `GameModule`-Tisch, steht aber in der Spieleliste.

**Bühne:** `packages/client/src/minispiele/brosiedler/`

- Gelände: ein Mesh je Insel mit Scheitelfarben bzw. einer Textur.
- Wasser: eine Fläche mit leichter Bewegung im Shader.
- Gebäude: ein `InstancedMesh` je Typ (Weg B) bzw. ein Sprite-Atlas (Weg A).
- Bewohner und Träger: Instanzen, die entlang der Straßen laufen.
- Leistungsziel: 60 fps auf einem iPhone 12 bei 300 Gebäuden und 200
  Figuren, unter 150 Draw Calls, Pixelratio höchstens 2, eine Schattenkarte.
- Die Fallen aus CLAUDE.md gelten: `resize` nach dem Aufbau, Texturen per
  `TextureLoader` statt `useTexture`, nie `clone()` je Instanz.

## 9. Etappen

Jede Etappe ist ein PR nach `staging`, alles hinter `/probe/brosiedler` bzw.
einem Schalter, bis Etappe 5 durch ist.

| Etappe | Inhalt |
| --- | --- |
| 0 | Proben und Plan (dieser Stand) |
| 1 | Kern und eine Insel: Stufe 1–2, Bauen, Straßen, Lager, Markt, Speichern, Offline-Nachrechnen |
| 2 | Archipel, Kontor auf weiteren Inseln, Schiffe, Handelsrouten, Stufe 3 |
| 3 | Bot-Siedler, fahrender Händler, Stufe 4, Meilensteine |
| 4 | Leichter Kampf, Piraten, Schalter „Kampf aus“ |
| 5 | Politur: Titelbild, Ton, Musik, Einstieg, Trophäen, Spieleliste. Danach Release. |
| später | Mehrspieler (Gleichschritt), Koop |

## 10. Proben (Etappe 0)

Unter `/probe/brosiedler`:

- `?fall=insel`: **Spielbare Insel.** Kamera mit Touch und Maus, Straße
  ziehen, Hütten, Holzfäller und Fischer setzen, Leute laufen. Daran prüfen
  wir Bedienung und Leistung am iPhone. Umschalter für Weg A / Weg B.
- `?fall=gebaeude`: **Gebäude-Probe.** Dieselben sechs Gebäude als Weg A
  und als Weg B nebeneinander.
- `?fall=wirtschaft`: **Wirtschafts-Probe.** Die Stufen 1–2 als Simulation
  mit Kurven (Bewohner, Taler, Lager).
- **Zielbilder:** zwei gemalte Stimmungsbilder (früh und spät) unter
  `public/brosiedler/probe/`.

## 11. Was NICHT

- Kein Nachbau eines bestehenden Spiels: eigene Namen, eigene Ketten, eigene
  Grafik. Keine Gebäude oder Figuren, die einem fremden Spiel nachempfunden
  sind.
- Kein Bezahlen mit echtem Geld und kein Umtausch Taler ↔ Münzen.
- Keine Strafe für Abwesenheit (kein Abbrennen, kein Wegziehen offline).
