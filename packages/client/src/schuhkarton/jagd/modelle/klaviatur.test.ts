// @vitest-environment node
/** Die Klaviermatte: Es leuchten immer genau die Tasten, auf denen jemand steht, und keine sonst. */
import { Vector3, type Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import { HAELT, Klaviatur, klavierruhe, note, NOTENZEIT, stehtAuf, TASTEN, tastenlage, tastenort } from './klaviatur';

const LANG = 2.6, BILD = 1 / 60, ALLE = Array.from({ length: TASTEN }, (_, i) => i);
const unten = (k: Klaviatur): number[] => ALLE.filter((i) => k.unten[i]);
const laufe = (k: Klaviatur, s: number, orte: readonly number[]): number[] => { const neu: number[] = []; for (let t = 0; t < s; t += BILD) { neu.push(...k.betritt(orte)); k.aktualisieren(BILD); } return neu; };
const weg = (m: Matrix4): boolean => m.elements[0] === 0 && m.elements[1] === 0 && m.elements[2] === 0;

describe('Klaviermatte', () => {
  it('wer mitten auf einer Taste steht, drückt nur sie, und sie bleibt unten, solange er steht; geklungen hat sie einmal', () => {
    for (const i of ALLE) {
      const k = new Klaviatur(LANG, true), neu = laufe(k, 5, [tastenort(LANG, i)]);
      expect(unten(k)).toEqual([i]); expect(neu).toEqual([i]);
      laufe(k, HAELT + 0.02, []);
      expect(unten(k)).toEqual([]);
    }
  });
  it('zwischen zweien sind es beide, am Rand die äußerste, und nie mehr als zwei nebeneinander', () => {
    const k = new Klaviatur(LANG, true);
    laufe(k, 0.1, [(tastenort(LANG, 3) + tastenort(LANG, 4)) / 2]);
    expect(unten(k)).toEqual([3, 4]);
    for (const [x, taste] of [[-LANG / 2, 0], [-9, 0], [LANG / 2 + 0.1, 7]] as const) { const r = new Klaviatur(LANG, true); laufe(r, 0.1, [x]); expect(unten(r)).toEqual([taste]); }
    for (let x = -1.5; x <= 1.5; x += 0.01) { const l = ALLE.filter((i) => stehtAuf(LANG, i, x)); expect(l.length, `${x}`).toBeGreaterThan(0); expect(l.length).toBeLessThanOrEqual(2); if (l.length === 2) expect(l[1]! - l[0]!).toBe(1); }
  });
  it('stehen mehrere darauf, leuchten die Tasten von allen, und geht einer, gehen nur seine aus', () => {
    const k = new Klaviatur(LANG, true), [a, b] = [tastenort(LANG, 1), tastenort(LANG, 6)];
    laufe(k, 1, [a, b]); expect(unten(k)).toEqual([1, 6]);
    expect(laufe(k, 1, [b])).toEqual([]); expect(unten(k)).toEqual([6]);
  });
  it('wer darüberläuft, spielt jede Taste der Reihe nach genau einmal, auch im vollen Lauf und in beide Richtungen', () => {
    for (const hin of [1, -1]) for (const tempo of [0.8, 2.5, 5]) {
      const k = new Klaviatur(LANG, true), neu: number[] = [];
      for (let x = -1.18; x <= 1.18; x += tempo * BILD) { neu.push(...k.betritt([x * hin])); k.aktualisieren(BILD); }
      expect(neu).toEqual(hin > 0 ? ALLE : [...ALLE].reverse());
    }
  });
  it('wer an der Fuge ein wenig schwankt, lässt sie nicht flackern', () => {
    const k = new Klaviatur(LANG, true), rand = tastenort(LANG, 2) + (tastenort(LANG, 1) - tastenort(LANG, 0)) / 2 + 0.1, neu: number[] = [];
    for (let i = 0; i < 300; i++) { neu.push(...k.betritt([rand + 0.012 * Math.sin(i)])); k.aktualisieren(BILD); }
    expect(neu.length).toBeLessThanOrEqual(2);
  });
  it('eine gedrückte Taste liegt flach auf dem Rücken; losgelassen federt sie nach und liegt dann genau wie zuvor', () => {
    const [, r] = klavierruhe(LANG), oben = (m: Matrix4): number => new Vector3(0, 0, 0).applyMatrix4(m).y;
    // Ihre bunte Unterseite zeigt nach oben.
    expect(new Vector3(0, -1, 0).transformDirection(tastenlage(r!, true, 0)).y).toBeGreaterThan(0);
    for (let t = 0; t < 0.4; t += BILD) { expect(oben(tastenlage(r!, false, t))).toBeGreaterThanOrEqual(oben(r!)); expect(oben(tastenlage(r!, false, t))).toBeLessThan(oben(r!) + 0.09); }
    expect(tastenlage(r!, false, Infinity).elements).toEqual(r!.elements);
  });
  it('aus einer gedrückten Taste steigt eine Note und ist dann fort; wer weniger Bewegung will, sieht keine', () => {
    expect([0, NOTENZEIT, 9, Infinity].map((t) => weg(note(t, 3, 0, LANG)))).toEqual([true, true, true, true]);
    const hoehen = [0.2, 0.4, 0.6, 0.8, 1].map((t) => note(t, 3, 0, LANG).elements[13]!);
    expect([...hoehen].sort((a, b) => a - b)).toEqual(hoehen); expect(hoehen.at(-1)).toBeGreaterThan(1);
    const k = new Klaviatur(LANG, true), still = new Klaviatur(LANG, false);
    for (const e of [k, still]) laufe(e, 0.1, [tastenort(LANG, 3)]);
    expect(k.noten.filter((n) => n.seit < Infinity).map((n) => n.taste)).toEqual([3]);
    expect(still.noten.filter((n) => n.seit < Infinity)).toEqual([]); expect(unten(still)).toEqual([3]);
  });
  it('ist niemand mehr da, kommt alles zur Ruhe, und eine neue Runde beginnt still', () => {
    const k = new Klaviatur(LANG, true);
    expect(k.ruht).toBe(true);
    laufe(k, 0.3, [0]); expect(k.ruht).toBe(false);
    laufe(k, 2, []); expect(k.ruht).toBe(true);
    laufe(k, 0.3, [0]); k.neu(); expect(k.ruht).toBe(true); expect(unten(k)).toEqual([]);
  });
});
