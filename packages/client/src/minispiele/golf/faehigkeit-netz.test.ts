import { describe, expect, it } from 'vitest';

import { Gleichschritt } from './gleichschritt';
import type { Karte } from './karte';
import { Golfnetz, type NetzUmgebung } from './netz';
import { TAKT_MS, VORLAUF_TAKTE, pruefsumme } from './physik';
import { eingabeAusSicht, nimmLochAuf } from './replay';
import type { GolfSicht, GolfZug } from './sicht';
import { TESTBAHN_FLACH, TESTBAHN_HOEHE } from './testbahnen';

/*
 * Einsetzen als ZUG (Golf neu, faehigkeit.ts): über die Leitung, durch den
 * Gleichschritt, und das Replay rechnet ein Loch mit Höhe und Kisten nach.
 *
 * Der Zug ist der vorhandene `ausloesen` — an einer Bahn mit Kisten bedeutet
 * er „die Fähigkeit in der Hand einsetzen". `netz.ts` und das Modul reichen
 * ihn durch wie bisher; hier steht, dass er im Kern das Richtige tut.
 */

/** Flach, mit einer Kiste gleich hinter dem Abschlag (7, 25). */
const KISTENBAHN: Karte = { ...TESTBAHN_FLACH, id: 'test-netz-kisten', kisten: [[7, 21], [7, 12]] };
const KATALOG = [KISTENBAHN, TESTBAHN_HOEHE];

function kopf(zuege: (GolfZug & { sitz: number })[]): GolfSicht {
  return {
    saat: 4711,
    sitze: 2,
    loecher: 2,
    botSitze: [1],
    bahnen: [KISTENBAHN.id, TESTBAHN_HOEHE.id],
    zuege,
    abIndex: 0,
    ausstiege: [],
    meldungen: {},
    ausgang: null,
    taktMs: TAKT_MS,
    vorlauf: VORLAUF_TAKTE,
    botStufe: 'standard',
    modus: 'fun',
    bahnsatz: 'neu',
  };
}

describe('Einsetzen über die Leitung', () => {
  it('Golfnetz.loeseAus schickt den Zug `ausloesen`, und der Kern schaltet die Fähigkeit scharf', () => {
    let jetzt = 0;
    const gesendet: unknown[] = [];
    const umgebung: NetzUmgebung = {
      sende: (aktion) => gesendet.push(aktion),
      sendeTakt: () => {},
      neuVerbinden: () => {},
      jetzt: () => jetzt,
      karten: KATALOG,
    };
    const netz = new Golfnetz(umgebung);
    netz.nimmSicht(kopf([]));
    const kern = netz.kern;
    expect(kern).not.toBeNull();
    if (kern === null) return;
    expect(netz.unbekannteBahnen).toEqual([]);
    expect(kern.zustand().aktuell.kistenBis).toEqual([0, 0]);

    // Ein Schlag durch die Kiste bei (7, 21).
    expect(netz.schlage(0, 0, -1, 0.3)).toBe(true);
    for (let t = 0; t < 60; t += 1) {
      jetzt += TAKT_MS;
      kern.rechneBis(netz.taktJetzt());
    }
    const hand = kern.zustand().baelle[0].hand;
    expect(hand).not.toBeNull();
    expect(hand).not.toBeUndefined();

    // Was auch immer es ist: für den Test eine, die sich scharf schalten lässt.
    kern.zustand().baelle[0].hand = 'turbo';
    expect(netz.loeseAus(0, 0, -1, 1)).toBe(true);
    for (let t = 0; t < VORLAUF_TAKTE + 2; t += 1) {
      jetzt += TAKT_MS;
      kern.rechneBis(netz.taktJetzt());
    }
    expect(kern.zustand().baelle[0].hand).toBeNull();
    expect(kern.zustand().baelle[0].halt).toBe('turbo');

    // Über die Leitung ging ein Schlag ohne `art` und ein Zug mit `art: 'ausloesen'`.
    const zuege = gesendet.map((a) => (a as { zug: GolfZug }).zug);
    expect(zuege.map((z) => z.art ?? 'schlag')).toEqual(['schlag', 'ausloesen']);
    expect('art' in zuege[0]).toBe(false);
  });

  it('ein Tisch mit einer Bahn, die dieser Stand nicht kennt, baut keinen Kern', () => {
    const meldungen: string[] = [];
    const netz = new Golfnetz({
      sende: () => {},
      sendeTakt: () => {},
      neuVerbinden: () => {},
      jetzt: () => 0,
      // Der alte Katalog kennt keine neue Bahn.
      karten: [TESTBAHN_FLACH],
      melde: (text) => meldungen.push(text),
    });
    netz.nimmSicht({ ...kopf([]), bahnen: ['neu-burghof-1-burgtor', 'neu-burghof-2-zugbruecke'] });
    expect(netz.kern).toBeNull();
    expect(netz.unbekannteBahnen).toEqual(['neu-burghof-1-burgtor', 'neu-burghof-2-zugbruecke']);
    expect(meldungen.length).toBe(1);
  });
});

describe('Replay an Bahnen mit Höhe und Kisten', () => {
  const zuege: (GolfZug & { sitz: number })[] = [
    { sitz: 0, takt: 30, nr: 0, rx: 0, ry: -1, kraft: 0.3 },
    { sitz: 0, takt: 70, nr: 1, rx: 0, ry: -1, kraft: 1, art: 'ausloesen' },
    { sitz: 0, takt: 120, nr: 2, rx: 0, ry: -1, kraft: 0.6 },
    { sitz: 0, takt: 260, nr: 3, rx: 0, ry: -1, kraft: 0.3 },
  ];

  it('rechnet jedes Loch so nach, wie es gespielt wurde', () => {
    // Gespielt: derselbe Kern, den das Netz baut.
    const gs = new Gleichschritt({ saat: 4711, sitze: 2, botSitze: [1], loecher: 2, karten: KATALOG, botStufe: 'standard', modus: 'fun' });
    for (const z of zuege) {
      gs.fuegeHinzu({ art: z.art === 'ausloesen' ? 'ausloesen' : 'schlag', takt: z.takt, sitz: z.sitz, nr: z.nr, rx: z.rx, ry: z.ry, kraft: z.kraft });
    }
    let takt = 0;
    while (!gs.zustand().fertig && takt < 20_000) {
      takt += 100;
      gs.rechneBis(takt);
    }
    const gespielt = gs.zustand();
    expect(gespielt.fertig).toBe(true);

    const eingabe = eingabeAusSicht(kopf(zuege), KATALOG);
    expect(eingabe).not.toBeNull();
    if (eingabe === null) return;
    const nachgerechnet: number[][] = [];
    for (let loch = 0; loch < 2; loch += 1) {
      const aufnahme = nimmLochAuf(eingabe, loch, KATALOG);
      expect(aufnahme, `Loch ${loch}`).not.toBeNull();
      if (aufnahme === null) return;
      expect(aufnahme.schlaege).toEqual(gespielt.ergebnis[loch]);
      nachgerechnet.push(aufnahme.schlaege);
      // Der Startzustand des Lochs führt, was die Bahn verlangt.
      if (aufnahme.karte.hoehen !== undefined) expect(aufnahme.start.baelle[0].z).toBeDefined();
      expect(aufnahme.start.aktuell.kistenBis).toBeDefined();
    }
    expect(pruefsumme(nachgerechnet)).toBe(pruefsumme(gespielt.ergebnis));
  });
});
