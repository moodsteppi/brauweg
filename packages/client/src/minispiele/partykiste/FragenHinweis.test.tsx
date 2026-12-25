import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_REGELN, erzeugePartie, sichtFuer, type MinispielId } from '@brauweg/game-partykiste';

/*
 * Fragen, Aufgaben und Regeln schickt der Server auf Deutsch. Wer nicht auf
 * Deutsch spielt, muss das vorher lesen, und zwar auf jedem Weg an den Tisch:
 * über das Menü, über die Lobby (Eingeladene) und direkt an den laufenden
 * Tisch (Start von der Startseite, Online-Suche; dort gibt es weder Menü noch
 * Lobby). Bus fahren kommt ohne Texte vom Server aus.
 */

const { stand } = vi.hoisted(() => ({
  stand: { view: null as unknown, status: 'waiting', minispiele: [] as string[] },
}));

vi.mock('../../api', () => ({
  ApiError: class ApiError extends Error {
    messageKey = 'error.unbekannt';
  },
  api: {
    me: () => Promise.resolve({ id: 'konto-0', gast: false, stage: 'production', activeTable: null }),
    defaults: () => Promise.resolve({ config: DEFAULT_REGELN, protocolVersion: 4, seatCounts: [6], rounds: {} }),
    shop: () => Promise.resolve({ tischware: [] }),
    tables: () => Promise.resolve([]),
    tableRules: () => Promise.resolve({ config: { ...DEFAULT_REGELN, minispiele: stand.minispiele } }),
    leaveTable: () => Promise.resolve({ ok: true }),
  },
}));

vi.mock('../../useTable', () => ({
  useTable: (tischId: string | null) => ({
    view: stand.view,
    table: tischId ? { seats: SITZE, rounds: 6, status: stand.status } : null,
    party: null,
    connected: true,
    send: () => {},
    startNow: () => {},
  }),
}));

import { setzeSprachwahl } from '../../i18n';
import { Partykiste } from '../../screens/Partykiste';
import type { PartyMinispiel } from './sicht';

const SITZE = ['Robin', 'Jan', 'Tom', 'Emil', 'Niklas', 'Anni'].map((name, seat) => ({
  seat,
  displayName: name,
  accountId: `konto-${seat}`,
  isBot: false,
  avatarUrl: null,
}));

const HINWEIS = 'Parts of this game are in German, such as questions and rules.';

async function zeige(tisch: string | null, einzel: PartyMinispiel | null = null): Promise<void> {
  render(<Partykiste startTisch={tisch} einzel={einzel} onBack={() => {}} />);
  await act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
}

function laufend(minispiel: MinispielId, rundeNr = 0): void {
  const regeln = { ...DEFAULT_REGELN, minispiele: [minispiel] };
  const partie = erzeugePartie({ regeln, saat: 7, sitze: 6, runden: 3, gastSitze: [] });
  stand.status = 'running';
  stand.view = { view: { ...sichtFuer(partie, 0), rundeNr }, phaseDeadline: null };
}

const wieOft = (): number => screen.queryAllByText(HINWEIS).length;

describe('Hinweis: Teile der Partykiste sind deutsch', () => {
  beforeEach(() => {
    window.localStorage.clear();
    stand.view = null;
    stand.status = 'waiting';
    stand.minispiele = ['quiz', 'busfahrer'];
    setzeSprachwahl('en');
  });
  afterEach(() => {
    cleanup();
    setzeSprachwahl('de');
  });

  it('steht im Menü der Kiste und eines Einzelspiels, bei Bus fahren nicht', async () => {
    await zeige(null);
    expect(wieOft()).toBe(1);
    cleanup();
    await zeige(null, 'quiz');
    expect(wieOft()).toBe(1);
    cleanup();
    await zeige(null, 'busfahrer');
    expect(wieOft()).toBe(0);
  });

  it('steht in der Lobby, bei Bus fahren nicht', async () => {
    await zeige('tisch-1');
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(wieOft()).toBe(1);
    cleanup();
    stand.minispiele = ['busfahrer'];
    await zeige('tisch-1');
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(wieOft()).toBe(0);
  });

  it('steht am laufenden Tisch in der ersten Runde, danach nicht mehr', async () => {
    laufend('quiz');
    await zeige('tisch-1');
    expect(wieOft()).toBe(1);
    cleanup();
    laufend('quiz', 1);
    await zeige('tisch-1');
    expect(wieOft()).toBe(0);
    cleanup();
    laufend('busfahrer');
    await zeige('tisch-1');
    expect(wieOft()).toBe(0);
  });

  it('auf Deutsch steht er nirgends', async () => {
    setzeSprachwahl('de');
    await zeige(null);
    expect(screen.queryByText(/sind auf Deutsch/)).toBeNull();
    cleanup();
    laufend('quiz');
    await zeige('tisch-1');
    expect(screen.queryByText(/sind auf Deutsch/)).toBeNull();
  });
});
