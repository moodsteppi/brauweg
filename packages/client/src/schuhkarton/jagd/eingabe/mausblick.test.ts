/** Die Maus einfangen, umsehen und wieder hergeben. jsdom kennt Pointer Lock nicht; hier steht es nachgestellt. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeTempo, TEMPO, vergissTempo } from './empfindlichkeit';
import { beiMausweg, brauchtZeiger, holeMausfang, verbindeMausblick } from './mausblick';

let flaeche: HTMLElement, gefangen: Element | null, um: number, bitten: number, ziele: { drehen: ReturnType<typeof vi.fn>; haelt: ReturnType<typeof vi.fn> }, weg: () => void, entwischt: ReturnType<typeof vi.fn>, abEntwischt: () => void;
const wechsle = (neu: Element | null): void => { gefangen = neu; document.dispatchEvent(new Event('pointerlockchange')); };
const zeiger = (art: string, x: number, y = 0, pointerType = 'mouse'): void => { const e = new Event(art, { bubbles: true }); for (const [k, v] of Object.entries({ clientX: x, clientY: y, pointerType, button: 0, timeStamp: um })) Object.defineProperty(e, k, { value: v }); flaeche.dispatchEvent(e); };
const klick = (weit = 0, dauer = 80, art = 'mouse'): void => { zeiger('pointerdown', 100, 0, art); um += dauer; zeiger('pointerup', 100 + weit, 0, art); um += 300; };
const bewege = (dx: number, dy = 0): void => { const e = new Event('mousemove'); Object.defineProperty(e, 'movementX', { value: dx }); Object.defineProperty(e, 'movementY', { value: dy }); document.dispatchEvent(e); };
beforeEach(() => {
  um = 1000; bitten = 0; gefangen = null; vergissTempo(); localStorage.clear();
  flaeche = document.body.appendChild(document.createElement('div'));
  flaeche.requestPointerLock = (() => { bitten++; wechsle(flaeche); return Promise.resolve(); }) as never;
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => gefangen });
  document.exitPointerLock = () => { wechsle(null); };
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  ziele = { drehen: vi.fn(), haelt: vi.fn() }; entwischt = vi.fn(); abEntwischt = beiMausweg(entwischt);
  weg = verbindeMausblick(flaeche, ziele);
});
afterEach(() => { weg(); abEntwischt(); brauchtZeiger(false); flaeche.remove(); vi.restoreAllMocks(); vergissTempo(); });

describe('Mausblick', () => {
  it('ein Klick fängt sie, danach dreht jede Bewegung', () => {
    expect(holeMausfang()).toBe('kann');
    bewege(40); expect(ziele.drehen).not.toHaveBeenCalled();
    klick();
    expect([holeMausfang(), ziele.haelt.mock.calls]).toEqual(['gefangen', [[true]]]);
    bewege(40, -20);
    const [dx, dy] = ziele.drehen.mock.calls[0]! as [number, number];
    expect(dx).toBeGreaterThan(0); expect(dy).toBeCloseTo(-dx / 2);
    setzeTempo(TEMPO.bis); bewege(40);
    expect(ziele.drehen.mock.calls[1]![0]).toBeGreaterThan(dx * 2);
  });
  it('wer zieht, lange drückt oder tippt, behält seinen Zeiger', () => { klick(40); klick(0, 900); klick(0, 80, 'touch'); expect([bitten, holeMausfang()]).toEqual([0, 'kann']); });
  it('einen Sprung über den halben Bildschirm, wie ihn manche Browser beim Einfangen melden, macht sie nicht mit', () => { klick(); bewege(900); expect(ziele.drehen).not.toHaveBeenCalled(); });
  it('Esc gibt sie frei und öffnet das Menü; danach kommt sie von selbst wieder', () => {
    klick(); wechsle(null);
    expect([entwischt.mock.calls.length, ziele.haelt.mock.lastCall]).toEqual([1, [false]]);
    brauchtZeiger(true); expect(holeMausfang()).toBe('aus');
    klick(); expect(bitten).toBe(1);
    brauchtZeiger(false); expect([bitten, holeMausfang()]).toEqual([2, 'gefangen']);
  });
  it('das Esc, mit dem sie freikam, schließt das Menü nicht gleich wieder', () => {
    const hoert = vi.fn(); window.addEventListener('keydown', hoert);
    klick(); wechsle(null);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    expect(hoert).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(hoert).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', hoert);
  });
  it('braucht das Spiel den Zeiger, gibt es sie her, ohne dass ein Menü aufgeht, und holt sie danach zurück', () => {
    klick(); brauchtZeiger(true);
    expect([gefangen, entwischt.mock.calls.length]).toEqual([null, 0]);
    brauchtZeiger(false);
    expect([gefangen, bitten]).toEqual([flaeche, 2]);
  });
  it('wer sie nie gefangen hatte, bekommt sie auch nicht geschenkt', () => { brauchtZeiger(true); brauchtZeiger(false); expect(bitten).toBe(0); });
  it('wo der Browser es nicht kann, bleibt alles beim Ziehen', () => { weg(); const alt = document.createElement('div'); Object.defineProperty(alt, 'requestPointerLock', { value: undefined }); verbindeMausblick(alt, ziele)(); expect(holeMausfang()).toBe('aus'); });
  it('am Ende der Runde ist sie frei', () => { klick(); weg(); expect([gefangen, holeMausfang()]).toEqual([null, 'aus']); });
});
