// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { TUNNELLUKE, VERBINDUNG as V } from '@brauweg/schuhkarton-kern/jagd/grund';

import { ENGEN, steckt, type Enge } from './gangkamera';
import { kurz, Menschkamera, type Figurenlage, type Kameralage } from './kamera';
import { KAEMPFER } from './modelle/gangbogen';

const DT = 1 / 60;
const GERAETE: readonly (readonly [string, number])[] = [['hochkant', 390 / 844], ['quer', 844 / 390]];
type Ort = { x: number; y: number; z: number };
const lage = (m: Partial<Figurenlage>): Figurenlage => ({ x: 0, y: 0, z: 0, winkel: 0, tempo: 0, ...m });
const ort = (e: Enge, l: number, q: number, y = 0): Ort => (e.achse === 'x' ? { x: e.x + l, y, z: e.z + q } : { x: e.x + q, y, z: e.z + l });
const innen = (e: Enge, p: Ort): readonly [number, number] => (e.achse === 'x' ? [p.x - e.x, p.z - e.z] : [p.z - e.z, p.x - e.x]);
/** So hoch ist der Gang dort, so weit neben seiner Mitte. */
const dach = (e: Enge, q: number): number => (Math.abs(q) >= e.halb ? 0 : e.rund ? KAEMPFER + (e.hoch - KAEMPFER) * Math.sqrt(1 - (q / e.halb) ** 2) : e.hoch);
const tunnel = ENGEN.find((e) => e.name === 'spinnentunnel')!, luke = ENGEN.find((e) => e.name === 'luke')!;
/** Ist dort Luft? Über die Enden eines Heckengangs hinaus gilt jeder Punkt. Die Luke mündet in den Tunnel, ihr Gewölbe geht bis zu dessen Mitte; vor beiden liegen Zimmer. */
const frei = (e: Enge, p: Ort): boolean => {
  if (p.y <= 0) return false;
  if (!e.rund) { const [l, q] = innen(e, p); return Math.abs(l) > e.lang || p.y < dach(e, q); }
  if (p.x < V.x0 || p.x > V.x1 || p.z < luke.z - luke.lang) return true;
  return (p.z > V.z0 && p.z < V.z1 && p.y < dach(tunnel, innen(tunnel, p)[1])) || (p.z < tunnel.z && p.y < dach(luke, innen(luke, p)[1]));
};
/** Steht sie ruhig, nachdem der Finger dorthin gedreht hat. */
const ruhig = (f: Figurenlage, gier: number, wischen: number, seiten: number): ReturnType<Menschkamera['bild']> => { const k = new Menschkamera(); k.neu(gier); k.halte(true); k.drehe(0, wischen); let b = k.bild(0, f, seiten); for (let i = 0; i < 50; i++) b = k.bild(DT, f, seiten); return b; };

describe('Kamera in engen Gängen', () => {
  it('kennt jeden Heckengang, den Spinnentunnel und seine Luke', () => {
    expect(ENGEN.length).toBeGreaterThan(3);
    expect(luke.halb * 2).toBeCloseTo(TUNNELLUKE.bis - TUNNELLUKE.von);
    for (const e of ENGEN) { expect(steckt(e, ort(e, 0, 0), 2), e.name).toBe(1); expect(steckt(e, ort(e, e.lang + 2.1, 0), 2), e.name).toBe(0); expect(steckt(e, ort(e, 0, 0, 2), 2), e.name).toBe(0); }
  });
  for (const [name, seiten] of GERAETE) it(`bleibt darin, wohin man auch schaut, auch im Sprung, und ihn sieht man immer: ${name}`, () => {
    for (const e of ENGEN) for (const l of [-e.lang + 0.3, 0, e.lang - 0.3]) for (const q of [-e.halb + 0.35, 0, e.halb - 0.35]) for (const y of [0, 0.6]) for (let r = 0; r < 8; r++) for (const w of [-400, 400]) {
      const f = ort(e, l, q, y), b = ruhig(lage(f), (r * Math.PI) / 4, w, seiten), wo = `${e.name} längs ${l.toFixed(1)} quer ${q.toFixed(1)} hoch ${y} Blick ${r * 45} Grad, gewischt ${w}`, kopf = { ...f, y: y + 0.75 };
      for (let i = 1; i <= 24; i++) { const t = i / 24, p = { x: kopf.x + (b.ort.x - kopf.x) * t, y: kopf.y + (b.ort.y - kopf.y) * t, z: kopf.z + (b.ort.z - kopf.z) * t }; if (!frei(e, p)) expect.fail(`${wo}: bei ${[p.x, p.y, p.z].map((n) => n.toFixed(2)).join(' / ')} ist Wand`); }
      const weit = Math.hypot(b.ort.x - f.x, b.ort.y - f.y - 0.6, b.ort.z - f.z);
      expect(weit, wo).toBeGreaterThan(0.85); expect(weit, wo).toBeLessThan(2.1);
      expect(b.figurZeigen, wo).toBe(true);
    }
  }, 60_000);
  it('dreht man sich darin im Kreis, wandert sie mit, und der Stick geht immer dahin, wohin das Bild zeigt', () => {
    const k = new Menschkamera(), f = lage(ort(tunnel, 2, 0.2)); k.neu(Math.PI / 2); let war: Kameralage | null = null;
    for (let i = 0; i < 500; i++) {
      k.halte(true); k.drehe(6, 0); const b = k.bild(DT, f, 390 / 844);
      if (i > 60) expect(Math.abs(kurz(b.gier - k.blickgier)), `Bild ${i}`).toBeLessThan(0.9);
      if (war && i > 60) expect(Math.hypot(b.ort.x - war.ort.x, b.ort.y - war.ort.y, b.ort.z - war.ort.z) / DT, `Bild ${i}`).toBeLessThan(26);
      war = b;
    }
    for (let i = 0; i < 90; i++) war = k.bild(DT, f, 390 / 844);
    expect(Math.abs(kurz(war!.gier - k.blickgier))).toBeLessThan(0.02);
  });
});
