/**
 * Die Klasse im Betrieb, an einem kleinen Nachbau von WebAudio (jsdom hat keins). Geprüft wird, was beim
 * Spielen schiefgehen kann: Ton trotz Regler 0, ein Kontext vor der ersten Berührung, zu viele Stimmen, ein vergessener Kontext nach dem Verlassen, Musik des Hubs, die nicht zurückkommt.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const regler = { sounds: 70, musik: 50 };
const hoerer = new Set<() => void>();
const musikAn = vi.fn();
vi.mock('../../klang', () => ({
  holeEinstellungen: () => regler,
  abonniere: (f: () => void) => { hoerer.add(f); return () => hoerer.delete(f); },
  musikAn: (an: boolean) => musikAn(an),
}));

import { SchuhkartonKlang } from './index';
import type { Pult } from './pult';
import { perk } from './schicht';

class Param {
  value = 1;
  setTargetAtTime(v: number): void { this.value = v; }
  setValueAtTime(v: number): void { this.value = v; }
  linearRampToValueAtTime(): void {}
  exponentialRampToValueAtTime(v: number): void {
    if (v <= 0) throw new RangeError('Exponentielle Rampe auf 0');
  }
  cancelScheduledValues(): void {}
}
class Knoten {
  gain = new Param(); frequency = new Param(); Q = new Param(); pan = new Param();
  threshold = new Param(); knee = new Param(); ratio = new Param(); attack = new Param(); release = new Param();
  type = ''; buffer: unknown = null; loop = false; curve: unknown = null; onended: unknown = null;
  von = Infinity; bis = Infinity;
  connect<T>(n: T): T { return n; }
  disconnect(): void {}
  start(t: number): void { this.von = t; }
  stop(t: number): void { this.bis = t; }
}
let kontexte: Nachbau[] = [];
let weckenErlaubt = true;
class Nachbau {
  state = 'suspended'; currentTime = 0; sampleRate = 8000; destination = new Knoten();
  quellen: Knoten[] = []; regler: Knoten[] = []; schwenker: Knoten[] = [];
  constructor() { kontexte.push(this); }
  resume = vi.fn(async () => { if (weckenErlaubt && this.state !== 'closed') this.state = 'running'; });
  suspend = vi.fn(async () => { this.state = 'suspended'; });
  close = vi.fn(async () => { this.state = 'closed'; });
  createGain(): Knoten { const k = new Knoten(); this.regler.push(k); return k; }
  createStereoPanner(): Knoten { const k = new Knoten(); this.schwenker.push(k); return k; }
  createBiquadFilter(): Knoten { return new Knoten(); }
  createConvolver(): Knoten { return new Knoten(); }
  createDynamicsCompressor(): Knoten { return new Knoten(); }
  createWaveShaper(): Knoten { return new Knoten(); }
  createOscillator(): Knoten { const k = new Knoten(); this.quellen.push(k); return k; }
  createBufferSource(): Knoten { return this.createOscillator(); }
  createBuffer(_k: number, n: number): unknown { const d = new Float32Array(n); return { getChannelData: () => d }; }
}

let klang: SchuhkartonKlang;
let pult: Pult | null = null;
const ktx = (): Nachbau => kontexte.at(-1)!;
/** Starten und das Wecken abwarten. */
async function los(): Promise<void> { klang.start(); await Promise.resolve(); await Promise.resolve(); }
function drehe(sounds: number, musik: number): void { Object.assign(regler, { sounds, musik }); for (const h of hoerer) h(); }
/** Ein Ton aus zwei Quellen, eine Sekunde lang. */
const ton = (wichtig: number): boolean =>
  pult!.spiele([perk('sine', 200, 200, 1, 1), perk('sine', 300, 300, 1, 1)], { gruppe: 'ereignis', ziel: pult!.toene, um: 0, laut: 1, wichtig }) !== null;

beforeEach(() => {
  vi.stubGlobal('AudioContext', Nachbau);
  kontexte = []; weckenErlaubt = true; hoerer.clear(); musikAn.mockClear();
  Object.assign(regler, { sounds: 70, musik: 50 });
  klang = new SchuhkartonKlang({ zufall: 1 });
  klang.beiPult((p) => { pult = p; return () => { pult = null; }; });
});
afterEach(() => { klang.entsorgen(); vi.unstubAllGlobals(); });

describe('Start und Regler der Plattform', () => {
  it('vor start() entsteht nichts, und Entsorgen schadet nicht', () => {
    klang.entsorgen();
    expect(kontexte).toHaveLength(0);
    expect(musikAn).not.toHaveBeenCalled();
  });

  it('beide Regler auf 0: kein AudioContext; Hochdrehen baut ihn', async () => {
    Object.assign(regler, { sounds: 0, musik: 0 });
    await los();
    expect(kontexte).toHaveLength(0);
    drehe(50, 0);
    expect(kontexte).toHaveLength(1);
  });

  it('start() mehrfach baut nur einen Kontext und schweigt die Musik des Hubs einmal', async () => {
    await los(); await los();
    expect(kontexte).toHaveLength(1);
    expect(musikAn.mock.calls).toEqual([[false]]);
  });

  it('zieht die Regler quadratisch und sofort nach', async () => {
    await los();
    const [, toene, musik] = ktx().regler;
    expect([toene!.gain.value, musik!.gain.value]).toEqual([0.7 * 0.7, 0.25]);
    drehe(100, 10);
    expect(toene!.gain.value).toBe(1);
    expect(musik!.gain.value).toBeCloseTo(0.01);
  });

  it('einen angehaltenen Kontext weckt die nächste Berührung', async () => {
    weckenErlaubt = false;
    await los();
    expect(ktx().state).toBe('suspended');
    weckenErlaubt = true;
    window.dispatchEvent(new Event('pointerdown'));
    await Promise.resolve();
    expect(ktx().state).toBe('running');
  });
});

describe('Entsorgen', () => {
  it('schließt den Kontext, gibt dem Hub die Musik zurück und horcht nicht weiter', async () => {
    await los();
    klang.entsorgen();
    expect(ktx().close).toHaveBeenCalledOnce();
    expect(musikAn).toHaveBeenLastCalledWith(true);
    expect(hoerer.size).toBe(0);
    window.dispatchEvent(new Event('pointerdown'));
    expect(kontexte).toHaveLength(1);
  });

  it('darf danach neu beginnen (StrictMode)', async () => {
    await los(); klang.entsorgen(); await los();
    expect(kontexte).toHaveLength(2);
    expect(ktx().state).toBe('running');
  });
});

describe('Pult verleihen', () => {
  it('kommt mit dem Pult, geht vor dem Schließen des Kontexts und kommt beim nächsten wieder', async () => {
    const auf: string[] = [];
    const ab = klang.beiPult((p) => { auf.push('auf'); return () => { auf.push(`ab ${p.ktx.state}`); }; });
    expect(auf).toEqual([]);
    await los();
    expect(auf).toEqual(['auf']);
    klang.entsorgen();
    expect(auf).toEqual(['auf', 'ab running']);
    await los();
    ab(); ab();
    expect(auf).toEqual(['auf', 'ab running', 'auf', 'ab running']);
    klang.entsorgen();
    expect(auf).toHaveLength(4);
    // Wer erst später fragt, bekommt das laufende Pult sofort.
    await los();
    klang.beiPult(() => { auf.push('spät'); return () => undefined; });
    expect(auf.at(-1)).toBe('spät');
  });
});

describe('Stimmen am Pult', () => {
  it('nie mehr als zehn Quellen neben der Musik; Wichtiges verdrängt Unwichtiges, nie umgekehrt', async () => {
    await los();
    for (let i = 0; i < 5; i += 1) expect(ton(1)).toBe(true);
    expect(ton(0)).toBe(false);
    expect(pult!.verdraengt).toBe(0);
    // Bei gleichem Rang weicht das Älteste.
    expect(ton(1)).toBe(true);
    expect(ton(4)).toBe(true);
    expect(pult!.verdraengt).toBe(2);
    expect(pult!.belegt()).toBeLessThanOrEqual(10);
  });
});
