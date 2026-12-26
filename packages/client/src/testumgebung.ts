/**
 * Welche Adressen zu einer Testumgebung gehören — die EINE Stelle dafür.
 *
 * Bis zum 26.12.2026 stand `staging.brauweg-spielen.de` an acht Stellen im
 * Client, mal genau verglichen, mal mit `startsWith('staging.')`. Mit
 * dev.brauweg-spielen.de als zweiter Testumgebung (docs/dev-umgebung.md) hätte
 * man alle acht finden müssen, und eine vergessene fällt nicht auf: Auf dev
 * fehlt dann still ein Knopf.
 *
 * **Eine Liste des Erlaubten, genau verglichen:** Ein Anfangsvergleich ließe
 * `dev.beispiel.de` durch, und wer aufzählt, was die Produktion ist, vergisst
 * eine Adresse — die nächste neue Domain stünde offen (werkzeug-zugang.ts).
 *
 * Importiert bewusst nichts: Der Host kommt vom Aufrufer, denn mal zählt die
 * Seite, mal der Server der App (`apiBase`).
 */
const TEST_ADRESSEN: ReadonlySet<string> = new Set(['staging.brauweg-spielen.de', 'dev.brauweg-spielen.de']);

/** staging oder dev im Netz, OHNE den eigenen Rechner — für Stellen, an denen localhost nie galt. */
export function istTestAdresse(host: string): boolean {
  return TEST_ADRESSEN.has(host.toLowerCase());
}

/** staging, dev oder der eigene Rechner. */
export function istTestumgebung(host: string): boolean {
  return istTestAdresse(host) || host === 'localhost' || host === '127.0.0.1';
}
