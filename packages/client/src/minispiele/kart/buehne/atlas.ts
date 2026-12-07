/**
 * Bildausschnitte der gemalten Aufsteller (Aufsteller.tsx), aus dem Alphakanal
 * gemessen: u/v 0–1 mit v von unten, `seiten` = Breite/Höhe des Teils.
 */
import type { Atlasteil } from './Aufsteller';

/** Bergwerk: Felsnadel, Tannengruppe, Felskopf, drei Tannen, Blockhalde mit Schnee, Karren zwischen Felsen. */
export const BERG_ATLAS: readonly Atlasteil[] = [
  { u0: 0.0462, v0: 0.5605, u1: 0.2845, v1: 0.9434, seiten: 0.934 },
  { u0: 0.3490, v0: 0.5605, u1: 0.6380, v1: 0.9043, seiten: 1.261 },
  { u0: 0.6725, v0: 0.5625, u1: 0.9707, v1: 0.7881, seiten: 1.983 },
  { u0: 0.0312, v0: 0.0908, u1: 0.2858, v1: 0.4678, seiten: 1.013 },
  { u0: 0.3320, v0: 0.0928, u1: 0.6680, v1: 0.3955, seiten: 1.665 },
  { u0: 0.6654, v0: 0.0898, u1: 0.9824, v1: 0.3740, seiten: 1.674 },
];
