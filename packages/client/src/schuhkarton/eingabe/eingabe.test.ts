import type { MenschAktion } from '@brauweg/schuhkarton-kern/typen';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { alienEingabe, GREIFEN_MS, type AlienZiele } from './alien';
import { HALTEN_MS, menschEingabe, type MenschEingabe } from './mensch';

let flaeche: HTMLElement;
/** jsdom kennt keine Zeigerdaten an allen Ereignissen; hier zählen nur diese Felder. */
const zeiger = (art: string, id: number, x: number, y: number, mehr: Partial<PointerEvent> = {}): void => {
  const e = new Event(art, { bubbles: true, cancelable: true });
  Object.assign(e, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, ...mehr });
  flaeche.dispatchEvent(e);
};
const taste = (art: 'keydown' | 'keyup', code: string, ziel: EventTarget = window): boolean =>
  ziel.dispatchEvent(new KeyboardEvent(art, { code, bubbles: true, cancelable: true }));

beforeEach(() => {
  vi.useFakeTimers();
  flaeche = document.createElement('div');
  flaeche.getBoundingClientRect = () => ({ left: 0, top: 0, width: 844, height: 390 }) as DOMRect;
  document.body.append(flaeche);
});
afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

describe('Mensch', () => {
  let e: MenschEingabe, getan: MenschAktion[], fest: boolean;
  beforeEach(() => { getan = []; fest = false; e = menschEingabe(flaeche, (a) => getan.push(a), () => fest); });
  afterEach(() => e.entsorgen());

  it('Tippen benutzt, Halten zieht bis zum Loslassen', () => {
    e.druecken(); vi.advanceTimersByTime(HALTEN_MS - 50); e.loslassen();
    expect(getan).toEqual([{ art: 'benutzen' }]);
    getan.length = 0;
    e.druecken(); vi.advanceTimersByTime(HALTEN_MS + 50);
    expect(getan).toEqual([{ art: 'halten', an: true }]);
    e.loslassen();
    expect(getan).toEqual([{ art: 'halten', an: true }, { art: 'halten', an: false }]);
  });

  it('in der Hand des Alien zappelt jeder Druck und benutzt nichts', () => {
    fest = true;
    for (let i = 0; i < 3; i++) { taste('keydown', 'KeyE'); taste('keyup', 'KeyE'); }
    expect(getan).toEqual([{ art: 'zappeln' }, { art: 'zappeln' }, { art: 'zappeln' }]);
  });

  it('WASD läuft, schräg nicht schneller; in einem Textfeld bleibt die Figur stehen', () => {
    taste('keydown', 'KeyW'); taste('keydown', 'KeyD');
    expect(e.richtung().vor).toBeCloseTo(Math.SQRT1_2);
    expect(e.richtung().rechts).toBeCloseTo(Math.SQRT1_2);
    taste('keyup', 'KeyW'); taste('keyup', 'KeyD');
    const feld = document.createElement('input');
    document.body.append(feld);
    taste('keydown', 'KeyW', feld);
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
  });

  it('verlorenes Fenster lässt alles los', () => {
    taste('keydown', 'KeyW'); taste('keydown', 'KeyE'); vi.advanceTimersByTime(HALTEN_MS + 1);
    window.dispatchEvent(new Event('blur'));
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
    expect(getan.at(-1)).toEqual({ art: 'halten', an: false });
  });

  it('meldet den Druck sofort und das Loslassen, und Q öffnet die Zeichen statt eines zu geben', () => {
    e.entsorgen();
    const druck = vi.fn(), zeichen = vi.fn();
    e = menschEingabe(flaeche, (a) => getan.push(a), () => fest, { druck, zeichen });
    taste('keydown', 'KeyE');
    expect(druck.mock.calls).toEqual([[true]]);
    expect(getan).toEqual([]);
    taste('keyup', 'KeyE');
    expect(druck.mock.calls).toEqual([[true], [false]]);
    taste('keydown', 'KeyQ');
    expect(zeichen).toHaveBeenCalledTimes(1);
    expect(getan).toEqual([{ art: 'benutzen' }]);
  });

  it('der linke Daumen läuft, die rechte Hälfte nicht', () => {
    zeiger('pointerdown', 1, 700, 200); zeiger('pointermove', 1, 760, 200);
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
    zeiger('pointerdown', 2, 100, 200); zeiger('pointermove', 2, 100, 100);
    expect(e.richtung().vor).toBeCloseTo(1);
    const stick = flaeche.querySelector<HTMLElement>('.sk-stick')!;
    expect(stick.hidden).toBe(false);
    zeiger('pointerup', 2, 100, 100);
    expect(e.richtung().vor).toBe(0);
    expect(stick.hidden).toBe(true);
  });
});

describe('Alien', () => {
  let z: { [K in keyof AlienZiele]: ReturnType<typeof vi.fn> }, e: { entsorgen(): void };
  beforeEach(() => {
    z = { boden: vi.fn((x: number, y: number) => ({ x, z: y })), fuehre: vi.fn(), loslassen: vi.fn(), drehen: vi.fn(), geschenk: vi.fn(), pruefen: vi.fn() };
    e = alienEingabe(flaeche, z as unknown as AlienZiele);
  });
  afterEach(() => e.entsorgen());
  const greift = (): boolean => z.fuehre.mock.lastCall![1] as boolean;

  it('ein ruhender Finger greift, ein wandernder führt nur', () => {
    zeiger('pointerdown', 1, 300, 200);
    for (let i = 1; i < 10; i++) { vi.advanceTimersByTime(GREIFEN_MS - 100); zeiger('pointermove', 1, 300 + i * 20, 200); }
    expect(greift()).toBe(false);
    vi.advanceTimersByTime(GREIFEN_MS + 1);
    expect(greift()).toBe(true);
    zeiger('pointermove', 1, 600, 200);
    expect(greift()).toBe(true);
    zeiger('pointerup', 1, 600, 200);
    expect(z.loslassen).toHaveBeenCalled();
  });

  it('zwei Finger drehen und greifen nie; der übrige Finger führt danach nicht die Hand', () => {
    zeiger('pointerdown', 1, 300, 200); zeiger('pointerdown', 2, 500, 200);
    const n = z.fuehre.mock.calls.length;
    zeiger('pointermove', 1, 340, 200); zeiger('pointermove', 2, 540, 200);
    expect(z.drehen).toHaveBeenCalledTimes(2);
    zeiger('pointerup', 2, 540, 200); zeiger('pointermove', 1, 200, 200);
    vi.advanceTimersByTime(1000);
    expect(z.fuehre).toHaveBeenCalledTimes(n);
  });

  it('Maus: links greift, rechts dreht, 1 und 2 sind die Knöpfe', () => {
    const maus = (art: string, x: number, button = 0): void => zeiger(art, 9, x, 100, { pointerType: 'mouse', button });
    maus('pointermove', 100); expect(greift()).toBe(false);
    maus('pointerdown', 100); expect(greift()).toBe(true);
    maus('pointerup', 100); expect(z.loslassen).toHaveBeenCalledTimes(1);
    maus('pointerdown', 100, 2); maus('pointermove', 150); maus('pointerup', 150, 2);
    expect(z.drehen).toHaveBeenCalledTimes(1);
    taste('keydown', 'Digit1'); taste('keydown', 'Digit2');
    expect(z.geschenk).toHaveBeenCalledTimes(1);
    expect(z.pruefen).toHaveBeenCalledTimes(1);
  });

  it('meldet, wo der Finger liegt, und dass er greift; danach ist er weg', () => {
    e.entsorgen();
    const finger = vi.fn();
    e = alienEingabe(flaeche, { ...(z as unknown as AlienZiele), finger });
    zeiger('pointerdown', 1, 300, 200);
    expect(finger.mock.lastCall![0]).toMatchObject({ x: 300, y: 200, greift: false });
    vi.advanceTimersByTime(GREIFEN_MS + 1);
    expect(finger.mock.lastCall![0]).toMatchObject({ greift: true });
    zeiger('pointerup', 1, 300, 200);
    expect(finger.mock.lastCall).toEqual([null]);
  });

  it('eine offene Auswahl bekommt die Ziffern vor den Knöpfen', () => {
    e.entsorgen();
    let offen = true;
    const ziffer = vi.fn(() => offen);
    e = alienEingabe(flaeche, { ...(z as unknown as AlienZiele), ziffer });
    taste('keydown', 'Digit2');
    expect(ziffer).toHaveBeenCalledWith(2);
    expect(z.pruefen).not.toHaveBeenCalled();
    offen = false;
    taste('keydown', 'Digit2');
    expect(z.pruefen).toHaveBeenCalledTimes(1);
  });
});
