import type { AssRegel } from './spiel';

export interface SchwimmStart {
  plaetze: number;
  menschen: number;
  asse: AssRegel;
  geberwahl: boolean;
}

export function schwimmStart(config?: Record<string, unknown>): SchwimmStart {
  const zahl = (wert: unknown, standard: number, min: number, max: number) =>
    typeof wert === 'number' && Number.isInteger(wert) ? Math.min(max, Math.max(min, wert)) : standard;
  const plaetze = zahl(config?.plaetze, 4, 2, 9);
  return {
    plaetze,
    menschen: zahl(config?.menschen, 1, 1, plaetze),
    asse: config?.asse === 'verlust' || config?.asse === 'drilling' ? config.asse : 'feuer',
    geberwahl: config?.geberwahl === true,
  };
}
