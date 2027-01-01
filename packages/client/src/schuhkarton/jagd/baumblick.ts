/**
 * Den Riesenbaum hinauf: Auf jedem Baumpilz zeigt die Kamera von selbst den nächsten, vom obersten aus den Ast und dort das Eichhörnchen. Die Pilze stehen wie eine Wendeltreppe um den Stamm;
 * wer dabei selbst drehen muss, springt ins Leere. Drehen tut die Kamera (kamera.ts, `zumSprung`) wie im Schuhkarton: weich, und wer wischt, hat Vorrang.
 */
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BAUMPILZE, EICHHORNAST, PILZMASS, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import type { Blickziel } from './kamera';

/** Hier geht es hinauf: flacher als beim Springen im Schuhkarton, sonst fehlte der nächste Pilz oben im Bild. */
const HINAUF = -0.06;
const PILZE: readonly Blickziel[] = BAUMPILZE.map(({ x, z }) => ({ x, z, steiler: HINAUF })), AST: Blickziel = { ...EICHHORNAST.von, steiler: HINAUF }, AM_ENDE: Blickziel = { ...EICHHORNAST.bis, steiler: 0 };
const { von, bis, b: BREIT } = EICHHORNAST, LANG = Math.hypot(bis.x - von.x, bis.z - von.z);
/** Steht er auf dem Ast? */
function aufAst({ x, y, z }: Punkt3): boolean {
  const u = Math.max(0, Math.min(1, ((x - von.x) * (bis.x - von.x) + (z - von.z) * (bis.z - von.z)) / LANG ** 2));
  return Math.abs(y - von.y) < 0.03 && Math.hypot(x - von.x - (bis.x - von.x) * u, z - von.z - (bis.z - von.z) * u) < BREIT / 2;
}

/** `flug`: Er springt gerade, dann gilt das Ziel von eben. `null`: Er steht am Boden oder ist nicht am Baum. */
export function baumziel(f: Punkt3): Blickziel | 'flug' | null {
  const amStamm = Math.hypot(f.x - RIESENBAUM.x, f.z - RIESENBAUM.z);
  if (f.y < BAUMPILZE[0]!.y - 0.03 || amStamm > RIESENBAUM.krone) return null;
  const auf = BAUMPILZE.findIndex((p) => Math.abs(f.y - p.y) < 0.03 && Math.hypot(f.x - p.x, f.z - p.z) < PILZMASS.b / 2 + 0.05);
  if (auf >= 0) return PILZE[auf + 1] ?? AST;
  return aufAst(f) ? AM_ENDE : 'flug';
}
