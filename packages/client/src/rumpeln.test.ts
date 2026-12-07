import { afterEach, describe, expect, it, vi } from 'vitest';

import { rumpelMuster, rumpeln } from './fuehlen';

/* Punkt 23: das Sieg-Beben — nativ, wenn die iOS-Bruecke es kennt, sonst Ticks. */
describe('rumpeln', () => {
  afterEach(() => {
    delete (globalThis as { BrauwegNativ?: unknown }).BrauwegNativ;
    vi.restoreAllMocks();
  });

  it('nimmt die Bruecke, wenn sie rumpeln kennt', () => {
    const nativ = vi.fn();
    (globalThis as { BrauwegNativ?: unknown }).BrauwegNativ = { rumpeln: nativ };
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    rumpeln(1400, 0.9);
    expect(nativ).toHaveBeenCalledWith({ dauerMs: 1400, staerke: 0.9 });
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('faellt ohne Bruecke auf hoechstens zehn Pulse zurueck, zum Ende dichter', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    rumpeln(1400, 0.9);
    const muster = vibrate.mock.calls[0]![0] as number[];
    expect(muster).toEqual(rumpelMuster(1400));
    const pulse = muster.filter((_, i) => i % 2 === 0);
    const pausen = muster.filter((_, i) => i % 2 === 1);
    expect(pulse).toHaveLength(10);
    expect(pausen[0]!).toBeGreaterThan(pausen[pausen.length - 1]!);
    expect(pulse[pulse.length - 1]!).toBeGreaterThanOrEqual(60);
  });
});
