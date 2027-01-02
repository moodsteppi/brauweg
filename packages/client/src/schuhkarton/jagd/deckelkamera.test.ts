// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { BECKEN, DECKEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { OBEN } from '@brauweg/schuhkarton-kern/jagd/tauchen';
import { KLETTERSTELLE } from '@brauweg/schuhkarton-kern/jagd/technik';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Deckelkamera } from './deckelkamera';
import { kurz, type Kameralage } from './kamera';
import { Wasserkamera } from './wasserkamera';

const BILD = 1 / 60, HOCHKANT = 390 / 844, QUER = 844 / 390, T = TERRARIENRAUM;
/** Die gewohnte steht hinter ihm und weit über den Wänden. */
const sonst = (f: Punkt3, gier: number): Kameralage => ({ ort: { x: f.x - Math.sin(gier) * 4, y: f.y + 3.2, z: f.z - Math.cos(gier) * 4 }, gier, neigung: 0.5, oeffnung: 62 });
const imZimmer = ({ x, y, z }: Punkt3): boolean => x > T.x0 + 0.2 && x < T.x1 - 0.2 && z > T.z0 + 0.2 && z < T.z1 - 0.2 && y < MAUER.hoehe - 0.3;
const ruhe = (k: Deckelkamera, f: Punkt3, gier: number, seiten: number, n = 150): Kameralage => { let l = sonst(f, gier); for (let i = 0; i < n; i++) l = k.bild(BILD, f, gier, sonst(f, gier), seiten).lage; return l; };
const abstand = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('Die Kamera am Kabel und auf dem Aquarium', () => {
  it('steht überall auf dem Deckel im Zimmer und unter der Decke, wohin man auch schaut, und hat ihn mitten im Bild', () => {
    for (const seiten of [HOCHKANT, QUER]) for (let x = BECKEN.x0 + 0.4; x < BECKEN.x1; x += 2.7) for (let z = BECKEN.z0 + 0.3; z < BECKEN.z1; z += 1.45) for (let w = 0; w < 8; w++) {
      const f = { x: Math.min(x, BECKEN.x1 - 0.3), y: DECKEL.hoehe, z: Math.min(z, BECKEN.z1 - 0.3) }, l = ruhe(new Deckelkamera(), f, (w * Math.PI) / 4, seiten), was = `${f.x.toFixed(1)} ${f.z.toFixed(1)} ${w}`;
      expect(imZimmer(l.ort), was).toBe(true); expect(l.ort.y, was).toBeGreaterThan(DECKEL.hoehe + 0.3);
      expect(abstand(l.ort, f), was).toBeGreaterThan(1.1);
      expect(Math.abs(kurz(l.gier - Math.atan2(f.x - l.ort.x, f.z - l.ort.z))), was).toBeLessThan(0.02);
    }
  });
  it('steigt am Kabel mit hinauf, ohne über die Wand zu schauen, und springt dabei nie, auch nicht über die Kante', () => {
    for (const seiten of [HOCHKANT, QUER]) {
      const k = new Deckelkamera(); let war: Kameralage | null = null, y = 0.1, z: number = KLETTERSTELLE.z;
      for (let i = 0; i < 1400; i++) {
        if (y < DECKEL.hoehe) y = Math.min(DECKEL.hoehe, y + 1.6 * BILD); else z = Math.min(59.5, z + 3 * BILD);
        const f = { x: KLETTERSTELLE.x, y, z }, l = k.bild(BILD, f, 0, sonst(f, 0), seiten).lage;
        if (y > 7.5) expect(imZimmer(l.ort), `${y.toFixed(1)} ${z.toFixed(1)}`).toBe(true);
        if (war) expect(abstand(l.ort, war.ort), `${y.toFixed(1)} ${z.toFixed(1)}`).toBeLessThan(0.2);
        war = l;
      }
      expect(k.an).toBe(true);
    }
  });
  it('wer davor steht, unter ihm schwimmt oder fährt, hat die gewohnte; und dorthin gleitet sie auch zurück', () => {
    const k = new Deckelkamera(), unten = { x: 55.5, y: 0, z: 57.2 }, s = sonst(unten, 0);
    expect(k.bild(BILD, unten, 0, s, HOCHKANT)).toEqual({ lage: s, dreht: 0 });
    expect(k.bild(BILD, null, 0, s, HOCHKANT).lage).toBe(s);
    const oben = { x: 56, y: DECKEL.hoehe, z: 60 }; let war = ruhe(k, oben, 0, HOCHKANT);
    for (let i = 0; i < 60; i++) { const l = k.bild(BILD, null, 0, sonst(oben, 0), HOCHKANT).lage; expect(abstand(l.ort, war.ort)).toBeLessThan(0.25); war = l; }
    expect(k.an).toBe(false); expect(war).toEqual(sonst(oben, 0));
  });
  it('springt er durch die Luke, bleibt sie im Zimmer, bis die Kamera im Wasser übernommen hat, und nichts ruckt', () => {
    for (const seiten of [HOCHKANT, QUER]) {
      const k = new Deckelkamera(), nass = new Wasserkamera(); let war: Kameralage | null = null, y: number = DECKEL.hoehe, z = 61, v = 0;
      ruhe(k, { x: 61, y, z }, 0, seiten);
      for (let i = 0; i < 300; i++) {
        const taucht = y <= OBEN;
        // Unter Wasser steht der Filter im Weg: Davor sinkt er weiter.
        z = taucht ? Math.max(62.95, z - 3 * BILD) : Math.min(63.7, z + 5 * BILD); if (taucht) v = -2; else if (z > DECKEL.luke.z0) v -= 20 * BILD;
        y = Math.max(3, y + v * BILD);
        const f = { x: 61, y, z }, l = nass.bild(BILD, f, taucht, false, 0, k.bild(BILD, f, 0, sonst(f, 0), seiten).lage, seiten).lage, was = `${y.toFixed(1)} ${z.toFixed(1)}`;
        expect(imZimmer(l.ort), was).toBe(true);
        if (war) expect(abstand(l.ort, war.ort), was).toBeLessThan(0.25);
        war = l;
      }
      expect(nass.an).toBe(true); expect(k.an).toBe(false);
    }
  });
  it('mit weniger Bewegung wechselt sie ohne Fahrt', () => {
    const k = new Deckelkamera(true), f = { x: 56, y: DECKEL.hoehe, z: 60 };
    expect(imZimmer(k.bild(BILD, f, 0, sonst(f, 0), HOCHKANT).lage.ort)).toBe(true);
  });
});
