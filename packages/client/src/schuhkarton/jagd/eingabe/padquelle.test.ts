/** Wer dem Controller gerade zuhört. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { holeGeraet, padArt, vergissGeraet } from './geraet';
import { horchePads, Padquelle, RANG, type Padempfaenger } from './padquelle';
import { KENNUNG, Probepad } from './padprobe';
import type { Padstand } from './padwerte';

const pad = new Probepad();
class Hoerer implements Padempfaenger {
  zuletzt: Padstand | null = null;
  gedrueckt: string[] = [];
  losgelassen = 0;
  da = true;
  constructor(readonly rang: number, mehr: Partial<Padempfaenger> = {}) { Object.assign(this, mehr); }
  dran = (): boolean => this.da;
  bild(p: Padstand): void { this.zuletzt = p; this.gedrueckt.push(...p.neu); }
  lass(): void { this.losgelassen++; }
}
let quelle: Padquelle;
const bilder = (n = 1): void => { for (let i = 0; i < n; i++) quelle.bild([pad], 1 / 60); };
beforeEach(() => { quelle = new Padquelle(); pad.ruhe(); pad.id = KENNUNG.xbox; });

describe('Es hört immer nur einer zu', () => {
  it('ein Fenster geht vor dem kleinen Spiel, das vor der Runde, die vor der Seite', () => {
    const alle = [new Hoerer(RANG.seite), new Hoerer(RANG.spiel), new Hoerer(RANG.kleinesSpiel), new Hoerer(RANG.fenster)];
    for (const h of alle) quelle.empfange(h);
    for (let i = 3; i >= 0; i--) {
      bilder(); pad.knopf('ja'); bilder(); pad.knopf('ja', false); bilder();
      expect(alle.map((h) => h.gedrueckt.filter((k) => k === 'ja').length)).toEqual(alle.map((_, j) => (j >= i ? 1 : 0)));
      alle[i]!.da = false;
    }
  });
  it('wer den Platz räumt, lässt los, und ein gehaltener Knopf gilt beim Nächsten nicht', () => {
    const runde = new Hoerer(RANG.spiel), schloss = new Hoerer(RANG.kleinesSpiel);
    quelle.empfange(runde); bilder();
    pad.knopf('ja'); bilder(3);
    expect(runde.gedrueckt).toEqual(['ja']);
    quelle.empfange(schloss); bilder(3);
    expect([runde.losgelassen, schloss.gedrueckt]).toEqual([1, []]);
    pad.knopf('ja', false); bilder(); pad.knopf('ja'); bilder();
    expect(schloss.gedrueckt).toEqual(['ja']);
  });
  it('ein liegender Stick zählt im kleinen Spiel erst nach der Mitte, beim Weiterlaufen sofort', () => {
    const runde = new Hoerer(RANG.spiel, { stickSofort: true }), schloss = new Hoerer(RANG.kleinesSpiel);
    quelle.empfange(runde);
    pad.stick(1, 0); bilder();
    expect(runde.zuletzt!.links.x).toBe(1);
    const weg = quelle.empfange(schloss); bilder(2);
    expect(schloss.zuletzt!.links.x).toBe(0);
    pad.stick(0, 0); bilder(); pad.stick(1, 0); bilder();
    expect(schloss.zuletzt!.links.x).toBe(1);
    weg(); bilder();
    expect(runde.zuletzt!.links.x).toBe(1);
  });
  it('beim Knacken bleiben Umsehen und Menü bei der Runde, sonst nichts; bei den Minispielen des Alien nur das Menü', () => {
    const runde = new Hoerer(RANG.spiel), schloss = new Hoerer(RANG.kleinesSpiel, { blickFrei: true });
    quelle.empfange(runde); const weg = quelle.empfange(schloss); bilder();
    pad.stick(1, 0); pad.blick(1, 0); pad.knopf('ja'); pad.knopf('start'); pad.knopf('lt'); bilder();
    expect([runde.gedrueckt, runde.zuletzt!.links.x, runde.zuletzt!.rechts.x, runde.zuletzt!.lt]).toEqual([['start'], 0, 1, 0]);
    weg(); pad.ruhe(); quelle.empfange(new Hoerer(RANG.kleinesSpiel)); bilder(2);
    pad.blick(1, 0); pad.knopf('start'); bilder();
    expect([runde.gedrueckt, runde.zuletzt!.rechts.x]).toEqual([['start', 'start'], 0]);
  });
  it('ist ein Fenster offen, bekommt die Runde gar nichts', () => {
    const runde = new Hoerer(RANG.spiel);
    quelle.empfange(runde); quelle.empfange(new Hoerer(RANG.fenster)); bilder();
    pad.knopf('start'); pad.blick(1, 0); bilder();
    expect(runde.zuletzt).toBeNull();
  });
  it('von zweien gilt der, an dem zuletzt jemand etwas tat', () => {
    const h = new Hoerer(RANG.spiel), zweites = Object.assign(new Probepad(KENNUNG.playstation), { index: 1 });
    quelle.empfange(h);
    quelle.bild([pad, zweites], 0.01);
    zweites.knopf('ja'); quelle.bild([pad, zweites], 0.01);
    expect([quelle.index, h.zuletzt!.familie]).toEqual([1, 'playstation']);
  });
  it('wird er abgezogen, lässt jeder los', () => { const h = new Hoerer(RANG.spiel); quelle.empfange(h); pad.stick(1, 0); bilder(); quelle.weg(); expect(h.losgelassen).toBe(1); });
});

describe('Anstecken und Abziehen', () => {
  let bild: FrameRequestCallback[] = [];
  const weiter = (n = 1): void => { for (let i = 0; i < n; i++) { const alle = bild; bild = []; for (const f of alle) f(performance.now()); } };
  beforeEach(() => { bild = []; vergissGeraet(); vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => bild.push(f)); vi.stubGlobal('cancelAnimationFrame', () => { bild = []; }); });
  afterEach(() => { vi.unstubAllGlobals(); vergissGeraet(); });

  it('geht jederzeit, gewechselt wird mit dem ersten Knopf und beim Abziehen zurück', () => {
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [] });
    const weg = horchePads();
    weiter(3);
    expect([holeGeraet(), bild.length]).toEqual(['finger', 0]);
    const p = new Probepad(KENNUNG.playstation), ab = p.steck();
    weiter(2);
    expect(holeGeraet()).toBe('finger');
    p.knopf('oben'); weiter();
    expect([holeGeraet(), padArt()]).toEqual(['pad', 'playstation']);
    ab(); weiter();
    expect([holeGeraet(), bild.length]).toEqual(['finger', 0]);
    weg();
  });
});
