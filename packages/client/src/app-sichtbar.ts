import { inApp } from './laufzeit';
import { istTestAdresse } from './testumgebung';
import { tuerOffen } from './umfang';

/**
 * Spiele, die in der App gar nicht auftauchen sollen — auch nicht in der
 * eigenen Statistik oder unter „Deine Spiele" (Emile, 22.10.2026).
 *
 * Nur die Partykiste: Sie steht in der App auf „Kommt bald" (FREIGABE im
 * Server), und als Trinkspiel soll sie dort nirgends mehr zu sehen sein. Die
 * übrigen „Bald"-Spiele (Eiland, Golf …) bleiben in der Statistik — wer sie
 * auf der Webseite gespielt hat, soll seine Partien sehen.
 */
const IN_APP_AUSGEBLENDET: ReadonlySet<string> = new Set(['partykiste']);

export function inAppSichtbar(gameId: string): boolean {
  // In beiden Apps sichtbar (Android seit dem 05.12.2026, wie der Server in
  // `plattformErlaubt`), auf der Webseite nur auf staging und dev.
  if (gameId === 'wuerfelglanz') return inApp || istTestAdresse(window.location.hostname);
  // Seit dem 06.12.2026 steht die Partykiste auf Türchen 24 (Toms Kalender):
  // Öffnet der Server diese Tür, erscheint sie auch in der App — vorher nicht.
  return !inApp || !IN_APP_AUSGEBLENDET.has(gameId) || tuerOffen(gameId);
}
