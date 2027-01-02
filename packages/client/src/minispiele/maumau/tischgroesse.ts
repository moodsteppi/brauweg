/**
 * Wie groß der Mau-Mau-Tisch beim Start wird und wie viele Startkarten er
 * verträgt (02.01.2027).
 *
 * Die Einstellungen kannten nur „mit Bots oder nicht“ und rechneten online mit
 * der Gruppengröße. Allein ließen sich so sieben Karten wählen, die Suche baut
 * aber Vierertische — das Modul lehnte den Tisch erst nach dem Countdown ab.
 */

/** Wer freie Plätze füllt; `keine` = „Nur wir“. */
export type Auffuellen = 'bots' | 'online' | 'keine';

/** `suchSitze` in game-maumau: Online-Suche und Bot-Tisch ohne Wahl sind zu viert. */
const SUCH_SITZE = 4;
/** Mehr Karten auf allen Händen zusammen lehnt `validateConfig` ab. */
const KARTEN_AUF_HAENDEN = 27;

/** Dieselbe Reihenfolge wie `tischSitze` in server/src/gruppe/dienst.ts. */
export function mauTischgroesse(auffuellen: Auffuellen, gruppe: number, sitze?: number): number {
  // Allein gibt es kein „Nur wir“; die Startseite sucht dann online.
  if (auffuellen === 'keine' && gruppe >= 2) return gruppe;
  // Ist die Gruppe über die gewählten Plätze hinausgewachsen, gilt die Wahl nicht mehr.
  if (auffuellen === 'bots' && sitze !== undefined && sitze >= gruppe) return sitze;
  return Math.max(SUCH_SITZE, gruppe);
}

export function maxStartKarten(tisch: number): number {
  return Math.min(7, Math.floor(KARTEN_AUF_HAENDEN / Math.max(2, tisch)));
}

/**
 * Der Regelsatz, wie ihn der Tisch verträgt. Andere Spiele und passende
 * Regelsätze kommen unverändert zurück (dasselbe Objekt).
 */
export function begrenzeStartKarten<T>(spiel: string, config: T, auffuellen: Auffuellen, gruppe: number, sitze?: number): T {
  if (spiel !== 'maumau' || typeof config !== 'object' || config === null) return config;
  const karten = (config as { startKarten?: unknown }).startKarten;
  const max = maxStartKarten(mauTischgroesse(auffuellen, gruppe, sitze));
  return typeof karten === 'number' && karten > max ? { ...config, startKarten: max } : config;
}
