/**
 * Wie laut jeder Klang ist. ERZEUGT durch Messung, nicht nach Gefühl und nicht von Hand ändern:
 * Probeseite proben/klang.html, Knopf „Aussteuerung“ (oder `window.klangprobe.aussteuern()`).
 *
 * Jede Zahl ist die Verstärkung in dB, mit der das rohe Rezept seinen Zielwert trifft. Wer ein Rezept
 * ändert, misst neu. Ohne das wäre ein tiefer Plumps leiser als ein Zischen gleicher Amplitude, und die
 * Regel „was laut klingt, weckt“ stimmte nicht mehr.
 */
import type { Ereignisname, Stufe } from './ereignisse';
import type { Stimmung } from './stimme';
import type { Stueckname } from './musik';

/** Zielwerte in LUFS (lauteste 400 ms, BS.1770), beide Regler auf 100. */
export const ZIEL: Record<Stufe, number> = { fluestern: -36, leise: -31, mittel: -26, laut: -20.5, weckt: -15 };
export const ZIEL_STIMME = -23;
/** Schlaf ist Hintergrund, Erschrecken nicht. */
export const ZIEL_STIMME_EIGEN: Partial<Record<Stimmung, number>> = { schlaeft: -31, erschrocken: -19 };
export const ZIEL_MUSIK: Record<Stueckname, number> = { tag: -27, nacht: -35, flucht: -22, ende: -27 };
export const ZIEL_HERZ = -23;
/**
 * Kein einzelner Klang geht mit seiner Spitze darüber (dBFS), damit der Begrenzer bei ihm ruht.
 * Einzige Abweichung vom Ziel: brett_loest bleibt 2 dB unter seinem Ziel, weil sein Bruch vorher an diese Spitze
 * stößt. Es ist trotzdem gut 3 dB lauter als alles, was nur „laut“ ist.
 */
export const SPITZE_HOECHSTENS = -3.5;

export const EREIGNIS_DB: Partial<Record<Ereignisname, number>> = {
  schritt: 5.9,
  schleichen: -9.4,
  ziehen_holz: -5.6,
  ziehen_teppich: -11.1,
  stapeln: 1.4,
  graben: 1.2,
  brett_loest: -3.8,
  decke: -9.3,
  tuer: -8.7,
  geschenk_landet: -3.2,
  wunsch_erfuellt: -18.4,
  herz_verloren: -21.2,
  pruefen: -19.9,
  fund: -18,
  leer: -18,
  hochheben: -29.1,
  absetzen: -23.9,
  zappeln: -13.7,
  kippen: -1.4,
  rutschen: -7,
  aufwachen: -11.1,
  lampe: -7.8,
  wecker: -12.7,
  fernseher: -7.3,
  ball: -1.4,
  kiste_zu: -11.3,
  kiste_schuetteln: -4.9,
  ausgebrochen: -14,
  becher: 0.4,
  gefangen: -15.4,
  sieg_mensch: -17.1,
  sieg_alien: -20.3,
  zeichen: -16.4,
  uhr_knapp: 0,
  griff_anlauf: -10,
  kipp_warnung: -8,
};
export const STIMME_DB: Record<'mensch' | 'alien', Partial<Record<Stimmung, number>>> = { mensch: {
  ruhig: -11.4,
  froh: -11.8,
  verliebt: -12.1,
  neugierig: -10.3,
  misstrauisch: -9.1,
  beleidigt: -8.5,
  traurig: -11.5,
  muede: -11.5,
  schlaeft: -13.4,
  erschrocken: -7.4,
  stolz: -12.4,
}, alien: {
  ruhig: -12.6,
  froh: -12.2,
  verliebt: -12.5,
  neugierig: -11.5,
  misstrauisch: -10.6,
  beleidigt: -9.5,
  traurig: -12.3,
  muede: -12.3,
  schlaeft: -16.2,
  erschrocken: -7.6,
  stolz: -13.4,
} };
export const MUSIK_DB: Partial<Record<Stueckname, number>> = {
  tag: -12.4,
  nacht: -25.5,
  flucht: -9.1,
  ende: -13.9,
};
export const HERZ_DB = -5.8;
