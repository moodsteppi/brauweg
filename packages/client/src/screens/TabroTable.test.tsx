import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { tabro, type TabroPartie } from '@brauweg/game-tabro';

const { useTable, spiele } = vi.hoisted(() => ({ useTable: vi.fn(), spiele: vi.fn() }));
vi.mock('../useTable', () => ({ useTable, useCountdown: () => null }));
vi.mock('../klang', () => ({ spiele }));

import { TabroTable } from './TabroTable';

/** Der Tisch, wie der Server ihn schickt; `finished` setzt die Plattform, nicht das Modul. */
function zeige(p: TabroPartie, finished: boolean, party: unknown = null) {
  const sitz = p.erklaerer ?? 0;
  useTable.mockReturnValue({
    connected: true, error: null, party, send: vi.fn(),
    table: { status: finished ? 'finished' : 'running', seats: [] },
    view: { finished, legalActions: tabro.legalActions(p, sitz), interludeDeadline: null, phaseDeadline: null, view: tabro.viewFor(p, sitz) },
  });
  const onLeave = vi.fn();
  render(<TabroTable tableId="probe" onLeave={onLeave} />);
  return onLeave;
}
/** Ein Zug mit einem Erratenen ist gespielt, der nächste steht bereit. */
function bereit(runden = 2): TabroPartie {
  let p = tabro.createParty({ config: {}, seats: 4, rounds: runden, seed: 7 });
  for (let i = 0; i < 2; i++) p = tabro.act(p, tabro.currentActor(p)!, { art: 'los' });
  return tabro.advanceInterlude!(tabro.act(p, p.erklaerer!, { art: 'erraten', karte: 0 }));
}

it('beendet der Server die Partie, weil jemand geht, steht ein Endbild mit Stand und Weg zur Lobby da', () => {
  const onLeave = zeige(bereit(), true, { trophies: [{ seat: 1, delta: 12 }, { seat: 2, delta: -7 }] });
  expect(screen.getByText('Jemand ist gegangen, die Partie ist beendet.')).toBeInTheDocument();
  expect([...document.querySelectorAll('.tab-stand b')].map((b) => b.textContent).sort()).toEqual(['0', '1']);
  // Der Server hat gebucht, also steht es da.
  expect(screen.getByText('+12 Trophäen')).toBeInTheDocument();
  expect(screen.getByText('−7 Trophäen')).toBeInTheDocument();
  expect(screen.queryByText('Unentschieden')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Los!' })).toBeNull();
  expect(screen.queryByText('Du erklärst')).toBeNull();
  expect(spiele).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zur Lobby' }));
  expect(onLeave).toHaveBeenCalledOnce();
});

it('läuft die Partie, ist „Los!" da; ist sie zu Ende gespielt, steht der Sieger da', () => {
  zeige(bereit(), false);
  expect(screen.getByRole('button', { name: 'Los!' })).toBeInTheDocument();
  let p = bereit(1);
  p = tabro.advanceInterlude!(tabro.act(p, p.erklaerer!, { art: 'los' }));
  expect(tabro.isFinished(p)).toBe(true);
  zeige(p, true);
  expect(screen.getByRole('heading', { name: /gewinnt!$/ })).toBeInTheDocument();
  expect(screen.queryByText(/Jemand ist gegangen/)).toBeNull();
});
