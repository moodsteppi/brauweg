// @vitest-environment node
import { describe, expect, it } from 'vitest';

import type { Karte } from '../karte';
import { type Partiezustand, neuePartie, starteLoch } from '../physik';
import { BOMBE_R, KLEBE_R, STOER_REICHWEITE, zielstelle } from '../stoerschlag';
import { type Zielkreis, zielkreis } from './zustandslese';

/*
 * Der Zielkreis einer gezielten Fähigkeit (Bombe; an alten Bahnen auch das
 * Klebefeld): Bühne und Draufsicht zeigen ihn STATT der Schlagvorschau.
 *
 * Geprüft wird, dass er genau dort liegt, wo der Einsatz die Fähigkeit
 * ablegt (`zielstelle` aus dem Kern), und so groß ist, wie sie wirkt — eine
 * eigene Rechnung im Client liefe beim ersten geänderten Zähler auseinander.
 */

const BAHN: Karte = {
  id: 'test-zielkreis',
  name: 'Prüfbahn',
  schwierigkeit: 1,
  breite: 12,
  hoehe: 20,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 60,
  abschlaege: [
    [4, 17],
    [8, 17],
  ],
  loch: [6, 3],
  waende: [],
  zonen: [],
};

function partie(): Partiezustand {
  const karten = [BAHN];
  const z = neuePartie({ saat: 4711, sitze: 2, botSitze: [], loecher: 1, karten, modus: 'fun' });
  starteLoch(z, 0, 0, karten);
  return z;
}

function leer(): Zielkreis {
  return { x: -1, y: -1, r: -1, art: 'bombe' };
}

describe('zielkreis', () => {
  it('liegt bei der Bombe genau an der Zielstelle des Kerns, im Umkreis der Bombe', () => {
    const z = partie();
    const b = z.baelle[0];
    const winkel = -Math.PI / 2;
    const kreis = leer();
    expect(zielkreis(z, BAHN, 0, 'bombe', winkel, 0.5, kreis)).toBe(true);
    const soll = zielstelle(b, BAHN, Math.cos(winkel), Math.sin(winkel), 0.5);
    expect(kreis.x).toBeCloseTo(soll.x, 9);
    expect(kreis.y).toBeCloseTo(soll.y, 9);
    // Halbe Kraft: halbe Reichweite vor dem Ball, nach oben.
    expect(kreis.y).toBeCloseTo(b.y - 0.5 * STOER_REICHWEITE, 9);
    expect(kreis.r).toBe(BOMBE_R);
    expect(kreis.art).toBe('bombe');
  });

  it('nimmt beim Klebefeld der alten Bahnen dessen Umkreis', () => {
    const kreis = leer();
    expect(zielkreis(partie(), BAHN, 0, 'klebefeld', 0, 0.3, kreis)).toBe(true);
    expect(kreis.r).toBe(KLEBE_R);
    expect(kreis.art).toBe('klebefeld');
  });

  it('bleibt wie der Einsatz im Rahmen der Bahn', () => {
    const kreis = leer();
    // Volle Kraft nach links: 16 E vor einem Ball bei x = 4 läge weit draußen.
    expect(zielkreis(partie(), BAHN, 0, 'bombe', Math.PI, 1, kreis)).toBe(true);
    expect(kreis.x).toBe(0);
  });

  it('zeigt nichts für eine Fähigkeit ohne Zielort, ohne Zielen oder ohne Ball', () => {
    const z = partie();
    for (const art of [null, undefined, 'turbo', 'eisblock', 'tausch', 'schild']) {
      const kreis = leer();
      expect(zielkreis(z, BAHN, 0, art, 0, 0.5, kreis)).toBe(false);
      expect(kreis.r).toBe(-1);
    }
    expect(zielkreis(z, BAHN, 7, 'bombe', 0, 0.5, leer())).toBe(false);
  });
});
