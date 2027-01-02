import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { BroChessSicht, Farbe, SecretDameSicht } from '../minispiele/brochess/sicht';
import { BroChessTable } from './BroChessTable';

const { useTable } = vi.hoisted(() => ({ useTable: vi.fn() }));
vi.mock('../useTable', () => ({ useTable, useCountdown: () => null }));

/*
 * Wessen Uhr läuft, sagt `currentActor`: Solange beide ihre geheime Dame
 * wählen, steht `amZug` schon auf Weiß, am Server läuft aber nach dessen Wahl
 * die Uhr von Schwarz. Weiß sitzt hier auf Platz 1, damit Farbe und Sitz
 * nicht zufällig zusammenfallen.
 */

const WAHL: SecretDameSicht = {
  regel: 'A', wahlLaeuft: true, gewaehlt: { w: true, b: false }, meine: null,
  bekannt: { w: null, b: null }, ereignisse: [], meineZuege: [],
};

function zeige(currentActor: number | null, extra: Partial<BroChessSicht> = {}): void {
  const sicht: BroChessSicht = {
    zuschauer: false, fen: '', brett: Array.from({ length: 64 }, () => ''), amZug: 'w', meineFarbe: 'w', weissSitz: 1,
    schach: false, letzterZug: null, ende: null, verlauf: [], uhr: { restMs: [600_000, 600_000], bedenkzeitMs: 600_000, zuschlagMs: 0 },
    geschlagen: { w: [], b: [] }, vorsprung: 0, vorab: {}, secretDame: null, dreiSchach: null, chess960: null, huegel: null, nebel: null,
    ...extra,
  };
  useTable.mockReturnValue({
    connected: true, emotes: {}, send: vi.fn(),
    table: { status: 'running', seats: [{ seat: 0, displayName: 'Sina', accountId: 's' }, { seat: 1, displayName: 'Wim', accountId: 'w' }] },
    view: { view: sicht, currentActor, legalActions: [], turnDeadline: Date.now() + 120_000, leftSeats: [], botSeats: [], finished: false },
  });
  render(<BroChessTable tableId="probe" onLeave={() => {}} onShowProfile={() => {}} />);
}

/** Wer hervorgehoben ist und wessen Uhr herunterzählt (120 s statt der stehenden 10 min). */
function dran(): Farbe[] {
  return (['w', 'b'] as const).filter((farbe) => {
    const uhr = screen.getByRole('timer', { name: new RegExp(`^Uhr ${farbe === 'w' ? 'Wim' : 'Sina'}:`) });
    const laeuft = !uhr.getAttribute('aria-label')!.includes('10:00');
    const leiste = uhr.closest('[data-platz]')!;
    expect(/leisteDran/.test(leiste.className)).toBe(laeuft);
    return laeuft;
  });
}

afterEach(cleanup);

it('Geheime Dame: Hat Weiß gewählt, läuft die Uhr von Schwarz', () => {
  zeige(0, { secretDame: WAHL });
  expect(dran()).toEqual(['b']);
});

it('Geheime Dame: Solange Weiß noch wählt, läuft die Uhr von Weiß', () => {
  zeige(1, { secretDame: { ...WAHL, gewaehlt: { w: false, b: false } } });
  expect(dran()).toEqual(['w']);
});

it.each([
  ['Weiß am Zug', 1, 'w', {}],
  ['Schwarz am Zug', 0, 'b', { amZug: 'b' }],
  ['Zuschauer, Schwarz am Zug', 0, 'b', { amZug: 'b', zuschauer: true, meineFarbe: null }],
] as const)('gewöhnliche Partie: %s', (_, sitz, farbe, extra) => {
  zeige(sitz, extra);
  expect(dran()).toEqual([farbe]);
});

it('nach dem Ende läuft keine Uhr', () => {
  zeige(null, { ende: { ausgang: 'matt', sieger: 1 } });
  expect(dran()).toEqual([]);
});
