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
export const ZIEL_MUSIK: Record<Stueckname, number> = { tag: -24, nacht: -35, flucht: -19, ende: -27 };
export const ZIEL_HERZ = -23;
/** Kein einzelner Klang geht mit seiner Spitze darüber (dBFS), damit der Begrenzer bei ihm ruht. */
export const SPITZE_HOECHSTENS = -3.5;

export const EREIGNIS_DB: Partial<Record<Ereignisname, number>> = {};
export const STIMME_DB: Record<'mensch' | 'alien', Partial<Record<Stimmung, number>>> = { mensch: {}, alien: {} };
export const MUSIK_DB: Partial<Record<Stueckname, number>> = {};
export const HERZ_DB = 0;
