-- Tarnname gilt seit dem 10.12.2026 kontoweit (Robin: „für den Account überall“):
-- Mit Häkchen tauscht der Server Anzeigename und Profilbild am Konto selbst
-- und merkt sich hier, was zurückkommt, wenn das Häkchen wieder fällt.
ALTER TABLE "admin_tarnname"
  ADD COLUMN "echter_name" text,
  ADD COLUMN "echtes_bild" text,
  ADD COLUMN "aktiver_name" text;
