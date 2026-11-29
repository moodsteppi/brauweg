/**
 * Der Bahnkatalog, mit dem „Golf neu" rechnet: alle Bahnen, die dieser Stand
 * kennt — die alten UND die neuen.
 *
 * Hier steht nur die ANBINDUNG. Die Geometrien der 18 neuen Bahnen gehören
 * Paket D und liegen unter `karten/neu/` (docs/GOLF-NEU-UMSETZUNG.md,
 * Abschnitt 6.9): eine Datei je Bahn mit `export const bahn`, gesammelt in
 * `karten/neu/index.ts` als `NEUE_KARTEN`.
 *
 * **Eingesammelt wird über `import.meta.glob`, nicht über einen festen
 * Import.** Die Bahnen entstehen gerade erst; ein fester Import auf eine
 * Datei, die es noch nicht gibt, bräche das Übersetzen für alle. So gilt:
 * Gibt es `karten/neu/index.ts`, zählt dessen `NEUE_KARTEN`; sonst zählen
 * die Bahndateien einzeln (dasselbe Muster wie im Vertrag
 * `vertrag/golf-neu.test.ts`); gibt es den Ordner noch gar nicht, ist die
 * Liste leer.
 *
 * **Die Probebahn** „Das Burgtor" (Burghof 1, probe-bahn.ts) kommt dazu,
 * solange Paket D ihre Kennung noch nicht liefert — doppelt wird keine.
 *
 * Der ganze Katalog und nicht nur die neuen Bahnen: Wer mit Schalter an
 * einen ALTEN Tisch zurückkehrt („Weiterspielen"), soll dessen Bahnen auch
 * auflösen können.
 */

import type { Karte } from '../karte';
import { KARTEN } from '../karten';
import { BURGTOR } from './probe-bahn';

const sammlung = import.meta.glob<{ NEUE_KARTEN?: readonly Karte[] }>('../karten/neu/index.ts', { eager: true });
const einzeln = import.meta.glob<{ bahn?: Karte }>(
  ['../karten/neu/*.ts', '!../karten/neu/*.test.ts', '!../karten/neu/index.ts'],
  { eager: true },
);

function neueBahnen(): readonly Karte[] {
  for (const modul of Object.values(sammlung)) {
    if (Array.isArray(modul.NEUE_KARTEN)) return modul.NEUE_KARTEN;
  }
  // Nach Dateiname sortiert (= Kennung), damit die Liste auf jedem Gerät dieselbe ist.
  return Object.keys(einzeln)
    .sort()
    .map((datei) => einzeln[datei]?.bahn)
    .filter((bahn): bahn is Karte => bahn !== undefined);
}

/** Hängt an, was im Katalog noch fehlt — eine Kennung steht nie zweimal darin. */
export function mitZusatz(katalog: readonly Karte[], zusatz: readonly Karte[]): readonly Karte[] {
  const bekannt = new Set(katalog.map((k) => k.id));
  const fehlend: Karte[] = [];
  for (const karte of zusatz) {
    if (bekannt.has(karte.id)) continue;
    bekannt.add(karte.id);
    fehlend.push(karte);
  }
  return fehlend.length === 0 ? katalog : [...katalog, ...fehlend];
}

/** Die neuen Bahnen dieses Stands (Paket D), ohne die Probebahn. */
export const NEUE_BAHNEN_HIER: readonly Karte[] = neueBahnen();

export const GOLF_NEU_KARTEN: readonly Karte[] = mitZusatz(mitZusatz(KARTEN, NEUE_BAHNEN_HIER), [BURGTOR]);

/** Die erste Bahn eines neuen Kurses — für die Miniatur, solange ein Kursbild fehlt. */
export function ersteBahn(kurs: string): Karte | null {
  const desKurses = GOLF_NEU_KARTEN.filter((k) => k.kurs === kurs || k.id.startsWith(`neu-${kurs}-`));
  if (desKurses.length === 0) return null;
  return [...desKurses].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0] ?? null;
}
