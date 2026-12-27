-- Freundescode (Tom, 27.12.2026, src/social/freundescode.ts): ein fester Code je
-- Konto, mit dem man sich anfragen lässt, ohne gesucht zu werden. Eigene Tabelle
-- statt Spalte an "account": So wird die viel gelesene Konto-Tabelle nicht für
-- einen Index gesperrt. Zeilen entstehen erst beim ersten Ansehen.
CREATE TABLE "freundescode" (
  "account_id" uuid PRIMARY KEY REFERENCES "account"("id") ON DELETE CASCADE,
  "code" text NOT NULL UNIQUE,
  "angelegt" timestamp with time zone NOT NULL DEFAULT now()
);
