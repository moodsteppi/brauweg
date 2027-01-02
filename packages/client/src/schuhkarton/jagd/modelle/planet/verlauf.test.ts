import { FILMVERLAUF as UHR_IM_KERN } from '@brauweg/schuhkarton-kern/jagd/inkursion';
import { describe, expect, it } from 'vitest';
import { HALBMESSER as R } from './shader';
import { ABGEFANGEN, aufBahn, durchweg, erden, FILMDAUER, FILMVERLAUF, filmU, FLUEGE, groesse, halberAbstand, PHASE, PORTAL, portalweite, RAKETEN, ringweite, sog, TAKTE, type Ort } from './verlauf';

const weit = (a: Ort, b: Ort): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const schritte = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe('Der Ablauf der Inkursion', () => {
  it('nichts springt: Beide Erden, Portal und Größe ändern sich überall stetig, auch beim Wechsel aus dem Portal', () => {
    for (let i = 1; i < schritte.length; i++) {
      const [u, v] = [schritte[i - 1]!, schritte[i]!], [a, b] = [erden(u), erden(v)];
      expect(weit(a[0], b[0]), `erste bei ${v}`).toBeLessThan(0.25);
      expect(weit(a[1], b[1]), `zweite bei ${v}`).toBeLessThan(v < PHASE.durch.von ? 1.6 : 0.25);
      expect(Math.abs(portalweite(u) - portalweite(v)), `portal bei ${v}`).toBeLessThan(0.08);
      expect(Math.abs(groesse(u) - groesse(v)) + Math.abs(halberAbstand(u) - halberAbstand(v)), `groesse bei ${v}`).toBeLessThan(0.25);
    }
  });
  it('die zweite Erde passt durch die Scheibe und ist ganz hindurch, bevor sie zufällt', () => {
    expect(PORTAL.halb).toBeGreaterThan(R * 1.1);
    for (const u of schritte.filter((x) => Math.abs(durchweg(x)) < R && x < PHASE.zu.von)) expect(portalweite(u) * PORTAL.halb, `${u}`).toBeGreaterThan(Math.sqrt(R * R - durchweg(u) ** 2));
    expect(durchweg(PHASE.zu.von)).toBeGreaterThan(R);
  });
  it('sie fallen immer schneller aufeinander zu, berühren sich genau beim Stoß und sind bei der Implosion verschwunden', () => {
    expect(halberAbstand(PHASE.stoss)).toBeCloseTo(R, 5);
    expect(halberAbstand(0.5) - halberAbstand(0.52)).toBeLessThan(halberAbstand(0.6) - halberAbstand(0.62));
    expect(groesse(PHASE.implosion)).toBe(0); expect(sog(PHASE.sog)).toBe(0); expect(sog(PHASE.implosion)).toBe(1); expect(sog(1)).toBe(0);
  });
  it('viele Raketen von beiden Seiten: Jede steigt von ihrer Erde auf, fliegt außen herum und trifft die andere', () => {
    expect(FLUEGE).toHaveLength(RAKETEN); expect(FLUEGE.filter((f) => f.von === 0)).toHaveLength(RAKETEN / 2);
    expect(FLUEGE.filter((f) => f.art === 'treffer').length).toBeGreaterThan(70);
    for (const f of FLUEGE) {
      expect(f.start).toBeGreaterThanOrEqual(PHASE.raketen.von); expect(f.ende).toBeLessThanOrEqual(PHASE.raketen.bis); expect(f.ende - f.start).toBeGreaterThan(0.015);
      const h = halberAbstand(f.ende), m = erden(f.ende), ziel = m[1 - f.von]!; expect(h).toBeGreaterThanOrEqual(R); expect(weit(f.b, ziel)).toBeCloseTo(R, 4);
      for (let t = 0.04; t < (f.art === 'treffer' ? 0.97 : ABGEFANGEN); t += 0.03) for (const e of m) expect(weit(aufBahn(f, t), e), `${f.nr} bei ${t.toFixed(2)}`).toBeGreaterThan(R * 0.995);
    }
  });
  it('im Film nie mehr als drei grelle Blitze in einer Sekunde', () => {
    const grell = FLUEGE.filter((f) => f.hell === 1).map((f) => f.ende).sort((a, b) => a - b), sek = Array.from({ length: Math.ceil(FILMDAUER * 50) }, (_, i) => i / 50);
    for (const s of sek) expect(grell.filter((u) => u > filmU(s) && u <= filmU(s + 1)).length, `${s} s`).toBeLessThanOrEqual(3);
  });
  it('die Takte stehen der Reihe nach, und der Film kommt genau bis ans Ende', () => {
    expect(TAKTE.every((t, i) => i === 0 || t.u >= TAKTE[i - 1]!.u)).toBe(true);
    expect(FILMVERLAUF.at(-1)).toEqual([FILMDAUER, 1]); expect(filmU(0)).toBe(0); expect(filmU(7.8)).toBeCloseTo(PHASE.stoss, 6);
  });
  it('der letzte Ring läuft bis zum Schluss sichtbar weiter und steht nie als Strich im Bild', () => {
    const fuenftel = [0, 0.2, 0.4, 0.6, 0.8, 1].map((x) => ringweite(PHASE.ring + x * (1 - PHASE.ring)));
    expect(ringweite(PHASE.ring)).toBe(0);
    for (let i = 1; i < fuenftel.length; i++) expect(fuenftel[i]! - fuenftel[i - 1]!).toBeGreaterThan(0.05 * fuenftel.at(-1)!);
  });
});

it('die Uhr im Kern ist dieselbe wie die des Films, sonst bräche die Panne neben ihrem Bild aus', () => {
  expect(UHR_IM_KERN).toEqual(FILMVERLAUF);
});
