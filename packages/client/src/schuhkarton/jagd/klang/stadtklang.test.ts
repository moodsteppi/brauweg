// @vitest-environment node
/** Der Klangteppich in Tropfstadt: leise, jedes an seinem Ort, und das Rad klatscht so oft, wie im Bild eine Schaufel eintaucht. */
import { describe, expect, it } from 'vitest';

import { WASSERRAD } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { insStadtbild } from '../stadtblick';
import { KLAENGE, type Klangname } from './rezepte';
import { radtempo, SCHAUFELN, Stadtklang } from './stadtklang';

interface Ruf { t: number; name: Klangname; x: number; staerke: number }
function hoere(druck: number, sekunden: number, bild = 1 / 30): Ruf[] {
  const l: Ruf[] = []; let t = 0;
  const k = new Stadtklang((name, ort, staerke) => l.push({ t, name, x: ort.x, staerke: staerke! }));
  for (; t < sekunden; t += bild) k.aktualisieren(bild, 12345, druck);
  return l;
}
const amRad = (l: readonly Ruf[]): number => l.filter((r) => r.name === 'schritt_wasser' && Math.abs(r.x - insStadtbild(WASSERRAD).x) < 0.01).length;

describe('Was in Tropfstadt immer zu hören ist', () => {
  it('je Schaufel ein Klatschen, und mit mehr Wasser schneller', () => {
    for (const druck of [0, 0.4, 1]) expect(Math.abs(amRad(hoere(druck, 60)) - (60 * radtempo(druck) * SCHAUFELN) / (2 * Math.PI))).toBeLessThan(2.5);
  });
  it('bleibt leiser als Schritte und Warnungen; auch Tropfen, Hammer und Türglöckchen kommen vor', () => {
    const l = hoere(0.4, 60);
    expect(Math.max(...l.map((r) => r.staerke))).toBeLessThan(0.31);
    expect(l.length / 60).toBeLessThan(5);
    expect(l.filter((r) => r.name === 'gloeckchen').length).toBeGreaterThan(3);
    for (const { name } of l) expect(KLAENGE[name].wichtig).toBeLessThan(5);
  });
  it('holt nach einer langen Pause nichts nach', () => {
    const l: string[] = [], k = new Stadtklang((name) => l.push(name));
    k.aktualisieren(120, 12345, 0.4);
    expect(l.length).toBeLessThan(3);
  });
});
