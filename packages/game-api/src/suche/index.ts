/**
 * Suchkern fuer Bots mit verdeckten Karten.
 *
 * Gebaut fuer Doppelkopf und Skat (seit dem 29.11.2026), aber bewusst ohne
 * ein einzelnes Spiel: Zauberer, Cambio und Poker sollen ihn spaeter genauso
 * nutzen. Die drei Bausteine:
 *
 * - `verteileKarten` zieht eine Verteilung der unbekannten Karten, die zu
 *   allem passt, was am Tisch zu sehen war (Determinisierung).
 * - `StichLoeser` rechnet ein Stichspiel mit offenen Karten durch
 *   (Alpha-Beta, Transpositionstabelle, Tiefenbegrenzung).
 * - `pimcSuche` ist die Schleife darum: ziehen, rechnen, mitteln, mit
 *   Zeitbudget und fruehem Aufhoeren.
 */

export * from './zufall.js';
export * from './verteilen.js';
export * from './stichspiel.js';
export * from './pimc.js';
