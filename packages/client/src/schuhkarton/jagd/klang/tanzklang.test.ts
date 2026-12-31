/** Das Tanzlied auf Vorrat: wer es braucht, bekommt es, und es wird nur einmal gerechnet. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const regler = vi.hoisted(() => ({ sounds: 70, musik: 50 }));
vi.mock('../../../klang', () => ({ holeEinstellungen: () => regler }));

let gebaut = 0, laengen: number[] = [], kaputt = false;
const knoten = (): unknown => new Proxy({}, { get: (z: Record<string, unknown>, n: string) => (z[n] ??= n === 'connect' ? (x: unknown) => x : /^(gain|frequency|Q|playbackRate)$/.test(n) ? new Proxy({}, { get: () => () => undefined, set: () => true }) : () => undefined), set: (z, n: string, w) => { z[n] = w; return true; } });
/** Rechnet nichts, zählt nur mit. */
class Rechner {
  destination = knoten(); sampleRate: number; oncomplete: ((e: unknown) => void) | null = null;
  constructor(_k: number, private n: number, rate: number) { gebaut += 1; laengen.push(n / rate); this.sampleRate = rate; }
  createBuffer(_k: number, n: number, rate: number): unknown { const d = new Float32Array(n); return { length: n, sampleRate: rate, duration: n / rate, getChannelData: () => d }; }
  createGain = knoten; createOscillator = knoten; createBufferSource = knoten; createBiquadFilter = knoten; createConvolver = knoten;
  startRendering(): undefined { if (kaputt) throw new Error('zu groß'); const e = { renderedBuffer: this.createBuffer(1, this.n, this.sampleRate) }; void Promise.resolve().then(() => this.oncomplete!(e)); return undefined; }
}
const warte = async (): Promise<void> => { for (let i = 0; i < 400; i += 1) await Promise.resolve(); };
/** Frisch, denn das Modul merkt sich das Lied. */
const lade = async () => { vi.resetModules(); return (await import('./tanzklang')).leiheLied; };

beforeEach(() => { gebaut = 0; laengen = []; kaputt = false; regler.sounds = 70; vi.stubGlobal('OfflineAudioContext', Rechner); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('Tanzlied rechnen', () => {
  it('beginnt erst, wenn jemand fragt, rechnet einmal für alle und geht mit dem Letzten', async () => {
    const leihe = await lade(), a = leihe(), b = leihe();
    expect(gebaut).toBe(0);
    expect(a.da()).toBeNull(); expect(b.da()).toBeNull();
    await warte();
    const n = gebaut, lied = a.da()!;
    expect(lied.puffer.duration).toBeCloseTo(11.675, 6);
    expect(b.da()).toBe(lied); expect(gebaut).toBe(n);
    a.zurueck(); a.zurueck(); expect(b.da()).toBe(lied);
    b.zurueck();
    leihe().da(); expect(gebaut).toBeGreaterThan(n);
  });
  it('Stück für Stück: Kein Teil außer dem Raum ist länger als ein paar Sekunden', async () => {
    (await lade())().da(); await warte();
    expect(Math.max(...laengen.slice(0, -1))).toBeLessThan(5);
  });
  it('sind die Töne aus, rechnet es nicht; geht es schief, tanzt man still, und es fängt nicht jeden Augenblick von vorn an', async () => {
    const l = (await lade())();
    regler.sounds = 0; l.da(); await warte(); expect(gebaut).toBe(0);
    regler.sounds = 70; kaputt = true;
    l.da(); await warte(); const n = gebaut;
    expect(n).toBeGreaterThan(0); expect(l.da()).toBeNull(); await warte(); expect(gebaut).toBe(n);
  });
  it('ein Browser, der das nicht kann, bleibt still', async () => {
    vi.stubGlobal('OfflineAudioContext', undefined);
    const l = (await lade())(); l.da(); await warte(); expect(l.da()).toBeNull();
  });
});
