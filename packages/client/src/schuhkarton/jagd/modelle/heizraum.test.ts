/** Zwischen Bad und Terrarienraum ist zu: keine Wiese mehr mitten im Haus, von Süden eine Wand, von oben ein Dach. Hindurch geht es nur im Spinnentunnel und durch seine Luke. */
import { Ray, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAENDE, AUSSENWAND, TUNNELLUKE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { freierArm } from '../kameraarm';
import { fertigeListe, leereListe, sammle, type Netzliste } from './flackersuche';
import { ROHRGASSE } from './formen';
import { baueHaus } from './haus';

const MITTE = (BAD.x1 + TERRARIENRAUM.x0) / 2, SUED = BAD.z1 + AUSSENWAND;
/** Stellen auf dem Boden vom Heizraum, der Gasse mit den Rohren dahinter und dem Tunnel dazwischen, auch dicht an den Wänden. */
const STELLEN = [HEIZRAUM, ROHRGASSE, { ...VERBINDUNG, x0: HEIZRAUM.x0, x1: HEIZRAUM.x1 }].flatMap((r) => [0.02, 0.3, 0.5, 0.7, 0.98].flatMap((u) => [0.03, 0.5, 0.97].map((v) => ({ x: r.x0 + (r.x1 - r.x0) * v, z: r.z0 + (r.z1 - r.z0) * u }))));

function haus(rolle: 'mensch' | 'alien'): Netzliste {
  const h = baueHaus({ guete: 'niedrig' }), l = leereListe();
  h.ansicht(rolle); h.aktualisieren(1); h.aktualisieren(1);
  sammle(l, h.gruppe, 'haus', (o) => o.name !== 'umgebung');
  const fertig = fertigeListe(l);
  h.entsorgen();
  return fertig;
}
/** Worauf man von dort in dieser Richtung zuerst stößt: wo, und welche Farbe es hat. */
function trifft(n: Netzliste, von: Vector3, hin: Vector3): { ort: Vector3; farbe: string } | null {
  const strahl = new Ray(von, hin), p = [new Vector3(), new Vector3(), new Vector3()] as const, t = new Vector3();
  let weit = Infinity, aus: { ort: Vector3; farbe: string } | null = null;
  for (let i = 0; i < n.zahl; i++) {
    if (n.dicht[i] !== 1) continue;
    p.forEach((e, j) => e.fromArray(n.ort, i * 9 + j * 3));
    if (!strahl.intersectTriangle(...p, false, t) || t.distanceTo(von) >= weit) continue;
    weit = t.distanceTo(von); aus = { ort: t.clone(), farbe: [...n.farbe.slice(i * 5, i * 5 + 3)].map((f) => f.toFixed(2)).join() };
  }
  return aus;
}
const AB = new Vector3(0, -1, 0), NORD = new Vector3(0, 0, -1);

describe('Heizraum und Spinnentunnel zwischen Bad und Terrarienraum', () => {
  let mensch: Netzliste, alien: Netzliste, wiese: string;
  beforeAll(() => { mensch = haus('mensch'); alien = haus('alien'); wiese = trifft(mensch, new Vector3(47.3, 3, 78.2), AB)!.farbe; }, 120_000);

  it('hat überall einen eigenen Boden, nirgends wächst Gras', () => {
    expect(wiese).toMatch(/,/);
    for (const { x, z } of STELLEN) {
      const t = trifft(alien, new Vector3(x, 30, z), AB);
      expect(t, `${x} ${z}`).not.toBeNull(); expect(t!.farbe, `${x} ${z}`).not.toBe(wiese); expect(t!.ort.y, `${x} ${z}`).toBeGreaterThan(-0.1);
    }
  });
  it('von draußen sieht man eine Wand bis unters Dach, und von oben schaut niemand hinein', () => {
    for (const y of [0.2, 1, 5.4, 8, 11]) for (const x of [MITTE - 1.2, MITTE + 1.2]) expect(trifft(mensch, new Vector3(x, y, SUED + 0.3), NORD)?.ort.z, `${x} ${y}`).toBeCloseTo(SUED, 1);
    for (const { x, z } of STELLEN) expect(trifft(mensch, new Vector3(x, 30, z), AB)!.ort.y, `${x} ${z}`).toBeGreaterThan(MAUER.hoehe - 0.5);
  });
  it('dem Alien steht nichts davon im Weg: Alles bleibt niedrig genug, um darüber hinwegzuschauen', () => {
    for (const { x, z } of STELLEN) expect(trifft(alien, new Vector3(x, 30, z), AB)!.ort.y, `${x} ${z}`).toBeLessThan(2.2);
  });
  it('die Regeln kennen die Wand auch, und der Tunnel und seine Luke bleiben frei', () => {
    expect(freierArm({ x: MITTE, y: 2, z: BAD.z1 - 2 }, { x: MITTE, y: 2, z: BAD.z1 + 4 }, AUSSENWAENDE)).toBeLessThan(0.5);
    const z = (VERBINDUNG.z0 + VERBINDUNG.z1) / 2;
    expect(freierArm({ x: VERBINDUNG.x0 - 1, y: 1, z }, { x: TERRARIENRAUM.x0 + 1, y: 1, z }, AUSSENWAENDE)).toBe(1);
    const x = (TUNNELLUKE.von + TUNNELLUKE.bis) / 2;
    expect(freierArm({ x, y: 1, z }, { x, y: 1, z: HEIZRAUM.z1 - 1 }, AUSSENWAENDE)).toBe(1);
  });
});
