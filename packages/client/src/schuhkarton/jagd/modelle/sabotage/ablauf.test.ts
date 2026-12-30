import { MASCHINEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { describe, expect, it } from 'vitest';

import { AUTO, autoLage, DOMINO, LASER, laserlage, LASERZEITEN, marken, MARKEN, rohrstueck, schalterlage, steinspitze, steinwinkel, STEINZEITEN, tellerlage, tellerUnten, TELLER, zeiten } from './ablauf';

const SCHRITT = 1 / 60;
const alle = (nr: number, mehr = 1): number[] => Array.from({ length: Math.round((zeiten(nr).ende + mehr) / SCHRITT) }, (_, i) => i * SCHRITT);
const { auto, domino } = MASCHINEN;

describe('Aufziehauto', () => {
  it('steht, bis es losgelassen wird, trifft auf die Sekunde den Schalter und bleibt daneben liegen', () => {
    expect(Math.abs(autoLage(zeiten(AUTO).los - 0.01).z - auto.z)).toBeLessThan(0.12);
    const da = autoLage(zeiten(AUTO).trifft);
    expect(da.y).toBeCloseTo(auto.schalter.y, 1); expect(da.x).toBeCloseTo(auto.schalter.x, 0);
    const liegt = autoLage(zeiten(AUTO).ende);
    expect([liegt.x, liegt.z].map((x) => Number(x.toFixed(2)))).toEqual([auto.wrack.x, auto.wrack.z]);
    expect(Math.abs(liegt.rolle)).toBeGreaterThan(2.6);
  });
  it('fährt ohne Sprung und nie durch den Boden', () => {
    let alt = autoLage(0);
    for (const t of alle(AUTO)) {
      const l = autoLage(t);
      expect(Math.hypot(l.x - alt.x, l.y - alt.y, l.z - alt.z), `bei ${t.toFixed(2)}`).toBeLessThan(0.35);
      expect(l.y).toBeGreaterThanOrEqual(-1e-6);
      alt = l;
    }
  });
  it('der Schalter fällt erst, wenn es ihn trifft', () => {
    expect(schalterlage(zeiten(AUTO).trifft - 0.01)).toBe(0);
    expect(schalterlage(zeiten(AUTO).trifft + 0.01)).toBeGreaterThan(0.9);
  });
});

describe('Dominosteine', () => {
  it('kippen der Reihe nach, jeder erst, wenn der vor ihm ihn trifft, und keiner springt', () => {
    let alt = steinwinkel(0);
    for (const t of alle(DOMINO)) {
      const w = steinwinkel(t);
      w.forEach((x, i) => {
        if (t < STEINZEITEN[i]! && i > 0) expect(x, `Stein ${i} bei ${t.toFixed(2)}`).toBe(0);
        expect(Math.abs(x - alt[i]!), `Stein ${i} bei ${t.toFixed(2)}`).toBeLessThan(0.16);
      });
      alt = w;
    }
    expect(Math.min(...alt)).toBeGreaterThan(0.25);
  });
  it('keiner steckt im nächsten', () => {
    for (const t of alle(DOMINO)) {
      const w = steinwinkel(t);
      for (let i = 0; i + 1 < w.length; i++) {
        const n = domino.steine[i + 1]!, p = steinspitze(i, w[i]!), c = Math.cos(w[i + 1]!), s = Math.sin(w[i + 1]!);
        // Seine obere Kante liegt vor der Rückseite des nächsten.
        expect((p.z - n.z) * c + p.y * s - n.t, `Stein ${i} bei ${t.toFixed(2)}`).toBeGreaterThan(-0.03);
      }
    }
  });
  it('der letzte liegt am Regalbrett, wenn es kracht, und danach fallen alle Teller', () => {
    const { trifft, ende } = zeiten(DOMINO), l = steinspitze(domino.steine.length - 1, steinwinkel(trifft).at(-1)!);
    expect(l.y).toBeGreaterThan(domino.brett.y - 0.6);
    TELLER.forEach((_, i) => {
      expect(tellerlage(i, trifft).da).toBe(true);
      expect(tellerUnten(i)).toBeLessThan(ende - 0.2);
      expect(tellerlage(i, tellerUnten(i) - 0.001).y).toBeLessThan(0.2);
      expect(tellerlage(i, tellerUnten(i) + 0.001).da).toBe(false);
    });
  });
});

describe('Laserpistole', () => {
  it('lädt nach dem Abdrücken, schießt, und der Strahl brennt, bis das Rohr platzt', () => {
    const { los, trifft } = zeiten(LASER);
    expect(laserlage(los).abzug).toBeCloseTo(1, 1);
    expect(laserlage(los).strahl).toBeNull();
    expect(laserlage(LASERZEITEN.schuss - 0.01).ladung).toBeGreaterThan(0.95);
    expect(laserlage(trifft).strahl).toBe(1);
    expect(laserlage(trifft).glut).toBeCloseTo(1, 1);
    expect(laserlage(trifft + 0.3).strahl).toBeNull();
  });
  it('das Stück Rohr sitzt fest, bis es platzt, und liegt am Ende auf dem Boden', () => {
    const { trifft, ende } = zeiten(LASER), vorher = rohrstueck(0), nachher = rohrstueck(ende);
    expect(rohrstueck(trifft - 0.01).y).toBeCloseTo(vorher.y, 2);
    expect(nachher.y).toBeLessThan(0.3);
    expect(vorher.x - nachher.x).toBeGreaterThan(1.5);
  });
});

describe('Was dabei zu hören und zu spüren ist', () => {
  it.each([AUTO, DOMINO, LASER])('Sabotage %i: Jeder Augenblick kommt genau einmal, und der Knall fällt auf den Einschlag', (nr) => {
    let alt = 0;
    const kam = alle(nr).flatMap((t) => { const l = marken(nr, alt, t); alt = t; return l; });
    expect(kam).toEqual(MARKEN[nr]);
    const lautester = kam.reduce((a, b) => ((b.beben ?? 0) > (a.beben ?? 0) ? b : a));
    expect(lautester.um).toBe(zeiten(nr).trifft);
    expect(lautester.klang).toBeDefined();
  });
  it('wer mitten hinein zuschaltet, holt nichts nach', () => { expect(marken(LASER, 0, 3)).toEqual([]); });
});
