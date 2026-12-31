// Wie stark hat sich die Natur einen Ort zurückgeholt? 0 = gepflegt wie heute, 1 = zugewuchert.
// Tom (22.12.): „an einzelnen Stellen viel und sonst so fleckig, damit man die Umgebung trotzdem gut erkennen kann“. Deshalb wenige
// feste Herde mit weichem Rand und dazwischen nur kleine Flecken; der größte Teil der Stadt bleibt bei 0.
// Gebüsch, Ranken, Risse, Zombie-Mäuse und bewachsene Wracks fragen alle dieselbe Stelle, sonst passen die Bilder nicht zusammen.
import { rauschen } from './typen.ts';

/** Herde: x, y, Radius in m (Daten-Koordinaten) */
export const HERDE: [number, number, number][] = [
  // um den Brauweg
  [-690, -30, 34], [-790, -220, 32], [-690, 110, 32], [-560, -40, 34], [-600, -330, 38],
  // Süden und Osten
  [370, -420, 40], [690, -390, 38], [-50, -450, 36], [330, -200, 38], [710, 0, 40], [-330, -20, 34],
  // Innenstadt und Wall
  [160, 350, 36], [-370, 270, 34], [-510, 560, 34], [-20, 820, 36], [230, 550, 30],
  // Norden
  [-630, 660, 36], [-470, 1230, 40], [80, 1010, 36], [-320, 1100, 34], [740, 480, 38],
];

export function befall(x: number, y: number): number {
  let b = 0;
  for (const [hx, hy, r] of HERDE) {
    const d = Math.hypot(x - hx, y - hy) / r; if (d >= 1.25) continue;
    // Rand ausgefranst statt Kreis
    const k = 1.15 - d + (rauschen(x + 91, y - 37, 7) - 0.5) * 0.5;
    b = Math.max(b, Math.min(1, Math.max(0, k * 1.6)));
  }
  // Flecken: rund ein Achtel der Fläche, höchstens halb so stark wie ein Herd
  const f = (rauschen(x - 400, y + 250, 23) - 0.7) / 0.3;
  return Math.max(b, f > 0 ? Math.min(0.5, f * 0.8) : 0);
}
