import type { Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import type { Sitz } from '@brauweg/schuhkarton-kern/jagd/typen';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
    render(<Warteraum lobby={l} hinweis={null} getrennt={getrennt} senden={senden} onVerlassen={() => undefined} onAnleitung={() => undefined} />);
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
