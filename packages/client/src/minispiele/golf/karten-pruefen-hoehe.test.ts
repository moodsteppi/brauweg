// @vitest-environment node
import { describe, expect, it } from 'vitest';

import type { Karte } from './karte';
import { KARTEN } from './karten';
import { pruefeKarte, pruefeKarteMitBot } from './karten-pruefen';
import { TESTBAHN_FLACH, TESTBAHN_HOEHE } from './testbahnen';

/*
 * Die Bahnprüfung für Golf neu: Höhenteile in der Bahn, Abschlag und Loch
 * nicht an einer Stufe und nicht an einem Hang, an dem kein Ball liegen
 * bleibt, Kisten frei und erreichbar. Die alten Bahnen haben nichts davon —
 * `karten-pruefen.test.ts` prüft sie wie immer.
 */

let nr = 0;
/** Die Testbahn mit einer Abweichung — jede unter eigener Kennung (eigenes Wegfeld). */
function mit(abweichung: Partial<Karte>): Karte {
  nr += 1;
  return { ...TESTBAHN_HOEHE, id: `test-pruefung-${nr}`, ...abweichung };
}

/** Enthält die Liste einen Befund, der so anfängt? */
function befund(fehler: string[], anfang: string): boolean {
  return fehler.some((f) => f.startsWith(anfang));
}

describe('Bahnprüfung mit Höhe und Kisten', () => {
  it('die Testbahn besteht — Geometrie und Probelauf', () => {
    expect(pruefeKarte(TESTBAHN_HOEHE)).toEqual([]);
    expect(pruefeKarteMitBot(TESTBAHN_HOEHE)).toEqual([]);
    expect(pruefeKarte(TESTBAHN_FLACH)).toEqual([]);
  });

  it('für die alten Bahnen ändert sich nichts: keine hat Höhenteile oder Kisten, jede besteht wie vorher', () => {
    for (const karte of KARTEN) {
      expect(karte.hoehen, karte.id).toBeUndefined();
      expect(karte.kisten, karte.id).toBeUndefined();
    }
    expect(KARTEN.filter((k) => pruefeKarte(k, KARTEN).length > 0).map((k) => k.id)).toEqual([]);
  });

  describe('Höhenteile', () => {
    it('müssen im Feld liegen und ein Maß haben', () => {
      expect(befund(pruefeKarte(mit({ hoehen: [{ art: 'plateau', x: 10, y: 10, w: 6, h: 4, hoch: 1 }] })), 'Hoehenteil 0 (plateau) liegt nicht im Feld')).toBe(true);
      expect(befund(pruefeKarte(mit({ hoehen: [{ art: 'rampe', x: 2, y: 10, w: 0, h: 4, nach: 'n', von: 0, bis: 1 }] })), 'Hoehenteil 0 (rampe) liegt nicht im Feld')).toBe(true);
      expect(befund(pruefeKarte(mit({ hoehen: [{ art: 'huegel', x: 1, y: 10, r: 2, hoch: 0.3 }] })), 'Hoehenteil 0 (huegel) liegt nicht im Feld')).toBe(true);
    });

    it('eine Rampe steiler als 1 auf 2 fällt durch', () => {
      const steil = mit({ kisten: undefined, hoehen: [{ art: 'rampe', x: 5, y: 14, w: 4, h: 2, nach: 'n', von: 0, bis: 1.5 }] });
      expect(befund(pruefeKarte(steil), 'Hoehenteil 0 (rampe) ist zu steil')).toBe(true);
      const geradeNoch = mit({ kisten: undefined, hoehen: [{ art: 'rampe', x: 5, y: 14, w: 4, h: 2, nach: 'n', von: 0, bis: 1 }] });
      expect(befund(pruefeKarte(geradeNoch), 'Hoehenteil')).toBe(false);
    });

    it('ein Hügel darf nicht steiler sein als 0,3 je Radius, ein Plateau nicht höher als 4', () => {
      expect(befund(pruefeKarte(mit({ kisten: undefined, hoehen: [{ art: 'huegel', x: 3, y: 12, r: 2, hoch: 0.9 }] })), 'Hoehenteil 0 (huegel) ist zu steil')).toBe(true);
      expect(befund(pruefeKarte(mit({ kisten: undefined, hoehen: [{ art: 'huegel', x: 3, y: 12, r: 2, hoch: -0.9 }] })), 'Hoehenteil 0 (huegel) ist zu steil')).toBe(true);
      expect(befund(pruefeKarte(mit({ kisten: undefined, hoehen: [{ art: 'plateau', x: 2, y: 10, w: 4, h: 4, hoch: 5 }] })), 'Hoehenteil 0 (plateau) liegt mit 5 nicht in')).toBe(true);
    });
  });

  describe('Abschlag und Loch', () => {
    it('nicht an einer Stufe', () => {
      // Das Loch 0,5 E hinter der Hinterkante des Plateaus (y 10).
      expect(befund(pruefeKarte(mit({ loch: [7, 9.5] })), 'Loch liegt an einer Stufe')).toBe(true);
      // Der Abschlag 0,6 E vor seiner Vorderkante (y 16), neben der Rampe.
      const amFuss = mit({ abschlaege: [[2.5, 16.6], [7, 25], [5.5, 25], [8.5, 25]] });
      expect(befund(pruefeKarte(amFuss), 'Abschlag 0 liegt an einer Stufe')).toBe(true);
    });

    it('nicht an einem Hang, an dem kein Ball liegen bleibt', () => {
      // Mitten auf der Rampe der Testbahn (Gefälle 25 %).
      const aufRampe = mit({ abschlaege: [[7, 18], [7, 25], [5.5, 25], [8.5, 25]] });
      expect(befund(pruefeKarte(aufRampe), 'Abschlag 0 liegt an einem Hang')).toBe(true);
      // An der Flanke des Hügels.
      expect(befund(pruefeKarte(mit({ loch: [3, 7.2] })), 'Loch liegt an einem Hang')).toBe(true);
      // Oben auf dem Plateau liegt er ruhig.
      const oben = mit({ abschlaege: [[7, 13], [5.5, 13], [8.5, 13], [4, 13]], kisten: [[3, 22], [7, 8]] });
      expect(befund(pruefeKarte(oben), 'Abschlag')).toBe(false);
    });
  });

  describe('Kisten', () => {
    it('nicht außerhalb, nicht in oder an einer Wand', () => {
      expect(befund(pruefeKarte(mit({ kisten: [[15, 22]] })), 'Kiste 0 liegt ausserhalb des Feldes')).toBe(true);
      const mitWand = { waende: [{ x: 1, y: 22, w: 3, h: 1 }] };
      expect(befund(pruefeKarte(mit({ ...mitWand, kisten: [[2.5, 22.5]] })), 'Kiste 0 liegt in einer Wand')).toBe(true);
      expect(befund(pruefeKarte(mit({ ...mitWand, kisten: [[2.5, 23.4]] })), 'Kiste 0 liegt zu nah an einer Wand')).toBe(true);
      expect(befund(pruefeKarte(mit({ kisten: [[0.5, 22]] })), 'Kiste 0 liegt zu nah an einer Wand')).toBe(true);
    });

    it('nicht im Wasser und nicht in einer anderen Zone — Sand und Eis sind erlaubt', () => {
      const wasser = mit({ zonen: [{ art: 'wasser', x: 1, y: 21, w: 3, h: 2 }], kisten: [[3, 22]] });
      expect(befund(pruefeKarte(wasser), 'Kiste 0 liegt in einer Zone (wasser)')).toBe(true);
      const sand = mit({ zonen: [{ art: 'sand', x: 1, y: 21, w: 3, h: 2 }], kisten: [[3, 22]] });
      expect(befund(pruefeKarte(sand), 'Kiste')).toBe(false);
    });

    it('nicht an einer Stufe, nicht am Loch, nicht am Abschlag, nicht aufeinander', () => {
      expect(befund(pruefeKarte(mit({ kisten: [[7, 10.3]] })), 'Kiste 0 liegt an einer Stufe')).toBe(true);
      expect(befund(pruefeKarte(mit({ kisten: [[7, 5.5]] })), 'Kiste 0 liegt zu nah am Loch')).toBe(true);
      expect(befund(pruefeKarte(mit({ kisten: [[7, 23.5]] })), 'Kiste 0 liegt zu nah am Abschlag 0')).toBe(true);
      expect(befund(pruefeKarte(mit({ kisten: [[3, 22], [4, 22]] })), 'Kisten 0 und 1 liegen')).toBe(true);
      const viele = mit({ kisten: [[2, 22], [12, 22], [2, 13], [12, 14], [2, 3], [12, 2], [7, 8]] });
      expect(befund(pruefeKarte(viele), '7 Kisten')).toBe(true);
    });

    it('müssen vom Abschlag aus erreichbar sein', () => {
      // Ein Podest ohne Rampe: Hinauf kommt kein Ball.
      const podest = mit({
        hoehen: [...(TESTBAHN_HOEHE.hoehen ?? []), { art: 'plateau', x: 1, y: 20.5, w: 3, h: 3, hoch: 1 }],
        kisten: [[2.5, 22]],
      });
      expect(pruefeKarte(podest)).toEqual(['Kiste 0 ist vom Abschlag aus nicht erreichbar']);
    });

    it('müssen von JEDEM Abschlag aus erreichbar sein, nicht nur vom ersten', () => {
      // Abschlag 0 und Kiste 0 liegen auf einem Podest ohne Rampe, die anderen Abschläge
      // davor: Hinunter kommt jeder Ball, hinauf keiner. Bis zum 29.11.2026 fragte die
      // Prüfung nur Abschlag 0 — wer auf Sitz 1 startete, kam nie an diese Kiste (Codex-Review).
      const podest = mit({
        hoehen: [...(TESTBAHN_HOEHE.hoehen ?? []), { art: 'plateau', x: 0, y: 21.5, w: 5, h: 6.5, hoch: 1 }],
        abschlaege: [
          [2.5, 25],
          [7, 25],
          [8.5, 25],
          [7, 26.2],
        ],
        kisten: [
          [2.5, 22.6],
          [7, 13],
          [7, 8],
        ],
      });
      expect(pruefeKarte(podest)).toEqual(['Kiste 0 ist vom Abschlag 1 aus nicht erreichbar']);
    });

    it('und von ihnen aus das Loch', () => {
      // Eine Grube mit steilen Wänden: Hinein fällt der Ball, heraus kommt er nicht.
      const grube = mit({
        hoehen: [...(TESTBAHN_HOEHE.hoehen ?? []), { art: 'plateau', x: 1, y: 20.5, w: 3, h: 3, hoch: -1 }],
        kisten: [[2.5, 22]],
      });
      expect(pruefeKarte(grube)).toEqual(['Von Kiste 0 ist das Loch nicht erreichbar']);
    });
  });

  it('keine Grube: eine Senke ohne Rampe hinaus fällt durch, auch ohne Kiste darin', () => {
    // Dieselbe Grube wie oben, aber die Kiste liegt woanders: Bis zum 29.11.2026 sah das
    // `pruefeKarte` nicht, nur der Test der 18 neuen Bahnen.
    const grube = mit({
      hoehen: [...(TESTBAHN_HOEHE.hoehen ?? []), { art: 'plateau', x: 1, y: 20.5, w: 3, h: 3, hoch: -1 }],
      kisten: [
        [7, 13],
        [7, 8],
      ],
    });
    const fehler = pruefeKarte(grube);
    expect(fehler).toHaveLength(1);
    expect(befund(fehler, 'Vom Abschlag 0 aus erreichbare Grube ohne Weg zum Loch')).toBe(true);
    // Mit einer Rampe hinaus ist es keine Grube mehr.
    const mitRampe = mit({
      hoehen: [
        ...(TESTBAHN_HOEHE.hoehen ?? []),
        { art: 'plateau', x: 1, y: 20.5, w: 3, h: 3, hoch: -1 },
        { art: 'rampe', x: 1, y: 23.5, w: 3, h: 2, nach: 's', von: -1, bis: 0 },
      ],
      kisten: [
        [7, 13],
        [7, 8],
      ],
    });
    expect(pruefeKarte(mitRampe)).toEqual([]);
  });

  it('ein Loch auf einem Podest ohne Rampe ist vom Abschlag aus nicht erreichbar', () => {
    const karte = mit({
      kisten: undefined,
      hoehen: [{ art: 'plateau', x: 3, y: 1, w: 8, h: 6, hoch: 1 }],
    });
    expect(befund(pruefeKarte(karte), 'Vom Abschlag 0 ist das Loch nicht erreichbar')).toBe(true);
    // Mit einer Rampe hinauf geht es.
    const mitRampe = mit({
      kisten: undefined,
      hoehen: [
        { art: 'plateau', x: 3, y: 1, w: 8, h: 6, hoch: 1 },
        { art: 'rampe', x: 5, y: 7, w: 4, h: 4, nach: 'n', von: 0, bis: 1 },
      ],
    });
    expect(pruefeKarte(mitRampe)).toEqual([]);
  });
});
