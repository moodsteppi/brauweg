import { Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { PLANETARIUM as P } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { Planetenfenster } from './fenster';
import { KONSOLENMASS, Technik, technikteile } from './technik';

const werte = () => ({ uMitte: { value: new Vector3() }, uHalb: { value: new Vector2(1, 1) }, uZeit: { value: 0 }, uU: { value: 0 }, uFunk: { value: 0 }, uSog: { value: 0 }, uOben: { value: 0 } });

describe('die Technik am kleinen Planeten', () => {
  it('ist ein Netz, am alten Handy mit weniger Teilen', () => {
    const [h, n] = [technikteile(true), technikteile(false)].map((g) => g.index!.count / 3);
    expect(n!).toBeLessThan(h! * 0.75);
    expect(h!).toBeLessThan(28_000);
  });
  it('bleibt mit der Konsole unter der Platte und um ihre Mitte, und darüber steht nichts außerhalb der Platte', () => {
    const p = technikteile(true).getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const weit = Math.max(Math.abs(p.getX(i) - P.x), Math.abs(p.getZ(i) - P.z)), y = p.getY(i);
      expect(y).toBeGreaterThanOrEqual(-0.001);
      if (y < KONSOLENMASS.hoehe - 0.08) expect(weit).toBeLessThanOrEqual(KONSOLENMASS.halb + 0.2);
      else expect(weit).toBeLessThanOrEqual(P.tisch + 0.08);
    }
  });
  it('nimmt dem Alien von oben nichts Breites weg: Über der Platte bleiben ihm nur Pfosten, Leisten, Ecken und der Hebelbock', () => {
    const g = technikteile(true), p = g.getAttribute('position'), oben = g.getAttribute('aOben');
    for (let i = 0; i < p.count; i++) {
      if (oben.getX(i) > 0.5 || p.getY(i) < P.boden + 0.2) continue;
      const amRand = Math.max(Math.abs(p.getX(i) - P.x), Math.abs(p.getZ(i) - P.z)) > P.glas - 0.16;
      expect(amRand).toBe(true);
    }
  });
  it('gehört zum Fenster, verschwindet oben für das Alien und wird mit entsorgt', () => {
    const f = new Planetenfenster();
    const t = f.teile.find((x) => x.name === 'planetentechnik')!;
    expect(t).toBeDefined();
    f.aktualisieren(0.1, 1); expect(f.netz.material.uniforms.uOben!.value).toBe(1);
    f.aktualisieren(0.1, 0); expect(f.netz.material.uniforms.uOben!.value).toBe(0);
    let frei = 0;
    const eigen = new Technik(true, werte());
    eigen.netz.geometry.addEventListener('dispose', () => frei++); eigen.netz.material.addEventListener('dispose', () => frei++);
    eigen.entsorgen();
    expect(frei).toBe(2);
    f.entsorgen();
  });
});
