/**
 * Oben im Haus, unten im Tunnel oder in den Rohren: Von einer Ebene sieht man nicht auf die andere. Für die Regeln liegen die Rohre tief unter dem Haus
 * (rohre.ts im Kern), im Bild aber genau da, wo sie wirklich sind, in Mauern und Möbeln, ihr Boden auf Höhe der Dielen. So bleibt man beim Hineinlaufen auf
 * derselben Höhe, und die Kamera springt nicht.
 */
import { imRohr, ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';

export type Ebene = 'oben' | 'tunnel' | 'rohr';
export const ebeneVon = (y: number): Ebene => (imRohr(y) ? 'rohr' : untenDrin(y) ? 'tunnel' : 'oben');
/** So hoch steht im Bild, wer für die Regeln auf `y` steht. */
export const bildhoehe = (y: number): number => (imRohr(y) ? y - ROHREBENE : y);
