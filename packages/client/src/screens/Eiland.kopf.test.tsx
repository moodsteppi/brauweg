import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EilandSicht } from '../minispiele/eiland/sicht';

/*
 * Der Tisch von Eiland nach der Überarbeitung vom 06.12.2026: Spielerkopf wie
 * im Farbduell (Pinguin, eigener Name), Haken statt „ist dran", Fristring,
 * Zähler mit Zeichen, die Runde als blosse Zahl und gezeichnetes Gelände.
 */

vi.mock('../api', () => ({
  api: {
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
    aktiveSpieler: () => Promise.resolve({ aktiv: 2 }),
  },
  spielartenApi: { liste: () => Promise.resolve({ spielarten: [] }) },
}));

const tischStand: { current: unknown } = vi.hoisted(() => ({ current: null }));
vi.mock('../useTable', () => ({ useTable: () => tischStand.current }));

import { Eiland } from './Eiland';

function sicht(teil: Partial<EilandSicht> = {}): EilandSicht {
  const plaetze = 16;
  const gelaende = new Array<number | null>(plaetze).fill(0);
  gelaende[5] = 1; // Wasser
  gelaende[10] = 2; // Berg
  const besitzer = new Array<number | null>(plaetze).fill(null);
  besitzer[12] = 0;
  besitzer[3] = 1;
  return {
    ich: 0,
    spalten: 4,
    zeilen: 4,
    gelaende,
    ornament: new Array<number | null>(plaetze).fill(null),
    bauwerk: new Array<number | null>(plaetze).fill(null),
    besitzer,
    punkte: { 0: 7, 1: 5 },
    gesammelt: { 0: 2, 1: 0 },
    kontingent: { 0: 3, 1: 1 },
    bereit: { 0: false, 1: true },
    wahl: [],
    waehlbar: [8, 13],
    runde: 5,
    letzte: null,
    fertig: false,
    sieger: null,
    leftSeats: [],
    zuschauer: false,
    ...teil,
  };
}

function setzeTisch(s: EilandSicht, frist: number | null = null): void {
  tischStand.current = {
    view: { view: s, seat: 0, revision: 3, phaseDeadline: frist, turnDeadline: null },
    party: null,
    table: {
      status: 'running',
      seats: [
        { seat: 0, displayName: 'Niklas', avatarUrl: null, isBot: false, skin: 'skin-tom' },
        { seat: 1, displayName: null, avatarUrl: null, isBot: true, skin: null },
      ],
    },
    status: 'open',
    send: () => {},
  };
}

describe('Eiland am Tisch', () => {
  beforeEach(() => {
    tischStand.current = null;
  });

  it('zeigt Pinguine und den eigenen Namen statt „Du"', () => {
    setzeTisch(sicht());
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    expect(screen.getByText('Niklas')).toBeInTheDocument();
    expect(screen.queryByText('Du')).toBeNull();
    const bilder = [...container.querySelectorAll('.ei-avatar img')].map((b) => b.getAttribute('src'));
    expect(bilder).toHaveLength(2);
    expect(bilder[0]).toContain('/start/gruppe/portraits/');
    // Der Bot trägt nicht denselben Pinguin wie ich.
    expect(bilder[1]).not.toBe(bilder[0]);
  });

  it('fällt ohne Skin-Feld auf den Buchstaben des echten Namens zurück', () => {
    setzeTisch(sicht());
    (tischStand.current as { table: { seats: unknown[] } }).table.seats = [
      { seat: 0, displayName: 'Niklas', avatarUrl: null, isBot: false },
      { seat: 1, displayName: 'Robin', avatarUrl: null, isBot: false },
    ];
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    const buchstaben = [...container.querySelectorAll('.ei-avatar strong')].map((b) => b.textContent);
    expect(buchstaben).toEqual(['N', 'R']);
  });

  it('markiert, wer schon abgegeben hat, statt wer dran ist', () => {
    setzeTisch(sicht());
    render(<Eiland startTisch="t1" onBack={() => {}} />);
    expect(screen.getAllByRole('img', { name: 'hat abgegeben' })).toHaveLength(1);
    const haken = screen.getByRole('img', { name: 'hat abgegeben' });
    expect(haken.closest('.ei-spieler')).not.toHaveAttribute('data-eigen');
  });

  it('zeigt die Runde als blosse Zahl und die Zähler mit Zeichen', () => {
    setzeTisch(sicht());
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    const runde = container.querySelector('.ei-runde');
    expect(runde?.textContent).toBe('5');
    expect(runde).toHaveAttribute('aria-label', 'Runde 5');
    expect(screen.queryByText(/Runde$/)).toBeNull();
    expect(screen.getByLabelText('3 Felder je Runde').textContent).toBe('+3');
    expect(screen.getByLabelText('2 Häuser').textContent).toBe('2');
    expect(screen.queryByText(/\/Runde/)).toBeNull();
  });

  it('legt den Fristring nur um den, der noch plant', () => {
    setzeTisch(sicht(), Date.now() + 30_000);
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    const ringe = container.querySelectorAll('.ei-ring');
    expect(ringe).toHaveLength(1);
    expect(ringe[0]!.closest('.ei-spieler')).toHaveAttribute('data-eigen');
    expect(ringe[0]).not.toHaveAttribute('data-knapp');
  });

  it('färbt den Ring in den letzten Sekunden rot', () => {
    setzeTisch(sicht(), Date.now() + 4_000);
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    expect(container.querySelector('.ei-ring')).toHaveAttribute('data-knapp');
  });

  it('zeichnet Berg und Wasser, ohne Nebel', () => {
    setzeTisch(sicht());
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    expect(container.querySelectorAll('.ei-feld[data-art="berg"] .ei-gelaende')).toHaveLength(1);
    expect(container.querySelectorAll('.ei-feld[data-art="wasser"] .ei-gelaende')).toHaveLength(1);
    expect(container.querySelector('.ei-feld[data-art="nebel"]')).toBeNull();
  });
});
