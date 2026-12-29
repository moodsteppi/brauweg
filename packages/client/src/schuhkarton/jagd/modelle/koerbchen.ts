/**
 * Die Körbchen auf dem Riesensofa: Wen das Alien behält, der sitzt für den Rest der Runde als Haustier in seinem, für alle zu sehen.
 * Ein Körbchen steht erst da, wenn jemand darin sitzt. Die Figur stellt figuren.ts hinein, auf KOERBCHEN.
 */
import { Matrix4, type Bone } from 'three';

import { MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { MenschId, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, lage, type Anstrich, type Saeule } from '../../modelle/stil-haus';
import { kreis, type Haus } from './formen';

const SOFA = MOEBEL.find((m) => m.art === 'riesensofa')!, HOCH = SOFA.y;
/** Zwischen den Armlehnen sind 8,5 m frei: So groß passen fünf nebeneinander, jedes zweite ein Stück weiter hinten. */
const MASS = 0.78, platz = (i: number): Punkt3 => ({ x: SOFA.x + (i - 2) * 1.7, y: HOCH + 0.13, z: SOFA.z + (i % 2 ? 0.78 : 1.12) });
/** Je Mensch eines, in der Reihenfolge der Nummern. Auf der Sitzfläche vor den Rückenkissen. */
export const KOERBCHEN: Readonly<Record<MenschId, Punkt3>> = { 0: platz(0), 1: platz(1), 2: platz(2), 3: platz(3), 4: platz(4) };
const POLSTER = ['#d8743f', '#3f8fb0', '#7a9a3c', '#5c63a8', '#d9a532'] as const;

export class Koerbchen {
  private readonly liste: { id: MenschId; bone: Bone; da: boolean }[];
  private neuigkeit = false;

  constructor({ wohnzimmer: { k } }: Haus) {
    this.liste = ([0, 1, 2, 3, 4] as const).map((id) => {
      const bone = k.gelenk(`korb-${id}`), { x, z } = KOERBCHEN[id], geflecht: Anstrich = { farbe: '#c99a5b', muster: 'stoff', linie: 1.3 }, ring = (r: number, y: number): [number, number, number][] => Array.from({ length: 15 }, (_, i): [number, number, number] => { const w = (i / 14) * 5.2 - 2.6 + Math.PI; return [Math.sin(w) * r, y, Math.cos(w) * r]; });
      bone.matrix.copy(lage(x, HOCH, z));
      k.an(bone, () => k.bei(new Matrix4().makeScale(MASS, MASS, MASS), () => {
        k.polster(kreis(0.92, 14), [[1, 0], [1, 0.12]], { ...geflecht, farbe: '#a87b42' });
        k.polster(kreis(0.8, 14), [[1, 0.1], [0.9, 0.16], [0.04, 0.17]], { farbe: POLSTER[id], muster: 'flausch', linie: 1 });
        // Vorn ist der Rand offen, wie bei einem Hundekorb.
        for (const [r, y] of [[0.9, 0.2], [0.94, 0.38]] as const) k.schlauch(ring(r, y), 0.12, 6, geflecht);
        // Das Schild mit der Pfote.
        k.bei(lage(0, 0.1, 0.93, 0, -0.25), () => {
          k.brett(0.56, 0.36, 0.05, { farbe: FARBE.creme, muster: 'papier', linie: 1.2 });
          for (const [a, b, r] of [[0, -0.05, 0.09], [-0.11, 0.06, 0.045], [-0.04, 0.11, 0.045], [0.04, 0.11, 0.045], [0.11, 0.06, 0.045]] as const) k.bei(lage(a, b, 0.05), () => k.kugel(r, 6, { farbe: FARBE.tinte, linie: 0 }));
        });
      }));
      return { id, bone, da: false };
    });
  }

  setze(raus: readonly MenschId[]): void { for (const k of this.liste) { const da = raus.includes(k.id); if (da !== k.da) { k.da = da; this.neuigkeit = true; } } }
  neu(): void { this.setze([]); }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { id, bone } of this.liste) yield [bone, { ...KOERBCHEN[id], weit: 0.9, oben: HOCH + 1.6 }]; }
  *verborgen(): Generator<Bone> { for (const { bone, da } of this.liste) if (!da) yield bone; }
  /** Liefert, ob eines dazukam oder wegfiel. */
  aktualisieren(): boolean { const { neuigkeit } = this; this.neuigkeit = false; return neuigkeit; }
}
