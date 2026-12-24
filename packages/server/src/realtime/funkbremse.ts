/**
 * Bremse des Kartfunks: ein Guthaben, das alle `KARTFUNK_ABSTAND_MS` um einen Funk waechst, hoechstens auf
 * `KARTFUNK_STOSS`. Planmaessig kommt der Funk 30-mal je Sekunde (seit dem 08.12.2026, vorher 15), dazu ein
 * Ereignis ausser der Reihe; 40 je Sekunde laesst dafuer Luft, und mehr ist kein Funk mehr.
 *
 * Bis zum 08.12.2026 stand hier ein fester Mindestabstand von 40 ms. Der warf genau die Nachrichten weg,
 * die nach einem kurzen Stocken im Handynetz dicht hintereinander ankommen — auch die mit einem gezuendeten
 * Item, das drueben dann nie flog. Das Guthaben laesst einen kurzen Stoss durch und bremst trotzdem Dauerfeuer.
 *
 * Eigene Datei und ohne eigene Uhr seit dem 24.12.2026: Im Gateway liess sich die Bremse nur gegen die echte
 * Zeit pruefen, und auf einem vollen CI-Rechner fuellte sich das Guthaben, waehrend der Test noch schickte.
 */
export const KARTFUNK_ABSTAND_MS = 25;
export const KARTFUNK_STOSS = 8;

export interface FunkStand {
  /** Wann das Guthaben zuletzt aufgefuellt wurde. */
  readonly aufgefuellt: number;
  /** So viele Funke duerfen gerade noch durch. */
  readonly guthaben: number;
}

/** Stand einer frischen Verbindung: volles Guthaben. */
export const FUNK_ANFANG: FunkStand = { aufgefuellt: 0, guthaben: KARTFUNK_STOSS };

/** Ein Funk kommt zur Zeit `jetzt` an: Darf er durch, und wie steht das Guthaben danach? */
export function funkBremse(stand: FunkStand, jetzt: number): { readonly durch: boolean; readonly stand: FunkStand } {
  let { aufgefuellt, guthaben } = stand;
  const zuwachs = Math.floor((jetzt - aufgefuellt) / KARTFUNK_ABSTAND_MS);
  // Nur bei echtem Zuwachs weiterstellen: Sonst schoebe jeder verworfene Funk das Nachfuellen vor sich her.
  if (zuwachs > 0) {
    guthaben = Math.min(KARTFUNK_STOSS, guthaben + zuwachs);
    aufgefuellt = jetzt;
  }
  if (guthaben < 1) return { durch: false, stand: { aufgefuellt, guthaben } };
  return { durch: true, stand: { aufgefuellt, guthaben: guthaben - 1 } };
}
