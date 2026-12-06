# Doppelkopf lernen — Lernpfad und Lernserie

Seit dem 17.10.2026, **nur in der iOS-App** (Emile). Ein Tutorial nach dem
Duolingo-Muster: sieben kurze Lektionen, eine Tagesserie, und nach sieben
Tagen am Stück ein Pinguin-Outfit.

## Was man sieht

- **Start:** Lernkarte unter dem Trophäenweg — Flamme (grau, solange heute
  noch nichts gelernt ist), Tageszahl, sieben Striche bis zum Outfit.
- **Doppelkopf-Seite** (Reiter Spiele): Knopf „Doppelkopf lernen" unter
  „Zum Spiel".
- **Lernpfad** (Vollbild): Serie mit Wochenschutz, Belohnungskarte, sieben
  Stationen. Gesperrt ist, was nach der nächsten offenen Lektion kommt.
- **Lektion:** Fortschrittsbalken, eine Aufgabe je Schritt, unten grün
  („Richtig!" + Merksatz) oder rot („Nicht ganz" + Hinweis, „Nochmal").
- **Lektion 7** ist eine echte Runde am Übungstisch: drei Anfänger-Bots,
  Tipps über der Hand, beim Bedienen sind nicht erlaubte Karten abgedunkelt.
- **Feier** nach Tag sieben: Pinguin mit Doktorhut und Meisterrobe,
  „Gleich anziehen". Kam das Outfit über die Übungsrunde, erscheint die Feier
  beim nächsten Start (einmal je Gerät).
- **Push** „Deine Serie wartet": ab 19 Uhr (Berlin), wenn heute noch nicht
  gelernt wurde und die Serie läuft. Abschaltbar unter Mitteilungen →
  „Lernserie".

## Die Lektionen

| Kennung | Titel | Was geübt wird |
| --- | --- | --- |
| `karten` | Karten & Trumpf | Trumpf erkennen, Dulle, stärkster Trumpf |
| `bedienen` | Bedienen & Stiche | erlaubte Karte, stechen, wer den Stich bekommt |
| `augen` | Augen zählen | Kartenwerte, Stich zählen, 121 |
| `parteien` | Re & Kontra | Kreuz-Damen, eigene Partei, „gesund" |
| `sonderpunkte` | Fuchs, Karlchen, Doppelkopf | Fuchs sichern, 40-Augen-Stich |
| `ansagen` | Ansagen | Frist für Re, „keine 90" = 151 |
| `erste-runde` | Deine erste Runde | eine Runde am Übungstisch |

Hochzeit, Armut und Soli werden nur erwähnt („lernst du am Tisch kennen").

## Ein Pfad je Spiel (seit dem 03.12.2026)

Robin: „auf Dauer für jedes Spiel ein Tutorial". Tafelrunde ist das zweite
Spiel mit Lernpfad: fünf Lektionen (`ziel`, `laden`, `verschmelzen`,
`aufstellen`, `marken`) und eine Übungspartie (`erste-partie`) gegen drei
Anfänger-Bots, mit 10 Leben und 90 s zum Rüsten (`UEBUNGS_REGELN`).

- **Lektionen** in `packages/game-tafelrunde/src/lernen.ts`, nach außen als
  `TAFEL_LEKTIONEN` usw. Schritte sind nur `erklaerung` und `frage`; statt
  Karten tragen sie `einheiten` (Katalog-Kennungen), der Client zeigt das
  Kartenbild (`kartenBild`, grafik-neu.ts). Jede Zahl im Text kommt aus
  `regeln.ts`, `katalog.ts` und `synergien.ts` — nichts abgetippt.
- **Server:** `PFADE` in `lernpfad.ts` ist die Liste der Spiele mit Pfad.
  Die Serie bleibt **eine** je Konto, das Outfit auch. Erledigte Lektionen
  stehen in derselben Liste: Doppelkopf ohne Vorsilbe (Bestand seit Oktober),
  jedes weitere Spiel als `spiel:lektion` — keine Migration.
- **Endpunkte je Spiel:** `/api/lernpfad/spiel/:spiel`, `…/lektion/:id`,
  `…/lektion/:id/fertig`, `…/uebung`. Die alten Wege bleiben als Doppelkopf,
  und der Client fragt Doppelkopf weiter dort — die App im Store und Apples
  Prüfung gegen die Produktion kennen nur sie.
- **Übungspartie zählt am Ende:** Tafelrunde meldet keine Abschnitte
  (`completedSegments` fehlt), also zählt `afterAction` die Übung, wenn die
  Partie fertig ist. Wer vorher rausfliegt, darf zuschauen oder gehen — ein
  Bot spielt den Sitz zu Ende, gezählt wird trotzdem das Konto.
- **Tipps am Übungstisch** (seit dem 03.12.2026 abends): ein Satz zur Lage
  oben über dem Feld, aus `minispiele/tafelrunde/neu/uebungstipp.ts` — freie
  Plätze, Bank, Paar im Laden, Kampf, raus. Nur aus der Sicht gelesen, wie
  `LernTipp` beim Doppelkopf. Ansehen: `/probe/tafelrunde-neu?uebung`.
- **Client:** `lernen/spiele.ts` (Titel und Wörter je Spiel, `hatLernpfad`).
  Der Knopf „<Spiel> lernen" steht auf der Seite jedes Spiels mit Pfad
  (SpieleNeu, EinstiegEcke). Die Lernkarte auf dem Start bleibt Doppelkopf.
- **Ein neues Spiel:** Lektionen im Modul, ein Eintrag in `PFADE` (Server)
  samt Übungstisch in `UEBUNGSTISCH` (lernpfad-routen.ts, mit eigener
  Sitzzahl), ein Eintrag in `lernen/spiele.ts`, eine Zeile im Vertrag
  (`vertrag/lernpfad.test.ts`).

### Skat (seit dem 03.12.2026 nachts)

Das dritte Spiel: fünf Lektionen (`karten`, `trumpf`, `bedienen`, `reizen`,
`spielen`) und ein Übungsspiel (`erste-runde`) zu dritt gegen zwei
Anfänger-Bots.

- **Lektionen** in `packages/game-skat/src/lernen.ts`, nach außen als
  `SKAT_LEKTIONEN` usw. Karten wie beim Doppelkopf, die Antworten aus der
  Engine: `augen`/`sumAugen` (Augen, 61 zum Sieg), `trumpfLeiter` (11 bzw.
  4 Trümpfe), `legalCards` (der Bube als Trumpf, nicht als Farbe),
  `winningIndex`, `spitzen`/`farbGrandWert` (mit 1 = 20, ohne 3 = 44),
  `reizLeiter`/`naechsterReiz` (18, 20, …). Die Sitze heißen wie beim
  Doppelkopf (Du, Ole, Mia), nur ohne Kai.
- **Übungstisch:** Standardregeln ohne Kontra/Re (der Pfad erklärt es nicht),
  Ramsch bleibt an — sonst würde bei drei Passen neu gegeben und die Übung
  zählte eine Runde ohne gelegte Karte. Wie beim Doppelkopf endet der Tisch
  nach dem ersten abgerechneten Spiel.
- **Tipp am Tisch:** `lernen/SkatTipp.tsx` in `SkatTable.tsx`, nur wenn
  `table.uebung`. Beim Reizen nennt er den höchsten Farbspielwert aus
  `reizHilfe` (vom Server gerechnet), sonst ein Satz je Phase.
- **Blatt:** Der Lernpfad zeigt die Karten im Skat-Blatt des Kontos
  (`deckForGame('skat', …)` in GameSelect), Tafelrunde und Doppelkopf im
  Doppelkopf-Blatt.

## Wo was steht

| Teil | Ort | Warum dort |
| --- | --- | --- |
| Lektionen und **richtige Antworten** | `packages/game-doppelkopf/src/lernen.ts` | Die Antwort ist eine Regel. Sie wird mit derselben Engine gerechnet wie am Tisch (`legalCards`, `resolveTrick`, `isTrump`, `mindestAugen`, `mayAnnounce`) — der Client bildet keine Regel nach. |
| Serie, Wochenschutz, Outfit, Erinnerung | `packages/server/src/lernpfad.ts` | Kalender (Berlin) und Besitz sind Serversache. |
| Endpunkte | `packages/server/src/http/lernpfad-routen.ts` | `GET /api/lernpfad`, `GET …/lektion/:id`, `POST …/lektion/:id/fertig`, `POST /api/lernpfad/uebung` |
| Übungstisch | `uebung` in den Tischfiltern, `runtime/party.ts` | endet nach der ersten Runde (`endAfterRound`), zählt dann `uebungGespielt` für jeden Menschen am Tisch |
| Tipps am Tisch | `uebung` in der Tischnachricht (`realtime/gateway.ts`), `screens/Table.tsx`, `lernen/LernTipp.tsx` | seit dem 17.10.2026 vom Server, also auf jedem Gerät — vorher ein Merkzettel nur auf dem Gerät, das den Tisch angelegt hatte |
| Tabelle | `drizzle/0034_lernpfad.sql` | eine Zeile je Konto |
| Bildschirme | `packages/client/src/lernen/` | Lernpfad, LektionSpieler, LernKarte, LernTipp, Feier |
| Outfit | `kosmetik.ts` (`LERN_OUTFIT`, Herkunft Geschenk), `pinguin.tsx` (Zeichnung) | gemalte Bilder bestellt in `docs/ASSETS-DOKO-MEISTER.md` |

## Die Serie — Regeln

Das Outfit heißt seit dem 03.12.2026 **„Lern-Meister“** (vorher
„Doko-Meister“; Robin, weil die Serie jetzt aus jedem Spiel mit Lernpfad
kommt). Doktorhut und Meisterrobe bleiben, die Kennungen auch.


- Ein **Spieltag** ist eine abgeschlossene Lektion (1–6) oder eine
  abgerechnete Übungsrunde. Mehrere am selben Tag zählen einmal.
- Gestern gespielt → Serie + 1. **Genau ein** Tag verpasst → der
  Wochenschutz überbrückt ihn (Serie + 1, der verpasste Tag zählt nicht mit),
  sofern der letzte Schutz mindestens sieben Tage zurückliegt. Sonst beginnt
  die Serie bei 1.
- Bei **Serie 7** gibt es das Outfit, genau einmal je Konto (`belohnt_am`).
  Die Serie zählt danach weiter.
- Normale Doppelkopf-Partien zählen **nicht** (Emiles Wahl).
- Geprüft in `packages/server/test/lernpfad.test.ts` (Kalenderlagen als reine
  Funktionen, Endpunkte, Outfit, Erinnerung, echte Übungsrunde).

## Offen


- Die 3D-Figur im Profil trägt das Outfit nicht — sie hat bisher nur für die
  Wollmütze ein Modell (`docs/ASSETS-3D-ZUBEHOER.md`).
- Website: nicht freigeschaltet; die Schalter hängen an `inApp`
  (`GameSelect.tsx`, `Table.tsx`).
