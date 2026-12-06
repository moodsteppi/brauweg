/**
 * Wann ein Mememory-Bot ein Meme wirft.
 *
 * Bis zum 06.12.2026 warf jeder Bot bei JEDEM Paar sein Jubel-Meme (vier
 * Paare, viermal dasselbe Bild) und rief dazu alle dreieinhalb Sekunden mit
 * 35 % dazwischen. Das war eine Uhr, kein Gegenueber. Jetzt wirft er wie ein
 * Mensch: wenn etwas passiert ist — eine Serie, ein deutlicher Vorsprung,
 * ein Patzer des Gegners, das Ende. Dasselbe Bild mehrmals hintereinander
 * bleibt erlaubt (Menschen machen das auch), nur kein Dauerfeuer: hoechstens
 * drei Wuerfe kurz hintereinander, danach eine Pause.
 *
 * Eigene Datei ohne React, damit die Regeln einen Test bekommen, ohne den
 * Bildschirm mitzuziehen.
 */

/** Warum ein Bot wirft. Die Gurtfaecher dazu stehen in `GURTFACH`. */
export type BotAnlass = 'paar' | 'serie' | 'fuehrt' | 'patzer' | 'sieg' | 'niederlage' | 'zwischenruf';

/**
 * Wie wahrscheinlich ein Anlass wirklich zum Wurf wird.
 *
 * Ein einzelnes Paar ist kein Grund zum Jubeln — erst die Serie oder der
 * Vorsprung. Der Patzer des Gegners lockt nicht immer: Wer bei jedem
 * Fehlgriff lacht, wirkt wie ein Automat.
 */
export const WURF_CHANCE: Readonly<Record<BotAnlass, number>> = {
  paar: 0.2,
  serie: 0.85,
  fuehrt: 0.6,
  patzer: 0.35,
  sieg: 1,
  niederlage: 0.7,
  zwischenruf: 1,
};

/** Welches der drei Bot-Memes zu welchem Anlass passt. */
export const GURTFACH: Readonly<Record<BotAnlass, 'gut' | 'schlecht' | 'spam'>> = {
  paar: 'gut',
  serie: 'gut',
  fuehrt: 'gut',
  sieg: 'gut',
  patzer: 'spam',
  zwischenruf: 'spam',
  niederlage: 'schlecht',
};

/** So viele Wuerfe duerfen kurz hintereinander kommen … */
export const SALVE_MAX = 3;
/** … innerhalb dieses Fensters … */
export const SALVE_FENSTER_MS = 6000;
/** … und danach ist so lange Ruhe. */
export const SALVE_PAUSE_MS = 12_000;

/**
 * Zwischenruf ohne Anlass: alle fuenf Sekunden eine Probe mit 5 %, also im
 * Schnitt einer in hundert Sekunden. Vorher war es einer in zehn.
 */
export const ZWISCHENRUF_TAKT_MS = 5000;
export const ZWISCHENRUF_CHANCE = 0.05;

/** Ab so vielen Paaren Vorsprung „fuehrt" ein Bot deutlich. */
export const VORSPRUNG_DEUTLICH = 3;

/**
 * Darf ein Bot jetzt werfen?
 *
 * `wuerfe` sind die Zeitpunkte seiner bisherigen Wuerfe, aufsteigend. Lagen
 * die letzten drei innerhalb des Fensters, ist bis zum Ende der Pause Schluss.
 */
export function darfWerfen(wuerfe: readonly number[], jetzt: number): boolean {
  const letzte = wuerfe.slice(-SALVE_MAX);
  if (letzte.length < SALVE_MAX) return true;
  const salve = letzte[SALVE_MAX - 1]! - letzte[0]! <= SALVE_FENSTER_MS;
  return !salve || jetzt - letzte[SALVE_MAX - 1]! >= SALVE_PAUSE_MS;
}

/**
 * Der Anlass nach einem eigenen Paar des Bots.
 *
 * `serie` zaehlt die Paare, die dieser Bot ohne Fehlgriff hintereinander
 * geholt hat (das gerade gefundene eingeschlossen), `vorsprung` seine Punkte
 * minus die des besten Gegners NACH diesem Paar.
 */
export function anlassNachPaar(serie: number, vorsprung: number): BotAnlass {
  if (serie >= 2) return 'serie';
  if (vorsprung >= VORSPRUNG_DEUTLICH) return 'fuehrt';
  return 'paar';
}
