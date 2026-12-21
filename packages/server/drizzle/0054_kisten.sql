-- Kisten-Rework (Weihnachtsupdate 2026, src/kisten.ts und src/kisten-dienst.ts).
--
-- Zwei Tabellen: `kiste` (jede Kiste eine Zeile, auch die geöffneten als
-- Verlauf, mit dem einmal gewürfelten Inhalt) und `konto_vorrat` (Skin- und
-- Emote-Teile, Joker, Boost-Karten als Zähler je Konto).
--
-- Mehrere Befehle, deshalb zwischen ihnen der Drizzle-Trenner (siehe 0016).
-- Alle Befehle sind IF NOT EXISTS, damit ein erneuter Lauf ins Leere geht.
--
-- `herkunft` bindet eine Kiste an das, was sie ausgelöst hat (`sieg:<partie>:<sitz>`,
-- `kauf:<anfrage>`). Der Teilindex darauf macht eine zweite Abrechnung derselben
-- Partie und einen wiederholten Kauf zu einem Treffer auf die erste Kiste statt
-- zu einer zweiten (codex-Prüfung zu #710).

CREATE TABLE IF NOT EXISTS "kiste" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL,
  "art" text NOT NULL,
  "quelle" text NOT NULL,
  "platz" smallint,
  "aufschliessen_ab" timestamp with time zone,
  "fertig_ab" timestamp with time zone,
  "inhalt" jsonb,
  "herkunft" text,
  "geoeffnet_am" timestamp with time zone,
  "erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "kiste_account_id_account_id_fk"
    FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "kiste_konto_idx" ON "kiste" ("account_id", "geoeffnet_am");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kiste_regal_platz_key" ON "kiste" ("account_id", "platz")
  WHERE "geoeffnet_am" IS NULL AND "platz" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kiste_herkunft_key" ON "kiste" ("account_id", "herkunft")
  WHERE "herkunft" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "konto_vorrat" (
  "account_id" uuid NOT NULL,
  "art" text NOT NULL,
  "kennung" text NOT NULL,
  "anzahl" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "konto_vorrat_account_id_account_id_fk"
    FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "konto_vorrat_pkey" PRIMARY KEY ("account_id", "art", "kennung")
);
