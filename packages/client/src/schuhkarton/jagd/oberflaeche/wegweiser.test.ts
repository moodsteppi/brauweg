/** Läuft dem Pfeil nach, wie es jemand auf dem Handy tut: Er muss überall ankommen, ohne je durch eine Mauer zu zeigen. */
import { DURCHGAENGE, FENSTERSPALT, KAESTEN, KARTON, KARTONWAENDE, KARTONWEGE, MAUER, MAUERN, MAUSELOECHER, TUEREN, WURMLOCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUSSENWAENDE, GARTENTORE, HINDERNISSE, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import { GLASHAUS, SCHLUPFLOCH, VERSATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { BECKEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { PLANETARIUM, PLANETENSTUFE } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt, Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { unterWasser } from './beckenweg';
import { gartenweiser, wegweiser } from './wegweiser';

/** Zwei Wege sind kein Loch im Plan, dort schlüpft man hindurch: in die Garage nur hinter dem Vorratsschrank, in den Wildgarten nur durch das gekippte Fenster. */
const SCHLUPFE = [DURCHGAENGE.find((d) => d.art === 'bretterloch')!, FENSTERSPALT].map(({ a, b }) => [a, b] as const);
/** Was im Haus steht und niemand durchlaufen kann. Die Löcher ins Bad und die Tür zu den Terrarien fehlen darin von selbst. */
const STEHT: readonly Rechteck[] = [...MAUERN, ...KARTONWAENDE, ...AUSSENWAENDE], IM_HAUS: Punkt = { x: 8, z: 34 };
/** Was unter Wasser liegt, findet beckenweg.ts: Das Aquarium ist für diesen Wegweiser ein Klotz. */
const IM_TROCKENEN = KAESTEN.filter((k) => !unterWasser(k));
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const drin = (p: Punkt, r: Rechteck): boolean => Math.abs(p.x - r.x) < r.b / 2 && Math.abs(p.z - r.z) < r.t / 2;

/** Folgt dem Pfeil in kurzen Schritten und gibt den Weg zurück. Zeigt er auf das Loch in der Wand, schlüpft man dort hindurch: im Spiel ein Druck auf den Knopf. */
function lauf(von: Punkt, ziel: Punkt): Punkt[] {
  const weiter = wegweiser(), ziele = [ziel], weg = [von];
  for (let p = von; Math.hypot(ziel.x - p.x, ziel.z - p.z) > 0.6 && weg.length < 2000;) {
    const w = weiter(p, ziele);
    expect(w, `kein Weg von ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).not.toBeNull();
    const hin = w!.weg[0]!, paar = SCHLUPFE.find((l) => l.some((e) => weit(hin, e) < 0.01 && weit(p, e) < 0.01)), drueben = paar?.find((e) => weit(p, e) > 0.01);
    if (drueben) { p = { x: drueben.x, z: drueben.z }; weg.push(p); continue; }
    const d = Math.hypot(hin.x - p.x, hin.z - p.z), s = Math.min(1, 0.25 / d);
    p = { x: p.x + (hin.x - p.x) * s, z: p.z + (hin.z - p.z) * s };
    weg.push(p);
  }
  return weg;
}

describe('Wegweiser', () => {
  // Durch das Loch im Boden landet man in einem Tunnel; von dort rechnet lage.ts.
  it.each(KARTONWEGE.filter((d) => d.b.y >= 0).map((d) => [d.art, d.b.x, d.b.z] as const))('führt von draußen vor dem Schuhkarton (%s, %f, %f) zu jedem Kästchen und jedem Ausgang, und nie durch eine Mauer oder die Pappe', (_, x, z) => {
    for (const ziel of [...IM_TROCKENEN, ...DURCHGAENGE.filter((d) => d.hinaus && !unterWasser(d.a)).map((d) => d.a)]) {
      const weg = lauf({ x, z }, ziel);
      expect(weg.length, `zu ${ziel.x}, ${ziel.z}`).toBeLessThan(700);
      for (const p of weg) expect(STEHT.some((r) => drin(p, r)), `${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(false);
    }
  });
  it('führt zum Wurmloch über die Büchertreppe, von jeder Seite, und von dort oben wieder weg', () => {
    const { x, z } = WURMLOCH.a, stufe = PLANETENSTUFE;
    for (const von of [{ x: 52, z: 50 }, { x: 62, z: 50 }, { x: 57.6, z: 57 }, { x: 52, z: 56 }]) {
      const weg = lauf(von, { x, z }), ende = weg.at(-1)!;
      expect(weg.length, `von ${von.x}, ${von.z}`).toBeLessThan(200);
      expect(Math.abs(ende.x - stufe.x), `Ende ${ende.x.toFixed(2)}, ${ende.z.toFixed(2)}`).toBeLessThan(stufe.b / 2 + 0.1);
      // Das letzte Stück geht über die Bücher: Seitlich unter dem Tisch zeigte der Pfeil auf einen Ring, der über einem hängt.
      const auf = weg.findIndex((p) => Math.abs(p.x - stufe.x) < stufe.b / 2 && p.z > stufe.z - stufe.t / 2);
      for (const p of weg.slice(auf < 0 ? weg.length : auf - 1)) expect(p.x < stufe.x + stufe.b / 2 || p.z < stufe.z + stufe.t / 2, `${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(true);
      expect(lauf({ x, z }, von).length).toBeLessThan(200);
    }
    const ring = { x, z }, amRand = { x: 59.2, z: 50.8 };
    expect(wegweiser()({ ...amRand, y: PLANETARIUM.boden }, [ring])!.weg, 'schon auf dem Tisch').toEqual([ring]);
    expect(wegweiser()({ ...amRand, y: 0 }, [ring])!.weg.length, 'unter dem Tisch').toBeGreaterThan(1);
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
    for (const ziel of IM_TROCKENEN) {
      const { weg, laenge } = wegweiser()(IM_HAUS, [ziel])!, alles = [IM_HAUS, ...weg];
      expect(weg.at(-1)).toBe(ziel);
      let summe = 0;
      for (let i = 1; i < alles.length; i += 1) {
        const a = alles[i - 1]!, b = alles[i]!, d = Math.hypot(b.x - a.x, b.z - a.z);
        summe += d;
        if (SCHLUPFE.some((l) => [l, [...l].reverse()].some(([e, f]) => weit(a, e!) < 0.01 && weit(b, f!) < 0.01))) continue; // Hier schlüpft man.
        for (let s = 0; s <= d; s += 0.2) { const p = { x: a.x + ((b.x - a.x) * s) / d, z: a.z + ((b.z - a.z) * s) / d }; expect(STEHT.some((r) => drin(p, r)), `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(false); }
      }
      expect(summe).toBeCloseTo(laenge, 3);
    }
  });
  it('vom Spinnentunnel in die Küche geht es unter dem Tisch der Kreatur hindurch, und wer oben im Glas steckt, findet durchs Schlupfloch hinaus', () => {
    const imGlas = (p: Punkt): boolean => p.x > GLASHAUS.x0 && p.x < GLASHAUS.x1 && p.z > GLASHAUS.z0 && p.z < GLASHAUS.z1, kueche = { x: 57, z: 42 };
    const aussen = lauf({ x: 37, z: 53.4 }, kueche);
    expect(aussen.some(imGlas)).toBe(true); expect(weit(aussen.at(-1)!, kueche)).toBeLessThan(0.7);
    const loch = wegweiser()({ x: 45, y: VERSATZ.y, z: 53 }, [kueche])!.weg.find((p) => !imGlas(p))!;
    expect([loch.x > SCHLUPFLOCH.x0, loch.x < SCHLUPFLOCH.x1, loch.z >= GLASHAUS.z1]).toEqual([true, true, true]);
  });
  it('um das große Aquarium geht es außen herum, unter den Tischen mit den Terrarien hindurch', () => {
    const drin = (p: Punkt): boolean => p.x > BECKEN.x0 && p.x < BECKEN.x1 && p.z > BECKEN.z0 && p.z < BECKEN.z1, weg = lauf({ x: 46, z: 63 }, { x: 62, z: 56 });
    expect(weg.some(drin)).toBe(false); expect(weg.length * 0.25).toBeLessThan(26);
  });
  it('in den Wildgarten und zurück geht es nur durch das Kippfenster im Bad, von überall im Garten; oben auf dem Brett zeigt er schon auf die andere Seite', () => {
    const { a: innen, b: aussen } = FENSTERSPALT, durchs = (weg: readonly Punkt[], erst: Punkt, dann: Punkt): boolean => { const i = weg.findIndex((p) => weit(p, erst) < 0.01); return i >= 0 && weit(weg[i + 1]!, dann) < 0.01; };
    for (const p of [{ x: 22, z: 70 }, { x: 31, z: 84 }, { x: -12, z: 82 }, { x: -8, z: 50 }]) {
      expect(durchs(lauf(p, IM_HAUS), aussen, innen), `von ${p.x}, ${p.z}`).toBe(true);
      expect(durchs(lauf(IM_HAUS, p), innen, aussen), `nach ${p.x}, ${p.z}`).toBe(true);
    }
    const ziel = [IM_HAUS], weiter = wegweiser();
    expect(weiter({ x: 20, y: 0, z: 72 }, ziel)!.weg[0]).toBe(aussen);
    // Darunter am Boden steht das Zeichen noch am Fenster, erst oben auf dem Brett dahinter.
    expect(weiter({ ...aussen, y: 0 }, ziel)!.weg[0]).toBe(aussen);
    expect(weiter(aussen, ziel)!.weg[0]).toBe(innen);
    expect(weiter(innen, [{ x: 22, z: 70 }])!.weg[0]).toBe(aussen);
  });
  it('ohne Ziel zeigt er nirgendwohin', () => expect(wegweiser()(IM_HAUS, [])).toBeNull());
});

describe('Im Garten', () => {
  // Durch den Käfig mit der Hakenkanone geht niemand hinaus, und wer fliegt oder durch Filter oder Wurmloch kommt, braucht kein Tor.
  const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus && d.art !== 'flieger' && d.art !== 'filter' && d.art !== 'wurmloch');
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
