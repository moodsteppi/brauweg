import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const regler = vi.hoisted(() => ({ sounds: 70, musik: 50 }));
vi.mock('../../../klang', () => ({ holeEinstellungen: () => regler }));

import { TONSPUR } from './aufnahmen';

const RATE = 32000;
let knacksBei: number = TONSPUR.marke, laenge: number = TONSPUR.dauer, spaeter: (() => void) | null = null;
const holen = vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }));
class Entpacker {
  decodeAudioData(_: ArrayBuffer, gut: (p: unknown) => void): void {
    const werte = new Float32Array(RATE);
    werte[Math.round(knacksBei * RATE)] = 0.9;
    const fertig = (): void => gut({ getChannelData: () => werte, sampleRate: RATE, duration: laenge });
    if (spaeter) spaeter = fertig; else fertig();
  }
}
const warte = async (): Promise<void> => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
/** Frisch, denn das Modul merkt sich die Spur. */
const lade = async () => { vi.resetModules(); return (await import('./spur')).leiheSpur; };

beforeEach(() => {
  vi.useFakeTimers();
  regler.sounds = 70; knacksBei = TONSPUR.marke; laenge = TONSPUR.dauer; spaeter = null;
  holen.mockClear();
  vi.stubGlobal('fetch', holen);
  vi.stubGlobal('OfflineAudioContext', Entpacker);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Tonspur laden', () => {
  it('kommt einmal für alle und geht mit dem Letzten, der sie braucht', async () => {
    knacksBei += 0.025;
    const leihe = await lade(), a = leihe(), b = leihe();
    expect(a.da()).toBeNull();
    await warte();
    expect(a.da()!.versatz).toBeCloseTo(0.025, 4);
    expect(b.da()).toBe(a.da());
    a.zurueck(); a.zurueck();
    expect(b.da()).not.toBeNull();
    expect(holen).toHaveBeenCalledOnce();
    b.zurueck();
    const c = leihe();
    expect(c.da()).toBeNull();
    c.zurueck();
  });
  it('kommt sie erst, wenn niemand mehr da ist, bleibt nichts liegen', async () => {
    spaeter = () => undefined;
    const leihe = await lade(), a = leihe();
    await warte();
    a.zurueck(); spaeter(); await warte();
    spaeter = null; holen.mockReturnValueOnce(new Promise(() => undefined) as never);
    expect(leihe().da()).toBeNull();
  });
  it.each([
    ['offline', () => holen.mockRejectedValueOnce(new TypeError('offline'))],
    ['nicht gefunden', () => holen.mockResolvedValueOnce({ ok: false, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) })],
    ['eine andere Datei', () => { laenge = 3; }],
    ['ein Browser ohne Entpacker', () => { vi.stubGlobal('OfflineAudioContext', undefined); }],
  ])('%s: kein Fehler, keine Spur, und erst nach einer Pause ein neuer Versuch', async (_, stelle) => {
    stelle();
    const leihe = await lade(), a = leihe();
    await warte();
    const n = holen.mock.calls.length;
    expect(a.da()).toBeNull();
    await warte();
    expect(holen.mock.calls.length).toBe(n);
    laenge = TONSPUR.dauer; vi.stubGlobal('OfflineAudioContext', Entpacker);
    vi.advanceTimersByTime(31_000);
    a.da(); await warte();
    expect(a.da()).not.toBeNull();
    a.zurueck();
  });
  it('wer die Töne aus hat, lädt nichts; dreht er sie auf, kommt sie nach', async () => {
    regler.sounds = 0;
    const leihe = await lade(), a = leihe();
    await warte();
    expect(holen).not.toHaveBeenCalled();
    regler.sounds = 50; a.da(); await warte();
    expect(a.da()).not.toBeNull();
    a.zurueck();
  });
});
