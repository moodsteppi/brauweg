// @vitest-environment node
/** Das Wurmloch im Bild: was man wann davon sieht und hört, ein einziger Aufruf, und der Ring auf dem Bildschirm genau dort, wo er in der Welt hängt. */
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import { PLANETARIUM, WURMLOCHRING } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { DurchgangSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { richtungAus } from '../../kamera';
import { EIGENER_RING, ringlage, ringmitte } from './ringblick';
import { Wurmloch, WURMLOCHNR } from './wurmloch';

const stand = (mehr: Partial<DurchgangSicht> = {}): DurchgangSicht => ({ nr: WURMLOCHNR, zustand: 'verriegelt', riegel: 3, auf: 0, fortschritt: 0, farbe: 5, drin: false, ...mehr });
const warte = (w: Wurmloch, s: number): void => { for (let t = 0; t < s; t += 1 / 30) w.aktualisieren(1 / 30); };
const wert = (w: Wurmloch, name: string): number => w.netz.material.uniforms[name]!.value as number;
afterEach(() => { Object.assign(EIGENER_RING, { winkel: 0, sterne: null, sitzt: false, summtUm: null }); });

describe('Das Wurmloch an der Scheibe', () => {
  it('verrät sich erst, wenn es freigeschaltet ist; dann kommt der Ring, der Strudel, der Faden', () => {
    const w = new Wurmloch(), laute = (): string[] => w.hole().map((l) => l.name);
    w.setze(stand(), false); warte(w, 0.2); expect(w.netz.visible).toBe(false);
    w.setze(stand({ zustand: 'unbekannt' }), true); warte(w, 0.2); expect(w.netz.visible).toBe(false);
    w.setze(stand(), true); warte(w, 0.2); expect([w.netz.visible, wert(w, 'uDa'), wert(w, 'uFrei')]).toEqual([true, 0, 1]);
    w.setze(stand({ drin: true }), true); warte(w, 1); expect([wert(w, 'uDa'), wert(w, 'uOffen')]).toEqual([1, 0]);
    w.setze(stand({ drin: true, zustand: 'offen' }), true); warte(w, 1.5); expect(wert(w, 'uOffen')).toBeCloseTo(1, 5); expect(laute()).toEqual(['wurmloch_auf']);
    w.setze(stand({ geflickt: true }), true); warte(w, 2); expect([wert(w, 'uOffen'), wert(w, 'uNaht')]).toEqual([0, 1]); expect(laute()).toEqual(['faden_naeht']);
    w.entsorgen();
  });
  it('in der neuen Runde steht alles sofort, ohne Klang, und keine Zahl geht dabei kaputt', () => {
    const w = new Wurmloch();
    w.neu(); w.setze(stand({ zustand: 'offen' }), true); w.aktualisieren(1 / 60);
    expect(wert(w, 'uOffen')).toBe(1); expect(w.hole()).toEqual([]);
    for (const [name, u] of Object.entries(w.netz.material.uniforms)) if (typeof u.value === 'number') expect(Number.isFinite(u.value), name).toBe(true);
    w.entsorgen();
  });
  it('zieht nur Staub hinein, wenn es offen ist und jemand davorsteht, und nicht während der Inkursion', () => {
    const w = new Wurmloch(), da = [WURMLOCHRING.davor];
    w.setze(stand({ zustand: 'offen' }), true); w.schaue([{ x: 5, y: 0, z: 5 }]); warte(w, 1.5); expect(wert(w, 'uNah')).toBe(0);
    w.schaue(da); warte(w, 1); expect(wert(w, 'uNah')).toBe(1);
    w.setze(stand({ zustand: 'offen', gesperrt: true }), true); warte(w, 1); expect([wert(w, 'uNah'), wert(w, 'uSperre')]).toEqual([0, 1]);
    w.entsorgen();
  });
  it('räumt das Bild, solange die zwei Erden aufeinander zulaufen oder die Zeit zurückläuft, und hängt danach gesperrt wieder da', () => {
    const w = new Wurmloch();
    w.setze(stand({ zustand: 'offen', gesperrt: true }), true); warte(w, 1); expect([w.netz.visible, wert(w, 'uWeg')]).toEqual([true, 0]);
    // Der Film läuft: Nach einer halben Sekunde steht nichts mehr vor der Scheibe.
    w.weiche(0.03); warte(w, 0.2); expect(wert(w, 'uWeg')).toBeGreaterThan(0.3); warte(w, 0.3); expect(w.netz.visible).toBe(false);
    w.weiche(0.9); warte(w, 1); expect(w.netz.visible).toBe(false);
    // Nach der Implosion steht es wieder da und sagt, dass es zu ist.
    w.weiche(1); warte(w, 0.6); expect([w.netz.visible, wert(w, 'uWeg'), wert(w, 'uSperre')]).toEqual([true, 0, 1]);
    w.weiche(0.5); warte(w, 0.6); expect(w.netz.visible).toBe(false);
    w.weiche(0); warte(w, 0.6); expect([w.netz.visible, wert(w, 'uWeg')]).toEqual([true, 0]);
    w.entsorgen();
  });
  it('folgt dem eigenen Finger und summt einmal je Fehlgriff', () => {
    const w = new Wurmloch();
    w.setze(stand({ drin: true }), true); warte(w, 0.5);
    Object.assign(EIGENER_RING, { winkel: 1.2, sterne: 0.7, sitzt: true }); warte(w, 0.5);
    expect([wert(w, 'uRing'), wert(w, 'uSterne'), wert(w, 'uStern'), wert(w, 'uSitzt')]).toEqual([1.2, 0.7, 1, 1]);
    EIGENER_RING.summtUm = 12; warte(w, 1); expect(w.hole().map((l) => l.name)).toEqual(['ring_summt']);
    w.entsorgen();
  });
  it('ist ein einziges Netz vor der Scheibe, auch mit seinen Sternen noch niedriger als der Kasten, und klein', () => {
    for (const fein of [true, false]) {
      const w = new Wurmloch(false, fein); w.netz.updateMatrixWorld(true); w.netz.geometry.computeBoundingBox();
      const b = w.netz.geometry.boundingBox!.clone().applyMatrix4(w.netz.matrixWorld);
      expect(b.max.z).toBeLessThan(WURMLOCHRING.z); expect(b.max.y).toBeLessThan(PLANETARIUM.hoehe); expect(b.min.y).toBeGreaterThan(PLANETARIUM.boden);
      expect(w.netz.geometry.getAttribute('position').count / 3).toBeLessThan(fein ? 1100 : 400);
      w.entsorgen();
    }
  });
});

describe('Der Blick auf den Ring', () => {
  it.each([390 / 844, 844 / 390, 16 / 9, 0.75])('bei %f ist er dort, wo der Finger ihn sucht, ganz im Bild und mit seinen Sternen', (seiten) => {
    const l = ringlage(seiten), k = new PerspectiveCamera(l.oeffnung, seiten, 0.1, 100), r = richtungAus(l.gier, l.neigung), O = WURMLOCHRING;
    k.position.set(l.ort.x, l.ort.y, l.ort.z); k.lookAt(l.ort.x + r.x, l.ort.y + r.y, l.ort.z + r.z); k.updateMatrixWorld(true);
    const aufSchirm = (x: number, y: number): [number, number] => { const v = new Vector3(x, y, O.z).project(k); return [(1 + v.x) / 2, (1 - v.y) / 2]; }, m = ringmitte(seiten), [x, y] = aufSchirm(O.x, O.y);
    expect(m.x).toBeCloseTo(x, 3); expect(m.y).toBeCloseTo(y, 3); expect(m.r).toBeCloseTo(y - aufSchirm(O.x, O.y + O.r)[1], 1);
    for (let i = 0; i < 12; i++) { const w = (i / 12) * 2 * Math.PI, [u, v] = aufSchirm(O.x + 1.34 * O.r * Math.sin(w), O.y + 1.34 * O.r * Math.cos(w)); expect(u).toBeGreaterThan(0.02); expect(u).toBeLessThan(seiten > 1 ? 0.6 : 0.98); expect(v).toBeGreaterThan(0.06); expect(v).toBeLessThan(seiten > 1 ? 1 : 0.68); }
  });
});
