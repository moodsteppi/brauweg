/**
 * BroLegends: die Texte des Kerns aus dem Wörterbuch (Bereich `brolegends-kern` in `i18n/`).
 *
 * Fähigkeiten, Elemente, Gegenstände und Zustände sind Listen, die beim Laden des Moduls entstehen. Ein fertiger
 * Text darin bliebe in der Sprache stehen, die beim Start galt. Deshalb hängen hier Getter an den Einträgen: Jeder
 * Lesezugriff schlägt neu nach, und ein Sprachwechsel mitten im Spiel wirkt beim nächsten Zeichnen.
 *
 * Die Schlüssel setzen sich aus der Kennung zusammen (`brolegends.kern.faehigkeit.<id>.name`). Dass jede Kennung in
 * jeder Sprache einen Text hat, prüft `sprache.test.ts`. Texte sind nur zum Anzeigen da: verglichen, gespeichert und
 * gefunkt wird immer die Kennung.
 */

import { tf } from '../../../i18n/einsetzen';
import { zahl } from '../../../i18n/format';

/** Zahlen für die Lücken eines Textes. */
export type Zahlen = Readonly<Record<string, number>>;

/** Eine Zahl in der aktiven Sprache, ohne Tausendertrenner: „0,72" oder „0.72", und 1000 bleibt „1000". */
export const ziffern = (x: number): string => zahl(x, { useGrouping: false });

/** Ein Anteil als Prozentzahl: 0,25 → 25. */
export const prozent = (anteil: number): number => Math.round(anteil * 100);

function satz(key: string, zahlen: Zahlen): string {
  return tf(key, Object.fromEntries(Object.entries(zahlen).map(([k, x]) => [k, ziffern(x)])));
}

/**
 * Hängt an einen Eintrag die Texte `felder`, nachgeschlagen unter `brolegends.kern.<stelle>.<feld>`. `zahlen` füllt
 * ihre Lücken; Lücken ohne Zahl (`{s}` und `{w}` der Fähigkeiten, sie hängen am Rang) bleiben stehen.
 */
export function mitTexten<T extends object, F extends string>(daten: T, stelle: string, felder: readonly F[], zahlen: Zahlen = {}): T & Readonly<Record<F, string>> {
  const eintrag = { ...daten };
  for (const feld of felder) {
    const key = `brolegends.kern.${stelle}.${feld}`;
    Object.defineProperty(eintrag, feld, { enumerable: true, get: () => satz(key, zahlen) });
  }
  return eintrag as T & Readonly<Record<F, string>>;
}

/** Dasselbe für eine Tabelle Kennung → Eintrag. Steht an einem Eintrag `zahlen`, füllt es die Lücken seiner Texte. */
export function mitTextenJe<K extends string, T extends { readonly zahlen?: Zahlen }, F extends string>(tabelle: Readonly<Record<K, T>>, stelle: string, felder: readonly F[]): Record<K, T & Readonly<Record<F, string>>> {
  const eintraege = Object.entries<T>(tabelle).map(([id, daten]) => [id, mitTexten(daten, `${stelle}.${id}`, felder, daten.zahlen)]);
  return Object.fromEntries(eintraege) as Record<K, T & Readonly<Record<F, string>>>;
}
