import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { api } from '../api';
import type { CupStand } from './sicht';
import { useCupBoost } from './useCupBoost';

/* Das Boost-Zeichen der Lobby über Mitternacht (Fund vom 02.01.2027): mit gestellter Uhr, Berlin = UTC+1. */

const PLAN = [
  { tag: '2027-01-03', heute: false, boosts: [{ spiel: 'skat', faktor: 2 }] },
  { tag: '2027-01-04', heute: false, boosts: [{ spiel: 'skat', faktor: 1.5 }] },
];
const stand = (heute: string, phase = 'laeuft'): CupStand => ({ phase, heute, plan: PLAN }) as unknown as CupStand;

const SEKUNDE = 1000;
const MINUTE = 60 * SEKUNDE;
const vor = (ms: number): Promise<void> => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const starte = async (jetzt: string) => {
  vi.setSystemTime(new Date(jetzt));
  const lobby = renderHook(() => useCupBoost('skat', true));
  await vor(0);
  return lobby;
};

let verborgen = false;
beforeEach(() => {
  verborgen = false;
  vi.useFakeTimers();
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => verborgen);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('nimmt den Boost von gestern spätestens eine Minute nach Mitternacht weg und lädt den neuen', async () => {
  let antworte: (s: CupStand) => void = () => undefined;
  const cup = vi
    .spyOn(api, 'cup')
    .mockResolvedValueOnce(stand('2027-01-03'))
    .mockImplementationOnce(() => new Promise((ja) => (antworte = ja)));
  // 23:59:30 in Berlin.
  const { result } = await starte('2027-01-03T22:59:30Z');
  expect(result.current).toBe(2);
  await vor(MINUTE);
  expect(result.current).toBe(1);
  expect(cup).toHaveBeenCalledTimes(2);
  await act(async () => antworte(stand('2027-01-04')));
  expect(result.current).toBe(1.5);
  // Danach wieder nur der Fünf-Minuten-Takt (4 min seit dem Öffnen).
  await vor(3 * MINUTE);
  expect(cup).toHaveBeenCalledTimes(2);
});

it('versucht es nach einem gescheiterten Abruf eine Minute später wieder', async () => {
  const cup = vi
    .spyOn(api, 'cup')
    .mockResolvedValueOnce(stand('2027-01-03'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(stand('2027-01-04'));
  const { result } = await starte('2027-01-03T22:59:30Z');
  await vor(MINUTE);
  expect(cup).toHaveBeenCalledTimes(2);
  expect(result.current).toBe(1);
  await vor(MINUTE);
  expect(cup).toHaveBeenCalledTimes(3);
  expect(result.current).toBe(1.5);
});

it('lässt einem Gerät mit falschem Datum den Boost und lädt nicht jede Minute', async () => {
  const cup = vi.spyOn(api, 'cup').mockResolvedValue(stand('2027-01-03'));
  const { result } = await starte('2026-12-20T12:00:00Z');
  await vor(4 * MINUTE);
  expect(result.current).toBe(2);
  expect(cup).toHaveBeenCalledTimes(1);
  await vor(MINUTE);
  expect(cup).toHaveBeenCalledTimes(2);
});

it('erkennt eine Antwort, die über Mitternacht unterwegs war, als die von gestern', async () => {
  const cup = vi
    .spyOn(api, 'cup')
    .mockImplementationOnce(() => new Promise((ja) => setTimeout(() => ja(stand('2027-01-03')), 2 * SEKUNDE)))
    .mockResolvedValue(stand('2027-01-04'));
  const { result } = await starte('2027-01-03T22:59:59Z');
  await vor(2 * SEKUNDE);
  expect(result.current).toBe(2);
  await vor(58 * SEKUNDE);
  expect(cup).toHaveBeenCalledTimes(2);
  expect(result.current).toBe(1.5);
});

it('lädt verborgen nicht, leert aber, und holt den neuen Stand beim Zurückkommen', async () => {
  const cup = vi.spyOn(api, 'cup').mockResolvedValueOnce(stand('2027-01-03')).mockResolvedValue(stand('2027-01-04'));
  const { result } = await starte('2027-01-03T22:59:30Z');
  verborgen = true;
  await vor(10 * MINUTE);
  expect(cup).toHaveBeenCalledTimes(1);
  expect(result.current).toBe(1);
  verborgen = false;
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  expect(cup).toHaveBeenCalledTimes(2);
  expect(result.current).toBe(1.5);
});

/** Zwei Abrufe zugleich offen: Der zweite startet beim Zurückkommen, ehe der erste beantwortet ist. */
const zweiOffene = async () => {
  const offen: { ja: (s: CupStand) => void; nein: (e: Error) => void }[] = [];
  vi.spyOn(api, 'cup').mockImplementation(() => new Promise((ja, nein) => void offen.push({ ja, nein })));
  const { result } = await starte('2027-01-04T12:00:00Z');
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  expect(offen).toHaveLength(2);
  return { result, alt: offen[0]!, neu: offen[1]! };
};

it('lässt eine alte Antwort nicht über eine neuere schreiben', async () => {
  const { result, alt, neu } = await zweiOffene();
  await act(async () => neu.ja(stand('2027-01-04')));
  expect(result.current).toBe(1.5);
  await act(async () => alt.ja(stand('2027-01-03')));
  expect(result.current).toBe(1.5);
});

it('nimmt die ältere Antwort, wenn der neuere Abruf scheitert', async () => {
  const { result, alt, neu } = await zweiOffene();
  await act(async () => neu.nein(new Error('offline')));
  expect(result.current).toBe(1);
  await act(async () => alt.ja(stand('2027-01-03')));
  expect(result.current).toBe(2);
});

it('räumt beim Verlassen beide Zeitgeber ab', async () => {
  const cup = vi.spyOn(api, 'cup').mockResolvedValue(stand('2027-01-03'));
  const { unmount } = await starte('2027-01-03T22:59:30Z');
  unmount();
  expect(vi.getTimerCount()).toBe(0);
  await vor(10 * MINUTE);
  expect(cup).toHaveBeenCalledTimes(1);
});
