/** Tunnel, Schallwelle und Gartentüren: Das Bild muss dort sein, wo die Regeln es haben, und darf nichts kosten, solange es niemand sieht. */
import { Mesh, type Bone, type Object3D, type ShaderMaterial, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';

import { GARTENTUEREN } from '@brauweg/schuhkarton-kern/jagd/grund';
import { wellenweite } from '@brauweg/schuhkarton-kern/jagd/horchen';
import { LOECHER, TIEFE, TUNNELNETZE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { HORCHEN, MENSCH, TUNNELWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueGlas } from './glas';
import { baueHaus } from './haus';
import { baueTunnel, LAUERT, SCHNITTHOEHE, type Tunnelbild } from './tunnelbau';
import { baueWelle, VORWELLEN, wellenstart } from './welle';

const sichtbar = (o: Object3D): Mesh[] => { const l: Mesh[] = []; o.traverseVisible((n) => { if ((n as Mesh).isMesh) l.push(n as Mesh); }); return l; };
const dreiecke = (l: readonly Mesh[]): number => l.reduce((s, m) => s + m.geometry.index!.count / 3, 0);

describe('Tunnel', () => {
  const bild = (netz: number, mehr: Partial<Tunnelbild> = {}): Tunnelbild => ({ netz, figur: TUNNELNETZE[netz]!.loecher[0]!, zeit: 5, hand: null, welle: null, ...mehr });
  it('kostet oben nichts und unten nur das eigene Netz', () => {
    for (const guete of ['hoch', 'niedrig'] as const) {
      const m = baueTunnel({ guete });
      m.stelle(null); expect(sichtbar(m.gruppe)).toEqual([]);
      TUNNELNETZE.forEach((_, nr) => {
        m.stelle(bild(nr));
        expect(sichtbar(m.gruppe).length, `Netz ${nr}`).toBeLessThanOrEqual(9);
        expect(dreiecke(sichtbar(m.gruppe)), `Netz ${nr}`).toBeLessThan(14_000);
      });
      m.entsorgen();
    }
  });
  it('durch jedes Loch fällt Licht, und es wird rot, solange die Hand darüber lauert', () => {
    const m = baueTunnel({ guete: 'niedrig' });
    for (const [nr, n] of TUNNELNETZE.entries()) {
      const l = n.loecher[0]!, rot = (hand: Tunnelbild['hand']): number[] => { for (let i = 0; i < 60; i++) m.stelle(bild(nr, { hand })); return sichtbar(m.gruppe).flatMap((s) => { const u = (s.material as ShaderMaterial).uniforms?.uRot as { value: number } | undefined; return u ? [Math.round(u.value)] : []; }); };
      expect(rot(null)).toEqual(n.loecher.map(() => 0));
      expect(rot({ x: l.x + LAUERT - 0.5, z: l.z })[0]).toBe(1);
      expect(rot({ x: l.x + 400, z: l.z })).toEqual(n.loecher.map(() => 0));
    }
    expect(TUNNELNETZE.flatMap((n) => n.loecher)).toHaveLength(LOECHER.length);
    m.entsorgen();
  });
  it('der Kopf schaut über den Schnitt, sonst verdeckte die vordere Wand die Figur', () => {
    expect(SCHNITTHOEHE).toBeLessThan(-TIEFE + MENSCH.hoehe + 0.3);
    expect(SCHNITTHOEHE).toBeGreaterThan(-TIEFE + TUNNELWERTE.halb);
  });
});

describe('Schallwelle', () => {
  it('drei kleine laufen vorweg, die große ist genau so weit, wie der Kern rechnet', () => {
    const m = baueWelle(), w = { x: 20, z: 10, seit: 30 + HORCHEN.anlauf }, weiten = (zeit: number): number[] => { m.stelle(w, zeit); return [...((m.netz.material as ShaderMaterial).uniforms.uWeite!.value as Float32Array)]; };
    expect(weiten(29.9)).toEqual([0, 0, 0, 0]); expect(m.netz.visible).toBe(false);
    const gleich = weiten(w.seit);
    expect(gleich[0]).toBeGreaterThan(gleich[1]!); expect(gleich[1]).toBeGreaterThan(gleich[2]!); expect(gleich[2]).toBeGreaterThan(0); expect(gleich[3]).toBe(0);
    expect(weiten(w.seit + 1)[VORWELLEN]).toBeCloseTo(wellenweite(w, w.seit + 1)!, 3);
    // Zu jeder klopft die Hand einmal, die erste sofort beim Druck.
    expect(wellenstart(w, 0)).toBeCloseTo(30); expect(wellenstart(w, VORWELLEN)).toBe(w.seit);
    m.stelle(null, 31); expect(m.netz.visible).toBe(false);
    m.entsorgen();
  });
});

describe('Gartentüren', () => {
  it('schwingen auf, solange das Alien hindurchgeht, und fallen wieder zu', () => {
    const h = baueHaus({ guete: 'niedrig' }); h.ansicht('mensch'); h.aktualisieren(0);
    const fluegel = (nr: number): number[] => { let b: Bone | null = null; h.gruppe.traverse((o) => { if (o.name === `gartentuer-${nr}-1`) b = o as Bone; }); return [...b!.matrix.elements]; };
    const lauf = (s: number): void => { for (let t = 0; t < s; t += 1 / 30) h.aktualisieren(1 / 30); };
    GARTENTUEREN.forEach((_, nr) => {
      const zu = fluegel(nr);
      h.gartentueren(GARTENTUEREN.map((_t, i) => i === nr)); lauf(1);
      const auf = fluegel(nr);
      expect(auf[0]! * zu[0]! + auf[2]! * zu[2]!, `Tür ${nr}`).toBeLessThan(0.2);
      h.gartentueren(GARTENTUEREN.map(() => false)); lauf(1);
      fluegel(nr).forEach((v, i) => expect(v).toBeCloseTo(zu[i]!, 4));
    });
    h.entsorgen();
  });
});

describe('Sprünge im Glas', () => {
  it('werden mit jedem guten Schlag mehr, ohne einen Aufruf zu kosten, und sind im leeren Glas weg', () => {
    const m = baueGlas({ guete: 'niedrig' }), klar = sichtbar(m.gruppe).find((n) => (n as SkinnedMesh).isSkinnedMesh && (n as SkinnedMesh).skeleton.bones.length > 2) as SkinnedMesh;
    const da = (lage: 'besetzt' | 'leer', risse: number): number => { m.zustand(lage, { risse }); return klar.skeleton.bones.slice(2).filter((b) => b.scale.x > 0).length; };
    const stand = [0, 0.1, 0.35, 0.6, 1].map((r) => da('besetzt', r));
    expect(stand[0]).toBe(0); expect(stand[1]).toBeGreaterThan(0); expect(stand.at(-1)).toBe(klar.skeleton.bones.length - 2);
    expect([...stand].sort((a, b) => a - b)).toEqual(stand);
    expect(da('leer', 1)).toBe(0);
    m.entsorgen();
  });
});
