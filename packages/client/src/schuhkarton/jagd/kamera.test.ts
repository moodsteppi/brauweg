// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { BAUMASS, grundriss, hoeheAuf, HANDSTART, INNEN, KLETTERSTELLEN, TISCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { beitragVon } from '@brauweg/schuhkarton-kern/jagd/bauwerke';
import type { BauOrt, BauwerkArt, Flaeche } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT as TAKT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Alienkamera, BILDBREITE, freierWeg, haltVon, kurz, Menschkamera, richtungAus, stickZuWelt, strahlAufArena, type Figurenlage, type Kameralage } from './kamera';

const DT = 1 / 60;
/** So weit dreht ein Bildpunkt den Blick. */
const JE_PX = 0.0058;
/** Steiler als 60 Grad sähe man nur noch Haare. */
const STEIL = Math.PI / 3;
/** Die Flächen, wie der Kern sie aus einem Bauwerk macht. */
const baue = (art: BauwerkArt, ort: BauOrt, hub = 0): readonly Flaeche[] => beitragVon({ id: 7, art, ort, hub, pauseBis: 0 }, 0).flaechen;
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
        const w = stickZuWelt(0, 1, k.stickgier(0, 1));
        f.x = Math.min(23.7, Math.max(0.3, f.x + w.x * 5 * DT)); f.z = Math.max(0.3, f.z + w.z * 5 * DT);
        k.bild(DT, lage({ ...f, winkel: Math.atan2(w.x, w.z), tempo: 5 }));
        gedreht += Math.abs(Math.atan2(Math.sin(k.blickgier - alt), Math.cos(k.blickgier - alt))); alt = k.blickgier;
      }
      expect(Math.hypot(f.x - ex, f.z - ez)).toBeGreaterThan(2.5);
      expect(gedreht).toBeLessThan(Math.PI);
    }
  });

  it('oben am Stick ist oben im Bild, und ein gehaltener Stick dreht sich nicht mit, wenn das Bild ausweicht', () => {
    const k = new Menschkamera();
    laufe(k, 1, () => ({ x: 12, z: 0.3 }));
    // An der Wand neu angesetzt: Es zählt, was man sieht.
    expect(k.blickgier).toBeGreaterThan(0.5);
    expect(k.stickgier(0, 1)).toBeCloseTo(k.blickgier);
    k.stickgier(0, 0);
    // Rückwärts gegen die Wand gelaufen: Das Bild weicht aus, die Richtung bleibt.
    k.neu(0);
    laufe(k, 1, () => ({ x: 12, z: 5 }));
    expect(k.stickgier(0, -1)).toBeCloseTo(0);
    laufe(k, 2, () => ({ x: 12, z: 0.3 }));
    expect(k.blickgier).toBeGreaterThan(0.5);
    expect(k.stickgier(0, -1)).toBeCloseTo(0);
    // Eine deutlich andere Richtung ist wieder neu angesetzt, auch ohne loszulassen.
    expect(k.stickgier(0, 1)).toBeCloseTo(k.blickgier);
  });

  it('wo Platz ist und beim Klettern weicht sie nicht aus', () => {
    const k = new Menschkamera();
    for (const z of [2, 5, 9]) { const b = laufe(k, 1, () => ({ z })); expect([b.gier, b.ort.x, b.oeffnung]).toEqual([0, 9, 62]); }
    k.neu(Math.PI);
    expect(laufe(k, 2, () => ({ x: 9, y: 1, z: 11.9, amBoden: false, klettert: true, wand: Math.PI })).gier).toBeCloseTo(Math.PI, 1);
  });

  const weit = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  it('pendelt in der Ecke nicht, wenn man sich dreht, und springt nie', () => {
    for (const [x, z] of [[0.3, 0.3], [23.7, 0.3], [12, 0.3], [0.3, 6], [23.7, 6]] as const) for (const px of [-3, 3]) {
      const k = new Menschkamera(), b0 = laufe(k, 1, () => ({ x, z }));
      let vorher = b0.gier, ort = b0.ort, wechsel = 0, richtung = 0;
      for (let i = 0; i < 400; i++) {
        k.drehe(px, 0);
        const b = k.bild(DT, lage({ x, z })), d = kurz(b.gier - vorher);
        expect(Math.abs(d)).toBeLessThan(0.2);
        expect(weit(b.ort, ort)).toBeLessThan(0.5);
        if (Math.abs(d) > 0.002 && Math.sign(d) !== richtung) { richtung = Math.sign(d); wechsel++; }
        vorher = b.gier; ort = b.ort;
      }
      expect(wechsel).toBeLessThan(5);
    }
  });

  const AN_DER_WAND = [[12, 0.3, 0], [0.3, 6, Math.PI / 2], [23.7, 6, -Math.PI / 2], [0.3, 0.3, Math.PI / 4], [23.7, 0.3, -Math.PI / 4]] as const;

  it.each([-1, 1, -4, 4, -10, 10])('mit dem Rücken zur Wand folgt das Bild dem Finger einmal ganz herum, ohne zu stehen oder zu kippen: %i Punkte je Bild', (px) => {
    for (const abstand of [0, 0.4]) for (const [ex, ez, gier] of AN_DER_WAND) for (const seiten of [844 / 390, 1400 / 900]) {
      const x = ex + Math.sin(gier) * abstand, z = ez + Math.cos(gier) * abstand, k = new Menschkamera(), wo = `x ${x.toFixed(1)}, z ${z.toFixed(1)}`;
      k.neu(gier);
      let war = laufe(k, 2, () => ({ x, z }));
      for (let i = 0; i < 1090 / Math.abs(px); i++) {
        k.drehe(px, 0);
        const b = k.bild(DT, lage({ x, z }));
        expect(kurz(b.gier - war.gier), wo).toBeCloseTo(-px * JE_PX, 6);
        expect(b.neigung, wo).toBeLessThan(STEIL);
        expect(b.figurZeigen, wo).toBe(true);
        expect(weit(b.ort, war.ort), wo).toBeLessThan(0.5);
        expect(Math.min(b.ort.x - INNEN.x0, INNEN.x1 - b.ort.x, b.ort.z - INNEN.z0), wo).toBeGreaterThan(0.25);
        // Die Figur und der Weg dahin, wohin man schaut.
        for (const p of [{ x, y: 1.1, z }, { x, y: 0.1, z }, { x: x + Math.sin(b.gier) * 2, y: 0, z: z + Math.cos(b.gier) * 2 }]) {
          const q = imBild(b, seiten, p);
          expect(q.vorn, wo).toBe(true);
          expect(Math.max(Math.abs(q.x), Math.abs(q.y)), wo).toBeLessThan(1);
        }
        war = b;
      }
      // Und dort bleibt es, solange man steht.
      for (let i = 0; i < 180; i++) expect(kurz(k.bild(DT, lage({ x, z })).gier - war.gier), wo).toBeCloseTo(0, 6);
    }
  });

  it.each([-10, 10])('ein kleines Wischen von %i Punkten mit dem Rücken zur Wand lässt die Kamera an ihrem Ort', (px) => {
    for (const [x, z, gier] of AN_DER_WAND) for (let schief = -0.2; schief <= 0.2; schief += 0.02) {
      const k = new Menschkamera();
      k.neu(gier + schief);
      let ort = laufe(k, 2, () => ({ x, z })).ort;
      const war = ort;
      k.drehe(px, 0);
      for (let i = 0; i < 60; i++) {
        const b = k.bild(DT, lage({ x, z }));
        expect(weit(b.ort, ort)).toBeLessThan(0.5);
        expect(weit(b.ort, war)).toBeLessThan(0.5);
        // Nicht senkrecht über den Kopf, auch nicht für ein paar Bilder.
        expect(b.neigung).toBeLessThan(0.7);
        ort = b.ort;
      }
    }
  });

  /** Hält den Stick und läuft nach den echten Regeln: der Weg an der Wand bestimmt mit, ob das Bild zur Ruhe kommt. */
  const laeufer = (x: number, z: number, gier: number, stick: number, figurgier = gier) => {
    const k = new Menschkamera();
    k.neu(gier);
    let alt = neueLauffigur({ x, y: 0, z }, figurgier), neu = alt, rest = 0;
    const umfeld = { flaechen: [], kletterstellen: [], voll: [], schuettelt: false };
    const bild = (haelt: boolean, wohin = stick): Kameralage => {
      for (rest += DT; rest >= TAKT; rest -= TAKT) {
        const r = haelt ? Math.sin(wohin) : 0, v = haelt ? Math.cos(wohin) : 0, w = stickZuWelt(r, v, k.stickgier(r, v));
        alt = neu;
        neu = menschSchritt(neu, { ...w, springen: false }, umfeld, TAKT).figur;
      }
      const t = rest / TAKT, m = (a: number, b: number) => a + (b - a) * t;
      return k.bild(DT, lage({ x: m(alt.x, neu.x), y: m(alt.y, neu.y), z: m(alt.z, neu.z), winkel: alt.winkel + kurz(neu.winkel - alt.winkel) * t, tempo: neu.tempo, amBoden: neu.amBoden }));
    };
    return { k, bild, figur: () => neu };
  };
  const halte = (x: number, z: number, gier: number, stick: number, sekunden: number) => {
    const { k, bild, figur } = laeufer(x, z, gier, stick);
    let seite = 0, wechsel = 0, letztes: Kameralage | null = null, unruhe = 0, sprung = 0, steht = 0, steil = 0;
    for (let i = 0; i < 60; i++) bild(false);
    for (let i = 0; i < sekunden * 60; i++) {
      // Um so viel weicht das Bild gerade von dem ab, was der Spieler eingestellt hat; das Vorzeichen ist die Seite.
      const b = bild(true), aus = kurz(b.gier - k.gier);
      if (Math.abs(aus) > 0.15 && Math.sign(aus) !== seite) { if (seite !== 0) wechsel++; seite = Math.sign(aus); }
      steil = Math.max(steil, b.neigung);
      if (letztes) {
        sprung = Math.max(sprung, weit(b.ort, letztes.ort));
        steht = figur().tempo < 0.05 ? steht + DT : 0;
        if (steht > 1) unruhe += Math.abs(kurz(b.gier - letztes.gier));
      }
      letztes = b;
    }
    return { wechsel, unruhe, sprung, steil };
  };

  it.each([
    ['Rückwand', 12, 0.3, 0], ['Rückwand, von vorn heran', 12, 3, 0], ['linke Wand', 0.3, 6, Math.PI / 2], ['rechte Wand', 23.7, 6, -Math.PI / 2],
    ['linke Ecke', 0.3, 0.3, Math.PI / 4], ['rechte Ecke', 23.7, 0.3, -Math.PI / 4], ['linke Ecke, gerade', 0.3, 0.3, 0], ['rechte Ecke, gerade', 23.7, 0.3, 0],
    ['kurz vor der linken Ecke', 2.5, 0.3, 0], ['kurz vor der rechten Ecke', 21.5, 0.3, 0],
  ])('mit gehaltenem Stick kommt das Bild zur Ruhe: %s', (_, x, z, gier) => {
    for (const schief of [-0.3, 0, 0.3]) for (let i = 0; i < 8; i++) {
      const { wechsel, sprung } = halte(x, z, gier + schief, (i * Math.PI) / 4, 6), lang = halte(x, z, gier + schief, (i * Math.PI) / 4, 12), wo = `Stick ${i * 45} Grad, schief ${schief}`;
      expect(wechsel, wo).toBeLessThanOrEqual(1);
      expect(sprung, wo).toBeLessThan(0.5);
      // Auch wer weiter hält, bekommt keinen zweiten, und eine Sekunde nachdem die Figur ansteht, steht auch das Bild.
      expect(lang.wechsel, wo).toBeLessThanOrEqual(1);
      // Auch mitten im Seitenwechsel schaut sie der Figur nicht auf die Haare.
      expect(lang.steil, wo).toBeLessThan(STEIL);
      expect(lang.unruhe, wo).toBeLessThan(0.05);
    }
  });

  const versatz = (k: Menschkamera, stick: number): number => kurz(k.stickgier(Math.sin(stick), Math.cos(stick)) - k.gier);

  it.each([
    ['links, Stick oben', 0.25, 0], ['links, Stick oben-links', 0.25, -Math.PI / 4], ['links, Stick oben-rechts', 0.25, Math.PI / 4],
    ['rechts, Stick oben', 23.75, 0], ['rechts, Stick oben-links', 23.75, -Math.PI / 4], ['rechts, Stick oben-rechts', 23.75, Math.PI / 4],
  ])('aus der hinteren Ecke kommt man mit gehaltenem Stick heraus, und oben ist dann oben im Bild: %s', (_, x, stick) => {
    const seiten = new Set<number>();
    let geprueft = 0;
    for (const seite of [1, -1] as const) for (let gier = -3.1; gier < 3.1; gier += 0.1) {
      const { k, bild, figur } = laeufer(x, 0.25, gier, stick), wo = `gier ${gier.toFixed(1)}, Seite ${seite}`;
      (k as unknown as { seite: number }).seite = seite;
      for (let i = 0; i < 60; i++) bild(false);
      const aus = kurz(k.blickgier - k.gier);
      // Wohin der Stick zeigt, wenn das Bild nicht ausweicht. Wer damit selbst in eine Wand will, soll dort auch ankommen.
      const hinaus = kurz(gier - stick) * (x < 12 ? 1 : -1);
      if (Math.abs(aus) < 0.05 || hinaus < 0.15 || hinaus > Math.PI / 2 - 0.15) continue;
      geprueft++; seiten.add(Math.sign(aus));
      const wand = (): number => Math.min(figur().x, 24 - figur().x, figur().z);
      let vorher = Math.abs(aus);
      for (let i = 0; i < 180; i++) {
        bild(true);
        const v = versatz(k, stick), m = kurz(k.blickgier - k.gier);
        // Nie größer und nie auf die andere Seite, sonst triebe er das Bild wieder an.
        expect(v * Math.sign(aus), wo).toBeGreaterThan(-1e-6);
        expect(Math.abs(v), wo).toBeLessThan(vorher + 1e-6);
        vorher = Math.abs(v);
        if (i >= 18) expect(Math.abs(v), wo).toBeLessThan(Math.max(0, m * Math.sign(aus)) + 1e-6);
        if (i < 90) continue;
        // Danach darf sie wieder an eine Wand kommen: Mit schrägem Stick läuft man einen Bogen.
        if (i === 90) expect(wand(), wo).toBeGreaterThan(0.4);
        expect(Math.abs(kurz(v - m)), wo).toBeLessThan(0.3);
      }
    }
    expect(geprueft).toBeGreaterThan(10);
    expect([...seiten].sort()).toEqual([-1, 1]);
  });

  /** 0: hinter der Figur ist Platz. */
  const enge = (k: Menschkamera): number => (k as unknown as { enge: number }).enge;

  it.each([-6, 6])('wer an der Rückwand läuft, den Stick hält und dabei wischt (%i Punkte je Bild), lenkt damit, und nichts springt', (px) => {
    for (const stick of [Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, 0]) {
      const { k, bild } = laeufer(12, 0.25, 0, stick), wo = `Stick ${stick.toFixed(2)}`;
      for (let i = 0; i < 60; i++) bild(false);
      expect(Math.abs(kurz(k.blickgier - k.gier)), wo).toBeGreaterThan(0.5);
      let { ort, gier } = bild(true), vorher = Infinity;
      for (let i = 0; i < 120; i++) {
        if (i >= 30 && i < 60) k.drehe(px, 0);
        const b = bild(true), v = versatz(k, stick), m = kurz(b.gier - k.gier);
        expect(weit(b.ort, ort), wo).toBeLessThan(0.5);
        expect(b.neigung, wo).toBeLessThan(STEIL);
        if (i >= 30 && i < 60) {
          const folgt = kurz(b.gier - gier) * -Math.sign(px), finger = Math.abs(px) * JE_PX;
          // An der Wand genau. Davor geht das Bild nebenbei zurück, aber so langsam, dass es diesem Finger nie entgegenläuft.
          if (enge(k) > 0) expect(folgt, wo).toBeCloseTo(finger, 6);
          else { expect(folgt, wo).toBeGreaterThan(0); expect(Math.abs(folgt - finger), wo).toBeLessThan(2 * DT + 1e-6); }
        }
        ({ ort, gier } = b);
        expect(Math.abs(v), wo).toBeLessThan(vorher + 1e-6);
        vorher = Math.abs(v);
        if (i >= 18) { expect(v, wo).toBeGreaterThan(Math.min(0, m) - 1e-6); expect(v, wo).toBeLessThan(Math.max(0, m) + 1e-6); }
      }
    }
  });

  /** Dieselben Stellen mit dem Stick nach vorn, an der Rückwand auch schräg. */
  const VON_DER_WAND: readonly (readonly [number, number, number, number])[] = [
    ...AN_DER_WAND.map(([x, z, gier]): readonly [number, number, number, number] => [x, z, gier, 0]), [12, 0.3, 0, Math.PI / 4], [12, 0.3, 0, -Math.PI / 4],
  ];

  it.each(VON_DER_WAND)('wer läuft und immer wieder kurz wischt, läuft bald nach der Wand wieder gerade ins Bild: x %f, z %f, Blick %f, Stick %f', (x, z, gier, stick) => {
    const { k, bild } = laeufer(x, z, gier, stick);
    for (let i = 0; i < 60; i++) bild(false);
    let frei = 0, geprueft = 0;
    for (let i = 0; i < 240; i++) {
      // Alle 0,8 s ein Wisch von 30 Punkten, abwechselnd hin und her.
      if (i >= 6 && (i - 6) % 48 < 5) k.drehe(Math.floor((i - 6) / 48) % 2 ? 6 : -6, 0);
      const b = bild(true);
      frei = enge(k) > 0 ? 0 : frei + 1;
      if (frei <= 75) continue;
      geprueft++;
      expect(Math.abs(kurz(b.gier - k.stickgier(Math.sin(stick), Math.cos(stick))))).toBeLessThan(0.2);
    }
    expect(geprueft).toBeGreaterThan(30);
  });

  /** Steht, wischt den Blick dorthin und lässt los. */
  const stelle = (k: Menschkamera, bild: () => Kameralage, ziel: number): Kameralage => {
    let b = bild();
    for (let i = 0; i < 600 && Math.abs(kurz(b.gier - ziel)) > 0.005; i++) {
      k.drehe(Math.min(6, Math.max(-6, kurz(b.gier - ziel) / JE_PX)), 0);
      b = bild();
    }
    expect(kurz(b.gier - ziel)).toBeCloseTo(0, 1);
    return b;
  };

  it('wer sich an der Wand hinstellt und dahin losläuft, wohin er schaut, behält seinen Blick', () => {
    // Wischen dreht die Figur nicht: Wer an die Wand gelaufen ist, steht noch mit dem Gesicht zu ihr.
    for (const [x, z, gier] of AN_DER_WAND) for (const pause of [10, 60, 120]) for (const verdreht of [0, Math.PI]) {
      const { k, bild, figur } = laeufer(x, z, gier, 0, gier + verdreht), wo = `x ${x}, z ${z}, Pause ${pause}, verdreht ${verdreht}`;
      for (let i = 0; i < 60; i++) bild(false);
      let b = stelle(k, () => bild(false), gier);
      for (let i = 0; i < pause; i++) b = bild(false);
      const war = b.gier;
      for (let i = 0; i < 120; i++) expect(Math.abs(kurz(bild(true).gier - war)), wo).toBeLessThan(0.15);
      expect(Math.hypot(figur().x - x, figur().z - z), wo).toBeGreaterThan(2.5);
    }
  });

  it('auch senkrecht folgt das Bild an der Wand sofort dem Finger, und am Anschlag sammelt sich nichts an', () => {
    for (const [x, z, gier] of AN_DER_WAND) {
      const k = new Menschkamera(), wo = `x ${x}, z ${z}`, bild = () => k.bild(DT, lage({ x, z }));
      k.neu(gier);
      laufe(k, 1, () => ({ x, z }));
      let b = stelle(k, bild, gier);
      const wische = (dy: number, bilder: number): number => {
        const war = b.neigung;
        k.drehe(0, dy);
        b = bild();
        const gleich = b.neigung - war;
        for (let i = 1; i < bilder; i++) { k.drehe(0, dy); b = bild(); }
        return gleich;
      };
      const ruhe = b.neigung;
      expect(wische(3, 40), wo).toBeGreaterThan(0.01);
      const unten = b.neigung;
      expect(unten, wo).toBeGreaterThan(ruhe + 0.1);
      expect(wische(-3, 40), wo).toBeLessThan(-0.003);
      expect(b.neigung, wo).toBeCloseTo(ruhe, 1);
      // Weiter hinauf geht es hier nicht, und zurück muss man das nicht erst wieder abwischen.
      wische(-3, 40);
      expect(b.neigung, wo).toBeCloseTo(ruhe, 1);
      expect(wische(3, 40), wo).toBeGreaterThan(0.01);
      expect(b.neigung, wo).toBeCloseTo(unten, 1);
    }
  });

  it('wer im Raum hochgeschaut hat und sich an die Wand stellt, kann sofort wieder hinabschauen', () => {
    for (const [x, z, gier] of AN_DER_WAND) {
      const k = new Menschkamera(), wo = `x ${x}, z ${z}`;
      const bild = (weg: number, teil: Partial<Figurenlage> = {}) => k.bild(DT, lage({ x: x + Math.sin(gier) * weg, z: z + Math.cos(gier) * weg, ...teil }));
      k.neu(gier);
      for (let i = 0; i < 60; i++) bild(5);
      for (let i = 0; i < 30; i++) { k.drehe(0, -6); bild(5); }
      for (let i = 0; i < 75; i++) bild(5 * (1 - i / 75), { tempo: 4, winkel: gier + Math.PI });
      let b = stelle(k, () => bild(0), gier);
      for (let i = 0; i < 30; i++) b = bild(0);
      const war = b.neigung;
      for (let i = 0; i < 3; i++) {
        const ort = b.ort;
        k.drehe(0, 6);
        b = bild(0);
        expect(weit(b.ort, ort), wo).toBeLessThan(0.5);
      }
      expect(b.neigung, wo).toBeGreaterThan(war + 0.02);
    }
  });

  it.each<[string, (i: number) => [number, number]]>([
    ['beim Umsehen', (i) => [8, [0, 0, 1, 0, 0, -1][i % 6]!]],
    ['kaum merklich', (i) => [8, [0.3, 0, -0.3, 0][i % 4]!]],
    ['beim Ruhen', (i) => [0, [1, -1][i % 2]!]],
    ['langsam und leicht schräg', (i) => [1, i % 6 === 5 ? 1 : 0]],
    ['30 Punkte hinab und zurück', (i) => [0, i < 30 ? 1 : -1]],
  ])('wer hochschaut und an der Wand steht, behält den Blick nach oben, wenn der Finger zittert oder zurückkommt (%s)', (_, finger) => {
    for (const [x, z, gier] of AN_DER_WAND) {
      const k = new Menschkamera(), wo = `x ${x}, z ${z}`;
      const bild = (weg: number, teil: Partial<Figurenlage> = {}) => k.bild(DT, lage({ x: x + Math.sin(gier) * weg, z: z + Math.cos(gier) * weg, ...teil }));
      k.neu(gier);
      let b = bild(5);
      for (let i = 0; i < 60; i++) b = bild(5);
      for (let i = 0; i < 20; i++) { k.drehe(0, -6); b = bild(5); }
      const hoch = b.neigung;
      expect(hoch, wo).toBeLessThan(-0.2);
      for (let i = 0; i < 75; i++) bild(5 * (1 - i / 75), { tempo: 4, winkel: gier + Math.PI });
      stelle(k, () => bild(0), gier);
      for (let i = 0; i < 60; i++) { k.drehe(...finger(i)); bild(0); }
      for (let i = 0; i < 60; i++) b = bild(5);
      expect(Math.abs(b.neigung - hoch), wo).toBeLessThan(0.1);
    }
  });

  it.each([[0.3, 0], [0.3, 0.8], [0.45, 0.5], [0.6, 0], [0.8, 0]])('wer hochschaut und %f m vor der Rückwand hinabwischt, kommt mit demselben Weg zurück: um %f verdreht', (z, schief) => {
    const k = new Menschkamera(), bild = (weg: number, teil: Partial<Figurenlage> = {}) => k.bild(DT, lage({ x: 12, z: z + weg, ...teil }));
    k.neu(0);
    for (let i = 0; i < 60; i++) bild(5);
    for (let i = 0; i < 20; i++) { k.drehe(0, -6); bild(5); }
    for (let i = 0; i < 75; i++) bild(5 * (1 - i / 75), { tempo: 4, winkel: Math.PI });
    stelle(k, () => bild(0), schief);
    // Beim letzten Mal wischt man weiter hinauf, als man vorher hinab war: Das ändert nichts mehr.
    const [vorher, hinab, zurueck, darueber] = [0, 2, -2, -2].map((dy) => {
      let b = bild(0);
      for (let i = 0; i < 80; i++) { if (i < 20) k.drehe(0, dy); b = bild(0); }
      return b.neigung;
    }) as [number, number, number, number];
    expect(hinab - vorher).toBeGreaterThan(0.05);
    expect(Math.abs(zurueck - vorher)).toBeLessThan(0.02);
    expect(Math.abs(darueber - vorher)).toBeLessThan(0.02);
  });

  it('wer hochgeschaut hat und an der Wand weit hinabwischt, schaut danach auch im Raum hinab', () => {
    for (const [x, z, gier] of AN_DER_WAND) {
      const k = new Menschkamera();
      const bild = (weg: number, teil: Partial<Figurenlage> = {}) => k.bild(DT, lage({ x: x + Math.sin(gier) * weg, z: z + Math.cos(gier) * weg, ...teil }));
      k.neu(gier);
      for (let i = 0; i < 60; i++) bild(5);
      for (let i = 0; i < 20; i++) { k.drehe(0, -6); bild(5); }
      for (let i = 0; i < 75; i++) bild(5 * (1 - i / 75), { tempo: 4, winkel: gier + Math.PI });
      stelle(k, () => bild(0), gier);
      for (let i = 0; i < 25; i++) { k.drehe(0, 8); bild(0); }
      let b = bild(5);
      for (let i = 0; i < 60; i++) b = bild(5);
      expect(b.neigung, `x ${x}, z ${z}`).toBeGreaterThan(0.5);
    }
  });

  /** Der Daumen schwenkt um seine Wurzel, 250 Punkte entfernt: zur Seite und dabei etwas hinab, dann denselben Bogen zurück. */
  const daumenbogen = (k: Menschkamera, male: number, seite: 1 | -1, bild: () => void): void => {
    let war = { x: 0, y: 0 };
    for (let i = 1; i <= male * 48; i++) {
      const w = seite * 0.35 * Math.sin((2 * Math.PI * i) / 48), ist = { x: 250 * Math.sin(w), y: 250 * (1 - Math.cos(w)) };
      k.drehe(ist.x - war.x, ist.y - war.y);
      war = ist;
      bild();
    }
  };

  it.each([0, 0.45])('wer hochschaut und sich an der Wand fünfmal im Daumenbogen umsieht, schaut im Raum so hoch wie vorher: um %f verdreht', (schief) => {
    const orte: readonly (readonly [number, number, number])[] = [...AN_DER_WAND, [12, 0.6, 0], [12, 0.8, 0], [0.8, 0.4, 0.9]];
    for (const [x, z, gier] of orte) {
      const k = new Menschkamera();
      const bild = (weg: number, teil: Partial<Figurenlage> = {}) => k.bild(DT, lage({ x: x + Math.sin(gier) * weg, z: z + Math.cos(gier) * weg, ...teil }));
      k.neu(gier);
      let b = bild(5);
      for (let i = 0; i < 60; i++) b = bild(5);
      for (let i = 0; i < 20; i++) { k.drehe(0, -6); b = bild(5); }
      for (let i = 0; i < 30; i++) b = bild(5);
      const hoch = b.neigung;
      for (let i = 0; i < 75; i++) bild(5 * (1 - i / 75), { tempo: 4, winkel: gier + Math.PI });
      stelle(k, () => bild(0), gier + schief);
      daumenbogen(k, 5, 1, () => bild(0));
      for (let i = 0; i < 60; i++) b = bild(5);
      expect(Math.abs(b.neigung - hoch), `x ${x}, z ${z}`).toBeLessThan(0.05);
    }
  });

  it.each([[2, 2, Math.PI / 4, Math.PI / 4], [12, 2, 0.8, -Math.PI / 4]])('auch wer dabei an der Wand entlangläuft, schaut danach so hoch, als hätte er sich nicht umgesehen: x %f, z %f', (x, z, gier, stick) => {
    const danach = (male: number, seite: 1 | -1): number => {
      const { k, bild } = laeufer(x, z, gier, stick);
      for (let i = 0; i < 10; i++) bild(false);
      for (let i = 0; i < 15; i++) { k.drehe(0, -6); bild(false); }
      for (let i = 0; i < 30; i++) bild(false);
      // Rückwärts an die Wand, dann schräg an ihr entlang.
      for (let i = 0; i < 60; i++) bild(true, Math.PI);
      if (male > 0) daumenbogen(k, male, seite, () => bild(true)); else for (let i = 0; i < 240; i++) bild(true);
      return laufe(k, 2, () => ({ x: 12, z: 6.5 })).neigung;
    };
    for (const seite of [1, -1] as const) expect(Math.abs(danach(5, seite) - danach(0, seite))).toBeLessThan(0.05);
  });

  it('am Anschlag zittert das Bild nicht, auch wenn der Finger ungleichmäßig wischt', () => {
    for (const [x, z, gier] of AN_DER_WAND) for (const schief of [0, 0.4, 0.6, 0.8]) for (const dy of [-15, -6, 15]) {
      const k = new Menschkamera(), bild = () => k.bild(DT, lage({ x, z })), neigungen: number[] = [];
      k.neu(gier);
      laufe(k, 1, () => ({ x, z }));
      stelle(k, bild, gier + schief);
      for (let i = 0; i < 60; i++) { k.drehe(0, dy); bild(); }
      for (let i = 0; i < 24; i++) {
        for (let n = 0; n < [0, 1, 2, 1][i % 4]!; n++) k.drehe(0, dy);
        neigungen.push(bild().neigung);
      }
      expect(Math.max(...neigungen) - Math.min(...neigungen), `x ${x}, z ${z}, schief ${schief}, ${dy}`).toBeLessThan(0.005);
    }
  });

  it.each([12, 25, 150])('wer im Raum ganz hinabwischt (%i Punkte je Bild) und loslässt, dem federt das Bild nicht zurück', (dy) => {
    for (const z of [1.6, 2, 4]) {
      const k = new Menschkamera(), bild = () => k.bild(DT, lage({ x: 12, z }));
      k.neu(0);
      let b = laufe(k, 2, () => ({ x: 12, z }));
      for (let i = 0; i < 200 / dy; i++) { k.drehe(0, dy); b = bild(); }
      const unten = b.neigung;
      expect(unten, `z ${z}`).toBeGreaterThan(1.1);
      for (let i = 0; i < 30; i++) b = bild();
      expect(b.neigung, `z ${z}`).toBeGreaterThan(unten - 0.05);
    }
  });

  it.each([-83, -125])('wer nach oben schaut (%i Punkte) und sich an der Wand umsieht, hat die Figur danach im Bild', (hinauf) => {
    for (const [x, z, gier] of AN_DER_WAND) for (let i = -11; i <= 11; i++) {
      const k = new Menschkamera(), bild = () => k.bild(DT, lage({ x, z }));
      k.neu(gier);
      laufe(k, 1, () => ({ x, z }));
      for (let n = 0; n < 20; n++) { k.drehe(0, hinauf / 20); bild(); }
      let b = stelle(k, bild, gier + i * 0.28);
      for (let n = 0; n < 60; n++) b = bild();
      expect(b.neigung).toBeLessThan(STEIL);
      for (const seiten of [844 / 390, 1400 / 900]) {
        const zuSehen = [1.1, 0.9, 0.7, 0.5].some((y) => { const q = imBild(b, seiten, { x, y, z }); return q.vorn && Math.max(Math.abs(q.x), Math.abs(q.y)) < 1; });
        expect(zuSehen, `x ${x}, z ${z}, Blick ${(i * 0.28).toFixed(2)}`).toBe(true);
      }
    }
  });

  it.each([[0, 25], [0, -25], [18, 25], [-18, -25]])('schnelles Wischen (150 Punkte in 0,1 s) kommt ohne Nachlauf an: %i/%i je Bild', (dx, dy) => {
    const k = new Menschkamera();
    laufe(k, 1, () => ({ z: 6 }));
    for (let i = 0; i < 6; i++) {
      k.drehe(dx, dy);
      const b = k.bild(DT, lage({ z: 6 })), still = new Menschkamera();
      still.neu(0);
      for (let n = 0; n <= i; n++) still.drehe(dx, dy);
      // So stünde sie, wenn sie schon immer dorthin geschaut hätte.
      const soll = still.bild(0, lage({ z: 6 }));
      expect(weit(b.ort, soll.ort)).toBeLessThan(0.01);
      expect(b.neigung).toBeCloseTo(soll.neigung, 2);
    }
  });

  it('zeigt beim Klettern nach oben und dreht sich zur Wand', () => {
    const k = new Menschkamera();
    const b = laufe(k, 3, (t) => ({ x: 5, y: Math.min(1.5, t), amBoden: false, klettert: true, wand: -Math.PI / 2 }));
    expect(b.neigung).toBeLessThan(-0.2);
    expect(b.gier).toBeCloseTo(-Math.PI / 2, 1);
  });

  /** Läuft mit gehaltenem Stick und der Bewegung des Kerns los und schreibt die Neigung jedes Bildes in Grad auf. */
  const neigungen = (art: BauwerkArt | null, ort: BauOrt | null, start: { x: number; y: number; z: number }, blick: number, vor: 1 | -1, sekunden: number) => {
    const flaechen = art && ort ? [...baue(art, ort)] : [], umfeld = { flaechen, kletterstellen: [], voll: [], schuettelt: false };
    const k = new Menschkamera(), grad: number[] = [], halt = new Set<string>();
    let f = neueLauffigur(start, blick);
    k.neu(blick);
    for (let i = 0; i < sekunden / DT; i++) {
      const s = i < 30 ? 0 : vor;
      if (i % 2 === 0) f = menschSchritt(f, { ...stickZuWelt(0, s, k.stickgier(0, s)), springen: false }, umfeld, TAKT).figur;
      if (f.klettertAn) halt.add(f.klettertAn);
      if (f.hochzug) halt.add(f.hochzug.auf);
      const { x, y, z, winkel, tempo, amBoden } = f;
      grad.push((k.bild(DT, { x, y, z, winkel, tempo, amBoden, ...haltVon(f, winkel, KLETTERSTELLEN) }, flaechen).neigung * 180) / Math.PI);
    }
    return { min: Math.min(...grad), max: Math.max(...grad), halt: [...halt] };
  };
  const DACH: BauOrt = { x: 3.8, y: 0, z: 7, viertel: 0, hoehe: 0 }, RAMPE: BauOrt = { x: 14.5, y: 0, z: 6.3, viertel: 3, hoehe: 2.5 };
  /** `vorher`: So weit kippte der Blick in genau diesem Lauf, solange jeder kurze Halt als Klettern zählte. Ausgangslage sind 16 Grad. */
  it.each([
    { wo: 'rückwärts vom Pappdach, die Leiter nur gestreift', art: 'pappdach', ort: DACH, start: { x: 3.8, y: 1.7, z: 7 }, blick: 75, vor: -1, halt: 'leiter-links', vorher: -11 },
    { wo: 'vom Pappdach über die Leiter auf E1', art: 'pappdach', ort: DACH, start: { x: 3.8, y: 1.7, z: 7 }, blick: -120, vor: 1, halt: 'e1-links', vorher: -10 },
    { wo: 'vom Pappdach herunter an eine Kante', art: 'pappdach', ort: DACH, start: { x: 3.8, y: 1.7, z: 7 }, blick: 75, vor: 1, halt: 'moebel-3', vorher: -6 },
    { wo: 'rückwärts von der Rampe über die Insel das Netz hinab', art: 'rampe', ort: RAMPE, start: { x: 14.9, y: 2.22, z: 6.3 }, blick: 120, vor: -1, halt: 'netz', vorher: -20 },
    { wo: 'dasselbe schräger', art: 'rampe', ort: RAMPE, start: { x: 14.9, y: 2.22, z: 6.3 }, blick: 135, vor: -1, halt: 'netz', vorher: -20 },
    { wo: 'rückwärts die Rampe hinab an die Leiter', art: 'rampe', ort: RAMPE, start: { x: 14.9, y: 2.22, z: 6.3 }, blick: -90, vor: -1, halt: 'leiter-rechts', vorher: -12 },
  ] as const)('ein kurzer Halt kippt den Blick nicht nach oben: $wo (vorher bis $vorher Grad)', ({ art, ort, start, blick, vor, halt }) => {
    const n = neigungen(art, ort, start, (blick * Math.PI) / 180, vor, 2.1);
    // Ohne den Halt prüfte die Probe nichts.
    expect(n.halt).toContain(halt);
    expect(n.min).toBeGreaterThan(15.9);
    // Hinab darf sie, wo eine Wand oder ein Dach hinter ihr steht, aber nur ein Stück.
    expect(n.max).toBeLessThan(25);
  });
  it('eine ganze Leiter hinauf schaut sie weiter nach oben', () => {
    const n = neigungen(null, null, { x: 5, y: 0, z: 6 }, -Math.PI / 2, 1, 3);
    expect(n.halt).toEqual(['leiter-links', 'e1-links']);
    expect(n.min).toBeLessThan(-15);
  });

  it('ein Sprung kommt im Bild gedämpft an', () => {
    const k = new Menschkamera(), ruhig = laufe(k, 1, () => ({})).ort.y;
    let hoch = 0;
    laufe(k, 0.5, (t) => { const y = Math.max(0, 6 * t - 12 * t * t); hoch = Math.max(hoch, k.bild(0, lage({ y, amBoden: false })).ort.y); return { y, amBoden: false }; });
    // Die Figur steigt 0,75 m.
    expect(hoch - ruhig).toBeLessThan(0.68);
  });

  it('auf dem Pappdach steht sie nie unter dem Dach, auch nicht beim Blick hinauf oder im Sprung', () => {
    const dach = baue('pappdach', { x: 9, y: 0, z: 7.5, viertel: 0, hoehe: 0 }), oben = BAUMASS.pappdach.h;
    for (const kipp of [-400, 0, 400]) for (const dz of [-1, 0, 1]) {
      const k = new Menschkamera();
      k.drehe(0, kipp);
      for (let t = 0; t < 2; t += DT) {
        const sprung = t > 1 ? Math.max(0, 6 * (t - 1) - 12 * (t - 1) ** 2) : 0;
        const b = k.bild(DT, lage({ y: oben + sprung, z: 7.5 + dz, amBoden: sprung === 0 }), dach);
        expect(b.ort.y, `Blick ${kipp}, ${dz} m neben der Mitte`).toBeGreaterThan(oben + 0.2);
      }
    }
  });
  it('unter dem Pappdach hebt das Dach sie nicht an', () => {
    const dach = baue('pappdach', { x: 9, y: 0, z: 7.5, viertel: 0, hoehe: 0 }), k = new Menschkamera(), ohne = new Menschkamera();
    for (let i = 0; i < 60; i++) expect(k.bild(DT, lage(), dach)).toEqual(ohne.bild(DT, lage()));
  });
  it('am Fuß der Rampe springt sie nicht auf deren Oberkante', () => {
    // Steigt nach -z: Im Kern steht als Höhe dann das obere Ende.
    const rampe = baue('rampe', { x: 9, y: 0, z: 5, viertel: 2, hoehe: 2.5 });
    expect(rampe[0]!.y).toBe(2.5);
    const fuss = rampe[0]!.z + rampe[0]!.t / 2;
    for (const gier of [0, Math.PI / 2, Math.PI]) {
      const k = new Menschkamera(), z = fuss - 0.2;
      k.neu(gier);
      // Steil hinauf geschaut, dann entscheidet allein der Boden über die Höhe.
      k.drehe(0, -400);
      let hoch = 0;
      for (let i = 0; i < 60; i++) hoch = Math.max(hoch, k.bild(DT, lage({ y: hoeheAuf(rampe[0]!, 9, z), z, winkel: gier }), rampe).ort.y);
      expect(hoch).toBeLessThan(1.3);
    }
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
  const nach = (x: number, y: number, z: number, gebaut: readonly Flaeche[] = []) => { const l = Math.hypot(x - von.x, y - von.y, z - von.z); return strahlAufArena(von, { x: (x - von.x) / l, y: (y - von.y) / l, z: (z - von.z) / l }, gebaut); };
  const daneben = (x: number, y: number, z: number, gebaut: readonly Flaeche[]): number => { const p = nach(x, y, z, gebaut)!; return Math.hypot(p.x - x, p.z - z); };
  it('trifft Pappdach und schwebenden Korb dort, wo man sie sieht', () => {
    const dach = baue('pappdach', { x: 8, y: 0, z: 6.5, viertel: 0, hoehe: 0 }), korb = baue('ballonkorb', { x: 7, y: 0, z: 1.3, viertel: 2, hoehe: 7.5 }, 5);
    expect(daneben(8, 1.7, 6.5, dach)).toBeLessThan(0.05);
    expect(daneben(7, 5, 1.3, korb)).toBeLessThan(0.05);
    // Ohne die Flächen ginge es weit vorbei; der Kern verzeiht 0,8 m.
    expect(daneben(8, 1.7, 6.5, [])).toBeGreaterThan(0.8);
    expect(daneben(7, 5, 1.3, [])).toBeGreaterThan(0.8);
    // Neben dem Dach bleibt es der Boden.
    const p = nach(8, 0, 9, dach)!;
    expect(Math.hypot(p.x - 8, p.z - 9)).toBeLessThan(1e-6);
    expect(p).toEqual(nach(8, 0, 9));
  });
  // An Stellen, die man von hier frei sieht: Hinter dem Rand oder einem Glas träfe der Strahl zu Recht die.
  it.each([[0, 8, 9], [1, 21, 6.3], [2, 5.9, 2.6], [3, 3, 6.3]] as const)('trifft die Rampe auf ihrer Schräge, Viertel %i', (viertel, ox, oz) => {
    const ort: BauOrt = { x: ox, y: 0, z: oz, viertel, hoehe: 2.5 }, rampe = baue('rampe', ort), r = grundriss('rampe', ort);
    for (const y of [0.5, 1.25, 2]) {
      const teil = (rampe[0]!.schraege!.y1 > rampe[0]!.y ? y : 2.5 - y) / 2.5 - 0.5, laengsX = rampe[0]!.schraege!.achse === 'x';
      const x = r.x + (laengsX ? teil * r.b : 0), z = r.z + (laengsX ? 0 : teil * r.t);
      expect(hoeheAuf(rampe[0]!, x, z)).toBeCloseTo(y);
      expect(daneben(x, y, z, rampe)).toBeLessThan(0.05);
    }
  });
  it('das Nächste am Auge gewinnt: Plattform vor Dach darunter, Dach vor Plattform darunter', () => {
    const unten = baue('pappdach', { x: 12, y: 0, z: 6.7, viertel: 0, hoehe: 0 }), drauf = baue('pappdach', { x: 12, y: 2.5, z: 6.7, viertel: 0, hoehe: 0 });
    expect(daneben(12, 2.5, 6.7, unten)).toBeLessThan(0.05);
    expect(daneben(12, 4.2, 6.7, drauf)).toBeLessThan(0.05);
  });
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
