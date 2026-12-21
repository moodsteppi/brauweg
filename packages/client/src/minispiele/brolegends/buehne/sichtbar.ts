/**
 * BroLegends, Bühne: was dieses Gerät zeichnet. Es gibt genau einen Zuschauer je Seite — sein Team steht hier,
 * damit nicht jede Zeichenschleife es durchgereicht bekommen muss. Gesetzt von `Buehne`.
 */

import { sieht } from '../kern/blick';
import type { Einheit, Welt } from '../kern/welt';

let team = 0;

export function setzeZuschauer(meinTeam: number): void {
  team = meinTeam;
}

export const zuschauerTeam = (): number => team;

/** Zeichnen? Eigene, Bauten und Monster immer; Gegner nur, wenn das eigene Team sie sieht (kern/blick.ts). */
export const zeige = (w: Welt, e: Einheit): boolean => sieht(w, team, e);
