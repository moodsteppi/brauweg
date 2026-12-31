/**
 * Eine Karte des Gartens für die Grafikkarte: je Stelle, wie weit es zum Wasser und zum nächsten Pfad ist, wie dunkel es am Boden ist und ob die Krone darüber steht.
 * Weil es Abstände sind und keine Farben, bleiben die Kanten, die der Boden daraus malt, auch von nahem scharf, obwohl die Karte grob ist.
 */
import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';

import { BADECKE, RIESENBAUM, WILDGARTEN, WILDGRUEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { pfadabstand, uferabstand, weich } from './fluss';

/** So weit reicht der Boden des Wildgartens: unter die Hecke, und zum Haus hin genau bis unter dessen Wände. */
export const FLAECHE = { x0: -16.6, x1: 35.5, z0: 46.9, z1: 87.9, hausX: 3.7, hausZ: 64.3 } as const;
const F = FLAECHE;
/** Texel je Meter. */
const FEIN = 5;

/** Wie nah man am Rand des Gartens ist: an Hecke und Hauswand. */
export function randabstand(x: number, z: number): number {
  const w = WILDGARTEN, b = BADECKE, aussen = Math.min(x - w.x0, w.x1 - x, z - w.z0, w.z1 - z), zurEcke = x > b.x || z < b.z ? Math.max(b.x - x, z - b.z) : Math.hypot(b.x - x, z - b.z);
  return Math.min(aussen, zurEcke);
}
/** So dunkel ist es hier am Boden: unter dem Grün, am Fuß von Hecke, Wand und Baum. */
export function bodenschatten(x: number, z: number): number {
  let d = 0.8 * weich(1.5, 0, randabstand(x, z));
  d = Math.max(d, 0.9 * weich(RIESENBAUM.r + 2.6, RIESENBAUM.r + 0.1, Math.hypot(x - RIESENBAUM.x, z - RIESENBAUM.z)));
  for (const g of WILDGRUEN) d = Math.max(d, g.rund ? 0.85 * weich(g.b / 2 + 0.55, g.b / 2 - 0.5, Math.hypot(x - g.x, z - g.z)) : 0.75 * weich(0.5, -0.4, Math.max(Math.abs(x - g.x) - g.b / 2, Math.abs(z - g.z) - g.t / 2)));
  return d;
}

export function baueFeld(): DataTexture {
  const b = Math.round((F.x1 - F.x0) * FEIN), h = Math.round((F.z1 - F.z0) * FEIN), daten = new Uint16Array(b * h * 4), halb = DataUtils.toHalfFloat;
  for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) {
    const x = F.x0 + ((i + 0.5) / b) * (F.x1 - F.x0), z = F.z0 + ((j + 0.5) / h) * (F.z1 - F.z0), k = (j * b + i) * 4;
    daten[k] = halb(uferabstand(x, z));
    daten[k + 1] = halb(pfadabstand(x, z));
    daten[k + 2] = halb(bodenschatten(x, z));
    daten[k + 3] = halb(weich(RIESENBAUM.krone + 1.5, RIESENBAUM.krone - 3.5, Math.hypot(x - RIESENBAUM.x, z - RIESENBAUM.z)));
  }
  const t = new DataTexture(daten, b, h, RGBAFormat, HalfFloatType);
  t.magFilter = t.minFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}
