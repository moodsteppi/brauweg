/** Was beim Handy und was beim Controller ankommt, und dass es nie zu viel wird. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeVibration, spuere, vergissVibration } from '../../oberflaeche/fuehlbar';
import { setzeGeraet, vergissGeraet } from '../eingabe/geraet';
import { Probepad } from '../eingabe/padprobe';
import { amHandy, amPad, Drossel, gib, handymuster, padRuettelt, ruhig, type Gefuehl, type Rang } from './motor';
import { ruettle } from './stoesse';

const stoss = (rang: Rang, ms = 40, kraft = 0.5, n = 1): Gefuehl => ({ rang, pulse: Array.from({ length: n }, () => ({ ms, kraft })) });

describe('Drossel', () => {
  it('Wichtiges verdrängt Unwichtiges, nie umgekehrt; bei gleichem Rang gewinnt der stärkere Stoß', () => {
    const d = new Drossel();
    expect(d.darf(stoss(1, 100), 0)).toBe(true);
    expect(d.darf(stoss(0, 10), 20)).toBe(false);
    expect(d.darf(stoss(3, 100, 0.9), 30)).toBe(true);
    expect(d.darf(stoss(2, 50), 60)).toBe(false);
    expect(d.darf(stoss(3, 50, 0.4), 70)).toBe(false);
    expect(d.darf(stoss(3, 50, 1), 80)).toBe(true);
  });
  it.each([0, 1, 2, 3] as const)('Rang %i: Wer immer weiter meldet, bekommt nie ein Dauerbrummen', (rang) => {
    const d = new Drossel(), war: { um: number; ms: number }[] = [];
    for (let um = 0; um < 10_000; um += 10) if (d.darf(stoss(rang, 40), um)) war.push({ um, ms: 40 });
    expect(war.length).toBeGreaterThan(20);
    for (const { um } of war) expect(war.filter((w) => w.um > um - 1000 && w.um <= um).reduce((s, w) => s + w.ms, 0)).toBeLessThanOrEqual([160, 240, 420, 720][rang]!);
  });
  it('Schritte allein lassen immer noch Platz für den Griff', () => {
    const d = new Drossel();
    for (let um = 0; um < 3000; um += 60) d.darf(stoss(1, 30), um);
    expect(d.darf({ rang: 3, pulse: [{ ms: 140, kraft: 1 }, { ms: 90, kraft: 0.8 }] }, 3000)).toBe(true);
  });
  it('in der iOS-App bleiben von zehn Schlägen in fünf Sekunden genug für das, was zählt', () => {
    const d = new Drossel(() => true);
    let n = 0;
    for (let um = 0; um < 4900; um += 20) if (d.darf(stoss(1, 10), um)) n++;
    expect(n).toBe(5);
    expect(d.darf(stoss(3, 60, 1, 3), 4950)).toBe(true);
  });
});

describe('Umrechnen', () => {
  it('am Handy wird aus der Kraft eine Länge in den drei Stufen der iOS-App', () => {
    expect(amHandy({ ms: 40, kraft: 0.2 })).toBeLessThanOrEqual(20);
    expect(amHandy({ ms: 40, kraft: 0.5 })).toBeGreaterThan(20); expect(amHandy({ ms: 90, kraft: 0.6 })).toBeLessThan(60);
    expect(amHandy({ ms: 40, kraft: 0.9 })).toBeGreaterThanOrEqual(60);
  });
  it('mehrere Pulse werden zu Schlag, Pause, Schlag', () => {
    expect(handymuster({ rang: 2, pulse: [{ ms: 100, kraft: 1, pause: 50 }, { ms: 20, kraft: 0.1 }] })).toEqual([100, 50, expect.any(Number)]);
    expect(handymuster({ rang: 0, pulse: [{ ms: 8, kraft: 0.2 }], handy: 8 })).toBe(8);
  });
  it('am Controller rüttelt Dumpfes links und Feines rechts', () => {
    const d = amPad({ ms: 100, kraft: 0.8 }), f = amPad({ ms: 10, kraft: 0.8, fein: true });
    expect(d.strongMagnitude).toBeGreaterThan(d.weakMagnitude); expect(f.weakMagnitude).toBeGreaterThan(f.strongMagnitude);
    expect(f.duration).toBeGreaterThanOrEqual(45);
    expect(amPad({ ms: 10, kraft: 7 }).strongMagnitude).toBe(1);
  });
});

describe('Womit gerade gespielt wird', () => {
  const pad = new Probepad(), handy = vi.fn(() => true);
  let ab: () => void;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    localStorage.clear(); vergissVibration(); handy.mockClear(); pad.geruettelt.length = 0;
    vi.stubGlobal('navigator', Object.assign(navigator, { vibrate: handy })); ab = pad.steck(); ruhig();
  });
  afterEach(() => { ab(); vergissGeraet(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('mit dem Finger rüttelt das Handy, mit dem Controller nur der', () => {
    setzeGeraet('finger'); gib(stoss(2, 50, 0.8));
    expect([handy.mock.calls.length, pad.geruettelt.length]).toEqual([1, 0]);
    ruhig(); setzeGeraet('pad'); gib(stoss(2, 50, 0.8));
    expect([handy.mock.calls.length, pad.geruettelt.length]).toEqual([1, 1]);
    expect(padRuettelt()).toBe(true);
  });
  it('mehrere Pulse kommen nacheinander, und etwas Wichtigeres bricht den Rest ab', () => {
    setzeGeraet('pad');
    gib({ rang: 2, pulse: [{ ms: 60, kraft: 0.5, pause: 40 }, { ms: 60, kraft: 0.5 }] });
    expect(pad.geruettelt).toHaveLength(1);
    vi.advanceTimersByTime(130); expect(pad.geruettelt).toHaveLength(2);
    ruhig(); pad.geruettelt.length = 0;
    gib({ rang: 2, pulse: [{ ms: 60, kraft: 0.5, pause: 40 }, { ms: 60, kraft: 0.5 }] });
    vi.advanceTimersByTime(20); gib(stoss(3, 80, 1));
    vi.advanceTimersByTime(400);
    expect(pad.geruettelt.map((p) => p.strongMagnitude)).toEqual([0.5, 1]);
  });
  it('der eigene Knopfdruck tickt am Controller nicht: Den spürt der Daumen schon', () => { setzeGeraet('pad'); expect(gib(stoss(0, 8))).toBe(false); });
  it('ein Controller ohne Motor stört niemanden', () => {
    const stumm = new Probepad();
    Object.assign(stumm, { vibrationActuator: null });
    ab(); ab = stumm.steck(); setzeGeraet('pad');
    expect(() => gib(stoss(3))).not.toThrow();
    expect(padRuettelt()).toBe(false);
  });
  it('Firefox kennt nur einen Motor mit anderem Namen', () => {
    const pulse = vi.fn(() => Promise.resolve(true)), fuchs = new Probepad();
    Object.assign(fuchs, { vibrationActuator: undefined, hapticActuators: [{ pulse }] });
    ab(); ab = fuchs.steck(); setzeGeraet('pad');
    gib(stoss(3, 100, 0.9));
    expect(pulse).toHaveBeenCalledWith(0.9, 125);
  });
  it('auf Zuruf rüttelt der Einschlag am stärksten, weiter weg schwächer, und mit dem Schalter gar nicht', () => {
    setzeGeraet('pad');
    ruettle('einschlag'); vi.advanceTimersByTime(1000);
    const voll = pad.geruettelt[0]!.strongMagnitude;
    expect([voll, pad.geruettelt.length]).toEqual([1, 4]);
    ruhig(); pad.geruettelt.length = 0;
    ruettle('einschlag', 0.4); expect(pad.geruettelt[0]!.strongMagnitude).toBeCloseTo(0.4);
    ruhig(); pad.geruettelt.length = 0; setzeVibration(false);
    ruettle('einschlag'); spuere(stoss(3));
    expect(pad.geruettelt).toEqual([]);
  });
});
