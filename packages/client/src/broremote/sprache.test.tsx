/**
 * BroRemote auf Englisch: Jede Ansicht dieses Bereichs einmal aufrufen und nach deutschen Resten absuchen.
 * BroTanks, die Bühne von Bro Building Battle und das Kartrennen haben eigene Proben (sprache.test.tsx in brotanks/, building/ und kart/).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ABSAGEN, type Absage, type BauPrivat, type RaumSicht, type Spieler } from '@brauweg/broremote-kern';
import { FAHIGKEITEN, FORMEN, FORM_NAMEN, MODI, type BauModus, type BauZauber } from '@brauweg/building-kern';
import { setzeSprachwahl } from '../i18n';
import type { SitzungsEreignisse } from './transport';

const draht = vi.hoisted(() => ({ app: true, e: null as SitzungsEreignisse | null, senden: vi.fn(() => true), schliessen: vi.fn() }));
vi.mock('./transport', () => ({
  hatLan: () => draht.app,
  nativLauschen: () => () => {},
  nativ: vi.fn(),
  lanGastgeber: (e: SitzungsEreignisse) => { draht.e = e; e.status('verbinden'); return { senden: draht.senden, schliessen: draht.schliessen }; },
  Verbindung: class {
    constructor(_z: unknown, e: SitzungsEreignisse) { draht.e = e; e.status('verbinden'); }
    senden = draht.senden;
    schliessen = draht.schliessen;
  },
}));
import { BroRemote } from './BroRemote';
import { formName, itemText, modusText } from './building/texte';
import { BRO_SPIELE, spielName } from './spiele';
import { absageText } from './texte';

const DEUTSCH = /[äöüß„]|\b(du|dein|deine|euer|eure|der|das|ein|eine|und|oder|mit|auf|ist|noch|nicht|nur|bitte|warte|wartet|bereit|verbindung|verbinden|verlassen|starten|spiel|spieler|runde|platz|punkte|auswahl|zahl|teil|teile|turm|gegner|links|rechts|drehen|fallen|handy|handys|einladung|einladungslink)\b/i;
/** Alles, was ein Mensch auf der Seite lesen oder vorgelesen bekommen kann. */
function sichtbares(): string {
  const teile: string[] = [];
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    for (const name of ['aria-label', 'title', 'placeholder', 'alt']) teile.push(el.getAttribute(name) ?? '');
    for (const k of Array.from(el.childNodes)) if (k.nodeType === Node.TEXT_NODE) teile.push(k.textContent ?? '');
  }
  return teile.filter((s) => s.trim()).join(' | ');
}
function istEnglisch(): void {
  const text = sichtbares();
  expect(text).not.toMatch(DEUTSCH);
  // Ein Schlüssel ohne Text stünde roh auf der Seite.
  expect(text).not.toMatch(/\b(broremote|spielart|spielwahl|game|kegeln)\.\w/);
}
const GRUENDE = Object.keys(ABSAGEN) as Absage[];
const knopf = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const link = (): string => `https://staging.brauweg-spielen.de/broremote#t=relay&r=ABC12345&k=${'a'.repeat(32)}&b=${Date.now() + 600_000}`;
const anna: Spieler = { id: 'anna', name: 'Anna', farbe: '#80e5cd', verbunden: true, bereit: true };
const bert: Spieler = { ...anna, id: 'bert', name: 'Bert', bereit: false };
const raum = (x: Partial<RaumSicht> = {}): RaumSicht => ({ raum: 'ABC12345', phase: 'lobby', abschnitt: 1, layout: 'bauen', gesperrt: false, gastgeberDa: true, einladungBis: Date.now() + 600_000, spieler: [anna, bert], ...x });
const zeige = (sicht: RaumSicht): void => act(() => draht.e!.nachricht({ art: 'raum', sicht }));

function alsGastgeber(sicht: RaumSicht): void {
  render(<BroRemote />);
  fireEvent.click(knopf(/Penguin Bowling/));
  fireEvent.click(knopf(/Open a lobby/));
  act(() => {
    draht.e!.status('verbunden');
    draht.e!.nachricht({ art: 'willkommen', rolle: 'gastgeber', raum: sicht.raum, schluessel: 'b'.repeat(32), einladung: 'a'.repeat(32) });
  });
  zeige(sicht);
}
function alsSpieler(sicht: RaumSicht): void {
  render(<BroRemote />);
  fireEvent.click(knopf(/Penguin Bowling/));
  fireEvent.click(knopf(/Join a lobby/));
  fireEvent.change(screen.getByLabelText('Your player name'), { target: { value: 'Anna' } });
  fireEvent.change(screen.getByLabelText('Invite link'), { target: { value: link() } });
  istEnglisch();
  fireEvent.click(knopf('Connect'));
  expect(screen.getByRole('heading', { name: 'Connecting' })).toBeInTheDocument();
  istEnglisch();
  act(() => {
    draht.e!.status('verbunden');
    draht.e!.nachricht({ art: 'willkommen', rolle: 'spieler', raum: sicht.raum, schluessel: 'b'.repeat(32), spieler: 'anna' });
  });
  zeige(sicht);
}

beforeEach(() => {
  draht.app = true; draht.e = null; draht.senden.mockClear(); draht.schliessen.mockClear();
  sessionStorage.clear(); history.replaceState(null, '', '/broremote');
  Element.prototype.scrollTo = vi.fn();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); setzeSprachwahl('de'); });

describe('auf Deutsch', () => {
  it('stehen Items, Spielarten und Bauteile wortgleich zum Spielkern', () => {
    for (const art of Object.keys(FAHIGKEITEN) as BauZauber[]) {
      expect([itemText(art, 'name'), itemText(art, 'kurz'), itemText(art, 'text')]).toEqual([FAHIGKEITEN[art].name, FAHIGKEITEN[art].kurz, FAHIGKEITEN[art].beschreibung]);
    }
    for (const modus of Object.keys(MODI) as BauModus[]) {
      expect([modusText(modus, 'name'), modusText(modus, 'regel')]).toEqual([MODI[modus].name, MODI[modus].regel]);
    }
    expect(FORMEN.map(formName)).toEqual(FORMEN.map((f) => FORM_NAMEN[f]));
  });

  it('steht jede Absage wortgleich zum Raum im Wörterbuch', () => {
    for (const grund of GRUENDE) expect(absageText({ grund, text: 'ohne Eintrag' })).toBe(ABSAGEN[grund]);
  });

  it('heißen die Spiele wie bisher', () => {
    expect(BRO_SPIELE.map((g) => spielName(g.id))).toEqual(['Bro Building Battle', 'BroTanks', 'Pinguin-Kegeln', 'Pinguin-Kartrennen']);
  });
});

describe('auf Englisch', () => {
  beforeEach(() => setzeSprachwahl('en'));

  it('hat jede Absage des Raums einen englischen Satz', () => {
    for (const grund of GRUENDE) {
      const satz = absageText({ grund, text: 'ohne Eintrag' });
      expect(satz).not.toBe('ohne Eintrag');
      expect(satz).not.toMatch(DEUTSCH);
    }
    // Ein neuerer Server kann einen Grund schicken, den dieses Gerät noch nicht kennt.
    expect(absageText({ grund: 'neu', text: 'Satz vom Server' })).toBe('Satz vom Server');
    expect(absageText({ text: 'Satz vom Server' })).toBe('Satz vom Server');
  });

  it('zeigt das Handy, warum es draußen ist', () => {
    alsSpieler(raum({ spiel: 'kegeln' }));
    act(() => draht.e!.nachricht({ art: 'fehler', grund: 'eingabe', text: ABSAGEN.eingabe }));
    expect(screen.getByRole('alert')).toHaveTextContent('This input does not fit the controller.');
    act(() => draht.e!.nachricht({ art: 'beendet', grund: 'entfernt', text: ABSAGEN.entfernt }));
    expect(screen.getByRole('alert')).toHaveTextContent('You were removed from the lobby.');
    istEnglisch();
  });

  it('folgen Spielnamen und Bauteile der Sprache', () => {
    expect(BRO_SPIELE.map((g) => spielName(g.id))).toEqual(['Bro Building Battle', 'BroTanks', 'Penguin Bowling', 'Penguin Kart Racing']);
    expect(FORMEN.map(formName)).toEqual(['Beam', 'Square', 'Stairs', 'Crown', 'Hook', 'Corner', 'Step']);
  });

  it.each([['kegeln', 'Penguin Bowling'], ['kart', 'Penguin Kart Racing'], ['brotanks', 'BroTanks']])('führt der Einstieg von %s samt Anleitung durch die Lobby', (spiel, name) => {
    render(<BroRemote />);
    istEnglisch();
    fireEvent.click(knopf(new RegExp(name)));
    fireEvent.click(knopf(/How to play/));
    expect(screen.getByRole('heading', { name: 'Playing together' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name })).toHaveLength(2);
    expect(document.querySelector('.br-aktionsraster')).toHaveTextContent(spiel === 'kart' ? 'A normal race on this device.' : /bots/);
    istEnglisch();
  });

  it.each([true, false])('koppelt Bro Building Battle (in der App: %s)', (app) => {
    draht.app = app;
    render(<BroRemote />);
    fireEvent.click(knopf(/Bro Building Battle/));
    if (app) {
      fireEvent.click(knopf(/Connect a controller/));
      expect(screen.getByText('Connect')).toBeInTheDocument();
    } else expect(screen.getByText('Open Bro Building Battle in the Brauweg app on both phones.')).toBeInTheDocument();
    istEnglisch();
  });

  it('wartet der Gastgeber von Bro Building Battle auf den Controller', () => {
    render(<BroRemote />);
    fireEvent.click(knopf(/Bro Building Battle/));
    fireEvent.click(knopf(/Open the playing field/));
    act(() => draht.e!.status('verbunden'));
    zeige(raum({ spiel: 'building', spieler: [] }));
    expect(screen.getByText('Game mode · Height Race')).toBeInTheDocument();
    istEnglisch();
    zeige(raum({ spiel: 'building', spieler: [anna] }));
    expect(knopf('Start the next round')).toBeEnabled();
    istEnglisch();
  });

  it('nennt der Einstieg einen ungültigen Link', () => {
    render(<BroRemote />);
    fireEvent.click(knopf(/BroTanks/));
    fireEvent.click(knopf(/Join a lobby/));
    fireEvent.change(screen.getByLabelText('Your player name'), { target: { value: 'Anna' } });
    fireEvent.change(screen.getByLabelText('Invite link'), { target: { value: 'x' } });
    fireEvent.click(knopf('Connect'));
    expect(screen.getByRole('alert')).toHaveTextContent('This invite link is invalid or has expired.');
    istEnglisch();
  });

  it('zeigt der große Bildschirm Lobby, Rückfragen und Verbindungsanzeige', () => {
    alsGastgeber(raum({ spiel: 'kegeln' }));
    act(() => draht.e!.qualitaet!({ ping: 48, schwankung: 6, versuch: 0 }));
    expect(screen.getByLabelText('Server ping: 48 ms')).toBeInTheDocument();
    expect(screen.getByText('Valid for 10 minutes')).toBeInTheDocument();
    expect(screen.getByText('Short · 5 frames')).toBeInTheDocument();
    expect(screen.getByText('Not ready yet')).toBeInTheDocument();
    expect(screen.getByText('Seat 3')).toBeInTheDocument();
    istEnglisch();
    fireEvent.click(screen.getByLabelText('Remove Bert'));
    expect(screen.getByRole('heading', { name: 'Remove Bert from the lobby?' })).toBeInTheDocument();
    istEnglisch();
    fireEvent.click(screen.getByText('Stay here'));
    fireEvent.click(knopf('End the lobby'));
    expect(screen.getByRole('heading', { name: 'End the lobby for everyone?' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Stay here'));
    // Ohne `spiel` ist es das Bauspiel: Spielart samt Regel.
    zeige(raum({ abschnitt: 2, gesperrt: true, einladungBis: Date.now() + 30_000 }));
    expect(screen.getByText('Valid for 1 minute')).toBeInTheDocument();
    expect(screen.getByText(/^Build up to 16 meters/)).toBeInTheDocument();
    istEnglisch();
    act(() => { draht.e!.qualitaet!({ ping: null, schwankung: 0, versuch: 2 }); draht.e!.status('wiederverbinden'); });
    expect(screen.getByLabelText('Attempt 2: Reconnecting')).toBeInTheDocument();
    expect(screen.getByText('Getting you connected again.')).toBeInTheDocument();
    istEnglisch();
  });

  it('läuft der Verbindungstest am großen Bildschirm', () => {
    alsGastgeber(raum({ phase: 'test' }));
    expect(screen.getAllByText('Rotate: 0 · Drop: 0')).toHaveLength(2);
    istEnglisch();
    zeige(raum({ phase: 'test', abschnitt: 2, layout: 'auswahl' }));
    act(() => draht.e!.nachricht({ art: 'eingabe', spieler: 'anna', abschnitt: 2, folge: 1, aktion: { art: 'wahl', wert: 1 } }));
    expect(screen.getByText(/Choice: Lightning/)).toBeInTheDocument();
    expect(screen.getByText(/Choice: open/)).toBeInTheDocument();
    istEnglisch();
    fireEvent.click(screen.getAllByRole('button', { name: 'Test a private message' })[0]);
    expect(draht.senden).toHaveBeenLastCalledWith(expect.objectContaining({ daten: expect.objectContaining({ hinweis: 'hallo', inventar: ['stern'] }) }));
  });

  it('zeigt das Handy Lobby und Verbindungstest', () => {
    alsSpieler(raum({ spiel: 'kegeln', spieler: [{ ...anna, bereit: false }] }));
    expect(screen.getByRole('heading', { name: 'Your lobby' })).toBeInTheDocument();
    expect(screen.getByText('Anna (you)')).toBeInTheDocument();
    expect(knopf("I'm ready")).toBeInTheDocument();
    istEnglisch();
    zeige(raum({ phase: 'test', abschnitt: 2, layout: 'auswahl' }));
    act(() => draht.e!.nachricht({ art: 'privat', abschnitt: 2, daten: { leben: 3, punkte: 42, amZug: true, hinweis: 'hallo', inventar: ['stern'] } }));
    // Der große Bildschirm schickt Kennungen, das Handy spricht seine eigene Sprache.
    expect(screen.getByText('Hi Anna! Only your controller can see this message.')).toBeInTheDocument();
    expect(screen.getByText('Star', { selector: 'p' })).toBeInTheDocument();
    expect(knopf(/Lightning/)).toBeInTheDocument();
    expect(screen.getByText("♥ 3 · Points 42 · It's your turn")).toBeInTheDocument();
    istEnglisch();
  });

  it('steuert das Handy den Turm mit Items', () => {
    const bau: BauPrivat = { form: 0, hoehe: 12.4, restzeit: 80, phase: 'spiel', countdown: 0, platz: 1, fertig: false, gewonnen: false, verbraucht: 8, itemIn: 3 };
    const spielt = (neu: Partial<BauPrivat>, leben?: number): void => act(() => draht.e!.nachricht({ art: 'privat', abschnitt: 2, daten: { leben, bau: { ...bau, ...neu } } }));
    alsSpieler(raum({ phase: 'spiel', abschnitt: 2, gesperrt: true, partie: { id: 'runde', seed: 42, modus: 'standfest' } }));
    expect(screen.getByText('Starting in a moment.')).toBeInTheDocument();
    spielt({}, 2);
    expect(screen.getByText('12.4 meters')).toBeInTheDocument();
    expect(screen.getByText('Time left 1:20')).toBeInTheDocument();
    expect(screen.getByText('Random item in 3 s')).toBeInTheDocument();
    expect(screen.getByTitle('Next piece: Beam')).toBeInTheDocument();
    expect(knopf('Rotate')).toBeInTheDocument();
    istEnglisch();
    spielt({ item: { art: 'eis', nummer: 1 }, itemBereit: true, anker: 2.2, schwereWartet: true, eisWartet: true, steinWartet: true }, 2);
    expect(knopf('Use Black Ice')).toBeEnabled();
    expect(screen.getByText('Next piece: triple weight · Black Ice · Stone Seal')).toBeInTheDocument();
    expect(screen.getByText('Tower Anchor active · 3 s')).toBeInTheDocument();
    istEnglisch();
    spielt({ item: { art: 'plattform', nummer: 2 }, itemBereit: true, platzierung: { x: 0, y: 4, rest: 9, gueltig: true } }, 2);
    expect(screen.getByText('Move the platform to a free spot. 9 s left.')).toBeInTheDocument();
    istEnglisch();
    spielt({ zielCountdown: 2 }, 2);
    expect(screen.getByText('No new pieces until you win.')).toBeInTheDocument();
    istEnglisch();
    spielt({ phase: 'countdown', countdown: 3 }, 2);
    expect(screen.getByText('Ready? 3')).toBeInTheDocument();
    spielt({ phase: 'pause' }, 2);
    expect(screen.getByText('The game is paused.')).toBeInTheDocument();
    spielt({ fertig: true }, 0);
    expect(screen.getByText('Watch the others build.')).toBeInTheDocument();
    istEnglisch();
  });
});
