/** Jedes Werkfeld liegt bei der Stelle, an der nach den Regeln gearbeitet wird: Ziehen Möbel oder ganze Räume um, bleibt sonst das Feld zurück, und die Kamera fliegt ins Leere. */
import { describe, expect, it } from 'vitest';

import { STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { station } from '../../modelle/alien/pflicht';
import { werklage } from './lage';

/** Weiter reicht vom Stand aus kein Arm; das Weiteste ist heute gut sechs Meter. */
const REICHT = 7;

describe('Wo das Werkfeld liegt', () => {
  it.each(Object.keys(STATIONEN) as SpielArt[])('%s: in Reichweite der Station und vor dem Alien', (spiel) => {
    const { ort, winkel } = station(spiel);
    for (const hoch of [false, true]) {
      const { mitte } = werklage(spiel, hoch), dx = mitte.x - ort.x, dz = mitte.z - ort.z;
      expect(Math.hypot(dx, dz), hoch ? 'hochkant' : 'quer').toBeLessThan(REICHT);
      // Wer dicht davor steht, dem sagt die Richtung nichts.
      if (Math.hypot(dx, dz) > 1.5) expect((dx * Math.sin(winkel) + dz * Math.cos(winkel)) / Math.hypot(dx, dz), hoch ? 'hochkant' : 'quer').toBeGreaterThan(0.3);
    }
  });
});
