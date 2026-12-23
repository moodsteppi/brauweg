/**
 * `klangJagd` im Betrieb, an einem kleinen Nachbau von WebAudio (jsdom hat keins): Vorfahrt des Anlaufs, Richtung,
 * Musik im Takt, und dass nach dem Entsorgen nichts weiterläuft.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const regler = { sounds: 70, musik: 50 };
vi.mock('../../klang', () => ({ holeEinstellungen: () => regler }));

import { Pult } from '../klang/pult';
import { gleichzeitig, zufallAus } from '../klang/schicht';
import { Jagdklang, type JagdLage, type Ohr } from './klang';
import { TEMPO } from './klang/musik';
import { KLAENGE, KLANGNAMEN } from './klang/rezepte';
import { faerbung, lageZu, OHR_MITTE } from './klang/richtung';
import { VORFAELLE } from './klang/beispiele';
import { klaengeZu, type Rolle, type SpielArt } from './klang/zuordnung';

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
  von = Infinity; bis = Infinity; getrennt = false;
  connect<T>(n: T): T { return n; }
  disconnect(): void { this.getrennt = true; }
  start(t: number): void { this.von = t; }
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

const RUHIG: JagdLage = { naehe: 0, imGlas: false, endspurt: false };
const JAGD: JagdLage = { naehe: 1, imGlas: false, endspurt: false };
const ENDSPURT: JagdLage = { naehe: 0, imGlas: 0, endspurt: true };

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

describe('Ereignisse', () => {
  it('jeder Vorfall und jeder Klangname macht Ton', () => {
    klang.sicht({ bauwerke: [{ id: 7, art: 'sprungfeder' }], alien: { pflicht: null } });
    for (const e of VORFAELLE) {
      const n = ktx.quellen.length, stumm = klaengeZu(e, { rolle: 'mensch', bauwerk: 'sprungfeder' }).length === 0;
      klang.ereignis(e);
      if (stumm) expect(ktx.quellen.length, JSON.stringify(e)).toBe(n); else expect(ktx.quellen.length, JSON.stringify(e)).toBeGreaterThan(n);
      ktx.currentTime += 5;
    }
    for (const name of KLANGNAMEN) { const n = ktx.quellen.length; klang.ereignis(name); expect(ktx.quellen.length, name).toBeGreaterThan(n); ktx.currentTime += 5; }
  });

  it('ein benutztes Bauwerk klingt nach seiner Art, auch wenn es gerade verschwunden ist', () => {
    const benutzt = { art: 'bauwerkBenutzt', id: 9, mensch: 0, x: 3, y: 0, z: 4 } as const;
    klang.ereignis(benutzt);
    expect(ktx.quellen).toHaveLength(0);
    klang.sicht({ bauwerke: [{ id: 9, art: 'ballonkorb' }], alien: { pflicht: null } });
    klang.sicht({ bauwerke: [], alien: { pflicht: null } });
    klang.ereignis(benutzt);
    expect(ktx.quellen).toHaveLength(KLAENGE.ballon.baue(zufallAus(1)).length);
    // Fertig und benutzt zwischen zwei Sichten.
    klang.ereignis({ ...benutzt, art: 'bauwerkFertig', id: 10, bauwerk: 'blinklampe' });
    const n = ktx.quellen.length;
    klang.ereignis({ ...benutzt, id: 10 });
    expect(ktx.quellen.length - n).toBe(KLAENGE.blinklampe.baue(zufallAus(1)).length);
  });

  it('Unbekanntes und kaputte Zahlen werfen nicht', () => {
    klang.ereignis('gibtsnicht' as never); klang.ereignis('toString' as never); klang.ereignis({ art: 'nachschubAngekuendigt' } as never);
    expect(ktx.quellen).toHaveLength(0);
    klang.ereignis('landung', { x: NaN }); klang.ereignis({ art: 'griffAnlauf', dauer: NaN, x: NaN, y: 0, z: 0 });
    klang.lage({ naehe: NaN, imGlas: NaN, endspurt: false, ohr: { x: NaN, y: 0, z: 0, blick: { x: 0, z: 0 } } }); klang.takt();
    for (const p of ktx.panner) for (const w of [p.positionX, p.positionY, p.positionZ]) expect(w.value).not.toBeNaN();
  });

  it('ein Dauerklang darf jedes Bild gerufen werden und reiht sich aneinander', () => {
    for (let i = 0; i < 120; i += 1) { klang.ereignis('zug_rattert', { x: 5, y: 0, z: 5 }); ktx.currentTime += 1 / 60; }
    expect(ktx.quellen.length).toBe(4 * 2);
  });

  it('Töne auf 0 oder angehaltener Kontext: Es sammelt sich nichts an', () => {
    regler.sounds = 0; klang.ereignis('klopfen');
    regler.sounds = 70; ktx.state = 'suspended'; klang.ereignis('klopfen'); klang.lage(JAGD); klang.takt();
    expect(ktx.quellen).toHaveLength(0);
    ktx.state = 'running'; klang.ereignis('klopfen');
    expect(ktx.quellen.length).toBeGreaterThan(0);
  });
});

describe('Anlauf der Hand', () => {
  it('klingt auch bei vollem Pult, und bis zum Griff verdrängt ihn nichts', () => {
    for (const n of ['klopfen', 'glas_zu', 'schuetteln_warnung', 'schuetteln', 'befreit'] as const) klang.ereignis(n);
    const vorher = ktx.quellen.length;
    klang.ereignis({ art: 'griffAnlauf', dauer: 0.45, x: 12, y: 3, z: 6 });
    const eigene = ktx.quellen.slice(vorher);
    expect(eigene).toHaveLength(3);
    for (let i = 0; i < 40; i += 1) { ktx.currentTime += 0.01; klang.ereignis(KLANGNAMEN[i]!); }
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
    expect(lageZu({ x: 20, y: 0, z: 6 }, OHR_MITTE).rechts).toBe(8);
  });

  it('hinten fehlen die Höhen, oben glänzen sie', () => {
    expect(faerbung(lageZu({ x: 4, y: 1, z: 5 }, ohr))).toMatchObject({ art: 'highshelf', db: -9 });
    expect(faerbung(lageZu({ x: 10, y: 5, z: 5 }, ohr))).toMatchObject({ art: 'peaking', db: 7 });
    expect(faerbung(lageZu({ x: 14, y: 1, z: 5 }, ohr)).db).toBeCloseTo(0);
  });

  it('der Klang kommt vom Ort, Nachrichten und die eigene Figur aus der Mitte', () => {
    klang.lage({ ...RUHIG, ohr });
    const [vorrat] = ktx.panner;
    klang.ereignis('klopfen', { x: 6, y: 1, z: 5 });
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

describe('Das Alien muss weg', () => {
  const stelle = (stufe: 'ruf' | 'geht' | 'weg' | 'kommt' | null, spiel: SpielArt = 'fliege'): void => klang.sicht({ bauwerke: [], alien: { pflicht: stufe && { stufe, spiel } } });
  const als = (rolle: Rolle): void => { klang.entsorgen(); klang = new Jagdklang(pult, { zufall: 1, rolle }); };
  const stufen = (): (string | null)[] => klang.stand().wechsel.map((w) => w.stufe);

  it('für die Menschen wird die Musik frei und kippt mit der Rückkehr auf dem nächsten Schlag zurück', () => {
    laufe(3, JAGD); stelle('ruf'); laufe(4, JAGD);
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
    for (const spiel of ['kessel', 'fliege', 'suppe', 'kabel', 'socken'] as const) {
      stelle('geht', spiel); laufe(2, JAGD); expect(klang.stand().stufe).toBe(`bett_${spiel}`);
      stelle('weg', spiel); laufe(5.3, JAGD); expect(klang.stand().stufe).toBe(`bett_${spiel}`);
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

  it('das Alien ist für die Arena taub, bis es wieder sitzt; nur Haus, Spiel, Uhr und Entkommen kommen durch', () => {
    regler.musik = 0;
    als('alien');
    const klingt = (tu: () => void): boolean => { const n = ktx.quellen.length; tu(); ktx.currentTime += 5; return ktx.quellen.length > n; };
    stelle('ruf');
    expect(klingt(() => klang.ereignis('haemmern'))).toBe(true);
    for (const stufe of ['geht', 'weg', 'kommt'] as const) {
      stelle(stufe);
      const gehoert = KLANGNAMEN.filter((n) => klingt(() => klang.ereignis(n)));
      expect(gehoert).toEqual(KLANGNAMEN.filter((n) => KLAENGE[n].imHaus));
      for (const n of ['haemmern', 'leiter', 'landung', 'sprung', 'befreit', 'zug_rattert', 'teil_nehmen', 'bauwerk_fertig'] as const) expect(gehoert).not.toContain(n);
      expect(gehoert).toContain('entkommen');
      // Auch die eigene Stimme sagte sonst, dass jemand entwischt ist.
      expect(klingt(() => klang.ereignis({ art: 'entwischt', mensch: 0, grund: 'losgelassen', x: 1, y: 0, z: 1 }))).toBe(false);
    }
    stelle(null);
    expect(klingt(() => klang.ereignis('haemmern'))).toBe(true);
  });

  it('was in der Arena gerade klingt, verstummt mit dem Weggehen, der Ruf nicht', () => {
    regler.musik = 0;
    als('alien');
    klang.ereignis('klappe_klappert'); klang.ereignis({ art: 'alienRuf', spiel: 'kessel' });
    const arena = ktx.quellen.slice(0, 2), ruf = ktx.quellen.slice(2);
    ktx.currentTime += 0.5; stelle('geht');
    for (const q of arena) expect(q.bis).toBeLessThanOrEqual(ktx.currentTime + 0.31);
    for (const q of ruf) expect(q.bis).toBeGreaterThan(ktx.currentTime + 1);
  });

  it('die Menschen hören die Arena weiter', () => {
    regler.musik = 0;
    stelle('weg'); klang.ereignis('haemmern');
    expect(ktx.quellen.length).toBeGreaterThan(0);
  });
});

describe('Entsorgen', () => {
  it('hält alles an, räumt seine Knoten weg und lässt das Pult heil', () => {
    laufe(2, JAGD); klang.ereignis('schuetteln', { x: 2, y: 0, z: 2 });
    klang.entsorgen(); klang.entsorgen();
    const t = ktx.currentTime;
    for (const q of ktx.quellen) if (q.von <= t) expect(q.bis).toBeLessThanOrEqual(t + 0.11);
    vi.advanceTimersByTime(300);
    expect(vi.getTimerCount()).toBe(0);
    expect(klang.stand().wege).toBe(0);
    expect(ktx.close).not.toHaveBeenCalled();
    const n = ktx.quellen.length;
    klang.ereignis('klopfen'); klang.lage(JAGD); klang.takt();
    expect(ktx.quellen).toHaveLength(n);
    // Die nächste Runde baut auf demselben Pult neu.
    ktx.currentTime += 1;
    klang = new Jagdklang(pult, { zufall: 2 });
    klang.ereignis('klopfen');
    expect(ktx.quellen.length).toBeGreaterThan(n);
  });
});
