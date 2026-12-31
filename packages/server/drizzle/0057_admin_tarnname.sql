-- Tarnname für Admins (Robin, 10.12.2026, src/tarnname.ts): Wer das Häkchen
-- setzt, heißt am Tisch wie einer der Bots — an jedem Tisch ein anderer Name
-- aus der Bot-Liste oder aus der eigenen Liste. Eine Zeile je Konto.
CREATE TABLE "admin_tarnname" (
  "account_id" uuid PRIMARY KEY REFERENCES "account"("id") ON DELETE CASCADE,
  "an" boolean NOT NULL DEFAULT false,
  "eigene" text[] NOT NULL DEFAULT '{}',
  "aktualisiert" timestamp with time zone NOT NULL DEFAULT now()
);
