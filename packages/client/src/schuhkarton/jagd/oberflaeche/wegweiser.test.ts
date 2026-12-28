/** Läuft dem Pfeil nach, wie es jemand auf dem Handy tut: Er muss überall ankommen, ohne je durch eine Mauer zu zeigen. */
import { DURCHGAENGE, KAESTEN, MAUER, MAUERN, MAUSELOECHER, TUEREN, WAENDE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARTENTORE, HINDERNISSE, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt, Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { gartenweiser, wegweiser } from './wegweiser';

const HEIL = WAENDE.map(() => 0), KAPUTT = WAENDE.map(() => 1), IM_HAUS: Punkt = { x: 8, z: 34 };
const drin = (p: Punkt, r: Rechteck): boolean => Math.abs(p.x - r.x) < r.b / 2 && Math.abs(p.z - r.z) < r.t / 2;

/** Folgt dem Pfeil in kurzen Schritten und gibt den Weg zurück. */
function lauf(von: Punkt, ziel: Punkt, waende: readonly number[]): Punkt[] {
  const weiter = wegweiser(), ziele = [ziel], weg = [von];
  for (let p = von; Math.hypot(ziel.x - p.x, ziel.z - p.z) > 0.6 && weg.length < 2000;) {
    const w = weiter(p, ziele, waende);
    expect(w, `kein Weg von ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).not.toBeNull();
    const hin = w!.weg[0]!, d = Math.hypot(hin.x - p.x, hin.z - p.z), s = Math.min(1, 0.25 / d);
    p = { x: p.x + (hin.x - p.x) * s, z: p.z + (hin.z - p.z) * s };
    weg.push(p);
  }
  return weg;
}

describe('Wegweiser', () => {
  it.each([['mit heilen Wänden', HEIL], ['mit zerschlagenen', KAPUTT]] as const)('führt aus dem kleinen Haus zu jedem Kästchen und jedem Ausgang, %s, und nie durch eine Mauer', (_, waende) => {
    const steht = [...MAUERN, ...WAENDE.filter((_w, i) => !waende[i])];
    for (const ziel of [...KAESTEN, ...DURCHGAENGE.filter((d) => d.hinaus).map((d) => d.a)]) {
      const weg = lauf(IM_HAUS, ziel, waende);
      expect(weg.length, `zu ${ziel.x}, ${ziel.z}`).toBeLessThan(700);
      for (const p of weg) expect(steht.some((r) => drin(p, r)), `${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(false);
    }
  });
  it('ist etwas geradeaus zu sehen, zeigt er direkt darauf', () => {
    const k = KAESTEN[2]!;
    expect(wegweiser()({ x: k.x - 4, z: k.z }, [k], HEIL)).toEqual({ weg: [k], laenge: 4 });
  });
  it('nimmt das Mauseloch, wenn es kürzer ist als die Tür', () => {
    const loch = MAUSELOECHER.find((l) => l.achse === 'x')!, z = (loch.von + loch.bis) / 2;
    const hin = wegweiser()({ x: MAUER.x - 4, z }, [{ x: MAUER.x + 4, z }], HEIL)!.weg[0]!;
    expect(hin.z).toBeCloseTo(z); expect(TUEREN.some((t) => t.achse === 'x' && hin.z > t.von && hin.z < t.bis)).toBe(false);
  });
  it('unter mehreren Zielen das mit dem kürzesten Weg, nicht mit der kürzesten Luftlinie', () => {
    const von = { x: MAUER.x - 1.5, z: 20 }, drueben = { x: MAUER.x + 1.5, z: 20 }, hier = { x: MAUER.x - 1.5, z: 12 };
    expect(wegweiser()(von, [drueben, hier], HEIL)!.weg.at(-1)).toBe(hier);
  });
  it('fällt eine Wand, gilt sofort der kürzere Weg', () => {
    const weiter = wegweiser(), von = { x: 13, z: 40 }, ziele = [{ x: 13, z: 45 }];
    const vorher = weiter(von, ziele, HEIL)!.laenge;
    expect(vorher).toBeGreaterThan(8);
    expect(weiter(von, ziele, KAPUTT)!.laenge).toBeCloseTo(5);
    expect(weiter(von, ziele, HEIL)!.laenge).toBeCloseTo(vorher);
  });
  it('für die Karte gibt er den ganzen Weg an: Er endet am Ziel, ist so lang wie seine Stücke und läuft durch keine Mauer', () => {
    for (const ziel of KAESTEN) {
      const { weg, laenge } = wegweiser()(IM_HAUS, [ziel], HEIL)!, alles = [IM_HAUS, ...weg];
      expect(weg.at(-1)).toBe(ziel);
      let summe = 0;
      for (let i = 1; i < alles.length; i += 1) {
        const a = alles[i - 1]!, b = alles[i]!, d = Math.hypot(b.x - a.x, b.z - a.z);
        summe += d;
        for (let s = 0; s <= d; s += 0.2) { const p = { x: a.x + ((b.x - a.x) * s) / d, z: a.z + ((b.z - a.z) * s) / d }; expect(MAUERN.some((r) => drin(p, r)), `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(false); }
      }
      expect(summe).toBeCloseTo(laenge, 3);
    }
  });
  it('ohne Ziel zeigt er nirgendwohin', () => expect(wegweiser()(IM_HAUS, [], HEIL)).toBeNull());
});

describe('Im Garten', () => {
  const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus);
  it('führt er von jedem Ausgang zu einem Tor, über Hecken und Kästen, aber nie durch einen Zaun', () => {
    const weiter = gartenweiser(), tore = GARTENTORE.map((t) => tormitte(t)), zaeune = HINDERNISSE.filter((h) => h.art === 'zaun');
    for (const { b, art } of AUSGAENGE) {
      let p: Punkt = b, laenge = 0;
      const erster = weiter(b, tore, [])!.laenge;
      while (tore.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > 0.8) && laenge < 90) {
        const hin = weiter(p, tore, [])!.weg[0]!, d = Math.hypot(hin.x - p.x, hin.z - p.z), s = Math.min(1, 0.25 / d);
        p = { x: p.x + (hin.x - p.x) * s, z: p.z + (hin.z - p.z) * s }; laenge += 0.25;
        expect(zaeune.some((h) => drin(p, h)), `${art} ${p.x.toFixed(1)}/${p.z.toFixed(1)}`).toBe(false);
      }
      expect(laenge, art).toBeLessThan(erster + 3);
      expect(laenge, art).toBeGreaterThan(12);
    }
  });
});
