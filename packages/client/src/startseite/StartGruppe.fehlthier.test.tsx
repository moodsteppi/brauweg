import { readFileSync } from 'node:fs';

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, ApiError, gruppeApi, type GameSummary, type GruppenAbruf, type GruppenSicht } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { probeKonto } from '../screens/probe-konto';
import { setzeKalenderFrei, setzeNichtHier, setzeUmfang } from '../umfang';
import { StartGruppe } from './StartGruppe';

/*
 * Wählt die Führung im Web etwas, das im Katalog der App fehlt, stand dort ersatzweise das erste eigene Spiel
 * („Bereit? Doppelkopf“), und der Start ließ das Mitglied allein zurück (01.01.2027). Poker steht in
 * StartGruppe.alterserver.test.tsx; hier geht es um alles andere, am neuen Server.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null, app: true, look: '' }));
vi.mock('../laufzeit', async (original) => ({
  ...(await original<typeof import('../laufzeit')>()),
  get inApp() {
    return stand.app;
  },
}));
// Cup-Schild für jedes Spiel, und gemerkt, für welches Spiel die Startseite einen Look will.
vi.mock('../cup/useCupBoost', () => ({ useCupBoost: () => 2 }));
vi.mock('./kulisse', async (original) => ({
  ...(await original<typeof import('./kulisse')>()),
  useKulisse: (spiel: string) => {
    stand.look = spiel;
    return null;
  },
}));
vi.mock('./echteGruppe', async (original) => ({
  ...(await original<typeof import('./echteGruppe')>()),
  // `setze` übernimmt die Antwort wie in echt; neu gezeichnet wird mit dem nächsten Stand des Knopfs.
  useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: (abruf: GruppenAbruf) => { stand.abruf = abruf; } }),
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

let neuZeichnen: (() => void) | null = null;
async function zeige(gruppe: GruppenSicht, konto: { cup?: undefined } = {}): Promise<HTMLButtonElement> {
  stand.abruf = { gruppe, einladungen: [], freunde: [], clan: null };
  const seite = (): React.JSX.Element => <StartGruppe me={probeKonto({ displayName: 'Tom', ...konto })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />;
  // `act` wartet die Spielliste ab, sofern sie kommt.
  await act(async () => {
    const { rerender } = render(seite());
    neuZeichnen = () => rerender(seite());
  });
  return document.querySelector<HTMLButtonElement>('.sg-spielen')!;
}
/** Die nächste Abfrage bringt diesen Stand. */
async function danach(gruppe: GruppenSicht): Promise<void> {
  stand.abruf = { ...stand.abruf!, gruppe };
  await act(async () => neuZeichnen!());
}
/** Nichts am Knopf oder dahinter stammt vom Ersatzspiel. */
function erwarteKeinErsatz(knopf: HTMLElement): void {
  expect(knopf).not.toHaveTextContent('Doppelkopf');
  expect(knopf.getAttribute('aria-label')).not.toContain('Doppelkopf');
  expect(knopf.querySelector<HTMLElement>('.sg-medaillon i')!.style.backgroundImage).toBe('');
  expect(stand.look).toBe('');
  expect(screen.queryByText(t('cup.lobby.boost'))).toBeNull();
}
const ARENA = { arena: 'ice-clash' } as const;
const suche = (gameId: string): Partial<GruppenSicht> => ({ suche: { gameId, restMs: 15_000, suchende: 2 } });
const klick = (knopf: HTMLElement): Promise<void> => act(async () => { fireEvent.click(knopf); });

beforeEach(() => {
  stand.app = true;
  vi.spyOn(api, 'games').mockResolvedValue(LISTE);
  // Bringt nichts Neues: Eine geschlossene Tür bleibt zu.
  vi.spyOn(api, 'me').mockResolvedValue(probeKonto());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  setzeKalenderFrei(null);
  setzeNichtHier(null);
  setzeUmfang(null);
  stand.abruf = null;
});

it('Raid in der App: Der Knopf sagt, dass er fehlt, und niemand sagt zu', async () => {
  const bereit = vi.spyOn(gruppeApi, 'bereit');
  const knopf = await zeige(sicht({ ziel: 'raid', teamgroesse: 'duo' }));
  expect(knopf).toHaveTextContent(FEHLT);
  expect(knopf).not.toHaveTextContent('Doppelkopf');
  await klick(knopf);
  expect(bereit).not.toHaveBeenCalled();
  expect(screen.getByText('Den Göttingen Raid gibt es nur im Browser und am PC. Bitte um ein anderes Spiel oder verlass die Gruppe.')).toBeInTheDocument();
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
  expect(knopf).toHaveAccessibleName('Bereit melden · Doppelkopf');
  expect(stand.look).toBe('doppelkopf');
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
])('die Spielliste %s: kein „fehlt hier“, sondern der eigene Name', async (_, antwort) => {
  vi.mocked(api.games).mockImplementation(antwort);
  const knopf = await zeige(sicht(eiland));
  expect(knopf).not.toHaveTextContent(FEHLT);
  expect(knopf).toHaveTextContent('Eiland');
  erwarteKeinErsatz(knopf);
});

// Die Arena nimmt auch ein Gerät mit, dessen Türchen dafür noch zu ist; der Schuhkarton nicht (siehe unten).
it.each([
  ['Arena', ARENA, null, 'Bro Ice Clash'],
  ['Arena, Türchen zu', ARENA, ['doppelkopf'], 'Bro Ice Clash'],
  ['Schuhkarton', { ziel: 'schuhkarton' }, null, 'Schuhkarton'],
  ['Schuhkarton, Türchen offen', { ziel: 'schuhkarton' }, ['doppelkopf', 'schuhkarton'], 'Schuhkarton'],
] as const)('%s: kein „fehlt hier“, auch wenn darunter noch ein fehlendes Spiel steht', async (_, wahl, tueren, name) => {
  setzeKalenderFrei(tueren);
  const gruppe = sicht({ ...eiland, ...wahl });
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(gruppe);
  const knopf = await zeige(gruppe);
  expect(knopf).not.toHaveTextContent(FEHLT);
  expect(knopf).toHaveTextContent(name);
  if (wahl === ARENA && tueren) erwarteKeinErsatz(knopf);
  await klick(knopf);
  expect(bereit.mock.calls).toEqual([[true]]);
});

it('Schuhkarton, Türchen zu: Der Knopf sagt, dass er fehlt, und niemand sagt zu', async () => {
  setzeKalenderFrei(['doppelkopf']);
  const bereit = vi.spyOn(gruppeApi, 'bereit');
  const knopf = await zeige(sicht({ ziel: 'schuhkarton' }));
  expect(knopf).toHaveTextContent(FEHLT);
  erwarteKeinErsatz(knopf);
  await klick(knopf);
  expect(bereit).not.toHaveBeenCalled();
  expect(screen.getByText(t('sg.meldung.fehltHier'))).toBeInTheDocument();
});

it('Schuhkarton, Türchen zu: Eine frühere Zusage lässt sich zurücknehmen', async () => {
  setzeKalenderFrei(['doppelkopf']);
  // Und zwar sofort: Die Antwort auf die Frage nach der Tür kommt hier nie.
  vi.mocked(api.me).mockReturnValue(new Promise(() => {}));
  const gruppe = sicht({ ziel: 'schuhkarton' }, true);
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(gruppe);
  const knopf = await zeige(gruppe);
  expect(knopf).toHaveTextContent(FEHLT);
  await klick(knopf);
  expect(bereit.mock.calls).toEqual([[false]]);
});

/** Der nächste Abruf von /api/me bringt die Tür offen, wie in echt an React vorbei. */
const oeffne = async (): Promise<ReturnType<typeof probeKonto>> => {
  setzeUmfang(null);
  setzeKalenderFrei(['doppelkopf', 'schuhkarton']);
  return probeKonto();
};
const karton = sicht({ ziel: 'schuhkarton' });

it.each([
  ['in der App, Türchen', true, () => setzeKalenderFrei(['doppelkopf'])],
  ['im Web, Umfang', false, () => setzeUmfang(['doppelkopf'])],
])('Schuhkarton nur laut alter Liste zu (%s): Der Hinweis verschwindet ohne Tipp, der nächste Tipp sagt zu', async (_, app, zu) => {
  stand.app = app;
  zu();
  let antworte = (): void => {};
  vi.mocked(api.me).mockImplementation(() => new Promise((fertig) => { antworte = () => fertig(oeffne()); }));
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(karton);
  const knopf = await zeige(karton);
  // Erst fertig gezeichnet, dann die Antwort: Sonst zeichnete die nachkommende
  // Spielliste neu und verdeckte, dass der Knopf es nicht selbst tut.
  expect(knopf).toHaveTextContent(FEHLT);
  await act(async () => antworte());
  expect(knopf).not.toHaveTextContent(FEHLT);
  expect(knopf).toHaveTextContent('Schuhkarton');
  expect(bereit).not.toHaveBeenCalled();
  await klick(knopf);
  expect(bereit.mock.calls).toEqual([[true]]);
});

it('Schuhkarton zu: Gefragt wird einmal, nicht bei jeder Gruppenabfrage', async () => {
  setzeKalenderFrei(['doppelkopf']);
  await zeige(karton);
  await danach(sicht({ ziel: 'schuhkarton' }));
  await danach(sicht({ ziel: 'schuhkarton' }));
  expect(api.me).toHaveBeenCalledTimes(1);
});

it('geht die Schuhkarton-Tür später auf, holt der erste Tipp sie neu, und erst der zweite sagt zu', async () => {
  setzeKalenderFrei(['doppelkopf']);
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(karton);
  const knopf = await zeige(karton);
  expect(knopf).toHaveTextContent(FEHLT);
  let antworte = (): void => {};
  vi.mocked(api.me).mockClear().mockImplementation(() => new Promise((fertig) => { antworte = () => fertig(oeffne()); }));
  await klick(knopf);
  await klick(knopf);
  expect(api.me).toHaveBeenCalledTimes(1);
  expect(knopf).toHaveAttribute('aria-disabled', 'true');
  await act(async () => antworte());
  expect(knopf).not.toHaveAttribute('aria-disabled');
  expect(knopf).not.toHaveTextContent(FEHLT);
  expect(screen.queryByText(t('sg.meldung.fehltHier'))).toBeNull();
  expect(bereit).not.toHaveBeenCalled();
  await klick(knopf);
  expect(bereit.mock.calls).toEqual([[true]]);
});

it('scheitert die Frage nach der Schuhkarton-Tür, kommt die Meldung einmal, und niemand sagt zu', async () => {
  setzeKalenderFrei(['doppelkopf']);
  const bereit = vi.spyOn(gruppeApi, 'bereit');
  vi.mocked(api.me).mockRejectedValue(new TypeError('Failed to fetch'));
  const knopf = await zeige(karton);
  expect(screen.queryByText(t('sg.meldung.fehltHier'))).toBeNull();
  let scheitere = (): void => {};
  vi.mocked(api.me).mockImplementation(() => new Promise((_, nein) => { scheitere = () => nein(new TypeError('Failed to fetch')); }));
  await klick(knopf);
  await klick(knopf);
  await act(async () => scheitere());
  expect(screen.getAllByText(t('sg.meldung.fehltHier'))).toHaveLength(1);
  expect(knopf).toHaveTextContent(FEHLT);
  expect(bereit).not.toHaveBeenCalled();
});

it('wählt die Führung während der Frage nach der Tür etwas anderes, kommt weder Meldung noch Zusage', async () => {
  setzeKalenderFrei(['doppelkopf']);
  const bereit = vi.spyOn(gruppeApi, 'bereit');
  const knopf = await zeige(karton);
  let antworte = (): void => {};
  vi.mocked(api.me).mockImplementation(() => new Promise((fertig) => { antworte = () => fertig(probeKonto()); }));
  await klick(knopf);
  await danach(sicht());
  await act(async () => antworte());
  expect(screen.queryByText(t('sg.meldung.fehltHier'))).toBeNull();
  expect(bereit).not.toHaveBeenCalled();
});

it('bleibt die Antwort auf die Frage nach der Schuhkarton-Tür aus, ist der Knopf nach acht Sekunden wieder frei', async () => {
  setzeKalenderFrei(['doppelkopf']);
  const bereit = vi.spyOn(gruppeApi, 'bereit');
  // Das echte `api.me`, nur das Netz hängt: Die Frist steckt in `api.me` und wäre mit einem Ersatz umgangen.
  vi.mocked(api.me).mockRestore();
  const fragen: AbortSignal[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) => new Promise((_, nein) => {
    if (!url.endsWith('/api/me')) return;
    if (init.signal) fragen.push(init.signal);
    init.signal?.addEventListener('abort', () => nein(new DOMException('abgebrochen', 'AbortError')));
  }));
  vi.useFakeTimers();
  try {
    const knopf = await zeige(karton);
    await klick(knopf);
    expect(knopf).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { await vi.advanceTimersByTimeAsync(7_900); });
    expect(knopf).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(fragen.map((s) => s.aborted)).toEqual([true]);
    expect(screen.getByText(t('sg.meldung.fehltHier'))).toBeInTheDocument();
    expect(knopf).not.toHaveAttribute('aria-disabled');
    await klick(knopf);
    expect(fragen.map((s) => s.aborted)).toEqual([true, false]);
    expect(bereit).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('wählt die Führung während der Frage nach der Tür Doppelkopf, ist der Knopf sofort frei, und erst ein eigener Tipp sagt zu', async () => {
  setzeKalenderFrei(['doppelkopf']);
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(sicht());
  vi.mocked(api.me).mockReturnValue(new Promise(() => {}));
  const knopf = await zeige(karton);
  await klick(knopf);
  expect(knopf).toHaveAttribute('aria-disabled', 'true');
  await danach(sicht());
  expect(knopf).not.toHaveAttribute('aria-disabled');
  expect(knopf).not.toHaveAttribute('data-wartet');
  expect(bereit).not.toHaveBeenCalled();
  await klick(knopf);
  expect(bereit.mock.calls).toEqual([[true]]);
});

it.each([
  ['wer führt', { ...karton, ich: 'k1' }],
  ['wer allein ist', { ...karton, fuehrt: 'k2', mitglieder: karton.mitglieder.slice(1) }],
])('Schuhkarton, Türchen zu: Für den, %s, bleibt das Ersatzspiel, und niemand fragt nach der Tür', async (_, gruppe) => {
  setzeKalenderFrei(['doppelkopf']);
  const knopf = await zeige(gruppe);
  expect(knopf).toHaveTextContent('Doppelkopf');
  expect(knopf).not.toHaveTextContent(FEHLT);
  expect(stand.look).toBe('doppelkopf');
  expect(api.me).not.toHaveBeenCalled();
});

it.each([
  ['easypoker', () => t('game.easypoker')],
  ['raid', () => 'Göttingen Raid'],
  ['neuland', () => t('sg.wahl.ohneName')],
])('der Vorschlag „%s“, der hier nicht im Katalog steht, trägt einen Namen statt der Kennung', async (kennung, name) => {
  const gruppe = sicht({ ich: 'k1' });
  const [eisvogel, tom] = gruppe.mitglieder;
  await zeige({ ...gruppe, mitglieder: [eisvogel!, { ...tom!, vorschlag: { nr: 1, spiel: kennung, art: null } }] } as GruppenSicht);
  await klick(screen.getByRole('button', { name: `Tom schlägt ${name()} vor` }));
  expect(screen.getByRole('dialog', { name: `Tom schlägt vor: ${name()}` })).toBeInTheDocument();
});

it('eine laufende Suche nach einem Spiel aus dem Katalog nennt es', async () => {
  const knopf = await zeige(sicht({ modus: { spiel: 'skat', art: null, auffuellen: 'online' }, suche: { gameId: 'skat', restMs: 15_000, suchende: 2 } }));
  expect(knopf).toHaveTextContent('Skat');
  expect(knopf).not.toHaveTextContent(FEHLT);
});

it('die Golf-Reise allein bleibt die Golf-Reise', async () => {
  // Ohne spielbares Golf stünde die Reise gar nicht im Katalog, und hier erschiene unbemerkt das Ersatzspiel.
  vi.mocked(api.games).mockResolvedValue([...LISTE.filter((s) => s.id !== 'golf'), spiel('golf')]);
  const me = probeKonto({ displayName: 'Tom' });
  window.localStorage.setItem('brauweg.heimspiel.' + me.id, JSON.stringify({ spiel: 'golf', art: 'burghof', reise: true }));
  const gruppe = sicht({ ich: 'k2', fuehrt: 'k2' });
  const knopf = await zeige({ ...gruppe, mitglieder: gruppe.mitglieder.slice(1) });
  expect(knopf).not.toHaveTextContent(FEHLT);
  expect(knopf).toHaveTextContent('Golf-Reise');
  expect(stand.look).toBe('golf');
});

it('lehnt der Server bei der Golf-Vorgabe ab, steht trotzdem nicht da, dass das Spiel fehlt', async () => {
  vi.spyOn(gruppeApi, 'bereit').mockRejectedValue(new ApiError('gameNotPlayable', 'error.gameNotPlayable', 404));
  await klick(await zeige(sicht({ modus: { spiel: 'golf', art: null, auffuellen: 'online' } })));
  expect(screen.queryByText(t('sg.meldung.fehltHier'))).toBeNull();
});

it('nimmt der Server die Zusage für ein „bald“-Spiel an, steht da, auf wen man wartet', async () => {
  vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(sicht(eiland, true));
  const knopf = await zeige(sicht(eiland));
  await klick(knopf);
  expect(knopf).toHaveTextContent('Warte auf Eisvogel · tippen: zurück');
  expect(knopf).not.toHaveTextContent(FEHLT);
  expect(knopf).toHaveAccessibleName(`Bereit · ${t('game.eiland')}`);
  expect(knopf.querySelector<HTMLElement>('.sg-medaillon i')!.style.backgroundImage).toBe('');
  // Auch die nächste Abfrage und der Countdown ändern daran nichts.
  await danach(sicht(eiland, true));
  expect(knopf).toHaveTextContent('Warte auf Eisvogel');
  await danach(sicht({ ...eiland, countdownRest: 0 }, true));
  expect(knopf).toHaveTextContent(t('game.eiland'));
  expect(knopf).not.toHaveTextContent(FEHLT);
});

it('wer im Web zugesagt hat und dann die App öffnet, liest weiter, dass das Spiel fehlt', async () => {
  const knopf = await zeige(sicht(eiland, true));
  expect(knopf).toHaveTextContent(FEHLT);
  expect(knopf).toHaveAccessibleName(`Bereit · ${FEHLT}`);
  expect(knopf).not.toHaveTextContent('Warte auf');
});

// Danach steht dieselbe Zusage wieder da, kommt aber nicht mehr von diesem Gerät (etwa aus dem Web).
it.each([
  ['einer Rücknahme', sicht(eiland)],
  ['einem anderen Spiel', sicht({ modus: { spiel: 'golf', art: 'burghof', auffuellen: 'online' } }, true)],
  ['einer anderen Gruppe', sicht({ ...eiland, id: 'g2' }, true)],
])('nach %s gilt die angenommene Zusage nicht mehr', async (_, dazwischen) => {
  vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(sicht(eiland, true));
  const knopf = await zeige(sicht(eiland));
  await klick(knopf);
  expect(knopf).not.toHaveTextContent(FEHLT);
  await danach(dazwischen);
  expect(knopf).toHaveTextContent(FEHLT);
  await danach(sicht(eiland, true));
  expect(knopf).toHaveTextContent(FEHLT);
});

it('die Suche nach einem „bald“-Spiel nennt dieses Spiel', async () => {
  const knopf = await zeige(sicht({ ...eiland, ...suche('eiland') }, true));
  expect(knopf.querySelector('small')).toHaveTextContent(`Geschätzt ~30 s · ${t('game.eiland')}`);
  expect(knopf).not.toHaveTextContent(FEHLT);
  expect(knopf).not.toHaveTextContent('Doppelkopf');
});

it('auch wer führt, liest in der Suche nicht das Ersatzspiel', async () => {
  const knopf = await zeige(sicht({ ...eiland, ...suche('eiland'), ich: 'k1' }));
  expect(knopf.querySelector('small')).toHaveTextContent(t('game.eiland'));
  erwarteKeinErsatz(knopf);
});

it.each([
  ['nicht in der Liste steht', LISTE],
  ['einen Namen hat, den diese App nicht kennt', [...LISTE, spiel('neuland', 'preview')]],
])('die Suche nach einem Spiel, das %s, bleibt neutral', async (_, liste) => {
  vi.mocked(api.games).mockResolvedValue(liste);
  const knopf = await zeige(sicht({ modus: { spiel: 'neuland', art: null, auffuellen: 'online' }, ...suche('neuland') }, true));
  expect(knopf.querySelector('small')!.textContent).toBe('Geschätzt ~30 s · Gewähltes Spiel');
});

it('Raid in der App: Der Hinweis bleibt auch während einer Suche', async () => {
  expect((await zeige(sicht({ ziel: 'raid', ...suche('eiland') }))).querySelector('small')!.textContent).toBe(FEHLT);
});

it('der Raid-Hinweis ist ganz zu lesen: vier Zeilen und sechs Sekunden', async () => {
  const knopf = await zeige(sicht({ ziel: 'raid' }));
  vi.useFakeTimers();
  try {
    await klick(knopf);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_900); });
    expect(screen.getByText(t('sg.meldung.raidFehltGruppe'))).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(screen.queryByText(t('sg.meldung.raidFehltGruppe'))).toBeNull();
  } finally {
    vi.useRealTimers();
  }
  const css = readFileSync('src/startseite/bereit.css', 'utf8');
  expect(/\.sg \.sg-meldung > span \{[^}]*line-clamp: (\d)/.exec(css)?.[1]).toBe('4');
});

it('die Suche nach einem Spiel, das in der Liste fehlt, nennt es trotzdem', async () => {
  const kart = { modus: { spiel: 'kart', art: null, auffuellen: 'online' } } as const;
  const knopf = await zeige(sicht({ ...kart, ...suche('kart') }, true));
  expect(knopf.querySelector('small')!.textContent).toBe('Geschätzt ~30 s · Kartrennen');
});

it('wechselt die Wahl auf den Schuhkarton hinter geschlossenem Türchen, sagt die Blase, dass das Spiel hier fehlt', async () => {
  setzeKalenderFrei(['doppelkopf']);
  await zeige(sicht());
  await danach(sicht({ ziel: 'schuhkarton' }));
  expect(screen.getByText(t('sg.blase.fehltHier'))).toBeInTheDocument();
});

const KARTON_GEWAEHLT = tf('sg.blase.gewaehlt', { spiel: 'Schuhkarton' });
it('wechselt die Wahl auf den Schuhkarton und war nur der Stand hier veraltet, sagt die Blase „gewählt“ und nie „fehlt“', async () => {
  setzeKalenderFrei(['doppelkopf']);
  let antworte = (): void => {};
  vi.mocked(api.me).mockImplementation(() => new Promise((fertig) => { antworte = () => fertig(oeffne()); }));
  await zeige(sicht());
  await danach(karton);
  expect(screen.queryByText(t('sg.blase.fehltHier'))).toBeNull();
  await act(async () => antworte());
  expect(screen.getByText(KARTON_GEWAEHLT)).toBeInTheDocument();
  expect(screen.queryByText(t('sg.blase.fehltHier'))).toBeNull();
  expect(api.me).toHaveBeenCalledTimes(1);
});

it('wählt die Führung vor der Antwort schon wieder etwas anderes, kommt keine späte Blase zum Schuhkarton', async () => {
  setzeKalenderFrei(['doppelkopf']);
  let antworte = (): void => {};
  vi.mocked(api.me).mockImplementation(() => new Promise((fertig) => { antworte = () => fertig(oeffne()); }));
  await zeige(sicht());
  await danach(karton);
  await danach(sicht());
  await act(async () => antworte());
  expect(screen.getByText(tf('sg.blase.gewaehlt', { spiel: 'Doppelkopf' }))).toBeInTheDocument();
  expect(screen.queryByText(KARTON_GEWAEHLT)).toBeNull();
  expect(screen.queryByText(t('sg.blase.fehltHier'))).toBeNull();
});

describe.each([
  ['Schuhkarton', { spiel: 'schuhkarton' }],
  ['Browort', { spiel: 'browort' }],
  ['Golf-Reise', { spiel: 'golf', art: 'burghof', reise: true }],
])('allein, hier zuletzt %s gewählt, und im Web läuft eine Suche', (_, gemerkt) => {
  const zeigeAllein = (spielId: string): Promise<HTMLButtonElement> => {
    // Golf muss hier spielbar sein, sonst stünde die Reise gar nicht erst im Katalog.
    vi.mocked(api.games).mockResolvedValue([...LISTE.filter((s) => s.id !== 'golf'), spiel('golf')]);
    window.localStorage.setItem('brauweg.heimspiel.' + probeKonto().id, JSON.stringify(gemerkt));
    const gruppe = sicht({ fuehrt: 'k2', modus: { spiel: spielId, art: null, auffuellen: 'online' }, ...suche(spielId) });
    return zeige({ ...gruppe, mitglieder: gruppe.mitglieder.slice(1) });
  };

  it('nach Skat: Skat steht da', async () => {
    expect((await zeigeAllein('skat')).querySelector('small')!.textContent).toBe('Geschätzt ~30 s · Skat');
  });

  it('nach Poker: Hinweis, und „Gegen Bots“ ist gesperrt', async () => {
    setzeNichtHier(['easypoker']);
    const knopf = await zeigeAllein('easypoker');
    expect(knopf.querySelector('small')!.textContent).toBe(FEHLT);
    expect(screen.getByRole('button', { name: t('sg.gegenBots') })).toBeDisabled();
  });
});

it('geht nur die Antwort auf die Zusage verloren, steht trotzdem da, auf wen man wartet', async () => {
  vi.spyOn(gruppeApi, 'bereit').mockRejectedValue(new TypeError('Failed to fetch'));
  const knopf = await zeige(sicht(eiland));
  await klick(knopf);
  expect(knopf).toHaveTextContent(FEHLT);
  await danach(sicht(eiland, true));
  expect(knopf).toHaveTextContent('Warte auf Eisvogel');
});

it('lehnt der Server die Zusage ab, zählt eine spätere aus dem Web nicht als eigene', async () => {
  vi.spyOn(gruppeApi, 'bereit').mockRejectedValue(new ApiError('gameNotPlayable', 'error.gameNotPlayable', 404));
  const knopf = await zeige(sicht(eiland));
  await klick(knopf);
  await danach(sicht(eiland, true));
  expect(knopf).toHaveTextContent(FEHLT);
});

it('kam die Zusage nie an und wechselt die Wahl, zählt eine spätere aus dem Web nicht als eigene', async () => {
  vi.spyOn(gruppeApi, 'bereit').mockRejectedValue(new TypeError('Failed to fetch'));
  const knopf = await zeige(sicht(eiland));
  await klick(knopf);
  await danach(sicht());
  await danach(sicht(eiland));
  await danach(sicht(eiland, true));
  expect(knopf).toHaveTextContent(FEHLT);
});
