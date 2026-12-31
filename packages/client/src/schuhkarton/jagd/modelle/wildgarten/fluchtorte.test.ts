import { Group, Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { gibtNach, welleBei } from '@brauweg/schuhkarton-kern/jagd/knack/kurbeln';
import type { DurchgangSicht, KurbelAufgabe, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';
import { DAMM, EICHHORNAST, RIESENBAUM, STEG, WILDFLUCHTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { Stoffsatz } from '../../../modelle/stil-haus';
import { flackerstellen, fertigeListe, leereListe, sammle } from '../flackersuche';
import { Wildfluchten, type Dammbild, type Fluchtort } from './fluchtorte';
import { KOBEL, KOBELTOR } from './kobelmass';
import { dammbild, Kurbelblick, kurbellage } from './kurbelblick';
import { amUmriss, UMRISS } from './schneise';

const ORTE: Fluchtort[] = ['eichhorn', 'maeher', 'papierboot'];
const sicht = (art: Fluchtort, mehr: Partial<DurchgangSicht>): DurchgangSicht => ({ nr: DURCHGAENGE.find((d) => d.art === art)!.nr, zustand: 'verriegelt', riegel: 3, auf: 0, fortschritt: 0, farbe: 0, drin: false, ...mehr }) as DurchgangSicht;
const alle = (mehr: Partial<DurchgangSicht>): DurchgangSicht[] => ORTE.map((a) => sicht(a, mehr));
const bau = (guete: 'hoch' | 'niedrig' = 'niedrig'): Wildfluchten => new Wildfluchten(guete, new Stoffsatz(guete));
const laeuft = (w: Wildfluchten, sekunden: number): string[] => { const laute: string[] = []; for (let i = 0; i < sekunden * 30; i++) { w.aktualisieren(1 / 30); laute.push(...w.hole().map((l) => l.name)); } return laute; };
const damm = (weit: number): Dammbild => ({ weit, druck: 0.5, gruen: { von: 0, bis: 0.3 }, leicht: false });

describe('Die drei Wege aus dem Wildgarten', () => {
  it.each([['zu', { zustand: 'zu', farbe: null }], ['verriegelt', { drin: true, auf: 1 }], ['geflickt', { geflickt: true }], ['offen', { zustand: 'offen' }]] as const)('%s: nichts flackert, und jede Matrix ist eine Zahl', (_n, mehr) => {
    const w = bau('hoch');
    w.setze(alle({ zustand: 'zu' } as Partial<DurchgangSicht>)); laeuft(w, 0.1); w.setze(alle(mehr as Partial<DurchgangSicht>)); laeuft(w, 3.5);
    const g = new Group(), l = leereListe(); g.add(w.gruppe); g.updateMatrixWorld(true); sammle(l, g, 'wildfluchten');
    expect(flackerstellen(fertigeListe(l))).toEqual([]);
    for (const n of w.netz.netze) if ('skeleton' in n) expect((n as unknown as { skeleton: { bones: { matrix: { elements: number[] } }[] } }).skeleton.bones.every((b) => b.matrix.elements.every(Number.isFinite))).toBe(true);
    w.netz.entsorgen();
  }, 120_000);
  it('bleibt klein genug fürs Handy', () => {
    const dreiecke = (guete: 'hoch' | 'niedrig'): number => { const w = bau(guete); let n = 0; w.gruppe.traverse((o) => { if (o instanceof Mesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); w.netz.entsorgen(); return n; };
    expect(dreiecke('niedrig')).toBeLessThan(60_000); expect(dreiecke('hoch')).toBeLessThan(110_000);
  });
  it('geht ein Weg auf, brennen erst die Laser, dann fällt das Stück; beim Dazukommen ist alles schon geschehen', () => {
    const w = bau(); w.setze(alle({})); expect(w.gebrannt).toBe(0);
    w.setze(alle({ zustand: 'offen' })); const laute = laeuft(w, 3);
    expect(laute.indexOf('laser_brennt')).toBeGreaterThanOrEqual(0); expect(laute.indexOf('hecke_faellt')).toBeGreaterThan(laute.indexOf('laser_brennt')); expect(w.gebrannt).toBe(1);
    w.neu(); w.setze(alle({ zustand: 'offen' })); expect(laeuft(w, 3)).toEqual([]);
    w.netz.entsorgen();
  });
  it('das Eichhörnchen schimpft nur, wenn jemand nah ist, und nagt, wenn es die Nuss hat', () => {
    const w = bau(), { davor } = WILDFLUCHTEN.eichhorn; w.setze(alle({}));
    expect(laeuft(w, 4)).toEqual([]);
    w.schaue([davor]); expect(laeuft(w, 4)).toEqual(['eichhorn_keckert']);
    w.setze(alle({ drin: true })); expect(new Set(laeuft(w, 9))).toEqual(new Set(['eichhorn_nagt']));
    w.netz.entsorgen();
  });
  it('jeder Zahn ratscht, ein Rutscher kracht, und offen schießt das Wasser', () => {
    const w = bau(); w.setze(alle({ drin: true })); w.setzeDamm(damm(0));
    const nach = (weit: number): string[] => { w.setzeDamm(damm(weit)); return laeuft(w, 1); };
    expect([nach(0.25), nach(0.5), nach(0.25), nach(0.5), nach(0.75), nach(1)]).toEqual([['kurbel_ratscht'], ['kurbel_ratscht'], ['kurbel_springt'], ['kurbel_ratscht'], ['kurbel_ratscht'], ['damm_schwall']]);
    expect(w.stroemt).toBe(1);
    w.setze(alle({ geflickt: true })); expect(w.stroemt, 'mit Stämmen davor fließt nichts').toBe(0);
    w.netz.entsorgen();
  });
  it('der Kobel hängt am Ende des Asts, sein Törchen schaut zu dem, der auf dem Ast kommt', () => {
    const { bis } = EICHHORNAST, { davor } = WILDFLUCHTEN.eichhorn;
    expect(Math.hypot(KOBEL.x - bis.x, KOBEL.z - bis.z)).toBeLessThan(KOBEL.r + 0.4);
    // `gier` ist die Richtung hinein: Wer davorsteht, hat sie im Rücken des Törchens.
    expect((davor.x - KOBELTOR.x) * Math.sin(KOBELTOR.gier) + (davor.z - KOBELTOR.z) * Math.cos(KOBELTOR.gier)).toBeLessThan(0.6);
    expect(Math.hypot(KOBEL.x - RIESENBAUM.x, KOBEL.z - RIESENBAUM.z)).toBeGreaterThan(KOBEL.r + 2);
  });
  it('unter dem, der auf dem Steg steht, liegen Bohlen, genau in der Höhe des Kerns', () => {
    const w = bau(), oben: number[] = [];
    w.gruppe.traverse((o) => { if (!(o instanceof Mesh)) return; const p = o.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - STEG.x) < STEG.b / 2 && Math.abs(p.getZ(i) - STEG.z) < STEG.t / 2 + 0.2 && Math.abs(p.getY(i) - STEG.y) < 0.02) oben.push(p.getX(i)); });
    expect(oben.length).toBeGreaterThan(20); expect(Math.max(...oben) - Math.min(...oben)).toBeGreaterThan(STEG.b * 0.9);
    w.netz.entsorgen();
  });
  it('die Laser fahren den Umriss einmal ganz herum', () => {
    const p = Array.from({ length: 200 }, (_, i) => amUmriss(i / 199)), hoch = Math.max(...UMRISS.map(([, y]) => y));
    for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1])).toBeLessThan(0.12);
    expect(Math.max(...p.map(([, y]) => y))).toBeCloseTo(hoch, 1);
  });
});

describe('Kurbeln am Damm', () => {
  const a: KurbelAufgabe = { art: 'kurbeln', seit: 10, wellen: [1, 1.4, 1.2], zaehne: 0, anzahl: 4, zuletzt: -1 };
  const s = (knack: boolean): Sicht => ({ damm: { lage: 'kurbelt', seit: 10, weit: 0.25 }, ich: { knack: knack ? { ziel: { art: 'ausgang', nr: 0 }, aufgabe: a, nr: 0, gesperrtBis: 0 } : null } }) as unknown as Sicht;
  it('der Zeiger steht genau dann im Grünen, wenn die Kurbel nachgibt', () => {
    let gruen = 0;
    for (let t = 10.1; t < 16; t += 0.05) { const b = dammbild(s(true), t); expect(b.druck <= b.gruen.bis).toBe(b.leicht); if (b.leicht) gruen++; }
    expect(gruen).toBeGreaterThan(10); expect(dammbild(s(true), 11).gruen.bis).toBe(KNACK.kurbeln.leicht);
    expect(gibtNach(a, 10.5)).toBe(true); expect(welleBei(a, 11.1).nr).toBe(1);
  });
  it('wer nur zuschaut, sieht den Schieber, aber nie, wann es leicht geht', () => { for (let t = 10; t < 14; t += 0.1) expect(dammbild(s(false), t)).toMatchObject({ weit: 0.25, leicht: false }); });
  it.each([['hochkant', 390 / 844], ['quer', 844 / 390]])('%s liegen Welle und Manometer im Bild, über oder neben der Karte', (_n, seiten) => {
    const l = kurbellage(seiten), halb = Math.tan((l.oeffnung * Math.PI) / 360);
    for (const y of [1.02, 1.92]) {
      const dx = DAMM.kurbel.x - l.ort.x, dy = y - l.ort.y, dz = DAMM.kurbel.z - l.ort.z, vor = dx * Math.sin(l.gier) + dz * Math.cos(l.gier), tief = vor * Math.cos(l.neigung) - dy * Math.sin(l.neigung), hoch = vor * Math.sin(l.neigung) + dy * Math.cos(l.neigung), quer = -dx * Math.cos(l.gier) + dz * Math.sin(l.gier);
      expect(Math.abs(quer / (tief * halb * seiten))).toBeLessThan(0.75);
      const oben = hoch / (tief * halb);
      expect(oben).toBeLessThan(0.75); if (seiten < 1) expect(oben, 'über der Karte').toBeGreaterThan(-0.35);
      if (seiten > 1) expect(quer / (tief * halb * seiten), 'links neben der Karte').toBeLessThan(0.1);
    }
  });
  it('die Kamera fährt hin und wieder zurück, bei weniger Bewegung steht sie sofort dort', () => {
    const spiel = { ort: { x: 18, y: 4, z: 76 }, gier: 0, neigung: 0.3, oeffnung: 55 }, k = new Kurbelblick(), ruhig = new Kurbelblick(true);
    expect(k.bild(0.1, false, spiel, 0.5)).toBeNull();
    const erst = k.bild(0.1, true, spiel, 0.5)!; expect(erst.ort.z).toBeGreaterThan(76); expect(erst.ort.z).toBeLessThan(kurbellage(0.5).ort.z);
    expect(k.bild(2, true, spiel, 0.5)!.ort).toEqual(kurbellage(0.5).ort); expect(k.bild(2, false, spiel, 0.5)).toBeNull();
    expect(ruhig.bild(0.001, true, spiel, 0.5)!.ort).toEqual(kurbellage(0.5).ort);
  });
});
