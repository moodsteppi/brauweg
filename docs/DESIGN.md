# Brauweg — Design-Richtlinien (allgemein)

Diese Datei ist verbindlich für alles außerhalb des Spieltischs (der hat
seine eigene: [DESIGN-DOKO.md](DESIGN-DOKO.md)). Wer etwas Neues baut, hält
sich daran — wer davon abweichen will, ändert erst diese Datei.

## Grundhaltung

Brauweg ist ein **Spiel**, kein Verwaltungsprogramm: bunt, warm, mit
Druckpunkt und Augenzwinkern — aber nie auf Kosten der Lesbarkeit.
**Kein Alkohol-Marketing:** Keine Bier-, Hopfen- oder Glas-Motive in Logo,
Maskottchen, Shop oder Werbung — auch nicht als „Brauweg"-Wortspiel.
**Handy zuerst:** Alles wird für Hochkant-Handys entworfen; im breiten
Browser bleibt die Fläche auf Handybreite begrenzt (`max-width: 30rem`,
zentriert). Am PC wächst sie seit dem 07.12.2026 als Ganzes mit der
Fensterhöhe (CSS-`zoom`, Ziel iPhone-Verhältnis 9 : 19,5; abschaltbar mit
`?pcgross=aus`), seit dem 09.12.2026 auch kleiner, damit sie auf
Full-HD-Fenstern die volle Höhe im Handy-Verhältnis füllt. Auch die
Startseite bleibt am PC diese Handyspalte; Toms dreispaltige Lobby gibt es
nur noch mit `?hubbreit=an` (`screens/hub-breit.css`) — was dabei für `vh`, Leinwände und gemessene Positionen
gilt, steht in `packages/client/src/pc-gross.ts`. Eine Hand, ein Daumen:
Alles Wichtige ist unten erreichbar.

**Eine Viewport-Höhe:** Hub-Screens (Start, Shop, Clan, …) müssen auf
einem typischen iPhone (inkl. Pro Max) **ohne langes Scrollen** nutzbar
sein — Ziel: Top-Leiste + Inhalt + Tab-Leiste in `100dvh`. Scroll nur
für Listen mit vielen Einträgen (Freunde, Rangliste), nie für die
Grundkomposition. **Grafische Entwürfe und generierte Assets immer als
Handy-Vollbild (9:16)** anlegen — nichts, was erst „runterscrollen“
braucht, um vollständig zu wirken.

**Hub-Raster-QA (vor Push):** Generierte PNGs oft mit Schachbrett oder
Weißmatte statt echtem Alpha. Vor dem Commit lokal prüfen: Ecken müssen
`alpha=0` sein (`magick identify` / Composites auf Himmelblau), und
kurz unter `npm run dev -w packages/client` ansehen. Nie Schachbrett-
„Transparenz“ ausliefern.

## Farben

Immer über die CSS-Variablen aus `styles.css`, nie als neue Hex-Werte
mitten im Code:

| Variable | Wert | Verwendung |
| --- | --- | --- |
| `--bg` | `#12181c` | Seitengrund |
| `--panel` | `#1b2429` | Flächen, Karten |
| `--line` | `#2c383f` | Ränder, Trennlinien |
| `--text` | `#e8eef1` | Text |
| `--muted` | `#8fa3ad` | Nebentext |
| `--accent` | `#4a9c78` | Grün: Aktionen, „los geht's" |
| `--gold` | `#e2b64f` | Gold: Trophäen, Checkpoints, Wertvolles |
| `--lila` | `#a678f2` | Lila: Kommendes (VIP, „Bald") |
| `--blau` | `#5ea0f0` | Blau: Level, Freunde |
| `--danger` | `#c2564c` | Fehler, Verluste |

Bedeutung ist fest: **Grün = tun**, **Gold = wert**, **Lila = bald**,
**Rot = Vorsicht**. Nicht mischen (kein goldener Abbrechen-Knopf). Im neuen
Hub ist Gold der Hauptknopf — siehe „Das neue Hub“ weiter unten.

## Zwei Welten (CI)

1. **Hub / Plattform** (Startseite und alles bis zur Spielauswahl): hell,
   bunt, verspielt — Clash Royale / Brawl Stars / Monopoly-Go-Feeling.
   Klasse `front--hub` auf dem ganzen Start-Shell (alle Tabs). Die Weltkarte
   und Hub-Icons liegen als Raster in `public/hub/` (Freigabe-Look).
   Filz/Wirtshaus gehören **nicht** hierher. Keine Alkohol-/Hopfen-/Bier-Motive.
2. **Spielwelt** (nach Wahl, z. B. Doppelkopf): eigenes Design laut
   [DESIGN-DOKO.md](DESIGN-DOKO.md) — dunkler Filz, Tisch, Blätter.

## Startbereich (`front-*`)

- Fester Rahmen: Ressourcen-Leiste oben (Level, Name, Trophäen, **Münzen,
  Edelsteine**), Tab-Leiste unten (Shop · Clan · Spielen · Blatt · Profil),
  Inhalt rollt dazwischen. „Spielen" ist mittig und größer; jeder Tab leuchtet
  aktiv in seiner eigenen Farbe.
- **Die Tab-Leiste hat fünf Plätze, und dabei bleibt es.** Ein sechster nimmt
  die Mitte weg — und damit die einzige Stelle, die ein Daumen ohne Hinsehen
  trifft. Was einen eigenen Bereich braucht, wird ein Vollbild über allem
  (wie Stufenleiter, Spielauswahl, Aufgaben), erreichbar über einen Knopf am
  Rand des Startbildschirms.
- **Zwei Währungen, getrennte Bedeutung.** **Münzen** (gold) verdient man:
  Truhen, Tagesaufgaben. **Edelsteine** (blaugrün) gibt es nur zu kaufen oder
  geschenkt. **Der Umtausch läuft einseitig:** Edelsteine werden zu Münzen,
  Münzen nie zu Edelsteinen. Die Begründung gegen die Gegenrichtung gilt
  unverändert — gäbe es sie, wäre jede Truhe indirekt eine Geldquelle. In diese
  Richtung ist nichts zu befürchten: Erspieltes bleibt erspielt. Der Edelstein
  ist bewusst **nicht lila**: Lila
  heißt hier „kommt bald", und beides nebeneinander wäre die eine
  Verwechslung, die man sich nicht leisten kann. **VIP ist keine Währung,**
  sondern ein Zeitraum, und steht deshalb im Shop-Regal und nicht in der
  Leiste.
- **Wer zwei Preise hat, zeigt zwei.** Was in beiden Währungen zu haben ist —
  Kosmetik, Szenerien, Rückseiten, Wappen, Zurufe — trägt an der Kachel „120
  Münzen oder 8 Edelsteine", und im Kaufblatt stehen zwei Knöpfe, je einer mit
  Symbol und Betrag. Ein einzelner Preis plus Umschalter wäre die Frage „womit"
  an einer Stelle, an der noch niemand „ob" beantwortet hat. Was es nur in
  **einer** Währung gibt — Münzpakete, Truhen, Edelsteinpakete, die Pässe —
  trägt genau einen Preis (`preisSchild()`).
- **Jeder Kauf hat eine Rückfrage, auch Pakete und Truhen.** Ein Tipp bucht
  nirgends ab. Bei Edelsteinen wäre ein Fehlgriff teurer als bei Münzen, weil
  Edelsteine am Ende Geld kosten; und nach einem Truhenkauf zeigt das Fundblatt,
  was drin war — eine gekaufte Truhe, die nur den Münzstand ändert, wäre eine
  Zahl ohne Erklärung.
- **Zwischen den Tabs wird auch gewischt** (nur im alten Hub; im neuen seit
  26.09.2026 nicht mehr, siehe „Das neue Hub“), nicht nur über die Leiste
  getippt: ein deutlich waagerechter Wisch auf dem Inhalt geht einen Tab
  weiter, in derselben Reihenfolge wie die Leiste. Nur klar horizontale
  Wische zählen (senkrechtes Rollen bleibt Rollen), und in einer
  Vollbild-Auswahl (Spielwahl, Blatt-Vorschau, Kommt-bald) steuert der
  Wisch die Auswahl, nicht den Tab.
- **Clan** ist spielübergreifend (nicht nur Doppelkopf): Clan-Halle mit
  Banner und Raum-Kacheln (Chat, Clankrieg, Rangliste, Truhe …) als
  „Bald"-Attrappen. Intern: `club_*`.
- **Freunde stehen im Profil, nicht am Clan.** Die Freundesliste ist eine
  Tafel im Profil-Tab, unterhalb der Trophäen und über dem Konto
  (`GameSelect.tsx`, Bauteil `Freunde`). Sie hing früher am Clan-Tab; dort
  füllt inzwischen die Mitgliederliste den Bildschirm, und Freunde gehören
  ohnehin zum eigenen Konto und nicht zum Clan.
- **Shop / Clan / Blatt / Profil** (Entwurf B): wie die Startseite mit
  **gemaltem Vollbild-Hintergrund** (`public/hub/bg-*.png`) und Holztafeln
  darüber. Shop: **Season Pass** als Sonderangebot oben, dann VIP/Vitrinen.
  Startseite (Weltkarte) und Tab-Leiste bleiben unverändert.
- Design-Entwürfe für neue Surfaces immer **grafisch in dreien (A/B/C)**;
  gebaut wird erst nach Wahl.
- Der Hauptschirm ist der **Trophäenpfad** (siehe `Pfad.tsx`): gemalte
  Weltkarte mit Checkpoints. Die **Kamera** pannt/zoomt auf den höchsten
  erreichten Checkpoint (0 → 100 → 250 → …). Ambient (Bäume, Wolken,
  Pinguin auf dem Weg) hält die Karte lebendig — ohne die Lesbarkeit
  der Knoten zu stören.
- Was es noch nicht gibt, steht trotzdem in der Oberfläche — mit ehrlicher
  Null und **„Bald"-Marke** (lila). Antippen öffnet das „Kommt bald"-Blatt,
  nie einen toten Knopf.

## Das neue Hub „Nachtblau & Gold" (ab 26.09.2026)

Robin hat am 26.09.2026 entschieden, das Hub vor dem App-Start neu zu
gestalten: im Stil der Anmeldung (#272), aufgeräumt wie Apple, mit dem
Spielgefühl von Clash Royale. **Seit dem 26.09.2026 abends ist das neue Hub
der Standard** (Robin), seit dem 23.10.2026 das einzige: Das alte Hub samt
seinem Schalter ist entfernt (Robin, Projekt #9). Was oben über das alte Hub
steht, ist Geschichte; es gilt dieser Abschnitt, und wo er dem Rest
widerspricht, gewinnt er.

**Wo es steht:** `screens/hub-neu.css` (Wurzel `.hb`, nichts wirkt nach
draußen), Rahmen `HubRahmen.tsx`, Seiten `StartNeu`, `SpieleNeu`,
`TrophaeenwegNeu`, `HeuteNeu`, `SammlungNeu`, `HalleNeu` (in `Clan.tsx`) und
`ShopRahmen` (in `GameSelect.tsx`). Die übrigen Ansichten tragen ein `neu`
an derselben Komponente statt einer Kopie (seit 26.09.2026): Profil
(`ProfilTab`), „Alles ›" der Sammlung (`DeckPicker`, `TischVorschau`),
Clan ohne Clan (`Suche`, `Gruenden`, `ClanFelder`), `ClanKrieg`,
`Stufenleiter` (der `Kleiderschrank` hat seit dem 24.12.2026 nur noch die
eine Fassung) und die Blätter `KaufFrage`,
`RanglisteBlatt`, `BaldBlatt` sowie die Clan-Blätter. So bleiben Aufrufe und
Rückfragen an einer Stelle, nur das Aussehen verzweigt.

**Blätter** baut `HbBlatt` (`screens/HbBlatt.tsx`): Griff, Wisch, Hintergrund,
Schließen-Knopf, Escape (nur das oberste Blatt schließt). Es hängt sich per
`ImHub` an die Wurzel `.hb` — die Seitenschiene des Pagers trägt immer ein
`transform` und würde `position: fixed` sonst auf die Seite beschränken, die
Reiterleiste bliebe darunter antippbar. **Truhenbilder** kommen aus
`truhenBild()` (`src/truhenbild.ts`), eine Zeile je Grad, für Shop, „Heute"
und Trophäenweg.

Probe mit Beispielkonto nur im Dev-Server: `/?dev=hub&iphone`, dazu
`&tab=spiele|blatt|clan|shop|profil`, `&spiel=doppelkopf`, `&weg`, `&heute`,
`&ohneclan` (Clansuche), `&krieg=laeuft|suche|angefragt|keiner|anfrage` und
`&tipp=Text|Text` (tippt nacheinander auf Knöpfe mit diesem Namen — für
Bildschirmfotos von Blättern und Unterseiten). Seit dem Startseiten-Umbau
(28.11.2026) außerdem `&tisch=laeuft|wartet|pausiert|keiner` (Weiterspielen-
Pop-ups), `&schnell=suche|tisch|arena|keins|fehler` (was Quick-Play antwortet),
`&neu` (keine Favoriten, nichts zuletzt gespielt) und `&bock` (Bock-Kachel
verdrahtet statt „Bald"). Der Entwurf, an dem gemessen
wird, liegt außerhalb des Repos (Entwurfsordner „redesign-2026-09",
Fassung 4).

### Farben (Variablen in `.hb`)

| Variable | Wert | Verwendung |
| --- | --- | --- |
| `--hb-grund` | `#0e1a3d` | Seitengrund |
| `--hb-karte` | `#182b5c` | Karten, Listen |
| `--hb-kontur` | `#35518c` | Ränder |
| `--hb-tinte` | `#f3f5ff` | Text |
| `--hb-leise` | `#a3b3dd` | Nebentext (5,2:1 auf `--hb-karte-hoch`, sonst ≥ 6,5:1) |
| `--hb-gold` | `#f5c02e` | Hauptknopf, Werte, aktiver Reiter |
| `--hb-gruen` | `#48d56b` | erreicht, erhalten |
| `--hb-stimme` | `#2b66d9` | Abstimmen (weiß darauf 5,2:1) |
| `--hb-badge` | `#dc2626` | Zähler an Knöpfen |

**Bedeutung im neuen Hub:** **Gold = der eine Hauptknopf je Ansicht und alles,
was wert ist** (Robin, 26.09.2026; die Anmeldung macht es seit #272 schon so).
**Grün = erreicht/erhalten**, **Lila = bald** (unverändert), **Rot = Vorsicht**.
Preise im Regal tragen eine Goldkontur statt einer vollen Goldfläche, damit der
Hauptknopf der einzige gefüllte bleibt. `--hb-gesperrt` (`#7382a6`) ist nie
Text: Gesperrt heißt Schloss plus `--hb-leise`.

### Schrift

Titel in **Lilita One**, Text in **Nunito**. Beide liegen als Paket im Bundle
(`@fontsource/lilita-one`, `@fontsource-variable/nunito`), nichts wird zur
Laufzeit von fremden Servern geladen. Die Regel „keine Webfonts" oben meint
genau das und gilt weiter. Stufen: 34 Seitentitel · 30 Held · 20 Abschnitt ·
16–17 Kartentitel · 15 Text · 13 Nebentext · 12 Klein · **11 nur für
Versalien-Oberzeilen, Reiter und Zähler**. Preise und Belohnungsnamen nie
unter 11.

### Maße (Apple HIG, geprüft am 26.09.2026)

- **Tippflächen mindestens 44 × 44 pt**, Hauptknopf 52 pt hoch. Wo eine Karte
  als Ganzes antippbar ist, ist sie das Ziel, kein kleiner Knopf darin
  (Truhen: die ganze Kachel öffnet). Chips sind 36 pt hoch mit 44 pt
  Trefferfläche.
- **Seitenrand 16 pt**, Abstand zwischen Abschnitten 16–20 pt.
- **Text auf Bildern** nur auf einer Abdeckung aus `#07132f` mit mindestens
  0,85 Deckkraft unter dem ganzen Textblock, gemessen gegen ein weißes Pixel.
- **Safe Areas nur über `env()`**. Die Reiterleiste ist 56 pt plus der untere
  Inset.

### Reiter

**Kein Wischen zwischen den Reitern** (Robin, 26.09.2026): Spielreihen,
Filter und Sammlung rollen im neuen Hub waagerecht, ein Wisch darin darf nie
den Reiter wechseln. Gewechselt wird nur über die Leiste.

**Shop · Spiele · Start · Sammlung · Clan**, Start mittig und größer (Robin,
26.09.2026). Es bleiben fünf Plätze. In der App ohne Shop steht dort das
Profil, damit Start in der Mitte bleibt; sonst erreicht man das Profil über den
Avatar im Kopf. Der aktive Reiter unterscheidet sich nicht nur in der Farbe
(Kachel dahinter, gefülltes Symbol). Der Kopf mit Guthaben steht nur auf dem
Start, die anderen Reiter haben ihre Überschrift.

### Aufbau

- **Start** passt in eine Viewport-Höhe: Trophäenweg als Held, Weiterspielen,
  eigene Spiele, Knopf **„Heute"**. Aufgaben, Truhen und der Weg zur Rangliste
  liegen als **Blatt von unten** dahinter (Griff, Wisch nach unten,
  Hintergrund, Schließen-Knopf, Escape; ein Blatt zugleich).
- **Spiele** stehen nach **Kategorien**. Die gibt es nur im Client
  (`KATEGORIEN` in `SpieleNeu.tsx`); ein Spiel ohne Kategorie landet unter
  „Weitere" und fällt nie still heraus.
- **Jedes Spiel hat eine Spielseite.** Erst „Zum Spiel" öffnet die eigene
  Seite des Spiels (Lobby, Menü) in dessen Stil — die zweite Welt oben bleibt
  unberührt.
- **Trophäenweg:** alle Stationen auf einem Bildschirm, links die Station,
  rechts die Belohnung, dazwischen die Checkpoints. Belohnungen je Station sind
  beschlossen (Robin, 26.09.2026: Truhe plus fester Gegenstand, 25 Münzen je
  Checkpoint, über 1.000 alle 250 eine Silbertruhe) und **kommen vom Server**
  (`/api/weg`, Katalog in `server/src/trophaeenweg-katalog.ts`); der Client
  kennt nur Name und Bild der Biome (`src/trophaeenweg.ts`). Gezählt wird die
  Summe der Trophäen über alle Spiele. Abgeholt wird von Hand: Erreichtes
  trägt „Holen" (an der Station ist die ganze Belohnungskarte der Knopf, am
  Checkpoint das Schild mit 44 pt Treffer), die Truhe geht im Fundblatt auf,
  danach steht dort „Erhalten". Liegt etwas bereit, trägt die Karte auf dem
  Start eine goldene Pille („2 Belohnungen"), und der Punkt am Start-Reiter
  zählt es mit (`me.bereit.weg`).
- **Sammlung** nach Spielen getrennt, nur der Pinguin gilt für alle.
- **Kartenblätter und Tische gibt es auch im Shop** (Robin, 26.09.2026), nicht
  mehr nur in der Themenauswahl. Die große Vorschau in Tischgröße bleibt in der
  Sammlung unter „Alles ›".
- **Nichts erfinden:** Was der Entwurf zeigt, der Code aber nicht kann
  (Clantisch, Einladen), steht nicht auf der Seite. Neue Funktionen kommen als
  eigener Schritt, nicht als Knopf ohne Dahinter.

### Spieleinstieg (Lobbys und Menüs hinter „Zum Spiel“)

Seit dem 26.09.2026 (Robin: „die Spiele an das Design anpassen“) steht auch,
was hinter „Zum Spiel“ kommt, im neuen System — die Spieltische selbst nicht.
Baukasten: `screens/SpielEinstieg.tsx` (`SpielRahmen`, `SpielAbschnitt`,
`SpielWahl`) und `spiel-einstieg.css`, Wurzel `.spe`. Die Bausteine des Hubs
(`hb-kn`, `hb-chip`, `hb-liste`, `hb-ab`, `HbBlatt` …) gelten unter `.spe`
genauso. Aufbau: oben das **Spielbanner als Kopf** mit Zurück-Knopf, Titel und
einer Zeile; darunter Abschnitte; unten fest der **goldene Hauptknopf** (Tisch
erstellen, Online spielen …). Jedes Spiel behält seine Farbe über
`--spe-akzent` (Auswahlrahmen, Glanz im Kopf), der Hauptknopf bleibt gold.

Umgezogen (26./27.09.2026): Kartenlobby (Doppelkopf, Skat, Zauberer, Cambio,
BroChess), BroCooked, Golf, Poker, Eiland, Filler, Mememory, Tafelrunde,
Feldherr, Partykiste. Spieleigene Ergänzungen liegen je Spiel in
`screens/<spiel>-einstieg.css`, die gemeinsamen der Minispiele in
`spiel-einstieg-mini.css`. Regel: **genau ein goldener Knopf je Ansicht**,
Nebenwege blau (`hb-kn is-blau`); Anleitung und Regeln als `HbBlatt`, nicht
als Aufklapper. Noch im alten Look: die Spieltische selbst, Endstände auf dem
Tisch, Klanghalle, Avatar-Werkstatt.

### Start der App (Logo, dann Ladebild)

Seit dem 26.09.2026 (Robin, Vorbild Supercell/Clash Royale) startet die App im
neuen Hub mit **zwei Bildschirmen**: 1,3 s das Logo, das auf Nachtblau
aufspringt, dann das Ladebild (`hub/ladebild.webp`, ASSETS-LADESCREEN-HUB.md)
mit Logo oben und goldener Leiste mit Prozentzahl unten
(`screens/Startbildschirm.tsx`). **Die Zahl ist ehrlich:** Sie zählt das Konto
(`/api/me`), die Schrift und die Bilder, die der Start gleich zeigt, und läuft
der echten Zahl nur hinterher, nie voraus. Mit „weniger Bewegung" entfällt das
Aufspringen. Probe: `?dev=start` (`&halt=laden` bleibt auf dem Ladebild).
Die iOS-Startbilder für den Home-Bildschirm (`public/start/start-*.png`, in
`index.html`) zeigen **genau diesen Grund ohne Logo**: `#050b1d` mit dem
Schein aus `.start-logo-schein`. So ploppt das Logo auf demselben Grund auf,
statt dass vorher kurz ein anderes Logo steht (Robin, 27.09.2026).

## Bausteine

Vorhandenes wiederverwenden statt neu erfinden:

- **Holztafel** (`hub-tafel` + `hub-tafel-kopf`/`-inhalt`): der Baustein aller
  Hub-Tabs. Kleine Versalien-Überschrift links, optionaler Hinweis rechts
  (`hub-tafel-zusatz`), Inhalt darunter. `is-weit` lässt die Tafel den Rest
  der Höhe füllen und innen rollen (Blattauswahl, Spielwahl) — das stimmt
  aber nur, solange die Tafel den Bildschirm allein hat. In einer Spalte
  mehrerer Tafeln, die selbst rollt, heißt dasselbe „darfst auf null
  schrumpfen": Die Freundesliste stand nach dem Umzug ins Profil deshalb
  36 px hoch da, Liste und Suchfeld unsichtbar. Neue Hub-Inhalte gehören in
  eine Tafel, nicht in einen eigenen Kasten.
- **Logo-Schild** (`hub-banner`): steht über jedem Tab-Inhalt und hält die
  vier Bereiche als ein Stück zusammen.
- **Reihen** (`hub-reihe--drei` / `--vier`): gleich große Kacheln
  nebeneinander. Darin `hub-angebot` (großes Angebot mit Bild),
  `hub-vitrine` (kleine Kachel), `hub-zahl` (reine Anzeige).
- **Blatt von unten** (`doko-sheet` + `doko-sheet-card`): für alles, was
  eine Entscheidung oder Nachlese ist. Tipp auf den Hintergrund schließt.
- **Regelkacheln** (`regeln` / `regel`): Bild + Name, aktiv = goldener Rand
  mit Haken. Bilder kommen aus `regelbilder.ts`.
- **Chips** (`lobby-chip`): kleine antippbare Auswahl (Zahlen, Optionen).
- **Pillen** (`front-waehrung`, `doko-badge`): runde Anzeigen für Zahlen
  und Zustände.
- **Vollbild-Auswahl** (`spielwahl`): Listen mit einem gemalten Bild je
  Eintrag.
- **Themen-Vorschau** (`hub-vorschau`): Wer ein Kartenblatt oder eine
  Szenerie antippt, bekommt sie sofort groß im Tischformat gezeigt —
  Untergrund, ein Stich, die eigene Hand, in den Größen des echten Tisches.
  Die Wahl gilt dabei schon; die Vorschau bestätigt nichts, sie zeigt nur.
  **Regel für alles Optische:** Was am Tisch wirkt, wird in Tischgröße
  gezeigt, nicht als Daumennagel.
- **Kommt-bald-Blatt** (`BaldBlatt` in `GameSelect.tsx`): einheitliche
  Antwort auf alles Unfertige.
- **Der Pinguin** (`Pinguin` in `pinguin.tsx`): das Maskottchen mit dem, was es
  trägt. Ein einziges SVG auf dem Rahmen **240 × 256**, fünf Ebenen darin
  (Aura hinten; Oberteil, Schuhe, Hut, Flosse vorn). Wer ihn irgendwo einsetzt,
  gibt nur `getragen` und eine Höhe in `rem` — die Ebenen verrutschen dabei
  nie, weil alle dasselbe Koordinatensystem haben. Bestellung und Passvorlage:
  `docs/ASSETS-PINGUIN.md`.
- **Bereitschaftspunkt** (`hub-punkt`): roter Punkt an einem Knopf, wenn dahinter
  etwas zu holen ist. Nie eine Zahl — auf einem 3,5-rem-Knopf ist sie nicht
  lesbar. Die Zahl steht drinnen. Er sitzt an der Truhe, an den Profilkacheln
  und am Profil-Reiter der Tab-Leiste (dort für die Geburtstagsbelohnung, die
  es nur einen Tag im Jahr gibt). Am Reiter ist er kleiner und rückt an die
  Ecke des Symbols: In einem Raster mit 0,2-rem-Fuge hängt ein Punkt an der
  Knopfkante zur Hälfte im Nachbarreiter.
  **Er trägt überall einen Vorlesetext, und der gehört in den Namen des
  Knopfes:** Er zeigt auf etwas, das man sonst gar nicht findet, und ohne Text
  wäre der Hinweis nur für Sehende da. Bauform: Der Punkt selbst ist
  `aria-hidden`, der Knopf bekommt über `mitPunkt()` in `GameSelect.tsx`
  den Namen „Aufgaben, 2 bereit“. Nicht als `aria-label` am Punkt: Trägt der
  Knopf selbst eins, zählt das des Kindes nicht mit (so war die Truhe bis zum
  23.09.2026 stumm), und ohne eins klebt der Name ohne Trennung zusammen
  („ProfilGeschenk liegt bereit“). Hier darf die Zahl stehen —
  „nie eine Zahl“ gilt für das Auge, nicht fürs Ohr.

## Bilder und Icons

- **Alles gemalt, nichts geladen:** Szenen und Spielbilder sind SVGs im
  Bundle. Keine externen Bilddateien, keine Webfonts.
- **Bedien-Icons** sind Strich-SVGs (`stroke="currentColor"`,
  `strokeWidth 1.8`, runde Enden) — siehe die Icon-Funktionen in
  `GameSelect.tsx`. Keine Emojis in der Tab-Leiste oder auf Knöpfen.
- **Emojis nur als Bildchen** (Regelkacheln, Shop-Regale, Kommt-bald) —
  dort, wo sie Schmuck sind und ein Ausfall nicht wehtut.
- Frei nutzbare Pakete, wenn echte Zeichnungen gebraucht werden:
  Kenney (CC0, keine Auflagen), game-icons.net (CC BY — Namensnennung auf
  der Über-Seite), Lucide/Tabler (ISC/MIT).
- **Vor dem Ablegen unter `public/` verkleinern.** Ein gemaltes Bild kommt
  als 1024er PNG vom Zeichner, wird aber oft 40 Pixel groß angezeigt. Wer
  das Original ablegt, schickt das Hundertfache an jedes Handy — der
  `hub`-Ordner war so auf 30 MB gewachsen. Faustregel: dreifache
  Anzeigegröße.
- **Gemaltes als WebP mit Qualität 85, nicht als PNG8.** Die Weltkarte auf
  200 Farben zu quantisieren kostete sichtbar Tiefe in Himmel und Lava —
  gemessen 4 % mittlere Abweichung. WebP war bei **halber Dateigröße
  doppelt so genau** (1,9 %). Ganzseitige Szenen landen damit bei
  100–300 kB. Freigestellte Kleinteile dürfen PNG bleiben; die App-Symbole
  direkt unter `public/` **müssen** PNG bleiben, das verlangt das
  Web-Manifest.
- **Was niemand anzeigt, gehört nicht nach `public/`.** Alles dort wird
  ausgeliefert, auch was nirgends eingebunden ist.

### Wo die Originale liegen — verbindlich

**Originale gehören ins Archivrepo [`moodsteppi/brauweg-art`](https://github.com/moodsteppi/brauweg-art),
nicht in dieses Repository.** `packages/client/art/` ist deshalb in
`.gitignore` eingetragen.

Der Grund ist der Deploy, nicht der Platz: Railway lädt bei **jedem** Bauen
das ganze Repository. Die Originale waren zusammen über 800 MB und wurden
jedes Mal mitgeschleppt, obwohl weder der Build noch ein Nutzer sie je
anfasst.

Der Weg für neue Bilder, in dieser Reihenfolge:

1. **Original ins Archivrepo**, in voller Auflösung, so wie geliefert.
   Nichts vorher herunterrechnen — was einmal weich ist, wird nicht wieder
   scharf.
2. **Nach WebP wandeln** und die Fassung unter `packages/client/public/`
   ablegen. Anleitung samt Richtwerten steht in der README des Archivrepos;
   auf diesem Mac ist **kein WebP-Werkzeug installiert**, es läuft über
   `sharp` in einem Verzeichnis außerhalb beider Repositories.
3. **Das Original nicht unter `public/` liegen lassen.**

> **Das ist zweimal schiefgegangen.** Erst lagen die Szenerien in voller
> Auflösung unter `public/` (13,9 statt 1,2 MB), dann die Spielkarten:
> 1,7 MB **je Karte**, 408 MB zusammen. Jedes Handy hätte das beim
> Blattwechsel gezogen. Wer eine Lieferung einbaut, prüft als Erstes die
> Dateigröße — eine Spielkarte liegt bei 80 kB, nicht bei anderthalb
> Megabyte.

## Bewegung

- Bewegung ist **Zierde**: Bäume wehen, Wolken ziehen, Pinguin läuft —
  dezent, langsam (≥ 2s Zyklen), nie informationstragend.
- Die Kamerafahrt beim Checkpoint-Wechsel ist die Ausnahme: sie trägt
  Fortschritt, bleibt aber weich (~1s) und ohne Scroll der Seite.
- Jede Animation endet ersatzlos unter
  `@media (prefers-reduced-motion: reduce)`. Keine Ausnahme.
- Knöpfe haben **Druckpunkt**: harter Schlagschatten unten
  (`box-shadow: 0 4px 0 …`), beim Drücken 2–3px nach unten.

## Sprache

- Deutsch, Du-Form, kurze Sätze. Knöpfe sagen, was passiert („Bestätigen",
  „Tisch erstellen", „Reinkommen!") — nie nur einen Zustand.
- Fehlermeldungen sagen, was los ist und was zu tun ist, ohne
  Entschuldigungsfloskeln.
- Alle Texte laufen über `t()` aus `client/src/i18n/` (Wörterbuch je Sprache und Bereich, `i18n/de/*.ts`), der Server liefert nur
  Schlüssel. Fehlt eine Übersetzung, erscheint der rohe Schlüssel —
  sichtbar hässlich statt unsichtbar kaputt. Dieses Prinzip gilt überall.
- **„Lea" ist als Name gesperrt** (Tom, 05.12.2026) — für Skins, Bots,
  Beispielfreunde, Testspieler und alles, was jemand sieht. Die beiden
  weiblichen Figuren heißen **Luisa** (türkise Bommelmütze, Kennung
  `skin-lea`/Figur `lea`) und **Anne** (Kennung `skin-mia`/Figur `mia`).
  Die Kennungen bleiben nur intern stehen, weil Besitz, angezogene Skins und
  Bilderpfade daran hängen — nie als Anzeigetext.

## Code-Konventionen fürs Design

- Klassennamen deutsch und mit Bereichs-Präfix: `front-*` (Startbereich),
  `lobby-*` (Tischerstellung), `doko-*` (Spieltisch), `pf-*`
  (Pfad-Animationen), `insel-*`, `spielwahl-*`, `regel*`.
- Zustände als `is-*`-Klassen (`is-an`, `is-zu`, `is-offen`,
  `is-schwebend`).
- Keine Inline-Hex-Farben für Bedeutungstragendes — Variablen benutzen.
- Breite Inhalte rollen im eigenen Container (`overflow-x: auto`), die
  Seite selbst rollt nie quer.
