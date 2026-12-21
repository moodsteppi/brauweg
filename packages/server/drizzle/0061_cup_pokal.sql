-- BroweGGames-Cup (Weihnachten 2026, src/cup.ts): Cup-Pokale je Konto und
-- Partie, getrennt von den Trophäen. Die Nummer 0060 hält PR #853
-- (herkunft_direktkonten) besetzt; der Zeitstempel im Journal liegt deshalb
-- bewusst VOR dem von 0060, damit dessen Migration nach dem Merge noch läuft.
CREATE TABLE "cup_pokal" (
  "account_id" uuid NOT NULL REFERENCES "account"("id") ON DELETE CASCADE,
  "party_id" uuid NOT NULL,
  "game_id" text NOT NULL,
  "tag" date NOT NULL,
  "pokale" integer NOT NULL,
  "platz" smallint NOT NULL,
  "sitze" smallint NOT NULL,
  "boost" real NOT NULL DEFAULT 1,
  "erstellt" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("account_id", "party_id")
);
--> statement-breakpoint
CREATE INDEX "cup_pokal_tag_spiel" ON "cup_pokal" ("tag", "game_id", "account_id");
