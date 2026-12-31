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

/** Piratenbucht: Palmengruppe, Dschungelfelsen, Buschhügel, Tempelruine, Felsen mit Palmen, Ausguck. */
export const BUCHT_ATLAS: readonly Atlasteil[] = [
  { u0: 0.0169, v0: 0.5596, u1: 0.3099, v1: 0.9707, seiten: 1.069 },
  { u0: 0.3626, v0: 0.5596, u1: 0.6263, v1: 0.9697, seiten: 0.964 },
  { u0: 0.6725, v0: 0.5000, u1: 0.9889, v1: 0.8730, seiten: 1.272 },
  { u0: 0.0117, v0: 0.0674, u1: 0.3255, v1: 0.4385, seiten: 1.268 },
  { u0: 0.3496, v0: 0.0674, u1: 0.6523, v1: 0.4727, seiten: 1.120 },
  { u0: 0.7005, v0: 0.0615, u1: 0.9368, v1: 0.5020, seiten: 0.805 },
];

/** Burghof (07.12.): Eichengruppe, Windmühle, Birken mit Hecke und Zaun, Kapelle, Turmruine auf Fels, Tannen mit Heuballen. */
export const BURG_ATLAS: readonly Atlasteil[] = [
  { u0: 0.0111, v0: 0.5654, u1: 0.3112, v1: 0.8984, seiten: 1.352 },
  { u0: 0.3809, v0: 0.5645, u1: 0.6165, v1: 0.9453, seiten: 0.928 },
  { u0: 0.6699, v0: 0.5654, u1: 0.9870, v1: 0.8857, seiten: 1.485 },
  { u0: 0.0306, v0: 0.0908, u1: 0.3229, v1: 0.4619, seiten: 1.182 },
  { u0: 0.3496, v0: 0.0918, u1: 0.6471, v1: 0.4492, seiten: 1.249 },
  { u0: 0.6862, v0: 0.0898, u1: 0.9857, v1: 0.4492, seiten: 1.250 },
];

/** Wolkeninsel (07.12.): Blütenbäume, Windmühle, Zypressen mit Bank, Tempel, Wasserfallfelsen, Wolkenbank. */
export const WOLKE_ATLAS: readonly Atlasteil[] = [
  { u0: 0.0215, v0: 0.5420, u1: 0.3177, v1: 0.8379, seiten: 1.502 },
  { u0: 0.3750, v0: 0.5420, u1: 0.6243, v1: 0.8926, seiten: 1.067 },
  { u0: 0.6895, v0: 0.5420, u1: 0.9622, v1: 0.9180, seiten: 1.088 },
  { u0: 0.0306, v0: 0.1045, u1: 0.3034, v1: 0.4150, seiten: 1.318 },
  { u0: 0.3470, v0: 0.1045, u1: 0.6426, v1: 0.3828, seiten: 1.593 },
  { u0: 0.6725, v0: 0.1055, u1: 0.9766, v1: 0.3477, seiten: 1.883 },
];
