import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Bahnrekord } from '../Bahnrekord';
import { sitzNamen } from './helfer';
import { Scorekarte } from './Scorekarte';
import { beispielFarben, beispielPause, beispielSitze } from './testdaten';

/*
 * Die Scorekarte zwischen zwei Löchern. Geprüft wird, was auf der Tafel
 * steht — und dass sie die Reihenfolge der SITZE zeigt und keine eigene
 * Rangfolge bildet: Wer führt, sagt erst die Endtafel aus dem Kern.
 */

function karte(anzahl: number, teile: Parameters<typeof beispielPause>[1] = {}, mehr: { onReplay?: () => void; rekord?: React.ReactNode } = {}) {
  return render(
    <Scorekarte
      anzeige={beispielPause(anzahl, teile)}
      namen={sitzNamen(beispielSitze(anzahl), anzahl)}
      farben={beispielFarben(anzahl)}
      eigenerSitz={0}
      onReplay={mehr.onReplay}
      rekord={mehr.rekord}
    />,
  );
}

describe('Scorekarte', () => {
  it('nennt Loch, Bahn und Par im Kopf', () => {
    karte(4);
    expect(screen.getByRole('heading', { name: 'Loch 3' })).toBeInTheDocument();
    expect(screen.getByText('Die Zugbrücke · Par 3')).toBeInTheDocument();
  });

  it('je Sitz eine Zeile mit Schlägen, Namen des Ergebnisses und Summe — in Sitzfolge', () => {
    const { container } = karte(4);
    const zeilen = [...container.querySelectorAll('[data-golf-scorezeile]')] as HTMLElement[];
    expect(zeilen.map((z) => z.getAttribute('data-golf-scorezeile'))).toEqual(['0', '1', '2', '3']);

    // Sitz 0: 2 auf Par 3 ist ein Birdie; die Summe steht daneben.
    expect(zeilen[0]).toHaveAttribute('data-ich');
    expect(zeilen[0]).toHaveTextContent('Robin');
    expect(zeilen[0]!.querySelector('b')).toHaveTextContent('2');
    expect(zeilen[0]).toHaveTextContent('Birdie');
    expect(zeilen[0]!.querySelector('strong')).toHaveTextContent('11');

    // Par, Hole-in-one und „nicht eingelocht" kommen aus par.ts, nicht aus einer Rechnung hier.
    expect(zeilen[1]).toHaveTextContent('Par');
    expect(zeilen[2]).toHaveTextContent('Hole-in-one');
    expect(zeilen[3]).toHaveTextContent('nicht eingelocht');
    expect(zeilen[3]).not.toHaveTextContent('Bogey');
  });

  it('sortiert nicht nach Stand: Der mit der kleinsten Summe steht nicht oben', () => {
    const { container } = karte(4);
    const summen = [...container.querySelectorAll('[data-golf-scorezeile] > strong')].map((s) => Number(s.textContent));
    // Beispieldaten: 11, 14, 9, 17 — Sitz 2 führt und steht trotzdem an dritter Stelle.
    expect(summen).toEqual([11, 14, 9, 17]);
  });

  it('zeigt acht Zeilen und blendet Ausgestiegene ab', () => {
    const { container } = karte(8, { dabei: [true, true, true, true, true, true, false, true] });
    expect(container.querySelectorAll('[data-golf-scorezeile]')).toHaveLength(8);
    expect(container.querySelector('[data-golf-scorezeile="6"]')).toHaveAttribute('data-weg');
  });

  it('kündigt das nächste Loch an — mit Restzeit und Loch-Effekt', () => {
    const { container } = karte(4);
    expect(screen.getByText('Loch 4 beginnt … 4')).toBeInTheDocument();
    const effekt = container.querySelector('[data-golf-naechster-effekt]');
    expect(effekt).toHaveAttribute('data-golf-naechster-effekt', 'wind');
    expect(effekt).toHaveTextContent('Nächstes Loch: Wind');
  });

  it('sagt nach dem letzten Loch das Ergebnis an statt eines nächsten Lochs', () => {
    const { container } = karte(4, { loch: 5, loecher: 6, naechsterEffekt: '' });
    expect(screen.getByText('Gleich das Ergebnis …')).toBeInTheDocument();
    expect(container.querySelector('[data-golf-naechster-effekt]')).toBeNull();
  });

  it('der Replay-Knopf steht nur, wenn es etwas nachzurechnen gibt', () => {
    const onReplay = vi.fn();
    const { unmount } = karte(4, {}, { onReplay });
    fireEvent.click(screen.getByRole('button', { name: 'Nochmal ansehen' }));
    expect(onReplay).toHaveBeenCalledTimes(1);
    unmount();
    karte(4);
    expect(screen.queryByRole('button', { name: 'Nochmal ansehen' })).toBeNull();
  });

  it('trägt den Bahnrekord — das vorhandene Bauteil, auf der Tafel eingehängt', () => {
    karte(
      4,
      {},
      {
        rekord: <Bahnrekord stand={{ rekord: { wert: 3, name: 'Anna', du: false }, eigenes: 4 }} schlaege={2} zaehlt />,
      },
    );
    expect(screen.getByText('3 (Anna)')).toBeInTheDocument();
    expect(screen.getByText('Neuer Bahnrekord!')).toBeInTheDocument();
  });
});
