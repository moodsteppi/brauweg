-- Boost-Karten (Kisten-Rework, src/boosts.ts): welcher Boost eines Kontos gerade
-- wirkt. Der Vorrat im Fach liegt weiter in `konto_vorrat`; hier steht, was
-- eingesetzt wurde.
--
-- Je Konto und Art hoechstens eine Zeile (Primaerschluessel): Von jeder Art
-- wirkt nur einer zugleich, und ein Einsetzen waehrend einer laufenden Karte
-- wird abgelehnt, ohne etwas abzubuchen. `bis` ist NULL fuer die Karten, die
-- bis zu ihrem Verbrauch warten (Startschild, Zweites Leben). Eine Zeile mit
-- `bis` in der Vergangenheit gilt als nicht aktiv; sie bleibt liegen, bis die
-- Art wieder eingesetzt wird.
--
-- Zweite Aenderung: Das Boost-Zeichen an den Solo-Bestenlisten. Es steht an
-- dem Lauf, der den Bestwert gehalten hat: `runner_best.boost` (Pro-Subway,
-- Tagesliste) und `flyingbro_level.best_boost` (Flying Bro, bester Versuch je
-- Level). NULL heisst ohne Boost.
--
-- Mehrere Befehle, deshalb zwischen ihnen der Drizzle-Trenner (siehe 0016).

CREATE TABLE IF NOT EXISTS "boost_aktiv" (
  "account_id" uuid NOT NULL,
  "art" text NOT NULL,
  "eingesetzt_am" timestamp with time zone DEFAULT now() NOT NULL,
  "bis" timestamp with time zone,
  CONSTRAINT "boost_aktiv_account_id_account_id_fk"
    FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "boost_aktiv_pkey" PRIMARY KEY ("account_id", "art")
);
--> statement-breakpoint
ALTER TABLE "runner_best" ADD COLUMN IF NOT EXISTS "boost" text;
--> statement-breakpoint
ALTER TABLE "flyingbro_level" ADD COLUMN IF NOT EXISTS "best_boost" text;
