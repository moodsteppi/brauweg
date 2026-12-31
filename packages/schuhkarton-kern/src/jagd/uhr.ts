/**
 * Die Uhr der Runde: erst die Spielzeit mit dem Endspurt am Schluss, dann die Verlängerung. In ihr gibt es kein nächstes Leben mehr: Wer gefangen wird, ist raus, und wer
 * bei ihrem Beginn im Schuhkarton sitzt oder in der Hand hängt, auch (fangen.ts).
 * Rechnen Server und Gerät dasselbe, muss niemand sie jeden Takt schicken (sichtpost.ts).
 */
import type { Phase, Uhr } from './typen.js';
import { RUNDE } from './werte.js';

const r3 = (v: number): number => Math.round(v * 1000) / 1000 || 0;

/** `rest`: Sekunden bis zum Ende dieses Abschnitts, also erst der Spielzeit und dann der Verlängerung. */
export function uhrstand({ dauer, verlaengerung }: Pick<Uhr, 'dauer' | 'verlaengerung'>, zeit: number): { phase: Exclude<Phase, 'ende'>; rest: number } {
  const rest = r3(dauer - zeit);
  if (rest > 0 || verlaengerung <= 0) return { phase: rest <= RUNDE.endspurt ? 'endspurt' : 'spiel', rest: Math.max(0, rest) };
  return { phase: 'verlaengerung', rest: Math.max(0, r3(dauer + verlaengerung - zeit)) };
}
/** Sekunden, bis wirklich Schluss ist; danach negativ. */
export const bisEnde = ({ zeit, uhr }: { zeit: number; uhr: Pick<Uhr, 'dauer' | 'verlaengerung'> }): number => uhr.dauer + uhr.verlaengerung - zeit;
