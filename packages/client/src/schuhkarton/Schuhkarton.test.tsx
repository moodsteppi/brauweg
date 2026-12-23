import type { AnClient, AnServer, Lobby } from '@brauweg/schuhkarton-kern/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/runde';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api';
import Schuhkarton, { saubererCode } from './Schuhkarton';

const me = vi.hoisted(() => vi.fn());
vi.mock('../api', async (echt) => { const m = await echt<typeof import('../api')>(); return { ...m, api: { ...m.api, me } }; });
// jsdom kann keinen Ton; der Anschluss hat seinen eigenen Test.
vi.mock('./klanganschluss', () => ({ verbindeKlang: () => () => undefined }));
const offen = vi.hoisted(() => ({ wert: true }));
vi.mock('../umfang', async (echt) => ({ ...(await echt<typeof import('../umfang')>()), imUmfang: () => offen.wert }));

class Leitung {
  static letzte: Leitung | null = null;
  readyState = 1;
  gesendet: AnServer[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) { Leitung.letzte = this; }
  send(t: string): void { this.gesendet.push(JSON.parse(t) as AnServer); }
  close(): void { this.readyState = 3; }
}
const sag = (n: AnClient): void => act(() => Leitung.letzte!.onmessage!({ data: JSON.stringify(n) }));
const lobby = (mehr: Partial<Lobby> = {}): AnClient => ({ t: 'lobby', lobby: {
  code: 'ABC234', ich: 'p1', gastgeber: 'p1', plaetze: 3, alien: 'zufall', laeuft: false,
  leute: [{ id: 'p1', name: 'Bo', da: true }, { id: 'p2', name: 'Kim', da: false }], ...mehr } });
const hinein = async (mehr: Partial<Lobby> = {}): Promise<void> => {
  render(<Schuhkarton />);
  await screen.findByDisplayValue('Bo');
  fireEvent.click(screen.getByRole('button', { name: 'Eigenen Raum aufmachen' }));
  act(() => Leitung.letzte!.onopen!());
  sag({ t: 'zugang', code: 'ABC234', schluessel: 'a'.repeat(48), ich: 'p1' });
  sag(lobby(mehr));
};

beforeEach(() => {
  offen.wert = true;
  me.mockReset().mockResolvedValue({ displayName: 'Bo' });
  sessionStorage.clear();
  history.replaceState(null, '', '/schuhkarton');
  vi.stubGlobal('WebSocket', Leitung);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Eingang', () => {
  it('übernimmt den Code aus dem Link und tritt damit bei', async () => {
    history.replaceState(null, '', '/schuhkarton?raum=abc234');
    render(<Schuhkarton />);
    await screen.findByDisplayValue('Bo');
    fireEvent.click(screen.getByRole('button', { name: 'Mitspielen' }));
    act(() => Leitung.letzte!.onopen!());
    expect(Leitung.letzte!.url).toMatch(/\/ws\/schuhkarton$/);
    expect(Leitung.letzte!.gesendet[0]).toMatchObject({ t: 'beitreten', name: 'Bo', code: 'ABC234' });
  });

  it('lässt auch ohne Konto spielen', async () => {
    me.mockRejectedValue(new ApiError('unauthorized', 'fehler.anmelden', 401));
    render(<Schuhkarton />);
    expect(await screen.findByDisplayValue('Gast')).toBeInTheDocument();
  });

  it('bietet nichts an, wo Schuhkarton nicht freigeschaltet ist', async () => {
    offen.wert = false;
    render(<Schuhkarton />);
    expect(await screen.findByText('Schuhkarton gibt es hier noch nicht.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eigenen Raum aufmachen' })).toBeNull();
  });

  it('verzeiht Kleinbuchstaben und Leerzeichen im Code', () => {
    expect(saubererCode(' abc 234x9')).toBe('ABC234');
  });
});

describe('Lobby', () => {
  it('zeigt Code, Leute und freie Plätze; der Gastgeber wählt das Alien und startet', async () => {
    await hinein();
    expect(screen.getByText('ABC234')).toBeInTheDocument();
    expect(location.search).toBe('?raum=ABC234');
    expect(screen.getByText('gerade weg')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '2' })).toBeEnabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Kim' }));
    fireEvent.click(screen.getByRole('button', { name: 'Los gehts' }));
    expect(Leitung.letzte!.gesendet.slice(1)).toEqual([{ t: 'alien', wer: 'p2' }, { t: 'start' }]);
  });

  it('lässt Gäste zusehen, aber nichts verstellen', async () => {
    await hinein({ gastgeber: 'p2' });
    expect(screen.queryByRole('button', { name: 'Los gehts' })).toBeNull();
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled();
  });

  it('sagt, warum etwas nicht ging', async () => {
    await hinein();
    sag({ t: 'fehler', grund: 'nurGastgeber', fatal: false });
    expect(screen.getByRole('alert')).not.toBeEmptyDOMElement();
  });
});

describe('Runde', () => {
  const zeige = (rolle: 'mensch' | 'alien', bisEnde = false): void => {
    const runde = new Runde({ startwert: 1, sitze: [{ rolle: 'alien', name: 'A', bot: rolle !== 'alien' }, { rolle: 'mensch', name: 'M', bot: rolle === 'alien' }] });
    do runde.schritt(); while (bisEnde && !runde.vorbei);
    sag(lobby({ laeuft: true }));
    sag({ t: 'sicht', voll: true, s: runde.sichtFuer(rolle === 'alien' ? 0 : 1) });
  };
  // jsdom hat kein WebGL. Genau das muss die Oberfläche aushalten: Uhr und Knöpfe bleiben.
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined); });

  it('Mensch: Uhr, Wünsche und zwei Knöpfe, auch ohne WebGL', async () => {
    await hinein();
    zeige('mensch');
    expect(screen.getByRole('timer')).toHaveTextContent('1:15');
    expect(screen.getByText('Wünsche')).toBeInTheDocument();
    expect(screen.getByText(/WebGL fehlt/)).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['', 'ZeichenQ', 'BenutzenE']);
  });

  it('Alien: Herzen statt Wünsche; der Knopf öffnet das Regal', async () => {
    await hinein();
    zeige('alien');
    expect(screen.queryByText('Wünsche')).toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: /Geschenk/ }));
    expect(Leitung.letzte!.gesendet.at(-1)).toEqual({ t: 'tun', a: { art: 'regal', auf: true } });
  });

  it('Ende: ohne Wertung kein erfundener Sieger, und der Gastgeber kann noch einmal', async () => {
    await hinein();
    zeige('mensch', true);
    expect(screen.getByRole('dialog', { name: 'Runde zu Ende' })).not.toHaveTextContent(/Gewonnen|Verloren/);
    fireEvent.click(screen.getByRole('button', { name: 'Nochmal' }));
    expect(Leitung.letzte!.gesendet.at(-1)).toEqual({ t: 'nochmal' });
  });
});
