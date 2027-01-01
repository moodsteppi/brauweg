import { Mesh, Scene, ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { baueBodenblick } from './bodenblick';
import { DAUER, EINSCHLAEGE, EREIGNISSE, huellkurve, kamera, licht, ORT, TONLISTE, verzug } from './bodenblick-takt';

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
  it('leuchtet auch in 3 Sekunden nie öfter als dreimal je Sekunde auf, und dazwischen ist es dunkler', () => {
    for (const e of EREIGNISSE) expect(EREIGNISSE.filter((f) => f.t >= e.t && f.t < e.t + 1 / 3).length).toBeLessThanOrEqual(3);
    expect(Math.max(...licht(0).farbe)).toBe(0);
    expect(Math.max(...licht(EREIGNISSE[1]!.t - 0.005).farbe)).toBeLessThan(0.35);
    expect(Math.max(...licht(EREIGNISSE[1]!.t + 0.02).farbe)).toBeGreaterThan(0.6);
  });
  it('gibt dem Ton jedes Ereignis, geordnet und in den Grenzen, die Druckwelle nach dem Licht', () => {
    expect(TONLISTE.map((x) => x.t)).toEqual(TONLISTE.map((x) => x.t).sort((a, b) => a - b));
    for (const x of TONLISTE) {
      expect(x.t >= 0 && x.t <= 1 && Math.abs(x.seite) <= 1 && x.abstand >= 0 && x.abstand <= 1 && x.staerke > 0 && x.staerke <= 1).toBe(true);
    }
    for (const e of EREIGNISSE) expect(TONLISTE.some((x) => x.art === e.art && x.t === e.t)).toBe(true);
    for (const e of EINSCHLAEGE) expect(TONLISTE.some((x) => x.art === 'druckwelle' && x.t === e.t + verzug(e.x, e.z))).toBe(e.t + verzug(e.x, e.z) <= 1);
    expect(TONLISTE.some((x) => x.art === 'start')).toBe(true);
  });
  it('ruckt erst nach dem Licht, nah stärker als fern', () => {
    const wackel = (von: number, bis: number): number => Math.max(...Array.from({ length: 40 }, (_, i) => {
      const t = von + ((bis - von) * i) / 39, k = kamera(t);
      return Math.abs(k.lage.y - ORT.y - 12.8);
    }));
    const nah = EINSCHLAEGE.reduce((a, b) => (b.z > a.z ? b : a));
    expect(wackel(nah.t + verzug(nah.x, nah.z), nah.t + verzug(nah.x, nah.z) + 0.08)).toBeGreaterThan(wackel(nah.t - 0.03, nah.t) + 0.03);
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
