// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  CHUNK,
  LOD_SCHRITTE,
  SCHUERZE,
  abstandFeld,
  baueKachel,
  bodenGewichte,
  crBegrenzt,
  detailstufe,
  hoeheAn,
  kachelZahl,
  kuestenKarte,
  normaleAn,
  feldRahmen,
  feldRahmenJeGruppe,
  hoehenAbgleich,
  kachelnVon,
  splatBereich,
  splatKarte,
  hoechsteHoehe,
  strahlAufGelaende,
  strahlInBox,
} from './gelaende';
import { erzeugeTestwelt } from './testwelt';
import { BODEN, STRASSE, ebneFlaeche, eckhoehenAusFeldern, type WeltDaten } from './welt';

function flacheWelt(b = 64, h = 64, wert = 0.4): WeltDaten {
  return {
    breite: b,
    hoehe: h,
    hoehen: new Float32Array((b + 1) * (h + 1)).fill(wert),
    boden: new Uint8Array(b * h).fill(BODEN.wiese),
    baum: new Uint8Array(b * h),
    strasse: new Uint8Array(b * h),
    version: 1,
    gebaeude: [],
    schiffe: [],
  };
}

describe('Höhenfeld', () => {
  it('trifft die Ecken genau und bleibt auf ebenen Flächen eben', () => {
    const w = flacheWelt();
    expect(hoeheAn(w, 10, 10)).toBeCloseTo(0.4);
    expect(hoeheAn(w, 10.37, 11.81)).toBeCloseTo(0.4);
    w.hoehen[5 * 65 + 5] = 2;
    expect(hoeheAn(w, 5, 5)).toBeCloseTo(2);
  });

  it('schwingt zwischen zwei Stufen nicht über', () => {
    for (let t = 0; t <= 1; t += 0.05) {
      const v = crBegrenzt(0, 0, 1, 1, t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(crBegrenzt(0, 0, 1, 1, 0.5)).toBeCloseTo(0.5);
    // Monoton steigend
    let vorher = -1;
    for (let t = 0; t <= 1; t += 0.1) {
      const v = crBegrenzt(0, 0, 1, 1, t);
      expect(v).toBeGreaterThanOrEqual(vorher);
      vorher = v;
    }
  });

  it('Normale zeigt auf ebenem Grund nach oben und am Hang hangabwärts', () => {
    const w = flacheWelt();
    const n = normaleAn(w, 20.3, 20.7);
    expect(n[1]).toBeCloseTo(1);
    for (let y = 0; y <= 64; y++) for (let x = 0; x <= 64; x++) w.hoehen[y * 65 + x] = x * 0.5;
    const m = normaleAn(w, 20, 20);
    expect(m[0]).toBeLessThan(0);
    expect(m[1]).toBeGreaterThan(0.8);
  });

  it('Eckhöhen aus Feldern mitteln die Nachbarn, ebneFlaeche setzt ein Plateau', () => {
    const f = new Float32Array(4 * 4).fill(1);
    f[0] = 3;
    const e = eckhoehenAusFeldern(4, 4, (i) => f[i]);
    expect(e[0]).toBe(3);
    expect(e[1]).toBe(2);
    expect(e[6]).toBe(1.5);
    expect(e[24]).toBe(1);
    const w = { breite: 4, hoehen: e };
    ebneFlaeche(w, 0, 0, 2, 2, 0.5);
    expect(e[0]).toBe(0.5);
    expect(e[2 * 5 + 2]).toBe(0.5);
    expect(e[3]).toBe(1);
  });
});

describe('Kacheln', () => {
  it('zählt die Kacheln einer 256er-Welt', () => {
    expect(kachelZahl({ breite: 256, hoehe: 256 })).toEqual([256 / CHUNK, 256 / CHUNK]);
  });

  it('baut je Detailstufe das richtige Gitter mit Schürze', () => {
    const w = flacheWelt();
    for (const s of LOD_SCHRITTE) {
      const k = baueKachel(w, 1, 0, s);
      const n = CHUNK / s;
      const innen = (n + 1) * (n + 1);
      expect(k.positionen.length / 3).toBe(innen + 4 * (n + 1));
      expect(k.index.length).toBe(n * n * 6 + 4 * n * 6);
      // Erste Ecke liegt an der Kachelecke.
      expect(k.positionen[0]).toBe(CHUNK);
      expect(k.positionen[2]).toBe(0);
      // Schürzenpunkte hängen darunter.
      expect(k.positionen[innen * 3 + 1]).toBeCloseTo(0.4 - SCHUERZE);
      expect(k.min).toBeCloseTo(0.4);
    }
  });

  it('Dreiecke zeigen nach oben', () => {
    const w = flacheWelt();
    const k = baueKachel(w, 0, 0, 1);
    const p = k.positionen;
    for (let t = 0; t < 32 * 32 * 6; t += 3) {
      const [a, b, c] = [k.index[t], k.index[t + 1], k.index[t + 2]];
      const ux = p[b * 3] - p[a * 3];
      const uz = p[b * 3 + 2] - p[a * 3 + 2];
      const vx = p[c * 3] - p[a * 3];
      const vz = p[c * 3 + 2] - p[a * 3 + 2];
      // y-Anteil des Kreuzprodukts u × v
      expect(uz * vx - ux * vz).toBeGreaterThan(0);
    }
  });

  it('wählt die Detailstufe nach Abstand', () => {
    expect(detailstufe(10, 1.5)).toBe(0);
    expect(detailstufe(CHUNK * 2, 1.5)).toBe(1);
    expect(detailstufe(CHUNK * 4, 1.5)).toBe(2);
    expect(detailstufe(CHUNK * 9, 1.5)).toBe(3);
  });
});

describe('Splat', () => {
  it('Grundgewichte summieren sich zu 1', () => {
    for (let b = 0; b <= 8; b++) {
      for (const h of [-1, 0.3, 1, 5]) {
        const g = bodenGewichte(b, h);
        expect(g.reduce((s, x) => s + x, 0)).toBeCloseTo(1);
      }
    }
    expect(bodenGewichte(BODEN.wiese, -0.5)[2]).toBe(1);
    expect(bodenGewichte(BODEN.berg, 5)[4]).toBeGreaterThan(0.2);
  });

  it('mischt weich und legt Pflaster unter Straßen', () => {
    const w = flacheWelt(16, 16);
    for (let x = 0; x < 16; x++) w.strasse[8 * 16 + x] = STRASSE.pflaster;
    for (let y = 0; y < 16; y++) w.strasse[y * 16 + 12] = STRASSE.feldweg;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) w.boden[y * 16 + x] = BODEN.feld;
    const s = splatKarte(w, 2);
    expect(s.breite).toBe(32);
    const t = (x: number, y: number) => (y * 32 + x) * 4;
    // Mitte der Straße: Pflaster, genau ein Feld breit (Texel 16 und 17)
    expect(s.b[t(20, 17) + 2]).toBe(255);
    expect(s.b[t(20, 16) + 2]).toBe(255);
    expect(s.b[t(20, 15) + 2]).toBe(0);
    // Feldweg in Spalte 12 (Texel 24/25) auf dem Weg-Kanal
    expect(s.b[t(24, 4) + 3]).toBe(255);
    // Weit weg: reines Gras
    expect(s.a[t(30, 2)]).toBeGreaterThan(250);
    // Übergang Feld → Wiese ist weich (beides vorhanden)
    const k = t(8, 4);
    expect(s.b[k + 1]).toBeGreaterThan(20);
    expect(s.a[k]).toBeGreaterThan(20);
    // Summe je Texel ≈ 255
    for (let i = 0; i < 32 * 32; i++) {
      let sum = 0;
      for (let c = 0; c < 4; c++) sum += s.a[i * 4 + c] + s.b[i * 4 + c];
      expect(Math.abs(sum - 255)).toBeLessThanOrEqual(4);
    }
  });
});

describe('Teil-Updates', () => {
  it('ein Splat-Ausschnitt ergibt genau dasselbe wie die ganze Karte neu', () => {
    const w = erzeugeTestwelt(7);
    const karte = splatKarte(w, 2);
    // Eine Straße und ein Acker kommen dazu.
    const felder: number[] = [];
    for (let x = 100; x < 110; x++) {
      w.strasse[150 * 256 + x] = STRASSE.pflaster;
      felder.push(150 * 256 + x);
    }
    w.boden[152 * 256 + 104] = BODEN.feld;
    felder.push(152 * 256 + 104);
    const r = feldRahmen(256, felder)!;
    expect(r).toEqual([100, 150, 109, 152]);
    splatBereich(w, karte, r[0], r[1], r[2], r[3], 2);
    const neu = splatKarte(w, 2);
    expect(Buffer.from(karte.a).equals(Buffer.from(neu.a))).toBe(true);
    expect(Buffer.from(karte.b).equals(Buffer.from(neu.b))).toBe(true);
  });

  it('verstreute Änderungen: je Gruppe ein kleiner Ausschnitt, und das Ergebnis bleibt dasselbe', () => {
    const w = erzeugeTestwelt(9);
    const karte = splatKarte(w, 2);
    // Zwei weit entfernte Stellen: Ein Rechteck um beide wäre fast die ganze Karte.
    const felder = [20 * 256 + 20, 21 * 256 + 22, 230 * 256 + 200];
    for (const f of felder) w.strasse[f] = STRASSE.feldweg;
    const gruppen = feldRahmenJeGruppe(256, felder);
    expect(gruppen).toEqual([
      [20, 20, 22, 21],
      [200, 230, 200, 230],
    ]);
    for (const r of gruppen) splatBereich(w, karte, r[0], r[1], r[2], r[3], 2);
    const neu = splatKarte(w, 2);
    expect(Buffer.from(karte.a).equals(Buffer.from(neu.a))).toBe(true);
    expect(Buffer.from(karte.b).equals(Buffer.from(neu.b))).toBe(true);
  });

  it('findet betroffene Kacheln und geänderte Höhen', () => {
    const w = flacheWelt(64, 64);
    expect([...kachelnVon(w, [5 * 64 + 31], 2)].sort()).toEqual([0, 1]);
    expect([...kachelnVon(w, [40 * 64 + 40])]).toEqual([3]);
    const kopie = w.hoehen.slice();
    expect(hoehenAbgleich(w, kopie, [10])).toBe(false);
    w.hoehen[11] = 2;
    expect(hoehenAbgleich(w, kopie, [10])).toBe(true);
    expect(kopie[11]).toBe(2);
    expect(hoehenAbgleich(w, kopie, null)).toBe(false);
  });
});

describe('Wasser', () => {
  it('Abstandsfeld zählt Schritte', () => {
    const f = new Float32Array(5 * 5).fill(1e6);
    f[0] = 0;
    abstandFeld(f, 5, 5);
    expect(f[4]).toBe(4);
    expect(f[24]).toBeCloseTo(4 * Math.SQRT2);
  });

  it('Küstenbild kodiert Höhe und Abstand zum Land', () => {
    const w = flacheWelt(16, 16, -3);
    for (let y = 6; y <= 10; y++) for (let x = 6; x <= 10; x++) w.hoehen[y * 17 + x] = 0.4;
    const k = kuestenKarte(w);
    expect(k.breite).toBe(17);
    const g = (x: number, y: number) => k.daten[(y * 17 + x) * 4 + 1];
    expect(g(8, 8)).toBe(0);
    expect(g(0, 0)).toBeGreaterThan(g(4, 4));
    expect(k.daten[(8 * 17 + 8) * 4]).toBeGreaterThan(k.daten[0]);
  });
});

describe('Strahl', () => {
  it('trifft ebenen Grund senkrecht von oben', () => {
    const w = flacheWelt();
    const p = strahlAufGelaende(w, [10.5, 30, 20.25], [0, -1, 0]);
    expect(p).not.toBeNull();
    expect(p![0]).toBeCloseTo(10.5);
    expect(p![1]).toBeCloseTo(0.4, 2);
    expect(p![2]).toBeCloseTo(20.25);
  });

  it('trifft einen Hügel vor dem Boden dahinter', () => {
    const w = flacheWelt();
    for (let y = 18; y <= 22; y++) for (let x = 18; x <= 22; x++) w.hoehen[y * 65 + x] = 4;
    const d = [1, -0.5, 0];
    const l = Math.hypot(...d);
    const p = strahlAufGelaende(w, [0, 12, 20], [d[0] / l, d[1] / l, d[2] / l]);
    expect(p).not.toBeNull();
    expect(p![0]).toBeLessThan(18.5);
    expect(p![1]).toBeGreaterThan(3);
  });

  it('trifft auf dem Meer die Wasserfläche', () => {
    const w = flacheWelt(64, 64, -3);
    const p = strahlAufGelaende(w, [10, 20, 10], [0, -1, 0]);
    expect(p![1]).toBeCloseTo(0, 2);
  });

  it('schneidet die Weltbox richtig', () => {
    expect(strahlInBox(64, 64, 2, [10, 30, 10], [0, -1, 0])).toEqual([28, 30]);
    expect(strahlInBox(64, 64, 2, [-10, 1, 10], [1, 0, 0])).toEqual([10, 74]);
    expect(strahlInBox(64, 64, 2, [-10, 1, 10], [-1, 0, 0])).toBeNull();
    expect(strahlInBox(64, 64, 2, [10, 5, 10], [1, 0, 0])).toBeNull();
    expect(hoechsteHoehe(flacheWelt(8, 8, -3))).toBe(0);
  });

  /** Welt, deren Höhenzugriffe gezählt werden. */
  function gezaehlt(w: WeltDaten): { w: WeltDaten; lesen: () => number } {
    let n = 0;
    const hoehen = new Proxy(w.hoehen, {
      get(ziel, k) {
        if (typeof k === 'string' && /^\d+$/.test(k)) n++;
        return Reflect.get(ziel, k);
      },
    });
    return { w: { ...w, hoehen }, lesen: () => n };
  }

  it('fragt außerhalb der Karte gar keine Höhen ab', () => {
    const { w, lesen } = gezaehlt(flacheWelt());
    // Flach knapp über dem Gelände, von außen und vom Rand weg — vorher 8.000 Schritte bis t = 2000.
    expect(strahlAufGelaende(w, [-100, 0.45, 10.5], [1, 0, 0], undefined, 0.4)).toBeNull();
    expect(strahlAufGelaende(w, [-10, 30, 10.5], [-0.995, -0.0998, 0], undefined, 0.4)).toBeNull();
    expect(lesen()).toBe(0);
  });

  it('tastet nur den Abschnitt über der Karte ab', () => {
    const { w, lesen } = gezaehlt(flacheWelt());
    const d = [1, 0.00001, 0];
    expect(strahlAufGelaende(w, [-100, 0.405, 10.5], [d[0], d[1], d[2]], undefined, 0.4)).toBeNull();
    // 64 Felder in Viertelschritten zu je höchstens 16 Ecken; vorher waren es bis zu 128.000.
    expect(lesen()).toBeLessThan(64 * 4 * 16 + 64);
  });

  it('trifft von außerhalb der Karte kommend dasselbe wie von innen', () => {
    const w = flacheWelt();
    for (let y = 18; y <= 22; y++) for (let x = 18; x <= 22; x++) w.hoehen[y * 65 + x] = 4;
    const d = [1, -0.2, 0];
    const l = Math.hypot(...d);
    const r: [number, number, number] = [d[0] / l, d[1] / l, d[2] / l];
    const innen = strahlAufGelaende(w, [5, 6, 20], r);
    const aussen = strahlAufGelaende(w, [-45, 16, 20], r);
    expect(innen).not.toBeNull();
    expect(aussen![0]).toBeCloseTo(innen![0], 3);
    expect(aussen![1]).toBeCloseTo(innen![1], 3);
  });
});

describe('Testwelt', () => {
  it('erzeugt 256 × 256 mit Inseln, Stadt und Schiffen', () => {
    const w = erzeugeTestwelt(7);
    expect(w.hoehen.length).toBe(257 * 257);
    let land = 0;
    for (let i = 0; i < w.boden.length; i++) if (w.boden[i] !== BODEN.wasser) land++;
    expect(land / w.boden.length).toBeGreaterThan(0.15);
    expect(land / w.boden.length).toBeLessThan(0.6);
    expect(w.gebaeude.length).toBeGreaterThan(30);
    expect(w.gebaeude.some((g) => g.art === 'kontor')).toBe(true);
    expect(w.gebaeude.some((g) => g.bau < 1)).toBe(true);
    expect(w.schiffe.length).toBeGreaterThan(3);
    let strassen = 0;
    for (const s of w.strasse) if (s) strassen++;
    expect(strassen).toBeGreaterThan(50);
    // Gebäude stehen eben.
    for (const g of w.gebaeude) {
      const h0 = w.hoehen[g.y * 257 + g.x];
      const h1 = w.hoehen[(g.y + g.groesse) * 257 + g.x + g.groesse];
      expect(h1).toBe(h0);
    }
  });
});
