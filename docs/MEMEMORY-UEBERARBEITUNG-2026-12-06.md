# Mememory + Sammlung – Überarbeitung vom 06.12.2026

Mit Niklas abgestimmt am 06.12.2026, analysiert gegen `origin/staging`.
Entscheidungen sind getroffen – nicht neu verhandeln. Ziel: heute Abend auf
`staging` (und im iOS-Release). Hintergrund: Das Update ist ein
Adventskalender; enthalten sind u. a. Mememory, DreckBro, BroBluff,
Tafelrunde, Partykiste und alle Design-Spiele – **Feldherr nicht**.

## Mememory am Tisch

**M1. Startpause + Bot-Namen.** Der Server lässt einen Bot nach
`botDelayMs` (0,8 s, `server/src/runtime/party.ts`) ziehen; beim ersten Zug
läuft die Uhr, während der Client das Brett noch aufbaut – man sieht die
erste Karte ~0,2 s. Neu: Vor dem **ersten** Zug einer Partie (auch nach
Wiederverbinden/Neuladen sinnvoll behandeln) wartet ein Bot ca. 2,5 s; der
Client zeigt kurz „**Gegner beginnt**“ (bzw. „<Name> beginnt“), kein weiterer
Erklärtext. Lösung bevorzugt im Modul/Meta (z. B. eigene Startpause), nicht
global für alle Spiele, außer es ist sauber als Meta-Feld je Modul.
Bots heißen nicht mehr „KI“, sondern bekommen echte Namen (Tom, Gary …):
Die Namensliste gibt es schon (`server/src/botnamen.ts`, genutzt beim
Auffüllen der Online-Suche). Für Mememory-Bot-Tische dieselben Namen an die
Bot-Sitze geben. Wenn die Lösung zwangsläufig alle Spiele betrifft, prüfen,
dass nichts anderes bricht (Tests), und im PR deutlich sagen.

**M2. KI-Stärke.** Anzeige neben dem Bot (`mm-ecke-stufe`,
`minispiele/mememory/Ecken.tsx`) entfernen; Stufe bleibt intern. Vorgabe
**schwer** statt mittel (heute `mittel` in `stufeAusBotLevel`,
`game-mememory/src/stufen.ts`, und `fuellStufe` in `screens/Mememory.tsx`) –
nur Mememory. Einstellbar über das Zahnrad „Einstellungen“ der Startseite
(`Spieloptionen` in `startseite/StartGruppe.tsx`): Auswahl Bot-Stärke
(leicht/mittel/schwer/experte), Vorgabe schwer. **Achtung:** Eine andere
Sitzung (Filler B) ändert gerade ebenfalls `StartGruppe.tsx` (Spielart-Chips,
`sg-artvorschau`). Deinen Eingriff dort klein und abgegrenzt halten (eigene
Komponente in eigener Datei, eine Einfügestelle), vor dem PR `origin/staging`
hineinmergen. Der alte Stufenregler im Mememory-eigenen Menü ist dann
überflüssig (entfernen oder unerreichbar lassen – sauber entscheiden).

**M3. Emoji-Knopf weg.** Heute zeigt der Meme-Knopf bei leerem Gurt ein Emoji
(`screens/Mememory.tsx` ~271). Neu: leerer Gurt → kein Knopf. Gurt mit Memes
→ Knopf wie heute. **Die ersten 3 gesammelten Memes kommen automatisch in den
Gurt** (auch für bestehende Konten mit leerem Gurt und vorhandener Sammlung).

**M4. Bot-Memes mit Anlass.** Heute: ein „gut“-Meme bei **jedem** Paar
(~Zeile 981 → 4 Paare = 4× dasselbe Bild) plus Zwischenruf alle 3,5 s mit
35 % (`SPAM_TAKT_MS`, `SPAM_CHANCE`). Neu: Der Bot soll wie ein Mensch wirken
– darf spammen, aber **mit Grund** (führt deutlich, Serie, Gegner patzt,
Sieg); dasselbe Bild mehrmals hintereinander ist **erlaubt**, nur kein
Dauerfeuer (Obergrenze, z. B. höchstens 3 in kurzer Folge, danach Pause).
Grundlose Zwischenrufe deutlich seltener.

**M9. Züge sichtbar lassen.** Alle aufgedeckten Karten (Bot und Mensch)
müssen lange genug offen liegen, dass man sie sich merken kann – sonst ist
„schwer“ unfair. Merkzeit/Takt prüfen (`merkzeitMs`, `interludeMs`,
Bot-Takt) und angemessen setzen.

**M10. Haptik.** `navigator.vibrate` (iOS-App brückt auf Taptic Engine):
Paar gefunden leichtes Ticken (~30 ms), Sieg kräftig
(`[120,80,120,80,200]`). Wenn die Filler-Sitzung eine gemeinsame Hilfe
`fuehlen(anlass)` gebaut hat (auf `origin/staging` nachsehen), die benutzen;
sonst eine kleine eigene unter `packages/client/src/` anlegen, die später
zusammengeführt werden kann.

## Sammlung (`screens/SammlungNeu.tsx`)

**M5.** Satz `sammlung.uebersichtText` („Alles an seinem Platz …“) komplett
entfernen – für alle Spiele (Schlüssel in allen Sprachen mit).

**M6.** Album-Spiele (`albumSpiele`: DreckBro, BroBluff, Mememory,
Tafelrunde, Partykiste): Im eigenen Reiter steht das Album **sofort** da –
kein Knopf „Karten ansehen“, kein „Zur Übersicht“. Im Reiter „Alle“:
Mememory zeigt die **3 Gurt-Memes** des Spielers (Antippen → Mememory-Reiter);
für die anderen Album-Spiele eine passende kompakte Vorschau nach bestem
Ermessen (Antippen → Reiter). Design-Spiele (Bereichskacheln) bleiben.

**M7.** Knopf „**Meme hochladen**“ in der Mememory-Sammlung. Er öffnet das
vorhandene Einreichen aus dem Vorschlagskasten (`docs/MEMEMORY-VORSCHLAGSKASTEN.md`,
`minispiele/mememory/Vorschlagskasten.tsx`): Spieler reichen ein, Aufsicht
(`STAFF_EMAILS`) gibt frei/lehnt ab. Freigabe-Logik nicht ändern.

**M8.** **Feldherr** aus der Sammlung entfernen (`albumSpiele`) – dort gibt es
nichts zu sammeln, und Feldherr ist nicht im Update.

## Gestaltung

Professionell, nichts darf nach KI-generiert aussehen; keine Erklärtexte am
Tisch. `docs/DESIGN.md` beachten.
