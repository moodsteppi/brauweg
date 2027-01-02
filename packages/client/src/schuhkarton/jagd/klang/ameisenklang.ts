/**
 * Was man im hohlen Baum hört: Tausend kleine Füße krabbeln unter dem Harz, und die Lampen der Ameisenstadt surren. Lauter, je näher man am Harz ist; bei Alarm wird es
 * schneller und höher, und ein Glöckchen schlägt an. Gemischt aus Klängen, die es schon gibt; neue lädt das Spiel dafür nicht.
 */
import { HARZBODEN, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { wuerfel } from '../../modelle/stil-haus';
import type { Klangmelder } from '../klang';

/** So weit (m) vom Rand des Harzes ist nichts mehr zu hören, und so hoch darüber auch nicht. */
const REICHT = 3.4, HOCH = 3.2;
/** Alle so viele Sekunden, in Ruhe und bei vollem Alarm. */
const KRABBELN = [0.3, 0.11] as const, SURREN = [3.6, 1.7] as const, GLOCKE = 0.42;
/** Ab hier ist es ein Alarm, und erst darunter gilt er als vorbei: Sonst bimmelte es bei jeder Schwankung neu. */
const LOS = 0.12, VORBEI = 0.03;

/** Wie laut es hier ist, 0 bis 1. */
export function harznaehe(ohr: Punkt3): number {
  const weg = Math.max(0, Math.hypot(ohr.x - RIESENBAUM.x, ohr.z - RIESENBAUM.z) - HARZBODEN.r);
  return ohr.y < -0.5 ? 0 : Math.max(0, 1 - weg / REICHT) * Math.max(0, 1 - ohr.y / HOCH);
}
export class Ameisenklang {
  private readonly z = wuerfel(6031);
  private krabbelt = 0.1; private surrt = 0.4; private glocke = 0; private schlaegt = 0; private alarm = false;
  constructor(private readonly klinge: Klangmelder) {}

  /** Je Bild. `ohr`: die eigene Figur, `null` für alle, die nichts davon hören. */
  stelle(dt: number, unruhe: number, ohr: Punkt3 | null): void {
    const nah = ohr ? harznaehe(ohr) : 0;
    if (!ohr || nah <= 0.02) { this.alarm = unruhe > LOS; this.glocke = 0; return; }
    // Nach einer langen Pause (der Reiter lag im Hintergrund) holt nichts etwas nach.
    const s = Math.min(dt, 0.25), wild = Math.min(1, unruhe * 1.6), misch = ([a, b]: readonly [number, number]): number => a + (b - a) * wild;
    const irgendwo = (): Punkt3 => { const w = this.z() * 6.283, r = this.z() * HARZBODEN.r; return { x: RIESENBAUM.x + Math.cos(w) * r, y: -0.3, z: RIESENBAUM.z + Math.sin(w) * r }; };
    if ((this.krabbelt -= s) <= 0) { this.krabbelt = misch(KRABBELN) * (0.6 + this.z() * 0.8); this.klinge('kreatur_trippelt', irgendwo(), nah * (0.12 + 0.2 * wild) * (0.6 + 0.4 * this.z()), (1.9 + 0.5 * wild) * (0.86 + this.z() * 0.3)); }
    if ((this.surrt -= s) <= 0) { this.surrt = misch(SURREN) * (0.8 + this.z() * 0.4); this.klinge('waffe_summt', { x: RIESENBAUM.x, y: -1.5, z: RIESENBAUM.z }, nah * (0.09 + 0.08 * wild), 0.72 + 0.35 * wild); }
    if (!this.alarm && unruhe > LOS) { this.alarm = true; this.glocke = 5; this.schlaegt = 0; } else if (this.alarm && unruhe < VORBEI) this.alarm = false;
    if (this.glocke > 0 && (this.schlaegt -= s) <= 0) { this.schlaegt = GLOCKE; this.klinge('gloeckchen', { x: RIESENBAUM.x, y: -1, z: RIESENBAUM.z }, nah * 0.3 * (0.4 + 0.12 * this.glocke), 1.5); this.glocke--; }
  }
}
