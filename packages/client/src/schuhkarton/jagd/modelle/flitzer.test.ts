/** Der Flitzer im Bild, nachgerechnet ohne Grafikkarte: wie er über die Schanze fliegt und wie er sich überschlägt, wenn niemand lenkt. */
import { Vector3 } from 'three';
import { expect, it } from 'vitest';

import { SCHANZE } from '@brauweg/schuhkarton-kern/jagd/autostrecke';

import { baueFlitzer, type Flitzerbild } from './flitzer';

const TAKT = 1 / 60;
/** Fährt mit 6,5 m/s über die Schanze; liefert je Bild, wie weit oben das Dach zeigt (1: aufrecht) und wie hoch die Nase (sin). */
function sprung(lage: Flitzerbild['lage']): { dach: number[]; nase: number[] } {
  const f = baueFlitzer({ guete: 'hoch' }), dach: number[] = [], nase: number[] = [];
  let x = SCHANZE.x0 - 1.5, y = 0, vy = 0;
  for (let i = 0; i < 90; i++) {
    x += 6.5 * TAKT;
    const auf = x > SCHANZE.x0 && x < SCHANZE.x1, boden = auf ? (SCHANZE.hoch * (x - SCHANZE.x0)) / (SCHANZE.x1 - SCHANZE.x0) : 0;
    if (auf) { y = boden; vy = 2.3; } else if (x >= SCHANZE.x1) { vy -= 18 * TAKT; y = Math.max(0, y + vy * TAKT); }
    f.stelle({ x, y, z: 0, winkel: Math.PI / 2, tempo: 6.5, lage, boden, zappelt: null }, TAKT, i === 0);
    dach.push(new Vector3(0, 1, 0).transformDirection(f.sitz).y);
    nase.push(new Vector3(0, 0, 1).transformDirection(f.sitz).y);
  }
  f.entsorgen();
  return { dach, nase };
}

it('wer lenkt, fliegt aufrecht über die Schanze, die Nase erst hinauf und dann hinunter', () => {
  const { dach, nase } = sprung('faehrt');
  expect(Math.min(...dach)).toBeGreaterThan(0.85);
  expect(Math.max(...nase)).toBeGreaterThan(0.2);
  expect(Math.min(...nase.slice(nase.indexOf(Math.max(...nase))))).toBeLessThan(-0.15);
  expect(Math.abs(nase.at(-1)!)).toBeLessThan(0.05);
});
it('ohne jemanden am Steuer überschlägt er sich', () => {
  expect(Math.min(...sprung('rollt').dach)).toBeLessThan(-0.5);
});
