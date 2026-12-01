/**
 * Bot-Stufen der Kartenspiele — welche Spiele die Wahl anbieten und welcher
 * Satz eine Stufe beschreibt.
 *
 * Bis zum 30.11.2026 gab es die Wahl nur beim Doppelkopf, weil nur dort die
 * Stufen unterschiedlich spielten. Seit Skat, Zauberer und Cambio rechnende
 * Bots haben (packages/game-api/src/suche), unterscheiden sich die Stufen auch
 * dort: Standard rechnet kurz, Experte halb, Genie voll (`stufenBudget`).
 * Neue Tische dieser Spiele starten auf Genie — Robins Vorgabe: Wer gegen
 * Bots spielt, bekommt zuerst den starken Gegner.
 */

import type { BotLevel } from './protocol';

/** Spiele mit Stufenwahl am Tisch und in der Lobby. */
export const STUFEN_SPIELE: ReadonlySet<string> = new Set(['doppelkopf', 'skat', 'wizard', 'cambio']);

/** Stufe, mit der ein neuer Tisch dieses Spiels startet, solange nichts gemerkt ist. */
export function vorgabeStufe(gameId: string): BotLevel {
  return STUFEN_SPIELE.has(gameId) ? 'genie' : 'standard';
}

/**
 * Schluessel fuer den Satz unter einer Stufe. Doppelkopf behaelt seine
 * bisherigen Schluessel (`tisch.botStufe.<stufe>.text`), die anderen Spiele
 * haben eigene — was ein Skat-Genie tut, ist etwas anderes als ein Doko-Genie.
 */
export function stufenTextSchluessel(gameId: string, stufe: BotLevel): string {
  return gameId === 'doppelkopf' ? `tisch.botStufe.${stufe}.text` : `tisch.botStufe.${gameId}.${stufe}.text`;
}
