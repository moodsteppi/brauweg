/**
 * BroLegends — der Server-Teil. Reine Logikbibliothek: kein Netz, keine
 * Datenbank, keine Uhr. Gekämpft wird auf den Geräten
 * (`packages/client/src/minispiele/brolegends/`), hier liegen Sitze, Start
 * und Ausgang (partie.ts).
 */

export * from './partie.js';
export { brolegends, type BroLegendsView } from './adapter.js';
