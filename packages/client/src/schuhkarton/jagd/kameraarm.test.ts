// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { inHoehle } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { FEST, imIrrgang, imKarton, inMauer, istFrei, KARTON, MOEBEL, SCHRANK } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Flaeche, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Menschkamera, type Figurenlage } from './kamera';
import { freierArm, HAELT_AUF } from './kameraarm';

const DT = 1 / 60, QUER = 844 / 390, HOCHKANT = 390 / 844;
const lage = (m: Partial<Figurenlage>): Figurenlage => ({ x: 47, y: 0, z: 14, winkel: 0, tempo: 0, ...m });
const steckt = (p: Punkt3, f: Flaeche, luft = 0): boolean => Math.abs(p.x - f.x) < f.b / 2 + luft && Math.abs(p.z - f.z) < f.t / 2 + luft && p.y < f.y + luft && p.y > f.y - f.dicke - luft;
const weit = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('Wie weit die Kamera zurückkann', () => {
  const kiste: Flaeche = { id: 'kiste', x: 0, z: -3, b: 2, t: 2, y: 3, dicke: 3 }, auge = { x: 0, y: 1.1, z: 0 };

  it('hält kurz vor dem, was hinter der Figur steht, und nur davor', () => {
    expect(freierArm(auge, { x: 0, y: 1.1, z: -4 }, [kiste]) * 4).toBeCloseTo(1.75, 5);
    expect(freierArm(auge, { x: 0, y: 1.1, z: 4 }, [kiste])).toBe(1);
    expect(freierArm(auge, { x: 3, y: 1.1, z: -4 }, [kiste])).toBe(1);
    // Darüber hinweg und darunter hindurch.
    expect(freierArm(auge, { x: 0, y: 7, z: -4 }, [kiste])).toBe(1);
    expect(freierArm(auge, { x: 0, y: 1.1, z: -4 }, [{ ...kiste, y: 3, dicke: 1 }])).toBe(1);
  });

  it('wer daran lehnt und daran entlangschaut, hat den ganzen Weg, und wer darin steckt, auch', () => {
    const lehnt = { x: 1.1, y: 1.1, z: -3 };
    expect(freierArm(lehnt, { x: 1.1, y: 1.1, z: 5 }, [kiste])).toBe(1);
    expect(freierArm(lehnt, { x: 5, y: 1.1, z: -3 }, [kiste])).toBe(1);
    expect(freierArm(lehnt, { x: -5, y: 1.1, z: -3 }, [kiste])).toBeLessThan(0.02);
    expect(freierArm({ x: 0, y: 1.1, z: -3 }, { x: 5, y: 1.1, z: -3 }, [kiste])).toBe(1);
  });
});

describe('Die Kamera des Menschen vor Möbeln und Wänden', () => {
  it.each([['quer', QUER, 2.1], ['hochkant', HOCHKANT, 2.6]] as const)('steckt nur dort in etwas, wo sonst nicht einmal der kleinste Abstand bliebe: %s', (_, seiten, nah) => {
    let gefragt = 0, darin = 0;
    for (let x = 1.7; x < 69; x += 2.3) for (let z = 1.3; z < 46; z += 2.1) {
      if (!istFrei(x, 0, z, FEST) || inMauer(x, z) || imIrrgang({ x, z }) || inHoehle({ x, y: 0, z })) continue;
      for (let gier = -3; gier < 3.1; gier += 0.8) {
        const k = new Menschkamera(); k.neu(gier);
        const b = k.bild(0, lage({ x, z }), seiten), auge = { x, y: 1.1, z };
        gefragt++;
        // Ganz nah kommt sie nie: Dann ist, was im Weg steht, im Ganzen weg (freiblick.ts).
        expect(weit(b.ort, auge)).toBeGreaterThan(nah - 0.4);
        if (HAELT_AUF.some((f) => steckt(b.ort, f))) { darin++; expect(weit(b.ort, auge), `${x.toFixed(1)}/${z.toFixed(1)} ${gier.toFixed(1)}: ${HAELT_AUF.find((f) => steckt(b.ort, f))!.id}`).toBeLessThan(nah + 0.01); }
      }
    }
    expect(gefragt).toBeGreaterThan(2000);
    expect(darin / gefragt).toBeLessThan(0.16);
  });

  it('mitten im Schuhkarton bleibt sie darin, wohin man auch schaut', () => {
    for (let gier = -3; gier < 3.1; gier += 0.25) {
      const k = new Menschkamera(); k.neu(gier);
      expect(imKarton(k.bild(0, lage({ x: (KARTON.x0 + KARTON.x1) / 2, z: (KARTON.z0 + KARTON.z1) / 2 }), HOCHKANT).ort)).toBe(true);
    }
  });

  it('rückt zügig heran und gemächlich wieder weg, und das Bild springt dabei nie', () => {
    const sofa = MOEBEL.find((m) => m.art === 'riesensofa')!, k = new Menschkamera(), vor = (z: number) => lage({ x: sofa.x - 2, z, tempo: 4 });
    k.neu(0);
    // Vom Sofa weg, die Kamera dahinter: erst dicht daran, dann mit immer mehr Platz.
    let war = k.bild(0, vor(27.9), QUER), arm = 0;
    for (let z = 27.9; z < 30.5; z += 4.8 * DT) { const b = k.bild(DT, vor(z), QUER); expect(weit(b.ort, war.ort)).toBeLessThan(0.2); arm = weit(b.ort, { x: b.ort.x, y: 1.1, z }); war = b; }
    expect(arm).toBeGreaterThan(2);
    for (let t = 0; t < 3; t += DT) { const b = k.bild(DT, vor(30.5), QUER); expect(weit(b.ort, war.ort)).toBeLessThan(0.1); war = b; }
  });

  it('im Kleiderschrank schaut sie von oben hinein und weicht keiner Wand aus', () => {
    const k = new Menschkamera(), ort = { x: SCHRANK.x0 + 1, z: SCHRANK.z0 + 1 }, b = k.bild(0, lage(ort), QUER, false, null, null, true);
    expect(weit(b.ort, { ...ort, y: 1.1 })).toBeGreaterThan(4.9);
  });
});
