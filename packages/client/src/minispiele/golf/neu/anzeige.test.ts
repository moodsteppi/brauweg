import { describe, expect, it, vi } from 'vitest';

import type { Karte } from '../karte';
import type { Golfmodus } from '../modifikator';
import type { Golfnetz } from '../netz';
import { type Partiezustand, neuePartie, starteLoch } from '../physik';
import { anzeigeSchluessel, baueAnzeige, zeitText } from './anzeige';
import {
  eingefroren,
  faehigkeitsstand,
  scharfeFaehigkeit,
  setzeFaehigkeitEin,
  standSchluessel,
} from './faehigkeit-anbindung';

/*
 * Die Anbindung der Oberfläche an den Kern: was der Fähigkeitsknopf zeigt
 * (faehigkeit-anbindung.ts) und was über der Bühne steht (anzeige.ts).
 *
 * Geprüft wird die ÜBERSETZUNG, nicht die Regel: Ob eingesetzt werden darf,
 * entscheidet der Kern (`einsatzsperre`, `sperrgrund`) — hier steht, dass
 * die Oberfläche seine Antwort richtig liest, in beiden Welten: an einer
 * Bahn mit Kisten (Golf neu) und an einer alten Bahn im Fun-Modus.
 */

const BAHN: Karte = {
  id: 'test-anzeige',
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

/** Dieselbe Bahn als neue: mit zwei Kisten und einem Kurs. */
const KISTENBAHN: Karte = {
  ...BAHN,
  id: 'neu-burghof-9-pruefbahn',
  kurs: 'burghof',
  kisten: [
    [3, 10],
    [9, 10],
  ],
};

function partie(bahn: Karte, modus: Golfmodus): Partiezustand {
  const karten = [bahn, bahn];
  const z = neuePartie({ saat: 4711, sitze: 2, botSitze: [], loecher: 2, karten, modus });
  starteLoch(z, 0, 0, karten);
  return z;
}

/** Ein Netz, das nur mitschreibt, welcher Zug abgesetzt würde. */
function horchnetz(): { netz: Golfnetz; loeseAus: ReturnType<typeof vi.fn> } {
  const loeseAus = vi.fn(() => true);
  return { netz: { loeseAus } as unknown as Golfnetz, loeseAus };
}

describe('Fähigkeiten an einer Bahn mit Kisten (Golf neu)', () => {
  it('hält im klassischen Modus nichts — dort liegen keine Kisten', () => {
    const z = partie(KISTENBAHN, 'klassisch');
    expect(faehigkeitsstand(z, 0)).toBeNull();
    expect(scharfeFaehigkeit(z, 0)).toBeNull();
  });

  it('hält ohne eingesammelte Kiste nichts', () => {
    expect(faehigkeitsstand(partie(KISTENBAHN, 'fun'), 0)).toBeNull();
  });

  it('Turbo in der Hand: Tippen schaltet scharf — ein Zug ohne Ziel', () => {
    const z = partie(KISTENBAHN, 'fun');
    z.baelle[0]!.hand = 'turbo';
    const stand = faehigkeitsstand(z, 0);
    expect(stand).toMatchObject({ art: 'turbo', einsatz: 'schlag', frei: true, grund: null });

    const { netz, loeseAus } = horchnetz();
    expect(setzeFaehigkeitEin(netz, stand, 0)).toBe(true);
    expect(loeseAus).toHaveBeenCalledWith(0, 0, -1, 1);
  });

  it('zeigt, was scharf ist — neben dem, was schon wieder in der Hand liegt', () => {
    const z = partie(KISTENBAHN, 'fun');
    z.baelle[0]!.halt = 'turbo';
    z.baelle[0]!.hand = 'magnet';
    expect(scharfeFaehigkeit(z, 0)).toBe('turbo');
    // Solange ein Schlag scharf ist, sperrt der Kern das nächste Scharfschalten.
    expect(faehigkeitsstand(z, 0)).toMatchObject({ art: 'magnet', frei: false, grund: 'schonScharf' });
  });

  it('der Schild wartet: nichts zu tippen, kein Zug', () => {
    const z = partie(KISTENBAHN, 'fun');
    z.baelle[0]!.hand = 'schild';
    const stand = faehigkeitsstand(z, 0);
    expect(stand).toMatchObject({ art: 'schild', einsatz: 'haelt', frei: false, grund: null });
    const { netz, loeseAus } = horchnetz();
    expect(setzeFaehigkeitEin(netz, stand, 0)).toBe(false);
    expect(loeseAus).not.toHaveBeenCalled();
  });

  it('die Bombe wird gezielt — und wer führt, darf sie nicht werfen', () => {
    const z = partie(KISTENBAHN, 'fun');
    z.baelle[0]!.hand = 'bombe';
    // Im ersten Loch führen alle: Der Kern sperrt, die Oberfläche nennt den Grund.
    expect(faehigkeitsstand(z, 0)).toMatchObject({ art: 'bombe', einsatz: 'zielen', frei: false, grund: 'fuehrt' });

    // Führt nur der andere, ist sie frei.
    z.aktuell.fuehrend = 0b10;
    const stand = faehigkeitsstand(z, 0);
    expect(stand).toMatchObject({ frei: true, grund: null });

    const { netz, loeseAus } = horchnetz();
    // Ohne Richtung geht eine gezielte Fähigkeit nicht raus.
    expect(setzeFaehigkeitEin(netz, stand, 0)).toBe(false);
    expect(loeseAus).not.toHaveBeenCalled();
    expect(setzeFaehigkeitEin(netz, stand, 0, { rx: 0.6, ry: -0.8, kraft: 0.4 })).toBe(true);
    expect(loeseAus).toHaveBeenCalledWith(0, 0.6, -0.8, 0.4);
  });

  it('der Eisblock geht sofort raus — wenn es jemanden gibt, den er trifft', () => {
    const z = partie(KISTENBAHN, 'fun');
    z.aktuell.fuehrend = 0b10;
    z.baelle[0]!.hand = 'eisblock';
    // Der andere hat in diesem Loch noch nicht geschlagen: kein Ziel.
    expect(faehigkeitsstand(z, 0)).toMatchObject({ art: 'eisblock', einsatz: 'sofort', frei: false, grund: 'keinZiel' });

    z.baelle[1]!.geschlagen = true;
    const stand = faehigkeitsstand(z, 0);
    expect(stand).toMatchObject({ frei: true, grund: null });
    const { netz, loeseAus } = horchnetz();
    expect(setzeFaehigkeitEin(netz, stand, 0)).toBe(true);
    expect(loeseAus).toHaveBeenCalledWith(0, 0, -1, 1);
  });

  it('meldet den Eisblock am eigenen Ball', () => {
    const z = partie(KISTENBAHN, 'fun');
    expect(eingefroren(z, 0)).toBe(false);
    z.baelle[0]!.eingefroren = true;
    expect(eingefroren(z, 0)).toBe(true);
    expect(eingefroren(z, -1)).toBe(false);
  });

  it('setzt für einen Zuschauer und ohne Fähigkeit nie etwas ab', () => {
    const z = partie(KISTENBAHN, 'fun');
    z.baelle[0]!.hand = 'turbo';
    const { netz, loeseAus } = horchnetz();
    expect(setzeFaehigkeitEin(netz, faehigkeitsstand(z, 0), -1)).toBe(false);
    expect(setzeFaehigkeitEin(netz, null, 0)).toBe(false);
    expect(faehigkeitsstand(z, -1)).toBeNull();
    expect(faehigkeitsstand(z, 7)).toBeNull();
    expect(loeseAus).not.toHaveBeenCalled();
  });
});

describe('Fähigkeiten an einer alten Bahn im Fun-Modus', () => {
  it('Turbo wirkt von selbst mit dem nächsten Schlag: Der Knopf leuchtet, zu tippen gibt es nichts', () => {
    const z = partie(BAHN, 'fun');
    z.baelle[0]!.halt = 'turbo';
    expect(faehigkeitsstand(z, 0)).toEqual({ art: 'turbo', einsatz: 'schlag', frei: false, grund: null, scharf: true });
    // „Scharf neben der Hand" gibt es nur an Bahnen mit Kisten.
    expect(scharfeFaehigkeit(z, 0)).toBeNull();
  });

  it('der Störschlag nennt den Sperrgrund des Kerns', () => {
    const z = partie(BAHN, 'fun');
    z.baelle[0]!.halt = 'bombe';
    expect(faehigkeitsstand(z, 0)).toMatchObject({ art: 'bombe', einsatz: 'zielen', frei: false, grund: 'fuehrt' });
    z.aktuell.fuehrend = 0b10;
    expect(faehigkeitsstand(z, 0)).toMatchObject({ einsatz: 'zielen', frei: true, grund: null });
    z.baelle[0]!.halt = 'tausch';
    expect(faehigkeitsstand(z, 0)).toMatchObject({ art: 'tausch', einsatz: 'sofort' });
  });
});

describe('standSchluessel', () => {
  it('ändert sich mit allem, was der Knopf zeigt', () => {
    const basis = { art: 'bombe', einsatz: 'zielen', frei: true, grund: null, scharf: false } as const;
    const schluessel = new Set([
      standSchluessel(null),
      standSchluessel(basis),
      standSchluessel({ ...basis, frei: false, grund: 'fuehrt' }),
      standSchluessel({ ...basis, art: 'eisblock', einsatz: 'sofort' }),
      standSchluessel({ ...basis, scharf: true }),
    ]);
    expect(schluessel.size).toBe(5);
    expect(standSchluessel(null)).toBe('');
  });
});

describe('baueAnzeige', () => {
  it('liest Loch, Bahn, Par und Zeit aus Kern und Bahn', () => {
    const z = partie(KISTENBAHN, 'fun');
    const a = baueAnzeige(z, KISTENBAHN, 0);
    expect(a).toMatchObject({
      loch: 0,
      loecher: 2,
      karte: 0,
      bahnId: KISTENBAHN.id,
      bahn: 'Prüfbahn',
      kurs: 'burghof',
      par: 3,
      schlaege: [0, 0],
      gesamt: [0, 0],
      dabei: [true, true],
      eingelocht: [false, false],
      pause: false,
      darf: true,
      faehigkeit: null,
      scharf: '',
      eingefroren: false,
    });
    // Die Restzeit ist das Limit des Kerns für dieses Loch (ein Loch-Effekt kann es strecken).
    expect(a.restS).toBeGreaterThanOrEqual(KISTENBAHN.zeitLimitS);
    // Im Fun-Modus zieht jedes Loch einen Effekt — auch das nächste ist schon bekannt.
    expect(a.effekt).not.toBe('');
    expect(a.naechsterEffekt).not.toBe('');
  });

  it('kennt im klassischen Modus keinen Loch-Effekt und an alten Bahnen keinen Kurs', () => {
    const z = partie(BAHN, 'klassisch');
    const a = baueAnzeige(z, BAHN, 0);
    expect(a.effekt).toBe('');
    expect(a.naechsterEffekt).toBe('');
    expect(a.windGrad).toBeNull();
    expect(a.windStufe).toBe(-1);
    expect(a.kurs).toBe('');
    expect(a.restS).toBe(60);
  });

  it('zählt die Schläge des laufenden Lochs zur Summe — und nach dem Lochende nicht doppelt', () => {
    const z = partie(BAHN, 'klassisch');
    z.baelle[0]!.schlaege = 3;
    expect(baueAnzeige(z, BAHN, 0).gesamt[0]).toBe(3);
    // Das Loch ist vorbei: Sein Stand steht jetzt in `ergebnis`.
    z.ergebnis[0] = [3, 2];
    z.aktuell.endeTakt = z.takt;
    z.aktuell.pauseBis = z.takt + 40;
    const pause = baueAnzeige(z, BAHN, 0);
    expect(pause.pause).toBe(true);
    expect(pause.gesamt).toEqual([3, 2]);
    expect(pause.pauseRest).toBe(2);
  });

  it('ein Zuschauer darf nie schlagen', () => {
    const z = partie(BAHN, 'klassisch');
    expect(baueAnzeige(z, BAHN, -1)).toMatchObject({ darf: false, faehigkeit: null, binTroedler: false });
  });

  it('der Schlüssel ändert sich nur, wenn sich etwas Gezeigtes ändert', () => {
    const z = partie(BAHN, 'klassisch');
    const vorher = anzeigeSchluessel(baueAnzeige(z, BAHN, 0));
    expect(anzeigeSchluessel(baueAnzeige(z, BAHN, 0))).toBe(vorher);
    z.baelle[1]!.schlaege = 1;
    expect(anzeigeSchluessel(baueAnzeige(z, BAHN, 0))).not.toBe(vorher);
  });
});

describe('zeitText', () => {
  it('schreibt Sekunden als Minuten und Sekunden', () => {
    expect(zeitText(0)).toBe('0:00');
    expect(zeitText(9)).toBe('0:09');
    expect(zeitText(65)).toBe('1:05');
    expect(zeitText(120)).toBe('2:00');
  });
});
