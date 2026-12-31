/** Zwischen „weg“ und „wieder da“ liegt ein Abstand: Sonst zuckt eine Wand bei jedem Zittern des Fingers, solange der Blick genau an ihrer Kante entlangläuft. */
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { MAUER, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';

import { davor, Freiblick, type Koerper } from './freiblick';

const tuer = TUEREN.find((t) => t.achse === 'x')!, figur = { x: MAUER.x - 1.6, y: 0, z: (tuer.von + tuer.bis) / 2 };
const kameraBei = (seitlich: number): { x: number; y: number; z: number } => ({ x: MAUER.x + 3, y: 2.4, z: figur.z + seitlich });
const wand = (l: readonly Koerper[]): Koerper | undefined => l.find((k) => k.name === 'mauer-x');
/** Genau hier fängt der Türpfosten an, im Weg zu sein. */
const kante = ((): number => { let frei = 0, zu = 12; for (let i = 0; i < 40; i++) { const m = (frei + zu) / 2; if (wand(davor(kameraBei(m), figur))) zu = m; else frei = m; } return zu; })();

describe('Eine Wand an der Kante des Blicks', () => {
  it('kommt erst wieder, wenn man deutlich daran vorbeischaut', () => {
    const weg = wand(davor(kameraBei(kante + 0.01), figur))!;
    expect(weg).toBeDefined();
    expect(wand(davor(kameraBei(kante - 0.02), figur))).toBeUndefined();
    expect(wand(davor(kameraBei(kante - 0.02), figur, [weg]))).toBe(weg);
    expect(wand(davor(kameraBei(kante - 1), figur, [weg]))).toBeUndefined();
  });
  it('zuckt nicht, wenn die Kamera um zwei Zentimeter zittert', () => {
    const f = new Freiblick(), k = new PerspectiveCamera(60, 0.5, 0.12, 460), da = (f as unknown as { weg: Map<Koerper, number> }).weg, verlauf: number[] = [];
    for (let i = 0; i < 80; i++) {
      const p = kameraBei(kante + (i % 8 < 4 ? 0.01 : -0.01));
      k.position.set(p.x, p.y, p.z); k.lookAt(figur.x, 0.6, figur.z);
      f.stelle(k, figur, 390, 844, false, i ? 1 / 30 : 0);
      verlauf.push([...da].find(([w]) => w.name === 'mauer-x')?.[1] ?? 0);
    }
    expect(new Set(verlauf)).toEqual(new Set([1]));
  });
});
