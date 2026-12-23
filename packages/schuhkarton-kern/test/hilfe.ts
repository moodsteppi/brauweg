import type { SitzVorgabe } from '../src/typen.js';
import { Runde } from '../src/runde.js';

export const sitze = (menschen: 1 | 2 | 3, bot = true): SitzVorgabe[] => [
  { rolle: 'alien', name: 'Alien', bot },
  ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot })),
];
export const runde = (menschen: 1 | 2 | 3 = 2, startwert = 7, bot = false): Runde => new Runde({ startwert, sitze: sitze(menschen, bot) });
export const takte = (r: Runde, n: number): void => { for (let i = 0; i < n; i++) r.schritt(); };
