import { Runde } from '@brauweg/schuhkarton-kern/runde';
import type { EreignisSicht, Sicht } from '@brauweg/schuhkarton-kern/typen';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EREIGNISSE, STIMMUNGEN } from './klang';
import { stimmungAus } from './klang/stimme';
import { blickNaehe, klaengeZu, Lauscher, verbindeKlang } from './klanganschluss';

const basis = (rolle: 'mensch' | 'alien' = 'mensch'): Sicht => {
  const r = new Runde({ startwert: 7, sitze: [
    { rolle: 'alien', name: 'Alien', bot: false }, { rolle: 'mensch', name: 'A', bot: false }, { rolle: 'mensch', name: 'B', bot: false },
  ] });
  r.schritt();
  return structuredClone(r.sichtFuer(rolle === 'alien' ? 0 : 1));
};
/** Dieselbe Sicht einen Takt später, mit Änderungen. */
const weiter = (s: Sicht, f: (s: Sicht) => void): Sicht => {
  const n = structuredClone(s);
  n.takt++; n.zeit += 0.05;
  f(n);
  return n;
};
const namen = (r: { name: string }[]): string[] => r.map((k) => k.name);

describe('Klang zu einem Ereignis', () => {
  const s = basis();
  const um = 1;
  const alle: EreignisSicht[] = [
    { art: 'zimmerOffen', zimmer: 2, um }, { art: 'wunschErfuellt', wunsch: 'kuscheln' as never, ding: 'ball', um },
    { art: 'geschenk', ding: 'ball', moebel: 1, x: 4, z: 1, um }, { art: 'herz', aenderung: -1, herzen: 1, um },
    { art: 'geraeusch', geraeusch: 'ziehen', x: 3, z: 1, staerke: 0.8, um }, { art: 'geweckt', zimmer: 1, um },
    { art: 'geprueft', moebel: 1, gefunden: true, um }, { art: 'gehoben', mensch: 1, um }, { art: 'abgesetzt', mensch: 1, frei: false, um },
    { art: 'kippen', richtung: 1, um }, { art: 'turmFaellt', um }, { art: 'gegraben', tunnel: 0, fertig: true, um },
    { art: 'kisteGeschuettelt', moebel: 1, gefunden: true, um }, { art: 'gefangen', mensch: 1, um }, { art: 'entkommen', mensch: 1, um },
    { art: 'ende', ergebnis: { sieger: 'menschen', grund: 'entkommen' }, um },
  ];
  it('nennt nur Klänge, die es gibt', () => {
    for (const e of alle) {
      const r = klaengeZu(e, s);
      expect(r.length, e.art).toBeGreaterThan(0);
      for (const k of r) expect(EREIGNISSE, e.art).toContain(k.name);
      expect(() => klaengeZu(e, null)).not.toThrow();
    }
  });
  it('unterscheidet Dielen und Teppich, Sieg und Abbruch', () => {
    expect(namen(klaengeZu({ art: 'geraeusch', geraeusch: 'ziehen', x: 3, z: 1, staerke: 0.2, um }, s))).toEqual(['ziehen_teppich']);
    expect(klaengeZu({ art: 'geraeusch', geraeusch: 'ziehen', x: 3, z: 1, staerke: 0.8, um }, s)).toEqual([{ name: 'ziehen_holz', x: 3 }]);
    expect(namen(klaengeZu({ art: 'ende', ergebnis: { sieger: 'alien', grund: 'alleVersorgt' }, um }, s))).toEqual(['sieg_alien']);
    expect(klaengeZu({ art: 'ende', ergebnis: { sieger: null, grund: 'abgebrochen' }, um }, s)).toEqual([]);
  });
  it('spielt Schritte nicht doppelt', () => {
    expect(klaengeZu({ art: 'geraeusch', geraeusch: 'schritte', x: 1, z: 1, staerke: 0.1, um }, s)).toEqual([]);
  });
});

describe('Lauscher', () => {
  it('schweigt beim ersten Blick und nach einer Lücke', () => {
    const l = new Lauscher(), s = basis();
    s.alien.lampe = true;
    expect(l.hoere(s)).toEqual([]);
    expect(l.hoere(weiter(s, (n) => { n.zeit += 10; n.alien.lampe = false; }))).toEqual([]);
  });
  it('macht aus Laufen Schritte, aus Getragenwerden keine', () => {
    const l = new Lauscher();
    let s = basis();
    l.hoere(s);
    let schritte = 0;
    const gehe = (zustand: 'laeuft' | 'gehoben'): void => {
      for (let i = 0; i < 20; i++) {
        s = weiter(s, (n) => { const m = n.menschen[0]!; m.x += 0.12; m.zustand = zustand; m.tempo = 2.4; });
        schritte += namen(l.hoere(s)).filter((n) => n === 'schritt').length;
      }
    };
    gehe('laeuft');
    expect(schritte).toBe(3);
    schritte = 0;
    gehe('gehoben');
    expect(schritte).toBe(0);
  });
  it('hört Lampe, Prüfen, Becher, Zeichen und die letzten Sekunden', () => {
    const l = new Lauscher(), s = basis();
    l.hoere(s);
    const n = weiter(s, (x) => {
      x.alien.lampe = true; x.alien.prueft = x.moebel[0]!.id; x.alien.becher = { x: 20, z: 1, unten: true };
      x.menschen[0]!.zeichen = 'leise';
    });
    expect(namen(l.hoere(n)).sort()).toEqual(['becher', 'lampe', 'pruefen', 'zeichen']);
    const k = weiter(n, (x) => { x.uhr.rest = 9.5; });
    expect(namen(l.hoere(k))).toEqual(['uhr_knapp']);
    expect(l.hoere(weiter(k, (x) => { x.uhr.rest = 9.4; }))).toEqual([]);
  });
  it('warnt einmal vor dem Griff und vor dem Kippen, das Alien nicht vor der eigenen Hand', () => {
    const hand = (x: Sicht): void => { x.teile['alien-hand'] = { anlauf: { art: 'moebel', x: 4, z: 2, anteil: 0.1 } }; };
    const kippt = (x: Sicht): void => { x.teile.kippen = { ankuendigung: 1 }; };
    const l = new Lauscher(), s = basis();
    l.hoere(s);
    const n = weiter(s, hand);
    expect(l.hoere(n)).toEqual([{ name: 'griff_anlauf', x: 4 }]);
    expect(l.hoere(weiter(n, () => undefined))).toEqual([]);
    expect(namen(l.hoere(weiter(weiter(n, () => undefined), kippt)))).toEqual(['kipp_warnung']);
    const a = new Lauscher(), sa = basis('alien');
    a.hoere(sa);
    expect(a.hoere(weiter(sa, hand))).toEqual([]);
  });
  it('verrät dem Alien nur das Zimmer', () => {
    const l = new Lauscher(), s = basis('alien');
    l.hoere(s);
    const n = weiter(s, (x) => { x.laerm.grob = [{ zimmer: 2, stufe: 3, um: 5 }, { zimmer: 2, stufe: 1, um: 5 }]; });
    expect(l.hoere(n)).toEqual([{ name: 'stapeln', x: 9 }]);
    // Der Server schickt ein Geräusch drei Sekunden lang mit; zu hören ist es einmal.
    expect(l.hoere(weiter(n, () => undefined))).toEqual([]);
  });
});

describe('Herzklopfen', () => {
  const s = basis();
  const ich = s.menschen.find((m) => m.id === s.ich.mensch)!;
  const im = (f: (s: Sicht) => void): number => blickNaehe(weiter(s, (n) => { n.alien.wach = true; n.alien.schautWeg = false; n.alien.blick = { x: ich.x, z: ich.z }; f(n); }));
  it('schlägt nachts voll, tags leise, und gar nicht, wenn niemand hinsieht', () => {
    expect(im((n) => { n.uhr.phase = 'nacht'; })).toBe(1);
    expect(im((n) => { n.uhr.phase = 'tag'; })).toBeCloseTo(0.35);
    expect(im((n) => { n.uhr.phase = 'nacht'; n.alien.wach = false; })).toBe(0);
    expect(im((n) => { n.uhr.phase = 'nacht'; n.alien.blick.x += 40; })).toBe(0);
  });
});

describe('Anschluss', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it('hängt Musik, Ohr und Stimme an die Runde und räumt auf', () => {
    const klang = { start: vi.fn(), ort: vi.fn(), ereignis: vi.fn(), stimme: vi.fn(), phase: vi.fn(), blickNah: vi.fn(), entsorgen: vi.fn() };
    const ablauf: { sicht: Sicht | null } = { sicht: null };
    let melde: ((e: EreignisSicht) => void) | null = null;
    const weg = verbindeKlang({ ablauf, beiEreignis: (f) => { melde = f; return () => { melde = null; }; } }, 'mensch', klang);
    expect(klang.start).toHaveBeenCalledOnce();
    ablauf.sicht = basis();
    vi.advanceTimersByTime(60);
    expect(klang.phase).toHaveBeenLastCalledWith('tag');
    expect(klang.stimme).not.toHaveBeenCalled();
    ablauf.sicht = weiter(ablauf.sicht, (n) => { n.uhr.phase = 'tischflucht'; n.alien.stimmung = 'suchend'; });
    vi.advanceTimersByTime(60);
    expect(klang.phase).toHaveBeenLastCalledWith('flucht');
    expect(klang.stimme).toHaveBeenCalledWith('suchend');
    melde!({ art: 'gefangen', mensch: 1, um: 1 });
    expect(klang.ereignis).toHaveBeenLastCalledWith('gefangen', { x: undefined, laut: undefined });
    weg();
    expect(melde).toBeNull();
    expect(klang.entsorgen).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('kennt zu jeder Stimmung des Regelkerns einen Laut', () => {
    for (const s of ['ruhig', 'froh', 'suchend', 'erschrocken', 'traurig', 'schlaeft']) expect(STIMMUNGEN, s).toContain(stimmungAus(s));
  });
});
