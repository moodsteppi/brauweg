import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DECKS } from '../decks';
import type { Karte, SchwimmenSicht, WertungSicht } from '../minispiele/schwimmen/sicht';
import { SchwimmenTable } from './SchwimmenTable';

const { useTable, send } = vi.hoisted(() => ({ useTable: vi.fn(), send: vi.fn() }));
vi.mock('../useTable', () => ({ useTable, useCountdown: () => null }));

const HAND: Karte[] = [
  { id: 1, suit: 'H', rank: 'A' },
  { id: 2, suit: 'H', rank: 'K' },
  { id: 3, suit: 'H', rank: '10' },
];
const MITTE: Karte[] = [
  { id: 4, suit: 'C', rank: '7' },
  { id: 5, suit: 'S', rank: '8' },
  { id: 6, suit: 'D', rank: '9' },
];

/** Sitz 0 hatte beim Geben 31, alle anderen verlieren ein Leben. */
const abrechnung = (runde: number, sitze = 3): WertungSicht => ({
  runde,
  verluste: Array.from({ length: sitze }, (_, s) => (s === 0 ? 0 : 1)),
  haende: Array.from({ length: sitze }, () => HAND),
  punkte: Array.from({ length: sitze }, () => 31),
  grund: 'einunddreissig',
  stechen: false,
});

/** Ich bin Sitz 0. Ohne Angabe läuft gerade niemandes Zug. */
function zustand(extra: Partial<SchwimmenSicht> = {}): void {
  const sitze = extra.sitze ?? 3;
  const v: SchwimmenSicht = {
    ich: 0, sitze, phase: 'zug', runde: 1, geber: 0, amZug: 1, hand: HAND, handPunkte: 31, mitte: MITTE, mitteVerdeckt: 0,
    leben: Array.from({ length: sitze }, () => 3), klopfer: null, letzterZug: null, zuege: 0, dran: false, kannKlopfen: false,
    wertung: null, weiterOffen: [], regeln: { asse: 'feuer', geberwahl: false }, botSitze: [], verlassen: [], fertig: false,
    zuschauer: false, ...extra,
  };
  useTable.mockReturnValue({
    connected: true, emotes: {}, send,
    table: {
      status: 'running',
      seats: Array.from({ length: sitze }, (_, seat) => ({ seat, displayName: `Sitz ${seat}`, accountId: `konto-${seat}` })),
    },
    view: { view: v, turnDeadline: null, interludeDeadline: null, leftSeats: [], botSeats: [] },
  });
}
// Je Aufruf ein neues Element: Dasselbe zeichnete React nicht neu.
const tisch = () => <SchwimmenTable tableId="probe" deck={DECKS[0]!} szene="stube" onLeave={() => {}} onShowProfile={() => {}} />;

beforeEach(() => send.mockReset());
afterEach(cleanup);

describe('Zuschauen', () => {
  it('nennt auch die Züge am vordersten Platz', () => {
    zustand({ ich: null, zuschauer: true, hand: [], handPunkte: 0, letzterZug: { sitz: 0, art: 'klopfen' } });
    render(tisch());
    expect(screen.getByText('Sitz 0 macht zu!')).toBeTruthy();
    // Die Hand dort ist verdeckt, also auch ihre Punkte.
    expect(document.querySelector('.doko-me .muted')!.textContent).toBe('3 ♥');
  });
});

describe('Der eigene Platz', () => {
  it('sagt die neuen Karten auch dem an, der als Letzter geschoben hat', () => {
    zustand({ letzterZug: { sitz: 0, art: 'frisch' } });
    render(tisch());
    expect(screen.getByText('Alle haben geschoben: drei neue Karten')).toBeTruthy();
    expect(document.querySelector('.doko-me .muted')!.textContent).toBe('3 ♥ · 31 Punkte');
  });

  it('nennt ohne Karten keine Punkte', () => {
    zustand({ hand: [], handPunkte: 0, leben: [-1, 3, 3] });
    render(tisch());
    expect(document.querySelector('.doko-me .muted')!.textContent).toBe('raus');
  });

  it('schreibt halbe Punkte mit Komma', () => {
    zustand({ handPunkte: 30.5 });
    render(tisch());
    expect(document.querySelector('.doko-me .muted')!.textContent).toBe('3 ♥ · 30,5 Punkte');
  });

  it('meldet den eigenen Zug sonst nicht', () => {
    zustand({ letzterZug: { sitz: 0, art: 'passen' } });
    render(tisch());
    expect(screen.queryByText(/schiebt/)).toBeNull();
  });
});

describe('Abrechnung', () => {
  it('schreibt halbe Punkte mit Komma und bei Ausgeschiedenen keine', () => {
    const wertung = { ...abrechnung(1), haende: [HAND, [], HAND], punkte: [30.5, 0, 31] };
    zustand({ phase: 'wertung', amZug: null, leben: [3, -1, 3], wertung });
    render(tisch());
    const punkte = [...document.querySelectorAll('.mau-abrechnung tr')].map((zeile) => zeile.children[2]!.textContent);
    expect(punkte).toEqual(['30,5', '', '31']);
  });

  it('zeigt nach einer 31 beim Geben auch die nächste, wenn die erste weggetippt ist', async () => {
    zustand({ phase: 'wertung', amZug: null, runde: 1, wertung: abrechnung(1), weiterOffen: [0, 1, 2] });
    const { rerender } = render(tisch());
    expect(screen.getByRole('heading', { name: 'Runde 1' })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button'));
    expect(send).toHaveBeenLastCalledWith({ type: 'weiter', runde: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Dieselbe Abrechnung, nur mit meinem „Weiter“: Sie bleibt weg.
    zustand({ phase: 'wertung', amZug: null, runde: 1, wertung: abrechnung(1), weiterOffen: [1, 2] });
    await act(async () => rerender(tisch()));
    expect(screen.queryByRole('dialog')).toBeNull();

    // Beim Geben liegt wieder eine 31: Die nächste Abrechnung folgt ohne Zug dazwischen.
    zustand({ phase: 'wertung', amZug: null, runde: 2, wertung: abrechnung(2), weiterOffen: [0, 1, 2] });
    await act(async () => rerender(tisch()));
    expect(screen.getByRole('heading', { name: 'Runde 2' })).toBeTruthy();
    expect(within(screen.getByRole('dialog')).getByRole('button')).toBeTruthy();
  });
});

describe('Plätze', () => {
  it.each([2, 6, 7, 8, 9])('setzt zu %i jeden Mitspieler auf einen eigenen Platz', (sitze) => {
    zustand({ sitze });
    render(tisch());
    for (const art of ['kt-figur', 'kt-platz']) {
      const plaetze = [...document.querySelectorAll(`.${art}`)].map((e) => [...e.classList].find((k) => k.startsWith('kt-at-')));
      expect(plaetze).toHaveLength(sitze - 1);
      expect(new Set(plaetze).size).toBe(sitze - 1);
    }
    expect(document.querySelector('.sw-viele') !== null).toBe(sitze > 6);
  });
});
