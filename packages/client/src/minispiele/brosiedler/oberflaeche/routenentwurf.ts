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

/**
 * Die geplante Belegung des Laderaums je Halt — so, wie der Kern bedient
 * (`bedieneHalt`): erst ausladen, was dort entladen wird, dann jede Ware
 * „bis zu n an Bord“ auffüllen, solange Platz ist. Angenommen wird, dass
 * jedes Lager genug hat; die Zahl ist also das, was höchstens an Bord sein
 * kann. Zwei Runden, weil die erste Runde mit leerem Schiff beginnt und
 * Ladung vom letzten Halt zum ersten mitfährt.
 *
 * Seit dem 29.11.2026, für die Zusammenfassung im Routen-Editor: Vorher
 * musste man die Mengen aller Halte selbst gegen den Laderaum rechnen.
 */
export function geplanteBelegung(halte: readonly Halt[], laderaum: number): { nachHalt: number[]; hoechstens: number; gekappt: boolean } {
  const ladung = new Map<string, number>();
  const summe = () => [...ladung.values()].reduce((a, b) => a + b, 0);
  const nachHalt = halte.map(() => 0);
  let gekappt = false;
  for (let runde = 0; runde < 2; runde++) {
    halte.forEach((h, i) => {
      for (const w of h.entladen) ladung.delete(w);
      for (const l of h.laden) {
        const hat = ladung.get(l.ware) ?? 0;
        const frei = laderaum - summe();
        const auf = Math.min(l.menge - hat, frei);
        if (l.menge - hat > frei) gekappt = true;
        if (auf > 0) ladung.set(l.ware, hat + auf);
      }
      if (runde === 1) nachHalt[i] = summe();
    });
  }
  return { nachHalt, hoechstens: Math.max(0, ...nachHalt), gekappt };
}
