/** Was die Spiele der Waffen gemeinsam haben: ein Feld von 0 bis 1, auf das gezielt wird, x nach rechts und y nach unten. */
import type { SpielZug, WaffenArt } from '../../typen.js';

export interface Feldort { x: number; y: number }
/** Der Zug dieser Waffe. */
export type Schuss<W extends WaffenArt> = Extract<SpielZug, { spiel: W }>;

export const MITTE: Feldort = { x: 0.5, y: 0.5 };
export const entfernt = (a: Feldort, b: Feldort): number => Math.hypot(a.x - b.x, a.y - b.y);
export const zwischen = (zufall: () => number, { von, bis }: { von: number; bis: number }): number => von + zufall() * (bis - von);
/** Wie weit etwas in seinem Kreislauf ist, in Bogenmaß. */
export const kreislauf = ({ ab, start }: { ab: number; start: number }, takt: number, zeit: number): number => 2 * Math.PI * (start + (zeit - ab) / takt);
export const klemme01 = (v: number): number => Math.min(1, Math.max(0, v));
