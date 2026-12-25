import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { EilandSicht } from '../minispiele/eiland/sicht';

/*
 * Eiland: Wer mit dem Finger auf einer belegten Kachel den Tisch verlässt, lässt nie los — das Gedrückthalten nahm
 * die Kachel dann nach dem Schließen noch zurück, samt Zucken in der Hand.
 */
vi.mock('../api', () => ({
  api: {
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
    aktiveSpieler: () => Promise.resolve({ aktiv: 2 }),
  },
  spielartenApi: { liste: () => Promise.resolve({ spielarten: [] }) },
}));

const tischStand: { current: unknown } = vi.hoisted(() => ({ current: null }));
vi.mock('../useTable', () => ({ useTable: () => tischStand.current }));

import { Eiland } from './Eiland';

function sicht(teil: Partial<EilandSicht> = {}): EilandSicht {
  const plaetze = 16;
  const gelaende = new Array<number | null>(plaetze).fill(0);
  gelaende[5] = 1; // Wasser
  gelaende[10] = 2; // Berg
  const besitzer = new Array<number | null>(plaetze).fill(null);
  besitzer[12] = 0;
  besitzer[3] = 1;
  return {
    ich: 0,
    spalten: 4,
    zeilen: 4,
    gelaende,
    ornament: new Array<number | null>(plaetze).fill(null),
    bauwerk: new Array<number | null>(plaetze).fill(null),
    besitzer,
    punkte: { 0: 7, 1: 5 },
    gesammelt: { 0: 2, 1: 0 },
    kontingent: { 0: 3, 1: 1 },
    bereit: { 0: false, 1: true },
    wahl: [],
    waehlbar: [8, 13],
    angreifbar: [7],
    verstaerkbar: [12],
    preis: Array.from({ length: plaetze }, (_, p) => (p === 8 || p === 13 ? 1 : p === 7 || p === 12 ? 2 : 0)),
    flussRichtungen: new Array<number>(plaetze).fill(0),
    stufe: besitzer.map((b) => (b === null ? 0 : 1)),
    umkaempft: new Array<boolean>(plaetze).fill(false),
    bruecke: new Array<boolean>(plaetze).fill(false),
    bau: new Array<number | null>(plaetze).fill(null),
    kette: {},
    autoEnde: null,
    autoEndeNeutral: null,
    runde: 5,
    letzte: null,
    fertig: false,
    sieger: null,
    leftSeats: [],
    zuschauer: false,
    ...teil,
  };
}

const gesendet = vi.hoisted(() => ({ aktionen: [] as unknown[] }));

function setzeTisch(s: EilandSicht, frist: number | null = null): void {
  tischStand.current = {
    view: { view: s, seat: 0, revision: 3, phaseDeadline: frist, turnDeadline: null },
    party: null,
    table: {
      status: 'running',
      seats: [
        { seat: 0, displayName: 'Niklas', avatarUrl: null, isBot: false, skin: 'skin-tom' },
        { seat: 1, displayName: null, avatarUrl: null, isBot: true, skin: null },
      ],
    },
    status: 'open',
    send: (aktion: unknown) => gesendet.aktionen.push(aktion),
  };
}


beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  setzeTisch(sicht());
  // jsdom misst nichts: Ohne Maß wüsste die Karte nicht, welches Feld unter dem Finger liegt.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    { left: 0, top: 0, right: 401, bottom: 401, width: 401, height: 401, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('Finger auf der Kachel, Tisch zu: Das Halten zählt nicht mehr', () => {
  const { container, unmount } = render(<Eiland startTisch="t1" onBack={() => {}} />);
  act(() => void vi.advanceTimersByTime(3000));
  const karte = container.querySelector<HTMLElement>('.ei-karte')!;
  // Feld 8 (Spalte 0, Zeile 2) ist frei wählbar: erst drauflegen, dann gedrückt halten.
  const finger = { pointerId: 1, button: 0, clientX: 50, clientY: 250 };
  fireEvent.pointerDown(karte, finger);
  fireEvent.pointerUp(karte, finger);
  act(() => void vi.advanceTimersByTime(3000));
  const vorher = vi.getTimerCount();
  fireEvent.pointerDown(karte, finger);
  expect(vi.getTimerCount()).toBe(vorher + 1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
