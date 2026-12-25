import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from './i18n';
import { TischVerbindet } from './tisch/TischVerbindet';
import { useTable } from './useTable';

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

beforeEach(() => {
  vi.stubGlobal('WebSocket', Leitung);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setzeSprachwahl('de');
});

describe('Absage des Servers am Tisch', () => {
  it.each([
    ['de', 'Dieser Zug ist nicht möglich.'],
    ['en', "That move isn't possible."],
  ] as const)('steht als Satz da und nicht als Schlüssel (%s)', (sprache, satz) => {
    setzeSprachwahl(sprache);
    const beiAbweisung = vi.fn();
    const { result } = renderHook(() => useTable('t1', 'schwimmen', undefined, undefined, beiAbweisung));
    expect(result.current.error).toBeNull();
    act(() => {
      Leitung.letzte!.onmessage!({
        data: JSON.stringify({ v: 1, type: 'error', code: 'actionRejected', messageKey: 'error.actionRejected' }),
      });
    });
    expect(result.current.error).toBe(satz);
    // Golf und Feldherr werten den Schlüssel aus, er bleibt, wie er ist.
    expect(beiAbweisung).toHaveBeenCalledWith('error.actionRejected');
  });
});

describe('Warten auf den Tisch', () => {
  it.each([
    ['de', 'Tisch wird aufgebaut', ['Neu verbinden', 'Zurück']],
    ['en', 'Setting up the table', ['Reconnect', 'Back']],
  ] as const)('%s', (sprache, text, knoepfe) => {
    setzeSprachwahl(sprache);
    const tisch = (fehler: string | null) => <TischVerbindet fehler={fehler} erneut={() => {}} zurueck={() => {}} />;
    const beschriftungen = () => screen.getAllByRole('button').map((k) => k.textContent);
    const { rerender } = render(tisch(null));
    expect(screen.getByRole('status')).toHaveTextContent(text);
    expect(beschriftungen()).toEqual([knoepfe[1]]);
    rerender(tisch('Absage'));
    expect(screen.getByRole('status')).toHaveTextContent('Absage');
    expect(beschriftungen()).toEqual([...knoepfe]);
  });
});
