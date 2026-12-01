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
/**
 * Hell ist es auf der Bühne von 0,22 bis 0,84 (Aufgang bis Abendrot). Gleich
 * schnell durchlaufen, stand die Karte über ein Drittel der Spielzeit im
 * Dunkeln — beim Anspielen am 29.11.2026 fast neun Minuten am Stück, in
 * denen man Straßen kaum sah. Jetzt gehört der Tag 84 % der Zeit, Dämmerung
 * und Nacht ziehen in knapp vier Minuten vorbei.
 */
const HELL_AB = 0.22;
const HELL_BIS = 0.84;
const TAG_ANTEIL = 0.84;
/** Das Spiel beginnt am Vormittag (Bühnenzeit 0,32). */
const TAGESBEGINN = ((0.32 - HELL_AB) / (HELL_BIS - HELL_AB)) * TAG_ANTEIL;
/** Das Wetter wechselt höchstens alle acht Spielminuten. */
export const WETTERDAUER = 8 * 60;

/** 0–1, 0 = Mitternacht, 0,5 = Mittag (wie `tageszeit` der Bühne). */
export function tageszeit(takt: number): number {
  let p = (takt / TAGESLAENGE + TAGESBEGINN) % 1;
  if (p < 0) p += 1;
  const t = p < TAG_ANTEIL ? HELL_AB + (p / TAG_ANTEIL) * (HELL_BIS - HELL_AB) : HELL_BIS + ((p - TAG_ANTEIL) / (1 - TAG_ANTEIL)) * (1 - (HELL_BIS - HELL_AB));
  return t % 1;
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
