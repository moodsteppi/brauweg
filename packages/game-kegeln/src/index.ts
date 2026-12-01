/**
 * @brauweg/game-kegeln — Server-Einstieg (lädt die Physik beim Import).
 * Der Client nimmt die Unterpfade (`/wertung`, `/partie`, `/bahn`, `/bot`,
 * `/physik`), damit Rapier erst mit der Bühne geladen wird.
 */
export { kegeln, SPIELARTEN } from './adapter.js';
export * from './wertung.js';
export * from './bahn.js';
export * from './partie.js';
export * from './bot.js';
export { Wurf, wurfRechnen, physikLaden, physikGeladen, AUFNAHME_JEDER, BILD_LAENGE, type Aufnahme } from './physik.js';
