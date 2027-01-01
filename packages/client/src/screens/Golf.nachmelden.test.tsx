import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Das Ergebnis wird nachgemeldet, bis es in der Sicht steht
 * (minispiele/golf/ergebnismeldung.ts) — an BEIDEN Golf-Bildschirmen.
 *
 * `send` ist hier eine Attrappe, die alles verschluckt: genau der Fall der
 * toten Leitung, die noch als offen gilt. Jede Probe sieht zuerst, DASS
 * nachgemeldet wird, und erst dann, dass es aufhört — sonst bliebe sie auch
 * ohne das Nachmelden grün.
 */

const { createTable } = vi.hoisted(() => ({ createTable: vi.fn() }));

vi.mock('../api', () => ({
  api: {
    createTable,
    leaveTable: () => Promise.resolve({ ok: true }),
    me: () => Promise.resolve({ id: 'konto-0', displayName: 'Ich' }),
    sucheStarten: () => new Promise(() => {}),
    sucheStand: () => new Promise(() => {}),
    sucheAbbrechen: () => Promise.resolve({ ok: true }),
    tableRules: () => Promise.resolve({ config: { kurs: 'eisberg', bahnsatz: 'neu', variante: 'eisberg' } }),
    tischMitCode: () => new Promise(() => {}),
  },
  spielartenApi: {
    liste: () =>
      Promise.resolve({
        spielarten: [
          { id: 'eisberg', runden: 1, config: { kurs: 'eisberg', bahnsatz: 'neu', variante: 'eisberg' } },
          { id: 'anfaengerrunde', runden: 1, config: { kurs: 'anfaengerrunde', variante: 'anfaengerrunde' } },
        ],
      }),
  },
}));

/** Was `useTable` je Tisch liefert; ohne Eintrag: noch keine Nachricht. */
let tische: Record<string, unknown> = {};
const OHNE = { view: null, party: null, table: null, status: 'connecting', send: () => {}, sendTakt: () => {}, reconnect: () => {} };
vi.mock('../useTable', () => ({
  useTable: (id: string | null, _spiel: unknown, _takt: unknown, beiSicht: (m: unknown) => void) => {
    const stand = (id === null ? OHNE : (tische[id] ?? OHNE)) as { view: unknown };
    if (stand.view) beiSicht(stand.view);
    return stand;
  },
}));

/* Ein Kern, der schon am Ende steht: Beide Partien melden sich sofort fertig. */
async function endzustand(): Promise<{ ende: Partiezustand; karten: Karte[] }> {
  const { neuePartie, starteLoch } = await import('../minispiele/golf/physik');
  const karten = [(await import('../minispiele/golf/karten')).KARTEN[0]!];
  const ende = neuePartie({ saat: 1, sitze: 2, botSitze: [1], loecher: 1, karten });
  starteLoch(ende, 0, 0, karten);
  ende.fertig = true;
  ende.ergebnis = [[5, 4]];
  ende.eingelochtJeLoch = [[true, true]];
  return { ende, karten };
}
vi.mock('../minispiele/golf/netz', async () => {
  const { ende, karten } = await endzustand();
  return {
    Golfnetz: class {
      kern = { takt: 0, zustand: () => ende, rechneBis: () => {} };
      karten = karten;
      taktJetzt = () => 0;
      nimmSicht = () => {};
      herzschlag = () => {};
      abgewiesen = () => {};
    },
  };
});
vi.mock('../minispiele/golf/zeichnen', () => ({
  Zeichner: class {
    setzeFarben(): void {}
    nimmEffekte(): void {}
    zeichne(): void {}
  },
}));
vi.mock('../minispiele/golf/neu/Partie', async () => {
  const { useEffect } = await import('react');
  const { ende } = await endzustand();
  return {
    Partie: ({ onFertig }: { onFertig: (z: unknown) => void }) => {
      useEffect(() => onFertig(ende), []);
      return null;
    },
  };
});

import type { Karte } from '../minispiele/golf/karte';
import type { Partiezustand } from '../minispiele/golf/physik';
import { NACHMELDE_MS } from '../minispiele/golf/ergebnismeldung';
import { KARTEN } from '../minispiele/golf/karten';
import { Golf } from './Golf';
import { GolfNeu } from './GolfNeu';

const SITZE = [0, 1].map((seat) => ({ seat, displayName: `S${seat}`, accountId: `konto-${seat}`, isBot: seat === 1, avatarUrl: null, farbe: null }));
const MELDUNG = { schlaege: [5, 4], pruef: 'x' };

function tisch(send: (a: unknown) => void, bahn: string, teil: object = {}, status = 'open'): unknown {
  return {
    ...OHNE,
    view: {
      seat: 0,
      view: {
        saat: 1, sitze: 2, loecher: 1, bahnen: [bahn], botSitze: [1], zuege: [], abIndex: 0,
        ausstiege: [], meldungen: {}, ausgang: null, taktMs: 50, vorlauf: 4, botStufe: 'standard', ...teil,
      },
    },
    table: { seats: SITZE, status: 'running', rounds: 1, regelstand: 'r1' },
    status,
    send,
    startNow: () => {},
    setSeatColor: () => {},
    setRules: () => {},
  };
}

async function warte(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  tische = {};
  createTable.mockReset();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  { name: 'GolfNeu', Bildschirm: GolfNeu, bahn: 'neu-eisberg-1-eisscholle' },
  { name: 'Golf (alt)', Bildschirm: Golf, bahn: KARTEN[0]!.id },
])('$name: Ergebnis nachmelden', ({ Bildschirm, bahn }) => {
  async function beginne(): Promise<{ send: ReturnType<typeof vi.fn>; zeige: (teil?: object, status?: string) => Promise<void> }> {
    const send = vi.fn();
    tische.t1 = tisch(send, bahn);
    const ansicht = render(<Bildschirm startTisch="t1" onBack={() => {}} />);
    await warte(500);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({ art: 'ergebnis', schlaege: [5, 4], jeLoch: [[5, 4]] });
    const zeige = async (teil: object = {}, status = 'open'): Promise<void> => {
      tische.t1 = tisch(send, bahn, teil, status);
      ansicht.rerender(<Bildschirm startTisch="t1" onBack={() => {}} />);
      await warte(0);
    };
    return { send, zeige };
  }

  it('Meldung verloren: nach dem Wiederverbinden geht mit der neuen Sicht dieselbe noch einmal hinaus', async () => {
    const { send, zeige } = await beginne();
    await zeige({}, 'reconnecting');
    await warte(20_000);
    // Ohne Leitung nichts: Jedes `send` risse den nächsten Verbindungsversuch vor.
    expect(send).toHaveBeenCalledTimes(1);
    await zeige();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
  });

  it('ohne neue Sicht höchstens alle paar Sekunden, und nicht je Sicht', async () => {
    const { send, zeige } = await beginne();
    for (let i = 0; i < 5; i += 1) await zeige();
    expect(send).toHaveBeenCalledTimes(1);
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['die eigene Meldung in der Sicht steht', { meldungen: { 0: MELDUNG } }],
    ['der Ausgang steht', { ausgang: { schlaege: [5, 4], strittig: false } }],
    ['der eigene Sitz als ausgestiegen gilt', { ausstiege: [{ sitz: 0, abZug: 0 }] }],
  ])('hört auf, sobald %s', async (_was, teil) => {
    const { send, zeige } = await beginne();
    // Die Meldung eines anderen zählt nicht als die eigene.
    await zeige({ meldungen: { 1: MELDUNG } });
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    await zeige(teil);
    await warte(NACHMELDE_MS * 5);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('verlassen: danach geht nichts mehr hinaus', async () => {
    const send = vi.fn();
    tische.t1 = tisch(send, bahn);
    const ansicht = render(<Bildschirm startTisch="t1" onBack={() => {}} />);
    await warte(500 + NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    ansicht.unmount();
    await warte(NACHMELDE_MS * 5);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('GolfNeu: Tischwechsel über „Noch einmal"', () => {
  it('an den neuen Tisch geht nichts vom alten', async () => {
    const bahn = 'neu-eisberg-1-eisscholle';
    const alt = vi.fn();
    const neu = vi.fn();
    createTable.mockResolvedValueOnce({ id: 't1' }).mockResolvedValueOnce({ id: 't2' });
    const ansicht = render(<GolfNeu onBack={() => {}} />);
    await warte(0);
    fireEvent.click(ansicht.getByRole('button', { name: 'Gegen Bots' }));
    fireEvent.click(ansicht.getByRole('button', { name: 'Los' }));
    await warte(0);
    // Erst der Tisch, dann seine Sicht — wie in echt: Der Tischwechsel räumt
    // den Abschluss ab, auch einen, der im selben Zeichnen schon da wäre.
    tische.t1 = tisch(alt, bahn);
    ansicht.rerender(<GolfNeu onBack={() => {}} />);
    await warte(0);
    await warte(NACHMELDE_MS);
    expect(alt).toHaveBeenCalledTimes(2);

    // Der neue Tisch läuft, seine Partie ist nicht zu Ende (unbekannte Bahn: kein Kern).
    tische.t2 = tisch(neu, 'gibt-es-nicht');
    fireEvent.click(ansicht.getByRole('button', { name: 'Noch einmal' }));
    await warte(0);
    await warte(NACHMELDE_MS * 5);
    expect(createTable).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[data-golf-bahnen-fehlen]')).not.toBeNull();
    expect(alt).toHaveBeenCalledTimes(2);
    expect(neu).not.toHaveBeenCalled();
  });
});
