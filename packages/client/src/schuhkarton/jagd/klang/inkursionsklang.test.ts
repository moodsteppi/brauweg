/** Die Inkursion: Jeder Eintrag der beiden Zeittafeln klingt genau einmal, vorwärts in seinem Bild, rückwärts umgedreht und so schnell, wie gedreht wird. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../klang', () => ({ holeEinstellungen: () => ({ sounds: 70, musik: 50 }) }));

import { laenge, zufallAus } from '../../klang/schicht';
import { TONLISTE } from '../modelle/planet/bodenblick-takt';
import { BERUEHRUNG, KERN, TAKTE } from '../modelle/planet/inkursion';
import { Inkursionsklang, richte, schliesse, STIMMEN, umgedreht, type Inkursionsbaender, type Zeitrichtung } from './inkursionsklang';
import { ANSAUGEN, EINSAETZE, EINSAETZE_UNTEN, glutstaerke, INKURSIONSBAU, INKURSIONSTOENE, NAHT } from './inkursionstoene';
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
const ruf = (u: number | null, richtung: Zeitrichtung, dt = 1 / 60, ort?: { x: number; y: number; z: number }, unten: number | null = null): void => { ktx.currentTime += dt; klang.stelle(u, richtung, ort, OHR_MITTE, unten); meiste = Math.max(meiste, klang.stimmen()); };
/** Lässt `u` in `dauer` Sekunden von a nach b laufen und gibt zurück, wann es wo war. */
const laufe = (a: number, b: number, dauer: number, ort?: { x: number; y: number; z: number }): ((u: number) => number) => { const n = Math.round(dauer * 60), t0 = ktx.currentTime; for (let i = 1; i <= n; i += 1) ruf(a + ((b - a) * i) / n, b > a ? 1 : -1, 1 / 60, ort); return (u) => t0 + ((u - a) / (b - a)) * dauer; };
const DAUER = new Set(['glut', 'mahlen', 'regen', 'tick0', 'tick1', 'sog']);
const einzeln = (rueck: boolean): Knoten[] => quellen.filter((q) => q.buffer!.rueck === rueck && !DAUER.has(q.buffer!.ton));
const name = (q: Knoten): string => q.buffer!.ton;
const lautNoch = (): string[] => quellen.filter((q) => q.bis > ktx.currentTime + 0.1 && (q.loop || q.von + q.buffer!.duration > ktx.currentTime + 0.1)).map(name);

describe('Die Zeittafel', () => {
  it('jeder Eintrag hat seinen Ton, am selben `u` und auf derselben Seite wie im Bild; die Rakete dazu noch ihren Flug, der genau beim Einschlag ankommt', () => {
    TAKTE.forEach((t, i) => {
      const e = EINSAETZE.filter((x) => x.takt === i); expect(e.filter((x) => !x.folgt), `${t.art} ${t.u}`).toHaveLength(1); for (const x of e) { expect(x.um).toBe(t.u); expect(x.seite).toBe(t.seite); }
      if (t.art !== 'start') { expect(e).toHaveLength(1); return; }
      const ziel = TAKTE.find((x) => x.art === 'einschlag' && x.nr === t.nr)!, flug = e.find((x) => x.folgt)!; expect(flug.um + flug.spanne).toBeCloseTo(ziel.u, 9); expect(flug.nach).toBe(ziel.seite);
    });
    TONLISTE.forEach((t, i) => { const e = EINSAETZE_UNTEN.filter((x) => x.takt === i); expect(e).toHaveLength(1); expect(e[0]).toMatchObject({ um: t.t, seite: t.seite }); });
  });
  it('mindestens vier Fassungen je Teil, nie zweimal dieselbe hintereinander, und die Einschläge werden schwerer', () => {
    for (const teil of ['start', 'flug', 'einschlag', 'brocken']) {
      const folge = EINSAETZE.filter((e) => e.ton.startsWith(teil)).map((e) => e.ton); expect(new Set(folge).size, teil).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < folge.length; i += 1) expect(folge[i], `${teil} ${i}`).not.toBe(folge[i - 1]);
    }
    const e = EINSAETZE.filter((x) => x.ton.startsWith('einschlag')), schwer = (x: typeof e): number => x.reduce((s, y) => s + Number(y.ton.slice(9)), 0) / x.length; expect(schwer(e.slice(-5))).toBeGreaterThan(schwer(e.slice(0, 5)) + 2); expect(e.at(-1)!.laut).toBeGreaterThan(e[0]!.laut);
  });
  it('es gibt jeden Ton, den eine Tafel verlangt, und jeder passt in seinen Puffer', () => {
    for (const e of [...EINSAETZE, ...EINSAETZE_UNTEN]) expect(INKURSIONSBAU[e.ton], e.ton).toBeTruthy();
    for (const ton of INKURSIONSTOENE) { const { baue, lang, schleife, zurueck } = INKURSIONSBAU[ton]!; expect(laenge(baue(zufallAus(1))), ton).toBeLessThanOrEqual(lang + (schleife ? NAHT : 0.45)); expect(zurueck).toBeLessThanOrEqual(lang); }
  });
  it('das Glühen wächst bis zum Zusammenstoß und hört nicht auf, solange nichts heil ist', () => {
    expect(glutstaerke(0)).toBe(0); for (let u = 0.01; u < 0.85; u += 0.01) expect(glutstaerke(u + 0.01)).toBeGreaterThanOrEqual(glutstaerke(u)); expect(glutstaerke(1)).toBeGreaterThan(0.3);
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
  it('vor dem Erstkontakt wird alles leise, mit einem Sog 0,35 s davor; zum Schlag treten Musik und Schritte zurück', () => {
    const wann = laufe(0, 0.95, 9.5), sog = quellen.filter((q) => name(q) === 'sog'); expect(sog).toHaveLength(1); expect(wann(BERUEHRUNG) - sog[0]!.von).toBeGreaterThan(0.3); expect(wann(BERUEHRUNG) - sog[0]!.von).toBeLessThan(0.38);
    expect(platz).toHaveLength(2); for (const [, musik, rest] of platz) { expect(musik).toBeLessThan(0.3); expect(rest).toBeLessThan(0.5); }
    // Mit dem Kern ist alles andere vorbei, außer dem, was danach erst anfängt.
    const kern = quellen.find((q) => name(q) === 'kern')!; expect(Math.abs(kern.von - wann(KERN))).toBeLessThan(0.03); expect(quellen.find((q) => name(q) === 'beruehrung')!.bis).toBeLessThan(kern.von + 0.2);
  });
  it('wer erst mittendrin dazukommt, hört nicht alles Vergangene auf einmal', () => { laufe(0.6, 0.61, 0.2); const da = new Set(EINSAETZE.filter((e) => e.um > 0.5 && e.um < 0.62).map((e) => e.ton)); for (const q of einzeln(false)) expect(da.has(name(q)), name(q)).toBe(true); });
  it('mit u = 0 lädt es nur', () => { ruf(0, 0); ruf(0, 1); expect(quellen).toEqual([]); });
  it('im Bodenblick gilt die andere Tafel, und Regen und Wind gibt es nur dort', () => {
    laufe(0, 0.26, 2.5); const vorher = quellen.length, t0 = ktx.currentTime; for (let i = 1; i <= 240; i += 1) ruf(0.26 + (0.34 * i) / 240, 1, 1 / 60, undefined, i / 240);
    const ist = quellen.slice(vorher).filter((q) => !DAUER.has(name(q))); expect(ist.map(name)).toEqual(EINSAETZE_UNTEN.map((e) => e.ton)); EINSAETZE_UNTEN.forEach((e, i) => expect(Math.abs(ist[i]!.von - t0 - e.um * 4), e.ton).toBeLessThan(0.03));
    expect(lautNoch()).toContain('regen'); ruf(0.6, 1); ktx.currentTime += 1; expect(lautNoch()).not.toContain('regen');
  });
});

describe('Zurückgedreht', () => {
  it.each([[4], [12]])('in %i s klingt jeder Eintrag genau einmal umgedreht und hört in seinem Bild auf', (dauer) => {
    laufe(0, 1, 10); quellen.length = 0; const wann = laufe(1, 0, dauer), soll = EINSAETZE.filter((e) => e.spanne > 0), ist = einzeln(true);
    expect(einzeln(false).map(name)).toEqual(['heil']); expect(ist.map(name).sort()).toEqual(soll.map((e) => e.ton).sort());
    // `klinge` blendet über 28 ms aus.
    for (const e of soll) expect(Math.min(...ist.filter((q) => name(q) === e.ton).map((q) => Math.abs(q.bis - 0.028 - wann(e.um)))), `${e.ton} ${e.um}`).toBeLessThan(0.03);
    ktx.currentTime += 1; expect(lautNoch()).toEqual(['heil']);
  });
  it('das Tempo folgt dem Drehen, das Uhrwerk tickt mit, und wer anhält, hört nichts mehr', () => {
    const beim = (dauer: number): [number, number] => { klang.still(0); laufe(0.9, 0.995, 1); quellen.length = 0; const t0 = ktx.currentTime; laufe(0.995, 0.93, 0.065 * dauer); return [quellen.find((q) => name(q) === 'kern')!.playbackRate.value, quellen.filter((q) => name(q).startsWith('tick')).length / (ktx.currentTime - t0)]; };
    const [langsam, t1] = beim(24), [schnell, t2] = beim(8); expect(schnell).toBeGreaterThan(langsam * 2); expect(t2).toBeGreaterThan(t1 * 1.8);
    const q = quellen.find((x) => name(x) === 'kern')!, r = q.nach[0]!; expect(r.gain.value).toBeGreaterThan(0.4); for (let i = 0; i < 60; i += 1) ruf(0.93, 0); expect(r.gain.value).toBeLessThan(0.02);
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
    laufe(0, 1, 10, KASTEN); const n = einzeln(false).map(name); expect(n.some((x) => x.startsWith('blitz'))).toBe(false); expect(n.filter((x) => x.startsWith('start')).length).toBeLessThan(9); expect(n).toContain('kern'); expect(n.filter((x) => x.startsWith('einschlag'))).toHaveLength(16);
    for (const [, , rest] of platz) expect(rest).toBeGreaterThan(0.8);
  });
  // Dazu höchstens die zwei Dauertöne und einer, der gerade Platz macht.
  it('nie laufen mehr als die erlaubten zugleich, und ruft niemand mehr, hört alles auf', () => {
    laufe(0, 1, 7); laufe(1, 0, 3); expect(meiste).toBeLessThanOrEqual(STIMMEN + 3); laufe(0, 0.5, 5); ktx.currentTime += 1.2; klang.wache(); ktx.currentTime += 1; expect(lautNoch().filter((x) => x !== 'heil')).toEqual([]);
  });
});
