# Altersfreigabe: Apple und IARC (Google Play)

Stand 27.12.2026, für **Version 1.4**, gegen den Zweig `app-jugendfrei`
(`6d771bdc`) geprüft; was nicht mit dem 27.12. datiert ist, stammt aus der
Prüfung vom 24.12.2026. Jede Antwort ist aus dem Code begründet, nicht aus dem
Gefühl. Zuletzt beantwortet am 27.10.2026 für Version 1.0.

> **Entschieden (Tom, 27.12.2026): Die App bleibt jugendfrei, die Webseite ist
> ab 18.** Tom sagte „App 12 plus"; eine Stufe 12+ gibt es bei Apple nicht
> mehr, die passende heißt **13+**.
>
> - **Poker gibt es in den Apps nicht.** `FREIGABE` sagt dort `aus`, und `aus`
>   gilt auch hinter dem offenen Türchen 9 (`freigabeAuf`).
> - **Die Partykiste ist in den Apps spielbar**, aber fest ohne Trinkmodus und
>   nur mit harmlosen Texten (`APP_JUGENDFREI` in
>   `packages/server/src/games/registry.ts`). Der Server erzwingt das auf jedem
>   Weg an einen Tisch. Einen Schalter gibt es nicht mehr, auch nicht in
>   Railway: Lockern hieße, diese Antworten zu ändern.
> - **Die Webseite** behält Poker, Trinkmodus und derbe Texte und fragt beim
>   ersten Besuch „Bist du 18 oder älter?" (`packages/client/src/alter.ts`,
>   `Altersabfrage.tsx`). In der App erscheint die Frage nicht.
>
> **Diese Antworten sind anders als am 27.10.2026:**
>
> | Frage | 27.10.2026 | jetzt | Auslöser |
> | --- | --- | --- | --- |
> | Apple: Cartoon or Fantasy Violence | Keine | **Häufig** | Tafelrunde, BroTanks, Brosiedler |
> | Apple: Guns or Other Weapons | Keine | **Häufig** | dieselben |
> | Apple: Contests | Keine | **Häufig** | Ranglisten, BroweGGames-Cup |
> | Apple: Loot Boxes | Nein | **Ja** (vorsichtig) | Kisten-Rework |
> | IARC: Gewalt | Nein | **Ja**, Fantasie, ohne Blut | wie oben |
>
> Gleich geblieben, aber mit neuer Begründung: Simulated Gambling „Keine"
> (Poker ist in der App ganz weg), Alkohol „Selten" (dazu kommt Brosiedler; die
> Partykiste läuft ohne Trinkmodus) und Nutzerinhalte „Ja" (dazu kommen
> Mememory-Bilder).
>
> **Erwartete Stufe: Apple 13+** (siehe „Ergebnis Apple").

> **Reihenfolge: Die Partykiste öffnet in der Produktion erst mit App 1.4.**
> Heute hat sie dort kein Türchen. Version 1.3, die auf den Geräten liegt,
> zeigt den Trinkmodus-Schalter und die Härtestufen noch, und Poker ist in ihr
> hinter Türchen 9 offen. Türchen 24 (`partykiste` in `UMFANG_KALENDER`)
> deshalb erst eintragen, wenn 1.4 im Store freigegeben und der Server mit
> `APP_JUGENDFREI` in der Produktion ist. Umgekehrt gelten die Antworten hier
> nur für diesen Stand: **Solange der Server der Produktion Poker in der App
> noch anbietet, wäre „Keine" bei Simulated Gambling falsch.**
>
> **Vor dem Ausfüllen** in den Railway-Logs der Produktion die Startzeilen
> `Umfang (…)` und `Kalender (…)` lesen: Sie sagen, was die App wirklich
> anbietet. Grundlage hier ist der Produktionswert aus
> `docs/release/2026-12-07-update.md`.

**Entschieden (Robin, 27.10.2026), unverändert:** Die Stufe kommt aus dem
Fragebogen, nicht pauschal 18+, und die Clanwort-Wahl bleibt, wie sie ist.
Konten gibt es erst **ab 18** (`MIN_AGE` in `packages/server/src/birthday.ts`).
Siehe „Freigabe und Mindestalter" unten.

Die Antworten müssen **neu gegeben werden**, sobald sich eine Grundlage
ändert: Ein weiteres Spiel wechselt in der App auf `spielbar` **oder bekommt
ein Türchen**, Poker kommt in den Apps zurück, `APP_JUGENDFREI` wird gelockert
(Trinkmodus oder schärfere Texte), Clan-Chat oder Profilbild-Upload gehen in der App an, Edelsteine
oder Käufe kommen in die App.

---

## Welche Spiele zählen

`FREIGABE` (`packages/server/src/games/registry.ts`) allein reicht als Antwort
**nicht**. Ein Spiel kommt auf vier Wegen in die App:

1. **`FREIGABE` „spielbar" und im `UMFANG`.** Spielbar sind Doppelkopf, Skat,
   Zauberer, Cambio, Filler („Farbduell"), Tafelrunde, Golf, BroChess,
   BroBluff, DreckBro, Bauernskat, Mau-Mau, Schwimmen, Würfelglanz,
   Pinguin-Kegeln und seit dem 27.12.2026 die Partykiste (jugendfrei).
2. **Ein offenes Türchen in `UMFANG_KALENDER`.** Es macht ein Spiel in der App
   spielbar, **auch wenn `FREIGABE` „Bald" sagt** und `UMFANG` es nicht nennt
   (`freigabeAuf`). So kommen laut Release-Datei **Mememory (11) und Eiland
   (16)** in die App. **`aus` hebt ein Türchen nicht auf:** Poker (Türchen 9)
   bleibt deshalb draußen, obwohl die Tür offen steht. Nach dem 31.12.2026 bleiben alle Türchen
   offen, solange die Variable steht (`kalenderTag` in `kalender.ts`).
3. **Funktionen im `UMFANG`:** Browort, Clanwort, Kartenmanufaktur, Lernpfad,
   Brosiedler (Türchen 17).
4. **Ohne jede Sperre außer dem Kalender:** Bro Ice Clash und BroTanks Online
   (Türchen 10), dazu BroRemote mit Bro Building Battle und BroTanks (Türchen
   20). Sie stehen weder in `FREIGABE` noch im `UMFANG`; **ohne Kalender sind
   sie in der App immer da** (`imKalender` in `packages/client/src/umfang.ts`).

Nicht in der App: Runner/Pro-Subway und Flying Bro (`!inApp` in
`SpieleNeu.tsx`), Göttingen Raid und Battle Royale (die App-Bündel lassen
`raid/` weg), Werwolf und seit dem 27.12.2026 Poker (beide `aus`).

### Die neuen Spiele, je ein Satz

| Spiel | Was für den Fragebogen zählt | Fundstelle |
| --- | --- | --- |
| Zauberer | Stichansage mit Zauberkarten; keine Einsätze, kein Kampf. | `game-wizard/src/ruleset.ts` („Bewusst NICHT enthalten: Einsatz, Topf, Preise") |
| Cambio | Karten merken und tauschen um Punkte; nichts Einschlägiges. | `game-cambio/src/ruleset.ts` (derselbe Satz) |
| Tafelrunde | **Kampf in jeder Runde:** niedliche Tierfiguren mit Schwert, Axt, Speer und Bogen treffen sich und fallen um, auch „Untote" und „Meuchler"; kein Blut. | `game-tafelrunde/src/kampf.ts`, `client/src/i18n/de/tafelrunde.ts`, Figuren in `client/public/tafelrunde/neu/figuren/` |
| Golf | Im Fun-Modus stößt eine „Bombe" Bälle weg, ein Eisblock hält einen auf; getroffen werden nur Bälle. | `client/src/minispiele/golf/stoerschlag.ts`, `faehigkeit.ts` |
| BroBluff | Karten verdeckt legen und anzweifeln, drei Fehler = raus; Bluffen **ohne** Einsatz. Die Kulisse ist eine Taverne mit Fässern, niemand trinkt. | `game-brobluff/src/index.ts`, `client/public/brobluff/tisch.webp` |
| DreckBro | Pinguine mit Schlamm einsauen; Schneebälle und Eisblitz treffen Pinguine und Iglus nur als Kartentext, kein Fäkalhumor. | `KARTE` in `client/src/minispiele/dreckbro/Brett.tsx` |
| Bauernskat | Skat zu zweit um Punkte; nichts Einschlägiges. | `game-bauernskat/src/partie.ts` |
| Mau-Mau | Kartenablegen, wahlweise um Punkte; nichts Einschlägiges. | `client/src/minispiele/maumau/Regelwerk.tsx` |
| Schwimmen | Karten tauschen, „Leben" als Zähler; kein Einsatz. | `client/src/minispiele/schwimmen/Regelwerk.tsx` |
| Würfelglanz | Fünf Würfel, 13 Wertungsfelder; Zufall, aber **kein Einsatz und kein Gewinn**. | `KATEGORIEN` in `game-wuerfelglanz/src/index.ts` |
| Pinguin-Kegeln | Bowling, die Kegel sind Pinguine und fallen um; Sport, kein Kampf. | `docs/KEGELN.md`, `client/public/kegeln/kachel.webp` |
| **Partykiste** (nur jugendfrei) | Partyspiel für 4 bis 12 Leute im selben Raum: Quiz, Schätzen, Wer würde eher, Wahrheit oder Pflicht. In der App zählen **Strafpunkte statt Schlucke**, und es kommen nur Texte der Stufe „harmlos". Einige Minispiele heißen nach Trinkspielen („Königsbecher", „Bus fahren"), getrunken wird dort nicht. | `APP_JUGENDFREI` in `server/src/games/registry.ts`, Texte in `game-partykiste/src/inhalte/` |
| Mememory (Türchen 11) | Memory mit Tier- und Meme-Bildern; Spieler reichen **eigene Bilder** ein, die Aufsicht gibt sie vorher frei. | `game-mememory/src/motive.ts`, `packages/server/src/memes.ts` |
| Eiland (Türchen 16) | Felder per Gebot aus Kacheln erobern; abstrakt, keine Figuren, keine Waffen. | `game-eiland/src/partie.ts` |
| Bro Ice Clash (Türchen 10) | Pinguine schubsen sich von der Scholle, auch mit Schneebällen. | `packages/server/src/realtime/ice-kern.ts` |
| **BroTanks** (Türchen 10 und 20) | **Panzer beschießen sich** mit elf Waffen (Polterfass, Meißelbolzen …), 100 Lebenspunkte, Explosionen; Comic, kein Blut. | `WAFFEN` in `broremote-kern/src/tanks/regeln.ts` |
| Bro Building Battle (Türchen 20) | Türme bauen und den Gegner stören; kein Kampf. | `building-kern/src/index.ts` |
| **Brosiedler** (Türchen 17) | Aufbauspiel mit **Bier, Wein und Wirtshaus** als Waren und Gebäuden; Kriegsschiffe und Piraten, im Startmenü abschaltbar, Vorgabe **an**. | `client/src/i18n/de/brosiedler.ts`, `kampf` in `minispiele/brosiedler/oberflaeche/Startmenue.tsx` |

(Pfade ohne Vorsatz liegen unter `packages/`, `client/…` ist
`packages/client/…`.)

### Was noch dazukommen kann

Eine Zeile in `FREIGABE`, ein Türchen oder eine Kennung im `UMFANG` genügt,
ohne neuen App-Build. Vorher diese Antworten prüfen:

| Spiel | Heute | Wenn es in die App kommt |
| --- | --- | --- |
| **Poker** | `aus`, auch hinter Türchen 9 | Simulated Gambling **Häufig → 18+** (Blinds, Pot um BroJetons, Blackjack-Variante; `game-easypoker/src/regeln.ts`) |
| **Partykiste mit Trinkmodus** oder schärferen Texten | durch `APP_JUGENDFREI` gesperrt | Alkohol/Drogen **Häufig → 18+**; Derbes und Anzügliches (Stufen „pikant" und „derb") neu beantworten |
| Feldherr | „Bald" | Gewalt und Waffen bleiben „Häufig" |
| BroLegends | „Bald" | wie Feldherr (Kills, Türme, Monster; `docs/BROLEGENDS.md`) |
| Kartrennen | „Bald" | wie Feldherr, milder (Fischrakete, Quallenbombe; `minispiele/kart/items.ts`) |
| BroCooked | „Bald" | keine Änderung |
| Schuhkarton | nur staging, im Client **ohne** App-Sperre | Horror/Fear neu ansehen: Ein Alien fängt Menschen (`docs/SCHUHKARTON.md`) |

---

## Apple — der Fragebogen seit 2025

Stufen **4+, 9+, 13+, 16+, 18+**. Inhaltsfragen: **Keine / Selten / Häufig**,
Glücksspiel und Lootboxen Ja/Nein. Die Stufe rechnet Apple aus.

Quellen (abgerufen 23.09.2026, die erste noch einmal am 24.12.2026):
[Age ratings values and definitions](https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions) ·
[Set an app age rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating) ·
[Ankündigung 24.07.2025](https://developer.apple.com/news/?id=ks775ehf) ·
[Social-Media-Fragen](https://developer.apple.com/news/?id=tlur8uvi)

### In-App Controls

| Frage | Antwort | Warum |
| --- | --- | --- |
| Parental Controls | **Nein** | Es gibt keine Elternfunktion. |
| Age Assurance | **Nein** | Das Geburtsdatum ist eine Selbstangabe (Pflicht ab 18 für Konten, `MIN_AGE`), Gäste geben keins an. Keine Altersprüfung im Sinne der Frage. Die Abfrage „Bist du 18 oder älter?" gibt es nur auf der Webseite (`alterOffen` in `packages/client/src/alter.ts`). |

### Capabilities

| Frage | Antwort | Warum |
| --- | --- | --- |
| Unrestricted Web Access | **Nein** | Die Hülle zeigt nur den gebündelten Client; Impressum und Datenschutz öffnen als Blatt (`docs/APPSTORE.md`). |
| User-Generated Content | **Ja** | Anzeigenamen, Clan-Name und -Motto, Figurbemalung, auf der Webseite hochgeladene Profilbilder erscheinen auch in der App; **neu:** in Mememory eingereichte Bilder kommen nach Freigabe durch die Aufsicht zu allen (`einreichen` in `packages/server/src/memes.ts`); im Clanwort wählt ein Mitglied das Wort (nur aus der Wortliste, `ERLAUBT` in `packages/server/src/browort/woerter.ts`). Namen laufen durch einen Filter (`anstand.ts`), Melden und Blockieren gibt es (`packages/server/src/http/melden-routen.ts`). |
| Social Media | **Nein** | Kein Feed, nichts wird weiterverbreitet oder kommentiert. |
| Messaging and Chat | **Nein**, solange `clanchat` nicht im `UMFANG` der Produktion steht | Am Tisch nur vorgefertigte Zurufe (`emotes.ts`). **Achtung, geändert:** Der Clan-Chat hängt in der App seit dem 05.12.2026 nur noch am `UMFANG` (`mitChat = imUmfang('clanchat')` in `packages/client/src/screens/Clan.tsx`); die frühere Sperre `!inApp` ist weg. Die Zeile in `docs/APP-RELEASE.md` nennt `clanchat` nicht. **Steht es in der Startzeile `Umfang (…)`: Ja.** |
| Advertising | **Nein** | Kein Werbe-SDK, keine Werbung. |

### Mature Themes

| Frage | Antwort | Warum |
| --- | --- | --- |
| Profanity or Crude Humor | **Keine** | Suche nach derben Wörtern in allen deutschen Texten (`packages/client/src/i18n/de`, ohne Partykiste), Zurufen und Mememory-Motiven am 24.12.2026: kein Fund. Partykiste am 27.12.2026: In den harmlosen Texten steht nichts Derbes, das Härteste ist „Arschbombe" als Sprung ins Schwimmbad. „Pikant" und „derb" gibt der Server in der App nicht heraus. DreckBro ist Schlamm, kein Fäkalhumor. Die Browort-Lösungen sind „ohne Anstößiges" ausgewählt (`LOESUNGEN`). |
| Horror/Fear Themes | **Keine** | Tafelrunde hat „Untote" (Grabfürstin, Knochenspäher): niedliche Figuren, nichts davon soll Angst machen, und das verlangt Apples Definition. |
| Alcohol, Tobacco, or Drug Use or References | **Selten** | Zwei Quellen, die Partykiste ist keine häufige dazu. **Clanwort:** Das ausgeloste Mitglied wählt ein Wort aus `ERLAUBT` = `LOESUNGEN` + `NUR_ERLAUBT` (`clanwortWaehlen` → `pruefeWort` in `packages/server/src/browort/dienst.ts`), wählbar sind u. a. BIERE, BOWLE, WEINE, DROGE, und alle im Clan sehen es (Robin 27.10.2026: bleibt so). **Brosiedler (neu):** Bier und Wein sind Waren, dazu Brauerei, Kelterei und Wirtshaus (`packages/client/src/i18n/de/brosiedler.ts`); gebraut und gehandelt wird, betrunken ist niemand. Die Clanwort-Wahl auf `LOESUNGEN` zu beschränken, brächte deshalb allein kein „Keine" mehr. **Partykiste (27.12.2026):** In der App ohne Trinkmodus und ohne Schalter dafür, gezählt werden Strafpunkte, die Kategorie heißt „Partyspiele". Texte über Alkohol und Rausch stehen seit dem 27.12.2026 auf Stufe „pikant" und kommen in der App nicht vor. Übrig bleiben Spielnamen wie „Königsbecher" und vereinzelte Nebensätze (Wein als falsche Antwort bei den Heiligen Drei Königen). Das trägt „Selten", nicht „Häufig". **Kommt der Trinkmodus in die App: Häufig → 18+.** |

### Medical or Wellness

| Frage | Antwort | Warum |
| --- | --- | --- |
| Medical or Treatment Information | **Keine** | |
| Health or Wellness Topics | **Keine** | |

### Sexuality or Nudity

| Frage | Antwort | Warum |
| --- | --- | --- |
| Mature or Suggestive Themes | **Keine** | Die anzüglichen Partykiste-Texte („pikant", „derb") gibt der Server in der App nicht heraus (`haerteMax: 1`), auch nicht in der Eskalation, für die dieselbe Obergrenze gilt. Unter den harmlosen kommt höchstens das Wort „Flirten" in zwei, drei Quizfragen vor. |
| Sexual Content or Nudity | **Keine** | |
| Graphic Sexual Content and Nudity | **Keine** | |

### Violence

| Frage | Antwort | Warum |
| --- | --- | --- |
| Cartoon or Fantasy Violence | **Häufig** (war: Keine) | Tafelrunde besteht aus Kämpfen, BroTanks aus Beschuss, Brosiedler hat Seegefechte und Piraten, in Bro Ice Clash schubsen sich Pinguine ins Wasser. „Selten" ließe sich vertreten, weil es wenige von vielen Spielen sind; wer aber eines davon spielt, sieht nichts anderes. Deshalb vorsichtig „Häufig". |
| Realistic Violence | **Keine** | Nur Comicfiguren. Besiegte fallen um oder verschwinden, kein Blut. |
| Prolonged Graphic or Sadistic Realistic Violence | **Keine** | |
| Guns or Other Weapons | **Häufig** (war: Keine) | Apple zählt jede Darstellung, ausdrücklich auch Schwerter. Tafelrunde: Schwert, Axt, Speer, Bogen; BroTanks: Panzer und elf Waffen zur Auswahl (`WAFFEN`); Brosiedler: Kriegsschiffe. Vorsichtig „Häufig", Begründung wie eine Zeile höher. |

### Chance-Based Activities

| Frage | Antwort | Warum |
| --- | --- | --- |
| Gambling (Echtgeld) | **Nein** | Keine Einsätze, keine Käufe in der App. |
| Simulated Gambling | **Keine** | Poker um BroJetons war das einzige Spiel mit Einsatz, und das gibt es in den Apps seit dem 27.12.2026 nicht mehr: `FREIGABE` sagt `aus`, das gilt auch hinter Türchen 9, bei der Suche, beim Beitritt per Code und in Gruppen (`plattformErlaubt`). `easypoker` darf deshalb in `UMFANG_KALENDER` stehen bleiben, die Webseite braucht es dort. BroBluff, Würfelglanz, Schwimmen und die übrigen Karten- und Würfelspiele kennen keinen Einsatz. |
| Contests | **Häufig** (war: Keine) | Die alte Begründung „ohne Preise" trägt nicht: Apple meint jeden Wettbewerb um Ranglisten, Belohnungen oder eigene Ziele. Trophäen und Ranglisten gibt es ständig, dazu den BroweGGames-Cup (Neujahrscup, 1.–7.1.2027, `packages/server/src/cup.ts`). Geld- oder Sachpreise gibt es nicht. |
| Loot Boxes | **Ja**, vorsichtig (war: Nein) | `packages/server/src/kisten.ts` nennt Kauf-Kisten gegen Edelsteine selbst „Lootboxen". In der App sind sie ausgeblendet (`mitEdelsteinen()` in `packages/client/src/laufzeit.ts`), und Edelsteine gibt es nur erspielt; „Nein" ließe sich deshalb vertreten. Der Server weist seit dem 24.12.2026 jeden Weg, der Edelsteine ausgibt, aus der App ab (`nurMuenzenInApp`), auch `/api/kisten/kauf/:art` und die Kauftruhen; geprüft in `packages/server/test/edelsteine-app.test.ts`. Bei „Ja" bleibt es trotzdem, aus Vorsicht. „Ja" ergibt 9+ und ändert die Stufe hier nicht. Die Chancen stehen an der Kiste (`ChancenBlatt.tsx`). |

### Ergebnis Apple: **13+** erwartet

Abgelesen aus Apples Tabelle (Quelle oben, 24.12.2026), nicht geschätzt:

- **13+:** „Frequent cartoon or fantasy violence", „Frequent guns or other
  weapons", „Frequent contests" und „Infrequent alcohol, tobacco, or drug use
  or references" stehen alle bei 13+. Wer Gewalt, Waffen und Wettbewerbe nur
  mit „Selten" beantwortet, landet wegen des Alkoholbezugs trotzdem bei 13+.
- „Loot Boxes" steht bei 9+.
- **Was 18+ ergäbe, ist aus der App heraus:** „Frequent simulated gambling"
  (Poker) und häufige Alkoholbezüge (Partykiste mit Trinkmodus).

**Warum 13+ und nicht 12+:** Apple hat die Stufen 12+ und 17+ im Jahr 2025
abgeschafft; es gibt 4+, 9+, 13+, 16+ und 18+. Version 1.3 steht im Store noch
mit der alten Angabe 12+. Mit den neuen Antworten wird daraus 13+, das ist die
Stufe, die Toms „12 plus" entspricht.

Die gültige Stufe rechnet Apple beim Ausfüllen aus.

---

## Freigabe und Mindestalter

Die Store-Stufe und die Altersgrenze der Konten sind zwei Dinge:

- **Store-Stufe** sagt, was die Inhalte vertragen. Stand 27.12.2026: 13+.
- **`MIN_AGE = 18`** sagt, wer ein Konto anlegen darf. Gäste spielen ohne
  Altersangabe.
- **Die Altersabfrage der Webseite** (seit dem 27.12.2026) sagt, wer die
  Webseite sieht: ab 18, weil es dort Poker und den Trinkmodus gibt. Sie ist
  eine Selbstauskunft. Gemerkt wird nur das Ja, und nur im Browser; der Server
  erfährt die Antwort nicht. Impressum und Datenschutz bleiben ohne Antwort
  erreichbar.

**Entschieden (Robin, 27.10.2026):** Stufe nach dem Fragebogen, nicht manuell
18+. `MIN_AGE` bleibt 18 als Hausregel (Weg 2). Die drei Wege, wie sie zur Wahl
standen:

1. **18 bleibt, Stufe manuell auf 18+ setzen.** Apple bietet beim Ausfüllen
   an, die Stufe höher zu setzen. Konsistent mit `MIN_AGE`, Datenschutz und
   der Webseite (dort gibt es die Partykiste). Kostet Reichweite.
2. **18 bleibt, Stufe 4+/9+.** Inhaltlich richtig, die Altersgrenze bleibt
   eine Hausregel. Prüfer fragen selten danach.
3. **`MIN_AGE` auf 16 senken** (DSGVO-Einwilligungsalter in Deutschland),
   Stufe 4+/9+. Braucht eine Änderung an `birthday.ts`, Texten und
   Datenschutzerklärung — und die Webseite hat die Partykiste mit Trinkmodus.

Der frühere Vorschlag war Weg 1; gewählt ist Weg 2.

**Stand 24.12.2026:** Die Stufenangaben in den drei Wegen (4+/9+) stammen aus
dem Oktober. Die Entscheidung selbst gilt weiter: Stufe nach dem Fragebogen.
Die damals offene Frage, ob Poker in der App bleibt und sie damit 18+ wird, hat
Tom am 27.12.2026 entschieden: Poker geht aus der App, die App bleibt
jugendfrei. `MIN_AGE` ist davon nicht berührt und bleibt 18: Wer jünger ist,
spielt in der App als Gast.

---

## IARC (Google Play „Inhaltsbewertung")

Play Console → *Richtlinien → App-Inhalte → Einstufung*, Kategorie **Spiel**.
Gilt erst, wenn die Android-App eingereicht wird. Quellen:
[Play-Hilfe Einstufung](https://support.google.com/googleplay/android-developer/answer/188189),
[USK im IARC-System](https://usk.de/fuer-unternehmen/spiele-und-apps-pruefen-lassen/spiele-und-apps-im-iarc-system/).

| Thema | Antwort | Warum |
| --- | --- | --- |
| Gewalt | **Ja**: Fantasie/Comic, kein Blut, keine realistischen Menschen als Opfer (war: Nein) | Tafelrunde, BroTanks, Brosiedler (siehe Apple oben). Fragt das Formular nach der Häufigkeit: häufig. |
| Angst, Horror | **Nein** | niedliche „Untote" in Tafelrunde, siehe Apple oben |
| Sexualität / Nacktheit | **Nein** | Partykiste nur mit harmlosen Texten |
| Glücksspiel | **Nein** | Poker ist in den Apps `aus`, auch auf Android und hinter Türchen 9; kein anderes Spiel kennt einen Einsatz |
| Sprache: Schimpfwörter | **Nein** | |
| Derber Humor | **Nein** | |
| Alkohol, Tabak, Drogen | **Ja, nur Erwähnung** | Clanwort (BIERE, DROGE wählbar) und Brosiedler (Bier, Wein, Wirtshaus als Waren und Gebäude); kein Konsum. Die Partykiste läuft in der App ohne Trinkmodus und ohne Texte über Alkohol. |
| Nutzer interagieren / tauschen Inhalte aus | **Ja** | Mehrspieler mit Fremden, sichtbare Namen, Clans. Kein Chat, solange `clanchat` nicht im `UMFANG` steht (siehe Apple oben). |
| Teilt den Standort | **Nein** | |
| Digitale Käufe | **Nein** | Kein Echtgeld in der App. Fragt das Formular nach zufälligen Inhalten gegen Geld: Nein, Kisten gibt es nur erspielt oder gegen erspielte Edelsteine. |
| Werbung | **Nein** | |
| Uneingeschränkter Internetzugang | **Nein** | |

### Ergebnis IARC: steht nach dem Absenden fest, Hinweis „Nutzerinteraktion"

Aus den Quellen hier folgt keine Stufe. Die frühere Erwartung „USK 0 / PEGI 3"
gilt mit den Kampfspielen nicht mehr.

Die tatsächliche Stufe steht erst nach dem Absenden fest und wird hier
nachgetragen (CHECKLISTE).

### Zielgruppe bei Play (App-Inhalte → Zielgruppe)

Hängt an der Entscheidung oben. Mit `MIN_AGE = 18`: **nur „18 und älter"**
ankreuzen — dann greifen die Familienrichtlinien nicht. Wer jüngere
Zielgruppen ankreuzt, muss die Familienrichtlinien erfüllen.
