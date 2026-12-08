# BroLegends

Pinguin gegen Pinguin auf zwei Lanes — ein kleines MOBA fürs Handy, hochkant.
Erster Wurf vom 08.12.2026 (Tom: „eine Art League of Legends, aber mobile“).
Auf `staging` spielbar; in der Produktion steht es nicht im `UMFANG`, in der
App auf „Bald“ (`registry.ts`, `FREIGABE`).

## Was es ist

- **1 gegen 1**, gegen den Bot oder einen Freund. Sieg: **7 Kills** oder der
  **Nexus** des Gegners fällt.
- **Karte:** zwei Lanes links und rechts, dazwischen der Dschungel. Je Lane
  und Team zwei Türme hintereinander; der innere fällt erst nach dem
  äußeren, der Nexus erst nach einem inneren. In beiden Achsen spiegelgleich.
- **Vasallen** kommen alle 25 s je Lane: drei Nahkämpfer, ein Fernkämpfer,
  mit der Zeit Belagerer. Sie werden zäher, Türme nicht — jede Runde kippt.
- **Dschungel:** je Seite Robbe (heilt) und Yeti (45 s mehr Schaden), in der
  Mitte ab 1:30 der Eisdrache (bleibendes Drachenfeuer, bis drei Stapel).
- **Keine Champions.** Neun Stufen, neun Punkte, drei Plätze — normal (ab
  Stufe 1), mittel (ab 3), Ult (ab 5) — mit je drei Fähigkeiten zur Wahl.
  Einmal gewählt bleibt gewählt; weitere Punkte heben den Rang bis 3.
- **Fähigkeiten** (zweite Fassung, 08.12.2026, nach Toms Vorbildern aus
  Valorant und Clash Royale): normal **Zap**, **Glutfeld** (Gegner brennen,
  man selbst heilt darin), **Eisloch** (setzen, mit demselben Knopf
  zurückspringen); mittel **Blitz**, **Eiswand** (30 s, hat Leben, muss
  kaputt geschlagen werden; breit genug für einen Gang im Dschungel, nicht
  für eine ganze Lane), **Frostschock**; Ult **Riesenbrocken**, **Lawine**,
  **Kaiserpinguin**. Eiszapfen, Bauchrutscher, Fischwurf und Schneesturm der
  ersten Fassung sind dafür gestrichen.
- **Kombos** sind Marken, die eine Fähigkeit setzt und eine andere ausnutzt
  (`KOMBO` in `kern/welt.ts`): Zap lädt auf → Blitz +60 %. Frostschock
  friert ein → Riesenbrocken und Lawine +35 %. Glutfeld setzt in Brand →
  Grundangriffe +25 %. Über markierten Gegnern schwebt ein farbiger Kristall.
- **Vasallen** sind kleine Pinguinritter in den Farben des alten Icons, der
  eigene Pinguin ein Champion-Ritter mit Helm, Federbusch und Umhang.
- **Runde:** 5–8 Minuten sind das Ziel. Zwei Bots gegeneinander brauchen im
  Mittel rund zehn (gemessen über acht Saaten, 08.12.2026).

## Wo was liegt

| Teil | Ort |
| --- | --- |
| Modul (Start, Ausgang) | `packages/game-brolegends/` |
| Spielkern (Welt, Schritt, Fähigkeiten, Bot) | `packages/client/src/minispiele/brolegends/kern/` |
| Funk Gastgeber ↔ Gast | `packages/client/src/minispiele/brolegends/funk.ts` |
| 3D-Bühne | `…/brolegends/Buehne.tsx`, `…/brolegends/buehne/` |
| Steuerung und Anzeigen | `…/brolegends/Spielbild.tsx` |
| Allein gegen den Bot | `…/brolegends/Allein.tsx`, auch `/probe/brolegends` |
| Menü und Online-Duell | `packages/client/src/screens/BroLegends.tsx` |

## Wer rechnet

Wie Kartrennen und Golf eine Echtzeitgattung: `currentActor` ist immer null,
`legalActions` leer. Das Modul verwahrt nur Saat, Sitze, Startfreigabe und
den Ausgang.

**Allein** rechnet das eigene Gerät alles, ohne Server.

**Online** rechnet der **Gastgeber** — der kleinste menschliche Sitz — die
ganze Welt und funkt sie fünfzehnmal je Sekunde über das Gateway (`kartfunk`,
derselbe Kanal wie beim Kartrennen, mit eigener Obergrenze von 640 Zahlen).
Der **Gast** bewegt nur seinen eigenen Pinguin (sonst hinge der Stick eine
Funkrunde nach) und schickt Würfe und Pfad-Punkte als Befehl. Leben, Schaden,
Abklingzeiten und Stufen entscheidet der Gastgeber.

Das Ende meldet jedes Gerät, das es sieht; der Server nimmt die erste
Meldung und prüft nur die Form. **Das ist Vertrauen, kein Schutz** — für
Trophäen in der Produktion reicht es nicht.

## Balance, gemessen

Zwei Bots gegeneinander, je Runde zufällige Fähigkeiten (08.12.2026). Die
Zahl ist die Siegquote des Bots, der die Fähigkeit hatte — 50 % wäre
ausgeglichen. Sie misst auch, wie gut der **Bot** eine Fähigkeit einsetzt:
Das Eisloch nutzt er schlecht.

| Fähigkeit | erste Messung (2600 Runden) | nach Korrektur (2000 Runden) |
| --- | --- | --- |
| Glutfeld | 73,8 % | 66,0 % |
| Zap | 52,7 % | 57,2 % |
| Brocken | 53,2 % | 56,1 % |
| Blitz | 53,8 % | 55,5 % |
| Frostschock | 54,1 % | 53,0 % |
| Kaiserpinguin | 48,6 % | 47,1 % |
| Lawine | 48,3 % | 46,8 % |
| Eiswand | 41,6 % | 40,9 % |
| Eisloch | 24,3 % | 27,2 % |

Korrektur: Glutfeld mit weniger Schaden (30/42/54 je s) und Heilung
(12/17/22 je s), eine Sekunde mehr Abklingzeit; Eisloch klingt schneller ab
(12/10,5/9 s), und der Rücksprung heilt (70/105/140). Das Glutfeld ist damit
immer noch die stärkste normale Fähigkeit, das Eisloch die schwächste.

Rundenlänge Bot gegen Bot: Median 10,9 Minuten (80 % zwischen 8,0 und 14,6).

## Offen

- **Nicht am Handy gemessen.** Die Bühne lief im Rechner-Browser; ob sie am
  echten iPhone 60 Bilder hält, ist offen (deshalb „Bald“ in der App).
- **Geht der Gastgeber, ist das Duell aus** (der andere gewinnt durch
  Aufgabe). Eine Übernahme wie beim Kartrennen gibt es nicht.
- **Balance** ist ein erster Stand: Zahlen in `kern/welt.ts` (Kopf) und
  `kern/faehigkeiten.ts`.
- **Töne** kommen aus dem Oszillator (`klang.ts`), Monster und Vasallen sind
  aus Grundkörpern gebaut. Eigene Modelle und Klänge: bestellen
  (CLAUDE.md, Regeln 4 und 5).
- **Vertragstest** (`src/vertrag/`) fehlt, wie bei Kegeln und Kartrennen.
- Nur **ein Bot-Niveau**; keine Waffen oder Gegenstände.
