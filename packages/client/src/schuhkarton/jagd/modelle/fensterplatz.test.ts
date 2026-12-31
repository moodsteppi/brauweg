/** Fensterplatz und Post gegen den Regelkern: Laub, wo man versteckt ist, die Ranke, wo man klettert, und Briefe, die dort liegen bleiben, wo danach der Stapel steht. */
import { Mesh, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { DINGMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BRIEFSCHLITZ, FUNDPLATZ, POST, POSTDAUER, POSTPLAETZE } from '@brauweg/schuhkarton-kern/jagd/briefschlitz';
import { BLATTWERK, FENSTERBANK, GROSSER_TOPF, neuePflanze, PFLANZE, RANKE } from '@brauweg/schuhkarton-kern/jagd/fensterplatz';
import type { PflanzeSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueHaus, type Hausmodell } from './haus';

/** Alle gezeichneten Ecken an Gelenken, die so heißen, in der Welt. */
function ecken(h: Hausmodell, teil: RegExp): Vector3[] {
  const aus: Vector3[] = [];
  h.gruppe.updateMatrixWorld(true);
  h.gruppe.traverse((o) => {
    if (!(o instanceof SkinnedMesh) || o.name !== 'flaechen') return;
    const { index, drawRange } = (o as Mesh).geometry, ort = o.geometry.getAttribute('position'), haut = o.geometry.getAttribute('skinIndex');
    o.skeleton.update();
    for (const i of new Set((index!.array as Uint16Array).subarray(drawRange.start, drawRange.start + Math.min(index!.count, drawRange.count)))) {
      if (teil.test(o.skeleton.bones[haut.getX(i)]!.name)) aus.push(o.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)).applyMatrix4(o.matrixWorld));
    }
  });
  return aus;
}
const spanne = (l: readonly Vector3[], a: 'x' | 'y' | 'z'): [number, number] => [Math.min(...l.map((e) => e[a])), Math.max(...l.map((e) => e[a]))];
const { knackt: _, ...frisch } = neuePflanze(), pflanze = (mehr: Partial<PflanzeSicht>): PflanzeSicht => ({ ...frisch, giesst: false, ...mehr });
const haus = (): Hausmodell => { const h = baueHaus({ guete: 'niedrig' }); h.ansicht('mensch'); h.aktualisieren(0); return h; };

describe('Die Pflanze', () => {
  it('trocken hängen nur ihre welken Blätter da, gewachsen reicht die Ranke von der Bank bis zum Boden, so breit wie im Kern', () => {
    const h = haus(), ranke = /^pflanze-ranke$/, laub = /^pflanze-laub/;
    h.pflanze(pflanze({}), 1); h.aktualisieren(0);
    expect(ecken(h, /^pflanze-welk$/).length).toBeGreaterThan(20);
    expect([ecken(h, ranke).length, ecken(h, laub).length]).toEqual([0, 0]);

    h.pflanze(pflanze({ stufe: 'gewachsen', seit: 1 }), 20); h.aktualisieren(0);
    expect(ecken(h, /^pflanze-welk$/)).toHaveLength(0);
    const r = ecken(h, ranke), [unten, oben] = spanne(r, 'y'), [von, bis] = spanne(r, 'z');
    expect(unten).toBeGreaterThan(-0.02); expect(unten).toBeLessThan(0.25);
    expect(Math.abs(oben - FENSTERBANK.y)).toBeLessThan(0.25);
    for (const [ist, soll] of [[von, RANKE.z - RANKE.t / 2], [bis, RANKE.z + RANKE.t / 2]] as const) expect(Math.abs(ist - soll)).toBeLessThan(0.35);
    // Vor der Kante der Bank, sonst steckte sie darin.
    expect(spanne(r, 'x')[0]).toBeGreaterThan(FENSTERBANK.x1 - 0.12);
    h.entsorgen();
  });
  it('ihr Laub deckt den Platz, an dem man versteckt ist: Von oben ist über keiner freien Stelle darin weit und breit kein Blatt', () => {
    const h = haus();
    h.pflanze(pflanze({ stufe: 'gewachsen', seit: 1 }), 20); h.aktualisieren(0);
    const l = ecken(h, /^pflanze-laub/).filter((e) => e.y > FENSTERBANK.y + 0.4);
    for (let x = BLATTWERK.x0 + 0.4; x <= FENSTERBANK.x1 - 0.2; x += 0.3) for (let z = BLATTWERK.z0 + 0.3; z <= BLATTWERK.z1 - 0.3; z += 0.3) {
      if (Math.hypot(x - GROSSER_TOPF.x, z - GROSSER_TOPF.z) < GROSSER_TOPF.b / 2 + 0.3) continue;
      expect(Math.min(...l.map((e) => Math.hypot(e.x - x, e.z - z))), `${x.toFixed(1)} | ${z.toFixed(1)}`).toBeLessThan(0.75);
    }
    h.entsorgen();
  });
  it('greift das Alien hinein, schlägt das Laub hoch, und von oben liegt frei, wer darunter steckt; danach steht es wieder wie vorher', () => {
    const h = haus(), laub = (zeit: number, schwanktSeit = 20): Vector3[] => { h.pflanze(pflanze({ stufe: 'gewachsen', seit: 1, schwanktSeit }), zeit); h.aktualisieren(0.01); return ecken(h, /^pflanze-laub/); };
    // Über einer Figur, die vor dem Topf steht, und wie viel überhaupt noch ins Zimmer ragt.
    const vorher = laub(19.9, -99), ueber = (l: readonly Vector3[]): number => l.filter((e) => Math.hypot(e.x - 2.15, e.z - GROSSER_TOPF.z) < 0.5).length, ragt = (l: readonly Vector3[]): number => l.filter((e) => e.x > GROSSER_TOPF.x + GROSSER_TOPF.b / 2 + 0.25).length;
    expect(ueber(vorher)).toBeGreaterThan(10);
    for (const seit of [0.3, 1, PFLANZE.schwankt - 0.7]) { const l = laub(20 + seit); expect(ueber(l), `${seit}`).toBe(0); expect(ragt(l), `${seit}`).toBeLessThan(ragt(vorher) / 10); }
    const danach = laub(20 + PFLANZE.schwankt + 0.1);
    expect(Math.max(...danach.map((e, i) => e.distanceTo(vorher[i]!)))).toBeLessThan(0.001);
    h.entsorgen();
  });
});

describe('Die Post', () => {
  it('jeder Brief kommt aus dem Schlitz und bleibt dort liegen, wo danach der Stapel steht; vorher und nachher zeigt das Haus keinen', () => {
    const h = haus(), sicht = { lieferung: 1, seit: 10, faellt: true }, zu = (zeit: number, liegt = false): Vector3[] => { h.post(sicht, liegt, false, zeit); h.aktualisieren(0.01); return ecken(h, /^brief-\d$/); };
    h.post({ lieferung: 0, seit: 0, faellt: false }, false, false, 5); h.aktualisieren(0);
    expect(ecken(h, /^brief-\d$/)).toHaveLength(0);
    expect(zu(10 + POST.klappert - 0.05)).toHaveLength(0);
    const erster = zu(10 + POST.klappert + POST.faellt * 0.28), [tief, hoch] = spanne(erster, 'y');
    expect(erster.length).toBeGreaterThan(8);
    expect(tief).toBeGreaterThan(BRIEFSCHLITZ.y - BRIEFSCHLITZ.h); expect(hoch).toBeLessThan(BRIEFSCHLITZ.y + BRIEFSCHLITZ.h);
    const da = zu(10 + POSTDAUER - 0.001), { b, t, h: hoehe } = DINGMASS.poststapel, platz = POSTPLAETZE[0]!;
    for (const [a, mitte, breit] of [['x', platz.x, b], ['z', platz.z, t]] as const) for (const [i, e] of spanne(da, a).entries()) expect(Math.abs(e - (mitte + (i - 0.5) * breit)), a).toBeLessThan(0.3);
    expect(spanne(da, 'y')[0]).toBeGreaterThan(-0.03); expect(Math.abs(spanne(da, 'y')[1] - hoehe)).toBeLessThan(0.15);
    expect(zu(10 + POSTDAUER, true)).toHaveLength(0);
    h.entsorgen();
  });
  it('steckte ein Werkzeug darin, liegt der Umschlag auf seinem Platz, auch noch, wenn es jemand hat; in der nächsten Runde ist er weg', () => {
    const h = haus(), sicht = { lieferung: 1, seit: 10, faellt: false }, da = (): Vector3[] => ecken(h, /^fundumschlag$/);
    h.post(sicht, false, false, 12); h.aktualisieren(0.01);
    expect(da()).toHaveLength(0);
    for (const fund of [true, false]) {
      h.post(sicht, true, fund, 15); h.aktualisieren(2);
      expect(da().length).toBeGreaterThan(8);
      for (const a of ['x', 'z'] as const) { const [von, bis] = spanne(da(), a); expect(Math.abs((von + bis) / 2 - FUNDPLATZ[a])).toBeLessThan(0.3); }
      expect(spanne(da(), 'y')[1]).toBeLessThan(0.35);
    }
    h.neu();
    h.post({ lieferung: 0, seit: 0, faellt: false }, false, false, 1); h.aktualisieren(0);
    expect(da()).toHaveLength(0);
    h.entsorgen();
  });
});
