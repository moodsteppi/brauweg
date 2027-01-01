/**
 * Was im großen Aquarium lebt und wo darin Wasser ist (Maße: aquarium.ts). Alles hier ist reine Rechnung aus der Rundenzeit: Server, Gerät und Bots sehen die Fische und Quallen deshalb
 * an derselben Stelle, ohne dass je eine davon über die Leitung geht. Nur was ein Mensch daran ändert, steht in der Welt (`Welt.fische`): wer auf welchem sitzt, und welcher gerade erst
 * zu seiner Runde zurückschwimmt. Das Schwimmen selbst rechnet tauchen.ts.
 */
import { BECKEN, FILTERKLAPPE, QUALLENFELD, REITFISCHE, WASSERSPIEGEL } from './aquarium.js';
import type { FischStand, Punkt, Punkt3 } from './typen.js';
import { TAUCHEN } from './werte.js';

/** Hier steht das Wasser: innen am Glas und an den Wänden. */
export const WASSER = { x0: BECKEN.x0 + BECKEN.glas, x1: BECKEN.x1, z0: BECKEN.z0 + BECKEN.glas, z1: BECKEN.z1, y0: 0, y1: WASSERSPIEGEL } as const;
/** Ist diese Stelle im Wasser des großen Aquariums? Die Wasserhaut in der Scheibe zählt noch nicht dazu. */
export const imWasser = (p: Punkt3): boolean => p.x > WASSER.x0 && p.x < WASSER.x1 && p.z > WASSER.z0 && p.z < WASSER.z1 && p.y > -0.01 && p.y < BECKEN.hoehe;

/** Genauso von oben gesehen, für die Hand: Sie ist im Becken, sobald sie über dem Wasser ist. */
export const ueberWasser = ({ x, z }: Punkt): boolean => x > WASSER.x0 && x < WASSER.x1 && z > WASSER.z0 && z < WASSER.z1;

/** `winkel` wie bei einer Figur: 0 schaut nach +z. `neigung`: Bogenmaß, positiv geht es hinauf. */
export interface Fischlage extends Punkt3 { winkel: number; neigung: number }
/** Eine Ellipse, auf der er dabei auf und ab schwimmt. `dauer`: Sekunden je Runde, negativ: andersherum. */
interface Runde { x: number; z: number; rx: number; rz: number; y: number; hub: number; wellen: number; dauer: number; start: number }
/** Jeder hat sein eigenes Stockwerk, damit sich nie zwei begegnen; Riff, Wrack und Quallen lassen sie alle links liegen. */
const RUNDEN: readonly Runde[] = [
  // Der Gemütliche dicht über dem Kies, an der unteren Wasserhaut vorbei.
  { x: 59.2, z: 59.25, rx: 3.6, rz: 0.75, y: 1.4, hub: 0.25, wellen: 2, dauer: 17, start: 0 },
  // Einmal ums ganze Becken, zwischen Wrack und Quallen.
  { x: 57.4, z: 60.9, rx: 5.3, rz: 2.2, y: 3.5, hub: 0.35, wellen: 1, dauer: -21, start: 0.35 },
  // Vor der oberen Wasserhaut, westlich der Quallen.
  { x: 53.9, z: 60.3, rx: 2.9, rz: 1.8, y: 5.2, hub: 0.5, wellen: 2, dauer: 14, start: 0.6 },
  // Ganz oben über dem Riff.
  { x: 52.4, z: 60.9, rx: 4, rz: 2.2, y: 8.6, hub: 1.1, wellen: 1, dauer: -18, start: 0.15 },
];
/** Wo ein großer Fisch auf seiner Runde gerade ist. */
export function fischlage(nr: number, zeit: number): Fischlage {
  const r = RUNDEN[nr]!, w = 2 * Math.PI * (zeit / r.dauer + r.start), jeSekunde = (2 * Math.PI) / r.dauer;
  const vx = -Math.sin(w) * r.rx * jeSekunde, vz = Math.cos(w) * r.rz * jeSekunde, vy = Math.cos(w * r.wellen) * r.wellen * r.hub * jeSekunde;
  return { x: r.x + Math.cos(w) * r.rx, y: r.y + Math.sin(w * r.wellen) * r.hub, z: r.z + Math.sin(w) * r.rz, winkel: Math.atan2(vx, vz), neigung: Math.atan2(vy, Math.hypot(vx, vz)) };
}
/** Wo er wirklich ist: auf seiner Runde, oder auf dem Rückweg dorthin. Reitet ihn jemand, ist er bei dem, und das weiß nur dessen Figur. */
export function fischort({ nr, los }: Pick<FischStand, 'nr' | 'los'>, zeit: number): Fischlage {
  const t = los ? (zeit - los.seit) / los.dauer : 1;
  if (!los || t >= 1) return fischlage(nr, zeit);
  const ziel = fischlage(nr, los.seit + los.dauer), s = Math.max(0, t), sanft = s * s * (3 - 2 * s), dx = ziel.x - los.x, dy = ziel.y - los.y, dz = ziel.z - los.z;
  return { x: los.x + dx * sanft, y: los.y + dy * sanft, z: los.z + dz * sanft, winkel: s > 0.9 ? ziel.winkel : Math.atan2(dx, dz), neigung: Math.atan2(dy, Math.hypot(dx, dz)) };
}
export const neueFische = (): FischStand[] => Array.from({ length: REITFISCHE }, (_, nr) => ({ nr, reiter: null, los: null }));

/** Wo eine Qualle vor dem Filter gerade schwebt. Jede steigt und sinkt in ihrem eigenen Takt: So geht der Vorhang immer wieder anders auf. */
export function quallenlage(nr: number, zeit: number): Punkt3 {
  const { x0, x1, y0, y1, z0, z1, anzahl } = QUALLENFELD, w = 2 * Math.PI, breit = (x1 - x0 - 1) / (anzahl - 1);
  return {
    x: x0 + 0.5 + breit * nr + 0.35 * Math.sin(w * (zeit / 9 + nr * 0.37)), y: (y0 + y1) / 2 + ((y1 - y0) / 2) * Math.sin(w * (zeit / (7 + (nr % 3) * 1.3) + nr * 0.618)),
    z: (z0 + z1) / 2 + ((z1 - z0) / 2) * Math.sin(w * (zeit / 13 + nr * 0.29)),
  };
}

const weit = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Was davon Welt und Sicht beide wissen. */
export interface Tauchend { fisch: number | null; zuckt: number | boolean }
/** An welchem großen Fisch kann sich die Figur gerade festhalten? Der nächste in Reichweite, auf dem noch niemand sitzt; null: an keinem. */
export function vorFisch(f: Punkt3 & { taucht?: Tauchend | null }, fische: readonly FischStand[], zeit: number): number | null {
  if (!f.taucht || f.taucht.fisch !== null || Number(f.taucht.zuckt) > 0) return null;
  let bester: number | null = null, wert: number = TAUCHEN.fisch.reichweite;
  // Vom Bauch aus gemessen: Dort ist auch der Fisch am nächsten.
  for (const s of fische) { const w = s.reiter === null ? weit({ x: f.x, y: f.y + TAUCHEN.mitte, z: f.z }, fischort(s, zeit)) : Infinity; if (w <= wert) { wert = w; bester = s.nr; } }
  return bester;
}
/** So weit (m) ist es bis zum Ausgang, in allen drei Richtungen. */
export const bisFilter = (p: Punkt3): number => weit({ ...p, y: p.y + TAUCHEN.mitte }, FILTERKLAPPE);
