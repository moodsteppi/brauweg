/**
 * Zeitfahren mit Geist (09.12.2026): Aufnahme, Wiedergabe, Bestzeit-Speicher und ein ganzes Zeitfahren im
 * Autopiloten auf Burghof-Ring.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { type Aufnahme, geistLage, geistLaden, geistMerken, neueAufnahme, rundenzeiten } from './geist';
import { rennenSchritt, zeitfahrRennen } from './rennen';
import { baueStrecke } from './strecke';
import { BURGHOF_RING } from './strecken';

const strecke = baueStrecke(BURGHOF_RING);
const STILL = { lenken: 0, drift: false };

describe('Geist', () => {
  beforeEach(() => localStorage.clear());

  it('blendet zwischen zwei Proben weich über, auch über ±π', () => {
    const a: Aufnahme = { takt: 0.1, punkte: [0, 0, 0, 3.1, 10, 2, 0, -3.1], runden: [] };
    const o = { x: 0, y: 0, z: 0, rich: 0 };
    expect(geistLage(a, 0.05, o)).toBe(true);
    expect(o.x).toBeCloseTo(5);
    expect(o.y).toBeCloseTo(1);
    // Der kurze Weg von 3,1 nach −3,1 geht über π, nicht rückwärts über 0.
    expect(Math.abs(o.rich)).toBeGreaterThan(3.1);
    expect(geistLage(a, 0.2, o)).toBe(false);
  });

  it('speichert nur eine bessere Zeit', () => {
    const a = neueAufnahme();
    a.punkte.push(0, 0, 0, 0, 1, 0, 0, 0);
    expect(geistMerken('probe', a, 90, 'Du')).toBe(true);
    expect(geistLaden('probe')?.zeit).toBe(90);
    expect(geistMerken('probe', a, 95, 'Du')).toBe(false);
    expect(geistLaden('probe')?.zeit).toBe(90);
    expect(geistMerken('probe', a, 88.5, 'Du')).toBe(true);
    expect(geistLaden('probe')?.zeit).toBe(88.5);
  });

  it('nimmt kaputte Daten nicht als Geist', () => {
    localStorage.setItem('brauweg.kart.geist.kaputt', '{"zeit":"schnell"}');
    expect(geistLaden('kaputt')).toBeNull();
    localStorage.setItem('brauweg.kart.geist.kaputt', 'kein json');
    expect(geistLaden('kaputt')).toBeNull();
  });

  it('rechnet Rundenzeiten aus den Linienzeiten', () => {
    expect(rundenzeiten([30, 58, 87])).toEqual([30, 28, 29]);
  });

  it('ein ganzes Zeitfahren: allein, ohne Würfel, drei Runden aufgenommen, und der Geist fährt sie nach', () => {
    const r = zeitfahrRennen(strecke, 'Du', '#3d9a4a', true);
    expect(r.fahrer).toHaveLength(1);
    expect(r.wuerfel).toHaveLength(0);
    const DT = 1 / 60;
    for (let n = 0; n < 60 * 400 && r.fahrer[0]!.kart.ziel === null; n += 1) rennenSchritt(r, STILL, false, DT);
    const ziel = r.fahrer[0]!.kart.ziel;
    expect(ziel).not.toBeNull();
    const a = r.aufnahme!;
    expect(a.runden).toHaveLength(3);
    expect(a.runden[2]).toBeCloseTo(ziel!, 5);
    expect(a.runden[0]).toBeLessThan(a.runden[1]!);
    // Je Zehntelsekunde eine Probe, bis ins Ziel.
    expect(a.punkte.length / 4).toBeGreaterThanOrEqual(Math.floor(ziel! / 0.1));
    expect(a.punkte.length / 4).toBeLessThanOrEqual(Math.ceil(ziel! / 0.1) + 2);
    // Der Geist steht mitten im Rennen dort, wo das Kart damals war (auf ein paar Meter genau).
    const o = { x: 0, y: 0, z: 0, rich: 0 };
    expect(geistLage(a, ziel! / 2, o)).toBe(true);
    const i = Math.round(ziel! / 2 / 0.1) * 4;
    expect(Math.hypot(o.x - a.punkte[i]!, o.z - a.punkte[i + 2]!)).toBeLessThan(3);

    // Zweites Zeitfahren mit diesem Geist: Er hängt am Rennen und wird nach seinem Ziel unsichtbar.
    expect(geistMerken('burghof', a, ziel!, 'Du')).toBe(true);
    const r2 = zeitfahrRennen(strecke, 'Du', '#3d9a4a', true, 'basis', undefined, geistLaden('burghof'));
    expect(r2.geist?.zeit).toBeCloseTo(ziel!, 5);
    expect(geistLage(r2.geist!, ziel! + 1, o)).toBe(false);
  });
});
