import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FEST } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { DT, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { alienEingabe, alienStick, TIPP_MS, TIPP_PX, type AlienEingabe, type Zeiger } from './alien';
import { DANEBEN } from './daneben';
import { DREHSEITE, laufAb, menschEingabe, menschZeigt, type MenschEingabe, type MenschZeigt } from './mensch';
import { LEISE } from './stick';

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

describe('Mensch mit dem Stick', () => {
  let e: MenschEingabe, blick: { x: number; y: number }, haelt: boolean;
  beforeEach(() => {
    blick = { x: 0, y: 0 }; haelt = false;
    e = menschEingabe(flaeche, {
      drehen: (x, y) => { blick.x += x; blick.y += y; }, haelt: (an) => { haelt = an; },
    });
  });
  afterEach(() => e.entsorgen());

  it('solange rechts ein Finger liegt, gehört ihm der Blick, auch wenn er stillhält; links nicht', () => {
    zeiger('pointerdown', 1, 120, 250); expect(haelt).toBe(false);
    zeiger('pointerdown', 2, 600, 200); expect(haelt).toBe(true);
    zeiger('pointerup', 1, 120, 250); expect(haelt).toBe(true);
    zeiger('pointerup', 2, 600, 200); expect(haelt).toBe(false);
    for (const weg of [() => zeiger('pointercancel', 2, 600, 200), () => window.dispatchEvent(new Event('blur')), () => e.entsorgen()]) {
      zeiger('pointerdown', 2, 600, 200); expect(haelt).toBe(true);
      weg(); expect(haelt).toBe(false);
    }
  });
  it('wer auf einem Knopf aufsetzt und zieht, dreht auch; ein Druck darauf, der nur etwas rutscht, nicht', () => {
    const leiste = document.createElement('div'), knopf = document.createElement('button');
    leiste.className = 'skj-knoepfe'; leiste.append(knopf); document.body.append(leiste);
    zeiger('pointerdown', 3, 780, 340, {}, knopf); zeiger('pointermove', 3, 780 - TIPP_PX + 1, 340, {}, knopf);
    expect([blick.x, haelt]).toEqual([0, false]);
    // Ab da zählt jeder Punkt, und der Weg bis dahin wird nicht nachgeholt: Sonst ruckte das Bild.
    zeiger('pointermove', 3, 760, 340, {}, knopf); expect([blick.x, haelt]).toEqual([0, true]);
    zeiger('pointermove', 3, 730, 345, {}, knopf); expect(blick).toEqual({ x: -30, y: 5 });
    // Der linke Daumen läuft dabei weiter.
    zeiger('pointerdown', 1, 120, 250); zeiger('pointermove', 1, 120, 150); expect(e.richtung().vor).toBeCloseTo(1);
    zeiger('pointerup', 3, 730, 345, {}, knopf); expect(haelt).toBe(false);
    zeiger('pointermove', 3, 600, 345, {}, knopf); expect(blick.x).toBe(-30);
  });

  it('kein Finger sperrt einen anderen aus: Jeder dreht für sich, und das Bild springt dabei nicht', () => {
    zeiger('pointerdown', 3, 700, 200); zeiger('pointermove', 3, 690, 200); expect(blick.x).toBe(-10);
    zeiger('pointerdown', 4, 600, 200); zeiger('pointermove', 4, 580, 200); expect(blick.x).toBe(-30);
    zeiger('pointerup', 4, 580, 200); expect(haelt).toBe(false);
    zeiger('pointermove', 3, 685, 200); expect([blick.x, haelt]).toEqual([-35, true]);
    zeiger('pointerup', 3, 685, 200); expect(haelt).toBe(false);
  });

  /** Auf dem iPhone gehört ein Finger bis zuletzt dem Ding, auf dem er aufsetzte, auch wenn es längst nicht mehr im Bild ist: Sein Loslassen kommt sonst nirgends an. */
  describe('der Knopf verschwindet unter dem Daumen, wie beim Knacken', () => {
    let leiste: HTMLElement, knopf: HTMLElement;
    beforeEach(() => {
      leiste = document.createElement('div'); knopf = document.createElement('button');
      leiste.className = 'skj-knoepfe'; leiste.append(knopf); document.body.append(leiste);
    });
    it('danach lässt sich der Blick wieder drehen, auch während der linke Daumen läuft', () => {
      zeiger('pointerdown', 1, 120, 250);
      zeiger('pointerdown', 3, 780, 340, {}, knopf); leiste.remove();
      // Hier fehlt das Loslassen von Finger 3 ganz.
      zeiger('pointerdown', 5, 600, 200); zeiger('pointermove', 5, 560, 200);
      expect([blick.x, haelt]).toEqual([-40, true]);
      zeiger('pointerup', 5, 560, 200); expect(haelt).toBe(false);
    });
    it('er dreht weiter, und sein Loslassen kommt trotzdem an', () => {
      const bild = document.createElement('i'); knopf.append(bild);
      zeiger('pointerdown', 3, 780, 340, {}, bild); zeiger('pointermove', 3, 750, 340, {}, bild); expect(haelt).toBe(true);
      leiste.remove();
      zeiger('pointermove', 3, 730, 340, {}, bild); expect(blick.x).toBe(-20);
      zeiger('pointerup', 3, 730, 340, {}, bild); expect(haelt).toBe(false);
    });
  });

  it('ein erster Finger auf dem leeren Bildschirm heißt: Alle anderen sind weg, auch wenn das niemand gemeldet hat', () => {
    zeiger('pointerdown', 1, 120, 250); zeiger('pointermove', 1, 120, 150);
    zeiger('pointerdown', 2, 600, 200); expect([e.richtung().vor > 0.9, haelt]).toEqual([true, true]);
    zeiger('pointerdown', 7, 130, 250, { isPrimary: true });
    expect([e.richtung(), haelt]).toEqual([{ rechts: 0, vor: 0 }, false]);
    zeiger('pointermove', 7, 230, 250); expect(e.richtung().rechts).toBeCloseTo(1);
  });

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

describe('Mensch, der dem Finger nachläuft', () => {
  /** Links davon führt ein Finger, rechts davon dreht er. */
  const GRENZE = 844 * DREHSEITE;
  let e: MenschZeigt, blick: { x: number; y: number }, finger: Zeiger | null, hin: Zeiger[];
  beforeEach(() => {
    blick = { x: 0, y: 0 }; finger = null; hin = [];
    e = menschZeigt(flaeche, { drehen: (x, y) => { blick.x += x; blick.y += y; }, zeiger: (z) => { finger = z; }, geheZu: (z) => { hin.push(z); } });
  });
  afterEach(() => e.entsorgen());
  const maus = (art: string, x: number, y: number, mehr: Partial<PointerEvent>): void => zeiger(art, 1, x, y, { pointerType: 'mouse', ...mehr });

  it('rechts gezogen dreht der Finger den Blick, auch als einziger, und sie läuft nicht los', () => {
    zeiger('pointerdown', 1, GRENZE + 5, 200); expect(finger).toBeNull();
    zeiger('pointermove', 1, GRENZE - 200, 190); expect(blick).toEqual({ x: -205, y: -10 }); expect(finger).toBeNull();
    zeiger('pointerup', 1, GRENZE - 200, 190); expect(hin).toEqual([]);
    // Knapp daneben führt er, und ein kurzer Tipp schickt sie auch rechts los.
    zeiger('pointerdown', 1, GRENZE - 5, 200); expect(finger).toEqual({ x: GRENZE - 5, y: 200 });
    vi.advanceTimersByTime(TIPP_MS * 2); zeiger('pointerup', 1, GRENZE - 5, 200);
    zeiger('pointerdown', 1, 800, 120); zeiger('pointerup', 1, 801, 121); expect(hin).toEqual([{ x: 800, y: 120 }]);
  });
  it('beide Daumen zugleich: links läuft, rechts dreht, und keiner stört den anderen', () => {
    zeiger('pointerdown', 1, 200, 200); zeiger('pointerdown', 2, 700, 200); expect(finger).toEqual({ x: 200, y: 200 });
    zeiger('pointermove', 2, 660, 200); expect(blick.x).toBe(-40); expect(finger).toEqual({ x: 200, y: 200 });
    // Ein Tipp rechts lenkt sie nicht vom linken Finger ab.
    zeiger('pointerup', 2, 660, 200); zeiger('pointerdown', 2, 700, 200); zeiger('pointerup', 2, 700, 200); expect(hin).toEqual([]);
    zeiger('pointermove', 1, 700, 200); expect(finger).toEqual({ x: 700, y: 200 }); expect(blick.x).toBe(-40);
  });
  it('wo es nichts zu drehen gibt, führt der Finger überall', () => {
    e.entsorgen(); e = menschZeigt(flaeche, { drehen: () => undefined, zeiger: (z) => { finger = z; }, geheZu: () => undefined }, 1);
    zeiger('pointerdown', 1, 843, 200); expect(finger).toEqual({ x: 843, y: 200 });
  });
  it('liegt links schon einer, dreht ein zweiter überall den Blick', () => {
    zeiger('pointerdown', 1, 300, 200); zeiger('pointermove', 1, 700, 200); expect(finger).toEqual({ x: 700, y: 200 });
    vi.advanceTimersByTime(TIPP_MS * 2);
    zeiger('pointerdown', 2, 200, 100); zeiger('pointermove', 2, 230, 90);
    expect(blick).toEqual({ x: 30, y: -10 }); expect(finger).toEqual({ x: 700, y: 200 });
    zeiger('pointermove', 1, 600, 210); expect(finger).toEqual({ x: 600, y: 210 }); expect(blick.x).toBe(30);
    zeiger('pointerup', 1, 600, 210); expect(finger).toBeNull();
    // Der zweite führt danach nicht plötzlich: Er dreht weiter.
    zeiger('pointermove', 2, 240, 90); expect(finger).toBeNull(); expect(blick.x).toBe(40);
  });
  it('kurz getippt schickt sie dorthin, wo er aufsetzte; länger gehalten oder gezogen heißt danach stehen bleiben', () => {
    zeiger('pointerdown', 1, 300, 200); zeiger('pointermove', 1, 304, 203); zeiger('pointerup', 1, 304, 203);
    expect(hin).toEqual([{ x: 300, y: 200 }]); expect(finger).toBeNull();
    zeiger('pointerdown', 1, 300, 200); vi.advanceTimersByTime(TIPP_MS * 2); zeiger('pointerup', 1, 300, 200);
    zeiger('pointerdown', 1, 300, 200); zeiger('pointermove', 1, 300 + TIPP_PX * 2, 200); zeiger('pointerup', 1, 300, 200);
    expect(hin).toHaveLength(1);
  });
  it('links zwei Finger zugleich drehen nur: So sieht man sich aus dem Versteck um, ohne herauszulaufen', () => {
    zeiger('pointerdown', 1, 300, 200); zeiger('pointerdown', 2, 500, 200);
    expect(finger).toBeNull();
    zeiger('pointermove', 2, 520, 200); zeiger('pointermove', 1, 320, 200);
    expect(blick.x).toBe(20); expect(finger).toBeNull();
    zeiger('pointerup', 1, 320, 200); zeiger('pointerup', 2, 520, 200); expect(hin).toEqual([]);
  });
  it('mit der Maus führt die linke Taste und die rechte dreht, auch beide zugleich', () => {
    maus('pointermove', 400, 200, { button: -1, buttons: 0 }); expect(finger).toBeNull();
    maus('pointerdown', 400, 200, { button: 0, buttons: 1 }); expect(finger).toEqual({ x: 400, y: 200 });
    vi.advanceTimersByTime(TIPP_MS * 2);
    maus('pointermove', 400, 200, { button: 2, buttons: 3 }); maus('pointermove', 440, 200, { button: -1, buttons: 3 });
    expect(blick.x).toBe(40); expect(finger).toEqual({ x: 440, y: 200 });
    maus('pointermove', 440, 200, { button: 0, buttons: 2 }); expect(finger).toBeNull();
    maus('pointermove', 450, 200, { button: -1, buttons: 2 }); expect(blick.x).toBe(50); expect(finger).toBeNull();
    maus('pointerup', 450, 200, { button: 2, buttons: 0 }); maus('pointermove', 480, 200, { button: -1, buttons: 0 });
    expect(blick.x).toBe(50); expect(hin).toEqual([]);
  });
  it('ein Finger, der von der Karte kommt, führt sofort, und WASD läuft auch so', () => {
    laufAb(flaeche, { pointerId: 4, pointerType: 'touch', isPrimary: true }, { x: 700, y: 300 });
    zeiger('pointermove', 4, 640, 300); expect(finger).toEqual({ x: 640, y: 300 });
    taste('keydown', 'KeyW'); expect(e.richtung()).toEqual({ rechts: 0, vor: 1 });
  });
  it('verlorenes Fenster und Aufräumen lassen alles los', () => {
    zeiger('pointerdown', 1, 300, 200); taste('keydown', 'KeyW');
    window.dispatchEvent(new Event('blur'));
    expect(finger).toBeNull(); expect(e.richtung()).toEqual({ rechts: 0, vor: 0 });
    zeiger('pointerdown', 1, 300, 200); e.entsorgen(); expect(finger).toBeNull();
    zeiger('pointerdown', 2, 300, 200); expect(finger).toBeNull();
  });
});

describe('Alien mit dem Stick', () => {
  let e: AlienEingabe, getan: string[], mensch: Zeiger | null;
  beforeEach(() => {
    getan = []; mensch = null;
    e = alienStick(flaeche, {
      greife: (z) => getan.push(`greift ${z.x} ${z.y}`), schlage: () => getan.push('schlägt'),
      aufMensch: (z) => mensch !== null && Math.hypot(z.x - mensch.x, z.y - mensch.y) < 40, uebersicht: (an) => getan.push(an ? 'Haus' : 'nah'),
    });
  });
  afterEach(() => e.entsorgen());
  const RUHE = { rechts: 0, vor: 0 };

  it('der linke Daumen schiebt die Hand wie sonst ein Mensch läuft, und Loslassen hält sie an', () => {
    zeiger('pointerdown', 1, 120, 250); zeiger('pointermove', 1, 220, 250);
    expect(e.richtung().rechts).toBeCloseTo(1);
    // Grün hieße leise, und die Hand hört niemand.
    zeiger('pointermove', 1, 140, 250); expect(flaeche.querySelector('.sk-stick')!.hasAttribute('data-leise')).toBe(false);
    zeiger('pointerup', 1, 140, 250); expect(e.richtung()).toEqual(RUHE); expect(getan).toEqual([]);
  });
  it('rechts greift ein Tipp, auch während links geschoben wird; Ziehen tut dort nichts', () => {
    zeiger('pointerdown', 1, 120, 250); zeiger('pointermove', 1, 120, 150);
    zeiger('pointerdown', 2, 600, 200); zeiger('pointerup', 2, 600, 200); expect(getan).toEqual(['greift 600 200']);
    zeiger('pointerdown', 2, 600, 200); zeiger('pointermove', 2, 700, 200); zeiger('pointerup', 2, 700, 200); expect(getan).toHaveLength(1);
    expect(e.richtung().vor).toBeCloseTo(1);
  });
  it('auf einem Menschen greift rechts schon der Druck; unter dem linken Daumen erst ein Tipp', () => {
    mensch = { x: 600, y: 200 };
    zeiger('pointerdown', 2, 600, 200); expect(getan).toEqual(['greift 600 200']); zeiger('pointerup', 2, 600, 200); expect(getan).toHaveLength(1);
    mensch = { x: 120, y: 250 };
    zeiger('pointerdown', 1, 120, 250); expect(getan).toHaveLength(1);
    zeiger('pointermove', 1, 220, 250); zeiger('pointerup', 1, 220, 250); expect(getan).toHaveLength(1);
    zeiger('pointerdown', 1, 120, 250); zeiger('pointerup', 1, 120, 250); expect(getan.at(-1)).toBe('greift 120 250');
  });
  it('am PC schieben WASD oder Pfeile, mit Umschalt langsam, und die Maus klickt nur', () => {
    taste('keydown', 'ArrowRight'); expect(e.richtung()).toEqual({ rechts: 1, vor: 0 });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' })); expect(e.richtung().rechts).toBeLessThan(0.6);
    taste('keyup', 'ArrowRight');
    zeiger('pointermove', 1, 500, 100, { pointerType: 'mouse', button: -1 }); expect(e.richtung()).toEqual(RUHE);
    zeiger('pointerdown', 1, 500, 100, { pointerType: 'mouse', buttons: 1 }); zeiger('pointermove', 1, 500, 100, { pointerType: 'mouse', button: 2, buttons: 3 });
    flaeche.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true }));
    expect(getan).toEqual(['greift 500 100', 'schlägt', 'Haus']);
  });
  it('gesperrt schweigen Stick und Tasten, und was dabei gehalten wurde, schiebt danach nicht los', () => {
    zeiger('pointerdown', 1, 120, 250); zeiger('pointermove', 1, 220, 250);
    e.sperren(true); expect(e.richtung()).toEqual(RUHE);
    taste('keydown', 'KeyD'); zeiger('pointerdown', 2, 600, 200); zeiger('pointerup', 2, 600, 200);
    e.sperren(false); zeiger('pointermove', 1, 240, 250); expect(e.richtung()).toEqual(RUHE); expect(getan).toEqual([]);
  });
});

describe('Alien mit dem Finger', () => {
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

describe('Alien tippt knapp neben die Knöpfe', () => {
  let e: AlienEingabe, getan: string[], mensch: Zeiger | null;
  /** Der Viererblock wie im Spiel quer, mit einem Streifen neben der Kamera rechts davon: großer Knopf in der Ecke, darüber Horchen, links Schlag. */
  const BLOCK = { greifen: [700, 294, 92], horchen: [709, 208, 74], schlag: [614, 303, 74], uebersicht: [623, 217, 56] } as const;
  const start = (art: typeof alienStick | typeof alienEingabe): void => {
    getan = []; mensch = null;
    const knoepfe = document.createElement('div'); knoepfe.className = 'skj-hand'; document.body.append(knoepfe);
    for (const [name, [left, top, weit]] of Object.entries(BLOCK)) {
      const knopf = document.createElement('button');
      knopf.getBoundingClientRect = () => ({ left, top, right: left + weit, bottom: top + weit, width: weit, height: weit }) as DOMRect;
      knopf.addEventListener('pointerdown', () => getan.push(name)); knoepfe.append(knopf);
    }
    e = art(flaeche, {
      zeiger: (z: Zeiger | null) => { if (z) getan.push(`führt ${z.x} ${z.y}`); }, greife: (z) => getan.push(`greift ${z.x} ${z.y}`), schlage: () => getan.push('schlägt'),
      aufMensch: (z) => mensch !== null && Math.hypot(z.x - mensch.x, z.y - mensch.y) < 40, uebersicht: () => getan.push('Haus'),
    });
  };
  const tippe = (x: number, y: number, mehr: Partial<PointerEvent> = {}): string[] => { getan = []; zeiger('pointerdown', 5, x, y, mehr); zeiger('pointermove', 5, x + 2, y, mehr); zeiger('pointerup', 5, x + 2, y, mehr); return getan; };
  afterEach(() => e.entsorgen());

  it.each([['Finger', alienEingabe], ['Stick', alienStick]] as const)('mit %s: Lücke, Ecke und der Streifen am Rand drücken den nächsten Knopf, und die Hand bleibt, wo sie ist', (_, art) => {
    start(art);
    expect(tippe(840, 388)).toEqual(['greifen']);
    expect(tippe(815, 330)).toEqual(['greifen']);
    expect(tippe(694, 330)).toEqual(['greifen']);
    expect(tippe(604, 340)).toEqual(['schlag']);
    expect(tippe(830, 240)).toEqual(['horchen']);
    expect(tippe(650, 200)).toEqual(['uebersicht']);
  });
  it('weiter weg gilt der Tipp dem Haus, mit dem Stick erst ein Stück später', () => {
    const x = BLOCK.schlag[0] - (DANEBEN.finger + DANEBEN.stick) / 2;
    start(alienEingabe); expect(tippe(x, 340)).toContain(`greift ${x} 340`); e.entsorgen(); document.querySelector('.skj-hand')!.remove();
    start(alienStick); expect(tippe(x, 340)).toEqual(['schlag']); expect(tippe(BLOCK.schlag[0] - DANEBEN.stick - 5, 340)).toEqual([`greift ${BLOCK.schlag[0] - DANEBEN.stick - 5} 340`]);
  });
  it('steht dort jemand, wird er gepackt, und die Maus trifft genau, wohin sie zeigt', () => {
    start(alienStick); mensch = { x: 690, y: 200 };
    expect(tippe(690, 205)).toEqual(['greift 690 205']);
    mensch = null; getan = []; zeiger('pointerdown', 1, 694, 330, { pointerType: 'mouse', buttons: 1 }); expect(getan).toEqual(['greift 694 330']);
  });
  it('führt schon ein Finger, stört der zweite neben dem Knopf ihn nicht und zoomt nicht', () => {
    start(alienEingabe); zeiger('pointerdown', 1, 300, 200);
    expect(tippe(694, 330)).toEqual(['greifen']);
    getan = []; zeiger('pointermove', 1, 320, 200); expect(getan).toEqual(['führt 320 200']);
  });
  it('der linke Daumen bekommt immer den Stick, auch dicht neben dem Block', () => {
    start(alienStick); flaeche.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1240, height: 390 }) as DOMRect;
    zeiger('pointerdown', 1, 600, 340); zeiger('pointermove', 1, 500, 340); expect(getan).toEqual([]); expect(e.richtung().rechts).toBeLessThan(0);
  });
  it('gesperrt drückt daneben nichts', () => { start(alienStick); e.sperren(true); expect(tippe(694, 330)).toEqual([]); });
});
