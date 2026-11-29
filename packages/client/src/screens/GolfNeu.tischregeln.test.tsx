import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Bedienen erst, wenn feststeht, wohin der Tisch gehört.
 *
 * Der Fehler, um den es geht (Codex-Review zu „Golf neu"): Öffnet ein
 * Gastgeber einen wartenden Tisch, steht der WebSocket schon, während der
 * Regelsatz des Tisches (HTTP) noch lädt. In diesem Fenster zeigte jeder der
 * beiden Bildschirme schon Kurs- bzw. Bahnwahl und den Startknopf — ein Tipp
 * schickte einem Tisch der anderen Seite einen fremden Regelsatz oder
 * startete ihn aus der falschen Ansicht. Jetzt sind beide gesperrt, bis der
 * Bahnsatz (`bahnsatzDesTisches`) für DIESEN Tisch feststeht und passt.
 *
 * Eine eigene Datei, damit die Prüfungen des alten Golf (Golf.*.test.tsx)
 * unverändert bleiben.
 */

const { tableRules, me, leaveTable, tischMitCode, setRules, startNow } = vi.hoisted(() => ({
  tableRules: vi.fn(),
  me: vi.fn(),
  leaveTable: vi.fn(),
  tischMitCode: vi.fn(),
  setRules: vi.fn(),
  startNow: vi.fn(),
}));

const NEUER_KURS = { kurs: 'burghof', bahnsatz: 'neu', modus: 'fun', variante: 'burghof' };
const EISBERG = { kurs: 'eisberg', bahnsatz: 'neu', modus: 'fun', variante: 'eisberg' };
const ALTER_KURS = { kurs: 'anfaengerrunde', variante: 'anfaengerrunde' };

vi.mock('../api', () => ({
  api: {
    tableRules,
    me,
    leaveTable,
    tischMitCode,
    createTable: vi.fn(),
    sucheStarten: vi.fn(),
    sucheStand: () => new Promise(() => {}),
    sucheAbbrechen: () => Promise.resolve({ ok: true }),
  },
  spielartenApi: {
    liste: () =>
      Promise.resolve({
        spielarten: [
          { id: 'burghof', runden: 6, config: NEUER_KURS },
          { id: 'eisberg', runden: 6, config: EISBERG },
        ],
      }),
  },
}));

let tischStand: unknown = null;
vi.mock('../useTable', () => ({
  useTable: () => tischStand,
}));

vi.mock('../minispiele/golf/neu/Buehnenrahmen', () => ({
  default: () => <div data-buehne-attrappe="" />,
}));

import { useTischRegeln } from '../minispiele/golf/neu/useTischRegeln';
import { Golf } from './Golf';
import { GolfNeu } from './GolfNeu';

const SITZE = [
  { seat: 0, displayName: 'Ich', accountId: 'konto-0', isBot: false, avatarUrl: null, farbe: null },
  { seat: 1, displayName: 'Tom', accountId: 'konto-1', isBot: false, avatarUrl: null, farbe: null },
];

function stand(): unknown {
  return {
    view: null,
    party: null,
    table: { seats: SITZE, status: 'waiting', rounds: 6, regelstand: 'r1' },
    status: 'open',
    send: () => {},
    sendTakt: () => {},
    reconnect: () => {},
    startNow,
    setSeatColor: () => {},
    setRules,
  };
}

/** Ein Regelsatz, der erst auf Zuruf ankommt — das Fenster, um das es geht. */
function spaeteRegeln(): (config: Record<string, unknown>) => Promise<void> {
  let liefere: (wert: { config: Record<string, unknown> }) => void = () => {};
  tableRules.mockReturnValue(
    new Promise((fertig) => {
      liefere = fertig;
    }),
  );
  return async (config) => {
    liefere({ config });
    await durchatmen();
  };
}

async function durchatmen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  });
}

beforeEach(() => {
  for (const f of [tableRules, me, leaveTable, tischMitCode, setRules, startNow]) f.mockReset();
  me.mockResolvedValue({ id: 'konto-0', displayName: 'Ich' });
  leaveTable.mockResolvedValue({ ok: true });
  tischMitCode.mockResolvedValue({ table: { id: 't', gameId: 'golf', status: 'waiting', joinCode: 'ABC123' } });
  tischStand = stand();
  localStorage.clear();
});

describe('Golf neu: Wartesaal, solange der Regelsatz lädt', () => {
  it('zeigt die Gruppe, sperrt aber Start und Kurswahl — bis feststeht, dass der Tisch ein neuer ist', async () => {
    const liefere = spaeteRegeln();
    render(<GolfNeu startTisch="tisch-x" onBack={() => {}} onAnderesGolf={vi.fn()} />);
    await durchatmen();

    expect(document.querySelectorAll('[data-golf-sitz]').length).toBe(2);
    const start = screen.getByRole('button', { name: 'Starten' });
    expect(start).toBeDisabled();
    fireEvent.click(start);
    expect(startNow).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Eisberg' })).toBeNull();
    expect(setRules).not.toHaveBeenCalled();

    await liefere(NEUER_KURS);
    expect(screen.getByRole('button', { name: 'Starten' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Eisberg' }));
    expect(setRules).toHaveBeenCalledWith(EISBERG);
  });

  it('ein alter Tisch geht ans alte Golf, ohne dass vorher ein Regelsatz oder Start hinausging', async () => {
    const liefere = spaeteRegeln();
    const anderes = vi.fn();
    render(<GolfNeu startTisch="tisch-alt" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Starten' }));

    await liefere(ALTER_KURS);
    expect(anderes).toHaveBeenCalledWith('tisch-alt');
    expect(setRules).not.toHaveBeenCalled();
    expect(startNow).not.toHaveBeenCalled();
  });
});

describe('Altes Golf: Gruppe, solange der Regelsatz lädt (Spiegelbild)', () => {
  it('sperrt Start und Bahnwahl, bis feststeht, dass der Tisch ein alter ist', async () => {
    const liefere = spaeteRegeln();
    const { container } = render(<Golf startTisch="tisch-x" onBack={() => {}} onAnderesGolf={vi.fn()} />);
    await durchatmen();

    expect(container.querySelectorAll('[data-golf-sitz]').length).toBe(2);
    const start = container.querySelector('[data-golf-start]') as HTMLButtonElement;
    expect(start).toBeDisabled();
    fireEvent.click(start);
    expect(startNow).not.toHaveBeenCalled();
    // Keine Spielart- und Bahnwahl für den Gastgeber, solange unklar ist, wohin der Tisch gehört.
    expect(screen.queryByRole('heading', { name: 'Spielart' })).toBeNull();

    await liefere(ALTER_KURS);
    expect(container.querySelector('[data-golf-start]')).toBeEnabled();
    expect(screen.getByRole('heading', { name: 'Spielart' })).toBeInTheDocument();
  });

  it('ohne `onAnderesGolf` bleibt alles, wie es war — auch während des Ladens bedienbar', async () => {
    spaeteRegeln();
    const { container } = render(<Golf startTisch="tisch-x" onBack={() => {}} />);
    await durchatmen();
    expect(container.querySelector('[data-golf-start]')).toBeEnabled();
    expect(screen.getByRole('heading', { name: 'Spielart' })).toBeInTheDocument();
  });
});

describe('useTischRegeln: der Regelsatz gehört zu seinem Tisch', () => {
  it('nach einem Tischwechsel steht schon im ersten Bild nicht mehr der Regelsatz des alten Tisches', async () => {
    tableRules.mockResolvedValueOnce({ config: NEUER_KURS });
    const { result, rerender } = renderHook(
      ({ tischId }: { tischId: string | null }) => useTischRegeln({ tischId, regelstand: 'r1', setRules }),
      { initialProps: { tischId: 'tisch-a' as string | null } },
    );
    await durchatmen();
    expect(result.current.kurs).toBe('burghof');

    tableRules.mockReturnValue(new Promise(() => {}));
    rerender({ tischId: 'tisch-b' });
    expect(result.current.regeln).toBeNull();
    expect(result.current.kurs).toBeNull();
  });
});
