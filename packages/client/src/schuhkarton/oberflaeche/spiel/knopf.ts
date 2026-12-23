/**
 * Was der eine Knopf der Menschen gerade täte. Das entscheidet der Kern, nicht die Anzeige: Er kennt Reichweite,
 * Vorrang und geheime Vorräte. Zwei Stellen, die dasselbe raten, widersprächen sich genau dann, wenn es eng wird.
 *
 * Gelesen wird `sicht.teile['handeln-mensch'].knopf[<Nummer der Figur>] = { tippen, halten, stand }`, unter
 * `nurMenschen` geliefert. Nach Figur geschlüsselt, weil dieser Zusatz für alle Menschen derselbe ist.
 *   tippen, halten: eine Tat oder null (dann täte es nichts)   stand: Fortschritt 0 bis 1 oder null
 * Solange der Kern nichts liefert, sagt der Knopf nur, was am Zustand der eigenen Figur ohnehin feststeht.
 */
import type { Json, Sicht } from '@brauweg/schuhkarton-kern/typen';

import { eigeneFigur, festgehalten } from '../../vorhersage';

export const TATEN = [
  'benutzen', 'verstecken', 'herauskommen', 'ziehen', 'loslassen', 'tragen', 'ablegen', 'seil', 'feder', 'loeffel',
  'essen', 'ausruhen', 'zudecken', 'anschalten', 'ausschalten', 'graben', 'klettern', 'stapeln', 'einsteigen',
  'aussteigen', 'zappeln',
] as const;
export type Tat = (typeof TATEN)[number];

export interface Knopfstand {
  tippen: Tat | null;
  halten: Tat | null;
  /** Fortschritt der laufenden Tat, 0 bis 1. */
  stand: number | null;
  /** Der Kern hat ausdrücklich gesagt, dass hier nichts zu tun ist. */
  nichts: boolean;
}

const objekt = (j: Json | undefined): { [k: string]: Json } | null => (j && typeof j === 'object' && !Array.isArray(j) ? j : null);
const tat = (j: Json | undefined): Tat | null => (TATEN as readonly unknown[]).includes(j) ? (j as Tat) : null;
const nur = (tippen: Tat, stand: number | null = null): Knopfstand => ({ tippen, halten: null, stand, nichts: false });

export function knopfAus(s: Sicht): Knopfstand {
  const ich = eigeneFigur(s);
  // Das geht allem vor: menschEingabe macht dann aus jedem Druck ein Zappeln.
  if (festgehalten(ich)) return nur('zappeln', ich!.zappeln);
  const k = objekt(objekt(s.teile['handeln-mensch']?.knopf)?.[String(s.ich.mensch)]);
  if (k) {
    const tippen = tat(k.tippen), halten = tat(k.halten);
    const stand = typeof k.stand === 'number' && Number.isFinite(k.stand) ? Math.min(1, Math.max(0, k.stand)) : null;
    // Eine Tat, die diese Fassung noch nicht kennt, ist trotzdem eine: Sie heißt dann „Benutzen“.
    if (!tippen && !halten && (typeof k.tippen === 'string' || typeof k.halten === 'string')) return nur('benutzen', stand);
    return { tippen, halten, stand, nichts: !tippen && !halten };
  }
  if (ich?.zustand === 'versteckt') return nur('herauskommen');
  if (ich?.zieht != null) return { tippen: null, halten: 'ziehen', stand: null, nichts: false };
  if (ich?.traegt != null) return nur('ablegen');
  return nur('benutzen');
}
