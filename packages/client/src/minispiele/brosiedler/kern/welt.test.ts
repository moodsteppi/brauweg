// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { BERG, STRAND, WASSER, WIESE } from './katalog';
import { neuesSpiel } from './index';
import { erzeugeWelt } from './welt';

describe('Archipel', () => {
  it('ist aus derselben Saat bitgleich und aus einer anderen verschieden', () => {
    const a = erzeugeWelt(42);
    const b = erzeugeWelt(42);
    const c = erzeugeWelt(43);
    expect(Array.from(a.karte.boden)).toEqual(Array.from(b.karte.boden));
    expect(Array.from(a.karte.baum)).toEqual(Array.from(b.karte.baum));
    expect(a.inseln).toEqual(b.inseln);
    expect(Array.from(a.karte.boden)).not.toEqual(Array.from(c.karte.boden));
  });

  for (const saat of [1, 7, 99, 2026, 123456]) {
    it(`Saat ${saat}: 10–14 Inseln, Größen, Klima, Fruchtbarkeiten`, () => {
      const { karte, inseln, startinseln } = erzeugeWelt(saat);
      expect(karte.breite).toBe(256);
      expect(karte.hoehe).toBe(256);
      expect(inseln.length).toBeGreaterThanOrEqual(10);
      expect(inseln.length).toBeLessThanOrEqual(14);
      expect(startinseln).toHaveLength(4);

      // Jedes Landfeld gehört zu einer Insel, jedes Wasserfeld zu keiner.
      for (let i = 0; i < karte.boden.length; i++) {
        if (karte.boden[i] === WASSER) expect(karte.insel[i]).toBe(-1);
        else expect(karte.insel[i]).toBeGreaterThanOrEqual(0);
      }

      for (const insel of inseln) {
        const breite = insel.x1 - insel.x0 + 1;
        const hoehe = insel.y1 - insel.y0 + 1;
        expect(insel.fruchtbarkeiten.length).toBeGreaterThanOrEqual(2);
        expect(insel.fruchtbarkeiten.length).toBeLessThanOrEqual(4);
        if (insel.fruchtbarkeiten.includes('wein')) expect(insel.klima).toBe('sued');
        if (insel.fruchtbarkeiten.includes('gold') || insel.fruchtbarkeiten.includes('erz')) {
          let berge = 0;
          for (let i = 0; i < karte.boden.length; i++) if (karte.insel[i] === insel.id && karte.boden[i] === BERG) berge += 1;
          expect(berge).toBeGreaterThanOrEqual(6);
        }
        if (insel.startinsel) {
          expect(insel.fruchtbarkeiten).toEqual(expect.arrayContaining(['obst', 'lehm']));
          // Rund 70 × 70 Bauland.
          let bauland = 0;
          for (let i = 0; i < karte.boden.length; i++) {
            if (karte.insel[i] === insel.id && (karte.boden[i] === WIESE || karte.boden[i] === STRAND)) bauland += 1;
          }
          expect(bauland).toBeGreaterThan(60 * 60);
          expect(breite).toBeGreaterThan(65);
        } else {
          expect(Math.max(breite, hoehe)).toBeGreaterThanOrEqual(12);
          expect(Math.max(breite, hoehe)).toBeLessThanOrEqual(92);
        }
      }
      // Jede Kette ist irgendwo möglich.
      const alle = new Set(inseln.flatMap((i) => i.fruchtbarkeiten));
      for (const f of ['obst', 'hopfen', 'wein', 'erz', 'lehm']) expect(alle.has(f as never)).toBe(true);
    });
  }

  it('alles Wasser hängt am Meer (keine Binnenseen)', () => {
    const { karte } = erzeugeWelt(5);
    const n = karte.breite * karte.hoehe;
    const gesehen = new Uint8Array(n);
    const stapel = [0];
    while (stapel.length) {
      const i = stapel.pop()!;
      if (gesehen[i] || karte.boden[i] !== WASSER) continue;
      gesehen[i] = 1;
      const x = i % karte.breite;
      if (x > 0) stapel.push(i - 1);
      if (x < karte.breite - 1) stapel.push(i + 1);
      if (i >= karte.breite) stapel.push(i - karte.breite);
      if (i < n - karte.breite) stapel.push(i + karte.breite);
    }
    for (let i = 0; i < n; i++) if (karte.boden[i] === WASSER) expect(gesehen[i]).toBe(1);
  });

  it('jeder Siedler startet mit Kontor am Ufer, Lager, Schiff und Wald in Reichweite', () => {
    const s = neuesSpiel({ saat: 3, bots: 3 });
    expect(s.spieler).toHaveLength(4);
    for (const sp of s.spieler) {
      const insel = s.inseln[sp.heimat];
      expect(insel.startinsel).toBe(true);
      expect(insel.besitzer).toBe(sp.id);
      const kontor = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === sp.id)!;
      expect(kontor.hafen).toBeGreaterThanOrEqual(0);
      expect(s.karte.boden[kontor.hafen]).toBe(WASSER);
      expect(insel.lager.holz).toBe(40);
      expect(s.schiffe.some((sch) => sch.besitzer === sp.id && sch.art === 'handelsschiff')).toBe(true);
      let baeume = 0;
      const k = s.karte;
      for (let y = kontor.y - 12; y <= kontor.y + 14; y++) {
        for (let x = kontor.x - 12; x <= kontor.x + 14; x++) if (x >= 0 && y >= 0 && x < 256 && y < 256 && k.baum[y * 256 + x]) baeume += 1;
      }
      expect(baeume).toBeGreaterThan(30);
    }
  });
});
