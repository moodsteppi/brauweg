/** Das Tanzlied laden: wer es braucht, bekommt es, genau auf Länge. Das Verleihen selbst prüft spur.test.ts. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const regler = vi.hoisted(() => ({ sounds: 70, musik: 50 }));
vi.mock('../../../klang', () => ({ holeEinstellungen: () => regler }));

import { LIEDDATEI } from './tanzlied';

const { werte: N, rand: RAND, rate: RATE, pfad: PFAD } = LIEDDATEI;
let vorlauf = 0, laenge = 0;
const holen = vi.fn((_: string) => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }));
/** Die Datei als Zahlen: Jeder Wert sagt, wo in der Schleife er steht. Davor so viel Stille, wie der Browser stehen lässt. */
class Entpacker {
  constructor(_k: number, _n: number, private rate: number) {}
  decodeAudioData(_: ArrayBuffer, gut: (p: unknown) => void): void {
    const d = Float32Array.from({ length: laenge + vorlauf }, (_, i) => (i < vorlauf ? 0 : 1 + ((i - vorlauf - RAND + N) % N)));
    gut({ getChannelData: () => d, sampleRate: this.rate, length: d.length, duration: d.length / this.rate });
  }
}
const warte = async (): Promise<void> => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
/** Frisch, denn das Modul merkt sich das Lied. */
const lade = async () => { vi.resetModules(); return (await import('./tanzklang')).leiheLied; };

beforeEach(() => { vorlauf = 0; laenge = N + 2 * RAND; regler.sounds = 70; holen.mockClear(); vi.stubGlobal('fetch', holen); vi.stubGlobal('OfflineAudioContext', Entpacker); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('Tanzlied laden', () => {
  it('erst, wenn jemand fragt, und nur einmal für alle', async () => {
    const leihe = await lade(), a = leihe(), b = leihe();
    await warte(); expect(holen).not.toHaveBeenCalled();
    expect(a.da()).toBeNull(); expect(b.da()).toBeNull();
    await warte();
    expect(a.da()).not.toBeNull(); expect(b.da()).toBe(a.da());
    expect(holen.mock.calls).toEqual([[PFAD]]);
  });
  it.each([0, 1105, 2257])('lässt der Browser %i Werte Vorlauf stehen, schließt sich der Kreis trotzdem', async (n) => {
    vorlauf = n;
    const l = (await lade())(); l.da(); await warte();
    const { puffer, versatz } = l.da()!, d = puffer.getChannelData(0);
    expect(versatz).toBe(0); expect(puffer.sampleRate).toBe(RATE);
    let spruenge = 0;
    for (let i = 0; i < N; i += 1) if (d[(i + 1) % N]! !== (d[i]! % N) + 1) spruenge += 1;
    expect(spruenge).toBe(0);
    // So viel später setzt es ein: ein paar Hundertstel.
    expect((N - d[0]! + 1) % N).toBe(n);
  });
  it('eine andere Datei, ein Browser, der das nicht kann, oder kein Ton: Man tanzt still', async () => {
    laenge = N;
    const a = (await lade())(); a.da(); await warte(); expect(a.da()).toBeNull();
    vi.stubGlobal('OfflineAudioContext', undefined);
    const b = (await lade())(); b.da(); await warte(); expect(b.da()).toBeNull();
    holen.mockClear(); regler.sounds = 0;
    const c = (await lade())(); c.da(); await warte(); expect(holen).not.toHaveBeenCalled();
  });
});
