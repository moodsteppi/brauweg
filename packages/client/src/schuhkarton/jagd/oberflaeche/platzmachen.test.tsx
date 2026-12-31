/** Zeichen und Sätze gehen den Menschen im Bild aus dem Weg, ohne zu zittern. */
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Bildkasten } from '../freihalten';
import { Auswege, platzVor } from './Auswege';
import { Freihalter } from './Freihalter';
import type { Ausweg, Spielquelle } from './lage';
import { DAHEIM, imWeg, machePlatz, verschoben, type Kasten, type Spielraum, type Versatz } from './platzmachen';

const ZEICHEN: Kasten = { x0: 180, x1: 210, y0: 300, y1: 340 };
const RAUM: Spielraum = { hoechstens: 150, wege: ['hoch', 'links', 'rechts', 'runter'] };
const mensch = (x: number, y: number, b = 24, h = 60): Kasten => ({ x0: x - b / 2, x1: x + b / 2, y0: y - h, y1: y });
const bei = (v: Versatz): Kasten => verschoben(ZEICHEN, v.dx, v.dy);

describe('Platz machen', () => {
  it('steht niemand da, bleibt es, wo es ist', () => { expect(machePlatz(ZEICHEN, [mensch(60, 340)], DAHEIM, RAUM)).toBe(DAHEIM); });
  it('steht jemand da, rückt es auf dem kürzesten Weg weg und verdeckt auch den Nächsten nicht', () => {
    const leute = [mensch(195, 345), mensch(195, 285)], v = machePlatz(ZEICHEN, leute, DAHEIM, RAUM);
    expect(v.blass).toBe(false);
    expect(imWeg(bei(v), leute)).toBe(false);
    expect(Math.abs(v.dx) + Math.abs(v.dy)).toBeLessThan(60);
  });
  it('ist nirgends Platz, wird es blass und bleibt an seiner Stelle', () => {
    const v = machePlatz(ZEICHEN, [{ x0: 0, x1: 390, y0: 100, y1: 600 }], DAHEIM, RAUM);
    expect(v).toEqual({ dx: 0, dy: 0, blass: true });
    expect(machePlatz(ZEICHEN, [mensch(195, 345)], DAHEIM, { ...RAUM, erlaubt: () => false }).blass).toBe(true);
  });
  it('kommt erst zurück, wenn der Mensch ein gutes Stück weiter weg ist, als er zum Weggehen nah sein musste', () => {
    const wechsel = (von: number, schritt: number, war: Versatz): number => { for (let x = von; ; x += schritt) { const v = machePlatz(ZEICHEN, [mensch(x, 340)], war, RAUM); if ((v === DAHEIM) !== (war === DAHEIM)) return x; } };
    const geht = wechsel(100, 0.5, DAHEIM), kommt = wechsel(150, -0.5, { dx: 0, dy: -60, blass: false });
    expect(geht - kommt).toBeGreaterThan(15);
  });
  it('zittert nicht: Wer an der Kante zuckt, löst genau einen Wechsel aus, auch im Blassen', () => {
    for (const raum of [RAUM, { hoechstens: 0, wege: [] }]) {
      let war = DAHEIM, wechsel = 0;
      for (let i = 0; i < 200; i++) { const neu = machePlatz(ZEICHEN, [mensch(166 + (i % 2 ? 3 : -3) + Math.min(i, 40) * 0.1, 340)], war, raum); if (neu !== war && (neu.dx !== war.dx || neu.dy !== war.dy || neu.blass !== war.blass)) wechsel++; war = neu; }
      expect(wechsel).toBe(1);
    }
  });
  it('läuft jemand langsam darunter hindurch, springt es nicht mit jedem Schritt', () => {
    let war = DAHEIM, wechsel = 0;
    for (let x = 100; x < 300; x += 1) { const neu = machePlatz(ZEICHEN, [mensch(x, 340)], war, RAUM); if (neu.dx !== war.dx || neu.dy !== war.dy) wechsel++; war = neu; expect(neu.blass || !imWeg(bei(neu), [mensch(x, 340)])).toBe(true); }
    expect(wechsel).toBeLessThanOrEqual(4);
    expect(war).toBe(DAHEIM);
  });
  it('am Rand rutscht ein Zeichen daran entlang und bleibt dort, solange es geht', () => {
    const p = { x: 27, y: 300, rand: true, dreh: 270 }, form = { x0: -17, x1: 17, y0: -17, y1: 25 }, leute = [mensch(30, 320)];
    const suche = (frei: (o: { x: number; y: number }) => boolean) => { for (let d = 0; d < 300; d += 3) for (const s of [d, -d]) if (frei({ x: 27, y: 300 + s })) return { ...p, y: 300 + s }; return p; };
    const v = platzVor(p, form, leute, DAHEIM, 150, () => true, suche);
    expect(v.blass).toBe(false); expect(v.dx).toBe(0); expect(v.dy).not.toBe(0);
    expect(platzVor(p, form, [mensch(30, 322)], v, 150, () => true, suche)).toBe(v);
    expect(platzVor(p, form, [], v, 150, () => true, suche)).toBe(DAHEIM);
    expect(platzVor(p, form, [{ x0: 0, x1: 60, y0: 0, y1: 700 }], DAHEIM, 150, () => true, suche).blass).toBe(true);
  });
});

describe('Im Bild', () => {
  let bilder: FrameRequestCallback[] = [], um = 0;
  const B = 390, H = 844;
  beforeEach(() => {
    bilder = []; um = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => um);
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => bilder.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(B);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(H);
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const laufe = (n = 90): void => { for (let i = 0; i < n; i++) { um += 16; for (const f of bilder.splice(0)) f(um); } };
  let leute: Bildkasten[] = [];
  const quelle = { sicht: () => ({ ich: { rolle: 'alien', mensch: null }, alien: { hand: { x: 0, z: 0 } }, menschen: [] }), blick: () => ({ gier: Math.PI, uebersicht: false }), imBild: () => ({ x: 0.5, y: 0.5 }), leute: () => leute } as unknown as Spielquelle;
  const AUSWEG: Ausweg = { art: 'ausgang', nr: 5, ort: { x: 50, y: 0, z: 0.4 }, offen: false, zu: false, farbe: 1 };
  const ort = (el: Element): { x: number; y: number } => { const [x, y] = (el as HTMLElement).style.transform.match(/-?[\d.]+/g)!.map(Number); return { x: x!, y: y! }; };

  it('das Zeichen über einem Ausgang rückt neben den, der dort arbeitet, zeigt auf den Ausgang und kommt danach zurück', () => {
    leute = [];
    const { container } = render(<Auswege quelle={quelle} rolle="alien" auswege={[AUSWEG]} />), zeichen = container.querySelector('.skj-auswege > span')!;
    laufe(2);
    expect(ort(zeichen)).toEqual({ x: B / 2, y: H / 2 });
    leute = [{ x0: 0.45, x1: 0.55, y0: 0.46, y1: 0.56 }];
    laufe();
    const { x, y } = ort(zeichen);
    expect(imWeg({ x0: x - 14, x1: x + 14, y0: y - 14, y1: y + 14 }, [{ x0: 0.45 * B, x1: 0.55 * B, y0: 0.46 * H, y1: 0.56 * H }], 0)).toBe(false);
    expect(zeichen.hasAttribute('data-blass')).toBe(false);
    leute = [];
    laufe();
    expect(ort(zeichen)).toEqual({ x: B / 2, y: H / 2 });
  });
  it('ist ringsum kein Platz, wird es blass', () => {
    leute = [{ x0: 0, x1: 1, y0: 0.1, y1: 0.9 }];
    const { container } = render(<Auswege quelle={quelle} rolle="alien" auswege={[AUSWEG]} />);
    laufe(5);
    expect(container.querySelector('.skj-auswege > span')!.hasAttribute('data-blass')).toBe(true);
  });
  it('der Hinweis rückt unter die Menschen, die Uhr wird nur durchscheinend und lässt sich weiter drücken', () => {
    leute = [];
    const lagen: Record<string, [number, number, number, number]> = { 'skj-hinweis': [60, 60, 330, 100], 'skj-stand': [10, 10, 160, 50] }, drueck = vi.fn();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [x0, y0, x1, y1] = lagen[this.className] ?? [0, 0, B, H], dy = parseFloat(this.style.getPropertyValue('--weg-y') || '0'), dx = parseFloat(this.style.getPropertyValue('--weg-x') || '0');
      return { left: x0 + dx, right: x1 + dx, top: y0 + dy, bottom: y1 + dy, width: x1 - x0, height: y1 - y0 } as DOMRect;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { const l = lagen[this.className]; return l ? l[2] - l[0] : B; });
    const { container } = render(<div><Freihalter quelle={quelle} /><button type="button" className="skj-stand" onClick={drueck} /><p className="skj-hinweis" /></div>);
    const hinweis = container.querySelector<HTMLElement>('.skj-hinweis')!, stand = container.querySelector<HTMLElement>('.skj-stand')!, runter = (): number => parseFloat(hinweis.style.getPropertyValue('--weg-y') || '0');
    laufe(20);
    expect(runter()).toBe(0);
    leute = [{ x0: 0.3, x1: 0.4, y0: 0.04, y1: 0.13 }];
    laufe();
    expect(60 + runter()).toBeGreaterThan(0.13 * H);
    expect(hinweis.hasAttribute('data-blass')).toBe(false);
    expect(stand.hasAttribute('data-blass')).toBe(true);
    stand.click();
    expect(drueck).toHaveBeenCalled();
    leute = [];
    laufe();
    expect(runter()).toBe(0);
    expect(stand.hasAttribute('data-blass')).toBe(false);
  });
});
