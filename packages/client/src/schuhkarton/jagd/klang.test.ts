/**
 * `klangJagd` im Betrieb, an einem kleinen Nachbau von WebAudio (jsdom hat keins): Vorfahrt des Anlaufs, Richtung,
 * Musik im Takt, und dass nach dem Entsorgen nichts weiterläuft.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const regler = { sounds: 70, musik: 50 };
vi.mock('../../klang', () => ({ holeEinstellungen: () => regler }));

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { TANZWEITE } from '@brauweg/schuhkarton-kern/jagd/tanz';
import type { DurchgangArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { Pult, type Spur } from '../klang/pult';
import { gleichzeitig, versetzt, zufallAus } from '../klang/schicht';
import { Jagdklang, type JagdLage, type Ohr } from './klang';
import { TEMPO } from './klang/musik';
import { KLAENGE, KLANGNAMEN } from './klang/rezepte';
import { LIED_S } from './klang/tanzlied';
import { faerbung, lageZu, OHR_MITTE, reichFaktor } from './klang/richtung';
import { VORFAELLE } from './klang/beispiele';
import { GEISTERT, klaengeZu, KLEIN, type Rolle, type SpielArt } from './klang/zuordnung';
import { AUFNAHMEN } from './klang/aufnahmen';
import { ECHTE } from './klang/echt';

class Param {
  value = 1;
  ziele: [number, number][] = [];
  setTargetAtTime(v: number, t: number): void { this.ziele.push([v, t]); }
  setValueAtTime(v: number): void { this.value = v; }
  linearRampToValueAtTime(): void {}
  exponentialRampToValueAtTime(v: number): void { if (v <= 0) throw new RangeError('Exponentielle Rampe auf 0'); }
  cancelScheduledValues(): void {}
}
class Knoten {
  gain = new Param(); frequency = new Param(); Q = new Param(); pan = new Param();
  threshold = new Param(); knee = new Param(); ratio = new Param(); attack = new Param(); release = new Param();
  positionX = new Param(); positionY = new Param(); positionZ = new Param();
  type = ''; buffer: unknown = null; loop = false; curve: unknown = null; onended: unknown = null;
  von = Infinity; bis = Infinity; getrennt = false; ab: number | undefined; playbackRate = new Param();
  connect<T>(n: T): T { return n; }
  disconnect(): void { this.getrennt = true; }
  start(t: number, ab?: number): void { this.von = t; this.ab = ab; }
  stop(t: number): void { this.bis = t; }
}
class Nachbau {
  state = 'running'; currentTime = 0; sampleRate = 8000; destination = new Knoten();
  quellen: Knoten[] = []; panner: Knoten[] = [];
  close = vi.fn();
  createGain(): Knoten { return new Knoten(); }
  createPanner(): Knoten { const k = new Knoten(); this.panner.push(k); return k; }
  createStereoPanner(): Knoten { return new Knoten(); }
  createBiquadFilter(): Knoten { return new Knoten(); }
  createConvolver(): Knoten { return new Knoten(); }
  createDynamicsCompressor(): Knoten { return new Knoten(); }
  createWaveShaper(): Knoten { return new Knoten(); }
  createOscillator(): Knoten { const k = new Knoten(); this.quellen.push(k); return k; }
  createBufferSource(): Knoten { return this.createOscillator(); }
  createBuffer(_k: number, n: number): unknown { const d = new Float32Array(n); return { getChannelData: () => d }; }
}

const RUHIG: JagdLage = { naehe: 0, gefangen: 0, endspurt: false };
const JAGD: JagdLage = { naehe: 1, gefangen: 0, endspurt: false };
const ENDSPURT: JagdLage = { naehe: 0, gefangen: 0, endspurt: true };

let ktx: Nachbau;
let pult: Pult;
let klang: Jagdklang;
function laufe(sekunden: number, lage?: JagdLage): void {
  for (let i = 0; i < Math.round(sekunden * 20); i += 1) { ktx.currentTime += 0.05; if (lage) klang.lage(lage); klang.takt(); }
}
const ziele = (g: GainNode): [number, number][] => (g.gain as unknown as Param).ziele;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(regler, { sounds: 70, musik: 50 });
  ktx = new Nachbau();
  pult = new Pult(ktx as unknown as BaseAudioContext, 'mensch', zufallAus(1));
  klang = new Jagdklang(pult, { zufall: 1 });
});
afterEach(() => { klang.entsorgen(); vi.useRealTimers(); });

describe('Tonspur', () => {
  it('ist sie da, klingt die Aufnahme, um die Stille des Decoders verschoben; fehlt sie noch, klingt dasselbe gerechnet', () => {
    let spur: Spur | null = null;
    const puffer = {} as AudioBuffer, k = new Jagdklang(pult, { zufall: 1, spur: () => spur });
    k.klinge('schritt_holz', OHR_MITTE);
    expect(ktx.quellen.length).toBeGreaterThan(0);
    expect(ktx.quellen.every((q) => q.buffer !== puffer)).toBe(true);
    ktx.currentTime += 1; ktx.quellen.length = 0; spur = { puffer, versatz: 0.026 };
    k.klinge('schritt_holz', OHR_MITTE);
    expect(ktx.quellen).toHaveLength(1);
    const [q] = ktx.quellen;
    expect(q!.buffer).toBe(puffer);
    expect(AUFNAHMEN.schritt_holz.map(([ab]) => ab + 0.026)).toContainEqual(expect.closeTo(q!.ab!, 6));
    k.entsorgen();
  });
  it('höher heißt schneller abgespielt und entsprechend kürzer; gerechnet steigt der Ton, und nichts dauert länger', () => {
    const wie = (hoehe: number, spur: Spur | null): { dauer: number; tempo: number }[] => { const k = new Jagdklang(pult, { zufall: 1, spur: () => spur }); ktx.quellen.length = 0; ktx.currentTime += 5; k.klinge('gloeckchen', OHR_MITTE, 1, hoehe); const da = ktx.quellen.map((q) => ({ dauer: q.bis - q.von, tempo: q.playbackRate.value })); k.entsorgen(); return da; };
    const da: Spur = { puffer: {} as AudioBuffer, versatz: 0 }, [a] = wie(1, da), [b] = wie(1.5, da);
    expect(b!.tempo / a!.tempo).toBeCloseTo(1.5, 6);
    expect(b!.dauer / a!.dauer).toBeCloseTo(1 / 1.5, 6);
    expect(wie(1.5, null).map((q) => q.dauer)).toEqual(wie(1, null).map((q) => expect.closeTo(q.dauer, 6)));
    const r = KLAENGE.gloeckchen.baue(zufallAus(1));
    expect(versetzt(r, 1.5).map((s) => s.hoehe![0]![1])).toEqual(r.map((s) => expect.closeTo(s.hoehe![0]![1] * 1.5, 6)));
    for (const kaputt of [0, -1, NaN, Infinity]) expect(wie(kaputt, da)).toEqual([]);
  });
  it('kein Klang mit Aufnahme bleibt stumm', () => {
    const k = new Jagdklang(pult, { zufall: 1, spur: () => ({ puffer: {} as AudioBuffer, versatz: 0 }) });
    for (const name of ECHTE) { const n = ktx.quellen.length; k.klinge(name, OHR_MITTE); expect(ktx.quellen.length, name).toBeGreaterThan(n); ktx.currentTime += 5; }
    k.entsorgen();
  });
});

describe('Ereignisse', () => {
  it('jeder Vorfall und jeder Klangname macht Ton', () => {
    // Man steht daneben: Leise Klänge reichen nicht durchs ganze Haus.
    klang.sicht({ alien: { pflicht: null } }); klang.lage({ ...RUHIG, ohr: { x: 21, y: 0, z: 15, blick: { x: 0, z: -1 } } });
    for (const e of VORFAELLE) {
      const n = ktx.quellen.length, stumm = klaengeZu(e, { rolle: 'mensch' }).length === 0;
      klang.ereignis(e);
      if (stumm) expect(ktx.quellen.length, JSON.stringify(e)).toBe(n); else expect(ktx.quellen.length, JSON.stringify(e)).toBeGreaterThan(n);
      ktx.currentTime += 5;
    }
    for (const name of KLANGNAMEN) { const n = ktx.quellen.length; klang.ereignis(name); expect(ktx.quellen.length, name).toBeGreaterThan(n); ktx.currentTime += 5; }
  });

  it('jeder Durchgang klingt nach dem, was er ist, und ein Ort ohne Höhe ist auch einer', () => {
    const gang = (art: DurchgangArt): number => {
      const n = ktx.quellen.length, d = DURCHGAENGE.find((x) => x.art === art)!;
      klang.ereignis({ art: 'durchgang', mensch: 0, durchgang: d.nr, rueck: false, ...d.a });
      return ktx.quellen.length - n;
    };
    expect(gang('gitter')).toBe(KLAENGE.gitter.baue(zufallAus(1)).length);
    expect(gang('klappe')).toBe(KLAENGE.klappe.baue(zufallAus(1)).length);
    klang.ereignis('echo', { x: 20, z: 5 });
    for (const p of ktx.panner) for (const w of [p.positionX, p.positionY, p.positionZ]) expect(w.value).not.toBeNaN();
  });

  it('Unbekanntes und kaputte Zahlen werfen nicht', () => {
    klang.ereignis('gibtsnicht' as never); klang.ereignis('toString' as never); klang.ereignis({ art: 'panne' } as never);
    expect(ktx.quellen).toHaveLength(0);
    klang.ereignis('landung', { x: NaN }); klang.ereignis({ art: 'griffAnlauf', dauer: NaN, x: NaN, y: 0, z: 0 });
    klang.lage({ naehe: NaN, gefangen: NaN, endspurt: false, ohr: { x: NaN, y: 0, z: 0, blick: { x: 0, z: 0 } } }); klang.takt();
    for (const p of ktx.panner) for (const w of [p.positionX, p.positionY, p.positionZ]) expect(w.value).not.toBeNaN();
  });

  it('ein Dauerklang darf jedes Bild gerufen werden und reiht sich aneinander', () => {
    klang.lage({ ...RUHIG, ohr: { x: 21, y: 0, z: 15, blick: { x: 0, z: -1 } } });
    for (let i = 0; i < 120; i += 1) { klang.ereignis('nesteln', { x: 20, y: 0, z: 12 }); ktx.currentTime += 1 / 60; }
    expect(ktx.quellen.length).toBe(4 * KLAENGE.nesteln.baue(zufallAus(1)).length);
  });

  it('das Alien hört jedes Echo, auch wenn alle im selben Augenblick kommen', () => {
    for (const mensch of [0, 1, 2] as const) klang.ereignis({ art: 'echo', mensch, unten: false, x: 4 + mensch * 20, y: 0, z: 5 });
    expect(ktx.quellen).toHaveLength(3 * KLAENGE.echo.baue(zufallAus(1)).length);
    expect(pult.verworfen).toBe(0);
  });

  it('Töne auf 0 oder angehaltener Kontext: Es sammelt sich nichts an', () => {
    regler.sounds = 0; klang.ereignis('riegel');
    regler.sounds = 70; ktx.state = 'suspended'; klang.ereignis('riegel'); klang.lage(JAGD); klang.takt();
    expect(ktx.quellen).toHaveLength(0);
    ktx.state = 'running'; klang.ereignis('riegel');
    expect(ktx.quellen.length).toBeGreaterThan(0);
  });
});

describe('Anlauf der Hand', () => {
  it('klingt auch bei vollem Pult, und bis zum Griff verdrängt ihn nichts', () => {
    for (const n of ['riegel', 'karton_rein', 'gegriffen', 'ausgang_offen', 'klebeband'] as const) klang.ereignis(n);
    const vorher = ktx.quellen.length;
    klang.ereignis({ art: 'griffAnlauf', dauer: 0.45, x: 12, y: 3, z: 6 });
    const eigene = ktx.quellen.slice(vorher);
    expect(eigene).toHaveLength(3);
    for (let i = 0; i < 40; i += 1) { ktx.currentTime += 0.01; klang.ereignis(KLANGNAMEN[i % KLANGNAMEN.length]!); }
    for (const q of eigene) expect(q.bis - q.von).toBeCloseTo(0.45, 5);
    expect(gleichzeitig(ktx.quellen.filter((q) => q.bis > q.von))).toBeLessThanOrEqual(10);
  });

  it('Musik und Geräusche treten zurück und kommen mit dem Griff wieder, der Anlauf selbst nicht', () => {
    ktx.currentTime = 7;
    klang.ereignis({ art: 'griffAnlauf', dauer: 0.9, x: 12, y: 3, z: 6 });
    for (const bus of [klang.rest, klang.musikweg]) {
      const [tief, zurueck] = ziele(bus);
      expect(tief![0]).toBeLessThan(0.35); expect(tief![1]).toBe(7);
      expect(zurueck![0]).toBe(1); expect(zurueck![1]).toBeCloseTo(7.88, 5);
    }
    expect(ziele(klang.vorn)).toHaveLength(0);
  });

  it('das Alien redet nicht hinein', () => {
    klang.ereignis('griff_anlauf');
    const n = ktx.quellen.length;
    klang.ereignis({ art: 'entwischt', mensch: 0, grund: 'gezappelt', x: 12, y: 3, z: 6 });
    expect(ktx.quellen.length - n).toBe(KLAENGE.entwischt.baue(zufallAus(1)).length);
  });
});

describe('Richtung', () => {
  const ohr: Ohr = { x: 10, y: 1, z: 5, blick: { x: 1, z: 0 } };

  it('rechnet aus Ort und Blick: rechts, hinten, oben', () => {
    // Blick nach +x: Dann liegt +z rechts.
    expect(lageZu({ x: 10, y: 1, z: 8 }, ohr)).toMatchObject({ rechts: 3, hoch: 0 });
    expect(lageZu({ x: 6, y: 1, z: 5 }, ohr).vorn).toBe(-4);
    expect(lageZu({ x: 10, y: 4, z: 5 }, ohr).hoch).toBe(3);
    // Ohne gemeldetes Ohr steht die Welt wie auf dem Bildschirm: +x ist rechts.
    expect(lageZu({ x: OHR_MITTE.x + 8, y: 0, z: OHR_MITTE.z }, OHR_MITTE).rechts).toBe(8);
  });

  it('hinten fehlen die Höhen, oben glänzen sie', () => {
    expect(faerbung(lageZu({ x: 4, y: 1, z: 5 }, ohr))).toMatchObject({ art: 'highshelf', db: -9 });
    expect(faerbung(lageZu({ x: 10, y: 5, z: 5 }, ohr))).toMatchObject({ art: 'peaking', db: 7 });
    expect(faerbung(lageZu({ x: 14, y: 1, z: 5 }, ohr)).db).toBeCloseTo(0);
  });

  it('der Klang kommt vom Ort, Nachrichten und die eigene Figur aus der Mitte', () => {
    klang.lage({ ...RUHIG, ohr });
    const [vorrat] = ktx.panner;
    klang.ereignis('riegel', { x: 6, y: 1, z: 5 });
    expect(ktx.panner.at(-1)!.positionZ.value).toBeCloseTo(1);
    // Kennt das Ereignis keine Höhe, greift die Hand trotzdem von oben.
    klang.ereignis('griff_anlauf', { x: 10, z: 5 });
    expect(ktx.panner.at(-1)!.positionY.value).toBeCloseTo(1);
    const n = ktx.panner.length;
    klang.ereignis('entkommen', { x: 0, y: 7, z: 0 }); klang.ereignis('sprung', { x: 10.2, y: 1, z: 5 });
    expect(ktx.panner).toHaveLength(n);
    laufe(3);
    expect(klang.stand().wege).toBe(0);
    expect(ktx.panner.filter((p) => p !== vorrat).every((p) => p.getrennt)).toBe(true);
  });
});

describe('Reichweite', () => {
  const ohr: Ohr = { x: 10, y: 0, z: 15, blick: { x: 0, z: -1 } };
  const klingt = (tu: () => void): boolean => { const n = ktx.quellen.length; tu(); return ktx.quellen.length > n; };

  it('Kleinzeug ist nah voll da und weit weg stumm', () => {
    const f = (weit: number): number => reichFaktor(lageZu({ x: 10 + weit, y: 0, z: 15 }, ohr), 16);
    expect(f(5)).toBe(1); expect(f(11)).toBeCloseTo(0.5); expect(f(16)).toBe(0); expect(f(40)).toBe(0);
  });

  it('der Fehler am anderen Ende des Hauses klingt nicht wie der eigene und verschluckt ihn auch nicht', () => {
    klang.lage({ ...RUHIG, ohr });
    const zug = (x: number) => () => klang.ereignis({ art: 'knackZug', mensch: 1, gut: false, x, y: 0, z: 15 });
    expect(klingt(zug(45))).toBe(false);
    expect(klingt(zug(12))).toBe(true);
  });

  it('ein aufgesprungener Riegel ist im ganzen Haus zu hören', () => {
    klang.lage({ ...RUHIG, ohr });
    expect(klingt(() => klang.ereignis({ art: 'riegel', mensch: 1, rest: 1, x: 47, y: 0, z: 1 }))).toBe(true);
  });
});

describe('Schritte des Alien', () => {
  const ohr: Ohr = { x: 10, y: 0, z: 15, blick: { x: 0, z: -1 } };

  it('ein Mensch hört, wo es auftritt; das Alien hört seine eigenen Füße nur aus der Mitte', () => {
    klang.lage({ ...RUHIG, ohr });
    klang.schritt({ x: 18, y: 0, z: 15 }, 1);
    expect(ktx.panner.at(-1)!.positionX.value).toBeCloseTo(1);
    expect(ktx.quellen).toHaveLength(KLAENGE.alien_schritt.baue(zufallAus(1)).length);
    klang.entsorgen();
    klang = new Jagdklang(pult, { zufall: 1, rolle: 'alien' });
    klang.lage({ ...RUHIG, ohr });
    const n = ktx.panner.length, m = ktx.quellen.length;
    klang.schritt({ x: 18, y: 0, z: 15 }, 1);
    expect(ktx.panner).toHaveLength(n);
    expect(ktx.quellen.length - m).toBe(KLAENGE.alien_schritt_selbst.baue(zufallAus(1)).length);
  });

  it('geht es durch eine Wand, heult es, auch für das Alien selbst; ein einzelner Schritt verklingt vorher', () => {
    klang.lage({ ...RUHIG, ohr });
    const heult = KLAENGE.alien_geist.baue(zufallAus(1)), weit = { x: 10 + KLAENGE.alien_schritt.reicht! + 4, y: 0, z: 15 };
    klang.schritt(weit, 1); expect(ktx.quellen).toHaveLength(0);
    klang.schritt(weit, GEISTERT); expect(ktx.quellen).toHaveLength(heult.length);
    klang.entsorgen();
    klang = new Jagdklang(pult, { zufall: 1, rolle: 'alien' });
    klang.lage({ ...RUHIG, ohr });
    const n = ktx.quellen.length;
    klang.schritt({ x: 11, y: 0, z: 15 }, GEISTERT); expect(ktx.quellen.length - n).toBe(heult.length);
  });

  it('für das Alien klingen Menschen kleiner, also höher; sie selbst hören sich in Lebensgröße, und Dinge bleiben für alle gleich', () => {
    const tempo = (rolle: Rolle, name: Parameters<Jagdklang['klinge']>[0]): number => {
      const k = new Jagdklang(pult, { zufall: 1, rolle, spur: () => ({ puffer: {} as AudioBuffer, versatz: 0 }) });
      k.lage({ ...RUHIG, ohr }); k.klinge(name, { x: 11, y: 0, z: 15 });
      const t = ktx.quellen.at(-1)!.playbackRate.value; k.entsorgen(); ktx.currentTime += 5; return t;
    };
    for (const n of ['schritt_holz', 'sprung', 'zappeln', 'klettern'] as const) expect(tempo('alien', n) / tempo('mensch', n), n).toBeCloseTo(KLEIN, 5);
    expect(tempo('alien', 'dielen')).toBeCloseTo(tempo('mensch', 'dielen'), 5);
  });

  it('kaputte oder stumme Schritte werfen nicht und machen keinen Ton', () => {
    klang.schritt({ x: 18, y: 0, z: 15 }, 0); klang.schritt({ x: 18, y: 0, z: 15 }, NaN);
    expect(ktx.quellen).toHaveLength(0);
  });
});

describe('Musik', () => {
  it('schweigt bis zur ersten Lage', () => {
    laufe(2);
    expect(ktx.quellen).toHaveLength(0);
  });

  it('wechselt im Takt, zählt ihn weiter und lässt keine Note fallen', () => {
    laufe(3.1, RUHIG); laufe(7.3, JAGD); laufe(12, RUHIG); laufe(4.4, JAGD); laufe(8, ENDSPURT);
    const w = klang.stand().wechsel;
    expect(w.map((x) => x.stufe)).toEqual(['ruhig', 'jagd', 'ruhig', 'jagd', 'endspurt']);
    // Bis zum Endspurt gilt ein einziges Raster: Jeder Wechsel liegt darauf.
    for (const x of w) {
      const schlaege = ((x.um - w[0]!.um) * TEMPO.ruhig) / 60;
      expect(schlaege).toBeCloseTo(Math.round(schlaege), 5);
      expect(Math.round(schlaege) % 4).toBe(x.schlagImTakt);
      expect(x.schlagImTakt === 0 || (x.stufe === 'jagd' && x.schlagImTakt === 2)).toBe(true);
    }
    expect(pult.verworfeneNoten).toBe(0);
  });

  it('hält ihre Stimmen ein, gleich auf welchem Schlag der Wechsel fällt', () => {
    for (let versatz = 0; versatz < 24; versatz += 1) { laufe(2 + versatz * 0.13, JAGD); laufe(1.4 + versatz * 0.05, ENDSPURT); laufe(2.2, RUHIG); }
    expect(pult.verworfeneNoten).toBe(0);
  });

  it('nach einem Hänger prasseln die verpassten Noten nicht nach', () => {
    laufe(3, JAGD);
    const n = ktx.quellen.length;
    ktx.currentTime += 20; klang.takt();
    expect(ktx.quellen.length - n).toBeLessThan(12);
  });

  it('am Ende der Runde ist Schluss, auch wenn die Lage weiter gemeldet wird und die Töne aus sind', () => {
    laufe(3, ENDSPURT);
    regler.sounds = 0;
    klang.ereignis({ art: 'ende', ergebnis: { sieger: 'alien', grund: 'zeitUm' } });
    const n = ktx.quellen.length;
    laufe(3, ENDSPURT);
    expect(ktx.quellen).toHaveLength(n);
    expect(klang.stand().stufe).toBeNull();
  });

  it('Musik auf 0: keine Note, Geräusche klingen', () => {
    regler.musik = 0;
    laufe(3, JAGD);
    expect(ktx.quellen).toHaveLength(0);
    klang.ereignis('sprung');
    expect(ktx.quellen.length).toBeGreaterThan(0);
  });
});

describe('Das Alien repariert', () => {
  const stelle = (stufe: 'geht' | 'weg' | 'kommt' | null, spiel: SpielArt = 'fliege'): void => klang.sicht({ alien: { pflicht: stufe && { stufe, spiel } } });
  const als = (rolle: Rolle): void => { klang.entsorgen(); klang = new Jagdklang(pult, { zufall: 1, rolle }); };
  const stufen = (): (string | null)[] => klang.stand().wechsel.map((w) => w.stufe);

  it('für die Menschen wird die Musik frei und kippt mit der Rückkehr auf dem nächsten Schlag zurück', () => {
    laufe(7, JAGD);
    expect(stufen()).toEqual(['jagd']);
    stelle('geht'); laufe(2, JAGD); stelle('weg'); laufe(8.3, ENDSPURT);
    expect(stufen()).toEqual(['jagd', 'frei']);
    const um = ktx.currentTime;
    stelle('kommt'); laufe(1, JAGD);
    expect(stufen()).toEqual(['jagd', 'frei', 'jagd']);
    expect(klang.stand().wechsel.at(-1)!.um - um).toBeLessThan(60 / TEMPO.frei + 0.21);
    expect(pult.verworfeneNoten).toBe(0);
  });

  it('das Alien hört je Spiel ein eigenes Bett, und auf dem Rückweg verrät die Musik keine Jagd', () => {
    als('alien'); laufe(3, JAGD);
    // Die Waffen teilen sich eines.
    for (const spiel of ['kessel', 'fliege', 'suppe', 'kabel', 'socken', 'netz'] as const) {
      const bett = `bett_${spiel === 'netz' ? 'waffe' : spiel}`;
      stelle('geht', spiel); laufe(2, JAGD); expect(klang.stand().stufe).toBe(bett);
      stelle('weg', spiel); laufe(5.3, JAGD); expect(klang.stand().stufe).toBe(bett);
      stelle('kommt', spiel); laufe(2.5, JAGD); expect(klang.stand().stufe).toBe('ruhig');
      stelle(null); laufe(4, JAGD); expect(klang.stand().stufe).toBe('jagd');
    }
    expect(pult.verworfeneNoten).toBe(0);
  });

  it('jeder Wechsel ins Bett und heraus hält die Stimmen ein, gleich auf welchem Schlag', () => {
    for (const rolle of ['mensch', 'alien'] as const) {
      als(rolle);
      for (let v = 0; v < 30; v += 1) {
        const spiel = (['kessel', 'fliege', 'suppe', 'kabel', 'socken'] as const)[v % 5]!;
        laufe(1.5 + v * 0.13, v % 2 ? JAGD : ENDSPURT); stelle('weg', spiel); laufe(1.4 + v * 0.11, RUHIG); stelle('kommt', spiel); laufe(0.5 + v * 0.05, RUHIG); stelle(null);
      }
    }
    expect(pult.verworfeneNoten).toBe(0);
  });

  it('das Alien ist für das Haus taub, bis es wieder greift; nur was es selbst tut, sein Spiel, die Uhr und das Entkommen kommen durch', () => {
    regler.musik = 0;
    als('alien');
    const klingt = (tu: () => void): boolean => { const n = ktx.quellen.length; tu(); ktx.currentTime += 5; return ktx.quellen.length > n; };
    stelle(null);
    expect(klingt(() => klang.ereignis('nesteln'))).toBe(true);
    for (const stufe of ['geht', 'weg', 'kommt'] as const) {
      stelle(stufe);
      const gehoert = KLANGNAMEN.filter((n) => klingt(() => klang.ereignis(n)));
      expect(gehoert).toEqual(KLANGNAMEN.filter((n) => KLAENGE[n].imHaus));
      for (const n of ['nesteln', 'gitter', 'landung', 'sprung', 'karton_rein', 'echo', 'riegel', 'schluessel_alle', 'moebel_hin', 'ausgang_offen'] as const) expect(gehoert).not.toContain(n);
      expect(gehoert).toContain('entkommen');
      // Auch die eigene Stimme sagte sonst, dass jemand entwischt ist.
      expect(klingt(() => klang.ereignis({ art: 'entwischt', mensch: 0, grund: 'losgelassen', x: 1, y: 0, z: 1 }))).toBe(false);
    }
    stelle(null);
    expect(klingt(() => klang.ereignis('nesteln'))).toBe(true);
  });

  it('was im Haus gerade klingt, verstummt mit dem Weggehen, die Panne nicht', () => {
    regler.musik = 0;
    als('alien');
    klang.ereignis('gitter');
    const arena = [...ktx.quellen];
    klang.ereignis({ art: 'panne', spiel: 'kessel' });
    const panne = ktx.quellen.slice(arena.length).filter((q) => q.bis - q.von > 1);
    ktx.currentTime += 0.2; stelle('geht');
    for (const q of arena) expect(q.bis).toBeLessThanOrEqual(ktx.currentTime + 0.31);
    expect(panne.length).toBeGreaterThan(0);
    for (const q of panne) expect(q.bis).toBeGreaterThan(ktx.currentTime + 1);
  });

  it('die Menschen hören alles weiter', () => {
    regler.musik = 0;
    stelle('weg'); klang.ereignis('nesteln');
    expect(ktx.quellen.length).toBeGreaterThan(0);
  });
});

describe('Tanzlied', () => {
  const lied: Spur = { puffer: {} as AudioBuffer, versatz: 0 };
  let k: Jagdklang;
  beforeEach(() => { klang.entsorgen(); k = klang = new Jagdklang(pult, { zufall: 1, lied: () => lied }); k.lage({ ...RUHIG, ohr: { x: 0, y: 0, z: 0, blick: { x: 0, z: -1 } } }); ktx.currentTime = 100; });
  const schleifen = (): Knoten[] => ktx.quellen.filter((q) => q.buffer === lied.puffer), platz = (): number => ziele(k.tanzplatz).at(-1)?.[0] ?? 1;
  /** Es tanzt jemand, seit `seit` Sekunden, und das eine Weile. */
  const tanze = (seit: number, dauer: number, ort?: { x: number; y: number; z: number }): void => { for (let i = 0; i <= Math.round(dauer * 20); i += 1) { k.tanz({ seit: seit + i / 20, ort }); ktx.currentTime += 0.05; } };

  it('eine einzige Quelle im Kreis, genau so lang wie die Aufnahme, und wer dazukommt, hört die richtige Stelle', () => {
    tanze(2 * LIED_S + 3, 30);
    expect(schleifen()).toHaveLength(1);
    const [q] = schleifen() as [Knoten & { loopStart: number; loopEnd: number }];
    expect([q.loop, q.loopStart, q.loopEnd]).toEqual([true, 0, LIED_S]);
    // Was um 100 + x zu hören ist, ist die Stelle 3 + x.
    expect(q.ab! - (q.von - 100)).toBeCloseTo(3, 6);
    expect(q.bis).toBe(Infinity);
    expect(pult.belegt('ereignis')).toBe(1);
  });
  it('läuft das Bild davon, setzt es an der richtigen Stelle neu ein; kleine Ruckler überhört es', () => {
    tanze(1, 1); k.tanz({ seit: 2.05 + 0.04 });
    expect(schleifen()).toHaveLength(1);
    k.tanz({ seit: 6 });
    const [alt, neu] = schleifen();
    expect(alt!.bis).toBeLessThan(ktx.currentTime + 0.2);
    expect(neu!.ab! - (neu!.von - ktx.currentTime)).toBeCloseTo(6, 6);
  });
  it('die Musik des Spiels tritt zurück, so weit das Lied hier zu hören ist, und kommt danach wieder', () => {
    tanze(0, 0.5); expect(platz()).toBeLessThan(0.1);
    k.tanz('aus'); expect(platz()).toBe(1);
    tanze(0, 0.5, { x: 12, y: 0, z: 0 });
    expect(platz()).toBeGreaterThan(0.1); expect(platz()).toBeLessThan(0.9);
    // Am anderen Ende des Hauses ist nichts mehr davon da, und nichts tritt zurück.
    const n = schleifen().length; k.tanz(null); tanze(0, 0.5, { x: TANZWEITE + 40, y: 0, z: 0 });
    expect(schleifen()).toHaveLength(n); expect(platz()).toBe(1);
  });
  it('von anderen kommt es aus ihrer Richtung und zieht mit, wenn man sich bewegt', () => {
    tanze(0, 0.2, { x: 6, y: 0, z: 0 });
    const p = ktx.panner.at(-1)!;
    expect(p.positionX.value).toBeCloseTo(1, 5);
    k.tanz({ seit: 0.3, ort: { x: -6, y: 0, z: 0 } });
    expect(p.positionX.value).toBeCloseTo(-1, 5);
    expect(schleifen()).toHaveLength(1);
  });
  it('hört er auf, verklingt es kurz, und es kommt nichts Eigenes hinterher', () => {
    tanze(0, 1);
    const n = ktx.quellen.length;
    k.tanz('aus');
    expect(schleifen()[0]!.bis - ktx.currentTime).toBeLessThan(0.4);
    ktx.currentTime += 1; k.tanz('aus'); k.tanz(null);
    expect(ktx.quellen).toHaveLength(n);
  });
  it('Töne auf 0: kein Lied, und die Musik bleibt; repariert das Alien, hört es keines', () => {
    regler.sounds = 0; tanze(0, 1); expect(schleifen()).toHaveLength(0); expect(platz()).toBe(1);
    regler.sounds = 70;
    const alien = new Jagdklang(pult, { zufall: 1, rolle: 'alien', lied: () => lied });
    alien.tanz({ seit: 1 }); expect(schleifen()).toHaveLength(1);
    alien.sicht({ alien: { pflicht: { spiel: 'kessel', stufe: 'weg' } } as never });
    expect(schleifen()[0]!.bis).toBeLessThan(ktx.currentTime + 0.4);
    ktx.currentTime += 1; alien.tanz({ seit: 2 }); expect(schleifen()).toHaveLength(1);
    alien.entsorgen();
  });
  it('verdrängt die Hand es doch einmal, geht es danach weiter; beim Verlassen ist es sofort aus', () => {
    tanze(0, 1);
    pult.beende((l) => l.stuecke.some((s) => s.quelle === (schleifen()[0] as unknown)), ktx.currentTime, 0.02);
    ktx.currentTime += 0.05; tanze(1.1, 0.2);
    expect(schleifen()).toHaveLength(2);
    k.entsorgen();
    expect(schleifen()[1]!.bis).toBeLessThan(ktx.currentTime + 0.2);
    k.tanz({ seit: 3 }); expect(schleifen()).toHaveLength(2);
  });
});

describe('Entsorgen', () => {
  it('hält alles an, räumt seine Knoten weg und lässt das Pult heil', () => {
    laufe(2, JAGD); klang.ereignis('riegel', { x: 2, y: 0, z: 2 });
    klang.entsorgen(); klang.entsorgen();
    const t = ktx.currentTime;
    for (const q of ktx.quellen) if (q.von <= t) expect(q.bis).toBeLessThanOrEqual(t + 0.11);
    vi.advanceTimersByTime(300);
    expect(vi.getTimerCount()).toBe(0);
    expect(klang.stand().wege).toBe(0);
    expect(ktx.close).not.toHaveBeenCalled();
    const n = ktx.quellen.length;
    klang.ereignis('riegel'); klang.lage(JAGD); klang.takt();
    expect(ktx.quellen).toHaveLength(n);
    // Die nächste Runde baut auf demselben Pult neu.
    ktx.currentTime += 1;
    klang = new Jagdklang(pult, { zufall: 2 });
    klang.ereignis('riegel');
    expect(ktx.quellen.length).toBeGreaterThan(n);
  });
});
