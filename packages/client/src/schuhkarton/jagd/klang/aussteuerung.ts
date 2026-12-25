/**
 * Wie laut jeder Klang der Fangjagd ist. ERZEUGT durch Messung am echten WebAudio, nicht von Hand ändern:
 * `aussteuern()` in probe.ts. Wer ein Rezept ändert, misst neu; rezepte.test.ts merkt, wenn das vergessen wurde.
 */
import type { Klangname, Stufe } from './rezepte';
import type { Musikstufe } from './musik';

/** Zielwerte in LUFS (lauteste 400 ms, BS.1770), alle Regler auf 100, ohne Richtung. */
export const ZIEL: Record<Stufe, number> = { leise: -31, mittel: -26, laut: -21, vorn: -16 };
/** Musik zählt im Mittel über ihr ganzes Stück. */
export const ZIEL_MUSIK: Record<Musikstufe, number> = {
  ruhig: -31, jagd: -27, endspurt: -24, frei: -27, bett_kessel: -30, bett_fliege: -30, bett_suppe: -30, bett_kabel: -30, bett_socken: -30,
};
/** Kein einzelner Klang geht mit seiner Spitze darüber (dBFS), damit der Begrenzer bei ihm ruht. */
export const SPITZE_HOECHSTENS = -3.5;

export const KLANG_DB: Partial<Record<Klangname, number>> = {
  knarren: -6.1,
  loch: -16.6,
  dielen: -9.2,
  klappe: -9.7,
  ruettelt: -5.7,
  ausgang_offen: -13.7,
  horch_schritte: -11,
  horch_poltern: -10.3,
  griff_anlauf: -14,
  fehlgriff: -10.2,
  gegriffen: -11.3,
  entwischt: -20.1,
  zappeln: -15.1,
  glas_zu: -10.6,
  aufschrauben: -7.5,
  befreit: -14.9,
  klopfen: -9.7,
  sprung: -18.7,
  landung: -12.5,
  entkommen: -14.7,
  endspurt: -16.3,
  sieg_mensch: -17.6,
  niederlage_mensch: -12.4,
  sieg_alien: -20.7,
  niederlage_alien: -14.9,
  ruf_kessel: -24.8,
  ruf_fliege: -11.2,
  ruf_suppe: -12.1,
  ruf_kabel: -8.8,
  ruf_socken: -19.8,
  aufstehen: -9.7,
  schritte_weg: -12,
  schritte_zurueck: -8.2,
  hinsetzen: -7.5,
  spiel_gut: -13.8,
  spiel_fehler: -23.3,
  spiel_geschafft: -13.7,
};

export const MUSIK_DB: Partial<Record<Musikstufe, number>> = {
  ruhig: -12.6,
  jagd: -12.2,
  endspurt: -11.7,
  frei: -14.2,
  bett_kessel: -15.1,
  bett_fliege: -10.9,
  bett_suppe: -10.9,
  bett_kabel: -11.8,
  bett_socken: -13,
};
