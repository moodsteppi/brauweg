# BroLegends: Bildbestellung (58 + 10 + 8 + 6 Bilder)

Stand 14.12.2026, abends: Alles ist geliefert und eingebaut, auch
Bildbestellung 3 (sechs große Bilder für Start, Laden und Ende). Dazu kamen
ohne Bestellung noch Riesenpanda und Spiegeleis. Insgesamt 84 Bilder. Tom generiert die Bilder selbst (Cursor, z. B. mit Grok),
Claude baut sie ein. Bis ein Bild da ist, zeigt das Spiel an seiner Stelle
das SVG-Zeichen aus `Zeichen.tsx`. Es kann also in beliebiger Reihenfolge und
in Teilen geliefert werden.

Konzept dazu: `docs/BROLEGENDS-ELEMENTE.md`.

## So geht es

1. Prompt unten kopieren, Bild erzeugen. Gefällt es nicht: neu erzeugen, bis
   es zum Stil passt (Abschnitt „Stil"). Am besten erst die fünf Elemente
   machen und dann alle anderen daran ausrichten.
2. Das Bild als PNG (oder JPG/WebP) unter **genau dem Dateinamen** aus der
   Tabelle speichern, in einen Ordner je Gruppe:

   ```
   ~/Desktop/brolegends-bilder/
     elemente/eis.png
     faehigkeiten/schneeball.png
     gegenstaende/schwert.png
     zustaende/betaeubt.png
   ```

3. Einbauen, entweder selbst:

   ```bash
   cd ~/Broweg/repos/brauweg-brolegends-elemente && werkzeug/brolegends-bilder.sh ~/Desktop/brolegends-bilder
   ```

   Das Skript verkleinert jedes Bild auf 256 × 256, macht WebP daraus
   (rund 15–25 kB statt 1–2 MB) und legt es in den Spielordner
   `packages/client/src/minispiele/brolegends/bilder/<gruppe>/<name>.webp`.
   Danach committen. Oder einfach Claude sagen: „Bilder liegen in
   ~/Desktop/brolegends-bilder."
4. Das Spiel findet die Bilder von selbst. Die Originale gehören nicht ins
   Repo (höchstens nach `brauweg-art`, siehe `docs/JETZT-AUSFUEHREN.md`).

## Stil (für alle Bilder gleich)

- **Wie League-of-Legends-Icons:** gemalt, kräftige Formen, ein klares Motiv
  in der Mitte, das man auch auf 48 Pixeln noch erkennt. Dramatisches
  Kantenlicht, satte Farben, leichte Pinselstruktur.
- **Welt von BroweGGames:** niedliche, freche Pinguine in einer magischen
  Eis- und Schneewelt, Fantasy wie „Herr der Ringe", aber freundlich. Kein
  Blut, nichts Gruseliges.
- **Farbe nach Element:** Eis hellblau/türkis, Feuer orange/rot, Blitz
  gelb/violett, Tier sattgrün/warmbraun, Erde steinbraun/moosgrün,
  neutrale Gegenstände gold/nachtblau.
- **Kein Text, keine Buchstaben, keine Zahlen, kein Wasserzeichen.**
- **Kein Rahmen.** Rahmen, Glühen und Funken legt das Spiel selbst darüber.
- **Format:** quadratisch 1:1, mindestens 512 × 512 (1024 × 1024 ist gut).
- **Hintergrund:**
  - Fähigkeiten und Gegenstände: ganz ausgemalt, dunkle Vignette im Farbton
    des Elements. Das Spiel schneidet die Ecken rund ab.
  - Elemente und Zustände: eine **runde Plakette** in der Mitte, außen
    einfarbig sehr dunkel (#0b1020). Das Spiel schneidet einen Kreis aus.
    Transparenz ist nicht nötig.

Der gemeinsame Stilsatz steckt in jedem Prompt unten schon drin; jeder Prompt
lässt sich einzeln kopieren.

## Elemente (5) — Ordner `elemente/`

Runde Plaketten, das Erkennungszeichen jedes Elements.

| Datei | Prompt |
| --- | --- |
| `eis.png` | Round fantasy emblem medallion for the element ICE, a glowing six-pointed snowflake crystal with frost shards, icy cyan and turquoise palette, painted game icon in the style of League of Legends, magical arctic penguin world, strong rim light, centered, plain very dark navy background outside the circle, no text, no frame |
| `feuer.png` | Round fantasy emblem medallion for the element FIRE, a roaring stylized flame with embers, orange red and gold palette, painted game icon in the style of League of Legends, magical arctic penguin world, strong rim light, centered, plain very dark navy background outside the circle, no text, no frame |
| `blitz.png` | Round fantasy emblem medallion for the element LIGHTNING, a crackling zigzag lightning bolt with violet sparks, bright yellow and electric violet palette, painted game icon in the style of League of Legends, magical arctic penguin world, strong rim light, centered, plain very dark navy background outside the circle, no text, no frame |
| `tier.png` | Round fantasy emblem medallion for the element BEAST, a stylized penguin footprint over a giraffe-spotted pattern with claw marks, lush green and warm brown palette, painted game icon in the style of League of Legends, magical arctic penguin world, strong rim light, centered, plain very dark navy background outside the circle, no text, no frame |
| `erde.png` | Round fantasy emblem medallion for the element EARTH, a cracked boulder with moss and small roots, stone brown and moss green palette, painted game icon in the style of League of Legends, magical arctic penguin world, strong rim light, centered, plain very dark navy background outside the circle, no text, no frame |

## Fähigkeiten (20) — Ordner `faehigkeiten/`

| Datei | Fähigkeit | Prompt |
| --- | --- | --- |
| `schneeball.png` | Q · Eis | Fantasy ability icon: a hard packed snowball flying fast with a trail of snow and frost, icy cyan palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark icy vignette background, no text, no frame |
| `feuerball.png` | Q · Feuer | Fantasy ability icon: a blazing fireball with a swirling flame tail and sparks, orange and red palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark ember vignette background, no text, no frame |
| `zap.png` | Q · Blitz | Fantasy ability icon: a small burst of electric zap in a ring, crackling yellow sparks hitting the ground, yellow and violet palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark stormy vignette background, no text, no frame |
| `kopfnuss.png` | Q · Tier | Fantasy ability icon: a cartoon penguin delivering a powerful headbutt, impact star burst and motion lines, green and warm brown palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark vignette background, no text, no frame |
| `felsspalt.png` | Q · Erde | Fantasy ability icon: a jagged crack tearing through rocky ground in a straight line with stone shards bursting up, stone brown and moss green palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark earthy vignette background, no text, no frame |
| `frostschock.png` | E · Eis | Fantasy ability icon: a blue frost blast freezing a target into an ice crystal, icy shards radiating outward, icy cyan and deep blue palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark icy vignette background, no text, no frame |
| `feuerfeld.png` | E · Feuer | Fantasy ability icon: a glowing circle of burning embers on snowy ground, flames rising from the ring, warm healing glow in the center, orange and red palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark ember vignette background, no text, no frame |
| `blitz.png` | E · Blitz | Fantasy ability icon: a straight beam of lightning shooting forward, piercing through, bright core with violet edges, yellow and violet palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark stormy vignette background, no text, no frame |
| `flossenhieb.png` | E · Tier | Fantasy ability icon: a penguin flipper sweeping in a wide circular slash, curved swoosh trail and impact dust, green and warm brown palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark vignette background, no text, no frame |
| `wurzelgriff.png` | E · Erde | Fantasy ability icon: thick magical roots bursting from the ground and wrapping tightly around a foot, glowing green runes, stone brown and moss green palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark earthy vignette background, no text, no frame |
| `eisloch.png` | F · Eis | Fantasy ability icon: a round hole in thick blue ice with dark water and a magical return arrow swirl above it, icy cyan palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark icy vignette background, no text, no frame |
| `flammensprung.png` | F · Feuer | Fantasy ability icon: a penguin leaping high in an arc trailing flames, landing explosion of fire below, orange and red palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark ember vignette background, no text, no frame |
| `blitzsprung.png` | F · Blitz | Fantasy ability icon: a penguin silhouette teleporting in a flash of lightning, afterimage on one side and electric burst on the other, yellow and violet palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark stormy vignette background, no text, no frame |
| `rutscher.png` | F · Tier | Fantasy ability icon: a penguin sliding fast on its belly across ice, spray of snow and speed lines, green and warm brown accents on icy ground, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark vignette background, no text, no frame |
| `steinhaut.png` | F · Erde | Fantasy ability icon: a shimmering shield of stone plates and glowing runes forming around a penguin, magic bouncing off, stone brown and moss green palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark earthy vignette background, no text, no frame |
| `lawine.png` | R · Eis | Fantasy ultimate ability icon: a massive avalanche of snow and ice boulders rolling forward, epic and powerful, icy cyan and white palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark icy vignette background, no text, no frame |
| `meteor.png` | R · Feuer | Fantasy ultimate ability icon: a huge flaming meteor crashing down from the sky onto snowy ground, shockwave of fire, orange red and gold palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark ember vignette background, no text, no frame |
| `donnerspeer.png` | R · Blitz | Fantasy ultimate ability icon: a giant spear made of pure lightning flying through the air, chains of electricity, yellow and violet palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark stormy vignette background, no text, no frame |
| `stampfer.png` | R · Tier | Fantasy ultimate ability icon: a giant foot stomping the ground, huge circular shockwave throwing snow and pebbles into the air, green and warm brown palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark vignette background, no text, no frame |
| `treibsand.png` | R · Erde | Fantasy ultimate ability icon: a swirling vortex of quicksand pulling everything into its center, spiral of sand and stones, sandy brown and moss green palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark earthy vignette background, no text, no frame |

## Gegenstände (20) — Ordner `gegenstaende/`

### Grundteile (10)

| Datei | Gegenstand | Prompt |
| --- | --- | --- |
| `schwert.png` | Schwert | Fantasy item icon: a simple sturdy steel sword with a leather grip, slight frost on the blade, steel and gold palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `morgenstern.png` | Morgenstern | Fantasy item icon: a heavy spiked morning star mace with a wooden handle, iron spikes, steel and gold palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `kettenhemd.png` | Kettenhemd | Fantasy item icon: a chainmail shirt with leather shoulder straps, small enough for a penguin, steel and brown palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `runenmantel.png` | Runenmantel | Fantasy item icon: a folded violet cloak with glowing protective runes stitched in silver, violet and silver palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `lebenskristall.png` | Lebenskristall | Fantasy item icon: a glowing red heart-shaped crystal pulsing with life energy, ruby red and gold palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `zauberbuch.png` | Zauberbuch | Fantasy item icon: an old leather spellbook with a glowing blue rune on the cover and floating sparks, blue and gold palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `windstiefel.png` | Windstiefel | Fantasy item icon: light leather boots with small feathered wings and swirling wind, teal and brown palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `sanduhr.png` | Sanduhr | Fantasy item icon: an ornate golden hourglass with glowing blue sand flowing, gold and blue palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `kampfhandschuh.png` | Kampfhandschuh | Fantasy item icon: a leather fighting glove with steel knuckle plates, motion blur of quick punches, brown and steel palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `wachposten.png` | Wachposten | Fantasy item icon: a small magical ward totem with a glowing watchful eye on top, carved wood and blue light, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |

### Spezial-Gegenstände (10)

| Datei | Gegenstand | Prompt |
| --- | --- | --- |
| `riesenmorgenstern.png` | Riesenmorgenstern | Fantasy legendary item icon: an enormous glowing morning star flail with three blades fused into its spiked head, shockwave cracks around it, steel gold and fiery orange palette, painted game item icon in the style of League of Legends legendary items, magical arctic penguin world, bold centered object, epic dramatic rim light, golden aura, dark navy vignette background, no text, no frame |
| `engel.png` | Engel des Lebens | Fantasy legendary item icon: a radiant guardian angel amulet with white feathered wings around a glowing life crystal, soft holy light, white gold and pale blue palette, painted game item icon in the style of League of Legends legendary items, magical arctic penguin world, bold centered object, epic dramatic rim light, golden aura, dark navy vignette background, no text, no frame |
| `frostzepter.png` | Frostzepter | Fantasy legendary item icon: an ice scepter topped with a large frozen crystal radiating cold mist and snowflakes, icy cyan and silver palette, painted game item icon in the style of League of Legends legendary items, magical arctic penguin world, bold centered object, epic dramatic rim light, golden aura, dark navy vignette background, no text, no frame |
| `glutfoliant.png` | Glutfoliant | Fantasy legendary item icon: a huge grimoire with burning pages and a fiery rune, embers floating up, orange red and gold palette, painted game item icon in the style of League of Legends legendary items, magical arctic penguin world, bold centered object, epic dramatic rim light, golden aura, dark navy vignette background, no text, no frame |
| `donnerklinge.png` | Donnerklinge | Fantasy legendary item icon: a curved blade crackling with lightning along its edge, electric arcs, yellow violet and steel palette, painted game item icon in the style of League of Legends legendary items, magical arctic penguin world, bold centered object, epic dramatic rim light, golden aura, dark navy vignette background, no text, no frame |
| `wildherz.png` | Wildherz | Fantasy legendary item icon: a wild beating heart wrapped in fur, claws and green vines, feral energy, green and warm brown palette, painted game item icon in the style of League of Legends legendary items, magical arctic penguin world, bold centered object, epic dramatic rim light, golden aura, dark navy vignette background, no text, no frame |
| `felsenpanzer.png` | Felsenpanzer | Fantasy legendary item icon: a massive chest armor made of stone plates with sharp rock thorns and moss, stone brown and moss green palette, painted game item icon in the style of League of Legends legendary items, magical arctic penguin world, bold centered object, epic dramatic rim light, golden aura, dark navy vignette background, no text, no frame |
| `sternenmantel.png` | Sternenmantel | Fantasy legendary item icon: a flowing night blue cloak full of stars with a golden hourglass clasp, deep blue violet and gold palette, painted game item icon in the style of League of Legends legendary items, magical arctic penguin world, bold centered object, epic dramatic rim light, golden aura, dark navy vignette background, no text, no frame |
| `sturmstiefel.png` | Sturmstiefel | Fantasy item icon: swift boots wrapped in a small storm cloud with tiny lightning and wind streaks, teal grey and yellow palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |
| `eisenstiefel.png` | Eisenstiefel | Fantasy item icon: heavy iron plated boots with rivets, solid and protective, steel and dark brown palette, painted game item icon in the style of League of Legends items, magical arctic penguin world, bold centered object, dramatic rim light, dark navy vignette background, no text, no frame |

## Zustände (13) — Ordner `zustaende/`

Runde Plaketten, klein gezeigt (über dem Pinguin, in der Infokarte). Darum
besonders einfache Motive.

| Datei | Zustand | Prompt |
| --- | --- | --- |
| `betaeubt.png` | Betäubt | Small round status effect emblem: dizzy stars circling, yellow on dark, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `stumm.png` | Stumm | Small round status effect emblem: a beak sealed with an ice clasp, violet glow, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `wurzel.png` | Festgehalten | Small round status effect emblem: a foot held down by roots and a chain, cyan and brown, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `langsam.png` | Langsam | Small round status effect emblem: a snail shell with frost, light blue, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `schwach.png` | Schwach | Small round status effect emblem: a cracked broken sword pointing down, muted brown, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `wund.png` | Verwundbar | Small round status effect emblem: a cracked shield with a pink glowing crack, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `brennt.png` | Brennt | Small round status effect emblem: a small flickering flame, orange, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `geladen.png` | Geladen | Small round status effect emblem: a charged battery of crackling lightning energy, yellow, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `gefroren.png` | Gefroren | Small round status effect emblem: a block of clear ice with a frozen crack, pale cyan, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `bann.png` | Zauberschild | Small round status effect emblem: a shimmering mirror shield bouncing a spark away, white and silver, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `unterkuehlt.png` | Unterkühlt | Small round status effect emblem: a thermometer covered in frost with a snowflake, icy blue, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `frosthand.png` | Frosthand | Small round status effect emblem: a penguin flipper glowing with frost ready to strike, icy cyan, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `schutzengel.png` | Engel (liegt) | Small round status effect emblem: small white angel wings around a glowing halo, golden light, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |

## Nachbestellung 14.12.2026: zehn weitere Fähigkeiten — Ordner `faehigkeiten/`

Tom wollte mehr Abwechslung im Draft. Seitdem gibt es je Element und Platz
oft zwei Fähigkeiten. Diese zehn fehlen noch in der ersten Bestellung (gleicher
Stil, gleicher Ordner wie oben):

| Datei | Fähigkeit | Prompt |
| --- | --- | --- |
| `maulsperre.png` | E · Eis | Fantasy ability icon: a penguin beak frozen shut by a ring of ice, violet sound waves of a shriek freezing in the air, icy cyan and violet palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark icy vignette background, no text, no frame |
| `entzuenden.png` | E · Feuer | Fantasy ability icon: a single burning ember mark falling onto a target, the target ring catching fire, intense orange flame with white hot core, orange and red palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark ember vignette background, no text, no frame |
| `halsschwung.png` | Q · Tier | Fantasy ability icon: a long neck swinging in a wide arc, curved motion trail sweeping enemies away, green and warm brown palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark vignette background, no text, no frame |
| `haken.png` | Q · Erde | Fantasy ability icon: a heavy iron climbing hook on a chain biting into a rock wall, sparks and stone chips flying, chain pulling taut, stone brown and moss green palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark earthy vignette background, no text, no frame |
| `eiswand.png` | F · Eis | Fantasy ability icon: a thick wall of blue ice blocks rising from snowy ground, frost mist at its base, icy cyan palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark icy vignette background, no text, no frame |
| `galopp.png` | F · Tier | Fantasy ability icon: a hoof kicking up a cloud of dust and sparks, speed lines, amber and warm brown palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark vignette background, no text, no frame |
| `bambussnack.png` | F · Erde | Fantasy ability icon: a fresh green bamboo shoot glowing with healing light and a soft leafy shield around it, moss green and gold palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark earthy vignette background, no text, no frame |
| `wirbel.png` | R · Eis | Fantasy ultimate ability icon: a spinning ring of ice shards and snow swirling around a penguin, cold storm, icy cyan and white palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark icy vignette background, no text, no frame |
| `wirbelsturm.png` | R · Blitz | Fantasy ultimate ability icon: a towering tornado funnel crackling with lightning, sucking snow and debris into its center, yellow violet and grey palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark stormy vignette background, no text, no frame |
| `kaiser.png` | R · Tier | Fantasy ultimate ability icon: a huge majestic emperor penguin growing to giant size with a golden crown glow and shield aura, green and gold palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark vignette background, no text, no frame |

## Für Claude: wie die Bilder ins Spiel kommen

- `bilder.ts` sammelt alle Dateien unter `bilder/**` per `import.meta.glob`
  ein. `Siegel` (in `Siegel.tsx`) zeigt das Bild, wenn es eines gibt, sonst
  das SVG aus `Zeichen.tsx`. Kein Eintrag in einer Liste nötig.
- Der Dateiname ist die Kennung im Code (Fähigkeit, Gegenstand, Element,
  Zustand). Wer eine Kennung umbenennt, benennt das Bild mit.

## Nachbestellung 2 (14.12.2026): dunkle Magie und Ring der Macht

Toms neunte Runde (Konzept Abschnitt 12): ein sechstes Element, Dunkel, mit
vier Fähigkeiten, dazu der Ring der Macht als Meisterstück und die Zustände
„unsichtbar" und „Steinform". Gleicher Stil wie oben.

| Datei | Was | Prompt |
| --- | --- | --- |
| `elemente/dunkel.png` | Element Dunkel | Round fantasy element emblem: a swirling black and deep violet shadow flame with a pale glowing eye-shaped core, carved dark stone rim, painted game icon in the style of League of Legends, simple bold shape readable at small size, plain very dark navy background outside the circle, no text, no frame |
| `faehigkeiten/seelenstrahl.png` | Q · Dunkel | Fantasy ability icon: a black and violet beam of dark magic connecting two penguins, pale ghostly wisps of life flowing back along the beam toward the caster, dementor-like dark energy, deep violet and black palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark shadowy vignette background, no text, no frame |
| `faehigkeiten/fluch.png` | E · Dunkel | Fantasy ability icon: a glowing violet curse rune burning above a cowering target, black chains of smoke wrapping around it, deep violet and black palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark shadowy vignette background, no text, no frame |
| `faehigkeiten/schattenschritt.png` | F · Dunkel | Fantasy ability icon: a penguin dissolving into black smoke and shadow mid-step, half transparent, violet sparks trailing, deep violet and black palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, dark shadowy vignette background, no text, no frame |
| `faehigkeiten/seelenernte.png` | R · Dunkel | Fantasy ultimate ability icon: a huge shadowy hooded wraith hand ripping a pale glowing soul out of a target, swirling black vortex, deep violet black and pale cyan palette, painted game ability icon in the style of League of Legends, cute magical arctic penguin world, bold centered silhouette, dramatic rim light, golden glow accents for an ultimate, dark shadowy vignette background, no text, no frame |
| `gegenstaende/ring.png` | Ring der Macht | Fantasy item icon: a plain heavy golden ring floating above a dark stone, faint glowing violet runes on its inner side, ominous black smoke curling around it, gold violet and black palette, painted game item icon in the style of League of Legends, bold centered silhouette, dramatic rim light, dark vignette background, no text, no frame |
| `zustaende/unsichtbar.png` | Unsichtbar | Small round status effect emblem: a faint translucent penguin outline fading into violet mist, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |
| `zustaende/steinform.png` | Steinform (Felsenpanzer ausgelöst) | Small round status effect emblem: a penguin silhouette encased in a rough cracked shell of brown stone plates, warm amber glow in the cracks, simple bold shape readable at tiny size, painted game status icon in the style of League of Legends, plain very dark navy background outside the circle, no text, no frame |

## Bildbestellung 3 (14.12.2026): Startbild, Ladebild, Sieg und Niederlage — Ordner `kunst/`

Toms elfte Runde: ein schöneres Startbild, ein Ladebild und ein Endbild. Das
Spiel malt bis dahin selbst eine Nacht über dem Eis mit Nordlicht und zwei
Eistürmen (`Bildschirme.tsx`). Diese Bilder sind **nicht quadratisch**: Das
Einbau-Skript behält bei `kunst/` das Seitenverhältnis und verkleinert nur auf
1600 Pixel an der längsten Seite.

Stil wie oben (gemalt, League-of-Legends-Splash-Art, freche Pinguine in einer
magischen Eiswelt, kein Text, keine Buchstaben, kein Rahmen), aber als großes
Szenenbild. **Wichtig für den Schnitt:** Das Spiel legt oben (Startbild: in
der Mitte) den goldenen Schriftzug und unten die Knöpfe darüber. Das Motiv
gehört deshalb in die Mitte bis obere Mitte, der untere Rand darf ruhig
dunkel und ruhig sein. Hochkant 9:16 (1080 × 1920), quer 16:9 (1920 × 1080).

| Datei | Was | Prompt |
| --- | --- | --- |
| `kunst/titel-hoch.png` | Startbild, Handy | Epic fantasy splash art, vertical 9:16: two heroic cute penguins facing each other across a frozen river in a magical ice arena at night, one glowing with blue team light on the left, one with red team light on the right, each in front of a towering crystal ice tower with a glowing core in its team color, green and violet aurora in a starry sky, snowy mountains, sparkling ice, painted game key art in the style of League of Legends splash art, dramatic rim light, rich colors, the lower third calm and dark, no text, no letters, no logo, no frame |
| `kunst/titel-quer.png` | Startbild, Rechner | Same scene as wide 16:9 key art: two heroic cute penguins facing each other across a frozen river in a magical ice arena at night, blue team on the left and red team on the right, each in front of a towering crystal ice tower with a glowing team-colored core, aurora in a starry sky, snowy mountains, painted game key art in the style of League of Legends splash art, the left half a bit calmer for a title, no text, no letters, no logo, no frame |
| `kunst/laden-hoch.png` | Ladebild, Handy | Fantasy loading screen art, vertical 9:16: a small brave penguin mage standing on an ice cliff, holding up a staff while six glowing element orbs circle around it (ice blue, fire orange, lightning yellow-violet, nature green, earth brown, shadow violet), a vast frozen battle arena with crystal towers far below, aurora and stars, painted in the style of League of Legends splash art, the lower third dark and calm, no text, no letters, no frame |
| `kunst/laden-quer.png` | Ladebild, Rechner | The same loading scene as wide 16:9 art: a small brave penguin mage on an ice cliff with six glowing element orbs circling it, a vast frozen battle arena with crystal ice towers below, aurora and stars, painted in the style of League of Legends splash art, the lower third dark and calm, no text, no letters, no frame |
| `kunst/sieg.png` | Endbild, Sieg | Wide 16:9 victory banner art: a triumphant cute penguin hero standing on top of a shattered enemy crystal nexus, raising a glowing golden trophy, golden light rays and sparkles, cheering penguin minions around, warm gold and ice blue palette, painted in the style of League of Legends splash art, subject in the upper middle, no text, no letters, no frame |
| `kunst/niederlage.png` | Endbild, Niederlage | Wide 16:9 defeat banner art, funny not sad: a grumpy cute penguin hero sitting in the snow next to a cracked toppled ice tower, a little snow cloud raining flakes on its head, cold blue and violet palette, soft moonlight, painted in the style of League of Legends splash art, subject in the upper middle, no text, no letters, no frame |

