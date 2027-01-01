/** Der Heizkessel, nachgerechnet: erst der Zeiger, dann das Ventil, dann die Rohre, und das Klopfen nie im Takt. */
import { HEIZREGLER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { KESSEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { describe, expect, it } from 'vitest';

import { BADMARKEN, dampfstrahl, heizkoerperbeben, kesselbeben, kesseldruck, KESSELTEILE, KLOPFT, klopfort, letzterSchlag, ROT, steigrohrbeben, TUERBLICK, ventildeckel, ventilwinkel } from './badablauf';
import { zeiten } from './ablauf';

const { los, trifft, ende } = zeiten(HEIZREGLER);

describe('Die Sabotage am Heizkessel', () => {
  it('der Zeiger steigt nur, steht beim Loslassen noch nicht im Roten und ist dort, bevor das Ventil auffliegt', () => {
    for (let t = 0.02; t < trifft; t += 0.02) expect(kesseldruck(t, false, 9), `bei ${t.toFixed(2)}`).toBeGreaterThanOrEqual(kesseldruck(t - 0.02, false, 9) - 1e-5);
    expect(kesseldruck(los, false, 0)).toBeLessThan(ROT);
    expect(kesseldruck(trifft - 0.25, false, 0)).toBeGreaterThan(ROT);
    // Am Ende der Panne springt er nicht, sondern fällt zurück.
    expect(Math.abs(kesseldruck(0, false, 0) - kesseldruck(20, true, 0))).toBeLessThan(0.05);
    expect(kesseldruck(0, false, 9)).toBeLessThan(0.3);
  });
  it('das Rad ist fertig gedreht, solange er noch daran gebunden ist', () => { expect(ventilwinkel(los)).toBeCloseTo(ventilwinkel(99), 5); });
  it('der Dampf kommt erst mit dem Knall, erst als Strahl und später nur noch in Wölkchen', () => {
    expect(dampfstrahl(trifft - 0.01, false)).toBe(0);
    expect(dampfstrahl(trifft, true)).toBe(1);
    for (let t = trifft + 4; t < 60; t += 0.1) expect(dampfstrahl(t, true)).toBeLessThanOrEqual(0.5);
    expect(ventildeckel(trifft - 0.01, 3.3, false).hoch).toBeLessThan(0.1);
    expect(ventildeckel(trifft + 0.02, 3.3, true).hoch).toBeGreaterThan(0.4);
  });
  it('dreimal klopft es, während man zusieht, danach unregelmäßig weiter und nie zweimal hintereinander am selben Rohr', () => {
    expect(KLOPFT.filter((t) => t < ende)).toHaveLength(3);
    const abstaende = KLOPFT.slice(1).map((t, i) => t - KLOPFT[i]!);
    expect(Math.min(...abstaende)).toBeGreaterThan(0.3);
    expect(Math.max(...abstaende)).toBeLessThan(4);
    expect(abstaende.reduce((a, b) => a + b, 0) / abstaende.length, 'im Mittel nicht öfter als alle anderthalb Sekunden').toBeGreaterThan(1.5);
    for (let i = 1; i < KLOPFT.length; i++) expect(klopfort(i)).not.toBe(klopfort(i - 1));
    expect(letzterSchlag(KLOPFT[0]! - 0.01)).toBeNull();
    for (const nr of [0, 1, 40]) expect(letzterSchlag(KLOPFT[nr]! + 0.1)).toEqual({ nr, seit: expect.closeTo(0.1, 5) });
  });
  it('gerüttelt wird an dem Rohr, das man hört, und an keinem anderen', () => {
    const um = (ort: number): number => KLOPFT[KLOPFT.findIndex((_, i) => klopfort(i) === ort)]! + 0.02;
    expect(steigrohrbeben(um(0), 0)).toBeGreaterThan(0.8); expect(steigrohrbeben(um(0), 1)).toBe(0); expect(steigrohrbeben(um(1), 1)).toBeGreaterThan(0.8);
    expect(Math.abs(heizkoerperbeben(um(2), Math.PI / 136))).toBeGreaterThan(0.04); expect(heizkoerperbeben(um(0), Math.PI / 136)).toBe(0);
  });
  it('der Kessel steht still, solange nichts ist, und bebt nie weiter als drei Zentimeter', () => {
    expect(kesselbeben(0, 5, false)).toEqual({ x: 0, y: 0, z: 0, rollt: 0 });
    for (let t = 0; t < 30; t += 0.05) { const b = kesselbeben(t, t * 1.7, t > trifft); for (const w of [b.x, b.y, b.z]) expect(Math.abs(w)).toBeLessThan(0.03); }
  });
  it('am lautesten ist der Knall am Ventil; die Uhr sitzt über dem Rad, und der Blick durch die Tür kommt noch im Film', () => {
    const l = BADMARKEN[HEIZREGLER]!, knall = l.reduce((a, b) => ((b.beben ?? 0) > (a.beben ?? 0) ? b : a));
    expect(knall.um).toBe(trifft); expect(knall.ort).toEqual(KESSELTEILE.ventil);
    expect(KESSELTEILE.uhr.y - KESSELTEILE.uhr.r).toBeGreaterThan(KESSEL.rad.y + 0.33);
    expect(TUERBLICK).toBeLessThan(ende - 1);
  });
});
