-- Nutzungsanalyse mit Einwilligung (Tracking Stufe 2, 11.12.2026): src/analyse.ts.
--
-- Einzelne Ereignisse je Geraet und Sitzung, nur nach „Zulassen“ im
-- Einwilligungsbanner. 90 Tage Aufbewahrung (analyseAufraeumen), mit dem Konto
-- geloescht.
--
-- Vier Befehle, deshalb mit Trennern (siehe 0016).

CREATE TABLE IF NOT EXISTS "analyse_ereignis" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "geraet" uuid NOT NULL,
  "sitzung" uuid NOT NULL,
  "account_id" uuid REFERENCES "account"("id") ON DELETE CASCADE,
  "zeit" timestamp with time zone NOT NULL,
  "art" text NOT NULL,
  "name" text NOT NULL,
  "wert" text,
  "plattform" text NOT NULL,
  "quelle" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analyse_ereignis_zeit_idx" ON "analyse_ereignis" ("zeit");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analyse_ereignis_sitzung_idx" ON "analyse_ereignis" ("sitzung");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analyse_ereignis_geraet_idx" ON "analyse_ereignis" ("geraet");
