import { act, fireEvent, render, screen } from '@testing-library/react';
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
    angreifbar: [7],
    verstaerkbar: [12],
    preis: Array.from({ length: plaetze }, (_, p) => (p === 8 || p === 13 ? 1 : p === 7 || p === 12 ? 2 : 0)),
    flussRichtungen: new Array<number>(plaetze).fill(0),
    stufe: besitzer.map((b) => (b === null ? 0 : 1)),
    umkaempft: new Array<boolean>(plaetze).fill(false),
    bruecke: new Array<boolean>(plaetze).fill(false),
    bau: new Array<number | null>(plaetze).fill(null),
    kette: {},
    autoEnde: null,
    autoEndeNeutral: null,
    runde: 5,
    letzte: null,
    fertig: false,
    sieger: null,
    leftSeats: [],
    zuschauer: false,
    ...teil,
  };
}

const gesendet = vi.hoisted(() => ({ aktionen: [] as unknown[] }));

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
    send: (aktion: unknown) => gesendet.aktionen.push(aktion),
  };
}

describe('Eiland am Tisch', () => {
  beforeEach(() => {
    tischStand.current = null;
    gesendet.aktionen = [];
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

/*
 * Das Gebote-Modell (06.12.2026): Jeder Tipp legt eine Kachel, die Punkte
 * zeigen gegen den Preis, abgeschickt wird eine Multimenge. Stufe 2,
 * umkaempfte Felder und das neutrale Grau am Ende kommen aus der Sicht.
 */
describe('Eiland — Gebote auf der Karte', () => {
  beforeEach(() => {
    tischStand.current = null;
    gesendet.aktionen = [];
  });

  const feld = (container: HTMLElement, platz: number): HTMLElement =>
    // 4 x 4, Sitz 0: Anzeigeindex = Platz.
    container.querySelectorAll<HTMLElement>('.ei-feld')[platz]!;

  it('legt mit jedem Tipp eine Kachel und schickt die Multimenge ab', () => {
    setzeTisch(sicht());
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    // Tastaturklick (detail 0) — derselbe Weg wie ein Tipp.
    fireEvent.click(feld(container, 7));
    fireEvent.click(feld(container, 7));
    fireEvent.click(feld(container, 8));
    expect(feld(container, 7)).toHaveAttribute('data-gewaehlt');
    expect(feld(container, 7).querySelectorAll('.ei-punkt:not([data-hohl])')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('0');
    fireEvent.click(screen.getByRole('button', { name: 'Abgeben' }));
    expect(gesendet.aktionen).toEqual([{ typ: 'plan', felder: [7, 7, 8], runde: 5 }]);
  });

  it('zeigt hohl, was zum Preis noch fehlt', () => {
    setzeTisch(sicht());
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    fireEvent.click(feld(container, 7));
    expect(feld(container, 7).querySelectorAll('.ei-punkt')).toHaveLength(2);
    expect(feld(container, 7).querySelectorAll('.ei-punkt[data-hohl]')).toHaveLength(1);
  });

  it('nimmt nichts auf Felder, die kein Ziel sind, und räumt bei vollem Zettel ab', () => {
    setzeTisch(sicht());
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    fireEvent.click(feld(container, 0));
    expect(feld(container, 0)).not.toHaveAttribute('data-gewaehlt');
    for (let i = 0; i < 3; i++) fireEvent.click(feld(container, 13));
    fireEvent.click(feld(container, 13));
    expect(feld(container, 13)).not.toHaveAttribute('data-gewaehlt');
  });

  it('hebt den Rand hervor, nicht das eigene Land', () => {
    setzeTisch(sicht());
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    expect(feld(container, 8)).toHaveAttribute('data-waehlbar');
    expect(feld(container, 7)).toHaveAttribute('data-waehlbar');
    expect(feld(container, 12)).not.toHaveAttribute('data-waehlbar');
  });

  it('zeigt Stufe 2 befestigt und umkämpfte Felder halb und halb', () => {
    const s = sicht();
    s.stufe[12] = 2;
    s.umkaempft[9] = true;
    setzeTisch(s);
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    expect(feld(container, 12)).toHaveAttribute('data-stufe', '2');
    expect(feld(container, 12).querySelector('.ei-befestigung')).not.toBeNull();
    expect(feld(container, 12)).toHaveAccessibleName(/befestigt/);
    expect(feld(container, 9)).toHaveAttribute('data-umkaempft');
    expect(feld(container, 9).style.backgroundImage).toContain('linear-gradient');
  });

  it('spielt eine neue Auflösung vor: erst der alte Stand, dann das Ergebnis', () => {
    vi.useFakeTimers();
    try {
      setzeTisch(sicht());
      const { container, rerender } = render(<Eiland startTisch="t1" onBack={() => {}} />);
      const nachher = sicht({ runde: 6 });
      nachher.besitzer[7] = 0;
      nachher.letzte = {
        runde: 5,
        felder: [
          {
            platz: 7,
            gebote: { 0: 3, 1: 1 },
            ergebnis: 'erobert',
            vorher: { besitzer: 1, stufe: 1, umkaempft: false },
            nachher: { besitzer: 0, stufe: 1, umkaempft: false },
            kettenbruch: [],
          },
        ],
        kaempfe: [],
        reserve: {},
        genommen: {},
        verfallen: {},
        ornamente: {},
      };
      setzeTisch(nachher);
      rerender(<Eiland startTisch="t1" onBack={() => {}} />);
      expect(feld(container, 7)).toHaveAttribute('data-fremd');
      expect(feld(container, 7)).toHaveAttribute('data-ringen');
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(feld(container, 7)).toHaveAttribute('data-eigen');
      expect(feld(container, 7)).toHaveAttribute('data-ergebnis', 'erobert');
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(feld(container, 7)).not.toHaveAttribute('data-ergebnis');
    } finally {
      vi.useRealTimers();
    }
  });

  it('färbt am Ende, was niemandem gehört, neutral', () => {
    setzeTisch(sicht({ fertig: true, sieger: 0, autoEnde: [], autoEndeNeutral: [9] }));
    const { container } = render(<Eiland startTisch="t1" onBack={() => {}} />);
    expect(feld(container, 9)).toHaveAttribute('data-neutral');
  });
});
