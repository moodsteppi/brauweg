// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { naechsterZuschauSitz, zuschaubare, zuschauSitz } from './zustandslese';

/* Nach dem Einlochen zuschauen (Robin, 29.11.2026) — eine Regel für Bühne und Partie. */
describe('zuschauSitz', () => {
  const alle = [true, true, true, true];

  it('niemandem, solange der eigene Ball spielt', () => {
    expect(zuschauSitz(alle, [false, false, false, false], 1, null)).toBeNull();
  });

  it('eingelocht: dem nächsten Sitz, der noch spielt', () => {
    expect(zuschauSitz(alle, [false, true, true, false], 1, null)).toBe(3);
    expect(zuschauSitz(alle, [false, true, false, false], 1, null)).toBe(2);
  });

  it('ein Wunsch gilt, solange dieser Ball noch spielt', () => {
    expect(zuschauSitz(alle, [false, true, false, false], 1, 0)).toBe(0);
    expect(zuschauSitz(alle, [true, true, false, false], 1, 0)).toBe(2);
  });

  it('ausgestiegene Bälle zählen nicht, und sind alle fertig, schaut man niemandem zu', () => {
    expect(zuschauSitz([true, true, false, true], [false, true, false, true], 1, null)).toBe(0);
    expect(zuschauSitz(alle, [true, true, true, true], 1, null)).toBeNull();
  });

  it('wechselt reihum in beide Richtungen und überspringt den eigenen und fertige Sitze', () => {
    const loch = [false, true, false, false];
    expect(naechsterZuschauSitz(alle, loch, 1, 2, 1)).toBe(3);
    expect(naechsterZuschauSitz(alle, loch, 1, 3, 1)).toBe(0);
    expect(naechsterZuschauSitz(alle, loch, 1, 0, -1)).toBe(3);
    expect(naechsterZuschauSitz(alle, loch, 1, 2, -1)).toBe(0);
    expect(zuschaubare(alle, loch, 1)).toBe(3);
  });
});
