CREATE TABLE "siedlung_stand" (
  "account_id" uuid NOT NULL REFERENCES "account"("id") ON DELETE CASCADE,
  "platz" smallint NOT NULL,
  "kopf" jsonb,
  "daten" text,
  "gespeichert" bigint NOT NULL,
  "aktualisiert" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("account_id", "platz")
);
