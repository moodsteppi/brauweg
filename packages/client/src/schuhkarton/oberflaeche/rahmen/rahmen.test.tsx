import type { Lobby, LobbyPlatz } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { SKINS, verteileSkins } from '@brauweg/schuhkarton-kern/jagd/skins';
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
import { SKINFARBE } from '../../farben';
import { Gesicht } from '../../jagd/oberflaeche/Bilder';
import { gemerkterSkin } from '../../skin';
import { Titelbild } from './Bilder';
import { Freunde } from './Freunde';
import { naechsteAliens, plaetzeVon } from './rollen';
import { MenschBild } from './Figuren';
import { Warteraum } from './Warteraum';

const abruf = vi.hoisted(() => vi.fn());
vi.mock('../../../api', async (echt) => { const m = await echt<typeof import('../../../api')>(); return { ...m, gruppeApi: { ...m.gruppeApi, abruf } }; });

const person = (nr: number, name: string, da = true, skin = SKINS[nr - 1]!): LobbyPlatz => ({ id: `p${nr}`, name, da, skin });
/** Wie der Server: Bots bekommen, was die Leute übrig lassen. */
const lobby = (mehr: Partial<Lobby> = {}): Lobby => {
  const l: Lobby = { code: 'ABC234', ich: 'p1', gastgeber: 'p1', plaetze: 4, aliens: [], laeuft: false, leute: [person(1, 'Bo'), person(2, 'Kim')], bots: [], ...mehr };
  return { ...l, bots: verteileSkins([...l.leute.map((p) => p.skin), ...Array.from({ length: l.plaetze - l.leute.length }, () => null)]).slice(l.leute.length) };
};
const sitz = (nr: number, rolle: Sitz['rolle'], name: string, mensch: Sitz['mensch'] = null, bot = false): Sitz => ({ nr, rolle, mensch, skin: mensch, name, bot });

beforeEach(() => { abruf.mockReset(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Plätze und Rollentausch', () => {
  it('nur der erste Bot kann Alien werden, und jeder steht mit seiner Figur da', () => {
    expect(plaetzeVon(lobby({ aliens: ['bot'], leute: [person(1, 'Bo', true, 5), person(2, 'Kim', true, 0)] })).map((p) => [p.rolle, p.skin, p.wahl])).toEqual([['mensch', 5, ['p1']], ['mensch', 0, ['p2']], ['alien', 1, ['bot']], ['mensch', 2, null]]);
    expect(plaetzeVon(lobby({ aliens: ['p1'] })).map((p) => p.rolle)).toEqual(['alien', 'mensch', 'mensch', 'mensch']);
    expect(plaetzeVon(lobby()).every((p) => p.rolle === 'offen')).toBe(true);
  });

  it('ab sechs Plätzen sind es zwei Aliens: Antippen nimmt dazu oder weg, das dritte löst das erste ab', () => {
    const sechs = (aliens: string[]) => plaetzeVon(lobby({ plaetze: 6, aliens }));
    expect(sechs([]).map((p) => [p.rolle, p.wahl])).toEqual([['offen', ['p1']], ['offen', ['p2']], ['offen', ['bot']], ['offen', null], ['offen', null], ['offen', null]]);
    expect(sechs(['p2']).map((p) => p.rolle)).toEqual(['offen', 'alien', 'offen', 'offen', 'offen', 'offen']);
    expect(sechs(['p2']).map((p) => p.wahl).slice(0, 3)).toEqual([['p2', 'p1'], [], ['p2', 'bot']]);
    expect(sechs(['bot', 'bot']).map((p) => [p.rolle, p.wahl])).toEqual([['mensch', ['bot', 'p1']], ['mensch', ['bot', 'p2']], ['alien', null], ['alien', ['bot']], ['mensch', null], ['mensch', null]]);
  });
  it('und nach der Runde sind zwei andere dran; fehlen Leute, übernehmen Bots', () => {
    const leute = ['Bo', 'Kim', 'Lu'].map((name, i) => person(i + 1, name)), l = lobby({ plaetze: 6, leute });
    expect(naechsteAliens(l, [sitz(0, 'alien', 'Bo'), sitz(1, 'mensch', 'Kim', 0), sitz(2, 'mensch', 'Lu', 1), sitz(3, 'alien', 'Bot 1', null, true)], 0)).toEqual(['p2', 'p3']);
    expect(naechsteAliens(l, [sitz(0, 'alien', 'Bo'), sitz(1, 'alien', 'Kim'), sitz(2, 'mensch', 'Lu', 1)], 0)).toEqual(['p3', 'bot']);
  });

  it('allein tauscht man mit dem Bot, hin und zurück', () => {
    const l = lobby({ leute: [person(1, 'Bo')] });
    expect(naechsteAliens(l, [sitz(0, 'mensch', 'Bo', 0), sitz(1, 'alien', 'Bot 1', null, true)], 0)).toEqual(['p1']);
    expect(naechsteAliens(l, [sitz(0, 'alien', 'Bo'), sitz(1, 'mensch', 'Bot 1', 0, true)], 0)).toEqual(['bot']);
  });

  it('zu mehreren geht es reihum, Abwesende werden übersprungen', () => {
    const leute = [person(1, 'Bo'), person(2, 'Kim', false), person(3, 'Lu')];
    const sitze = [sitz(0, 'alien', 'Bo'), sitz(1, 'mensch', 'Kim', 0), sitz(2, 'mensch', 'Lu', 1)];
    expect(naechsteAliens(lobby({ leute }), sitze, 0)).toEqual(['p3']);
    expect(naechsteAliens(lobby({ leute: leute.map((p) => ({ ...p, da: true })) }), sitze, 0)).toEqual(['p2']);
  });

  it('kommt mit zwei gleichen Namen zurecht', () => {
    const l = lobby({ plaetze: 2, leute: [person(1, 'Bo'), person(2, 'Bo')] });
    expect(naechsteAliens(l, [sitz(0, 'mensch', 'Bo', 0), sitz(1, 'alien', 'Bo')], 0)).toEqual(['p1']);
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
    expect(senden.mock.calls.map(([n]) => n)).toEqual([{ t: 'aliens', wer: ['p2'] }, { t: 'aliens', wer: ['bot'] }, { t: 'aliens', wer: [] }]);
    expect(screen.queryByRole('radio', { name: 'Bot 2' })).toBeNull();
  });

  it('zwei bis acht Plätze stehen zur Wahl, zu acht stehen acht auf der Bühne, und wer schon da ist, wird nicht ausgesperrt', () => {
    const senden = zeige(lobby({ plaetze: 8, aliens: ['p1'], leute: ['Bo', 'Kim', 'Lu'].map((name, i) => person(i + 1, name)) }));
    const wahl = within(screen.getByRole('radiogroup', { name: 'Plätze' })).getAllByRole('radio');
    expect(wahl.map((e) => [e.textContent, (e as HTMLButtonElement).disabled])).toEqual([['2', true], ['3', false], ['4', false], ['5', false], ['6', false], ['7', false], ['8', false]]);
    fireEvent.click(wahl[3]!);
    expect(senden.mock.calls).toEqual([[{ t: 'plaetze', plaetze: 5 }]]);
    expect(document.querySelectorAll('.sk-buehne[data-zahl="8"] .sk-platz')).toHaveLength(8);
    // Acht Leute, acht verschiedene Figuren.
    expect(new Set(plaetzeVon(lobby({ plaetze: 8 })).map((p) => p.skin)).size).toBe(8);
  });

  const figuren = (): HTMLButtonElement[] => within(screen.getByRole('radiogroup', { name: 'Deine Figur' })).getAllByRole('radio') as HTMLButtonElement[];
  it('jeder sucht sich seine Figur aus, auch wer nicht Gastgeber ist oder das Alien wird, und das Gerät merkt sie sich', () => {
    const senden = zeige(lobby({ ich: 'p2', aliens: ['p2'], leute: [person(1, 'Bo', true, 3), person(2, 'Kim', true, 0)] }));
    expect(figuren().map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-checked'), e.disabled])).toEqual([
      ['Schal', 'true', false], ['Dutts', 'false', false], ['Mütze', 'false', false], ['Regenhut, hat Bo', 'false', true], ['Locken', 'false', false], ['Pinguin', 'false', false], ['Dino', 'false', false], ['Kochmütze', 'false', false],
      ['Astronaut', 'false', false], ['Rennfahrer', 'false', false], ['Pilot', 'false', false], ['Kuh', 'false', false], ['Ritter', 'false', false], ['Churro', 'false', false]]);
    fireEvent.click(figuren()[3]!);
    expect(senden).not.toHaveBeenCalled();
    expect(gemerkterSkin()).toBeUndefined();
    fireEvent.click(figuren()[5]!);
    expect(senden.mock.calls).toEqual([[{ t: 'skin', skin: 5 }]]);
    expect(gemerkterSkin()).toBe(5);
    // Die eigene noch einmal: Zu ändern gibt es nichts, aber jetzt ist sie ausgesucht.
    fireEvent.click(figuren()[0]!);
    expect(senden).toHaveBeenCalledTimes(1);
    expect(gemerkterSkin()).toBe(0);
  });
  it('was ein Bot gerade hätte, ist frei', () => {
    zeige(lobby({ plaetze: 6 }));
    expect(figuren().map((e) => e.disabled)).toEqual(SKINS.map((s) => s === 1));
  });
  it('aus dem Gerätespeicher kommt nur, was es gibt', () => {
    for (const [roh, was] of [['7', 7], ['0', 0], ['13', 13], ['14', undefined], ['', undefined], ['pinguin', undefined], ['1.5', undefined]] as const) { localStorage.setItem('schuhkarton-skin', roh); expect(gemerkterSkin(), roh).toBe(was); }
  });
  it('jede Figur hat ihre eigene Zeichnung, ihr eigenes Gesicht und ihre eigene Leitfarbe; ausgelost wird mit Fragezeichen, die Figur bleibt zu sehen', () => {
    const bilder = SKINS.map((s) => renderToStaticMarkup(<MenschBild id={s} />));
    expect(new Set(bilder).size).toBe(SKINS.length);
    expect(new Set(SKINS.map((s) => renderToStaticMarkup(<Gesicht id={s} />))).size).toBe(SKINS.length);
    expect(new Set(SKINFARBE).size).toBe(SKINS.length);
    const innen = bilder[5]!.replace(/<\/?svg[^>]*>/g, ''), offen = renderToStaticMarkup(<MenschBild id={5} offen />);
    expect(offen).toContain(innen);
    expect(offen.length).toBeGreaterThan(bilder[5]!.length);
  });

  describe('Plätze ziehen', () => {
    const PUNKT = { pointerId: 1, clientY: 0 };
    const wisch = (dx: number, dauer: number, bis: 'pointerUp' | 'pointerCancel' = 'pointerUp', l = lobby({ plaetze: 4 })) => {
      const senden = zeige(l), leiste = screen.getByRole('radiogroup', { name: 'Plätze' });
      // Sieben Zahlen zu je 50 Punkten.
      leiste.getBoundingClientRect = () => ({ width: 350 }) as DOMRect;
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
      const voll = wisch(500, 600); expect(voll).toMatchObject({ gesendet: [8], an: '8' }); expect(voll.mitten).toBeLessThan(8);
      const leute = ['Bo', 'Kim', 'Lu'].map((name, i) => ({ id: `p${i + 1}`, name, da: true, skin: i as 0 | 1 | 2 }));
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

it('Titelbild im Eingang: freistehend, für Vorleser unsichtbar und ohne Text', () => {
  const insel = renderToStaticMarkup(<Titelbild insel />);
  expect(insel).toMatch(/^<svg [^>]*class="sk-bild" aria-hidden="true"/);
  expect(insel).not.toMatch(/<text|<image|<title|<rect width="800"/);
});

it('Startseite: der Eintrag steht nur da, wo Schuhkarton im Umfang ist', () => {
  const eintrag = () => heimspiele(null, false).find((m) => m.spiel === 'schuhkarton');
  try {
    setzeUmfang(['schuhkarton']);
    expect(eintrag()).toMatchObject({ name: 'Schuhkarton', ziel: '/schuhkarton', bild: '/schuhkarton/titel.svg', min: 1, max: 8 });
    setzeUmfang(['kegeln']);
    expect(eintrag()).toBeUndefined();
  } finally { setzeUmfang(null); }
});
