import { ShaderMaterial, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { Raketen, SICHTBAR } from './raketen';
import { FLUEGE, PHASE, RAKETEN } from './verlauf';

const werte = (): ShaderMaterial['uniforms'] => ({ uMitte: { value: new Vector3() }, uHalb: { value: new Vector2(1, 1) }, uErde: { value: [new Vector3(), new Vector3()] }, uGross: { value: 1 }, uSog: { value: 0 }, uU: { value: 0 }, uFunk: { value: 0 } });
const baue = (fein: boolean): Raketen => new Raketen(fein, werte());

describe('die Raketen der Inkursion', () => {
  it('kosten drei Aufrufe und zeigen bei beiden Güten alle, niedrig mit weniger Punkten', () => {
    const [h, n] = [baue(true), baue(false)];
    for (const r of [h, n]) {
      expect(r.netze).toHaveLength(3);
      for (const netz of r.netze.slice(0, 2)) expect(netz.geometry.instanceCount).toBe(RAKETEN);
    }
    const dreiecke = (r: Raketen): number => r.netze.reduce((s, m) => s + (m.geometry.index!.count / 3) * m.geometry.instanceCount, 0);
    expect(dreiecke(n)).toBeLessThan(dreiecke(h) * 0.65);
    expect(dreiecke(h)).toBeLessThan(45_000);
    h.entsorgen(); n.entsorgen();
  });
  it('nehmen Zeiten und Bahnen unverändert aus verlauf.ts', () => {
    const r = baue(false), g = r.netze[0].geometry;
    FLUEGE.forEach((f, i) => {
      expect(g.getAttribute('aA').getX(i)).toBeCloseTo(f.a[0], 4);
      expect(g.getAttribute('aB').getZ(i)).toBeCloseTo(f.b[2], 4);
      expect(g.getAttribute('aZeit').getX(i)).toBeCloseTo(f.start, 5);
      expect(g.getAttribute('aZeit').getY(i)).toBeCloseTo(f.ende, 5);
    });
    r.entsorgen();
  });
  it('sind nur zu sehen, solange etwas fliegt oder raucht, vorwärts wie rückwärts', () => {
    const r = baue(false), da = (u: number): boolean => { r.stelle(u); return r.netze.every((n) => n.visible); };
    const zeiten = [0, PHASE.raketen.von, 0.3, PHASE.stoss, PHASE.sog, PHASE.implosion, 1];
    const hin = zeiten.map(da);
    expect(hin).toEqual([false, false, true, true, true, false, false]);
    expect([...zeiten].reverse().map(da).reverse()).toEqual(hin);
    r.entsorgen();
  });
  it('nehmen sich vom Freiblick aus, sonst zerfielen sie vor der Figur in Rasterpunkte', () => {
    const r = baue(false);
    for (const n of r.netze) expect(n.material.userData.ohneFreiblick).toBe(true);
    r.entsorgen();
  });
  it('geben jede Form und jeden Stoff frei', () => {
    const r = baue(true);
    let frei = 0;
    for (const n of r.netze) for (const x of [n.geometry, n.material]) x.addEventListener('dispose', () => frei++);
    r.entsorgen();
    expect(frei).toBe(6);
  });
});
