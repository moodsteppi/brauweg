/**
 * Welche Strecke gefahren wird, soweit es vor dem Tisch schon feststeht — und
 * der Anstoß zum Vorladen (vorladen.ts), ohne dass der Aufrufer three.js und
 * die Ladeliste in sein eigenes Bündel zieht: Startseite und BroRemote laden
 * `vorladen.ts` erst, wenn wirklich ein Kartrennen ansteht.
 *
 * Die Kennungen sind die des Moduls (`game-kart`, `STRECKEN`): burghof,
 * wolkeninsel, piratenbucht, bergwerk, burgnacht, sofie, weihnachtsmarkt, eisberg, goettingen. Die Spielart heißt bei
 * Einzelrennen wie ihre Strecke; ein Cup (`cup-bro`) trägt seine erste
 * Strecke als `config.strecke`.
 */

/**
 * BroRemote-Kart: Reihenfolge der Strecken, wie die Lobby sie als `karte` schickt und der Raum sie in den Seed legt
 * (broremote-kern, Rest durch 6). Hier statt in KartArena, damit die Lobby sie kennt, ohne die Arena zu laden.
 * Neue Strecken nur hinten anhängen und den Rest im Kern mitziehen: Die Stelle in der Liste ist der Rest im Seed.
 */
export const BROREMOTE_STRECKEN = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'sofie', 'weihnachtsmarkt'] as const;

/** „Zufall“: Das Modul zieht die Strecke erst beim Tischbau — es sei denn, die Suche hat schon entschieden. */
const ZUFALL = 'zufall';

/**
 * Die Strecke aus Regelsatz und Spielart; null heißt: noch nicht entschieden.
 * Der Regelsatz geht vor — darin steht auch, was der Server beim Einreihen
 * aus „Zufall“ gemacht hat (server/src/suche/vorentscheid.ts).
 */
export function streckeAus(config: unknown, art?: string | null): string | null {
  const ausConfig = config && typeof config === 'object' ? (config as Record<string, unknown>)['strecke'] : undefined;
  const wahl = typeof ausConfig === 'string' ? ausConfig : art && !art.startsWith('cup-') ? art : null;
  return wahl && wahl !== ZUFALL ? wahl : null;
}

/**
 * Lädt die Strecke im Hintergrund vor (null: nur Kart, Fahrer, Items) und den
 * Code des Kartrennens gleich mit. Fehler bleiben still: Vorladen ist ein
 * Vorsprung, kein Muss — die Bühne lädt sonst eben selbst.
 */
export function kartVorladenAnstossen(strecke: string | null): void {
  void import('./vorladen').then((m) => m.kartVorladen(strecke)).catch(() => undefined);
  void import('../../screens/Kartrennen').catch(() => undefined);
}
