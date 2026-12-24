import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EreignisSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

const szenen = vi.hoisted(() => [] as { ereignis: ReturnType<typeof vi.fn>; zeige: ReturnType<typeof vi.fn>; entsorgen: ReturnType<typeof vi.fn>; kameraMensch: { blickgier: number; drehe: ReturnType<typeof vi.fn> }; kameraAlien: { uebersicht: boolean }; ohr(): object; v: { zuLangsam(): void; abloesung?: { von: object } }; uebernimm: ReturnType<typeof vi.fn> }[]);
const klang = vi.hoisted(() => ({ verbinde: vi.fn(), weg: vi.fn(), gehoert: [] as string[] }));
// jsdom hat keine Grafikkarte und keinen Lautsprecher; hier geht es nur darum, was wohin läuft.
vi.mock('./szene', () => ({ Szene: class { constructor(v: object) { Object.assign(this, { v, uebernimm: vi.fn(), waermeVor: function* () { yield; }, ereignis: vi.fn(), zeige: vi.fn(), entsorgen: vi.fn(), kameraMensch: { blickgier: 0, stickgier() { return this.blickgier; }, drehe: vi.fn() }, kameraAlien: { uebersicht: false }, ohr: () => ({ x: 1 }) }); szenen.push(this as never); } } }));
vi.mock('./klang/anschluss', () => ({ verbindeJagdKlang: klang.verbinde }));

// Was der Wechsel wann baut, prüft umschalten.test.ts.
vi.mock('./modelle/vorrat', () => ({ Jagdvorrat: class { schritt() { return false; } entsorgen() {} } }));

import { starteJagd } from './anschluss';
import { Spielablauf } from './spielablauf';

let flaeche: HTMLElement, ablauf: Spielablauf;
beforeEach(() => {
  vi.useFakeTimers();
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
    szenen[0]!.kameraMensch.blickgier = Math.PI / 2;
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
    vi.advanceTimersToNextTimer();
    // Die neue entsteht verdeckt daneben, und solange gehört alles noch der alten.
    expect([szenen.length, j.szene === (alt as object), halter()]).toEqual([2, true, 2]);
    expect(szenen[1]!.v.abloesung!.von).toBe(alt);
    for (let i = 0; i < 9; i++) vi.advanceTimersByTime(30);
    const neu = szenen[1]!;
    expect(neu.uebernimm).toHaveBeenCalledExactlyOnceWith(alt);
    expect(beiWechsel).toHaveBeenCalledExactlyOnceWith(neu);
    expect([j.szene === (neu as object), alt.entsorgen.mock.calls.length, halter()]).toEqual([true, 1, 1]);
    neu.kameraMensch.blickgier = Math.PI / 2;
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
});
