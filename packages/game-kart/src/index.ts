/**
 * Pinguin-Kartrennen — der Server-Teil. Reine Logikbibliothek: kein Netz,
 * keine Datenbank, keine Uhr. Gefahren wird auf den Geräten
 * (`packages/client/src/minispiele/kart/`), hier liegen Sitze, Start und
 * Zielzeiten (partie.ts).
 */

export * from './partie.js';
export { kart, type KartView } from './adapter.js';
