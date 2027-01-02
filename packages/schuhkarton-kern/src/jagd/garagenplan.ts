/**
 * Der Bauplan der Garage und wie er ins Haus gelegt ist.
 *
 * Sie hing einmal hinten an der Küche und hängt jetzt rechts daneben. Dafür ist sie als Ganzes gedreht, eine Vierteldrehung nach links von oben gesehen, und nicht neu gebaut: Im
 * Bauplan liegt ihre Wand zur Küche noch oben (z 47,2), das Rolltor rechts (x 64). Was „…_MASS“ heißt, zählt in diesem Plan; ohne den Zusatz gilt es im Haus. Regeln, Bots und Karte
 * nehmen nur die Orte im Haus. Das Bild baut die Garage im Plan und dreht die fertige Gruppe, sonst müsste jede Schraube umgerechnet werden.
 *
 *      Plan                                   Haus
 *        Küche                                  Rolltor
 *      +--Tür--+                              +---------+
 *      |       | Rolltor                Küche Tür       |
 *      +-------+                              +---------+
 *
 * Gespiegelt wird dabei nichts: Was im Plan rechts von etwas steht, steht es danach auch.
 */
import type { Punkt, Rechteck } from './typen.js';

/** Im Plan, innen gemessen. */
export const GARAGE_MASS = { x0: 36, x1: 64, z0: 47.2, z1: 64 } as const;

/** Dorthin kommt der Nullpunkt des Plans. Im Bild heißt dasselbe: Gruppe bei (`x`, 0, `z`), um `winkel` um die Hochachse gedreht. */
export const GARAGENLAGE = { x: 22, z: 84.3, winkel: Math.PI / 2 } as const;
/** Auf Tausendstel, sonst stünde hinter jeder Zahl ein Rest vom Rechnen. */
const glatt = (v: number): number => Math.round(v * 1000) / 1000 + 0;

/** Vom Plan ins Haus. Was sonst noch an der Stelle hängt (`y`, Namen), bleibt. */
export const ortIn = <P extends Punkt>(p: P): P => ({ ...p, x: glatt(p.z + GARAGENLAGE.x), z: glatt(GARAGENLAGE.z - p.x) });
/** Vom Haus zurück in den Plan. */
export const ortImPlan = <P extends Punkt>(p: P): P => ({ ...p, x: GARAGENLAGE.z - p.z, z: p.x - GARAGENLAGE.x });
export const rechteckIn = <R extends Rechteck>(r: R): R => ({ ...ortIn(r), b: r.t, t: r.b });
/** Eine Richtung oder ein Versatz. */
export const richtungIn = ({ x, z }: Punkt): Punkt => ({ x: z + 0, z: -x + 0 });
/** Und zurück: wohin jemand im Plan will. */
export const richtungImPlan = ({ x, z }: Punkt): Punkt => ({ x: -z + 0, z: x + 0 });
/** Ein Blick (0 ist +z, dann im Sinn von Math.atan2(x, z)). */
export const winkelIn = (w: number): number => w + GARAGENLAGE.winkel;
/** Ein Winkel um eine Mitte herum (0 ist +x, dann im Sinn von Math.atan2(z, x)), wie ihn Beine und Streben haben. */
export const kreiswinkelIn = (w: number): number => w - GARAGENLAGE.winkel;
/** Ein Feld aus Grenzen. */
export const feldIn = ({ x0, x1, z0, z1 }: { x0: number; x1: number; z0: number; z1: number }): { x0: number; x1: number; z0: number; z1: number } =>
  ({ x0: glatt(z0 + GARAGENLAGE.x), x1: glatt(z1 + GARAGENLAGE.x), z0: glatt(GARAGENLAGE.z - x1), z1: glatt(GARAGENLAGE.z - x0) });
