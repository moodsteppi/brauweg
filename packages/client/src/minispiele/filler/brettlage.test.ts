import { describe, expect, it } from 'vitest';

import { kopfReihenfolge, spiegelFuer, spiegle, weisseKanten } from './brettlage';
import { nachbarAn, SEITEN } from './nachbarn';

/*
 * Punkt 16 der Ueberarbeitung vom 06.12.2026: Die weissen Gegnerkanten im
 * Nebel sassen bei gespiegeltem Brett auf der falschen Seite. Geprueft wird
 * hier auf dem BILDSCHIRM — also genau dort, wo der Fehler zu sehen war:
 * Eine weisse Kante liegt zwischen einem Gegnerfeld und einem
 * Nicht-Gegnerfeld, und jede solche Grenze ist weiss.
 */

const SPALTEN = 8;
const ZEILEN = 7;

/** Ein Brett mit eigenem Gebiet, zwei Gegnern, Nebel und freien Feldern. */
function besitzerFuer(): (number | null)[] {
  return Array.from({ length: SPALTEN * ZEILEN }, (_, p) => {
    const x = p % SPALTEN;
    const y = Math.floor(p / SPALTEN);
    if (x < 3 && y > 3) return 0;
    if (x > 4 && y < 3) return 1;
    if (x < 2 && y < 2) return 2;
    if (x > 5 && y > 4) return 3;
    // Ein Streifen „unbekannt" quer durch die Mitte: Nebel.
    if (y === 3) return null;
    return null;
  });
}

describe('weisse Gegnerkanten auf dem Bildschirm', () => {
  for (const sitz of [0, 1, 2, 3]) {
    it(`Sitz ${sitz}: weiss genau zwischen Gegnerfeld und Nicht-Gegnerfeld`, () => {
      const besitzer = besitzerFuer();
      const kanten = weisseKanten({ spalten: SPALTEN, zeilen: ZEILEN, besitzer }, sitz);
      const spiegel = spiegelFuer(sitz);
      const platzAuf = (stelle: number): number => spiegle(stelle, spiegel, SPALTEN, ZEILEN);
      const fremd = (platz: number): boolean => {
        const b = besitzer[platz] ?? null;
        return b !== null && b !== sitz;
      };
      let weiss = 0;
      for (let stelle = 0; stelle < SPALTEN * ZEILEN; stelle++) {
        const platz = platzAuf(stelle);
        const gezeichnet = kanten.get(platz) ?? [];
        for (const seite of SEITEN) {
          // Der Nachbar AUF DEM BILDSCHIRM, nicht im Modul.
          const nachbarStelle = nachbarAn(stelle, seite, SPALTEN, ZEILEN);
          const soll = nachbarStelle !== null && fremd(platz) !== fremd(platzAuf(nachbarStelle));
          expect(gezeichnet.includes(seite), `Stelle ${stelle}, Seite ${seite}`).toBe(soll);
          if (soll) weiss++;
        }
      }
      // Ohne Grenzen waere der Test leer und bestaende immer.
      expect(weiss).toBeGreaterThan(10);
    });
  }
});

describe('Reihenfolge im Kopf', () => {
  it('beginnt bei mir und folgt der Zugfolge im Kreis', () => {
    expect(kopfReihenfolge([0, 1, 2, 3], 0)).toEqual([0, 1, 2, 3]);
    expect(kopfReihenfolge([0, 1, 2, 3], 2)).toEqual([2, 3, 0, 1]);
    expect(kopfReihenfolge([3, 1, 0, 2], 3)).toEqual([3, 0, 1, 2]);
    expect(kopfReihenfolge([0, 1], 1)).toEqual([1, 0]);
  });

  it('ein Zuschauer sieht die Sitze in Nummernfolge', () => {
    expect(kopfReihenfolge([2, 0, 3, 1], -1)).toEqual([0, 1, 2, 3]);
  });
});

describe('Sieg-Welle von meinem Gebiet aus', () => {
  it('sortiert nach Abstand zum eigenen Gebiet, Gleichstand in Server-Reihenfolge', async () => {
    const { welleVonMir } = await import('./abspiel');
    // 4 x 1: Feld 0 gehoert mir, 1–3 werden verteilt (der Server schickt sie verkehrt herum).
    const liste = [
      { platz: 3, sitz: 1, vorher: 0, punkte: 1 },
      { platz: 2, sitz: 0, vorher: 0, punkte: 1 },
      { platz: 1, sitz: 0, vorher: 0, punkte: 1 },
    ];
    const besitzer = [0, 0, 0, 1];
    expect(welleVonMir(liste, besitzer, 0, 4, 1).map((e) => e.platz)).toEqual([1, 2, 3]);
    // Ein Zuschauer sieht die Liste, wie sie kam.
    expect(welleVonMir(liste, besitzer, -1, 4, 1).map((e) => e.platz)).toEqual([3, 2, 1]);
  });
});
