import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GruppenAbruf, GruppenSicht } from '../api';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';
import { KULISSEN, kulisseFuer, kulissenBild, kulissenFigur, kulissenMedaillon, type Zeichen, zeichen } from './kulisse';
import { KARTONRAND, kulissenTeile, LOCH } from './kulisse-teile';
import { FIGUREN, RASTER } from './lobby';

/*
 * Die Startseite im Look des gewählten Spiels (01.01.2027). Abgenommen mit einer Bedingung: „die Leiste
 * unten und oben von den icons nie angepasst werden“ — das hält der erste Block fest.
 */

const wurzel = resolve(__dirname, '../..');
const lies = (datei: string): string => readFileSync(resolve(__dirname, datei), 'utf8').replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const css = lies('kulisse.css');
const leben = lies('kulissenleben.css');
/** Alle Selektoren einer Datei, einzeln; `@`-Regeln und die Schritte der Keyframes sind keine. */
const selektorenVon = (text: string): string[] => [...text.matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim()).filter((s) => !s.startsWith('@') && !/^(from|to|[\d.]+%)(, ?[\d.]+%)*$/.test(s));
const selektoren = selektorenVon(css);

describe('kulisse.css', () => {
  it('rührt die Leiste oben und die Reiter unten nicht an', () => {
    expect(selektoren.length).toBeGreaterThan(40);
    expect(selektoren.filter((s) => /\.hb-(kopf|tabs|tab|reiter(?!platz)|konto|geld|waehrung)/.test(s))).toEqual([]);
    expect(css).not.toMatch(/(^|[\s,}]):root|(^|[\s,}])body\b/);
  });

  it('schließt oben und unten mit einer Leiste aus dem Material der Szene ab', () => {
    for (const k of KULISSEN) {
      const farben = css.match(new RegExp(`\\.sg\\[data-kulisse='${k}'\\] \\{([^}]*)\\}`))![1]!;
      for (const v of ['--k-kante-hoch', '--k-kante', '--k-kante-schatten']) expect(farben, `${k} ${v}`).toContain(`${v}: `);
    }
  });

  it('gilt nur, solange eine Kulisse steht', () => {
    expect(selektoren.filter((s) => !/\.sg-kulisse|\[data-kulisse|\.sg\[data-form='quer'\]/.test(s))).toEqual([]);
  });
});

describe('kulissenleben.css', () => {
  it('betrifft nur die Teile der Kulisse', () => {
    expect(selektorenVon(leben).length).toBeGreaterThan(20);
    expect(selektorenVon(leben).flatMap((s) => s.split(/,\s*(?![^(]*\))/)).filter((s) => !/^(\.kl|\.hb-reiterplatz\[inert\] :is\(\.kl, \.kl \*\)$)/.test(s.trim()))).toEqual([]);
  });

  it('bewegt nur, was die Grafikkarte allein verschiebt, und steht bei „weniger Bewegung“ still', () => {
    const schritte = [...leben.matchAll(/@keyframes [\w-]+ \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map((m) => m[1]!).join('\n');
    const eigenschaften = new Set([...schritte.matchAll(/[{;]\s*([a-z-]+):/g)].map((m) => m[1]!));
    expect([...eigenschaften].sort()).toEqual(['animation-timing-function', 'opacity', 'transform']);
    expect(leben).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.kl,\s*\.kl \* \{\s*animation: none !important;/);
  });

  it('jede genannte Bewegung gibt es, und jedes Teil hat seine Regel oder steht still', () => {
    const da = new Set([...leben.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]!));
    const genannt = [...leben.matchAll(/animation(?:-name)?:\s*([\w-]+)/g)].map((m) => m[1]!).filter((n) => n !== 'none' && n !== 'sg-kulisse-auf');
    expect(genannt.filter((n) => !da.has(n))).toEqual([]);
    expect(css).toContain('@keyframes sg-kulisse-auf');
    const still = KULISSEN.flatMap((k) => kulissenTeile(k).map((x) => x.name)).filter((n) => !new RegExp(`\\.kl-${n}[\\s,{]`).test(leben));
    expect(still).toEqual(['vorn', 'lochrand', 'kopf']);
  });
});

describe('Bilder', () => {
  const da = (url: string): boolean => existsSync(resolve(wurzel, 'public', '.' + url));

  it('jedes Bild, auf das die Kulissen zeigen, gibt es', () => {
    const urls = [
      ...KULISSEN.flatMap((k) => [kulissenBild(k, 'hoch'), kulissenBild(k, 'quer'), kulissenMedaillon(k)!]),
      ...KULISSEN.flatMap((k) => kulissenTeile(k).map((x) => x.bild)),
      ...KULISSEN.flatMap((k) => (['aufgaben', 'freunde', 'plus', 'ring'] as Zeichen[]).map((z) => zeichen(k, z, '/hub/icon-aufgaben.webp'))),
      ...['burghof', 'eisberg', 'piratenbucht', 'vulkangipfel', 'wolkeninseln', 'gibtesnicht', undefined].map((art) => kulissenMedaillon('golf', art)!),
      ...FIGUREN.flatMap((f) => RASTER.map((r) => kulissenFigur('schuhkarton', f, r.name)!)),
      ...[...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]!),
    ];
    expect(urls.length).toBeGreaterThan(60);
    expect(urls.filter((u) => !u || !da(u))).toEqual([]);
  });

  it('jedes bewegliche Teil liegt auf der Bühne, das Alien über dem Kartonrand und der Ball links vom Loch', () => {
    for (const k of KULISSEN) for (const { name, mass: m } of kulissenTeile(k)) {
      expect([m.x, m.y, m.b, m.h].every(Number.isFinite), name).toBe(true);
      expect(m.b > 0 && m.h > 0 && m.y < 0 && m.x < 60 && m.x + m.b > -60, name).toBe(true);
    }
    for (const { name, mass: m } of kulissenTeile('schuhkarton')) if (!name.startsWith('finger')) expect(m.y, name).toBeLessThan(KARTONRAND);
    const ball = kulissenTeile('golf').find((x) => x.name === 'ball')!.mass;
    expect(ball.x + ball.b).toBeLessThan(LOCH.x);
  });

  it('nur Golf und Schuhkarton haben eine, und nur die Figuren der Lobby eigene Blätter', () => {
    expect(['golf', 'schuhkarton'].map(kulisseFuer)).toEqual(['golf', 'schuhkarton']);
    expect(['doppelkopf', 'skat', 'kart', 'poker', 'arena', 'broremote', ''].map(kulisseFuer)).toEqual([null, null, null, null, null, null, null]);
    expect(kulissenFigur('schuhkarton', 'eisvogel', 'stand')).toBeNull();
    expect(kulissenFigur('golf', 'basis', 'stand')).toBeNull();
    expect(zeichen(null, 'plus', '/start/gruppe/plus.webp')).toBe('/start/gruppe/plus.webp');
  });
});

// ---------------------------------------------------------------------------
// Auf der Seite
// ---------------------------------------------------------------------------

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null }));
vi.mock('./echteGruppe', async (original) => ({
  ...(await original<typeof import('./echteGruppe')>()),
  useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: (a: GruppenAbruf) => { stand.abruf = a; } }),
}));
// Das Regal ist die Bühne der Kulisse; ohne den Umfang `kisten` gäbe es hier keins.
vi.mock('../kisten/kisten', async (original) => ({ ...(await original<typeof import('../kisten/kisten')>()), kistenNeu: () => true }));
vi.mock('./KistenRegal', async (original) => ({ ...(await original<typeof import('./KistenRegal')>()), KistenRegal: () => null }));

const me = probeKonto({ displayName: 'Eisvogel' });
const gruppe = (ziel: GruppenSicht['ziel'] | null, spiel = 'golf'): void => {
  stand.abruf = {
    gruppe: {
      id: 'g1', code: 'ABCD', fuehrt: 'k1', ich: 'k1',
      mitglieder: [{ id: 'k1', name: 'Eisvogel', bereit: false, online: true, emote: null, skin: null }, { id: 'k2', name: 'Tom', bereit: true, online: true, emote: null, skin: null }],
      modus: { spiel, art: spiel === 'golf' ? 'burghof' : null }, tisch: null, suche: null, ...(ziel ? { ziel } : {}),
    } as GruppenSicht,
    einladungen: [], freunde: [], clan: null,
  };
};
const seite = () => <StartGruppe me={me} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />;
const sg = (): HTMLElement => document.querySelector<HTMLElement>('.sg')!;

/** Angefangene Bilder; jsdom lädt selbst keine. */
let laufend: { src: string; onload: (() => void) | null; onerror: (() => void) | null }[] = [];
const laden = (teil: string, ok = true): void => {
  act(() => {
    for (const b of laufend.filter((e) => e.src.includes(teil))) (ok ? b.onload : b.onerror)?.();
    laufend = laufend.filter((e) => !e.src.includes(teil));
  });
};

/** So breit ist die Seite; die Bühne ist immer 390. jsdom misst nichts. */
let seitenbreite = 390;

beforeEach(() => {
  laufend = [];
  seitenbreite = 390;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('hb-inhalt') ? seitenbreite : 390;
  });
  vi.stubGlobal('Image', class {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    #src = '';
    get src(): string { return this.#src; }
    set src(u: string) { this.#src = u; laufend.push(this); }
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); stand.abruf = null; });

describe('Umschalten', () => {
  // Die Reihenfolge gehört zur Probe: Was einmal geladen ist, steht danach sofort da.
  it('wechselt erst, wenn das Bild da ist, und ist bei einem Spiel ohne Kulisse sofort wieder weg', () => {
    gruppe(null);
    const { rerender } = render(<div className="hb-inhalt">{seite()}</div>);
    const neu = (): void => rerender(<div className="hb-inhalt">{seite()}</div>);
    expect(sg().dataset.kulisse).toBeUndefined();
    expect(document.querySelector('.sg-kulisse')).toBeNull();
    laden('kulisse/golf/buehne-hoch.webp');
    // Ohne die Teile stünde die Mühle ohne Flügel da.
    expect(sg().dataset.kulisse).toBeUndefined();
    laden('kulisse/golf/');
    expect(sg().dataset.kulisse).toBe('golf');
    expect(document.querySelectorAll('.kl[data-kulisse="golf"][aria-hidden="true"] i')).toHaveLength(kulissenTeile('golf').length);
    expect(document.querySelector<HTMLElement>('.sg-kulisse')!.style.backgroundImage).toContain('kulisse/golf/buehne-hoch.webp');

    // Schuhkarton: Golf bleibt stehen, bis Bühne UND eigene Figur geladen sind.
    gruppe('schuhkarton');
    neu();
    laden('kulisse/schuhkarton/buehne-hoch.webp');
    for (const x of kulissenTeile('schuhkarton')) laden(x.bild);
    expect(sg().dataset.kulisse).toBe('golf');
    laden('figuren/basis/stand.webp');
    expect(sg().dataset.kulisse).toBe('schuhkarton');
    expect(document.querySelectorAll('.sg-figur[data-kulisse="schuhkarton"]').length).toBeGreaterThan(0);
    // Die Finger liegen VOR dem Karton, der Rest des Aliens wird an dessen Rand abgeschnitten.
    expect(document.querySelectorAll('.kl[data-kulisse="schuhkarton"] .kl-alien i')).toHaveLength(4);
    expect(document.querySelectorAll('.kl[data-kulisse="schuhkarton"] > i')).toHaveLength(3);

    gruppe(null, 'doppelkopf');
    neu();
    expect(sg().dataset.kulisse).toBeUndefined();
    expect(document.querySelector('.kl')).toBeNull();
    expect(document.querySelector('.sg-kulisse')).toBeNull();
    expect(document.querySelector('.sg-plus-bild')?.getAttribute('src') ?? '/start/gruppe/plus.webp').toBe('/start/gruppe/plus.webp');

    // Beim zweiten Mal blitzt nichts mehr.
    gruppe(null);
    neu();
    expect(sg().dataset.kulisse).toBe('golf');
  });

  it('ohne Netz bleibt die gewohnte Startseite stehen', () => {
    seitenbreite = 1280;
    gruppe('schuhkarton');
    render(<div className="hb-inhalt">{seite()}</div>);
    laden('kulisse/schuhkarton/buehne-quer.webp', false);
    expect(sg().dataset.kulisse).toBeUndefined();
  });

  it('ist neben der Bühne Platz, kommt das breite Bild', () => {
    seitenbreite = 1280;
    gruppe(null);
    render(<div className="hb-inhalt">{seite()}</div>);
    expect(laufend.some((b) => b.src.includes('golf/buehne-hoch.webp'))).toBe(false);
    // Fehlt ein Teil, kommt die Kulisse trotzdem.
    laden('kulisse/golf/ball.webp', false);
    laden('kulisse/golf/');
    expect(sg().dataset.kulisse).toBe('golf');
    expect(sg().dataset.form).toBe('quer');
  });
});
