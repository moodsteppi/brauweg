// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { HANDSTART, INNEN, TISCH } from '@brauweg/schuhkarton-kern/jagd/arena';

import { Alienkamera, BILDBREITE, freierWeg, Menschkamera, richtungAus, stickZuWelt, strahlAufArena, type Figurenlage, type Kameralage } from './kamera';

const DT = 1 / 60;
const lage = (m: Partial<Figurenlage> = {}): Figurenlage => ({ x: 9, y: 0, z: 7.5, winkel: 0, tempo: 0, amBoden: true, klettert: false, wand: null, ...m });
const laufe = (k: Menschkamera, s: number, f: (t: number) => Partial<Figurenlage>) => {
  let b = k.bild(0, lage(f(0)));
  for (let t = 0; t < s; t += DT) b = k.bild(DT, lage(f(t)));
  return b;
};

describe('Stick und Welt', () => {
  it('vorn ist, wohin die Kamera schaut, und rechts bleibt rechts', () => {
    expect(stickZuWelt(0, 1, 0)).toEqual({ x: 0, z: 1 });
    // Wer nach +z schaut, hat +x links von sich.
    expect(stickZuWelt(1, 0, 0).x).toBeCloseTo(-1);
    const p = stickZuWelt(0, 1, Math.PI / 2);
    expect(p.x).toBeCloseTo(1);
    expect(Math.hypot(...Object.values(stickZuWelt(1, 1, 0.7)))).toBeCloseTo(1);
  });
});

describe('Kamera des Menschen', () => {
  it('steht schräg hinter der Figur und schaut sie an', () => {
    const b = laufe(new Menschkamera(), 1, () => ({}));
    expect(b.ort.z).toBeLessThan(7.5 - 2);
    expect(b.ort.y).toBeGreaterThan(1.15);
    const r = richtungAus(b.gier, b.neigung), l = Math.hypot(9 - b.ort.x, 1.15 - b.ort.y, 7.5 - b.ort.z);
    expect(Math.hypot(b.ort.x + r.x * l - 9, b.ort.y + r.y * l - 1.15, b.ort.z + r.z * l - 7.5)).toBeLessThan(0.05);
  });

  it('bleibt nach dem Wischen, wo man sie hinstellt, und schwenkt erst dann beim Laufen nach', () => {
    const k = new Menschkamera();
    k.drehe(-150, 0);
    const gier = k.gier;
    expect(gier).toBeGreaterThan(0.8);
    laufe(k, 0.8, () => ({ tempo: 5, winkel: 0 }));
    expect(k.gier).toBeCloseTo(gier, 5);
    laufe(k, 4, () => ({ tempo: 5, winkel: 0 }));
    expect(Math.abs(k.gier)).toBeLessThan(0.2);
  });

  it('dreht sich nicht mit, wenn man auf sie zuläuft', () => {
    const k = new Menschkamera();
    laufe(k, 4, () => ({ tempo: 5, winkel: Math.PI }));
    expect(Math.abs(k.gier)).toBeLessThan(0.01);
  });

  it('geht in keiner Ecke und Richtung durch Wand oder Boden', () => {
    for (const [x, z] of [[0.3, 0.3], [23.7, 0.3], [12, 0.3], [0.3, 11.7], [23.7, 11.7]] as const) for (let w = 0; w < 6.3; w += 0.4) for (const kipp of [-400, 0, 400]) {
      const k = new Menschkamera();
      k.gier = w;
      k.drehe(0, kipp);
      const b = laufe(k, 0.4, () => ({ x, z }));
      expect(b.ort.x).toBeGreaterThan(INNEN.x0 + 0.25);
      expect(b.ort.x).toBeLessThan(INNEN.x1 - 0.25);
      expect(b.ort.z).toBeGreaterThan(INNEN.z0 + 0.25);
      expect(b.ort.y).toBeGreaterThan(0.25);
    }
  });

  /** Punkt im Bild: -1 bis 1 in beiden Richtungen, wenn er zu sehen ist. */
  const imBild = (b: Kameralage, seiten: number, p: { x: number; y: number; z: number }): { x: number; y: number; vorn: boolean } => {
    const r = richtungAus(b.gier, b.neigung), d = { x: p.x - b.ort.x, y: p.y - b.ort.y, z: p.z - b.ort.z }, s = Math.sin(b.neigung);
    const tief = d.x * r.x + d.y * r.y + d.z * r.z, h = Math.tan((b.oeffnung * Math.PI) / 360) * tief;
    const quer = -d.x * Math.cos(b.gier) + d.z * Math.sin(b.gier), auf = d.x * Math.sin(b.gier) * s + d.y * Math.cos(b.neigung) + d.z * Math.cos(b.gier) * s;
    return { x: quer / h / seiten, y: auf / h, vorn: tief > 0.12 };
  };

  it.each([
    ['Ecke', 0.3, 0.3, Math.PI / 4], ['andere Ecke', 23.7, 0.3, -Math.PI / 4], ['Ecke, Blick an der Wand entlang', 0.3, 0.3, 0],
    ['Rückwand', 12, 0.3, 0], ['Seitenwand', 0.3, 6, Math.PI / 2], ['andere Seitenwand', 23.7, 6, -Math.PI / 2],
  ])('mit dem Rücken zur Wand sieht man Figur und Weg nach vorn: %s', (_, x, z, gier) => {
    for (const seiten of [844 / 390, 1400 / 900]) {
      const k = new Menschkamera();
      k.neu(gier);
      const b = laufe(k, 2, () => ({ x, z, winkel: gier }));
      // Von der Seite und nicht senkrecht auf die Haare.
      expect(b.neigung).toBeLessThan(0.6);
      expect(b.figurZeigen).toBe(true);
      const vor = (m: number) => ({ x: x + Math.sin(gier) * m, y: 0, z: z + Math.cos(gier) * m });
      for (const p of [{ x, y: 1.1, z }, { x, y: 0.1, z }, vor(1), vor(2)]) {
        const q = imBild(b, seiten, p);
        expect(q.vorn).toBe(true);
        expect(Math.max(Math.abs(q.x), Math.abs(q.y))).toBeLessThan(1);
      }
      // Rechts außen liegen die Knöpfe; dahinter wäre die Figur wieder weg.
      expect(imBild(b, seiten, { x, y: 0.6, z }).x).toBeLessThan(0.3);
      expect(Math.min(b.ort.x - INNEN.x0, INNEN.x1 - b.ort.x, b.ort.z - INNEN.z0)).toBeGreaterThan(0.25);
    }
  });

  it('mit gehaltenem Stick kommt man aus der Ecke heraus und läuft nicht im Kreis', () => {
    for (const [ex, ez, gier] of [[0.3, 0.3, Math.PI / 4], [23.7, 0.3, -Math.PI / 4], [0.3, 0.3, 0], [23.7, 0.3, 0], [12, 0.3, 0]] as const) {
      const k = new Menschkamera();
      k.neu(gier);
      const f: { x: number; z: number } = { x: ex, z: ez };
      laufe(k, 1, () => ({ ...f, winkel: gier }));
      let gedreht = 0, alt = k.blickgier;
      for (let t = 0; t < 1.5; t += DT) {
        const w = stickZuWelt(0, 1, k.blickgier);
        f.x = Math.min(23.7, Math.max(0.3, f.x + w.x * 5 * DT)); f.z = Math.max(0.3, f.z + w.z * 5 * DT);
        k.bild(DT, lage({ ...f, winkel: Math.atan2(w.x, w.z), tempo: 5 }));
        gedreht += Math.abs(Math.atan2(Math.sin(k.blickgier - alt), Math.cos(k.blickgier - alt))); alt = k.blickgier;
      }
      expect(Math.hypot(f.x - ex, f.z - ez)).toBeGreaterThan(2.5);
      expect(gedreht).toBeLessThan(Math.PI);
    }
  });

  it('wo Platz ist und beim Klettern weicht sie nicht aus', () => {
    const k = new Menschkamera();
    for (const z of [2, 5, 9]) { const b = laufe(k, 1, () => ({ z })); expect([b.gier, b.ort.x, b.oeffnung]).toEqual([0, 9, 62]); }
    k.neu(Math.PI);
    expect(laufe(k, 2, () => ({ x: 9, y: 1, z: 11.9, amBoden: false, klettert: true, wand: Math.PI })).gier).toBeCloseTo(Math.PI, 1);
  });

  it('pendelt in der Ecke nicht, wenn man sich dreht, und springt nie', () => {
    const k = new Menschkamera();
    let vorher = laufe(k, 1, () => ({ x: 0.3, z: 0.3 })).gier, wechsel = 0, richtung = 0;
    for (let i = 0; i < 400; i++) {
      k.drehe(-3, 0);
      const b = k.bild(DT, lage({ x: 0.3, z: 0.3 })), d = Math.atan2(Math.sin(b.gier - vorher), Math.cos(b.gier - vorher));
      expect(Math.abs(d)).toBeLessThan(0.2);
      if (Math.abs(d) > 0.002 && Math.sign(d) !== richtung) { richtung = Math.sign(d); wechsel++; }
      vorher = b.gier;
    }
    expect(wechsel).toBeLessThan(5);
  });

  it('zeigt beim Klettern nach oben und dreht sich zur Wand', () => {
    const k = new Menschkamera();
    const b = laufe(k, 3, (t) => ({ x: 5, y: Math.min(1.5, t), amBoden: false, klettert: true, wand: -Math.PI / 2 }));
    expect(b.neigung).toBeLessThan(-0.2);
    expect(b.gier).toBeCloseTo(-Math.PI / 2, 1);
  });

  it('ein Sprung kommt im Bild gedämpft an', () => {
    const k = new Menschkamera(), ruhig = laufe(k, 1, () => ({})).ort.y;
    let hoch = 0;
    laufe(k, 0.5, (t) => { const y = Math.max(0, 6 * t - 12 * t * t); hoch = Math.max(hoch, k.bild(0, lage({ y, amBoden: false })).ort.y); return { y, amBoden: false }; });
    // Die Figur steigt 0,75 m.
    expect(hoch - ruhig).toBeLessThan(0.68);
  });

  it('nach vorn endet der Weg erst am Tisch', () => {
    const vor = freierWeg({ x: 12, y: 1, z: 11 }, { x: 0, y: 0, z: 1 }, 50);
    expect(11 + vor).toBeGreaterThan(INNEN.z1 + 2);
    expect(11 + vor).toBeLessThan(TISCH.z1);
  });
});

describe('Kamera des Alien', () => {
  const seiten = 844 / 390;
  /** Linker und rechter Bildrand auf der Höhe, auf die sie schaut. */
  const breite = (b: Kameralage): number => { const d = (b.ort.y - 2.2) / Math.sin(b.neigung); return 2 * d * Math.tan((b.oeffnung * Math.PI) / 360) * seiten; };
  const lasse = (k: Alienkamera, s: number, hand: { x: number; z: number }) => { let b = k.bild(0, hand, seiten); for (let t = 0; t < s; t += DT) b = k.bild(DT, hand, seiten); return b; };

  it(`zeigt nah rund ${BILDBREITE} m und folgt der Hand, aber nicht jedem Zucken`, () => {
    const k = new Alienkamera(), a = lasse(k, 1, { x: 12, z: 6 });
    expect(breite(a)).toBeCloseTo(BILDBREITE, 1);
    expect(lasse(k, 1, { x: 13, z: 6 }).ort.x).toBeCloseTo(a.ort.x, 3);
    expect(lasse(k, 2, { x: 18, z: 6 }).ort.x).toBeGreaterThan(a.ort.x + 1.5);
  });

  it('hält am Rand der Arena an', () => {
    const k = new Alienkamera();
    for (const [x, z] of [[-11, -8], [35, -8], [-11, 24], [35, 24]] as const) {
      const b = lasse(k, 4, { x, z });
      expect(b.ort.x - BILDBREITE / 2).toBeGreaterThan(INNEN.x0 - 1);
      expect(b.ort.x + BILDBREITE / 2).toBeLessThan(INNEN.x1 + 1);
    }
  });

  it('die Übersicht zeigt alle vier Ecken', () => {
    const k = new Alienkamera();
    k.uebersicht = true;
    for (const s of [844 / 390, 1400 / 900]) {
      let b = k.bild(0, { x: 3, z: 3 }, s);
      for (let i = 0; i < 180; i++) b = k.bild(DT, { x: 3, z: 3 }, s);
      const h = Math.tan((b.oeffnung * Math.PI) / 360), sn = Math.sin(b.neigung), c = Math.cos(b.neigung);
      for (const [x, y, z] of [[0, 0, 12], [24, 0, 12], [0, 7.5, 0], [24, 7.5, 0]] as const) {
        const dx = x - b.ort.x, dy = y - b.ort.y, dz = z - b.ort.z, tief = -dy * sn - dz * c;
        expect(Math.abs(dx / tief)).toBeLessThan(h * s);
        expect(Math.abs((dy * c - dz * sn) / tief)).toBeLessThan(h);
      }
    }
  });

  it('steht nach der Rückkehr, wo sie war, bis die Hand wieder in ihr Bild kommt', () => {
    const k = new Alienkamera(), vorher = lasse(k, 3, { x: 5, z: 4 }).ort;
    k.halte();
    expect(lasse(k, 3, HANDSTART).ort).toEqual(vorher);
    lasse(k, 0.1, { x: 5, z: 4 });
    expect(lasse(k, 3, { x: 19, z: 4 }).ort.x).toBeGreaterThan(vorher.x + 3);
  });
});

describe('Sehstrahl auf die Arena', () => {
  /** Etwa dort steht die Kamera nah über der Mitte. */
  const von = { x: 12, y: 17, z: 15.9 };
  const nach = (x: number, y: number, z: number) => { const l = Math.hypot(x - von.x, y - von.y, z - von.z); return strahlAufArena(von, { x: (x - von.x) / l, y: (y - von.y) / l, z: (z - von.z) / l }); };
  it('trifft die Plattform und nicht den Boden dahinter', () => {
    const p = nach(12, 2.5, 6)!;
    expect(p.x).toBeCloseTo(12);
    expect(p.z).toBeCloseTo(6);
  });
  it('trifft den Sims vorn, auf dem man stehen kann', () => {
    expect(nach(12, 7.5, 11.7)!.z).toBeCloseTo(11.7);
  });
  it('trifft den Boden und bleibt auf dem Tisch; in den Himmel gibt es nichts', () => {
    const p = nach(10, 0, 10)!;
    expect([p.x, p.z].map((w) => +w.toFixed(3))).toEqual([10, 10]);
    expect(nach(500, 0, -900)).toEqual({ x: TISCH.x1, z: TISCH.z0 });
    expect(strahlAufArena(von, { x: 0, y: 0.1, z: -1 })).toBeNull();
  });
});
