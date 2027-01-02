import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Nach dem Tipp auf die zweite Karte ist das Brett zu, bis der Server
 * geantwortet hat. Die Sperre muss auch dann fallen, wenn der Tipp oder die
 * Antwort verloren ging oder der Server ihn ablehnt.
 */
const { send, reconnect, stand } = vi.hoisted(() => ({
  send: vi.fn(),
  reconnect: vi.fn(),
  stand: {
    revision: 1,
    offen: [] as number[],
    beiSicht: undefined as (() => void) | undefined,
    beiAbweisung: undefined as (() => void) | undefined,
  },
}));

vi.mock('../api', () => ({
  api: {
    aktiveSpieler: () => Promise.resolve({ aktiv: 1 }),
    mememoryMotive: () => Promise.resolve({ grund: [], hochgeladen: [], namen: {} }),
    mememorySammlung: () => Promise.resolve({ gesammelt: [], gurt: [], gesperrt: [], zufall: false, hoechstens: 3 }),
    mememoryGesehen: () => Promise.resolve({ neu: 0, gesamt: 0 }),
    mememoryOffen: () => Promise.resolve({ offen: 0 }),
    defaults: () => Promise.resolve({ config: {}, protocolVersion: 1, seatCounts: [2], rounds: {} }),
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
  },
}));

vi.mock('../useTable', () => ({
  useTable: (
    _tisch: string | null,
    _spiel: string,
    _beiTakt?: unknown,
    beiSicht?: () => void,
    beiAbweisung?: () => void,
  ) => {
    stand.beiSicht = beiSicht;
    stand.beiAbweisung = beiAbweisung;
    return {
      view: {
        seat: 0,
        revision: stand.revision,
        view: {
          spalten: 2,
          zeilen: 2,
          motive: ['frosch', 'katze'],
          feld: [0, 1, 2, 3].map((platz) => (stand.offen.includes(platz) ? 'frosch' : null)),
          besitzer: [null, null, null, null],
          offen: stand.offen,
          punkte: { 0: 0, 1: 0 },
          namen: {},
          dran: 0,
          pause: null,
          merkzeitMs: 1800,
          vorrat: 0,
          mischung: 0,
          fertig: false,
          sieger: null,
          leftSeats: [],
          zuschauer: false,
          stufen: { 1: 'schwer' },
        },
      },
      party: null,
      table: {
        status: 'running',
        seats: [
          { seat: 0, accountId: 'ich', displayName: 'Niklas', isBot: false },
          { seat: 1, accountId: null, displayName: 'kartenhai', isBot: true },
        ],
      },
      status: 'open',
      send,
      reconnect,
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

const bild = (): React.JSX.Element => <Mememory startTisch="t1" onBack={() => {}} />;
const vor = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
const tippe = (platz: number): void => {
  fireEvent.click(document.querySelectorAll('.mm-karte')[platz]!);
};
async function oeffne(): Promise<ReturnType<typeof render>> {
  const ansicht = render(bild());
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
  return ansicht;
}

describe('Mememory: Sperre nach dem Tipp', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    send.mockClear();
    reconnect.mockClear();
    stand.revision = 1;
    stand.offen = [0];
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('fragt nach sechs Sekunden nach und gibt erst mit dem frischen Stand frei', async () => {
    await oeffne();
    tippe(1);
    expect(send).toHaveBeenLastCalledWith({ typ: 'aufdecken', platz: 1, offen: 1 });
    vor(5_900);
    // Eine Sicht ohne neue Revision sagt vorher nichts ueber den Tipp.
    act(() => stand.beiSicht?.());
    tippe(2);
    expect(send).toHaveBeenCalledTimes(1);
    expect(reconnect).not.toHaveBeenCalled();

    // Das alte Brett bleibt zu: Der Tipp kann angekommen sein.
    vor(7_000);
    expect(reconnect).toHaveBeenCalledTimes(1);
    tippe(2);
    expect(send).toHaveBeenCalledTimes(1);

    act(() => stand.beiSicht?.());
    tippe(2);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith({ typ: 'aufdecken', platz: 2, offen: 1 });
  });

  it('gibt das Brett nach einer Absage des Servers sofort frei', async () => {
    await oeffne();
    tippe(1);
    act(() => stand.beiAbweisung?.());
    tippe(2);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('laesst zwei schnelle Tipps hintereinander zu', async () => {
    stand.offen = [];
    await oeffne();
    tippe(1);
    tippe(2);
    expect(send.mock.calls.map(([zug]) => zug)).toEqual([
      { typ: 'aufdecken', platz: 1, offen: 0 },
      { typ: 'aufdecken', platz: 2, offen: 1 },
    ]);
  });

  it('loest sich wie bisher mit der neuen Sicht', async () => {
    const { rerender } = await oeffne();
    tippe(1);
    stand.revision = 2;
    rerender(bild());
    tippe(2);
    expect(send).toHaveBeenCalledTimes(2);
    vor(7_000);
    expect(reconnect).toHaveBeenCalledTimes(1);
  });
});
