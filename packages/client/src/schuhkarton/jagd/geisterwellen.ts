/**
 * Wo das Alien durch eine Wand geht, laufen auf ihr Ringe auseinander wie auf Wasser: auf beiden Seiten, damit auch das andere Zimmer sieht, was gleich
 * herauskommt. Rechnet nur; gezeichnet wird mit den Ringen aus `modelle/wirkung.ts`.
 */
import { HANDMAUERN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { HANDWAENDE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Ringbild } from './modelle/wirkung';

/** So viele Ringe laufen auf jeder Seite zugleich, so lange braucht einer bis nach außen (s), und so weit steht er vor der Wand (m). */
const WELLE = { ringe: 3, dauer: 0.75, davor: 0.14, farbe: '#b9efff' } as const;
/** Höchstens so viele Ringe kommen je Bild zusammen: Hand und Körper, jeder auf beiden Seiten. */
export const GEISTERRINGE = 2 * 2 * WELLE.ringe;

/** In welcher Wand steckt, wer hier ist und `breit` nach jeder Seite reicht? Ihre Mitte, ihre halbe Dicke und wohin sie schaut. */
export function wandBei(p: Punkt, breit: number): { x: number; z: number; halb: number; wand: Punkt } | null {
  for (const f of [...HANDMAUERN, ...HANDWAENDE]) {
    if (Math.abs(p.x - f.x) >= f.b / 2 + breit || Math.abs(p.z - f.z) >= f.t / 2 + breit) continue;
    return f.b < f.t ? { x: f.x, z: p.z, halb: f.b / 2, wand: { x: 1, z: 0 } } : { x: p.x, z: f.z, halb: f.t / 2, wand: { x: 0, z: 1 } };
  }
  return null;
}

/** Die Ringe um eine Stelle, an der gerade etwas durch die Wand kommt; `weit` ist der größte, `anteil` 0 bis 1 ist, wie sehr es Geist ist. */
export function geisterwellen(ort: Punkt3, breit: number, weit: number, anteil: number, uhr: number): Ringbild[] {
  const w = anteil > 0.02 ? wandBei(ort, breit) : null;
  if (!w) return [];
  return [1, -1].flatMap((seite) => Array.from({ length: WELLE.ringe }, (_, i): Ringbild => {
    const u = (uhr / WELLE.dauer + i / WELLE.ringe) % 1, ab = seite * (w.halb + WELLE.davor);
    return { x: w.x + w.wand.x * ab, y: ort.y, z: w.z + w.wand.z * ab, wand: { x: w.wand.x * seite, z: w.wand.z * seite }, radius: weit * (0.25 + 0.75 * Math.sqrt(u)), dick: 0.16, farbe: WELLE.farbe, deckung: 0.95 * anteil * (1 - u) };
  }));
}
