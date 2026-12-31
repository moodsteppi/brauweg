/** Wohin im Wildgarten gestreut wird, was dort von selbst wächst: nie auf Wege, ins Wasser, vor eine Kiste oder dorthin, wo jemand etwas zu tun hat. */
import { BADECKE, BAUMLOCH, DAMM, FLUSSSTAMM, FLUSSSTEINE, imWildgarten, KIPPFENSTER, MAEHER, RIESENBAUM, SCHNEISE, STEG, WILDABLAGEN, WILDFLUCHTEN, WILDGARTEN, WILDGRUEN, WILDKAESTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import type { Zufall } from '../formen';
import { randabstand } from './feld';
import { GRUND, pfadabstand, uferabstand } from './fluss';

export interface Ort { x: number; z: number }
export interface Streu { steine: (Ort & { y: number; g: number })[]; pilze: (Ort & { g: number; farbe: string; w: number })[] }

/** Vor dem Baumloch: Ein Stein dort verdeckte den Eingang, und man liefe durch ihn hindurch. */
export const VOR_DEM_LOCH = { x: RIESENBAUM.x + Math.cos(BAUMLOCH.w) * (RIESENBAUM.r + 1.9), z: RIESENBAUM.z + Math.sin(BAUMLOCH.w) * (RIESENBAUM.r + 1.9) } as const;
const RUNDUM: readonly (readonly [number, number, number])[] = [
  ...[...WILDKAESTEN, ...WILDABLAGEN].map((k) => [k.x, k.z, 1.7] as const), ...FLUSSSTEINE.map((s) => [s.x, s.z, 0.85] as const), ...Object.values(WILDFLUCHTEN).map((f) => [f.davor.x, f.davor.z, 1.2] as const),
  [RIESENBAUM.x, RIESENBAUM.z, RIESENBAUM.r + 0.5], [VOR_DEM_LOCH.x, VOR_DEM_LOCH.z, 1.7], [MAEHER.x, MAEHER.z, 2.7], [SCHNEISE.x, SCHNEISE.z - 2, 2.2], [STEG.x, STEG.z, 1.4], [DAMM.kurbel.x, DAMM.kurbel.z, 1], [DAMM.x, DAMM.z, 2.4], [KIPPFENSTER.x, BADECKE.z + 0.6, 1.7],
  ...[0, 0.5, 1].map((t) => [FLUSSSTAMM.a.x + (FLUSSSTAMM.b.x - FLUSSSTAMM.a.x) * t, FLUSSSTAMM.a.z + (FLUSSSTAMM.b.z - FLUSSSTAMM.a.z) * t, 1.1] as const),
];
/** Ist hier auf `r` Metern nichts, was stört? `imGruen`: Auch in den Verstecken darf es stehen. */
export function frei(x: number, z: number, r: number, imGruen = false): boolean {
  return imWildgarten({ x, z }) && randabstand(x, z) > r * 0.5 && uferabstand(x, z) > r * 0.6 && pfadabstand(x, z) > 0.55 + r * 0.6 && RUNDUM.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + r)
    && (imGruen || WILDGRUEN.every((g) => (g.rund ? Math.hypot(x - g.x, z - g.z) > g.b / 2 + r * 0.7 : Math.abs(x - g.x) > g.b / 2 + r * 0.6 || Math.abs(z - g.z) > g.t / 2 + r * 0.6)));
}
/** Würfelt Orte, bis `zahl` passen oder es zu eng wird. */
export function streue(z: Zufall, zahl: number, abstand: number, passt: (x: number, z: number) => boolean): Ort[] {
  const da: Ort[] = [], W = WILDGARTEN;
  for (let i = 0; i < zahl * 30 && da.length < zahl; i++) { const x = W.x0 + z() * (W.x1 - W.x0), zz = W.z0 + z() * (W.z1 - W.z0); if (passt(x, zz) && da.every((o) => Math.hypot(o.x - x, o.z - zz) > abstand)) da.push({ x, z: zz }); }
  return da;
}
export function baueStreu(z: Zufall, fein: boolean): Streu {
  const m = fein ? 1 : 0.5, amUfer = (x: number, zz: number): boolean => { const u = uferabstand(x, zz); return u > 0.05 && u < 0.55 && randabstand(x, zz) > 0.3 && pfadabstand(x, zz) > 0.9 && RUNDUM.every(([a, b, r]) => Math.hypot(a - x, b - zz) > r + 0.2); };
  const steine: Streu['steine'] = streue(z, Math.round(46 * m), 1.0, amUfer).map((o) => ({ ...o, y: -0.08, g: 0.2 + z() ** 2 * 0.42 }));
  // Ein paar liegen im Wasser, unter und knapp über dem Spiegel.
  steine.push(...streue(z, Math.round(26 * m), 1.3, (x, zz) => { const u = uferabstand(x, zz); return u < -0.25 && randabstand(x, zz) > 0.6 && zz < DAMM.z - 1.6 && FLUSSSTEINE.every((s) => Math.hypot(s.x - x, s.z - zz) > 1.4) && Math.hypot(STEG.x - x, STEG.z - zz) > 2.8; }).map((o) => ({ ...o, y: GRUND + 0.05 + (uferabstand(o.x, o.z) > -0.7 ? 0.2 : 0), g: 0.2 + z() * 0.24 })));
  steine.push(...streue(z, Math.round(12 * m), 3, (x, zz) => frei(x, zz, 0.8)).map((o) => ({ ...o, y: 0, g: 0.35 + z() * 0.5 })));
  const pilze = streue(z, Math.round(13 * m), 2.6, (x, zz) => frei(x, zz, 0.6)).flatMap((o, i) => Array.from({ length: 2 + Math.floor(z() * 3) }, (_, j) => { const w = z() * 6.28, d = j ? 0.35 + z() * 0.35 : 0; return { x: o.x + Math.cos(w) * d, z: o.z + Math.sin(w) * d, g: (j ? 0.4 : 0.75) + z() * 0.35, farbe: ['#d4523f', '#e0953c', '#d4523f', '#b98ac2'][i % 4]!, w: z() * 6.28 }; }));
  return { steine, pilze };
}
