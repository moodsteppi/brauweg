/** Das Tanzlied als Zahlen: gerechnet wie in rezepte.test.ts, ohne Browser. Ob es im echten WebAudio ebenso klingt, misst probe.ts. */
import { describe, expect, it } from 'vitest';

import { TANZDAUER, tanzbild } from '../../modelle/mensch/tanz';
import { lautheit, RATE, wahreSpitze } from '../../klang/messen';
import { dbFaktor } from '../../klang/schicht';
import { SPITZE_HOECHSTENS, TANZLIED_DB, ZIEL_TANZLIED } from './aussteuerung';
import { rechne } from './rechnen';
import { EINS, HOPSER, legeAufRing, LIED_S, LIEDSCHLAEGE, SCHLAG_S, tanzlied } from './tanzlied';

const lied = tanzlied();
const ring = ((): Float32Array => {
  const r = new Float32Array(Math.round(LIED_S * RATE));
  lied.forEach((s, i) => legeAufRing(r, rechne(s.rezept, dbFaktor(TANZLIED_DB), i + 1), Math.round(s.um * RATE)));
  return r;
})();
/** Mittlere Leistung zwischen zwei Schlägen. */
const kraft = (von: number, bis: number): number => { const x = ring.subarray(Math.round((EINS + von * SCHLAG_S) * RATE), Math.round((EINS + bis * SCHLAG_S) * RATE)); return x.reduce((s, w) => s + w * w, 0) / x.length; };

describe('Tanzlied', () => {
  it('ist genau eine Tanzrunde lang: ganze Takte und ganze Werte', () => {
    expect(LIED_S).toBe(TANZDAUER);
    expect(LIEDSCHLAEGE % 4).toBe(0);
    expect(LIED_S * RATE).toBeCloseTo(Math.round(LIED_S * RATE), 6);
  });
  it('die Schleife ist nahtlos: Vom letzten zum ersten Wert springt nichts, und es wird dort auch nicht still', () => {
    const naht = Math.abs(ring[0]! - ring.at(-1)!);
    let gross = 0;
    for (let i = 1; i < ring.length; i += 1) gross = Math.max(gross, Math.abs(ring[i]! - ring[i - 1]!));
    expect(naht).toBeLessThan(gross / 4);
    expect(kraft(LIEDSCHLAEGE - 0.2, LIEDSCHLAEGE - 0.1) / kraft(0, LIEDSCHLAEGE - 0.1)).toBeGreaterThan(0.02);
    // Der Nachklang vom Ende liegt am Anfang.
    const r = new Float32Array(4); legeAufRing(r, new Float32Array([1, 2, 3]), 3); expect([...r]).toEqual([2, 3, 0, 1]);
  });
  it('sitzt auf dem Tanz: Beim Wiegen kehrt er auf den halben Schlägen um, in der Luft rutscht nur die Pfeife, und gelandet wird auf den Schlag', () => {
    const wendet: number[] = [], seite = (t: number): number => tanzbild(t).beckenRoll;
    for (let t = 0.05; t < 6 * SCHLAG_S; t += 0.01) if ((seite(t) - seite(t - 0.01)) * (seite(t + 0.01) - seite(t)) < 0 && Math.abs(seite(t)) > 0.05) wendet.push((t - EINS) / SCHLAG_S);
    expect(wendet.length).toBeGreaterThan(4);
    const daneben = wendet.map((s) => Math.abs(s * 2 - Math.round(s * 2)) / 2 * SCHLAG_S).sort((a, b) => a - b);
    expect(daneben[Math.floor(daneben.length / 2)]).toBeLessThan(0.07);
    const luft = (schlag: number): number => tanzbild(EINS + schlag * SCHLAG_S).luft;
    expect(luft(HOPSER.ab + 0.5)).toBe(1); expect(luft(HOPSER.an + 0.05)).toBe(0); expect(luft(HOPSER.ab - 0.15)).toBe(0);
    const mitten = lied.filter((s) => s.schlag > HOPSER.ab - 0.55 && s.schlag < HOPSER.an);
    expect(new Set(mitten.map((s) => s.instrument))).toEqual(new Set(['rutsche']));
    // Die Landung ist der stärkste Einsatz des Lieds.
    expect(kraft(HOPSER.an, HOPSER.an + 0.2) / kraft(HOPSER.an - 0.25, HOPSER.an - 0.05)).toBeGreaterThan(2);
  });
  it('ist richtig ausgesteuert, und nichts übersteuert', () => {
    const doppelt = new Float32Array(ring.length * 2); doppelt.set(ring); doppelt.set(ring, ring.length);
    // Hier fehlen Hall und Raum, deshalb etwas Luft; die gültige Zahl misst probe.ts.
    expect(Math.abs(lautheit([doppelt, doppelt], Infinity) - ZIEL_TANZLIED)).toBeLessThan(1.5);
    expect(wahreSpitze([ring])).toBeLessThan(SPITZE_HOECHSTENS);
  });
  it('jeder Ton beginnt und endet leise, sonst knackt es', () => {
    for (const { rezept, instrument, um } of lied) {
      expect(um).toBeGreaterThanOrEqual(0);
      for (const s of rezept) { expect(s.huelle[0]![1], instrument).toBe(0); expect(s.huelle.at(-1)![1], instrument).toBeLessThan(0.01); }
    }
  });
});
