/**
 * Gemerkte Bot-Stärke für Runden gegen Bots (Allein, Probe, Cup). Robin, 09.12.2026: In Bot-Runden ist die Stärke
 * einstellbar — Leicht, Mittel, Schwer oder gemischt (je einer, die Vorgabe). Online gibt es keine Wahl, dort
 * würfelt `zufallsStufe` in rennen.ts je Bot.
 *
 * Eigene kleine Datei statt in rennen.ts: Die Rennlogik läuft auch in Tests und im Bot-Messlauf ohne Browser.
 */
import type { BotWahl } from './rennen';

const SCHLUESSEL = 'brauweg.kart.bots';
export const BOT_WAHLEN: readonly { wert: BotWahl; name: string }[] = [
  { wert: 'gemischt', name: 'Gemischt' },
  { wert: 'leicht', name: 'Leicht' },
  { wert: 'mittel', name: 'Mittel' },
  { wert: 'schwer', name: 'Schwer' },
];

export function gemerkteBotWahl(): BotWahl {
  try {
    const w = globalThis.localStorage?.getItem(SCHLUESSEL);
    return BOT_WAHLEN.some((b) => b.wert === w) ? (w as BotWahl) : 'gemischt';
  } catch {
    return 'gemischt';
  }
}

export function botWahlMerken(w: BotWahl): void {
  try {
    globalThis.localStorage?.setItem(SCHLUESSEL, w);
  } catch {
    // Privater Modus ohne Speicher: Dann gilt die Wahl nur für diese Runde.
  }
}
