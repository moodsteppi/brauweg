/** Was sich alle gezeichneten Figuren teilen (Figuren.tsx, Pinguine.tsx). */
import { FARBE } from '../../farben';

export const STRICH = { stroke: FARBE.tinte, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

export type Haltung = 'steht' | 'jubelt' | 'zieht' | 'traegt';
export type Miene = 'froh' | 'ruhig' | 'erschrocken';

/** Wo die Hände hingehören: links x, y, rechts x, y. */
export const HAENDE: Record<Haltung, [number, number, number, number]> = {
  steht: [-25, -42, 25, -42],
  jubelt: [-33, -104, 33, -104],
  zieht: [30, -56, 34, -48],
  traegt: [-27, -88, 27, -88],
};
