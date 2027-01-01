import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3, type SkinnedMesh } from 'three';

import { MAUER, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGE, GARAGENTOR, INNEN } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { imWildgarten } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';
import type { SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueAlien, type Alien } from '../alien';
import { platzDa } from './koerperweg';
import { station, werkle } from './pflicht';

const BILD = 1 / 30;
const SPIELE = Object.keys(STATIONEN) as SpielArt[];
const laufe = (a: { aktualisieren(dt: number): void }, sekunden: number) => { for (let i = Math.round(sekunden / BILD); i > 0; i--) a.aktualisieren(BILD); };
const jaeger = (x = 27, z = 34): Alien => {
  const a = baueAlien({ guete: 'niedrig' });
  a.stimmung('jagt');
  a.blick({ x, y: 0, z });
  a.hand({ x, y: 0, z }, 0, { boden: 0 });
  laufe(a, 1.5);
  return a;
};
function ecken(a: Alien, jede = 5): Vector3[] {
  const m = a.gruppe.getObjectByName('alien-koerper') as SkinnedMesh, lage = m.geometry.getAttribute('position'), aus: Vector3[] = [];
  a.gruppe.updateMatrixWorld(true);
  m.skeleton.update();
  for (let i = 0; i < lage.count; i += jede) aus.push(m.applyBoneTransform(i, new Vector3().fromBufferAttribute(lage, i)));
  return aus;
}
const weiteste = (p: Vector3[], q: Vector3[]) => Math.max(...p.map((x, i) => x.distanceTo(q[i]!)));
/** Wohin die Nase zeigt, waagerecht. */
const nase = (a: Alien): Vector3 => {
  a.gruppe.updateMatrixWorld(true);
  const e = a.gruppe.getObjectByName('kopf')!.matrixWorld.elements;
  return new Vector3(e[8], 0, e[10]).normalize();
};
/** Mitte des Zimmers, in dem es steht. In der Garage steht mitten darin das Raumschiff, an dem es werkelt: Dort liegt hinter ihm die Tür, durch die es kam. Draußen vor der Hauswand ist es der Garten hinter ihm, im Wildgarten dessen oberer Rand, denn dort liegen alle Ausgänge unten. */
const tuer = (t: { von: number; bis: number }): number => (t.von + t.bis) / 2;
const zimmer = (p: { x: number; z: number }): Vector3 => imWildgarten(p) ? new Vector3(p.x, 0, p.z - 8)
  : p.x > GARAGE.x0 && p.z > GARAGE.z0 ? new Vector3(GARAGE.x0, 0, tuer(GARAGENTOR))
  : p.x > INNEN.x1 ? new Vector3(p.x + 8, 0, p.z)
  : p.z < INNEN.z0 ? new Vector3(p.x, 0, p.z - 8)
  : p.z > INNEN.z1 ? new Vector3(tuer(TERRARIENTUER), 0, INNEN.z1)
  : new Vector3(p.x < MAUER.x ? 17 : 51, 0, p.z < MAUER.z ? 11.5 : 34.5);
const richtung = (winkel: number): Vector3 => new Vector3(Math.sin(winkel), 0, Math.cos(winkel));

describe('Pflicht des Alien', () => {
  it.each(SPIELE)('%s: läuft aus dem Nachbarzimmer hin und steht dann mit dem Rücken zum Zimmer davor', (spiel) => {
    const { ort, winkel } = station(spiel), a = jaeger();
    expect(platzDa(ort.x, ort.z)).toBe(true);
    a.pflicht({ stufe: 'geht', spiel });
    laufe(a, WEG.dauer.geht);
    // Seine Hand ist im Spiel längst dort, wenn es anfängt; hier hat es den weitesten Weg.
    a.pflicht({ stufe: 'weg', spiel });
    laufe(a, 6);
    expect(Math.hypot(a.ort.x - ort.x, a.ort.z - ort.z)).toBeLessThan(0.2);
    expect(richtung(a.ort.winkel).dot(richtung(winkel))).toBeGreaterThan(0.99);
    expect(richtung(winkel).dot(zimmer(ort).sub(new Vector3(ort.x, 0, ort.z)).normalize())).toBeLessThan(0.3);
  });

  it.each(SPIELE)('%s: ist von außen beschäftigt, solange es dort steht', (spiel) => {
    const a = jaeger();
    a.neu();
    a.pflicht({ stufe: 'weg', spiel });
    laufe(a, 1);
    const vorher = ecken(a), weg = vorher.map(() => 0);
    for (let i = 0; i < 40; i++) { laufe(a, BILD); ecken(a).forEach((p, k) => { weg[k] = Math.max(weg[k]!, p.distanceTo(vorher[k]!)); }); }
    // Die Hände arbeiten, und der Rumpf geht mit: Mehr als nur zu atmen sieht man an einem guten Teil des Körpers.
    expect(Math.max(...weg)).toBeGreaterThan(0.8);
    expect(weg.filter((w) => w > 0.15).length).toBeGreaterThan(weg.length * 0.3);
  });

  it('werkelt an jeder Station anders', () => {
    const spur = (spiel: SpielArt): number[] => Array.from({ length: 30 }, (_, i) => {
      const ort = new Vector3();
      werkle(spiel, i * 0.1, 1, ort, new Vector3());
      return ort.toArray();
    }).flat();
    SPIELE.forEach((p, i) => SPIELE.slice(i + 1).forEach((q) => {
      const [a, b] = [spur(p), spur(q)];
      expect(Math.max(...a.map((x, k) => Math.abs(x - b[k]!))), `${p}/${q}`).toBeGreaterThan(0.6);
    }));
  });

  it.each(SPIELE)('%s: hat sich umgedreht, wenn es wieder da ist', (spiel) => {
    const a = jaeger();
    a.neu();
    a.pflicht({ stufe: 'weg', spiel });
    laufe(a, 1);
    const hinten = nase(a);
    const mitte = zimmer(a.ort);
    a.blick(mitte);
    a.pflicht({ stufe: 'kommt', spiel });
    laufe(a, WEG.dauer.kommt);
    expect(nase(a).dot(hinten)).toBeLessThan(0);
    expect(nase(a).dot(mitte.sub(new Vector3(a.ort.x, 0, a.ort.z)).normalize())).toBeGreaterThan(0.7);
  });

  it('lässt fallen, was es trägt, und nimmt bis zum Ende nichts an', () => {
    const a = jaeger(), szene = new Group().add(a.gruppe), last = new Mesh(new BoxGeometry(0.5, 1, 0.5), new MeshBasicMaterial());
    last.position.set(27, 0.5, 34);
    szene.add(last);
    a.halten(last);
    expect(last.parent).not.toBe(szene);
    a.pflicht({ stufe: 'geht', spiel: 'fliege' });
    expect(last.parent).toBe(szene);
    a.halten(last);
    expect(last.parent).toBe(szene);
    const b = jaeger();
    b.pflicht({ stufe: 'geht', spiel: 'fliege' });
    for (let i = 0; i < 20; i++) {
      a.hand({ x: 3, y: 0, z: 3 }, 1);
      a.aktualisieren(BILD);
      b.aktualisieren(BILD);
    }
    expect(weiteste(ecken(a), ecken(b))).toBeLessThan(0.05);
    a.pflicht(null);
    a.halten(last);
    expect(last.parent).not.toBe(szene);
  });

  it('springt bei keinem Wechsel der Stufe', () => {
    for (const [von, t, nach] of [['geht', 0.7, 'weg'], ['weg', 1.1, 'kommt'], ['geht', 1.3, null], ['kommt', 0.6, null]] as const) {
      const a = jaeger();
      a.pflicht({ stufe: von, spiel: 'kabel' });
      laufe(a, t);
      const vorher = ecken(a);
      a.pflicht(nach && { stufe: nach, spiel: 'kabel' });
      a.aktualisieren(0);
      expect(weiteste(vorher, ecken(a)), `${von} -> ${nach}`).toBeLessThan(0.1);
    }
  });

  it('steht für ein Gerät, das später dazukommt, gleich an seiner Station', () => {
    const a = baueAlien({ guete: 'niedrig' }), { ort } = station('socken');
    a.pflicht({ stufe: 'weg', spiel: 'socken' });
    a.aktualisieren(BILD);
    expect(Math.hypot(a.ort.x - ort.x, a.ort.z - ort.z)).toBeLessThan(0.05);
  });

  it('zeigt sich selbst dabei keine Hand', () => {
    const a = jaeger();
    a.nurHand(true);
    a.pflicht({ stufe: 'weg', spiel: 'suppe' });
    laufe(a, 0.5);
    const g = (a.gruppe.getObjectByName('alien-koerper') as SkinnedMesh).geometry, p = ecken(a, 1);
    const zu = Array.from({ length: g.drawRange.count }, (_, i) => p[g.index!.getX(i)]!);
    // Alles fällt auf einen Punkt zusammen.
    expect(Math.max(...zu.map((e) => e.distanceTo(zu[0]!)))).toBeLessThan(1e-3);
  });
});
