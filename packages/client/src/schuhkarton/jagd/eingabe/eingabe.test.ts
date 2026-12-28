import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FEST } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { DT, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { alienEingabe, TIPP_MS, TIPP_PX, type AlienEingabe, type Zeiger } from './alien';
import { laufAb, LEISE, menschEingabe, type MenschEingabe } from './mensch';

let flaeche: HTMLElement;
/** jsdom kennt keine Zeigerdaten an allen Ereignissen; hier zählen nur diese Felder. */
const zeiger = (art: string, id: number, x: number, y: number, mehr: Partial<PointerEvent> = {}, ziel: HTMLElement = flaeche): void => {
  const e = new Event(art, { bubbles: true, cancelable: true });
  Object.assign(e, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, ...mehr });
  // Sonst käme hier die echte Uhr, und die Tests stellen die Zeit selbst.
  Object.defineProperty(e, 'timeStamp', { value: Date.now() });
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

  it('ein Finger, der von der Karte kommt, läuft auch rechts und dreht nicht den Blick', () => {
    laufAb(flaeche, { pointerId: 4, pointerType: 'touch', isPrimary: true }, { x: 700, y: 300 });
    zeiger('pointermove', 4, 640, 300);
    expect(e.richtung().rechts).toBeCloseTo(-1);
    expect(blick).toEqual({ x: 0, y: 0 });
    zeiger('pointerup', 4, 640, 300);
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
  let e: AlienEingabe, stand: Zeiger | null, getan: string[], mensch: Zeiger | null;
  beforeEach(() => {
    stand = null; getan = []; mensch = null;
    e = alienEingabe(flaeche, {
      zeiger: (z) => { stand = z; }, greife: (z) => getan.push(`greift ${z.x} ${z.y}`), schlage: () => getan.push('schlägt'),
      aufMensch: (z) => mensch !== null && Math.hypot(z.x - mensch.x, z.y - mensch.y) < 40, uebersicht: (an) => getan.push(an ? 'Haus' : 'nah'),
    });
  });
  afterEach(() => e.entsorgen());
  const maus = (art: string, x: number, y: number, mehr: Partial<PointerEvent> = {}): void => zeiger(art, 1, x, y, { pointerType: 'mouse', ...mehr });

  it('der Finger ist die Hand: Sie ist genau darunter, vom Druck bis zum Abheben', () => {
    zeiger('pointerdown', 1, 300, 200); expect(stand).toEqual({ x: 300, y: 200 });
    zeiger('pointermove', 1, 420, 260); expect(stand).toEqual({ x: 420, y: 260 });
    zeiger('pointerup', 1, 420, 260); expect(stand).toBeNull();
  });
  it('ein kurzer Tipp greift, einmal und erst beim Abheben, dort, wo der Finger aufsetzte', () => {
    zeiger('pointerdown', 1, 300, 200); expect(getan).toEqual([]);
    vi.advanceTimersByTime(TIPP_MS / 2); zeiger('pointermove', 1, 300 + TIPP_PX / 2, 204);
    zeiger('pointerup', 1, 300 + TIPP_PX / 2, 204);
    expect(getan).toEqual(['greift 300 200']);
  });
  it('Ziehen führt nur, auch wenn es schnell geht oder an den Anfang zurückkehrt', () => {
    zeiger('pointerdown', 1, 300, 200); zeiger('pointermove', 1, 300 + TIPP_PX * 2, 200); zeiger('pointermove', 1, 300, 200); zeiger('pointerup', 1, 300, 200);
    expect(getan).toEqual([]);
  });
  it('langes Halten greift nicht', () => {
    zeiger('pointerdown', 1, 300, 200); vi.advanceTimersByTime(TIPP_MS * 4); zeiger('pointerup', 1, 300, 200);
    expect(getan).toEqual([]);
  });
  it('liegt ein Mensch unter dem Finger, greift schon der Druck, und das Abheben nicht noch einmal', () => {
    mensch = { x: 310, y: 210 };
    zeiger('pointerdown', 1, 300, 200); expect(getan).toEqual(['greift 300 200']);
    zeiger('pointermove', 1, 304, 200); zeiger('pointerup', 1, 304, 200); expect(getan).toHaveLength(1);
  });
  it('fährt der gezogene Finger über einen Menschen, greift er nicht von selbst', () => {
    mensch = { x: 500, y: 200 };
    zeiger('pointerdown', 1, 300, 200);
    for (let x = 320; x <= 500; x += 20) zeiger('pointermove', 1, x, 200);
    expect(getan).toEqual([]);
  });
  it('ein Finger auf einem Knopf stört den führenden nicht: Er liegt nicht auf der Fläche', () => {
    const knopf = document.createElement('button');
    document.body.append(knopf);
    zeiger('pointerdown', 1, 300, 200); zeiger('pointermove', 1, 360, 200);
    zeiger('pointerdown', 2, 780, 340, {}, knopf); zeiger('pointerup', 2, 780, 340, {}, knopf);
    expect(stand).toEqual({ x: 360, y: 200 });
    zeiger('pointermove', 1, 380, 210); expect(stand).toEqual({ x: 380, y: 210 }); expect(getan).toEqual([]);
  });

  it('zwei Finger zoomen hin und zurück, ohne zu greifen; der letzte Finger führt danach nichts', () => {
    zeiger('pointerdown', 1, 200, 200); zeiger('pointerdown', 2, 600, 200);
    expect(stand).toBeNull();
    zeiger('pointermove', 2, 400, 200);
    zeiger('pointermove', 2, 600, 200);
    zeiger('pointerup', 2, 600, 200);
    zeiger('pointermove', 1, 250, 200); zeiger('pointerup', 1, 250, 200);
    expect(getan).toEqual(['Haus', 'nah']); expect(stand).toBeNull();
    // Danach gilt wieder ein Finger allein.
    zeiger('pointerdown', 1, 250, 200); zeiger('pointerup', 1, 250, 200); expect(getan.at(-1)).toBe('greift 250 200');
  });

  it('die Maus führt ohne Taste, links greift, rechts schlägt, das Rad zoomt', () => {
    maus('pointermove', 500, 100, { button: -1 }); expect(stand).toEqual({ x: 500, y: 100 });
    maus('pointerdown', 500, 100); expect(getan).toEqual(['greift 500 100']);
    maus('pointermove', 520, 100, { button: -1, buttons: 1 }); maus('pointerup', 520, 100); expect(getan).toHaveLength(1); expect(stand).toEqual({ x: 520, y: 100 });
    maus('pointerdown', 520, 100, { button: 2, buttons: 2 }); expect(getan.at(-1)).toBe('schlägt');
    flaeche.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true }));
    flaeche.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }));
    expect(getan.slice(2)).toEqual(['Haus', 'nah']);
  });
  it('die zweite Maustaste zählt auch, solange die erste noch unten ist: Der Browser meldet sie nur als Bewegung', () => {
    maus('pointerdown', 500, 100, { buttons: 1 });
    maus('pointermove', 500, 100, { button: 2, buttons: 3 }); expect(getan).toEqual(['greift 500 100', 'schlägt']);
    maus('pointermove', 500, 100, { button: 2, buttons: 1 }); expect(getan).toHaveLength(2);
  });
  it('die rechte Taste öffnet kein Menü', () => {
    const klick = new MouseEvent('contextmenu', { cancelable: true });
    flaeche.dispatchEvent(klick); expect(klick.defaultPrevented).toBe(true);
  });

  it('gesperrt gehört alles dem Minispiel, und der liegende Finger tut auch nach der Rückkehr nichts', () => {
    zeiger('pointerdown', 1, 300, 200);
    e.sperren(true);
    expect(stand).toBeNull();
    zeiger('pointermove', 1, 320, 200); zeiger('pointerdown', 2, 100, 100); zeiger('pointerup', 2, 100, 100);
    expect(stand).toBeNull();
    e.sperren(false);
    zeiger('pointermove', 1, 340, 200); zeiger('pointerup', 1, 340, 200);
    expect(stand).toBeNull(); expect(getan).toEqual([]);
  });
});
