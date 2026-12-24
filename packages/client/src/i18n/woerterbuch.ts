/**
 * Ein Bereich eines Wörterbuchs: Schlüssel → fertiger Text.
 *
 * Eigene Datei, damit die Bereichsdateien (`de/*.ts`, `en/*.ts`) nur einen
 * Typ importieren und nicht den Kern samt Spracherkennung — sonst hingen
 * Wörterbuch und Kern im Kreis aneinander.
 */
export type Woerterbuch = Record<string, string>;

/**
 * Text zu einem Schlüssel aus einer Reihe von Wörterbüchern: Das erste, das
 * ihn kennt, gewinnt. Die Reihenfolge legt der Aufrufer fest (`index.ts`).
 *
 * Eigene Funktion, damit die Probe den Rückfall an künstlichen Wörterbüchern
 * zeigen kann. An einem echten Schlüssel ginge das nur, solange ihm eine
 * Übersetzung fehlt — und Lücken lässt `i18n.test.ts` nicht zu.
 */
export function ersterText(key: string, reihe: readonly Woerterbuch[]): string | undefined {
  for (const woerter of reihe) {
    const text = woerter[key];
    if (text !== undefined) return text;
  }
  return undefined;
}
