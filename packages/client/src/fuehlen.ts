/**
 * Haptik fuer Spielereignisse — ein Anlass, ein Muster.
 *
 * Seit dem 06.12.2026, zuerst fuer Mememory. Ueber `navigator.vibrate`, weil
 * die iOS-App genau das auf die Taptic Engine brueckt; Safari im Browser
 * kennt `vibrate` nicht, dort passiert schlicht nichts. Die Muster stehen
 * hier und nicht am Aufrufer, damit sich ein Paar in jedem Spiel gleich
 * anfuehlt — wer ein Spiel dazunimmt, ergaenzt einen Anlass statt eine Zahl
 * zu erfinden.
 */

export type FuehlAnlass = 'paar' | 'sieg';

/** Leichtes Ticken fuer ein Paar, kraeftig fuer den Sieg. */
export const FUEHL_MUSTER: Readonly<Record<FuehlAnlass, number | readonly number[]>> = {
  paar: 30,
  sieg: [120, 80, 120, 80, 200],
};

export function fuehlen(anlass: FuehlAnlass): void {
  if (typeof navigator === 'undefined') return;
  try {
    navigator.vibrate?.(FUEHL_MUSTER[anlass] as number | number[]);
  } catch {
    /* Manche Browser werfen ohne Nutzergeste. Haptik ist Beiwerk. */
  }
}
