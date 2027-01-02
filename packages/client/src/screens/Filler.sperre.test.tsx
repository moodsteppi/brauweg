import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FillerSicht } from '../minispiele/filler/sicht';

/*
 * Die Sperre nach dem Tippen auf eine Farbe: Sie haelt einen zweiten Zug
 * zurueck, bis der Server geantwortet hat — und loest sich auch dann, wenn
 * keine neue Revision kommt (Absage, verlorene Nachricht).
 */

const { send, reconnect, zustand } = vi.hoisted(() => ({
  send: vi.fn(),
  reconnect: vi.fn(),
  zustand: {
    revision: 1,
    beiSicht: undefined as (() => void) | undefined,
    beiAbweisung: undefined as ((code: string) => void) | undefined,
  },
}));

vi.mock('../api', () => ({
  spielartenApi: { liste: () => Promise.reject(new Error('ohne Spielarten')) },
  api: {
    sucheAbbrechen: vi.fn(() => Promise.resolve({ ok: true })),
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
    aktiveSpieler: () => Promise.resolve({ aktiv: 3 }),
    defaults: vi.fn(() => new Promise(() => {})),
  },
}));

function sicht(): FillerSicht {
  const plaetze = 8 * 7;
  return {
    ich: 0,
    variante: 'klar',
    spalten: 8,
    zeilen: 7,
    farbzahl: 6,
    feld: Array.from({ length: plaetze }, (_, i) => i % 6),
    grau: Array.from({ length: plaetze }, () => 0),
    besitzer: Array.from({ length: plaetze }, (_, i) => (i === 48 ? 0 : i === 7 ? 1 : null)),
    farbe: { 0: 0, 1: 1 },
    punkte: { 0: 1, 1: 1 },
    dran: 0,
    zug: 2,
    fertig: false,
    sieger: null,
    leftSeats: [],
    zuschauer: false,
    barrieren: [],
    barrierenUebrig: { 0: 0, 1: 0 },
    sterne: [],
    mauerSperre: 0,
    mauernJeZug: 0,
    mauernDiesenZug: 0,
    mauerPause: [],
    aufgegeben: null,
  };
}

vi.mock('../useTable', async (original) => ({
  ...(await original<typeof import('../useTable')>()),
  useTable: (
    _tisch: string | null,
    _spiel: string,
    _beiTakt?: unknown,
    beiSicht?: () => void,
    beiAbweisung?: (code: string) => void,
  ) => {
    zustand.beiSicht = beiSicht;
    zustand.beiAbweisung = beiAbweisung;
    return {
      view: { seat: 0, revision: zustand.revision, view: sicht(), turnDeadline: null },
      party: null,
      table: {
        seats: [
          { seat: 0, accountId: 'a', displayName: 'Ich', avatarUrl: null, isBot: false },
          { seat: 1, accountId: null, displayName: 'Bot', avatarUrl: null, isBot: true },
        ],
      },
      status: 'open',
      send,
      reconnect,
    };
  },
}));

import { Filler } from './Filler';

const farbe = (container: HTMLElement, nr: number): HTMLButtonElement =>
  container.querySelectorAll<HTMLButtonElement>('.fl-farbe')[nr]!;
const vor = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

describe('Filler: Sperre nach dem Tippen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    send.mockClear();
    reconnect.mockClear();
    zustand.revision = 1;
  });
  afterEach(() => vi.useRealTimers());

  it('fragt nach sechs Sekunden ohne Antwort nach und gibt erst mit dem frischen Stand frei', () => {
    const { container } = render(<Filler onBack={() => {}} startTisch="t" />);
    fireEvent.click(farbe(container, 2));
    expect(send).toHaveBeenCalledWith({ typ: 'faerben', farbe: 2, stand: { zug: 2, mauern: 0 } });
    vor(5_900);
    // Eine Sicht ohne neue Revision sagt vorher nichts ueber den Zug.
    act(() => zustand.beiSicht?.());
    expect(reconnect).not.toHaveBeenCalled();
    expect(farbe(container, 3).disabled).toBe(true);

    // Das alte Brett bleibt zu: Der Zug kann angekommen sein.
    vor(200);
    expect(reconnect).toHaveBeenCalledTimes(1);
    expect(farbe(container, 3).disabled).toBe(true);
    vor(7_000);
    expect(reconnect).toHaveBeenCalledTimes(1);

    act(() => zustand.beiSicht?.());
    expect(farbe(container, 3).disabled).toBe(false);
    fireEvent.click(farbe(container, 3));
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith({ typ: 'faerben', farbe: 3, stand: { zug: 2, mauern: 0 } });
  });

  it('gibt sie nach einer Absage des Servers sofort frei', () => {
    const { container } = render(<Filler onBack={() => {}} startTisch="t" />);
    fireEvent.click(farbe(container, 2));
    expect(farbe(container, 3).disabled).toBe(true);
    act(() => zustand.beiAbweisung?.('error.game.illegalAction'));
    expect(farbe(container, 3).disabled).toBe(false);
  });

  it('loest sich wie bisher mit der neuen Sicht', () => {
    const { container, rerender } = render(<Filler onBack={() => {}} startTisch="t" />);
    fireEvent.click(farbe(container, 2));
    expect(farbe(container, 3).disabled).toBe(true);
    zustand.revision = 2;
    rerender(<Filler onBack={() => {}} startTisch="t" />);
    expect(farbe(container, 3).disabled).toBe(false);
  });
});
