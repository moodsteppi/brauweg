// @vitest-environment node
/** Der Klangteppich in Tropfstadt: leise, jedes an seinem Ort, und das Rad klatscht so oft, wie im Bild eine Schaufel eintaucht. */
import { describe, expect, it } from 'vitest';

import { ABFLUSS, WASSERRAD } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { insStadtbild } from '../stadtblick';
import { KLAENGE, type Klangname } from './rezepte';
import { radtempo, SCHAUFELN, Stadtklang } from './stadtklang';

interface Ruf { t: number; name: Klangname; x: number; staerke: number }
const HUETTEN = { x: 3, z: 3.5 }, KAI = { x: 6, z: 1.2 };
function hoere(druck: number, sekunden: number, hier: { x: number; z: number } = KAI, bild = 1 / 30): Ruf[] {
  const l: Ruf[] = []; let t = 0;
  const k = new Stadtklang((name, ort, staerke) => l.push({ t, name, x: ort.x, staerke: staerke! }));
  for (; t < sekunden; t += bild) k.aktualisieren(bild, 12345, druck, hier);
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
  it('unter dem Bauch tropft es lauter, am Rand hört man eher Zahnräder und Türglöckchen', () => {
    const laut = (hier: typeof KAI, r: (e: Ruf) => boolean): number => { const l = hoere(0.4, 90, hier).filter(r); return l.reduce((s, e) => s + e.staerke, 0) / l.length; };
    const leck = (e: Ruf): boolean => e.name === 'schritt_wasser' && Math.abs(e.x - insStadtbild({ ...ABFLUSS, y: 0 }).x) < 0.01, glocke = (e: Ruf): boolean => e.name === 'gloeckchen';
    expect(laut(HUETTEN, leck)).toBeGreaterThan(laut(KAI, leck) * 1.8); expect(laut(KAI, glocke)).toBeGreaterThan(laut(HUETTEN, glocke) * 1.4);
  });
  it('holt nach einer langen Pause nichts nach', () => {
    const l: string[] = [], k = new Stadtklang((name) => l.push(name));
    k.aktualisieren(120, 12345, 0.4, KAI);
    expect(l.length).toBeLessThan(3);
  });
});
