/**
 * Brosiedler-Oberfläche: die Einstiegshinweise.
 *
 * Kein Tutorial mit Pflichtschritten, sondern ein Hinweis zur Zeit, der von
 * selbst verschwindet, sobald man getan hat, was er vorschlägt. Wer schon
 * weiß, wie es geht, baut einfach — und sieht ihn nie lange. Welcher Hinweis
 * dran ist, folgt allein aus der Sicht des Kerns; gemerkt wird nur, welche
 * schon weggetippt sind (Einstellungen im Gerät, nicht im Spielstand: Wer
 * einen zweiten Spielstand anfängt, braucht die Hinweise nicht noch einmal).
 *
 * Reine Rechnung ohne React, damit sie sich prüfen lässt.
 */

import type { GebaeudeId, Sicht } from '../kern';

export type HinweisId = 'willkommen' | 'huette' | 'markt' | 'fisch' | 'most' | 'holz' | 'strasse';

type Teilsicht = Pick<Sicht, 'ich' | 'gebaeude'>;

function hat(s: Teilsicht, art: GebaeudeId): boolean {
  return s.gebaeude.some((g) => g.besitzer === s.ich && g.art === art);
}

function hatHaus(s: Teilsicht): boolean {
  return s.gebaeude.some((g) => g.besitzer === s.ich && g.haus !== null);
}

/** Ein eigener Betrieb oder Dienst ohne Weg zum Lager. Häuser brauchen keinen (Kern: Markt in Reichweite genügt). */
export function hatUnverbundenes(s: Teilsicht): boolean {
  return s.gebaeude.some((g) => g.besitzer === s.ich && !g.haus && g.art !== 'kontor' && g.art !== 'lagerhaus' && !g.angeschlossen);
}

/** Die Hinweise in ihrer Reihenfolge; `erledigt` blendet einen aus, ohne dass man tippen muss. */
const FOLGE: { id: HinweisId; erledigt: (s: Teilsicht) => boolean }[] = [
  { id: 'willkommen', erledigt: () => false },
  { id: 'huette', erledigt: hatHaus },
  { id: 'markt', erledigt: (s) => hat(s, 'marktplatz') },
  { id: 'fisch', erledigt: (s) => hat(s, 'fischer') },
  { id: 'most', erledigt: (s) => hat(s, 'mosterei') },
  { id: 'holz', erledigt: (s) => hat(s, 'saegewerk') },
];

/**
 * Der Hinweis, der jetzt dran ist, oder null. Der Straßenhinweis drängt sich
 * vor, sobald ein Gebäude ohne Weg dasteht: Das ist der häufigste Grund,
 * warum „nichts passiert“, und er gehört in dem Moment gesagt, nicht später.
 */
export function aktuellerHinweis(s: Teilsicht, gesehen: readonly string[], aus: boolean): HinweisId | null {
  if (aus) return null;
  if (!gesehen.includes('strasse') && hatUnverbundenes(s)) return 'strasse';
  for (const h of FOLGE) {
    if (gesehen.includes(h.id) || h.erledigt(s)) continue;
    return h.id;
  }
  return null;
}

/** Hinweise, die sich durch Handeln erledigt haben — sie kommen auch nach dem Neuladen nicht wieder. */
export function erledigteHinweise(s: Teilsicht, gesehen: readonly string[]): HinweisId[] {
  return FOLGE.filter((h) => !gesehen.includes(h.id) && h.erledigt(s)).map((h) => h.id);
}
