/** Der Raum mit den Terrarien hat seine eigene leise Kulisse, und die bleibt in ihm. */
import { describe, expect, it } from 'vitest';

import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GLASHAUS } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Biosphaerenklang } from './biosphaerenklang';

/** Was in zwanzig Sekunden an dieser Stelle zu hören ist. */
function hoere(ohr: Punkt3 | null): { laut: number; z: number }[] {
  const l: { laut: number; z: number }[] = [];
  const k = new Biosphaerenklang((_, ort, staerke) => { l.push({ laut: staerke ?? 1, z: ort!.z }); });
  for (let t = 0; t < 20; t += 0.05) k.stelle(t, ohr);
  return l;
}
/** In der Ecke am Aquarium: im Raum, aber zu weit vom Glashaus, um davon etwas zu hören. */
const ecke = { x: TERRARIENRAUM.x1 - 3, y: 0, z: TERRARIENRAUM.z1 - 2 };

describe('Die Kulisse der Terrarien', () => {
  it('wer im Raum steht, hört es leise blubbern, aus dem Raum selbst', () => {
    const l = hoere(ecke);
    expect(l.length).toBeGreaterThan(10);
    for (const { laut, z } of l) { expect(laut).toBeLessThan(0.25); expect(z).toBeGreaterThan(TERRARIENRAUM.z0); }
  });
  it('im Glashaus selbst raschelt der Farn dort, wo es jetzt steht', () => {
    const { x0, x1, z0, z1 } = GLASHAUS;
    for (const { z } of hoere({ x: (x0 + x1) / 2, y: 0, z: (z0 + z1) / 2 })) expect(z).toBeGreaterThan(TERRARIENRAUM.z0);
  });
  it('in der Küche davor, unter dem Boden und für das Alien ist es still', () => {
    expect(hoere({ ...ecke, z: MAUER.z + 5 })).toEqual([]);
    expect(hoere({ ...ecke, y: -2 })).toEqual([]);
    expect(hoere(null)).toEqual([]);
  });
});
