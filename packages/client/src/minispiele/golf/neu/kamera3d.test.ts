import { describe, expect, it } from 'vitest';

import { KRAFT_MIN } from '../physik';
import {
  DREH_JE_PIXEL,
  ROLL_ABSTAND,
  ROLL_HOEHE,
  ZUG_TOT_PX,
  ZUG_VOLL_PX,
  folgeAnteil,
  istSchlag,
  naehere,
  rollBlick,
  uebersichtBlick,
  winkelZum,
  zielAus,
  zielBlick,
} from './kamera3d';

describe('Zielen in der 3D-Bühne', () => {
  it('zieht man gerade nach unten, bleibt die Richtung und die Kraft wächst', () => {
    const halb = zielAus(1, 0, ZUG_TOT_PX + ZUG_VOLL_PX / 2);
    expect(halb.winkel).toBe(1);
    expect(halb.kraft).toBeCloseTo(0.5, 5);
  });

  it('die Kraft bleibt zwischen 0 und 1, auch beim Zug nach oben oder weit über den Rand', () => {
    expect(zielAus(0, 0, -300).kraft).toBe(0);
    expect(zielAus(0, 0, 5000).kraft).toBe(1);
  });

  it('ein Tippen ohne Zug ist kein Schlag', () => {
    expect(istSchlag(zielAus(0, 0, ZUG_TOT_PX).kraft)).toBe(false);
    expect(istSchlag(KRAFT_MIN)).toBe(true);
  });

  it('zieht man nach links, zielt man nach rechts (wie eine Schleuder)', () => {
    // Schuss nach oben (−y): rechts davon liegt +x, also ein größerer Winkel.
    const start = -Math.PI / 2;
    const stand = zielAus(start, -100, 0);
    expect(stand.winkel).toBeCloseTo(start + 100 * DREH_JE_PIXEL, 9);
    expect(Math.cos(stand.winkel)).toBeGreaterThan(0);
  });

  it('der erste Blick geht vom Ball zum Loch', () => {
    expect(winkelZum(6, 19, 6, 4)).toBeCloseTo(-Math.PI / 2, 9);
    expect(winkelZum(0, 0, 3, 0)).toBe(0);
  });
});

describe('Kamera der 3D-Bühne', () => {
  it('steht beim Zielen hinter dem Ball und schaut in Schussrichtung', () => {
    // Schuss nach +x: Kamera bei kleinerem x, Ziel bei größerem.
    const blick = zielBlick(5, 7, 0);
    expect(blick.ort[0]).toBeLessThan(5);
    expect(blick.ziel[0]).toBeGreaterThan(5);
    expect(blick.ort[2]).toBeCloseTo(7, 9);
    expect(blick.ort[1]).toBeGreaterThan(0);
  });

  it('weicht beim Ausholen zurück', () => {
    const ruhig = zielBlick(5, 7, 0, 0);
    const voll = zielBlick(5, 7, 0, 1);
    expect(voll.ort[0]).toBeLessThan(ruhig.ort[0]);
    expect(voll.ort[1]).toBeGreaterThan(ruhig.ort[1]);
  });

  it('schaut beim Rollen aus rund 50 Grad', () => {
    const blick = rollBlick(0, 0, 0);
    expect(blick.ort[1]).toBe(ROLL_HOEHE);
    const grad = (Math.atan2(ROLL_HOEHE, ROLL_ABSTAND) * 180) / Math.PI;
    expect(grad).toBeGreaterThan(45);
    expect(grad).toBeLessThan(55);
  });

  it('zeigt in der Übersicht die ganze Bahn, auch im schmalen Hochformat', () => {
    const fov = 68;
    const seite = 375 / 812;
    const blick = uebersichtBlick(12, 22, seite, fov);
    const halbV = Math.tan((fov * Math.PI) / 360);
    // Sichtbare halbe Breite und Höhe auf dem Boden, grob von senkrecht oben.
    expect(blick.ort[1] * halbV * seite).toBeGreaterThanOrEqual(6);
    expect(blick.ort[1] * halbV).toBeGreaterThanOrEqual(11);
    expect(blick.ziel).toEqual([6, 0, 11]);
  });

  it('führt unabhängig von der Bildrate gleich weit nach', () => {
    const einmal = folgeAnteil(0.1, 0.2);
    const zweimal = 1 - (1 - folgeAnteil(0.05, 0.2)) ** 2;
    expect(einmal).toBeCloseTo(zweimal, 9);
    expect(folgeAnteil(0, 0.2)).toBe(0);
    expect(folgeAnteil(0.2, 0.2)).toBeCloseTo(0.5, 9);
  });

  it('nähert jede Achse um denselben Anteil', () => {
    expect(naehere([0, 0, 0], [10, 20, -30], 0.5)).toEqual([5, 10, -15]);
  });
});
