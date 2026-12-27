/** Das Haus gegen die Listen des Regelkerns: Was man sieht, muss da stehen, wo man dagegenläuft, und umgekehrt. */
import { Matrix4, Mesh, SkinnedMesh, Vector3, type Bone, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { DINGE, DINGMASS, DURCHGAENGE, KAESTEN, KARTON, KASTENMASS, MOEBEL, OEFFNUNG, WAENDE, WAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DingStand, DurchgangSicht, DurchgangZustand, KastenSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueDinge, HEBEHOEHE, type Dingmodell } from './dinge';
import { baueHaus, SCHNITT, type Hausmodell } from './haus';
import { baueSpuren } from './spuren';

const netze = (h: Hausmodell | Dingmodell): Mesh[] => { const l: Mesh[] = []; h.gruppe.traverse((o) => { if ((o as Mesh).isMesh) l.push(o as Mesh); }); return l; };
/** Alle Ecken der Flächen in der Welt, so wie die Grafikkarte sie setzt. */
function ecken(h: Hausmodell | Dingmodell): Vector3[] {
  h.gruppe.updateMatrixWorld(true);
  const netz = netze(h).find((n) => n.name === 'flaechen')!, ort = netz.geometry.getAttribute('position'), aus: Vector3[] = [];
  if (netz instanceof SkinnedMesh) netz.skeleton.update();
  for (let i = 0; i < ort.count; i++) {
    const v = new Vector3().fromBufferAttribute(ort, i);
    aus.push((netz instanceof SkinnedMesh ? netz.applyBoneTransform(i, v) : v).applyMatrix4(netz.matrixWorld));
  }
  return aus;
}
const alle = (zustand: DurchgangZustand, auf = 0): DurchgangSicht[] => DURCHGAENGE.map(({ nr }) => ({ nr, zustand, riegel: 3, auf, fortschritt: 0 }));
const laufe = (h: Hausmodell, s: number): void => { for (let t = 0; t < s; t += 1 / 30) h.aktualisieren(1 / 30); };
const knochen = (h: Hausmodell | Dingmodell, name: string): number[] => {
  let k: Bone | null = null;
  h.gruppe.traverse((o: Object3D) => { if (o.name === name) k = o as Bone; });
  return [...k!.matrix.elements];
};

describe('Das Haus', () => {
  it.each([['hoch', 45_000], ['niedrig', 38_000]] as const)('bleibt bei Güte %s bei drei Zeichenaufrufen und unter %i Dreiecken', (guete, grenze) => {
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

  it('in Tür und Mauseloch des Schuhkartons steht nichts', () => {
    const h = baueHaus({ guete: 'niedrig' });
    h.ansicht('mensch');
    const p = ecken(h);
    for (const [was, mitte, { von, bis }] of [['tuer', KARTON.x1, OEFFNUNG.tuer], ['loch', KARTON.z0, OEFFNUNG.loch]] as const) {
      // Quer zur Wand deren Dicke, längs die Öffnung ohne Rahmen und gefressenen Rand.
      const drin = p.filter((e) => { const [quer, laengs] = was === 'loch' ? [e.z, e.x] : [e.x, e.z]; return Math.abs(quer - mitte) < 0.3 && laengs > von + 0.45 && laengs < bis - 0.45 && e.y > 0.1 && e.y < 0.5; });
      expect(drin, was).toHaveLength(0);
    }
    h.entsorgen();
  });
});

describe('Ausgänge und Durchgänge', () => {
  it.each(DURCHGAENGE.map((d) => [d.art, d.nr] as const))('%s: zu ist durchkreuzt, offen hat grüne Zettel', (_, nr) => {
    const h = baueHaus({ guete: 'niedrig' }), da = (was: string): boolean => knochen(h, `${was}-${nr}`)[0] !== 0;
    h.durchgaenge(alle('zu'));
    expect([da('sperre'), da('frei')]).toEqual([true, false]);
    h.durchgaenge(alle('offen'));
    expect([da('sperre'), da('frei')]).toEqual([false, true]);
    h.entsorgen();
  });

  it.each(DURCHGAENGE.filter((d) => d.hinaus).map((d) => [d.art, d.nr] as const))('%s: verriegelt hängen die Schlösser davor, jedes geknackte fällt ab, und offen geht es auf', (_, nr) => {
    const h = baueHaus({ guete: 'niedrig' }), haengen = (): number => [0, 1, 2, 3].filter((i) => knochen(h, `schloss-ausgang-${nr}-${i}`)[0] !== 0 || knochen(h, `schloss-ausgang-${nr}-${i}`)[2] !== 0).length;
    h.durchgaenge(alle('verriegelt'));
    const zu = knochen(h, `teil-${nr}-0`), balken = knochen(h, `balken-${nr}`);
    expect(haengen()).toBe(3);
    h.durchgaenge(alle('verriegelt', 1));
    laufe(h, 1.5);
    expect(haengen()).toBe(2);
    expect(knochen(h, `teil-${nr}-0`)).toEqual(zu);
    h.durchgaenge(alle('offen', 3));
    laufe(h, 1.5);
    expect(haengen()).toBe(0);
    expect(Math.hypot(...knochen(h, `teil-${nr}-0`).map((x, i) => x - zu[i]!))).toBeGreaterThan(0.5);
    expect(knochen(h, `balken-${nr}`)).not.toEqual(balken);
    h.entsorgen();
  });
});

describe('Kästchen', () => {
  it('stehen, wo der Kern sie hat; über den verschlossenen schwebt ein Schlüssel, und offen klappt der Deckel auf', () => {
    const h = baueHaus({ guete: 'niedrig' }), stand = (zustand: KastenSicht['zustand']): KastenSicht[] => KAESTEN.map(({ nr }) => ({ nr, zustand, riegel: 2, auf: 0, fortschritt: 0 }));
    h.kaesten(stand('zu'));
    laufe(h, 0.2);
    for (const { nr, x, z } of KAESTEN) {
      const s = knochen(h, `kasten-schluessel-${nr}`);
      expect([s[12], s[14]]).toEqual([x, z]);
      expect(s[13]).toBeGreaterThan(KASTENMASS.h + 0.3);
    }
    const deckel = knochen(h, 'kasten-deckel-0');
    h.kaesten(stand('offen'));
    laufe(h, 3);
    expect(knochen(h, 'kasten-deckel-0')).not.toEqual(deckel);
    expect(knochen(h, 'kasten-schluessel-0')[0]).toBe(0);
    h.entsorgen();
  });
});

describe('Dinge zum Verstecken', () => {
  const da: DingStand[] = DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', seit: 0, von: { x: d.x, z: d.z } }));
  const mit = (nr: number, m: Partial<DingStand>): DingStand[] => da.map((d) => (d.nr === nr ? { ...d, ...m } : d));
  const ort = (m: Dingmodell, nr: number): [number, number, number] => knochen(m, `ding-${nr}`).slice(12, 15) as [number, number, number];
  const tisch = DINGE.find((d) => d.art === 'tisch')!, busch = DINGE.find((d) => d.art === 'busch')!;

  it('jedes steht, wo der Kern es hat, und ist so groß wie dort', () => {
    const m = baueDinge({ guete: 'niedrig' });
    m.stelle({ dinge: da, zeit: 10, hand: null, gemeint: null });
    const p = ecken(m);
    for (const d of DINGE) {
      const { b, t, h } = DINGMASS[d.art], drin = p.filter((e) => Math.abs(e.x - d.x) <= b / 2 + 0.35 && Math.abs(e.z - d.z) <= t / 2 + 0.35);
      const hoch = Math.max(...drin.map((e) => e.y));
      expect(Math.abs(hoch - h), `${d.art} ${d.nr}: ${hoch}`).toBeLessThan(0.45);
      expect(Math.max(...drin.map((e) => e.x)) - Math.min(...drin.map((e) => e.x)), `${d.art} ${d.nr}`).toBeGreaterThan(b * 0.75);
    }
    m.entsorgen();
  });
  it('der Tisch hängt hoch unter der Hand und steht danach, wo sie ihn abgestellt hat', () => {
    const m = baueDinge({ guete: 'niedrig' }), hand = { x: 20, y: 0, z: 15 };
    m.stelle({ dinge: mit(tisch.nr, { lage: 'gehoben', seit: 10 }), zeit: 12, hand, gemeint: null });
    expect(ort(m, tisch.nr)).toEqual([20, HEBEHOEHE, 15]);
    m.stelle({ dinge: mit(tisch.nr, { x: 21, z: 16, seit: 13, von: { x: 20, z: 15 } }), zeit: 14, hand, gemeint: null });
    expect(ort(m, tisch.nr)).toEqual([21, 0, 16]);
    m.entsorgen();
  });
  it('der Busch fliegt im Bogen und landet, wo der Kern ihn hat', () => {
    const m = baueDinge({ guete: 'niedrig' }), dinge = mit(busch.nr, { x: busch.x + 4, lage: 'fliegt', seit: 10 });
    const hoehen = [0, 0.2, 0.4, 5].map((t) => { m.stelle({ dinge, zeit: 10 + t, hand: null, gemeint: null }); return ort(m, busch.nr)[1]; });
    expect(Math.max(...hoehen)).toBeGreaterThan(1);
    expect(hoehen.at(-1)).toBeCloseTo(0);
    expect(ort(m, busch.nr)[0]).toBeCloseTo(busch.x + 4);
    m.entsorgen();
  });
});

describe('Spuren', () => {
  it('zeigen, was die Sicht meldet, und verschwinden mit ihr', () => {
    const m = baueSpuren(), spur = { x: 41, z: 5, winkel: 1, um: 3, farbe: 0, links: true };
    const da = (i: number): number[] | null => { const l = new Matrix4(); m.netz.getMatrixAt(i, l); return l.determinant() === 0 ? null : [l.elements[12]!, l.elements[14]!]; };
    m.stelle([spur, null, { ...spur, x: 42, farbe: 2 }], 4);
    expect([da(0), da(1), da(2)]).toEqual([[41, 5], null, [42, 5]]);
    // Nach ihrer Zeit sind sie weg, auch wenn die Sicht sie noch nennt.
    m.stelle([spur], 900);
    expect([da(0), da(2)]).toEqual([null, null]);
    m.entsorgen();
  });
});
