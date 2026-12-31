import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/*
 * Nach einem neuen Push-Token lädt der Abschnitt „Mitteilungen" 800 ms später neu. Wer die Einstellungen vorher
 * schließt, löste diese Anfrage trotzdem aus.
 */
const { einstellungen } = vi.hoisted(() => ({ einstellungen: vi.fn(() => new Promise(() => undefined)) }));
vi.mock('../api', async (echt) => ({ ...(await echt<typeof import('../api')>()), pushApi: { einstellungen } }));
vi.mock('../laufzeit', async (echt) => ({ ...(await echt<typeof import('../laufzeit')>()), inApp: true }));

import { PUSH_EREIGNIS } from './bruecke';
import { Mitteilungen } from './Mitteilungen';

const token = (): void =>
  void act(() => window.dispatchEvent(new CustomEvent(PUSH_EREIGNIS, { detail: { plattform: 'android', token: 'token-0123456789' } })));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  einstellungen.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('schließen vor Ablauf: keine Uhr offen, keine Anfrage mehr', () => {
  const { unmount } = render(<Mitteilungen neu />);
  token();
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(1000);
  expect(einstellungen).toHaveBeenCalledTimes(1);
});

it('zwei Token kurz nacheinander: ein Nachladen, nach dem letzten', () => {
  render(<Mitteilungen neu />);
  token();
  vi.advanceTimersByTime(500);
  token();
  vi.advanceTimersByTime(799);
  expect(einstellungen).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  expect(einstellungen).toHaveBeenCalledTimes(2);
});
