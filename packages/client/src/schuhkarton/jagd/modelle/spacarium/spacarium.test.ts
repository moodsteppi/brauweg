/** Das Spacarium: Die Nervenwesen bleiben in ihrem Becken, finden einander, geben Impulse weiter und merken, wenn jemand davorsteht; das Gestell hält sich an die Maße des Kerns, und es kostet fast nichts. */
import { Group, SkinnedMesh, Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { FUTTERTISCH, SPACARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { Bastler, wuerfel } from '../../../modelle/stil-haus';
import { fertigeListe, flackerstellen, leereListe, sammle } from '../flackersuche';
import type { Haus } from '../formen';
import { HALB, IMPULS, MITTE, PLANET } from './mass';
import { Nervennetz } from './nervennetz';
import { baueSpacarium, Spacariumleben } from './spacarium';
import { nebelbild } from './weltall';

const DT = 1 / 30, laufe = (n: Nervennetz, sekunden: number, je: () => void = () => undefined): void => { for (let i = 0; i < sekunden / DT; i++) { n.schritt(DT); je(); } };

describe('Die Nervenwesen', () => {
  it('bleiben im Becken und fliegen nicht durch den Planeten, auch wenn jemand sie ans Glas lockt', () => {
    for (const keim of [3, 77]) for (const gaeste of [[], [{ x: 1.7, y: -2, z: -1.6 }], [{ x: -9, y: 5, z: 0 }, { x: 3.4, y: 0, z: -1.3 }]]) {
      const n = new Nervennetz(7, wuerfel(keim)); n.besuch(gaeste);
      laufe(n, 60, () => { for (const w of n.wesen) for (const p of [w.p, w.gabel, ...w.enden.map((e) => e.p)]) { expect(Math.abs(p[0])).toBeLessThan(HALB.x); expect(Math.abs(p[1])).toBeLessThan(HALB.y); expect(Math.abs(p[2])).toBeLessThan(HALB.z); } });
      for (const w of n.wesen) expect(Math.hypot(w.p[0] - PLANET.x, w.p[1] - PLANET.y, w.p[2] - PLANET.z)).toBeGreaterThan(PLANET.r);
    }
  });
  it('suchen einander, verbinden ihre Fäden und lösen sie wieder', () => {
    const n = new Nervennetz(7, wuerfel(5)); let gebunden = 0, geloest = 0, meiste = 0, vorher = new Set<string>();
    laufe(n, 90, () => {
      const da = new Set(n.wesen.flatMap((w, i) => w.enden.flatMap((e) => (e.fest ? [`${i}-${e.zu}`] : []))));
      for (const v of da) if (!vorher.has(v)) gebunden++; for (const v of vorher) if (!da.has(v)) geloest++;
      // Nie zwei Fäden zwischen denselben beiden.
      for (const v of da) expect(da.has(v.split('-').reverse().join('-'))).toBe(false);
      meiste = Math.max(meiste, da.size); vorher = da;
    });
    expect(gebunden).toBeGreaterThan(12); expect(geloest).toBeGreaterThan(8); expect(meiste).toBeGreaterThanOrEqual(4);
  });
  it('ein Impuls läuft über den Faden weiter: Der Nächste feuert, wenn er dort ankommt, und danach ist Ruhe', () => {
    const n = new Nervennetz(7, wuerfel(5)); laufe(n, 20);
    let weiter = 0, zuletzt = n.wesen.map((w) => w.feuer[0]);
    laufe(n, 60, () => {
      for (const [j, a] of n.wesen.entries()) if (a.feuer[0] !== zuletzt[j]) for (const w of n.wesen) for (const e of w.enden) if (e.fest && e.zu === j && Math.abs(n.zeit - w.feuer[0] - n.strecke(w, e) / IMPULS) < 0.12) weiter++;
      zuletzt = n.wesen.map((w) => w.feuer[0]);
      for (const w of n.wesen) if (w.feuer[0] > 0) expect(w.feuer[0] - w.feuer[1]).toBeGreaterThan(0.45);
    });
    expect(weiter).toBeGreaterThan(10);
  });
  it('steht jemand am Glas, wenden sie sich hin, kommen näher und feuern viel öfter; geht er, beruhigen sie sich', () => {
    const gast = { x: 0, y: -0.8, z: -1.6 }, messe = (da: boolean): { feuer: number; nah: number; wach: number } => {
      const n = new Nervennetz(7, wuerfel(9)); let feuer = 0, nah = 0, mal = 0, vorher: number[] = []; n.besuch(da ? [gast] : []); laufe(n, 12);
      laufe(n, 40, () => { const jetzt = n.wesen.map((w) => w.feuer[0]); feuer += jetzt.filter((f, i) => f !== vorher[i]).length; vorher = jetzt; /* Nur bis ans Glas gerechnet: Der Länge nach stellen sie sich nebeneinander auf. */ nah += n.wesen.reduce((s, w) => s + w.p[2] - gast.z, 0) / 7; mal++; });
      const wach = Math.max(...n.wesen.map((w) => w.wach)); n.besuch([]); laufe(n, 8); expect(Math.max(...n.wesen.map((w) => w.wach))).toBeLessThan(0.05);
      return { feuer, nah: nah / mal, wach };
    }, mit = messe(true), ohne = messe(false);
    expect(mit.feuer).toBeGreaterThan(ohne.feuer * 1.5); expect(mit.nah).toBeLessThan(ohne.nah - 0.2); expect([mit.wach > 0.5, ohne.wach]).toEqual([true, 0]);
  });
});

describe('Das Becken', () => {
  const baue = (fein: boolean): { gruppe: Group; leben: Spacariumleben; k: Bastler } => {
    const k = new Bastler(), h = { terrarien: { k, ...Object.fromEntries(['boden', 'fest', 'krone', 'wand', 'oben', 'loch'].map((w) => [w, k.gelenk(w)])) } } as unknown as Haus, gruppe = new Group();
    baueSpacarium(h, fein);
    const leben = new Spacariumleben(fein); k.fertig(gruppe, fein ? 'hoch' : 'niedrig', 0.6); gruppe.add(...leben.netze); gruppe.updateMatrixWorld(true);
    return { gruppe, leben, k };
  };
  it('steht genau in seinen Maßen, oben so hoch, wie die Regeln sagen, und davor bleibt der Rand frei', () => {
    const { gruppe } = baue(true), n = gruppe.children.find((o) => o instanceof SkinnedMesh) as SkinnedMesh, ort = n.geometry.getAttribute('position'), p = new Vector3(); let oben = 0; n.skeleton.update();
    for (let i = 0; i < ort.count; i++) { n.applyBoneTransform(i, p.fromBufferAttribute(ort, i)); oben = Math.max(oben, p.y); expect(p.x > SPACARIUM.x0 - 0.01 && p.x < SPACARIUM.x1 + 0.01 && p.z > SPACARIUM.z0 - 0.01 && p.z < SPACARIUM.z1 + 0.01 && p.y > SPACARIUM.boden - 0.01).toBe(true); }
    expect(oben).toBeCloseTo(SPACARIUM.hoehe, 2);
    expect(SPACARIUM.z0 - FUTTERTISCH.z0).toBeGreaterThan(0.8);
    expect([MITTE.y - HALB.y > SPACARIUM.boden, MITTE.y + HALB.y < SPACARIUM.hoehe]).toEqual([true, true]);
  });
  it.each([[true, 2600], [false, 1200]] as const)('kostet zwei Aufrufe und wenige Dreiecke (fein: %s)', (fein, grenze) => {
    const { leben } = baue(fein); expect(leben.netze).toHaveLength(2);
    expect(leben.netze.reduce((n, m) => n + m.geometry.index!.count / 3, 0)).toBeLessThan(grenze); leben.entsorgen();
  });
  it('rührt sich nur, solange es jemand sieht, und fängt mit jeder Runde gleich an', () => {
    const { leben } = baue(false), ab = leben.nerven.zeit; leben.aktualisieren(0.1); expect(leben.nerven.zeit).toBeGreaterThan(ab);
    const still = leben.nerven.zeit; leben.aktualisieren(0.1); expect(leben.nerven.zeit).toBe(still);
    (leben.netze[0] as Mesh).onBeforeRender(...([] as unknown as Parameters<Mesh['onBeforeRender']>)); leben.aktualisieren(0.1); expect(leben.nerven.zeit).toBeGreaterThan(still);
    leben.neu(); const a = leben.nerven.wesen.map((w) => [...w.p]); leben.aktualisieren(0.2); leben.neu(); expect(leben.nerven.wesen.map((w) => [...w.p])).toEqual(a);
  });
  it('drinnen ist es dunkel, aber nirgends schwarz', () => {
    for (const b of nebelbild(16)) { let summe = 0; for (let i = 0; i < b.length; i += 4) { const hell = (b[i]! + b[i + 1]! + b[i + 2]!) / 3; expect(hell).toBeGreaterThan(5); summe += hell; } expect(summe / 256).toBeLessThan(75); }
  });
  it.each([true, false])('nichts flackert (fein: %s)', (fein) => { const l = leereListe(); sammle(l, baue(fein).gruppe, 'spacarium'); expect(flackerstellen(fertigeListe(l), () => true)).toEqual([]); });
});
