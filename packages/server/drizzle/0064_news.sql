-- News-Fenster (30.12.2026, src/news.ts): Was das Team im brotool anlegt, sieht
-- jedes Konto einmal auf dem Start, ohne dass etwas ausgeliefert werden muss.
CREATE TABLE "news" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "titel" text NOT NULL,
  "text" text NOT NULL,
  "titel_en" text,
  "text_en" text,
  "knopf" text,
  "knopf_en" text,
  "ziel" text,
  "bild" text,
  "plattformen" text[] NOT NULL,
  "aktiv" boolean NOT NULL DEFAULT false,
  "von" timestamp with time zone,
  "bis" timestamp with time zone,
  "erstellt" timestamp with time zone NOT NULL DEFAULT now(),
  "geaendert" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "news_aktiv_idx" ON "news" ("aktiv", "erstellt");
--> statement-breakpoint
CREATE TABLE "news_gesehen" (
  "news_id" uuid NOT NULL REFERENCES "news"("id") ON DELETE CASCADE,
  "account_id" uuid NOT NULL REFERENCES "account"("id") ON DELETE CASCADE,
  "geklickt" boolean NOT NULL DEFAULT false,
  "am" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "news_gesehen_pk" PRIMARY KEY ("news_id", "account_id")
);
--> statement-breakpoint
CREATE INDEX "news_gesehen_konto_idx" ON "news_gesehen" ("account_id");
