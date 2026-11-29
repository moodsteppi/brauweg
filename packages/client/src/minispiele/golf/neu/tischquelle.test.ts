import { describe, expect, it } from 'vitest';

import type { Karte } from '../karte';
import { Golfnetz, type NetzUmgebung } from '../netz';
import { TAKT_MS, VORLAUF_TAKTE } from '../physik';
import type { GolfSicht } from '../sicht';
import { SPRUNG, Tischquelle } from './tischquelle';

/*
 * Die Tischquelle: die Partie am echten Tisch, wie die 3D-Bühne sie liest.
 *
 * Geprüft wird gegen ein echtes `Golfnetz` mit nachgestellter Umgebung (wie
 * netz.test.ts — kein Server, eine Uhr von Hand). Was am Bildschirm
 * unsichtbar schiefginge: eine Quelle, die selbst rechnet statt den Kern zu
 * fragen; ein Schlag, der am Netz vorbei in den Kern geht; ein Ball, der
 * zwischen zwei Takten springt statt zu rollen — oder der nach dem Wasser
 * als Strich über die Bahn fliegt; und eine Partie, die im verdeckten Tab
 * stehen bleibt.
 */

const BAHN: Karte = {
  id: 'test-quelle',
  name: 'Prüfbahn',
  schwierigkeit: 1,
  breite: 12,
  hoehe: 20,
  par: 2,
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

/** Dieselbe Bahn mit einem Teich quer vor dem Abschlag: Ein Schlag nach vorn geht baden. */
const TEICH: Karte = {
  ...BAHN,
  id: 'test-quelle-teich',
  zonen: [{ art: 'wasser', x: 0, y: 9, w: 12, h: 3 }],
};

/** Dieselbe Bahn, ganz auf einem Plateau in Höhe 1. */
const PLATEAU: Karte = {
  ...BAHN,
  id: 'test-quelle-plateau',
  hoehen: [{ art: 'plateau', x: 0, y: 0, w: 12, h: 20, hoch: 1 }],
};

function sicht(bahn: Karte, teile: Partial<GolfSicht> = {}): GolfSicht {
  return {
    saat: 4711,
    sitze: 2,
    loecher: 2,
    bahnen: [bahn.id, bahn.id],
    botSitze: [],
    zuege: [],
    abIndex: 0,
    ausstiege: [],
    meldungen: {},
    ausgang: null,
    taktMs: TAKT_MS,
    vorlauf: VORLAUF_TAKTE,
    botStufe: 'standard',
    ...teile,
  };
}

interface Aufbau {
  netz: Golfnetz;
  gesendet: { art: string; zug?: { takt: number; nr: number; rx: number; ry: number; kraft: number; art?: string } }[];
  neuVerbunden: () => number;
  stelleUhr: (ms: number) => void;
  uhr: () => number;
}

function aufbau(karten: readonly Karte[] = [BAHN, TEICH, PLATEAU]): Aufbau {
  const gesendet: Aufbau['gesendet'] = [];
  let neu = 0;
  let uhr = 0;
  const umgebung: NetzUmgebung = {
    sende: (a) => gesendet.push(a as Aufbau['gesendet'][number]),
    sendeTakt: () => {},
    neuVerbinden: () => {
      neu += 1;
    },
    jetzt: () => uhr,
    karten,
  };
  return {
    netz: new Golfnetz(umgebung),
    gesendet,
    neuVerbunden: () => neu,
    stelleUhr: (ms) => {
      uhr = ms;
    },
    uhr: () => uhr,
  };
}

/** Eine Quelle an einem Netz, das schon eine Sicht bekommen hat. */
function quelleAn(bahn: Karte = BAHN): Aufbau & { quelle: Tischquelle } {
  const a = aufbau();
  a.netz.nimmSicht(sicht(bahn));
  const quelle = Tischquelle.fuer(a.netz, a.uhr);
  if (quelle === null) throw new Error('Kern fehlt');
  return { ...a, quelle };
}

describe('Tischquelle: Aufbau', () => {
  it('gibt es erst, wenn das Netz einen Kern hat', () => {
    const a = aufbau();
    expect(Tischquelle.fuer(a.netz)).toBeNull();
    a.netz.nimmSicht(sicht(BAHN));
    expect(Tischquelle.fuer(a.netz)).not.toBeNull();
  });

  it('gibt es nicht für eine Partie mit Bahnen, die dieser Stand nicht kennt', () => {
    const a = aufbau();
    a.netz.nimmSicht(sicht(BAHN, { bahnen: ['neu-gibt-es-nicht', BAHN.id] }));
    expect(Tischquelle.fuer(a.netz)).toBeNull();
  });

  it('zeigt die Bahnen DER PARTIE und den lebenden Zustand des Kerns', () => {
    const { netz, quelle } = quelleAn();
    expect(quelle.karten).toBe(netz.karten);
    expect(quelle.karten.map((k) => k.id)).toEqual([BAHN.id, BAHN.id]);
    // Derselbe Zustand, keine Kopie — eine Kopie je Bild wäre die teuerste Zeile der Bühne.
    expect(quelle.zustand()).toBe(netz.kern?.zustand());
  });
});

describe('Tischquelle: Zeit', () => {
  it('rechnet mit `vor` bis zur Wanduhr des Netzes — egal, welches `dt` die Bühne nennt', () => {
    const { quelle, stelleUhr } = quelleAn();
    expect(quelle.zustand().takt).toBe(0);
    stelleUhr(10 * TAKT_MS);
    quelle.vor(16);
    expect(quelle.zustand().takt).toBe(10);
    // Dieselbe Uhrzeit noch einmal: nichts mehr zu rechnen.
    quelle.vor(5000);
    expect(quelle.zustand().takt).toBe(10);
  });

  it('`halteWach` rechnet nur, wenn die Bühne es gerade nicht tut', () => {
    const { quelle, stelleUhr } = quelleAn();
    stelleUhr(10 * TAKT_MS);
    quelle.vor(0);
    // 100 ms nach dem letzten Bild: Die Bühne läuft, der Zeitgeber hält sich heraus.
    stelleUhr(12 * TAKT_MS);
    quelle.halteWach();
    expect(quelle.zustand().takt).toBe(10);
    // Verdeckter Tab — seit 400 ms kein Bild mehr: Jetzt rechnet der Zeitgeber.
    stelleUhr(18 * TAKT_MS);
    quelle.halteWach();
    expect(quelle.zustand().takt).toBe(18);
  });

  it('`halteWach` rechnet auch, wenn die Bühne noch nie gezeichnet hat (sie lädt noch)', () => {
    const { quelle, stelleUhr } = quelleAn();
    stelleUhr(4 * TAKT_MS);
    quelle.halteWach();
    expect(quelle.zustand().takt).toBe(4);
  });
});

describe('Tischquelle: Schlag', () => {
  it('schlägt über das Netz: erst in den Kern, dann auf die Leitung', () => {
    const { netz, quelle, gesendet, stelleUhr } = quelleAn();
    expect(quelle.darfSchlagen(0)).toBe(true);
    expect(quelle.schlage(0, 0, -1, 0.5)).toBe(true);

    expect(gesendet).toHaveLength(1);
    expect(gesendet[0]?.art).toBe('zug');
    expect(gesendet[0]?.zug).toMatchObject({ takt: VORLAUF_TAKTE, nr: 0, rx: 0, ry: -1, kraft: 0.5 });
    expect(netz.kern?.alleEreignisse()).toHaveLength(1);

    const start = quelle.zustand().baelle[0]?.y ?? 0;
    stelleUhr(12 * TAKT_MS);
    quelle.vor(0);
    const ball = quelle.zustand().baelle[0];
    expect(ball?.schlaege).toBe(1);
    expect(ball?.y ?? 0).toBeLessThan(start);
    // Der Ball rollt: Ob geschlagen werden darf, sagt der Kern — jetzt nicht.
    expect(quelle.darfSchlagen(0)).toBe(false);
    expect(quelle.schlage(0, 0, -1, 0.5)).toBe(false);
    expect(gesendet).toHaveLength(1);
  });

  it('weist einen Schlag für einen Sitz ab, den es nicht gibt (Zuschauer)', () => {
    const { quelle, gesendet } = quelleAn();
    expect(quelle.darfSchlagen(-1)).toBe(false);
    expect(quelle.schlage(-1, 0, -1, 0.5)).toBe(false);
    expect(gesendet).toHaveLength(0);
  });

  it('setzt an einer Bahn ohne Kisten nichts ein', () => {
    const { quelle, gesendet } = quelleAn();
    expect(quelle.darfEinsetzen(0)).toBe(false);
    expect(quelle.setzeEin(0, 0, -1, 1)).toBe(false);
    expect(gesendet).toHaveLength(0);
  });
});

describe('Tischquelle: weiche Ballorte', () => {
  it('überblendet zwischen Vortakt und aktuellem Takt mit dem Bruchteil des Netzes', () => {
    const { netz, quelle, stelleUhr } = quelleAn();
    quelle.schlage(0, 0, -1, 0.6);
    // Mitten in Takt 8: Der Kern steht auf Takt 8, der Bruchteil ist ein halber.
    stelleUhr(8.5 * TAKT_MS);
    quelle.vor(0);
    expect(quelle.anteil()).toBeCloseTo(0.5, 6);

    const jetzt = netz.kern!.zustand().baelle[0]!;
    const davor = netz.kern!.vorher().baelle[0]!;
    expect(jetzt.y).not.toBe(davor.y);

    const ort = quelle.ort(0, [0, 0]);
    expect(ort[0]).toBeCloseTo(davor.x + (jetzt.x - davor.x) * 0.5, 9);
    expect(ort[1]).toBeCloseTo(davor.y + (jetzt.y - davor.y) * 0.5, 9);

    // Ein liegender Ball steht still, egal wie weit der Takt ist.
    const ruhend = quelle.ort(1, [0, 0]);
    expect(ruhend).toEqual([netz.kern!.zustand().baelle[1]!.x, netz.kern!.zustand().baelle[1]!.y]);
  });

  it('schreibt in das übergebene Feld und legt keins neu an', () => {
    const { quelle } = quelleAn();
    const ziel: [number, number] = [0, 0];
    expect(quelle.ort(0, ziel)).toBe(ziel);
    // Ein Sitz, den es nicht gibt, lässt das Feld, wie es ist.
    expect(quelle.ort(7, [3, 4])).toEqual([3, 4]);
  });

  it('überblendet einen Sprung NICHT — nach dem Wasser liegt der Ball sofort am alten Ort', () => {
    const { netz, quelle, stelleUhr } = quelleAn(TEICH);
    const startX = quelle.zustand().baelle[0]!.x;
    const startY = quelle.zustand().baelle[0]!.y;
    quelle.schlage(0, 0, -1, 0.6);

    // Takt für Takt, jeweils zur Taktmitte gezeichnet, bis der Ball baden geht.
    let nass = -1;
    const gesehen: string[] = [];
    for (let takt = 1; takt < 200 && nass < 0; takt += 1) {
      stelleUhr((takt + 0.5) * TAKT_MS);
      quelle.vor(0);
      for (const e of quelle.effekte) gesehen.push(e.art);
      if (quelle.effekte.some((e) => e.art === 'wasser')) nass = takt;
    }
    expect(nass).toBeGreaterThan(0);
    // Die Effekte der gerechneten Takte kommen bei der Bühne an.
    expect(gesehen).toContain('wasser');

    const jetzt = netz.kern!.zustand().baelle[0]!;
    const davor = netz.kern!.vorher().baelle[0]!;
    expect(Math.hypot(jetzt.x - davor.x, jetzt.y - davor.y)).toBeGreaterThan(SPRUNG);
    // Zur Taktmitte gefragt — und trotzdem genau am Ziel, nicht auf halbem Weg.
    expect(quelle.ort(0, [0, 0])).toEqual([startX, startY]);
  });

  it('leert die Effekte mit jedem `vor`', () => {
    const { quelle, stelleUhr } = quelleAn();
    stelleUhr(3 * TAKT_MS);
    quelle.vor(0);
    quelle.vor(0);
    expect(quelle.effekte).toHaveLength(0);
  });
});

describe('Tischquelle: Höhe', () => {
  it('ist auf einer flachen Bahn 0', () => {
    const { quelle } = quelleAn();
    expect(quelle.hoch(0)).toBe(0);
    expect(quelle.hoch(7)).toBe(0);
  });

  it('liest die Höhe aus dem Kern: Auf einem Plateau liegt der Ball oben', () => {
    const { quelle, stelleUhr } = quelleAn(PLATEAU);
    expect(quelle.hoch(0)).toBeCloseTo(1, 9);
    quelle.schlage(0, 0, -1, 0.4);
    stelleUhr(6.5 * TAKT_MS);
    quelle.vor(0);
    // Rollt er über das ebene Plateau, bleibt er auf dessen Höhe.
    expect(quelle.hoch(0)).toBeCloseTo(1, 6);
  });
});

describe('Tischquelle: Kernwechsel', () => {
  it('folgt dem neuen Kern, wenn das Netz nach einer Abweisung neu aufbaut', () => {
    const { netz, quelle, stelleUhr } = quelleAn();
    quelle.schlage(0, 0, -1, 0.5);
    stelleUhr(6 * TAKT_MS);
    quelle.vor(0);
    const alterKern = netz.kern;

    // Der Server hat den Schlag abgewiesen: Die volle Liste (ohne ihn) ist die Wahrheit.
    netz.abgewiesen();
    netz.nimmSicht(sicht(BAHN));
    expect(netz.kern).not.toBe(alterKern);

    quelle.vor(0);
    expect(quelle.zustand()).toBe(netz.kern?.zustand());
    expect(quelle.zustand().baelle[0]?.schlaege).toBe(0);
  });
});
