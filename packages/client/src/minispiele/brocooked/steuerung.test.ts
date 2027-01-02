// @vitest-environment node
/**
 * Proben für die Steuerung am Tisch.
 *
 * Alles hier sieht man am Bildschirm erst, wenn es zu spät ist: Der Server
 * trennt die Leitung, weil ein Daumen zu viel schickt, oder der Koch steht
 * nach dem Anpfiff still, obwohl die Taste längst gehalten wird.
 */

import { describe, expect, it } from 'vitest';

import { STEHT, gleich, normiere } from './eingabe';
import { RICHTUNG_ABSTAND_MS, RUHE, fehlendes, gebremst, raste } from './steuerung';

describe('Steuerung: sechzehn Richtungen', () => {
  it('kennt genau sechzehn, und jede hat die Länge eins', () => {
    const alle = new Set<string>();
    for (let grad = 0; grad < 360; grad += 1) {
      const w = (grad * Math.PI) / 180;
      const r = raste({ dx: Math.cos(w), dy: Math.sin(w) });
      // Die Spanne, die das Modul annimmt (`richtungUngueltig` in `partie.ts`).
      expect(Math.hypot(r.dx, r.dy)).toBeGreaterThan(0.99);
      expect(Math.hypot(r.dx, r.dy)).toBeLessThan(1.01);
      // Eine negative Null kommt als gewöhnliche zurück, und `toEqual` hielte beide für verschieden.
      expect(Object.is(r.dx, -0) || Object.is(r.dy, -0)).toBe(false);
      alle.add(`${r.dx}/${r.dy}`);
    }
    expect(alle.size).toBe(16);
  });

  it('lässt die acht Richtungen der Tastatur und den Stillstand, wie sie sind', () => {
    for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const r = normiere(x, y, 0);
      expect(gleich(raste(r), r)).toBe(true);
    }
    expect(raste(STEHT)).toEqual(STEHT);
  });
});

describe('Steuerung: Bremse für den Daumen', () => {
  it('hält einen kreisenden Daumen weit unter der Grenze des Servers', () => {
    let alt = STEHT;
    let zuletzt = -Infinity;
    let sendungen = 0;
    // Zehn Sekunden mit 60 Bildern je Sekunde, gut eine Umdrehung in der Sekunde.
    for (let bild = 0; bild < 600; bild += 1) {
      const ms = (bild * 1000) / 60;
      const neu = gebremst(alt, raste({ dx: Math.cos(ms / 150), dy: Math.sin(ms / 150) }), ms - zuletzt);
      if (gleich(alt, neu)) continue;
      alt = neu;
      zuletzt = ms;
      sendungen += 1;
    }
    expect(sendungen).toBeGreaterThan(40);
    // Der Server trennt ab 120 in zehn Sekunden; der Rest bleibt für Greifen und Arbeiten.
    expect(sendungen).toBeLessThanOrEqual(Math.ceil(10_000 / RICHTUNG_ABSTAND_MS));
  });

  it('nimmt den ersten Wechsel nach einer Pause sofort', () => {
    const rechts = { dx: 1, dy: 0 };
    expect(gebremst(STEHT, rechts, RICHTUNG_ABSTAND_MS - 1)).toBe(STEHT);
    expect(gebremst(STEHT, rechts, RICHTUNG_ABSTAND_MS)).toBe(rechts);
  });
});

describe('Steuerung: was der Koch nicht weiß', () => {
  const gehalten = { ...RUHE, richtung: { dx: 1, dy: 0 }, werken: true };

  it('schickt einem frischen Koch, was noch gehalten wird', () => {
    expect(fehlendes(gehalten, { dx: 0, dy: 0, werkt: false })).toEqual([
      { art: 'richtung', dx: 1, dy: 0 },
      { art: 'werken', an: true },
    ]);
  });

  it('hält den Koch an, wenn das Loslassen nicht ankam', () => {
    expect(fehlendes(RUHE, { dx: 1, dy: 0, werkt: true })).toEqual([
      { art: 'richtung', dx: 0, dy: 0 },
      { art: 'werken', an: false },
    ]);
  });

  it('hält keinen Koch an, den ein anderes Gerät lenkt, lenkt ihn aber selbst', () => {
    expect(fehlendes(RUHE, { dx: 1, dy: 0, werkt: true }, false)).toEqual([]);
    expect(fehlendes(gehalten, { dx: 0, dy: 1, werkt: false }, false)).toHaveLength(2);
  });

  it('schweigt, wenn beide dasselbe wissen', () => {
    expect(fehlendes(gehalten, { dx: 1, dy: 0, werkt: true })).toEqual([]);
    expect(fehlendes(RUHE, { dx: 0, dy: 0, werkt: false })).toEqual([]);
  });
});
