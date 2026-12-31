import { doppelkopf } from '@brauweg/game-doppelkopf';
import { wizard } from '@brauweg/game-wizard';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Doppelkopf und Zauberer: Wer eine Karte spielt und den Tisch verlässt.
 *
 * Zwei Dinge zugleich: Die Uhren für die ANZEIGE (Aufdecken, Sicherheitsnetz) enden mit dem Tisch — die 170 ms bis zum
 * SCHICKEN laufen mit Absicht weiter, denn die Karte ist gespielt, und ein gespielter Zug darf nicht verloren gehen.
 */
const leitung = vi.hoisted(() => ({ jetzt: null as unknown }));

vi.mock('../useTable', async (original) => ({
  ...(await original<typeof import('../useTable')>()),
  useTable: () => leitung.jetzt,
}));
vi.mock('../api', () => ({
  api: {
    shop: () => Promise.resolve({ tischware: [] }),
    pauseTable: () => Promise.resolve(),
    resumeTable: () => Promise.resolve(),
  },
}));

import { deckForGame } from '../decks';
import type { WizardGameView } from '../protocol';
import type { TableConnection } from '../useTable';
import type { Spielmodul } from '../vertrag/vertrag';
import { Table } from './Table';
import { ZaubererTisch } from './WizardTable';

const nichts = (): void => undefined;
type Modul = Spielmodul & { legalActions(party: unknown, seat: number): readonly { type: string; cardId?: number }[] };

/** Spielt mit Bots, bis Sitz 0 eine Karte legen darf: seine Sicht und seine Züge. */
function amZug(modul: Modul): [unknown, readonly { type: string; cardId?: number }[]] {
  let party = modul.createParty({ config: modul.defaultConfig(), seats: 4, rounds: 4, seed: 4711, botSeats: [0, 1, 2, 3] });
  for (let i = 0; i < 500; i++) {
    const zuege = modul.legalActions(party, 0);
    if (modul.currentActor(party) === 0 && zuege.some((z) => z.type === 'playCard')) return [modul.viewFor(party, 0), zuege];
    const sitz = modul.currentActor(party) ?? [0, 1, 2, 3].find((s) => modul.legalActions(party, s).length > 0);
    if (sitz === undefined || sitz === null) break;
    party = modul.act(party, sitz, modul.botAction(modul.viewFor(party, sitz)));
  }
  throw new Error('Sitz 0 kam nie an die Reihe');
}

function verbindung(sicht: unknown, revision: number, sitze: number, legalActions: readonly unknown[], send: (a: unknown) => void): unknown {
  return {
    view: {
      revision,
      seat: 0,
      view: sicht,
      legalActions,
      currentActor: 0,
      finished: false,
      botSeats: [],
      leftSeats: [],
      phaseDeadline: null,
      ruleSetVersion: 1,
    },
    party: null,
    table: {
      seats: Array.from({ length: sitze }, (_, seat) => ({
        seat,
        displayName: `Sitz ${seat}`,
        accountId: null,
      })),
      paused: false,
    },
    error: null,
    connected: true,
    status: 'open',
    emotes: {},
    send,
    sendEmote: nichts,
    vertreten: nichts,
    addBot: nichts,
    removeBot: nichts,
    setBotLevel: nichts,
    reconnect: nichts,
  };
}

const gemeinsam = { tableId: 'probe', szene: 'stube', onShowProfile: nichts, onLeave: nichts };
const TISCHE: [string, Modul, () => React.JSX.Element][] = [
  ['Doppelkopf', doppelkopf as unknown as Modul, () => <Table {...gemeinsam} deck={deckForGame('doppelkopf', null)} />],
  [
    'Zauberer',
    wizard as unknown as Modul,
    () => <ZaubererTisch {...gemeinsam} deck={deckForGame('wizard', null)} verbindung={leitung.jetzt as TableConnection<WizardGameView>} />,
  ],
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  // jsdom kennt matchMedia nicht; der Tisch fragt beim Spielen nach reduzierter Bewegung.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }),
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe.each(TISCHE)('%s', (_name, modul, tisch) => {
  function gespielt(): { unmount: () => void; send: ReturnType<typeof vi.fn> } {
    const [sicht, zuege] = amZug(modul);
    const send = vi.fn();
    leitung.jetzt = verbindung(sicht, 1, 4, zuege, send);
    const { container, unmount } = render(tisch());
    act(() => void vi.advanceTimersByTime(20_000));
    const karte = [...container.querySelectorAll<HTMLElement>('.doko-handcard')].find((k) => k.getAttribute('aria-disabled') === 'false')!;
    fireEvent.click(karte);
    return { unmount, send };
  }

  it('Karte spielen und gleich gehen: Der Zug kommt an, sonst läuft nichts weiter', () => {
    const { unmount, send } = gespielt();
    unmount();
    expect(send).not.toHaveBeenCalled();
    // Genau eine Uhr darf noch laufen: die, die den Zug schickt.
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(170);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'playCard', seat: 0 }));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('nach dem Schicken gehen: keine Uhr offen', () => {
    const { unmount } = gespielt();
    act(() => void vi.advanceTimersByTime(200));
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
