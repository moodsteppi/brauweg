/** Die beiden Gummimännchen im Wohnzimmer sind Zier: Sie bleiben an ihrer Wand, stoßen an nichts, was dort hängt oder steht, und springen nie von einer Stelle zur nächsten. */
import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Haus } from './formen';
import { Gummimaennchen } from './gummimaennchen';
import { RAUM } from './zimmer';

/** Nur Knochen und die Punkte, die daran gebaut werden, ohne das Haus. */
function maenner(sanft: boolean): { g: Gummimaennchen; huelle: (nr: number) => Box3; mitte: (nr: number) => Vector3 } {
  const knochen: { name: string; matrix: Matrix4; punkte: [Vector3, number][] }[] = [];
  let hier = new Matrix4(), jetzt = knochen[0]!;
  const merke = (p: readonly number[], r: number): void => { jetzt.punkte.push([new Vector3(p[0], p[1], p[2] ?? 0).applyMatrix4(hier), r]); };
  const k = {
    gelenk: (name: string) => { const b = { name, matrix: new Matrix4(), punkte: [] }; knochen.push(b); return b; }, an: (b: typeof jetzt, bau: () => void) => { jetzt = b; bau(); }, stueck: (bau: () => void) => bau(),
    bei: (m: Matrix4, bau: () => void) => { const vorher = hier; hier = vorher.clone().multiply(m); bau(); hier = vorher; }, zug: () => {}, kugel: (r: number) => merke([0, 0, 0], r),
    schlauch: (p: readonly (readonly number[])[], r: (t: number) => number) => p.forEach((q, i) => merke(q, r(i / (p.length - 1)))),
  };
  const g = new Gummimaennchen({ wohnzimmer: { k } } as unknown as Haus, sanft), von = (nr: number) => knochen.filter((b) => b.name.startsWith(`gummi-${nr}`));
  return { g, mitte: (nr) => new Vector3().setFromMatrixPosition(von(nr)[0]!.matrix), huelle: (nr) => { const b = new Box3(); for (const { matrix, punkte } of von(nr)) for (const [p, r] of punkte) { const q = p.clone().applyMatrix4(matrix); b.expandByPoint(q.clone().addScalar(-r * 0.5)); b.expandByPoint(q.addScalar(r * 0.5)); } return b; } };
}
const w = RAUM.wohnzimmer;

describe('Gummimännchen im Wohnzimmer', () => {
  it('sie bleiben zwischen Bild und Garnregal, unter der Leiste, über dem Sofa und kommen sich nicht in die Quere', () => {
    const { g, huelle } = maenner(false), lehne = Math.max(...MOEBEL.filter((m) => m.z - w.z0 < 5 && m.z > w.z0 && m.x > 13 && m.x < 17).map((m) => m.y));
    for (let t = 0; t < 31; t += 0.05) {
      g.stelle(t, 1); const [a, b] = [huelle(0), huelle(1)];
      for (const h of [a, b]) { expect(h.min.x, `${t}`).toBeGreaterThan(13.05); expect(h.max.x, `${t}`).toBeLessThan(18.05); expect(h.max.y, `${t}`).toBeLessThan(11); expect(h.min.y, `${t}`).toBeGreaterThan(lehne - 0.4); }
      expect(a.max.x, `${t}`).toBeLessThan(b.min.x + 0.15);
    }
  });
  it('sie bewegen sich ohne Sprung, auch vom Ende einer Runde in die nächste, und purzeln mindestens zwei Meter', () => {
    const { g, mitte } = maenner(false), hoehen: number[][] = [[], []]; g.stelle(0, 1); let vorher = [mitte(0), mitte(1)];
    for (let t = 0.02; t < 64; t += 0.02) { g.stelle(t, 1); const jetzt = [mitte(0), mitte(1)]; jetzt.forEach((p, i) => { expect(p.distanceTo(vorher[i]!), `${i} bei ${t}`).toBeLessThan(0.14); hoehen[i]!.push(p.y); }); vorher = jetzt; }
    for (const h of hoehen) expect(Math.max(...h) - Math.min(...h)).toBeGreaterThan(2);
  });
  it('bei ruhigem Bild kleben sie still an ihrem Platz, der blaue oben links, der rote rechts darunter', () => {
    const { g, mitte } = maenner(true); g.stelle(0, 1); const [a, b] = [mitte(0), mitte(1)]; g.stelle(17, 1);
    expect(mitte(0).distanceTo(a) + mitte(1).distanceTo(b)).toBeLessThan(1e-6); expect(a.x).toBeLessThan(b.x); expect(a.y).toBeGreaterThan(b.y + 1);
  });
  it('sind die Wände für das Alien weggeschnitten, sind sie mit weg', () => { const { g } = maenner(false); expect([...g.verborgen(0.2)]).toHaveLength(0); expect([...g.verborgen(1)]).toHaveLength(10); });
});
