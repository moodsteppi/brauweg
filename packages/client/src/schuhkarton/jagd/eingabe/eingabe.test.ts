import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FEST } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { DT, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { alienEingabe, GREIFEN_MS, UEBER_DEM_FINGER, type AlienEingabe, type Zeiger } from './alien';
import { LEISE, menschEingabe, type MenschEingabe } from './mensch';

let flaeche: HTMLElement;
/** jsdom kennt keine Zeigerdaten an allen Ereignissen; hier zählen nur diese Felder. */
const zeiger = (art: string, id: number, x: number, y: number, mehr: Partial<PointerEvent> = {}, ziel: HTMLElement = flaeche): void => {
  const e = new Event(art, { bubbles: true, cancelable: true });
  Object.assign(e, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, ...mehr });
  ziel.dispatchEvent(e);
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
  let e: MenschEingabe, blick: { x: number; y: number };
  beforeEach(() => {
    blick = { x: 0, y: 0 };
    e = menschEingabe(flaeche, {
      drehen: (x, y) => { blick.x += x; blick.y += y; },
    });
  });
  afterEach(() => e.entsorgen());

  it('laufen und wischen geht zugleich, und der eine Finger merkt nichts vom Ende des anderen', () => {
    zeiger('pointerdown', 1, 120, 250);
    zeiger('pointerdown', 2, 600, 200);
    zeiger('pointermove', 1, 120, 150);
    zeiger('pointermove', 2, 650, 190);
    expect(e.richtung().vor).toBeCloseTo(1);
    expect(blick).toEqual({ x: 50, y: -10 });
    zeiger('pointerup', 2, 650, 190);
    expect(e.richtung().vor).toBeCloseTo(1);
    zeiger('pointerup', 1, 120, 150);
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
  });

  it('schon bei 16 % Ausschlag geht die Figur: Hinter der Totzone des Sticks liegt keine zweite', () => {
    zeiger('pointerdown', 1, 100, 200);
    zeiger('pointermove', 1, 100, 200 - 52 * 0.16);
    const { rechts, vor } = e.richtung();
    const { figur } = menschSchritt(neueLauffigur({ x: 24, y: 0, z: 20 }), { x: rechts, z: vor, springen: false }, DT, FEST);
    expect(figur.tempo).toBeGreaterThan(0);
    expect(figur.tempo).toBeLessThan(MENSCH.tempo * 0.25);
    zeiger('pointermove', 1, 100, 100);
    expect(e.richtung().vor).toBeCloseTo(1);
  });

  it('läuft hinter dem Totpunkt sanft an', () => {
    zeiger('pointerdown', 1, 100, 200);
    zeiger('pointermove', 1, 105, 200);
    expect(Math.hypot(e.richtung().rechts, e.richtung().vor)).toBe(0);
    zeiger('pointermove', 1, 112, 200);
    expect(e.richtung().rechts).toBeGreaterThan(MENSCH.eingabeTot);
    expect(e.richtung().rechts).toBeLessThan(0.25);
  });

  it('halb gezogen schleicht man, und der Knauf zeigt es; voll gezogen rennt man', () => {
    const leise = (): boolean => flaeche.querySelector('.sk-stick')!.hasAttribute('data-leise');
    zeiger('pointerdown', 1, 100, 200); zeiger('pointermove', 1, 126, 200);
    expect([e.richtung().rechts < LEISE, leise()]).toEqual([true, true]);
    zeiger('pointermove', 1, 180, 200);
    expect(e.richtung().rechts).toBeCloseTo(1); expect(leise()).toBe(false);
  });

  it('am PC schleicht die Umschalttaste, auch schräg und auch, wenn sie erst im Laufen kommt', () => {
    const shift = (art: 'keydown' | 'keyup'): boolean => window.dispatchEvent(new KeyboardEvent(art, { key: 'Shift', code: 'ShiftLeft' }));
    const tempo = (): number => Math.hypot(e.richtung().rechts, e.richtung().vor);
    taste('keydown', 'KeyW'); taste('keydown', 'KeyD');
    expect(tempo()).toBeCloseTo(1);
    shift('keydown'); expect(tempo()).toBeLessThan(LEISE); expect(tempo()).toBeGreaterThan(LEISE * 0.9);
    shift('keyup'); expect(tempo()).toBeCloseTo(1);
  });

  it('WASD schräg ist nicht schneller, und Tasten der Anzeige gehen durch', () => {
    taste('keydown', 'KeyW'); taste('keydown', 'KeyD');
    expect(e.richtung().vor).toBeCloseTo(Math.SQRT1_2);
    // Leertaste, E und Ziffern liest tasten.ts; hier verschluckt, täte dort nichts mehr etwas.
    for (const c of ['Space', 'KeyE', 'Digit1']) expect(taste('keydown', c)).toBe(true);
  });

  it('die Maus dreht auch links im Bild, statt dort zu laufen', () => {
    zeiger('pointerdown', 1, 100, 200, { pointerType: 'mouse' });
    zeiger('pointermove', 1, 130, 200, { pointerType: 'mouse' });
    expect(blick.x).toBe(30);
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
  });

  it('im Textfeld bleibt die Figur stehen', () => {
    const feld = document.createElement('input');
    document.body.append(feld);
    taste('keydown', 'KeyW', feld);
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
  });

  it('verlorenes Fenster lässt Tasten und Stick los', () => {
    taste('keydown', 'KeyW');
    zeiger('pointerdown', 1, 100, 200); zeiger('pointermove', 1, 200, 200);
    window.dispatchEvent(new Event('blur'));
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
  });

  it('räumt hinter sich auf', () => {
    e.entsorgen();
    expect(flaeche.children).toHaveLength(0);
    taste('keydown', 'KeyW');
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
  });
});

describe('Alien', () => {
  let faehrt = false;
  let e: AlienEingabe, stand: Zeiger | null, uebersicht: boolean[];
  beforeEach(() => {
    stand = null;
    uebersicht = [];
    e = alienEingabe(flaeche, { zeiger: (z) => { stand = z; }, uebersicht: (an) => uebersicht.push(an), faehrt: () => faehrt });
    faehrt = false;
  });
  afterEach(() => e.entsorgen());

  it('ein Finger führt die Hand über sich; ruht er, greift sie und lässt erst beim Abheben los', () => {
    zeiger('pointerdown', 1, 300, 200);
    expect(stand).toEqual({ x: 300, y: 200 - UEBER_DEM_FINGER, greift: false });
    for (let i = 1; i <= 8; i++) { vi.advanceTimersByTime(GREIFEN_MS / 2); zeiger('pointermove', 1, 300 + i * 20, 200); }
    expect(stand?.greift).toBe(false);
    vi.advanceTimersByTime(GREIFEN_MS + 1);
    expect(stand?.greift).toBe(true);
    zeiger('pointermove', 1, 600, 200);
    expect(stand).toEqual({ x: 600, y: 200 - UEBER_DEM_FINGER, greift: true });
    zeiger('pointerup', 1, 600, 200);
    expect(stand).toBeNull();
  });

  it.each([['links', 20, 300], ['rechts', 780, 300], ['oben', 400, 40 + UEBER_DEM_FINGER], ['unten', 400, 580]])('ruht der Finger am Rand (%s), fährt das Bild weiter; gegriffen wird erst, wenn es steht', (_wo, x, y) => {
    vi.spyOn(flaeche, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600));
    faehrt = true;
    zeiger('pointerdown', 1, x, y);
    vi.advanceTimersByTime(GREIFEN_MS * 5);
    expect(stand?.greift).toBe(false);
    faehrt = false;
    vi.advanceTimersByTime(GREIFEN_MS + 1);
    expect(stand?.greift).toBe(true);
    // Was sie hält, lässt sie auch dann nicht fallen, wenn es am Rand weitergeht.
    faehrt = true;
    vi.advanceTimersByTime(GREIFEN_MS * 3);
    zeiger('pointermove', 1, x, y + 5);
    expect(stand?.greift).toBe(true);
  });
  it('mitten im Bild greift sie auch, während es noch nachzieht', () => {
    vi.spyOn(flaeche, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600));
    faehrt = true;
    zeiger('pointerdown', 1, 560, 360);
    vi.advanceTimersByTime(GREIFEN_MS + 1);
    expect(stand?.greift).toBe(true);
  });
  it('vom Rand zurück ins Bild greift sie nicht im Vorbeifahren', () => {
    vi.spyOn(flaeche, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600));
    faehrt = true;
    zeiger('pointerdown', 1, 790, 300);
    vi.advanceTimersByTime(GREIFEN_MS * 4);
    for (let x = 770; x > 400; x -= 40) { zeiger('pointermove', 1, x, 300); vi.advanceTimersByTime(40); expect(stand?.greift).toBe(false); }
    vi.advanceTimersByTime(GREIFEN_MS + 1);
    expect(stand?.greift).toBe(true);
  });
  it('ein zitternder Finger greift trotzdem', () => {
    zeiger('pointerdown', 1, 300, 200);
    for (let i = 0; i < 6; i++) { vi.advanceTimersByTime(50); zeiger('pointermove', 1, 300 + (i % 2) * 5, 200); }
    expect(stand?.greift).toBe(true);
  });

  it('zwei Finger zoomen hin und zurück, ohne zu greifen; der letzte Finger führt danach nichts', () => {
    zeiger('pointerdown', 1, 200, 200); zeiger('pointerdown', 2, 600, 200);
    expect(stand).toBeNull();
    zeiger('pointermove', 2, 400, 200);
    zeiger('pointermove', 2, 600, 200);
    expect(uebersicht).toEqual([true, false]);
    zeiger('pointerup', 2, 600, 200);
    zeiger('pointermove', 1, 250, 200);
    vi.advanceTimersByTime(GREIFEN_MS * 3);
    expect(stand).toBeNull();
  });

  it('die Maus führt ohne Taste und greift mit der linken; Rad zoomt', () => {
    zeiger('pointermove', 1, 500, 100, { pointerType: 'mouse' });
    expect(stand).toEqual({ x: 500, y: 100, greift: false });
    zeiger('pointerdown', 1, 500, 100, { pointerType: 'mouse', button: 2 });
    expect(stand?.greift).toBe(false);
    zeiger('pointerdown', 1, 500, 100, { pointerType: 'mouse' });
    expect(stand?.greift).toBe(true);
    zeiger('pointerup', 1, 500, 100, { pointerType: 'mouse' });
    expect(stand).toEqual({ x: 500, y: 100, greift: false });
    flaeche.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true }));
    flaeche.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }));
    expect(uebersicht).toEqual([true, false]);
  });

  it('gesperrt gehört alles dem Minispiel, und der liegende Finger greift nach der Rückkehr nicht zu', () => {
    zeiger('pointerdown', 1, 300, 200);
    e.sperren(true);
    expect(stand).toBeNull();
    zeiger('pointermove', 1, 320, 200); zeiger('pointerdown', 2, 100, 100);
    vi.advanceTimersByTime(GREIFEN_MS * 2);
    expect(stand).toBeNull();
    e.sperren(false);
    zeiger('pointermove', 1, 340, 200);
    vi.advanceTimersByTime(GREIFEN_MS * 2);
    expect(stand).toBeNull();
  });
});
