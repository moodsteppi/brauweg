import { BufferGeometry, DoubleSide, Float32BufferAttribute, type InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';

import { GARAGE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Delle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueDellen, DELLEN_HOECHSTENS, SCHICHT, wandfarbe } from './dellen';
import { fertigeListe, flackerstellen, leereListe, sammle } from './flackersuche';

const delle = (x: number, um = 0, mehr: Partial<Delle> = {}): Delle => ({ x, y: 1.1, z: 23.6, nx: 0, nz: 1, um, ...mehr });
const netze = (d: ReturnType<typeof baueDellen>): InstancedMesh[] => d.gruppe.children as InstancedMesh[];
const art = (n: InstancedMesh, i: number): number[] => { const a = n.geometry.getAttribute('aArt') as BufferAttribute; return [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)]; };

describe('Dellen in der Wand', () => {
  it('ein fester Vorrat, zwei Aufrufe, und auf schwachen Geräten weniger Ecken', () => {
    const fein = baueDellen(true), grob = baueDellen(false), ecken = (d: typeof fein): number => netze(d).reduce((n, k) => n + k.geometry.getIndex()!.count / 3, 0);
    expect(netze(fein)).toHaveLength(2);
    expect(ecken(fein)).toBeLessThan(900); expect(ecken(grob)).toBeLessThan(560); expect(DELLEN_HOECHSTENS).toBe(WURF.dellen + 2);
    const vorher = netze(fein).map((n) => n.instanceMatrix);
    fein.stelle(Array.from({ length: 20 }, (_, i) => delle(50 + i * 2)), [], 5, false);
    expect(netze(fein).map((n) => [n.count, n.visible])).toEqual([[DELLEN_HOECHSTENS, true], [0, false]]);
    expect(netze(fein).map((n) => n.instanceMatrix)).toEqual(vorher);
    fein.stelle([], [], 6, false); expect(netze(fein).some((n) => n.visible)).toBe(false);
    fein.entsorgen(); grob.entsorgen();
  });
  it('die Schichten liegen dicht vor der Wand, jede mindestens drei Millimeter vor der nächsten, und nichts Flaches weiter vorn als der Rücken', () => {
    const lagen = Object.values(SCHICHT); lagen.reduce((a, b) => { expect(b - a).toBeGreaterThan(0.003); return b; });
    expect(lagen[0]).toBeGreaterThan(0.01); expect(lagen.at(-1)).toBeLessThan(0.05);
  });
  it('nichts davon flackert, an der Wand nicht, an der Pappe nicht und am Stück Wand für das Alien auch nicht', () => {
    const d = baueDellen(true);
    // Die Suche lässt aus, was in Vorräten liegt: Hier bekommt sie die Formen einzeln, je eine für Mauer (1) und Pappe (2).
    const stellen = (n: InstancedMesh, art: number, versatz = 0): number => {
      const g = new BufferGeometry(), t = n.geometry.getAttribute('aTeil') as BufferAttribute, i = n.geometry.getIndex()!, nur: number[] = [], p = n.geometry.getAttribute('position').clone();
      for (let k = 0; k < i.count; k += 3) if (t.getY(i.getX(k)) === 0 || t.getY(i.getX(k)) === art) nur.push(i.getX(k), i.getX(k + 1), i.getX(k + 2));
      if (versatz) for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) * versatz);
      g.setAttribute('position', p); g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: p.count }, (_, k) => [t.getX(k) / 5, 0, 0]).flat(), 3)); g.setIndex(nur);
      const l = leereListe(); sammle(l, new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })), 'delle');
      return flackerstellen(fertigeListe(l), () => true).length;
    };
    const [n, w] = netze(d);
    expect([stellen(n!, 1), stellen(n!, 2), stellen(w!, 1)]).toEqual([0, 0, 0]);
    expect(stellen(n!, 1, 0.1), 'die Probe selbst findet etwas, wenn alles aufeinanderliegt').toBeGreaterThan(0);
    d.entsorgen();
  });
  it('alle Flächen schauen in den Raum', () => {
    const d = baueDellen(true);
    for (const n of netze(d)) {
      const p = n.geometry.getAttribute('position'), t = n.geometry.getAttribute('aTeil') as BufferAttribute, i = n.geometry.getIndex()!;
      for (let k = 0; k < i.count; k += 3) {
        const [a, b, c] = [i.getX(k), i.getX(k + 1), i.getX(k + 2)];
        if (t.getZ(a) > 0.5) continue;
        expect((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a)), `${n.name}, Dreieck ${k / 3}`).toBeGreaterThan(-1e-6);
      }
    }
    d.entsorgen();
  });
  it('die eigene ist sofort da und wächst nicht noch einmal, wenn der Server sie nachmeldet', () => {
    const d = baueDellen(false), [n] = netze(d), { um: _, ...halt } = delle(57);
    d.stelle([], [{ halt, wand: 1 }], 10, false); expect([n!.count, art(n!, 0)[0]]).toEqual([1, 10]);
    d.stelle([], [{ halt, wand: 1 }], 10.1, false); expect(art(n!, 0)[0]).toBe(10);
    d.stelle([delle(57, 10.05)], [{ halt, wand: 1 }], 10.2, false); expect([n!.count, art(n!, 0)[0]]).toEqual([1, 10]);
    d.stelle([delle(57, 10.05)], [], 30, false); expect([n!.count, art(n!, 0)[0]]).toEqual([1, 10]);
    d.entsorgen();
  });
  it('von oben stehen nur die, an denen jemand hängt, und dahinter ein Stück Wand', () => {
    const d = baueDellen(false), [n, w] = netze(d), { um: _, ...halt } = delle(57), m = new Matrix4();
    d.stelle([delle(57), delle(50)], [{ halt, wand: 0.6 }], 5, true);
    expect([n!.count, w!.count, w!.visible]).toEqual([1, 1, true]); expect(art(w!, 0)[3]).toBeCloseTo(0.6);
    w!.getMatrixAt(0, m); expect(m.elements.slice(12, 15).map((e) => +e.toFixed(3))).toEqual([57, 1.1, 23.6]);
    d.stelle([delle(57), delle(50)], [], 9, true); expect([n!.count, w!.count]).toEqual([0, 0]);
    d.stelle([delle(57), delle(50)], [], 9, false); expect([n!.count, w!.count]).toEqual([2, 0]);
    d.entsorgen();
  });
  it('in der Farbe der Wand, am Schuhkarton in Pappe, und in der Garage tiefer', () => {
    expect(new Set([delle(57), delle(57, 0, { z: 22.4, nz: -1 }), delle(28, 0, { z: 38.5, pappe: true }), delle(77, 0, { z: GARAGE.z1, nz: -1 })].map(wandfarbe)).size).toBe(4);
    const d = baueDellen(false), [n] = netze(d), m = new Matrix4();
    d.stelle([delle(77, 0, { z: GARAGE.z1, nz: -1 })], [], 5, false); n!.getMatrixAt(0, m); expect(m.elements[13]).toBeLessThan(0.8);
    d.entsorgen();
  });
});
