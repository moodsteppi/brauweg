import { afterEach, describe, expect, it, vi } from 'vitest';

import { FUEHL_MUSTER, fuehlen } from './fuehlen';

describe('fuehlen', () => {
  afterEach(() => vi.restoreAllMocks());

  it('tickt beim Paar kurz und vibriert beim Sieg kraeftig', () => {
    const vibrieren = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrieren });
    fuehlen('paar');
    fuehlen('sieg');
    expect(vibrieren).toHaveBeenNthCalledWith(1, FUEHL_MUSTER.paar);
    expect(vibrieren).toHaveBeenNthCalledWith(2, [120, 80, 120, 80, 200]);
  });

  it('bleibt still, wo es keine Vibration gibt', () => {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
    expect(() => fuehlen('paar')).not.toThrow();
  });
});
