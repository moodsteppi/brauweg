/**
 * Tracking (docs/TRACKING.md): Was das Geraet verlaesst, ist nur der Topf
 * bzw. ein Knopfname — und ohne „Zulassen“ gar nichts.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { analyseNeuFragen, analyseNotiere, analysePuffer, analyseWaehlen, bannerOffen, knopfName } from './analyse';
import { quelleAus } from './herkunft-topf';

describe('Herkunftstopf', () => {
  it('nimmt nur die Gruppe, nie die Adresse', () => {
    expect(quelleAus('https://www.google.de/search?q=doppelkopf+online', null)).toBe('google');
    expect(quelleAus('https://l.instagram.com/?u=x', null)).toBe('instagram');
    expect(quelleAus('https://play.google.com/store/apps', null)).toBe('playstore');
    expect(quelleAus('https://t.co/abc', null)).toBe('x');
    expect(quelleAus('https://broweggames.de/', null)).toBe('eigene');
    expect(quelleAus('https://irgendwo.example/', null)).toBe('andere');
    expect(quelleAus('kein url', null)).toBe('andere');
    expect(quelleAus('', null)).toBe('direkt');
  });

  it('ein Flyer-Link gewinnt gegen die Weiterleitung', () => {
    expect(quelleAus('https://broweggames.de/', 'flyer-bierdeckel')).toBe('flyer');
    expect(quelleAus('', 'insta-test')).toBe('direkt');
  });
});

describe('Knopfname', () => {
  it('benannt, beschriftet, aber nie aus Feldern', () => {
    document.body.innerHTML = `
      <button id="a" data-analyse="gast-start"><span id="a1">Los</span></button>
      <button id="b" aria-label="Zurück">‹</button>
      <a id="c" href="#">  Doppelkopf   spielen </a>
      <input id="d" value="geheim" />
      <div data-analyse-aus><button id="e">Senden</button></div>
      <p id="f">nur Text</p>`;
    const el = (id: string) => document.getElementById(id);
    expect(knopfName(el('a1'))).toBe('gast-start');
    expect(knopfName(el('b'))).toBe('Zurück');
    expect(knopfName(el('c'))).toBe('Doppelkopf spielen');
    expect(knopfName(el('d'))).toBeNull();
    expect(knopfName(el('e'))).toBeNull();
    expect(knopfName(el('f'))).toBeNull();
  });
});

describe('Einwilligung', () => {
  afterEach(() => localStorage.clear());

  it('ohne Zulassen wird nichts vorgemerkt, nach Ablehnen auch nicht', () => {
    analyseNotiere('klick', 'A');
    expect(analysePuffer()).toHaveLength(0);
    analyseWaehlen('nein');
    analyseNotiere('klick', 'B');
    expect(analysePuffer()).toHaveLength(0);
    expect(localStorage.getItem('brauweg:analyse-geraet')).toBeNull();
  });

  it('Ablehnen ueber die Datenschutz-Einstellungen loescht die Kennung', () => {
    analyseWaehlen('ja');
    localStorage.setItem('brauweg:analyse-geraet', 'g-1');
    expect(bannerOffen()).toBe(false);
    analyseNeuFragen();
    expect(bannerOffen()).toBe(true);
    analyseWaehlen('nein');
    expect(bannerOffen()).toBe(false);
    expect(localStorage.getItem('brauweg:analyse-geraet')).toBeNull();
  });
});
