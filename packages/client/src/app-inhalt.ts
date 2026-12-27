import { inApp } from './laufzeit';

/**
 * Die App ist jugendfrei (Tom, 27.12.2026): Partykiste ohne Trinkmodus und nur
 * mit harmlosen Texten. Erzwingen tut das der Server (`APP_JUGENDFREI`,
 * games/registry.ts) — aber erst der neue. Apple prüft eine App-Version gegen
 * die Produktion, und die hat dann noch den alten Stand. Bis dorthin muss der
 * Client selbst den richtigen Regelsatz schicken; danach ist es nur doppelt.
 */

/** Hat dieses Spiel in der App einen gezähmten Regelsatz? */
export function appZaehmt(gameId: string): boolean {
  return inApp && gameId === 'partykiste';
}

/** Den Regelsatz für die App zähmen; auf der Webseite und sonst unverändert. */
export function jugendfrei(gameId: string, config: unknown): unknown {
  if (!appZaehmt(gameId) || typeof config !== 'object' || config === null) return config;
  const regeln = config as Record<string, unknown>;
  return {
    ...regeln,
    trinkmodus: false,
    inhaltsHaerte: 1,
    // Die Eskalation geht am Ende immer auf „derb", egal was eingestellt ist.
    ...(regeln.modus === 'eskalation' ? { modus: 'turnier', variante: 'turnier' } : {}),
  };
}

/** Gibt es diese Spielart hier? In der App keine Eskalation, siehe oben. */
export function spielartErlaubt(gameId: string, art: string): boolean {
  return !(appZaehmt(gameId) && art === 'eskalation');
}
