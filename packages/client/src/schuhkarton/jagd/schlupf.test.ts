// @vitest-environment node
/** Hinein ins Versteck und heraus: was Figur und Ding dabei zeigen. */
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { DINGE, DINGMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DingArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SCHLUPF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { haltungAus } from './figuren';
import { hub, REGDAUER, rege, schlupfhaltung, seiteVon, WEISE, type Regung } from './schlupf';

const ARTEN = Object.keys(DINGMASS) as DingArt[], STUFEN = Array.from({ length: 41 }, (_, i) => i / 40);
const nr = (art: DingArt): number => DINGE.find((d) => d.art === art)!.nr;
/** Die acht Ecken eines Dings, das an (10, 20) steht und sich gerade regt. */
function ecken(art: DingArt, raus: boolean, t: number): Vector3[] {
  const { b, t: tief, h } = DINGMASS[art], m = new Matrix4(), r: Regung = { weise: WEISE[art], art, raus, seite: { x: 1, z: 0 }, ab: 0 };
  rege(m, r, 10, 20, t);
  return [-1, 1].flatMap((x) => [0, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(10 + (x * b) / 2, y * h, 20 + (z * tief) / 2).applyMatrix4(m))));
}
const abstand = (a: Vector3[], b: Vector3[]): number => Math.max(...a.map((e, i) => e.distanceTo(b[i]!)));

describe('Ins Versteck schlüpfen', () => {
  it('in den Busch springt man, in den Schuh klettert man, unter den Tisch rutscht man', () => {
    const name = (art: DingArt, raus: boolean): string => haltungAus({ zustand: 'schluepft', tempo: 4, amBoden: true, schlupf: { ding: nr(art), raus } }).name;
    expect(name('busch', false)).toBe('springt_hinein');
    expect(name('schuh', true)).toBe('klettert_heraus');
    expect(name('karton', false)).toBe('hebt_hinein');
    expect(name('bank', false)).toBe('rutscht_hinein');
    // Fehlt die Angabe (altes Bild aus dem Verlauf), läuft die Figur einfach weiter.
    expect(haltungAus({ zustand: 'schluepft', tempo: 4, amBoden: true }).name).toBe('laeuft');
    // Wer tanzt, tanzt nur im Stehen: Läuft er auf dem eigenen Gerät schon los, weiß der Server davon noch nichts.
    expect((['steht', 'laeuft', 'springt'] as const).map((zustand) => haltungAus({ zustand, tempo: 0, amBoden: true, tanzt: 2 }).name)).toEqual(['tanzen', 'laeuft', 'springt']);
    // Sein Lied kommt vom selben Zeitpunkt, also gehört auch das Bild dorthin.
    expect(haltungAus({ zustand: 'steht', tempo: 0, amBoden: true, tanzt: 2 }).tempo).toBe(2);
    for (const d of DINGE) for (const raus of [false, true]) expect(schlupfhaltung(d.nr, raus)).toMatch(/^(springt|klettert|hebt|rutscht)_(hinein|heraus)$/);
  });

  it('die Figur beginnt und endet am Boden und ist nur beim Springen und Klettern in der Luft', () => {
    for (const weise of ['springt', 'klettert', 'hebt', 'rutscht'] as const) {
      const hoehen = STUFEN.map((u) => hub(weise, u * SCHLUPF.dauer));
      expect(hoehen[0]).toBe(0);
      expect(hoehen.at(-1)).toBe(0);
      expect(hub(weise, SCHLUPF.dauer * 3)).toBe(0);
      expect(Math.min(...hoehen)).toBeGreaterThanOrEqual(0);
      if (weise === 'springt' || weise === 'klettert') expect(Math.max(...hoehen)).toBeGreaterThan(0.6); else expect(Math.max(...hoehen)).toBe(0);
    }
  });

  it.each(ARTEN)('%s regt sich und steht danach wieder genau wie vorher, ohne im Boden zu versinken', (art) => {
    for (const raus of [false, true]) {
      const still = ecken(art, raus, 0), regt = STUFEN.map((u) => ecken(art, raus, u * REGDAUER));
      expect(Math.max(...regt.map((e) => abstand(e, still))), 'regt sich').toBeGreaterThan(0.02);
      expect(abstand(regt.at(-1)!, still), 'steht wieder').toBeLessThan(0.06);
      expect(Math.min(...regt.flat().map((e) => e.y)), 'über dem Boden').toBeGreaterThan(-0.4);
      for (const e of regt.flat()) expect(Number.isFinite(e.x + e.y + e.z)).toBe(true);
    }
  });

  it('Angehobenes geht auf der Seite hoch, auf der sie darunterschlüpft', () => {
    for (const art of ['karton', 'tasse', 'kissen'] as const) {
      const p = ecken(art, false, 0.11).filter((e) => e.y < DINGMASS[art].h * 0.7), hier = p.filter((e) => e.x > 10), dort = p.filter((e) => e.x < 10);
      expect(Math.max(...hier.map((e) => e.y)), art).toBeGreaterThan(0.8);
      expect(Math.max(...dort.map((e) => Math.abs(e.y))), art).toBeLessThan(0.05);
    }
  });

  it('eckige Dinge gehen über eine ganze Seite auf, runde genau dort, wo man steht', () => {
    expect(seiteVon('karton', 1.2, 0.3)).toEqual({ x: 1, z: 0 });
    expect(seiteVon('karton', 0.1, -1.4)).toEqual({ x: 0, z: -1 });
    const rund = ARTEN.find((a) => DINGMASS[a].rund)!, s = seiteVon(rund, 3, 4);
    expect([s.x, s.z]).toEqual([0.6, 0.8]);
  });
});
