/**
 * Die Klasse im Betrieb, an einem kleinen Nachbau von WebAudio (jsdom hat keins). Geprüft wird, was beim
 * Spielen schiefgehen kann: Ton trotz Regler 0, ein Kontext vor der ersten Berührung, zu viele Stimmen,
 * ein vergessener Kontext nach dem Verlassen, Musik des Hubs, die nicht zurückkommt.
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

import { EREIGNISSE, SchuhkartonKlang, STIMMUNGEN, type Ereignisname } from './index';
import { gleichzeitig } from './schicht';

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
const ktx = (): Nachbau => kontexte.at(-1)!;
/** Starten und das Wecken abwarten. */
async function los(): Promise<void> { klang.start(); await Promise.resolve(); await Promise.resolve(); }
function drehe(sounds: number, musik: number): void { Object.assign(regler, { sounds, musik }); for (const h of hoerer) h(); }
function laufe(sekunden: number): void {
  for (let i = 0; i < sekunden * 20; i += 1) { ktx().currentTime += 0.05; klang.takt(); }
}
const zugleich = (): number => gleichzeitig(ktx().quellen.filter((q) => q.bis > q.von));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('AudioContext', Nachbau);
  kontexte = []; weckenErlaubt = true; hoerer.clear(); musikAn.mockClear();
  Object.assign(regler, { sounds: 70, musik: 50 });
  klang = new SchuhkartonKlang({ zufall: 1 });
});
afterEach(() => { klang.entsorgen(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Start und Regler der Plattform', () => {
  it('vor start() entsteht nichts, und kein Aufruf wirft', () => {
    klang.ereignis('schritt'); klang.phase('tag'); klang.stimme('froh'); klang.blickNah(1); klang.stumm(true); klang.laut(0.5); klang.ort(3); klang.takt(); klang.entsorgen();
    expect(kontexte).toHaveLength(0);
    expect(musikAn).not.toHaveBeenCalled();
  });

  it('beide Regler auf 0: kein AudioContext; Hochdrehen baut ihn', async () => {
    Object.assign(regler, { sounds: 0, musik: 0 });
    await los();
    klang.ereignis('wecker');
    expect(kontexte).toHaveLength(0);
    drehe(50, 0);
    expect(kontexte).toHaveLength(1);
  });

  it('start() mehrfach baut nur einen Kontext und schweigt die Musik des Hubs einmal', async () => {
    await los(); await los();
    expect(kontexte).toHaveLength(1);
    expect(musikAn.mock.calls).toEqual([[false]]);
  });

  it('Töne auf 0: Ereignis, Stimme und Herz schweigen, die Musik spielt', async () => {
    regler.sounds = 0;
    await los();
    klang.ereignis('wecker'); klang.stimme('froh'); klang.blickNah(1);
    laufe(1);
    expect(ktx().quellen).toHaveLength(0);
    klang.phase('tag'); laufe(1);
    expect(ktx().quellen.length).toBeGreaterThan(0);
  });

  it('Musik auf 0: keine Note, Ereignisse klingen', async () => {
    regler.musik = 0;
    await los();
    klang.phase('flucht'); laufe(2);
    expect(ktx().quellen).toHaveLength(0);
    klang.ereignis('ball');
    expect(ktx().quellen.length).toBeGreaterThan(0);
  });

  it('zieht die Regler quadratisch und sofort nach', async () => {
    await los();
    const [haupt, toene, musik] = ktx().regler;
    expect([toene!.gain.value, musik!.gain.value]).toEqual([0.7 * 0.7, 0.25]);
    drehe(100, 10); klang.laut(0.5);
    expect(toene!.gain.value).toBe(1);
    expect(musik!.gain.value).toBeCloseTo(0.01);
    expect(haupt!.gain.value).toBe(0.25);
  });

  it('stumm schweigt und kommt wieder', async () => {
    await los();
    klang.stumm(true); klang.ereignis('wecker');
    expect(ktx().quellen).toHaveLength(0);
    klang.stumm(false); klang.ereignis('wecker');
    expect(ktx().quellen.length).toBeGreaterThan(0);
  });

  it('ein angehaltener Kontext sammelt nichts an; die nächste Berührung weckt ihn', async () => {
    weckenErlaubt = false;
    await los();
    for (let i = 0; i < 5; i += 1) klang.ereignis('schritt');
    expect(ktx().quellen).toHaveLength(0);
    weckenErlaubt = true;
    window.dispatchEvent(new Event('pointerdown'));
    await Promise.resolve();
    klang.ereignis('schritt');
    expect(ktx().quellen.length).toBeGreaterThan(0);
  });
});

describe('Entsorgen', () => {
  it('schließt den Kontext, gibt dem Hub die Musik zurück und lässt nichts laufen', async () => {
    await los();
    klang.phase('tag');
    klang.entsorgen();
    expect(ktx().close).toHaveBeenCalledOnce();
    expect(musikAn).toHaveBeenLastCalledWith(true);
    expect(hoerer.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    window.dispatchEvent(new Event('pointerdown'));
    expect(kontexte).toHaveLength(1);
  });

  it('darf danach neu beginnen (StrictMode) und spielt die gewünschte Phase weiter', async () => {
    await los(); klang.phase('nacht'); klang.entsorgen(); await los();
    laufe(1);
    expect(kontexte).toHaveLength(2);
    expect(klang.stand().wechsel.map((w) => w.name)).toEqual(['nacht']);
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
  it('die alte Musik schweigt, solange niemand eine Phase nennt', async () => {
    klang.beiPult(() => () => undefined);
    await los(); laufe(3);
    expect(ktx().quellen).toHaveLength(0);
  });
});

describe('Ereignisse und Stimmen', () => {
  it('jedes Ereignis und jede Stimmung macht Ton', async () => {
    await los();
    for (const e of EREIGNISSE) { const n = ktx().quellen.length; klang.ereignis(e); expect(ktx().quellen.length, e).toBeGreaterThan(n); ktx().currentTime += 5; }
    for (const s of STIMMUNGEN) { const n = ktx().quellen.length; klang.stimme(s); expect(ktx().quellen.length, s).toBeGreaterThan(n); ktx().currentTime += 5; }
  });

  it('Unbekanntes und kaputte Zahlen werfen nicht', async () => {
    await los();
    klang.ereignis('gibtsnicht' as Ereignisname); klang.stimme('gibtsnicht');
    expect(ktx().quellen).toHaveLength(0);
    klang.ereignis('ball', { x: NaN, laut: NaN }); klang.laut(NaN); klang.blickNah(NaN); klang.ort(NaN); klang.takt();
  });

  it('Lärm kommt aus seiner Richtung, Zeichen aus der Mitte', async () => {
    await los();
    klang.ort(9);
    klang.ereignis('ball', { x: 2 }); klang.ereignis('becher', { x: 16 }); klang.ereignis('fund', { x: 2 });
    expect(ktx().schwenker.map((s) => Math.sign(s.pan.value))).toEqual([-1, 1]);
  });

  it('Dauermeldungen stapeln sich nicht', async () => {
    await los();
    klang.ereignis('ziehen_holz'); const n = ktx().quellen.length;
    klang.ereignis('ziehen_holz');
    expect(ktx().quellen).toHaveLength(n);
  });

  it('nie mehr als 16 Quellen, auch wenn alles auf einmal kommt, und keine Note fällt aus', async () => {
    await los();
    klang.phase('flucht'); klang.blickNah(1);
    for (let i = 0; i < 300; i += 1) {
      ktx().currentTime += 0.04; klang.takt();
      klang.ereignis(EREIGNISSE[(i * 7) % EREIGNISSE.length]!);
      if (i % 25 === 0) klang.stimme(STIMMUNGEN[(i / 25) % STIMMUNGEN.length]!);
    }
    expect(zugleich()).toBeGreaterThan(8);
    expect(zugleich()).toBeLessThanOrEqual(16);
    expect(klang.stand().verworfeneNoten).toBe(0);
  });

  it('Wichtiges verdrängt Unwichtiges, nie umgekehrt', async () => {
    await los();
    const alle: Ereignisname[] = ['schritt', 'schleichen', 'ziehen_teppich', 'decke', 'zappeln', 'absetzen', 'kiste_zu'];
    for (const e of alle) klang.ereignis(e);
    const vorher = klang.stand().verdraengt;
    klang.ereignis('wecker'); klang.ereignis('brett_loest'); klang.ereignis('kippen');
    expect(klang.stand().verdraengt).toBeGreaterThan(vorher);
    const n = ktx().quellen.length;
    klang.ereignis('schritt');
    expect(ktx().quellen).toHaveLength(n);
  });
});

describe('Musik und Herz', () => {
  it('wechselt am Taktanfang, zur Flucht schon auf dem nächsten Schlag', async () => {
    await los();
    klang.phase('tag'); laufe(3.1);
    klang.phase('nacht'); laufe(4);
    klang.phase('flucht'); laufe(2);
    const w = klang.stand().wechsel;
    expect(w.map((x) => x.name)).toEqual(['tag', 'nacht', 'flucht']);
    const takte = ((w[1]!.um - w[0]!.um) * 104) / 60 / 4;
    expect(takte).toBeCloseTo(Math.round(takte), 6);
    const schlaege = ((w[2]!.um - w[1]!.um) * 60) / 60;
    expect(schlaege).toBeCloseTo(Math.round(schlaege), 6);
    expect(schlaege).toBeLessThan(5.5);
  });

  it('dieselbe Phase noch einmal beginnt nicht von vorn; ein zurückgenommener Wunsch gilt nicht', async () => {
    await los();
    klang.phase('tag'); laufe(1); klang.phase('tag'); klang.phase('nacht'); klang.phase('tag'); laufe(6);
    expect(klang.stand().wechsel).toHaveLength(1);
  });

  it('nach einem Hänger von 20 s prasseln die verpassten Noten nicht nach', async () => {
    await los();
    klang.phase('flucht'); laufe(1);
    const n = ktx().quellen.length;
    ktx().currentTime += 20; klang.takt();
    expect(ktx().quellen.length - n).toBeLessThan(12);
  });

  it('das Herz klopft erst in der Nähe, und schneller, je näher', async () => {
    await los();
    const schlaege = (nah: number): number => { klang.blickNah(nah); laufe(4); const n = ktx().quellen.length; laufe(10); return ktx().quellen.length - n; };
    expect(schlaege(0)).toBe(0);
    const fern = schlaege(0.3);
    expect(fern).toBeGreaterThan(0);
    expect(schlaege(1)).toBeGreaterThan(fern * 1.3);
    klang.blickNah(0); laufe(8);
    const n = ktx().quellen.length; laufe(5);
    expect(ktx().quellen).toHaveLength(n);
  });
});
