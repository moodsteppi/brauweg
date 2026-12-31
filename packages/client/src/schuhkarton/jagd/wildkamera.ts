/**
 * Wie die Kamera der Menschen im Wildgarten steht: unten etwas weiter weg, damit man sieht, wohin die Wege führen; auf den Pilzen und dem Ast noch weiter und flacher, sonst sähe man
 * nur Rinde; im hohlen Baum nah und steil, denn dort schaut man durch den Boden hinunter. Nur Rechnen, wie kamera.ts, die es übernimmt.
 */
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { EICHHORNAST, imBaum, imWildgarten, RIESENBAUM, SPALIER } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

/** `weit`: so viel vom gewöhnlichen Abstand. `steiler`: so viel (Bogenmaß) mehr schaut sie hinab. */
export interface Wildblick { weit: number; steiler: number }
const SONST: Wildblick = { weit: 1, steiler: 0 };
const ORTE = { wiese: { weit: 1.12, steiler: -0.03 }, treppe: { weit: 1.28, steiler: -0.06 }, ast: { weit: 1.45, steiler: -0.12 }, spalier: { weit: 1.15, steiler: 0 }, baum: { weit: 0.8, steiler: 0.06 } } as const satisfies Record<string, Wildblick>;
/** So schnell (je Sekunde) gleitet sie von einem zum anderen. */
export const WILDRATE = 2.2;

export function wildblick(f: Punkt3): Wildblick {
  if (f.y < -1 || !imWildgarten(f)) return SONST;
  if (imBaum(f)) return ORTE.baum;
  const amStamm = Math.hypot(f.x - RIESENBAUM.x, f.z - RIESENBAUM.z);
  if (f.y > EICHHORNAST.von.y - 1.2) return ORTE.ast;
  if (f.y > 0.7 && amStamm < RIESENBAUM.r + 2) return ORTE.treppe;
  if (f.y > 0.7 && f.z < SPALIER.z + 1.4) return ORTE.spalier;
  return ORTE.wiese;
}
