import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { vergissGeraet } from './geraet';
import { Probepad } from './padprobe';
import { horchePads } from './padquelle';
import { zuschauEingabe, type Zuschaueingabe, type Zuschauziele } from './zuschauer';

const flaeche = document.createElement('div');
let ziele: { [K in keyof Zuschauziele]: ReturnType<typeof vi.fn<Zuschauziele[K]>> }, e: Zuschaueingabe;
beforeEach(() => {
  vergissGeraet();
  flaeche.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 400, right: 800, bottom: 400, x: 0, y: 0, toJSON: () => '' });
  flaeche.setPointerCapture = () => undefined;
  document.body.append(flaeche);
  ziele = { drehen: vi.fn(), haelt: vi.fn(), zoomen: vi.fn() };
  e = zuschauEingabe(flaeche, ziele);
});
afterEach(() => { e.entsorgen(); flaeche.remove(); });

const zeiger = (art: string, id: number, x: number, y: number, mehr: PointerEventInit = {}): void => {
  flaeche.dispatchEvent(Object.assign(new Event(art, { bubbles: true, cancelable: true }), { pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y, ...mehr }));
};
const taste = (art: 'keydown' | 'keyup', code: string): void => { window.dispatchEvent(new KeyboardEvent(art, { code })); };

describe('Finger', () => {
  it('links entsteht der Stick, rechts dreht der Finger den Blick, beides zugleich', () => {
    zeiger('pointerdown', 1, 120, 300); zeiger('pointermove', 1, 120, 200);
    expect(e.lenkung().vor).toBeGreaterThan(0.9);
    zeiger('pointerdown', 2, 600, 200); zeiger('pointermove', 2, 630, 190);
    expect(ziele.haelt).toHaveBeenLastCalledWith(true);
    expect(ziele.drehen).toHaveBeenLastCalledWith(30, -10);
    expect(ziele.zoomen).not.toHaveBeenCalled();
    zeiger('pointerup', 1, 120, 200); zeiger('pointerup', 2, 630, 190);
    expect(e.lenkung()).toEqual({ rechts: 0, vor: 0, hoch: 0 });
    expect(ziele.haelt).toHaveBeenLastCalledWith(false);
  });
  it('zwei Finger zoomen, auseinander heißt näher heran, und drehen oder lenken dabei nichts', () => {
    zeiger('pointerdown', 1, 500, 200); zeiger('pointerdown', 2, 600, 200);
    ziele.drehen.mockClear();
    zeiger('pointermove', 2, 700, 200);
    expect(ziele.zoomen.mock.lastCall![0]).toBeGreaterThan(0.5);
    zeiger('pointermove', 1, 650, 200);
    expect(ziele.zoomen.mock.lastCall![0]).toBeLessThan(0);
    // Der zweite, der noch liegt, reißt den Blick nicht herum.
    zeiger('pointerup', 1, 650, 200); zeiger('pointermove', 2, 500, 200);
    expect(ziele.drehen).not.toHaveBeenCalled();
    expect(e.lenkung().vor).toBe(0);
  });
  it('auch über die Mitte hinweg gehören zwei Finger zusammen, wenn sie zugleich aufsetzen', () => {
    zeiger('pointerdown', 1, 360, 200); zeiger('pointerdown', 2, 440, 200); zeiger('pointermove', 2, 560, 200);
    expect(ziele.zoomen).toHaveBeenCalled();
    expect(e.lenkung()).toEqual({ rechts: 0, vor: 0, hoch: 0 });
  });
});

describe('Tastatur und Maus', () => {
  it('WASD fliegt, die Leertaste hinauf, Umschalt hinab und dabei nicht langsamer', () => {
    taste('keydown', 'KeyW'); expect(e.lenkung()).toEqual({ rechts: 0, vor: 1, hoch: 0 });
    taste('keydown', 'Space'); expect(e.lenkung().hoch).toBe(1);
    taste('keyup', 'Space'); taste('keydown', 'ShiftLeft');
    expect(e.lenkung().hoch).toBe(-1); expect(e.lenkung().vor).toBeCloseTo(1, 5);
    taste('keyup', 'ShiftLeft'); taste('keyup', 'KeyW'); expect(e.lenkung()).toEqual({ rechts: 0, vor: 0, hoch: 0 });
  });
  it('das Mausrad geht vor und zurück, ein Touchpad in kleinen Stücken', () => {
    const rad = (deltaY: number): number => { flaeche.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true })); return ziele.zoomen.mock.lastCall![0]; };
    expect(rad(-100)).toBeCloseTo(0.28); expect(rad(100)).toBeCloseTo(-0.28); expect(rad(-4)).toBeLessThan(0.02);
  });
  it('ein Klick oder Tipp, der ein wenig rutscht, dreht noch nichts', () => {
    zeiger('pointerdown', 1, 600, 200); zeiger('pointermove', 1, 603, 201); expect(ziele.drehen).not.toHaveBeenCalled();
    zeiger('pointermove', 1, 610, 200); expect(ziele.drehen).toHaveBeenLastCalledWith(10, 0); zeiger('pointermove', 1, 611, 200); expect(ziele.drehen).toHaveBeenLastCalledWith(1, 0);
  });
  it('mit gedrückter Maustaste zieht man den Blick, auch links im Bild', () => {
    zeiger('pointerdown', 1, 100, 200, { pointerType: 'mouse', button: 0 }); zeiger('pointermove', 1, 140, 200, { pointerType: 'mouse' });
    expect(ziele.drehen).toHaveBeenLastCalledWith(40, 0);
    expect(e.lenkung().rechts).toBe(0);
  });
  it('wechselt das Fenster, ist alles losgelassen', () => {
    taste('keydown', 'Space'); window.dispatchEvent(new Event('blur'));
    expect(e.lenkung().hoch).toBe(0);
  });
});

it('Controller: der linke Stick fliegt, RT hinauf und LT hinab', () => {
  vi.useFakeTimers();
  const pad = new Probepad(), ab = pad.steck(), still = horchePads();
  try {
    pad.stick(0, -1); vi.advanceTimersByTime(60);
    expect(e.lenkung().vor).toBeCloseTo(1, 1);
    pad.stick(0, 0); pad.knopf('rt', true); vi.advanceTimersByTime(60);
    expect(e.lenkung().hoch).toBeGreaterThan(0.9);
    pad.knopf('rt', false); pad.knopf('lt', true); vi.advanceTimersByTime(60);
    expect(e.lenkung().hoch).toBeLessThan(-0.9);
  } finally { still(); ab(); vi.useRealTimers(); }
});
