# Klang

Töne und Musik. Diese Datei sagt, **woher jeder Klang kommt**, was
er kosten darf und ab wann Musik nicht mehr ins Repo gehört.

Gebaut: 5. August 2026. Code: `packages/client/src/klang.ts` (das System),
`packages/client/src/tisch/klangtisch.ts` (was am Spieltisch klingt),
`packages/client/src/screens/Einstellungen.tsx` (die Regler).

---

## Herkunft und Lizenz

**Die unten aufgeführten Kenney- und OpenGameArt-Klänge stehen unter CC0** — gemeinfrei, für kommerzielle Nutzung frei,
**keine Namensnennung verpflichtend**. Bei den Kenney-Paketen liegt der
Lizenztext bei; bei den Musikstücken wurde die Lizenz auf jeder einzelnen
Seite nachgesehen, nicht der Sammlung geglaubt, in der sie stehen.

### Töne — Kenney

| Paket | Woher | Lizenz | Was daraus wurde |
|---|---|---|---|
| Casino Audio | <https://kenney.nl/assets/casino-audio> | CC0 | Karten legen, geben, mischen, Stich einziehen, Kauf, Truhe |
| Interface Sounds | <https://kenney.nl/assets/interface-sounds> | CC0 | Dran, Ansage, Zuruf, Rundenende, Fehler, Tipp, Blatt auf/zu, Schalter, das ganze Paket „Glas" |
| Music Jingles | <https://kenney.nl/assets/music-jingles> | CC0 | Stufenaufstieg, Sieg, Niederlage |
| Impact Sounds | <https://kenney.nl/assets/impact-sounds> | CC0 | Tafelrunde-Kampf: Hieb, Fernschuss, Schild, Wucht, Fallen |
| RPG Audio | <https://kenney.nl/assets/rpg-audio> | CC0 | Tafelrunde-Kampf: Klinge, allgemeiner Fähigkeitston |

### Fangjagd

Eine eigene Tonspur aus Aufnahmen, die ihre Sammlungen als CC0 führen, und selbst gebauten Klängen (`public/klang/fangjagd/aufnahmen.mp3`, 48 kbit/s, 32 kHz). Herkunft je Stück, und was vor der Produktion noch einzeln nachzusehen ist:
[schuhkarton/klang-herkunft.md](schuhkarton/klang-herkunft.md); wie sie gebaut wird und was gerechnet bleibt: [SCHUHKARTON.md](SCHUHKARTON.md), „Klang“.
Der Heizkessel (`panne_heizung`, `heizung_klopft`) braucht keine neuen Dateien: Er mischt vorhandene Aufnahmen daraus, tiefer gespielt (`echt.ts`); das Gluckern und seine Musik sind gerechnet.
Die Inkursion am kleinen Planeten (Portal, zweite Erde, Salven, Einschläge, Gezeiten, Zusammenstoß, weißer Kern, Sog, Implosion, Zurückdrehen, Akkord) ist ganz eigene Synthese (`klang/inkursionstoene.ts`), ohne Aufnahme und ohne fremde Quelle. Die einzige Datei dazu, `jagd/proben/inkursion-mischung.mp3`, ist eine Aufnahme daraus zum Anhören und wird nicht ausgeliefert.
Auch im großen Aquarium ist alles gerechnet (`wasserklaenge.ts`), ohne Aufnahme und ohne fremde Quelle.
Ebenso der Film durch das Wurmloch mit der Rettungskapsel (`wurmklaenge.ts`).

**Nicht CC0:** `public/klang/fangjagd/tanzlied.mp3`, das Lied zum Tanz des Churros, ist die Tonspur eines Videos, das der Auftraggeber geliefert hat. Er hat am 31.12.2026 bestätigt, dass sie verwendet werden darf; die Genehmigung selbst liegt nicht im Repo.
Näheres in [SCHUHKARTON.md](SCHUHKARTON.md), „Das Tanzlied“.

### Musik — OpenGameArt

| Datei | Stück | Urheber | Woher | Lizenz |
|---|---|---|---|---|
| `musik-stube.mp3` | Wirtsstube (*Tavern*) | yd | <https://opengameart.org/content/tavern-0> | CC0 |
| `musik-wiese.mp3` | Wiesenlied (*Meadow Thoughts*) | Écrivain | <https://opengameart.org/content/meadow-thoughts> | CC0 |
| `musik-traeume.mp3` | Traumfeld (*The Field Of Dreams*) | pauliuw | <https://opengameart.org/content/the-field-of-dreams> | CC0 |
| `musik-dorf.mp3` | Dorfruinen (*Village Ruins*) | isaiah658 | <https://opengameart.org/content/village-ruins> | CC0 |

Lizenzhinweis: <https://creativecommons.org/publicdomain/zero/1.0/>

> Kenney und isaiah658 schreiben beide, ein Hinweis sei nett, aber nicht
> erforderlich. Wenn im Impressum ohnehin Platz ist, kostet ein Dank nichts.

Die **Originale** (die entpackten `.ogg` samt Lizenztexten) gehören ins
Archivrepo [`moodsteppi/brauweg-art`](https://github.com/moodsteppi/brauweg-art)
unter `klang/`, nicht ins Hauptrepo — dieselbe Regel wie bei den Bildern.

> **Drei Dateien sind nach Gehör zu prüfen:** `sieg.mp3`, `niederlage.mp3` und
> `stufe.mp3` kommen aus den Jingle-Paketen, und in keinem Dateinamen steht,
> welcher Jingle nach Sieg klingt und welcher nach Niederlage. Ausgewählt
> wurde nach Länge und Instrument, nicht nach Gehör. Tauschen heißt: eine
> Datei desselben Namens hinlegen, sonst nichts.

---

## Was es gibt

23 Klänge und vier Musikstücke.

```
public/klang/           23 Dateien   123 kB   Grundsatz
public/klang/glas/       8 Dateien    19 kB   gekauftes Paket
public/klang/musik-*     4 Dateien  5162 kB   Hintergrundmusik
```

Die Töne sind zusammen leichter als zwei Kartenbilder. Die Musik ist der
schwere Teil und damit auch der, den man im Blick behalten muss — siehe die
Grenze weiter unten.

**`stube` ist kostenlos**, aus demselben Grund wie die zwei freien Zurufe: Ein
Spiel, in dem nur zahlende Gäste Musik haben, ist für alle anderen ein stummes
Spiel. Es ist zugleich das kürzeste Stück (62 s) — wer nichts kauft, hört es
am häufigsten, und deshalb ist es das unaufdringlichste.

**Mehrere Dateien je Anlass sind Absicht.** Beim Kartenlegen gibt es drei
Varianten, und das System würfelt. In einer Doppelkopfpartie fällt vierzigmal
eine Karte; derselbe Klick fällt spätestens beim zwanzigsten Mal auf.

**Ein Paket muss nicht vollständig sein.** Was darin fehlt, kommt aus dem
Grundsatz. Deshalb sind acht Dateien ein ganzes Paket. Ohne diesen Rückfall
müsste jedes Paket 23 Dateien mitbringen — und dann entstünde nie ein zweites.

---

## Werkzeug

Wie bei den Bildern liegt der Wandler **außerhalb** beider Repos, weil auf
diesem Mac nichts davon installiert ist: kein `ffmpeg`, kein `lame`, kein
`sox`. Apples `afconvert` kann kein MP3 schreiben.

```bash
node ~/klangwerkzeug/wandeln.mjs <quelle> <ziel.mp3> [sfx|musik]
```

```bash
node ~/klangwerkzeug/wandeln.mjs --pruefe packages/client/public/klang
```

Das Werkzeug (`ffmpeg-static`) prüft selbst und bricht ab, statt Unsinn
abzulegen:

- **Zwei Durchgänge, nicht einer.** Durchgang eins misst den Spitzenwert,
  Durchgang zwei hebt ihn auf −1 dBFS. Die Klänge kommen aus verschiedenen
  Paketen und sind unterschiedlich ausgesteuert; ohne Angleichung ist der
  Klick doppelt so laut wie die Karte, und man dreht am Regler statt zu
  spielen. Auf −1 und nicht auf 0, weil der MP3-Wandler überschießen kann und
  ein übersteuerter Klick knackt.
- **Praktisch stumme Dateien werden abgelehnt.** Nirgends über −60 dB heißt
  fast immer: falsches Paket erwischt.
- **Budget je Art.** `sfx` 40 kB und 4 s, `musik` 2,6 MB und 4 min. Darüber
  gibt es eine Warnung.
- **Mono für Klänge, Stereo für Musik.** Ein Kartenklick hat keine Bühne;
  Stereo verdoppelt die Datei für nichts.

**Warum MP3 und nicht das kleinere Opus:** Safari spielt kein Ogg. Und Safari
ist kein Randfall — dort läuft die Beta.

---

## Musik

Die fünf am 04.12.2026 für die App gelieferten MP3s bilden eine gemeinsame Playlist.
Nach dem fünften Stück beginnt die Folge von vorn. Die vier bisherigen Kennungen
bleiben für gespeicherte Einstellungen und Käufe erhalten. Die Auslieferung
verwendet 112 kbit/s Stereo und lädt jeweils das aktuelle Stück.

| Datei im Spiel | Gelieferte Aufnahme |
|---|---|
| musik-stube.mp3 | Der kleine Pinguin beim Kartentisch |
| musik-wiese.mp3 | Warm Table Talk |
| musik-traeume.mp3 | Browort and Quadorle |
| musik-dorf.mp3 | Holztr Am Spieltisch |
| musik-werkstatt.mp3 | Penguin Workshop Waltz |

### Ablage

Die fünf optimierten Dateien liegen zusammen unter 8 MB. Für zukünftige
größere Musikpakete ist ein eigener Ablageort vorbereitet.

Der Grund ist derselbe wie bei den Bildern: Railway lädt bei jedem Deploy das
ganze Repo. 8 MB Musik, die kein Build anfasst und die die meisten Spieler nie
laden, kosten bei jedem einzelnen Deploy Zeit.

**Der Umzug ist vorbereitet und kostet keine Codeänderung.** In `klang.ts`
steht

```ts
const MUSIK_BASIS = (import.meta.env.VITE_KLANG_BASIS as string | undefined) ?? '';
```

Steht die Variable nicht, kommt Musik vom eigenen Ursprung. Zeigt sie auf
einen Ablageort, kommt sie von dort. Zwei Bedingungen an den Ort:

1. **HTTPS**, sonst blockt der Browser die Seite.
2. Die Musik läuft über ein einfaches `<audio>`-Element und **nicht** über die
   Web-Audio-Schnittstelle — genau deshalb braucht sie keine CORS-Kopfzeilen.
   Das war die Entscheidung, die den Umzug billig macht.

Töne bleiben immer beim eigenen Ursprung: 123 kB sind kein Auslagerungsfall,
und sie müssen sofort da sein.

---

## Warum Spotify weiterläuft

Das ist eine Zeile, und sie steht in `meldeTonsitzungAn()`:

```ts
navigator.audioSession.type = 'ambient';
```

Ohne sie stuft iOS eine Seite, die Ton abspielt, als `playback` ein und
**hält alles andere an** — man startet eine Partie, und die Musik im
Hintergrund ist weg. `ambient` heißt: Wir mischen uns unter, wir verdrängen
nichts.

Der Preis steht auch in den Einstellungen, weil man es sonst für kaputt hält:
**Am iPhone schaltet der Klingelschalter uns mit stumm.** Das ist die richtige
Seite des Tauschs.

Dazu kommt: Beim Wegschalten der Seite wird der AudioContext angehalten und
die Musik pausiert. Ein laufender Kontext hält auf Android den Tonfokus fest —
wer die Seite in den Hintergrund schiebt und weiterhört, soll uns nicht mehr
im Weg haben.

---

## Vibration — bewusst wieder ausgebaut

Es gab sie kurz, am 5. August, und sie ist am selben Tag wieder herausgeflogen.
Der Grund: **Android kann `navigator.vibrate()`, das iPhone nicht.** Safari
kennt die Schnittstelle schlicht nicht, weder am Handy noch am Rechner, und
es gibt keinen Ersatzweg. Ein Schalter, den die Hälfte der Beta-Geräte nur
abgeblendet zu sehen bekommt, ist eine Einstellung, die Fragen aufwirft statt
etwas einzustellen.

Wer sie zurückholen will, braucht drei Dinge: ein Feld `vibration` in
`Einstellungen`, ein `vibriere()` neben `spiele()`, und Aufrufe in
`tisch/klangtisch.ts` bei „am Zug" und „abgelehnt" — mehr wäre Zappeln.

### Kartrennen — selbst gerechnet

Das Kartrennen lädt keine einzige Datei: Motoren, Einzelklänge, Hintergrund
und die zehn Musikstücke (zwei je Welt) entstehen per WebAudio-Synthese in
`minispiele/kart/klang*.ts`, selbst komponiert. Es gibt also keine
Lizenzfrage und kein Gewicht im iOS-Bundle. Das gilt auch für Countdown,
Rundenansagen, Zielfanfaren und Hupen (seit dem 09.12.2026). Einzelheiten
stehen in `docs/KART-PLAN.md`, Abschnitt 12.

## Wo etwas dazukommt

**Ein neuer Klang:** Datei nach `public/klang/`, Zeile in `DATEIEN` in
`klang.ts`, Aufruf `spiele('name')` an der passenden Stelle. Klingt es an
beiden Tischen, gehört der Aufruf nach `tisch/klangtisch.ts` und nicht in
`Table.tsx` — sonst hat der Zauberer ihn nicht.

**Ein neues Paket:** Ordner `public/klang/<name>/` mit den Dateien, die es
ersetzt. Eintrag `klang('<name>', preis)` in `tischware.ts`, Name in
`PAKET_NAMEN` in `klang.ts`. Der Rest fällt auf den Grundsatz zurück.

**Ein neues Musikstück:** Datei `public/klang/musik-<name>.mp3`, Eintrag
`musik('<name>', preis)` in `tischware.ts`. Beim Überschreiten der Grenze oben
zuerst den Ablageort einrichten.

---

## Offen

- **Der Umzug der Musik steht als Nächstes an** — siehe die Grenze oben. Beim
  fünften Stück, nicht danach.
- **`sieg`, `niederlage`, `stufe`** einmal anhören und gegebenenfalls tauschen.
  In keinem Dateinamen steht, welcher Jingle nach Sieg klingt.
- **Klangpakete und Musik haben keine Grafik.** Im Shop steht deshalb ein
  Zeichen (♪ und ♫) statt eines Bildes — bewusst, nicht vergessen: Ein `<img>`
  auf eine Datei, die es nicht gibt, wäre ein weißer Kasten. Sobald
  `icon-klang.webp` und `icon-musik.webp` gemalt sind, ist es je eine Zeile in
  `GameSelect.tsx`.
- **Die Auswahl steht am Gerät, nicht am Konto.** Lautstärke ist eine
  Eigenschaft des Kopfhörers und des Raums; wer abends leise spielt, will
  morgens in der Bahn nicht dieselbe Zahl. Musikstück und Klangpaket stehen aus
  demselben Grund daneben — und weil beides nur zu hören und nie zu sehen ist,
  geht es keinen Mitspieler etwas an. **Gekauft** wird trotzdem am Server,
  sonst wäre der Kauf keiner. Wer das Gerät wechselt, behält den Besitz und
  wählt einmal neu.
- **Die Stücke sind keine echten Schleifen.** Sie laufen mit `loop` und setzen
  am Ende neu an; MP3 hat vorn und hinten etwas Stille vom Wandler, also ist
  die Naht hörbar. Bei einem Stück, das eine Minute läuft, fällt das selten
  auf — bei einem kurzen Motiv würde es. Wer das loswerden will, braucht
  entschlüsselte Puffer statt `<audio>` und zahlt es mit Arbeitsspeicher.

## Truhenklänge (27.10.2026)

`truhe-auf.mp3` und `muenzenregen.mp3` wurden mit dem verbundenen ElevenLabs-Konto
(Modell `eleven_text_to_sound_v2`) eigens für Brauweg erzeugt. Sie gehören nicht
zu den CC0-Paketen oben. Herkunft: Flow `CwbJGKD3QHA9TnrncRLN`; Öffnung
`U1fSbxRpeGQvOY88xQV0`, Münzen `a4TcDcyT3OzQPLQxLeGj`.
Originale: `brauweg-art/klang/truhen/`. Auslieferung: je 24 kB, 3,03 Sekunden,
Mono-MP3 nach dem vorhandenen Profil `sfx`. Öffnung beim Tipp mit 75 %,
Münzen nach 850 ms mit 60 % der eingestellten Lautstärke. Bei reduzierter
Bewegung beginnt der Münzklang nach 80 ms. Die vorhandene Stummschaltung
und Klangpaket-Rückfalllogik gelten weiter.

## Kampfklänge der Tafelrunde (03.12.2026)

Robin wollte mehr Klänge, und zwar am PC („Kriegen wir nicht mehr Klänge auf
meinem PC?"). Das Klangwerkzeug gibt es nur auf dem Mac. Gewandelt wurde
deshalb am Mood-XPS mit `ffmpeg` (winget, Gyan-Build 9.0.2). Eigene Zahlen
gibt es dabei nicht: Die Einstellungen sind das Profil `sfx` von oben,
nachgemessen an den vorhandenen Tönen (`kauf.mp3`, `stufe.mp3`,
`truhe-auf.mp3`).

- MP3, mono, 44,1 kHz, 64 kbit/s, ohne Metadaten.
- Zwei Durchgänge, Spitze auf −1 dBFS. Dekodiert landen die Dateien bei
  0 dB, genau wie die vom Mac: Das ist das Überschießen des MP3-Wandlers,
  vor dem der Abschnitt „Werkzeug" warnt.
- Stumme Dateien werden abgelehnt, und es gibt eine Warnung über 40 kB oder
  4 s. Keine der 16 Dateien kommt in die Nähe, zusammen sind es rund 60 kB.

| Kennung | Datei(en) | Quelle |
| --- | --- | --- |
| `kampf-hieb` | `kampf-hieb-1…3` | Impact `impactPunch_medium_000…002` |
| `kampf-fern` | `kampf-fern-1…3` | Impact `impactGeneric_light_000…002` |
| `kampf-schild` | `kampf-schild-1, -2` | Impact `impactPlate_heavy_000, 001` |
| `kampf-wucht` | `kampf-wucht-1, -2` | Impact `impactWood_heavy_000, 001` |
| `kampf-fall` | `kampf-fall-1, -2` | Impact `impactSoft_heavy_000, 001` |
| `kampf-klinge` | `kampf-klinge-1…3` | RPG `knifeSlice`, `knifeSlice2`, `chop` |
| `kampf-faehigkeit` | `kampf-faehigkeit` | RPG `drawKnife3` (von −11 dB angehoben) |

Abgespielt wird leise, nämlich mit 35 % für Treffer und 55 bis 60 % für
Fähigkeiten und Fallen, und gedrosselt: höchstens ein Kampfklang alle 90 ms,
und von dem, was gleichzeitig fällt, nur der wichtigste
(`minispiele/tafelrunde/neu/klaenge.ts`). Feuer, Blitz, Frost und Heilung
hat keins der beiden Pakete. Die stehen weiter auf der Bestellliste in
`docs/ASSETS-TAFELRUNDE-NEU.md` und klingen bis dahin mit dem allgemeinen
Fähigkeitston.

Originale (Ogg und Lizenztext): `brauweg-art/klang/tafelrunde-kampf/`.
