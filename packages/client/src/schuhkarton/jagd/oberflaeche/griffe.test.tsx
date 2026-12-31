/** Tasten, Maustaste und Controllerknöpfe rufen dieselben Griffe, und an den Knöpfen steht, was man gerade in der Hand hat. */
import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import de from '../../../i18n/de/schuhkarton-jagd';
import en from '../../../i18n/en/schuhkarton-jagd';
import { setzeSprachwahl } from '../../../i18n';
import { setzeGeraet, vergissGeraet } from '../eingabe/geraet';
import { horchePads } from '../eingabe/padquelle';
import { Probepad } from '../eingabe/padprobe';
import type { Padknopf } from '../eingabe/padwerte';
import { BELEGUNG } from './Belegung';
import { verbindePadtasten } from './padtasten';
import { Steuerungswahl } from './Steuerungswahl';
import { verbindeTasten, type Tasten } from './tasten';
import { Zeichen } from './Zeichen';

let gerufen: string[], griffe: Tasten, enden: (() => void)[], rolle: Rolle;
beforeEach(() => {
  gerufen = []; enden = []; rolle = 'mensch'; setzeSprachwahl('de');
  griffe = { tun: () => gerufen.push('tun'), springen: (an) => gerufen.push(an ? 'springt' : 'springt nicht'), ziffer: () => false, horchen: () => gerufen.push('horchen'), karte: () => gerufen.push('karte'), zurueck: () => gerufen.push('zurueck'), ueberspringen: () => gerufen.push('weiter') };
});
afterEach(() => { for (const f of enden) f(); cleanup(); vergissGeraet(); vi.unstubAllGlobals(); });

describe('Controllerknöpfe', () => {
  let pad: Probepad, bild: FrameRequestCallback[];
  const weiter = (): void => { const alle = bild; bild = []; for (const f of alle) f(performance.now()); };
  const druecke = (k: Padknopf): string[] => { gerufen = []; pad.knopf(k); weiter(); pad.knopf(k, false); weiter(); return gerufen; };
  beforeEach(() => {
    bild = []; vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => bild.push(f)); vi.stubGlobal('cancelAnimationFrame', () => { bild = []; });
    pad = new Probepad(); enden.push(verbindePadtasten(() => rolle, () => griffe), pad.steck(), horchePads()); weiter();
  });
  it('Mensch: A und der rechte Trigger sind der große Knopf, solange er gehalten wird', () => {
    expect(druecke('ja')).toEqual(['springt', 'springt nicht']); expect(druecke('rt')).toEqual(['springt', 'springt nicht']);
    expect(druecke('oben')).toEqual(['karte']); expect(druecke('start')).toEqual(['zurueck']); expect(druecke('wahl')).toEqual(['weiter']);
    // `horchen` ist beim Menschen der kleine Knopf daneben: loslassen, und beim Churro tanzen.
    expect(druecke('nein')).toEqual([]); expect(druecke('links')).toEqual(['horchen']);
  });
  it('beide zugleich sind ein Druck', () => { pad.knopf('ja'); weiter(); pad.knopf('rt'); weiter(); pad.knopf('ja', false); weiter(); expect(gerufen).toEqual(['springt']); pad.knopf('rt', false); weiter(); expect(gerufen).toEqual(['springt', 'springt nicht']); });
  it('Alien: greifen, schlagen oder werfen, horchen, Übersicht', () => {
    rolle = 'alien';
    expect([druecke('ja'), druecke('rt'), druecke('links'), druecke('oben'), druecke('nein'), druecke('start')]).toEqual([['tun'], ['tun'], ['springt', 'springt nicht'], ['horchen'], ['karte'], ['zurueck']]);
  });
});

describe('Tasten und Maustaste', () => {
  beforeEach(() => { enden.push(verbindeTasten(() => griffe)); });
  it('die linke Maustaste ist der große Knopf, aber nur mit gefangener Maus', () => {
    fireEvent.mouseDown(document.body, { button: 0 }); fireEvent.mouseUp(document.body, { button: 0 });
    expect(gerufen).toEqual([]);
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => document.body });
    fireEvent.mouseDown(document.body, { button: 2 }); fireEvent.mouseDown(document.body, { button: 0 }); fireEvent.mouseUp(document.body, { button: 0 });
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null });
    expect(gerufen).toEqual(['springt', 'springt nicht']);
  });
  it('Enter überspringt in der Übung, sonst bleibt es dem Browser', () => {
    fireEvent.keyDown(document.body, { code: 'Enter' }); expect(gerufen).toEqual(['weiter']);
    griffe = { ...griffe, ueberspringen: undefined };
    expect(fireEvent.keyDown(document.body, { code: 'Enter' })).toBe(true);
  });
});

describe('Was am Knopf steht', () => {
  const alle = (): string[] => [...document.querySelectorAll('kbd')].map((k) => k.textContent!);
  it('nichts mit dem Finger, sofort die Taste und sofort der Controllerknopf', () => {
    render(<><Zeichen griff="gross" /><Zeichen griff="karte" /></>);
    expect(alle()).toEqual([]);
    act(() => setzeGeraet('tasten')); expect(alle()).toEqual(['Leertaste', 'M']);
    act(() => setzeGeraet('pad', 'xbox')); expect(alle()).toEqual(['A', 'Y']);
    act(() => setzeGeraet('pad', 'nintendo')); expect(alle()).toEqual(['A', 'X']);
    act(() => setzeGeraet('pad', 'playstation')); expect(alle()).toEqual(['', '']);
    expect(document.querySelectorAll('kbd path')).toHaveLength(2);
    act(() => setzeGeraet('finger')); expect(alle()).toEqual([]);
  });
  it('die Wahl zwischen Stick und Finger gibt es nur am Handy, sonst steht dort die Belegung', () => {
    for (const r of ['mensch', 'alien'] as const) {
      const { unmount } = render(<Steuerungswahl rolle={r} />);
      expect(screen.getAllByRole('radio')).toHaveLength(2);
      for (const g of ['tasten', 'pad'] as const) {
        act(() => setzeGeraet(g));
        expect(screen.queryAllByRole('radio')).toHaveLength(0);
        expect(screen.getAllByRole('listitem').map((z) => z.textContent!.trim())).toHaveLength(BELEGUNG[g][r].length);
      }
      act(() => setzeGeraet('finger')); unmount();
    }
  });
  it('jede Tat der Belegung hat in beiden Sprachen ein kurzes Wort', () => {
    for (const g of ['tasten', 'pad'] as const) for (const r of ['mensch', 'alien'] as const) for (const [tat] of BELEGUNG[g][r]) for (const w of [de, en] as Record<string, string>[]) expect(w[`schuhkarton.jagd.belegung.${tat}`]?.length, tat).toBeGreaterThan(2);
  });
  it('kein Satz der Übung und keiner in der Runde nennt ein Gerät', () => {
    // „key“ ist im Englischen auch der Schlüssel.
    const geraete = /\b(tipp\w*|wisch\w*|taste\w*|maus|klick\w*|finger|stick|bildschirm|tap|swipe|click|mouse|keyboard|screen)\b/i;
    for (const w of [de, en] as Record<string, string>[]) for (const [k, v] of Object.entries(w)) if (/\.jagd\.(uebung|hinweis)\./.test(k)) expect(v, k).not.toMatch(geraete);
  });
});
