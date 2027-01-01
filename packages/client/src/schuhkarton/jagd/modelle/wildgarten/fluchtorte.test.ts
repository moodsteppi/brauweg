import { Group, Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DurchgangSicht, KurbelAufgabe, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';
import { EICHHORNAST, RIESENBAUM, STEG, WILDFLUCHTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { Stoffsatz } from '../../../modelle/stil-haus';
import { flackerstellen, fertigeListe, leereListe, sammle } from '../flackersuche';
import { Wildfluchten, type Dammbild, type Fluchtort } from './fluchtorte';
import { KOBEL, KOBELTOR } from './kobelmass';
import { dammbild, EIGENE_HAND, Kurbelblick, kurbellage, kurbelmitte } from './kurbelblick';
import { amUmriss, UMRISS } from './schneise';

const ORTE: Fluchtort[] = ['eichhorn', 'maeher', 'papierboot'];
const sicht = (art: Fluchtort, mehr: Partial<DurchgangSicht>): DurchgangSicht => ({ nr: DURCHGAENGE.find((d) => d.art === art)!.nr, zustand: 'verriegelt', riegel: 3, auf: 0, fortschritt: 0, farbe: 0, drin: false, ...mehr }) as DurchgangSicht;
const alle = (mehr: Partial<DurchgangSicht>): DurchgangSicht[] => ORTE.map((a) => sicht(a, mehr));
const bau = (guete: 'hoch' | 'niedrig' = 'niedrig'): Wildfluchten => new Wildfluchten(guete, new Stoffsatz(guete));
const laeuft = (w: Wildfluchten, sekunden: number): string[] => { const laute: string[] = []; for (let i = 0; i < sekunden * 30; i++) { w.aktualisieren(1 / 30); laute.push(...w.hole().map((l) => l.name)); } return laute; };
const damm = (weit: number, quietschUm: number | null = null): Dammbild => ({ weit, kurbel: weit * KNACK.kurbeln.umdrehungen, gedreht: weit * KNACK.kurbeln.umdrehungen, quietschUm });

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
  it('es ratscht im Tempo der Drehung, quietscht einmal je Quietschen, und offen schießt das Wasser', () => {
    const w = bau(); w.setze(alle({ drin: true })); w.setzeDamm(damm(0));
    // Eine Sekunde drehen, in jedem Bild ein Stück; zurück kommt, was davon zu hören war.
    const dreht = (von: number, bis: number): string[] => Array.from({ length: 30 }, (_, i) => { w.setzeDamm(damm(von + ((bis - von) * (i + 1)) / 30)); w.aktualisieren(1 / 30); return w.hole().map((l) => l.name); }).flat();
    const langsam = dreht(0, 0.1), schnell = dreht(0.1, 0.3);
    expect(new Set([...langsam, ...schnell])).toEqual(new Set(['kurbel_ratscht'])); expect(schnell.length).toBeGreaterThan(langsam.length * 1.7);
    expect(dreht(0.3, 0.3), 'steht sie, ist es still').toEqual([]);
    const quietscht = (um: number): string[] => { w.setzeDamm(damm(0.3, um)); return laeuft(w, 0.5); };
    // Erst weiß es das Gerät, kurz darauf sagt es auch der Server.
    expect([quietscht(20), quietscht(20), quietscht(20.1), quietscht(23)]).toEqual([['hahn_quietscht'], [], [], ['hahn_quietscht']]);
    w.setzeDamm(damm(1, 23)); expect(laeuft(w, 1)).toEqual(['damm_schwall']);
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
  const a = { art: 'kurbeln', stand: 0 } as KurbelAufgabe;
  const s = (knack: boolean): Sicht => ({ damm: { lage: 'kurbelt', seit: 10, weit: 0.25, quietschUm: 12 }, ich: { knack: knack ? { ziel: { art: 'ausgang', nr: 0 }, aufgabe: a, nr: 0, gesperrtBis: 0 } : null } }) as unknown as Sicht;
  it('wer selbst kurbelt, dem folgt sie sofort; bei allen anderen dreht sie sich mit dem Schieber', () => {
    Object.assign(EIGENE_HAND, { kurbel: -1.3, gedreht: 1.3, quietschUm: null });
    expect(dammbild(s(true))).toEqual({ weit: 0.25, kurbel: -1.3, gedreht: 1.3, quietschUm: null });
    expect(dammbild(s(false))).toEqual({ weit: 0.25, kurbel: 3, gedreht: 3, quietschUm: 12, fern: true });
  });
  it.each([['hochkant', 390 / 844], ['schmal', 360 / 740], ['quer', 844 / 390]])('%s liegt der Kreis der Kurbel ganz im Bild, über oder links neben der Karte', (_n, seiten) => {
    const { x, y, r } = kurbelmitte(seiten), quer = r / seiten;
    expect(r * (seiten < 1 ? 844 : 390), 'groß genug für einen Daumen').toBeGreaterThan(60);
    expect(x - quer).toBeGreaterThan(0.02); expect(x + quer).toBeLessThan(seiten < 1 ? 0.98 : 0.52);
    expect(y - r).toBeGreaterThan(0.1); expect(y + r).toBeLessThan(seiten < 1 ? 0.68 : 0.95);
  });
  it('die Kamera fährt hin und wieder zurück, bei weniger Bewegung steht sie sofort dort', () => {
    const spiel = { ort: { x: 18, y: 4, z: 76 }, gier: 0, neigung: 0.3, oeffnung: 55 }, k = new Kurbelblick(), ruhig = new Kurbelblick(true);
    expect(k.bild(0.1, false, spiel, 0.5)).toBeNull();
    const erst = k.bild(0.1, true, spiel, 0.5)!; expect(erst.ort.z).toBeGreaterThan(76); expect(erst.ort.z).toBeLessThan(kurbellage(0.5).ort.z);
    expect(k.bild(2, true, spiel, 0.5)!.ort).toEqual(kurbellage(0.5).ort); expect(k.bild(2, false, spiel, 0.5)).toBeNull();
    expect(ruhig.bild(0.001, true, spiel, 0.5)!.ort).toEqual(kurbellage(0.5).ort);
  });
});
