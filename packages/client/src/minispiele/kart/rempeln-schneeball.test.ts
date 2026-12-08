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

describe('Schneeball (09.12.2026)', () => {
  it('trifft ein fahrendes Kart 80 voraus, auch durch Kurven', async () => {
    const { STRECKEN } = await import('./strecken');
    const { ortAufWeg } = await import('./strecke');
    const { fahrLage } = await import('./physik');
    const st = baueStrecke(STRECKEN.sofie!);
    let treffer = 0;
    let n = 0;
    for (let s0 = 20; s0 < st.laenge - 200; s0 += st.laenge / 12) {
      const r = neuesRennen(st);
      r.zeit = 1;
      const ich = r.fahrer[r.ich]!;
      const ziel = r.fahrer[1]!;
      for (const f of r.fahrer) f.bot = false;
      r.fahrer.slice(2).forEach((f) => (f.kart.x += 9999));
      const setz = (k: typeof ich.kart, s: number, q = 0) => {
        const o = ortAufWeg(st, s % st.laenge, q);
        Object.assign(k, { x: o.x, z: o.z, y: o.y, boden: o.y, rich: Math.atan2(o.tz, o.tx), fahrt: Math.atan2(o.tz, o.tx), tempo: 0, luft: false, vy: 0 });
        const fl = fahrLage(st, k, k.x, k.z);
        k.index = fl.haupt.index;
        k.neben = fl.neben;
      };
      setz(ich.kart, s0);
      setz(ziel.kart, s0 + 80);
      ich.item = 'schneeball';
      ich.vorrat = 1;
      ich.itemDreh = 0;
      rennenSchritt(r, STILL, true, DT);
      for (let t = 0; t < 5 && ziel.kart.dreher === 0; t += DT) {
        setz(ich.kart, s0 + 20 * t);
        setz(ziel.kart, s0 + 80 + 20 * t, Math.sin(s0) * 4);
        rennenSchritt(r, STILL, false, DT);
      }
      n += 1;
      if (ziel.kart.dreher > 0) treffer += 1;
    }
    // Bis zum 08.12. traf er so nur etwa jedes siebte Mal (Kurven, Wand, zu kurze Suche).
    expect(treffer / n).toBeGreaterThan(0.8);
  });
});
