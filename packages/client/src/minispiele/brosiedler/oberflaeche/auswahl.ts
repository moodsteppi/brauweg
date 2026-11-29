/**
 * Brosiedler-Oberfläche: was ein Tipp auf die Karte meint.
 *
 * Reine Rechnung ohne React, damit sie sich prüfen lässt.
 */

import type { Sicht } from '../kern';

/**
 * Gebäude unter einem Tipp. Die Bühne trifft nur das Gelände: Wer aufs Dach
 * tippt, trifft den Boden ein bis zwei Felder dahinter. Liegt dort nichts,
 * gilt das nächste Gebäude in diesem Umkreis als gemeint — am Handy tippt
 * niemand auf die Grundfläche, sondern aufs Haus.
 */
// OFFEN: Sobald die Bühne Gebäude selbst per Strahl trifft (Hüllquader), kann das hier weg.
export function gebaeudeNahe(sicht: Pick<Sicht, 'gebaeude'>, x: number, y: number, getroffen: number | null, umkreis = 2.2): number | null {
  if (getroffen !== null) return getroffen;
  let best: number | null = null;
  let bestD = umkreis;
  for (const g of sicht.gebaeude) {
    const mx = g.x + g.groesse / 2;
    const my = g.y + g.groesse / 2;
    const d = Math.hypot(mx - (x + 0.5), my - (y + 0.5)) - g.groesse / 2;
    if (d < bestD) {
      bestD = d;
      best = g.id;
    }
  }
  return best;
}
