/** Der Terrarienraum gegen die Maße des Kerns: Was man sieht, muss da sein, wo man stehen bleibt und wo man steht, die Fische bleiben im Wasser, und das Ganze darf nicht mehr kosten, als ein Handy trägt. */
import { Group, type Bone, type BufferGeometry, type Mesh, type ShaderMaterial, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AQUARIUM, FUTTERTISCH, QUALLENKUGEL, TERRARIENRAUM, WELTBECKEN } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { Bastler, wuerfel, type Fertig, type Guete } from '../../../modelle/stil-haus';
import { fertigeListe, flackerstellen, leereListe, sammle } from '../flackersuche';
import type { Haus } from '../formen';
import { kieshoehe } from './aquarium';
import { FISCHE, fischlage } from './leben';
import { KUGEL, WASSER } from './mass';
import { baueTerrarienraum, Terrarienleben } from './raum';

const T = TERRARIENRAUM;
interface Probe { gruppe: Group; fertig: Fertig; leben: Terrarienleben; gelenke: readonly Bone[] }
function raum(guete: Guete, sanft = false): Probe {
  const k = new Bastler(), h = { terrarien: { k, ...Object.fromEntries(['boden', 'fest', 'krone', 'wand', 'oben', 'loch'].map((w) => [w, k.gelenk(w)])) } } as unknown as Haus, gruppe = new Group();
  baueTerrarienraum(h, wuerfel(131), guete === 'hoch');
  const leben = new Terrarienleben(h, guete === 'hoch', sanft), fertig = k.fertig(gruppe, guete, guete === 'hoch' ? 0.6 : 0.9);
  gruppe.name = 'terrarien';
  gruppe.add(...leben.netze);
  return { gruppe, fertig, leben, gelenke: k.gelenke };
}
/** Alle Ecken der Flächen in der Welt, mit dem Gelenk, an dem sie hängen. */
function ecken({ gruppe, fertig, gelenke }: Probe): { gelenk: string; p: Vector3 }[] {
  gruppe.updateMatrixWorld(true);
  const n = fertig.netze[0] as SkinnedMesh, ort = n.geometry.getAttribute('position'), haut = n.geometry.getAttribute('skinIndex');
  n.skeleton.update();
  return Array.from({ length: ort.count }, (_, i) => ({ gelenk: gelenke[haut.getX(i)]!.name, p: n.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)) }));
}
const dreiecke = (g: BufferGeometry): number => g.index!.count / 3, EPS = 0.03;
const HIER = MOEBEL.filter((m) => m.x > T.x0 && m.x < T.x1 + 0.1 && m.z > T.z0 && ['becken', 'aquarium', 'quallenkugel'].includes(m.art));

describe('Der Terrarienraum', () => {
  it.each([['hoch', 45_000], ['niedrig', 20_000]] as const)('kostet bei Güte %s höchstens %i Dreiecke und neben dem Netz des Zimmers einen einzigen Aufruf', (guete, grenze) => {
    const r = raum(guete), zahl = [...r.fertig.netze, ...r.leben.netze].map((n) => dreiecke(n.geometry)).reduce((a, b) => a + b, 0);
    expect(zahl).toBeLessThan(grenze); expect(r.leben.netze).toHaveLength(1);
    r.fertig.entsorgen(); r.leben.entsorgen();
  });
  it('was man berühren kann, steht in seinem Hindernis; alles andere liegt flach, klebt an der Wand oder hängt über Kopfhöhe', () => {
    expect(HIER).toHaveLength(WELTBECKEN.length + 2);
    const F = FUTTERTISCH, daneben = ecken(raum('hoch')).filter(({ p: { x, y, z } }) => {
      if (y < 0.06 || y > 4.5) return false;
      if (Math.min(x - T.x0, T.x1 - x, z - T.z0, T.z1 - z) < 0.33) return false;
      if (x > F.x0 - EPS && x < F.x1 + EPS && z > F.z0 - EPS && z < F.z1 + EPS && y > F.hoehe - 0.4 - EPS) return false;
      return !HIER.some((m) => (m.rund ? Math.hypot(x - m.x, z - m.z) < m.b / 2 + EPS : Math.abs(x - m.x) < m.b / 2 + EPS && Math.abs(z - m.z) < m.t / 2 + EPS) && y < m.y + EPS);
    });
    expect(daneben.slice(0, 5).map(({ gelenk, p }) => `${gelenk} ${p.toArray().map((v) => v.toFixed(2)).join(' ')}`)).toEqual([]);
  });
  it('jeder Deckel ist genau so hoch wie in den Regeln: Darauf steht man, und nichts ragt durch die Füße', () => {
    const e = ecken(raum('hoch')).filter((q) => q.gelenk === 'fest');
    for (const q of [...WELTBECKEN, AQUARIUM]) {
      const oben = Math.max(...e.filter(({ p }) => p.x > q.x0 + 0.05 && p.x < q.x1 - 0.05 && p.z > q.z0 + 0.05 && p.z < q.z1 - 0.05 && p.y < q.hoehe + 0.6).map(({ p }) => p.y));
      expect(oben, `${q.hoehe}`).toBeCloseTo(q.hoehe, 2);
    }
    const K = QUALLENKUGEL, rund = e.filter(({ p }) => Math.hypot(p.x - K.x, p.z - K.z) < K.r + 0.1).map(({ p }) => p), hoch = Math.max(...rund.map((p) => p.y));
    expect(hoch).toBeGreaterThan(K.hoehe - 0.01); expect(hoch).toBeLessThan(K.hoehe + 0.02);
    // Auch am Rand des Hindernisses hat man noch etwas unter den Füßen.
    expect(Math.max(...rund.filter((p) => p.y > K.hoehe - 0.06).map((p) => Math.hypot(p.x - K.x, p.z - K.z)))).toBeGreaterThan(K.r - 0.07);
  });
  it('Fische bleiben im Wasser und über dem Kies, Quallen in ihrer Kugel', () => {
    const ort = new Vector3(), nase = { drilling: 0.5, streif: 0.25, laterne: 0.75 }, schwanz = { drilling: 0.75, streif: 0.35, laterne: 1.2 };
    for (const b of FISCHE) for (let t = 0; t < 1 / Math.abs(b.tempo); t += 0.25) for (const l of [nase[b.art], -schwanz[b.art]]) {
      ort.set(l, 0, 0).applyMatrix4(fischlage(b, t));
      const wo = `${b.art} ${t} ${ort.toArray().map((v) => v.toFixed(2)).join(' ')}`;
      expect(ort.x > AQUARIUM.x0 + 0.1 && ort.x < AQUARIUM.x1 - 0.1 && ort.z > AQUARIUM.z0 + 0.1 && ort.z < AQUARIUM.z1 - 0.1, wo).toBe(true);
      expect(ort.y, wo).toBeLessThan(WASSER - 0.15); expect(ort.y, wo).toBeGreaterThan(kieshoehe(ort.x, ort.z) + 0.1);
    }
    const r = raum('hoch');
    for (let i = 0; i < 40; i++) { r.leben.neu(); r.leben.aktualisieren(i * 1.3, 0); for (const g of r.gelenke.filter((b) => /qualle|faeden/.test(b.name))) expect(ort.setFromMatrixPosition(g.matrix).distanceTo(new Vector3(KUGEL.x, KUGEL.y, KUGEL.z)), g.name).toBeLessThan(KUGEL.r - 0.3); }
  });
  it('rührt sich nur, wenn jemand hinschaut, und mit „weniger Bewegung“ kaum', () => {
    const r = raum('niedrig'), fisch = r.gelenke.find((b) => b.name === 'terrarien-fisch-0')!, wo = (): number[] => [...fisch.matrix.elements];
    r.leben.aktualisieren(0.1, 0);
    const still = wo();
    r.leben.aktualisieren(2, 0); expect(wo()).toEqual(still);
    (r.leben.netze[0] as Mesh).onBeforeRender(...([] as unknown as Parameters<Mesh['onBeforeRender']>));
    r.leben.aktualisieren(0.1, 0); expect(wo()).not.toEqual(still);
    const weg = (sanft: boolean): number => { const q = raum('niedrig', sanft), f = q.gelenke.find((b) => b.name === 'terrarien-fisch-0')!, a = new Vector3().setFromMatrixPosition(f.matrix); q.leben.neu(); q.leben.aktualisieren(1, 0); return new Vector3().setFromMatrixPosition(f.matrix).distanceTo(a); };
    expect(weg(true)).toBeLessThan(weg(false) * 0.4);
  });
  it('für das Alien sind die Schnecken mit den Wänden weg, und es meldet, wenn sich daran etwas ändert', () => {
    const { leben } = raum('niedrig');
    expect([...leben.verborgen(0)]).toEqual([]); expect([...leben.verborgen(1)].length).toBeGreaterThan(0);
    expect(leben.aktualisieren(0.1, 0)).toBe(false); expect(leben.aktualisieren(0.1, 1)).toBe(true); expect(leben.aktualisieren(0.1, 1)).toBe(false);
    expect(Number(((leben.netze[0] as Mesh).material as ShaderMaterial).uniforms.uZeit!.value)).toBeGreaterThanOrEqual(0);
  });
  it.each(['hoch', 'niedrig'] as const)('nichts flackert, Güte %s', (guete) => {
    const r = raum(guete), l = leereListe();
    r.leben.neu(); r.leben.aktualisieren(7.3, 0);
    sammle(l, r.gruppe, 'terrarien');
    expect(flackerstellen(fertigeListe(l), () => true)).toEqual([]);
  }, 120_000);
});
