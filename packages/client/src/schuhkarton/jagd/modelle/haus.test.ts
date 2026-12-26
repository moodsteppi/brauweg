/** Das Haus gegen die Listen des Regelkerns: Was man sieht, muss da stehen, wo man dagegenläuft, und umgekehrt. */
import { Mesh, SkinnedMesh, Vector3, type Bone, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { DURCHGAENGE, LINIE, MOEBEL, TUEREN, WAENDE, WAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DurchgangSicht, DurchgangZustand } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueHaus, SCHNITT, type Hausmodell } from './haus';

const netze = (h: Hausmodell): Mesh[] => { const l: Mesh[] = []; h.gruppe.traverse((o) => { if ((o as Mesh).isMesh) l.push(o as Mesh); }); return l; };
/** Alle Ecken der Flächen in der Welt, so wie die Grafikkarte sie setzt. */
function ecken(h: Hausmodell): Vector3[] {
  h.gruppe.updateMatrixWorld(true);
  const netz = netze(h).find((n) => n.name === 'flaechen')!, ort = netz.geometry.getAttribute('position'), aus: Vector3[] = [];
  if (netz instanceof SkinnedMesh) netz.skeleton.update();
  for (let i = 0; i < ort.count; i++) {
    const v = new Vector3().fromBufferAttribute(ort, i);
    aus.push((netz instanceof SkinnedMesh ? netz.applyBoneTransform(i, v) : v).applyMatrix4(netz.matrixWorld));
  }
  return aus;
}
const alle = (zustand: DurchgangZustand, fortschritt = 0): DurchgangSicht[] => DURCHGAENGE.map(({ nr }) => ({ nr, zustand, fortschritt }));
const laufe = (h: Hausmodell, s: number): void => { for (let t = 0; t < s; t += 1 / 30) h.aktualisieren(1 / 30); };
const knochen = (h: Hausmodell, name: string): number[] => {
  let k: Bone | null = null;
  h.gruppe.traverse((o: Object3D) => { if (o.name === name) k = o as Bone; });
  return [...k!.matrix.elements];
};

describe('Das Haus', () => {
  it.each([['hoch', 24_000], ['niedrig', 20_000]] as const)('bleibt bei Güte %s bei drei Zeichenaufrufen und unter %i Dreiecken', (guete, grenze) => {
    const h = baueHaus({ guete }), dreiecke = netze(h).reduce((s, n) => s + (n.geometry.index?.count ?? n.geometry.getAttribute('position').count) / 3, 0);
    expect(netze(h)).toHaveLength(3);
    expect(dreiecke).toBeLessThan(grenze);
    h.entsorgen();
  });

  it('jedes Möbel steht, wo der Kern es hat, und ist oben so hoch wie dort', () => {
    const h = baueHaus({ guete: 'niedrig' });
    h.ansicht('mensch');
    const p = ecken(h);
    for (const m of MOEBEL) {
      const drin = p.filter((e) => Math.abs(e.x - m.x) <= m.b / 2 + 0.05 && Math.abs(e.z - m.z) <= m.t / 2 + 0.05 && e.y > 0.1);
      expect(drin.some((e) => Math.abs(e.y - m.y) < 0.12), `${m.id} (${m.art})`).toBe(true);
    }
    h.entsorgen();
  });

  it('für den Menschen sind die Wände hoch, für das Alien auf Kniehöhe abgeschnitten', () => {
    const h = baueHaus({ guete: 'niedrig' }), anDerWand = (p: Vector3[], w: (typeof WAENDE)[number]): Vector3[] => p.filter((e) => Math.abs(e.x - w.x) <= w.b / 2 + 0.03 && Math.abs(e.z - w.z) <= w.t / 2 + 0.03);
    h.ansicht('mensch');
    const hoch = ecken(h);
    h.ansicht('alien');
    laufe(h, 1);
    const tief = ecken(h);
    for (const w of WAENDE) {
      expect(Math.max(...anDerWand(hoch, w).map((e) => e.y)), w.id).toBeCloseTo(WAND.hoehe, 0);
      expect(Math.max(...anDerWand(tief, w).map((e) => e.y)), w.id).toBeLessThan(SCHNITT + 0.75);
    }
    h.entsorgen();
  });

  it('in den offenen Türen steht nichts', () => {
    const h = baueHaus({ guete: 'niedrig' });
    h.ansicht('mensch');
    const p = ecken(h);
    expect(TUEREN.length).toBeGreaterThan(0);
    for (const t of TUEREN) {
      // Quer zur Wand deren Dicke, längs die Öffnung ohne den Rahmen.
      const drin = p.filter((e) => { const [quer, laengs] = t.an === 'z' ? [e.z, e.x] : [e.x, e.z]; return Math.abs(quer - LINIE[t.an]) < 0.3 && laengs > t.von + 0.15 && laengs < t.bis - 0.15 && e.y > 0.1 && e.y < 2; });
      expect(drin, `Tür in ${t.an} ab ${t.von}`).toHaveLength(0);
    }
    h.entsorgen();
  });
});

describe('Ausgänge und Durchgänge', () => {
  it.each(DURCHGAENGE.map((d) => [d.art, d.nr] as const))('%s: zu ist durchkreuzt, offen hat grüne Zettel', (_, nr) => {
    const h = baueHaus({ guete: 'niedrig' }), da = (was: string): boolean => knochen(h, `${was}-${nr}`)[0] !== 0;
    h.durchgaenge(alle('zu'));
    expect([da('sperre'), da('frei')]).toEqual([true, false]);
    for (const zustand of ['klemmt', 'offen'] as const) {
      h.durchgaenge(alle(zustand));
      expect([da('sperre'), da('frei')], zustand).toEqual([false, true]);
    }
    h.entsorgen();
  });

  it.each(DURCHGAENGE.filter((d) => d.hinaus).map((d) => [d.art, d.nr] as const))('%s: geht beim Drücken ein Stück auf und am Ende ganz', (_, nr) => {
    const h = baueHaus({ guete: 'niedrig' }), lage = (): number[] => { laufe(h, 1); return knochen(h, `teil-${nr}-0`); };
    const weg = (a: number[], b: number[]): number => Math.hypot(...a.map((x, i) => x - b[i]!));
    h.durchgaenge(alle('klemmt'));
    const klemmt = lage();
    h.durchgaenge(alle('klemmt', 0.8));
    const halb = lage();
    h.durchgaenge(alle('offen', 1));
    const offen = lage();
    expect(weg(halb, klemmt)).toBeGreaterThan(0.01);
    expect(weg(offen, klemmt)).toBeGreaterThan(weg(halb, klemmt) * 2);
    h.entsorgen();
  });
});
