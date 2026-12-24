// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { mischeWinkel, Zeitabgleich } from './abgleich';

describe('Zeitabgleich', () => {
  it('folgt dem schnellsten Paket und läuft trotz ruckelnder Leitung gleichmäßig weiter', () => {
    const uhr = new Zeitabgleich();
    let letzte = 0;
    for (let i = 0; i < 200; i++) {
      const server = i * 0.05;
      // 40 ms Grundverzug, jedes siebte Paket kommt 90 ms später.
      const jetzt = 100 + server + 0.04 + (i % 7 === 0 ? 0.09 : 0);
      uhr.melde(server, jetzt);
      const z = uhr.serverzeit(100 + server + 0.13);
      if (i > 60) {
        expect(z - letzte).toBeCloseTo(0.05, 2);
        expect(z).toBeCloseTo(server + 0.09, 1);
      }
      letzte = z;
    }
  });

  it('springt nach einer langen Unterbrechung, statt ihr minutenlang hinterherzulaufen', () => {
    const uhr = new Zeitabgleich();
    uhr.melde(10, 5);
    uhr.serverzeit(5);
    uhr.neu();
    uhr.melde(60, 20);
    expect(uhr.serverzeit(20)).toBeCloseTo(60, 5);
  });
});

it('mischeWinkel nimmt über die Naht den kurzen Weg', () => {
  expect(mischeWinkel(Math.PI - 0.1, -Math.PI + 0.1, 0.5)).toBeCloseTo(Math.PI, 5);
  expect(mischeWinkel(0.2, 0.4, 0.5)).toBeCloseTo(0.3, 5);
});
