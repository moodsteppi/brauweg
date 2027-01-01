// @vitest-environment jsdom
/** Das Mauerwerk der Garage: Türen bleiben frei, kein Stein steht im Zimmer, der Plan ist jedes Mal derselbe, und die gesprühte Spinne steht Zeichen für Zeichen da. */
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { GARAGE_MASS as GARAGE } from '@brauweg/schuhkarton-kern/jagd/garagenplan';

import { baueHaus } from './haus';
import { SPINNEN, spinnenbreite, SCHRIFT, striche, ZEILEN } from './steinspinne';
import { inhalt, KREIDE, laengs, steinplan, TIEFEN, type Aussparung, type Himmel, type Stein } from './steinwand';

const HIMMEL = ['nord', 'sued', 'west', 'ost'] as const, HOCH = 12.7;
const lang = (h: Himmel): number => (h === 'nord' || h === 'sued' ? GARAGE.x1 - GARAGE.x0 : GARAGE.z1 - GARAGE.z0);
const plan = (h: Himmel, auf: readonly Aussparung[] = [], fein = true): ReturnType<typeof steinplan> => steinplan(h, 'wand', lang(h), HOCH, auf, fein);
const flaeche = (p: readonly (readonly [number, number])[]): number => inhalt(p.map(([x, y]) => ({ x, y })));
/** Wie viel eines Vielecks in einem Rechteck liegt, an einem Raster abgezählt. */
const trifft = (s: Stein, o: Aussparung): boolean => {
  const p = s.kante;
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
    const x = o.a + ((o.b - o.a) * i) / 24, y = o.unten + ((o.oben - o.unten) * j) / 24;
    if (p.every((e, n) => { const f = p[(n + 1) % p.length]!; return (f[0] - e[0]) * (y - e[1]) - (f[1] - e[1]) * (x - e[0]) > 1e-6; })) return true;
  }
  return p.some(([x, y]) => x > o.a + 1e-6 && x < o.b - 1e-6 && y > o.unten + 1e-6 && y < o.oben - 1e-6);
};
/** So eine Tür kommt zwischen Bad und Garage dazu. */
const TUER: Aussparung = { a: laengs('west', 55.4), b: laengs('west', 52.2), unten: 0, oben: 4.6 };

describe('Steinwand', () => {
  it('eine Aussparung bleibt frei, in jeder Wand, an jeder Stelle', () => {
    for (const h of HIMMEL) for (const fein of [true, false]) for (const a of [2.1, 6.3, 9.8]) {
      const o = { a, b: a + 2.7, unten: 1.2, oben: 5.3 }, p = plan(h, [o], fein);
      expect(p.steine.filter((s) => trifft(s, o)), `${h} ${a}`).toHaveLength(0);
      // Auch der Grund der Fugen hört dort auf, und von Ziegeln und Nischen ist nichts darin.
      for (const g of p.grund) expect(g.b <= o.a + 1e-9 || g.a >= o.b - 1e-9 || g.oben <= o.unten + 1e-9 || g.unten >= o.oben - 1e-9).toBe(true);
      for (const { ecken } of p.ziegel) expect(ecken.some(([x, y]) => x > o.a && x < o.b && y > o.unten && y < o.oben)).toBe(false);
      for (const n of p.nischen) expect(n.some(([x, y]) => x > o.a && x < o.b && y > o.unten && y < o.oben)).toBe(false);
    }
  });

  it('kommt eine Tür dazu, bleiben alle Steine liegen, die sie nicht berührt', () => {
    const ohne = plan('west'), mit = plan('west', [TUER]), wie = (s: Stein): string => JSON.stringify([s.kante, s.vorn, s.ton, s.fase, s.tiefe(...s.vorn[0]!)]);
    const da = new Set(mit.steine.map(wie)), fern = ohne.steine.filter((s) => s.kante.every(([x, y]) => x < TUER.a - 0.6 || x > TUER.b + 0.6 || y > TUER.oben + 0.6) && !(s.kante.some(([x]) => x < TUER.a) && s.kante.some(([x]) => x > TUER.b)));
    expect(fern.length).toBeGreaterThan(25);
    expect(fern.filter((s) => !da.has(wie(s)))).toHaveLength(0);
    // Und um sie herum liegen glatte Steine: Dort setzt der Rahmen an.
    for (const s of mit.steine) if (s.kante.some(([x, y]) => Math.abs(x - TUER.a) < 0.05 && y < TUER.oben)) expect(s.glatt).toBe(true);
  });

  it('kein Stein steht vor der Wand, keiner liegt zu tief, und alle sind so groß, dass man sie Steine nennt', () => {
    for (const h of HIMMEL) for (const s of plan(h).steine) {
      for (const [x, y] of s.vorn) { expect(s.tiefe(x, y)).toBeGreaterThanOrEqual(TIEFEN.vorn); expect(s.tiefe(x, y)).toBeLessThanOrEqual(TIEFEN.stein + 1e-9); }
      if (s.spitze) expect(s.spitze[2]).toBeGreaterThanOrEqual(TIEFEN.vorn - 1e-9);
      expect(flaeche(s.vorn)).toBeGreaterThan(0); expect(flaeche(s.kante)).toBeGreaterThan(flaeche(s.vorn));
    }
    for (const h of HIMMEL) { const p = plan(h), gross = p.steine.filter((s) => flaeche(s.kante) > 0.8); expect(gross.length / p.steine.length, h).toBeGreaterThan(0.45); expect(p.spalten.length, h).toBeGreaterThan(5); expect(p.nischen.length, h).toBeGreaterThan(0); expect(p.ziegel.length, h).toBeGreaterThan(8); }
  });

  it('kein Stein liegt in einem anderen, auch wo einer fehlt und die Nachbarn weit weg sind', () => {
    for (const h of HIMMEL) for (const fein of [true, false]) for (const stock of ['fuss', 'wand'] as const) {
      const { steine } = steinplan(h, stock, lang(h), HOCH, [], fein);
      for (const s of steine) for (const o of steine) if (s !== o) {
        // Bruchstücke eines Steins teilen sich eine Naht: Genau darauf dürfen ihre Ecken liegen.
        const drin = s.vorn.filter(([x, y]) => o.kante.every(([a, b], i) => { const f = o.kante[(i + 1) % o.kante.length]!; return (f[0] - a) * (y - b) - (f[1] - b) * (x - a) > 1e-6; }));
        expect(drin, `${h} ${stock} ${fein}`).toHaveLength(0);
      }
    }
  });

  it('Kreide und Farbe liegen auf glatten Steinen', () => {
    for (const h of HIMMEL) { const p = plan(h); for (const [bild, w, y] of KREIDE[h]) { const x = laengs(h, w), s = p.steine.find((e) => e.kante.every(([a, b], i) => { const f = e.kante[(i + 1) % e.kante.length]!; return (f[0] - a) * (y - b) - (f[1] - b) * (x - a) >= 0; })); if (s) expect(s.glatt, `${h} ${bild}`).toBe(true); } }
  });

  it('gewürfelt wird mit Samen: Zweimal gebaut ist zweimal dasselbe', () => {
    for (const h of HIMMEL) expect(JSON.stringify(plan(h, [TUER]))).toBe(JSON.stringify(plan(h, [TUER])));
    for (const datei of ['steinwand.ts', 'steingruen.ts', 'steinspinne.ts']) expect(readFileSync(`${__dirname}/${datei}`, 'utf8')).not.toMatch(/Math\.random/);
  });
});

describe('Die gesprühte Spinne', () => {
  it('hat jedes Zeichen der Vorlage: 22 Zeilen, 232 Zeichen, und für jedes ein Bild', () => {
    expect(ZEILEN).toHaveLength(22);
    expect(ZEILEN.join('').replaceAll(' ', '')).toHaveLength(232);
    for (const zeichen of new Set(ZEILEN.join('').replaceAll(' ', ''))) { expect(SCHRIFT[zeichen], zeichen).toMatch(/^[0-9a-f]{32}$/); expect(SCHRIFT[zeichen]).not.toMatch(/^0+$/); }
    // Die Zeilen, an denen man sie erkennt: der Leib und der Ansatz der Beine.
    expect(ZEILEN[5]).toBe("        d7 j$$Z$$Sii:· d'"); expect(ZEILEN[10]).toBe('    ,g%¬,.j$$$?i:·,iS$jp _');
  });

  it('die Rechtecke decken genau die Punkte der Zeichen, keinen doppelt', () => {
    const an = new Set<string>();
    for (const { x, y, b, h } of striche()) for (let u = x; u < x + b; u++) for (let v = y; v < y + h; v++) { expect(an.has(`${u}/${v}`)).toBe(false); an.add(`${u}/${v}`); }
    let soll = 0;
    ZEILEN.forEach((text, zeile) => [...text].forEach((zeichen, spalte) => { const bild = SCHRIFT[zeichen]; if (bild) for (let v = 0; v < 16; v++) for (let u = 0; u < 8; u++) if ((parseInt(bild.slice(v * 2, v * 2 + 2), 16) >> (7 - u)) & 1) { soll++; expect(an.has(`${spalte * 8 + u}/${zeile * 16 + v}`)).toBe(true); } }));
    expect(an.size).toBe(soll);
  });

  it('die große ist 5 bis 6 m hoch und liegt zum allergrößten Teil auf Stein, nicht in Fugen', () => {
    const { himmel, w, unten, hoch } = SPINNEN.gross, b = spinnenbreite(hoch), x0 = laengs(himmel, w) - b / 2;
    expect(hoch).toBeGreaterThanOrEqual(5); expect(hoch).toBeLessThanOrEqual(6);
    for (const fein of [true, false]) {
      const p = plan(himmel, [], fein), punkte = striche(), auf = punkte.filter((s) => p.tiefe(x0 + ((s.x + s.b / 2) / 256) * b, unten + hoch - ((s.y + s.h / 2) / 352) * hoch) !== null).length;
      expect(auf / punkte.length, String(fein)).toBeGreaterThan(0.8);
    }
  });
});

describe('Die Steine im Haus', () => {
  it('reichen im fertigen Haus bis in den Grund der Fugen, aber nie tiefer als eine Nische: Dahinter kommt die Fassade', () => {
    const h = baueHaus({ guete: 'niedrig' });
    h.ansicht('mensch'); h.aktualisieren(0);
    // Gelesen wird, was im Netz der Garage steht, also in ihrem Plan. Andere Zimmer liegen dort, wo es dieselben Zahlen gibt.
    const wand = new Box3(), p = new Vector3();
    h.gruppe.getObjectByName('garage')!.traverse((o) => { if (o instanceof Mesh) { const n = o.geometry.getAttribute('position'); for (let i = 0; i < n.count; i++) { p.fromBufferAttribute(n, i); if (p.x > GARAGE.x0 + 1 && p.x < GARAGE.x1 - 1 && p.z > GARAGE.z1 - 0.004 && p.z < GARAGE.z1 + 0.5 && p.y > 6.5 && p.y < 11.9) wand.expandByPoint(p); } } });
    expect(wand.max.z).toBeLessThanOrEqual(GARAGE.z1 + TIEFEN.nische + 0.02);
    expect(wand.max.z).toBeGreaterThan(GARAGE.z1 + TIEFEN.fuge - 0.02);
    h.entsorgen();
  });
});
