import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Die Huelle von TafelrundeNeu: Einstieg -> Suche (nur Restzeit) ->
 * Tisch; Bot-Tisch -> Ladebild -> Spieltisch, sobald die erste Sicht samt
 * Katalog da ist und die Bilder geladen sind. Und: welche Bilder sie holt.
 */

const { sucheStarten, sucheStand, createTable, aktiveSpieler, tisch, geladen, leitung } = vi.hoisted(() => ({
  sucheStarten: vi.fn(),
  sucheStand: vi.fn(),
  createTable: vi.fn(),
  aktiveSpieler: vi.fn(() => Promise.resolve({ aktiv: 4 })),
  tisch: { view: null as unknown, table: null as unknown, party: null as unknown, error: null as string | null },
  geladen: { fertig: true, erledigt: 0, gesamt: 0 },
  // Was `useTable` beim Eintreffen meldet (`beiSicht`), und das Neuverbinden.
  leitung: { beiSicht: null as ((n: unknown) => void) | null, reconnect: vi.fn() },
}));

vi.mock('../api', () => ({
  ApiError: class ApiError extends Error {},
  api: {
    sucheStarten,
    sucheStand,
    sucheAbbrechen: vi.fn(() => Promise.resolve({ ok: true })),
    createTable,
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
    tables: vi.fn(() => Promise.resolve([])),
    tischPerCode: () => Promise.reject(new Error('unbekannt')),
    aktiveSpieler,
  },
}));

vi.mock('../useTable', () => ({
  useTable: (id: string | null, _spiel: string, _takt: unknown, beiSicht?: (n: unknown) => void) => {
    leitung.beiSicht = beiSicht ?? null;
    return {
      view: id ? tisch.view : null,
      party: tisch.party,
      table: tisch.table,
      error: tisch.error,
      status: 'open',
      send: () => {},
      addBot: () => {},
      startNow: () => {},
      setBotLevel: () => {},
      reconnect: leitung.reconnect,
    };
  },
}));

vi.mock('../minispiele/tafelrunde/neu/nachladen', () => ({
  useNachladen: () => geladen,
}));

import { FAEHIGKEITEN, KATALOG, STUFENWERTE, TABELLE, ruestsicht } from '../minispiele/tafelrunde/neu/testdaten';
import { TafelrundeNeu, WISSEN_FRIST_MS, benoetigteBilder } from './TafelrundeNeu';

/** Eine Sicht trifft ein: erst der Rueckruf (wie in useTable), dann gezeichnet. */
function trifftEin(nachricht: unknown): void {
  act(() => leitung.beiSicht?.(nachricht));
  tisch.view = nachricht;
}

const MIT_WISSEN = {
  katalog: Object.values(KATALOG),
  synergieTabelle: TABELLE,
  stufenwerte: STUFENWERTE,
  faehigkeiten: FAEHIGKEITEN,
};

describe('TafelrundeNeu', () => {
  beforeEach(() => {
    // Die Einweisung fuer Neue hat ihre Proben in Spieltisch.test.tsx.
    localStorage.setItem('tafelrunde.einweisung', '1');
    tisch.view = null;
    tisch.table = null;
    tisch.error = null;
    geladen.fertig = true;
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('Schnellsuche zeigt Restzeit und einen neutralen Satz, keine Wartenden', async () => {
    sucheStarten.mockResolvedValue({
      sucht: true,
      suchende: 1,
      restMs: 30_000,
      tischId: null,
      wartende: [{ id: 'ich', name: 'Robin', bildUrl: null }],
    });
    sucheStand.mockResolvedValue({
      sucht: true,
      suchende: 2,
      restMs: 29_000,
      tischId: null,
      wartende: [
        { id: 'ich', name: 'Robin', bildUrl: null },
        { id: 'b', name: 'Tom', bildUrl: '/b.webp' },
      ],
    });
    render(<TafelrundeNeu onBack={() => {}} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Quick-Play' }));
    });
    expect(screen.getByLabelText('Geschätzte Wartezeit: etwa 30 Sekunden')).toHaveTextContent('~30 s');
    expect(screen.getByText('Geschätzte Wartezeit – wir stellen den Tisch zusammen …')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    // Keine Wartenden, keine Zahl (Robin, 06.12.2026).
    expect(screen.queryByText('Tom')).toBeNull();
    expect(screen.getByLabelText('Geschätzte Wartezeit: etwa 30 Sekunden')).toHaveTextContent('~30 s');
  });

  it('Bot-Tisch: erst das Ladebild, mit Sicht und Bildern der Spieltisch', async () => {
    createTable.mockResolvedValue({ id: 't1' });
    const { rerender } = render(<TafelrundeNeu onBack={() => {}} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Gegen Bots spielen/ }));
    });
    expect(createTable).toHaveBeenCalledWith(expect.objectContaining({ gameId: 'tafelrunde', fillWithBots: true }));
    // Noch keine Sicht: Ladebild ohne Zahlen.
    expect(screen.getByRole('progressbar')).toHaveAttribute('data-unbestimmt');

    // Erste Sicht mit allem, was nur einmal kommt; Bilder laden noch.
    geladen.fertig = false;
    geladen.erledigt = 2;
    geladen.gesamt = 9;
    trifftEin({ view: { ...ruestsicht(), ...MIT_WISSEN }, legalActions: [], revision: 1 });
    rerender(<TafelrundeNeu onBack={() => {}} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    expect(screen.getByText('2 von 9 Dateien')).toBeInTheDocument();

    geladen.fertig = true;
    rerender(<TafelrundeNeu onBack={() => {}} />);
    expect(screen.getByRole('group', { name: 'Dein Feld' })).toBeInTheDocument();

    // Die zweite Sicht hat keinen Katalog mehr — die Namen bleiben trotzdem.
    trifftEin({ view: ruestsicht({ runde: 4 }), legalActions: [], revision: 2 });
    rerender(<TafelrundeNeu onBack={() => {}} />);
    expect(screen.getByText('Runde 4')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Pinguinwache/ }).length).toBeGreaterThan(0);
  });

  /*
   * Robin (28.11.2026): „Manchmal stuck ich hier" — Ladebild bei 12 von 12
   * Dateien, erst Abbrechen und neu Oeffnen half. Die erste Sicht (mit
   * Katalog) wurde nie gezeichnet, weil die zweite gleich hinterherkam.
   */
  it('Warteraum: was der Server ablehnt, steht am Bildschirm', async () => {
    createTable.mockResolvedValue({ id: 't1', joinCode: 'KX7M9Q' });
    tisch.error = 'Diese Spielerzahl gibt es bei diesem Spiel nicht.';
    render(<TafelrundeNeu onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Tisch erstellen/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Tisch aufmachen' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Diese Spielerzahl gibt es bei diesem Spiel nicht.');
  });

  it('bleibt nicht im Ladebild haengen, wenn die Sicht mit Katalog nie gezeichnet wird', async () => {
    createTable.mockResolvedValue({ id: 't1' });
    const { rerender } = render(<TafelrundeNeu onBack={() => {}} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Gegen Bots spielen/ }));
    });
    // Beide treffen ein, bevor gezeichnet wird: Zu sehen ist nur die zweite.
    act(() => leitung.beiSicht?.({ view: { ...ruestsicht(), ...MIT_WISSEN }, legalActions: [], revision: 1 }));
    trifftEin({ view: ruestsicht({ runde: 2 }), legalActions: [], revision: 2 });
    rerender(<TafelrundeNeu onBack={() => {}} />);
    expect(screen.getByRole('group', { name: 'Dein Feld' })).toBeInTheDocument();
    expect(leitung.reconnect).not.toHaveBeenCalled();
  });

  it('verbindet neu, wenn nach der Frist noch immer kein Katalog da ist', async () => {
    createTable.mockResolvedValue({ id: 't1' });
    const { rerender } = render(<TafelrundeNeu onBack={() => {}} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Gegen Bots spielen/ }));
    });
    trifftEin({ view: ruestsicht(), legalActions: [], revision: 2 });
    rerender(<TafelrundeNeu onBack={() => {}} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WISSEN_FRIST_MS - 100);
    });
    expect(leitung.reconnect).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(leitung.reconnect).toHaveBeenCalledTimes(1);
  });

  it('holt nur die Bilder, die zu sehen sind: Figuren der Sicht und den einen Schauplatz der Partie', () => {
    const pfade = benoetigteBilder('t1', ruestsicht(), KATALOG, TABELLE);
    // Derselbe Tisch in einer spaeteren Runde braucht keinen anderen Schauplatz.
    const spaeter = benoetigteBilder('t1', ruestsicht({ runde: 9 }), KATALOG, TABELLE);
    expect(spaeter.filter((p) => p.includes('/feld/'))).toEqual(pfade.filter((p) => p.includes('/feld/')));
    expect(pfade.filter((p) => p.includes('/feld/')).length).toBeLessThanOrEqual(1);
    // Die Figuren der Sicht stehen im Laden, auf Bank und Brett — und beim Gegner.
    const figuren = pfade.filter((p) => p.includes('figuren'));
    expect(figuren.length).toBeGreaterThan(0);
    expect(new Set(pfade).size).toBeLessThanOrEqual(pfade.length);
    // Kein Pfad ist null oder leer — `grafik-neu.ts` entscheidet, was es gibt.
    expect(pfade.every((p) => p.length > 0)).toBe(true);
  });
});
