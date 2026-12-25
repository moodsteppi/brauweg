/** Das Kartrennen in BroRemote auf Englisch: Fernseher, Handy als Lenkrad und Controller-Beitritt einmal zeigen und nach deutschen Resten absuchen. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KartPrivat, Privat, Spieler } from '@brauweg/broremote-kern';
import { setzeSprachwahl } from '../../i18n';
import type { Rennen } from '../../minispiele/kart/rennen';

/** Gerechnet wird hier nichts: Die 3D-Bühne ist ein Platzhalter, der dem Test das Rennen und den Anstoß zum Neuzeichnen gibt. */
const buehne = vi.hoisted(() => ({ rennen: null as { current: unknown } | null, stand: (): void => undefined }));
vi.mock('../../minispiele/kart/Buehne', async (echt) => ({
  ...(await echt<typeof import('../../minispiele/kart/Buehne')>()),
  KartBuehne: ({ rennen, onStand }: { rennen: { current: unknown }; onStand: () => void }) => {
    buehne.rennen = rennen;
    buehne.stand = onStand;
    return null;
  },
}));
import KartArena, { streckeZumSeed } from './KartArena';
import { KartController } from './KartController';
import { PadBeitritt } from './PadBeitritt';

const DEUTSCH = /[äöüß„]|\b(du|dein|deine|euer|eure|der|das|ein|eine|und|oder|mit|auf|ist|noch|nicht|nur|bitte|warte|bereit|verbindung|spiel|spieler|rennen|strecke|runde|platz|ziel|zieleinlauf|handy|weg|lenken|lenkrad|pfeile|neigen|bremse|halten|kippen|quer|kreisel|kein|raus|alle|dabei|startet|drücken|taste|links|rechts|gewonnen|fernseher|verbinden)\b/i;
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
  expect(text).not.toMatch(/\b(broremote|kart|spielart)\.\w/);
}
const laufen = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  setzeSprachwahl('en');
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  Reflect.deleteProperty(navigator, 'getGamepads');
  vi.useRealTimers();
  setzeSprachwahl('de');
});

describe('Fernseher', () => {
  const bro = (id: string, name: string, verbunden = true): Spieler => ({ id, name, farbe: '#80e5cd', verbunden, bereit: true });
  const rennen = (): Rennen => buehne.rennen!.current as Rennen;
  const zeichnen = (aendern: (r: Rennen) => void): void => { act(() => { aendern(rennen()); buehne.stand(); }); };
  const aufbauen = (spieler: Spieler[], pads: number[] = []) => {
    const privat = vi.fn<(id: string, p: Privat) => void>();
    render(<KartArena id="kart" seed={1} spieler={spieler} pads={pads} verbunden eingaben={{ current: null }} privat={privat} zurLobby={() => undefined} />);
    return privat;
  };

  it('vom Start bis zum Zieleinlauf', () => {
    expect(streckeZumSeed(1)).toBe('wolkeninsel');
    aufbauen([bro('anna', 'Anna'), bro('bert', 'Bert', false)]);
    // Wer fehlt, wird erst nach dem ersten Zeichnen zum Bot; im Spiel stößt die Bühne das nächste selbst an.
    zeichnen(() => undefined);
    istEnglisch('Penguin kart race on the TV', 'Anna', 'Lap 1/3', 'Phone offline · Bot driving', 'Back to the lobby');
    zeichnen((r) => { r.zeit = 0.2; });
    istEnglisch('Go!');
    zeichnen((r) => { r.zeit = 90; for (const [i, f] of r.fahrer.entries()) f.kart.ziel = 80 + i; });
    istEnglisch('Finish · ');
    laufen(3000);
    istEnglisch('BroRemote · ', 'Cloud Island', 'Final standings');
  });

  // Bei drei Fahrern blieb das vierte Feld schwarz; bei zwei und vier gibt es keins, dort darf auch nichts stehen.
  it.each([[2, 0], [3, 1], [4, 0]])('%i Fahrer: %i Übersichten im freien Feld', (fahrer, listen) => {
    aufbauen(['Maximilian-Alexander', 'Bert', 'Charlotte', 'Dora'].slice(0, fahrer).map((n) => bro(n, n)));
    zeichnen(() => undefined);
    expect(screen.queryAllByRole('list')).toHaveLength(listen);
    if (!listen) return;
    // Das ganze Feld steht drin, Bots eingeschlossen, nach Platz geordnet.
    zeichnen((r) => { r.zeit = 90; r.fahrer[2]!.kart.ziel = 83.45; });
    const zeilen = screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(zeilen.map((z) => z.slice(0, 2))).toEqual(['1.', '2.', '3.', '4.', '5.', '6.']);
    expect(zeilen[0]).toBe(`1.${rennen().fahrer[2]!.name}1:23.45`);
    expect(zeilen.join()).toContain('Maximilian-Alexander');
    istEnglisch();
  });

  // Die schmale Tafel ist ein eigener Zweig und muss dasselbe sagen wie die breite.
  it.each([[390, 'schmal'], [1400, 'breit']])('bei %i px (%s) stehen Name, Platz, Runde und Handy-weg in der Tafel', (breite) => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(breite);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(844);
    vi.stubGlobal('innerWidth', breite);
    vi.stubGlobal('innerHeight', 844);
    aufbauen([bro('anna', 'Maximilian-Alexander'), bro('bert', 'Bert', false), bro('carl', 'Carl')]);
    zeichnen(() => undefined);
    istEnglisch('Maximilian-Alexander', 'Lap 1/3', 'Phone offline · Bot driving');
    expect(document.querySelectorAll('[class*="tafel"]')).toHaveLength(breite < 560 ? 3 : 0);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('ein Controller ohne Verbindung wird genannt', () => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true });
    aufbauen([bro('anna', 'Anna')], [0]);
    laufen(40);
    zeichnen(() => undefined);
    istEnglisch('Controller 1', 'Controller offline · Bot driving');
  });
});

describe('Handy als Lenkrad', () => {
  const kart = (x: Partial<KartPrivat> = {}): KartPrivat => ({ phase: 'rennen', countdown: 0, platz: 2, runde: 1, runden: 3, item: '', spielerzahl: 6, ...x });
  const zeige = (x: Partial<KartPrivat> = {}): void => { cleanup(); render(<KartController kart={kart(x)} senden={() => undefined} />); };

  it('nennt den Stand in jeder Phase', () => {
    zeige({ phase: 'countdown', countdown: 2 });
    istEnglisch('Starting in 2…');
    zeige({ phase: 'countdown' });
    istEnglisch('Go!');
    zeige();
    istEnglisch('Place 2 · Lap 1/3', 'No item', 'hold · press on “1”: rocket start', 'Brake', 'with brake: throw behind');
    zeige({ item: 'kreisel' });
    istEnglisch('Item roulette');
    zeige({ item: 'oel' });
    istEnglisch('Item: Oil slick');
    zeige({ phase: 'ziel' });
    istEnglisch('Finished · Place 2');
    zeige({ phase: 'ende' });
    istEnglisch('Place 2 of 6');
    zeige({ phase: 'ende', platz: 1, gewonnen: true });
    istEnglisch('You won!');
  });

  it('jede Lenkart ist beschriftet', async () => {
    zeige();
    expect(screen.getByRole('group', { name: 'Steer' }).textContent).toBe('🕹️ Joystick◀ ▶ Arrows📱 Tilt');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '◀ ▶ Arrows' })); });
    expect(screen.getByRole('button', { name: 'Left' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Right' })).toBeInTheDocument();
    istEnglisch();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '📱 Tilt' })); });
    istEnglisch('Hold your phone sideways and tilt it like a steering wheel.');
  });
});

describe('Controller am Fernseher', () => {
  const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
  let gedrueckt: Set<number>[] = [];
  beforeEach(() => {
    gedrueckt = [];
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => gedrueckt.map((an, index) => ({
        index, id: XBOX, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: an.has(i), value: an.has(i) ? 1 : 0, touched: false })),
      })),
    });
  });
  function Rahmen({ plaetze }: { plaetze: number }): React.JSX.Element {
    const [pads, setPads] = useState<number[]>([]);
    return <PadBeitritt pads={pads} setzen={setPads} frei={plaetze - pads.length} />;
  }

  it('verbinden, beitreten und losfahren', () => {
    render(<Rahmen plaetze={1} />);
    laufen(40);
    istEnglisch('CONTROLLERS ON THE TV', 'Connect Xbox, PlayStation or Switch controllers via Bluetooth or USB and press a button on each one. The browser only shows them after that.');
    gedrueckt = [new Set()];
    laufen(40);
    istEnglisch('press A', 'Press A on every controller that should race. Each controller drives its own kart.');
    gedrueckt[0].add(0);
    laufen(40);
    istEnglisch('Controller 1', 'in the race (B = leave)', 'Everyone in? Y starts the race.');
    gedrueckt = [gedrueckt[0], new Set()];
    laufen(40);
    istEnglisch('no free seat');
  });

  it('volle Lobby', () => {
    render(<Rahmen plaetze={0} />);
    laufen(40);
    istEnglisch('All four seats are taken.');
  });
});
