import { inApp } from './laufzeit';
import { istTestAdresse } from './testumgebung';
import { gibtEsHier } from './umfang';

/**
 * Darf dieses Spiel hier überhaupt auftauchen — auch in der eigenen Statistik
 * oder unter „Deine Spiele" (Emile, 22.10.2026)?
 *
 * Welche Spiele es in der App nicht gibt, sagt der Server (`nichtHier`), seit
 * dem 27.12.2026 Poker. Bis dahin stand hier die Partykiste als Trinkspiel von
 * Hand; sie ist in der App jetzt jugendfrei und deshalb zu sehen. Die
 * „Bald"-Spiele (Eiland, Golf …) bleiben in der Statistik — wer sie auf der
 * Webseite gespielt hat, soll seine Partien sehen.
 */
export function inAppSichtbar(gameId: string): boolean {
  // In beiden Apps sichtbar (Android seit dem 05.12.2026, wie der Server in
  // `plattformErlaubt`), auf der Webseite nur auf staging und dev.
  if (gameId === 'wuerfelglanz') return inApp || istTestAdresse(window.location.hostname);
  return gibtEsHier(gameId);
}
