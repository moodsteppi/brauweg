/** Die kleinen Spinnen in den Ecken sind Zier: Sie bleiben in ihrer Ecke über den Köpfen, schauen jemandem nach und stehen dem Alien nie im Bild. */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { Eckspinnen } from './eckspinnen';
import type { Haus } from './formen';
import { RAUM } from './zimmer';

const RAEUME = Object.entries(RAUM);
/** Nur die Knochen, ohne das Haus zu bauen: Wo sie stehen, hängt nicht davon ab. */
function spinnen(sanft: boolean): { s: Eckspinnen; ort: (nr: number) => Vector3; blick: (nr: number) => Vector3; anzahl: number } {
  const knochen = new Map<string, { matrix: Matrix4 }>(), k = { an: () => {}, gelenk: (name: string) => { const b = { matrix: new Matrix4() }; knochen.set(name, b); return b; } };
  const s = new Eckspinnen(Object.fromEntries(RAEUME.map(([r]) => [r, { k, oben: {} }])) as unknown as Haus, sanft), von = (nr: number): Matrix4 => knochen.get(`eckspinne-${nr}`)!.matrix;
  return { s, anzahl: knochen.size / 2, ort: (nr) => new Vector3().setFromMatrixPosition(von(nr)), blick: (nr) => new Vector3(0, 0, 1).applyQuaternion(new Quaternion().setFromRotationMatrix(von(nr))) };
}

describe('Spinnen in den Ecken', () => {
  it('in jedem Zimmer sitzt mindestens eine, in der Garage zwei, und alle in ihrer Ecke', () => {
    // Der Heizraum ist ein Stück vom Rechteck des Bades. Was in ihm sitzt, sitzt nicht im Bad.
    const { ort, anzahl } = spinnen(false), orte = Array.from({ length: anzahl }, (_, i) => ort(i)), drin = (o: Vector3, r: { x0: number; x1: number; z0: number; z1: number }): boolean => o.x > r.x0 && o.x < r.x1 && o.z > r.z0 && o.z < r.z1;
    for (const [name, r] of RAEUME) {
      const hier = orte.filter((o) => drin(o, r) && (name !== 'badezimmer' || !drin(o, RAUM.heizraum)));
      expect(hier.length, name).toBeGreaterThanOrEqual(name === 'garage' ? 2 : 1);
      for (const o of hier) { expect(Math.min(o.x - r.x0, r.x1 - o.x), name).toBeLessThan(1.6); expect(Math.min(o.z - r.z0, r.z1 - o.z), name).toBeLessThan(1.6); }
    }
  });

  it('sie lassen sich herunter, bleiben dabei über den Köpfen und drehen sich zu dem, der im Zimmer steht', () => {
    const { s, ort, blick, anzahl } = spinnen(false), hoehen = Array.from({ length: anzahl }, (): number[] => []);
    const r = RAUM.schlafzimmer, mensch = { x: r.x0 + 7, y: 0, z: r.z0 + 8 };
    for (let t = 0; t < 40; t += 0.05) { s.stelle(t, 0.05, 1, [mensch]); hoehen.forEach((l, i) => l.push(ort(i).y)); }
    for (const l of hoehen) { expect(Math.min(...l)).toBeGreaterThan(5.5); expect(Math.max(...l) - Math.min(...l)).toBeGreaterThan(3); }
    const nr = Array.from({ length: anzahl }, (_, i) => i).find((i) => ort(i).x < r.x0 + 2 && ort(i).z < r.z0 + 2)!, hin = new Vector3(mensch.x, 0, mensch.z).sub(ort(nr)).setY(0).normalize();
    expect(blick(nr).setY(0).normalize().dot(hin)).toBeGreaterThan(0.97);
  });

  it('bei ruhigem Bild hängen sie still', () => {
    const { s, ort } = spinnen(true); s.stelle(3, 0.05, 1, []); const vorher = ort(0); s.stelle(9, 0.05, 1, []);
    expect(ort(0).distanceTo(vorher)).toBeLessThan(1e-6);
  });

  it('sind die Wände für das Alien weggeschnitten, sind sie und ihre Fäden mit weg', () => {
    const { s, anzahl } = spinnen(false);
    expect([...s.verborgen(0.2)]).toHaveLength(0); expect([...s.verborgen(1)]).toHaveLength(2 * anzahl);
  });
});
