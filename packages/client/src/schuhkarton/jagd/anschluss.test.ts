import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EreignisSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

const szenen = vi.hoisted(() => [] as { ereignis: ReturnType<typeof vi.fn>; zeige: ReturnType<typeof vi.fn>; greifeBei: ReturnType<typeof vi.fn>; aufMensch: ReturnType<typeof vi.fn>; entsorgen: ReturnType<typeof vi.fn>; kameraMensch: { gier: number; drehe: ReturnType<typeof vi.fn> }; kameraAlien: { uebersicht: boolean; eng?: boolean }; zuschauer: { lenkung(): object; drehe: ReturnType<typeof vi.fn>; halte: ReturnType<typeof vi.fn>; zoome: ReturnType<typeof vi.fn> }; ohr(): object; v: { zuLangsam(): void; beiAlienschritt(ort: object, staerke: number): void; beiKlang(name: string, ort: object, staerke?: number): void; abloesung?: { von: object } }; uebernimm: ReturnType<typeof vi.fn> }[]);
const klang = vi.hoisted(() => ({ verbinde: vi.fn(), weg: vi.fn(), gehoert: [] as string[] }));
// jsdom hat keine Grafikkarte und keinen Lautsprecher; hier geht es nur darum, was wohin läuft.
vi.mock('./szene', () => ({ Szene: class { constructor(v: object) { Object.assign(this, { v, uebernimm: vi.fn(), waermeVor: function* () { yield; }, ereignis: vi.fn(), zeige: vi.fn(), greifeBei: vi.fn(), aufMensch: vi.fn(() => false), entsorgen: vi.fn(), kameraMensch: { gier: 0, get blickgier() { return this.gier; }, halte: () => undefined, stickgier() { return this.gier; }, drehe: vi.fn() }, zuschauer: { lenkung: () => null, drehe: vi.fn(), halte: vi.fn(), zoome: vi.fn() }, kameraAlien: { uebersicht: false }, ohr: () => ({ x: 1 }) }); szenen.push(this as never); } } }));
vi.mock('./klang/anschluss', () => ({ verbindeJagdKlang: klang.verbinde }));

// Was der Wechsel wann baut, prüft umschalten.test.ts.
vi.mock('./modelle/vorrat', () => ({ Jagdvorrat: class { schritt() { return false; } entsorgen() {} } }));

import { starteJagd } from './anschluss';
import { vergissGeraet } from './eingabe/geraet';
import { Probepad } from './eingabe/padprobe';
import { horchePads } from './eingabe/padquelle';
import { setzeSteuerung, vergissSteuerung } from './eingabe/steuerung';
import { Spielablauf } from './spielablauf';

let flaeche: HTMLElement, ablauf: Spielablauf;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear(); vergissSteuerung();
  szenen.length = 0; klang.gehoert.length = 0; klang.weg.mockClear();
  klang.verbinde.mockReset().mockImplementation((q: { beiEreignis(f: (e: EreignisSicht) => void): () => void }) => { const ab = q.beiEreignis((e) => klang.gehoert.push(e.art)); return () => { ab(); klang.weg(); }; });
  flaeche = document.createElement('div');
  document.body.append(flaeche);
  ablauf = new Spielablauf(() => undefined);
});
afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

describe('Anschluss', () => {
  it('jeder Vorfall geht genau einmal an Bild, Klang und Oberfläche', () => {
    const gesehen: string[] = [], j = starteJagd({ flaeche, rolle: 'mensch', guete: 'niedrig', ablauf, beiEreignis: (e) => gesehen.push(e.art) });
    ablauf.beiEreignis!({ art: 'sprung', um: 1, x: 0, y: 0, z: 0, mensch: 0 } as EreignisSicht);
    expect([gesehen, klang.gehoert, szenen[0]!.ereignis.mock.calls.length]).toEqual([['sprung'], ['sprung'], 1]);
    expect(klang.verbinde.mock.calls[0]![1]).toBe('mensch');
    expect(klang.verbinde.mock.calls[0]![2].ohr()).toEqual({ x: 1 });
    j.entsorgen();
    expect(klang.weg).toHaveBeenCalledOnce();
    expect(ablauf.beiEreignis).toBeNull();
    expect(flaeche.children).toHaveLength(0);
  });

  it('läuft dorthin, wohin die Kamera schaut', () => {
    const j = starteJagd({ flaeche, rolle: 'mensch', guete: 'niedrig', ablauf, klang: false });
    expect(klang.verbinde).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    szenen[0]!.kameraMensch.gier = Math.PI / 2;
    expect(ablauf.richtung().x).toBeCloseTo(1);
    j.entsorgen();
    expect(ablauf.richtung()).toEqual({ x: 0, z: 0 });
  });

  it('beim Wechsel der Güte bleiben Taste, Eingabe und Klang, nur die Szene ist eine andere', () => {
    // Der Stick liegt auch auf der Fläche, deshalb zählen nur die Halter der Szenen.
    const halter = () => flaeche.querySelectorAll('.sk-szene').length;
    const beiWechsel = vi.fn(), j = starteJagd({ flaeche, rolle: 'mensch', guete: 'hoch', ablauf, beiWechsel }), alt = szenen[0]!;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    alt.v.zuLangsam();
    vi.advanceTimersByTime(30);
    // Die neue entsteht verdeckt daneben, und solange gehört alles noch der alten.
    expect([szenen.length, j.szene === (alt as object), halter()]).toEqual([2, true, 2]);
    expect(szenen[1]!.v.abloesung!.von).toBe(alt);
    for (let i = 0; i < 9; i++) vi.advanceTimersByTime(30);
    const neu = szenen[1]!;
    expect(neu.uebernimm).toHaveBeenCalledExactlyOnceWith(alt);
    expect(beiWechsel).toHaveBeenCalledExactlyOnceWith(neu);
    expect([j.szene === (neu as object), alt.entsorgen.mock.calls.length, halter()]).toEqual([true, 1, 1]);
    neu.kameraMensch.gier = Math.PI / 2;
    expect(ablauf.richtung().x).toBeCloseTo(1);
    ablauf.beiEreignis!({ art: 'sprung', um: 1, x: 0, y: 0, z: 0, mensch: 0 } as EreignisSicht);
    expect([neu.ereignis.mock.calls.length, alt.ereignis.mock.calls.length, klang.verbinde.mock.calls.length]).toEqual([1, 0, 1]);
    j.entsorgen();
    expect([neu.entsorgen.mock.calls.length, alt.entsorgen.mock.calls.length, flaeche.children.length]).toEqual([1, 1, 0]);
  });

  it('endet die Runde mitten im Wechsel, sind beide Szenen weg', () => {
    const j = starteJagd({ flaeche, rolle: 'mensch', guete: 'hoch', ablauf });
    szenen[0]!.v.zuLangsam();
    vi.advanceTimersByTime(31);
    j.entsorgen();
    expect([szenen.map((s) => s.entsorgen.mock.calls.length), flaeche.children.length, vi.getTimerCount()]).toEqual([[1, 1], 0, 0]);
  });

  const zeiger = (art: string, x: number, mehr: object = {}): void => { flaeche.dispatchEvent(Object.assign(new Event(art, { bubbles: true, cancelable: true }), { pointerId: 1, pointerType: 'touch', clientX: x, clientY: 9, button: 0, ...mehr })); };
  const gehen = (): void => { for (let i = 0; i < 12; i++) vi.advanceTimersByTime(30); };

  it('Finger und Faust des Alien: Die Szene erfährt, wohin, der Ablauf, dass zugeschlagen wird', () => {
    Object.defineProperty(ablauf, 'handFrei', { get: () => true });
    const j = starteJagd({ flaeche, rolle: 'alien', guete: 'niedrig', ablauf }), s = szenen[0]!, schlage = vi.spyOn(ablauf, 'schlage').mockImplementation(() => undefined);
    zeiger('pointerdown', 50); zeiger('pointerup', 50);
    expect(s.zeige.mock.calls).toEqual([[{ x: 50, y: 9 }], [null]]); expect(s.greifeBei.mock.calls).toEqual([[{ x: 50, y: 9 }]]);
    zeiger('pointerdown', 70, { pointerType: 'mouse', button: 2 }); expect(schlage).toHaveBeenCalledOnce();
    j.entsorgen();
  });
  it('mit voller Hand greift der Druck auf einen Menschen nicht: Sonst fiele der Gefangene sofort hin', () => {
    let voll = false;
    Object.defineProperty(ablauf, 'handFrei', { get: () => true }); Object.defineProperty(ablauf, 'haeltEtwas', { get: () => voll });
    const j = starteJagd({ flaeche, rolle: 'alien', guete: 'niedrig', ablauf }), s = szenen[0]!;
    s.aufMensch.mockReturnValue(true);
    zeiger('pointerdown', 50); expect(s.greifeBei).toHaveBeenCalledOnce(); zeiger('pointerup', 50); expect(s.greifeBei).toHaveBeenCalledOnce();
    voll = true;
    zeiger('pointerdown', 60); expect(s.greifeBei).toHaveBeenCalledOnce();
    j.entsorgen();
  });
  it('nach dem Wechsel der Güte gilt die neue Szene, für den Finger wie für die Schritte, und kein Fuß setzt zweimal auf', () => {
    Object.defineProperty(ablauf, 'handFrei', { get: () => true });
    let tritt = vi.fn();
    klang.verbinde.mockImplementation((q: { beiAlienschritt(f: (ort: object, staerke: number) => void): () => void }) => { tritt = vi.fn(); const ab = q.beiAlienschritt(tritt); return () => { ab(); klang.weg(); }; });
    const j = starteJagd({ flaeche, rolle: 'alien', guete: 'hoch', ablauf }), alt = szenen[0]!, ort = { x: 1, y: 0, z: 2 };
    alt.v.beiAlienschritt(ort, 0.5); expect(tritt).toHaveBeenCalledExactlyOnceWith(ort, 0.5);
    alt.v.zuLangsam(); vi.advanceTimersByTime(30);
    szenen[1]!.v.beiAlienschritt(ort, 1); expect(tritt).toHaveBeenCalledOnce();
    gehen();
    const neu = szenen[1]!;
    expect(j.szene === (neu as object)).toBe(true);
    neu.v.beiAlienschritt(ort, 1); expect(tritt).toHaveBeenCalledTimes(2);
    zeiger('pointerdown', 50); zeiger('pointerup', 50);
    expect([neu.greifeBei.mock.calls.length, alt.greifeBei.mock.calls.length, alt.zeige.mock.calls.length]).toEqual([1, 0, 0]);
    j.entsorgen();
    neu.v.beiAlienschritt(ort, 1); expect(tritt).toHaveBeenCalledTimes(2);
  });

  it('nimmt dem Alien die Hand, solange es fort ist, und gibt sie danach zurück', () => {
    let frei = true;
    Object.defineProperty(ablauf, 'handFrei', { get: () => frei });
    const j = starteJagd({ flaeche, rolle: 'alien', guete: 'niedrig', ablauf }), { zeige } = szenen[0]!;
    const schiebe = (x: number): void => { flaeche.dispatchEvent(Object.assign(new Event('pointermove', { bubbles: true, cancelable: true }), { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: 9, button: 0 })); };
    for (const [an, erwartet] of [[true, 1], [false, 0], [true, 1]] as const) {
      frei = an;
      vi.advanceTimersByTime(60);
      zeige.mockClear();
      schiebe(5);
      expect(zeige.mock.calls.filter(([z]) => z !== null)).toHaveLength(erwartet);
    }
    j.entsorgen();
  });

  it('wer keine Figur mehr hat, fliegt: Finger und Tasten gehören der Zuschauerkamera, und mit einer neuen läuft man wieder', () => {
    let figur: object | null = {};
    Object.defineProperty(ablauf, 'sicht', { get: () => ({ ich: { figur, mensch: 0 }, alien: { nr: 0, horcht: null }, weitere: [], menschen: [] }) });
    const j = starteJagd({ flaeche, rolle: 'mensch', guete: 'niedrig', ablauf }), s = szenen[0]!, taste = (art: string): void => { window.dispatchEvent(new KeyboardEvent(art, { code: 'KeyW' })); };
    gehen(); expect(s.zuschauer.lenkung()).toBeNull();
    figur = null; gehen(); taste('keydown');
    expect(s.zuschauer.lenkung()).toEqual({ rechts: 0, vor: 1, hoch: 0 }); expect(ablauf.richtung()).toEqual({ x: 0, z: 0 });
    zeiger('pointerdown', 50, { pointerType: 'mouse' }); zeiger('pointermove', 80, { pointerType: 'mouse' });
    expect(s.zuschauer.drehe).toHaveBeenCalledExactlyOnceWith(30, 0); expect(s.kameraMensch.drehe).not.toHaveBeenCalled();
    taste('keyup'); figur = {}; gehen(); taste('keydown');
    expect(s.zuschauer.lenkung()).toEqual({ rechts: 0, vor: 0, hoch: 0 }); expect(Math.hypot(...Object.values(ablauf.richtung()))).toBeCloseTo(1);
    j.entsorgen();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('im Film dreht die Maus nichts, denn da gehört die Kamera dem Film', () => {
    const j = starteJagd({ flaeche, rolle: 'mensch', guete: 'niedrig', ablauf }), s = szenen[0]!, ziehe = (): void => { zeiger('pointerdown', 50, { pointerType: 'mouse' }); zeiger('pointermove', 80, { pointerType: 'mouse' }); zeiger('pointerup', 80, { pointerType: 'mouse' }); };
    Object.assign(s, { filmt: true }); ziehe(); expect(s.kameraMensch.drehe).not.toHaveBeenCalled();
    Object.assign(s, { filmt: false }); ziehe(); expect(s.kameraMensch.drehe).toHaveBeenCalled();
    j.entsorgen();
  });
  it.each(['Tasten', 'Controller'])('wer den Stick im Film loslässt und neu drückt, beendet ihn, wer ihn nur hält, steht: %s', (womit) => {
    const j = starteJagd({ flaeche, rolle: 'mensch', guete: 'niedrig', ablauf }), pad = new Probepad(), ab = womit === 'Controller' ? pad.steck() : () => undefined;
    const lauf = (an: boolean): void => { if (womit === 'Controller') pad.stick(0, an ? -1 : 0); else window.dispatchEvent(new KeyboardEvent(an ? 'keydown' : 'keyup', { code: 'KeyW' })); vi.advanceTimersByTime(60); };
    const imFilm = (): { x: number; z: number } => { const { x, z } = (ablauf as unknown as { imFilm(e: object): { x: number; z: number } }).imFilm({ ...ablauf.richtung(), springen: false, zieht: false }); return { x, z }; };
    const horcht = horchePads();
    ablauf.beiAufbruch = vi.fn(); lauf(true); expect(Math.hypot(...Object.values(imFilm()))).toBeCloseTo(1);
    ablauf.filmt = true; expect(imFilm()).toEqual({ x: 0, z: 0 }); expect(ablauf.beiAufbruch).not.toHaveBeenCalled();
    lauf(false); imFilm(); expect(ablauf.beiAufbruch).not.toHaveBeenCalled();
    lauf(true); expect(Math.hypot(...Object.values(imFilm()))).toBeCloseTo(1); expect(ablauf.beiAufbruch).toHaveBeenCalledOnce();
    lauf(false); ab(); horcht(); vergissGeraet(); j.entsorgen();
  });
  it('was im Bild kracht, geht an alle, die zuhören, und wer sich abmeldet, hört nichts mehr', () => {
    const gehoert = vi.fn(); let ab = (): void => undefined;
    klang.verbinde.mockImplementation((q: { beiKlang(f: (...k: unknown[]) => void): () => void }) => { ab = q.beiKlang(gehoert); return () => undefined; });
    const j = starteJagd({ flaeche, rolle: 'mensch', guete: 'niedrig', ablauf }), ort = { x: 1, y: 0, z: 2 };
    szenen[0]!.v.beiKlang('regal_rumst', ort, 1); expect(gehoert).toHaveBeenCalledExactlyOnceWith('regal_rumst', ort, 1);
    ab(); szenen[0]!.v.beiKlang('regal_rumst', ort, 1); expect(gehoert).toHaveBeenCalledOnce();
    j.entsorgen();
  });
  it('die Steuerung lässt sich mitten in der Runde umstellen: Der Mensch läuft dem Finger nach, und der alte Daumen gilt nicht mehr', () => {
    // Ohne Breite läge jeder Finger rechts, und der dreht nur den Blick.
    flaeche.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect;
    const j = starteJagd({ flaeche, rolle: 'mensch', guete: 'niedrig', ablauf, klang: false }), s = szenen[0]! as unknown as { zeigtAuf: ReturnType<typeof vi.fn>; laufziel: object | null };
    s.zeigtAuf = vi.fn(() => ({ boden: { x: 9, z: 5 }, weit: 4 }));
    Object.defineProperty(ablauf.vorhersage, 'stand', { get: () => ({ x: 5, y: 0, z: 5, zustand: 'steht' }) });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); expect(ablauf.richtung()).not.toEqual({ x: 0, z: 0 });
    setzeSteuerung('alien', 'stick'); expect(ablauf.richtung()).not.toEqual({ x: 0, z: 0 });
    setzeSteuerung('mensch', 'finger'); expect(ablauf.richtung()).toEqual({ x: 0, z: 0 }); expect(flaeche.querySelector('.sk-stick')).toBeNull();
    zeiger('pointerdown', 50); expect(ablauf.richtung().x).toBeCloseTo(1); expect(s.laufziel).toMatchObject({ x: 9, z: 5 });
    setzeSteuerung('mensch', 'stick'); expect(ablauf.richtung()).toEqual({ x: 0, z: 0 }); expect(s.laufziel).toBeNull();
    j.entsorgen(); setzeSteuerung('mensch', 'finger'); expect(flaeche.children).toHaveLength(0);
  });
  it('mit dem Stick führt kein Finger die Hand des Alien, ein Tipp greift weiter, und gesperrt bleibt gesperrt', () => {
    let frei = true;
    Object.defineProperty(ablauf, 'handFrei', { get: () => frei });
    const j = starteJagd({ flaeche, rolle: 'alien', guete: 'niedrig', ablauf }), s = szenen[0]!, d = (code: string): void => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); };
    expect(s.kameraAlien.eng).toBeFalsy();
    setzeSteuerung('alien', 'stick'); s.zeige.mockClear(); expect(s.kameraAlien.eng).toBe(true);
    zeiger('pointerdown', 50); zeiger('pointerup', 50);
    expect(s.zeige).not.toHaveBeenCalled(); expect(s.greifeBei).toHaveBeenCalledOnce();
    // Das Alien schaut nach hinten ins Haus: D ist rechts, W ist weg von einem.
    d('KeyD'); expect(ablauf.richtung().x).toBeCloseTo(1); expect(ablauf.richtung().z).toBeCloseTo(0);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' })); d('KeyW'); expect(ablauf.richtung().z).toBeCloseTo(-1);
    frei = false; vi.advanceTimersByTime(60); setzeSteuerung('alien', 'finger'); setzeSteuerung('alien', 'stick'); d('KeyW'); expect(ablauf.richtung()).toEqual({ x: 0, z: 0 });
    j.entsorgen();
  });
});
