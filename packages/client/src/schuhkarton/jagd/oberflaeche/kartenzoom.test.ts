// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { GARTENTORE, INNEN, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';

import { angetippt, kartendinge, PLAN, TIPPNAH } from './kartendinge';
import { ausschnitt, begrenze, doppeltipp, ganz, gleite, massstab, radfaktor, schwungAus, umAlle, zeichenmass, ziehe, ZOOM, zurWelt, zwischen, type Kartenblick, type Kasten } from './kartenzoom';

/** Handy hochkant, Handy quer, Rechner, und ein ganz schmaler Streifen. */
const KAESTEN: readonly Kasten[] = [{ b: 351, h: 390 }, { b: 510, h: 358 }, { b: 790, h: 770 }, { b: 300, h: 120 }];
const DRIN: Kartenblick = { x: 30, z: 20, zoom: 3 };

describe('Der Ausschnitt', () => {
  it('bei 1 ist alles zu sehen: das ganze Haus und jedes Tor, wie der Kasten auch geformt ist', () => {
    for (const k of KAESTEN) {
      const a = ausschnitt(begrenze(ganz(PLAN), PLAN, k), PLAN, k), drin = (x: number, z: number): boolean => x >= a.x && x <= a.x + a.b && z >= a.z && z <= a.z + a.t;
      for (const [x, z] of [[INNEN.x0, INNEN.z0], [INNEN.x1, INNEN.z1], ...GARTENTORE.map(tormitte).map((p) => [p.x, p.z])] as [number, number][]) expect(drin(x, z)).toBe(true);
      expect(a.b / a.t).toBeCloseTo(k.b / k.h, 6);
    }
  });
  it('wächst von selbst mit, wenn etwas angebaut wird', () => expect(umAlle([{ x0: 0, x1: 10, z0: 0, z1: 5 }, { x0: 4, x1: 6, z0: 5, z1: 9 }], 1)).toEqual({ x: -1, z: -1, b: 12, t: 11 }));
  it('der Rand kommt nie weiter herein als bis zur Kante, und der Zoom bleibt in seinen Grenzen, wie wild man auch zieht', () => {
    for (const k of KAESTEN) {
      let blick = ganz(PLAN), samen = 7;
      const z = (): number => (samen = (samen * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 400; i++) {
        blick = ziehe(blick, PLAN, k, { x: z() * k.b, y: z() * k.h }, { x: (z() * 3 - 1) * k.b, y: (z() * 3 - 1) * k.h }, 0.4 + z() * 1.8);
        const a = ausschnitt(blick, PLAN, k);
        expect(blick.zoom).toBeGreaterThanOrEqual(1); expect(blick.zoom).toBeLessThanOrEqual(ZOOM.bis);
        for (const [von, lang, planVon, planLang] of [[a.x, a.b, PLAN.x, PLAN.b], [a.z, a.t, PLAN.z, PLAN.t]] as const) {
          if (lang >= planLang) expect(von + lang / 2).toBeCloseTo(planVon + planLang / 2, 6);
          else { expect(von).toBeGreaterThanOrEqual(planVon - 1e-6); expect(von + lang).toBeLessThanOrEqual(planVon + planLang + 1e-6); }
        }
      }
    }
  });
});

describe('Ziehen, Kneifen, Doppeltipp', () => {
  const k = KAESTEN[1]!;
  it('was unter den Fingern liegt, bleibt unter den Fingern', () => {
    for (const mal of [0.8, 1, 1.7]) {
      const von = { x: 200, y: 150 }, nach = { x: 260, y: 170 }, vorher = zurWelt(DRIN, PLAN, k, von), neu = ziehe(DRIN, PLAN, k, von, nach, mal), jetzt = zurWelt(neu, PLAN, k, nach);
      expect(neu.zoom).toBeCloseTo(3 * mal, 6);
      expect([jetzt.x, jetzt.z]).toEqual([expect.closeTo(vorher.x, 6), expect.closeTo(vorher.z, 6)]);
    }
  });
  it('ein Doppeltipp geht dorthin, wo man tippt, der nächste wieder ganz hinaus', () => {
    const ort = { x: 300, y: 190 }, da = zurWelt(ganz(PLAN), PLAN, k, ort), drin = doppeltipp(ganz(PLAN), PLAN, k, ort), dort = zurWelt(drin, PLAN, k, ort);
    expect(drin.zoom).toBeCloseTo(ZOOM.doppelt, 6);
    expect([dort.x, dort.z]).toEqual([expect.closeTo(da.x, 6), expect.closeTo(da.z, 6)]);
    expect(doppeltipp(drin, PLAN, k, ort)).toEqual(ganz(PLAN));
  });
  it('unterwegs bleibt der Punkt liegen, um den gezoomt wird, und am Ende steht genau das Ziel', () => {
    const ort = { x: 300, y: 190 }, von = ganz(PLAN), nach = doppeltipp(von, PLAN, k, ort), da = zurWelt(von, PLAN, k, ort);
    let zuletzt = 0;
    for (const f of [0, 0.2, 0.5, 0.9]) {
      const b = zwischen(von, nach, f), dort = zurWelt(b, PLAN, k, ort);
      expect([dort.x, dort.z]).toEqual([expect.closeTo(da.x, 6), expect.closeTo(da.z, 6)]);
      expect(b.zoom).toBeGreaterThan(zuletzt);
      zuletzt = b.zoom;
    }
    expect(zwischen(von, nach, 1)).toEqual(nach);
    expect(zwischen(DRIN, { ...DRIN, x: 40 }, 0.5).x).toBeGreaterThan(30);
  });
  it('Mausrad: hinauf heißt näher, Kneifen auf dem Trackpad wirkt stärker, und kein Ruck springt', () => {
    const rad = (deltaY: number, deltaMode = 0, ctrlKey = false): number => radfaktor({ deltaY, deltaMode, ctrlKey });
    expect(rad(-100)).toBeGreaterThan(1.2); expect(rad(-100) * rad(100)).toBeCloseTo(1, 6);
    expect(rad(-5, 0, true)).toBeGreaterThan(rad(-5)); expect(rad(-3, 1)).toBeGreaterThan(1.2); expect(rad(-1e5)).toBeLessThan(2.5);
  });
});

describe('Der Schwung', () => {
  it('kommt nur, wenn der Finger beim Loslassen noch lief', () => {
    const spur = [0, 0.02, 0.04, 0.06].map((um) => ({ x: um * 800, y: 0, um }));
    expect(schwungAus(spur, 0.07)!.x).toBeCloseTo(800, 3);
    expect([schwungAus(spur, 0.4), schwungAus(spur.map((p) => ({ ...p, x: p.um * 40 })), 0.07), schwungAus([], 1), schwungAus(spur.slice(0, 1), 0.01)]).toEqual([null, null, null, null]);
  });
  it('läuft aus, und zwar gleich weit, ob das Handy schnell oder langsam zeichnet', () => {
    const weit = (dt: number): number => { let s: { x: number; y: number } | null = { x: 900, y: 0 }, x = 0, n = 0; while (s && n++ < 1e4) { const g = gleite(s, dt); x += g.weg.x; s = g.schwung; } expect(s).toBeNull(); return x; };
    expect(weit(1 / 120)).toBeGreaterThan(120);
    expect(Math.abs(weit(1 / 120) - weit(1 / 30))).toBeLessThan(4);
  });
});

describe('Die Zeichen', () => {
  it('wachsen beim Hineinzoomen nur ein wenig mit', () => {
    for (const k of KAESTEN) {
      const je = massstab(PLAN, k), gross = (zoom: number): number => zeichenmass(zoom, je) * je * zoom;
      expect(gross(ZOOM.bis) / gross(1)).toBeGreaterThan(1.2); expect(gross(ZOOM.bis) / gross(1)).toBeLessThan(2);
    }
  });
  it('stehen hineingezoomt so frei, dass jedes mit einem Tipp zu treffen ist, das nicht ganz auf einem anderen liegt', () => {
    const dinge = kartendinge(null), mass = zeichenmass(ZOOM.bis, massstab(PLAN, KAESTEN[1]!));
    for (const d of dinge) expect(angetippt(dinge, { x: d.x + 0.1, z: d.z }, null, mass)).toBe(d.id);
    // Daneben ist daneben, und zwar früher als auf dem ganzen Plan.
    const tor = dinge.find((d) => d.sorte === 'tor')!, neben = { x: tor.x, z: tor.z - TIPPNAH * 0.8 };
    expect([angetippt([tor], neben, null), angetippt([tor], neben, null, mass)]).toEqual([tor.id, null]);
  });
});
