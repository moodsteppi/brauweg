/**
 * Welche Figur ein Mensch trägt. Das ist reine Ansicht: Keine Regel fragt danach, und der Sitz (MenschId) bleibt, was er ist. Jede Figur gibt
 * es je Raum nur einmal. Wer welche bekommt, steht allein hier, damit Warteraum und Runde dasselbe sagen.
 */
import type { SkinId } from './typen.js';

/** Mehr als Plätze: Auch die Aliens haben eine ausgesucht, für die Runde, in der sie Mensch sind, und wer als Letzter kommt, soll noch wählen können. */
export const SKINS: readonly SkinId[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
export const istSkin = (v: unknown): v is SkinId => SKINS.some((s) => s === v);

/** Erst die Wünsche, der erste gewinnt; wer keinen hat oder zu spät kam, nimmt die nächste freie Figur. */
export function verteileSkins(wuensche: readonly (SkinId | null)[]): SkinId[] {
  const weg = new Set<SkinId>(), nimm = (s: SkinId | null): SkinId | null => { if (s === null || weg.has(s)) return null; weg.add(s); return s; };
  return wuensche.map(nimm).map((s) => s ?? nimm(SKINS.find((f) => !weg.has(f)) ?? null) ?? 0);
}
