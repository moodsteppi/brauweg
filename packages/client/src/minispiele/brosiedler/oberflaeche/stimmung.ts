/**
 * Brosiedler-Oberfläche: Tageszeit und Wetter aus der Spielzeit.
 *
 * Beides ist Optik (Plan „Neu am 29.11.“: Tag/Nacht, Regen, Nebel) und hat
 * keine Regel im Kern. Es folgt trotzdem dem Takt und nicht der Uhr des
 * Geräts: Wer pausiert, hält auch die Sonne an, und ein geladener Spielstand
 * steht im selben Licht wie beim Speichern.
 */

import type { Wetter } from '../buehne/welt';

/** Ein Tag dauert 24 Spielminuten — lang genug, dass die Nacht nicht stört, kurz genug, dass man sie erlebt. */
export const TAGESLAENGE = 24 * 60;
/** Das Spiel beginnt am Vormittag. */
const TAGESBEGINN = 0.32;
/** Das Wetter wechselt höchstens alle acht Spielminuten. */
export const WETTERDAUER = 8 * 60;

/** 0–1, 0 = Mitternacht, 0,5 = Mittag (wie `tageszeit` der Bühne). */
export function tageszeit(takt: number): number {
  const t = (takt / TAGESLAENGE + TAGESBEGINN) % 1;
  return t < 0 ? t + 1 : t;
}

function zufall(n: number): number {
  let h = Math.imul(n ^ 0x2545f491, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca77);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/**
 * Wetter je Abschnitt, fest aus Saat und Abschnitt. Meist klar: Regen und
 * Nebel sind Stimmung, und zu viel davon macht die Karte schwer lesbar. Die
 * erste Viertelstunde bleibt immer klar — der erste Eindruck soll Sonne sein.
 */
export function wetter(takt: number, saat: number): Wetter {
  if (takt < 15 * 60) return 'klar';
  const z = zufall(Math.floor(takt / WETTERDAUER) * 7919 + saat);
  if (z < 0.58) return 'klar';
  if (z < 0.82) return 'wolkig';
  if (z < 0.93) return 'regen';
  return 'nebel';
}
