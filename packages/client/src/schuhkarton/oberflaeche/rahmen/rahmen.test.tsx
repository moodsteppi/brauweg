import type { Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import type { Sitz } from '@brauweg/schuhkarton-kern/jagd/typen';
import { cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../api';
import de from '../../../i18n/de/schuhkarton';
import en from '../../../i18n/en/schuhkarton';
import { heimspiele } from '../../../startseite/heimspiele';
import { setzeUmfang } from '../../../umfang';
import { Titelbild } from './Bilder';
import { Freunde } from './Freunde';
import { naechstesAlien, plaetzeVon } from './rollen';
import { Warteraum } from './Warteraum';

const abruf = vi.hoisted(() => vi.fn());
vi.mock('../../../api', async (echt) => { const m = await echt<typeof import('../../../api')>(); return { ...m, gruppeApi: { ...m.gruppeApi, abruf } }; });

const lobby = (mehr: Partial<Lobby> = {}): Lobby => ({
  code: 'ABC234', ich: 'p1', gastgeber: 'p1', plaetze: 4, alien: 'zufall', laeuft: false,
  leute: [{ id: 'p1', name: 'Bo', da: true }, { id: 'p2', name: 'Kim', da: true }], ...mehr });
const sitz = (nr: number, rolle: Sitz['rolle'], name: string, mensch: Sitz['mensch'] = null, bot = false): Sitz => ({ nr, rolle, mensch, name, bot });

beforeEach(() => { abruf.mockReset(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Plätze und Rollentausch', () => {
  it('nur der erste Bot kann Alien werden, Farben zählen ohne das Alien', () => {
    expect(plaetzeVon(lobby({ alien: 'bot' })).map((p) => [p.rolle, p.mensch, p.wahl])).toEqual([['mensch', 0, 'p1'], ['mensch', 1, 'p2'], ['alien', 0, 'bot'], ['mensch', 2, null]]);
    expect(plaetzeVon(lobby({ alien: 'p1' })).map((p) => p.rolle)).toEqual(['alien', 'mensch', 'mensch', 'mensch']);
    expect(plaetzeVon(lobby()).every((p) => p.rolle === 'offen')).toBe(true);
  });

  it('allein tauscht man mit dem Bot, hin und zurück', () => {
    const l = lobby({ leute: [{ id: 'p1', name: 'Bo', da: true }] });
    expect(naechstesAlien(l, [sitz(0, 'mensch', 'Bo', 0), sitz(1, 'alien', 'Bot 1', null, true)], 'mensch')).toBe('p1');
    expect(naechstesAlien(l, [sitz(0, 'alien', 'Bo'), sitz(1, 'mensch', 'Bot 1', 0, true)], 'alien')).toBe('bot');
  });

  it('zu mehreren geht es reihum, Abwesende werden übersprungen', () => {
    const leute = [{ id: 'p1', name: 'Bo', da: true }, { id: 'p2', name: 'Kim', da: false }, { id: 'p3', name: 'Lu', da: true }];
    const sitze = [sitz(0, 'alien', 'Bo'), sitz(1, 'mensch', 'Kim', 0), sitz(2, 'mensch', 'Lu', 1)];
    expect(naechstesAlien(lobby({ leute }), sitze, 'alien')).toBe('p3');
    expect(naechstesAlien(lobby({ leute: leute.map((p) => ({ ...p, da: true })) }), sitze, 'alien')).toBe('p2');
  });

  it('kommt mit zwei gleichen Namen zurecht', () => {
    const l = lobby({ plaetze: 2, leute: [{ id: 'p1', name: 'Bo', da: true }, { id: 'p2', name: 'Bo', da: true }] });
    expect(naechstesAlien(l, [sitz(0, 'mensch', 'Bo', 0), sitz(1, 'alien', 'Bo')], 'mensch')).toBe('p1');
  });
});

it('Texte: beide Sprachen haben dieselben Schlüssel', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
});

describe('Warteraum', () => {
  const zeige = (l: Lobby, senden = vi.fn(), getrennt = false) => {
    render(<Warteraum lobby={l} hinweis={null} getrennt={getrennt} senden={senden} onVerlassen={() => undefined} />);
    return senden;
  };
  it('wer angetippt wird, ist das Alien; auch der erste Bot', () => {
    const senden = zeige(lobby());
    fireEvent.click(screen.getByRole('radio', { name: 'Kim' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Bot 1' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Alien auslosen' }));
    expect(senden.mock.calls.map(([n]) => n)).toEqual([{ t: 'alien', wer: 'p2' }, { t: 'alien', wer: 'bot' }, { t: 'alien', wer: 'zufall' }]);
    expect(screen.queryByRole('radio', { name: 'Bot 2' })).toBeNull();
  });

  it('zwei bis sechs Plätze stehen zur Wahl, zu sechst stehen sechs auf der Bühne, und wer schon da ist, wird nicht ausgesperrt', () => {
    const senden = zeige(lobby({ plaetze: 6, alien: 'p1', leute: ['Bo', 'Kim', 'Lu'].map((name, i) => ({ id: `p${i + 1}`, name, da: true })) }));
    const wahl = within(screen.getByRole('radiogroup', { name: 'Plätze' })).getAllByRole('radio');
    expect(wahl.map((e) => [e.textContent, (e as HTMLButtonElement).disabled])).toEqual([['2', true], ['3', false], ['4', false], ['5', false], ['6', false]]);
    fireEvent.click(wahl[3]!);
    expect(senden.mock.calls).toEqual([[{ t: 'plaetze', plaetze: 5 }]]);
    expect(document.querySelectorAll('.sk-buehne[data-zahl="6"] .sk-platz')).toHaveLength(6);
    // Fünf Menschen, fünf verschiedene Farben.
    expect(plaetzeVon(lobby({ plaetze: 6, alien: 'p1' })).filter((p) => p.rolle === 'mensch').map((p) => p.mensch)).toEqual([0, 1, 2, 3, 4]);
  });

  describe('Plätze ziehen', () => {
    const PUNKT = { pointerId: 1, clientY: 0 };
    const wisch = (dx: number, dauer: number, bis: 'pointerUp' | 'pointerCancel' = 'pointerUp', l = lobby({ plaetze: 4 })) => {
      const senden = zeige(l), leiste = screen.getByRole('radiogroup', { name: 'Plätze' });
      // Fünf Zahlen zu je 50 Punkten.
      leiste.getBoundingClientRect = () => ({ width: 250 }) as DOMRect;
      const bei = (name: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', clientX: number, um: number): void => { const e = createEvent[name](leiste, { ...PUNKT, clientX }); Object.defineProperty(e, 'timeStamp', { value: um }); fireEvent(leiste, e); };
      bei('pointerDown', 100, 1000); bei('pointerMove', 100 + dx / 2, 1000 + dauer / 2); bei('pointerMove', 100 + dx, 1000 + dauer);
      const mitten = leiste.style.getPropertyValue('--ort');
      bei(bis, 100 + dx, 1000 + dauer);
      const an = within(leiste).getAllByRole('radio').find((e) => e.getAttribute('aria-checked') === 'true')!.textContent;
      cleanup();
      return { gesendet: senden.mock.calls.map(([n]) => (n as { plaetze: number }).plaetze), mitten: Math.round(Number(mitten) * 100) / 100, an };
    };
    it('von der Auswahl aus: Der Knauf hängt am Finger und rastet auf der nächsten Zahl ein, noch bevor der Server antwortet', () => {
      expect(wisch(60, 600)).toEqual({ gesendet: [5], mitten: 3.2, an: '5' });
      expect(wisch(-90, 600)).toEqual({ gesendet: [2], mitten: 0.2, an: '2' });
      expect(wisch(20, 600)).toMatchObject({ gesendet: [], an: '4' });
    });
    it('ein kurzer Wisch springt eine Zahl weiter, ein abgebrochener nirgendwohin', () => {
      expect(wisch(18, 120)).toMatchObject({ gesendet: [5], an: '5' });
      expect(wisch(90, 600, 'pointerCancel')).toMatchObject({ gesendet: [], an: '4' });
    });
    it('am Rand ist Schluss, und wer schon da ist, wird nicht hinausgewischt', () => {
      const voll = wisch(500, 600); expect(voll).toMatchObject({ gesendet: [6], an: '6' }); expect(voll.mitten).toBeLessThan(6);
      const leute = ['Bo', 'Kim', 'Lu'].map((name, i) => ({ id: `p${i + 1}`, name, da: true }));
      expect(wisch(-200, 600, 'pointerUp', lobby({ plaetze: 4, leute }))).toMatchObject({ gesendet: [3], an: '3' });
    });
    it('Gäste ziehen nichts', () => { expect(wisch(60, 600, 'pointerUp', lobby({ plaetze: 4, gastgeber: 'p2' }))).toMatchObject({ gesendet: [], an: '4' }); });
  });

  it('startet nicht ohne Leitung', () => {
    zeige(lobby(), vi.fn(), true);
    expect(screen.getByRole('button', { name: 'Los gehts' })).toBeDisabled();
    expect(screen.getByText(/Verbindung weg/)).toBeInTheDocument();
  });

  it('kopiert den Link am PC', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    zeige(lobby());
    fireEvent.click(screen.getByRole('button', { name: 'Link teilen' }));
    expect(await screen.findByRole('button', { name: 'Link kopiert' })).toBeInTheDocument();
    expect(writeText.mock.calls[0]![0]).toMatch(/\/schuhkarton\?raum=ABC234$/);
  });
});

describe('Freunde', () => {
  const freund = (name: string, online: boolean) => ({ id: name, name, online });
  it('zeigt die Freunde der Plattform, wer da ist zuerst, und lässt Leute im Raum weg', async () => {
    abruf.mockResolvedValue({ freunde: [freund('Aki', false), freund('Kim', true), freund('Zoe', true)] });
    render(<Freunde lobby={lobby()} onZu={() => undefined} />);
    await screen.findByText('Zoe');
    expect(screen.getAllByRole('listitem').map((e) => e.querySelector('b')?.textContent)).toEqual(['Zoe', 'Aki']);
  });

  it('erklärt Gästen, warum die Liste leer ist, und schließt mit Escape', async () => {
    abruf.mockRejectedValue(new ApiError('unauthorized', 'fehler.anmelden', 401));
    const zu = vi.fn();
    render(<Freunde lobby={lobby()} onZu={zu} />);
    expect(await screen.findByText(/mit einem Konto/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(zu).toHaveBeenCalled();
  });
});

it('Titelbild: die Datei für die Startseite ist dieselbe Zeichnung wie im Code, ohne Text', () => {
  const datei = readFileSync('public/schuhkarton/titel.svg', 'utf8').trim();
  expect(datei).toBe(renderToStaticMarkup(<Titelbild />));
  expect(datei).not.toMatch(/<text|<image/);
});

it('Startseite: der Eintrag steht nur da, wo Schuhkarton im Umfang ist', () => {
  const eintrag = () => heimspiele(null, false).find((m) => m.spiel === 'schuhkarton');
  try {
    setzeUmfang(['schuhkarton']);
    expect(eintrag()).toMatchObject({ name: 'Schuhkarton', ziel: '/schuhkarton', bild: '/schuhkarton/titel.svg', min: 1, max: 6 });
    setzeUmfang(['kegeln']);
    expect(eintrag()).toBeUndefined();
  } finally { setzeUmfang(null); }
});
