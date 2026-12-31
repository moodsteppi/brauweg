/**
 * Wo in Tropfstadt Licht ist: hier einmal, für das Modell der Laterne und für das gebackene Licht. Jede hängt am Kabel zum leuchtenden Stein, aber nicht jede bekommt gleich
 * viel ab: Am Rand und am Steigrohr hängen große Laternen dicht an dicht, unter dem Bauch glimmt hier und da eine kleine.
 */
import { BAUPLAETZE, STEINPLATZ, WASSERWERK, type Viertel } from '@brauweg/schuhkarton-kern/jagd/stadt';

import type { Lampe } from './licht';

type Ton = readonly [number, number, number];
const WASSER: Ton = [0.6, 0.94, 1], WARM: Ton = [1, 0.74, 0.4], MINT: Ton = [0.36, 1, 0.8], KERZE: Ton = [1, 0.55, 0.22], ROSA: Ton = [1, 0.56, 0.72];
/** Laternen am Seil. Über dem Kai und der Torgasse hängen sie an der Wasserleitung. */
export interface Laterne { x: number; y: number; z: number; viertel: Viertel }
const reihe = (viertel: Viertel, l: readonly (readonly [number, number, number])[]): Laterne[] => l.map(([x, y, z]) => ({ x, y, z, viertel }));
export const LATERNEN: readonly Laterne[] = [
  // Über dem Kai, über der Südgasse, am Steigrohr, beim Stein und im Osten.
  ...reihe('reich', [[1.45, 2.3, 1.25], [2.9, 2.28, 1.25], [6.2, 2.4, 1.34], [7.75, 2.38, 1.36], [9.3, 2.4, 1.32]]),
  ...reihe('reich', [[-1.95, 2.5, 5.02], [0.05, 2.42, 5.04], [1.9, 2.44, 5], [3.9, 2.46, 5.02], [5.7, 2.42, 5.04], [7.7, 2.44, 5], [9.4, 2.42, 5.04], [10.95, 2.5, 4.6]]),
  ...reihe('reich', [[-1.68, 2.86, 3.86], [5.05, 2.34, 4.25], [10.95, 2.42, 1.4]]),
  // Unter dem Bauch.
  ...reihe('arm', [[0.05, 2.3, 2.5], [-0.3, 2.34, 3.75], [1.1, 1.95, 3.3], [2.72, 2.1, 3.9], [3.05, 2.2, 2.75], [7.45, 2.05, 3.42], [9.15, 2.1, 3.42], [8.25, 1.85, 4.2]]),
];
const kern: Lampe = { x: STEINPLATZ.x, y: 1.55, z: STEINPLATZ.z, farbe: MINT, kraft: 1.1, weite: 4, wirft: true };
export const LAMPEN: readonly Lampe[] = [
  kern,
  ...LATERNEN.map(({ x, y, z, viertel }): Lampe => ({ x, y: y - 0.1, z, farbe: viertel === 'reich' ? WARM : KERZE, kraft: viertel === 'reich' ? 0.6 : 0.4, weite: viertel === 'reich' ? 2.6 : 1.7, wirft: true })),
  // Über jeder Klappe eine kleine, unter dem Bauch nur eine Kerze.
  ...BAUPLAETZE.flatMap((p): Lampe[] => {
    const arm = p.viertel === 'arm', kraft = arm ? 0.3 : 0.45, weite = arm ? 1.1 : 1.6, farbe = arm ? KERZE : p.nr % 5 === 2 ? ROSA : WARM;
    return p.theke ? [{ x: p.theke.x + p.front[0] * 0.12, y: p.y0 + (arm ? 0.95 : 1.2), z: p.theke.z + p.front[1] * 0.12, farbe, kraft, weite }] : p.immer === 'stand' ? [{ x: p.x + p.front[0] * 0.2, y: p.y0 + 1.3, z: p.z + p.front[1] * 0.2, farbe, kraft, weite }] : [];
  }),
  // Oben in der Lücke zwischen Becken und Wand, wo die Türme ihre Balkone haben.
  ...[1.6, 3.7, 6.3, 8.7, 10.6].map((x): Lampe => ({ x, y: 3.7, z: 1, farbe: WARM, kraft: 0.42, weite: 1.7 })), ...[-1.9, 0.1, 2.3, 5.2, 7.7, 10].map((x): Lampe => ({ x, y: 3.7, z: 5.5, farbe: WARM, kraft: 0.42, weite: 1.7 })),
  ...[[-1.45, 3.6, 2.6], [-1.6, 4.4, 3.3], [-1.6, 3.4, 4.2], [-1.75, 2.1, 3.3]].map(([x, y, z]): Lampe => ({ x: x!, y: y!, z: z!, farbe: WARM, kraft: 0.45, weite: 1.8 })), { x: 4, y: 1.7, z: 5.35, farbe: WARM, kraft: 0.5, weite: 1.7 },
  // Im Glas brennt Licht: Man soll das Rad sehen, auch vom Tor aus.
  { x: WASSERWERK.x, y: WASSERWERK.y + 0.1, z: WASSERWERK.z, farbe: WASSER, kraft: 0.9, weite: 1.9 },
  // Das Tor und das Wasser.
  { x: 0, y: 2.2, z: 0.7, farbe: WARM, kraft: 0.3, weite: 1.8 }, { x: 3.4, y: 0.35, z: 2.05, farbe: MINT, kraft: 0.35, weite: 1.2 }, { x: 8.6, y: 0.35, z: 2.05, farbe: MINT, kraft: 0.35, weite: 1.2 },
];
