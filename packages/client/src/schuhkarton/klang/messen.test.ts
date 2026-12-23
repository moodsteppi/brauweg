/** Die Messgeräte müssen selbst stimmen, sonst ist jede Zahl aus der Probe wertlos. */
import { describe, expect, it } from 'vitest';
import { weicheKante } from './pult';
import { handy, klanglaenge, lautheit, RATE, wahreSpitze } from './messen';

const sinus = (hz: number, sekunden: number, laut = 1, phase = 0): Float32Array =>
  Float32Array.from({ length: Math.round(sekunden * RATE) }, (_, i) => laut * Math.sin((2 * Math.PI * hz * i) / RATE + phase));

describe('Lautheit', () => {
  it('trifft den Prüfton der Norm: 997 Hz, voll, ein Kanal ergibt -3,01 LUFS', () => {
    expect(lautheit([sinus(997, 2)])).toBeCloseTo(-3.01, 1);
  });

  it('halbe Amplitude ist 6 dB leiser, zwei Kanäle sind 3 dB lauter', () => {
    const voll = lautheit([sinus(997, 1)]);
    expect(lautheit([sinus(997, 1, 0.5)])).toBeCloseTo(voll - 6.02, 1);
    expect(lautheit([sinus(997, 1), sinus(997, 1)])).toBeCloseTo(voll + 3.01, 1);
  });

  it('Stille ist minus unendlich', () => {
    expect(lautheit([new Float32Array(RATE)])).toBe(-Infinity);
  });
});

describe('Spitze, Länge, Handy', () => {
  it('findet die Spitze zwischen zwei Werten', () => {
    // Ein Viertel der Rate, um 45 Grad versetzt: Alle Werte liegen bei 0,707, die Kurve geht bis 1.
    expect(wahreSpitze([sinus(RATE / 4, 0.1, 1, Math.PI / 4)])).toBeCloseTo(0, 0);
  });

  it('misst bis zum letzten hörbaren Wert', () => {
    const k = new Float32Array(RATE);
    k.set(sinus(440, 0.25));
    expect(klanglaenge([k])).toBeCloseTo(0.25, 2);
  });

  it('der Handyfilter nimmt Tiefes weg und lässt Mitten durch', () => {
    const verlust = (hz: number): number => lautheit([sinus(hz, 1)]) - lautheit([handy(sinus(hz, 1))]);
    expect(verlust(90)).toBeGreaterThan(20);
    expect(verlust(2000)).toBeLessThan(0.5);
  });
});

describe('Kennlinie am Ausgang', () => {
  it('lässt Leises unverändert, steigt immer und bleibt unter 1', () => {
    const k = weicheKante();
    const bei = (x: number): number => k[Math.round(((x + 1) / 2) * (k.length - 1))]!;
    expect(bei(0)).toBeCloseTo(0, 6);
    expect(bei(0.5)).toBeCloseTo(0.5, 3);
    expect(bei(1)).toBeCloseTo(0.95, 6);
    expect(bei(-1)).toBeCloseTo(-0.95, 6);
    for (let i = 1; i < k.length; i += 1) expect(k[i]!).toBeGreaterThanOrEqual(k[i - 1]!);
  });
});
