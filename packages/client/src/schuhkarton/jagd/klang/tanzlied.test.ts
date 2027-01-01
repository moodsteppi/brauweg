/** Die Datei zum Tanzlied. Ob ihre Schleife klingt, misst probe.ts im Browser. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { TANZDAUER, tanzbild, type Tanzbild } from '../../modelle/mensch/tanz';
import { LIED_S, LIEDDATEI, LIEDSPRUNG } from './tanzlied';

describe('Tanzlied', () => {
  it('es ist genau diese Datei: Wer sie neu baut, trägt auch die neuen Zahlen ein', () => {
    const datei = readFileSync(resolve(import.meta.dirname, '../../../../public', LIEDDATEI.pfad.slice(1).split('?')[0]!));
    expect(datei.length).toBe(LIEDDATEI.bytes);
    // Die Kennung holt sie am Zwischenspeicher vorbei.
    expect(LIEDDATEI.pfad.split('?v=')[1]).toBe(createHash('sha256').update(datei).digest('hex').slice(0, 10));
  });
  it('der Rand ist breiter als jeder Vorlauf eines Decoders', () => {
    expect(LIEDDATEI.rand / LIEDDATEI.rate).toBeGreaterThan(0.15);
  });
  it('Tanz und Lied sind gleich lang und springen zusammen zurück: Zu derselben Musik macht er dieselbe Bewegung', () => {
    expect(TANZDAUER).toBe(LIED_S);
    for (let t = 11.7; t < LIED_S - 0.31; t += 0.05) {
      const jetzt = tanzbild(t), damals = tanzbild(t - LIEDSPRUNG);
      for (const s of Object.keys(jetzt) as (keyof Tanzbild)[]) expect(jetzt[s], `${s} bei ${t.toFixed(2)}`).toBeCloseTo(damals[s], 5);
    }
  });
  it('kein Schritt zurück ruckt mehr als der Tanz selbst', () => {
    const groesster = (von: number, bis: number): Map<string, number> => {
      const m = new Map<string, number>();
      for (let t = von; t < bis; t += 1 / 60) {
        const a = tanzbild(t), b = tanzbild(t + 1 / 60);
        for (const s of Object.keys(a) as (keyof Tanzbild)[]) m.set(s, Math.max(m.get(s) ?? 0, Math.abs(b[s] - a[s])));
      }
      return m;
    };
    const vorbild = groesster(0, 11.2), rueckweg = groesster(11.2, LIED_S + 0.1);
    for (const [s, d] of rueckweg) if (s !== 'schritt') expect(d, s).toBeLessThan(Math.max(vorbild.get(s)! * 1.5, 0.02));
  });
});
