import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { GruppenAbruf, GruppenSicht } from '../api';
import { gruppeApi } from '../api';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe, uhrzeit } from './StartGruppe';

/*
 * Die Mitspielersuche steht im Spielen-Knopf unten (Robin, 07.12.2026), nicht
 * mehr als Balken auf der Bühne: Uhr zählt hoch, Tippen bricht ab, daneben
 * „Mit Bots“ statt des Wechselknopfs.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null }));

vi.mock('./echteGruppe', async (original) => {
  const echt = await original<typeof import('./echteGruppe')>();
  return {
    ...echt,
    useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: vi.fn() }),
  };
});

function gruppe(ich: string, suche: GruppenSicht['suche']): GruppenAbruf {
  return {
    gruppe: {
      id: 'g1',
      code: 'ABCD',
      fuehrt: 'k1',
      ich,
      mitglieder: [
        { id: 'k1', name: 'Eisvogel', bereit: true, online: true, emote: null, skin: null },
        { id: 'k2', name: 'Tom', bereit: true, online: true, emote: null, skin: null },
      ],
      modus: { spiel: 'doppelkopf', art: null, auffuellen: 'online' },
      tisch: null,
      suche,
    },
    einladungen: [],
    freunde: [],
    clan: null,
  };
}

function zeige(): void {
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  stand.abruf = null;
});

it('zeigt die Suche im Spielen-Knopf mit hochzählender Uhr, nicht oben auf der Bühne', () => {
  stand.abruf = gruppe('k1', { gameId: 'doppelkopf', restMs: 15000, suchende: 2 });
  zeige();
  const knopf = screen.getByRole('button', { name: 'Suche abbrechen' });
  expect(knopf.textContent).toContain('Suche 0:00');
  expect(knopf.textContent).toContain('Geschätzt ~30 s');
  expect(document.querySelector('.sg-suchbalken')).toBeNull();
  act(() => {
    vi.advanceTimersByTime(7000);
  });
  expect(screen.getByRole('timer').textContent).toBe('0:07');
  // Statt „Modus ändern“ steht daneben der Ausweg mit Bots.
  expect(screen.queryByRole('button', { name: 'Modus ändern' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Gegen Bots spielen' })).toBeTruthy();
});

it('Tippen auf den Knopf bricht die Suche ab', () => {
  stand.abruf = gruppe('k1', { gameId: 'doppelkopf', restMs: 15000, suchende: 2 });
  const abbrechen = vi.spyOn(gruppeApi, 'sucheAbbrechen').mockResolvedValue(undefined as never);
  zeige();
  fireEvent.click(screen.getByRole('button', { name: 'Suche abbrechen' }));
  expect(abbrechen).toHaveBeenCalledTimes(1);
});

it('wer nicht führt, sieht die Suche, kann sie aber weder abbrechen noch Bots wählen', () => {
  stand.abruf = gruppe('k2', { gameId: 'doppelkopf', restMs: 15000, suchende: 2 });
  zeige();
  const knopf = screen.getByRole('button', { name: 'Suche läuft' }) as HTMLButtonElement;
  expect(knopf.disabled).toBe(true);
  expect(knopf.textContent).not.toContain('Tippen zum Abbrechen');
  expect(screen.queryByRole('button', { name: 'Gegen Bots spielen' })).toBeNull();
});

it('schreibt die Laufzeit als m:ss', () => {
  expect(uhrzeit(0)).toBe('0:00');
  expect(uhrzeit(9)).toBe('0:09');
  expect(uhrzeit(72)).toBe('1:12');
});

it('der Gruppenchef sagt mit dem Start-Aufruf zu — auf die anderen wartet der Server (27.12.2026)', async () => {
  const abruf = gruppe('k1', null);
  const [chef, tom] = abruf.gruppe!.mitglieder;
  stand.abruf = { ...abruf, gruppe: { ...abruf.gruppe!, mitglieder: [{ ...chef!, bereit: false }, { ...tom!, bereit: false }] } };
  const start = vi.spyOn(gruppeApi, 'start').mockResolvedValue({ ...stand.abruf.gruppe!, tisch: null });
  zeige();
  const knopf = document.querySelector<HTMLButtonElement>('.sg-spielen')!;
  expect(knopf.textContent).toContain('Bereit?');
  await act(async () => { fireEvent.click(knopf); });
  expect(start).toHaveBeenCalledTimes(1);
});

it('wer zugesagt hat, nimmt mit demselben Knopf zurück', async () => {
  const abruf = gruppe('k1', null);
  const [chef, tom] = abruf.gruppe!.mitglieder;
  stand.abruf = { ...abruf, gruppe: { ...abruf.gruppe!, mitglieder: [chef!, { ...tom!, bereit: false }] } };
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(stand.abruf.gruppe!);
  const start = vi.spyOn(gruppeApi, 'start');
  zeige();
  const knopf = document.querySelector<HTMLButtonElement>('.sg-spielen')!;
  expect(knopf.textContent).toContain('Warte auf Tom');
  await act(async () => { fireEvent.click(knopf); });
  expect(bereit).toHaveBeenCalledWith(false);
  expect(start).not.toHaveBeenCalled();
});

it('eine neue Gruppe übernimmt die Wahl des Chefs statt der Golf-Vorgabe des Servers (Robin, 11.12.2026)', async () => {
  const me = probeKonto({ displayName: 'Eisvogel' });
  localStorage.setItem('brauweg.heimspiel.' + me.id, JSON.stringify({ spiel: 'doppelkopf' }));
  const roh = gruppe('k1', null);
  stand.abruf = { ...roh, gruppe: { ...roh.gruppe!, modus: { spiel: 'golf', art: null } } };
  const modus = vi.spyOn(gruppeApi, 'modus').mockResolvedValue(roh.gruppe! as never);
  render(<StartGruppe me={me} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  await act(async () => {});
  expect(modus).toHaveBeenCalledTimes(1);
  expect(modus.mock.calls[0]![0]).toBe('doppelkopf');
  localStorage.removeItem('brauweg.heimspiel.' + me.id);
});

it('eine schon gewählte Gruppe bleibt, wie sie ist', async () => {
  const me = probeKonto({ displayName: 'Eisvogel' });
  localStorage.setItem('brauweg.heimspiel.' + me.id, JSON.stringify({ spiel: 'skat' }));
  stand.abruf = gruppe('k1', null);
  const modus = vi.spyOn(gruppeApi, 'modus').mockResolvedValue(stand.abruf.gruppe! as never);
  render(<StartGruppe me={me} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  await act(async () => {});
  expect(modus).not.toHaveBeenCalled();
  localStorage.removeItem('brauweg.heimspiel.' + me.id);
});
