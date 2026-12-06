-- Mememory: leere Gurte einmalig mit den ersten drei gesammelten Memes fuellen.
--
-- Seit dem 06.12.2026 zeigt der Tisch bei leerem Gurt keinen Reaktionsknopf
-- mehr (vorher sprang ein Emoji ein). Neue Konten bekommen ihre ersten drei
-- Memes beim Sammeln von selbst in den Gurt (`merkeGesehen` in
-- src/sammlung.ts); diese Datei holt das fuer bestehende Konten nach, die
-- schon sammeln, aber nie etwas gewaehlt haben.
--
-- Einmalig hier und nicht bei jedem Lesen: Wer seinen Gurt danach bewusst
-- leert, soll ihn nicht beim naechsten Laden wieder voll vorfinden.
-- Reihenfolge wie in `sammlungVon`: aelteste zuerst.

UPDATE "mememory_sammlung" AS m
SET "platz" = r."nr"
FROM (
  SELECT s."account_id", s."kennung",
         row_number() OVER (PARTITION BY s."account_id" ORDER BY s."created_at", s."kennung") AS "nr"
  FROM "mememory_sammlung" AS s
  WHERE NOT EXISTS (
    SELECT 1 FROM "mememory_sammlung" AS g
    WHERE g."account_id" = s."account_id" AND g."platz" IS NOT NULL
  )
) AS r
WHERE m."account_id" = r."account_id" AND m."kennung" = r."kennung" AND r."nr" <= 3;
