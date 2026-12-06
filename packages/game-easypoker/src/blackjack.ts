/**
 * Blackjack-Wert fuer Blackjack-Poker (Tom, 05.12.2026).
 *
 * Gezaehlt werden NUR die eigenen Karten: die zwei Handkarten und was in der
 * Ziehphase dazukam. Das Brett zaehlt nicht. Ass 1 oder 11, Bilder 10.
 * Ein "natuerlicher" Blackjack (Ass und Zehnerkarte als die ersten zwei
 * Karten) schlaegt eine erzogene 21.
 */

import { type Karte, rang } from './karten.js';

export interface BlackjackWert {
  /** Bester Wert bis 21; ueber 21, wenn es keinen gibt. */
  readonly wert: number;
  readonly bust: boolean;
  /** Ass + Zehnerkarte als die ersten zwei Karten, ohne gezogen zu haben. */
  readonly natuerlich: boolean;
}

function punkte(karte: Karte): number {
  const r = rang(karte.wert);
  if (r === 14) return 1;
  return r >= 10 ? 10 : r;
}

export function blackjackWert(hand: readonly Karte[], gezogen: readonly Karte[] = []): BlackjackWert {
  const alle = [...hand, ...gezogen];
  let wert = alle.reduce((s, k) => s + punkte(k), 0);
  // Ein Ass als 11 zaehlen, wenn es passt — zwei als 11 wuerden immer ueberkaufen.
  if (alle.some((k) => rang(k.wert) === 14) && wert + 10 <= 21) wert += 10;
  return { wert, bust: wert > 21, natuerlich: gezogen.length === 0 && hand.length === 2 && wert === 21 };
}

/** > 0, wenn a besser ist; 0 bei Gleichstand. Ein Bust ist schlechter als alles. */
export function vergleicheBlackjack(a: BlackjackWert, b: BlackjackWert): number {
  if (a.bust || b.bust) return (a.bust ? 0 : 1) - (b.bust ? 0 : 1);
  if (a.wert !== b.wert) return a.wert - b.wert;
  return (a.natuerlich ? 1 : 0) - (b.natuerlich ? 1 : 0);
}
