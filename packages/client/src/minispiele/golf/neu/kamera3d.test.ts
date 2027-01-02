// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { KRAFT_MIN } from '../physik';
import {
  DREH_JE_PIXEL,
  ROLL_ABSTAND,
  ROLL_AUSSEN,
  ROLL_HOEHE,
  ZIEL_HOEHE,
  ZUG_TOT_PX,
  ZUG_VOLL_PX,
  folgeAnteil,
  fuehreNach,
  haltAmRand,
  istSchlag,
  naehere,
  neuerBlick,
  rollBlick,
  sichtHoehe,
  uebersichtBlick,
  verdeckt,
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

describe('Kamera über dem Gelände', () => {
  it('steht mit dem Ball auf dem Plateau: jeder Blick hebt sich um die Bodenhöhe', () => {
    const unten = zielBlick(5, 7, 0.3, 0.4);
    const oben = zielBlick(5, 7, 0.3, 0.4, 2);
    expect(oben.ort[1] - unten.ort[1]).toBeCloseTo(2, 9);
    expect(oben.ziel[1] - unten.ziel[1]).toBeCloseTo(2, 9);
    expect(oben.ort[0]).toBe(unten.ort[0]);
    expect(rollBlick(5, 7, 0, 1.5).ort[1]).toBe(1.5 + ROLL_HOEHE);
    expect(rollBlick(5, 7, 0, 1.5).ziel[1]).toBe(1.5);
  });

  it('schreibt auf Wunsch in einen mitgegebenen Blick, statt einen neuen anzulegen', () => {
    const aus = neuerBlick();
    expect(zielBlick(1, 2, 0, 0, 0, aus)).toBe(aus);
    expect(rollBlick(1, 2, 0, 0, aus)).toBe(aus);
    expect(uebersichtBlick(12, 22, 0.5, 68, 0, aus)).toBe(aus);
    expect(aus.ziel).toEqual([6, 0, 11]);
  });

  it('die Übersicht steht um den Gipfel höher', () => {
    const flach = uebersichtBlick(12, 22, 0.5, 68);
    const bergig = uebersichtBlick(12, 22, 0.5, 68, 3);
    expect(bergig.ort[1] - flach.ort[1]).toBeCloseTo(3, 9);
  });

  it('bleibt in der Schrägsicht am Bahnrand', () => {
    // Ball am Abschlag einer 12 × 22 großen Bahn, Schuss nach Norden: Die Kamera stünde 5,5 hinter der Südkante.
    const blick = haltAmRand(rollBlick(6, 21, -Math.PI / 2), 12, 22, 4);
    expect(blick.ort[2]).toBe(26);
    // Schuss nach Westen vom linken Rand: Die Kamera stünde rechts, der Blickpunkt links außerhalb.
    const west = haltAmRand(rollBlick(0.5, 10, Math.PI), 12, 22);
    expect(west.ziel[0]).toBe(0);
    expect(west.ort[0]).toBeLessThanOrEqual(12 + ROLL_AUSSEN);
    // Mitten auf der Bahn ändert sich nichts.
    const mitte = rollBlick(6, 11, -Math.PI / 2);
    expect(haltAmRand({ ort: [...mitte.ort], ziel: [...mitte.ziel] }, 12, 22)).toEqual(mitte);
  });

  it('hebt sich über ein Plateau, das zwischen ihr und dem Ball liegt', () => {
    // Der Ball liegt bei z = 5 auf Bahnnull, die Kamera bei z = 15; dazwischen (z 8 bis 12) ein Plateau von 4 Einheiten.
    const boden = (_x: number, z: number): number => (z >= 8 && z <= 12 ? 4 : 0);
    const blick = { ort: [0, ZIEL_HOEHE, 15] as [number, number, number], ziel: [0, 0, 0] as [number, number, number] };
    const noetig = sichtHoehe(blick, 0, 5, 0, boden);
    expect(noetig).toBeGreaterThan(ZIEL_HOEHE);
    // Mit dieser Höhe liegt die Sichtlinie über dem Plateau (geprüft wird an zehn Stellen, die vorderste Kante darf sie streifen).
    for (let z = 9; z <= 12; z += 0.5) {
      const f = (z - 5) / 10;
      expect(0.3 + (noetig - 0.3) * f).toBeGreaterThan(4);
    }
  });

  it('bleibt, wo sie ist, wenn nichts im Weg liegt — und steckt nie im Boden', () => {
    const blick = { ort: [0, ZIEL_HOEHE, 15] as [number, number, number], ziel: [0, 0, 0] as [number, number, number] };
    expect(sichtHoehe(blick, 0, 5, 0, () => 0)).toBe(ZIEL_HOEHE);
    // Die Kamera steht über einem Hügel von 6 Einheiten: mindestens gut eine Einheit darüber.
    expect(sichtHoehe(blick, 0, 5, 0, (_x, z) => (z > 14 ? 6 : 0))).toBeGreaterThanOrEqual(7.2);
    // Nie mehr als neun Einheiten über dem Wunsch, auch hinter einer Wand im Himmel.
    expect(sichtHoehe(blick, 0, 5, 0, () => 100)).toBe(ZIEL_HOEHE + 9);
  });

  it('führt einen Blick ohne neue Felder nach', () => {
    const blick = neuerBlick();
    const soll = { ort: [10, 20, -30] as [number, number, number], ziel: [2, 4, 6] as [number, number, number] };
    const ort = blick.ort;
    fuehreNach(blick, soll, 0.5);
    expect(blick.ort).toBe(ort);
    expect(blick.ort).toEqual([5, 10, -15]);
    expect(blick.ziel).toEqual([1, 2, 3]);
  });
});

describe('Was den Ball verdeckt', () => {
  // Kamera bei (0, 5, 10), Ball bei (0, 0,3, 0): Die Sichtlinie fällt von 5 auf 0,3.
  const sieht = (tx: number, tz: number, radius: number, oben: number): boolean => verdeckt(0, 5, 10, 0, 0.3, 0, tx, tz, radius, oben);

  it('ein hoher Turm auf der Sichtlinie verdeckt', () => {
    expect(sieht(0, 5, 0.8, 3)).toBe(true);
  });

  it('ein niedriges Teil unter der Sichtlinie nicht', () => {
    // Bei z = 5 liegt die Linie auf 2,65.
    expect(sieht(0, 5, 0.8, 1.2)).toBe(false);
  });

  it('dieselbe Mauer dicht vor dem Ball schon', () => {
    // Bei z = 1 liegt die Linie auf 0,77: Eine Mauer von einer Einheit Höhe steht davor.
    expect(sieht(0, 1, 0.7, 1)).toBe(true);
  });

  it('was neben der Sichtlinie steht, verdeckt nicht', () => {
    expect(sieht(3, 5, 0.8, 9)).toBe(false);
  });

  it('was am Ball oder dahinter steht, verdeckt nicht', () => {
    expect(sieht(0, -2, 1.5, 9)).toBe(false);
    expect(sieht(0.4, 0, 0.8, 9)).toBe(false);
  });

  it('steht die Kamera selbst im Teil (Baumkrone, Haus), verdeckt es', () => {
    expect(sieht(0.5, 11, 2.3, 6)).toBe(true);
    // Ein Teil hinter der Kamera, das sie nicht berührt, verdeckt nicht.
    expect(sieht(0, 16, 2.3, 6)).toBe(false);
  });
});
