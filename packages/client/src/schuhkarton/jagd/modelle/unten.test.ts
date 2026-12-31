/** Tunnel, Rohre, Schallwelle und Gartentüren: Das Bild muss dort sein, wo die Regeln es haben, und darf nichts kosten, solange es niemand sieht. */
import { Mesh, Vector3, type Bone, type Object3D, type ShaderMaterial, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';

import { GRABUNG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARTENTUEREN } from '@brauweg/schuhkarton-kern/jagd/grund';
import { wellenweite } from '@brauweg/schuhkarton-kern/jagd/horchen';
import { ROHRE, ROHRLOECHER } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { LOECHER, TIEFE, tunnelBei, TUNNELNETZE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { DurchgangSicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN, MENSCH, ROHRWERTE, TUNNELWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { rohrtiefe } from '../ebene';
import { NETZFARBEN } from './formen';
import { baueHaus } from './haus';
import { GANGARTEN } from './loecher';
import { baueRohre, ROHRSCHNITT, ROHRWEITE, type Rohrbild } from './rohrbau';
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
  it('jedes Netz ist etwas anderes, und im Lüftungsschacht drehen sich die Ventilatoren', () => {
    expect(new Set(GANGARTEN).size).toBe(TUNNELNETZE.length); expect(NETZFARBEN).toHaveLength(TUNNELNETZE.length);
    const m = baueTunnel({ guete: 'niedrig' }), gang = (): unknown => (sichtbar(m.gruppe).map((s) => s.material as ShaderMaterial).find((s) => s.uniforms?.uGang))!.uniforms.uGang!.value;
    expect(TUNNELNETZE.map((_, nr) => { m.stelle(bild(nr)); return gang(); })).toEqual([0, 1, 2, 3]);
    m.stelle(bild(GANGARTEN.indexOf('schacht')));
    const knochen: Bone[] = []; m.gruppe.traverseVisible((o) => { if (o.name.startsWith('luefter-')) knochen.push(o as Bone); });
    expect(knochen.length).toBeGreaterThan(1);
    const vorher = knochen.map((b) => b.matrix.toArray()); m.aktualisieren(0.2);
    knochen.forEach((b, i) => expect(b.matrix.toArray()).not.toEqual(vorher[i]));
    m.entsorgen();
  });
  it('was in den Gängen steht, steht an der Wand: Im Weg ist nichts, wogegen man nicht läuft', () => {
    const m = baueTunnel({ guete: 'hoch' }), v = new Vector3();
    TUNNELNETZE.forEach((n, nr) => {
      m.stelle(bild(nr));
      const flaechen = sichtbar(m.gruppe).find((s) => s.name === 'flaechen') as SkinnedMesh, ort = flaechen.geometry.getAttribute('position'), knochen = flaechen.geometry.getAttribute('skinIndex');
      for (let i = 0; i < ort.count; i++) {
        v.fromBufferAttribute(ort, i).applyMatrix4(flaechen.skeleton.bones[knochen.getX(i)]!.matrix);
        // Leitern stehen unter den Löchern, und worauf man tritt, ist flach.
        if (v.y < -TIEFE + 0.1 || n.loecher.some((l) => Math.hypot(l.x - v.x, l.z - v.z) < 1.4)) continue;
        expect(tunnelBei(v.x, v.z).daneben, `Netz ${nr}: ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`).toBeGreaterThan(TUNNELWERTE.halb);
      }
    });
    m.entsorgen();
  });
  it('am Ende des Holzstollens wächst mit jedem Schloss das Loch in der Erde; die Schaufel steckt da, solange noch zu graben ist, und zuletzt fällt Licht herein', () => {
    const m = baueTunnel({ guete: 'niedrig' }), nr = TUNNELNETZE.findIndex((n) => n.sackgasse);
    const stand = (mehr: Partial<DurchgangSicht>): number[] => {
      m.stelle(bild(nr, { grabung: { nr: GRABUNG.nr, zustand: 'verriegelt', riegel: 4, auf: 0, fortschritt: 0, farbe: 3, drin: false, ...mehr } }));
      const g = new Map<string, number>(); m.gruppe.traverse((o) => { if (o.name.startsWith('grab-')) g.set(o.name, new Vector3().setFromMatrixColumn(o.matrix, 0).length()); });
      return ['loch', 'haufen', 'schaufel', 'licht'].map((n) => g.get(`grab-${n}`)!);
    };
    const zu = stand({}), halb = stand({ auf: 2, drin: true }), offen = stand({ zustand: 'offen', auf: 4, drin: true });
    expect(zu.slice(1)).toEqual([0, 0, 0]); expect(zu[0]).toBeLessThan(0.3);
    expect(halb[0]).toBeGreaterThan(zu[0]!); expect(halb[1]).toBeGreaterThan(0); expect(halb[2]).toBeGreaterThan(0); expect(halb[3]).toBe(0);
    expect(offen[0]).toBeCloseTo(1); expect(offen[2]).toBe(0); expect(offen[3]).toBeGreaterThan(0);
    m.entsorgen();
  });
  it('der Kopf schaut über den Schnitt, sonst verdeckte die vordere Wand die Figur', () => {
    expect(SCHNITTHOEHE).toBeLessThan(-TIEFE + MENSCH.hoehe + 0.3);
    expect(SCHNITTHOEHE).toBeGreaterThan(-TIEFE + TUNNELWERTE.halb);
  });
});

describe('Rohre', () => {
  const bild = (mehr: Partial<Rohrbild> = {}): Rohrbild => ({ figur: ROHRLOECHER[1]!, zeit: 5, hand: null, welle: null, da: 1, ...mehr });
  const werte = (m: Mesh): Record<string, { value: unknown }> => (m.material as ShaderMaterial).uniforms;
  it('sind ein einziges Netz und kosten nichts, solange niemand darin ist', () => {
    const m = baueRohre({ guete: 'hoch' });
    m.stelle(null); expect(sichtbar(m.gruppe)).toEqual([]);
    m.stelle(bild({ da: 0 })); expect(sichtbar(m.gruppe)).toEqual([]);
    m.stelle(bild({ da: 0.4 })); expect(sichtbar(m.gruppe)).toHaveLength(1);
    expect(dreiecke(sichtbar(m.gruppe))).toBeLessThan(9_000);
    m.stelle(null); expect(sichtbar(m.gruppe)).toEqual([]);
    m.entsorgen();
  });
  it('das Blech liegt um jede Strecke, die der Kern kennt: Am Boden läuft man, an den Seiten ist Schluss, und der Kopf schaut heraus', () => {
    const m = baueRohre({ guete: 'hoch' });
    m.stelle(bild());
    const { position: ort, aArt: art, aLauf: lauf } = sichtbar(m.gruppe)[0]!.geometry.attributes as Record<string, { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }>;
    const blech = Array.from({ length: ort!.count }, (_, i) => i).filter((i) => art!.getX(i) === 1 || art!.getX(i) === 2).map((i) => ({ x: ort!.getX(i), y: ort!.getY(i), z: ort!.getZ(i), quer: lauf!.getX(i) }));
    // Nur das letzte Stück zur Garage fällt ab, dort liegt der Boden tiefer.
    for (const { a, b } of ROHRE) for (const p of [a, b]) expect(blech.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < 0.01 && Math.abs(e.y + rohrtiefe(p)) < 0.02), `${p.x} ${p.z}`).toBe(true);
    // So weit, wie jemand neben die Mitte kann, reicht es ihm nur bis zum Knöchel; ganz außen geht es bis zum Schnitt. Was in eine andere Strecke hineinragt, lässt der Stoff weg.
    expect(Math.max(...blech.filter((e) => e.quer <= ROHRWERTE.halb).map((e) => e.y))).toBeLessThan(0.15);
    expect(Math.max(...blech.map((e) => e.y))).toBeCloseTo(ROHRSCHNITT, 1);
    expect(ROHRWEITE).toBeGreaterThan(ROHRWERTE.halb + MENSCH.radius);
    expect(ROHRSCHNITT).toBeLessThan(MENSCH.hoehe);
    m.entsorgen();
  });
  it('jede Öffnung wird rot, solange die Hand davor lauert, und nur die', () => {
    const m = baueRohre({ guete: 'hoch' }), rot = (hand: Rohrbild['hand']): number[] => { for (let i = 0; i < 60; i++) m.stelle(bild({ hand, zeit: 5 + i / 30 })); return (werte(sichtbar(m.gruppe)[0]!).uLoch!.value as { z: number }[]).map((l) => Math.round(l.z * 100) / 100); };
    expect(rot(null)).toEqual(ROHRLOECHER.map(() => 0));
    ROHRLOECHER.forEach((l, nr) => { const da = rot({ x: l.x + l.nx, z: l.z + l.nz }); expect(da[nr], `Öffnung ${nr}`).toBe(1); expect(da.filter((r) => r > 0), `Öffnung ${nr}`).toHaveLength(1); });
    m.entsorgen();
  });
});

describe('Schallwelle', () => {
  it('eine kleine läuft vorweg, die große ist genau so weit, wie der Kern rechnet', () => {
    const m = baueWelle(), w = { x: 20, z: 10, seit: 30 + HORCHEN.anlauf }, weiten = (zeit: number): number[] => { m.stelle(w, zeit); return [...((m.netz.material as ShaderMaterial).uniforms.uWeite!.value as Float32Array)]; };
    expect(weiten(29.9)).toEqual([0, 0]); expect(m.netz.visible).toBe(false);
    const gleich = weiten(w.seit);
    expect(gleich[0]).toBeCloseTo(HORCHEN.anlauf * HORCHEN.tempo, 3); expect(gleich[1]).toBe(0);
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
