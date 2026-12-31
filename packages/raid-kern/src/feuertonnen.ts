// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/feuertonnen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Feuertonnen der Überlebenden: feste Plätze, aus den Straßen gelost (gleicher Zufall auf Server und Client),
// damit sie für Bewegung und Schüsse fest sind (Kollisionskasten) und überall gleich stehen.
import type { Strasse } from './wegnetz.js';
import { SPIELGEBIET } from './welt.js';

export const FEUERTONNEN = 24;

export function feuertonnenOrte(strassen: Strasse[], imHaus: (x: number, y: number) => boolean, anzahl = FEUERTONNEN): [number, number][] {
  let s = 20261212; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const [x0, y0, x1, y1] = SPIELGEBIET;
  const orte: [number, number][] = [];
  // Punkte auf Wohn-/Fußgänger-/Neben-Straßen, 4,5 m seitlich (Gehweg/Hof), mindestens 110 m auseinander
  const kandidaten = strassen.filter((st) => /residential|pedestrian|living_street|service|tertiary/.test(st.k));
  for (let versuch = 0; versuch < anzahl * 60 && orte.length < anzahl; versuch++) {
    const st = kandidaten[Math.floor(z() * kandidaten.length)]; if (!st || st.p.length < 2) continue;
    const i = Math.floor(z() * (st.p.length - 1)), t = z(), [ax, ay] = st.p[i], [bx, by] = st.p[i + 1];
    const l = Math.hypot(bx - ax, by - ay); if (l < 3) continue;
    const seite = z() < 0.5 ? -1 : 1, x = ax + (bx - ax) * t + ((by - ay) / l) * 4.5 * seite, y = ay + (by - ay) * t - ((bx - ax) / l) * 4.5 * seite;
    if (x < x0 + 30 || x > x1 - 30 || y < y0 + 30 || y > y1 - 30 || imHaus(x, y)) continue;
    if (orte.some(([ox, oy]) => Math.hypot(ox - x, oy - y) < 110)) continue;
    orte.push([x, y]);
  }
  return orte;
}
