// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { inDerHand } from '../faehigkeit';
import { bodenhoehe } from '../hoehe';
import { pruefeKarte, pruefeKarteMitBot } from '../karten-pruefen';
import { TAKT_MS, imFlug } from '../physik';
import { TESTBAHN_HOEHE } from '../testbahnen';
import { Lauf } from './lauf';
import { BURGTOR } from './probe-bahn';

describe('Bahn der Stilprobe: Das Burgtor', () => {
  it('besteht die Bahnprüfung', () => {
    expect(pruefeKarte(BURGTOR)).toEqual([]);
  });

  it('ist für den besten Bot im Schlaglimit zu schaffen', () => {
    expect(pruefeKarteMitBot(BURGTOR)).toEqual([]);
  });

  it('gehört zum Burghof — daraus stellt die Bühne ihre Kulisse auf', () => {
    expect(BURGTOR.kurs).toBe('burghof');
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
    expect(lauf.anteil()).toBeCloseTo(0.5, 9);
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

  it('liegt auf einer flachen Bahn immer auf Höhe 0 und kann nichts einsetzen', () => {
    const lauf = neu();
    expect(lauf.hoch(0)).toBe(0);
    expect(lauf.darfEinsetzen(0)).toBe(false);
    expect(lauf.setzeEin(0, 0, -1, 1)).toBe(false);
  });
});

describe('Lauf auf einer Bahn mit Höhe', () => {
  const neu = (): Lauf => new Lauf(TESTBAHN_HOEHE, { saat: 7, sitze: 1, botSitze: [], modus: 'fun' });

  it('überblendet die Höhe zwischen zwei Takten wie den Ort', () => {
    const lauf = neu();
    // Fest die Rampe hinauf, über das Plateau und von der Stufe hinunter.
    lauf.schlage(0, 0, -1, 1);
    let geflogen = false;
    for (let takt = 0; takt < 200 && !geflogen; takt += 1) {
      lauf.vor(TAKT_MS);
      const b = lauf.z.baelle[0];
      if (!imFlug(b)) continue;
      geflogen = true;
      // Mitten im Flug: Die Höhe am Taktanfang, in der Mitte und am Ende liegt auf einer Geraden.
      const anfang = lauf.hoch(0);
      lauf.vor(TAKT_MS / 2);
      const mitte = lauf.hoch(0);
      lauf.vor(TAKT_MS / 2);
      const ende = lauf.hoch(0);
      expect(mitte).not.toBe(anfang);
      expect(mitte).toBeCloseTo((anfang + ende) / 2, 6);
    }
    expect(geflogen).toBe(true);
  });

  it('steht am Abschlag auf dem Boden', () => {
    const lauf = neu();
    const [x, y] = TESTBAHN_HOEHE.abschlaege[0];
    expect(lauf.hoch(0)).toBeCloseTo(bodenhoehe(TESTBAHN_HOEHE.hoehen, x, y), 9);
  });

  it('setzt eine Fähigkeit in der Hand ein und sonst nichts', () => {
    const lauf = neu();
    expect(lauf.darfEinsetzen(0)).toBe(false);
    lauf.z.baelle[0].hand = 'turbo';
    expect(lauf.darfEinsetzen(0)).toBe(true);
    expect(lauf.setzeEin(0, 0, -1, 1)).toBe(true);
    lauf.vor(TAKT_MS * 2);
    // Scharf geschaltet: Die Hand ist leer, der Turbo wartet auf den nächsten Schlag.
    expect(inDerHand(lauf.z.baelle[0])).toBeNull();
    expect(lauf.z.baelle[0].halt).toBe('turbo');
  });
});
