/** Läuft dem Pfeil nach, wie es jemand auf dem Handy tut: Er muss überall ankommen, ohne je durch eine Mauer zu zeigen. */
import { DURCHGAENGE, KAESTEN, KARTON, KARTONWAENDE, KARTONWEGE, MAUER, MAUERN, MAUSELOECHER, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADLOECHER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { GARAGE, GARTENTORE, HINDERNISSE, INNEN, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import { GLASHAUS, SCHLUPFLOCH } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt, Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { gartenweiser, wegweiser } from './wegweiser';

const SUEDWAND: Rechteck = { x: (INNEN.x0 + INNEN.x1) / 2, z: (INNEN.z1 + BAD.z0) / 2, b: INNEN.x1 - INNEN.x0, t: BAD.z0 - INNEN.z1 };
/** Zwischen Küche und Garage führt kein offener Weg durch die Mauer, nur das Loch hinter dem Vorratsschrank. */
const OSTWAND: Rechteck = { x: (INNEN.x1 + GARAGE.x0) / 2, z: INNEN.z1 / 2, b: GARAGE.x0 - INNEN.x1, t: INNEN.z1 }, LOCH = DURCHGAENGE.find((d) => d.art === 'bretterloch')!;
/** Was im Haus steht und niemand durchlaufen kann. */
const STEHT: readonly Rechteck[] = [...MAUERN, ...KARTONWAENDE, SUEDWAND, OSTWAND], IM_HAUS: Punkt = { x: 8, z: 34 };
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Durch die Löcher ins Bad und die offene Tür zu den Terrarien läuft man einfach hindurch. */
const imLoch = (p: Punkt): boolean => [...BADLOECHER, TERRARIENTUER].some((l) => p.x > l.von && p.x < l.bis);
const drin = (p: Punkt, r: Rechteck): boolean => !(r === SUEDWAND && imLoch(p)) && Math.abs(p.x - r.x) < r.b / 2 && Math.abs(p.z - r.z) < r.t / 2;

/** Folgt dem Pfeil in kurzen Schritten und gibt den Weg zurück. Zeigt er auf das Loch in der Wand, schlüpft man dort hindurch: im Spiel ein Druck auf den Knopf. */
function lauf(von: Punkt, ziel: Punkt): Punkt[] {
  const weiter = wegweiser(), ziele = [ziel], weg = [von];
  for (let p = von; Math.hypot(ziel.x - p.x, ziel.z - p.z) > 0.6 && weg.length < 2000;) {
    const w = weiter(p, ziele);
    expect(w, `kein Weg von ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).not.toBeNull();
    const hin = w!.weg[0]!, [hier, drueben] = weit(hin, LOCH.a) < 0.01 ? [LOCH.a, LOCH.b] : [LOCH.b, LOCH.a];
    if (weit(hin, hier) < 0.01 && weit(p, hier) < 0.01) { p = { x: drueben.x, z: drueben.z }; weg.push(p); continue; }
    const d = Math.hypot(hin.x - p.x, hin.z - p.z), s = Math.min(1, 0.25 / d);
    p = { x: p.x + (hin.x - p.x) * s, z: p.z + (hin.z - p.z) * s };
    weg.push(p);
  }
  return weg;
}

describe('Wegweiser', () => {
  // Durch das Loch im Boden landet man in einem Tunnel; von dort rechnet lage.ts.
  it.each(KARTONWEGE.filter((d) => d.b.y >= 0).map((d) => [d.art, d.b.x, d.b.z] as const))('führt von draußen vor dem Schuhkarton (%s, %f, %f) zu jedem Kästchen und jedem Ausgang, und nie durch eine Mauer oder die Pappe', (_, x, z) => {
    for (const ziel of [...KAESTEN, ...DURCHGAENGE.filter((d) => d.hinaus).map((d) => d.a)]) {
      const weg = lauf({ x, z }, ziel);
      expect(weg.length, `zu ${ziel.x}, ${ziel.z}`).toBeLessThan(700);
      for (const p of weg) expect(STEHT.some((r) => drin(p, r)), `${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(false);
    }
  });
  it('ist etwas geradeaus zu sehen, zeigt er direkt darauf', () => {
    const k = KAESTEN[2]!;
    expect(wegweiser()({ x: k.x + 4, z: k.z }, [k])).toEqual({ weg: [k], laenge: 4 });
  });
  it('nimmt das Mauseloch, wenn es kürzer ist als die Tür', () => {
    const loch = MAUSELOECHER.find((l) => l.achse === 'x')!, z = (loch.von + loch.bis) / 2;
    const hin = wegweiser()({ x: MAUER.x - 4, z }, [{ x: MAUER.x + 4, z }])!.weg[0]!;
    expect(hin.z).toBeCloseTo(z); expect(TUEREN.some((t) => t.achse === 'x' && hin.z > t.von && hin.z < t.bis)).toBe(false);
  });
  it('unter mehreren Zielen das mit dem kürzesten Weg, nicht mit der kürzesten Luftlinie', () => {
    const von = { x: MAUER.x - 1.5, z: 20 }, drueben = { x: MAUER.x + 1.5, z: 20 }, hier = { x: MAUER.x - 1.5, z: 12 };
    expect(wegweiser()(von, [drueben, hier])!.weg.at(-1)).toBe(hier);
  });
  it('auf die andere Seite des Schuhkartons geht es außen herum, auf dem kürzeren Weg', () => {
    const z = KARTON.z0 + 2, von = { x: KARTON.x0 - 1.5, z }, nach = { x: KARTON.x1 + 1.5, z }, { weg, laenge } = wegweiser()(von, [nach])!;
    expect(laenge).toBeGreaterThan(nach.x - von.x + 0.5); expect(laenge).toBeLessThan(nach.x - von.x + 6);
    expect(weg.length).toBeGreaterThan(1);
    // Vorn ist es von hier aus näher als hinten.
    for (const p of weg.slice(0, -1)) expect(p.z).toBeLessThan(KARTON.z0);
  });
  it('für die Karte gibt er den ganzen Weg an: Er endet am Ziel, ist so lang wie seine Stücke und läuft durch keine Mauer und keine Pappe', () => {
    for (const ziel of KAESTEN) {
      const { weg, laenge } = wegweiser()(IM_HAUS, [ziel])!, alles = [IM_HAUS, ...weg];
      expect(weg.at(-1)).toBe(ziel);
      let summe = 0;
      for (let i = 1; i < alles.length; i += 1) {
        const a = alles[i - 1]!, b = alles[i]!, d = Math.hypot(b.x - a.x, b.z - a.z);
        summe += d;
        if (weit(a, LOCH.a) < 0.01 && weit(b, LOCH.b) < 0.01) continue; // Hier schlüpft man.
        for (let s = 0; s <= d; s += 0.2) { const p = { x: a.x + ((b.x - a.x) * s) / d, z: a.z + ((b.z - a.z) * s) / d }; expect(STEHT.some((r) => drin(p, r)), `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(false); }
      }
      expect(summe).toBeCloseTo(laenge, 3);
    }
  });
  it('vom Spinnentunnel in die Küche geht es um das Glashaus der Kreatur herum, und wer darin steckt, findet durchs Schlupfloch hinaus', () => {
    const imGlas = (p: Punkt): boolean => p.x > GLASHAUS.x0 && p.x < GLASHAUS.x1 && p.z > GLASHAUS.z0 && p.z < GLASHAUS.z1, kueche = { x: 57, z: 42 };
    const aussen = lauf({ x: 37, z: 53.4 }, kueche);
    expect(aussen.some(imGlas)).toBe(false); expect(weit(aussen.at(-1)!, kueche)).toBeLessThan(0.7);
    const innen = lauf({ x: 45, z: 53 }, kueche), loch = innen.find((p) => !imGlas(p))!;
    expect([loch.x > SCHLUPFLOCH.x0, loch.x < SCHLUPFLOCH.x1, loch.z >= GLASHAUS.z1]).toEqual([true, true, true]);
  });
  it('ohne Ziel zeigt er nirgendwohin', () => expect(wegweiser()(IM_HAUS, [])).toBeNull());
});

describe('Im Garten', () => {
  // Durch den Käfig mit der Hakenkanone geht niemand hinaus, und wer fliegt, braucht kein Tor.
  const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus && d.art !== 'flieger');
  it('führt er von jedem Ausgang zu einem Tor, über Hecken und Kästen, aber nie durch einen Zaun oder das Laub einer dicken Hecke', () => {
    const weiter = gartenweiser(), tore = GARTENTORE.map((t) => tormitte(t)), zaeune = HINDERNISSE.filter((h) => h.art === 'zaun' || h.art === 'dickhecke');
    for (const { b, art } of AUSGAENGE) {
      let p: Punkt = b, laenge = 0;
      const erster = weiter(b, tore)!.laenge;
      while (tore.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > 0.8) && laenge < 90) {
        const hin = weiter(p, tore)!.weg[0]!, d = Math.hypot(hin.x - p.x, hin.z - p.z), s = Math.min(1, 0.25 / d);
        p = { x: p.x + (hin.x - p.x) * s, z: p.z + (hin.z - p.z) * s }; laenge += 0.25;
        expect(zaeune.some((h) => drin(p, h)), `${art} ${p.x.toFixed(1)}/${p.z.toFixed(1)}`).toBe(false);
      }
      expect(laenge, art).toBeLessThan(erster + 3);
      expect(laenge, art).toBeGreaterThan(12);
    }
  });
});
