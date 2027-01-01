// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { BECKEN, RIFFHOEHLE, RIFFSIMS, WASSERHAUT, WASSERSPIEGEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { kurz, type Kameralage } from './kamera';
import { IM_BECKEN, Wasserkamera } from './wasserkamera';

const DT = 1 / 60;
const GERAETE: readonly (readonly [string, number])[] = [['hochkant', 390 / 844], ['quer', 844 / 390]];
const SONST: Kameralage = { ort: { x: 50, y: 6, z: 50 }, gier: 0, neigung: 0.4, oeffnung: 60 };
const mitte = (f: Punkt3): Punkt3 => ({ ...f, y: f.y + 0.9 });
/** Ist dort Wasser, und weder Glas noch Fels? */
const frei = (p: Punkt3): boolean =>
  p.x > BECKEN.x0 + BECKEN.glas && p.x < BECKEN.x1 && p.z > BECKEN.z0 + BECKEN.glas && p.z < BECKEN.z1 && p.y > 0 && p.y < WASSERSPIEGEL
  && !IM_BECKEN.some((k) => Math.abs(p.x - k.x) < k.b / 2 && Math.abs(p.z - k.z) < k.t / 2 && p.y < k.y && p.y > k.y - k.dicke);
/** Steht sie ruhig, nachdem der Finger dorthin gedreht hat. */
const ruhig = (f: Punkt3, gier: number, gehoben: number, seiten: number, fisch = false): Kameralage => {
  const k = new Wasserkamera(); let b = k.bild(0, f, true, fisch, gier, SONST, seiten, gehoben).lage;
  for (let i = 0; i < 90; i++) b = k.bild(DT, f, true, fisch, gier, SONST, seiten).lage;
  return b;
};
/** Überall im offenen Wasser, dicht an jeder Scheibe, auf dem Riff und in der Höhle. */
const STELLEN: readonly (readonly [string, Punkt3])[] = [
  ...[47.8, 52.5, 57.8, 63.4].flatMap((x) => [58.3, 59.4, 63.4].flatMap((z) => [0.1, 3.4, 6.2, 9.9].map((y) => [`offen ${x}/${y}/${z}`, { x, y, z }] as const))).filter(([, p]) => frei(mitte(p)) && frei(p)),
  ['Höhle', { x: (RIFFHOEHLE.x0 + RIFFHOEHLE.x1) / 2, y: 0.02, z: 62 }], ['Höhle hinten', { x: RIFFHOEHLE.x0 + 0.6, y: 0.02, z: 60.7 }], ['Höhlenmund', { x: RIFFHOEHLE.x1 + 0.1, y: 0.02, z: 62 }], ['Riffsims', { x: 49, y: RIFFSIMS.hoehe, z: 62.6 }],
];

describe('Kamera im Aquarium', () => {
  for (const [name, seiten] of GERAETE) it(`bleibt im Wasser, wohin man auch schaut, und ihn sieht man immer: ${name}`, () => {
    expect(STELLEN.length).toBeGreaterThan(35);
    for (const [wo, f] of STELLEN) for (let r = 0; r < 12; r++) for (const gehoben of [-1.3, 0, 0.9]) for (const fisch of [false, true]) {
      const b = ruhig(f, (r * Math.PI) / 6, gehoben, seiten, fisch), a = mitte(f), was = `${wo}, Blick ${r * 30} Grad, gehoben ${gehoben}${fisch ? ', mit Fisch' : ''}`;
      for (let i = 1; i <= 24; i++) { const t = i / 24, p = { x: a.x + (b.ort.x - a.x) * t, y: a.y + (b.ort.y - a.y) * t, z: a.z + (b.ort.z - a.z) * t }; if (!frei(p)) expect.fail(`${was}: bei ${[p.x, p.y, p.z].map((n) => n.toFixed(2)).join('/')} ist Glas oder Fels`); }
      const weit = Math.hypot(b.ort.x - a.x, b.ort.y - a.y, b.ort.z - a.z);
      expect(weit, was).toBeGreaterThan(0.5); expect(weit, was).toBeLessThan(6.1);
      // Er steht in der Mitte vom Bild.
      expect(Math.abs(kurz(Math.atan2(a.x - b.ort.x, a.z - b.ort.z) - b.gier)) * Math.cos(b.neigung), was).toBeLessThan(0.02);
    }
  }, 60_000);
  it('in der Höhle rückt sie dicht an ihn heran, im Freien steht sie weiter weg, und mit einem Fisch noch weiter', () => {
    const weit = (f: Punkt3, fisch = false): number => { const b = ruhig(f, Math.PI / 2, 0, 390 / 844, fisch), a = mitte(f); return Math.hypot(b.ort.x - a.x, b.ort.y - a.y, b.ort.z - a.z); };
    const hoehle = weit({ x: 50, y: 0.02, z: 62 }), offen = weit({ x: 58, y: 5, z: 60.5 });
    expect(hoehle).toBeLessThan(2); expect(offen).toBeGreaterThan(4); expect(weit({ x: 58, y: 5, z: 60.5 }, true)).toBeGreaterThan(offen + 1);
  });
  for (const [name, seiten] of GERAETE) it(`dreht man sich im Kreis, gleitet sie um ihn herum, und das Bild reißt nicht: ${name}`, () => {
    for (const f of [{ x: 56, y: 4, z: 58.4 }, { x: 57.8, y: 8, z: 60.8 }, { x: 50, y: 0.02, z: 62 }, { x: 63.3, y: 9, z: 63.3 }]) {
      const k = new Wasserkamera(); let gier = 0, war: Kameralage | null = null;
      for (let i = 0; i < 420; i++) {
        gier = kurz(gier + 0.03); const b = k.bild(DT, f, true, false, gier, SONST, seiten);
        // Der Stick richtet sich nach dem Bild.
        if (i > 60) expect(Math.abs(kurz(gier + b.dreht - b.lage.gier))).toBeLessThan(1e-6);
        if (war && i > 60) { const v = Math.hypot(b.lage.ort.x - war.ort.x, b.lage.ort.y - war.ort.y, b.lage.ort.z - war.ort.z) / DT; expect(v, `bei ${f.x}/${f.y}/${f.z}, Bild ${i}`).toBeLessThan(28); }
        war = b.lage;
      }
    }
  });
  it('durch die Wasserhaut gleitet sie hinüber und draußen wieder zurück', () => {
    const k = new Wasserkamera(), { unten } = WASSERHAUT, f = { x: (unten.x0 + unten.x1) / 2, y: 0.02, z: BECKEN.z0 + 0.6 };
    expect(k.bild(DT, f, false, false, 0, SONST, 1).lage).toBe(SONST);
    let war = SONST;
    for (let i = 0; i < 60; i++) { const b = k.bild(DT, f, true, false, 0, SONST, 1).lage; expect(Math.hypot(b.ort.x - war.ort.x, b.ort.y - war.ort.y, b.ort.z - war.ort.z)).toBeLessThan(1); war = b; }
    expect(k.an).toBe(true);
    for (let i = 0; i < 60; i++) war = k.bild(DT, f, false, false, 0, SONST, 1).lage;
    expect(k.an).toBe(false); expect(war).toBe(SONST);
  });
  it('steigt er, schaut sie mit hinauf; mit weniger Bewegung wechselt sie ohne Flug', () => {
    const k = new Wasserkamera(); let y = 2, b = k.bild(DT, { x: 58, y, z: 60.5 }, true, false, 0, SONST, 1).lage; const vorher = b.neigung;
    for (let i = 0; i < 90; i++) { y += 2.5 * DT; b = k.bild(DT, { x: 58, y, z: 60.5 }, true, false, 0, SONST, 1).lage; }
    expect(b.neigung).toBeLessThan(vorher - 0.1);
    const s = new Wasserkamera(true); s.bild(DT, { x: 58, y: 3, z: 60.5 }, true, false, 0, SONST, 1); expect(s.an).toBe(true); s.bild(DT, { x: 58, y: 3, z: 57 }, false, false, 0, SONST, 1); expect(s.an).toBe(false);
  });
});
