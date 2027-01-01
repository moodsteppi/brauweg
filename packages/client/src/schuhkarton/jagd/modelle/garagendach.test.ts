/** Das Dach der Garage: Es geht nur auf und zu. Aber dann soll man auch wirklich den Himmel sehen, und das Alien immer noch alles darunter. */
import { SkinnedMesh, Vector3, type Bone, type Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { DACHPULT, MAUER, RAUMSCHIFF } from '@brauweg/schuhkarton-kern/jagd/arena';
import { feldIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { GARAGE, GARAGENTIEFE } from '@brauweg/schuhkarton-kern/jagd/grund';

import { DACHOEFFNUNG, klappwinkel } from './garagendach';
import { baueHaus, type Hausmodell } from './haus';

const O = DACHOEFFNUNG, hausFuer = (rolle: 'alien' | 'mensch'): Hausmodell => { const h = baueHaus({ guete: 'niedrig' }); h.ansicht(rolle); h.dach(0, true); h.aktualisieren(0); return h; };
const finde = (h: Hausmodell, name: string): Object3D => { let f: Object3D | null = null; h.gruppe.traverse((o) => { if (o.name === name) f = o; }); return f!; };
const knochen = (h: Hausmodell, name: string): Bone => finde(h, name) as Bone;
/** Alle Ecken des Dachs im Bild, die an diesen Gelenken hängen. */
function ecken(h: Hausmodell, name: RegExp): Vector3[] {
  const aus: Vector3[] = [];
  h.gruppe.updateMatrixWorld(true);
  finde(h, 'garagendach').traverse((o) => {
    if (!(o instanceof SkinnedMesh) || o.name !== 'flaechen') return;
    o.skeleton.update();
    const ort = o.geometry.getAttribute('position'), nr = o.geometry.getAttribute('skinIndex');
    for (let i = 0; i < ort.count; i++) if (name.test(o.skeleton.bones[nr.getX(i)]!.name)) aus.push((o.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)) as Vector3).applyMatrix4(o.matrixWorld));
  });
  return aus;
}
const grenzen = (l: readonly Vector3[], a: 'x' | 'y' | 'z'): [number, number] => [Math.min(...l.map((e) => e[a])), Math.max(...l.map((e) => e[a]))];
const wirdGezeichnet = (h: Hausmodell, name: string): boolean => { for (let o: Object3D | null = finde(h, name); o; o = o.parent) if (!o.visible) return false; return true; };

describe('Das Dach der Garage', () => {
  it('liegt auf den Wänden, reicht von Wand zu Wand, und zu bleibt über dem Raumschiff nur ein Spalt', () => {
    const h = hausFuer('mensch'), decke = ecken(h, /^dach-fest$/), links = grenzen(ecken(h, /^dachklappe-1$/), 'z'), rechts = grenzen(ecken(h, /^dachklappe--1$/), 'z');
    expect(grenzen(decke, 'x')).toEqual([expect.closeTo(GARAGE.x0, 1), expect.closeTo(GARAGE.x1, 1)]);
    expect(grenzen(decke, 'z')).toEqual([expect.closeTo(GARAGE.z0, 1), expect.closeTo(GARAGE.z1, 1)]);
    expect(grenzen(decke, 'y')[1]).toBeLessThan(MAUER.hoehe + 0.3);
    // Hoch über dem Raumschiff mitsamt seiner Haube hängt alles, auch die Zylinder.
    expect(grenzen(ecken(h, /^dach/), 'y')[0]).toBeGreaterThan(RAUMSCHIFF.haube.bis - GARAGENTIEFE + 3);
    // `O` zählt im Plan. Im Haus ist sein Links dort, wo z am größten ist.
    const o = feldIn(O);
    expect([links[1], rechts[0]]).toEqual([expect.closeTo(o.z1, 1), expect.closeTo(o.z0, 1)]);
    expect(links[0] - rechts[1]).toBeLessThan(0.1);
    expect(h.dachOffen()).toBe(0);
    h.entsorgen();
  });

  it('offen stehen beide Klappen am Rand hoch, und über dem Raumschiff ist nichts mehr', () => {
    const h = hausFuer('mensch');
    h.dach(1, true); h.aktualisieren(1 / 60);
    for (const s of [1, -1]) expect(grenzen(ecken(h, new RegExp(`^dachklappe-${s}$`)), 'y')[1]).toBeGreaterThan(MAUER.hoehe + 5);
    expect(ecken(h, /^dach/).filter((e) => Math.hypot(e.x - RAUMSCHIFF.x, e.z - RAUMSCHIFF.z) < RAUMSCHIFF.radius)).toEqual([]);
    expect(h.dachOffen()).toBe(1);
    h.entsorgen();
  });

  it('die Klappen laufen weich an, bleiben nirgends stehen, und die Zylinder halten sie dabei immer am selben Fleck', () => {
    const winkel = Array.from({ length: 51 }, (_, i) => klappwinkel(i / 50));
    for (let i = 1; i < winkel.length; i++) expect(winkel[i]!).toBeGreaterThan(winkel[i - 1]!);
    expect(winkel[1]!).toBeLessThan(winkel[26]! - winkel[25]!);
    const h = hausFuer('mensch');
    for (const w of [0, 0.3, 0.6, 1]) {
      h.dach(w, false); h.aktualisieren(1 / 60);
      for (const s of [1, -1]) {
        const griff = new Vector3(s * 3.1, -0.3, O.z0 + 0.9 - (O.z0 + O.z1) / 2).applyMatrix4(knochen(h, `dachklappe-${s}`).matrix), ende = new Vector3(0, 1, 0).applyMatrix4(knochen(h, `dachstange-${s}-0`).matrix);
        expect(ende.distanceTo(griff), `${s} bei ${w}`).toBeLessThan(0.02);
      }
    }
    h.entsorgen();
  });

  it('der Knopf sinkt ein, bis er sich wieder rührt, und nur solange sich etwas bewegt, kreist das Licht am Pult', () => {
    const h = hausFuer('mensch'), hoch = (): number => knochen(h, 'dachknopf').matrix.elements[13]!, oben = hoch();
    const winkel = (): number => knochen(h, 'dachpultlicht').matrix.elements[0]!, dreht = (): number => { const v = winkel(); h.aktualisieren(0.1); return Math.abs(winkel() - v); };
    expect(oben).toBeGreaterThan(DACHPULT.h);
    h.dach(0.2, false); h.aktualisieren(0.2); h.dach(0.24, false); h.aktualisieren(0.2);
    expect(hoch()).toBeLessThan(oben - 0.05);
    expect(dreht()).toBeGreaterThan(0.01);
    h.dach(1, false); h.aktualisieren(0.2); h.dach(1, true); h.aktualisieren(0.2); h.aktualisieren(0.2);
    expect(hoch()).toBeCloseTo(oben);
    expect(dreht()).toBe(0);
    h.entsorgen();
  });

  it('das Alien sieht davon nur einen Hauch, und auch den nicht mehr, wenn für einen Flug zum Motor die Wände wachsen', () => {
    const h = hausFuer('alien'), glas = finde(h, 'dachglas') as Mesh;
    expect([wirdGezeichnet(h, 'dach'), glas.visible]).toEqual([false, true]);
    const deckt = glas.geometry.getAttribute('color');
    expect(Math.min(...Array.from({ length: deckt.count }, (_, i) => deckt.getW(i)))).toBeLessThan(0.12);
    // Auch auf diesem Hauch von Bild gehen sie auf.
    const hoch = (): number => { const p = glas.geometry.getAttribute('position'); return Math.max(...Array.from({ length: p.count }, (_, i) => p.getY(i))); }, zu = hoch();
    h.dach(1, true); h.aktualisieren(1 / 60); expect(hoch()).toBeGreaterThan(zu + 4);
    h.heben(1); h.aktualisieren(1 / 60);
    expect([wirdGezeichnet(h, 'dach'), glas.visible]).toEqual([false, false]);
    h.heben(0); h.ansicht('mensch'); for (let i = 0; i < 30; i++) h.aktualisieren(1 / 30);
    expect([wirdGezeichnet(h, 'dach'), glas.visible]).toEqual([true, false]);
    h.entsorgen();
  });
});
