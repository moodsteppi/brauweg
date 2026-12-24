import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { alienEingabe, GREIFEN_MS, UEBER_DEM_FINGER, type AlienEingabe, type Zeiger } from './alien';
import { menschEingabe, type MenschEingabe } from './mensch';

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
  let e: MenschEingabe, blick: { x: number; y: number }, getan: string[];
  beforeEach(() => {
    blick = { x: 0, y: 0 };
    getan = [];
    e = menschEingabe(flaeche, {
      drehen: (x, y) => { blick.x += x; blick.y += y; },
      springen: (an) => getan.push(`springen ${an}`), tun: (an) => getan.push(`tun ${an}`),
      baurad: () => getan.push('baurad'), ziffer: (n) => getan.push(`ziffer ${n}`), zeichen: () => getan.push('zeichen'),
    }, { springen: 'Springen', tun: 'Tun', baurad: 'Bauen', zeichen: 'Zeichen' }, true);
  });
  afterEach(() => e.entsorgen());

  it('laufen, wischen und springen geht mit drei Fingern zugleich', () => {
    zeiger('pointerdown', 1, 120, 250);
    zeiger('pointerdown', 2, 600, 200);
    zeiger('pointermove', 1, 120, 150);
    zeiger('pointermove', 2, 640, 190);
    zeiger('pointerdown', 3, 780, 330, {}, e.knoepfe.springen);
    zeiger('pointermove', 2, 650, 190);
    expect(e.richtung().vor).toBeCloseTo(1);
    expect(blick).toEqual({ x: 50, y: -10 });
    expect(getan).toEqual(['springen true']);
    // Der Blickfinger geht, die beiden anderen merken nichts davon.
    zeiger('pointerup', 2, 650, 190);
    expect(e.richtung().vor).toBeCloseTo(1);
    zeiger('pointerup', 3, 780, 330, {}, e.knoepfe.springen);
    zeiger('pointerup', 1, 120, 150);
    expect(getan).toEqual(['springen true', 'springen false']);
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
  });

  it('der Finger auf einem Knopf dreht nicht den Blick, und abgerutscht hält er ihn weiter', () => {
    zeiger('pointerdown', 4, 700, 340, {}, e.knoepfe.tun);
    zeiger('pointermove', 4, 500, 200, {}, e.knoepfe.tun);
    expect(blick).toEqual({ x: 0, y: 0 });
    expect(getan).toEqual(['tun true']);
    zeiger('pointercancel', 4, 500, 200, {}, e.knoepfe.tun);
    zeiger('lostpointercapture', 4, 500, 200, {}, e.knoepfe.tun);
    expect(getan).toEqual(['tun true', 'tun false']);
  });

  it('läuft hinter dem Totpunkt sanft an', () => {
    zeiger('pointerdown', 1, 100, 200);
    zeiger('pointermove', 1, 105, 200);
    expect(Math.hypot(e.richtung().rechts, e.richtung().vor)).toBe(0);
    zeiger('pointermove', 1, 112, 200);
    expect(e.richtung().rechts).toBeGreaterThan(0);
    expect(e.richtung().rechts).toBeLessThan(0.2);
  });

  it('Tasten: WASD schräg nicht schneller, Leertaste, E, B, Q und Ziffern, jede Wiederholung zählt einmal', () => {
    taste('keydown', 'KeyW'); taste('keydown', 'KeyD');
    expect(e.richtung().vor).toBeCloseTo(Math.SQRT1_2);
    for (const c of ['Space', 'KeyE']) { taste('keydown', c); taste('keyup', c); }
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', repeat: true }));
    for (const c of ['KeyB', 'Digit7', 'Digit8', 'KeyQ']) taste('keydown', c);
    expect(getan).toEqual(['springen true', 'springen false', 'tun true', 'tun false', 'baurad', 'ziffer 7', 'zeichen']);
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
    taste('keydown', 'KeyW', feld); taste('keydown', 'KeyE', feld); taste('keyup', 'KeyE', feld);
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
    expect(getan).toEqual([]);
  });

  it('verlorenes Fenster lässt Tasten, Stick und Knöpfe los', () => {
    taste('keydown', 'KeyW'); taste('keydown', 'Space');
    zeiger('pointerdown', 1, 100, 200); zeiger('pointermove', 1, 200, 200);
    zeiger('pointerdown', 2, 700, 340, {}, e.knoepfe.tun);
    window.dispatchEvent(new Event('blur'));
    expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
    expect(getan).toEqual(['springen true', 'tun true', 'springen false', 'tun false']);
  });

  it('räumt hinter sich auf', () => {
    e.entsorgen();
    expect(flaeche.children).toHaveLength(0);
    taste('keydown', 'KeyB');
    expect(getan).toEqual([]);
  });
});

describe('Alien', () => {
  let e: AlienEingabe, stand: Zeiger | null, uebersicht: boolean[], getan: string[];
  beforeEach(() => {
    stand = null;
    uebersicht = [];
    getan = [];
    e = alienEingabe(flaeche, { zeiger: (z) => { stand = z; }, uebersicht: (an) => uebersicht.push(an), klopfen: () => getan.push('klopfen'), schuetteln: () => getan.push('schuetteln') },
      { klopfen: 'Klopfen', schuetteln: 'Schütteln' }, true);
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

  it('die Maus führt ohne Taste und greift mit der linken; Rad zoomt, 1 und 2 klopfen und schütteln', () => {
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
    taste('keydown', 'Digit1'); taste('keydown', 'Digit2');
    expect(getan).toEqual(['klopfen', 'schuetteln']);
  });

  it('gesperrt gehört alles dem Minispiel, und der liegende Finger greift nach der Rückkehr nicht zu', () => {
    zeiger('pointerdown', 1, 300, 200);
    e.sperren(true);
    expect(stand).toBeNull();
    zeiger('pointermove', 1, 320, 200); zeiger('pointerdown', 2, 100, 100); taste('keydown', 'Digit1');
    vi.advanceTimersByTime(GREIFEN_MS * 2);
    expect([stand, getan]).toEqual([null, []]);
    expect(e.knoepfe.klopfen.parentElement!.style.display).toBe('none');
    e.sperren(false);
    zeiger('pointermove', 1, 340, 200);
    vi.advanceTimersByTime(GREIFEN_MS * 2);
    expect(stand).toBeNull();
    expect(e.knoepfe.klopfen.parentElement!.style.display).toBe('');
  });
});
