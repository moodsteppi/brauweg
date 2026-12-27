/** Die festen Zahlen und die Aktionen von Tabro. */

export const SITZE: readonly number[] = [4, 5, 6, 7, 8, 9, 10, 11, 12];
export const RUNDEN_MAX = 12;

/** So lange erklärt einer. Gemessen wird auf dem Server (`interludeMs`). */
export const ERKLAER_MS = 60_000;
/**
 * So lange wartet der Tisch auf das „Los" des Erklärers. Danach ist der
 * Nächste aus demselben Team dran — sonst hielte ein weggelegtes Handy alle auf.
 */
export const BEREIT_MS = 45_000;
/**
 * Zeit für die Aufstellung; danach legt der Bot für den Tischöffner los.
 * Fünf Minuten, weil jede Aktion sie zwar neu stellt, das Absprechen am Tisch
 * aber keine Aktion ist. Sie wirkt nur hier: In `bereit` läuft die kürzere
 * `BEREIT_MS` vorher ab, und während erklärt wird, ist niemand am Zug.
 */
export const ZUGZEIT_MS = 5 * 60_000;

/** So oft darf der Erklärer je Zug umsonst weiterblättern, danach kostet es. */
export const WEITER_FREI = 3;

export type Team = 0 | 1;

/** Was mit einer Karte passiert ist. */
export type KartenArt = 'erraten' | 'weiter' | 'verboten';

/**
 * Die Aktionen. `karte` ist die laufende Nummer der Karte, auf die sich der
 * Tipp bezieht: Tippt der Erklärer „Erraten" im selben Moment, in dem ein
 * Gegner summt, darf der zweite Tipp nicht die nächste Karte treffen, die
 * noch niemand gelesen hat.
 */
export type TabroAktion =
  | { readonly art: 'mischen' }
  | { readonly art: 'wechsel'; readonly sitz: number }
  | { readonly art: 'los' }
  | { readonly art: 'auslassen' }
  | { readonly art: KartenArt; readonly karte: number };

/** Der Regelsatz ist leer: Die Rundenzahl wählt der Tisch, mehr gibt es noch nicht einzustellen. */
export type TabroRegeln = Readonly<Record<string, never>>;

export const STANDARD_REGELN: TabroRegeln = {};
