/**
 * Dichtere Ränder am Burghof-Ring (Robin, 06.12.2026 abends: „die Map, die
 * Umrandung … da fehlt auch noch schon einiges"). Im Konzeptbild säumt ein
 * Holzzaun die Felder; bei uns lag hinter dem Heu nur leere Wiese.
 *
 * - **Holzzaun an den Feldern**, hinter den Büschen (derselbe wie auf der
 *   Weide, `zaunPlan` in Weide.tsx).
 * - Die **Blumenbüsche** in der Heureihe standen hier bis G5 als Kugeln mit
 *   Blüten; seitdem stellt Deko.tsx das Tripo-Modell `blumen` in dieselben
 *   Lücken (`blumenLuecke`), im Stil von Kart und Häusern.
 */

import { useMemo } from 'react';

import { WAND } from '../physik';
import { type Strecke } from '../strecke';
import { Zaun, zaunPlan } from './Weide';

/** Am Start stehen Zuschauer: Dort kein Zaun. */
function frei(s: number, L: number): boolean {
  return s > 40 && s < L - 40;
}

export function Rand({ strecke }: { strecke: Strecke }): React.JSX.Element | null {
  // Felder und Feldweg: Zaun hinter den Büschen.
  const zaun = useMemo(
    () => zaunPlan(strecke, (q, s) => (q.art === 'feld' || q.art === 'weg') && frei(s, strecke.laenge), (q) => q.halb + WAND + 2.9),
    [strecke],
  );
  return zaun.pfosten.length > 0 ? <Zaun plan={zaun} /> : null;
}
