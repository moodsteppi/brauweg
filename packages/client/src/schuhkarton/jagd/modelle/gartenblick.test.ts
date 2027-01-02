/** Wer im Garten steht, sieht den Wald: `raumblick.ts` lässt weg, was hinter Mauern liegt, aber die Mauern hören am Haus auf. Rechnete es sie endlos weiter, fehlten beim Umsehen ganze Stücke Wald. */
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { ROLLTOR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { GARAGE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM, WURMLOCHRING } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { Bastler } from '../../modelle/stil-haus';
import { filmschneise } from './flucht/schneise';
import { Blickfeld } from './raumblick';
import { Umgebung } from './umgebung';

const HAUS = [INNEN, GARAGE, ...[BAD, TERRARIENRAUM].map((r) => ({ x0: r.x0, x1: r.x1, z0: INNEN.z1, z1: r.z1 }))].map((h) => ({ x0: h.x0 - 0.6, x1: h.x1 + 0.6, z0: h.z0 - 0.6, z1: h.z1 + 0.6 }));
const imHaus = (x: number, z: number): boolean => HAUS.some((h) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1);
/** Läuft die gerade Strecke am ganzen Haus vorbei? */
const vorbei = (x: number, z: number, u: number, v: number): boolean => Array.from({ length: 400 }, (_, i) => i / 399).every((a) => !imHaus(x + (u - x) * a, z + (v - z) * a));

describe('Der Blick im Garten', () => {
  it('zeigt jedes Stück Wald, zu dem kein Haus im Weg steht', () => {
    const teile = [...new Umgebung(new Bastler(), false, true, filmschneise()).bereiche()].map(([, s]) => s), fehlt: string[] = [];
    let gesehen = 0;
    for (let i = 0; i < 12; i++) {
      const w = (i / 12) * 2 * Math.PI, x = 34 + Math.cos(w) * 44, z = 24 + Math.sin(w) * 36;
      if (imHaus(x, z)) continue;
      const sichtbar = teile.filter((s) => vorbei(x, z, s.x, s.z));
      for (let g = 0; g < 8; g++) {
        const k = new PerspectiveCamera(60, 844 / 390, 0.12, 460), feld = new Blickfeld();
        k.position.set(x, 2.6, z); k.rotation.set(-0.3, (g / 8) * 2 * Math.PI, 0, 'YXZ'); k.updateMatrixWorld();
        feld.setze(k);
        for (const s of sichtbar) {
          const v = k.position.clone().set(s.x, 2.6, s.z).project(k);
          if (Math.abs(v.x) > 0.95 || v.z > 1) continue;
          gesehen++;
          if (!feld.frei(s)) fehlt.push(`von ${x.toFixed(0)} ${z.toFixed(0)} aus: ${s.x.toFixed(0)} ${s.z.toFixed(0)}`);
        }
      }
    }
    expect(gesehen).toBeGreaterThan(300);
    expect(fehlt).toEqual([]);
  });

  it('und wer im Terrarienraum vor dem Planeten steht, zeichnet keinen: Sein Ausgang ist ein Wurmloch und kein Blick hinaus', () => {
    const k = new PerspectiveCamera(54, 390 / 844, 0.12, 460), feld = new Blickfeld();
    k.position.set(51.2, 6.1, 52.4); k.lookAt(WURMLOCHRING.x, WURMLOCHRING.y, WURMLOCHRING.z); k.updateMatrixWorld(); feld.setze(k);
    expect([feld.raum('terrarien'), feld.garten()]).toEqual([true, false]);
  });

  it('zeigt das Rolltor der Garage von überall, wo kein Haus davorsteht, und durch sein Loch, was dahinter ist', () => {
    const fehlt: string[] = []; let gesehen = 0;
    for (let x = 59; x <= 92; x += 3) for (let z = -38; z <= 18; z += 4) {
      if (imHaus(x, z)) continue;
      for (let g = 0; g < 16; g++) {
        const k = new PerspectiveCamera(60, 390 / 844, 0.12, 460), feld = new Blickfeld();
        k.position.set(x, 2.6, z); k.rotation.set(-0.15, (g / 16) * 2 * Math.PI, 0, 'YXZ'); k.updateMatrixWorld();
        const sieht = [ROLLTOR.x0, (ROLLTOR.x0 + ROLLTOR.x1) / 2, ROLLTOR.x1].some((u) => { const v = k.position.clone().set(u, 5, ROLLTOR.z).project(k); return v.z < 1 && Math.abs(v.x) < 1 && vorbei(x, z, u, GARAGE.z0 - 0.7); });
        if (!sieht) continue;
        gesehen++; feld.setze(k);
        if (!feld.raum('garage')) fehlt.push(`von ${x} ${z}, Richtung ${g}`);
      }
    }
    expect(gesehen).toBeGreaterThan(150);
    expect(fehlt).toEqual([]);
  });
});
