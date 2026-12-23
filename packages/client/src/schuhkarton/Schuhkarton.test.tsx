import type { AnClient, AnServer, Lobby } from '@brauweg/schuhkarton-kern/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/runde';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api';
import { saubererCode } from './oberflaeche/rahmen/Eingang';
import Schuhkarton from './Schuhkarton';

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
  fireEvent.click(screen.getByRole('button', { name: 'Raum anlegen' }));
  act(() => Leitung.letzte!.onopen!());
  sag({ t: 'zugang', code: 'ABC234', schluessel: 'a'.repeat(48), ich: 'p1' });
  sag(lobby(mehr));
};

beforeEach(() => {
  offen.wert = true;
  me.mockReset().mockResolvedValue({ displayName: 'Bo' });
  sessionStorage.clear();
  localStorage.clear();
  localStorage.setItem('schuhkarton-anleitung', '1');
  history.replaceState(null, '', '/schuhkarton');
  vi.stubGlobal('WebSocket', Leitung);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Eingang', () => {
  it('übernimmt den Code aus dem Link und tritt damit bei', async () => {
    history.replaceState(null, '', '/schuhkarton?raum=abc234');
    render(<Schuhkarton />);
    await screen.findByDisplayValue('Bo');
    fireEvent.click(screen.getByRole('button', { name: 'Raum ABC234 beitreten' }));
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
    expect(screen.queryByRole('button', { name: 'Raum anlegen' })).toBeNull();
  });

  it('verzeiht Kleinbuchstaben und Leerzeichen im Code', () => {
    expect(saubererCode(' abc 234x9')).toBe('ABC234');
  });
});

describe('Sofort spielen', () => {
  const verbinde = (): void => {
    act(() => Leitung.letzte!.onopen!());
    sag({ t: 'zugang', code: 'ABC234', schluessel: 'a'.repeat(48), ich: 'p1' });
    sag(lobby({ leute: [{ id: 'p1', name: 'Bo', da: true }] }));
  };
  const eingang = async (): Promise<void> => { render(<Schuhkarton />); await screen.findByDisplayValue('Bo'); };

  it('füllt mit Bots und startet mit einem Tipp, ohne den Warteraum zu zeigen', async () => {
    await eingang();
    fireEvent.click(screen.getByRole('button', { name: 'Sofort spielen' }));
    verbinde();
    expect(Leitung.letzte!.gesendet).toMatchObject([{ t: 'neu', name: 'Bo', plaetze: 3 }, { t: 'alien', wer: 'bot' }, { t: 'start' }]);
    expect(screen.queryByRole('button', { name: 'Los gehts' })).toBeNull();
  });

  it.each([['Alien', [{ t: 'alien', wer: 'p1' }, { t: 'start' }]], ['Zufall', [{ t: 'start' }]]])('nimmt die gewählte Rolle: %s', async (rolle, folge) => {
    await eingang();
    fireEvent.click(screen.getByRole('radio', { name: rolle }));
    fireEvent.click(screen.getByRole('button', { name: 'Sofort spielen' }));
    verbinde();
    expect(Leitung.letzte!.gesendet.slice(1)).toEqual(folge);
  });

  it('zeigt beim ersten Mal die Anleitung; überspringen führt direkt ins Spiel', async () => {
    localStorage.clear();
    await eingang();
    const vorher = Leitung.letzte;
    fireEvent.click(screen.getByRole('button', { name: 'Sofort spielen' }));
    expect(screen.getByRole('dialog', { name: 'Anleitung' })).toHaveTextContent('Wünscht euch etwas');
    expect(Leitung.letzte).toBe(vorher);
    fireEvent.click(screen.getByRole('button', { name: 'Überspringen' }));
    verbinde();
    expect(Leitung.letzte!.gesendet.at(-1)).toEqual({ t: 'start' });
    expect(localStorage.getItem('schuhkarton-anleitung')).toBe('1');
  });

  it('bleibt nach einer Absage nicht im Aufbau hängen', async () => {
    await eingang();
    fireEvent.click(screen.getByRole('button', { name: 'Sofort spielen' }));
    verbinde();
    sag({ t: 'fehler', grund: 'ungueltig', fatal: false });
    expect(screen.getByRole('button', { name: 'Los gehts' })).toBeInTheDocument();
  });

  it('gibt auf, wenn die Runde nicht kommt', async () => {
    await eingang();
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Sofort spielen' }));
      verbinde();
      act(() => { vi.advanceTimersByTime(8100); });
      expect(screen.getByRole('button', { name: 'Los gehts' })).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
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
  const zeige = (rolle: 'mensch' | 'alien', bisEnde = false, mehr: Partial<Lobby> = {}, ohneWertung = false): void => {
    // Bis zum Ende ohne Bots: Die spielen wirklich, und der Ausgang hinge an ihnen.
    const runde = new Runde({ startwert: 1, sitze: [{ rolle: 'alien', name: 'A', bot: !bisEnde && rolle !== 'alien' }, { rolle: 'mensch', name: 'M', bot: !bisEnde && rolle === 'alien' }] });
    do runde.schritt(); while (bisEnde && !runde.vorbei);
    sag(lobby({ laeuft: true, ...mehr }));
    const s = structuredClone(runde.sichtFuer(rolle === 'alien' ? 0 : 1));
    if (ohneWertung) { s.ergebnis = null; delete s.teile.wertung; }
    sag({ t: 'sicht', voll: true, s });
  };
  // jsdom hat kein WebGL. Genau das muss die Oberfläche aushalten: Uhr und Knöpfe bleiben.
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined); });

  it('Mensch: Uhr, Wunschwahl und zwei Knöpfe, auch ohne WebGL', async () => {
    await hinein();
    zeige('mensch');
    expect(screen.getByRole('timer')).toHaveTextContent('1:15');
    expect(screen.getByRole('heading', { name: /Wählt zwei Wünsche/ })).toBeInTheDocument();
    expect(screen.getByText(/WebGL fehlt/)).toBeInTheDocument();
    expect(screen.getAllByRole('button').filter((b) => !b.closest('.sks-wahl')).map((b) => b.className)).toEqual(['sks-uhr', 'sks-ton', 'sks-klein', 'sks-tat']);
    expect(screen.getByRole('button', { name: /^Zeichen/ })).toHaveTextContent('ZeichenQ');
    expect(document.querySelector('.sks-tat')).toHaveTextContent(/E$/);
  });

  it('Alien: Herzen statt Wünsche; der Knopf öffnet das Regal', async () => {
    await hinein();
    zeige('alien');
    expect(screen.queryByRole('heading', { name: /Wählt zwei Wünsche/ })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Eure Wünsche' })).toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: /Geschenk/ }));
    expect(Leitung.letzte!.gesendet.at(-1)).toEqual({ t: 'tun', a: { art: 'regal', auf: true } });
  });

  it('Ende: ohne Wertung kein erfundener Sieger, und der Gastgeber kann noch einmal', async () => {
    await hinein();
    // Seit wertung.ts gefüllt ist, hat jede Runde ein Ergebnis. Fehlt es doch einmal, darf die Seite keines erfinden.
    zeige('mensch', true, {}, true);
    expect(screen.getByRole('dialog', { name: 'Runde zu Ende' })).not.toHaveTextContent(/Gewonnen|Verloren/);
    expect(screen.getByRole('dialog', { name: 'Runde zu Ende' })).toHaveTextContent('Vier Tage sind um.');
    fireEvent.click(screen.getByRole('button', { name: 'Warteraum' }));
    expect(Leitung.letzte!.gesendet.at(-1)).toEqual({ t: 'nochmal' });
  });

  it.each([['mensch', 'Gewonnen'], ['alien', 'Verloren']] as const)('Ende: Der Ausgang aus dem echten Kern kommt an, als %s: %s', async (rolle, text) => {
    await hinein();
    zeige(rolle, true);
    // Niemand spielt, kein Wunsch wird erfüllt: Der Tierschutz holt die Menschen ab.
    expect(screen.getByRole('dialog', { name: 'Runde zu Ende' })).toHaveTextContent(text);
    expect(screen.getByRole('dialog', { name: 'Runde zu Ende' })).toHaveTextContent('Tierschutz');
  });

  it('Ende: „Rollen tauschen“ geht mit einem Tipp in die nächste Runde', async () => {
    await hinein({ plaetze: 2, leute: [{ id: 'p1', name: 'M', da: true }, { id: 'p2', name: 'A', da: true }] });
    zeige('mensch', true, { plaetze: 2, leute: [{ id: 'p2', name: 'A', da: true }, { id: 'p1', name: 'M', da: true }] });
    const vorher = Leitung.letzte!.gesendet.length;
    fireEvent.click(screen.getByRole('button', { name: 'Nochmal, Rollen tauschen' }));
    expect(Leitung.letzte!.gesendet.slice(vorher)).toEqual([{ t: 'nochmal' }, { t: 'alien', wer: 'p1' }, { t: 'start' }]);
    sag(lobby({ laeuft: false }));
    expect(screen.queryByRole('button', { name: 'Los gehts' })).toBeNull();
  });

  it('Ende: Gäste warten auf den Gastgeber', async () => {
    await hinein({ gastgeber: 'p2' });
    zeige('mensch', true, { gastgeber: 'p2' });
    expect(screen.queryByRole('button', { name: 'Nochmal, Rollen tauschen' })).toBeNull();
    expect(screen.getByText('Kim startet die nächste Runde.')).toBeInTheDocument();
  });

  it('eine laufende Runde geht vor: Die Anleitung macht Platz und gilt nicht als gesehen', async () => {
    localStorage.clear();
    await hinein();
    expect(screen.getByRole('dialog', { name: 'Anleitung' })).toBeInTheDocument();
    zeige('mensch');
    expect(screen.queryByRole('dialog', { name: 'Anleitung' })).toBeNull();
    expect(localStorage.getItem('schuhkarton-anleitung')).toBeNull();
  });
});
