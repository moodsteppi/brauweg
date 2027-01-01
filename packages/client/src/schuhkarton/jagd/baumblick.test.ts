/** Den Riesenbaum hinauf: Auf jedem Pilz liegt der nächste mitten im Bild, und beim Hinaufspringen reißt und kreiselt nichts. */
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BAUMPILZE, EICHHORNAST } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import { describe, expect, it } from 'vitest';

import { baumziel } from './baumblick';
import { kurz, Menschkamera, richtungAus, type Figurenlage, type Kameralage } from './kamera';

const DT = 1 / 60, lage = (p: Punkt3, m: Partial<Figurenlage> = {}): Figurenlage => ({ x: p.x, y: p.y, z: p.z, winkel: 0, tempo: 0, ...m });
const STUFEN: readonly Punkt3[] = [...BAUMPILZE, EICHHORNAST.von, EICHHORNAST.bis], oben = BAUMPILZE.length - 1;
const stehe = (k: Menschkamera, s: number, f: Figurenlage, seiten: number): Kameralage => { let b = k.bild(0, f, seiten, false, null, baumziel(f)); for (let t = 0; t < s; t += DT) b = k.bild(DT, f, seiten, false, null, baumziel(f)); return b; };
const gierZu = (a: Punkt3, b: Punkt3): number => Math.atan2(b.x - a.x, b.z - a.z);
function imBild(b: Kameralage, seiten: number, p: Punkt3): { x: number; y: number; tief: number } {
  const r = richtungAus(b.gier, b.neigung), d = { x: p.x - b.ort.x, y: p.y - b.ort.y, z: p.z - b.ort.z }, s = Math.sin(b.neigung), tief = d.x * r.x + d.y * r.y + d.z * r.z, h = Math.tan((b.oeffnung * Math.PI) / 360) * tief;
  return { x: (-d.x * Math.cos(b.gier) + d.z * Math.sin(b.gier)) / h / seiten, y: (d.x * Math.sin(b.gier) * s + d.y * Math.cos(b.neigung) + d.z * Math.cos(b.gier) * s) / h, tief };
}

describe('Den Riesenbaum hinauf', () => {
  it('auf jedem Pilz ist der nächste das Ziel, auf dem obersten der Ast, und am Boden keines', () => {
    for (let i = 0; i <= oben; i++) expect(baumziel(BAUMPILZE[i]!)).toMatchObject({ x: STUFEN[i + 1]!.x, z: STUFEN[i + 1]!.z });
    expect(baumziel(EICHHORNAST.von)).toMatchObject({ x: EICHHORNAST.bis.x, z: EICHHORNAST.bis.z });
    // Dasselbe Ziel ist immer dasselbe: Sonst gälte nie, was man selbst gewischt hat.
    expect(baumziel(BAUMPILZE[3]!)).toBe(baumziel({ ...BAUMPILZE[3]!, x: BAUMPILZE[3]!.x + 0.3 }));
    expect(baumziel({ ...BAUMPILZE[3]!, y: BAUMPILZE[3]!.y + 0.6 })).toBe('flug');
    expect(baumziel({ ...BAUMPILZE[0]!, y: 0 })).toBeNull(); expect(baumziel({ x: 47, y: 2, z: 14 })).toBeNull();
  });

  it.each([['quer', 844 / 390], ['hochkant', 390 / 844]])('nach einer Sekunde liegt der nächste im Bild, wohin man vorher auch geschaut hat: %s', (_, seiten) => {
    for (let gier = -3; gier < 3.1; gier += 1.1) for (let i = 0; i <= oben + 1; i++) {
      const k = new Menschkamera(), a = STUFEN[i]!, ziel = STUFEN[i + 1]!; k.neu(gier);
      const b = stehe(k, 1.3, lage(a), seiten), q = imBild(b, seiten, ziel), wo = `Stufe ${i + 1}, Blick von ${gier.toFixed(1)}`;
      expect(Math.abs(kurz(k.gier - gierZu(a, ziel))), wo).toBeLessThan(0.05);
      expect(q.tief, wo).toBeGreaterThan(1); expect(Math.abs(q.x), wo).toBeLessThan(0.2); expect(Math.abs(q.y), wo).toBeLessThan(0.75);
    }
  });

  it('im Sprung bleibt sie ruhig, nach der Landung dreht sie weich weiter, und wieder unten schaut sie wie vorher', () => {
    const k = new Menschkamera(), seiten = 844 / 390; k.neu(0.4); k.drehe(0, 60);
    const vorher = stehe(k, 1, lage({ x: BAUMPILZE[0]!.x + 2, y: 0, z: BAUMPILZE[0]!.z }), seiten).neigung;
    stehe(k, 3, lage(BAUMPILZE[0]!), seiten); let war = k.gier;
    for (let i = 0; i < oben; i++) {
      const a = BAUMPILZE[i]!, b = BAUMPILZE[i + 1]!, hin = k.gier;
      for (let u = 0.05; u < 1; u += 0.05) { const f = lage({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + 0.86 * u + 2 * Math.sin(Math.PI * u) }, { tempo: 5, winkel: gierZu(a, b) }); k.bild(DT, f, seiten, false, null, baumziel(f)); }
      expect(Math.abs(kurz(k.gier - hin))).toBeLessThan(0.05); war = k.gier;
      for (let t = 0; t < 1; t += DT) { k.bild(DT, lage(b), seiten, false, null, baumziel(b)); expect(Math.abs(kurz(k.gier - war))).toBeLessThan(0.06); war = k.gier; }
    }
    expect(stehe(k, 3, lage({ x: BAUMPILZE[0]!.x + 2, y: 0, z: BAUMPILZE[0]!.z }), seiten).neigung).toBeCloseTo(vorher, 1);
  });

  it('wer selbst wischt, behält den Blick, solange der Finger liegt', () => {
    const k = new Menschkamera(), f = lage(BAUMPILZE[4]!); k.neu(0); stehe(k, 1.5, f, 2);
    k.halte(true); k.drehe(200, 0); const mein = k.gier;
    stehe(k, 3, f, 2); expect(k.gier).toBeCloseTo(mein, 3);
    k.halte(false); stehe(k, 4, f, 2); expect(Math.abs(kurz(k.gier - gierZu(f, BAUMPILZE[5]!)))).toBeLessThan(0.05);
  });
});
