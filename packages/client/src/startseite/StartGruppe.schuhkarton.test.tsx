import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { GruppenAbruf, GruppenSicht } from '../api';
import { gruppeApi } from '../api';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';

/*
 * Schuhkarton mit der Gruppe (gemeldet am 26.12.2026: „wenn ich den Schuhkarton auswähle, bleiben wir
 * immer auf Golf, und Golf startet dann auch“). Das Spiel hat eine eigene Seite; die Wahl ging
 * deshalb nie an den Server, und die Gruppe zeigte weiter dessen Vorgabe Golf.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null }));
vi.mock('./echteGruppe', async (original) => ({
  ...(await original<typeof import('./echteGruppe')>()),
  useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: (a: GruppenAbruf) => { stand.abruf = a; } }),
}));

const me = probeKonto({ displayName: 'Eisvogel' });
const WAHL = 'brauweg.heimspiel.' + me.id;
const SCHUHKARTON = 'Schuhkarton';

function sicht(mehr: Partial<GruppenSicht> = {}): GruppenSicht {
  return {
    id: 'g1', code: 'ABCD', fuehrt: 'k1', ich: 'k1',
    mitglieder: [
      { id: 'k1', name: 'Eisvogel', bereit: false, online: true, emote: null, skin: null },
      { id: 'k2', name: 'Tom', bereit: true, online: true, emote: null, skin: null },
    ],
    modus: { spiel: 'golf', art: 'burghof' }, tisch: null, suche: null, ...mehr,
  };
}
const setze = (g: GruppenSicht): void => { stand.abruf = { gruppe: g, einladungen: [], freunde: [], clan: null }; };
const zeige = () => {
  const seite = <StartGruppe me={me} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />;
  const { rerender } = render(seite);
  // Der gemockte Haken zeichnet nicht von selbst neu; in der App tut das der Abruf im Takt.
  return () => rerender(<StartGruppe me={me} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
};
const spielen = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.sg-spielen')!;

const gehe = vi.fn();
beforeEach(() => {
  gehe.mockReset();
  sessionStorage.clear();
  localStorage.removeItem(WAHL);
  vi.stubGlobal('location', { ...window.location, origin: window.location.origin, href: window.location.href, search: '', pathname: '/', assign: gehe });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.removeItem(WAHL); stand.abruf = null; });

it('die Wahl geht an die Gruppe, und statt Golf steht dann Schuhkarton da', async () => {
  setze(sicht());
  const ziel = vi.spyOn(gruppeApi, 'ziel').mockResolvedValue(sicht({ ziel: 'schuhkarton' }));
  const modus = vi.spyOn(gruppeApi, 'modus');
  const neu = zeige();
  expect(spielen()).toHaveTextContent('Golf');
  fireEvent.click(screen.getByRole('button', { name: 'Modus ändern' }));
  fireEvent.click(screen.getByRole('button', { name: new RegExp('^' + SCHUHKARTON) }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Auswählen' })); });
  expect(ziel.mock.calls).toEqual([['schuhkarton', false, undefined]]);
  expect(modus).not.toHaveBeenCalled();
  neu();
  expect(spielen()).toHaveTextContent(SCHUHKARTON);
  expect(spielen()).not.toHaveTextContent('Golf');
});

it('Spielen startet Schuhkarton, nicht Golf, und nimmt alle in denselben Raum mit', async () => {
  setze(sicht({ ziel: 'schuhkarton' }));
  const start = vi.spyOn(gruppeApi, 'start');
  const ziel = vi.spyOn(gruppeApi, 'ziel').mockResolvedValue(sicht({ ziel: 'schuhkarton', ausflug: { ziel: 'schuhkarton', nr: 7 } }));
  const neu = zeige();
  await act(async () => { fireEvent.click(spielen()); });
  // Der Druck ist die Zusage der Führung; `countdown` lässt den Server alle mitzählen.
  expect(ziel.mock.calls).toEqual([['schuhkarton', true, undefined, true]]);
  expect(start).not.toHaveBeenCalled();
  neu();
  expect(gehe.mock.calls).toEqual([['/schuhkarton?gruppe=g1.7&chef=1']]);
});

it('wer nicht führt, geht mit, sobald gestartet ist, und je Start nur einmal', () => {
  setze(sicht({ ich: 'k2', ziel: 'schuhkarton', ausflug: { ziel: 'schuhkarton', nr: 7 } }));
  zeige();
  expect(gehe.mock.calls).toEqual([['/schuhkarton?gruppe=g1.7']]);
  cleanup();
  zeige();
  expect(gehe).toHaveBeenCalledTimes(1);
});

it('wer Schuhkarton allein gewählt hat und dann einlädt, bringt die Wahl in die neue Gruppe mit', async () => {
  localStorage.setItem(WAHL, JSON.stringify({ spiel: 'schuhkarton' }));
  setze(sicht({ modus: { spiel: 'golf', art: null } }));
  const ziel = vi.spyOn(gruppeApi, 'ziel').mockResolvedValue(sicht({ ziel: 'schuhkarton' }));
  zeige();
  await act(async () => {});
  expect(ziel.mock.calls).toEqual([['schuhkarton', false, undefined]]);
});

it('eine Gruppe mit Ziel behält es, auch wenn der Chef zuletzt allein etwas anderes gewählt hatte', async () => {
  localStorage.setItem(WAHL, JSON.stringify({ spiel: 'skat' }));
  setze(sicht({ modus: { spiel: 'golf', art: null }, ziel: 'schuhkarton' }));
  const modus = vi.spyOn(gruppeApi, 'modus').mockResolvedValue(sicht());
  zeige();
  await act(async () => {});
  expect(modus).not.toHaveBeenCalled();
});
