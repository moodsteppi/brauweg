/** Das Ziegeldach: nur von außen da, für niemanden im Haus und nie für das Alien. Es liegt auf den Wänden, lässt die Garage in Ruhe, und kein Film fliegt hindurch. */
import { Mesh, PerspectiveCamera, SkinnedMesh, Vector3, type Group, type LOD, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAND, GARAGE, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { FLUCHTEN } from './flucht/ablauf';
import { baueHaus, type Hausmodell } from './haus';
import { auskunft } from './raumblick';
import { dachhoehe } from './ziegeldach';
import { gezeichneteEcken } from '../../modelle/stil-haus';

type Ort = readonly [number, number, number];
type Dach = LOD & { inhalt: Group };
const ORTE = {
  garten: [30, 3, -10], hinterDemHaus: [18, 4, 76], strasse: [30, 3, -45], nest: [113, 8, 2], schleife: [104, 23, 40],
  zimmer: [40, 5, 20], bad: [18, 5, 58], terrarien: [50, 5, 58], garage: [78, 5, 34], tunnel: [30, -2, -8], ueberDemHaus: [34, 30, 20], ueberDerGarage: [78, 24, 34], ueberDenTerrarien: [50, 24, 60],
} as const satisfies Record<string, Ort>;
const DRAUSSEN = ['garten', 'hinterDemHaus', 'strasse', 'nest', 'schleife'] as const, DRIN = ['zimmer', 'bad', 'terrarien', 'garage', 'tunnel', 'ueberDemHaus', 'ueberDerGarage', 'ueberDenTerrarien'] as const;

const haus = (rolle: 'mensch' | 'alien' = 'mensch', guete: 'hoch' | 'niedrig' = 'niedrig'): Hausmodell => { const h = baueHaus({ guete }); h.ansicht(rolle); h.aktualisieren(0); return h; };
const dach = (h: Hausmodell): Dach => h.gruppe.getObjectByName('ziegeldach') as Dach;
const kamera = (): PerspectiveCamera => new PerspectiveCamera(60, 0.46, 0.12, 400);
/** Ein Bild von dort. Wie groß das Dach darin steht: 0 gar nicht, 1 ganz. */
function schau(h: Hausmodell, k: PerspectiveCamera, [x, y, z]: Ort, dt = 1 / 60): number {
  k.position.set(x, y, z); k.lookAt(34, 14, 23.01); k.updateMatrixWorld(true);
  h.aktualisieren(dt);
  const d = dach(h);
  d.update(k);
  return d.inhalt.visible ? d.inhalt.scale.y : 0;
}
const netze = (wurzel: Object3D, name: string): SkinnedMesh[] => { const l: SkinnedMesh[] = []; wurzel.traverse((o) => { if (o instanceof SkinnedMesh && o.name === name) l.push(o); }); return l; };
function ecken(wurzel: Object3D): Vector3[] {
  const aus: Vector3[] = [];
  wurzel.updateMatrixWorld(true);
  for (const o of netze(wurzel, 'flaechen')) {
    o.skeleton.update();
    const ort = o.geometry.getAttribute('position');
    for (let i = 0; i < ort.count; i++) aus.push((o.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)) as Vector3).applyMatrix4(o.matrixWorld));
  }
  return aus;
}
const dreiecke = (h: Hausmodell): number => { let n = 0; dach(h).inhalt.traverse((o) => { if (o instanceof Mesh && o.visible) n += gezeichneteEcken(o.geometry).length / 3; }); return n; };

describe('Das Ziegeldach', () => {
  it('ist von draußen zu sehen, vom ersten Bild an, aber nicht im Haus, nicht darunter und nicht, wenn man von oben hineinschaut', () => {
    const h = haus();
    expect(dach(h).inhalt.visible, 'ehe eine Kamera fragt').toBe(false);
    for (const wo of DRAUSSEN) expect(schau(h, kamera(), ORTE[wo]), wo).toBe(1);
    for (const wo of DRIN) expect(schau(h, kamera(), ORTE[wo]), wo).toBe(0);
    h.entsorgen();
  });
  it('das Alien sieht es nie, auch nicht, während für einen Flug die Wände wachsen, und auch nicht auf der Karte', () => {
    const h = haus('alien'), k = kamera();
    for (const waende of [0, 0.5, 1]) { h.heben(waende); for (const wo of [...DRAUSSEN, ...DRIN]) for (let i = 0; i < 3; i++) expect(schau(h, k, ORTE[wo], 0.2), `${wo}, Wände ${waende}`).toBe(0); }
    expect(schau(h, k, [34, 160, 40])).toBe(0);
    h.entsorgen();
  });
  it('ist die Figur im Haus, gibt es keines, auch wenn die Kamera schon vor der Wand schwebt', () => {
    const h = haus(), k = kamera();
    auskunft(k).drin = true;
    for (let i = 0; i < 40; i++) expect(schau(h, k, ORTE.garten)).toBe(0);
    auskunft(k).drin = false;
    // Sie tritt hinaus: Es klappt auf, statt aufzublitzen.
    const weiten = Array.from({ length: 40 }, () => schau(h, k, ORTE.garten));
    expect(weiten[0]).toBeLessThan(0.1);
    for (let i = 1; i < weiten.length; i++) expect(weiten[i]!).toBeGreaterThanOrEqual(weiten[i - 1]!);
    expect(weiten.at(-1)).toBe(1);
    h.entsorgen();
  });
  it('nach einem Schnitt steht es schon im ersten Bild; geht die Kamera ins Haus, ist es im selben Bild weg', () => {
    const h = haus(), k = kamera();
    expect(schau(h, k, ORTE.zimmer)).toBe(0);
    expect(schau(h, k, ORTE.schleife)).toBe(1);
    expect(schau(h, k, ORTE.nest)).toBe(1);
    expect(schau(h, k, ORTE.garage)).toBe(0);
    expect(schau(h, k, [30, 3, UMRISS.z0 - 0.5])).toBe(1);
    expect(schau(h, k, [30, 3, UMRISS.z0 + 0.1])).toBe(0);
    // Wer beim Zuschauen aufsteigt, sieht ins Haus wie das Alien: Es klappt zu, und dabei wächst es nie wieder.
    expect(schau(h, k, ORTE.strasse)).toBe(1);
    h.ansicht('alien');
    const weiten = Array.from({ length: 40 }, () => schau(h, k, ORTE.strasse));
    for (let i = 1; i < weiten.length; i++) expect(weiten[i]!).toBeLessThanOrEqual(weiten[i - 1]!);
    expect(weiten.at(-1)).toBe(0);
    h.entsorgen();
  });

  it('liegt auf der Mauer, deckt Haus, Bad und Terrarien ganz zu und ragt ringsum darüber hinaus', () => {
    const h = haus('mensch', 'hoch'), alle = ecken(dach(h).inhalt), l = AUSSENWAND;
    // Der unterste Balken steckt ein paar Zentimeter in der Wand: So klafft nichts.
    expect(Math.min(...alle.map((e) => e.y))).toBeGreaterThan(MAUER.hoehe - 0.08);
    for (const r of [UMRISS, ...[BAD, TERRARIENRAUM].map((e) => ({ x0: e.x0 - l, x1: e.x1 + l, z0: e.z0, z1: e.z1 + l }))]) for (let u = 0; u <= 1; u += 0.05) for (let v = 0; v <= 1; v += 0.05) expect(dachhoehe(r.x0 + (r.x1 - r.x0) * u, r.z0 + (r.z1 - r.z0) * v)!).toBeGreaterThan(MAUER.hoehe + 0.8);
    for (const [x, z] of [[UMRISS.x0 - 0.8, 20], [UMRISS.x1 + 0.8, 20], [30, UMRISS.z0 - 0.8], [18, BAD.z1 + l + 0.8], [BAD.x0 - l - 0.8, 60], [50, TERRARIENRAUM.z1 + l + 0.8], [TERRARIENRAUM.x1 + l + 0.8, 60]] as const) expect(dachhoehe(x, z), `${x}, ${z}`).not.toBeNull();
    expect(dachhoehe((GARAGE.x0 + GARAGE.x1) / 2, (GARAGE.z0 + GARAGE.z1) / 2), 'über der Garage liegt ihr eigenes').toBeNull();
    h.entsorgen();
  });
  // Gezählt wird, was wirklich über sie hinausragt. Auf der Mauer dazwischen liegt nur der unterste Balken.
  it('kommt dem Dach der Garage nicht in die Quere, ob das zu ist, aufgeht oder offen steht', () => {
    const h = haus('mensch', 'hoch'), neben = ecken(dach(h).inhalt).filter((e) => e.z > GARAGE.z0 - AUSSENWAND && e.z < GARAGE.z1 + AUSSENWAND && e.x > GARAGE.x0);
    const unten = Math.min(...neben.map((e) => e.y)), vorn = Math.max(...neben.map((e) => e.x));
    expect(neben.length).toBeGreaterThan(100);
    for (const w of [0, 0.25, 0.5, 0.75, 1]) {
      h.dach(w, true); h.aktualisieren(0);
      const daneben = ecken(h.gruppe.getObjectByName('garagendach')!);
      expect(Math.max(...daneben.filter((e) => e.x < vorn + 0.3).map((e) => e.y)), `darunter, offen ${w}`).toBeLessThan(unten - 0.02);
      expect(Math.min(...daneben.filter((e) => e.y > unten - 0.02).map((e) => e.x), Infinity), `davor, offen ${w}`).toBeGreaterThan(vorn + 0.3);
    }
    h.entsorgen();
  });
  it('kein Fluchtfilm fliegt hindurch, und nie liegt es zwischen der Kamera und dem, was sie zeigt', () => {
    for (const [nr, f] of Object.entries(FLUCHTEN)) for (let t = 0; t <= f.dauer; t += 0.05) {
      const b = f.bild(t), s = f.stuetzen.filter((q) => q.t <= t).at(-1) ?? f.stuetzen[0]!, ziel = typeof s.ziel === 'function' ? s.ziel(t) : s.ziel, was = [...Object.values(b.teile), ...(b.figur ? [b.figur] : [])] as { x: number; y: number; z: number }[];
      for (const o of was) { const h = dachhoehe(o.x, o.z); if (h !== null) expect(o.y, `${nr} nach ${t.toFixed(2)} s`).toBeLessThan(MAUER.hoehe - 2); }
      for (let u = 0; u <= 1; u += 0.02) {
        const [x, y, z] = [0, 1, 2].map((i) => s.ort[i]! + (ziel[i]! - s.ort[i]!) * u) as [number, number, number], h = dachhoehe(x, z);
        if (h !== null) expect(y < MAUER.hoehe || y > h + 1, `${nr} nach ${t.toFixed(2)} s: Blick bei ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
      }
    }
  });

  it.each([['hoch', 50_000], ['niedrig', 28_000]] as const)('kostet drei Zeichenaufrufe und, von wo man auch schaut, wenig genug: Güte %s', (guete, grenze) => {
    const h = haus('mensch', guete), k = kamera(), viel: number[] = [];
    for (const wo of DRAUSSEN) { expect(schau(h, k, ORTE[wo])).toBe(1); viel.push(dreiecke(h)); }
    let da = 0;
    dach(h).inhalt.traverse((o) => { if (o instanceof Mesh && o.visible) { da++; expect(o.castShadow, o.name).toBe(false); } });
    expect(da).toBeLessThanOrEqual(3);
    expect(Math.min(...viel)).toBeGreaterThan(3000);
    expect(Math.max(...viel)).toBeLessThan(grenze);
    h.entsorgen();
  });
  it('was nicht zur Kamera schaut, bleibt weg, und was sie sieht, nie', () => {
    const h = haus('mensch', 'hoch'), k = kamera(), d = dach(h), netz = netze(d.inhalt, 'flaechen')[0]!, index = netz.geometry.index!.array, ort = netz.geometry.getAttribute('position');
    const p = [new Vector3(), new Vector3(), new Vector3()], n = new Vector3(), m = new Vector3(), zu = new Vector3(), schluessel = (l: ArrayLike<number>, i: number): string => [0, 1, 2].map((e) => { p[e]!.fromBufferAttribute(ort, l[i + e]!); netz.applyBoneTransform(l[i + e]!, p[e]!); return p[e]!.toArray().map((w) => w.toFixed(3)).join(); }).join('|');
    d.updateMatrixWorld(true); netz.skeleton.update();
    const alle: { key: string; mitte: Vector3; nach: Vector3 }[] = [];
    // Der Puffer hält alle Dreiecke, gezeichnet werden Abschnitte davon.
    for (let i = 0; i < index.length; i += 3) { const key = schluessel(index, i); n.subVectors(p[1]!, p[0]!).cross(zu.subVectors(p[2]!, p[0]!)); if (n.length() > 1e-3) alle.push({ key, mitte: m.copy(p[0]!).add(p[1]!).add(p[2]!).divideScalar(3).clone(), nach: n.clone().normalize() }); }
    for (const wo of ['garten', 'strasse', 'nest', 'schleife'] as const) {
      schau(h, k, ORTE[wo]);
      const da = new Set<string>(), ecken = gezeichneteEcken(netz.geometry);
      for (let i = 0; i < ecken.length; i += 3) da.add(schluessel(ecken, i));
      expect(da.size, wo).toBeLessThan(alle.length * 0.8);
      // Nur die Ziegel selbst, sie schauen steil nach oben; ganz flach von der Seite sieht man keinen.
      const fehlt = alle.filter(({ key, mitte, nach }) => {
        if (nach.y < 0.7 || da.has(key) || zu.copy(k.position).sub(mitte).normalize().dot(nach) < 0.03) return false;
        const bild = mitte.clone().project(k);
        return Math.abs(bild.x) < 0.98 && Math.abs(bild.y) < 0.98 && bild.z < 1;
      });
      expect(fehlt.slice(0, 4).map((f) => f.key), `${wo}: ${fehlt.length} fehlen`).toEqual([]);
    }
    h.entsorgen();
  });
});
