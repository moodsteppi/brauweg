import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { api, ApiError, gruppeApi, type GameSummary, type GruppenAbruf, type GruppenSicht } from '../api';
import { t } from '../i18n';
import { probeKonto } from '../screens/probe-konto';
import { setzeKalenderFrei } from '../umfang';
import { StartGruppe } from './StartGruppe';

/*
 * Wählt die Führung im Web etwas, das im Katalog der App fehlt, stand dort ersatzweise das erste eigene Spiel
 * („Bereit? Doppelkopf“), und der Start ließ das Mitglied allein zurück (01.01.2027). Poker steht in
 * StartGruppe.alterserver.test.tsx; hier geht es um alles andere, am neuen Server.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null, app: true }));
vi.mock('../laufzeit', async (original) => ({
  ...(await original<typeof import('../laufzeit')>()),
  get inApp() {
    return stand.app;
  },
}));
vi.mock('./echteGruppe', async (original) => ({
  ...(await original<typeof import('./echteGruppe')>()),
  useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: vi.fn() }),
}));

const FEHLT = 'Dieses Spiel fehlt hier';
const spiel = (id: string, availability: GameSummary['availability'] = 'playable'): GameSummary =>
  ({ id, nameKey: `game.${id}`, seatCounts: [2, 4], availability }) as GameSummary;
/** Golf und Eiland sind in dieser App noch „bald“. */
const LISTE = [spiel('doppelkopf'), spiel('skat'), spiel('eiland', 'preview'), spiel('golf', 'preview')];

/** k1 führt im Web, k2 sitzt an diesem Gerät. */
function sicht(mehr: Partial<GruppenSicht> = {}, bereit = false): GruppenSicht {
  return {
    id: 'g1', code: 'ABCD', fuehrt: 'k1', ich: 'k2',
    mitglieder: [
      { id: 'k1', name: 'Eisvogel', bereit: false, online: true, emote: null, skin: null },
      { id: 'k2', name: 'Tom', bereit, online: true, emote: null, skin: null },
    ],
    modus: { spiel: 'doppelkopf', art: null, auffuellen: 'online' }, tisch: null, suche: null, ...mehr,
  };
}
const eiland: Partial<GruppenSicht> = { modus: { spiel: 'eiland', art: 'klar', auffuellen: 'online' } };

async function zeige(gruppe: GruppenSicht, konto: { cup?: undefined } = {}): Promise<HTMLButtonElement> {
  stand.abruf = { gruppe, einladungen: [], freunde: [], clan: null };
  // `act` wartet die Spielliste ab, sofern sie kommt.
  await act(async () => {
    render(<StartGruppe me={probeKonto({ displayName: 'Tom', ...konto })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  });
  return document.querySelector<HTMLButtonElement>('.sg-spielen')!;
}
const klick = (knopf: HTMLElement): Promise<void> => act(async () => { fireEvent.click(knopf); });

beforeEach(() => {
  stand.app = true;
  vi.spyOn(api, 'games').mockResolvedValue(LISTE);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  setzeKalenderFrei(null);
  stand.abruf = null;
});

it('Raid in der App: Der Knopf sagt, dass er fehlt, und niemand sagt zu', async () => {
  const bereit = vi.spyOn(gruppeApi, 'bereit');
  const knopf = await zeige(sicht({ ziel: 'raid', teamgroesse: 'duo' }));
  expect(knopf).toHaveTextContent(FEHLT);
  expect(knopf).not.toHaveTextContent('Doppelkopf');
  await klick(knopf);
  expect(bereit).not.toHaveBeenCalled();
  expect(screen.getByText(t('sg.meldung.raidNichtInApp'))).toBeInTheDocument();
});

it('Raid in der App: auch solange die Spielliste lädt', async () => {
  vi.mocked(api.games).mockReturnValue(new Promise(() => {}));
  expect(await zeige(sicht({ ziel: 'raid' }))).toHaveTextContent(FEHLT);
});

it('Raid in der App: Eine frühere Zusage lässt sich zurücknehmen', async () => {
  const gruppe = sicht({ ziel: 'raid' }, true);
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(gruppe);
  await klick(await zeige(gruppe));
  expect(bereit.mock.calls).toEqual([[false]]);
});

it('Raid im Browser: wie immer, mit Zusage', async () => {
  stand.app = false;
  const gruppe = sicht({ ziel: 'raid' });
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(gruppe);
  const knopf = await zeige(gruppe);
  expect(knopf).toHaveTextContent('Göttingen Raid');
  await klick(knopf);
  expect(bereit.mock.calls).toEqual([[true]]);
});

it('ein „bald“-Spiel: Der Knopf sagt, dass es fehlt, und der Server lehnt die Zusage ab', async () => {
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockRejectedValue(new ApiError('gameNotPlayable', 'error.gameNotPlayable', 404));
  const knopf = await zeige(sicht(eiland));
  expect(knopf).toHaveTextContent(FEHLT);
  expect(knopf).not.toHaveTextContent('Doppelkopf');
  await klick(knopf);
  expect(bereit.mock.calls).toEqual([[true]]);
  expect(screen.getByText(t('sg.meldung.fehltHier'))).toBeInTheDocument();
  expect(screen.queryByText(t('error.gameNotPlayable'))).toBeNull();
});

it('ein „bald“-Spiel nach veralteter Liste: Nimmt der Server die Zusage an, kommt kein Hinweis', async () => {
  const gruppe = sicht(eiland);
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(gruppe);
  await klick(await zeige(gruppe));
  expect(bereit.mock.calls).toEqual([[true]]);
  expect(screen.queryByText(t('sg.meldung.fehltHier'))).toBeNull();
});

it('die Führung selbst sieht weiter ihr Ersatzspiel', async () => {
  const knopf = await zeige(sicht({ ...eiland, ich: 'k1' }));
  expect(knopf).toHaveTextContent('Doppelkopf');
  expect(knopf).not.toHaveTextContent(FEHLT);
});

it('am alten Server bleibt es beim Ersatzspiel', async () => {
  expect(await zeige(sicht(eiland), { cup: undefined })).toHaveTextContent('Doppelkopf');
});

it('die Golf-Vorgabe einer neuen Gruppe hat niemand gewählt: Ersatzspiel wie bei der Führung', async () => {
  const knopf = await zeige(sicht({ modus: { spiel: 'golf', art: null, auffuellen: 'online' } }));
  expect(knopf).toHaveTextContent('Doppelkopf');
  expect(knopf).not.toHaveTextContent(FEHLT);
});

it('ein gewählter Golfkurs fehlt dagegen, wenn Golf hier noch nicht da ist', async () => {
  expect(await zeige(sicht({ modus: { spiel: 'golf', art: 'burghof', auffuellen: 'online' } }))).toHaveTextContent(FEHLT);
});

it.each([
  ['lädt noch', () => new Promise<GameSummary[]>(() => {})],
  ['kam nicht an', () => Promise.reject(new Error('offline'))],
])('die Spielliste %s: kein „fehlt hier“', async (_, antwort) => {
  vi.mocked(api.games).mockImplementation(antwort);
  expect(await zeige(sicht(eiland))).not.toHaveTextContent(FEHLT);
});

// Beide Wege nehmen auch ein Gerät mit, dessen Türchen dafür noch zu ist.
it.each([
  ['Arena', { arena: 'ice-clash' }, null],
  ['Arena, Türchen zu', { arena: 'ice-clash' }, ['doppelkopf']],
  ['Schuhkarton', { ziel: 'schuhkarton' }, null],
  ['Schuhkarton, Türchen zu', { ziel: 'schuhkarton' }, ['doppelkopf']],
] as const)('%s: kein „fehlt hier“, auch wenn darunter noch ein fehlendes Spiel steht', async (_, wahl, tueren) => {
  setzeKalenderFrei(tueren);
  const gruppe = sicht({ ...eiland, ...wahl });
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(gruppe);
  const knopf = await zeige(gruppe);
  expect(knopf).not.toHaveTextContent(FEHLT);
  await klick(knopf);
  expect(bereit.mock.calls).toEqual([[true]]);
});

it('eine laufende Suche nach einem Spiel aus dem Katalog nennt es', async () => {
  const knopf = await zeige(sicht({ modus: { spiel: 'skat', art: null, auffuellen: 'online' }, suche: { gameId: 'skat', restMs: 15_000, suchende: 2 } }));
  expect(knopf).toHaveTextContent('Skat');
  expect(knopf).not.toHaveTextContent(FEHLT);
});

it('die Golf-Reise allein bleibt die Golf-Reise', async () => {
  const me = probeKonto({ displayName: 'Tom' });
  window.localStorage.setItem('brauweg.heimspiel.' + me.id, JSON.stringify({ spiel: 'golf', art: 'burghof', reise: true }));
  const gruppe = sicht({ ich: 'k2', fuehrt: 'k2' });
  expect(await zeige({ ...gruppe, mitglieder: gruppe.mitglieder.slice(1) })).not.toHaveTextContent(FEHLT);
});

it('lehnt der Server bei der Golf-Vorgabe ab, steht trotzdem nicht da, dass das Spiel fehlt', async () => {
  vi.spyOn(gruppeApi, 'bereit').mockRejectedValue(new ApiError('gameNotPlayable', 'error.gameNotPlayable', 404));
  await klick(await zeige(sicht({ modus: { spiel: 'golf', art: null, auffuellen: 'online' } })));
  expect(screen.queryByText(t('sg.meldung.fehltHier'))).toBeNull();
});
