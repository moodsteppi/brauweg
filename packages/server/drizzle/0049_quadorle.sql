CREATE TABLE "quadorle_runde" (
  "account_id" uuid NOT NULL REFERENCES "account"("id") ON DELETE CASCADE,
  "tag" date NOT NULL,
  "versuche" jsonb NOT NULL,
  PRIMARY KEY ("account_id", "tag")
);
