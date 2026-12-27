import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { GruppenAbruf, KalenderSicht } from '../api';
import { api, gruppeApi, spielartenApi } from '../api';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';

/*
 * „Jetzt spielen" hinter einem Türchen (Tom, 10.12.2026): derselbe Weg wie der
 * große Spielen-Knopf, also über die Gruppe in die normale Suche. Vorher ging
 * es über `onPick` in die alte Kartenlobby — ein anderer Tisch, ohne Suche.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null }));

vi.mock('./echteGruppe', async (original) => {
  const echt = await original<typeof import('./echteGruppe')>();
  return {
    ...echt,
    useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: vi.fn() }),
  };
});

const KALENDER: KalenderSicht = {
  aktiv: true,
  tag: 3,
  tueren: [
    { tag: 1, zustand: 'offen', spiel: 'doppelkopf' },
    { tag: 2, zustand: 'offen', spiel: 'browort' },
    { tag: 3, zustand: 'heute', spiel: 'skat' },
  ],
} as KalenderSicht;

function allein(fuehrt: string): GruppenAbruf {
  return {
    gruppe: {
      id: 'g1',
      code: 'ABCD',
      fuehrt,
      ich: 'k1',
      mitglieder: [
        { id: 'k1', name: 'Eisvogel', bereit: true, online: true, emote: null, skin: null },
        { id: 'k2', name: 'Tom', bereit: true, online: true, emote: null, skin: null },
      ],
      modus: { spiel: 'doppelkopf', art: null, auffuellen: 'online' },
      tisch: null,
      suche: null,
    },
    einladungen: [],
    freunde: [],
    clan: null,
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  stand.abruf = null;
});

async function oeffneUndSpiele(onPick: () => void): Promise<void> {
  vi.spyOn(api, 'kalender').mockResolvedValue(KALENDER);
  vi.spyOn(api, 'games').mockRejectedValue(new Error('offline'));
  vi.spyOn(spielartenApi, 'liste').mockResolvedValue({ spielarten: [] } as never);
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={onPick} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  // Der Knopf kommt erst mit dem Kalenderabruf. Die voreingestellte Sekunde von `findByRole` misst auf einem
  // vollen Rechner nur dessen Auslastung; 20 s bleiben unter der Testgrenze (30 s, vitest.config.ts), damit im
  // Fehlerfall weiter „Knopf nicht gefunden“ dasteht und nicht bloß „Test timed out“.
  fireEvent.click(await screen.findByRole('button', { name: 'Türchen 3 öffnen' }, { timeout: 20_000 }));
  fireEvent.click(await screen.findByRole('button', { name: 'Jetzt spielen' }));
}

it('startet über die Gruppe in die normale Suche, nicht über die alte Lobby', async () => {
  stand.abruf = allein('k1');
  const start = vi.spyOn(gruppeApi, 'start').mockResolvedValue(stand.abruf.gruppe!);
  const onPick = vi.fn();
  await oeffneUndSpiele(onPick);
  await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  expect(start.mock.calls[0]!.slice(0, 5)).toEqual(['skat', null, undefined, 'online', true]);
  expect(onPick).not.toHaveBeenCalled();
});

it('wer nicht führt, schlägt das Spiel des Tages vor, statt zu starten', async () => {
  stand.abruf = allein('k2');
  const start = vi.spyOn(gruppeApi, 'start').mockResolvedValue(stand.abruf.gruppe!);
  const vorschlag = vi.spyOn(gruppeApi, 'vorschlag').mockResolvedValue(stand.abruf.gruppe!);
  const onPick = vi.fn();
  await oeffneUndSpiele(onPick);
  await waitFor(() => expect(vorschlag).toHaveBeenCalledTimes(1));
  expect(vorschlag.mock.calls[0]![0]).toMatchObject({ spiel: 'skat', auffuellen: 'online' });
  expect(start).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
});
