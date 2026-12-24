import type { Lobby } from '@brauweg/schuhkarton-kern/protokoll';
import type { EreignisInhalt, EreignisSicht, Ergebnis as Ausgang, GeschenkArt, Sitz, Tag } from '@brauweg/schuhkarton-kern/typen';
import { Runde } from '@brauweg/schuhkarton-kern/runde';
import { AUSZEICHNUNG, MOEBEL, WUENSCHE } from '@brauweg/schuhkarton-kern/werte';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../api';
import de from '../../../i18n/de/schuhkarton';
import en from '../../../i18n/en/schuhkarton';
import { heimspiele } from '../../../startseite/heimspiele';
import { setzeUmfang } from '../../../umfang';
import type { Kopf } from '../spiel/kopf';
import { Anleitung } from './Anleitung';
import { Titelbild } from './Bilder';
import { auszeichnungen, Ergebnis } from './Ergebnis';
import { Freunde } from './Freunde';
import { naechstesAlien, plaetzeVon } from './rollen';
import { dingName, vorfallName, warum } from './texte';
import { Chronik, eintragen, ladeVerlauf, neuerVerlauf, wichtigste, type Vorfall } from './verlauf';
import { Warteraum } from './Warteraum';

const abruf = vi.hoisted(() => vi.fn());
vi.mock('../../../api', async (echt) => { const m = await echt<typeof import('../../../api')>(); return { ...m, gruppeApi: { ...m.gruppeApi, abruf } }; });

const lobby = (mehr: Partial<Lobby> = {}): Lobby => ({
  code: 'ABC234', ich: 'p1', gastgeber: 'p1', plaetze: 4, alien: 'zufall', laeuft: false,
  leute: [{ id: 'p1', name: 'Bo', da: true }, { id: 'p2', name: 'Kim', da: true }], ...mehr });
const sitz = (nr: number, rolle: Sitz['rolle'], name: string, mensch: Sitz['mensch'] = null, bot = false): Sitz => ({ nr, rolle, mensch, name, bot });
const kopf = (mehr: Partial<Kopf> = {}): Kopf => ({
  phase: 'ende', tag: 4, rest: 0, rolle: 'mensch', mensch: 0, zimmer: 3, herzen: 4, brauchtHerzen: 6, gewaehlt: [], erfuellt: [], regalOffen: false,
  pruefungenRest: 0, blind: false, fest: false, entkommen: 1, muessenEntkommen: 1, ergebnis: null, ...mehr });
const ereignis = (e: EreignisInhalt): EreignisSicht => ({ ...e, um: 1 });
const uhr = (tag: Tag) => ({ phase: 'tag' as const, tag, rest: 10, dauer: 75 });

beforeEach(() => { sessionStorage.clear(); abruf.mockReset(); });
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

describe('Verlauf', () => {
  it('sammelt je Tag, zählt Gleiches zusammen und stellt das Wichtigste nach vorn', () => {
    let v = neuerVerlauf();
    const dann = (tag: Tag, herzen: number, e: EreignisInhalt): void => { v = eintragen(v, ereignis(e), { herzen, uhr: uhr(tag) }); };
    dann(2, 1, { art: 'geweckt', zimmer: 1 });
    dann(2, 1, { art: 'geweckt', zimmer: 1 });
    dann(2, 1, { art: 'entkommen', mensch: 1 });
    dann(2, 0, { art: 'herz', aenderung: -1, herzen: 0 });
    expect(v.tage[1].gesehen).toBe(false);
    expect(v.tage[2].herzen).toBe(0);
    expect(wichtigste(v.tage[2])).toEqual([{ vorfall: { art: 'entkommen', mensch: 1 }, mal: 1 }, { vorfall: { art: 'geweckt' }, mal: 2 }]);
  });

  it('übersteht das Neuladen, aber nicht den Wechsel der Runde', () => {
    const a = new Chronik();
    a.schreibe('ABC234', { herzen: 2, uhr: uhr(1), zeit: 30 }, ereignis({ art: 'turmFaellt' }));
    expect(new Chronik().hole('ABC234', 30).tage[1].vorfaelle).toEqual([{ art: 'turmFaellt' }]);
    expect(ladeVerlauf('ABC234', 30, Date.now() + 300_000)).toBeNull();
    expect(ladeVerlauf('XYZ234', 30)).toBeNull();
    sessionStorage.setItem('schuhkarton-verlauf', '{"code":"ABC234","v":{}');
    expect(ladeVerlauf('ABC234', 30)).toBeNull();
    a.schreibe('ABC234', { herzen: 0, uhr: uhr(1), zeit: 0 }, ereignis({ art: 'phase', phase: 'tag', tag: 1 }));
    expect(a.hole('ABC234', 0).tage[1].vorfaelle).toEqual([]);
  });
});

describe('Texte mit zusammengesetzten Schlüsseln', () => {
  it('gibt es alle, in beiden Sprachen', () => {
    const dinge = new Set(Object.values(WUENSCHE).flatMap((w) => w.dinge)) as Set<GeschenkArt>;
    const vorfaelle: Vorfall[] = [{ art: 'geschenk', ding: 'sofa' }, { art: 'geweckt' }, { art: 'falschGeprueft' }, { art: 'turmFaellt' }, { art: 'tunnelEntdeckt' }, { art: 'gefangen', mensch: 0 }, { art: 'entkommen', mensch: 0 }];
    expect([...dinge].every((d) => d in MOEBEL)).toBe(true);
    for (const d of dinge) expect(dingName(d)).not.toContain('schuhkarton.');
    for (const v of vorfaelle) expect(vorfallName(v, () => 'Kim')).not.toMatch(/schuhkarton\.|\{/);
    expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
  });

  it('sagt in einem Satz, warum es so ausging', () => {
    const satz = (grund: Ausgang['grund'], entkommen = 1): string => warum({ sieger: null, grund }, { herzen: 4, brauchtHerzen: 6, entkommen });
    expect(satz('entkommen')).toBe('Eine Person hat es über die Tischkante geschafft.');
    expect(satz('entkommen', 2)).toBe('2 haben es über die Tischkante geschafft.');
    expect(satz('zuWenigHerzen')).toBe('Nur 4 von 6 Herzen: Der Tierschutz holt sie ab.');
    expect(satz('alleVersorgt')).toMatch(/^4 Herzen/);
    expect(satz('abgebrochen')).toMatch(/abgebrochen/);
  });
});

describe('Ergebnis', () => {
  const zeige = (k: Partial<Kopf>, teile = {}): void => {
    const verlauf = eintragen(neuerVerlauf(), ereignis({ art: 'entkommen', mensch: 0 }), { herzen: 4, uhr: uhr(4) });
    render(<Ergebnis kopf={kopf(k)} sitze={[sitz(0, 'mensch', 'Bo', 0), sitz(1, 'alien', 'Kim')]} teile={teile} verlauf={verlauf} lobby={lobby()} onTauschen={() => undefined} onWarteraum={() => undefined} onVerlassen={() => undefined} />);
  };
  it.each([['mensch', 'menschen', 'Gewonnen'], ['alien', 'menschen', 'Verloren'], ['alien', 'alien', 'Gewonnen']] as const)('%s, Sieger %s: %s', (rolle, sieger, text) => {
    zeige({ rolle, ergebnis: { sieger, grund: 'entkommen' } });
    expect(screen.getByRole('dialog')).toHaveTextContent(text);
  });

  it('zeigt den Verlauf und sagt ehrlich, welche Tage fehlen', () => {
    zeige({});
    expect(screen.getByText('Bo entkommen')).toBeInTheDocument();
    expect(screen.getAllByText('nicht dabei')).toHaveLength(3);
  });

  it('nimmt Auszeichnungen, wenn es sie gibt, und übergeht Unlesbares', () => {
    zeige({}, { wertung: { auszeichnungen: [{ sitz: 1, titel: { de: 'Feine Nase', en: 'Keen nose' } }, { sitz: 'x' }, 7, null, { sitz: 0, titel: 3 }] } });
    expect(screen.getByRole('list', { name: 'Auszeichnungen' })).toHaveTextContent('Feine Nase Kim');
    expect(auszeichnungen({})).toEqual([]);
    expect(auszeichnungen({ wertung: { auszeichnungen: 'nein' } })).toEqual([]);
  });

  it('versteht die Auszeichnungen, die der echte Kern am Ende der Runde liefert', () => {
    const r = new Runde({ startwert: 5, sitze: [{ rolle: 'alien', name: 'Kim', bot: false }, { rolle: 'mensch', name: 'Bo', bot: false }, { rolle: 'mensch', name: 'Ali', bot: false }] });
    // Eine Figur liegt die ganze Runde im Bett. Das ergibt sicher eine Auszeichnung.
    const bett = r.welt.moebel.find((m) => m.art === 'bett')!, figur = r.welt.menschen[0]!;
    Object.assign(figur, { x: bett.x, z: bett.z, versteckIn: bett.id, zustand: 'versteckt' });
    while (!r.vorbei) r.schritt();
    for (const s of r.sitze) {
      const roh = r.sichtFuer(s.nr).teile.wertung?.auszeichnungen as { sitz: number }[];
      const gelesen = auszeichnungen(r.sichtFuer(s.nr).teile);
      expect(gelesen).toHaveLength(Math.min(4, roh.length));
      expect(gelesen).toContainEqual({ sitz: figur.sitz, titel: AUSZEICHNUNG.titel.bestesVersteck.de });
    }
  });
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

describe('Anleitung', () => {
  it('hat drei Bilder je Rolle und führt am Ende in den Lernraum, auch ohne WebGL', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fertig = vi.fn();
    render(<Anleitung rolle="alien" danachSpiel onFertig={fertig} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Mach sie glücklich');
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(screen.getByRole('img', { name: 'Bild 3 von 3' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ausprobieren' }));
    expect(screen.getByText('Dieses Gerät kann den Lernraum nicht zeichnen.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Spielen' }));
    expect(fertig).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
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
    expect(eintrag()).toMatchObject({ name: 'Schuhkarton', ziel: '/schuhkarton', bild: '/schuhkarton/titel.svg', min: 1, max: 4 });
    setzeUmfang(['kegeln']);
    expect(eintrag()).toBeUndefined();
  } finally { setzeUmfang(null); }
});
