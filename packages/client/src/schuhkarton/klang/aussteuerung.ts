/**
 * Wie laut jeder Laut des Aliens ist, gemessen am echten WebAudio und nicht nach Gefühl.
 *
 * Jede Zahl ist die Verstärkung in dB, mit der das rohe Rezept -23 LUFS trifft (lauteste 400 ms, BS.1770, Regler auf
 * 100). Erschrecken darf lauter sein (-19). Wer ein Rezept in stimme.ts ändert, misst neu:
 * messen.ts hat die Geräte dafür. Die Pegel aller übrigen Klänge stehen in jagd/klang/aussteuerung.ts.
 */
import type { Stimmung } from './stimme';

export const STIMME_DB: Record<'mensch' | 'alien', Partial<Record<Stimmung, number>>> = { mensch: {
  froh: -11.8,
  neugierig: -10.3,
  beleidigt: -8.5,
  erschrocken: -7.4,
}, alien: {
  froh: -12.2,
  neugierig: -11.5,
  beleidigt: -9.5,
  erschrocken: -7.6,
} };
