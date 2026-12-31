/**
 * Woher ein Besuch kommt — als Topf, nie als Adresse (11.12.2026; Server:
 * `QUELLEN` in packages/server/src/http/statistik-routen.ts).
 *
 * `document.referrer` kann Suchbegriffe, Profilnamen oder Kennungen tragen.
 * Deshalb verlaesst nur der Topf das Geraet. Ein neuer Topf ist eine Zeile
 * hier UND eine in `QUELLEN` beim Server — fehlt sie dort, verwirft der Server
 * den ganzen Besuch (und zaehlt ihn gar nicht, statt falsch).
 */

export type Quelle =
  | 'direkt'
  | 'flyer'
  | 'google'
  | 'bing'
  | 'duckduckgo'
  | 'ecosia'
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'whatsapp'
  | 'youtube'
  | 'reddit'
  | 'x'
  | 'discord'
  | 'twitch'
  | 'appstore'
  | 'playstore'
  | 'eigene'
  | 'andere';

/** Endungen des Hostnamens → Topf. Reihenfolge egal, Treffer ist eindeutig. */
const TOEPFE: readonly [RegExp, Quelle][] = [
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)ecosia\.org$/, 'ecosia'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'facebook'],
  [/(^|\.)(whatsapp\.com|whatsapp\.net|wa\.me)$/, 'whatsapp'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, 'x'],
  [/(^|\.)(discord\.com|discord\.gg|discordapp\.com)$/, 'discord'],
  [/(^|\.)twitch\.tv$/, 'twitch'],
  [/(^|\.)apps\.apple\.com$/, 'appstore'],
  [/(^|\.)play\.google\.com$/, 'playstore'],
  // Eigene Seiten: Linktree, Flyerweiche, die zweite Domain.
  [/(^|\.)(broweggames\.de|brauweg-spielen\.de|broweg\.de)$/, 'eigene'],
];

/**
 * Ordnet einen Verweis zu. `flyer` gewinnt, wenn der Aufruf ueber einen
 * Werbelink kam (`?q=flyer-…`, herkunft.ts): Die Flyerweiche leitet weiter,
 * und dann staende sonst „eigene“ da.
 */
export function quelleAus(referrer: string, werbeKennung: string | null): Quelle {
  if (werbeKennung?.startsWith('flyer')) return 'flyer';
  if (!referrer) return 'direkt';
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return 'andere';
  }
  // Der Play Store liegt unter google — erst die genauere Regel.
  if (/(^|\.)play\.google\.com$/.test(host)) return 'playstore';
  for (const [muster, topf] of TOEPFE) if (muster.test(host)) return topf;
  return 'andere';
}
