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
  bett_rohr: -30, bett_teller: -30, bett_katze: -30, bett_muell: -30, bett_buecher: -30, bett_lampe: -30,
};
/** Kein einzelner Klang geht mit seiner Spitze darüber (dBFS), damit der Begrenzer bei ihm ruht. */
export const SPITZE_HOECHSTENS = -3.5;

export const KLANG_DB: Partial<Record<Klangname, number>> = {
  dielen: -9.2,
  klappe: -9.7,
  gitter: -11.8,
  nesteln: -10.9,
  knack_gut: -12.2,
  knack_fehler: -10.7,
  riegel: -9.4,
  schluessel: -14.9,
  schluessel_alle: -17.3,
  ausgang_offen: -13.7,
  horchen: -18.6,
  echo: -16.6,
  echo_unten: -13,
  scheppern: -3.8,
  moebel_hoch: -7.7,
  moebel_hin: -7.5,
  karton_hoch: -10.5,
  karton_hin: -9.3,
  weggeweht: -9.9,
  schlag_anlauf: -10,
  einschlag: -9.4,
  holz_bricht: -9.7,
  pappe_reisst: -13.9,
  tasse_zerspringt: -14.7,
  stoff_platzt: -8.8,
  geworfen: -23.6,
  griff_anlauf: -13.9,
  fehlgriff: -10.2,
  gegriffen: -11.3,
  entwischt: -20.1,
  zappeln: -15.1,
  glas_zu: -10.6,
  glas_riss: -15.5,
  glas_daneben: -12.6,
  aufschrauben: -7.5,
  befreit: -14.9,
  sprung: -18.7,
  landung: -12.5,
  bekleckst: -19.9,
  ausbruch: -12.2,
  entkommen: -14.7,
  endspurt: -16.3,
  sieg_mensch: -17.6,
  niederlage_mensch: -12.4,
  sieg_alien: -20.7,
  niederlage_alien: -14.9,
  panne_kessel: -24.6,
  kessel_pfeift: -32.1,
  panne_fliege: -11.2,
  panne_suppe: -12.1,
  panne_kabel: -9.5,
  panne_socken: -19.8,
  panne_rohr: -13.3,
  panne_teller: -12.7,
  panne_katze: -12.9,
  panne_muell: -6.6,
  panne_buecher: -8.3,
  panne_lampe: -14.9,
  behoben: -15.4,
  alien_geht: -20,
  alien_kommt: -17.5,
  alien_da: -8.8,
  alien_schritt: -13.1,
  alien_schritt_selbst: -16.9,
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
  bett_rohr: -14.7,
  bett_teller: -13.3,
  bett_katze: -10.7,
  bett_muell: -11.6,
  bett_buecher: -12.5,
  bett_lampe: -16.4,
};
