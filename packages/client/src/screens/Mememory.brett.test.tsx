import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Das Brett nach der Ueberarbeitung vom 06.12.2026: Ohne Gurt gibt es keinen
 * Reaktionsknopf mehr (vorher sprang ein Emoji ein), mit Gurt einen je Meme;
 * vor dem ersten Zug des Gegners steht kurz „<Name> beginnt"; an der Ecke
 * des Bots steht sein Name und kein Stufenschild.
 */

const { sammlung } = vi.hoisted(() => ({ sammlung: vi.fn() }));

vi.mock('../api', () => ({
  api: {
    aktiveSpieler: () => Promise.resolve({ aktiv: 1 }),
    mememoryMotive: () => Promise.resolve({ grund: [], hochgeladen: [], namen: {} }),
    mememorySammlung: sammlung,
    mememoryGesehen: () => Promise.resolve({ neu: 0, gesamt: 0 }),
    mememoryOffen: () => Promise.resolve({ offen: 0 }),
    defaults: () => Promise.resolve({ config: {}, protocolVersion: 1, seatCounts: [2], rounds: {} }),
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
  },
}));

const SICHT = {
  spalten: 2,
  zeilen: 2,
  motive: ['frosch', 'katze'],
  feld: [null, null, null, null],
  besitzer: [null, null, null, null],
  offen: [],
  punkte: { 0: 0, 1: 0 },
  namen: {},
  dran: 1,
  pause: null,
  merkzeitMs: 1800,
  vorrat: 0,
  mischung: 0,
  fertig: false,
  sieger: null,
  leftSeats: [],
  zuschauer: false,
  stufen: { 1: 'schwer' },
};

vi.mock('../useTable', () => ({
  useTable: () => ({
    view: { view: SICHT, seat: 0 },
    party: null,
    table: {
      status: 'running',
      seats: [
        { seat: 0, accountId: 'ich', displayName: 'Niklas', isBot: false },
        { seat: 1, accountId: null, displayName: 'kartenhai', isBot: true },
      ],
    },
    status: 'open',
    send: () => {},
    sendeReaktion: () => {},
    leave: () => Promise.resolve(),
  }),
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

async function durchatmen(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('Mememory-Brett', () => {
  beforeEach(() => {
    sammlung.mockReset();
  });
  afterEach(() => cleanup());

  it('zeigt bei leerem Gurt keinen Reaktionsknopf', async () => {
    sammlung.mockResolvedValue({ gesammelt: [], gurt: [], gesperrt: [], zufall: false, hoechstens: 3 });
    render(<Mememory startTisch="t1" onBack={() => {}} />);
    await durchatmen();
    expect(document.querySelector('.mm-reaktionsleiste')).toBeNull();
    expect(document.querySelector('.mm-reaktion')).toBeNull();
  });

  it('zeigt mit Gurt je Meme einen Knopf, auch direkt am Tisch', async () => {
    sammlung.mockResolvedValue({ gesammelt: [{ kennung: 'frosch', platz: 1, gesperrt: false }], gurt: ['frosch'], gesperrt: [false], zufall: false, hoechstens: 3 });
    render(<Mememory startTisch="t1" onBack={() => {}} />);
    await durchatmen();
    expect(document.querySelectorAll('.mm-reaktion-motiv')).toHaveLength(1);
  });

  it('nennt den Bot beim Namen, ohne Stufe, und sagt, wer beginnt', async () => {
    sammlung.mockResolvedValue({ gesammelt: [], gurt: [], gesperrt: [], zufall: false, hoechstens: 3 });
    render(<Mememory startTisch="t1" onBack={() => {}} />);
    await durchatmen();
    expect(screen.getByText('kartenhai beginnt')).toBeInTheDocument();
    expect(screen.queryByText('Schwer')).not.toBeInTheDocument();
    expect(screen.queryByText('KI')).not.toBeInTheDocument();
  });
});
