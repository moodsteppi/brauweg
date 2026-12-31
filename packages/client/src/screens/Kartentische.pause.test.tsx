import { doppelkopf } from '@brauweg/game-doppelkopf';
import { skat } from '@brauweg/game-skat';
import { wizard } from '@brauweg/game-wizard';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Pause und Fortsetzen am Clantisch: Eine Absage muss zu lesen sein.
 *
 * Bis zum 24.12.2026 verschluckten alle drei Tische jeden Fehler. Wer nach
 * einer abgelehnten Pause das Handy weglegte, verlor seine Zugzeit.
 */
const leitung = vi.hoisted(() => ({
  jetzt: null as unknown,
  pause: vi.fn<() => Promise<unknown>>(),
  weiter: vi.fn<() => Promise<unknown>>(),
}));

vi.mock('../useTable', async (original) => ({
  ...(await original<typeof import('../useTable')>()),
  useTable: () => leitung.jetzt,
}));
vi.mock('../api', async (original) => ({
  ApiError: (await original<typeof import('../api')>()).ApiError,
  api: {
    shop: () => Promise.resolve({ tischware: [] }),
    pauseTable: leitung.pause,
    resumeTable: leitung.weiter,
  },
}));

import { ApiError } from '../api';
import { deckForGame } from '../decks';
import { t } from '../i18n';
import type { WizardGameView } from '../protocol';
import type { TableConnection } from '../useTable';
import type { Spielmodul } from '../vertrag/vertrag';
import { SkatTable } from './SkatTable';
import { Table } from './Table';
import { ZaubererTisch } from './WizardTable';

const nichts = (): void => undefined;

interface Lage {
  readonly paused?: boolean;
  readonly seat?: number | null;
  readonly error?: string | null;
}

function verbindung(modul: Spielmodul, sitze: number, { paused = false, seat = 0, error = null }: Lage): unknown {
  const party = modul.createParty({
    config: modul.defaultConfig(),
    seats: sitze,
    rounds: sitze,
    seed: 4711,
    botSeats: [],
  });
  return {
    view: {
      revision: 1,
      seat,
      view: modul.viewFor(party, 0),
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
      seats: Array.from({ length: sitze }, (_, i) => ({ seat: i, displayName: `Sitz ${i}`, accountId: null })),
      status: 'running',
      visibility: 'club_only',
      paused,
    },
    // Wie der echte Haken: Er übersetzt selbst und gibt den fertigen Satz heraus.
    error: error === null ? null : t(error),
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

interface Tisch {
  readonly name: string;
  readonly modul: Spielmodul;
  readonly sitze: number;
  readonly blatt: boolean;
  readonly pausieren: string;
  readonly fortsetzen: string;
  readonly zeichne: () => React.JSX.Element;
}
const TISCHE: Tisch[] = [
  {
    name: 'Doppelkopf',
    modul: doppelkopf as unknown as Spielmodul,
    sitze: 4,
    blatt: true,
    pausieren: 'doko.tischPausieren',
    fortsetzen: 'doko.tischFortsetzen',
    zeichne: () => <Table {...gemeinsam} deck={deckForGame('doppelkopf', null)} />,
  },
  {
    name: 'Zauberer',
    modul: wizard as unknown as Spielmodul,
    sitze: 4,
    blatt: true,
    pausieren: 'zauberer.pausierenKnopf',
    fortsetzen: 'zauberer.fortsetzenKnopf',
    zeichne: () => (
      <ZaubererTisch
        {...gemeinsam}
        deck={deckForGame('wizard', null)}
        verbindung={leitung.jetzt as TableConnection<WizardGameView>}
      />
    ),
  },
  {
    name: 'Skat',
    modul: skat as unknown as Spielmodul,
    sitze: 3,
    blatt: false,
    pausieren: 'skat.tischPausieren',
    fortsetzen: 'skat.tischFortsetzen',
    zeichne: () => <SkatTable {...gemeinsam} deck={deckForGame('skat', null)} />,
  },
];

beforeEach(() => {
  leitung.pause.mockReset().mockResolvedValue({ ok: true });
  leitung.weiter.mockReset().mockResolvedValue({ ok: true });
  // jsdom kennt matchMedia nicht. Reduzierte Bewegung: kein Austeilen.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: true, media: q, addEventListener: nichts, removeEventListener: nichts }),
  });
});
afterEach(cleanup);

const KEINE_PARTIE = 'error.partyNotRunning';
const absage = (): ApiError => new ApiError('partyNotRunning', KEINE_PARTIE, 409);

describe.each(TISCHE)('$name', ({ modul, sitze, blatt, pausieren, fortsetzen, zeichne }) => {
  const zeile = (): string | null => document.querySelector('.doko-error')?.textContent ?? null;
  const imBlatt = (): string | null =>
    document.querySelector('.doko-sheet--pause [role="alert"]')?.textContent ?? null;
  const tippe = async (name: string): Promise<void> => {
    await act(async () => void fireEvent.click(screen.getByLabelText(t(name))));
  };
  function oeffne(lage: Lage): (neu: Lage) => void {
    leitung.jetzt = verbindung(modul, sitze, lage);
    const { rerender } = render(zeichne());
    return (neu) => {
      leitung.jetzt = verbindung(modul, sitze, neu);
      rerender(zeichne());
    };
  }

  it('Pause abgelehnt: Der Grund steht da und geht beim nächsten Versuch', async () => {
    leitung.pause.mockRejectedValueOnce(absage());
    oeffne({});
    await tippe(pausieren);
    expect(zeile()).toBe(t(KEINE_PARTIE));

    await tippe(pausieren);
    expect(leitung.pause).toHaveBeenCalledTimes(2);
    expect(zeile()).toBeNull();
  });

  // Skat hat kein Pausenblatt, dort bleibt die Zeile am Tisch die einzige Stelle.
  it('Fortsetzen abgelehnt: Der Grund steht genau einmal da, wenn es geht im Pausenblatt', async () => {
    leitung.weiter.mockRejectedValueOnce(absage());
    oeffne({ paused: true });
    await tippe(fortsetzen);
    expect(screen.getAllByText(t(KEINE_PARTIE))).toHaveLength(1);
    expect(zeile()).toBe(blatt ? null : t(KEINE_PARTIE));
    expect(imBlatt()).toBe(blatt ? t(KEINE_PARTIE) : null);

    await tippe(fortsetzen);
    expect(zeile()).toBeNull();
    expect(imBlatt()).toBeNull();
  });

  it('ohne Netz: Der Satz sagt, was nicht geklappt hat', async () => {
    leitung.pause.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    oeffne({});
    await tippe(pausieren);
    expect(zeile()).toBe('Das Pausieren hat nicht geklappt. Bitte versuch es noch einmal.');
    cleanup();

    leitung.weiter.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    oeffne({ paused: true });
    await tippe(fortsetzen);
    expect(blatt ? imBlatt() : zeile()).toBe('Das Fortsetzen hat nicht geklappt. Bitte versuch es noch einmal.');
  });

  it('bei offenem Pausenblatt bleibt ein abgelehnter Zug in der Zeile', async () => {
    leitung.weiter.mockRejectedValueOnce(absage());
    oeffne({ paused: true, error: 'error.notSeated' });
    await tippe(fortsetzen);
    expect(zeile()).toBe(blatt ? t('error.notSeated') : `${t(KEINE_PARTIE)} ${t('error.notSeated')}`);
  });

  it('wechselt der Pausenstand, ist der Fehler weg und kommt nicht wieder', async () => {
    leitung.pause.mockRejectedValueOnce(absage());
    const neueLage = oeffne({});
    await tippe(pausieren);
    expect(zeile()).not.toBeNull();
    neueLage({ paused: true });
    expect(zeile()).toBeNull();
    neueLage({ paused: false });
    expect(zeile()).toBeNull();
  });

  it('eine Absage nach dem Wechsel zählt nicht mehr', async () => {
    let ablehnen: (e: unknown) => void = nichts;
    leitung.pause.mockReturnValueOnce(new Promise((_, nein) => (ablehnen = nein)));
    const neueLage = oeffne({});
    await tippe(pausieren);
    neueLage({ paused: true });
    await act(async () => ablehnen(new TypeError('Failed to fetch')));
    expect(zeile()).toBeNull();
    expect((screen.getByLabelText(t(fortsetzen)) as HTMLButtonElement).disabled).toBe(false);
  });

  it('verdeckt einen abgelehnten Zug nicht und zeigt ihn übersetzt', async () => {
    leitung.pause.mockRejectedValueOnce(absage());
    oeffne({ error: 'error.notSeated' });
    expect(zeile()).toBe(t('error.notSeated'));
    await tippe(pausieren);
    expect(zeile()).toBe(`${t(KEINE_PARTIE)} ${t('error.notSeated')}`);
  });

  it('ohne eigenen Sitz: kein Knopf', () => {
    oeffne({ seat: null });
    expect(screen.queryByLabelText(t(pausieren))).toBeNull();
  });
});
