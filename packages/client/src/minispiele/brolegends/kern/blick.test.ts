import { describe, expect, it } from 'vitest';

import { rechneSicht, sieht, verdeckt } from './blick';
import { BUESCHE, HINDERNISSE, laneX } from './karte';
import { POSTEN } from './laden';
import { type Held, type Welt, erzeugeWelt as erzeugeWeltEcht, kaufePosten, schade, schritt, stellePosten, wirke, ziele } from './welt';

/**
 * Der Stand, mit dem diese Proben geschrieben sind: ohne Startwahl, auf Stufe 1 mit einem Punkt und noch ohne
 * Auto-Angriff (der Pinguin schlägt dann mit seinen Grundwerten). Die Startwahl, Stufe 0 und die Auto-Angriffe
 * haben eigene Proben; die bauen ihre Welt mit `erzeugeWeltEcht`.
 */
function erzeugeWelt(...angaben: Parameters<typeof erzeugeWeltEcht>): Welt {
  const w = erzeugeWeltEcht(...angaben);
  w.startUhr = 0;
  for (const h of w.helden) {
    h.stufe = 1;
    h.punkte = 1;
  }
  return w;
}


function neu(): { w: Welt; a: Held; b: Held } {
  const w = erzeugeWelt(3, [
    { name: 'Anna', figur: 'basis', bot: false },
    { name: 'Bert', figur: 'basis', bot: false },
  ]);
  for (const t of w.tuerme) t.tot = true;
  return { w, a: w.helden[0]!, b: w.helden[1]! };
}

function stelle(w: Welt, h: Held, x: number, z: number): void {
  h.x = x;
  h.z = z;
  rechneSicht(w);
}

describe('BroLegends: Sicht', () => {
  it('man sieht nur, was in Sichtweite liegt', () => {
    const { w, a, b } = neu();
    stelle(w, a, 22, -22);
    stelle(w, b, 22, -12);
    expect(sieht(w, 0, b)).toBe(true);
    expect(sieht(w, 1, a)).toBe(true);
    stelle(w, b, 22, 0);
    expect(sieht(w, 0, b)).toBe(false);
    // Was man nicht sieht, lässt sich nicht anvisieren.
    expect(ziele(w, 0, false)).not.toContain(b);
  });

  it('Felsen verdecken: Hinter der Felsreihe am Dschungelrand ist der Gegner unsichtbar', () => {
    const { w, a, b } = neu();
    const fels = HINDERNISSE.find((h) => h.x < -11 && h.z === -15.5)!;
    expect(verdeckt(fels.x - 4, fels.z, fels.x + 4, fels.z)).toBe(true);
    stelle(w, a, fels.x - 4, fels.z);
    stelle(w, b, fels.x + 4, fels.z);
    expect(sieht(w, 0, b)).toBe(false);
    // Auf der Lane, ohne Fels dazwischen, auf dieselbe Entfernung: sichtbar.
    stelle(w, a, laneX(0, 0), 0);
    stelle(w, b, laneX(0, 8), 8);
    expect(sieht(w, 0, b)).toBe(true);
  });

  it('im Busch ist man versteckt — bis der Gegner mit hineingeht', () => {
    const { w, a, b } = neu();
    const busch = BUESCHE.find((x) => x.x < -20)!;
    stelle(w, b, busch.x, busch.z);
    stelle(w, a, busch.x + 5, busch.z);
    expect(sieht(w, 0, b)).toBe(false);
    // Der im Busch sieht hinaus.
    expect(sieht(w, 1, a)).toBe(true);
    stelle(w, a, busch.x + 1, busch.z);
    expect(sieht(w, 0, b)).toBe(true);
  });

  it('blind in den Busch gezappt trifft trotzdem; gezielte Fähigkeiten brauchen Sicht', () => {
    const { w, a, b } = neu();
    const busch = BUESCHE.find((x) => x.x < -20)!;
    // Zap und Frostschock hat gerade kein Champion im Kit; der Kern kann sie weiter.
    a.kit = ['zap', 'frostschock', a.kit[2]!, a.kit[3]!];
    a.rang[0] = 1;
    a.rang[1] = 1;
    stelle(w, b, busch.x, busch.z);
    stelle(w, a, busch.x + 5, busch.z);
    // Frostschock braucht ein sichtbares Ziel.
    expect(wirke(w, a, 1, { x: b.x, z: b.z, id: b.id })).toBe(false);
    const vorher = b.hp;
    expect(wirke(w, a, 0, { x: b.x, z: b.z, id: -1 })).toBe(true);
    // Der Zap holt erst aus (Wirkzeit): Noch ist nichts passiert. Die Welt läuft weiter, bis er einschlägt.
    expect(b.hp).toBe(vorher);
    for (let i = 0; i < 30 && a.wirkPlatz >= 0; i += 1) schritt(w, 1 / 30);
    expect(b.hp).toBeLessThan(vorher);
  });
});

describe('BroLegends: Wachposten', () => {
  it('gekauft wird am Stützpunkt, höchstens zwei in die Tasche', () => {
    const { w, a } = neu();
    a.muenzen = 1000;
    expect(kaufePosten(w, a)).toBe(true);
    expect(kaufePosten(w, a)).toBe(true);
    expect(kaufePosten(w, a)).toBe(false);
    expect(a.posten).toBe(POSTEN.tasche);
    expect(a.muenzen).toBe(1000 - 2 * POSTEN.preis);
    a.posten = 0;
    a.x = 17;
    a.z = 0;
    expect(kaufePosten(w, a)).toBe(false);
  });

  it('ein Posten deckt auf, auch im Busch, bis der Gegner ihn kaputt schlägt', () => {
    const { w, a, b } = neu();
    const busch = BUESCHE.find((x) => x.x < -20)!;
    a.posten = 1;
    stelle(w, a, busch.x, busch.z + 3);
    expect(stellePosten(w, a, busch.x, busch.z)).toBe(true);
    expect(a.posten).toBe(0);
    expect(w.posten).toHaveLength(1);
    // Anna geht weit weg; Bert stellt sich in den Busch — der Posten sieht ihn.
    stelle(w, a, 22, -40);
    stelle(w, b, busch.x + 1, busch.z);
    expect(sieht(w, 0, b)).toBe(true);
    // Bert sieht den Posten und schlägt ihn kaputt: Lohn, und er ist wieder versteckt.
    const posten = w.posten[0]!;
    expect(ziele(w, 1, true)).toContain(posten);
    const muenzen = b.muenzen;
    schade(w, posten, 9999, b.id);
    expect(w.posten).toHaveLength(0);
    expect(b.muenzen).toBe(muenzen + POSTEN.lohn);
    rechneSicht(w);
    expect(sieht(w, 0, b)).toBe(false);
  });

  it('höchstens drei stehen je Pinguin: Der älteste weicht', () => {
    const { w, a } = neu();
    stelle(w, a, -17, 0);
    for (let i = 0; i < 4; i += 1) {
      a.posten = 1;
      expect(stellePosten(w, a, -17, i * 2)).toBe(true);
    }
    expect(w.posten).toHaveLength(POSTEN.gestellt);
    expect(w.posten.some((p) => p.z === 0)).toBe(false);
  });

  it('der Grundangriff nimmt einen Posten in Reichweite aufs Korn', () => {
    const { w, a, b } = neu();
    a.posten = 1;
    stelle(w, a, -17, 0);
    stellePosten(w, a, -17, 3);
    stelle(w, a, 22, -40);
    stelle(w, b, -17, 7);
    for (let i = 0; i < 300 && w.posten.length > 0; i += 1) schritt(w, 1 / 30);
    expect(w.posten).toHaveLength(0);
  });
});
