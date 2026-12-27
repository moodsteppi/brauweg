import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ApiError, gruppeApi, type GruppenAbruf, type GruppenSicht } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { probeKonto } from '../screens/probe-konto';
import { linkFuer } from './echteGruppe';
import { StartGruppe } from './StartGruppe';

/*
 * Wer in einer Gruppe etwas drückt, erfährt, ob es geklappt hat (24.12.2026). Vorher behauptete die
 * Seite „Du bist bereit“ und „Du hast die Gruppe verlassen“, auch wenn der Aufruf gescheitert war,
 * und schwieg bei Suche und Teilen.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null, app: false, neu: vi.fn(), setze: vi.fn() }));
vi.mock('../laufzeit', async (original) => ({
  ...(await original<typeof import('../laufzeit')>()),
  get inApp() {
    return stand.app;
  },
}));
vi.mock('./echteGruppe', async (original) => ({
  ...(await original<typeof import('./echteGruppe')>()),
  useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: stand.neu, setze: stand.setze }),
}));

function sicht(mehr: Partial<GruppenSicht> = {}): GruppenSicht {
  return {
    id: 'g1', code: 'ABCD', fuehrt: 'k1', ich: 'k2',
    mitglieder: [
      { id: 'k1', name: 'Eisvogel', bereit: true, online: true, emote: null, skin: null },
      { id: 'k2', name: 'Tom', bereit: false, online: true, emote: null, skin: null },
    ],
    modus: { spiel: 'doppelkopf', art: null, auffuellen: 'online' }, tisch: null, suche: null, ...mehr,
  };
}
function zeige(gruppe: GruppenSicht | null = sicht()): void {
  stand.abruf = { gruppe, einladungen: [], freunde: [], clan: null };
  render(<StartGruppe me={probeKonto({ displayName: 'Tom' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
}
const spielen = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.sg-spielen')!;
// Der Behälter für Vorleser; über einem offenen Blatt liegt zusätzlich ein sichtbares Abbild.
const vorleser = (): HTMLElement => document.querySelector<HTMLElement>('.sg-meldungen[aria-live]')!;
const texte = (ort: ParentNode): (string | null)[] => [...ort.querySelectorAll('.sg-meldung')].map((m) => m.textContent);
const meldungen = (): (string | null)[] => texte(vorleser());
const klick = (knopf: HTMLElement): Promise<void> => act(async () => { fireEvent.click(knopf); });
const netzWeg = new TypeError('Failed to fetch');

const gehe = vi.fn();
beforeEach(() => {
  sessionStorage.clear();
  stand.app = false;
  vi.stubGlobal('location', { ...window.location, origin: window.location.origin, href: window.location.href, search: '', pathname: '/', assign: gehe });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const f of [gehe, stand.neu, stand.setze]) f.mockReset();
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'clipboard');
});

it('Bereit melden scheitert ohne Netz: Hinweis, und der Knopf geht wieder', async () => {
  vi.spyOn(gruppeApi, 'bereit').mockRejectedValue(netzWeg);
  zeige();
  await klick(spielen());
  expect(meldungen()).toEqual([t('sg.meldung.tischVerbindung')]);
  expect(spielen().disabled).toBe(false);
});

it('Bereit melden scheitert am Server: dessen Satz steht da', async () => {
  vi.spyOn(gruppeApi, 'bereit').mockRejectedValue(new ApiError('keineGruppe', 'error.keineGruppe', 404));
  zeige();
  await klick(spielen());
  expect(meldungen()).toEqual([t('error.keineGruppe')]);
});

it('Bereit melden: ein zweiter Tipp vor der Antwort schickt nichts, danach gilt die gelieferte Sicht', async () => {
  let antworte!: (s: GruppenSicht) => void;
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockReturnValue(new Promise((ok) => { antworte = ok; }));
  zeige();
  await klick(spielen());
  await klick(spielen());
  expect(bereit).toHaveBeenCalledTimes(1);
  expect(bereit).toHaveBeenCalledWith(true);
  expect(spielen().disabled).toBe(true);
  const neu = sicht({ code: 'NEU1' });
  await act(async () => antworte(neu));
  expect(stand.setze).toHaveBeenCalledWith(expect.objectContaining({ gruppe: neu }));
  expect(meldungen()).toEqual([]);
  expect(spielen().disabled).toBe(false);
});

it.each([
  ['weil nicht jedes Gerät das Spiel hat', new ApiError('gameNotPlayable', 'error.gameNotPlayable', 404), 'sg.vorschlag.hindernis.spielGesperrt'],
  ['ohne Netz', netzWeg, 'sg.meldung.tischArt'],
] as const)('Start scheitert %s: Der Grund steht da', async (_, fehler, text) => {
  vi.spyOn(gruppeApi, 'start').mockRejectedValue(fehler);
  zeige(sicht({ ich: 'k1', mitglieder: sicht().mitglieder.map((m) => ({ ...m, bereit: false })) }));
  await klick(spielen());
  expect(meldungen()).toEqual([t(text)]);
});

it('Verlassen scheitert: Fehlertext, keine Bestätigung', async () => {
  vi.spyOn(gruppeApi, 'verlassen').mockRejectedValue(netzWeg);
  zeige();
  await klick(screen.getByRole('button', { name: t('sg.gruppe.verlassen') }));
  expect(meldungen()).toEqual([t('sg.meldung.verbindung')]);
});

it('Verlassen gelingt: Bestätigung und neuer Stand', async () => {
  vi.spyOn(gruppeApi, 'verlassen').mockResolvedValue({ ok: true });
  zeige();
  await klick(screen.getByRole('button', { name: t('sg.gruppe.verlassen') }));
  expect(meldungen()).toEqual([t('sg.meldung.verlassen')]);
  expect(stand.neu).toHaveBeenCalledTimes(1);
});

it('Suche abbrechen scheitert: Fehlertext, und der Stand wird neu geholt', async () => {
  vi.spyOn(gruppeApi, 'sucheAbbrechen').mockRejectedValue(netzWeg);
  zeige(sicht({ ich: 'k1', suche: { gameId: 'doppelkopf', restMs: 15000, suchende: 2 } }));
  await klick(spielen());
  expect(meldungen()).toEqual([t('sg.meldung.verbindung')]);
  expect(stand.neu).toHaveBeenCalledTimes(1);
});

const einladenOeffnen = (): Promise<void> => klick(document.querySelector<HTMLElement>('.sg-plus')!);
const linkTeilen = (): Promise<void> => klick(document.querySelector<HTMLElement>('.sg-banner-knoepfe .sg-gold')!);
const teilenLehntAb = (name: string): void => {
  Object.defineProperty(navigator, 'share', { value: () => Promise.reject(new DOMException('nein', name)), configurable: true });
};

it('Teilen vom Browser abgelehnt: der Link steht da, über der offenen Einladen-Seite', async () => {
  teilenLehntAb('NotAllowedError');
  zeige();
  const behaelter = vorleser();
  await einladenOeffnen();
  await linkTeilen();
  const link = [tf('sg.meldung.deinLink', { link: linkFuer('ABCD') })];
  // Die Seite liegt an <body> und deckt die Startseite ab: Zu sehen ist das Abbild darüber.
  expect(texte(document.querySelector('.sg-portal > .sg-meldungen[aria-hidden]')!)).toEqual(link);
  // Vorleser behalten denselben Behälter, sonst bliebe die neue Zeile ungelesen.
  expect(vorleser()).toBe(behaelter);
  expect(meldungen()).toEqual(link);
});

it('Code kopieren abgelehnt: der Code steht da', async () => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new DOMException('nein', 'NotAllowedError')) }, configurable: true });
  zeige();
  await einladenOeffnen();
  await klick(document.querySelector<HTMLElement>('.sg-banner-knoepfe .sg-holz')!);
  expect(meldungen()).toEqual([tf('sg.meldung.deinCode', { code: 'ABCD' })]);
});

it('Teilen-Dialog geschlossen: still', async () => {
  teilenLehntAb('AbortError');
  zeige();
  await einladenOeffnen();
  await linkTeilen();
  expect(meldungen()).toEqual([]);
});

it('Teilen ohne Gruppe, und der Server gibt keinen Code: Fehlertext', async () => {
  vi.spyOn(gruppeApi, 'code').mockRejectedValue(netzWeg);
  zeige(null);
  await einladenOeffnen();
  await linkTeilen();
  expect(meldungen()).toEqual([t('sg.meldung.verbindung')]);
});

const raid = (): GruppenSicht => sicht({ ziel: 'raid', ausflug: { ziel: 'raid', nr: 3, teamgroesse: 'duo' } });

it('Raid-Ausflug in der App: bleibt hier und sagt es genau einmal', () => {
  stand.app = true;
  zeige(raid());
  expect(gehe).not.toHaveBeenCalled();
  expect(meldungen()).toEqual([t('sg.meldung.raidNichtInApp')]);
  cleanup();
  zeige(raid());
  expect(meldungen()).toEqual([]);
});

it('Raid-Ausflug im Browser und im PC-Client: geht weiter zur Raid-Seite', () => {
  zeige(raid());
  expect(gehe).toHaveBeenCalledTimes(1);
  expect(gehe.mock.calls[0]![0]).toMatch(/^\/raid\//);
  expect(meldungen()).toEqual([]);
});
