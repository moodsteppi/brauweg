import { FILTERKLAPPE } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { AUSGAENGE, INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { KAEFIG } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { GARAGE, GARAGENTIEFE, GARTENTORE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { tiefe } from './ebene';
import { mitFreiecke, vonObenZuSehen } from './freiblick';
import { AM_SCHLOSS, durchblickt, gezeigte, kastenUm, LEIB, Rahmen, Schilderblick, SCHILDER_HOECHSTENS, verdeckt, type Leib, type Schild } from './freihalten';
import { baueHaus } from './modelle/haus';
import { SCHILDER } from './modelle/schilder';
import { FENSTERGLAS } from './modelle/zimmer';

/** Über der Katzenklappe: hängt an der Nordwand und schaut nach Süden. */
const SCHILD: Schild = { x: 50, y: 1.5, z: 0.3, dreh: 0, b: 2, h: 0.95 };
/** Wie das Alien schaut: schräg von oben, von Süden nach Norden. Und wie ein Mensch: dicht hinter jemandem, der auf den Ausgang zuläuft. */
const VON_OBEN = { x: 50, y: 40, z: 27 }, VON_HINTEN = { x: 50, y: 2.8, z: 5 };
const steht = (x: number, z: number, y = 0): Leib => ({ x, y, z, ...LEIB });

describe('Verdeckt ein Schild jemanden?', () => {
  it('von hinten gesehen den, der draußen dahinter steht, aber keinen davor oder daneben', () => {
    expect(verdeckt(VON_HINTEN, SCHILD, steht(50, -4), 0.1)).toBe(true);
    expect(verdeckt(VON_HINTEN, SCHILD, steht(50, 1), 0.1)).toBe(false);
    expect(verdeckt(VON_HINTEN, SCHILD, steht(57, -4), 0.1)).toBe(false);
  });
  it('von oben den, der eben draußen herauskommt, aber nie den, der drinnen am Schloss arbeitet', () => {
    expect(verdeckt(VON_OBEN, SCHILD, steht(50, -1.4), 0.1)).toBe(true);
    expect(verdeckt(VON_OBEN, SCHILD, { x: 50, y: 0, z: 0.8, ...AM_SCHLOSS }, 0.1)).toBe(false);
    expect(verdeckt(VON_OBEN, SCHILD, steht(50, -7), 0.1)).toBe(false);
  });
  it('dreht sich mit seiner Wand mit', () => {
    const west: Schild = { ...SCHILD, x: 0.12, z: 29, dreh: Math.PI / 2 };
    expect(verdeckt({ x: 5, y: 2.8, z: 29 }, west, steht(-4, 29), 0.1)).toBe(true);
    expect(verdeckt({ x: 5, y: 2.8, z: 29 }, west, steht(-4, 34), 0.1)).toBe(false);
    // Genau von der Seite ist es nur ein Strich.
    expect(verdeckt({ x: 0.12, y: 2.8, z: 40 }, west, steht(0.12, 20), 0.1)).toBe(false);
  });
});

describe('Schilder geben den Blick frei', () => {
  const laufe = (b: Schilderblick, x: number, bilder: number): number => { for (let i = 0; i < bilder; i++) b.stelle(VON_HINTEN, [steht(x, -4)], 1 / 60); return b.weg[0]!; };
  it('zügig und weich, jedes für sich, und danach kommen sie wieder', () => {
    const b = new Schilderblick([SCHILD, { ...SCHILD, x: 58 }]);
    const erstes = laufe(b, 50, 1);
    expect(erstes).toBeGreaterThan(0.05); expect(erstes).toBeLessThan(0.5);
    expect(laufe(b, 50, 20)).toBeGreaterThan(0.95);
    expect(b.weg[1]).toBe(0);
    for (let i = 0; i < 90; i++) b.stelle(VON_HINTEN, [], 1 / 60);
    expect(b.weg[0]).toBe(0);
  });
  it('flackern nicht, wenn jemand genau an der Kante steht und zuckt', () => {
    // Die Stelle, an der es gerade weicht: Dort hin und her, viel weniger als der Abstand zum Wiederkommen.
    let kante = 58;
    while (!verdeckt(VON_HINTEN, SCHILD, steht(kante, -4), 0.1)) kante -= 0.01;
    const b = new Schilderblick([SCHILD]), werte: number[] = [];
    for (let i = 0; i < 120; i++) werte.push(laufe(b, kante + (i % 2 ? 0.12 : -0.12), 1));
    for (let i = 1; i < werte.length; i++) expect(werte[i]!).toBeGreaterThanOrEqual(werte[i - 1]!);
    expect(werte.at(-1)).toBe(1);
    // Erst ein gutes Stück weiter kommt es zurück.
    expect(laufe(b, kante + 1.5, 120)).toBe(0);
  });
  it('nach dem Wechsel der Güte steht es, wie es war', () => {
    const alt = new Schilderblick([SCHILD]), neu = new Schilderblick([SCHILD]);
    laufe(alt, 50, 30); neu.uebernimm(alt);
    expect(neu.weg).toEqual(alt.weg); expect(neu.weg).not.toBe(alt.weg);
  });
});

describe('Verrät nichts', () => {
  const da = { id: 1, x: 50, y: 0, z: -4, sichtbar: true };
  it('ein Schild weicht nur vor jemandem, der gemeldet ist, gezeichnet wird und hinter nichts Festem steht', () => {
    const wer = (f: typeof da, gemeldet: number[], frei: boolean): number => gezeigte([f], new Set(gemeldet), () => frei, () => false).length;
    expect(wer(da, [1], true)).toBe(1);
    expect(wer(da, [], true)).toBe(0);
    expect(wer({ ...da, sichtbar: false }, [1], true)).toBe(0);
    expect(wer(da, [1], false)).toBe(0);
  });
  it('durch die Glastür über der Katzenklappe sieht man hinaus, durch die Wand über dem Gitter nicht', () => {
    const vor = (art: string, nx: number, nz: number): boolean => { const { a } = AUSGAENGE.find((e) => e.art === art)!; return durchblickt({ x: a.x + nx * 4, y: 3, z: a.z + nz * 4 }, { x: a.x - nx * 2.4, y: 0, z: a.z - nz * 2.4 }, FENSTERGLAS); };
    expect(vor('klappe', 0, 1)).toBe(true);
    expect(vor('gitter', 1, 0)).toBe(false);
    expect(vor('mauerloch', 0, 1)).toBe(false);
  });
  it('fürs Alien zählt nicht, wer ganz hinter einem Möbel steht, wohl aber, wer darauf, daneben oder unter der gläsernen Tischplatte ist', () => {
    // Von Süden flach auf den Kühlschrank: neun Meter hoch, und dahinter ist noch Platz.
    const kamera = { x: 39.4, y: 14, z: 44 };
    expect(vonObenZuSehen(kamera, { x: 39.4, y: 0, z: 24.4 })).toBe(false);
    expect(vonObenZuSehen(kamera, { x: 43.5, y: 0, z: 24.4 })).toBe(true);
    expect(vonObenZuSehen(kamera, { x: 39.4, y: 9, z: 27.1 })).toBe(true);
    expect(vonObenZuSehen({ x: 52, y: 30, z: 50 }, { x: 52, y: 0, z: 36 })).toBe(true);
  });
  it('wer knapp neben dem Bild steht, zählt nicht, und wer am Rand hin und her ruckt, flackert nicht', () => {
    const r = new Rahmen(), bei = (x: number): boolean => r.zeigt(1, [{ x, y: 0.5 }, { x: x + 0.05, y: 0.4 }, null]);
    expect(bei(1.01)).toBe(false);
    expect(bei(0.99)).toBe(true);
    expect([1.02, 0.99, 1.01].map(bei)).toEqual([true, true, true]);
    expect(bei(1.05)).toBe(false);
    expect(bei(1.01)).toBe(false);
    // Jeder für sich, und hinter der Kamera ist er nicht im Bild.
    expect(r.zeigt(2, [null, null])).toBe(false);
  });
  it('wer am Schloss arbeitet, bekommt Platz für das Schloss dazu', () => {
    expect(gezeigte([da], new Set([1]), () => true, () => true)[0]).toMatchObject(AM_SCHLOSS);
  });
});

describe('Die Schilder im Haus', () => {
  it('jeder Ausgang im Haus und jedes Gartentor hat seines, jedes mit eigener Nummer, und ein zweites Haus bringt keine neuen', () => {
    const h = baueHaus({ guete: 'hoch' }), zahl = SCHILDER.length;
    // Beim Klo stehen sie hinten auf dem Spülkasten. Das Wurmloch hat keine: Es leuchtet selbst in seiner Farbe und trägt seine Schlösser am Ring.
    for (const { a, art } of AUSGAENGE) if (art !== 'grabung' && art !== 'wurmloch') expect(SCHILDER.filter((s) => Math.hypot(s.x - a.x, s.z - a.z) < (art === 'toilette' ? 8 : 4) && s.y > a.y - tiefe(a)).length, art).toBeGreaterThanOrEqual(2);
    for (const t of GARTENTORE) expect(SCHILDER.filter((s) => Math.abs((t.achse === 'x' ? s.x : s.z) - t.bei) < 0.2 && Math.abs((t.achse === 'x' ? s.z : s.x) - (t.von + t.bis) / 2) < 0.2)).toHaveLength(1);
    // Der Käfig in der Garage hat eines. Es wird fast zuletzt gebaut: Wäre die Liste voll, fehlte es.
    expect(SCHILDER.filter((s) => Math.hypot(s.x - KAEFIG.x, s.z - KAEFIG.z) < 2.5 && s.y > KAEFIG.hoehe - GARAGENTIEFE - 0.5)).toHaveLength(1);
    // Die Garage wird in ihrem Plan gebaut und erst dann hingestellt: Am Abfluss hängen sie an ihrer hinteren Wand und schauen in die Garage, und im Plan bleibt keines zurück.
    const abfluss = SCHILDER.filter((s) => s.x > GARAGE.x0 && Math.abs(s.z - GARAGE.z0) < 0.3);
    expect(abfluss).toHaveLength(2); for (const s of abfluss) { expect(Math.cos(s.dreh)).toBeCloseTo(1); expect(s.y).toBeGreaterThan(-GARAGENTIEFE); }
    // Dort liegt der Plan der Garage: Bliebe ein Schild stehen, wäre es hier. Die beiden am Filter hängen wirklich im Terrarienraum.
    expect(SCHILDER.filter((s) => s.x > TERRARIENRAUM.x0 && s.x < TERRARIENRAUM.x1 && s.z > TERRARIENRAUM.z0 && s.z < TERRARIENRAUM.z1 && Math.hypot(s.x - FILTERKLAPPE.x, s.z - FILTERKLAPPE.z) > 3)).toEqual([]);
    expect(zahl).toBeLessThanOrEqual(SCHILDER_HOECHSTENS);
    // Jede Nummer kommt in den Modellen vor, und jede Ecke damit liegt an ihrem Schild.
    const nummern = new Set<number>(), v = new Vector3(); h.gruppe.updateMatrixWorld(true);
    h.gruppe.traverse((o) => {
      const halb = o instanceof Mesh ? o.geometry.getAttribute('aHalb') : undefined, ort = halb && (o as Mesh).geometry.getAttribute('position');
      if (!halb || !ort) return;
      for (let i = 0; i < halb.count; i++) {
        const nr = Math.round(halb.getW(i) * 255);
        if (nr === 0) continue;
        nummern.add(nr);
        const s = SCHILDER[nr - 1]!;
        v.fromBufferAttribute(ort, i).applyMatrix4(o.matrixWorld);
        expect(Math.hypot(v.x - s.x, v.y - s.y - s.h / 2, v.z - s.z), `Schild ${nr}`).toBeLessThan(1.5);
      }
    });
    expect([...nummern].sort((a, b) => a - b)).toEqual(SCHILDER.map((_, i) => i + 1));
    h.entsorgen();
    baueHaus({ guete: 'niedrig' }).entsorgen();
    expect(SCHILDER).toHaveLength(zahl);
  }, 60_000);
  it('steht das Alien über dem Haus, hängt an keinem Ausgang ein Schild vor dem, der daran arbeitet: Es muss dafür gar nicht erst weichen', () => {
    baueHaus({ guete: 'niedrig' }).entsorgen();
    for (const { a, art } of AUSGAENGE) if (art !== 'grabung' && art !== 'fenster') for (const daneben of [-6, 0, 6]) {
      const kamera = { x: Math.min(INNEN.x1 - 1, Math.max(INNEN.x0 + 1, a.x + daneben)), y: 34, z: Math.min(INNEN.z1, a.z + 4) + 22 };
      expect(SCHILDER.filter((s) => verdeckt(kamera, s, { ...a, ...LEIB }, 0)), `${art} ${daneben}`).toEqual([]);
    }
  });
  it('im Zusatz weichen Schilder auch ohne eigene Figur: Das Alien hat keine', () => {
    const text = mitFreiecke('mat4 stueckLage; void main() {}');
    expect(text).toContain(`uniform vec4 uFreiSchild[${SCHILDER_HOECHSTENS / 4}]`);
    expect(text.indexOf('uFreiSchild[schild')).toBeGreaterThan(0);
    expect(text.indexOf('uFreiSchild[schild')).toBeLessThan(text.indexOf('if (uFreiFigur.w <= 0.0) return;'));
    expect(text).not.toMatch(/SCHILDER|SCHILDWEG/);
  });
});

describe('Das Rechteck um jemanden im Bild', () => {
  const flach = (p: { x: number; y: number }): { x: number; y: number } => ({ x: p.x / 10, y: 1 - p.y / 10 });
  it('umfasst ihn von den Füßen bis zum Scheitel', () => {
    const k = kastenUm({ x: 5, y: 0, z: 0, halb: 0.5, hoch: 1 }, flach)!;
    for (const [ist, soll] of [[k.x0, 0.45], [k.x1, 0.55], [k.y0, 0.9], [k.y1, 1]] as const) expect(ist).toBeCloseTo(soll);
  });
  it('ist so breit wie der Kreis und nicht wie das Quadrat darum, auch schräg gesehen', () => {
    const k = kastenUm({ x: 5, y: 0, z: 0, halb: 1, hoch: 0 }, (p) => ({ x: (p.x + p.z) / Math.SQRT2 / 10, y: 0.5 }))!;
    expect(k.x1 - k.x0).toBeCloseTo(0.2);
  });
  it('gibt es nicht, wenn er neben dem Bild oder hinter der Kamera ist', () => {
    expect(kastenUm(steht(20, 0), flach)).toBeNull();
    expect(kastenUm(steht(5, 0), () => null)).toBeNull();
  });
});
