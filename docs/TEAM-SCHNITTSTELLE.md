# Team-Schnittstelle: brotool-Dashboard und Münz-Codes

Stand 27.10.2026. Der brotool-Tab **„Spielen"** zeigt ein Dashboard aus der
Tagesstatistik (`stats_tag`, Niklas' „Tracking Stufe 0", #328) und verwaltet
**Münz-Codes**. brotool spricht nicht direkt mit brauweg, sondern über den
bro-server; der hält je Umgebung einen Dienstzugang mit dem Schlüssel.

| Route | Was | Schutz |
| --- | --- | --- |
| `GET /api/team/statistik?von=JJJJ-MM-TT&bis=…` | Tagessummen roh + Kontenzahl, Gäste, Code-Stand. Ohne Angabe die letzten 30 Tage, höchstens 366 | `x-team-schluessel` |
| `GET /api/team/codes?grenze=200` | die letzten Codes mit Stand (eingelöst von wem, wann; gesperrt) | `x-team-schluessel` |
| `POST /api/team/codes` `{anzahl, muenzen, notiz?, gueltigBis?}` | 1–200 Einmal-Codes à 1–1.000.000 Münzen | `x-team-schluessel` |
| `POST /api/team/codes/:id/sperren` | offenen Code sperren | `x-team-schluessel` |
| `GET /api/team/news` | News mit Stand (gesehen, angetippt) und die Spiele, zu denen ein Knopf führen kann | `x-team-schluessel` |
| `POST /api/team/news`, `…/news/:id` | anlegen, ändern (ohne `bild` bleibt das vorhandene) | `x-team-schluessel` |
| `POST /api/team/news/:id/aktiv` `{aktiv}`, `…/:id/loeschen` | ein- und ausschalten, löschen | `x-team-schluessel` |
| `GET /api/team/news/:id/bild` | das Bild, auch vom Entwurf | `x-team-schluessel` |
| `GET /api/news`, `POST /api/news/:id/gesehen` | was dieses Konto noch nicht gesehen hat; geschlossen | Konto |
| `POST /api/me/code` `{code}` | einlösen | Konto, **nur Webseite** |

- **`TEAM_SCHLUESSEL`** (≥ 20 Zeichen) je Umgebung in Railway setzen —
  Produktion und staging bekommen verschiedene Werte. Ohne ihn antworten die
  Team-Routen 404.
- **Einmal-Codes:** Jeder Code gilt genau einmal, für ein Konto
  (`BW-XXXX-XXXX`, ohne verwechselbare Zeichen). Verbraucht, gesperrt,
  abgelaufen und unbekannt bekommen dieselbe Antwort.
- **Nicht in der App:** Apple-Regel 3.1.1 verbietet eigene Freischalt-Codes in
  Apps. Der Server lehnt Einlösungen mit App-Herkunft ab (`codeNurImWeb`), die
  App zeigt das Feld nicht. Die Münzen gelten danach auch in der App.
- Auf staging lässt der Zugangsschutz (`STAGING_ZUGANG`) Aufrufe mit
  `x-…-schluessel`-Kopfzeile durch.

## News-Fenster (30.12.2026)

Ein Fenster auf dem Start mit Titel, Text, auf Wunsch Bild und einem Knopf. Der
Inhalt kommt aus dem brotool (**Spielen → News**) und braucht keine
Auslieferung. Regeln stehen in `packages/server/src/news.ts`, das Fenster in
`packages/client/src/news/`.

- **Je Konto einmal.** `news_gesehen` merkt sich, wer sie geschlossen hat; das
  gilt auf jedem Gerät. Eine geänderte News kommt nicht noch einmal: Für etwas
  Neues legt man eine neue an. Höchstens drei kommen nacheinander.
- **Nie im Weg.** Nur auf dem Start, nicht über einem offenen Blatt und erst
  nach der Frage „Zurück an den Tisch?“.
- **Kein Knopf ins Leere.** Gibt es das Spiel in dieser Umgebung oder den Reiter
  gerade nicht (Cup), fehlt der Knopf, die News bleibt.
- **Reiner Text.** Titel und Text werden nie als HTML eingesetzt.
- **In den Apps keine Links zu Käufen oder Codes** (Apple 3.1.1). Das prüft
  niemand automatisch; im brotool steht der Hinweis am Feld, und eine News lässt
  sich auf die Webseite beschränken.
