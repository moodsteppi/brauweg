/**
 * Brosiedler-Oberfläche: der Entwurf einer Handelsroute im Routen-Editor.
 *
 * Jeder Halt im Entwurf trägt einen festen Schlüssel. Die offene Warenauswahl
 * hing vorher am Listenplatz: Löschte man ihren Halt oder einen davor, sprang
 * sie zum nächsten Halt, und die nächste Warenwahl änderte dessen Route.
 * Der Schlüssel bleibt im Editor; zum Kern geht die Route ohne ihn.
 */

import type { Halt, Route } from '../kern';

export type Entwurfshalt = Halt & { schluessel: number };

/** Vergibt fortlaufende Schlüssel — einer je Editor, damit sie dort eindeutig sind. */
export function schluesselgeber(): () => number {
  let n = 0;
  return () => ++n;
}

/** Eine tiefe Kopie der Route als Entwurf (eine halb bearbeitete Route soll das Schiff nicht schon umlenken). */
export function entwurfAus(r: Route | null, neu: () => number): Entwurfshalt[] {
  return r ? r.halte.map((h) => ({ schluessel: neu(), insel: h.insel, laden: h.laden.map((l) => ({ ...l })), entladen: [...h.entladen] })) : [];
}

/** Die Halte, wie der Kern sie erwartet. */
export function halteFuerKern(halte: readonly Entwurfshalt[]): Halt[] {
  return halte.map(({ insel, laden, entladen }) => ({ insel, laden, entladen }));
}

/** Einen Halt entfernen; eine Warenauswahl, die an ihm hing, schließt mit. */
export function entferneHalt<A extends { halt: number } | null>(
  halte: readonly Entwurfshalt[],
  schluessel: number,
  auswahl: A,
): { halte: Entwurfshalt[]; auswahl: A | null } {
  return { halte: halte.filter((h) => h.schluessel !== schluessel), auswahl: auswahl && auswahl.halt === schluessel ? null : auswahl };
}
