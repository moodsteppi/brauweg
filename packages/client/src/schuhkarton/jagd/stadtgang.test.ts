// @vitest-environment node
/**
 * Der Weg nach Tropfstadt: Man läuft durch die fehlende Fliese wie durch eine offene Tür. Gerechnet wird Takt für Takt mit den Regeln des Kerns, gezeigt Bild für Bild wie im Spiel;
 * weder die Figur noch die Kamera noch ihr Blick darf dabei springen, wie schräg und mit welchem Blick auch immer jemand hindurchläuft.
 */
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { FEST, istFrei } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { BAUCH, imStadt, PFLASTER, STADTEINGANG, STADTRAND, stadtOrt, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Lauffigur, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { bildhoehe, hoeheWie } from './ebene';
import { Freiblick } from './freiblick';
import { WANNENFRONT } from './freiblick-bad';
import { kurz, Menschkamera, type Kameralage } from './kamera';
import { ausDerStadt, ausStadtbild, durchsLoch, imHohlraum, insStadtbild } from './stadtblick';

const JE_TAKT = 3, BILD = DT / JE_TAKT;
interface Bild { figur: Punkt3; drin: boolean; kamera: Kameralage; f: Lauffigur }
interface Lauf { seiten?: number; blick?: number; springt?: (i: number) => boolean }
/** Läuft von `start`, wohin `wohin` je Takt zeigt; davor steht sie eine halbe Sekunde. */
function laufe(start: Punkt3, takte: number, wohin: (i: number, f: Lauffigur) => Punkt, { seiten = 2, blick = 0, springt = () => false }: Lauf = {}): Bild[] {
  const kamera = new Menschkamera(), bilder: Bild[] = [];
  kamera.neu(blick);
  let alt = neueLauffigur(start), f = alt;
  for (let i = -10; i < takte; i++) {
    alt = f;
    f = menschSchritt(f, { ...(i < 0 ? { x: 0, z: 0 } : wohin(i, f)), springen: i >= 0 && springt(i) }, DT, FEST).figur;
    for (let k = 1; k <= JE_TAKT; k++) {
      const t = k / JE_TAKT, y = hoeheWie(alt.y, f.y) + (f.y - hoeheWie(alt.y, f.y)) * t, ort = { x: alt.x + (f.x - alt.x) * t, y, z: alt.z + (f.z - alt.z) * t }, figur = { ...ort, y: bildhoehe(ort) };
      bilder.push({ figur, drin: imStadt(y), f, kamera: { ...kamera.bild(BILD, { ...figur, winkel: f.winkel, tempo: f.tempo, stadt: imStadt(y) }, seiten) } });
    }
  }
  return bilder;
}
interface Ruck { figur: number; kamera: number; blick: number }
function ruck(bilder: readonly Bild[]): Ruck {
  const r: Ruck = { figur: 0, kamera: 0, blick: 0 };
  for (const [i, b] of bilder.entries()) {
    const a = bilder[i - 1];
    if (!a || i < 6) continue;
    const weg = (p: Punkt3, q: Punkt3): number => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    r.figur = Math.max(r.figur, weg(a.figur, b.figur));
    r.kamera = Math.max(r.kamera, weg(a.kamera.ort, b.kamera.ort));
    r.blick = Math.max(r.blick, Math.abs(kurz(b.kamera.gier - a.kamera.gier)), Math.abs(b.kamera.neigung - a.kamera.neigung));
  }
  return r;
}
const E = STADTEINGANG, VOR: Punkt3 = { x: E.x, y: 0, z: E.z - 4 }, DRIN = stadtOrt(0, PFLASTER, 4), hinein = (): Punkt => ({ x: 0, z: 1 }), hinaus = (): Punkt => ({ x: 0, z: -1 });
const BADBODEN = { x0: BAD.x0 + 1, x1: BAD.x1 - 1, z0: BAD.z0 + 1, z1: BAD.z1 - 1 } as const;
const FORMATE = [['quer', 844 / 390], ['hochkant', 390 / 844]] as const;
/** So weit kommt eine Figur in einem Bild höchstens, auch im Fallen. */
const SCHRITT = MENSCH.tempo * BILD * 1.02;

describe('durch die fehlende Fliese', () => {
  it.each(FORMATE)('geradeaus hinein: Figur, Kamera und Blick gehen in einem Zug hindurch, %s', (_, seiten) => {
    const b = laufe(VOR, 34, hinein, { seiten }), r = ruck(b), ende = b.at(-1)!;
    expect(b[0]!.drin).toBe(false); expect(ende.drin).toBe(true);
    expect(r.figur).toBeLessThan(SCHRITT + 0.12); expect(r.kamera).toBeLessThan(0.18); expect(r.blick).toBeLessThan(0.02);
    // Die Kamera geht wirklich durch die Öffnung und nicht durch die Fliesen daneben oder darüber.
    const i = b.findIndex((e) => e.kamera.ort.z > E.z), o = ausStadtbild(b[i]!.kamera.ort);
    expect(Math.abs(o.x)).toBeLessThan(E.b / 2 - 0.15); expect(o.y - TORHOEHE).toBeLessThan(E.h - 0.12);
    for (const e of b) expect(durchsLoch(e.kamera.ort, { ...e.figur, y: e.figur.y + 0.7 })).toBe(true);
    expect(imHohlraum(ende.kamera.ort)).toBe(true);
  });
  it.each(FORMATE)('und genauso wieder hinaus, mit dem Blick nach draußen, %s', (_, seiten) => {
    const b = laufe(DRIN, 40, hinaus, { seiten, blick: Math.PI }), r = ruck(b), ende = b.at(-1)!;
    expect(b[0]!.drin).toBe(true); expect(ende.drin).toBe(false);
    expect(r.figur).toBeLessThan(SCHRITT + 0.12); expect(r.kamera).toBeLessThan(0.18); expect(r.blick).toBeLessThan(0.02);
    for (const e of b) expect(durchsLoch(e.kamera.ort, { ...e.figur, y: e.figur.y + 0.7 })).toBe(true);
    expect(ende.kamera.ort.z).toBeLessThan(E.z);
  });
  it('die Front steht dabei die ganze Zeit und löst sich nur auf, wenn jemand um die Ecke ist', () => {
    const frei = new Freiblick(), k = new PerspectiveCamera(62, 0.5, 0.12, 140);
    const weg = ({ kamera, figur }: Pick<Bild, 'figur'> & { kamera: Pick<Kameralage, 'ort'> }): number => { k.position.set(kamera.ort.x, kamera.ort.y, kamera.ort.z); k.lookAt(figur.x, figur.y + 0.7, figur.z); frei.stelle(k, figur, 390, 844, false, 0); return frei.anteil(WANNENFRONT); };
    for (const e of [...laufe(VOR, 34, hinein), ...laufe(DRIN, 40, hinaus, { blick: Math.PI })]) expect(weg(e)).toBe(0);
    const inDerGasse = insStadtbild({ x: 5, y: PFLASTER, z: 1.6 });
    expect(weg({ figur: inDerGasse, kamera: { ort: insStadtbild({ x: 7, y: 1.4, z: 1.6 }) } })).toBe(0);
    expect(weg({ figur: inDerGasse, kamera: { ort: insStadtbild({ x: 5, y: 1.4, z: -1 }) } })).toBeGreaterThan(0.9);
  });
  it('schräg, im Sprung und mit jedem Blick: Nie springt etwas', () => {
    let hindurch = 0;
    for (const [, seiten] of FORMATE) for (const blick of [-2.4, -1.4, -0.7, 0, 0.5, 1.2, 2, 3.1]) for (const schraeg of [-0.6, 0, 0.5]) for (const springen of [false, true]) {
      const b = laufe({ x: E.x - schraeg * 2.6, y: 0, z: E.z - 2.6 }, 60, (i) => (i < 26 ? { x: schraeg * 0.85, z: 0.85 } : i < 32 ? { x: 0, z: 0 } : { x: -schraeg * 0.5, z: -0.85 }), { seiten, blick, springt: (i) => springen && i % 9 === 4 }), r = ruck(b), wo = `Blick ${blick}, schräg ${schraeg}, ${seiten < 1 ? 'hochkant' : 'quer'}, ${springen ? 'springt' : 'läuft'}`;
      if (b.some((e) => e.drin)) hindurch++;
      expect(r.figur, wo).toBeLessThan(0.36); expect(r.kamera, wo).toBeLessThan(0.4); expect(r.blick, wo).toBeLessThan(0.3);
    }
    expect(hindurch).toBeGreaterThan(60);
  });
});

describe('die Kamera in Tropfstadt', () => {
  it('bleibt im Hohlraum, unter dem Becken und nah an der Figur, wohin man auch schaut', () => {
    for (const [, seiten] of FORMATE) for (const start of [stadtOrt(0, PFLASTER, 3), stadtOrt(4, PFLASTER, 4.9), stadtOrt(8.2, PFLASTER, 3.4), stadtOrt(10.9, PFLASTER, 3.4), stadtOrt(5, PFLASTER, 1.35), stadtOrt(-1.2, PFLASTER, 5), stadtOrt(4.9, PFLASTER + 1.4, 0.5)]) for (let w = 0; w < 8; w++) {
      const e = laufe(start, 30, () => ({ x: 0, z: 0 }), { seiten, blick: (w * Math.PI) / 4 }).at(-1)!, o = ausStadtbild(e.kamera.ort), wo = `${start.x} ${start.z}, Blick ${w}`;
      expect(o.x > STADTRAND.x0 && o.x < STADTRAND.x1 && o.z > STADTRAND.z0 && o.z < STADTRAND.z1 && o.y > 0.4, wo).toBe(true);
      if (o.x > BAUCH.x0 && o.x < BAUCH.x1 && o.z > BAUCH.z0 && o.z < BAUCH.z1) expect(o.y, wo).toBeLessThan(BAUCH.y - 0.15);
      expect(Math.hypot(e.kamera.ort.x - e.figur.x, e.kamera.ort.z - e.figur.z), wo).toBeLessThan(3);
    }
  });
});

describe('wer im Bad steht', () => {
  // Rutscht die Kamera durch die Wannenwand in den Hohlraum, glaubt das Bild, man sei in Tropfstadt: Dann ist das ganze Haus weg und der Himmel steht im Bad.
  it.each(FORMATE)('sieht nie aus der Stadt heraus, wo er auch steht und wohin er auch schaut, %s', (_, seiten) => {
    const k = new Menschkamera(), falsch: string[] = [];
    let gefragt = 0;
    for (let x = BADBODEN.x0; x < BADBODEN.x1; x += 0.9) for (let z = BADBODEN.z0; z < BADBODEN.z1; z += 0.9) for (let gier = -3; gier < 3.1; gier += 0.4) {
      if (!istFrei(x, 0, z, FEST)) continue;
      const f = { x, y: 0, z };
      k.neu(gier);
      const { ort } = k.bild(0, { ...f, winkel: gier, tempo: 0 }, seiten);
      gefragt++;
      // Durch die fehlende Fliese darf sie zurückstehen: Dann sieht sie ihn auch durch das Loch.
      if (ausDerStadt(ort, f) && !durchsLoch(ort, { ...f, y: 0.6 }, 0.6)) falsch.push(`${x.toFixed(1)}/${z.toFixed(1)} ${gier.toFixed(1)}`);
    }
    expect(gefragt).toBeGreaterThan(2000);
    expect(falsch).toEqual([]);
  });
  it('und hinter der Wanne heißt nicht darin: Nur wer vor der Front steht, wird durch das Loch gesehen', () => {
    const drin = insStadtbild({ x: 0, y: PFLASTER + 1.2, z: 1 });
    expect(ausDerStadt(drin, { x: E.x, y: 0, z: E.z - 1.5 })).toBe(true);
    expect(ausDerStadt(drin, { x: 23, y: 0, z: 58.6 })).toBe(false);
    expect(ausDerStadt({ x: E.x, y: 1, z: E.z - 3 }, { x: E.x, y: 0, z: E.z - 1 })).toBe(false);
  });
});
