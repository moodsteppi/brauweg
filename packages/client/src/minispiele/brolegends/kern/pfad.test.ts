// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { BASIS_X, BRUNNEN, BUESCHE, HALB_X, HALB_Z, HINDERNISSE, LAGER, TUERME, buschBei, laneX } from './karte';
import { begehbar, freieBahn, freierPunkt, naechsterSchritt, wegLaenge } from './pfad';

/**
 * Alle Felder (0,5 m), die ein Pinguin von einem Punkt aus zu Fuß erreicht — dieselben Regeln wie die Wegsuche
 * (acht Nachbarn, nicht diagonal zwischen zwei Felsen hindurch). `zu` sperrt zusätzlich Felder.
 */
function erreichbar(vonX: number, vonZ: number, zu: (x: number, z: number) => boolean = () => false): Set<string> {
  const frei = (x: number, z: number): boolean => begehbar(x, z) && !zu(x, z);
  const da = new Set<string>([`${vonX},${vonZ}`]);
  const schlange: [number, number][] = [[vonX, vonZ]];
  for (let i = 0; i < schlange.length; i += 1) {
    const [x, z] = schlange[i]!;
    for (const dz of [-0.5, 0, 0.5]) {
      for (const dx of [-0.5, 0, 0.5]) {
        if (dx === 0 && dz === 0) continue;
        const nx = x + dx;
        const nz = z + dz;
        if (da.has(`${nx},${nz}`) || !frei(nx, nz)) continue;
        if (dx !== 0 && dz !== 0 && (!frei(nx, z) || !frei(x, nz))) continue;
        da.add(`${nx},${nz}`);
        schlange.push([nx, nz]);
      }
    }
  }
  return da;
}

describe('BroLegends: Dschungel und Wegsuche', () => {
  it('die Karte ist punktgespiegelt: Kein Team hat den kürzeren Weg', () => {
    for (const h of HINDERNISSE) expect(HINDERNISSE.some((o) => o.x === -h.x && o.z === -h.z && o.r === h.r)).toBe(true);
    for (const b of BUESCHE) expect(BUESCHE.some((o) => o.x === -b.x && o.z === -b.z)).toBe(true);
    for (const l of LAGER) expect(LAGER.some((o) => o.typ === l.typ && Math.abs(o.x + l.x) < 1e-9 && Math.abs(o.z + l.z) < 1e-9)).toBe(true);
  });

  it('der Außendschungel: außerhalb jeder Lane liegen Felsen, Büsche und zwei Lager, je Team ein Yeti und eine Robbe', () => {
    expect(HALB_X - BASIS_X).toBeGreaterThanOrEqual(15);
    for (const seite of [-1, 1]) {
      const aussen = (p: { x: number }): boolean => p.x * seite > BASIS_X;
      expect(HINDERNISSE.filter(aussen).length).toBeGreaterThan(30);
      expect(BUESCHE.filter(aussen).length).toBeGreaterThanOrEqual(4);
      expect(LAGER.filter(aussen).map((l) => l.typ).sort()).toEqual(['robbe', 'yeti']);
    }
    // In jeder Hälfte ein Yeti und eine Robbe: Der Bot räumt nur Lager der eigenen Hälfte.
    for (const haelfte of [-1, 1]) {
      const eigene = LAGER.filter((l) => Math.abs(l.x) > BASIS_X && l.z * haelfte > 0);
      expect(eigene.map((l) => l.typ).sort()).toEqual(['robbe', 'yeti']);
    }
    // Die bisherigen fünf Lager stehen vorn in der Liste: Ihre Stelle ist ihre Kennung im Funk.
    expect(LAGER.slice(0, 5).map((l) => l.typ)).toEqual(['yeti', 'robbe', 'yeti', 'robbe', 'drache']);
    expect(LAGER.length).toBeLessThanOrEqual(10);
  });

  it('im Außendschungel und in den Massiven bleibt kein Fleck, von dem man nicht wegkommt', () => {
    const da = erreichbar(BRUNNEN[0].x, BRUNNEN[0].z);
    let frei = 0;
    for (let z = -HALB_Z; z <= HALB_Z; z += 0.5) {
      for (let x = BASIS_X; x <= HALB_X; x += 0.5) {
        for (const s of [-1, 1]) {
          if (!begehbar(s * x, z)) continue;
          frei += 1;
          expect(da.has(`${s * x},${z}`), `${s * x}/${z}`).toBe(true);
        }
      }
    }
    // Und er ist wirklich da: Je Seite sind es über 800 m², auf denen ein Pinguin stehen kann (vier Felder je m²).
    expect(frei / 4).toBeGreaterThan(1600);
  });

  it('der Außendschungel öffnet keinen Weg um die Türme: Die letzte Öffnung zur Lane liegt vor dem inneren Turm', () => {
    // Die Lane und ihr Vorfeld sind auf Höhe der inneren Türme gesperrt. Wer dann noch aus dem Außendschungel in
    // eine Basis käme, hätte einen Weg an den Türmen vorbei gefunden.
    const innen = Math.max(...TUERME.map((t) => Math.abs(t.z)));
    const turmhoehe = (x: number, z: number): boolean => Math.abs(x) <= BASIS_X + 0.5 && Math.abs(z) >= innen - 2 && Math.abs(z) <= innen + 6;
    for (const l of LAGER.filter((o) => Math.abs(o.x) > BASIS_X)) {
      const da = erreichbar(Math.round(l.x * 2) / 2, Math.round(l.z * 2) / 2 + 2.5, turmhoehe);
      // Hinaus auf die Lane und über den Fluss kommt man …
      expect(da.has(`${Math.round(laneX(1, 0) * 2) / 2},0`)).toBe(true);
      expect(da.has(`${Math.round(laneX(0, 0) * 2) / 2},0`)).toBe(true);
      // … in keine der beiden Basen.
      for (const b of BRUNNEN) expect(da.has(`${b.x},${b.z}`)).toBe(false);
    }
    // Ohne die Sperre geht es natürlich: über die Lane, an den Türmen vorbei.
    expect(erreichbar(BRUNNEN[0].x, BRUNNEN[0].z).has(`${BRUNNEN[1].x},${BRUNNEN[1].z}`)).toBe(true);
  });

  it('ein Klick mitten in ein Massiv landet auf freiem Boden', () => {
    for (const [x, z] of [[41, -57], [-41, 57], [34, 50], [-34, -50]] as const) {
      expect(begehbar(x, z)).toBe(false);
      const p = freierPunkt(x, z);
      expect(begehbar(p.x, p.z)).toBe(true);
    }
  });

  it('jedes Lager ist von beiden Brunnen und beiden Lanes aus zu erreichen', () => {
    const starts = [...BRUNNEN.map((b) => ({ x: b.x, z: b.z + (b.z < 0 ? 4 : -4) })), { x: laneX(0, 0), z: 0 }, { x: laneX(1, 0), z: 0 }];
    for (const l of LAGER) for (const s of starts) expect(wegLaenge(s.x, s.z, l.x, l.z + (l.typ === 'drache' ? 4 : 2.5))).toBeLessThan(140);
  });

  it('kein Lager und kein Busch steckt in einem Felsen', () => {
    for (const l of LAGER) for (const h of HINDERNISSE) expect(Math.hypot(l.x - h.x, l.z - h.z)).toBeGreaterThan(h.r + 2);
    for (const b of BUESCHE) for (const h of HINDERNISSE) expect(Math.hypot(b.x - h.x, b.z - h.z)).toBeGreaterThan(h.r + 0.8);
    expect(buschBei(BUESCHE[0]!.x, BUESCHE[0]!.z)).toBe(0);
    expect(buschBei(laneX(0, 0), 0)).toBe(-1);
  });

  it('wer den Schritten folgt, kommt von der Lane durch die Gassen zum Yeti', () => {
    const yeti = LAGER[0]!;
    let z = -20;
    let x = laneX(1, z);
    expect(freieBahn(x, z, yeti.x, yeti.z)).toBe(false);
    let weg = 0;
    for (let i = 0; i < 400 && Math.hypot(x - yeti.x, z - yeti.z) > 3; i += 1) {
      const p = naechsterSchritt(x, z, yeti.x, yeti.z);
      const d = Math.hypot(p.x - x, p.z - z) || 1;
      x += ((p.x - x) / d) * 0.5;
      z += ((p.z - z) / d) * 0.5;
      weg += 0.5;
      for (const h of HINDERNISSE) expect(Math.hypot(x - h.x, z - h.z)).toBeGreaterThan(h.r + 0.5);
    }
    expect(Math.hypot(x - yeti.x, z - yeti.z)).toBeLessThanOrEqual(3);
    expect(weg).toBeLessThan(90);
  });

  it('der Mausklick hinter einen Turm führt um den Turm herum statt dagegen', () => {
    const t = TUERME[0]!;
    // Genau davor und genau dahinter: Die gerade Strecke geht mitten durch den Turm.
    let x = t.x;
    let z = t.z - 5;
    const zx = t.x;
    const zz = t.z + 5;
    expect(freieBahn(x, z, zx, zz)).toBe(true);
    expect(freieBahn(x, z, zx, zz, 0.85, true)).toBe(false);
    for (let i = 0; i < 200 && Math.hypot(x - zx, z - zz) > 0.4; i += 1) {
      const p = naechsterSchritt(x, z, zx, zz, true);
      const d = Math.hypot(p.x - x, p.z - z) || 1;
      const s = Math.min(0.2, d);
      x += ((p.x - x) / d) * s;
      z += ((p.z - z) / d) * s;
      expect(Math.hypot(x - t.x, z - t.z)).toBeGreaterThan(1.6 + 0.5);
    }
    expect(Math.hypot(x - zx, z - zz)).toBeLessThanOrEqual(0.4);
  });

  it('ein Klick in einen Felsen oder Turm landet auf der nächsten freien Stelle, ein freier Klick bleibt, wo er ist', () => {
    const t = TUERME[0]!;
    const p = freierPunkt(t.x, t.z);
    expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeGreaterThan(1.6);
    expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeLessThan(4.5);
    const h = HINDERNISSE[0]!;
    const q = freierPunkt(h.x, h.z);
    expect(Math.hypot(q.x - h.x, q.z - h.z)).toBeGreaterThan(h.r);
    const frei = laneX(1, 0.27) + 0.13;
    expect(freierPunkt(frei, 0.27)).toEqual({ x: frei, z: 0.27 });
  });
});
