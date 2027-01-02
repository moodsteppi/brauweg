/** Die Trümmer der Inkursion: wie viele es sind, wie groß, wann man sie sieht, und dass sie mit dem gemeinsamen Zeitplan rechnen. Wie sie fliegen, rechnet die Grafikkarte; das sieht man nur in der Probe. */
import { Vector2, Vector3, type BufferGeometry, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { ANZAHL, bruchgroesse, Truemmer } from './truemmer';
import { KOERPER_ECKEN } from './truemmer-shader';
import { RAHMEN_PUNKTE } from './rahmen';
import { erden, groesse, halberAbstand, PHASE, ringweite } from './verlauf';

const werte = (): ShaderMaterial['uniforms'] => ({ uMitte: { value: new Vector3() }, uHalb: { value: new Vector2(1, 1) }, uFunk: { value: 0 } }), baue = (fein: boolean): Truemmer => new Truemmer(fein, werte());
const spalte = (g: BufferGeometry, name: string, k: number): number[] => { const a = g.getAttribute(name); return Array.from({ length: a.count }, (_, i) => a.getComponent(i, k)); };

describe.each([['hoch', true], ['niedrig', false]] as const)('Trümmer, Güte %s', (guete, fein) => {
  const n = ANZAHL[guete], t = baue(fein), [steine, korn] = t.netze;
  it('kommen in zwei Aufrufen aus und sind so viele wie bestellt', () => {
    expect(t.netze).toHaveLength(2);
    expect(korn.geometry.getAttribute('position').count).toBe(n.staub);
    // Jeder Körper hat seine eigene Zahl oder sitzt in einer Platte an einem eigenen Platz.
    const stuecke = new Set(['aLos', 'aPlatz'].map((name) => [0, 1, 2].map((k) => spalte(steine.geometry, name, k))).flat().reduce<string[]>((s, w) => (s.length ? s.map((x, i) => `${x}|${w[i]}`) : w.map(String)), []));
    expect(stuecke.size).toBe(n.koerper);
    expect(steine.geometry.index!.count / 3).toBeLessThan(12 * n.koerper);
    expect(steine.geometry.index!.count / 3).toBeGreaterThan(4 * n.koerper);
  });
  it('sind nach der Natur verteilt: sehr viel Kleines, wenig Großes', () => {
    const g = spalte(korn.geometry, 'aArt', 1).slice(n.dampf).sort((a, b) => a - b), mitte = g[Math.floor(g.length / 2)]!;
    expect(g.at(-1)! / mitte).toBeGreaterThan(2.2);
    expect(g.filter((x) => x > 2 * mitte).length / g.length).toBeLessThan(0.2);
    expect(bruchgroesse(0.25, 1, 99)).toBeCloseTo(2); expect(bruchgroesse(0, 1, 9)).toBe(9);
  });
  it('werden nah an der Kamera nicht aufgelöst und bekommen ihre Tiefe je Bildpunkt', () => {
    for (const m of t.netze) { expect(m.material.userData.ohneFreiblick).toBe(true); expect(m.material.fragmentShader).toContain('gl_FragDepth = tiefeVorDemGlas('); }
  });
  it('sind nur durch die Scheiben zu sehen: Geht der Blick am Kasten vorbei, fliegt dort nichts durchs Zimmer', () => {
    expect(RAHMEN_PUNKTE).toMatch(/if \(t <= 0\.0 \|\| t > min\(min\(g\.x, g\.y\), g\.z\)\) discard;/);
    for (const m of t.netze) expect(m.material.fragmentShader).toContain(RAHMEN_PUNKTE);
  });
  it('haben nirgends eine ungültige Zahl', () => { for (const m of t.netze) for (const a of Object.values(m.geometry.attributes)) expect(Array.from(a.array).every(Number.isFinite)).toBe(true); });
  it('sieht man vom Stoß bis zur Implosion, danach nur noch Funken vom Ring an, und rückwärts genauso', () => {
    const da = (u: number): boolean[] => { t.stelle(u); return t.netze.map((m) => m.visible); }, orte = [0, PHASE.stoss, 0.66, PHASE.sog, 0.929, PHASE.implosion, 0.94, 0.96, 1], hin = orte.map(da);
    expect(hin).toEqual([[false, false], [false, false], [true, true], [true, true], [true, true], [false, false], [false, false], [false, true], [false, true]]);
    expect([...orte].reverse().map(da).reverse()).toEqual(hin);
    t.stelle(0.8);
    expect((steine.material.uniforms.uErde!.value as Vector3[]).map((v) => v.toArray())).toEqual(erden(0.8).map((e) => [...e]));
    expect(steine.material.uniforms.uGross!.value).toBe(groesse(0.8));
  });
});
it('der Abstand beider Erden im Schatter ist der aus dem Zeitplan', () => {
  // Die Grafikkarte braucht ihn für jeden Augenblick des Flugs, deshalb steht er dort noch einmal. Wer ihn in verlauf.ts ändert, muss ihn in truemmer-shader.ts mitändern.
  const formel = /float halb\(float u\) \{ return ([\d.]+) - ([\d.]+) \* \(1\.0 - pow\(1\.0 - clamp\(\(u - STOSS\) \/ \(SOG - STOSS\), 0\.0, 1\.0\), ([\d.]+)\)\)/.exec(KOERPER_ECKEN)!.slice(1).map(Number) as [number, number, number];
  for (let u = PHASE.stoss; u <= PHASE.sog; u += 0.01) expect(formel[0] - formel[1] * (1 - (1 - (u - PHASE.stoss) / (PHASE.sog - PHASE.stoss)) ** formel[2])).toBeCloseTo(halberAbstand(u), 6);
});
it('der Kranz läuft mit dem Ring hinaus', () => {
  const t = baue(false), ring = t.netze[1].material.uniforms.uRing!.value as Vector2;
  for (const u of [0.95, 0.97, 1]) { t.stelle(u); expect(ring.x).toBe(ringweite(u)); expect(ring.y).toBeGreaterThanOrEqual(0); }
});
