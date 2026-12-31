// @vitest-environment jsdom
/** Die Liane im Bild: Die Blätter sind dort, wo der Kern sie rechnet, und nichts von ihr liegt in der Flugbahn. */
import { Group, Vector3, type Bone, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';

import { FEST } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { BLAETTER, blattdruck, umkehr } from '@brauweg/schuhkarton-kern/jagd/blattsprung';
import type { Lauffigur } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Bastler } from '../../modelle/stil-haus';
import type { Haus } from './formen';
import { Lianenleben, type Blattgast } from './lianenleben';

function baue() {
  const k = new Bastler(), liane = new Lianenleben({ badezimmer: { k } } as unknown as Haus), gruppe = new Group(), fertig = k.fertig(gruppe, 'niedrig', 0.9);
  const gelenk = (name: string): Bone => k.gelenke.find((b) => b.name === name)!;
  /** Alle Ecken an diesen Gelenken, so wie sie gerade stehen. */
  const punkte = (passt: RegExp): Vector3[] => {
    const aus: Vector3[] = [];
    gruppe.traverse((o) => {
      const n = o as SkinnedMesh;
      if (!n.isSkinnedMesh) return;
      const { position: ort, skinIndex: an } = n.geometry.attributes;
      for (let i = 0; i < ort!.count; i++) { const b = n.skeleton.bones[an!.getX(i)]!; if (passt.test(b.name)) aus.push(new Vector3().fromBufferAttribute(ort as never, i).applyMatrix4(b.matrix)); }
    });
    return aus;
  };
  return { liane, gelenk, punkte, ende: () => fertig.entsorgen() };
}
/** Ein ganzer Weg hinauf. `genau`: Jeder Druck sitzt ganz genau und überspringt ein Blatt. */
function weg(genau: boolean): Lauffigur[] {
  let f = neueLauffigur({ x: BLAETTER[0]!.x + 0.8, y: 0, z: BLAETTER[0]!.z + 0.3 });
  const aus: Lauffigur[] = [];
  for (let i = 0; i < 240 && !(f.amBoden && i > 5); i++) {
    const b = f.blatt, wie = b?.lage === 'federt' ? blattdruck(b, b.seit + DT) : null;
    f = menschSchritt(f, { x: 0, z: 0, springen: i === 0, zieht: genau ? wie === 'genau' : wie === 'gut' && b!.seit + DT > umkehr(b!) }, DT, FEST).figur;
    aus.push(f);
  }
  return aus;
}
const gast = (f: Lauffigur): Blattgast => ({ mensch: 0, x: f.x, y: f.y, z: f.z, blatt: f.blatt && { nr: f.blatt.nr, lage: f.blatt.lage } });

describe('Die Liane mit ihren Blättern', () => {
  it('das Blatt ist in jedem Augenblick genau unter den Füßen, die darin stehen', () => {
    const { liane, gelenk, ende } = baue();
    let zahl = 0, tiefste = 0;
    for (const f of weg(false)) {
      liane.setze([gast(f)]); liane.aktualisieren(DT);
      if (!f.blatt || f.blatt.lage === 'fliegt') continue;
      const { elements: e } = gelenk(`lianenblatt-${f.blatt.nr}-blatt`).matrix, b = BLAETTER[f.blatt.nr]!;
      expect([e[12], e[14]]).toEqual([expect.closeTo(b.x, 5), expect.closeTo(b.z, 5)]);
      expect(e[13]!).toBeCloseTo(f.y, 5);
      zahl++; tiefste = Math.min(tiefste, f.y - b.y);
    }
    expect(zahl).toBeGreaterThan(40);
    expect(tiefste).toBeLessThan(-0.3);
    ende();
  });
  it('auch zwischen zwei Takten kommt das Blatt den Füßen nicht entgegen, wenn es ihn wirft', () => {
    const { liane, punkte, ende } = baue(), alle = weg(false), hoch: string[] = [];
    for (const [i, f] of alle.entries()) for (const u of [0.25, 0.5, 0.75, 1]) {
      // So zeichnet ihn das Bild: der Stand vom neuen Takt, der Ort noch auf dem Weg dorthin.
      const w = alle[Math.max(0, i - 1)]!, y = w.y + (f.y - w.y) * u, g = { ...gast(f), x: w.x + (f.x - w.x) * u, y, z: w.z + (f.z - w.z) * u };
      liane.setze([g]); liane.aktualisieren(DT / 4);
      const aus = f.blatt?.lage === 'fliegt' ? BLAETTER.find((l) => l.x === f.blatt!.von.x && l.z === f.blatt!.von.z && Math.abs(l.y - f.blatt!.von.y) < 0.6) : BLAETTER[f.blatt?.nr ?? -1];
      if (!aus || y > aus.y + 0.9) continue;
      const darueber = Math.max(...punkte(new RegExp(`^lianenblatt-${aus.nr}-(blatt|vorn)$`)).filter((p) => Math.hypot(p.x - g.x, p.z - g.z) < 0.2).map((p) => p.y - y), -1);
      if (darueber > 0.06) hoch.push(`Blatt ${aus.nr}, ${f.blatt!.lage}: ${darueber.toFixed(2)} m über den Füßen`);
    }
    expect(hoch).toEqual([]);
    ende();
  });
  it('losgelassen schwingt es über seine Ruhelage hinaus und kommt zur Ruhe, und die Nachbarn zittern mit', () => {
    const { liane, gelenk, ende } = baue(), hoch = (nr: number): number => gelenk(`lianenblatt-${nr}-blatt`).matrix.elements[13]! - BLAETTER[nr]!.y;
    const f = weg(false).filter((g) => g.blatt?.nr === 0 && g.blatt.lage !== 'fliegt');
    for (const g of f) { liane.setze([gast(g)]); liane.aktualisieren(DT); }
    liane.setze([]);
    const nach: number[] = [], neben: number[] = [];
    for (let t = 0; t < 4; t += 1 / 60) { liane.aktualisieren(1 / 60); nach.push(hoch(0)); neben.push(Math.abs(hoch(1))); }
    expect(Math.max(...nach)).toBeGreaterThan(0.05);
    expect(Math.min(...nach.slice(6))).toBeLessThan(-0.02);
    expect(Math.max(...nach.slice(-30).map(Math.abs))).toBeLessThan(0.02);
    expect(Math.max(...neben)).toBeGreaterThan(0.012);
    ende();
  });
  it('wer vom Boden aus unter ihm abspringt, schiebt es hoch und reißt es nicht herunter', () => {
    const { liane, gelenk, ende } = baue(), { x, y, z } = BLAETTER[0]!;
    for (let fuss = 0; fuss < y; fuss += 0.05) {
      liane.setze([{ mensch: 0, x: x + 0.1, y: fuss, z, blatt: { nr: 0, lage: 'fliegt' } }]); liane.aktualisieren(DT / 3);
      expect(gelenk('lianenblatt-0-blatt').matrix.elements[13]!).toBeGreaterThan(y - 0.05);
    }
    ende();
  });
  it('auf dem Weg nach oben fliegt niemand durch einen Stiel oder durch ein Blatt, auch nicht, wer eines überspringt', () => {
    const streift: string[] = [];
    for (const genau of [false, true]) {
      const { liane, punkte, ende } = baue();
      for (const f of weg(genau)) {
        liane.setze([gast(f)]); liane.aktualisieren(DT);
        const b = f.blatt;
        if (b?.lage !== 'fliegt') continue;
        const aus = BLAETTER.find((l) => l.x === b.von.x && l.z === b.von.z && Math.abs(l.y - b.von.y) < 0.6)?.nr;
        // Das Blatt, aus dem er kommt, und das, in das er springt, berührt er mit den Füßen.
        for (const l of BLAETTER) {
          if (l.nr === b.nr || l.nr === aus) continue;
          const nah = punkte(new RegExp(`^lianenblatt-${l.nr}-`)).filter((p) => p.y > f.y + 0.05 && p.y < f.y + 1).map((p) => Math.hypot(p.x - f.x, p.z - f.z));
          if (Math.min(...nah) < 0.16) streift.push(`${aus ?? 'Boden'} nach ${b.nr}: Blatt ${l.nr} auf ${Math.min(...nah).toFixed(2)} m, Füße ${f.x.toFixed(2)}/${f.y.toFixed(2)}/${f.z.toFixed(2)}`);
        }
      }
      ende();
    }
    expect(streift).toEqual([]);
  });
  it('kein Stiel steckt in der Wanne', () => {
    const { liane, punkte, ende } = baue();
    liane.aktualisieren(DT);
    expect(Math.min(...punkte(/^lianenblatt-/).map((p) => p.x))).toBeGreaterThan(22);
    ende();
  });
});
