/**
 * Wohin die Kamera in Tropfstadt kann. Nur Rechnen, wie kameraarm.ts: Die Stadt hat eigene Wände, eine eigene Decke und einen Grund, der tief unter dem Boden vom Haus liegt.
 *
 * Halten lassen sie nur die Wände und was so groß ist, dass man dahinter gar nichts sähe. Die Häuser nicht: Wo eines zwischen ihr und der Figur steht, löst es sich im Ganzen auf
 * (`imWeg`, stoff.ts). Sonst klebte sie in jeder Gasse am Nacken.
 */
import { BAUPLAETZE, STADTEINGANG, STADTKOERPER, STADTRAND, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Flaeche, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { freierArm } from './kameraarm';

/** Örtlich (stadt.ts im Kern) ↔ Bild. */
export const insStadtbild = (p: Punkt3): Punkt3 => ({ x: STADTEINGANG.x + p.x, y: p.y - TORHOEHE, z: STADTEINGANG.z + p.z });
export const ausStadtbild = (p: Punkt3): Punkt3 => ({ x: p.x - STADTEINGANG.x, y: p.y + TORHOEHE, z: p.z - STADTEINGANG.z });
/** Der Grund des Kanals im Bild. */
export const STADTGRUND = -TORHOEHE;
/** Beim Hineinlaufen schwenkt der Blick dorthin, wo die Stadt am schönsten ist: die Treppe hinab über den ganzen Markt. */
export const STADTBLICK = { x: STADTEINGANG.x + 13, z: STADTEINGANG.z + 1.6, steiler: 0.02 } as const;

const GROSS = new Set(['pfeiler', 'torplatz', 'galerie', 'unterbau', 'terrasse']);
const HAELT: readonly Flaeche[] = STADTKOERPER.filter((f) => GROSS.has(f.id));
/** So weit bleibt sie von den Wänden der Höhle weg. */
const LUFT = 0.35;
/** Der Anteil der Strecke, den sie nach hinten kommt. Beide Orte im Bild. */
export function stadtarm(auge: Punkt3, nach: Punkt3): number {
  const a = ausStadtbild(auge), n = ausStadtbild(nach);
  let frei = freierArm(a, n, HAELT);
  for (const [von, bis, ab, zu] of [[a.x, n.x, STADTRAND.x0, STADTRAND.x1], [a.y, n.y, 0, STADTRAND.decke - 0.6], [a.z, n.z, STADTRAND.z0, STADTRAND.z1]] as const) {
    if (bis < ab + LUFT) frei = Math.min(frei, Math.max(0, (von - ab - LUFT) / (von - bis)));
    if (bis > zu - LUFT) frei = Math.min(frei, Math.max(0, (zu - LUFT - von) / (bis - von)));
  }
  return frei;
}

/** Ein Haus, das zwischen Kamera und Figur steht: seine Säule und wie weit es schon weg ist. */
export interface Hindernis { nr: number; x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
/** Was auf dem Haus sitzt und davor hängt, geht mit. */
const VOR = 0.35, AUFSATZ = 1.6;
const HAEUSER: readonly Hindernis[] = BAUPLAETZE.flatMap((p) => (p.immer === 'block' || p.immer === 'stand' ? [] : [{ nr: p.nr, x0: p.x - p.b / 2, x1: p.x + p.b / 2, z0: p.z - p.t / 2, z1: p.z + p.t / 2, y0: p.y0, y1: p.y0 + p.h }]));
/** Welche Häuser stehen auf der Strecke von der Kamera zur Figur? Beide örtlich. */
export function imWeg(kamera: Punkt3, figur: Punkt3): readonly Hindernis[] {
  return HAEUSER.filter((h) => {
    // Steht er darauf, soll es unter ihm nicht verschwinden.
    if (figur.y > h.y1 - 0.2) return false;
    let ab = 0, bis = 0.93;
    for (const [von, nach, lo, hi] of [[kamera.x, figur.x, h.x0 - 0.15, h.x1 + 0.15], [kamera.y, figur.y + 0.7, h.y0, h.y1 + 0.4], [kamera.z, figur.z, h.z0 - 0.15, h.z1 + 0.15]] as const) {
      const w = nach - von;
      if (Math.abs(w) < 1e-6) { if (von < lo || von > hi) return false; continue; }
      const p = (lo - von) / w, q = (hi - von) / w;
      ab = Math.max(ab, Math.min(p, q)); bis = Math.min(bis, Math.max(p, q));
    }
    return ab < bis;
  });
}
export const hausumriss = (h: Hindernis): readonly [x0: number, x1: number, z0: number, z1: number, y0: number, y1: number] => [h.x0 - VOR, h.x1 + VOR, h.z0 - VOR, h.z1 + VOR, h.y0 + 0.02, h.y1 + AUFSATZ];
