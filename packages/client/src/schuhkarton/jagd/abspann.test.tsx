/** Wer als Letzter entkommt, sieht erst seinen Fluchtfilm und dann das Ergebnis. */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ABSPANN, useAbspann } from './abspann';
import { bildsicht, istFrei } from './proben/spielbilder';
import type { Spielablauf } from './spielablauf';

type Teil = Pick<Spielablauf, 'sicht' | 'flieht' | 'gesehen' | 'gefeiert'>;
let ablauf: Teil;
/** Am Ende der Runde, als Mensch: entkommen oder nicht. */
const nach = (frei: boolean): Teil => { const sicht = bildsicht('mensch'); if (frei) istFrei(sicht, sicht.ich.mensch!); return { sicht, flieht: false, gesehen: false, gefeiert: null }; };
const starte = () => renderHook(({ ende }) => useAbspann(ende, ablauf as Spielablauf), { initialProps: { ende: false } });
const warte = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Das Ergebnis', () => {
  it('kommt sofort, wenn man nicht entkommen ist', () => {
    ablauf = nach(false);
    const { result, rerender } = starte();
    expect(result.current).toBe(false);
    rerender({ ende: true });
    expect(result.current).toBe(true);
  });
  it('wartet, bis der Film des Letzten vorbei ist', () => {
    ablauf = nach(true);
    const { result, rerender } = starte();
    rerender({ ende: true });
    expect(result.current).toBe(false);
    // Das Bild läuft dem Server nach: Der Film fängt etwas später an als das Ende der Runde.
    warte(300); ablauf.flieht = true;
    warte(7000);
    expect(result.current).toBe(false);
    ablauf.flieht = false; ablauf.gesehen = true;
    warte(ABSPANN.takt);
    expect(result.current).toBe(true);
  });
  it('kommt gleich, wenn man den Film schon gesehen oder weggedrückt hat', () => {
    ablauf = { ...nach(true), gesehen: true };
    const { result, rerender } = starte();
    rerender({ ende: true });
    expect(result.current).toBe(true);
  });
  it('kommt auch, wenn gar kein Film anfängt', () => {
    ablauf = nach(true);
    const { result, rerender } = starte();
    rerender({ ende: true });
    warte(ABSPANN.beginnt - ABSPANN.takt);
    expect(result.current).toBe(false);
    warte(ABSPANN.takt);
    expect(result.current).toBe(true);
  });
  it('wartet höchstens zehn Sekunden, auch wenn der Film hängt', () => {
    ablauf = { ...nach(true), flieht: true };
    const { result, rerender } = starte();
    rerender({ ende: true });
    warte(9900);
    expect(result.current).toBe(false);
    warte(100);
    expect(result.current).toBe(true);
    expect(ABSPANN.hoechstens).toBe(10_000);
  });
  it('fängt in der nächsten Runde von vorn an', () => {
    ablauf = nach(false);
    const { result, rerender } = starte();
    rerender({ ende: true });
    rerender({ ende: false });
    expect(result.current).toBe(false);
    ablauf = nach(true); ablauf.flieht = true;
    expect(result.current).toBe(false);
  });
});
