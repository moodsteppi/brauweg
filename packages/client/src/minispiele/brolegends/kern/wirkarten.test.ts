import { describe, expect, it } from 'vitest';

import { hatZeichen } from '../Zeichen';
import { FAEHIGKEITEN, faehigkeitPer } from './faehigkeiten';
import { GEGENSTAENDE } from './laden';
import { AKTIV_ARTEN, PASSIV_ARTEN, WIRKARTEN, WIRKART_REIHE, ZUSATZ, ZUSTAND_ART, aktivWirkarten, faehigkeitWirkarten, gegenstandWirkarten, ohneWirkart, passivWirkarten, wirkartZeichen, zahlart } from './wirkarten';

describe('BroLegends: Wirkarten (Tom, 19.12.2026)', () => {
  it('jede Fähigkeit hat mindestens eine Wirkart — sonst fehlt eine Zeile in ZUSATZ (kern/wirkarten.ts)', () => {
    expect(ohneWirkart()).toEqual([]);
    for (const f of FAEHIGKEITEN) expect(faehigkeitWirkarten(f).length, f.id).toBeGreaterThan(0);
  });

  it('jede Wirkung eines Gegenstands hat mindestens eine Wirkart — passiv und zum Auslösen', () => {
    for (const g of GEGENSTAENDE) {
      if (g.passiv) expect(passivWirkarten(g.passiv.art).length, `${g.id}: passiv „${g.passiv.art}“ fehlt in PASSIV_ARTEN`).toBeGreaterThan(0);
      if (g.aktiv) expect(aktivWirkarten(g.aktiv.art).length, `${g.id}: aktiv „${g.aktiv.art}“ fehlt in AKTIV_ARTEN`).toBeGreaterThan(0);
      // Ein Grundteil hat keine Wirkung und keine Marke.
      if (!g.passiv && !g.aktiv) expect(gegenstandWirkarten(g), g.id).toEqual([]);
    }
  });

  it('jeder Zustand, den eine Fähigkeit setzt, hat eine Wirkart', () => {
    for (const f of FAEHIGKEITEN) for (const z of f.setzt) expect(ZUSTAND_ART[z], `${f.id} setzt ${z}`).toBeDefined();
  });

  it('die Tabellen nennen nur, was es gibt', () => {
    for (const id of Object.keys(ZUSATZ)) expect(faehigkeitPer(id), id).not.toBeNull();
    const passive = new Set(GEGENSTAENDE.flatMap((g) => (g.passiv ? [g.passiv.art as string] : [])));
    const aktive = new Set(GEGENSTAENDE.flatMap((g) => (g.aktiv ? [g.aktiv.art as string] : [])));
    for (const art of Object.keys(PASSIV_ARTEN)) expect(passive.has(art), art).toBe(true);
    for (const art of Object.keys(AKTIV_ARTEN)) expect(aktive.has(art), art).toBe(true);
    const alle = new Set<string>(WIRKART_REIHE);
    for (const liste of [...Object.values(ZUSATZ), ...Object.values(PASSIV_ARTEN), ...Object.values(AKTIV_ARTEN), Object.values(ZUSTAND_ART)]) for (const w of liste) expect(alle.has(w), w).toBe(true);
  });

  it('jede Wirkart hat ein Wort (genau eins), eine eigene Farbe, einen Satz und eine Zeichnung', () => {
    expect(Object.keys(WIRKARTEN).sort()).toEqual([...WIRKART_REIHE].sort());
    const worte = new Set<string>();
    const farben = new Set<string>();
    for (const w of WIRKART_REIHE) {
      const info = WIRKARTEN[w];
      expect(info.wort, w).toMatch(/^\p{Lu}\p{Ll}+$/u);
      expect(info.farbe, w).toMatch(/^#[0-9a-f]{6}$/);
      expect(info.text.length, w).toBeGreaterThan(10);
      expect(hatZeichen(wirkartZeichen(w)), w).toBe(true);
      worte.add(info.wort);
      farben.add(info.farbe);
    }
    expect(worte.size).toBe(WIRKART_REIHE.length);
    expect(farben.size).toBe(WIRKART_REIHE.length);
  });

  it('liest die Wirkarten aus den Daten: Zustände, Fläche, Zusatz — ohne Doppelte, in fester Reihenfolge', () => {
    expect(faehigkeitWirkarten(faehigkeitPer('zap')!)).toEqual(['betaeubt', 'flaeche', 'kombo']);
    expect(faehigkeitWirkarten(faehigkeitPer('schneeball')!)).toEqual(['langsam']);
    expect(faehigkeitWirkarten(faehigkeitPer('fluch')!)).toEqual(['schwach', 'wund']);
    expect(faehigkeitWirkarten(faehigkeitPer('eisloch')!)).toEqual(['sprung', 'heilung']);
    // Die Eiswand hat ein Wirkfeld, macht aber keinen Schaden: keine Fläche.
    expect(faehigkeitWirkarten(faehigkeitPer('eiswand')!)).toEqual(['sperre']);
    // Der Radius der Möwen ist ihre Aufmerksamkeit, kein Wirkfeld: Jede trifft genau einen.
    expect(faehigkeitWirkarten(faehigkeitPer('moewen')!)).toEqual(['ruf']);
    expect(faehigkeitWirkarten(faehigkeitPer('treibsand')!)).toEqual(['langsam', 'flaeche', 'zug']);
    expect(gegenstandWirkarten(GEGENSTAENDE.find((g) => g.id === 'riesenmorgenstern')!)).toEqual(['betaeubt', 'flaeche', 'stoss']);
    expect(gegenstandWirkarten(GEGENSTAENDE.find((g) => g.id === 'ring')!)).toEqual(['unsichtbar', 'last']);
  });

  it('eine Fähigkeit ohne Zustand, Fläche und Zusatz hat keine Wirkart: Die Oberfläche zeigt dann keine Marken, der Test oben meldet sie', () => {
    expect(faehigkeitWirkarten({ id: 'gibt-es-noch-nicht', setzt: [], radius: 0, schaden: [50, 70, 90] })).toEqual([]);
    expect(passivWirkarten('gibt-es-noch-nicht')).toEqual([]);
    expect(aktivWirkarten(undefined)).toEqual([]);
  });

  it('weiß, was die Zahl einer Fähigkeit bedeutet: Schaden, Schaden je Sekunde oder Heilung', () => {
    const art = (id: string): string => zahlart(faehigkeitPer(id)!);
    expect(art('schneeball')).toBe('schaden');
    expect(art('rutscher')).toBe('schaden');
    expect(art('seelenstrahl')).toBe('schaden');
    expect(art('feuerfeld')).toBe('jeSekunde');
    expect(art('wirbel')).toBe('jeSekunde');
    expect(art('treibsand')).toBe('jeSekunde');
    expect(art('eisloch')).toBe('heilung');
    expect(art('steinhaut')).toBe('heilung');
    expect(art('spiegeleis')).toBe('heilung');
    expect(art('bambussnack')).toBe('heilung');
    expect(art('eiswand')).toBe('keine');
    expect(art('schattenschritt')).toBe('keine');
  });
});
