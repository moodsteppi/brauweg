// @vitest-environment node
import type { EreignisInhalt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { VORFAELLE } from '../klang/beispiele';
import type { Gefuehl } from './motor';
import { FLUEGE, PHASE } from '../modelle/planet/verlauf';
import { MARKEN } from '../modelle/sabotage/ablauf';
import { antwortAuf, EREIGNISARTEN, FILMSTOESSE, filmstoss, inkursionsstoss, schritt, STOESSE, welle, type Antwort, type Umstand } from './zuordnung';

const ALIEN: Umstand = { rolle: 'alien', ich: null, weit: () => 0 };
const mensch = (ich: 1 | 2 | null = 1, weit = 0): Umstand => ({ rolle: 'mensch', ich, weit: () => weit });
const spuert = (a: Antwort): a is Gefuehl => !('stumm' in a);
const kraft = (a: Antwort): number => (spuert(a) ? Math.max(...a.pulse.map((p) => p.kraft * p.ms)) : 0);
const rang = (a: Antwort): number => (spuert(a) ? a.rang : -1);
const ORT = { x: 0, y: 0, z: 0 };

describe('Die Tafel', () => {
  it('kennt jedes Ereignis, antwortet allen dreien und schweigt nur mit Grund', () => {
    expect(EREIGNISARTEN.length).toBeGreaterThan(35);
    for (const e of VORFAELLE) for (const u of [ALIEN, mensch(1), mensch(2), mensch(null, 30)]) {
      const a = antwortAuf(e, u);
      if (!spuert(a)) { expect(a.stumm.length, e.art).toBeGreaterThan(5); continue; }
      expect(a.pulse.length, e.art).toBeGreaterThan(0);
      expect(a.pulse.length, e.art).toBeLessThanOrEqual(4);
      for (const p of a.pulse) { expect(p.ms, e.art).toBeGreaterThan(0); expect(p.ms, e.art).toBeLessThanOrEqual(200); expect(p.kraft, e.art).toBeGreaterThan(0); expect(p.kraft, e.art).toBeLessThanOrEqual(1); }
    }
    expect(new Set(VORFAELLE.map((e) => e.art))).toEqual(new Set(EREIGNISARTEN));
  });
  it('was ein neuerer Server meldet, tut nichts', () => { expect(spuert(antwortAuf({ art: 'neu' } as unknown as EreignisInhalt, ALIEN))).toBe(false); expect(spuert(antwortAuf({ art: 'toString' } as unknown as EreignisInhalt, ALIEN))).toBe(false); });
});

describe('Nähe', () => {
  it.each(['schlag', 'schlagAnlauf', 'horchen', 'griffAnlauf', 'fehlgriff'] as const)('%s: je näher, desto stärker, und weit weg gar nicht', (art) => {
    const e = VORFAELLE.find((x) => x.art === art)!, reihe = [0, 5, 10, 20, 60].map((weit) => kraft(antwortAuf(e, mensch(1, weit))));
    for (let i = 1; i < reihe.length; i++) expect(reihe[i]).toBeLessThanOrEqual(reihe[i - 1]!);
    expect(reihe[0]).toBeGreaterThan(0); expect(reihe.at(-1)).toBe(0);
  });
  it('die Schritte des Alien spürt man nah am Fuß und ab der Nachbarschaft nicht mehr', () => {
    expect(kraft(schritt(2, 1))).toBeGreaterThan(kraft(schritt(9, 1)));
    expect(kraft(schritt(9, 1))).toBeGreaterThan(0);
    expect(kraft(schritt(16, 1))).toBe(0);
  });
  it('im Tunnel bebt die Welle stärker als oben', () => { expect(kraft(welle(true))).toBeGreaterThan(kraft(welle(false))); });
  it('ein gewöhnlicher Hüpfer ist kein Aufprall, ein Sturz vom Tisch schon', () => {
    const lande = (hoehe: number): number => kraft(antwortAuf({ art: 'landung', mensch: 1, hoehe, ...ORT }, mensch(1)));
    expect([lande(0.4), lande(1.1)]).toEqual([0, 0]);
    expect(lande(2)).toBeGreaterThan(0); expect(lande(4)).toBeGreaterThan(lande(2));
  });
});

describe('Wen es angeht', () => {
  it.each(['gegriffen', 'geworfen', 'imKarton', 'behalten', 'entkommen', 'schluessel'] as const)('%s: der Betroffene spürt es am stärksten', (art) => {
    const e = VORFAELLE.find((x) => x.art === art)! as EreignisInhalt & { mensch: 1 | 2 }, eigen = antwortAuf({ ...e, mensch: 1 } as EreignisInhalt, mensch(1)), fremd = antwortAuf({ ...e, mensch: 2 } as EreignisInhalt, mensch(1));
    expect(rang(eigen)).toBe(3);
    expect(kraft(fremd)).toBeLessThan(kraft(eigen));
  });
  it('das Alien erfährt aus der Vibration nur, DASS etwas war, nicht wo und nicht wer', () => {
    for (const art of ['laerm', 'scheppern', 'echo'] as const) {
      const e = VORFAELLE.find((x) => x.art === art)!, muster = [0, 7, 40].map((weit) => antwortAuf(e, { ...ALIEN, weit: () => weit }));
      expect(muster[1]).toEqual(muster[0]); expect(muster[2]).toEqual(muster[0]);
    }
  });
  it('das Dach verrät ihm niemanden: Nur den Knopf, den es selbst drückt, spürt es', () => {
    const dach = (mensch: 1 | null): EreignisInhalt => ({ art: 'dach', auf: true, mensch, ...ORT });
    expect([spuert(antwortAuf(dach(1), ALIEN)), spuert(antwortAuf(dach(null), ALIEN))]).toEqual([false, true]);
    expect(kraft(antwortAuf(dach(1), mensch(1)))).toBeGreaterThan(kraft(antwortAuf(dach(1), mensch(2))));
  });
  it('sein eigener Schlag, sein Griff und die Panne kommen auch bei ihm an', () => { for (const art of ['schlag', 'gegriffen', 'fehlgriff', 'geschleudert', 'panne'] as const) expect(rang(antwortAuf(VORFAELLE.find((x) => x.art === art)!, ALIEN)), art).toBeGreaterThanOrEqual(2); });
  it('der Einschlag einer Szene ist mehr als die Faust direkt neben einem', () => {
    const ganz = (a: Antwort): number => (spuert(a) ? a.pulse.reduce((n, p) => n + p.kraft * p.ms, 0) : 0);
    expect(ganz(STOESSE.einschlag)).toBeGreaterThan(ganz(antwortAuf(VORFAELLE.find((x) => x.art === 'schlag')!, mensch())));
    expect(STOESSE.einschlag.rang).toBe(3);
  });
});

describe('Die Filme', () => {
  const alle = Object.keys(FILMSTOESSE);
  it('jedes Geräusch, das eine Sabotage im Bild macht, steht in der Tafel', () => {
    for (const { klang } of Object.values(MARKEN).flat()) if (klang) expect(alle).toContain(klang);
    expect(spuert(filmstoss('kommt_erst_noch', ORT, 1, true, mensch()))).toBe(false);
  });
  it('im eigenen Film ist man mittendrin, egal wie weit weg die Figur steht, und der Einschlag ist das Stärkste', () => {
    for (const krach of ['rohr_platzt', 'regal_rumst', 'auto_kracht']) {
      const a = filmstoss(krach, ORT, 1, true, mensch(1, 50));
      expect(rang(a)).toBe(3);
      for (const n of ['laser_schuss', 'laser_treffer', 'domino_kippt', 'auto_faehrt', 'schluessel_ratscht']) expect(kraft(filmstoss(n, ORT, 1, true, mensch())), n).toBeLessThan(kraft(a));
    }
  });
  it('bei einem anderen spürt man nur den Einschlag, schwächer, und nur in der Nähe', () => {
    const fremd = (weit: number, name = 'auto_kracht'): Antwort => filmstoss(name, ORT, 1, false, mensch(1, weit));
    expect(kraft(fremd(1))).toBeGreaterThan(kraft(fremd(10))); expect(kraft(fremd(10))).toBeGreaterThan(0); expect(kraft(fremd(30))).toBe(0);
    expect(kraft(fremd(1))).toBeLessThan(kraft(filmstoss('auto_kracht', ORT, 1, true, mensch()))); expect(kraft(fremd(1, 'laser_schuss'))).toBe(0);
  });
  it('das Alien erfährt daraus nichts: weder dass jemand ansetzt noch wo es kracht', () => { for (const n of alle) expect(spuert(filmstoss(n, ORT, 1, false, ALIEN)), n).toBe(false); });
});

describe('Die Inkursion', () => {
  const lauf = (von: number, bis: number, n = 2000): { bei: number; a: Gefuehl }[] => Array.from({ length: n }, (_, i) => ({ bei: von + ((bis - von) * (i + 1)) / n, a: inkursionsstoss(von + ((bis - von) * i) / n, von + ((bis - von) * (i + 1)) / n) })).filter((x): x is { bei: number; a: Gefuehl } => !('stumm' in x.a));
  const schwer = (a: Gefuehl): number => a.pulse.reduce((s, p) => s + p.ms * p.kraft, 0);
  it('die vollen Treffer, das Zufallen, die Schläge beim Zusammenstoß und der Nachschlag, jeder in seinem Bild; die großen am stärksten', () => {
    const da = lauf(0, 1), bei = (u: number): Gefuehl => da.find((x) => Math.abs(x.bei - u) < 0.001)!.a, voll = FLUEGE.filter((f) => f.hell === 1);
    expect(da).toHaveLength(voll.length + 6); for (const f of voll) expect(schwer(bei(f.ende))).toBeLessThan(schwer(bei(PHASE.kern))); expect(schwer(bei(PHASE.stoss))).toBeGreaterThan(schwer(bei(PHASE.kern))); expect(schwer(bei(PHASE.ring))).toBeGreaterThan(schwer(bei(PHASE.stoss)));
  });
  it('von der Implosion bis zum Ring spürt man nichts, rückwärts nur das Einrasten am Ende', () => { expect(lauf(PHASE.sog, PHASE.ring - 0.001)).toEqual([]); const heil = lauf(1, 0); expect(heil).toHaveLength(1); expect(heil[0]!.bei).toBeLessThan(0.005); });
});
