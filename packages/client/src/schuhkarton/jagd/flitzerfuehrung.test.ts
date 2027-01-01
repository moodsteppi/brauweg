// @vitest-environment node
/** Wo der Flitzer im Bild ist, gegen den echten Regelkern: gefahren, aufgehoben und geworfen, aus der Sicht dessen, der darin sitzt, und aus der des Alien. */
import { describe, expect, it } from 'vitest';

import { festmacher } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Punkt, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DT, FLITZER } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Flitzerfuehrung, type Flitzerlage } from './flitzerfuehrung';
import { Spielablauf, type Ablaufbild } from './spielablauf';

const BILDER = 3, WOHNZIMMER = { x: 24, z: 24 };
const weit = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function spiele(sitz: 0 | 1, auto: Punkt, winkel = 0) {
  const r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  const a = new Spielablauf((x) => r.handeln(sitz, x)), f = new Flitzerfuehrung();
  let zeit = 0, gesehen = 0;
  while (r.welt.alien.pflicht) r.schritt();
  const m = r.welt.menschen[0]!, fl = r.welt.flitzer!;
  Object.assign(m, neueLauffigur({ x: auto.x + FLITZER.radius + 0.5, y: 0, z: auto.z }, 0));
  Object.assign(fl, neueLauffigur({ ...auto, y: 0 }, winkel), { lage: 'steht', fahrer: null });
  Object.assign(r.welt.alien, { hand: { x: 8, y: ALIEN.schweben, z: 40 }, handZiel: { x: 8, z: 40 } });
  const s = {
    r, a, m, fl, lagen: [] as Flitzerlage[], letztes: null as Ablaufbild | null,
    takt(n = 1): void {
      for (let k = 0; k < n; k++) {
        r.schritt();
        a.empfange(JSON.parse(JSON.stringify(r.sichtFuer(sitz, gesehen))) as Sicht, zeit);
        gesehen = r.letztesEreignis;
        for (let i = 0; i < BILDER; i++) {
          zeit += DT / BILDER;
          const b = s.letztes = a.bild(zeit)!, hand = b.hand ? { ...b.hand, y: b.neu.alien.hand.y } : b.bis.alien.hand;
          s.lagen.push(f.bild(b, DT / BILDER, () => hand, festmacher()(r.welt))!);
        }
      }
    },
    get zuletzt(): Flitzerlage { return s.lagen.at(-1)!; },
    /** Der größte Schritt von einem Bild zum nächsten, umgerechnet in Meter je Sekunde. */
    get schnellstes(): number { return Math.max(...s.lagen.slice(1).map((l, i) => (weit(l, s.lagen[i]!) * BILDER) / DT)); },
  };
  s.takt(12);
  s.lagen.length = 1;
  return s;
}

describe('Der Flitzer im Bild', () => {
  it('steht, wo er steht, mit den Rädern auf dem Boden, und niemand sitzt darin', () => {
    const s = spiele(1, WOHNZIMMER, 1);
    expect(s.zuletzt).toMatchObject({ x: 24, y: 0, z: 24, boden: 0, lage: 'steht', fahrer: null, tempo: 0 });
    expect(s.zuletzt.winkel).toBeCloseTo(1, 2);
  });
  it('sitzt man selbst darin, fährt er genau unter der eigenen Figur, ohne Ruck beim Einsteigen', () => {
    const s = spiele(1, WOHNZIMMER);
    s.a.tun();
    s.takt(4);
    expect(s.m.zustand).toBe('faehrt');
    s.a.richtung = () => ({ x: 0, z: 1 });
    // Weiter vorn steht schon etwas im Weg.
    s.takt(17);
    const { eigen } = s.letztes!;
    expect(s.zuletzt).toMatchObject({ lage: 'faehrt', fahrer: s.m.id });
    expect(weit(s.zuletzt, eigen!)).toBeLessThan(0.02);
    expect(s.zuletzt.tempo).toBeGreaterThan(FLITZER.tempo * 0.6);
    expect(s.schnellstes).toBeLessThan(FLITZER.tempo * 1.6);
  });
  it('steigt man in voller Fahrt aus, rollt er allein weiter, und nichts springt', () => {
    const s = spiele(1, WOHNZIMMER);
    s.a.tun(); s.takt(4);
    s.a.richtung = () => ({ x: 0, z: 1 }); s.takt(20);
    s.a.richtung = () => ({ x: 0, z: 0 }); s.a.tun(); s.lagen.length = 0; s.takt(10);
    expect(s.zuletzt.fahrer).toBeNull();
    expect(s.zuletzt.z).toBeGreaterThan(s.lagen[0]!.z);
    expect(s.schnellstes).toBeLessThan(FLITZER.tempo * 2);
  });
  it('in der Hand des Alien hängt er in dessen eigenem Bild genau an der Hand, wie schnell sie auch geht', () => {
    const s = spiele(0, WOHNZIMMER);
    Object.assign(s.m, neueLauffigur({ x: 40, y: 0, z: 40 }, 0));
    Object.assign(s.r.welt.alien, { hand: { ...WOHNZIMMER, y: ALIEN.schweben }, handZiel: { ...WOHNZIMMER }, flitzer: { seit: s.r.welt.zeit } });
    s.fl.lage = 'hand';
    s.takt(20);
    s.a.fuehre({ x: 34, z: 26 });
    s.takt(12);
    const { hand } = s.letztes!;
    expect(s.zuletzt.lage).toBe('hand');
    expect(Math.hypot(s.zuletzt.x - hand!.x, s.zuletzt.z - hand!.z)).toBeLessThan(0.02);
    expect(s.zuletzt.y).toBeGreaterThan(1);
  });
  it('geworfen fliegt er aus der Hand los, statt noch einmal am alten Ort aufzutauchen', () => {
    for (const sitz of [0, 1] as const) {
      const s = spiele(sitz, WOHNZIMMER);
      Object.assign(s.m, neueLauffigur({ x: 40, y: 0, z: 40 }, 0));
      Object.assign(s.r.welt.alien, { hand: { ...WOHNZIMMER, y: ALIEN.schweben }, handZiel: { ...WOHNZIMMER }, flitzer: { seit: s.r.welt.zeit - 5 }, schlagPause: 0 });
      s.fl.lage = 'hand';
      s.takt(20);
      s.lagen.length = 0;
      // Geworfen wird dorthin, wohin die Hand gerade will.
      s.r.welt.alien.handZiel = { x: WOHNZIMMER.x + 1, z: WOHNZIMMER.z };
      s.r.handeln(0, { art: 'werfen' });
      expect(s.fl.lage).toBe('rollt');
      s.takt(16);
      expect(s.zuletzt.x, `Sitz ${sitz}`).toBeGreaterThan(WOHNZIMMER.x + 3);
      expect(s.schnellstes, `Sitz ${sitz}`).toBeLessThan(30);
    }
  });
  it('wo es keinen gibt, ist auch keiner', () => {
    const s = spiele(1, WOHNZIMMER);
    s.r.welt.flitzer = null;
    s.takt(6);
    expect(s.zuletzt).toBeNull();
  });
});
