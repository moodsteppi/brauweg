import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * GolfNeu nach der Partie: welche Plätze der Abschluss zeigt und was
 * „Noch einmal" tut.
 *
 * Die Partie ist hier eine Attrappe mit einem Knopf, der sie beendet — die
 * echte braucht eine Uhr und viele Takte (Partie.test.tsx). Die Sicht wird
 * wie im Betrieb am React-Zustand vorbei ins Netz gereicht, damit der Kern
 * steht und der Bildschirm bis zur Partie kommt.
 *
 * Die Endtafel der Attrappe: Sitz 0 (ich) 5 Schläge, Sitz 1 4 — lokal bin
 * ich also Zweiter.
 */

const { createTable, leaveTable, me, tableRules, tischMitCode, sucheStarten } = vi.hoisted(() => ({
  createTable: vi.fn(),
  leaveTable: vi.fn(),
  me: vi.fn(),
  tableRules: vi.fn(),
  tischMitCode: vi.fn(),
  sucheStarten: vi.fn(),
}));

const BURGHOF = { id: 'burghof', runden: 6, config: { kurs: 'burghof', bahnsatz: 'neu', modus: 'fun', variante: 'burghof' } };
const EISBERG = { id: 'eisberg', runden: 6, config: { kurs: 'eisberg', bahnsatz: 'neu', modus: 'fun', variante: 'eisberg' } };

vi.mock('../api', () => ({
  api: {
    createTable,
    leaveTable,
    me,
    sucheStarten,
    sucheStand: () => new Promise(() => {}),
    sucheAbbrechen: () => Promise.resolve({ ok: true }),
    tableRules,
    tischMitCode,
  },
  spielartenApi: { liste: () => Promise.resolve({ spielarten: [BURGHOF, EISBERG] }) },
}));

let tischStand: unknown = null;
vi.mock('../useTable', () => ({
  useTable: (_id: unknown, _spiel: unknown, _takt: unknown, beiSicht: (m: unknown) => void) => {
    const stand = tischStand as { view: { view: unknown } | null } | null;
    if (stand?.view) beiSicht({ view: stand.view.view });
    return tischStand;
  },
}));

vi.mock('../minispiele/golf/neu/Partie', () => ({
  Partie: ({ onFertig }: { onFertig: (zustand: unknown) => void }) => (
    <button
      type="button"
      data-attrappe-fertig=""
      onClick={() =>
        onFertig({ sitze: 2, ergebnis: [[5, 4]], reihenfolge: [0], eingelochtJeLoch: [[true, true]] })
      }
    >
      fertig
    </button>
  ),
}));

import type { PartyMessage } from '../protocol';
import { GolfNeu } from './GolfNeu';

const SITZE = [
  { seat: 0, displayName: 'Ich', accountId: 'konto-0', isBot: false, avatarUrl: null, farbe: null },
  { seat: 1, displayName: 'Tom', accountId: 'konto-1', isBot: false, avatarUrl: null, farbe: null },
];

function sicht(ausgang: { schlaege: number[]; strittig: boolean } | null): unknown {
  return {
    saat: 1,
    sitze: 2,
    loecher: 1,
    bahnen: ['neu-eisberg-1-eisscholle'],
    botSitze: [],
    zuege: [],
    abIndex: 0,
    ausstiege: [],
    meldungen: {},
    ausgang,
    taktMs: 50,
    vorlauf: 4,
    botStufe: 'standard',
    bahnsatz: 'neu',
  };
}

function partie(plaetze: number[]): PartyMessage {
  return {
    v: 1,
    game: 'golf',
    type: 'party',
    tableId: 't1',
    standings: plaetze.map((place, seat) => ({ seat, points: 0, place, left: false })),
    seats: SITZE,
  };
}

function stand(ausgang: { schlaege: number[]; strittig: boolean } | null, party: PartyMessage | null): unknown {
  return {
    view: { view: sicht(ausgang), seat: 0 },
    party,
    table: { seats: SITZE, status: 'running', rounds: 1, regelstand: 'r1' },
    status: 'open',
    send: () => {},
    sendTakt: () => {},
    reconnect: () => {},
    startNow: () => {},
    setSeatColor: () => {},
    setRules: () => {},
  };
}

/** Kein Tisch (oder noch keine Nachricht von ihm) — so sieht `useTable` dann aus. */
function ohneTisch(): unknown {
  return { ...(stand(null, null) as object), view: null, table: null, status: 'connecting' };
}

async function durchatmen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  });
}

const ueberschrift = (): string => screen.getByRole('heading', { level: 1 }).textContent ?? '';

beforeEach(() => {
  for (const f of [createTable, leaveTable, me, tableRules, tischMitCode, sucheStarten]) f.mockReset();
  createTable.mockResolvedValue({ id: 't1', joinCode: 'K7X9MQ' });
  leaveTable.mockResolvedValue({ ok: true });
  me.mockResolvedValue({ id: 'konto-0', displayName: 'Ich' });
  // Der Regelsatz bleibt aus: Der gespielte Kurs kommt dann aus den Bahnen der Partie.
  tableRules.mockReturnValue(new Promise(() => {}));
  tischMitCode.mockResolvedValue({ table: { id: 't1', gameId: 'golf', status: 'waiting', joinCode: 'ABC123' } });
  sucheStarten.mockResolvedValue({ sucht: true, suchende: 1, restMs: 30_000, tischId: null });
  localStorage.clear();
});

describe('GolfNeu: Plätze im Abschluss', () => {
  it('erst die eigene Rechnung, dann die Plätze des Servers — nie die von vor dem Ende', async () => {
    const vorher = partie([1, 1]);
    tischStand = stand(null, vorher);
    const ansicht = render(<GolfNeu startTisch="t1" onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(document.querySelector('[data-attrappe-fertig]') as HTMLElement);
    await durchatmen();
    expect(ueberschrift()).toBe('Platz 2 von 2');

    // Der Ausgang ist da, die Partienachricht noch die von vor dem Ende (alle auf 1):
    // Sie darf niemanden zum Sieger machen.
    tischStand = stand({ schlaege: [3, 4], strittig: false }, vorher);
    ansicht.rerender(<GolfNeu startTisch="t1" onBack={() => {}} />);
    await durchatmen();
    expect(ueberschrift()).toBe('Platz 2 von 2');

    // Jetzt die Rangfolge des Servers: Er sieht mich vorn — und das gilt.
    tischStand = stand({ schlaege: [3, 4], strittig: false }, partie([1, 2]));
    ansicht.rerender(<GolfNeu startTisch="t1" onBack={() => {}} />);
    await durchatmen();
    expect(ueberschrift()).toBe('Gewonnen!');
    const zeilen = [...document.querySelectorAll('[data-golf-rang]')] as HTMLElement[];
    expect(zeilen.map((z) => z.getAttribute('data-golf-rang'))).toEqual(['0', '1']);
    expect(zeilen[0]).toHaveAttribute('data-sieger');
    // Die Summe ist die bestätigte des Servers.
    expect(zeilen[0]?.querySelector('td:nth-last-child(2)')).toHaveTextContent('3');
  });

  it('strittig: alle auf Platz 1, niemand gefeiert', async () => {
    const vorher = partie([1, 1]);
    tischStand = stand(null, vorher);
    const ansicht = render(<GolfNeu startTisch="t1" onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(document.querySelector('[data-attrappe-fertig]') as HTMLElement);
    await durchatmen();

    tischStand = stand({ schlaege: [0, 0], strittig: true }, vorher);
    ansicht.rerender(<GolfNeu startTisch="t1" onBack={() => {}} />);
    await durchatmen();
    expect(ueberschrift()).toBe('Platz 1 von 2');
    expect(screen.getByRole('alert')).toHaveTextContent(/strittig/);
    expect(document.querySelectorAll('[data-sieger]')).toHaveLength(0);
  });
});

describe('GolfNeu: „Noch einmal" mit dem gespielten Kurs', () => {
  it('gegen Bots: derselbe Weg mit dem Kurs der Partie, nicht mit der Menüwahl', async () => {
    tischStand = ohneTisch();
    const ansicht = render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    // Im Menü steht Burghof; gespielt wird (etwa nach einem Wechsel im Wartesaal) der Eisberg.
    expect(screen.getByRole('button', { name: 'Burghof' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    fireEvent.click(screen.getByRole('button', { name: 'Los' }));
    await durchatmen();
    expect(createTable.mock.calls[0]?.[0].config).toBe(BURGHOF.config);

    tischStand = stand(null, null);
    ansicht.rerender(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(document.querySelector('[data-attrappe-fertig]') as HTMLElement);
    await durchatmen();
    // Bestätigt — sonst wartete der Knopf erst auf die Meldung (Golf.nachmelden.test.tsx).
    tischStand = stand({ schlaege: [5, 4], strittig: false }, null);
    ansicht.rerender(<GolfNeu onBack={() => {}} />);
    await durchatmen();

    tischStand = ohneTisch();
    fireEvent.click(screen.getByRole('button', { name: 'Noch einmal' }));
    await durchatmen();
    expect(leaveTable).toHaveBeenCalledWith('t1');
    expect(createTable).toHaveBeenCalledTimes(2);
    expect(createTable.mock.calls[1]?.[0]).toMatchObject({ fillWithBots: true, rounds: 6 });
    expect(createTable.mock.calls[1]?.[0].config).toBe(EISBERG.config);
  });

  it('mit Freunden: zurück in den Einstieg, der gespielte Kurs vorgewählt', async () => {
    tischStand = ohneTisch();
    const ansicht = render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Mit Freunden' }));
    await durchatmen();

    tischStand = stand(null, null);
    ansicht.rerender(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(document.querySelector('[data-attrappe-fertig]') as HTMLElement);
    await durchatmen();
    // Bestätigt — sonst wartete der Knopf erst auf die Meldung (Golf.nachmelden.test.tsx).
    tischStand = stand({ schlaege: [5, 4], strittig: false }, null);
    ansicht.rerender(<GolfNeu onBack={() => {}} />);
    await durchatmen();

    tischStand = ohneTisch();
    fireEvent.click(screen.getByRole('button', { name: 'Noch einmal' }));
    await durchatmen();
    expect(createTable).toHaveBeenCalledTimes(1);
    expect(sucheStarten).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Eisberg' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Mit Freunden' })).toBeInTheDocument();
  });
});
