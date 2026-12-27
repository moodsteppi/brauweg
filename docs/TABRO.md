# Tabro — Begriffe umschreiben

Arbeitstitel und Kennung `tabro`. Erste Fassung vom 27.12.2026, gedacht für
das App-Update 1.4 vor dem Neujahrscup. Zwei Teams, 4–12 Leute, die zusammen in
einem Raum sitzen; geredet wird außerhalb der App.

## Zwei Wege

Beide stehen auf der Spielseite gleichwertig nebeneinander (Tom, 27.12.2026):

- **Ein Handy für alle:** Ein Gerät geht herum. Kein Tisch, kein Code, kein
  Server. Siehe „Ein Handy für alle" unten.
- **Jeder mit seinem Handy:** der Tisch über den Server. Jeder Bildschirm sagt
  in einem Satz, was diese Person gerade tut: erklären, raten, aufpassen, warten.

## Der Name

Zum Release heißt das Spiel „Bro umschreibt" (Tom, 27.12.2026). Zu ändern:

1. `packages/client/src/i18n/de/spiele.ts` → `game.tabro`
2. `packages/client/src/i18n/en/spiele.ts` → `game.tabro`
3. `packages/server/src/push/texte.ts` → `tabro` (Name in Mitteilungen).
   `packages/server/test/tabro.test.ts` wird rot, wenn 1 und 3 auseinanderlaufen.

Die Kennung `tabro` bleibt. Der Name des bekannten Brettspiels mit diesem
Prinzip ist eine Marke und kommt in keinem sichtbaren Text vor.

## Regeln der ersten Fassung

- **Aufstellung:** Teams werden ausgelost, erst die Menschen abwechselnd, dann
  die Bots. Jeder darf sich selbst umsetzen, der Tischöffner jeden; er mischt
  neu und startet. Kein Team wird leer.
- **Runde:** Beide Teams erklären je einmal. Wer erklärt, geht im Team reihum.
  Vorgeschlagen wird die Rundenzahl, bei der jeder einmal drankommt, dazu das
  Doppelte und Dreifache (höchstens 12).
- **Zug:** Der Erklärer tippt „Los!", dann laufen 60 Sekunden. Tippt er 45
  Sekunden nicht, springt der Nächste aus seinem Team ein; abgeben darf er auch.
- **Punkte:** Erraten +1. Verbotenes Wort −1 (Summer des anderen Teams).
  Weiter ist dreimal je Zug umsonst und kostet danach 1 Punkt. Eine harte
  Sperre gibt es nicht: Wer einen Begriff nicht kennt, säße sonst fest.
- **Ende:** Mehr Punkte gewinnen, das ganze Team teilt sich Platz 1.
  Gleichstand bleibt ein Unentschieden.

## Ein Handy für alle

`packages/client/src/minispiele/tabro/`: `geraet-partie.ts` (reine Funktionen),
`Geraet.tsx` (Bildschirm und Uhr), `GeraetSeite.tsx` (Adresse `/tabro`).

- **Regeln, Punkte und Karten kommen aus dem Modul**, der Client rechnet es aus
  der Quelle mit (`vite.config.ts`, wie Kegeln). Nur für diesen Weg gibt es
  dort `korrigiere`, `revanche` und feste `teams` in `erzeugePartie`; am Tisch
  sind sie über keine Aktion erreichbar.
- **Ohne Anmeldung:** `/tabro` liegt vor der Anmeldung, der Link steht auf der
  Anmeldeseite, sobald `/api/games` Tabro als spielbar nennt. Die letzte Antwort
  merkt sich das Gerät, damit es ohne Netz geht (`geraet-freigabe.ts`). In der
  App liegt alles im Paket. Im Browser muss die Seite einmal geladen sein, einen
  Service Worker gibt es nicht.
- **Ein Team ohne Namen hat einen Sitz**, mit Namen je Person einen. So geht das
  Modul reihum, und das Handy nennt den Nächsten.
- **Die Karte** wird erst nach „Los!" gezeichnet. App im Hintergrund,
  Bildschirmsperre, Neuladen: Die Uhr steht, die Karte ist zu, die Partie liegt
  in `localStorage` (`brauweg.tabro.geraet`). Wer `Lauf` oder `TabroPartie`
  umbaut, zählt dort `FASSUNG` hoch.
- **Zugabschluss:** Jedes Ergebnis lässt sich ändern, der Zug wird ganz neu
  gerechnet. Der Sieger steht erst danach fest.
- **Keine Cup-Punkte, Trophäen, Münzen und XP:** Der Server erfährt von der
  Partie nichts. Das steht auf der Spielseite und in der Aufstellung.

## Wer was sieht

Die Karte steht nur in der Sicht des Erklärers und des Teams, das zuhört
(`packages/game-tabro/src/sicht.ts`). Das ratende Team und Zuschauer bekommen
`karte: null`; auch die schon gespielten Karten des Zugs kommen erst danach.
Geprüft am Modul über ganze Partien und am Server über die Leitung.

## Bots und zu wenige Leute

Bots können nicht reden. Wie bei „Wellenlänge" in der Partykiste geben nur
Menschen Hinweise: Bots füllen Plätze, erklären nie und summen nie. Hat ein Team
weniger als zwei Menschen, steht das sichtbar am Tisch, gesperrt wird nichts.
Ein Team ganz ohne Menschen setzt aus; dann gibt es keinen Sieger und alle
stehen auf Platz 1 — sonst gewönne, wer allein gegen Bots „Erraten" durchtippt.
Hat gar niemand erklärt (alle haben nur abgegeben), gilt die Partie als
abgebrochen und gewinnt nichts: kein Sieg, keine Kiste, keine Pokale.

Deshalb gibt es im Einstieg nur die zwei Wege, kein Quick-Play und kein „Gegen
Bots" (`NUR_FREUNDE` in `Lobby.tsx`, `OHNE_SCHNELLSPIEL` in `registry.ts`).
Der Wartebereich startet ab vier Besetzten ohne Auffüllen.

## Die Uhr

Während erklärt wird, nennt `currentActor` niemanden, und die Minute läuft als
`interludeMs`. Nennte er den Erklärer, spielte die Plattform nach dessen Zugzeit
einen Bot-Zug für ihn. „Erraten", „Weiter" und der Summer tragen die Nummer der
Karte: Ein Tipp, der zu spät kommt, trifft nicht die nächste.

## Karten

368 eigene deutsche Karten in `packages/game-tabro/src/karten.ts`, eine Zeile je
Karte. `test/karten.test.ts` hält die Regeln: kein Begriff doppelt, fünf
verschiedene verbotene Wörter, der Begriff in keinem davon, jugendfrei.
Englisch ist nur die Oberfläche. Verbotene Wörter lassen sich nicht übersetzen,
ein englischer Satz wäre neu zu schreiben; der Tisch sagt auf Englisch dazu,
dass die Karten deutsch sind.

## Cup

Zählt im Neujahrscup wie andere Tischspiele (Länge 1) ohne Sonderregel und
steht nicht im Boost-Plan.

## Für die Produktion

- Ein **Türchen in `UMFANG_KALENDER`**, zum Beispiel `31:tabro` (irgendein freier
  Tag, im Januar sind alle offen). Solange die Variable gesetzt ist, ist in der
  App jedes Spiel ohne Türchen `aus`, mit `UMFANG_KALENDER_WEB=an` auch im Web —
  egal, was in `UMFANG` steht (`freigabeAuf` in `registry.ts`).
- Zusätzlich `tabro` in `UMFANG`, damit es bleibt, wenn der Kalender abgeschaltet
  wird.
- In einer Umgebung mit Kalender und ohne Türchen fehlt das Spiel auch in der
  App gegen staging; die Webseite dort braucht nichts.
- Namenswechsel (oben), vor dem Release-Zweig.
- Web-Client und Server gehen mit dem Release-Zweig, die App braucht einen Build
  mit diesem Stand.

## Ansehen ohne Anmeldung

`/probe/tabro?fall=einstieg|erklaeren|waechter|rater|aufstellung|bereit|warten|ende` zeigt
das echte Brett mit festen Ständen. `/tabro` ist der Weg mit einem Handy, ganz spielbar.

## Offen

- Gemaltes Titelbild: `docs/ASSETS-TABRO.md`; bis dahin ein gezeichnetes SVG.
- Ein Abend mit echten Leuten: Sind drei freie „Weiter" die richtige Zahl?
