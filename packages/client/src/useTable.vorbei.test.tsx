import { act, cleanup, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./statistik-ereignis', async (original) => ({
  ...(await original<typeof import('./statistik-ereignis')>()),
  meldeSchritt: () => undefined,
}));

import { useTable, type PartieVorbei } from './useTable';

/*
 * Der Server vergisst eine Partie zehn Minuten nach ihrem Ende und bei jedem
 * Neustart. Danach folgt auf „Tisch beendet" keine Sicht mehr, und genau daran
 * merkt useTable es.
 */

/** Ersatz für die Leitung zum Server; Nachrichten schickt der Test selbst. */
class Leitung {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static letzte: Leitung | null = null;
  readyState = Leitung.OPEN;
  onopen: (() => void) | null = null;
  onmessage: ((ereignis: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Leitung.letzte = this;
  }
  send(): void {}
  close(): void {}
}

let gemeldet: (PartieVorbei | null)[] = [];
const hoeren = (e: Event): void => {
  gemeldet.push((e as CustomEvent<PartieVorbei | null>).detail);
};

function schicke(nachricht: object): void {
  act(() => {
    Leitung.letzte!.onmessage!({ data: JSON.stringify({ v: 1, game: 'skat', tableId: 't1', ...nachricht }) });
  });
}
const tisch = (status: 'running' | 'finished' | 'abandoned'): void =>
  schicke({ type: 'table', status, seats: [], missing: 0, rounds: 1, visibility: 'on_request', paused: false });
const sicht = (revision: number, finished = false): void =>
  schicke({ type: 'view', revision, seat: 0, view: {}, legalActions: [], currentActor: null, finished });
const vor = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const amTisch = (tischId: string | null = 't1') =>
  renderHook(({ id }: { id: string | null }) => useTable(id, 'skat'), { initialProps: { id: tischId } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', Leitung);
  gemeldet = [];
  window.addEventListener('brauweg:partie-vorbei', hoeren);
});
afterEach(() => {
  cleanup();
  window.removeEventListener('brauweg:partie-vorbei', hoeren);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Zurück an einen Tisch ohne Partie', () => {
  it('meldet es drei Sekunden nach „Tisch beendet", wenn nur der alte Spielstand dasteht', () => {
    amTisch();
    tisch('running');
    sicht(5);
    vor(60_000);
    tisch('finished');
    vor(2_900);
    expect(gemeldet).toEqual([]);
    vor(100);
    expect(gemeldet).toEqual([{ status: 'finished', mitSicht: true }]);
    vor(60_000);
    expect(gemeldet).toHaveLength(1);
  });

  it('meldet auch, dass noch gar kein Spielstand da war', () => {
    amTisch();
    tisch('abandoned');
    vor(3_000);
    expect(gemeldet).toEqual([{ status: 'abandoned', mitSicht: false }]);
  });

  it('schweigt, solange auf den Tisch eine Sicht folgt', () => {
    amTisch();
    sicht(5);
    tisch('finished');
    sicht(5);
    vor(10_000);
    expect(gemeldet).toEqual([]);

    tisch('finished');
    vor(3_000);
    expect(gemeldet).toHaveLength(1);
  });

  it('nimmt auch eine veraltete Sicht als Lebenszeichen', () => {
    amTisch();
    sicht(5);
    tisch('finished');
    vor(1_000);
    sicht(4);
    vor(10_000);
    expect(gemeldet).toEqual([]);
  });

  it('nimmt die Meldung zurück, wenn doch noch eine Sicht kommt', () => {
    amTisch();
    tisch('finished');
    vor(3_000);
    sicht(1);
    expect(gemeldet).toEqual([{ status: 'finished', mitSicht: false }, null]);
    sicht(2);
    expect(gemeldet).toHaveLength(2);
  });

  it('schweigt beim Endstand, aber nicht am nächsten Tisch', () => {
    const { rerender } = amTisch();
    sicht(5, true);
    tisch('finished');
    vor(10_000);
    expect(gemeldet).toEqual([]);

    rerender({ id: 't2' });
    tisch('finished');
    vor(3_000);
    expect(gemeldet).toEqual([{ status: 'finished', mitSicht: false }]);
  });

  it('vergisst die Frist, wenn man den Tisch vorher verlässt', () => {
    const { rerender } = amTisch();
    sicht(5);
    tisch('finished');
    vor(1_000);
    rerender({ id: null });
    vor(10_000);
    expect(gemeldet).toEqual([]);
  });

  it('räumt die Meldung weg, wenn der Tisch vom Bildschirm geht', () => {
    const { unmount } = amTisch();
    sicht(5);
    tisch('finished');
    vor(3_000);
    unmount();
    expect(gemeldet).toEqual([{ status: 'finished', mitSicht: true }, null]);
  });

  it('kommt auch dann, wenn die Leitung zwischendurch neu aufgebaut wird', () => {
    const { result } = amTisch();
    sicht(5);
    tisch('finished');
    for (let i = 0; i < 2; i++) {
      vor(1_000);
      act(() => result.current.reconnect());
      tisch('finished');
    }
    vor(900);
    expect(gemeldet).toEqual([]);
    vor(100);
    expect(gemeldet).toHaveLength(1);
  });

  it('sagt es einmal je Rückkehr, nicht bei jeder Tischnachricht', () => {
    const { unmount } = amTisch();
    sicht(5);
    tisch('finished');
    vor(3_000);
    // Ein Mitspieler geht, oder die Leitung reißt kurz ab.
    tisch('finished');
    vor(10_000);
    act(() => Leitung.letzte!.onclose!());
    vor(10_000);
    tisch('finished');
    vor(10_000);
    expect(gemeldet).toHaveLength(1);

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    tisch('finished');
    vor(3_000);
    expect(gemeldet).toHaveLength(2);

    // Auch nach einer Rückkehr nimmt das Verlassen die Meldung zurück.
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    unmount();
    expect(gemeldet[2]).toBeNull();
    expect(gemeldet).toHaveLength(3);
  });

  it.each(['vor', 'nach'])('bleibt geschlossen, auch wenn die Antwort auf die Rückkehr %s dem Schließen kommt', (wann) => {
    amTisch();
    sicht(5);
    tisch('finished');
    vor(3_000);
    // Der Klick auf „Schließen" holt erst das Fenster nach vorn.
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    if (wann === 'vor') tisch('finished');
    act(() => {
      window.dispatchEvent(new Event('brauweg:partie-vorbei-zu'));
    });
    if (wann === 'nach') tisch('finished');
    vor(10_000);
    expect(gemeldet).toHaveLength(1);

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    tisch('finished');
    vor(3_000);
    expect(gemeldet).toHaveLength(2);
  });

  it('wartet nach einem Abriss auf die neue Leitung', () => {
    amTisch();
    sicht(5);
    tisch('finished');
    vor(1_000);
    const alte = Leitung.letzte;
    act(() => alte!.onclose!());
    vor(10_000);
    expect(gemeldet).toEqual([]);
    expect(Leitung.letzte).not.toBe(alte);

    tisch('finished');
    vor(3_000);
    expect(gemeldet).toEqual([{ status: 'finished', mitSicht: true }]);
  });

  it('meldet im StrictMode genau einmal', () => {
    renderHook(() => useTable('t1', 'skat'), { wrapper: StrictMode });
    tisch('finished');
    vor(3_000);
    expect(gemeldet).toEqual([{ status: 'finished', mitSicht: false }]);
  });
});
