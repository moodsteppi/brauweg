/** Die fünf Spiele Kippkasten, Echo, Halbieren, Schatten und Käfer auf der Leitung: Züge vom Gerät prüfen, Aufgaben fürs Gerät runden. Gerufen aus protokoll.ts und sicht.ts. */
import type { KnackaufgabeMehr, KnackZugMehr } from './aufgaben.js';
import { DINGE_JE_SCHATTEN } from './schatten.js';

/** Nur Form und Wertebereich; ob der Zug stimmt, entscheidet das Spiel. `punkte` holt Stellen auf die Karte. */
export function leseKnackMehr(z: Readonly<Record<string, unknown>>, um: number, punkte: (v: unknown) => number[] | null): (KnackZugMehr & { um: number }) | null {
  switch (z.spiel) {
    case 'kippkasten': return z.dreh === null || z.dreh === 'links' || z.dreh === 'rechts' ? { spiel: 'kippkasten', dreh: z.dreh, um } : null;
    case 'echo': return z.hin === 'links' || z.hin === 'rechts' || z.hin === 'hoch' || z.hin === 'runter' ? { spiel: 'echo', hin: z.hin, um } : null;
    case 'halbieren': {
      if (z.strich === null) return { spiel: 'halbieren', strich: null, um };
      if (!Array.isArray(z.strich) || z.strich.length !== 2) return null;
      const [von, nach] = z.strich.map(punkte);
      return von?.length === 2 && nach?.length === 2 ? { spiel: 'halbieren', strich: [[von[0]!, von[1]!], [nach[0]!, nach[1]!]], um } : null;
    }
    case 'schatten': {
      const p = punkte(z.ort), { nr } = z;
      return p?.length === 2 && typeof nr === 'number' && Number.isInteger(nr) && nr >= 0 && nr < DINGE_JE_SCHATTEN ? { spiel: 'schatten', nr, ort: [p[0]!, p[1]!], um } : null;
    }
    case 'kaefer': return typeof z.feilt === 'boolean' ? { spiel: 'kaefer', feilt: z.feilt, um } : null;
    default: return null;
  }
}

/** Eine Abschrift, in der jede Zahl gerundet ist. Verborgen wird nichts: Das Gerät rechnet mit der ganzen Aufgabe voraus. */
export function gerundet<A extends KnackaufgabeMehr>(a: A, runde: (v: number) => number): A {
  const auf = (v: unknown): unknown => typeof v === 'number' ? runde(v) : Array.isArray(v) ? v.map(auf) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, auf(w)])) : v;
  return auf(a) as A;
}
