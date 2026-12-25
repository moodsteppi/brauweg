import { act, renderHook } from '@testing-library/react';
import { StrictMode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useZeitgeber } from './zeitgeber';

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => vi.useRealTimers());

describe('useZeitgeber', () => {
  it('feuert einmal und lässt danach nichts offen', () => {
    const tun = vi.fn();
    const { result } = renderHook(() => useZeitgeber());
    result.current.starte('a', 100, tun);
    vi.advanceTimersByTime(99);
    expect(tun).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(tun).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('je Zweck nur einer: Der zweite löst den ersten ab und läuft voll durch, andere Zwecke bleiben', () => {
    const erster = vi.fn();
    const zweiter = vi.fn();
    const anderer = vi.fn();
    const { result } = renderHook(() => useZeitgeber());
    result.current.starte('a', 100, erster);
    result.current.starte('b', 100, anderer);
    vi.advanceTimersByTime(60);
    result.current.starte('a', 100, zweiter);
    vi.advanceTimersByTime(60);
    expect(anderer).toHaveBeenCalledTimes(1);
    expect(zweiter).not.toHaveBeenCalled();
    vi.advanceTimersByTime(40);
    expect(zweiter).toHaveBeenCalledTimes(1);
    expect(erster).not.toHaveBeenCalled();
  });

  it('halte löscht genau einen Zweck', () => {
    const a = vi.fn();
    const b = vi.fn();
    const { result } = renderHook(() => useZeitgeber());
    result.current.starte('a', 50, a);
    result.current.starte('b', 50, b);
    result.current.halte('a');
    result.current.halte('gibtesnicht');
    vi.advanceTimersByTime(50);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('nach dem Aushängen ist nichts mehr offen, und es startet auch nichts mehr', () => {
    const tun = vi.fn();
    const { result, unmount } = renderHook(() => useZeitgeber());
    result.current.starte('a', 50, tun);
    result.current.starte('b', 50, tun);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    result.current.starte('spaet', 50, tun);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(100);
    expect(tun).not.toHaveBeenCalled();
  });

  it('ein Zeitgeber darf sich selbst neu starten', () => {
    const { result, unmount } = renderHook(() => useZeitgeber());
    let n = 0;
    const runde = (): void => {
      n += 1;
      result.current.starte('takt', 10, runde);
    };
    runde();
    vi.advanceTimersByTime(30);
    expect(n).toBe(4);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('bleibt über Neuzeichnen dieselbe Referenz', () => {
    const { result, rerender } = renderHook(() => useZeitgeber());
    const vorher = result.current;
    rerender();
    expect(result.current).toBe(vorher);
  });

  it('StrictMode: nach dem Wieder-Einhängen nicht stumm, auch wenn ein Kind-Effekt sofort startet', () => {
    const tun = vi.fn();
    // Ein Effekt VOR dem Hook läuft wie der eines Kindes: früher als ein gewöhnlicher Effekt im Hook.
    const { result, unmount } = renderHook(
      () => {
        const halter: { z?: ReturnType<typeof useZeitgeber> } = {};
        useEffect(() => halter.z?.starte('kind', 50, tun), []);
        halter.z = useZeitgeber();
        return halter.z;
      },
      { wrapper: StrictMode },
    );
    expect(vi.getTimerCount()).toBe(1);
    act(() => void vi.advanceTimersByTime(50));
    expect(tun).toHaveBeenCalledTimes(1);
    result.current.starte('a', 50, tun);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
