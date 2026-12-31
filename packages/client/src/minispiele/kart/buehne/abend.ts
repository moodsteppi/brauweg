/**
 * Abendstimmung im Burghof — erst ein Versuch zum Vergleichen (Robin, 07.12.2026, nach einem Clip, in dem
 * eine Gasse in acht Schichten von „Modell“ bis „Nachbearbeitung“ entsteht: Erst Licht, Nebel und Glühen
 * machen das Bild). Eingeschaltet mit `?abend` in der Adresse, auch auf staging, damit man ihn am Handy
 * neben dem Tag ansehen kann. Wird einmal beim Laden gelesen, wie die Qualitätsstufe.
 */

import { KART_MASS } from '../physik';
export const ABEND: boolean = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('abend');

/**
 * Versuch Maßstab (Robin, 07.12.: „unsere Größenproportionen sind unser größtes Problem … in den anderen Spielen
 * sind die Karts immer sehr klein im Verhältnis zur Landschaft“): Vorgabe ist `KART_MASS` (physik.ts);
 * `?mass=…` probiert auf der Probe-Seite andere Werte, aber nur fürs Bild — die Physik bleibt bei KART_MASS.
 */
export const MASS: number = (() => {
  if (typeof window === 'undefined') return KART_MASS;
  const w = Number(new URLSearchParams(window.location.search).get('mass'));
  return w > 0.3 && w <= 1.5 ? w : KART_MASS;
})();
