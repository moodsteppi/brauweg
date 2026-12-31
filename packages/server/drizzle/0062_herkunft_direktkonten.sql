-- Herkunft je Werbelink: Konten, die gleich mit Apple, Google oder Mail
-- entstehen (18.12.2026, src/herkunft.ts).
--
-- Bis hierher trug nur ein Gastkonto die Kennung aus `?q=`. Wer sich ohne
-- Gast direkt anmeldete, verlor sie — vom 13.11. bis 15.12. waren das 4 von
-- 12 neuen Konten, die in der Reel-Auswertung fehlten.
--
-- Eine eigene Spalte statt `gastkonten` mitzubenutzen: Die alte Spalte haette
-- sonst ab heute still etwas anderes gezaehlt als in allen Zeilen davor, und
-- wer Gast und Direktanmeldung vergleichen will, koennte es nicht mehr.
-- Vorgabe 0: Vor diesem Deploy ist so kein Konto gezaehlt worden.

ALTER TABLE "herkunft_zaehler" ADD COLUMN IF NOT EXISTS "direktkonten" integer DEFAULT 0 NOT NULL;
