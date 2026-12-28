/** Das Spiel im Glas: Plan und Karte, bedient mit dem Finger und mit der Leertaste. */
import { schlagUm } from '@brauweg/schuhkarton-kern/jagd/glasspiel';
import type { Glasspiel, Sicht, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, GLASSPIEL, GLASWERTE, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { bildsicht } from '../proben/spielbilder';
import { Glasbuch, glasstelle } from './glasbuch';
import { Glaskarte } from './Glaskarte';

const plan = (anzahl: number = GLASSPIEL.stellen): Glasspiel => ({ seit: 10, stellen: Array.from({ length: anzahl }, (_, i): Stelle => [40 + (i % 4) * 90, i % 2 ? 105 : 35]), schlaege: Array.from({ length: anzahl }, () => null) });

describe('Glasbuch', () => {
  let gesendet: [number, number][], buch: Glasbuch;
  beforeEach(() => { gesendet = []; buch = new Glasbuch((nr, um) => gesendet.push([nr, um])); });
  /** Schlägt jede Stelle, wenn sie dran ist, und gibt die gesparten Sekunden zurück. */
  const spiele = (g: Glasspiel, daneben = 0): number => { buch.sicht({ spiel: g, offenUm: null }, g.seit); g.stellen.forEach((_, nr) => buch.schlage(schlagUm(g, nr) + daneben, nr)); return buch.gespart(); };

  it('fehlerlos gespielt ist es ein Viertel der Zeit, weniger genau entsprechend weniger, und nie mehr', () => {
    expect(spiele(plan())).toBeCloseTo(GLASWERTE.dauer * 0.25);
    expect(gesendet).toHaveLength(GLASSPIEL.stellen);
    expect(spiele({ ...plan(), seit: 100 }, GLASSPIEL.gut - 0.02)).toBeCloseTo(GLASWERTE.dauer * 0.25 * GLASSPIEL.halb);
    expect(spiele({ ...plan(), seit: 200 }, -GLASSPIEL.gut - 0.05)).toBe(0);
  });
  it('sitzen alle fest, zählt es gegen die kurze Zeit', () => expect(spiele(plan(GLASSPIEL.stellenAllein))).toBeCloseTo(GLASWERTE.alleDrin * 0.25));
  it('jede Stelle nimmt genau einen Schlag, und was noch nicht zu sehen ist, gar keinen', () => {
    const g = plan(), um = schlagUm(g, 0);
    buch.sicht({ spiel: g, offenUm: null }, um);
    expect([buch.schlage(um, 0), buch.schlage(um, 0), buch.schlage(um, 3)]).toEqual(['genau', 'nichts', 'nichts']);
    expect(gesendet).toEqual([[0, um]]);
    // Der Plan aus der Sicht bleibt, wie er ist; das Eigene liegt daneben.
    expect(g.schlaege[0]).toBeNull();
  });
  it('sagt der Server etwas anderes, gilt das; sagt er nichts, ist der Schlag nach einer Weile verloren', () => {
    const g = plan(), um = schlagUm(g, 0);
    buch.sicht({ spiel: g, offenUm: null }, um); buch.schlage(um, 0);
    expect(buch.spiel()!.schlaege[0]).toBe(1);
    buch.sicht({ spiel: { ...g, schlaege: g.schlaege.map((_, i) => (i ? null : 0.5)) }, offenUm: null }, um + 0.2);
    expect(buch.spiel()!.schlaege[0]).toBe(0.5);
    buch.schlage(schlagUm(g, 1), 1); buch.sicht({ spiel: g, offenUm: null }, schlagUm(g, 1) + 2);
    expect(buch.spiel()!.schlaege[1]).toBeNull();
  });
});

describe('Wann die Karte da ist', () => {
  it('nur im Glas, und solange draußen niemand hilft: Dann tippt man mit', () => {
    expect(glasstelle(bildsicht('glasspiel'))).not.toBeNull();
    expect(glasstelle(bildsicht('mensch'))).toBeNull();
    const s: Sicht = bildsicht('hilfe'); s.ich.glasspiel = plan();
    expect(glasstelle(s)).toBeNull();
  });
});

describe('Glaskarte', () => {
  let jetzt: number, bild: Map<number, FrameRequestCallback>, gesendet: [number, number][];
  const warte = (bis: number): void => { while (jetzt < bis) act(() => { jetzt = Math.min(bis, jetzt + 1 / 60); const alle = [...bild.values()]; bild.clear(); for (const f of alle) f(jetzt * 1000); vi.advanceTimersByTime(17); }); };
  const karte = (): HTMLElement => document.querySelector('.skk')!;
  const tippe = ([x, y]: Stelle): void => { fireEvent.pointerDown(karte(), { button: 0, clientX: x, clientY: y, pointerId: 1 }); };
  beforeEach(() => {
    jetzt = 10; bild = new Map(); gesendet = []; setzeSprachwahl('de');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let n = 0;
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { bild.set(++n, f); return n; });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => { bild.delete(id); });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, KNACKFELD.b, KNACKFELD.h));
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const zeige = (g: Glasspiel): void => { render(<Glaskarte stelle={{ spiel: g, offenUm: null }} zeit={() => jetzt} schicke={(nr, um) => gesendet.push([nr, um])} />); };

  it('der Ring schließt sich, ein genauer Tipp schlägt einen Sprung und spart Zeit', () => {
    const g = plan(); zeige(g);
    expect(document.querySelectorAll('.skg-ziel')).toHaveLength(0);
    warte(schlagUm(g, 0) + DT - 0.6);
    const ring = (): number => Number(document.querySelector('.skg-ring')!.getAttribute('r')), weit = ring();
    warte(schlagUm(g, 0) + DT);
    expect(ring()).toBeLessThan(weit - 10);
    expect(document.querySelector('.skg-ziel')!.hasAttribute('data-jetzt')).toBe(true);
    // Etwas daneben mit dem Finger zählt auch.
    act(() => tippe([g.stellen[0]![0] + 20, g.stellen[0]![1] + 15]));
    expect(gesendet).toHaveLength(1); expect(gesendet[0]![0]).toBe(0);
    expect(document.querySelectorAll('.skg-sprung')).toHaveLength(1);
    expect(karte().textContent).toMatch(/Genau!.*−0,6\u00a0s/);
  });
  it('die Leertaste nimmt die Stelle, die dran ist; weit daneben getippt zählt nicht', () => {
    const g = plan(); zeige(g);
    warte(schlagUm(g, 0) + DT);
    act(() => tippe([350, 130])); expect(gesendet).toEqual([]);
    act(() => { fireEvent.keyDown(document.body, { code: 'Space' }); });
    expect(gesendet.map(([nr]) => nr)).toEqual([0]);
  });
  it('zu früh ist daneben und verbraucht; am Ende steht, dass es gleich aufspringt', () => {
    const g = plan(5); zeige(g);
    warte(schlagUm(g, 0) + DT - 0.5); act(() => tippe(g.stellen[0]!));
    expect(karte().textContent).toContain('Daneben!');
    expect(document.querySelectorAll('.skg-reihe [data-wert=daneben]')).toHaveLength(1);
    warte(schlagUm(g, 4) + 1.2);
    expect(karte().textContent).toContain('Gleich springt es auf');
  });
});
