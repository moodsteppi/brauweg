import { kann } from './plattform';

/**
 * Spiele, die in der App gar nicht auftauchen sollen — auch nicht in der
 * eigenen Statistik oder unter „Deine Spiele" (Emile, 22.10.2026).
 *
 * Nur die Partykiste: Sie steht in der App auf „Kommt bald" (FREIGABE im
 * Server), und als Trinkspiel soll sie dort nirgends mehr zu sehen sein. Die
 * übrigen „Bald"-Spiele (Eiland, Golf …) bleiben in der Statistik — wer sie
 * auf der Webseite gespielt hat, soll seine Partien sehen.
 *
 * Welche Plattform was zeigt, steht seit dem 05.12.2026 in plattform.ts.
 */
export function inAppSichtbar(gameId: string): boolean {
  // In beiden Apps sichtbar (wie der Server in `plattformErlaubt`), auf der
  // Webseite nur auf Staging.
  if (gameId === 'wuerfelglanz') return kann('wuerfelglanz') || window.location.hostname === 'staging.brauweg-spielen.de';
  if (gameId === 'partykiste') return kann('partykiste');
  return true;
}
