import { doppelkopf } from '@brauweg/game-doppelkopf';
import { skat } from '@brauweg/game-skat';
import { wizard } from '@brauweg/game-wizard';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Stichabschluss ohne Blinzeln (23.12.2026).
 *
 * Faellt die letzte Karte, schickt der Server den Stich schon abgeraeumt. Bis
 * zu diesem Tag nahm der Tisch die liegenden Karten deshalb fuer einen Takt
 * aus dem DOM und legte sie als NEUE Elemente wieder hin - die Legeanimation
 * lief noch einmal, in den Store-Aufnahmen blinzelten drei Karten.
 *
 * Die Zahl der Karten verraet das nicht (nach dem Takt stimmt sie wieder).
 * Verglichen werden deshalb die Elemente selbst: Es muessen dieselben sein.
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
import { SkatTable } from './SkatTable';
import { Table } from './Table';
import { ZaubererTisch } from './WizardTable';

const nichts = (): void => undefined;

type Runde = {
  currentTrick?: { card: { id: number } }[];
  trick?: { card: { id: number } }[];
  lastTrick?: { played: { card: { id: number } }[] } | null;
};
const rundeVon = (sicht: unknown): Runde | null => (sicht as { round: Runde | null }).round;
const liegt = (r: Runde | null): number => (r?.currentTrick ?? r?.trick ?? []).length;

type Modul = Spielmodul & { legalActions(party: unknown, seat: number): readonly unknown[] };

/** Spielt mit Bots bis zum Stichabschluss: die Sicht davor und die danach. */
function stichabschluss(modul: Modul, sitze: number): [unknown, unknown] {
  let party = modul.createParty({
    config: modul.defaultConfig(),
    seats: sitze,
    // Skat will volle Geberrunden: ein Vielfaches der Sitze passt ueberall.
    rounds: sitze,
    seed: 4711,
    botSeats: Array.from({ length: sitze }, (_, i) => i),
  });
  for (let i = 0; i < 500; i++) {
    const sitz = modul.currentActor(party);
    // Die Vorbehaltsabfrage im Doppelkopf ist gleichzeitig: Dann ist niemand
    // allein am Zug, und irgendein Sitz hat noch etwas zu sagen.
    const amZug =
      sitz ?? Array.from({ length: sitze }, (_, s) => s).find((s) => modul.legalActions(party, s).length > 0);
    if (amZug === undefined) break;
    const vorher = modul.viewFor(party, 0);
    party = modul.act(party, amZug, modul.botAction(modul.viewFor(party, amZug)));
    const nachher = modul.viewFor(party, 0);
    if (liegt(rundeVon(vorher)) === sitze - 1 && liegt(rundeVon(nachher)) === 0) {
      return [vorher, nachher];
    }
  }
  throw new Error('kein Stichabschluss erreicht');
}

function verbindung(sicht: unknown, revision: number, sitze: number): unknown {
  return {
    view: {
      revision,
      seat: 0,
      view: sicht,
      legalActions: [],
      currentActor: 1,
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
    send: nichts,
    sendEmote: nichts,
    vertreten: nichts,
    addBot: nichts,
    removeBot: nichts,
    setBotLevel: nichts,
    reconnect: nichts,
  };
}

const gemeinsam = { tableId: 'probe', szene: 'stube', onShowProfile: nichts, onLeave: nichts };

const TISCHE: {
  name: string;
  modul: Modul;
  sitze: number;
  /** Bis der Stich ganz weg ist: Liegen plus Gleiten. */
  dauer: number;
  tisch: () => React.JSX.Element;
}[] = [
  {
    name: 'Doppelkopf',
    modul: doppelkopf as unknown as Modul,
    sitze: 4,
    dauer: 2040,
    tisch: () => <Table {...gemeinsam} deck={deckForGame('doppelkopf', null)} />,
  },
  {
    name: 'Skat',
    modul: skat as unknown as Modul,
    sitze: 3,
    dauer: 1500,
    tisch: () => <SkatTable {...gemeinsam} deck={deckForGame('skat', null)} />,
  },
  {
    name: 'Zauberer',
    modul: wizard as unknown as Modul,
    sitze: 4,
    dauer: 1440,
    tisch: () => (
      <ZaubererTisch
        {...gemeinsam}
        deck={deckForGame('wizard', null)}
        verbindung={leitung.jetzt as TableConnection<WizardGameView>}
      />
    ),
  },
];

const karten = (c: HTMLElement): Element[] => [...c.querySelectorAll('.doko-trick-card')];

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false, addEventListener: nichts, removeEventListener: nichts }),
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each(TISCHE)('Stichabschluss: $name', ({ modul, sitze, dauer, tisch }) => {
  it('die liegenden Karten bleiben dieselben, dann gleitet der Stich weg', () => {
    const [vorher, nachher] = stichabschluss(modul, sitze);

    leitung.jetzt = verbindung(vorher, 1, sitze);
    const { container, rerender } = render(tisch());
    act(() => void vi.advanceTimersByTime(5000));
    const liegend = karten(container);
    expect(liegend).toHaveLength(sitze - 1);

    leitung.jetzt = verbindung(nachher, 2, sitze);
    rerender(tisch());
    const voll = karten(container);
    expect(voll).toHaveLength(sitze);
    for (const karte of liegend) expect(voll.includes(karte)).toBe(true);
    expect(container.querySelector('.is-sweep')).toBeNull();

    act(() => void vi.advanceTimersByTime(dauer - 100));
    expect(container.querySelectorAll('.is-sweep')).toHaveLength(sitze);
    act(() => void vi.advanceTimersByTime(100));
    expect(karten(container)).toHaveLength(0);
  });
});
