// @vitest-environment node
import type { Bone, Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import { MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';

import { Bastler, wuerfel, type Saeule } from '../../modelle/stil-haus';
import type { Abteil, Haus, Ort } from './formen';
import { baueKarton } from './karton';
import { ausschlag, BEBENTEMPO, haltung, kippeln, KIPPELT, KLAPPERT, Klapperzeug, nachfedern, NACHFEDERN, type Los } from './klappern';
import { DAUER } from './krachbewegung';
import { Krachzeug } from './krachzeug';
import { baueMoebel } from './moebelbau';
import { baueZimmer } from './zimmer';

const ORTE: readonly Ort[] = ['schlafzimmer', 'flur', 'wohnzimmer', 'kueche', 'garage', 'garten', 'badezimmer', 'heizraum', 'terrarien'];
const leeresHaus = (): Haus => Object.fromEntries(ORTE.map((o): [Ort, Abteil] => { const k = new Bastler(), je = (was: string): Bone => k.gelenk(`${was}-${o}`); return [o, { k, boden: je('boden'), fest: je('fest'), krone: je('krone'), wand: je('wand'), oben: je('oben'), loch: je('loch') }]; })) as Record<Ort, Abteil>;
/** Alle Ecken je Gelenk, in den Maßen des Gelenks: Flächen, Striche und Schatten. */
function eckenJe(h: Haus): Map<Bone, number[]> {
  const je = new Map<Bone, number[]>();
  type Topf = { ort: number[]; knochen: number[] };
  for (const o of ORTE) for (const topf of ['flaechen', 'linien', 'flecken'] as const) {
    const { k } = h[o], { ort, knochen } = (k as unknown as Record<typeof topf, Topf>)[topf];
    knochen.forEach((nr, i) => { const b = k.gelenke[nr]!; let l = je.get(b); if (!l) je.set(b, (l = [])); l.push(ort[i * 3]!, ort[i * 3 + 1]!, ort[i * 3 + 2]!); });
  }
  return je;
}
/** Wie weit ragt das Weiteste aus seiner Säule, zur Seite, nach oben und unter den Boden? Alles unter 0 ist darin. */
function ragt(l: readonly number[], { elements: m }: Matrix4, s: Saeule): number {
  let aus = -Infinity;
  for (let i = 0; i < l.length; i += 3) {
    const [x, y, z] = [l[i]!, l[i + 1]!, l[i + 2]!], wx = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, wy = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, wz = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
    aus = Math.max(aus, Math.hypot(wx - s.x, wz - s.z) - s.weit, wy - s.oben);
  }
  return aus;
}
const lagen = (b: Iterable<Bone>): string => [...b].map((e) => e.matrix.elements.map((x) => x.toFixed(9)).join()).join('|');

describe('Krachmacher', () => {
  it.each([true, false])('jedes Teil bleibt in seiner Säule, woher der Fuß auch kommt, und am Ende liegt alles genau wie zuvor (fein: %s)', (fein) => {
    const h = leeresHaus(), z = new Krachzeug(h, wuerfel(23), fein), bereiche = new Map(z.bereiche()), je = eckenJe(h), vorher = lagen(bereiche.keys());
    for (const [dx, dz] of [[0, 0], [0.3, 0.1], [-0.2, 0.25], [0, -0.35]] as const) {
      for (const m of KRACHMACHER) z.macht(m.nr, { x: m.x + dx, z: m.z + dz });
      z.betritt(KRACHMACHER.map((m) => ({ x: m.x + dx, y: 0, z: m.z + dz })));
      for (let t = 0; t < 4; t += 0.05) {
        if (t > 1.5) z.betritt([]);
        z.aktualisieren(0.05);
        for (const [b, s] of bereiche) expect(ragt(je.get(b)!, b.matrix, s), `${b.name} nach ${t.toFixed(2)} s`).toBeLessThan(0);
      }
      expect(lagen(bereiche.keys())).toBe(vorher);
    }
  });
  it('bebt der Boden, hüpft das Nahe, das Ferne nicht; wer gerade umfällt, fällt ungestört', () => {
    const h = leeresHaus(), z = new Krachzeug(h, wuerfel(23), false), m = KRACHMACHER.find((e) => e.art === 'dosen')!, bone = (nr: number): Bone => ORTE.flatMap((o) => h[o].k.gelenke).find((b) => b.name === `krach-${nr}`)!, fern = KRACHMACHER.find((e) => Math.hypot(e.x - m.x, e.z - m.z) > 20)!;
    const [a, b] = [lagen([bone(m.nr)]), lagen([bone(fern.nr)])];
    z.bebe(m, 10, 1); z.aktualisieren(0.12);
    expect(lagen([bone(m.nr)])).not.toBe(a);
    expect(lagen([bone(fern.nr)])).toBe(b);
    z.aktualisieren(2);
    expect(lagen([bone(m.nr)])).toBe(a);
    z.macht(m.nr); z.aktualisieren(1);
    const liegt = lagen([bone(m.nr)]);
    z.neu(); z.macht(m.nr); z.bebe(m, 10, 1); z.aktualisieren(1);
    expect(lagen([bone(m.nr)])).toBe(liegt);
  });
  it('wer weniger Bewegung eingestellt hat, sieht es nur zucken', () => {
    const h = leeresHaus(), z = new Krachzeug(h, wuerfel(23), false, true), bereiche = [...z.bereiche()], vorher = bereiche.map(([b]) => b.matrix.elements.slice(12, 15));
    for (const m of KRACHMACHER) z.macht(m.nr);
    let weit = 0;
    for (let t = 0; t < Math.max(...Object.values(DAUER)); t += 0.05) { z.aktualisieren(0.05); bereiche.forEach(([b], i) => { weit = Math.max(weit, Math.hypot(...b.matrix.elements.slice(12, 15).map((x, j) => x - vorher[i]![j]!))); }); }
    expect(weit).toBeGreaterThan(0.01);
    expect(weit).toBeLessThan(0.15);
  });
});

describe('Was klappert', () => {
  const haus = (sanft = false): { h: Haus; z: Klapperzeug } => { const h = leeresHaus(); baueZimmer(h, wuerfel(11), 9); baueKarton(h.wohnzimmer, wuerfel(31)); baueMoebel(h, 9); return { h, z: new Klapperzeug(h, sanft) }; };
  const vase = MOEBEL.find((m) => m.art === 'vase')!, an = ([, s]: readonly [Bone, Saeule]): boolean => Math.hypot(s.x - vase.x, s.z - vase.z) < 0.01;

  it('jedes bleibt in seiner Säule, auch wenn die Faust gleich zweimal daneben einschlägt, und steht danach genau wie zuvor', () => {
    const { h, z } = haus(), bereiche = [...z.bereiche()], je = eckenJe(h), vorher = lagen(bereiche.map(([b]) => b));
    expect(bereiche.length).toBeGreaterThan(40);
    for (const [b, s] of bereiche) { z.bebe({ x: s.x + 0.6, z: s.z - 0.8 }, 1.5, 1.15); expect(ragt(je.get(b)!, b.matrix, s), b.name).toBeLessThan(0); }
    for (let t = 0; t < 4; t += 0.04) {
      if (Math.abs(t - 0.4) < 0.01) for (const [, s] of bereiche) z.bebe({ x: s.x - 0.9, z: s.z + 0.3 }, 1.5, 1);
      z.aktualisieren(0.04);
      for (const [b, s] of bereiche) expect(ragt(je.get(b)!, b.matrix, s), `${b.name} nach ${t.toFixed(2)} s`).toBeLessThan(0);
    }
    expect(lagen(bereiche.map(([b]) => b))).toBe(vorher);
  });
  it('das Beben braucht seine Zeit durchs Zimmer, und weit weg rührt sich nichts', () => {
    const { z } = haus(), [bone] = [...z.bereiche()].find(an)!, still = lagen([bone]);
    z.bebe({ x: vase.x - 6, z: vase.z }, 14, 1);
    z.aktualisieren(6 / BEBENTEMPO - 0.02);
    expect(lagen([bone])).toBe(still);
    z.aktualisieren(0.1);
    expect(lagen([bone])).not.toBe(still);
    z.neu();
    z.bebe({ x: vase.x - 20, z: vase.z }, 14, 1); z.aktualisieren(1);
    expect(lagen([bone])).toBe(still);
  });
  it('sagt, was dabei klirrt: das Geschirr, das es am stärksten trifft, und wann das Beben dort ist; Bücher und weit Entferntes nicht', () => {
    const { z } = haus(), nah = z.bebe({ x: vase.x - 3, z: vase.z }, 14, 1)!, buecher = MOEBEL.find((m) => m.art === 'buecher')!;
    const d = Math.hypot(nah.ort.x - (vase.x - 3), nah.ort.z - vase.z);
    expect(d).toBeLessThanOrEqual(3 + 1e-9);
    expect(nah.nach).toBeCloseTo(d / BEBENTEMPO, 9);
    expect(nah.kraft).toBeCloseTo(1 - (d / 14) ** 2, 9);
    expect(z.bebe({ x: vase.x - 3, z: vase.z }, 14, 0.3)!.kraft).toBeCloseTo(nah.kraft * 0.3, 9);
    // Zu hören ist es auch bei dem, der weniger Bewegung sehen will.
    expect(haus(true).z.bebe({ x: vase.x - 3, z: vase.z }, 14, 1)!.kraft).toBeCloseTo(nah.kraft, 9);
    expect(z.bebe(buecher, 0.1, 1)).toBeNull();
    expect(z.bebe({ x: -200, z: 0 }, 14, 1)).toBeNull();
  });
  it('es macht mit, was sein Träger tut, auch mitten im Wackeln', () => {
    const { h, z } = haus(), traeger = h.flur.oben, [bone] = [...z.von(new Set([traeger]))];
    traeger.matrix.makeScale(1, 0.5, 1); z.folge();
    expect(lagen([bone!])).toBe(lagen([traeger]));
    expect([...z.von(new Set([h.garten.oben]))]).toEqual([]);
  });
  it('was steht, taucht nie in das, worauf es steht; je näher, desto kräftiger; wer es ruhiger will, bekommt weniger', () => {
    const topf: Los = { art: 'steht', ort: { x: 3, y: 5, z: -2 }, weit: 1.2, hoch: 1.6 };
    const rund = Array.from({ length: 12 }, (_, i) => [Math.sin(i * 0.5236) * 1.2, Math.cos(i * 0.5236) * 1.2] as const), eckig = [[-1.2, -0.4], [1.2, -0.4], [-1.2, 0.4], [1.2, 0.4]] as const;
    for (const [was, rand] of [[topf, rund], [{ ...topf, tief: 0.4 }, eckig]] as const) for (let w = 0; w < 6.2; w += 0.5) for (let t = 0; t < KLAPPERT.steht; t += 0.02) {
      const { elements: m } = haltung(was, ausschlag(was, t, 1.15, w));
      for (const [x, z] of rand) expect(m[1]! * (3 + x) + m[5]! * 5 + m[9]! * (z - 2) + m[13]!).toBeGreaterThan(5 - 1e-6);
    }
    const spitze = (kraft: number, art: Los['art']): number => Math.max(...Array.from({ length: 80 }, (_, i) => Math.hypot(...ausschlag({ ...topf, art }, i / 40, kraft, 1).slice(0, 2))));
    for (const art of ['steht', 'haengt', 'schirm', 'lehnt'] as const) { expect(spitze(1, art), art).toBeGreaterThan(0.03); expect(spitze(1, art), art).toBeLessThan(0.3); expect(spitze(0.4, art), art).toBeLessThan(spitze(1, art) * 0.5); expect(ausschlag({ ...topf, art }, KLAPPERT[art], 1, 1)).toEqual([0, 0, 0]); }
    const weit = (sanft: boolean): number => { const { z } = haus(sanft), [bone] = [...z.bereiche()].find(an)!; let m = 0; z.bebe({ x: vase.x - 2, z: vase.z }, 14, 1); for (let i = 0; i < 40; i++) { z.aktualisieren(0.03); m = Math.max(m, Math.abs(bone.matrix.elements[13]!)); } return m; };
    expect(weit(true)).toBeLessThan(weit(false) * 0.5);
  });
  it('Türen, Deckel und Abgestelltes schwingen nach und stehen dann still', () => {
    expect([nachfedern(0), nachfedern(NACHFEDERN), nachfedern(9)]).toEqual([0, 0, 0]);
    const l = Array.from({ length: 75 }, (_, i) => nachfedern(i / 100));
    expect(Math.max(...l)).toBeGreaterThan(0.7); expect(Math.max(...l)).toBeLessThanOrEqual(1); expect(Math.min(...l)).toBeLessThan(-0.2);
    expect([kippeln(-0.01, { b: 2, t: 1 }), kippeln(KIPPELT, { b: 2, t: 1 })]).toEqual([null, null]);
    // Um die kurze Seite: vor und zurück, wenn es breiter als tief ist, sonst seitlich.
    expect(kippeln(0.08, { b: 2, t: 1 })).toMatchObject({ quer: 0 }); expect(kippeln(0.08, { b: 1, t: 2 })).toMatchObject({ vor: 0 });
    expect(kippeln(0.08, { b: 2, t: 1 })!.hoch).toBeGreaterThan(0.01);
  });
});
