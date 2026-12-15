# Hotfix 15.12.2026 (App 1.3.1): Apple-Erstanmeldung

Ausnahme vom Release-Takt (`docs/APP-RELEASE.md` §0): ein Hotfix-Zweig aus
`main`, nicht aus `staging`. Er trägt nur den Anzeige-Teil von #849, damit
die App nicht den ganzen Stand von `staging` mitnehmen muss.

## Fehler

Nach der ersten Anmeldung mit Apple fragt der Client nach Spielername und
Geburtsdatum. Der Kasten stand ganz unten auf dem Startbildschirm; am iPhone
lagen Datumsfeld und „Konto anlegen“ unter dem Rand. Am 14.12. ist so ein
echter App-Download ohne Konto verloren gegangen.

## Inhalt

- PR #850 (`hotfix/apple-nachfrage`): die Nachfrage als Blatt von unten über
  allem, „Fast geschafft!“, Fokus aufs erste leere Feld, auf iOS `TT.MM.JJJJ`
  im leeren Datumsfeld. Nur Client, keine Server-Änderung, keine Migration.
- `MARKETING_VERSION` 1.3.1 in `apps/ios/project.yml`.

## Ablauf

| Schritt | Wer |
| --- | --- |
| Build aus `hotfix/apple-nachfrage` gegen die Produktion, TestFlight | Claude |
| Test am echten iPhone mit einer Apple-ID ohne Konto bei uns | Tom |
| Einreichen als 1.3.1, **manuell veröffentlichen** | Claude, Tom |
| Nach Apples Freigabe, auf Toms Go: App veröffentlichen und #850 nach `main` (Merge-Commit), danach Rückfluss | Claude, Tom |

Railway-Variablen ändern sich nicht. Da der Server unverändert bleibt, ist
der Prod-Deploy nach dem Merge nur der Web-Client mit derselben Änderung.
