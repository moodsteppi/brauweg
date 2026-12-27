import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { GruppenAbruf, GruppenSicht } from '../api';
import { api, gruppeApi, spielartenApi } from '../api';
import type { CupStand } from '../cup/sicht';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';

/* Vom Cup-Reiter in die Lobby (Vorwahl) und das Boost-Zeichen am gewählten Spiel (Tom, 27.12.2026). */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null }));
vi.mock('./echteGruppe', async (original) => ({
  ...(await original<typeof import('./echteGruppe')>()),
  useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: (a: GruppenAbruf) => { stand.abruf = a; } }),
}));

function sicht(spiel: string, ich = 'k1'): GruppenSicht {
  return {
    id: 'g1', code: 'ABCD', fuehrt: 'k1', ich,
    mitglieder: [
      { id: 'k1', name: 'Eisvogel', bereit: true, online: true, emote: null, skin: null },
      { id: 'k2', name: 'Tom', bereit: true, online: true, emote: null, skin: null },
    ],
    modus: { spiel, art: 'klar' }, tisch: null, suche: null,
  } as GruppenSicht;
}
const setze = (g: GruppenSicht): void => { stand.abruf = { gruppe: g, einladungen: [], freunde: [], clan: null }; };

const CUP = {
  phase: 'laeuft',
  heute: '2027-01-03',
  plan: [
    { tag: '2027-01-02', heute: false, boosts: [{ spiel: 'golf', faktor: 2 }] },
    { tag: '2027-01-03', heute: true, boosts: [{ spiel: 'skat', faktor: 2 }, { spiel: 'maumau', faktor: 1.5 }] },
  ],
} as unknown as CupStand;

const seite = (vorwahl: string | null, onPick = vi.fn(), onVorwahlDa = vi.fn()): React.JSX.Element => (
  <StartGruppe me={probeKonto({ displayName: 'Eisvogel', cup: true })} onPick={onPick} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} vorwahl={vorwahl} onVorwahlDa={onVorwahlDa} />
);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-03T12:00:00Z'), toFake: ['Date'] });
  vi.spyOn(api, 'games').mockRejectedValue(new Error('offline'));
  vi.spyOn(spielartenApi, 'liste').mockResolvedValue({ spielarten: [{ id: 'standard', config: {} }] } as never);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  stand.abruf = null;
});

it('stellt das Spiel aus dem Cup für die Gruppe ein, mit Online-Suche und ohne zu starten', async () => {
  vi.spyOn(api, 'cup').mockResolvedValue(CUP);
  setze(sicht('golf'));
  const modus = vi.spyOn(gruppeApi, 'modus').mockResolvedValue(sicht('skat'));
  const start = vi.spyOn(gruppeApi, 'start');
  const onPick = vi.fn();
  const da = vi.fn();
  render(seite('skat', onPick, da));
  await waitFor(() => expect(modus).toHaveBeenCalledTimes(1));
  expect(modus.mock.calls[0]!.slice(0, 1)).toEqual(['skat']);
  expect(modus.mock.calls[0]!.slice(2, 4)).toEqual([undefined, 'online']);
  expect(da).toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
});

it('macht daraus bei Mitgliedern einen Vorschlag statt selbst zu wählen', async () => {
  vi.spyOn(api, 'cup').mockResolvedValue(CUP);
  setze(sicht('golf', 'k2'));
  const modus = vi.spyOn(gruppeApi, 'modus');
  const vorschlag = vi.spyOn(gruppeApi, 'vorschlag').mockResolvedValue(sicht('golf', 'k2') as never);
  render(seite('skat'));
  expect(await screen.findByText(/Vorgeschlagen/)).toBeInTheDocument();
  expect(vorschlag).toHaveBeenCalledWith(expect.objectContaining({ spiel: 'skat', auffuellen: 'online' }));
  expect(modus).not.toHaveBeenCalled();
});

it('öffnet Spiele, die die Lobby nicht kennt, auf ihrem eigenen Weg', async () => {
  vi.spyOn(api, 'cup').mockResolvedValue(CUP);
  setze(sicht('golf'));
  const onPick = vi.fn();
  render(seite('brocooked', onPick));
  await waitFor(() => expect(onPick).toHaveBeenCalledWith('brocooked'));
});

it('zeigt den heutigen Boost am gewählten Spiel und wechselt mit ihm', async () => {
  vi.spyOn(api, 'cup').mockResolvedValue(CUP);
  setze(sicht('skat', 'k2'));
  const { rerender } = render(seite(null));
  expect(await screen.findByText(/Heute Cup-Boost/)).toHaveTextContent('Heute Cup-Boost ×2');
  setze(sicht('maumau', 'k2'));
  rerender(seite(null));
  expect(screen.getByText(/Heute Cup-Boost/)).toHaveTextContent('×1,5');
  // Golf war gestern dran.
  setze(sicht('golf', 'k2'));
  rerender(seite(null));
  expect(screen.queryByText(/Heute Cup-Boost/)).toBeNull();
});

it('bleibt ohne Cup-Antwort still und bedienbar', async () => {
  const cup = vi.spyOn(api, 'cup').mockRejectedValue(new Error('404'));
  setze(sicht('skat'));
  render(seite(null));
  await waitFor(() => expect(cup).toHaveBeenCalled());
  expect(screen.queryByText(/Heute Cup-Boost/)).toBeNull();
  expect(document.querySelector<HTMLButtonElement>('.sg-spielen')!.disabled).toBe(false);
});
