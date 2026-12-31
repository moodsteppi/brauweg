import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Mememory: Fliegende Reaktionen und das Lachen der Bots haben je eine Uhr. Keine davon darf das Schließen des
 * Brettes überleben.
 */
const { sammlung } = vi.hoisted(() => ({ sammlung: vi.fn() }));

vi.mock('../api', () => ({
  api: {
    aktiveSpieler: () => Promise.resolve({ aktiv: 1 }),
    mememoryMotive: () => Promise.resolve({ grund: [], hochgeladen: [], namen: {} }),
    mememorySammlung: sammlung,
    mememoryGesehen: () => Promise.resolve({ neu: 0, gesamt: 0 }),
    mememoryOffen: () => Promise.resolve({ offen: 0 }),
    defaults: () => Promise.resolve({ config: {}, protocolVersion: 1, seatCounts: [2], rounds: {} }),
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
  },
}));

const SICHT = {
  spalten: 2,
  zeilen: 2,
  motive: ['frosch', 'katze'],
  feld: [null, null, null, null],
  besitzer: [null, null, null, null],
  offen: [],
  punkte: { 0: 0, 1: 0 },
  namen: {},
  dran: 1,
  pause: null,
  merkzeitMs: 1800,
  vorrat: 0,
  mischung: 0,
  fertig: false,
  sieger: null,
  leftSeats: [],
  zuschauer: false,
  stufen: { 1: 'schwer' },
};
const stand = vi.hoisted(() => ({ pause: null as string | null, dran: 1, reaktion: null as ((n: unknown) => void) | null }));

vi.mock('../useTable', () => ({
  useTable: (...a: unknown[]) => {
    stand.reaktion = (a.find((x) => typeof x === 'function') as (n: unknown) => void) ?? null;
    return {
    view: { view: { ...SICHT, pause: stand.pause, dran: stand.dran }, seat: 0 },
    party: null,
    table: {
      status: 'running',
      seats: [
        { seat: 0, accountId: 'ich', displayName: 'Niklas', isBot: false },
        { seat: 1, accountId: null, displayName: 'kartenhai', isBot: true },
      ],
    },
    status: 'open',
    send: () => {},
    sendeReaktion: () => {},
    leave: () => Promise.resolve(),
    };
  },
}));

vi.mock('../minispiele/mememory/klaenge', () => ({
  ladeMemeToene: () => {},
  spieleKlang: () => {},
  spieleMemeTon: () => {},
  lautstaerke: () => 70,
  setzeLautstaerke: () => {},
  tonAn: () => false,
}));

import { Mememory } from './Mememory';


async function durchatmen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}
const vor = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
const bild = (): React.JSX.Element => <Mememory startTisch="t1" onBack={() => {}} />;

describe('Mememory: nach dem Schließen läuft keine Uhr weiter', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    // Unter jeder Wurfchance: Der Bot wirft sicher.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    stand.pause = null;
    stand.dran = 1;
    sammlung.mockResolvedValue({ gesammelt: [], gurt: [], gesperrt: [], zufall: false, hoechstens: 3 });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('zwei Reaktionen fliegen nebeneinander, jede ihre volle Zeit', async () => {
    const { unmount } = render(bild());
    await durchatmen();
    vor(3000);
    const wirf = (): void => act(() => stand.reaktion!({ seat: 1, zeichen: 0, motiv: 'frosch' }));
    const flieger = (): number => document.querySelectorAll('.mm-flieger').length;
    const vorher = vi.getTimerCount();
    wirf();
    vor(1000);
    wirf();
    expect(flieger()).toBe(2);
    expect(vi.getTimerCount()).toBe(vorher + 2);
    vor(450);
    expect(flieger()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('der Patzer: Der Bot lacht nicht mehr ins geschlossene Brett', async () => {
    // Der Mensch patzt, der Bot wartet und lacht.
    stand.dran = 0;
    const { rerender, unmount } = render(bild());
    await durchatmen();
    vor(3000);
    const vorher = vi.getTimerCount();
    stand.pause = 'daneben';
    rerender(bild());
    expect(vi.getTimerCount()).toBeGreaterThan(vorher);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
