// @vitest-environment node
/** Wacht über das Marmeladenglas: Die Figur passt hinein, der Deckel tut, was die Lage sagt, und es kostet zwei Aufrufe. */
import { Bone, Mesh, PerspectiveCamera, Quaternion, Ray, SkinnedMesh, Triangle, Vector3, type LOD, type Material } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Guete } from '../../modelle/schnittstellen';
import { baueGlas, GLASINNEN, GLASLAGEN, GLASPLAETZE, type Glasmodell } from './glas';

const GUETEN: Guete[] = ['hoch', 'niedrig'];
const DREIECKE: Record<Guete, number> = { hoch: 4200, niedrig: 1900 };
/** Figur aus dem Regelwerk. */
const FIGUR = { hoch: 1.1, radius: 0.25 };

const offen: Glasmodell[] = [];
const baue = (guete: Guete = 'niedrig'): Glasmodell => { const m = baueGlas({ guete }); offen.push(m); return m; };
afterEach(() => { for (const m of offen.splice(0)) m.entsorgen(); });

const netze = (m: Glasmodell): SkinnedMesh[] => {
  const aus: SkinnedMesh[] = [];
  m.gruppe.traverseVisible((o) => { if (o instanceof Mesh) aus.push(o as SkinnedMesh); });
  return aus;
};
const laufe = (m: Glasmodell, sekunden: number): void => { for (let k = 0; k < Math.round(sekunden * 60); k++) m.aktualisieren(1 / 60); };
const deckel = (m: Glasmodell): Bone => { const b: Bone[] = []; m.gruppe.traverse((o) => { if (o instanceof Bone) b.push(o); }); return b[1]!; };
/** Wie weit der Deckel offen steht, in Bogenmaß. */
const winkel = (m: Glasmodell): number => new Vector3(0, 1, 0).angleTo(new Vector3(0, 1, 0).applyQuaternion(deckel(m).getWorldQuaternion(new Quaternion())));

describe.each(GUETEN)('Glas in Güte %s', (guete) => {
  it('kostet in jeder Lage zwei Aufrufe und hält die Dreiecke ein', () => {
    const m = baue(guete);
    for (const lage of GLASLAGEN) {
      m.zustand(lage, { fortschritt: 0.5 });
      laufe(m, 0.3);
      expect(netze(m)).toHaveLength(2);
      expect(netze(m).reduce((s, n) => s + n.geometry.getIndex()!.count / 3, 0)).toBeLessThan(DREIECKE[guete]);
      expect([...deckel(m).position, winkel(m)].every(Number.isFinite), lage).toBe(true);
    }
    for (const n of netze(m)) for (const name of ['position', 'normal', 'color', 'aLinie']) expect([...n.geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
  });
});

describe('Platz für die Figuren', () => {
  it('jeder Platz liegt im Glas, und niemand steht im anderen', () => {
    GLASPLAETZE.forEach((plaetze, zahl) => {
      expect(plaetze).toHaveLength(zahl);
      for (const [x, z] of plaetze) expect(Math.hypot(x, z)).toBeLessThanOrEqual(GLASINNEN.radius);
      plaetze.forEach((a, k) => plaetze.slice(k + 1).forEach((b) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(FIGUR.radius * 2 - 0.02)));
    });
    expect(GLASINNEN.radius + FIGUR.radius).toBeLessThan(0.8);
  });

  it('das Alien sieht das Gesicht einer einzelnen Figur durch nichts als Glas und Folie', () => {
    const m = baue('hoch');
    m.zustand('besetzt');
    laufe(m, 1);
    m.gruppe.updateMatrixWorld(true);
    const fest = netze(m).find((n) => !(n.material as Material).transparent)!, index = fest.geometry.getIndex()!;
    fest.skeleton.update();
    const [x, z] = GLASPLAETZE[1]![0]!, d = new Triangle(), treffer = new Vector3();
    // Gesichtshöhe gut 0,8 m über dem Glasboden; die Neigung der Alien-Kamera steht in kamera.ts.
    const strahl = new Ray(new Vector3(x, GLASINNEN.boden + 0.82, z + 0.2), new Vector3(0, Math.sin(0.98), Math.cos(0.98)));
    let verdeckt = 0;
    for (let k = 0; k < (fest.geometry.userData.flaeche as number); k += 3) {
      [d.a, d.b, d.c].forEach((p, e) => fest.getVertexPosition(index.getX(k + e), p).applyMatrix4(fest.matrixWorld));
      if (strahl.intersectTriangle(d.a, d.b, d.c, false, treffer)) verdeckt++;
    }
    expect(verdeckt).toBe(0);
  });
});

describe('Deckel', () => {
  it('leer steht er offen, besetzt klappt er zu', () => {
    const m = baue();
    m.zustand('leer');
    expect(winkel(m)).toBeGreaterThan(1.5);
    m.zustand('besetzt');
    laufe(m, 0.1);
    expect(winkel(m)).toBeGreaterThan(0.5);
    laufe(m, 1);
    expect(winkel(m)).toBeLessThan(0.05);
  });

  it('dreht sich beim Aufschrauben fließend mit und steigt dabei', () => {
    const m = baue();
    m.zustand('besetzt');
    laufe(m, 1);
    const zu = deckel(m).position.y;
    let vorher = zu;
    for (const f of [0.25, 0.5, 0.75, 1]) {
      m.zustand('aufschrauben', { fortschritt: f });
      const gleich = deckel(m).position.y;
      expect(gleich - vorher, 'springt bei neuer Meldung').toBeLessThan(0.01);
      laufe(m, 0.6);
      expect(deckel(m).position.y).toBeGreaterThan(vorher + 0.02);
      expect(winkel(m)).toBeLessThan(0.05);
      vorher = deckel(m).position.y;
    }
    expect(Math.abs(deckel(m).rotation.y)).toBeGreaterThan(6);
  });

  it('springt hoch und landet genau in der offenen Lage von `leer`', () => {
    const [m, leer] = [baue(), baue()];
    leer.zustand('leer');
    m.zustand('besetzt');
    laufe(m, 1);
    const zu = deckel(m).position.y;
    m.zustand('springt_auf');
    let hoechste = 0;
    for (let k = 0; k < 40; k++) { m.aktualisieren(1 / 60); hoechste = Math.max(hoechste, deckel(m).position.y); }
    expect(hoechste).toBeGreaterThan(zu + 0.4);
    laufe(m, 2);
    expect(deckel(m).position.distanceTo(deckel(leer).position)).toBeLessThan(0.01);
    expect(winkel(m)).toBeCloseTo(winkel(leer), 2);
  });

  it('besetzt rüttelt es von Zeit zu Zeit, leer nie', () => {
    const wackelt = (lage: 'leer' | 'besetzt'): number => {
      const m = baue();
      m.zustand(lage);
      let groesster = 0;
      for (let k = 0; k < 300; k++) { m.aktualisieren(1 / 60); groesster = Math.max(groesster, Math.abs(deckel(m).parent!.rotation.z)); }
      return groesster;
    };
    expect(wackelt('besetzt')).toBeGreaterThan(0.02);
    expect(wackelt('leer')).toBe(0);
  });
});

describe('Kamera', () => {
  it('sieht es aus der Ferne, aber hängt nie im offenen Deckel', () => {
    const m = baue(), zimmer = m.gruppe.children[0] as LOD, schau = (x: number, y: number, z: number, nach: readonly [number, number] = [27.4, 34.6]): number => {
      const k = new PerspectiveCamera(62, 2, 0.1, 140);
      k.position.set(x, y, z);
      k.lookAt(nach[0], 1, nach[1]);
      k.updateMatrixWorld();
      zimmer.update(k);
      return netze(m).length;
    };
    m.gruppe.position.set(27.4, 0, 34.6);
    m.gruppe.updateMatrixWorld(true);
    expect(schau(27.4, 3, 40)).toBe(2);
    expect(schau(27.4, 2.8, 32.6)).toBe(0);
    // Aus dem Schlafzimmer mit dem Rücken zur Tür.
    expect(schau(20, 3, 10, [10, 0])).toBe(0);
  });
});

describe('Speicher', () => {
  it('teilt Form und Glasstoff und gibt beides erst mit dem letzten Glas frei', () => {
    const a = baueGlas({ guete: 'hoch' }), b = baueGlas({ guete: 'hoch' }), frei = vi.fn();
    const [fa, fb] = [netze(a), netze(b)];
    fa.forEach((n, k) => { expect(n.geometry).toBe(fb[k]!.geometry); n.geometry.addEventListener('dispose', frei); });
    a.entsorgen();
    a.entsorgen();
    expect(frei).not.toHaveBeenCalled();
    b.entsorgen();
    expect(frei).toHaveBeenCalledTimes(2);
  });
});
