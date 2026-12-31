// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { BODEN, FEST, MOEBEL, RAUMSCHIFF, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGENTIEFE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { imBlick } from '../anflug';
import { insBild, tiefe } from '../ebene';
import { durchblick, endlage, istHoch, QUERFELD, werklage, zurWelt, type Ort } from './lage';

const SPIELE = Object.keys(STATIONEN) as SpielArt[];
/** Kleines Handy, Handy, großer Bildschirm, beinahe quadratisch. */
const MASSE = [[320, 568], [390, 844], [844, 390], [667, 375], [1920, 1080], [1100, 1000]] as const;
const faelle = SPIELE.flatMap((spiel) => MASSE.map(([b, h]) => ({ spiel, b, h, was: `${spiel} ${b}×${h}` })));
const stellen = (spiel: SpielArt, hoch: boolean): Ort[] => { const f = werklage(spiel, hoch).sicht; return [0, 0.25, 0.5, 0.8, 1].flatMap((u) => [0, 0.3, 0.5, 1].map((v) => ({ x: f.x + u * f.b, y: f.y + v * f.h }))); };

describe('Das Werkfeld', () => {
  it('jede Stelle ist ganz im Bild, und der Strahl durch ihren Bildpunkt trifft wieder genau sie', () => {
    for (const { spiel, b, h, was } of faelle) {
      const d = durchblick(spiel, b / h);
      for (const o of stellen(spiel, istHoch(b / h))) for (const tief of [0, 16, 40]) {
        const s = d.zumSchirm(o, tief), da = d.aufFeld(s.x, s.y, tief);
        expect(Math.hypot(da.x - o.x, da.y - o.y), was).toBeLessThan(1e-6);
        if (tief > 0) continue;
        for (const k of [s.x, s.y]) { expect(k, was).toBeGreaterThan(-1e-6); expect(k, was).toBeLessThan(1 + 1e-6); }
      }
    }
  });

  it('rechnet wie die Kamera im Haus', () => {
    for (const { spiel, b, h, was } of faelle) {
      const seiten = b / h, k = endlage(spiel, seiten), l = werklage(spiel, istHoch(seiten)), d = durchblick(spiel, seiten), auf = Math.tan((k.oeffnung * Math.PI) / 360);
      for (const o of stellen(spiel, istHoch(seiten))) {
        const { quer, hoch } = imBlick(k, zurWelt(l, o, 16)), s = d.zumSchirm(o);
        expect(s.x, was).toBeCloseTo((quer / (auf * seiten) + 1) / 2, 9);
        expect(s.y, was).toBeCloseTo((1 - hoch / auf) / 2, 9);
      }
    }
  });

  it('ist groß genug: Eine Einheit ist rund ein Bildpunkt, auch wo das Feld liegt', () => {
    for (const { spiel, b, h, was } of faelle) {
      const d = durchblick(spiel, b / h), { um } = d.lage, a = d.zumSchirm({ x: um.x - 32, y: um.y }), z = d.zumSchirm({ x: um.x + 32, y: um.y }), o = d.zumSchirm({ x: um.x, y: um.y - 32 }), u = d.zumSchirm({ x: um.x, y: um.y + 32 }), klein = Math.min(b / 390, h / 390, 1);
      expect((z.x - a.x) * b, was).toBeGreaterThan(52 * klein);
      expect((u.y - o.y) * h, was).toBeGreaterThan(42 * klein);
    }
  });

  it('steht nicht im Boden, in keiner Wand und in keinem Möbel', () => {
    // Der blaue Kessel macht dem des Spiels Platz.
    const k = MOEBEL.find((m) => m.art === 'kessel')!, ersetzt = FEST.find((f) => f.x === k.x && f.z === k.z && f.y === k.y), bank = MOEBEL.find((m) => m.art === 'fernsehbank')!, unter = { kessel: k.y - k.dicke!, muell: 0, fernseher: bank.y } as Partial<Record<SpielArt, number>>;
    for (const spiel of SPIELE) for (const hoch of [true, false]) {
      const l = werklage(spiel, hoch);
      for (const o of stellen(spiel, hoch)) {
        // In den Höhen des Kerns: Die Garage liegt im Bild tiefer.
        const w = zurWelt(l, o); w.y += tiefe(l.mitte);
        // Was dort unter der Arbeitsplatte, in der Fernsehbank oder unter dem Boden läge, benutzt kein Spiel.
        if (w.y < (unter[spiel] ?? -1)) continue;
        const drin = FEST.find((f) => f.id !== BODEN.id && f !== ersetzt && Math.abs(w.x - f.x) < f.b / 2 && Math.abs(w.z - f.z) < f.t / 2 && w.y < f.y - 0.05 && w.y > f.y - f.dicke);
        expect(w.y, `${spiel} ${hoch}`).toBeGreaterThan(0);
        expect(drin && `${spiel} ${hoch ? 'hoch' : 'quer'} ${o.x},${o.y} in ${drin.id}`).toBeUndefined();
      }
    }
  });

  it('beim Motor liegt es im Bild so tief wie die ganze Garage, und dort steht auch die Kamera', () => {
    const m = STATIONEN.motor;
    for (const [b, h] of MASSE) {
      const l = werklage('motor', istHoch(b / h)), k = endlage('motor', b / h);
      expect(insBild({ x: m.x, y: 0, z: m.z }).y).toBe(-GARAGENTIEFE);
      expect(Math.hypot(l.mitte.x - m.x, l.mitte.z - m.z)).toBeLessThan(4);
      // Vor der offenen Platte, nicht in der Luft darüber.
      expect(l.mitte.y).toBeGreaterThan(RAUMSCHIFF.unten - GARAGENTIEFE);
      expect(l.mitte.y).toBeLessThan(RAUMSCHIFF.rand.hoehe - GARAGENTIEFE);
      expect(k.ort.y).toBeGreaterThan(l.mitte.y);
      expect(k.ort.y).toBeLessThan(l.mitte.y + 4);
    }
  });

  it('das Querfeld bleibt, wie die Spiele es kennen', () => { expect(QUERFELD).toEqual({ x: 0, y: 0, b: 720, h: 360 }); });
});
