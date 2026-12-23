/**
 * Wo ein Punkt des Hauses auf dem Bildschirm liegt, in Bruchteilen der Fläche. So kann die Anzeige etwas an die
 * eigene Figur oder an ein Zimmer setzen, ohne in die Szene zu greifen. Dieselbe Rechnung wie three.js; der Test
 * hält beide gegeneinander.
 */
import { grundflaeche } from '@brauweg/schuhkarton-kern/haus';
import type { MenschId, MenschSicht, MoebelSicht, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/typen';

import type { Kameralage } from '../../kamera';

export interface Bildpunkt { x: number; y: number; /** Höhe eines Hausmeters an dieser Stelle, in Bildhöhen. */ jeMeter: number }

/** `seiten` ist Breite durch Höhe des Bildes. null = hinter der Kamera. */
export function aufBild(k: Kameralage, p: Punkt3, seiten: number): Bildpunkt | null {
  const dx = p.x - k.ort.x, dy = p.y - k.ort.y, dz = p.z - k.ort.z;
  const sg = Math.sin(k.gier), cg = Math.cos(k.gier), sn = Math.sin(k.neigung), cn = Math.cos(k.neigung);
  const flach = dx * sg + dz * cg;
  const tiefe = flach * cn + dy * sn;
  if (tiefe < 0.05) return null;
  const halb = Math.tan((k.oeffnung * Math.PI) / 360) * tiefe;
  const quer = dz * sg - dx * cg, hoch = dy * cn - flach * sn;
  return { x: (1 + quer / (halb * seiten)) / 2, y: (1 - hoch / halb) / 2 + k.hebung, jeMeter: 1 / (2 * halb) };
}

/** So schnell zieht szene.ts die Kamera des Menschen nach; ein größerer Sprung ist dort ein Schnitt. */
const NACHZIEHEN = 12, SCHNITT = 8;
/** Rechnet die nachlaufende Kamera mit, sonst schwämme die Welle beim Loslaufen neben der Figur. */
export class Kamerafolge {
  private lage: Kameralage | null = null;
  folge(soll: Kameralage, dt: number): Kameralage {
    const alt = this.lage;
    const f = alt && Math.hypot(alt.ort.x - soll.ort.x, alt.ort.z - soll.ort.z) < SCHNITT ? 1 - Math.exp(-dt * NACHZIEHEN) : 1;
    const m = (a: number, b: number): number => a + (b - a) * f;
    this.lage = !alt ? soll : {
      ...soll, oeffnung: m(alt.oeffnung, soll.oeffnung),
      ort: { x: m(alt.ort.x, soll.ort.x), y: m(alt.ort.y, soll.ort.y), z: m(alt.ort.z, soll.ort.z) },
    };
    return this.lage;
  }
}

/** So weit neben einem Möbel gilt es noch als „unter der Hand“. */
const DANEBEN = 0.6;
/** Das Möbel unter der Hand. Steht sie über mehreren, gewinnt das kleinere: Den Hocker auf dem Teppich trifft man sonst nie. */
export function moebelUnter(moebel: readonly MoebelSicht[], p: Punkt): MoebelSicht | null {
  let bestes: MoebelSicht | null = null, wert = Infinity;
  for (const m of moebel) {
    if (m.getragenVon !== null || m.inDerHand) continue;
    const f = grundflaeche(m);
    const d = Math.hypot(Math.max(0, Math.abs(p.x - f.x) - f.b / 2), Math.max(0, Math.abs(p.z - f.z) - f.t / 2));
    if (d > DANEBEN) continue;
    const w = d * 100 + f.b * f.t;
    if (w < wert) { wert = w; bestes = m; }
  }
  return bestes;
}

/** So nah an der Mitte der Hand steht ein Mensch unter ihr. Ob der Griff gelingt, entscheidet allein der Kern. */
const UNTER_HAND = 0.8;
/** Wer gerade unter der Hand steht. Kennt nur Menschen, die die Sicht des Alien ohnehin enthält. */
export function menschUnter(menschen: readonly MenschSicht[], p: Punkt): MenschId | null {
  let wer: MenschId | null = null, nah = UNTER_HAND;
  for (const m of menschen) {
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (m.ort !== 'frei' && d < nah) { nah = d; wer = m.id; }
  }
  return wer;
}
