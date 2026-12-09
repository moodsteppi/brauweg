/**
 * Kleine Helfer für die Wolkeninsel (06.12.2026), die Strassenbau und
 * Wolkenwelt beide brauchen — ohne React, damit sie überall importierbar sind.
 */

import type { Abschnittsart, Abtastung, Strecke } from '../strecke';

export const istWolke = (strecke: Strecke): boolean => strecke.plan.welt === 'wolke';

/**
 * Bringt die Welt ihren eigenen Boden mit (Wolkeninsel: Inselkörper, Piratenbucht:
 * Insel im Meer)? Dann gibt es kein Burghof-Gelände, keine Seen und keine
 * Stützmauern bis 0 — die Fahrbahn liegt auf dem, was die Welt darunter baut.
 */
export const eigeneWelt = (strecke: Strecke): boolean =>
  strecke.plan.welt === 'wolke' || strecke.plan.welt === 'bucht' || strecke.plan.welt === 'berg' || strecke.plan.welt === 'hof' || strecke.plan.welt === 'markt' || strecke.plan.welt === 'gletscher' || strecke.plan.welt === 'goettingen';

/**
 * In welchem Abschnitt ein Tunnel liegt: die Art vor seiner Einfahrt. Auf der
 * Wolkeninsel ist ein Tunnel im Garten ein Heckengang, in der Ruine eine
 * eingestürzte Halle und an der Burg das Torhaus — gebaut wird jeder anders.
 * Für Abtastungen außerhalb eines Tunnels steht hier ihre eigene Art.
 */
export function umfeldVon(strecke: Strecke): (q: Abtastung) => Abschnittsart {
  const p = strecke.proben;
  const karte = new WeakMap<Abtastung, Abschnittsart>();
  let zuletzt: Abschnittsart = p[p.length - 1]!.art;
  // Zweimal herum: Ein Tunnel gleich nach dem Start kennt sonst sein Umfeld noch nicht.
  for (let runde = 0; runde < 2; runde += 1) {
    for (const q of p) {
      if (q.art !== 'tunnel') zuletzt = q.art;
      karte.set(q, q.art === 'tunnel' ? zuletzt : q.art);
    }
  }
  return (q) => karte.get(q) ?? q.art;
}
