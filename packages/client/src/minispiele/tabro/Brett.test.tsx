import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { tabro, type TabroPartie } from '@brauweg/game-tabro';

import { TabroBrett, TIPPSPERRE_MS } from './Brett';
import type { TabroSicht, TabroZug } from './sicht';

afterEach(() => { cleanup(); vi.useRealTimers(); });

/** Das Brett mit der echten Sicht eines Sitzes, wie sie über die Leitung käme. */
function zeige(p: TabroPartie, sitz: number) {
  const onZug = vi.fn();
  render(brett(p, sitz, onZug));
  return onZug;
}
const brett = (p: TabroPartie, sitz: number, onZug: (zug: TabroZug) => void, zuege = tabro.legalActions(p, sitz) as TabroZug[]) => (
  <TabroBrett sicht={tabro.viewFor(p, sitz) as unknown as TabroSicht} zuege={zuege}
    frist={null} name={(s) => `Platz ${s}`} onZug={onZug} onEnde={() => undefined} />
);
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

it.each([['Erraten', 'erraten'], [/^Weiter/, 'weiter'], [/Verboten!/, 'verboten']] as const)('nach einer neuen Karte ist „%s" kurz gesperrt: ein zweiter Tipp trifft sie nicht', (name, art) => {
  vi.useFakeTimers();
  const p = imZug();
  const sitz = art === 'verboten' ? p.teams.findIndex((team) => team !== p.amTeam) : p.erklaerer!;
  const onZug = vi.fn();
  const { rerender } = render(brett(p, sitz, onZug));
  const knopf = (): HTMLElement => screen.getByRole('button', { name });
  knopf().focus();
  fireEvent.click(knopf()); // gleich nach dem ersten Zeichnen geht es
  expect(onZug).toHaveBeenCalledTimes(1);

  const danach = tabro.act(p, sitz, { art, karte: 0 });
  rerender(brett(danach, sitz, onZug));
  expect(knopf()).toHaveAttribute('aria-disabled', 'true');
  expect(knopf()).toHaveFocus(); // sonst führt das nächste A am Controller aus dem Tisch
  fireEvent.click(knopf());
  act(() => { vi.advanceTimersByTime(TIPPSPERRE_MS - 100); });
  // Ein neuer Funk mit derselben Karte verlängert die Sperre nicht.
  rerender(brett(danach, sitz, onZug));
  fireEvent.click(knopf());
  expect(onZug).toHaveBeenCalledTimes(1);

  act(() => { vi.advanceTimersByTime(100); });
  expect(knopf()).not.toHaveAttribute('aria-disabled');
  fireEvent.click(knopf());
  expect(onZug).toHaveBeenLastCalledWith({ art, karte: 1 });
});

it('auch ein Phasenwechsel sperrt: „Los!" liegt dort, wo eben „Erraten" lag', () => {
  vi.useFakeTimers();
  const p = imZug();
  const bereit = tabro.advanceInterlude!(p);
  const sitz = bereit.erklaerer!;
  const onZug = vi.fn();
  const { rerender } = render(brett(p, sitz, onZug));
  rerender(brett(bereit, sitz, onZug));
  for (const name of ['Los!', 'Jemand anders soll erklären']) fireEvent.click(screen.getByRole('button', { name }));
  expect(onZug).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(TIPPSPERRE_MS); });
  fireEvent.click(screen.getByRole('button', { name: 'Los!' }));
  expect(onZug).toHaveBeenCalledExactlyOnceWith({ art: 'los' });
});

it('„Jemand anders soll erklären" steht nur da, wenn der Server es erlaubt', () => {
  const p = tabro.advanceInterlude!(imZug());
  const { rerender } = render(brett(p, p.erklaerer!, vi.fn(), [{ art: 'los' }, { art: 'auslassen' }]));
  expect(screen.getByRole('button', { name: 'Jemand anders soll erklären' })).not.toHaveAttribute('aria-disabled');
  rerender(brett(p, p.erklaerer!, vi.fn(), [{ art: 'los' }]));
  expect(screen.getByRole('button', { name: 'Los!' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Jemand anders soll erklären' })).toBeNull();
});

it.each([[true], [false]])('„Zurück zur Lobby" ist kurz gesperrt (abgebrochen: %s)', (abgebrochen) => {
  vi.useFakeTimers();
  const onEnde = vi.fn();
  const sicht = tabro.viewFor(imZug(), 0) as unknown as TabroSicht;
  const zeichne = (v: TabroSicht, ab: boolean) => (
    <TabroBrett sicht={v} zuege={[]} frist={null} abgebrochen={ab} name={(s) => `Platz ${s}`} onZug={vi.fn()} onEnde={onEnde} />
  );
  const { rerender } = render(zeichne(sicht, false));
  rerender(abgebrochen ? zeichne(sicht, true) : zeichne({ ...sicht, phase: 'ende', karte: null, fertig: true, sieger: 0 }, false));
  const knopf = screen.getByRole('button', { name: 'Zurück zur Lobby' });
  expect(knopf).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(knopf);
  expect(onEnde).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(TIPPSPERRE_MS); });
  fireEvent.click(knopf);
  expect(onEnde).toHaveBeenCalledOnce();
});
