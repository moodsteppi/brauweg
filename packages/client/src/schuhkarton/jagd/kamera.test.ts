// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { DINGE, HANDSTART, INNEN, MOEBEL, TISCH, WAENDE, festmacher } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { DT as TAKT } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { DingStand } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Alienkamera, bildbreite, hoeheUnter, hochkant, kurz, Menschkamera, richtungAus, stickZuWelt, strahlAufArena, zeigeflaechen, type Figurenlage, type Kameralage } from './kamera';

const DT = 1 / 60;
/** Alles steht, wo es am Anfang der Runde steht. */
const DA: readonly DingStand[] = DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', seit: 0, von: { x: d.x, z: d.z } }));
/** So weit dreht ein Bildpunkt den Blick. */
const JE_PX = 0.0058;
const QUER = 844 / 390, HOCHKANT = 390 / 844;
/** Handys quer und hochkant, ein kleines, ein Tablet, ein Rechner. */
const GERAETE: readonly (readonly [string, number])[] = [['quer', QUER], ['hochkant', HOCHKANT], ['klein hochkant', 320 / 568], ['Tablet', 768 / 1024], ['Rechner', 1400 / 900]];

const lage = (m: Partial<Figurenlage> = {}): Figurenlage => ({ x: 8, y: 0, z: 14, winkel: 0, tempo: 0, ...m });
const laufe = (k: Menschkamera, s: number, f: (t: number) => Partial<Figurenlage>, seiten = QUER) => {
  let b = k.bild(0, lage(f(0)), seiten);
  for (let t = 0; t < s; t += DT) b = k.bild(DT, lage(f(t)), seiten);
  return b;
};
/** Punkt im Bild: -1 bis 1 in beiden Richtungen, wenn er zu sehen ist. */
const imBild = (b: Kameralage, seiten: number, p: { x: number; y: number; z: number }): { x: number; y: number; vorn: boolean } => {
  const r = richtungAus(b.gier, b.neigung), d = { x: p.x - b.ort.x, y: p.y - b.ort.y, z: p.z - b.ort.z }, s = Math.sin(b.neigung);
  const tief = d.x * r.x + d.y * r.y + d.z * r.z, h = Math.tan((b.oeffnung * Math.PI) / 360) * tief;
  const quer = -d.x * Math.cos(b.gier) + d.z * Math.sin(b.gier), auf = d.x * Math.sin(b.gier) * s + d.y * Math.cos(b.neigung) + d.z * Math.cos(b.gier) * s;
  return { x: quer / h / seiten, y: auf / h, vorn: tief > 0.12 };
};
const weit = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('Stick und Welt', () => {
  it('vorn ist, wohin die Kamera schaut, und rechts bleibt rechts', () => {
    expect(stickZuWelt(0, 1, 0)).toEqual({ x: 0, z: 1 });
    // Wer nach +z schaut, hat +x links von sich.
    expect(stickZuWelt(1, 0, 0).x).toBeCloseTo(-1);
    expect(stickZuWelt(0, 1, Math.PI / 2).x).toBeCloseTo(1);
    expect(Math.hypot(...Object.values(stickZuWelt(1, 1, 0.7)))).toBeCloseTo(1);
  });
});

describe('Kamera des Menschen', () => {
  it.each(GERAETE)('zeigt Figur und Weg nach vorn, wohin man auch schaut: %s', (_, seiten) => {
    for (let gier = -3; gier < 3.1; gier += 0.5) {
      const k = new Menschkamera();
      k.neu(gier);
      const b = laufe(k, 1, () => ({ winkel: gier }), seiten), vor = (m: number) => ({ x: 8 + Math.sin(gier) * m, y: 0, z: 14 + Math.cos(gier) * m });
      expect(b.figurZeigen).toBe(true);
      // Schräg von hinten oben: weder waagerecht noch senkrecht auf die Haare.
      expect(b.neigung).toBeGreaterThan(0.35);
      expect(b.neigung).toBeLessThan(0.8);
      for (const p of [{ x: 8, y: 1.1, z: 14 }, vor(0), vor(2), vor(5)]) {
        const q = imBild(b, seiten, p);
        expect(q.vorn).toBe(true);
        expect(Math.max(Math.abs(q.x), Math.abs(q.y))).toBeLessThan(1);
      }
      // Unten liegen Daumen und Knöpfe; dort darf sie nicht stehen.
      const fuss = imBild(b, seiten, vor(0));
      expect(Math.abs(fuss.x)).toBeLessThan(0.05);
      expect(fuss.y).toBeGreaterThan(-0.6);
    }
  });

  it('beim Drehen des Handys und beim Ziehen eines Fensters gleitet das Bild, statt zu springen', () => {
    let war: Kameralage | null = null;
    for (let seiten = 0.4; seiten < 2.4; seiten += 0.01) {
      const b = new Menschkamera().bild(0, lage(), seiten);
      if (war) { expect(weit(b.ort, war.ort)).toBeLessThan(0.06); expect(Math.abs(b.oeffnung - war.oeffnung)).toBeLessThan(2); }
      war = b;
    }
    expect([hochkant(QUER), hochkant(HOCHKANT)]).toEqual([0, 1]);
  });

  it('bleibt nach dem Wischen, wo man sie hinstellt, und schwenkt erst dann beim Laufen nach', () => {
    const k = new Menschkamera();
    k.drehe(-150, 0);
    const gier = k.gier;
    expect(gier).toBeGreaterThan(0.8);
    laufe(k, 0.8, () => ({ tempo: 4, winkel: 0 }));
    expect(k.gier).toBeCloseTo(gier, 5);
    laufe(k, 5, () => ({ tempo: 4, winkel: 0 }));
    expect(Math.abs(k.gier)).toBeLessThan(0.2);
  });

  it('dreht sich nicht mit, wenn man auf sie zuläuft', () => {
    const k = new Menschkamera();
    laufe(k, 4, () => ({ tempo: 4, winkel: Math.PI }));
    expect(Math.abs(k.gier)).toBeLessThan(0.01);
  });

  it.each([-1, 1, -10, 10, 40])('folgt dem Finger genau, ohne Nachlauf und ohne Rest: %i Punkte je Bild', (px) => {
    const k = new Menschkamera();
    let war = laufe(k, 1, () => ({}));
    for (let i = 0; i < 1090 / Math.abs(px); i++) {
      k.drehe(px, 0);
      const b = k.bild(DT, lage(), QUER);
      expect(kurz(b.gier - war.gier)).toBeCloseTo(-px * JE_PX, 6);
      expect(b.neigung).toBeCloseTo(war.neigung, 6);
      war = b;
    }
    for (let i = 0; i < 180; i++) expect(weit(k.bild(DT, lage(), QUER).ort, war.ort)).toBeLessThan(1e-9);
  });

  it.each([-6, 6])('senkrecht sammelt sich am Anschlag nichts an: %i Punkte je Bild', (dy) => {
    const k = new Menschkamera(), wische = (px: number): number => { k.drehe(0, px); return k.bild(DT, lage(), QUER).neigung; };
    let b = 0;
    for (let i = 0; i < 100; i++) b = wische(dy);
    // Zurück wirkt der erste Punkt sofort; man muss nicht erst abwischen, was über den Anschlag hinausging.
    expect(wische(-dy) - b).toBeCloseTo(-dy * JE_PX, 3);
  });

  it('steht nie unter den Dielen, auch nicht im Kriechgang und beim Blick hinauf', () => {
    for (const y of [-0.9, 0, 1.5]) for (const kipp of [-400, 0, 400]) for (const [, seiten] of GERAETE) {
      const k = new Menschkamera();
      k.drehe(0, kipp);
      expect(laufe(k, 1, () => ({ y }), seiten).ort.y).toBeGreaterThan(0.4);
    }
  });

  it('im Kriechgang bleibt die Figur im Bild, obwohl sie unter dem Boden ist', () => {
    for (const [, seiten] of GERAETE) {
      const b = laufe(new Menschkamera(), 1, () => ({ y: -0.9 }), seiten), q = imBild(b, seiten, { x: 8, y: -0.5, z: 14 });
      expect(Math.max(Math.abs(q.x), Math.abs(q.y))).toBeLessThan(0.8);
    }
  });

  it('ein Sprung kommt im Bild gedämpft an', () => {
    const k = new Menschkamera(), ruhig = laufe(k, 1, () => ({})).ort.y;
    let hoch = 0;
    for (let t = 0; t < 0.5; t += DT) hoch = Math.max(hoch, k.bild(DT, lage({ y: Math.max(0, 6 * t - 12 * t * t) }), QUER).ort.y);
    // Die Figur steigt 0,75 m.
    expect(hoch - ruhig).toBeGreaterThan(0.2);
    expect(hoch - ruhig).toBeLessThan(0.65);
  });

  it('gleitet hinterher; nur wer plötzlich woanders steht, bekommt sofort das neue Bild', () => {
    const k = new Menschkamera(), a = laufe(k, 1, () => ({})).ort;
    const nah = k.bild(DT, lage({ x: 10 }), QUER).ort;
    expect(nah.x - a.x).toBeGreaterThan(0.1);
    expect(nah.x - a.x).toBeLessThan(1);
    expect(k.bild(DT, lage({ x: 22, z: 5 }), QUER).ort.x).toBeCloseTo(22, 5);
  });

  const FEST = festmacher()(DA);
  /** Hält den Stick und läuft nach den echten Regeln, mit Wänden und Möbeln. */
  it.each([['nach vorn', 0], ['schräg rechts', Math.PI / 4], ['schräg links', -Math.PI / 4]])('mit gehaltenem Stick kommt man voran und dreht sich nicht im Kreis: %s', (_, stick) => {
    for (const [x, z] of [[2, 25.4], [16, 16], [36, 11], [8, 9.4]] as const) for (let gier = -3; gier < 3.1; gier += 0.75) {
      const k = new Menschkamera();
      k.neu(gier);
      let f = neueLauffigur({ x, y: 0, z }, gier), gedreht = 0, war = gier, rest = 0;
      for (let t = 0; t < 4; t += DT) {
        for (rest += DT; rest >= TAKT; rest -= TAKT) f = menschSchritt(f, { ...stickZuWelt(Math.sin(stick), Math.cos(stick), k.gier), springen: false }, TAKT, FEST).figur;
        const b = k.bild(DT, lage({ x: f.x, y: f.y, z: f.z, winkel: f.winkel, tempo: f.tempo }), QUER);
        gedreht += kurz(b.gier - war); war = b.gier;
      }
      // Schräg gehalten zieht das Bild nach, bis man geradeaus läuft: ein Bogen, nie eine ganze Runde.
      expect(Math.abs(gedreht), `x ${x}, z ${z}, Blick ${gier}`).toBeLessThan(Math.PI * 1.1);
    }
  });
});

describe('Kamera des Alien', () => {
  const lasse = (k: Alienkamera, s: number, hand: { x: number; z: number }, seiten = QUER) => { let b = k.bild(0, hand, seiten); for (let t = 0; t < s; t += DT) b = k.bild(DT, hand, seiten); return b; };

  it('sagt, ob sie noch fährt: unterwegs ja, am Ziel und an der Hauswand nein', () => {
    const k = new Alienkamera(), seiten = QUER;
    lasse(k, 3, { x: 20, z: 14 }, seiten);
    expect(k.faehrt).toBe(false);
    k.bild(1 / 60, { x: 30, z: 14 }, seiten);
    expect(k.faehrt).toBe(true);
    lasse(k, 4, { x: 60, z: 14 }, seiten);
    expect(k.faehrt).toBe(false);
  });
  it('hochkant zeigt sie weniger, damit die Figuren groß genug bleiben', () => {
    expect(bildbreite(QUER)).toBeCloseTo(18, 0);
    expect(bildbreite(HOCHKANT)).toBeLessThan(12);
  });

  it.each(GERAETE)('hat die Hand überall im Bild und folgt ihr, aber nicht jedem Zucken: %s', (_, seiten) => {
    const k = new Alienkamera();
    for (const [x, z] of [[1, 1], [47, 1], [1, 29], [47, 29], [21, 15], [HANDSTART.x, HANDSTART.z]] as const) {
      const b = lasse(k, 4, { x, z }, seiten), q = imBild(b, seiten, { x, y: 0.8, z });
      expect(Math.max(Math.abs(q.x), Math.abs(q.y)), `Hand bei ${x}/${z}`).toBeLessThan(0.95);
    }
    const a = lasse(k, 3, { x: 22, z: 15 }, seiten).ort;
    // Sie kam von links und hat das Bild gerade noch mitgezogen; ein Stück zurück bewegt es nicht.
    expect(lasse(k, 1, { x: 21.4, z: 15 }, seiten).ort.x).toBeCloseTo(a.x, 2);
    expect(lasse(k, 3, { x: 32, z: 15 }, seiten).ort.x).toBeGreaterThan(a.x + 1.5);
  });

  it.each(GERAETE)('hält am Rand des Hauses an: %s', (_, seiten) => {
    const k = new Alienkamera(), halb = bildbreite(seiten) / 2;
    for (const [x, z] of [[TISCH.x0, TISCH.z0], [TISCH.x1, TISCH.z0], [TISCH.x0, TISCH.z1], [TISCH.x1, TISCH.z1]] as const) {
      const b = lasse(k, 4, { x, z }, seiten);
      expect(b.ort.x - halb).toBeGreaterThan(INNEN.x0 - 1);
      expect(b.ort.x + halb).toBeLessThan(INNEN.x1 + 1);
    }
  });

  it.each(GERAETE)('die Übersicht zeigt alle Ecken des Hauses: %s', (_, seiten) => {
    const k = new Alienkamera();
    k.uebersicht = true;
    const b = lasse(k, 3, { x: 3, z: 3 }, seiten);
    for (const [x, y, z] of [[INNEN.x0, 0, INNEN.z1], [INNEN.x1, 0, INNEN.z1], [INNEN.x0, 1.2, INNEN.z0], [INNEN.x1, 1.2, INNEN.z0]] as const) {
      const q = imBild(b, seiten, { x, y, z });
      expect(Math.max(Math.abs(q.x), Math.abs(q.y)), `${x}/${z}`).toBeLessThan(0.99);
    }
  });

  it('steht nach der Rückkehr, wo sie war, bis die Hand wieder in ihr Bild kommt', () => {
    const k = new Alienkamera(), vorher = lasse(k, 3, { x: 25, z: 4 }).ort;
    k.halte();
    expect(lasse(k, 3, HANDSTART).ort).toEqual(vorher);
    lasse(k, 0.1, { x: 25, z: 4 });
    expect(lasse(k, 3, { x: 8, z: 4 }).ort.x).toBeLessThan(vorher.x - 3);
  });
});

describe('Sehstrahl ins Haus', () => {
  const oben = zeigeflaechen(), OBEN = oben(DA), tisch = DINGE.find((d) => d.art === 'tisch' && d.x > 20 && d.z > 10)!;
  const von = new Alienkamera().bild(0, tisch, QUER).ort;
  const nach = (x: number, y: number, z: number, flaechen = OBEN) => { const l = weit({ x, y, z }, von); return strahlAufArena(von, { x: (x - von.x) / l, y: (y - von.y) / l, z: (z - von.z) / l }, flaechen); };

  it('trifft die Tischplatte und nicht den Boden dahinter', () => {
    const p = nach(tisch.x + 0.4, 1.5, tisch.z + 0.3)!;
    expect(p.x).toBeCloseTo(tisch.x + 0.4);
    expect(p.z).toBeCloseTo(tisch.z + 0.3);
  });
  it('hängt der Tisch in der Hand oder steht er woanders, zeigt man auf den Boden', () => {
    const y = hoeheUnter(tisch, OBEN);
    expect(y).toBeCloseTo(1.5);
    expect(hoeheUnter(tisch, oben(DA.map((d) => (d.nr === tisch.nr ? { ...d, lage: 'gehoben' } : d))))).toBe(0);
    expect(hoeheUnter(tisch, oben(DA.map((d) => (d.nr === tisch.nr ? { ...d, x: d.x + 6 } : d))))).toBe(0);
  });
  it('trifft jedes Möbel, jeden Tisch und jeden Busch oben, wo man es sieht', () => {
    expect(OBEN.length).toBeGreaterThan(MOEBEL.length + DINGE.length);
    for (const f of OBEN) {
      if (f.y <= 0) continue;
      const k = new Alienkamera().bild(0, f, QUER).ort, l = weit({ x: f.x, y: f.y, z: f.z }, k);
      const p = strahlAufArena(k, { x: (f.x - k.x) / l, y: (f.y - k.y) / l, z: (f.z - k.z) / l }, OBEN)!;
      expect(Math.hypot(p.x - f.x, p.z - f.z), f.id).toBeLessThan(0.6);
    }
  });
  it('Wände sind für das Alien abgeschnitten: Darauf liegt keine Hand, und dahinter zeigt man auf den Boden', () => {
    for (const w of WAENDE) expect(hoeheUnter(w, OBEN), w.id).toBeLessThan(w.y);
  });
  it('trifft den Boden und bleibt auf dem Tisch; in den Himmel gibt es nichts', () => {
    const p = nach(21, 0, 15.6)!;
    expect([p.x, p.z].map((w) => +w.toFixed(3))).toEqual([21, 15.6]);
    expect(nach(900, 0, -900)).toEqual({ x: TISCH.x1, z: TISCH.z0 });
    expect(strahlAufArena(von, { x: 0, y: 0.1, z: -1 }, OBEN)).toBeNull();
  });
});
