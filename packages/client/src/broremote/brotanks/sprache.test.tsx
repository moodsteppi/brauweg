/** BroTanks auf Englisch: Jede Ansicht am großen Bildschirm, am Handy und gegen Bots einmal aufrufen und nach deutschen Resten absuchen. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArtiPrivat, Privat, Spieler, TanksErgebnis, TanksOptionen, TanksVerlauf } from '@brauweg/broremote-kern';
import { setzeSprachwahl } from '../../i18n';

vi.mock('../../api', () => ({ api: { tanksVerlauf: vi.fn(), tanksStart: vi.fn(), tanksErgebnis: vi.fn() } }));
import { api } from '../../api';
import { KARTEN } from './gelaende';
import { TanksPartie } from './partie';
import { WAFFEN } from './regeln';
import TanksArena, { type EingabeEmpfang } from './TanksArena';
import { TanksGarage, TanksWertung } from './TanksGarage';
import { TanksSolo } from './TanksSolo';
import { waffenText, weltText } from './texte';
import { WELTEN } from './welten';
import { ZielController } from './ZielController';

const DEUTSCH = /[äöüß„]|\b(du|dein|deine|euer|eure|der|das|ein|eine|und|oder|mit|auf|ist|noch|nicht|nur|bitte|warte|bereit|verbindung|spiel|spieler|runde|runden|partie|partien|platz|karte|welt|insel|inseln|panzer|waffe|waffen|schuss|treffer|schaden|sieg|siege|seriensieg|seriensiege|zug|zielt|beginnt|gewinnt|winkel|vorrat|leben|lebenspunkte|fahren|feuer|gegner|links|rechts|konto|windstill|raus|von|lackierung|werkstatt|haptik|aus)\b/i;
/** Alles, was ein Mensch auf der Seite lesen oder vorgelesen bekommen kann. */
function sichtbares(): string {
  const teile: string[] = [];
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    for (const name of ['aria-label', 'title', 'placeholder', 'alt']) teile.push(el.getAttribute(name) ?? '');
    for (const k of Array.from(el.childNodes)) if (k.nodeType === Node.TEXT_NODE) teile.push(k.textContent ?? '');
  }
  return teile.filter((s) => s.trim()).join(' | ');
}
function istEnglisch(...enthaelt: string[]): void {
  const text = sichtbares();
  for (const satz of enthaelt) expect(text).toContain(satz);
  expect(text).not.toMatch(DEUTSCH);
  // Ein Schlüssel ohne Text stünde roh auf der Seite.
  expect(text).not.toMatch(/\b(broremote|brotanks)\.\w/);
}
const knopf = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const VERLAUF: TanksVerlauf = { konto: 'k1', restMuenzen: 45, designs: ['klassisch', 'kupfer'], statistik: { partien: 2, siege: 1, schaden: 80, schuesse: 4, treffer: 3 } };
const ERGEBNIS: TanksErgebnis = { modus: 'einzel', spielerzahl: 2, bots: 1, stufe: 'mittel', gewonnen: true, aufgegeben: false, platz: 1, schaden: 100, schuesse: 4, treffer: 3, dauer: 50 };
const arti = (x: Partial<ArtiPrivat> = {}): ArtiPrivat => ({
  phase: 'zielen', amZug: true, zug: 3, rest: 18, inZuegen: 0, winkel: 60, staerke: 50, waffe: 0,
  munition: [-1, 3, 2, 2, 1, 2, 1, 1, 1, 2, 1], lp: 70, tank: 30, wind: -4, runde: 1, platz: 1, raus: false, gewonnen: false,
  items: [1, 1, 1, 1], teleportZiele: [15, 16], itemGenutzt: false, ...x,
});

beforeEach(() => {
  setzeSprachwahl('en');
  vi.mocked(api.tanksVerlauf).mockRejectedValue(new Error('offline'));
  vi.mocked(api.tanksStart).mockResolvedValue({ konto: 'k1', partie: 'p1' });
  vi.mocked(api.tanksErgebnis).mockResolvedValue({ muenzen: 15, wiederholt: false });
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); localStorage.clear(); setzeSprachwahl('de'); });

it('auf Deutsch stehen Waffen und Schlachtfelder wortgleich zum Spielkern', () => {
  setzeSprachwahl('de');
  expect(WAFFEN.map((_, i) => [waffenText(i, 'name'), waffenText(i, 'kurz')])).toEqual(WAFFEN.map((w) => [w.name, w.kurz]));
  expect(WELTEN.map((_, i) => weltText(i, 'name'))).toEqual([...KARTEN]);
});

describe('Bühne', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const laufen = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };
  const bro = (id: string, name: string, team?: 0 | 1): Spieler => ({ id, name, farbe: '#80e5cd', verbunden: true, bereit: true, ...(team === undefined ? {} : { team }) });
  const ANNA = bro('anna', 'Anna'), BERT = bro('bert', 'Bert'), DU = bro('du', 'You');

  function aufbauen(spieler: Spieler[], x: { lokal?: boolean; optionen?: TanksOptionen } = {}) {
    const privat = vi.fn<(id: string, p: Privat) => void>(), eingaben = { current: null as EingabeEmpfang | null };
    const el = (s: Spieler[], verbunden: boolean): React.JSX.Element => <TanksArena id="insel" seed={7} spieler={s} {...x} verbunden={verbunden} eingaben={eingaben} privat={privat} zurLobby={() => undefined} />;
    const r = render(el(spieler, true));
    const letzte = (id: string): ArtiPrivat => privat.mock.calls.filter((c) => c[0] === id).at(-1)![1].arti!;
    const dran = (): Spieler => spieler.find((s) => letzte(s.id).amZug)!;
    const feuern = (): void => { const id = dran().id; act(() => eingaben.current!(id, { art: 'feuer', zug: letzte(id).zug, winkel: 45, staerke: 60, waffe: 0 })); laufen(100); };
    /** Schießt so lange reihum, bis `id` am Zug ist. */
    const bisDran = (id: string): void => {
      for (let i = 0; i < 4 && !letzte(id).amZug; i++) { feuern(); for (let k = 0; k < 40 && letzte(id).phase !== 'zielen'; k++) laufen(250); }
      expect(letzte(id).amZug).toBe(true);
    };
    return { dran, feuern, bisDran, neu: (s: Spieler[], verbunden = true) => r.rerender(el(s, verbunden)) };
  }

  it('Countdown, Zielen, Flug, Pause und Abbruchfrage', () => {
    const { dran, feuern, neu } = aufbauen([ANNA, BERT]);
    istEnglisch('GET READY', ' goes first. Aim with your phone, fire with the big button.', 'Round 1 / 12', 'Island with 2 bros, wind', 'Phones do the aiming.', '♥ 100 · 0 damage');
    laufen(3500);
    istEnglisch(`${dran().name} is aiming`, `${dran().name}'s weapon`, 'Snowball', 'Turn order');
    feuern();
    istEnglisch('Shot in the air…');
    let nachlauf = false;
    for (let i = 0; i < 60 && !nachlauf; i++) { laufen(250); istEnglisch(); nachlauf = sichtbares().includes('The next player is up in a moment.'); }
    expect(nachlauf).toBe(true);
    fireEvent.click(knopf('Pause the game'));
    laufen(300);
    istEnglisch('CEASEFIRE', 'Take a breather.', 'A short ceasefire.');
    fireEvent.click(screen.getAllByRole('button', { name: 'Resume' })[0]);
    fireEvent.click(knopf('Open the big stage'));
    istEnglisch('Close the big stage', 'Turn sound on');
    fireEvent.click(knopf('Back to the lobby'));
    expect(within(screen.getByRole('dialog', { name: 'Cancel this match?' })).getByRole('button', { name: 'Back to the lobby' })).toBeInTheDocument();
    istEnglisch();
    neu([ANNA, BERT], false);
    istEnglisch('Reconnecting to the host.');
  });

  it('wer fehlt, wird genannt, und das Ergebnis nennt den Sieger', () => {
    const { dran, neu } = aufbauen([ANNA, BERT]);
    laufen(3500);
    const weg = dran(), sieger = weg === ANNA ? BERT : ANNA;
    neu([ANNA, BERT].map((s) => (s === weg ? { ...s, verbunden: false } : s)));
    laufen(300);
    istEnglisch(`Waiting for ${weg.name}.`);
    fireEvent.click(knopf('Continue without the missing players'));
    laufen(300);
    istEnglisch(`${sieger.name} wins!`, 'THE ISLAND HAS SPOKEN', 'Last one standing on the island.', 'Left the match', 'Set up a rematch', 'Island with 1 bro, wind');
  });

  it('allein gegen Bots spricht die Bühne einen selbst an', () => {
    const { dran, bisDran, neu } = aufbauen([DU, BERT], { lokal: true });
    const start = sichtbares();
    istEnglisch('The controls are below the playing field.', 'You control your tank below.');
    laufen(3500);
    expect(start).toContain(dran() === DU ? 'You go first.' : 'Bert goes first.');
    bisDran('du');
    laufen(300);
    istEnglisch("You're aiming", 'Your weapon');
    bisDran('bert');
    neu([DU, { ...BERT, verbunden: false }]);
    laufen(300);
    fireEvent.click(knopf('Continue without the missing players'));
    laufen(300);
    istEnglisch('You win!');
    expect(sichtbares()).not.toContain('You wins');
  });

  it('eine Serie zählt Partien und Siege und endet mit dem Serienstand', () => {
    aufbauen([ANNA, { ...BERT, verbunden: false }], { optionen: { modus: 'einzel', serie: 3 } });
    istEnglisch('Match 1 of 3 · ', '0 matches won');
    fireEvent.click(knopf('Continue without the missing players'));
    laufen(300);
    istEnglisch('STANDINGS SO FAR', '1 match won', 'Leave the series');
    fireEvent.click(knopf('Start the next match'));
    laufen(300);
    istEnglisch('Match 2 of 3 · ');
    fireEvent.click(knopf('Continue without the missing players'));
    laufen(300);
    istEnglisch('SERIES DECIDED', 'Series win: Anna', '2 matches won');
  });

  it('Teamkampf, Rundengrenze und falsche Plätze', () => {
    const schritt = TanksPartie.prototype.schritt;
    // Niemand schießt: Die Züge laufen gerafft ab, bis die Grenze entscheidet (wie in TanksArena.test.tsx).
    const raffer = vi.spyOn(TanksPartie.prototype, 'schritt').mockImplementation(function (this: TanksPartie) { for (let i = 0; i < 200; i++) schritt.call(this); });
    try {
      aufbauen([ANNA, BERT]);
      laufen(20_000);
      istEnglisch('After 12 rounds, health decides, then damage.');
    } finally { raffer.mockRestore(); }
    cleanup();
    aufbauen([bro('a', 'Anna', 0), bro('b', 'Bert', 0), bro('c', 'Cleo', 1), bro('d', 'Dora', 1)], { optionen: { modus: 'team', serie: 1, karte: 4 } });
    istEnglisch('Team Turquoise', 'Team Gold', 'Summit Fort');
    cleanup();
    render(<TanksArena id="falsch" seed={7} spieler={[ANNA, BERT]} optionen={{ modus: 'team', serie: 1 }} verbunden eingaben={{ current: null }} privat={() => undefined} zurLobby={() => undefined} />);
    istEnglisch('Please check the seats and teams in the lobby.', 'Back to the lobby');
  });

  it('eine Übungsrunde zeigt Bühne und Steuerung zusammen', async () => {
    render(<TanksSolo zurueck={() => undefined} />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(knopf('Play against bots'));
    laufen(3500);
    await act(async () => { await Promise.resolve(); });
    istEnglisch('Your controls', 'Bot Bruno');
    expect(screen.getByRole('region', { name: 'Your tank controls' })).toBeInTheDocument();
  });
});

describe('Handy', () => {
  it.each<[string, Partial<ArtiPrivat>]>([
    ['Your turn · 18 s', {}],
    ["You're up next", { amZug: false, inZuegen: 1, wind: 0 }],
    ["You're up in 3 turns", { amZug: false, inZuegen: 3, schild: true }],
    ['Starting soon · 2', { phase: 'countdown', amZug: false, rest: 2 }],
    ['The game is paused', { phase: 'pause', amZug: false }],
    ["You're watching", { amZug: false, raus: true, lp: 0 }],
    ['You won!', { phase: 'ende', amZug: false, gewonnen: true }],
    ['Place 2', { phase: 'ende', amZug: false, platz: 2, serie: { runde: 1, maximal: 3, siege: 1, fertig: false, gewonnen: false } }],
  ])('zeigt „%s“', (kopf, x) => {
    render(<ZielController arti={arti(x)} senden={() => undefined} />);
    expect(screen.getByText(kopf)).toBeInTheDocument();
    istEnglisch();
  });

  it('nennt alle Waffen, Items und Knöpfe', () => {
    render(<ZielController arti={arti()} senden={() => undefined} />);
    istEnglisch('Open arsenal · 11 weapons ready', 'Glacier Hammer', '3 available', 'Shield: Blocks one impact, 1 left', 'Fuel 30 percent', '70 health', 'Set your aim, then fire.');
    fireEvent.click(knopf(/^Teleport: Safe spot/));
    istEnglisch('Landing spot on the battlefield', '23% from the left', 'Teleport here', 'Cancel');
    fireEvent.click(knopf('Haptics on'));
    expect(knopf('Haptics off')).toBeInTheDocument();
    fireEvent.click(knopf('Next weapon'));
    istEnglisch('Splits into three fish at the top.');
    fireEvent.click(knopf('FIRE'));
    istEnglisch('Shot in the air…', 'Pick your weapon ahead of time.');
  });

  it('nennt den Stand der Items und der Serie', () => {
    const r = render(<ZielController arti={arti({ itemGenutzt: true, munition: [-1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })} senden={() => undefined} />);
    istEnglisch('Item used this turn', 'Open arsenal · 1 weapon ready');
    r.rerender(<ZielController arti={arti({ schild: true })} senden={() => undefined} />);
    istEnglisch('Shield active');
    r.rerender(<ZielController arti={arti({ phase: 'ende', amZug: false, serie: { runde: 1, maximal: 3, siege: 0, fertig: false, gewonnen: false } })} senden={() => undefined} />);
    istEnglisch('Match 1 is over. 0 matches won. The host starts the next match.');
    r.rerender(<ZielController arti={arti({ phase: 'ende', amZug: false })} senden={() => undefined} />);
    istEnglisch('The host can set up a rematch.');
  });
});

describe('Werkstatt', () => {
  it('das Menü zeigt Bots, Spielarten, Schlachtfelder und Garage', async () => {
    vi.mocked(api.tanksVerlauf).mockResolvedValue(VERLAUF);
    render(<TanksSolo zurueck={() => undefined} />);
    expect(await screen.findByText('YOUR ACCOUNT')).toBeInTheDocument();
    istEnglisch('BOT WORKSHOP', '1 bot', '2 bots', 'Free for all', 'Amber Dunes', '✦ Surprise', '45 more coins possible today', '75%', 'Copper Kettle', 'Selected ✓', 'Choose this paint', '3 wins');
    fireEvent.click(knopf(/^2 vs\. 2 team battle/));
    fireEvent.click(knopf(/^Best of 3/));
    istEnglisch('Team lineup', 'You + Bot Bruno vs. Bot Frida + Bot Oskar', 'Two bros per team.', 'After three matches at most');
  });

  it('die Garage gleicht vorgemerkte Ergebnisse ab', async () => {
    localStorage.setItem('brauweg.brotanks.chronik.v1', JSON.stringify([{ partie: 'p1', am: '2026-12-25T10:00:00.000Z', ergebnis: ERGEBNIS, konto: 'k1' }]));
    vi.mocked(api.tanksVerlauf).mockResolvedValue(VERLAUF);
    vi.mocked(api.tanksErgebnis).mockRejectedValueOnce(new Error('offline'));
    render(<TanksGarage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sync results (1)' }));
    expect(await screen.findByText('No connection to your account yet. Your results stay queued here.')).toBeInTheDocument();
    istEnglisch();
    fireEvent.click(knopf('Sync results (1)'));
    expect(await screen.findByText('Your results are synced.')).toBeInTheDocument();
    istEnglisch();
  });

  const ENDE: Partial<ArtiPrivat> = { phase: 'ende', amZug: false, gewonnen: true, schaden: 100, treffer: 3, schuesse: 4 };
  it.each<[string, () => void]>([
    ['Saved to your account. +15 coins.', () => undefined],
    ['Saved to your account. +0 coins (daily limit reached or match too short).', () => { vi.mocked(api.tanksErgebnis).mockResolvedValue({ muenzen: 0, wiederholt: false }); }],
    ['Queued on this device. You can try syncing it again in your garage.', () => { vi.mocked(api.tanksErgebnis).mockRejectedValue(new Error('offline')); }],
    ['Saved on this device. To earn coins, be signed in and online when the match starts.', () => { vi.mocked(api.tanksStart).mockRejectedValue(new Error('offline')); }],
  ])('der Bericht meldet „%s“', async (satz, vorher) => {
    vorher();
    const el = (x: Partial<ArtiPrivat>): React.JSX.Element => <TanksWertung partie="p1" arti={arti(x)} modus="einzel" spielerzahl={2} bots={1} stufe="mittel" />;
    const r = render(el({}));
    r.rerender(el(ENDE));
    expect(await screen.findByText(satz)).toBeInTheDocument();
    istEnglisch('Your match report', 'Damage: 100 · Hits: 3 · Shots: 4');
  });

  it('der Bericht sagt, wenn die Partie woanders begann', () => {
    render(<TanksWertung partie="p1" arti={arti(ENDE)} modus="einzel" spielerzahl={2} bots={1} stufe="mittel" />);
    istEnglisch("This match wasn't started on this device. No further result was saved.");
  });
});
