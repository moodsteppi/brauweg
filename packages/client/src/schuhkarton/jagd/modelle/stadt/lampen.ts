/** Wo in Tropfstadt Licht ist: hier einmal, für das Modell der Laterne und für das gebackene Licht. Jede hängt am Kabel zum leuchtenden Stein. */
import { ABFLUSS, BAUPLAETZE, STEINPLATZ } from '@brauweg/schuhkarton-kern/jagd/stadt';

import type { Lampe } from './licht';

const WARM = [1, 0.66, 0.3] as const, MINT = [0.36, 1, 0.8] as const, KERZE = [1, 0.58, 0.26] as const, ROSA = [1, 0.52, 0.72] as const;
/** Laternen am Seil: x, y, z. */
export const LATERNEN: readonly (readonly [number, number, number])[] = [
  // Über der Ladenstraße.
  [-7.6, 3.5, -6], [-4.6, 3.3, -6], [-1.6, 3.4, -6], [1.4, 3.3, -6], [4.4, 3.4, -6], [7, 3.5, -6.2],
  // Über dem Marktplatz und an der Treppe.
  [11.3, 3.9, -1.6], [16.4, 4, -5.2], [11.2, 3.8, 3.3], [15.6, 3.8, 3.6], [8.4, 3.4, 3.9], [18.9, 3.6, -8.2], [13.8, 3.7, 7.6],
  // Auf der Terrasse.
  [-2.2, 4.8, 6.3], [1.7, 4.9, 6.3], [5.6, 4.8, 6.3], [8.6, 4.9, 6.3], [11.6, 4.7, 7],
  // Galerie, Tor und die Ecke darunter.
  [-6.2, 7.1, 1.4], [-3.3, 7, 1.7], [2.1, 7.1, 2.2], [-4.6, 3.2, 4.2], [-7.9, 3.1, 4.4], [1.2, 3.7, 1.5], [3.6, 3, 3.4],
];
const kern: Lampe = { x: STEINPLATZ.x, y: 3.1, z: STEINPLATZ.z, farbe: MINT, kraft: 3.4, weite: 9.5, wirft: true };
export const LAMPEN: readonly Lampe[] = [
  // Der Stein strahlt nach allen Seiten: Seine Maschine steht mitten im Licht, also sitzt es ringsum davor.
  kern, ...[0, 1, 2, 3].map((i): Lampe => ({ x: STEINPLATZ.x + Math.cos(i * 1.57 + 0.8) * 1.5, y: 3, z: STEINPLATZ.z + Math.sin(i * 1.57 + 0.8) * 1.5, farbe: MINT, kraft: 0.8, weite: 4 })),
  ...LATERNEN.map(([x, y, z]): Lampe => ({ x, y, z, farbe: WARM, kraft: 1.55, weite: 5.4 })),
  // Über jeder Theke eine kleine.
  ...BAUPLAETZE.flatMap((p): Lampe[] => (p.theke ? [{ x: p.theke.x + p.front[0] * 0.25, y: p.y0 + 1.55, z: p.theke.z + p.front[1] * 0.25, farbe: p.nr % 5 === 2 ? ROSA : KERZE, kraft: 1.05, weite: 3 }] : p.immer === 'stand' ? [{ x: p.x, y: p.y0 + 1.7, z: p.z, farbe: KERZE, kraft: 1.1, weite: 3 }] : [])),
  // Rathaus und Pumpwerk, das Tor und das Wasser unter den Stegen.
  { x: 14, y: 2.4, z: -4.9, farbe: KERZE, kraft: 1, weite: 3.4 }, { x: 9.4, y: 2.2, z: -6.5, farbe: MINT, kraft: 0.9, weite: 3 }, { x: 0, y: 6, z: 0.5, farbe: [0.86, 0.94, 1], kraft: 1.9, weite: 4 },
  { x: -3.1, y: 0.5, z: -4.5, farbe: MINT, kraft: 0.6, weite: 2.4 }, { x: 4.6, y: 0.5, z: -4.5, farbe: MINT, kraft: 0.6, weite: 2.4 }, { x: ABFLUSS.x, y: 1, z: ABFLUSS.z, farbe: MINT, kraft: 0.7, weite: 2.6 },
];
