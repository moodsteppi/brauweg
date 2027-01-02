// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { erreichbarVon, erreichbarZwischen, grubenVon, sichtFrei, umwegUeberKiste, wegZumLoch, wegfeld, zielImWind } from './bot';
import type { Karte } from './karte';
import { KARTEN } from './karten';
import { botLoestKarte } from './karten-pruefen';
import { OHNE_MODIFIKATOR } from './modifikator';
import { BALL_R, KLASSISCHE_WERTE, type Partiezustand, SCHWERKRAFT, neuePartie, starteLoch } from './physik';
import { TESTBAHN_FLACH, TESTBAHN_HOEHE } from './testbahnen';

/*
 * Die Bots an einer Bahn mit Höhe (Golf neu): Das Wegfeld kennt Stufen
 * (hinunter ja, hinauf nein), die Sichtlinie auch, der Plan rechnet den Hang
 * mit, und ob ein Schlag oben ankommt, zeigt der Probeschlag in der echten
 * Physik. Die alten Bahnen bekommen kein Feld mit Sperren.
 */

describe('Wegfeld und Sichtlinie mit Stufen', () => {
  it('die alten Bahnen haben keine Sperren im Wegfeld', () => {
    for (const karte of KARTEN) expect(wegfeld(karte).sperre, karte.id).toBeUndefined();
    expect(wegfeld(TESTBAHN_FLACH).sperre).toBeUndefined();
    expect(wegfeld(TESTBAHN_HOEHE).sperre).toBeDefined();
  });

  it('vom Abschlag führt der Weg über die Rampe, nicht die Stufe hinauf', () => {
    expect(erreichbarVon(TESTBAHN_HOEHE, 7, 25)).toBe(true);
    // Vor der Stufe neben der Rampe (x 2) ist der Weg länger als vor der Rampe (x 7), obwohl
    // das Loch in Luftlinie fast gleich weit ist: Er muss erst zur Rampe hinüber.
    const vorRampe = wegZumLoch(TESTBAHN_HOEHE, true, BALL_R, 7, 20.5);
    const vorStufe = wegZumLoch(TESTBAHN_HOEHE, true, BALL_R, 2, 16.6);
    expect(vorRampe).toBeGreaterThan(0);
    expect(vorStufe).toBeGreaterThan(vorRampe - 1);
    // Auf dem Plateau direkt hinter derselben Stufe ist man dagegen viel näher dran.
    const aufPlateau = wegZumLoch(TESTBAHN_HOEHE, true, BALL_R, 2, 15.4);
    expect(vorStufe - aufPlateau).toBeGreaterThan(4);
  });

  it('hinunter geht es über jede Kante, hinauf nur über die Rampe', () => {
    // Vom Plateau (2, 13) hinunter vor die Stufe (2, 18): einfach über die Kante.
    expect(erreichbarZwischen(TESTBAHN_HOEHE, 2, 13, 2, 18)).toBe(true);
    // Zurück hinauf auch — aber nur, weil es die Rampe gibt.
    expect(erreichbarZwischen(TESTBAHN_HOEHE, 2, 18, 2, 13)).toBe(true);
    const ohneRampe: Karte = {
      ...TESTBAHN_HOEHE,
      id: 'test-ohne-rampe',
      kisten: undefined,
      hoehen: [{ art: 'plateau', x: 0, y: 10, w: 14, h: 6, hoch: 1 }],
    };
    expect(erreichbarZwischen(ohneRampe, 2, 13, 2, 18)).toBe(true);
    expect(erreichbarZwischen(ohneRampe, 2, 18, 2, 13)).toBe(false);
    // Und damit auch nicht mehr zum Loch dahinter.
    expect(erreichbarVon(ohneRampe, 7, 25)).toBe(false);
  });

  it('die Sichtlinie endet an einer Stufe bergauf — bergab und über die Rampe nicht', () => {
    // Gerade nach Norden bei x 2: gegen die 1 E hohe Vorderkante des Plateaus.
    expect(sichtFrei(TESTBAHN_HOEHE, 2, 22, 2, 13)).toBe(false);
    // Dieselbe Linie über die Rampe (x 7).
    expect(sichtFrei(TESTBAHN_HOEHE, 7, 22, 7, 13)).toBe(true);
    // Vom Plateau hinunter über dieselbe Kante.
    expect(sichtFrei(TESTBAHN_HOEHE, 2, 13, 2, 22)).toBe(true);
    // Schräg in die Flanke der Rampe, wo sie schon hoch ist.
    expect(sichtFrei(TESTBAHN_HOEHE, 2, 17, 7, 17)).toBe(false);
    // Knapp an der Flanke entlang, auf der tiefen Seite: Der Ball streifte sie.
    expect(sichtFrei(TESTBAHN_HOEHE, 4.8, 19.5, 4.8, 16.5)).toBe(false);
    // An der flachen Bahn ist all das frei.
    expect(sichtFrei(TESTBAHN_FLACH, 2, 22, 2, 13)).toBe(true);
  });
});

describe('Kraft am Hang', () => {
  it('bergauf braucht der Plan mehr Kraft als in der Ebene, bergab weniger', () => {
    // Vom Fuß der Rampe (7, 21) nach Norden bis aufs Plateau (7, 15): 6 E, davon 4 E Rampe.
    const eben = zielImWind(TESTBAHN_FLACH, KLASSISCHE_WERTE, 7, 21, 0, -1, 6).kraft;
    const hinauf = zielImWind(TESTBAHN_HOEHE, KLASSISCHE_WERTE, 7, 21, 0, -1, 6, 0, undefined, SCHWERKRAFT).kraft;
    const hinunter = zielImWind(TESTBAHN_HOEHE, KLASSISCHE_WERTE, 7, 15, 0, 1, 6, 0, undefined, SCHWERKRAFT).kraft;
    expect(hinauf).toBeGreaterThan(eben * 1.3);
    expect(hinunter).toBeLessThan(eben * 0.7);
    // Ohne Schwerkraft im Aufruf (jede alte Bahn) ist es die Rechnung von vorher.
    expect(zielImWind(TESTBAHN_HOEHE, KLASSISCHE_WERTE, 7, 21, 0, -1, 6).kraft).toBe(eben);
  });

  it('am Querhang hält der Plan vor', () => {
    // Ein sanfter Hügel bei (7, 12); die Linie läuft 1,5 E südlich seiner Mitte vorbei.
    const karte: Karte = {
      ...TESTBAHN_FLACH,
      id: 'test-querhang',
      hoehen: [{ art: 'huegel', x: 7, y: 12, r: 3, hoch: 0.3 }],
    };
    const schlag = zielImWind(karte, KLASSISCHE_WERTE, 3.5, 13.5, 1, 0, 7, 0, undefined, SCHWERKRAFT);
    // Der Hang schiebt von der Mitte weg nach Süden (+y): Vorhalt nach Norden.
    expect(schlag.ry).toBeLessThan(-0.01);
    expect(schlag.ry).toBeGreaterThan(-0.35);
    expect(zielImWind(TESTBAHN_FLACH, KLASSISCHE_WERTE, 3.5, 13.5, 1, 0, 7).ry).toBe(0);
  });
});

describe('Bots spielen die Testbahn', () => {
  it('der beste Bot locht in höchstens Par plus zwei ein — bei jeder Saat', () => {
    for (let saat = 1; saat <= 12; saat += 1) {
      const probe = botLoestKarte(TESTBAHN_HOEHE, 'genie', saat);
      expect(probe.geloest, `Saat ${saat}`).toBe(true);
      expect(probe.schlaege, `Saat ${saat}`).toBeLessThanOrEqual(TESTBAHN_HOEHE.par + 2);
    }
  });

  it('jede Stufe kommt im Schlaglimit an', () => {
    for (const stufe of ['experte', 'standard', 'anfaenger'] as const) {
      let geloest = 0;
      for (let saat = 1; saat <= 8; saat += 1) {
        const probe = botLoestKarte(TESTBAHN_HOEHE, stufe, saat);
        if (probe.geloest && probe.schlaege <= TESTBAHN_HOEHE.schlagLimit) geloest += 1;
      }
      expect(geloest, stufe).toBe(8);
    }
  });

  it('an der Unterkante einer Stufe entlang spielt er lange Schläge, statt zu kriechen', () => {
    // Links von einem hohen Podest führt ein 5 E breiter Gang nach oben, dann um die Ecke zum Loch.
    // Bis zum 29.11.2026 lief der Weg 0,25 E neben der Stufe, keine Linie dorthin war frei, und
    // jeder Bot tippte den Ball in Schritten von 1,5 E den Gang hinauf — 9 Schläge, nicht eingelocht.
    const karte: Karte = {
      ...TESTBAHN_HOEHE,
      id: 'test-gang-an-der-stufe',
      kisten: undefined,
      loch: [11.5, 4],
      abschlaege: [
        [2.5, 25],
        [4, 25],
        [2.5, 26.2],
        [4, 26.2],
      ],
      hoehen: [{ art: 'plateau', x: 5, y: 6, w: 9, h: 14, hoch: 1 }],
    };
    // Die Zelle vor der Stufe (Mitte bei x 4,75) kostet mehr, die eine Reihe weiter draußen nicht.
    const feld = wegfeld(karte);
    const zeile = Math.floor(13 / 0.5) * feld.spalten;
    expect(feld.kosten[zeile + 9]).toBeGreaterThan(1);
    expect(feld.kosten[zeile + 8]).toBe(1);
    for (const stufe of ['genie', 'standard', 'anfaenger'] as const) {
      for (let saat = 1; saat <= 3; saat += 1) {
        const probe = botLoestKarte(karte, stufe, saat);
        expect(probe.geloest, `${stufe}, Saat ${saat}`).toBe(true);
        expect(probe.schlaege, `${stufe}, Saat ${saat}`).toBeLessThanOrEqual(karte.par + 1);
      }
    }
  });

  it('ein Loch oben auf dem Plateau erreicht er über die Rampe', () => {
    // Das Loch auf dem Plateau, die Rampe seitlich versetzt: Der gerade Schlag ginge gegen die Stufe.
    const karte: Karte = {
      ...TESTBAHN_HOEHE,
      id: 'test-loch-oben',
      kisten: undefined,
      loch: [3, 12.5],
      hoehen: [
        { art: 'plateau', x: 0, y: 9, w: 14, h: 7, hoch: 1 },
        { art: 'rampe', x: 9, y: 16, w: 4, h: 4, nach: 'n', von: 0, bis: 1 },
      ],
    };
    for (let saat = 1; saat <= 6; saat += 1) {
      const probe = botLoestKarte(karte, 'genie', saat);
      expect(probe.geloest, `Saat ${saat}`).toBe(true);
      expect(probe.schlaege, `Saat ${saat}`).toBeLessThanOrEqual(karte.par + 2);
    }
  });
});

describe('Kisten am Weg', () => {
  function zustand(): Partiezustand {
    const z = neuePartie({ saat: 3, sitze: 1, botSitze: [0], loecher: 1, karten: [TESTBAHN_HOEHE], modus: 'fun', botStufe: 'genie' });
    starteLoch(z, 0, 0, [TESTBAHN_HOEHE]);
    z.aktuell.mod = OHNE_MODIFIKATOR;
    return z;
  }

  it('mit leerer Hand nimmt der Bot eine Kiste mit, die nah an seiner Linie liegt', () => {
    const z = zustand();
    const b = z.baelle[0];
    // Vom Plateau (8, 15) Richtung Loch: Die Kiste bei (7, 13) liegt knapp neben der Linie.
    b.x = 8;
    b.y = 15;
    const umweg = umwegUeberKiste(z, TESTBAHN_HOEHE, b, 7.5, 9.5, BALL_R);
    expect(umweg).not.toBeNull();
    // Der neue Zielpunkt liegt auf der Geraden durch die Kiste.
    const kreuz = (7 - 8) * ((umweg?.y ?? 0) - 15) - (13 - 15) * ((umweg?.x ?? 0) - 8);
    expect(Math.abs(kreuz)).toBeLessThan(1e-9);
  });

  it('mit voller Hand oder ohne Kiste dort lässt er es', () => {
    const z = zustand();
    const b = z.baelle[0];
    b.x = 8;
    b.y = 15;
    b.hand = 'turbo';
    expect(umwegUeberKiste(z, TESTBAHN_HOEHE, b, 7.5, 9.5, BALL_R)).toBeNull();
    b.hand = null;
    z.aktuell.kistenBis = [0, 500, 0];
    expect(umwegUeberKiste(z, TESTBAHN_HOEHE, b, 7.5, 9.5, BALL_R)).toBeNull();
  });
});

describe('Vorwärtssuche durch Portale (Codex-Review, 29.11.2026)', () => {
  /*
   * Eine Mauer quer über die Bahn (y 11,6 bis 11,9) trennt Nord und Süd.
   * Beide Portale liegen im Norden, das Ausgangsportal B direkt an der Mauer.
   * Nach Süden führt kein Weg — auch nicht durch B: Dort rollt der Ball
   * nur in die Nachbarzellen von B hinaus, und die liegen alle im Norden.
   */
  const MAUER: Karte = {
    ...TESTBAHN_FLACH,
    id: 'test-portal-an-der-mauer',
    breite: 20,
    hoehe: 24,
    abschlaege: [
      [5, 3],
      [6.5, 3],
    ],
    loch: [3, 8],
    waende: [{ x: 0, y: 11.6, w: 20, h: 0.3 }],
    zonen: [
      { art: 'portal', x: 15, y: 5, r: 0.6, ziel: { x: 10.25, y: 10.75 }, paar: 0 },
      { art: 'portal', x: 10.25, y: 10.75, r: 0.6, ziel: { x: 15, y: 5 }, paar: 0 },
    ],
  };

  it('aus einem Portal kommt der Ball nicht hinter die Mauer neben dem Ausgang', () => {
    // 1,5 E südlich der Mitte von B, hinter der Mauer: Bis zum 29.11.2026 nahm die Suche
    // jede freie Zelle im 7 × 7-Raster um den Ausgang auf, auch diese.
    expect(erreichbarZwischen(MAUER, 5, 3, 10.25, 12.25)).toBe(false);
    // Und der Süden ist damit auch keine Grube, in die ein Ball vom Abschlag fiele.
    expect(grubenVon(MAUER, 5, 3)).toEqual([]);
  });

  it('auf der eigenen Seite der Mauer führt das Portal weiter wie bisher', () => {
    // Abschlag im Süden, Portal A dort: Durch A kommt man zu B in den Norden und ans Loch.
    const vonSued: Karte = {
      ...MAUER,
      id: 'test-portal-durch-die-mauer',
      abschlaege: [
        [5, 20],
        [6.5, 20],
      ],
      zonen: [
        { art: 'portal', x: 15, y: 18, r: 0.6, ziel: { x: 10.25, y: 10.75 }, paar: 0 },
        { art: 'portal', x: 10.25, y: 10.75, r: 0.6, ziel: { x: 15, y: 18 }, paar: 0 },
      ],
    };
    expect(erreichbarVon(vonSued, 5, 20)).toBe(true);
    expect(erreichbarZwischen(vonSued, 5, 20, 3, 8)).toBe(true);
    expect(erreichbarZwischen(vonSued, 5, 20, 10.25, 9.75)).toBe(true);
  });
});
