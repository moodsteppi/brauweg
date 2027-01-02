// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { DINGE, DINGMASS, GRUND, HOCHPLATTEN, INNEN, KARTONSACHEN, KARTONWAENDE, KARTONWEGE, liegtUeber, MAUERN, MOEBEL, festmacher, RAUMSCHIFF, SCHRANK, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { winkelIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { aufsGelaende, GARAGE, GARAGENTIEFE, GARAGENTOR, INNEN as HAUS } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { GRUEN, GRUENHOCH } from '@brauweg/schuhkarton-kern/jagd/gruen';
import { ALIEN, DT as TAKT, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { DingStand, Hausstand } from '@brauweg/schuhkarton-kern/jagd/typen';

import { bodenhoehe, tiefe } from './ebene';
import { Alienkamera, ausDerFerne, bildbreite, hoeheUnter, hochkant, kurz, Menschkamera, richtungAus, sprungziel, stickZuWelt, strahlAufArena, Wackeln, zeigeflaechen, type Figurenlage, type Kameralage } from './kamera';

const DT = 1 / 60;
/** Alles steht, wo es am Anfang der Runde steht. */
const DA: readonly DingStand[] = DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', seit: 0, von: { x: d.x, z: d.z } }));
const HAUSSTAND: Hausstand = { dinge: DA };
/** So weit dreht ein Bildpunkt den Blick. */
const JE_PX = 0.0058;
const QUER = 844 / 390, HOCHKANT = 390 / 844;
/** Handys quer und hochkant, ein kleines, ein Tablet, ein Rechner. */
const GERAETE: readonly (readonly [string, number])[] = [['quer', QUER], ['hochkant', HOCHKANT], ['klein hochkant', 320 / 568], ['Tablet', 768 / 1024], ['Rechner', 1400 / 900]];

/** Mitten im Flur: Ringsum steht nichts, was die Kamera aufhielte. */
const lage = (m: Partial<Figurenlage> = {}): Figurenlage => ({ x: 47, y: 0, z: 14, winkel: 0, tempo: 0, ...m });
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

describe('Sprungblick im Schuhkarton', () => {
  const auf = (i: number, h = 0): Figurenlage => lage({ x: KARTONSACHEN[i]!.x, y: KARTONSACHEN[i]!.y + h, z: KARTONSACHEN[i]!.z });
  const hinaus = (i: number) => KARTONWEGE.find((d) => liegtUeber(KARTONSACHEN[i]!, d.a.x, d.a.z))!;
  const letzter = KARTONWEGE.at(-1)!, gierZu = (f: Figurenlage, p: { x: number; z: number }): number => Math.atan2(p.x - f.x, p.z - f.z);
  /** So lange steht die Figur da, mit dem Blick, den die Szene ihr gäbe. */
  const stehe = (k: Menschkamera, s: number, f: Figurenlage, weg = letzter): Kameralage => { let b = k.bild(0, f, QUER, false, null, sprungziel(f, weg)); for (let t = 0; t < s; t += DT) b = k.bild(DT, f, QUER, false, null, sprungziel(f, weg)); return b; };

  it('auf jeder Sache ist die nächste das Ziel, auf der letzten der Weg hinaus, auf dem Boden keins', () => {
    for (const weg of KARTONWEGE) {
      const letzte = KARTONSACHEN.findIndex((m) => liegtUeber(m, weg.a.x, weg.a.z));
      expect(letzte).toBeGreaterThan(2);
      for (let i = 0; i < letzte; i++) expect(sprungziel(auf(i), weg)).toBe(KARTONSACHEN[i + 1]);
      expect(sprungziel(auf(letzte), weg)).toBe(weg.b);
      // Wer zu weit gesprungen ist, wird zurückgeschickt.
      if (KARTONSACHEN[letzte + 1]) expect(sprungziel(auf(letzte + 1), weg)).toBe(KARTONSACHEN[letzte]);
    }
    expect(sprungziel(auf(0, 0.6), letzter)).toBe('flug');
    expect(sprungziel(lage({ x: 25, y: 0, z: 34 }), letzter)).toBeNull(); expect(sprungziel(lage({ x: 25, y: 0.5, z: 34 }), letzter)).toBeNull();
    expect(sprungziel(lage({ x: 8, y: 3.2, z: 34 }), letzter)).toBeNull(); expect(sprungziel(auf(0), undefined)).toBeNull();
  });

  it.each(GERAETE)('auf dem Würfel ist die nächste Sache nach einer Sekunde mitten im Bild, wohin man vorher auch geschaut hat: %s', (_, seiten) => {
    for (let gier = -3; gier < 3.1; gier += 0.7) for (const i of [0, 1, 3]) {
      const k = new Menschkamera(), f = auf(i), ziel = KARTONSACHEN[i + 1]!; k.neu(gier); k.drehe(0, 90);
      let b = k.bild(0, f, seiten, false, null, ziel);
      for (let t = 0; t < 1.3; t += DT) b = k.bild(DT, f, seiten, false, null, ziel);
      expect(Math.abs(kurz(k.gier - gierZu(f, ziel)))).toBeLessThan(0.05);
      const q = imBild(b, seiten, ziel);
      expect(q.vorn).toBe(true); expect(Math.abs(q.x)).toBeLessThan(0.15); expect(Math.abs(q.y)).toBeLessThan(0.7);
    }
  });

  it('im Flug bleibt sie auf dem Ziel, und erst nach der Landung dreht sie um die Ecke, ohne zu reißen', () => {
    const k = new Menschkamera(); k.neu(0); stehe(k, 1.5, auf(0));
    const hin = k.gier, a = auf(0), b = auf(1); let war = hin;
    for (let s = 0; s <= 1; s += 0.025) { const f = lage({ x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s, y: 1 + 1.5 * Math.sin(Math.PI * s) + 0.7 * s, tempo: 5, winkel: 2 }); if (sprungziel(f, letzter) === 'flug') k.bild(DT, f, QUER, false, { x: 40, z: 40, kraft: 1 }, 'flug'); }
    expect(Math.abs(kurz(k.gier - hin))).toBeLessThan(0.02);
    for (let t = 0; t < 1.3; t += DT) { k.bild(DT, b, QUER, false, null, sprungziel(b, letzter)); expect(Math.abs(kurz(k.gier - war))).toBeLessThan(0.06); war = k.gier; }
    expect(Math.abs(kurz(k.gier - gierZu(b, KARTONSACHEN[2]!)))).toBeLessThan(0.05);
  });

  it('wer selbst wischt, behält den Blick, solange der Finger liegt, und danach noch einen Moment; auf dem Boden bleibt er, wie er ist', () => {
    const k = new Menschkamera(); k.neu(0); stehe(k, 1.5, auf(0));
    k.halte(true); k.drehe(200, 0); const mein = k.gier;
    stehe(k, 3, auf(0)); expect(k.gier).toBeCloseTo(mein, 3);
    k.halte(false); stehe(k, 0.8, auf(0)); expect(k.gier).toBeCloseTo(mein, 3);
    stehe(k, 2, auf(0)); expect(Math.abs(kurz(k.gier - gierZu(auf(0), KARTONSACHEN[1]!)))).toBeLessThan(0.05);
    const unten = new Menschkamera(); unten.neu(1); stehe(unten, 2, lage({ x: 25, z: 34 })); expect(unten.gier).toBe(1);
  });

  it('über dem Loch im Boden steht man schon richtig: Dort kreiselt nichts', () => {
    const i = KARTONSACHEN.findIndex((m) => KARTONWEGE.some((d) => d.art === 'bodenloch' && liegtUeber(m, d.a.x, d.a.z))), k = new Menschkamera(); k.neu(0.4);
    stehe(k, 2, auf(i), hinaus(i)); expect(k.gier).toBeCloseTo(0.4, 5);
  });
});

describe('Im Kleiderschrank', () => {
  it.each(GERAETE)('schaut sie über die Stapel hinweg in die Gänge, und draußen steht sie wieder wie immer: %s', (_, seiten) => {
    const k = new Menschkamera(), stehe = (irrt: boolean): Kameralage => { let b!: Kameralage; for (let t = 0; t < 2; t += DT) b = k.bild(DT, lage(), seiten, false, null, null, irrt); return b; };
    const vorher = stehe(false), darin = stehe(true), nachher = stehe(false);
    expect(darin.neigung).toBeGreaterThan(vorher.neigung + 0.3);
    // Hinter einer Wand, die 1,4 m vor der Figur steht, ist der Boden im nächsten Fach zu sehen.
    expect(1.9 / Math.tan(darin.neigung)).toBeLessThan(SCHRANK.fach);
    expect(darin.ort.y).toBeLessThan(8);
    for (const wert of ['neigung', 'oeffnung'] as const) expect(nachher[wert]).toBeCloseTo(vorher[wert], 2);
    expect(nachher.ort.y).toBeCloseTo(vorher.ort.y, 1);
  });
});

describe('Kamera des Menschen', () => {
  it.each(GERAETE)('zeigt Figur und Weg nach vorn, wohin man auch schaut: %s', (_, seiten) => {
    for (let gier = -3; gier < 3.1; gier += 0.5) {
      const k = new Menschkamera();
      k.neu(gier);
      const b = laufe(k, 1, () => ({ winkel: gier }), seiten), vor = (m: number) => ({ x: 47 + Math.sin(gier) * m, y: 0, z: 14 + Math.cos(gier) * m });
      expect(b.figurZeigen).toBe(true);
      // Schräg von hinten oben: weder waagerecht noch senkrecht auf die Haare.
      expect(b.neigung).toBeGreaterThan(0.3);
      expect(b.neigung).toBeLessThan(0.8);
      for (const p of [{ x: 47, y: 1.1, z: 14 }, vor(0), vor(2), vor(5)]) {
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

  it.each([-1, 1])('schaut beim Laufen gleich ein Stück dorthin, wohin es geht, und bleibt so stehen, wenn man anhält: %i', (seite) => {
    const k = new Menschkamera(), quer = { tempo: MENSCH.tempo, winkel: (seite * Math.PI) / 2 };
    laufe(k, 1, () => ({}));
    let war = k.bild(DT, lage(quer), QUER);
    // Der Stick dreht sich dabei nur so langsam mit wie immer; das Bild ist ihm voraus, und nie springt es.
    for (let t = 0; t < 0.6; t += DT) { const b = k.bild(DT, lage(quer), QUER); expect((b.gier - war.gier) * seite).toBeGreaterThan(0); expect(Math.abs(b.gier - war.gier)).toBeLessThan(0.03); war = b; }
    expect((war.gier - k.gier) * seite).toBeGreaterThan(0.1); expect((war.gier - k.gier) * seite).toBeLessThan(0.24);
    const steht = laufe(k, 1, () => ({})); expect(steht.gier).toBeCloseTo(war.gier, 6);
    // Auch wer den Finger auflegt, übernimmt das Bild, wie es ist.
    for (let t = 0; t < 0.5; t += DT) war = k.bild(DT, lage(quer), QUER);
    k.halte(true); expect(k.bild(DT, lage(quer), QUER).gier).toBeCloseTo(war.gier, 6);
  });
  it('dreht sich nicht mit, wenn man auf sie zuläuft', () => {
    const k = new Menschkamera();
    laufe(k, 4, () => ({ tempo: 4, winkel: Math.PI }));
    expect(Math.abs(k.gier)).toBeLessThan(0.01);
  });

  describe('das Alien in der Nähe', () => {
    const mit = (k: Menschkamera, s: number, fang: { x: number; z: number; kraft: number } | null, m: Partial<Figurenlage> = {}, seiten = QUER) => {
      let b = k.bild(0, lage(m), seiten, false, fang);
      for (let t = 0; t < s; t += DT) b = k.bild(DT, lage(m), seiten, false, fang);
      return b;
    };
    /** Rundum, zehn Meter weg. Die Figur steht bei 8/14 und schaut nach +z. */
    const bei = (w: number, kraft = 1) => ({ x: 47 + Math.sin(w) * 10, z: 14 + Math.cos(w) * 10, kraft });

    it.each([-3, -1.6, -0.6, 0.6, 1.6, 3])('wer steht, dessen Blick geht sacht zu ihm hin, auch ganz herum: %f', (w) => {
      const k = new Menschkamera(), eins = mit(k, 0.5, bei(w)).gier;
      expect(Math.sign(eins)).toBe(Math.sign(w));
      expect(Math.abs(eins)).toBeLessThan(0.6);
      expect(Math.abs(kurz(mit(k, 7, bei(w)).gier - w))).toBeLessThan(0.05);
    });
    it('je weiter weg, desto weniger, und ohne es gar nicht', () => {
      const nach = (kraft: number) => { const k = new Menschkamera(); return mit(k, 1, bei(1.5, kraft)).gier; };
      expect(nach(1)).toBeGreaterThan(nach(0.4) * 2); expect(nach(0)).toBe(0);
      expect(mit(new Menschkamera(), 1, null).gier).toBe(0);
    });
    it.each([-2.4, -1.5, 1.5, 2.4])('im Lauf schaut man nur zu ihm hinüber: Der Stick bleibt, wo er ist, und danach steht das Bild wie vorher: %f', (w) => {
      const k = new Menschkamera(), lauf = { tempo: 4 }, b = mit(k, 2, bei(w), lauf);
      expect(Math.abs(k.gier)).toBeLessThan(1e-9);
      expect(b.gier * Math.sign(w)).toBeGreaterThan(0.15); expect(b.gier * Math.sign(w)).toBeLessThan(0.4);
      // Die Figur bleibt dabei in der Mitte: Die Kamera kreist um sie und schaut nicht an ihr vorbei.
      expect(imBild(b, QUER, { x: 47, y: 0.6, z: 14 }).x).toBeCloseTo(0, 5);
      expect(Math.abs(mit(k, 3, null, lauf).gier)).toBeLessThan(0.01);
    });
    it('wer den Blick wegzieht, hat Vorrang, und nichts springt dabei', () => {
      for (const m of [{}, { tempo: 4 }]) {
        const k = new Menschkamera();
        let war = mit(k, 1.5, bei(1.5), m);
        for (let i = 0; i < 60; i++) {
          k.drehe(5, 0);
          const b = k.bild(DT, lage(m), QUER, false, bei(1.5));
          expect(kurz(b.gier - war.gier)).toBeCloseTo(-5 * JE_PX, 6);
          war = b;
        }
        // Auch danach bleibt es eine ganze Weile so; erst dann zieht es wieder, und das weich.
        for (let t = 0; t < 3.8; t += DT) { const b = k.bild(DT, lage(), QUER, false, bei(1.5)); expect(kurz(b.gier - war.gier)).toBeCloseTo(0, 6); }
        const weiter = mit(k, 0.6, bei(1.5)).gier - war.gier;
        expect(weiter).toBeGreaterThan(0); expect(weiter).toBeLessThan(0.3);
      }
    });
    it.each([{}, { tempo: 4, winkel: 2 }])('solange der Finger liegt, bleibt der Blick stehen, wie lange er auch stillhält und wie nah es ist: %o', (m) => {
      const k = new Menschkamera();
      const war = mit(k, 1.5, bei(1.5), m);
      k.halte(true);
      expect(kurz(k.bild(DT, lage(m), QUER, false, bei(1.5)).gier - war.gier)).toBeCloseTo(0, 6);
      expect(kurz(mit(k, 12, bei(1.5), m).gier - war.gier)).toBeCloseTo(0, 6);
      k.drehe(-80, 0);
      expect(kurz(mit(k, 6, bei(1.5), m).gier - war.gier)).toBeCloseTo(80 * JE_PX, 6);
      // Losgelassen hat er noch eine Weile Vorrang, dann schaut die Kamera wieder selbst.
      k.halte(false);
      expect(kurz(mit(k, 0.8, bei(1.5), m).gier - war.gier)).toBeCloseTo(80 * JE_PX, 6);
      expect(Math.abs(kurz(mit(k, 8, bei(-1.5), m).gier - war.gier - 80 * JE_PX))).toBeGreaterThan(0.1);
    });
    it('läuft es genau hinter einem her, pendelt der Blick nicht', () => {
      const k = new Menschkamera();
      let max = 0;
      for (let t = 0; t < 4; t += DT) max = Math.max(max, Math.abs(k.bild(DT, lage({ tempo: 4 }), QUER, false, bei(Math.PI + 0.2 * Math.sin(t * 6))).gier));
      expect(max).toBeLessThan(0.05);
    });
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

  it.each([[-6, QUER], [6, QUER], [-6, HOCHKANT], [6, HOCHKANT]])('senkrecht sammelt sich am Anschlag nichts an: %i Punkte je Bild, Seiten %f', (dy, seiten) => {
    const k = new Menschkamera(), wische = (px: number): number => { k.drehe(0, px); return k.bild(DT, lage(), seiten).neigung; };
    let b = 0;
    for (let i = 0; i < 100; i++) b = wische(dy);
    // Zurück wirkt der erste Punkt sofort; man muss nicht erst abwischen, was über den Anschlag hinausging.
    expect(wische(-dy) - b).toBeCloseTo(-dy * JE_PX, 3);
  });

  it('liegt quer die Karte rechts, steht die Figur links daneben; danach ist alles wie vorher', () => {
    for (const [breite, hoehe, karte] of [[640, 360, 282], [844, 390, 448], [667, 375, 295]] as const) {
      const k = new Menschkamera(), seiten = breite / hoehe, vorher = laufe(k, 1, () => ({}), seiten);
      expect(imBild(vorher, seiten, { x: 47, y: 0.6, z: 14 }).x).toBeCloseTo(0, 5);
      k.platz = karte / breite;
      const b = laufe(k, 1, () => ({}), seiten), x = ((imBild(b, seiten, { x: 47, y: 0.6, z: 14 }).x + 1) / 2) * breite;
      expect(x).toBeLessThan(karte - 40); expect(x).toBeGreaterThan(karte - 130);
      // Stick und Karte des Hauses richten sich weiter danach, wohin man gelaufen ist.
      expect(k.gier).toBe(vorher.gier); expect(weit(b.ort, vorher.ort)).toBeLessThan(1e-9);
      k.platz = 1;
      expect(laufe(k, 1.5, () => ({}), seiten).gier).toBeCloseTo(vorher.gier, 3);
    }
  });

  it('steht nie unter den Dielen, auch nicht im Kriechgang und beim Blick hinauf', () => {
    for (const y of [-0.9, 0, 1.5]) for (const kipp of [-400, 0, 400]) for (const [, seiten] of GERAETE) {
      const k = new Menschkamera();
      k.drehe(0, kipp);
      expect(laufe(k, 1, () => ({ y }), seiten).ort.y).toBeGreaterThan(0.4);
    }
  });

  it('ganz hinaufgeschaut ist das Alien bis zum Scheitel im Bild und die Figur auch noch', () => {
    for (const [name, seiten] of GERAETE) {
      const k = new Menschkamera();
      k.drehe(0, -400);
      const b = laufe(k, 1, () => ({}), seiten), scheitel = imBild(b, seiten, { x: 47, y: 11, z: 14 + 13 }), fuss = imBild(b, seiten, { x: 47, y: 0.3, z: 14 });
      expect(scheitel.y, name).toBeLessThan(1);
      expect(fuss.y, name).toBeGreaterThan(-0.9);
    }
  });

  it('im Kriechgang bleibt die Figur im Bild, obwohl sie unter dem Boden ist', () => {
    for (const [, seiten] of GERAETE) {
      const b = laufe(new Menschkamera(), 1, () => ({ y: -0.9 }), seiten), q = imBild(b, seiten, { x: 47, y: -0.5, z: 14 });
      expect(Math.max(Math.abs(q.x), Math.abs(q.y))).toBeLessThan(0.8);
    }
  });

  describe('im Garten', () => {
    const gaenge = GRUEN.filter((g) => g.art === 'heckengang'), laengs = (g: (typeof gaenge)[number]) => g.b > g.t;
    /** Läuft in der Mitte des Gangs von einem Ende zum anderen, `ab` Meter davor los; `je` bekommt jedes Bild. */
    const hindurch = (k: Menschkamera, g: (typeof gaenge)[number], seiten: number, je: (b: Kameralage, weg: number, f: Figurenlage) => void, ab = 4): void => {
      const lang = Math.max(g.b, g.t), wohin = laengs(g) ? Math.PI / 2 : 0;
      k.neu(wohin);
      for (let weg = -ab; weg < lang + 6; weg += MENSCH.tempo * 0.7 * DT) {
        const f = lage({ x: laengs(g) ? g.x - g.b / 2 + weg : g.x, z: laengs(g) ? g.z : g.z - g.t / 2 + weg, winkel: wohin, tempo: MENSCH.tempo * 0.7 });
        je(k.bild(DT, f, seiten), weg, f);
      }
    };
    it('im Heckengang steht die Kamera dicht hinter dem Kopf, im Gang und unter dem Laub, und danach fährt sie wieder hinaus', () => {
      for (const g of gaenge) for (const [name, seiten] of GERAETE) {
        let davor = 0, drin = 0, danach = 0;
        hindurch(new Menschkamera(), g, seiten, (b, weg, f) => {
          const lang = Math.max(g.b, g.t), wo = `${name}, Gang ${g.nr}, ${weg.toFixed(1)} m`, d = Math.hypot(b.ort.x - f.x, b.ort.z - f.z);
          // Der Lauf geht stur geradeaus, vor und hinter manchem Gang auch durch einen Zaun, und dort rückt sie zu Recht heran. Es zählt das Weiteste.
          if (weg < -2) davor = Math.max(davor, d);
          if (weg > lang + 2) danach = Math.max(danach, d);
          if (weg < 2 || weg > lang) return;
          drin = Math.max(drin, d);
          expect(d, wo).toBeLessThan(1.7); expect(d, wo).toBeGreaterThan(0.4);
          expect(b.ort.y, wo).toBeLessThan(GRUENHOCH.heckengang - 0.15);
          expect(laengs(g) ? Math.abs(b.ort.z - g.z) : Math.abs(b.ort.x - g.x), wo).toBeLessThan((laengs(g) ? g.t : g.b) / 2 - 0.15);
          const kopf = imBild(b, seiten, { x: f.x, y: 1, z: f.z });
          expect(Math.max(Math.abs(kopf.x), Math.abs(kopf.y)), wo).toBeLessThan(0.9);
        });
        expect(Math.max(davor, danach), name).toBeGreaterThan(3); expect(danach, name).toBeGreaterThan(drin + 1);
      }
    });
    it('sie fährt weich heran und wieder hinaus, mit weniger Bewegung noch langsamer', () => {
      const ruck = (sanft: boolean): number => { let war: Kameralage | null = null, am = 0; hindurch(new Menschkamera(sanft), gaenge[0]!, QUER, (b) => { if (war) am = Math.max(am, weit(b.ort, war.ort) / DT); war = b; }, 8); return am; };
      expect(ruck(false)).toBeLessThan(22);
      expect(ruck(true)).toBeLessThan(ruck(false) * 0.8);
    });
    it('in hohem Gras und im Busch rückt sie nur ein wenig heran', () => {
      const abstand = (x: number, z: number): number => { const k = new Menschkamera(); k.neu(Math.PI / 2); let b = k.bild(0, lage({ x, z }), QUER); for (let i = 0; i < 120; i++) b = k.bild(DT, lage({ x, z }), QUER); return weit(b.ort, { x, y: 1.1, z }); };
      const frei = abstand(50, -9);
      for (const [x, z] of [[44.5, -9], [56.4, -6.7]] as const) { const d = abstand(x, z); expect(d).toBeLessThan(frei * 0.95); expect(d).toBeGreaterThan(frei * 0.7); }
    });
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
    const nah = k.bild(DT, lage({ x: 49 }), QUER).ort;
    expect(nah.x - a.x).toBeGreaterThan(0.1);
    expect(nah.x - a.x).toBeLessThan(1);
    expect(k.bild(DT, lage({ x: 60, z: 17 }), QUER).ort.x).toBeCloseTo(60, 5);
  });

  const FEST = festmacher()(HAUSSTAND);
  /** Hält den Stick und läuft nach den echten Regeln, mit Wänden und Möbeln. */
  it.each([['nach vorn', 0], ['schräg rechts', Math.PI / 4], ['schräg links', -Math.PI / 4]])('mit gehaltenem Stick kommt man voran und dreht sich nicht im Kreis: %s', (_, stick) => {
    for (const [x, z] of [[8.4, 34.4], [27, 34], [40, 14], [16, 14]] as const) for (let gier = -3; gier < 3.1; gier += 0.75) {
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

  it('hochkant zeigt sie weniger, damit die Figuren groß genug bleiben', () => {
    expect(bildbreite(QUER)).toBeCloseTo(22, 0);
    expect(bildbreite(HOCHKANT)).toBeLessThan(14);
  });

  it.each(GERAETE)('hat die Hand überall im Bild und folgt ihr, aber nicht jedem Zucken: %s', (_, seiten) => {
    const k = new Alienkamera();
    for (const [x, z] of [[1, 1], [67, 1], [1, 45], [67, 45], [27, 34], ...Object.values(STATIONEN).map(({ x, z }) => [x, z] as const)] as const) {
      const b = lasse(k, 4, { x, z }, seiten), q = imBild(b, seiten, { x, y: 0.8, z });
      expect(Math.max(Math.abs(q.x), Math.abs(q.y)), `Hand bei ${x}/${z}`).toBeLessThan(0.95);
    }
    lasse(k, 3, { x: 12, z: 15 }, seiten);
    const a = lasse(k, 3, { x: 22, z: 15 }, seiten).ort;
    // Sie kam von links und hat das Bild gerade noch mitgezogen; ein Stück zurück bewegt es nicht.
    expect(lasse(k, 1, { x: 21.4, z: 15 }, seiten).ort.x).toBeCloseTo(a.x, 2);
    expect(lasse(k, 3, { x: 32, z: 15 }, seiten).ort.x).toBeGreaterThan(a.x + 1.5);
  });

  it.each(GERAETE)('hält am Gartenzaun an: %s', (_, seiten) => {
    const k = new Alienkamera(), halb = bildbreite(seiten) / 2;
    for (const [x, z] of [[GRUND.x0, GRUND.z0], [GRUND.x1, GRUND.z0], [GRUND.x0, GRUND.z1], [GRUND.x1, GRUND.z1]] as const) {
      const b = lasse(k, 4, { x, z }, seiten);
      expect(b.ort.x - halb).toBeGreaterThan(GRUND.x0 - 1);
      // Rechts unten steht die Garage noch ein Stück über den Zaun hinaus.
      expect(b.ort.x + halb).toBeLessThan((z > GARAGE.z0 ? GARAGE.x1 : GRUND.x1) + 1.5);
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

  it('gleitet der Hand auch durch eine Tür hinterher, nie sprunghaft', () => {
    const k = new Alienkamera();
    let war = lasse(k, 1, { x: 29, z: 34 }).ort, weitester = 0;
    for (let x = 29; x < 42; x += 14 * DT) { const o = k.bild(DT, { x, z: 34 }, QUER).ort; weitester = Math.max(weitester, weit(o, war)); war = o; }
    expect(weitester).toBeLessThan(0.4);
    expect(war.x).toBeGreaterThan(33);
  });

  it('nach einer Reparatur steht sie im nächsten Bild bei der Hand, statt durch drei Zimmer zu fahren', () => {
    const k = new Alienkamera();
    lasse(k, 2, { x: 27, z: 34 });
    k.springe();
    const b = k.bild(DT, STATIONEN.kabel, QUER), q = imBild(b, QUER, { ...STATIONEN.kabel, y: 0 });
    expect(Math.max(Math.abs(q.x), Math.abs(q.y))).toBeLessThan(0.95);
    expect(weit(k.bild(DT, STATIONEN.kabel, QUER).ort, b.ort)).toBeLessThan(0.1);
  });
});

describe('Wackeln', () => {
  const staerke = (w: Wackeln, sekunden: number): number[] => Array.from({ length: Math.round(sekunden / DT) }, () => { const b = w.bild(DT); return Math.hypot(b.gier, b.neigung, b.kippen); });
  const groesste = (l: readonly number[]): number => Math.max(...l);

  it('ein Einschlag reißt am Bild, klingt ab und ist nach einer Sekunde ganz vorbei', () => {
    const w = new Wackeln();
    expect(groesste(staerke(w, 0.5))).toBe(0);
    w.stoss(1);
    const l = staerke(w, 1.2), je = (a: number, b: number): number => groesste(l.slice(Math.round(a / DT), Math.round(b / DT)));
    expect(je(0, 0.15)).toBeGreaterThan(0.03);
    expect(je(0.3, 0.45)).toBeLessThan(je(0, 0.15) * 0.6);
    expect(je(0.65, 1.2)).toBeLessThan(1e-4);
  });
  it('der erste Ruck geht nach unten', () => {
    const w = new Wackeln();
    w.stoss(1);
    expect(w.bild(DT).neigung).toBeLessThan(-0.01);
  });
  it('ein Schritt ist viel schwächer als ein Einschlag, und viele Stöße zugleich werden nicht beliebig stark', () => {
    const stoss = (...s: number[]): number => { const w = new Wackeln(); for (const x of s) w.stoss(x); return groesste(staerke(w, 0.6)); };
    expect(stoss(0.42)).toBeLessThan(stoss(1) * 0.3);
    expect(stoss(0.42)).toBeGreaterThan(0);
    expect(stoss(1, 1, 1, 1)).toBeLessThan(stoss(1) * 1.01);
  });
  it('wer am Gerät weniger Bewegung eingestellt hat, spürt nur einen Bruchteil', () => {
    const [laut, leise] = [false, true].map((ruhig) => { const w = new Wackeln(ruhig); w.stoss(1); return groesste(staerke(w, 0.6)); }) as [number, number];
    expect(leise).toBeLessThan(laut * 0.2);
  });
  it('von weitem kommt nichts mehr an', () => {
    expect([ausDerFerne(1, 3, 26), ausDerFerne(26, 3, 26), ausDerFerne(60, 3, 26)]).toEqual([1, 0, 0]);
    expect(ausDerFerne(10, 3, 26)).toBeGreaterThan(ausDerFerne(20, 3, 26));
  });
});

describe('In der tieferen Garage', () => {
  /** Neben dem Raumschiff, ringsum frei. */
  const frei = { x: 79.5, z: 28.9 };
  it('steht die Kamera eines Menschen genauso hinter ihm wie im Haus, nur tiefer, und nie unter ihrem Boden', () => {
    const quer = (): Menschkamera => { const k = new Menschkamera(); k.neu(winkelIn(0)); return k; }, drueben = quer().bild(0, lage({ ...frei, y: -GARAGENTIEFE })), hier = new Menschkamera().bild(0, lage());
    expect(drueben.ort.y).toBeCloseTo(hier.ort.y - GARAGENTIEFE);
    expect(drueben.neigung).toBeCloseTo(hier.neigung);
    for (const dy of [-900, 900]) { const k = quer(); k.bild(0, lage({ ...frei, y: -GARAGENTIEFE })); k.drehe(0, dy); const b = k.bild(0, lage({ ...frei, y: -GARAGENTIEFE })); expect(b.ort.y).toBeGreaterThan(bodenhoehe(b.ort) + 0.4); }
  });
  it('duckt sie sich unter dem Raumschiff mit, auch wenn das im Bild tiefer steht', () => {
    const b = new Menschkamera().bild(0, lage({ x: RAUMSCHIFF.x, y: -GARAGENTIEFE, z: RAUMSCHIFF.z + 1 })), oben = new Menschkamera().bild(0, lage({ x: RAUMSCHIFF.x, y: RAUMSCHIFF.boden - GARAGENTIEFE, z: RAUMSCHIFF.z }));
    expect(b.ort.y).toBeLessThan(RAUMSCHIFF.unten - GARAGENTIEFE);
    expect(oben.neigung).toBeGreaterThan(b.neigung + 0.2);
  });
  it('hält sie vor denselben Möbeln an, obwohl die im Bild tiefer stehen als im Kern', () => {
    const m = MOEBEL.find((e) => e.art === 'glasregal')!, f = { x: m.x, z: m.z + m.t / 2 + 0.6 }, k = new Menschkamera();
    k.neu(0);
    const b = k.bild(0, lage({ ...f, y: -GARAGENTIEFE }));
    expect(b.ort.z).toBeGreaterThan(f.z - 2.6);
  });
  it('sinkt die des Alien mit seiner Hand hinab, ohne Ruck, und zeigt die Hand gleich groß', () => {
    const k = new Alienkamera(), start = { x: 66, z: 26.9 };
    let vorher = k.bild(0, start, QUER).ort.y;
    const oben = vorher;
    for (let x = start.x; x < 80; x += 6 * DT) { const y = k.bild(DT, { x, z: start.z }, QUER).ort.y; expect(Math.abs(y - vorher)).toBeLessThan(0.06); vorher = y; }
    for (let i = 0; i < 180; i++) vorher = k.bild(DT, { x: 80, z: start.z }, QUER).ort.y;
    expect(vorher).toBeCloseTo(oben - GARAGENTIEFE, 1);
  });
  it('passt sie auch in der Übersicht ganz ins Bild, bis hinunter auf den Boden', () => {
    for (const [name, seiten] of GERAETE) {
      const k = new Alienkamera();
      k.uebersicht = true;
      let b = k.bild(0, frei, seiten);
      for (let i = 0; i < 240; i++) b = k.bild(DT, frei, seiten);
      for (const x of [GARAGE.x0, GARAGE.x1]) for (const z of [GARAGE.z0, GARAGE.z1]) { const p = imBild(b, seiten, { x, y: -GARAGENTIEFE, z }); expect(Math.max(Math.abs(p.x), Math.abs(p.y)), name).toBeLessThanOrEqual(1); }
    }
  });
});

describe('Sehstrahl ins Haus', () => {
  const oben = zeigeflaechen(), OBEN = oben(DA, []), bank = DINGE.find((d) => d.art === 'bank')!;
  const von = new Alienkamera().bild(0, bank, QUER).ort;
  const nach = (x: number, y: number, z: number, flaechen = OBEN) => { const l = weit({ x, y, z }, von); return strahlAufArena(von, { x: (x - von.x) / l, y: (y - von.y) / l, z: (z - von.z) / l }, flaechen); };

  it('trifft die Bank und nicht den Boden dahinter', () => {
    const p = nach(bank.x + 0.4, DINGMASS.bank.h, bank.z + 0.3)!;
    expect(p.x).toBeCloseTo(bank.x + 0.4);
    expect(p.z).toBeCloseTo(bank.z + 0.3);
  });
  it('hängt die Bank in der Hand oder steht sie woanders, zeigt man auf den Boden', () => {
    const y = hoeheUnter(bank, OBEN);
    expect(y).toBeCloseTo(DINGMASS.bank.h);
    expect(hoeheUnter(bank, oben(DA.map((d) => (d.nr === bank.nr ? { ...d, lage: 'gehoben' } : d)), []))).toBe(0);
    expect(hoeheUnter(bank, oben(DA.map((d) => (d.nr === bank.nr ? { ...d, x: d.x + 6 } : d)), []))).toBe(0);
  });
  it('trifft jedes Möbel, jeden Tisch und jeden Busch oben, wo man es sieht', () => {
    expect(OBEN.length).toBeGreaterThan(DINGE.length + 20);
    let getroffen = 0;
    for (const f of OBEN) {
      // Unter einer höheren Fläche oder dahinter sieht man die Mitte nicht.
      const y = f.y - tiefe(f);
      if (f.y <= 0 || hoeheUnter(f, OBEN) !== y) continue;
      const k = new Alienkamera().bild(0, f, QUER).ort, l = weit({ x: f.x, y, z: f.z }, k);
      const p = strahlAufArena(k, { x: (f.x - k.x) / l, y: (y - k.y) / l, z: (f.z - k.z) / l }, OBEN)!, davor = hoeheUnter(p, OBEN) > y;
      if (davor) continue;
      expect(Math.hypot(p.x - f.x, p.z - f.z), f.id).toBeLessThan(0.6);
      getroffen++;
    }
    expect(getroffen).toBeGreaterThan(DINGE.length + 15);
  });
  it('Wände sind für das Alien abgeschnitten: Darauf liegt keine Hand, und dahinter zeigt man auf den Boden', () => {
    // Gleich nördlich vom Schuhkarton liegt ein Loch: Wer darauf zeigt, meint nicht den Rand, der dort unsichtbar darüber steht.
    for (let z = 26; z < 29.3; z += 0.2) { const p = nach(25, 0, z)!; expect(p.z, `${z}`).toBeCloseTo(z); }
    // Für die Menschen steht die Pappe ganz da, und die Hand hebt sich über den Rand.
    expect(hoeheUnter(KARTONWAENDE[2]!, zeigeflaechen(true)(DA, []))).toBe(KARTONWAENDE[2]!.y);
    for (const w of [...KARTONWAENDE, ...MAUERN]) expect(hoeheUnter(w, OBEN), w.id).toBeLessThan(w.y);
    // Der Esstisch steht hoch über den Menschen. Wer dorthin zeigt, meint den Boden darunter.
    expect(hoeheUnter({ x: 48, z: 33 }, OBEN)).toBe(0);
  });
  it('steht oben jemand, zeigt man rund um ihn auf den Tisch, weiter weg und sobald er herunten ist wieder darunter', () => {
    const { x, y, z } = HOCHPLATTEN.find((p) => p.art === 'esstisch')!, da = (hoehe: number) => oben(DA, [{ x: x + 3, y: hoehe, z: z + 2 }]);
    for (const hoehe of [y, y + 1]) expect(hoeheUnter({ x: x + 2, z: z + 1 }, da(hoehe))).toBe(y);
    expect(hoeheUnter({ x: x + 3 - ALIEN.umschau - 0.2, z: z + 2 }, da(y))).toBe(0);
    expect(hoeheUnter({ x: x + 2, z: z + 1 }, da(0))).toBe(0);
    const p = nach(x + 2, y, z + 1, da(y))!;
    expect(p.x).toBeCloseTo(x + 2); expect(p.z).toBeCloseTo(z + 1);
  });
  it('trifft auch den tieferen Boden der Garage, genau wo man ihn sieht, und davor und daneben den im Haus und die Wiese', () => {
    const boden = (p: { x: number; z: number }) => ({ ...p, y: bodenhoehe(p) });
    for (let x = HAUS.x1 - 2; x < GARAGE.x1; x += 0.9) for (let z = GARAGE.z0 + 0.5; z < GARAGE.z1; z += 1.3) {
      const k = new Alienkamera().bild(0, { x, z }, QUER).ort, w = boden({ x, z }), l = weit(w, k), p = strahlAufArena(k, { x: (x - k.x) / l, y: (w.y - k.y) / l, z: (z - k.z) / l }, [])!;
      // Ohne Möbel: Auf dem Podest und den Stufen ginge es sonst tiefer weiter. Am Rand der Mauer liegt die Schräge davor.
      if ((z > GARAGENTOR.von && z < GARAGENTOR.bis) || (x > HAUS.x1 - 1.5 && x < GARAGE.x0 + 0.2)) continue;
      expect(Math.hypot(p.x - x, p.z - z), `${x} ${z}`).toBeLessThan(0.02);
    }
    for (const p of [{ x: GARAGE.x0 + 3, z: GARAGE.z0 - 3 }, { x: GARAGE.x0 + 3, z: GARAGE.z1 + 3 }, { x: TERRARIENRAUM.x0 + 17.5, z: 52 }]) expect(hoeheUnter(p, OBEN)).toBe(0);
    expect(hoeheUnter({ x: 79, z: 37.3 }, OBEN)).toBe(-GARAGENTIEFE);
    // Auf dem Podest schwebt die Hand so hoch wie in der Küche davor.
    expect(hoeheUnter({ x: GARAGE.x0 + 0.8, z: (GARAGENTOR.von + GARAGENTOR.bis) / 2 }, OBEN)).toBeCloseTo(0);
    expect(aufsGelaende({ x: 79, z: 37.3 })).toEqual({ x: 79, z: 37.3 });
  });
  it('trifft den Boden und bleibt im Garten; in den Himmel gibt es nichts', () => {
    const k = new Alienkamera().bild(0, { x: 25.4, z: 33.2 }, QUER).ort, l = weit({ x: 25.4, y: 0, z: 33.2 }, k), p = strahlAufArena(k, { x: (25.4 - k.x) / l, y: -k.y / l, z: (33.2 - k.z) / l }, OBEN)!;
    expect(p.x).toBeCloseTo(25.4);
    expect(p.z).toBeCloseTo(33.2);
    expect(nach(900, 0, -900)).toEqual({ x: GRUND.x1, z: GRUND.z0 });
    expect(strahlAufArena(von, { x: 0, y: 0.1, z: -1 }, OBEN)).toBeNull();
  });
});
