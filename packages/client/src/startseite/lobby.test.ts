import { describe, expect, it } from 'vitest';

import { BLATT_SPALTEN, BLATT_ZEILEN, GRUPPE_MAX, MODI, RASTER, passtZu, plaetzeFuer, podestPlaetze, podestPlus, PODEST } from './lobby';

describe('Bühne der Gruppe', () => {
  it('stellt jede Gruppengröße bis zum Maximum vollständig und im Bild auf', () => {
    for (let n = 1; n <= GRUPPE_MAX; n += 1) {
      const p = plaetzeFuer(n);
      expect(p).toHaveLength(n);
      for (const platz of p) {
        expect(platz.x).toBeGreaterThan(0.05);
        expect(platz.x).toBeLessThan(0.95);
        expect(platz.fuss).toBeLessThanOrEqual(1);
        // Seit 01.12.2026 kleiner (BUEHNEN_MASS 0,6), aber nie winzig.
        expect(platz.hoehe).toBeGreaterThan(0.14);
      }
    }
  });

  it('macht die Figuren mit wachsender Gruppe kleiner (Robin: „immer kleiner und immer mehr Platz“)', () => {
    const groesste = (n: number): number => Math.max(...plaetzeFuer(n).map((p) => p.hoehe));
    expect(groesste(1)).toBeGreaterThan(groesste(3));
    expect(groesste(3)).toBeGreaterThanOrEqual(groesste(4));
    expect(groesste(4)).toBeGreaterThan(groesste(8));
  });

  it('stellt ab fünf in zwei Reihen auf, die hintere kleiner', () => {
    const p = plaetzeFuer(6);
    const hinten = p.filter((x) => x.hinten);
    const vorn = p.filter((x) => !x.hinten);
    expect(hinten.length).toBeGreaterThan(0);
    expect(vorn.length).toBeGreaterThan(0);
    expect(Math.max(...hinten.map((x) => x.hoehe))).toBeLessThan(Math.min(...vorn.map((x) => x.hoehe)));
  });
});

describe('Modus und Gruppengröße', () => {
  const skat = MODI.find((m) => m.spiel === 'skat')!;
  const doko = MODI.find((m) => m.spiel === 'doppelkopf')!;

  it('sagt, wenn ein Spiel für die Gruppe zu klein ist', () => {
    expect(passtZu(skat, 4).art).toBe('zuviel');
  });

  it('füllt fehlende Plätze mit Bots', () => {
    expect(passtZu(doko, 3)).toEqual({ art: 'bots', text: '1 Bot füllt auf' });
    expect(passtZu(doko, 2).text).toBe('2 Bots füllen auf');
  });

  it('passt genau', () => {
    expect(passtZu(skat, 3).art).toBe('passt');
  });
});

describe('Raster der Lobby-Blätter', () => {
  it('stimmt mit LOBBY_BEWEGUNGEN im Renderer überein (Abschrift)', () => {
    expect(RASTER.map((r) => `${r.name}:${r.bilder}:${r.weite}`)).toEqual([
      'stand:6:1',
      'winken:8:1',
      'tanzen:10:1.2',
      'jubeln:8:1.2',
      'lachen:8:1',
      'verbeugen:8:1',
      'daumen:6:1',
      'schneeball:8:1.2',
    ]);
    // Bei Kante 384: 4608 × 3072 px — so groß sind die Blätter unter public/start/gruppe/figuren.
    expect(BLATT_SPALTEN).toBe(12);
    expect(BLATT_ZEILEN).toBe(8);
  });
});

describe('Plätze auf dem Podest über dem Kistenregal', () => {
  // Ein Handy hochkant: Bühne 390 × 445 px.
  const B = 390;
  const H = 445;
  const knopfOben = (p: { fuss: number; hoehe: number }): number => p.fuss * H - (0.951 * p.hoehe * H + 17);

  it('allein steht der Pinguin groß unter dem Aufgaben-Schild, die Füße auf dem Podest', () => {
    const [p] = podestPlaetze(1, B, H);
    const figur = p!.hoehe * H;
    // Kopf = Knopfoberkante + 28,6 % der Kachel; sichtbar sind 63 % der Kachel.
    const kopf = knopfOben(p!) + 0.286 * figur;
    expect(kopf).toBeGreaterThan(PODEST.kopf);
    expect(0.63 * figur).toBeCloseTo(PODEST.allein * Math.min(H - PODEST.fuss * B - PODEST.kopf, 0.63 * PODEST.hoechstens * B), 0);
    const fuesse = p!.fuss * H - 17 - 0.035 * figur;
    expect(fuesse).toBeCloseTo(H - PODEST.fuss * B, 0);
    expect(p!.x).toBe(0.5);
  });

  it('im hohen PC-Fenster wächst der Pinguin nicht über die Bühnenbreite hinaus', () => {
    const [p] = podestPlaetze(1, 480, 1000);
    expect(p!.hoehe * 1000).toBeLessThanOrEqual(PODEST.allein * PODEST.hoechstens * 480 + 1);
  });

  it('in der Gruppe kleiner und je mehr, desto kleiner — alle auf der Bühne', () => {
    const groesste = (n: number): number => Math.max(...podestPlaetze(n, B, H).map((p) => p.hoehe));
    for (let n = 2; n <= GRUPPE_MAX; n++) {
      expect(groesste(n)).toBeLessThan(groesste(n - 1) + 1e-9);
      for (const p of podestPlaetze(n, B, H)) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(1);
        expect(p.fuss).toBeLessThan(1.1);
      }
    }
  });

  it('ab fünf steht die hintere Reihe höher als die vordere', () => {
    const p = podestPlaetze(6, B, H);
    const hinten = p.filter((x) => x.hinten);
    const vorn = p.filter((x) => !x.hinten);
    expect(hinten.length).toBe(3);
    expect(Math.max(...hinten.map((x) => x.fuss))).toBeLessThan(Math.min(...vorn.map((x) => x.fuss)));
  });

  it('die Einladen-Plätze stehen allein an den Podest-Enden', () => {
    expect(podestPlus(B, H).map((p) => p.x)).toEqual([0.1, 0.9]);
  });
});
