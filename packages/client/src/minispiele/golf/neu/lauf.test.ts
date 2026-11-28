import { describe, expect, it } from 'vitest';

import { pruefeKarte, pruefeKarteMitBot } from '../karten-pruefen';
import { TAKT_MS } from '../physik';
import { Lauf } from './lauf';
import { BURGTOR, BURGTOR_KULISSE } from './probe-bahn';

describe('Bahn der Stilprobe: Das Burgtor', () => {
  it('besteht die Bahnprüfung', () => {
    expect(pruefeKarte(BURGTOR)).toEqual([]);
  });

  it('ist für den besten Bot im Schlaglimit zu schaffen', () => {
    expect(pruefeKarteMitBot(BURGTOR)).toEqual([]);
  });

  it('hat keine Kulisse auf der Spielfläche', () => {
    const alle = [
      ...BURGTOR_KULISSE.teile.map((t) => ({ was: t.modell, x: t.x, y: t.y })),
      ...BURGTOR_KULISSE.zuschauer.map((z) => ({ was: 'zuschauer', x: z.x, y: z.y })),
      ...BURGTOR_KULISSE.fahnen.map((f) => ({ was: 'fahne', x: f.x, y: f.y })),
    ];
    for (const b of alle) {
      // Ein Meter Luft zur Bande, damit nichts in die Bahn ragt.
      const drin = b.x > -1 && b.x < BURGTOR.breite + 1 && b.y > -1 && b.y < BURGTOR.hoehe + 1;
      expect(drin, `${b.was} bei ${b.x}/${b.y}`).toBe(false);
    }
  });
});

describe('Lauf der Stilprobe', () => {
  const neu = (): Lauf => new Lauf(BURGTOR, { saat: 7, sitze: 1, botSitze: [] });

  it('stellt den Ball auf den ersten Abschlag und lässt schlagen', () => {
    const lauf = neu();
    expect(lauf.darfSchlagen(0)).toBe(true);
    expect(lauf.ort(0, [0, 0])).toEqual(BURGTOR.abschlaege[0]);
  });

  it('ein Schlag bewegt den Ball und zählt', () => {
    const lauf = neu();
    expect(lauf.schlage(0, 0, -1, 0.5)).toBe(true);
    lauf.vor(TAKT_MS * 3);
    expect(lauf.z.baelle[0].schlaege).toBe(1);
    expect(lauf.z.baelle[0].y).toBeLessThan(BURGTOR.abschlaege[0][1]);
    // Solange er rollt, darf man nicht noch einmal.
    expect(lauf.schlage(0, 0, -1, 0.5)).toBe(false);
  });

  it('überblendet den Ort zwischen zwei Takten', () => {
    const lauf = neu();
    lauf.schlage(0, 0, -1, 0.6);
    lauf.vor(TAKT_MS * 2);
    const amTakt = lauf.ort(0, [0, 0])[1];
    lauf.vor(TAKT_MS / 2);
    const dazwischen = lauf.ort(0, [0, 0])[1];
    lauf.vor(TAKT_MS / 2);
    const danach = lauf.ort(0, [0, 0])[1];
    expect(dazwischen).toBeLessThan(amTakt);
    expect(dazwischen).toBeGreaterThan(danach);
  });

  it('rechnet nach einem Hänger höchstens fünf Takte nach', () => {
    const lauf = neu();
    const vorher = lauf.z.takt;
    lauf.vor(60_000);
    expect(lauf.z.takt - vorher).toBe(5);
  });

  it('fängt mit `neu` wieder am Abschlag an', () => {
    const lauf = neu();
    lauf.schlage(0, 0, -1, 0.5);
    lauf.vor(TAKT_MS * 4);
    lauf.neu();
    expect(lauf.z.baelle[0].schlaege).toBe(0);
    expect(lauf.ort(0, [0, 0])).toEqual(BURGTOR.abschlaege[0]);
  });
});
