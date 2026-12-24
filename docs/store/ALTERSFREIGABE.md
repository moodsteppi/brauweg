# Altersfreigabe: Apple und IARC (Google Play)

Stand 24.12.2026, gegen `staging` (`5e451a48`) geprüft. Jede Antwort ist aus
dem Code begründet, nicht aus dem Gefühl. Zuletzt beantwortet am 27.10.2026
für Version 1.0.

> **Was sich seit dem 27.10.2026 geändert hat — diese Antworten sind anders:**
>
> | Frage | 27.10.2026 | jetzt | Auslöser |
> | --- | --- | --- | --- |
> | Apple: Simulated Gambling | Keine | **Häufig**, solange Poker in der App offen ist, sonst Keine | Poker, Türchen 9 |
> | Apple: Cartoon or Fantasy Violence | Keine | **Häufig** | Tafelrunde, BroTanks, Brosiedler |
> | Apple: Guns or Other Weapons | Keine | **Häufig** | dieselben |
> | Apple: Contests | Keine | **Häufig** | Ranglisten, BroweGGames-Cup |
> | Apple: Loot Boxes | Nein | **Ja** (vorsichtig) | Kisten-Rework |
> | IARC: Gewalt | Nein | **Ja**, Fantasie, ohne Blut | wie oben |
> | IARC: Glücksspiel | Nein | **Ja, simuliert**, solange Poker offen ist | Poker |
>
> Gleich geblieben, aber mit neuer Begründung: Alkohol „Selten" (dazu kommt
> Brosiedler) und Nutzerinhalte „Ja" (dazu kommen Mememory-Bilder).
>
> **Folge:** Mit Poker 18+, ohne Poker 13+ (Apple, siehe „Ergebnis Apple").
> **Vor dem Ausfüllen** in den Railway-Logs der Produktion die Startzeilen
> `Umfang (…)` und `Kalender (…)` lesen: Sie sagen, was die App wirklich
> anbietet. Beim Schreiben waren sie nicht einsehbar; Grundlage ist der
> Produktionswert aus `docs/release/2026-12-07-update.md`.

**Entschieden (Robin, 27.10.2026), unverändert:** Die Stufe kommt aus dem
Fragebogen, nicht pauschal 18+, und die Clanwort-Wahl bleibt, wie sie ist.
Konten gibt es erst **ab 18** (`MIN_AGE` in `packages/server/src/birthday.ts`).
Siehe „Freigabe und Mindestalter" unten.

Die Antworten müssen **neu gegeben werden**, sobald sich eine Grundlage
ändert: Ein weiteres Spiel wechselt in der App auf `spielbar` **oder bekommt
ein Türchen**, Poker kommt dazu oder fällt weg, die Partykiste öffnet
(Alkohol), Clan-Chat oder Profilbild-Upload gehen in der App an, Edelsteine
oder Käufe kommen in die App.

---

## Welche Spiele zählen

`FREIGABE` (`packages/server/src/games/registry.ts`) allein reicht als Antwort
**nicht**. Ein Spiel kommt auf vier Wegen in die App:

1. **`FREIGABE` „spielbar" und im `UMFANG`.** Spielbar sind Doppelkopf, Skat,
   Zauberer, Cambio, Filler („Farbduell"), Tafelrunde, Golf, BroChess,
   BroBluff, DreckBro, Bauernskat, Mau-Mau, Schwimmen, Würfelglanz und
   Pinguin-Kegeln.
2. **Ein offenes Türchen in `UMFANG_KALENDER`.** Es macht ein Spiel in der App
   spielbar, **auch wenn `FREIGABE` „Bald" sagt** und `UMFANG` es nicht nennt
   (`freigabeAuf`). So kommen laut Release-Datei **Poker (9), Mememory (11)
   und Eiland (16)** in die App. Nach dem 31.12.2026 bleiben alle Türchen
   offen, solange die Variable steht (`kalenderTag` in `kalender.ts`).
3. **Funktionen im `UMFANG`:** Browort, Clanwort, Kartenmanufaktur, Lernpfad,
   Brosiedler (Türchen 17).
4. **Ohne jede Sperre außer dem Kalender:** Bro Ice Clash und BroTanks Online
   (Türchen 10), dazu BroRemote mit Bro Building Battle und BroTanks (Türchen
   20). Sie stehen weder in `FREIGABE` noch im `UMFANG`; **ohne Kalender sind
   sie in der App immer da** (`imKalender` in `packages/client/src/umfang.ts`).

Nicht in der App: Runner/Pro-Subway und Flying Bro (`!inApp` in
`SpieleNeu.tsx`), Göttingen Raid und Battle Royale (die App-Bündel lassen
`raid/` weg), Werwolf (`aus`).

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
| **Poker** (Türchen 9) | **Simuliertes Glücksspiel:** Blinds, Bet, Raise, Pot um BroJetons (für Münzen im Shop), dazu Blackjack-Poker; kein Echtgeld. | `game-easypoker/src/regeln.ts`, `blackjack.ts`, `client/src/i18n/de/poker.ts` |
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
| **Partykiste** | „Bald"; Türchen 24 nur auf staging, in der Produktion bewusst nicht | Alkohol/Drogen **Häufig → 18+**; Derbes und Anzügliches (Stufen „pikant" und „derb") neu beantworten |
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
| Age Assurance | **Nein** | Das Geburtsdatum ist eine Selbstangabe (Pflicht ab 18 für Konten, `MIN_AGE`), Gäste geben keins an. Keine Altersprüfung im Sinne der Frage. |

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
| Profanity or Crude Humor | **Keine** | Suche nach derben Wörtern in allen deutschen Texten (`packages/client/src/i18n/de`, ohne Partykiste), Zurufen und Mememory-Motiven am 24.12.2026: kein Fund. DreckBro ist Schlamm, kein Fäkalhumor. Die Browort-Lösungen sind „ohne Anstößiges" ausgewählt (`LOESUNGEN`). |
| Horror/Fear Themes | **Keine** | Tafelrunde hat „Untote" (Grabfürstin, Knochenspäher), Poker einen „Geisterbro": niedliche Figuren, nichts davon soll Angst machen, und das verlangt Apples Definition. |
| Alcohol, Tobacco, or Drug Use or References | **Selten** | Zwei Quellen. **Clanwort:** Das ausgeloste Mitglied wählt ein Wort aus `ERLAUBT` = `LOESUNGEN` + `NUR_ERLAUBT` (`clanwortWaehlen` → `pruefeWort` in `packages/server/src/browort/dienst.ts`), wählbar sind u. a. BIERE, BOWLE, WEINE, DROGE, und alle im Clan sehen es (Robin 27.10.2026: bleibt so). **Brosiedler (neu):** Bier und Wein sind Waren, dazu Brauerei, Kelterei und Wirtshaus (`packages/client/src/i18n/de/brosiedler.ts`); gebraut und gehandelt wird, betrunken ist niemand. Die Clanwort-Wahl auf `LOESUNGEN` zu beschränken, brächte deshalb allein kein „Keine" mehr. **Öffnet die Partykiste: Häufig → 18+.** |

### Medical or Wellness

| Frage | Antwort | Warum |
| --- | --- | --- |
| Medical or Treatment Information | **Keine** | |
| Health or Wellness Topics | **Keine** | |

### Sexuality or Nudity

| Frage | Antwort | Warum |
| --- | --- | --- |
| Mature or Suggestive Themes | **Keine** | Die anzüglichen Partykiste-Inhalte sind in der App nicht erreichbar. |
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
| Simulated Gambling | **Häufig**, solange Poker in der App offen ist (war: Keine) | Poker um BroJetons, mit Blinds, Pot und Blackjack-Variante. `FREIGABE` sagt „Bald", das offene Türchen 9 hebt das auf. **Ohne Poker: Keine** — BroBluff, Würfelglanz, Schwimmen und die übrigen Karten- und Würfelspiele kennen keinen Einsatz. Poker ist erst wieder draußen, wenn `easypoker` aus `UMFANG_KALENDER` genommen ist; in `FREIGABE` steht es schon auf „Bald". |
| Contests | **Häufig** (war: Keine) | Die alte Begründung „ohne Preise" trägt nicht: Apple meint jeden Wettbewerb um Ranglisten, Belohnungen oder eigene Ziele. Trophäen und Ranglisten gibt es ständig, dazu den BroweGGames-Cup (24.–31.12.2026, `packages/server/src/cup.ts`). Geld- oder Sachpreise gibt es nicht. |
| Loot Boxes | **Ja**, vorsichtig (war: Nein) | `packages/server/src/kisten.ts` nennt Kauf-Kisten gegen Edelsteine selbst „Lootboxen". In der App sind sie ausgeblendet (`mitEdelsteinen()` in `packages/client/src/laufzeit.ts`), und Edelsteine gibt es nur erspielt; „Nein" ließe sich deshalb vertreten. Der Server weist seit dem 24.12.2026 jeden Weg, der Edelsteine ausgibt, aus der App ab (`nurMuenzenInApp`), auch `/api/kisten/kauf/:art` und die Kauftruhen; geprüft in `packages/server/test/edelsteine-app.test.ts`. Bei „Ja" bleibt es trotzdem, aus Vorsicht. „Ja" ergibt 9+ und ändert die Stufe hier nicht. Die Chancen stehen an der Kiste (`ChancenBlatt.tsx`). |

### Ergebnis Apple: **18+ mit Poker, 13+ ohne**

Abgelesen aus Apples Tabelle (Quelle oben, 24.12.2026), nicht geschätzt:

- **18+:** „Frequent simulated gambling" steht dort bei 18+.
- **13+ ohne Poker:** „Frequent cartoon or fantasy violence", „Frequent guns
  or other weapons", „Frequent contests" und „Infrequent alcohol, tobacco, or
  drug use or references" stehen alle bei 13+. Wer Gewalt, Waffen und
  Wettbewerbe nur mit „Selten" beantwortet, landet wegen des Alkoholbezugs
  trotzdem bei 13+.
- „Loot Boxes" steht bei 9+.

Die gültige Stufe rechnet Apple beim Ausfüllen aus.

---

## Freigabe und Mindestalter

Die Store-Stufe und die Altersgrenze der Konten sind zwei Dinge:

- **Store-Stufe** sagt, was die Inhalte vertragen. Stand
  24.12.2026: 18+ mit Poker, 13+ ohne (oben).
- **`MIN_AGE = 18`** sagt, wer ein Konto anlegen darf. Gäste spielen ohne
  Altersangabe.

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
Ob Poker in der App bleibt und die App damit 18+ wird, ist eine neue Frage und
hier nicht entschieden.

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
| Sexualität / Nacktheit | **Nein** | |
| Glücksspiel | **Ja, simuliert**, solange Poker in der App offen ist, sonst **Nein** (war: Nein) | Poker um BroJetons, kein Echtgeld, keine Auszahlung |
| Sprache: Schimpfwörter | **Nein** | |
| Derber Humor | **Nein** | |
| Alkohol, Tabak, Drogen | **Ja, nur Erwähnung** | Clanwort (BIERE, DROGE wählbar) und Brosiedler (Bier, Wein, Wirtshaus als Waren und Gebäude); kein Konsum. Partykiste nicht in der App. |
| Nutzer interagieren / tauschen Inhalte aus | **Ja** | Mehrspieler mit Fremden, sichtbare Namen, Clans. Kein Chat, solange `clanchat` nicht im `UMFANG` steht (siehe Apple oben). |
| Teilt den Standort | **Nein** | |
| Digitale Käufe | **Nein** | Kein Echtgeld in der App. Fragt das Formular nach zufälligen Inhalten gegen Geld: Nein, Kisten gibt es nur erspielt oder gegen erspielte Edelsteine. |
| Werbung | **Nein** | |
| Uneingeschränkter Internetzugang | **Nein** | |

### Ergebnis IARC: steht nach dem Absenden fest, Hinweis „Nutzerinteraktion"

Aus den Quellen hier folgt keine Stufe. Die frühere Erwartung „USK 0 / PEGI 3"
gilt mit Gewalt und simuliertem Glücksspiel nicht mehr.

Die tatsächliche Stufe steht erst nach dem Absenden fest und wird hier
nachgetragen (CHECKLISTE).

### Zielgruppe bei Play (App-Inhalte → Zielgruppe)

Hängt an der Entscheidung oben. Mit `MIN_AGE = 18`: **nur „18 und älter"**
ankreuzen — dann greifen die Familienrichtlinien nicht. Wer jüngere
Zielgruppen ankreuzt, muss die Familienrichtlinien erfüllen.
