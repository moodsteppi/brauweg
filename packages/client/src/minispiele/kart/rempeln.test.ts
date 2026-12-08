import { describe, expect, it } from 'vitest';

import { neuesRennen, rennenSchritt } from './rennen';
import { PROBE_RING, baueStrecke } from './strecke';

const strecke = baueStrecke(PROBE_RING);
const DT = 1 / 60;
const STILL = { lenken: 0, drift: false };

/** Zwei Karts nebeneinander auf der Geraden, das zweite 0,6 neben dem ersten (sie berühren sich). */
function nebeneinander(tempoA: number, tempoB: number, boostA = 0) {
  const r = neuesRennen(strecke);
  r.zeit = 1;
  const [a, b] = r.fahrer;
  for (const f of r.fahrer.slice(2)) f.kart.x += 500;
  const ka = a!.kart;
  const kb = b!.kart;
  kb.x = ka.x;
  kb.z = ka.z;
  kb.rich = kb.fahrt = ka.fahrt;
  // Quer zur Fahrt versetzt.
  kb.x += -Math.sin(ka.fahrt) * 0.6;
  kb.z += Math.cos(ka.fahrt) * 0.6;
  ka.tempo = tempoA;
  kb.tempo = tempoB;
  ka.boost = boostA;
  for (const f of r.fahrer) f.bot = false;
  return { r, ka, kb };
}

describe('Rempeln', () => {
  it('drückt zwei Karts seitlich auseinander, ohne Dreher und ohne Tempoverlust', () => {
    const { r, ka, kb } = nebeneinander(15, 15);
    rennenSchritt(r, STILL, false, DT);
    const d = Math.hypot(ka.x - kb.x, ka.z - kb.z);
    expect(d).toBeGreaterThan(1.2);
    expect(ka.dreher).toBe(0);
    expect(kb.dreher).toBe(0);
    expect(Math.hypot(ka.stossX, ka.stossZ)).toBeGreaterThan(3);
    expect(Math.hypot(kb.stossX, kb.stossZ)).toBeGreaterThan(3);
    // Nach einer halben Sekunde ist der Stoß abgeklungen und beide fahren weiter.
    for (let t = 0; t < 0.5; t += DT) rennenSchritt(r, STILL, false, DT);
    expect(Math.hypot(ka.stossX, ka.stossZ)).toBeLessThan(1);
    expect(ka.tempo).toBeGreaterThan(10);
    expect(kb.tempo).toBeGreaterThan(10);
  });

  it('wer schneller ist oder Turbo hat, schiebt mehr', () => {
    const { r, ka, kb } = nebeneinander(22, 8, 1);
    rennenSchritt(r, STILL, false, DT);
    expect(Math.hypot(kb.stossX, kb.stossZ)).toBeGreaterThan(Math.hypot(ka.stossX, ka.stossZ) * 2);
  });

  it('ein fernes Kart wird hier nie verschoben', () => {
    const { r, ka, kb } = nebeneinander(15, 15);
    r.fahrer[1]!.fern = true;
    const vorher = [kb.x, kb.z];
    rennenSchritt(r, STILL, false, DT);
    expect([kb.x, kb.z]).toEqual(vorher);
    expect(Math.hypot(ka.stossX, ka.stossZ)).toBeGreaterThan(3);
  });
});
