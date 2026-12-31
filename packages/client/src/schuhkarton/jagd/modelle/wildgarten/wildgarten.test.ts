/** Der Wildgarten im Bild gegen die Maße des Kerns: Was man sieht, muss da sein, wo man steht, watet und klettert, und es darf nicht mehr kosten, als ein Handy trägt. */
import { InstancedBufferGeometry, PerspectiveCamera, SkinnedMesh, Vector3, type LOD, type Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { BADECKE, BAUMPILZE, BLUMENKASTEN, EICHHORNAST, FENSTERWEG, flussBei, FLUSSSTEINE, FLUSSSTAMM, imWildgarten, RIESENBAUM, SPALIER, STEG, WILDGARTEN, WILDGRUEN, WILDHECKE, WILDKAESTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { wuerfel } from '../../../modelle/stil-haus';
import { bildhoehe, bodenhoehe } from '../../ebene';
import { baueHaus, type Hausmodell } from '../haus';
import { flusstiefe, GRUND, SPIEGEL, TRITTHOCH, uferabstand } from './fluss';

type Ort = readonly [number, number, number];
const haus = (guete: 'hoch' | 'niedrig' = 'niedrig', rolle: 'mensch' | 'alien' = 'mensch'): Hausmodell => { const h = baueHaus({ guete }); h.ansicht(rolle); h.aktualisieren(0); return h; };
const garten = (h: Hausmodell): Object3D => h.gruppe.children.find((o) => o.name === 'wildwelt')!;
const netze = (h: Hausmodell): Mesh[] => { const l: Mesh[] = []; garten(h).traverseVisible((o) => { if ((o as Mesh).isMesh) l.push(o as Mesh); }); return l; };
const kamera = (von: Ort, nach: Ort, hoch = false): PerspectiveCamera => { const k = new PerspectiveCamera(hoch ? 80 : 60, hoch ? 390 / 844 : 844 / 390, 0.12, 460); k.position.set(...von); k.lookAt(...nach); k.updateMatrixWorld(); return k; };
/** Was von dort gezeichnet würde. */
function gezeichnet(h: Hausmodell, k: PerspectiveCamera): { dreiecke: number; aufrufe: number } {
  for (const o of garten(h).children) (o as LOD).update?.(k);
  h.gruppe.updateMatrixWorld(true);
  const s = new Vector3();
  let dreiecke = 0, aufrufe = 0;
  for (const n of netze(h)) {
    const { index, drawRange, boundingSphere: b } = n.geometry;
    if (n.frustumCulled && b && !insBild(k, s.copy(b.center), b.radius)) continue;
    const zahl = Math.min(index!.count, drawRange.count) / 3;
    if (zahl > 0) aufrufe++;
    dreiecke += zahl * (n.geometry instanceof InstancedBufferGeometry ? n.geometry.instanceCount : 1);
  }
  return { dreiecke, aufrufe };
}
const insBild = (k: PerspectiveCamera, m: Vector3, r: number): boolean => { m.applyMatrix4(k.matrixWorldInverse); const h = Math.tan((k.fov * Math.PI) / 360), b = h * k.aspect; return -m.z + r > 0 && Math.abs(m.x) * Math.cos(Math.atan(b)) + m.z * Math.sin(Math.atan(b)) < r && Math.abs(m.y) * Math.cos(Math.atan(h)) + m.z * Math.sin(Math.atan(h)) < r; };
/** Alle Ecken des Gebastelten in der Welt, je Gelenk. */
function ecken(h: Hausmodell, name: RegExp): Map<string, Vector3[]> {
  h.gruppe.updateMatrixWorld(true);
  const aus = new Map<string, Vector3[]>();
  garten(h).traverse((o) => {
    if (o.name !== 'flaechen' || !(o instanceof SkinnedMesh)) return;
    const ort = o.geometry.getAttribute('position'), an = o.geometry.getAttribute('skinIndex');
    o.skeleton.update();
    for (let i = 0; i < ort.count; i++) { const n = o.skeleton.bones[an.getX(i)]!.name; if (!name.test(n)) continue; const l = aus.get(n) ?? []; aus.set(n, l); l.push(o.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)).applyMatrix4(o.matrixWorld)); }
  });
  return aus;
}

import { baueStreu, VOR_DEM_LOCH } from './streu';

describe('Der Wildgarten', () => {
  it.each([['hoch', 160_000, 140_000], ['niedrig', 91_000, 80_000]] as const)('kostet bei Güte %s im Ganzen weniger als %i Dreiecke, von keinem Platz aus mehr als %i, und höchstens 14 Zeichenaufrufe', (guete, ganz, blick) => {
    const h = haus(guete), alle = netze(h).reduce((s, n) => s + (n.geometry.index!.count / 3) * (n.geometry instanceof InstancedBufferGeometry ? n.geometry.instanceCount : 1), 0);
    expect(alle).toBeLessThan(ganz);
    // Vom Fensterbrett, von beiden Enden, vom Ast und im Bad mit Blick auf das Fenster.
    for (const [von, nach] of [[[13.4, 9.6, 66], [6, 0, 80]], [[32, 2.6, 84], [4, 1, 74]], [[-13, 2.6, 50], [0, 1, 70]], [[13, 13.5, 80], [-8, 0, 64]], [[13.4, 5, 56], [13.4, 9, 64]]] as [Ort, Ort][]) for (const hoch of [true, false]) {
      const { dreiecke, aufrufe } = gezeichnet(h, kamera(von, nach, hoch));
      expect(dreiecke, von.join()).toBeLessThan(blick);
      expect(aufrufe, von.join()).toBeLessThanOrEqual(14);
    }
    h.entsorgen();
  }, 60_000);

  it('wer im Haus steht, zeichnet nichts davon', () => {
    const h = haus();
    expect(gezeichnet(h, kamera([20, 2.4, 10], [20, 1.5, 0])).dreiecke).toBe(0);
    expect(gezeichnet(h, kamera([48, 2.4, 14], [55, 1.5, 6])).dreiecke).toBe(0);
    h.entsorgen();
  }, 60_000);

  it('das Wasser liegt genau dort, wo man in den Regeln watet, und nur darin steht man tiefer', () => {
    for (let x = WILDGARTEN.x0 + 0.05; x < WILDGARTEN.x1; x += 0.7) for (let z = WILDGARTEN.z0 + 0.05; z < WILDGARTEN.z1; z += 0.7) {
      if (!imWildgarten({ x, z })) continue;
      const nass = flussBei(x, z) !== null;
      expect(uferabstand(x, z) < 0, `${x} ${z}`).toBe(nass);
      if (uferabstand(x, z) > 0.13) expect(flusstiefe({ x, z })).toBe(0);
    }
    // In der Mitte bis über die Knie, aber der Kopf bleibt weit draußen.
    const mitte = { x: -7.7, z: 78 };
    expect(bodenhoehe(mitte)).toBeCloseTo(GRUND + 0.02, 2);
    expect(SPIEGEL - bildhoehe({ ...mitte, y: 0 })).toBeGreaterThan(0.35);
    expect(SPIEGEL - bildhoehe({ ...mitte, y: 0 })).toBeLessThan(0.6);
  });
  it('auf Stein, Stamm und Steg steht man, wo sie sind, und ein Sprung ins Wasser hat keine Stufe', () => {
    for (const s of FLUSSSTEINE) expect(bildhoehe({ ...s, y: TRITTHOCH })).toBeCloseTo(TRITTHOCH, 5);
    expect(bildhoehe({ x: -8.5, y: FLUSSSTAMM.y, z: 59 })).toBeCloseTo(FLUSSSTAMM.y, 5);
    let vor = -9;
    for (let y = 0; y < 1; y += 0.02) { const b = bildhoehe({ x: -7.7, y, z: 78 }); expect(b).toBeGreaterThan(vor); if (vor > -9) expect(b - vor).toBeLessThan(0.06); vor = b; }
  });

  it('vor dem Baumloch liegt nichts, wie auch immer gewürfelt wird', () => {
    for (let i = 0; i < 12; i++) { const { steine, pilze } = baueStreu(wuerfel(i), true); expect([...steine, ...pilze].filter((s) => Math.hypot(s.x - VOR_DEM_LOCH.x, s.z - VOR_DEM_LOCH.z) < 1.2), `${i}`).toEqual([]); }
  });
  it('worauf man steht, liegt im Bild auf derselben Höhe wie im Kern: Pilze, Ast, Steine, Stamm und Blumenkasten', () => {
    const h = haus('hoch'), fest = ecken(h, /^wild-fest$/).get('wild-fest')!, wand = ecken(h, /^wild-wand$/).get('wild-wand')!;
    const oben = (l: readonly Vector3[], x: number, z: number, r: number, bis: number): number => Math.max(-9, ...l.filter((e) => Math.hypot(e.x - x, e.z - z) < r && e.y < bis).map((e) => e.y));
    for (const [i, p] of BAUMPILZE.entries()) expect(oben(fest, p.x, p.z, 0.8, p.y + 0.06), `Pilz ${i}`).toBeCloseTo(p.y + 0.036, 1);
    for (const s of FLUSSSTEINE) expect(oben(fest, s.x, s.z, 0.6, 0.8), `${s.x}`).toBeCloseTo(TRITTHOCH, 1);
    expect(oben(fest, (FLUSSSTAMM.a.x + FLUSSSTAMM.b.x) / 2, (FLUSSSTAMM.a.z + FLUSSSTAMM.b.z) / 2, 1, 1.05)).toBeCloseTo(FLUSSSTAMM.y, 1);
    for (const t of [0.1, 0.4, 0.9]) { const x = EICHHORNAST.von.x + (EICHHORNAST.bis.x - EICHHORNAST.von.x) * t, z = EICHHORNAST.von.z + (EICHHORNAST.bis.z - EICHHORNAST.von.z) * t; expect(oben(fest, x, z, 1.4, 11.3), `Ast ${t}`).toBeCloseTo(EICHHORNAST.von.y, 1); }
    expect(oben(wand, BLUMENKASTEN.x, BLUMENKASTEN.z, 1.3, 4.5)).toBeCloseTo(BLUMENKASTEN.y, 1);
    expect(oben(wand, SPALIER.x, SPALIER.z + 0.4, 1.7, 8.3)).toBeCloseTo(SPALIER.oben, 1);
    h.entsorgen();
  }, 60_000);
  it('innen im Bad sind Brett und Ablagen da, wo man hinaufspringt', () => {
    const h = haus(), l: Vector3[] = [];
    h.gruppe.updateMatrixWorld(true);
    h.gruppe.getObjectByName('badezimmer')!.traverse((o) => { if (o.name === 'flaechen' && o instanceof SkinnedMesh) { const ort = o.geometry.getAttribute('position'); o.skeleton.update(); for (let i = 0; i < ort.count; i++) l.push(o.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)).applyMatrix4(o.matrixWorld)); } });
    for (const f of [FENSTERWEG.sims, ...FENSTERWEG.ablagen]) {
      const kante = l.filter((e) => Math.abs(e.y - f.y) < 0.02 && Math.abs(e.x - f.x) < f.b / 2 + 0.2 && Math.abs(e.z - f.z) < f.t / 2 + 0.05);
      expect(kante.length, `${f.y}`).toBeGreaterThan(3);
      expect(Math.max(...kante.map((e) => e.x)) - Math.min(...kante.map((e) => e.x))).toBeGreaterThan(f.b - 0.05);
    }
    h.entsorgen();
  }, 60_000);

  it('die Hecke lässt den Garten frei, und niemand steckt in einem Busch an einem Kästchen', () => {
    const h = haus(), hecke = ecken(h, /^wild-hecke$/).get('wild-hecke')!, W = WILDGARTEN;
    // Von den Ballen ragt höchstens eine Handbreit herein; die Wurzelbögen stehen am Wasser etwas weiter vor.
    const drin = hecke.filter((e) => e.y > 0.1 && e.x > W.x0 + 0.85 && e.x < W.x1 - 0.85 && e.z < W.z1 - 0.85 && (e.x < BADECKE.x ? e.z > W.z0 + 0.85 : e.z > BADECKE.z + 0.85));
    expect(drin.length).toBe(0);
    expect(Math.max(...hecke.map((e) => e.y))).toBeGreaterThan(WILDHECKE.hoch);
    for (const k of WILDKAESTEN) for (const g of WILDGRUEN) expect(Math.hypot(k.x - g.x, k.z - g.z)).toBeGreaterThan(g.b / 2);
    h.entsorgen();
  }, 60_000);

  it('was sich bewegt, bleibt, wo es heißt, und die Enten im Wasser, auch wenn jemand hinter ihnen her ist', () => {
    const h = haus(), k = kamera([13, 4, 66], [13, 0, 78]);
    for (const o of garten(h).children) (o as LOD).update?.(k);
    for (let i = 0; i < 900; i++) {
      const w = i * 0.02;
      h.gras([{ x: 12 + Math.sin(w) * 3, y: 0, z: 76 + Math.cos(w * 0.7) * 5, tempo: i % 3 ? 4 : 0 }], 1 / 20);
      h.aktualisieren(1 / 20);
      if (i % 60) continue;
      for (const [name, l] of ecken(h, /^wild-(ente-\d$|fisch|frosch|schnecke)/)) {
        const x = l.reduce((s, e) => s + e.x, 0) / l.length, z = l.reduce((s, e) => s + e.z, 0) / l.length;
        if (name.startsWith('wild-ente')) { expect(uferabstand(x, z), `${name} ${x.toFixed(1)} ${z.toFixed(1)}`).toBeLessThan(0); expect(Math.hypot(x - 12.5, z - 75.5), name).toBeLessThan(9); expect(Math.abs(l[0]!.y - SPIEGEL), name).toBeLessThan(1.4); }
        if (name.startsWith('wild-fisch')) expect(Math.min(...l.map((e) => e.y)), name).toBeGreaterThan(GRUND - 0.1);
      }
    }
    h.entsorgen();
  }, 60_000);

  it('für das Alien ist die Hecke niedrig, der Stamm ein Stumpf, und die Krone fehlt', () => {
    const h = haus('niedrig', 'alien');
    for (let i = 0; i < 40; i++) h.aktualisieren(1 / 30);
    const e = ecken(h, /^wild-(hecke|stamm)$/);
    expect(Math.max(...e.get('wild-hecke')!.map((p) => p.y))).toBeLessThan(1.6);
    expect(Math.max(...e.get('wild-stamm')!.map((p) => p.y))).toBeLessThan(2.1);
    const da = new Set<string>();
    garten(h).traverse((o) => { if (o.name !== 'flaechen' || !(o instanceof SkinnedMesh)) return; const s = o.geometry.getAttribute('skinIndex'), { index, drawRange } = o.geometry; for (let i = drawRange.start; i < drawRange.start + Math.min(index!.count, drawRange.count); i++) da.add(o.skeleton.bones[s.getX(index!.getX(i))]!.name); });
    expect([da.has('wild-krone'), da.has('wild-stamm'), da.has('wild-schnitt'), da.has('wild-fest')]).toEqual([false, false, true, true]);
    expect(RIESENBAUM.hoch).toBeGreaterThan(10);
    h.entsorgen();
  }, 60_000);
});
