/** Wer auf der Kreatur sitzt, kommt durch ganz andere Öffnungen hinaus als zu Fuß: Diese und nur diese zeigen ihm dann Pfeile und Karte (lage.ts, Minikarte.tsx). Welche offen sind, weiß der Kern. */
import { RITTAUSGAENGE, rittOffen } from '@brauweg/schuhkarton-kern/jagd/ritt';
import type { Ausgangfarbe, MenschSicht, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

/** `farbe`: die des Ausgangs, wenn er in dieser Runde eine hat und man sie kennt, sonst die der Kreatur. */
export interface Rittweg { nr: number; ort: Punkt3; farbe: Ausgangfarbe | null }
export const reitetGerade = (f: Pick<MenschSicht, 'ritt'> | null): boolean => f?.ritt !== undefined && f.ritt !== null;
export const rittwege = ({ durchgaenge, flieger }: Pick<Sicht, 'durchgaenge' | 'flieger'>): Rittweg[] =>
  RITTAUSGAENGE.filter((a) => rittOffen(a, durchgaenge, flieger)).map(({ nr, ort, durchgang }) => ({ nr, ort, farbe: durchgang === null ? null : durchgaenge[durchgang]?.farbe ?? null }));
