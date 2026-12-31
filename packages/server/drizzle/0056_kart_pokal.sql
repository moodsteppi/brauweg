-- Kartrennen allein gegen Bots: Sterne und Krone je Pokal und Konto
-- (src/http/kart-pokal-routen.ts). Bis zum 09.12.2026 lag das nur im
-- `localStorage`; am PC war der Stern-Cup dann gesperrt, obwohl man ihn am
-- Handy freigefahren hatte (Robin). Je Konto und Pokal eine Zeile; der Server
-- nimmt nur Verbesserungen an (mehr Sterne, Krone dazu), nie Rückschritte.
CREATE TABLE "kart_pokal" (
  "account_id" uuid NOT NULL REFERENCES "account"("id") ON DELETE CASCADE,
  "pokal" text NOT NULL,
  "sterne" smallint NOT NULL DEFAULT 0,
  "krone" boolean NOT NULL DEFAULT false,
  "aktualisiert" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("account_id", "pokal")
);
