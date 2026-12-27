import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { tabro, type TabroPartie } from '@brauweg/game-tabro';

import { TabroBrett } from './Brett';
import type { TabroSicht, TabroZug } from './sicht';

afterEach(cleanup);

/** Das Brett mit der echten Sicht eines Sitzes, wie sie über die Leitung käme. */
function zeige(p: TabroPartie, sitz: number) {
  const onZug = vi.fn();
  render(
    <TabroBrett sicht={tabro.viewFor(p, sitz) as unknown as TabroSicht} zuege={tabro.legalActions(p, sitz) as TabroZug[]}
      frist={null} name={(s) => `Platz ${s}`} onZug={onZug} onEnde={() => undefined} />,
  );
  return onZug;
}
function imZug(): TabroPartie {
  let p = tabro.createParty({ config: {}, seats: 6, rounds: 1, seed: 7 });
  for (let i = 0; i < 2; i++) p = tabro.act(p, tabro.currentActor(p)!, { art: 'los' });
  return p;
}

it('der Erklärer sieht Karte, Erraten und Weiter', () => {
  const p = imZug();
  const onZug = zeige(p, p.erklaerer!);
  expect(screen.getAllByRole('listitem')).toHaveLength(5);
  fireEvent.click(screen.getByRole('button', { name: 'Erraten' }));
  expect(onZug).toHaveBeenCalledWith({ art: 'erraten', karte: 0 });
  expect(screen.queryByRole('button', { name: /Verboten/ })).toBeNull();
});

it('das zuhörende Team sieht die Karte und den Summer', () => {
  const p = imZug();
  const onZug = zeige(p, p.teams.findIndex((team) => team !== p.amTeam));
  expect(screen.getAllByRole('listitem')).toHaveLength(5);
  fireEvent.click(screen.getByRole('button', { name: /Verboten!/ }));
  expect(onZug).toHaveBeenCalledWith({ art: 'verboten', karte: 0 });
});

it('das ratende Team sieht weder Karte noch Knopf', () => {
  const p = imZug();
  const erklaerer = tabro.viewFor(p, p.erklaerer!).karte!;
  zeige(p, p.teams.findIndex((team, s) => team === p.amTeam && s !== p.erklaerer));
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(document.body.textContent).not.toContain(erklaerer.begriff);
});
