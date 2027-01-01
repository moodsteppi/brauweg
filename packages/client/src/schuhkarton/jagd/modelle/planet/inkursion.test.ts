import { describe, expect, it } from 'vitest';

import { halberAbstand, inkursion, RAKETEN, TAKTE } from './inkursion';
import { HALBMESSER } from './shader';

describe('die Inkursion', () => {
  it('führt alle Ereignisse der Reihe nach, zu jedem Start seinen Einschlag, und zum Stoß hin dichter', () => {
    expect(TAKTE.map((t) => t.u)).toEqual([...TAKTE.map((t) => t.u)].sort((a, b) => a - b));
    expect(TAKTE.every((t) => t.u >= 0 && t.u <= 1 && t.staerke >= 0 && t.staerke <= 1 && Math.abs(t.seite) <= 1)).toBe(true);
    const starts = TAKTE.filter((t) => t.art === 'start'), treffer = TAKTE.filter((t) => t.art === 'einschlag');
    expect([starts.length, treffer.length]).toEqual([RAKETEN, RAKETEN]);
    for (const s of starts) { const e = treffer.find((t) => t.nr === s.nr)!; expect(e.u).toBeGreaterThan(s.u); expect(e.erde).not.toBe(s.erde); expect(e.u).toBeLessThan(0.72); }
    expect(starts[1]!.u - starts[0]!.u).toBeGreaterThan(2 * (starts.at(-1)!.u - starts.at(-2)!.u));
  });
  it('wirft nur bei großen Einschlägen und beim Kern Licht in den Raum', () => {
    for (const u of [0, 0.1, 0.2, 0.3, 0.72, 0.8, 0.86]) expect(inkursion(u).licht, `${u}`).toBe(0);
    expect(inkursion(0.92).licht).toBeGreaterThan(0.8);
    const gross = TAKTE.filter((t) => t.art === 'einschlag' && t.nr! >= RAKETEN / 2);
    expect(Math.max(...gross.map((t) => inkursion(t.u + 0.002).licht))).toBeGreaterThan(0.4);
  });
  it('hängt nur an u: vorwärts und rückwärts kommt dasselbe heraus', () => {
    const hin = Array.from({ length: 101 }, (_, i) => inkursion(i / 100));
    for (let i = 100; i >= 0; i--) expect(inkursion(i / 100)).toEqual(hin[i]);
  });
  it('lässt bei 0 die heile Erde allein in der Mitte, ohne Licht, Treffer und Brocken', () => {
    const b = inkursion(0);
    expect(b.erde[0].map(Math.abs)).toEqual([0, 0, 0]);
    expect([b.zweite, b.riss, b.naht, b.licht, b.kern, b.gewitter.length]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(b.einschlaege.every((e) => e.alter < 0)).toBe(true);
    expect(b.raketen.every((r) => r.flug === 0)).toBe(true);
  });
  it('hält sie bis zum Stoß getrennt und steckt sie danach ineinander', () => {
    for (let u = 0.15; u <= 0.7; u += 0.01) expect(halberAbstand(u)).toBeGreaterThan(HALBMESSER);
    expect(halberAbstand(1)).toBeLessThan(HALBMESSER - 1);
    for (let u = 0.16; u < 1; u += 0.01) expect(halberAbstand(u + 0.01)).toBeLessThanOrEqual(halberAbstand(u));
  });
  it('trifft mit jeder Rakete, beide Erden, alle vor dem Zusammenstoß', () => {
    const e = inkursion(0.7).einschlaege;
    expect(e).toHaveLength(RAKETEN);
    expect(e.every((x) => x.alter > 0)).toBe(true);
    expect(new Set(e.map((x) => x.erde)).size).toBe(2);
    // Nie mehr als drei grelle Blitze je Sekunde (rund 0,1 `u`).
    const grell = e.filter((x) => x.hell === 1).map((x) => 0.7 - x.alter).sort((a, b) => a - b);
    for (let i = 3; i < grell.length; i++) expect(grell[i]! - grell[i - 3]!).toBeGreaterThan(0.1);
    // Die Naht klafft erst nach der Berührung.
    expect([inkursion(0.7).spalt, inkursion(0.7).ring < 1, inkursion(1).spalt > 0.2, inkursion(1).ring > 3]).toEqual([0, true, true, true]);
    // Jeder Treffer liegt auf der Seite, die man sieht.
    expect(e.every((x) => x.ort[2] > 0)).toBe(true);
  });
});
