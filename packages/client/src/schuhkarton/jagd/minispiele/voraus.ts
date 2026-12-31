/** Die Aufgabe, wie sie nach den Zügen aussieht, die noch unterwegs sind. Gerechnet wird mit den Regeln selbst, nicht mit einer Abschrift. */
import { spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { KabelAufgabe, SockenAufgabe, SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Offen } from './zugbuch';

export function kabelVoraus(a: Extract<SpielSicht, { art: 'kabel' }>, unterwegs: readonly Offen[]): KabelAufgabe {
  const voraus: KabelAufgabe = { ...a, verbunden: [...a.verbunden] };
  for (const o of unterwegs) spielZug(voraus, o.zug, 0);
  return voraus;
}
export function sockenVoraus(a: Extract<SpielSicht, { art: 'socken' }>, unterwegs: readonly Offen[]): SockenAufgabe {
  const voraus: SockenAufgabe = { art: 'socken', socken: a.socken, weg: a.socken.map((s) => s.weg) };
  for (const o of unterwegs) spielZug(voraus, o.zug, 0);
  return voraus;
}
