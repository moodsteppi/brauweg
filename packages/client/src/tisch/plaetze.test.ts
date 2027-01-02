import { describe, expect, it } from 'vitest';

import { slotFor } from './index';

describe('Plätze am Tisch', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9])('vergibt zu %i jeden Platz nur einmal, von jedem Sitz aus', (sitze) => {
    for (let ich = 0; ich < sitze; ich++) {
      const andere = Array.from({ length: sitze }, (_, s) => s).filter((s) => s !== ich);
      const plaetze = andere.map((s) => slotFor(s, ich, sitze));
      expect(new Set(plaetze).size).toBe(sitze - 1);
      // Unten sitzt nur man selbst.
      expect(plaetze).not.toContain('bottom');
    }
  });
});
