import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { gruppeApi, type GruppenAbruf } from '../api';
import { begrenzeStartKarten, maxStartKarten, mauTischgroesse } from '../minispiele/maumau/tischgroesse';
import { probeKonto } from '../screens/probe-konto';
import type { Modus } from './lobby';
import { ModusBlatt, StartGruppe } from './StartGruppe';

/*
 * Startkarten bei Mau-Mau (02.01.2027): Die Liste rechnete außer bei Bots mit
 * der Gruppengröße. Allein ließen sich online sieben Karten wählen, die Suche
 * baut aber Vierertische — der Start scheiterte nach dem Countdown.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null }));
vi.mock('./echteGruppe', async (original) => ({
  ...(await original<typeof import('./echteGruppe')>()),
  useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: vi.fn() }),
}));

const REGELN = {
  startKarten: 5, nachZiehenLegen: true, siebenZiehen: true, siebenStapeln: true, achtAussetzen: true, achtKontern: true,
  bubeWuenschen: true, bubeAufBube: false, neunRichtung: false, assNochmal: false, mauPflicht: false, bisPunkte: 0,
};
const MAUMAU: Modus = { spiel: 'maumau', name: 'Mau-Mau', kategorie: 'karten', min: 2, max: 5 };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  stand.abruf = null;
});

function blatt(auffuellen: 'bots' | 'online' | 'keine', gruppe: number, startKarten = 5, sitze?: number): ReturnType<typeof vi.fn> {
  const onWahl = vi.fn();
  render(
    <ModusBlatt
      fehler=""
      katalog={[MAUMAU]}
      gruppe={gruppe}
      modus={{ spiel: 'maumau', eigeneRegeln: true, config: { ...REGELN, startKarten }, ...(sitze ? { sitze } : {}) }}
      gedaechtnis={{}}
      auffuellen={auffuellen}
      onWahl={onWahl}
      onZu={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Regeln auswählen' }));
  return onWahl;
}
const chips = (label: string) => within(screen.getByRole('radiogroup', { name: label })).getAllByRole('radio');
const angebot = (): number[] => chips('Startkarten').map((k) => Number(k.textContent));
function uebernehmen(onWahl: ReturnType<typeof vi.fn>): unknown {
  fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
  fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));
  return onWahl.mock.calls[0]![0].config.startKarten;
}

describe('Auswahl der Startkarten', () => {
  it('online allein: höchstens sechs, denn gesucht wird zu viert', () => {
    const onWahl = blatt('online', 1, 7);
    expect(angebot()).toEqual([3, 4, 5, 6]);
    expect(uebernehmen(onWahl)).toBe(6);
  });

  it('online zu fünft: höchstens fünf', () => {
    blatt('online', 5);
    expect(angebot()).toEqual([3, 4, 5]);
  });

  it('„Nur wir“ zu dritt: bis sieben, die Wahl bleibt stehen', () => {
    const onWahl = blatt('keine', 3, 7);
    expect(angebot()).toEqual([3, 4, 5, 6, 7]);
    expect(uebernehmen(onWahl)).toBe(7);
  });

  it('mit Bots zählen die gewählten Plätze, auch wenn man sie danach erhöht', () => {
    const onWahl = blatt('bots', 1, 7, 2);
    expect(angebot()).toEqual([3, 4, 5, 6, 7]);
    fireEvent.click(chips('Spieler am Tisch').find((k) => k.textContent === '5')!);
    expect(angebot()).toEqual([3, 4, 5]);
    expect(uebernehmen(onWahl)).toBe(5);
  });
});

it('der Start begrenzt noch einmal: „Gegen Bots spielen“ macht aus zwei Freunden einen Vierertisch', async () => {
  const glied = (id: string, name: string) => ({ id, name, bereit: true, online: true, emote: null, skin: null });
  stand.abruf = {
    gruppe: {
      id: 'g1', code: 'ABCD', fuehrt: 'k1', ich: 'k1', mitglieder: [glied('k1', 'Eisvogel'), glied('k2', 'Tom')],
      modus: { spiel: 'maumau', art: null, auffuellen: 'online', config: { ...REGELN, startKarten: 7 } },
      tisch: null, suche: { gameId: 'maumau', restMs: 15000, suchende: 2 },
    },
    einladungen: [], freunde: [], clan: null,
  };
  const start = vi.spyOn(gruppeApi, 'start').mockResolvedValue({ ...stand.abruf.gruppe!, suche: null });
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots spielen' })); });
  expect(start).toHaveBeenCalledTimes(1);
  expect(start.mock.calls[0]![2]).toMatchObject({ startKarten: 6 });
});

it('Tischgröße und Grenze', () => {
  expect(mauTischgroesse('online', 1)).toBe(4);
  expect(mauTischgroesse('online', 5)).toBe(5);
  expect(mauTischgroesse('online', 1, 2)).toBe(4); // gewählte Plätze gelten nur mit Bots
  expect(mauTischgroesse('keine', 2)).toBe(2);
  expect(mauTischgroesse('bots', 1)).toBe(4);
  expect(mauTischgroesse('bots', 1, 2)).toBe(2);
  expect(mauTischgroesse('bots', 3, 2)).toBe(4); // Gruppe über die Wahl hinausgewachsen
  expect([2, 3, 4, 5].map(maxStartKarten)).toEqual([7, 7, 6, 5]);
});

it('lässt andere Spiele und passende Regelsätze unberührt', () => {
  const passt = { ...REGELN };
  expect(begrenzeStartKarten('maumau', passt, 'online', 1)).toBe(passt);
  const fremd = { startKarten: 9 };
  expect(begrenzeStartKarten('skat', fremd, 'online', 1)).toBe(fremd);
  expect(begrenzeStartKarten('maumau', undefined, 'online', 1)).toBeUndefined();
});
