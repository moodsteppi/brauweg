import { Mesh, Scene, ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { baueBodenblick } from './bodenblick';
import { DAUER, EREIGNISSE, huellkurve, kamera, licht, ORT } from './bodenblick-takt';

const netze = (b: ReturnType<typeof baueBodenblick>): Mesh[] => b.gruppe.children as Mesh[];
const bild = (b: ReturnType<typeof baueBodenblick>, t: number) => {
  b.stelle(t, 123);
  const u = (netze(b)[0]!.material as ShaderMaterial).uniforms;
  return JSON.stringify([u, b.kamera(t)]);
};

describe('der Bodenblick', () => {
  it('kostet höchstens 6 Aufrufe und 8000 Dreiecke, bei beiden Güten', () => {
    for (const guete of ['niedrig', 'hoch'] as const) {
      const b = baueBodenblick(guete);
      expect(netze(b).length).toBeLessThanOrEqual(6);
      expect(netze(b).reduce((s, m) => s + m.geometry.index!.count / 3, 0)).toBeLessThanOrEqual(8000);
      b.entsorgen();
    }
  });
  it('ist unsichtbar, bis der Film sie zeigt, und steht weit weg vom Haus', () => {
    const b = baueBodenblick('niedrig');
    expect(b.gruppe.visible).toBe(false);
    b.stelle(0);
    expect(b.gruppe.visible).toBe(true);
    expect(Math.hypot(ORT.x, ORT.z)).toBeGreaterThan(500);
    b.entsorgen();
  });
  it('gibt beim Entsorgen jede Form und jeden Stoff genau einmal frei und verlässt die Szene', () => {
    const b = baueBodenblick('hoch'), szene = new Scene();
    szene.add(b.gruppe);
    let frei = 0;
    for (const m of netze(b)) for (const x of [m.geometry, m.material as ShaderMaterial]) x.addEventListener('dispose', () => frei++);
    b.entsorgen();
    b.entsorgen();
    expect(frei).toBe(2 * netze(b).length);
    expect(szene.children).toHaveLength(0);
  });
  it('zeigt vorwärts und rückwärts genau dasselbe', () => {
    const b = baueBodenblick('niedrig'), zeiten = Array.from({ length: 101 }, (_, i) => i / 100);
    const hin = zeiten.map((t) => bild(b, t));
    expect([...zeiten].reverse().map((t) => bild(b, t)).reverse()).toEqual(hin);
    b.entsorgen();
  });
  it('leuchtet nie öfter als dreimal je Sekunde auf, und dazwischen ist es fast dunkel', () => {
    for (const e of EREIGNISSE) expect(EREIGNISSE.filter((f) => f.um >= e.um && f.um < e.um + 1).length).toBeLessThanOrEqual(3);
    expect(Math.max(...licht(0).farbe)).toBe(0);
    expect(Math.max(...licht((EREIGNISSE[1]!.um - 0.02) / DAUER).farbe)).toBeLessThan(0.15);
  });
  it('macht bei „sanft“ weiche Übergänge', () => {
    const sprung = (sanft: boolean): number => Math.max(...Array.from({ length: 300 }, (_, i) => Math.abs(huellkurve((i + 1) / 60, sanft) - huellkurve(i / 60, sanft))));
    expect(sprung(false)).toBeGreaterThan(0.25);
    expect(sprung(true)).toBeLessThan(0.05);
  });
  it('schwenkt langsam nach links', () => {
    const gier = (t: number): number => { const k = kamera(t); return Math.atan2(k.blick.x - k.lage.x, k.lage.z - k.blick.z); };
    expect(gier(1)).toBeLessThan(gier(0) - 0.15);
  });
});
