/** Die Inkursion: Jeder Eintrag der Zeittafel klingt genau einmal, vorwärts in seinem Bild, rückwärts umgedreht und so schnell, wie gedreht wird. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../klang', () => ({ holeEinstellungen: () => ({ sounds: 70, musik: 50 }) }));

import { laenge, zufallAus } from '../../klang/schicht';
import { FLUEGE, PHASE, TAKTE } from '../modelle/planet/verlauf';
import { Inkursionsklang, richte, schliesse, STIMMEN, umgedreht, type Inkursionsbaender, type Zeitrichtung } from './inkursionsklang';
import { ANSAUGEN, EINSAETZE, EINZELN, gezogen, glutstaerke, imNichts, INKURSIONSBAU, INKURSIONSTOENE, mahlstaerke, NAHT, teppichstaerke } from './inkursionstoene';
import { OHR_MITTE } from './richtung';

class Param { value = 1; setTargetAtTime(v: number): void { this.value = v; } setValueAtTime(v: number): void { this.value = v; } cancelScheduledValues(): void {} }
class Knoten {
  gain = new Param(); frequency = new Param(); Q = new Param(); pan = new Param(); playbackRate = new Param(); positionX = new Param(); positionY = new Param(); positionZ = new Param(); type = ''; loop = false; nach: Knoten[] = [];
  buffer: { ton: string; rueck: boolean; duration: number } | null = null; von = 0; ab = 0; bis = Infinity; onended: unknown = null;
  connect(n: Knoten): Knoten { this.nach.push(n); return n; } disconnect(): void { this.nach = []; }
  start(t: number, ab = 0): void { this.von = t; this.ab = ab; } stop(t: number): void { this.bis = Math.min(this.bis, t); }
}
const LANG = new Map<string, Inkursionsbaender[string]>(INKURSIONSTOENE.map((ton) => { const { lang, zurueck } = INKURSIONSBAU[ton]!; return [ton, { vor: { ton, rueck: false, duration: lang } as never, zurueck: zurueck ? { ton, rueck: true, duration: zurueck } as never : null }]; }));
const BAENDER = Object.fromEntries(LANG);
let ktx: { currentTime: number; sampleRate: number }, quellen: Knoten[], regler: Knoten[], klang: Inkursionsklang, platz: number[][], meiste: number;
beforeEach(() => {
  quellen = []; regler = []; platz = []; meiste = 0;
  const neu = (): Knoten => new Knoten(), g = (): Knoten => { const k = neu(); regler.push(k); return k; };
  ktx = { currentTime: 10, sampleRate: 200, createGain: g, createPanner: neu, createBiquadFilter: neu, createConvolver: neu, createStereoPanner: neu, createBufferSource: () => { const k = neu(); quellen.push(k); return k; }, createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }) } as never;
  klang = new Inkursionsklang(ktx as never, neu() as never, () => BAENDER, (...p) => platz.push(p));
});
const ruf = (u: number | null, richtung: Zeitrichtung, dt = 1 / 60, ort?: { x: number; y: number; z: number }): void => { ktx.currentTime += dt; klang.stelle(u, richtung, ort, OHR_MITTE); meiste = Math.max(meiste, klang.stimmen()); };
/** Lässt `u` in `dauer` Sekunden von a nach b laufen und gibt zurück, wann es wo war. */
const laufe = (a: number, b: number, dauer: number, ort?: { x: number; y: number; z: number }): ((u: number) => number) => { const n = Math.round(dauer * 60), t0 = ktx.currentTime; for (let i = 1; i <= n; i += 1) ruf(a + ((b - a) * i) / n, b > a ? 1 : -1, 1 / 60, ort); return (u) => t0 + ((u - a) / (b - a)) * dauer; };
const DAUER = new Set(['glut', 'mahlen', 'teppich', 'tick0', 'tick1', 'anlauf']);
const einzeln = (rueck: boolean): Knoten[] => quellen.filter((q) => q.buffer!.rueck === rueck && !DAUER.has(q.buffer!.ton));
const name = (q: Knoten): string => q.buffer!.ton;
const lautNoch = (): string[] => quellen.filter((q) => q.bis > ktx.currentTime + 0.1 && (q.loop || q.von + q.buffer!.duration > ktx.currentTime + 0.1)).map(name);

describe('Die Zeittafel', () => {
  it('jeder Eintrag hat seinen Ton, am selben `u` und auf derselben Seite wie im Bild; nur die Implosion hat keinen, und die schwachen Treffer klingen zusammen', () => {
    TAKTE.forEach((t, i) => {
      const e = EINSAETZE.filter((x) => x.takt === i), haupt = e.filter((x) => !x.ton.startsWith('flug')), ohne = t.art === 'implosion' || (t.art === 'einschlag' && !EINZELN.has(t.nr!));
      expect(haupt, `${t.art} ${t.u}`).toHaveLength(ohne ? 0 : 1); for (const x of haupt) { expect(x.um).toBe(t.u); expect(x.seite).toBe(t.seite); } expect(e.length - haupt.length).toBe(t.art === 'salve' ? 2 : 0);
    });
    const voll = FLUEGE.filter((f) => f.hell === 1).length; expect(EINSAETZE.filter((e) => e.ton.startsWith('einschlag'))).toHaveLength(voll); expect(voll).toBeGreaterThan(6);
  });
  it('was dem Bild folgt, kommt dort an: der Flug beim Einschlag, der Gesang beim Zufallen, der Druck beim Stoß, der Sog bei der Implosion', () => {
    for (const e of EINSAETZE.filter((x) => x.ton.startsWith('flug'))) { const f = FLUEGE.find((x) => x.start === e.um && Math.abs(x.ende - e.um - e.spanne) < 1e-9)!; expect(f.art).toBe('treffer'); expect(Math.sign(e.nach!)).toBe(Math.sign(f.b[0])); }
    const ende = (ton: string): number => { const e = EINSAETZE.find((x) => x.ton === ton)!; expect(e.folgt).toBe(true); return e.um + e.spanne; };
    expect(ende('portal')).toBeCloseTo(TAKTE.find((t) => t.art === 'zuschlag')!.u, 6); expect(ende('gezeiten')).toBeCloseTo(PHASE.stoss, 9); expect(ende('sog')).toBeCloseTo(PHASE.implosion, 9);
  });
  it('mindestens vier Fassungen je Teil, nie zweimal dieselbe hintereinander, und die Einschläge werden schwerer', () => {
    for (const teil of ['salve', 'flug', 'einschlag', 'abgefangen', 'brocken']) {
      const folge = EINSAETZE.filter((e) => e.ton.startsWith(teil)).map((e) => e.ton); expect(new Set(folge).size, teil).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < folge.length; i += 1) expect(folge[i], `${teil} ${i}`).not.toBe(folge[i - 1]);
    }
    const e = EINSAETZE.filter((x) => x.ton.startsWith('einschlag')), schwer = (x: typeof e): number => x.reduce((s, y) => s + Number(y.ton.slice(9)), 0) / x.length; const n = Math.floor(e.length / 3); expect(schwer(e.slice(-n))).toBeGreaterThan(schwer(e.slice(0, n)) + 1.5);
  });
  it('es gibt jeden Ton, den eine Tafel verlangt, und jeder passt in seinen Puffer', () => {
    for (const e of EINSAETZE) expect(INKURSIONSBAU[e.ton], e.ton).toBeTruthy();
    for (const ton of INKURSIONSTOENE) { const { baue, lang, schleife, zurueck } = INKURSIONSBAU[ton]!; expect(laenge(baue(zufallAus(1))), ton).toBeLessThanOrEqual(lang + (schleife ? NAHT : 0.45)); expect(zurueck).toBeLessThanOrEqual(lang); }
  });
  it('das Glühen und das Mahlen wachsen bis zum Kern; von der Implosion bis zum Ring ist nichts, und danach bleibt ein Rest Glut', () => {
    expect(glutstaerke(0)).toBe(0); for (let u = 0.01; u < PHASE.kern; u += 0.01) { expect(glutstaerke(u + 0.01)).toBeGreaterThanOrEqual(glutstaerke(u)); expect(mahlstaerke(u + 0.01)).toBeGreaterThanOrEqual(mahlstaerke(u)); }
    for (const u of [PHASE.implosion, 0.937]) { expect(imNichts(u)).toBe(true); expect(glutstaerke(u) + mahlstaerke(u) + teppichstaerke(u)).toBe(0); } expect(imNichts(PHASE.ring)).toBe(false); expect(glutstaerke(1)).toBeGreaterThan(0.1); expect(glutstaerke(1)).toBeLessThan(0.25);
    expect(gezogen(0.8)).toBe(1); expect(gezogen(0.925)).toBeGreaterThan(1.8);
  });
  it('der Teppich folgt den schwachen Treffern: nichts davor, nichts mehr beim Stoß, dazwischen dicht', () => {
    expect(teppichstaerke(0.2)).toBe(0); expect(teppichstaerke(PHASE.stoss)).toBe(0); const w = Array.from({ length: 300 }, (_, i) => teppichstaerke(0.3 + i * 0.001)); expect(Math.max(...Array.from({ length: 640 }, (_, i) => teppichstaerke(i / 1000)))).toBeGreaterThan(0.9); expect(w.filter((x) => x > 0.15).length).toBeGreaterThan(220);
  });
});

describe('Die Puffer', () => {
  it('umgedreht ist es derselbe Ton von hinten, und er springt nicht an', () => {
    const d = Float32Array.from({ length: 100 }, (_, i) => i + 1), r = umgedreht(d, 80);
    expect(r).toHaveLength(80); expect(r[0]).toBe(0); expect(r[79]).toBe(1); expect(r[40]).toBe(40);
    const an = umgedreht(new Float32Array(100).fill(1), 80); for (let i = 1; i < 80 * ANSAUGEN; i += 1) expect(an[i]!).toBeGreaterThan(an[i - 1]!);
  });
  it('die Schleife hat keine Naht, jeder Ton seine Spitze und am Ende Stille', () => {
    const d = Float32Array.from({ length: 120 }, (_, i) => Math.sin(i / 9)), s = schliesse(d, 100); expect(s).toHaveLength(100); expect(s[0]).toBeCloseTo(d[100]!, 5);
    const r = richte(Float32Array.from({ length: 4000 }, (_, i) => 3 * Math.sin(i / 9)), 0.5, 0); expect(Math.max(...r)).toBeCloseTo(0.5, 2); expect(r.at(-1)).toBeCloseTo(0, 9);
  });
});

describe('Vorwärts', () => {
  it.each([[10], [25]])('in %i s klingt jeder Eintrag genau einmal, und zwischen Bild und Ton liegen keine 30 ms', (dauer) => {
    const wann = laufe(0, 1, dauer), soll = EINSAETZE.filter((e) => e.nur !== -1), ist = einzeln(false);
    expect(einzeln(true)).toEqual([]); expect(ist.map(name).sort()).toEqual(soll.map((e) => e.ton).sort());
    for (const e of soll) expect(Math.min(...ist.filter((q) => name(q) === e.ton).map((q) => Math.abs(q.von - wann(e.um)))), `${e.ton} ${e.um}`).toBeLessThan(0.03);
  });
  it('vor dem Erstkontakt wird alles leise, mit einem Anlauf 0,35 s davor; zu den großen Schlägen treten Musik und Schritte zurück', () => {
    const wann = laufe(0, 0.9, 11), vor = quellen.filter((q) => name(q) === 'anlauf'); expect(vor).toHaveLength(1); expect(wann(PHASE.stoss) - vor[0]!.von).toBeGreaterThan(0.3); expect(wann(PHASE.stoss) - vor[0]!.von).toBeLessThan(0.38);
    expect(platz).toHaveLength(2); for (const [, musik, rest] of platz) { expect(musik).toBeLessThan(0.3); expect(rest).toBeLessThan(0.5); }
    const kern = quellen.find((q) => name(q) === 'kern')!; expect(Math.abs(kern.von - wann(PHASE.kern))).toBeLessThan(0.03); expect(quellen.find((q) => name(q) === 'beruehrung')!.bis).toBeLessThan(kern.von + 0.2);
  });
  it('mit der Implosion ist in einem Bild alles weg, auch der Hall, und erst der Ring bringt wieder etwas', () => {
    const wann = laufe(0, 0.944, 12.1), weg = wann(PHASE.implosion); expect(lautNoch()).toEqual([]); for (const q of quellen) expect(Math.min(q.bis, q.loop ? Infinity : q.von + q.buffer!.duration), name(q)).toBeLessThan(weg + 0.05);
    const [bett, gross, , raumaus] = regler as [Knoten, Knoten, Knoten, Knoten]; for (const g of [bett, gross, raumaus]) expect(g.gain.value).toBe(0);
    laufe(0.944, 0.95, 0.1); expect(lautNoch()).toEqual(['ring', 'glut']); expect(bett.gain.value).toBe(1); expect(gross.gain.value).toBe(1);
  });
  it('wer erst mittendrin dazukommt, hört nicht alles Vergangene auf einmal', () => { laufe(0.6, 0.61, 0.2); const da = new Set(EINSAETZE.filter((e) => e.um < 0.62 && e.um + e.spanne > 0.59).map((e) => e.ton)); for (const q of einzeln(false)) expect(da.has(name(q)), name(q)).toBe(true); });
  it('mit u = 0 lädt es nur', () => { ruf(0, 0); ruf(0, 1); expect(quellen).toEqual([]); });
});

describe('Zurückgedreht', () => {
  it.each([[4], [12]])('in %i s klingt jeder Eintrag genau einmal umgedreht und hört in seinem Bild auf', (dauer) => {
    laufe(0, 1, 13); quellen.length = 0; const wann = laufe(1, 0, dauer), soll = EINSAETZE.filter((e) => e.spanne > 0), ist = einzeln(true);
    expect(einzeln(false).map(name)).toEqual(['heil']); expect(ist.map(name).sort()).toEqual(soll.map((e) => e.ton).sort());
    // `klinge` blendet über 28 ms aus.
    for (const e of soll) expect(Math.min(...ist.filter((q) => name(q) === e.ton).map((q) => Math.abs(q.bis - 0.028 - wann(e.um)))), `${e.ton} ${e.um}`).toBeLessThan(0.03);
    ktx.currentTime += 1; expect(lautNoch()).toEqual(['heil']);
  });
  it('das Tempo folgt dem Drehen, das Uhrwerk tickt mit, und wer anhält, hört nichts mehr', () => {
    const beim = (dauer: number): [number, number] => { klang.still(0); laufe(0.77, 0.83, 1); quellen.length = 0; const t0 = ktx.currentTime; laufe(0.83, 0.78, 0.05 * dauer); return [quellen.find((q) => name(q) === 'kern')!.playbackRate.value, quellen.filter((q) => name(q).startsWith('tick')).length / (ktx.currentTime - t0)]; };
    const [langsam, t1] = beim(24), [schnell, t2] = beim(8); expect(schnell).toBeGreaterThan(langsam * 2); expect(t2).toBeGreaterThan(t1 * 1.8);
    const q = quellen.find((x) => name(x) === 'kern')!, r = q.nach[0]!; expect(r.gain.value).toBeGreaterThan(0.4); for (let i = 0; i < 60; i += 1) ruf(0.78, 0); expect(r.gain.value).toBeLessThan(0.02);
  });
  it('lässt man los und es läuft wieder vorwärts, klingt es wieder vorwärts', () => { laufe(0, 0.5, 5); laufe(0.5, 0.3, 2); quellen.length = 0; laufe(0.3, 0.5, 2); expect(einzeln(true)).toEqual([]); expect(einzeln(false).length).toBeGreaterThan(8); });
  it('der Akkord am Ende kommt nur, wenn etwas kaputt war, nur einmal, und auch, wenn das letzte Stück bis 0 fehlt', () => {
    const heil = (): number => quellen.filter((q) => name(q) === 'heil').length;
    laufe(0.01, 0, 0.3); expect(heil()).toBe(0); laufe(0, 0.4, 4); laufe(0.4, 0, 3); ruf(0, -1); ruf(null, 0); expect(heil()).toBe(1); expect(quellen.find((q) => name(q) === 'heil')!.bis).toBe(Infinity);
    laufe(0, 0.4, 4); laufe(0.4, 0.03, 3); ruf(null, 0); expect(heil()).toBe(2); laufe(0, 1, 9); ruf(null, 0); expect(heil()).toBe(2); ktx.currentTime += 1; expect(lautNoch().filter((n) => n !== 'heil')).toEqual([]);
  });
});

describe('Im Haus', () => {
  const KASTEN = { x: 57.6, y: 3, z: 52.4 };
  it('hören die anderen weniger davon, leiser und dumpf, und ihre Schritte bleiben', () => {
    laufe(0, 1, 10, KASTEN); const n = einzeln(false).map(name); expect(n.some((x) => x.startsWith('abgefangen'))).toBe(false); expect(n.filter((x) => x.startsWith('salve')).length).toBeLessThan(9); expect(n).toContain('kern'); expect(n).toContain('ring');
    for (const [, , rest] of platz) expect(rest).toBeGreaterThan(0.8);
  });
  // Dazu höchstens die drei Dauertöne und einer, der gerade Platz macht.
  it('nie laufen mehr als die erlaubten zugleich, und ruft niemand mehr, hört alles auf', () => {
    laufe(0, 1, 7); laufe(1, 0, 3); expect(meiste).toBeLessThanOrEqual(STIMMEN + 4); laufe(0, 0.5, 5); ktx.currentTime += 1.2; klang.wache(); ktx.currentTime += 1; expect(lautNoch().filter((x) => x !== 'heil')).toEqual([]);
  });
});
