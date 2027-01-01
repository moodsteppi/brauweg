/**
 * Was sich die Teile des großen Aquariums an Maßen teilen. Wo Wände, Öffnungen, Riff, Wrack und Filter sind, sagt allein der Kern (aquarium.ts); hier steht nur, wie hoch der Kies liegt und was
 * sich daraus ergibt. Kein three.js.
 */
import { BECKEN, RIFFHOEHLE, WASSERHAUT, WASSERSPIEGEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

/** Hier steht das Wasser: bis an die Innenseite der beiden Scheiben und bis an die Wände vom Zimmer. */
export const WASSER = { x0: BECKEN.x0 + BECKEN.glas, x1: BECKEN.x1, z0: BECKEN.z0 + BECKEN.glas, z1: BECKEN.z1, y0: 0, y1: WASSERSPIEGEL } as const;
export const imWasser = ({ x, y, z }: Punkt3): boolean => x > WASSER.x0 && x < WASSER.x1 && z > WASSER.z0 && z < WASSER.z1 && y < WASSER.y1;
export const R = Math.PI / 2;
export const klemme = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const weich = (a: number, b: number, v: number): number => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Fester, weicher Zufall über dem Grundriss, rund −1 bis 1. */
export const huegel = (x: number, z: number): number => 0.5 * Math.sin(x * 1.13 + 0.7 * Math.sin(z * 0.9)) + 0.3 * Math.sin(z * 1.9 + x * 0.6) + 0.2 * Math.sin(x * 2.7 - z * 1.4 + 2);

/** So weit ist es von hier bis zu den Stellen, an denen der Kies flach sein muss: vor der unteren Wasserhaut, im Mund der Höhle und darin. */
function freiraum(x: number, z: number): number {
  const u = WASSERHAUT.unten, h = RIFFHOEHLE, kasten = (x0: number, x1: number, z0: number, z1: number): number => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1));
  return Math.min(kasten(u.x0, u.x1, BECKEN.z0, BECKEN.z0 + 1.4), kasten(h.x0, h.x1 + 1.2, h.mund.z0, h.mund.z1), kasten(h.x0, h.x1 - 0.4, h.z0 + 0.3, h.z1));
}
/**
 * So hoch liegt der Kies. Man läuft auf 0 wie im ganzen Raum, deshalb ist er dort nur fingerhoch; zu Hügeln türmt er sich an den Scheiben, in den Ecken und wo sonst niemand hintritt.
 */
export function kieshoehe(x: number, z: number): number {
  const rand = Math.min(x - WASSER.x0, WASSER.x1 - x, z - WASSER.z0, WASSER.z1 - z), auf = weich(1.5, 0.1, rand) * 0.2 + weich(-0.1, 1, huegel(x, z)) * 0.09;
  return 0.02 + auf * weich(0.1, 1.1, freiraum(x, z));
}
