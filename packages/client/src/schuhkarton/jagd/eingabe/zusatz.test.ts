/** Laufen, Umsehen und die Hand führen mit Controller, und beim Alien mit WASD. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeTempo, TEMPO, vergissTempo } from './empfindlichkeit';
import { vergissGeraet } from './geraet';
import { horchePads } from './padquelle';
import { Probepad } from './padprobe';
import { SCHLEICHEN } from './stick';
import { verbindeZusatz, type Zusatz } from './zusatz';

let bild: FrameRequestCallback[] = [], jetzt = 0, pad: Probepad, ab: () => void, weg: () => void, z: Zusatz, kamera: { drehen: ReturnType<typeof vi.fn>; haelt: ReturnType<typeof vi.fn> };
const weiter = (n = 1): void => { for (let i = 0; i < n; i++) { jetzt += 20; const alle = bild; bild = []; for (const f of alle) f(jetzt); } };
const weit = (): number => { const { rechts, vor } = z.richtung(); return Math.hypot(rechts, vor); };
const fange = (rolle: 'mensch' | 'alien'): void => { z = verbindeZusatz(document.body, rolle, kamera); weiter(2); };
beforeEach(() => {
  bild = []; jetzt = 1000; vergissGeraet(); vergissTempo(); localStorage.clear();
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => bild.push(f)); vi.stubGlobal('cancelAnimationFrame', () => { bild = []; });
  kamera = { drehen: vi.fn(), haelt: vi.fn() }; pad = new Probepad(); ab = pad.steck(); weg = horchePads();
});
afterEach(() => { z.entsorgen(); weg(); ab(); vi.unstubAllGlobals(); vergissGeraet(); vergissTempo(); });

describe('Mensch', () => {
  beforeEach(() => fange('mensch'));
  it('nach vorn heißt vor, und ganz draußen rennt man', () => { pad.stick(0, -1); weiter(); expect(z.richtung()).toEqual({ rechts: 0, vor: 1 }); });
  it('der Trigger schleicht, solange er gezogen ist', () => { pad.stick(1, 0); pad.knopf('lt', 0.6); weiter(); expect(weit()).toBeCloseTo(SCHLEICHEN); pad.knopf('lt', false); weiter(); expect(weit()).toBe(1); });
  it('der Stickdruck rastet ein, bis man steht oder noch einmal drückt', () => {
    pad.stick(1, 0); pad.knopf('l3'); weiter(); pad.knopf('l3', false); weiter();
    expect(weit()).toBeCloseTo(SCHLEICHEN);
    pad.stick(0, 0); weiter(); pad.stick(1, 0); weiter();
    expect(weit()).toBe(1);
  });
  it('der rechte Stick dreht, und solange hält er die Kamera fest', () => {
    pad.blick(1, 0); weiter(2);
    expect(kamera.drehen.mock.calls[0]![0]).toBeGreaterThan(0);
    expect(kamera.haelt.mock.calls).toEqual([[true]]);
    const vorher = kamera.drehen.mock.lastCall![0] as number;
    setzeTempo(TEMPO.bis); weiter();
    expect(kamera.drehen.mock.lastCall![0]).toBeGreaterThan(vorher * 2);
    pad.blick(0, 0); weiter();
    expect(kamera.haelt.mock.lastCall).toEqual([false]);
  });
  it('auch der Finger dreht so schnell, wie es im Menü eingestellt ist; bei der Vorgabe klebt das Bild an ihm', () => {
    z.umsehen.drehen(30, -10);
    expect(kamera.drehen).toHaveBeenLastCalledWith(30, -10);
    setzeTempo(TEMPO.bis); z.umsehen.drehen(30, -10);
    expect(kamera.drehen.mock.lastCall![0]).toBeGreaterThan(60);
    setzeTempo(TEMPO.von); z.umsehen.drehen(30, -10);
    expect(kamera.drehen.mock.lastCall![0]).toBeLessThan(15);
  });
  it('halten Finger und Stick sie zugleich, lässt erst der Letzte los', () => {
    pad.blick(1, 0); weiter(); z.umsehen.haelt(true); pad.blick(0, 0); weiter();
    expect(kamera.haelt.mock.calls).toEqual([[true]]);
    z.umsehen.haelt(false);
    expect(kamera.haelt.mock.calls).toEqual([[true], [false]]);
  });
  it('abgezogen bleibt niemand laufen', () => { pad.stick(1, 0); weiter(); ab(); weiter(); expect(weit()).toBe(0); });
});

describe('Alien', () => {
  beforeEach(() => fange('alien'));
  const taste = (art: string, code: string): void => { window.dispatchEvent(new KeyboardEvent(art, { code, bubbles: true })); };
  it('Stick und WASD führen die Hand, der rechte Stick dreht nichts', () => {
    taste('keydown', 'KeyD'); expect(z.richtung().rechts).toBeGreaterThan(0); taste('keyup', 'KeyD');
    pad.stick(0, 1); pad.blick(1, 0); weiter();
    expect(z.richtung().vor).toBe(-1);
    expect(kamera.drehen).not.toHaveBeenCalled();
  });
  it('beides zusammen ist nicht schneller als eines', () => { taste('keydown', 'KeyD'); pad.stick(1, 0); weiter(); expect(weit()).toBeCloseTo(1); taste('keyup', 'KeyD'); });
});
