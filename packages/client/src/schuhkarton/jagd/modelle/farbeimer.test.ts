// @vitest-environment jsdom
/** Der große Farbeimer: Brett, Rohr und Eimer stehen, wo die Regeln sie haben, und was das Alien davon an den Bildrand bekommt, lässt die Mitte frei. */
import { Group, Vector3, type Bone, type InstancedMesh, type Mesh, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';

import { FARBWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import {
  EIMER_MASS as EIMER, EIMERBRETT_MASS as EIMERBRETT, EIMERFARBEN, EIMERKNALL_MASS as EIMERKNALL, eimerlageMass as eimerlage, EIMERROHR_MASS as EIMERROHR, HAKENUM, HEBTUM, KIPPPLATZ,
  KLECKS_MASS as KLECKS, KNALLUM, LOSUM, WINDE_MASS as WINDE,
} from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { ortImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { EimerStand, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { FARBEIMER } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Bastler } from '../../modelle/stil-haus';
import { eimersatz, eimersatzAlien } from '../oberflaeche/eimerhinweis';
import { deckt } from '../oberflaeche/Farbrand';
import { eimerblick } from '../eimerblick';
import { Farbeimermodell } from './farbeimer';
import type { Abteil, Haus, Ort } from './formen';

const ORTE: readonly Ort[] = ['schlafzimmer', 'flur', 'wohnzimmer', 'kueche', 'garage', 'garten'];
const leeresHaus = (): Haus => Object.fromEntries(ORTE.map((o): [Ort, Abteil] => { const k = new Bastler(), je = (was: string): Bone => k.gelenk(`${was}-${o}`); return [o, { k, boden: je('boden'), fest: je('fest'), oben: je('oben'), dach: je('dach'), rueck: je('rueck'), wand: je('wand') } as unknown as Abteil]; })) as unknown as Haus;
const STEHT: EimerStand = { lage: 'steht', seit: null, mal: 0 };
/** Der erste Eimer, `t` Sekunden nach dem Druck. */
const los = (t: number): EimerStand => ({ lage: t < KNALLUM ? 'kippt' : t < HEBTUM ? 'liegt' : t < FARBEIMER.pause ? 'winde' : 'steht', seit: 0, mal: 1 });

function baue() {
  const h = leeresHaus(), m = new Farbeimermodell(h, true), gruppe = new Group(), fertig = h.garage.k.fertig(gruppe, 'niedrig', 0.9);
  const punkte = (passt: RegExp): Vector3[] => {
    for (const b of h.garage.k.gelenke) b.matrixWorldNeedsUpdate = true;
    gruppe.updateMatrixWorld(true);
    const aus: Vector3[] = [];
    gruppe.traverse((o) => {
      const n = o as SkinnedMesh;
      if (!n.isSkinnedMesh) return;
      const { position: ort, skinIndex: an } = n.geometry.attributes;
      for (let i = 0; i < ort!.count; i++) { const b = n.skeleton.bones[an!.getX(i)]!; if (passt.test(b.name) && b.matrix.determinant() !== 0) aus.push(new Vector3().fromBufferAttribute(ort as never, i).applyMatrix4(b.matrix)); }
    });
    return aus;
  };
  const setze = (stand: EimerStand, zeit: number, tief = 0): void => { m.setze(stand, zeit); m.aktualisieren(tief); };
  return { m, punkte, setze, weg: (tief: number) => new Set([...m.verborgen(tief)].map((b) => b.name)), ende: () => fertig.entsorgen() };
}
const spanne = (p: readonly Vector3[], a: 'x' | 'y' | 'z'): [number, number] => [Math.min(...p.map((e) => e[a])), Math.max(...p.map((e) => e[a]))];

describe('Der große Farbeimer', () => {
  it('das Brett liegt eben da, wo man steht; für das Alien bleibt nur der Rand', () => {
    const { punkte, setze, weg, ende } = baue();
    setze(STEHT, 10);
    const oben = punkte(/^eimerbrett$/).filter((e) => Math.abs(e.y - EIMERBRETT.y) < 0.06);
    expect(spanne(oben, 'x')[0]).toBeCloseTo(EIMERBRETT.x - EIMERBRETT.b / 2, 0);
    expect(spanne(oben, 'x')[1]).toBeCloseTo(EIMERBRETT.x + EIMERBRETT.b / 2, 0);
    expect(spanne(oben, 'z')[1]).toBeCloseTo(EIMERBRETT.vorn, 0);
    expect([weg(0).has('eimerbrett-geist'), weg(0).has('eimerbrett')]).toEqual([true, false]);
    expect([weg(1).has('eimerbrett-geist'), weg(1).has('eimerbrett')]).toEqual([false, true]);
    ende();
  });
  it('das Rohr lässt unten den Weg in die Leitung frei, und seine Haube ist zum Eimer hin offen', () => {
    const { punkte, setze, ende } = baue();
    setze(STEHT, 10);
    const rohr = punkte(/^farbrohr$/);
    // Aufrecht läuft man darunter durch in die Öffnung am Boden.
    expect(spanne(rohr, 'y')[0]).toBeGreaterThan(1.3);
    expect(spanne(rohr, 'y')[1]).toBeGreaterThan(EIMERBRETT.y + 1.4);
    const { x, y, z } = EIMERROHR.oben;
    expect(rohr.filter((e) => e.y > y + 0.15 && e.y < y + 1.1 && e.x > EIMERROHR.x + EIMERROHR.radius * 0.8 && e.x < x + 0.3 && Math.abs(e.z - z) < 0.3)).toEqual([]);
    ende();
  });
  it('der Eimer ist größer als ein Mensch, steht, fällt und liegt genau dort, wo die Regeln ihn haben, und steckt nie im Boden', () => {
    const { punkte, setze, ende } = baue();
    setze(STEHT, 10);
    const [unten, rand] = spanne(punkte(/^farbeimer$/), 'y');
    expect(unten).toBeCloseTo(EIMERBRETT.y, 1);
    expect(rand - unten).toBeGreaterThan(1.3);
    for (const t of [0.1, LOSUM - 0.05, LOSUM + 0.2, KNALLUM - 0.02, KNALLUM + 0.2, KNALLUM + 3, HAKENUM + 0.5, HEBTUM + 0.4, FARBEIMER.pause - 1, FARBEIMER.pause - 0.1]) {
      setze(los(t), t);
      const p = punkte(/^farbeimer$/), { mitte } = eimerlage(los(t), t), wo = `nach ${t.toFixed(2)} s`;
      expect(spanne(p, 'y')[0], wo).toBeGreaterThan(-0.12);
      for (const a of ['x', 'y', 'z'] as const) { const [von, bis] = spanne(p, a); expect(Math.abs((von + bis) / 2 - mitte[a]), `${wo}, ${a}`).toBeLessThan(0.3); }
    }
    ende();
  });
  it('außen klebt immer genau eine Farbe, der nächste bringt eine andere, und nach vieren geht es von vorn los', () => {
    const { m, punkte, setze, weg, ende } = baue(), bunt = (): number[] => Array.from({ length: EIMERFARBEN }, (_, i) => i).filter((i) => !weg(0).has(`eimerfarbe-${i}`));
    for (let mal = 0; mal <= EIMERFARBEN; mal++) { setze({ ...STEHT, mal }, 10); expect(bunt()).toEqual([mal % EIMERFARBEN]); }
    setze(los(KNALLUM + 1), KNALLUM + 1);
    expect(bunt()).toEqual([0]);
    expect(punkte(/^eimerfuellung-/), 'ausgelaufen ist er leer').toEqual([]);
    setze(los(HEBTUM + 1), HEBTUM + 1);
    expect(bunt()).toEqual([1]);
    m.neu(); m.aktualisieren(0);
    expect(bunt()).toEqual([0]);
    ende();
  });
  it('der Haken hängt an der Schiene, erreicht den Eimer am Boden und trägt ihn hinauf', () => {
    const { punkte, setze, ende } = baue(), haken = (): [number, number] => spanne(punkte(/^windenhaken$/), 'y');
    for (const t of [2, HEBTUM + 0.9, FARBEIMER.pause - 1.5]) { setze(los(t), t); expect(spanne(punkte(/^windenseil$/), 'y')[1]).toBeLessThan(WINDE.y); expect(spanne(punkte(/^windenseil$/), 'y')[0]).toBeGreaterThan(haken()[0]); }
    setze(los(HEBTUM - 0.02), HEBTUM - 0.02);
    expect(haken()[0]).toBeLessThan(2 * EIMER.rand + 0.4);
    ende();
  });
  it('die Farbe liegt ab dem Aufprall, die Tropfen fliegen nur kurz, und am Ende ist der Boden wieder sauber', () => {
    const { m, setze, ende } = baue(), [klecks, tropfen] = m.gruppe.children as [Mesh, InstancedMesh], da = (t: number): boolean[] => { setze(los(t), t); return [klecks.visible, tropfen.visible]; };
    expect(da(KNALLUM - 0.05)).toEqual([false, false]);
    expect(da(KNALLUM + 0.1)).toEqual([true, true]);
    expect(da(KNALLUM + 3)).toEqual([true, false]);
    expect(da(KNALLUM + FARBEIMER.klecks + 0.1)).toEqual([false, false]);
    expect(Math.hypot(KLECKS.x - EIMERKNALL.x, KLECKS.z - EIMERKNALL.z)).toBeLessThan(1);
    ende();
  });
});

describe('Was dazu gesagt und gezeigt wird', () => {
  const lage = (bau: (r: Runde) => void): Sicht => {
    const r = new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
    r.welt.zeit = 20; versetze(r.welt.menschen[0]!, KIPPPLATZ); bau(r);
    return r.sichtFuer(1);
  };
  const satz = (s: Sicht, nah = false): string | undefined => eimersatz(s, s.menschen[0]!, () => nah)?.text;
  it('oben sagt der Satz, was geht: kippen, jetzt oder warten; unten im Zimmer sagt er nichts', () => {
    expect(satz(lage(() => undefined))).toBe('eimer.kippen');
    expect(satz(lage(() => undefined), true)).toBe('eimer.jetzt');
    expect(satz(lage((r) => { r.welt.eimer = { ...los(5), seit: 15 }; }))).toBe('eimer.neuer');
    expect(satz(lage((r) => versetze(r.welt.menschen[0]!, { ...KIPPPLATZ, y: 0 })))).toBeUndefined();
    const s = lage(() => undefined);
    expect(eimersatz(s, { ...s.menschen[0]!, gang: FARBWEG.nr }, () => false)?.text).toBe('eimer.rohr');
    expect(eimersatzAlien(s)).toBeNull();
  });
  it('oben schaut die Kamera hinaus und steiler hinab, unten nicht', () => {
    // Im Plan geht es nach +z hinaus, dorthin kippt der Eimer auch.
    const hin = ortImPlan(eimerblick(KIPPPLATZ)!);
    expect(hin.x).toBeCloseTo(EIMERKNALL.x); expect(hin.z).toBeGreaterThan(EIMERKNALL.z);
    expect(eimerblick({ ...KIPPPLATZ, y: 0 })).toBeNull();
  });
  it('die Farbe am Bildrand ist sofort da und nach der Zeit aus den Regeln wieder weg', () => {
    expect([deckt(-0.1), deckt(0), deckt(FARBEIMER.geblendet / 2), deckt(FARBEIMER.geblendet)]).toEqual([0, 1, 1, 0]);
    expect(deckt(FARBEIMER.geblendet - 0.35)).toBeCloseTo(0.5, 5);
  });
});
