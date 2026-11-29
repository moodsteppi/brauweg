import { describe, expect, it } from 'vitest';

import { bodenhoehe } from '../hoehe';
import type { Karte } from '../karte';
import { TESTBAHN_HOEHE } from '../testbahnen';
import { type Netzdaten, type Streifenstueck, gelaendenetz, randhoehe, streifennetz } from './gelaendenetz';
import { BURGTOR } from './probe-bahn';

type Hoehenkarte = Pick<Karte, 'breite' | 'hoehe' | 'hoehen'>;

/** Normale eines Dreiecks aus seinen drei Ecken (nicht normiert). */
function dreiecksnormale(n: Netzdaten, a: number, b: number, c: number): [number, number, number] {
  const o = n.orte;
  const e1 = [o[b * 3] - o[a * 3], o[b * 3 + 1] - o[a * 3 + 1], o[b * 3 + 2] - o[a * 3 + 2]];
  const e2 = [o[c * 3] - o[a * 3], o[c * 3 + 1] - o[a * 3 + 1], o[c * 3 + 2] - o[a * 3 + 2]];
  return [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
}

describe('Geländenetz einer flachen Bahn', () => {
  const netz = gelaendenetz(BURGTOR);

  it('ist ein einziges Viereck auf Höhe 0 — wie die Fläche der Stilprobe', () => {
    expect(netz.flach).toBe(true);
    expect(netz.boden.orte).toHaveLength(4 * 3);
    expect(netz.boden.index).toHaveLength(6);
    for (let i = 0; i < 4; i += 1) expect(netz.boden.orte[i * 3 + 1]).toBe(0);
    expect(netz.waende.index).toHaveLength(0);
  });

  it('legt die Kachel wie die Stilprobe: von der Bahnmitte aus, eine je vier Einheiten', () => {
    // Ecke Nordwest (0, 0): u = −breite/8, v = +hoehe/8.
    expect(netz.boden.uv[0]).toBeCloseTo(-BURGTOR.breite / 8, 6);
    expect(netz.boden.uv[1]).toBeCloseTo(BURGTOR.hoehe / 8, 6);
  });

  it('hat an jeder Kante ein einziges, ebenes Randstück', () => {
    for (const kante of [netz.rand.n, netz.rand.s, netz.rand.w, netz.rand.o]) {
      expect(kante).toHaveLength(1);
      expect(kante[0].hVon).toBe(0);
      expect(kante[0].hBis).toBe(0);
    }
    expect(netz.rand.n[0].bis).toBe(BURGTOR.breite);
    expect(netz.rand.w[0].bis).toBe(BURGTOR.hoehe);
  });
});

describe('Geländenetz einer Bahn mit Höhe', () => {
  const karte = TESTBAHN_HOEHE;
  const netz = gelaendenetz(karte);
  const ecken = netz.boden.orte.length / 3;

  it('jede Ecke liegt auf der Bodenhöhe der Physik — von innen ihrer Zelle gesehen', () => {
    expect(ecken % 4).toBe(0);
    let geprueft = 0;
    for (let zelle = 0; zelle < ecken / 4; zelle += 1) {
      // Die Mitte der Zelle aus ihren vier Ecken.
      let mx = 0;
      let mz = 0;
      for (let e = 0; e < 4; e += 1) {
        mx += netz.boden.orte[(zelle * 4 + e) * 3] / 4;
        mz += netz.boden.orte[(zelle * 4 + e) * 3 + 2] / 4;
      }
      for (let e = 0; e < 4; e += 1) {
        const i = zelle * 4 + e;
        const x = netz.boden.orte[i * 3];
        const y = netz.boden.orte[i * 3 + 1];
        const z = netz.boden.orte[i * 3 + 2];
        // Ein Haar zur Zellenmitte gerückt: Dort muss die Physik (fast) dieselbe Höhe sehen.
        const px = x + Math.sign(mx - x) * 1e-4;
        const pz = z + Math.sign(mz - z) * 1e-4;
        expect(Math.abs(y - bodenhoehe(karte.hoehen, px, pz)), `Ecke bei ${x}/${z}`).toBeLessThan(1e-3);
        geprueft += 1;
      }
    }
    expect(geprueft).toBeGreaterThan(1000);
  });

  it('die Zellenmitte liegt auf der Bodenhöhe (Plateau und Rampe sind in der Zelle eben)', () => {
    // Auf dem Plateau (Höhe 1) und mitten auf der Rampe (Höhe 0,5 bei y = 18).
    const mitte = (x: number, z: number): number => {
      for (let zelle = 0; zelle < ecken / 4; zelle += 1) {
        const o = netz.boden.orte;
        const x0 = o[zelle * 12];
        const z0 = o[zelle * 12 + 2];
        const x1 = o[zelle * 12 + 3];
        const z1 = o[zelle * 12 + 8];
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return (o[zelle * 12 + 1] + o[zelle * 12 + 4] + o[zelle * 12 + 7] + o[zelle * 12 + 10]) / 4;
      }
      return NaN;
    };
    expect(mitte(2.25, 12.25)).toBeCloseTo(1, 5);
    expect(mitte(7.25, 18.25)).toBeCloseTo(bodenhoehe(karte.hoehen, 7.25, 18.25), 5);
    expect(mitte(7.25, 24.25)).toBeCloseTo(0, 5);
  });

  it('die Gitterlinien laufen durch jede Kante von Plateau und Rampe', () => {
    for (const t of karte.hoehen ?? []) {
      if (t.art === 'huegel') continue;
      for (const x of [t.x, t.x + t.w]) expect(netz.xs.some((l) => Math.abs(l - x) < 1e-6)).toBe(true);
      for (const y of [t.y, t.y + t.h]) expect(netz.ys.some((l) => Math.abs(l - y) < 1e-6)).toBe(true);
    }
  });

  it('an der Stufe des Plateaus steht eine Wand von 0 bis 1', () => {
    // Vorderkante des Plateaus bei y = 16, links der Rampe (x < 5): unten Bahnnull, oben Höhe 1.
    const w = netz.waende;
    let gefunden = false;
    for (let v = 0; v < w.orte.length / 3; v += 4) {
      const beiKante = [0, 1, 2, 3].every((k) => Math.abs(w.orte[(v + k) * 3 + 2] - 16) < 1e-6 && w.orte[(v + k) * 3] <= 5 + 1e-6);
      if (!beiKante) continue;
      gefunden = true;
      const hoehen = [0, 1, 2, 3].map((k) => w.orte[(v + k) * 3 + 1]);
      expect(Math.min(...hoehen)).toBeCloseTo(0, 5);
      expect(Math.max(...hoehen)).toBeCloseTo(1, 5);
      // Die Wand schaut nach Süden (+z), zur tieferen Seite.
      expect(w.normalen[v * 3 + 2]).toBe(1);
    }
    expect(gefunden).toBe(true);
  });

  it('jede Wand ist so gedreht, dass ihre Vorderseite in Richtung ihrer Normale schaut', () => {
    const w = netz.waende;
    expect(w.index.length).toBeGreaterThan(0);
    for (let i = 0; i < w.index.length; i += 3) {
      const a = w.index[i];
      const n = dreiecksnormale(w, a, w.index[i + 1], w.index[i + 2]);
      const punkt = n[0] * w.normalen[a * 3] + n[1] * w.normalen[a * 3 + 1] + n[2] * w.normalen[a * 3 + 2];
      expect(punkt).toBeGreaterThanOrEqual(0);
    }
  });

  it('der Boden schaut überall nach oben', () => {
    const b = netz.boden;
    for (let i = 0; i < b.index.length; i += 3) {
      expect(dreiecksnormale(b, b.index[i], b.index[i + 1], b.index[i + 2])[1]).toBeGreaterThan(0);
    }
    for (let i = 0; i < ecken; i += 1) expect(b.normalen[i * 3 + 1]).toBeGreaterThan(0.5);
  });

  it('das Randprofil folgt dem Boden: Das Plateau reicht an West- und Ostkante', () => {
    expect(randhoehe(netz.rand.w, 13)).toBeCloseTo(1, 5);
    expect(randhoehe(netz.rand.o, 15)).toBeCloseTo(1, 5);
    expect(randhoehe(netz.rand.w, 24)).toBeCloseTo(0, 5);
    expect(randhoehe(netz.rand.s, 7)).toBeCloseTo(0, 5);
  });
});

describe('Hügel und Mulde', () => {
  const karte: Hoehenkarte = { breite: 10, hoehe: 10, hoehen: [{ art: 'huegel', x: 5, y: 5, r: 3, hoch: 0.8 }] };
  const netz = gelaendenetz(karte);

  it('sind weich: keine einzige Wand', () => {
    expect(netz.waende.index).toHaveLength(0);
  });

  it('der Gipfel liegt auf der Hügelhöhe', () => {
    let hoch = -Infinity;
    for (let i = 1; i < netz.boden.orte.length; i += 3) hoch = Math.max(hoch, netz.boden.orte[i]);
    expect(hoch).toBeCloseTo(0.8, 3);
  });
});

describe('Streifen (Bande, Deckleiste, Sockel)', () => {
  const lage = { ax: 0, az: 0, rx: 1, rz: 0, qx: 0, qz: 1, q0: -0.5, q1: 0, mitte: 6 };

  it('ein ebenes Stück ist ein Quader ohne Boden: zwei Seiten, ein Deckel, zwei Stirnen', () => {
    const stueck: Streifenstueck = { von: -0.5, bis: 12.5, untenVon: 0, untenBis: 0, obenVon: 0.5, obenBis: 0.5 };
    const netz = streifennetz([stueck], lage, 0.5);
    expect(netz.orte).toHaveLength(5 * 4 * 3);
    expect(netz.index).toHaveLength(5 * 6);
    const ys = Array.from({ length: 20 }, (_, i) => netz.orte[i * 3 + 1]);
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBe(0.5);
    const zs = Array.from({ length: 20 }, (_, i) => netz.orte[i * 3 + 2]);
    expect(Math.min(...zs)).toBe(-0.5);
    expect(Math.max(...zs)).toBe(0);
  });

  it('zwischen zwei Stücken, die nahtlos anschließen, steht keine Stirn', () => {
    const a: Streifenstueck = { von: 0, bis: 4, untenVon: 0, untenBis: 0, obenVon: 0.5, obenBis: 0.5 };
    const b: Streifenstueck = { von: 4, bis: 8, untenVon: 0, untenBis: 1, obenVon: 0.5, obenBis: 1.5 };
    // Je Stück zwei Seiten und ein Deckel, dazu nur die beiden äußeren Stirnen.
    expect(streifennetz([a, b], lage, 0.5).index).toHaveLength((3 + 3 + 2) * 6);
  });

  it('an einem Sprung stehen beide Stirnen', () => {
    const a: Streifenstueck = { von: 0, bis: 4, untenVon: 0, untenBis: 0, obenVon: 0.5, obenBis: 0.5 };
    const b: Streifenstueck = { von: 4, bis: 8, untenVon: 1, untenBis: 1, obenVon: 1.5, obenBis: 1.5 };
    expect(streifennetz([a, b], lage, 0.5).index).toHaveLength((3 + 3 + 4) * 6);
  });

  it('jede Fläche ist zu ihrer Normale gedreht', () => {
    const stueck: Streifenstueck = { von: 0, bis: 4, untenVon: 0, untenBis: 1, obenVon: 0.5, obenBis: 1.5 };
    const netz = streifennetz([stueck], lage, 0.5);
    for (let i = 0; i < netz.index.length; i += 3) {
      const a = netz.index[i];
      const n = dreiecksnormale(netz, a, netz.index[i + 1], netz.index[i + 2]);
      expect(n[0] * netz.normalen[a * 3] + n[1] * netz.normalen[a * 3 + 1] + n[2] * netz.normalen[a * 3 + 2]).toBeGreaterThan(0);
    }
  });
});
