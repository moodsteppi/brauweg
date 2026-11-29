import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Das ALTE Golf sieht „Golf neu" nicht (docs/GOLF-NEU-UMSETZUNG.md,
 * Abschnitt 3): Ohne den Schalter `?golf=neu` bleibt Golf, wie es ist.
 *
 * Der Server liefert alte und neue Kurse in EINER Liste von Spielarten. Der
 * alte Bildschirm blendet die neuen aus — und er darf auch dann nicht in
 * einem neuen Kurs suchen, wenn die gemerkte Wahl aus einer Sitzung MIT
 * Schalter stammt (beide Bildschirme teilen sich den Merkplatz).
 *
 * Eine eigene Datei: Die vorhandenen Prüfungen des alten Bildschirms
 * (Golf.lobby.test.tsx, Golf.neu.test.tsx …) bleiben unverändert.
 */

const { createTable, leaveTable, me, sucheStarten } = vi.hoisted(() => ({
  createTable: vi.fn(),
  leaveTable: vi.fn(),
  me: vi.fn(),
  sucheStarten: vi.fn(),
}));

const { spielartenListe } = vi.hoisted(() => ({
  spielartenListe: vi.fn(() => Promise.resolve({ spielarten: [] as unknown[] })),
}));

vi.mock('../api', () => ({
  api: {
    createTable,
    leaveTable,
    me,
    sucheStarten,
    sucheStand: () => new Promise(() => {}),
    sucheAbbrechen: () => Promise.resolve({ ok: true }),
  },
  spielartenApi: { liste: () => spielartenListe() },
}));

vi.mock('../useTable', () => ({
  useTable: () => ({
    view: null,
    party: null,
    table: null,
    status: 'connecting',
    send: () => {},
    sendTakt: () => {},
    reconnect: () => {},
    startNow: () => {},
    setSeatColor: () => {},
  }),
}));

import { Golf } from './Golf';

const ANFAENGER = { id: 'anfaengerrunde', runden: 6, config: { kurs: 'anfaengerrunde', variante: 'anfaengerrunde' } };
const EISZEIT = { id: 'eiszeit', runden: 8, config: { kurs: 'eiszeit', variante: 'eiszeit' } };
const BURGHOF = { id: 'burghof', runden: 6, config: { kurs: 'burghof', bahnsatz: 'neu', modus: 'fun', variante: 'burghof' } };
const EISBERG = { id: 'eisberg', runden: 6, config: { kurs: 'eisberg', bahnsatz: 'neu', modus: 'fun', variante: 'eisberg' } };

async function durchatmen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 4; i += 1) await Promise.resolve();
  });
}

beforeEach(() => {
  for (const f of [createTable, leaveTable, me, sucheStarten]) f.mockReset();
  createTable.mockResolvedValue({ id: 'neu-1', joinCode: null });
  me.mockResolvedValue({ id: 'konto-1', displayName: 'Ich' });
  sucheStarten.mockResolvedValue({ sucht: true, suchende: 1, restMs: 30_000, tischId: null });
  spielartenListe.mockReset().mockResolvedValue({ spielarten: [ANFAENGER, BURGHOF, EISZEIT, EISBERG] });
  localStorage.clear();
});

describe('Altes Golf ohne Schalter', () => {
  it('zeigt die neuen Kurse nicht', async () => {
    render(<Golf onBack={() => {}} />);
    await durchatmen();
    expect(screen.getByRole('button', { name: 'Anfängerrunde' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eiszeit' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Burghof' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Eisberg' })).toBeNull();
  });

  it('sucht nie in einem neuen Kurs — auch nicht mit einer gemerkten Wahl aus Golf neu', async () => {
    // So steht es im Browser, nachdem jemand mit Schalter den Burghof gewählt hat.
    localStorage.setItem('spielart.golf', 'burghof');
    render(<Golf onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: /^Quick-Play/ }));
    await durchatmen();
    expect(sucheStarten).toHaveBeenCalledTimes(1);
    // Die erste ALTE Spielart, nicht der gemerkte neue Kurs.
    expect(sucheStarten).toHaveBeenCalledWith('golf', ANFAENGER.config);
  });

  it('macht mit „Mit Freunden" keinen Tisch in einem neuen Kurs auf', async () => {
    localStorage.setItem('spielart.golf', 'eisberg');
    render(<Golf onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Mit Freunden' }));
    await durchatmen();
    expect(createTable.mock.calls[0]?.[0]).toMatchObject({ gameId: 'golf', rounds: 6, config: ANFAENGER.config });
  });

  it('behält eine gemerkte alte Wahl', async () => {
    localStorage.setItem('spielart.golf', 'eiszeit');
    render(<Golf onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: /^Quick-Play/ }));
    await durchatmen();
    expect(sucheStarten).toHaveBeenCalledWith('golf', EISZEIT.config);
  });
});
