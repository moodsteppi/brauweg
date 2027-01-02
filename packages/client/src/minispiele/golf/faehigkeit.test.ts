// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { botFaehigkeit } from './bot-stoer';
import {
  EINSATZWEISE,
  FAEHIGKEITEN,
  type Faehigkeit,
  KISTE_TAKTE,
  einsatzsperre,
  einsetzenErlaubt,
  eisblockZiel,
  faehigkeitAus,
  hatKisten,
  inDerHand,
  istEingefroren,
  kisteDa,
  kisteRest,
  mitFaehigkeiten,
  scharf,
} from './faehigkeit';
import { Gleichschritt } from './gleichschritt';
import type { Karte } from './karte';
import { OHNE_MODIFIKATOR } from './modifikator';
import {
  type Effektereignis,
  type Ereignis,
  type Partiezustand,
  V_MAX,
  kopiere,
  neuePartie,
  schritt,
  starteLoch,
} from './physik';
import { TURBO_FAKTOR, felderVon } from './powerup';
import { TESTBAHN_FLACH, TESTBAHN_HOEHE } from './testbahnen';

/*
 * Fähigkeiten zum Einsammeln (Golf neu, faehigkeit.ts): Kiste weg und wieder
 * da, höchstens eine in der Hand, jede der sechs Fähigkeiten, die
 * Fairness-Grenzen der Störschläge — und dass eine Bahn ohne Kisten und der
 * klassische Modus von alledem nichts haben.
 */

/** Flach, mit zwei Kisten auf der Linie vom Abschlag (7, 25) nach Norden. */
const KISTENBAHN: Karte = { ...TESTBAHN_FLACH, id: 'test-kisten', kisten: [[7, 20], [7, 12]] };

/** Dieselbe Bahn mit einer Mauer quer vor dem Loch — für den Geist. */
const MAUERBAHN: Karte = { ...KISTENBAHN, id: 'test-kisten-mauer', waende: [{ x: 0, y: 14, w: 14, h: 0.8 }] };

function partie(karte: Karte, sitze = 2, modus: 'klassisch' | 'fun' = 'fun'): Partiezustand {
  const z = neuePartie({ saat: 7, sitze, botSitze: [], loecher: 2, karten: [karte, karte], modus });
  starteLoch(z, 0, 0, [karte, karte]);
  // Ohne den gewürfelten Loch-Effekt (Wind, Riesenball …): Hier geht es um die Fähigkeiten.
  z.aktuell.mod = OHNE_MODIFIKATOR;
  return z;
}

function lege(z: Partiezustand, sitz: number, x: number, y: number): void {
  const b = z.baelle[sitz];
  b.x = x;
  b.y = y;
  b.letzteRuheX = x;
  b.letzteRuheY = y;
  // Kein Geist mehr: Er hat in diesem Loch schon geschlagen.
  b.geschlagen = true;
}

let laufnummer = 0;
function schlag(z: Partiezustand, sitz: number, rx: number, ry: number, kraft: number): Ereignis {
  laufnummer += 1;
  return { art: 'schlag', takt: z.takt, sitz, nr: laufnummer, rx, ry, kraft };
}
function einsatz(z: Partiezustand, sitz: number, rx = 0, ry = -1, kraft = 1): Ereignis {
  laufnummer += 1;
  return { art: 'ausloesen', takt: z.takt, sitz, nr: laufnummer, rx, ry, kraft };
}

/** Rechnet `takte` Takte, im ersten mit diesen Ereignissen; sammelt die Effekte. */
function rechne(z: Partiezustand, karte: Karte, takte: number, ereignisse: Ereignis[] = []): Effektereignis[] {
  const effekte: Effektereignis[] = [];
  for (let t = 0; t < takte; t += 1) {
    schritt(z, t === 0 ? ereignisse : [], [karte, karte]);
    for (const e of z.letzteEreignisse) effekte.push(e);
  }
  return effekte;
}

/** Sitz 1 liegt zurück (Sitz 0 führt) — so darf Sitz 1 Störungen ziehen und einsetzen. */
function sitzEinsLiegtZurueck(z: Partiezustand): void {
  z.aktuell.fuehrend = 1 << 0;
}

describe('Wo es Fähigkeiten gibt', () => {
  it('an einer Bahn mit Kisten im Fun-Modus: Kisten liegen da, die Hand ist leer, keine gewürfelten Felder', () => {
    const z = partie(KISTENBAHN);
    expect(hatKisten(KISTENBAHN)).toBe(true);
    expect(mitFaehigkeiten(z)).toBe(true);
    expect(z.aktuell.kistenBis).toEqual([0, 0]);
    expect(kisteDa(z, 0)).toBe(true);
    expect(kisteDa(z, 1)).toBe(true);
    expect(kisteDa(z, 2)).toBe(false);
    for (const b of z.baelle) {
      expect(b.hand).toBeNull();
      expect(b.eingefroren).toBe(false);
      expect(inDerHand(b)).toBeNull();
    }
    // Die Kisten ERSETZEN die gewürfelten Power-up-Felder.
    const frisch = neuePartie({ saat: 7, sitze: 2, botSitze: [], loecher: 1, karten: [KISTENBAHN], modus: 'fun' });
    starteLoch(frisch, 0, 0, [KISTENBAHN]);
    expect(frisch.aktuell.mod.roulette).not.toBeNull();
    expect(felderVon(frisch.aktuell.mod)).toEqual([]);
  });

  it('klassisch liegen auch an einer Bahn mit Kisten keine', () => {
    const z = partie(KISTENBAHN, 2, 'klassisch');
    expect(mitFaehigkeiten(z)).toBe(false);
    expect(z.aktuell.kistenBis).toBeUndefined();
    expect('hand' in z.baelle[0]).toBe(false);
    lege(z, 0, 7, 22);
    const effekte = rechne(z, KISTENBAHN, 60, [schlag(z, 0, 0, -1, 0.3)]);
    expect(effekte.some((e) => e.art === 'kiste')).toBe(false);
    expect(einsatzsperre(z, 0)).toBe('keine');
  });

  it('eine Bahn ohne Kisten bekommt im Fun-Modus weiter die gewürfelten Felder', () => {
    const z = neuePartie({ saat: 7, sitze: 2, botSitze: [], loecher: 1, karten: [TESTBAHN_FLACH], modus: 'fun' });
    starteLoch(z, 0, 0, [TESTBAHN_FLACH]);
    expect(hatKisten(TESTBAHN_FLACH)).toBe(false);
    expect(mitFaehigkeiten(z)).toBe(false);
    expect(felderVon(z.aktuell.mod).length).toBeGreaterThan(0);
    expect('hand' in z.baelle[0]).toBe(false);
  });
});

describe('Kiste', () => {
  it('wer hindurchrollt, hält eine Fähigkeit; die Kiste ist für alle weg und nach 10 s wieder da', () => {
    const z = partie(KISTENBAHN);
    lege(z, 0, 7, 22.5);
    const effekte = rechne(z, KISTENBAHN, 40, [schlag(z, 0, 0, -1, 0.22)]);
    const griff = effekte.find((e) => e.art === 'kiste');
    expect(griff).toBeDefined();
    if (griff?.art !== 'kiste') return;
    expect(griff.sitz).toBe(0);
    expect(griff.kiste).toBe(0);
    expect(FAEHIGKEITEN).toContain(griff.faehigkeit);
    expect(z.baelle[0].hand).toBe(griff.faehigkeit);
    expect(inDerHand(z.baelle[0])).toBe(griff.faehigkeit);
    expect(kisteDa(z, 0)).toBe(false);
    expect(kisteDa(z, 1)).toBe(true);
    expect(kisteRest(z, 0)).toBeGreaterThan(KISTE_TAKTE - 40);
    expect(kisteRest(z, 1)).toBe(0);
    expect(z.aktuell.kistenZaehler).toBe(1);

    // Bis kurz davor ist sie weg, dann liegt sie wieder da — und meldet sich.
    const weg = z.aktuell.kistenBis?.[0] ?? 0;
    const spaeter = rechne(z, KISTENBAHN, weg - z.takt + 1);
    expect(spaeter.filter((e) => e.art === 'kisteWieder')).toEqual([{ art: 'kisteWieder', kiste: 0, x: 7, y: 20 }]);
    expect(kisteDa(z, 0)).toBe(true);
    expect(kisteRest(z, 0)).toBe(0);
  });

  it('mit voller Hand rollt der Ball über die nächste hinweg, und sie bleibt liegen', () => {
    const z = partie(KISTENBAHN);
    lege(z, 0, 7, 22.5);
    // Fest genug für beide Kisten (y 20 und y 12).
    const effekte = rechne(z, KISTENBAHN, 80, [schlag(z, 0, 0, -1, 0.55)]);
    expect(effekte.filter((e) => e.art === 'kiste').length).toBe(1);
    expect(z.baelle[0].y).toBeLessThan(12);
    expect(kisteDa(z, 0)).toBe(false);
    expect(kisteDa(z, 1)).toBe(true);
  });

  it('eine weggenommene Kiste gibt dem Nächsten nichts', () => {
    const z = partie(KISTENBAHN);
    lege(z, 0, 7, 22.5);
    lege(z, 1, 5, 20);
    rechne(z, KISTENBAHN, 40, [schlag(z, 0, 0, -1, 0.22)]);
    expect(z.baelle[0].hand).not.toBeNull();
    // Sitz 1 rollt quer durch dieselbe Stelle.
    const effekte = rechne(z, KISTENBAHN, 60, [schlag(z, 1, 1, 0, 0.25)]);
    expect(effekte.some((e) => e.art === 'kiste')).toBe(false);
    expect(z.baelle[1].hand).toBeNull();
  });

  it('was in der Kiste steckt, hängt nur an Saat, Loch, Kiste, Sitz und Zähler', () => {
    expect(faehigkeitAus(7, 0, 1, 2, 3, true)).toBe(faehigkeitAus(7, 0, 1, 2, 3, true));
    // Über viele Griffe kommt jede der sechs vor — und ohne Störungen nur die vier friedlichen.
    const alle = new Set<Faehigkeit>();
    const friedlich = new Set<Faehigkeit>();
    for (let saat = 1; saat <= 40; saat += 1) {
      for (let zaehler = 0; zaehler < 6; zaehler += 1) {
        alle.add(faehigkeitAus(saat, 1, zaehler % 3, zaehler % 4, zaehler, true));
        friedlich.add(faehigkeitAus(saat, 1, zaehler % 3, zaehler % 4, zaehler, false));
      }
    }
    expect([...alle].sort()).toEqual([...FAEHIGKEITEN].sort());
    expect([...friedlich].sort()).toEqual(['geist', 'magnet', 'schild', 'turbo']);
  });

  it('im ersten Loch führen alle: In den Kisten stecken dann keine Störungen', () => {
    for (let saat = 1; saat <= 30; saat += 1) {
      const z = neuePartie({ saat, sitze: 2, botSitze: [], loecher: 2, karten: [KISTENBAHN, KISTENBAHN], modus: 'fun' });
      starteLoch(z, 0, 0, [KISTENBAHN, KISTENBAHN]);
      z.aktuell.mod = OHNE_MODIFIKATOR;
      lege(z, 0, 7, 22.5);
      rechne(z, KISTENBAHN, 40, [schlag(z, 0, 0, -1, 0.22)]);
      expect(['turbo', 'magnet', 'geist', 'schild']).toContain(z.baelle[0].hand);
    }
  });
});

describe('Turbo, Magnet, Geist: scharf schalten', () => {
  it('Turbo: aus der Hand in den Halt, und der nächste Schlag ist 1,6-mal so schnell', () => {
    const z = partie(KISTENBAHN);
    lege(z, 0, 3, 24);
    z.baelle[0].hand = 'turbo';
    expect(EINSATZWEISE.turbo).toBe('scharf');
    expect(einsatzsperre(z, 0)).toBeNull();
    const effekte = rechne(z, KISTENBAHN, 1, [einsatz(z, 0)]);
    expect(effekte).toContainEqual({ art: 'einsatz', sitz: 0, faehigkeit: 'turbo', x: 3, y: 24, ziel: -1 });
    expect(z.baelle[0].hand).toBeNull();
    expect(z.baelle[0].halt).toBe('turbo');
    expect(scharf(z.baelle[0])).toBe('turbo');
    // Der Ball liegt noch — scharf schalten ist kein Schlag.
    expect(z.baelle[0].ruht).toBe(true);
    expect(z.baelle[0].schlaege).toBe(0);

    rechne(z, KISTENBAHN, 1, [schlag(z, 0, 0, -1, 0.5)]);
    expect(z.baelle[0].wirkung).toBe('turbo');
    expect(z.baelle[0].halt).toBeNull();
    expect(scharf(z.baelle[0])).toBeNull();
    expect(z.baelle[0].schlagTempo).toBe(0.5 * V_MAX * TURBO_FAKTOR);
  });

  it('scharf schalten geht auch, während der eigene Ball rollt', () => {
    const z = partie(KISTENBAHN);
    lege(z, 0, 3, 24);
    z.baelle[0].hand = 'magnet';
    rechne(z, KISTENBAHN, 5, [schlag(z, 0, 0, -1, 0.5)]);
    expect(z.baelle[0].ruht).toBe(false);
    expect(einsetzenErlaubt(z, 0)).toBe(true);
    rechne(z, KISTENBAHN, 1, [einsatz(z, 0)]);
    expect(z.baelle[0].halt).toBe('magnet');
    // Der laufende Schlag bleibt, wie er ist; erst der nächste nimmt den Magnet mit.
    expect(z.baelle[0].wirkung).toBeNull();
  });

  it('nur eine Fähigkeit ist scharf: Die zweite wartet in der Hand', () => {
    const z = partie(KISTENBAHN);
    lege(z, 0, 3, 24);
    z.baelle[0].hand = 'turbo';
    rechne(z, KISTENBAHN, 1, [einsatz(z, 0)]);
    z.baelle[0].hand = 'geist';
    expect(einsatzsperre(z, 0)).toBe('schonScharf');
    rechne(z, KISTENBAHN, 1, [einsatz(z, 0)]);
    expect(z.baelle[0].halt).toBe('turbo');
    expect(z.baelle[0].hand).toBe('geist');
  });

  it('Geist: Der nächste Schlag geht durch die Bahnmauer', () => {
    const ohne = partie(MAUERBAHN);
    lege(ohne, 0, 3, 20);
    rechne(ohne, MAUERBAHN, 200, [schlag(ohne, 0, 0, -1, 0.5)]);
    expect(ohne.baelle[0].y).toBeGreaterThan(14.8);

    const mit = partie(MAUERBAHN);
    lege(mit, 0, 3, 20);
    mit.baelle[0].hand = 'geist';
    rechne(mit, MAUERBAHN, 1, [einsatz(mit, 0)]);
    rechne(mit, MAUERBAHN, 200, [schlag(mit, 0, 0, -1, 0.5)]);
    expect(mit.baelle[0].y).toBeLessThan(14);
    expect(mit.baelle[0].ruht).toBe(true);
  });

  it('Geist geht durch Mauern, aber nicht eine Stufe hinauf', () => {
    const z = neuePartie({ saat: 7, sitze: 1, botSitze: [], loecher: 1, karten: [TESTBAHN_HOEHE], modus: 'fun' });
    starteLoch(z, 0, 0, [TESTBAHN_HOEHE]);
    z.aktuell.mod = OHNE_MODIFIKATOR;
    lege(z, 0, 2, 22);
    z.baelle[0].hand = 'geist';
    schritt(z, [einsatz(z, 0)], [TESTBAHN_HOEHE]);
    let minY = 99;
    schritt(z, [schlag(z, 0, 0, -1, 0.5)], [TESTBAHN_HOEHE]);
    for (let t = 0; t < 200; t += 1) {
      schritt(z, [], [TESTBAHN_HOEHE]);
      if (z.baelle[0].y < minY) minY = z.baelle[0].y;
    }
    // Die Vorderkante des Plateaus liegt bei y 16.
    expect(minY).toBeGreaterThan(16);
    expect(z.baelle[0].z).toBe(0);
  });

  it('Magnet: Das Loch zieht den ausrollenden Ball an', () => {
    /** Abstand zum Loch (7, 4) nach einem Schlag, der knapp links daran vorbeizielt; 0 heißt eingelocht. */
    const abstand = (magnet: boolean): number => {
      const z = partie(KISTENBAHN, 1);
      lege(z, 0, 6.1, 12);
      if (magnet) {
        z.baelle[0].hand = 'magnet';
        rechne(z, KISTENBAHN, 1, [einsatz(z, 0)]);
      }
      rechne(z, KISTENBAHN, 2, [schlag(z, 0, 0, -1, 0.38)]);
      // Bis er liegt, nicht länger: Allein am Tisch beginnt nach dem Einlochen gleich das nächste Loch.
      for (let t = 0; t < 300 && !z.baelle[0].ruht; t += 1) rechne(z, KISTENBAHN, 1);
      const b = z.baelle[0];
      expect(b.ruht).toBe(true);
      return b.eingelocht ? 0 : Math.sqrt((b.x - 7) * (b.x - 7) + (b.y - 4) * (b.y - 4));
    };
    const ohne = abstand(false);
    const mit = abstand(true);
    expect(ohne).toBeGreaterThan(0.6);
    expect(mit).toBeLessThan(ohne - 0.3);
  });
});

describe('Schild', () => {
  it('liegt in der Hand und braucht keinen Zug', () => {
    const z = partie(KISTENBAHN);
    lege(z, 0, 3, 24);
    z.baelle[0].hand = 'schild';
    expect(EINSATZWEISE.schild).toBe('passiv');
    expect(einsatzsperre(z, 0)).toBe('passiv');
    rechne(z, KISTENBAHN, 1, [einsatz(z, 0)]);
    expect(z.baelle[0].hand).toBe('schild');
  });

  it('wehrt den Stoß eines fremden Balls ab und ist dann weg', () => {
    const z = partie(KISTENBAHN);
    lege(z, 0, 3, 18);
    lege(z, 1, 3, 23);
    z.baelle[0].hand = 'schild';
    const effekte = rechne(z, KISTENBAHN, 80, [schlag(z, 1, 0, -1, 0.4)]);
    expect(effekte.some((e) => e.art === 'schild' && e.sitz === 0)).toBe(true);
    // Der Träger hat sich nicht gerührt, der andere ist abgeprallt.
    expect(z.baelle[0].x).toBe(3);
    expect(z.baelle[0].y).toBe(18);
    expect(z.baelle[0].hand).toBeNull();
    expect(z.baelle[1].y).toBeGreaterThan(18.6);
  });
});

describe('Bombe', () => {
  it('gezielt wie ein Schlag: Sie zündet im nächsten Takt und stößt die Bälle am Ziel weg', () => {
    const z = partie(KISTENBAHN);
    sitzEinsLiegtZurueck(z);
    lege(z, 0, 7, 10);
    lege(z, 1, 7, 18.5);
    z.baelle[1].hand = 'bombe';
    expect(EINSATZWEISE.bombe).toBe('zielen');
    expect(einsatzsperre(z, 1)).toBeNull();
    // 8 E nach Norden: halbe Kraft bei 16 E Reichweite. Die Zielstelle liegt 0,5 E südlich von Sitz 0.
    const erster = rechne(z, KISTENBAHN, 1, [einsatz(z, 1, 0, -1, 0.5)]);
    expect(erster).toContainEqual({ art: 'einsatz', sitz: 1, faehigkeit: 'bombe', x: 7, y: 10.5, ziel: -1 });
    expect(z.aktuell.bombe).toEqual({ sitz: 1, x: 7, y: 10.5, takt: z.takt });
    expect(z.baelle[1].hand).toBeNull();
    expect(z.baelle[0].ruht).toBe(true);
    const zweiter = rechne(z, KISTENBAHN, 1);
    expect(zweiter.some((e) => e.art === 'bombe')).toBe(true);
    expect(z.aktuell.bombe).toBeNull();
    expect(z.baelle[0].ruht).toBe(false);
    // Weg von der Bombe: nach Norden.
    expect(z.baelle[0].vy).toBeLessThan(-5);
    rechne(z, KISTENBAHN, 200);
    expect(z.baelle[0].y).toBeLessThan(6);
    // Der Werfer liegt weit genug weg.
    expect(z.baelle[1].y).toBe(18.5);
  });

  it('der Schild wehrt sie ab — und die Bombe ist trotzdem verbraucht', () => {
    const z = partie(KISTENBAHN);
    sitzEinsLiegtZurueck(z);
    lege(z, 0, 7, 10);
    lege(z, 1, 7, 18.5);
    z.baelle[0].hand = 'schild';
    z.baelle[1].hand = 'bombe';
    const effekte = rechne(z, KISTENBAHN, 3, [einsatz(z, 1, 0, -1, 0.5)]);
    expect(effekte.some((e) => e.art === 'schild' && e.sitz === 0)).toBe(true);
    expect(z.baelle[0].ruht).toBe(true);
    expect(z.baelle[0].y).toBe(10);
    expect(z.baelle[0].hand).toBeNull();
    expect(z.baelle[1].hand).toBeNull();
  });

  it('Fairness: Wer führt, setzt keine Störung ein; und höchstens eine je Spieler und Loch', () => {
    const z = partie(KISTENBAHN);
    sitzEinsLiegtZurueck(z);
    lege(z, 0, 7, 10);
    lege(z, 1, 7, 18.5);
    // Sitz 0 führt.
    z.baelle[0].hand = 'bombe';
    expect(einsatzsperre(z, 0)).toBe('fuehrt');
    rechne(z, KISTENBAHN, 2, [einsatz(z, 0, 0, 1, 0.5)]);
    expect(z.baelle[0].hand).toBe('bombe');
    expect(z.aktuell.bombe).toBeNull();
    // Sitz 1 wirft seine — eine zweite in diesem Loch geht nicht mehr.
    z.baelle[1].hand = 'bombe';
    rechne(z, KISTENBAHN, 3, [einsatz(z, 1, 1, 0, 0.3)]);
    expect(z.baelle[1].hand).toBeNull();
    z.baelle[1].hand = 'eisblock';
    expect(einsatzsperre(z, 1)).toBe('genutzt');
  });

  it('wer seine Störung hatte, zieht aus der nächsten Kiste nur noch Friedliches', () => {
    for (let saat = 1; saat <= 30; saat += 1) {
      const z = neuePartie({ saat, sitze: 2, botSitze: [], loecher: 2, karten: [KISTENBAHN, KISTENBAHN], modus: 'fun' });
      starteLoch(z, 0, 0, [KISTENBAHN, KISTENBAHN]);
      z.aktuell.mod = OHNE_MODIFIKATOR;
      sitzEinsLiegtZurueck(z);
      z.aktuell.stoerGenutzt = 1 << 1;
      lege(z, 1, 7, 22.5);
      rechne(z, KISTENBAHN, 40, [schlag(z, 1, 0, -1, 0.22)]);
      expect(['turbo', 'magnet', 'geist', 'schild']).toContain(z.baelle[1].hand);
    }
  });

  it('wer zurückliegt, zieht auch Bombe und Eisblock', () => {
    const gezogen = new Set<string>();
    for (let saat = 1; saat <= 60; saat += 1) {
      const z = neuePartie({ saat, sitze: 2, botSitze: [], loecher: 2, karten: [KISTENBAHN, KISTENBAHN], modus: 'fun' });
      starteLoch(z, 0, 0, [KISTENBAHN, KISTENBAHN]);
      z.aktuell.mod = OHNE_MODIFIKATOR;
      sitzEinsLiegtZurueck(z);
      lege(z, 1, 7, 22.5);
      rechne(z, KISTENBAHN, 40, [schlag(z, 1, 0, -1, 0.22)]);
      gezogen.add(String(z.baelle[1].hand));
    }
    expect(gezogen.has('bombe')).toBe(true);
    expect(gezogen.has('eisblock')).toBe(true);
  });
});

describe('Eisblock', () => {
  function aufbau(): Partiezustand {
    const z = partie(KISTENBAHN, 3);
    // Sitz 0 führt, die anderen liegen zurück.
    z.aktuell.fuehrend = 1 << 0;
    lege(z, 0, 4, 12);
    lege(z, 1, 10, 22);
    lege(z, 2, 10, 16);
    return z;
  }

  it('trifft den Besten unter den anderen, die das Loch noch spielen', () => {
    const z = aufbau();
    z.baelle[0].schlaege = 1;
    z.baelle[2].schlaege = 2;
    expect(eisblockZiel(z, 1)).toBe(0);
    // Hat der eingelocht, trifft es den Nächstbesten.
    z.baelle[0].eingelocht = true;
    z.baelle[0].fertigTakt = z.takt;
    expect(eisblockZiel(z, 1)).toBe(2);
    // Ein Geist (noch nicht geschlagen) wird nicht getroffen.
    z.baelle[2].geschlagen = false;
    expect(eisblockZiel(z, 1)).toBe(-1);
    z.baelle[1].hand = 'eisblock';
    expect(einsatzsperre(z, 1)).toBe('keinZiel');
  });

  it('der nächste Schlag des Getroffenen zählt, bewegt den Ball aber nicht; der übernächste rollt wieder', () => {
    const z = aufbau();
    z.baelle[1].hand = 'eisblock';
    expect(EINSATZWEISE.eisblock).toBe('sofort');
    const effekte = rechne(z, KISTENBAHN, 1, [einsatz(z, 1)]);
    expect(effekte).toContainEqual({ art: 'einsatz', sitz: 1, faehigkeit: 'eisblock', x: 4, y: 12, ziel: 0 });
    expect(effekte).toContainEqual({ art: 'eingefroren', sitz: 0, von: 1, x: 4, y: 12 });
    expect(istEingefroren(z.baelle[0])).toBe(true);
    expect(z.baelle[1].hand).toBeNull();

    const eis = rechne(z, KISTENBAHN, 20, [schlag(z, 0, 0, -1, 0.5)]);
    expect(eis).toContainEqual({ art: 'aufgetaut', sitz: 0, x: 4, y: 12 });
    expect(z.baelle[0].schlaege).toBe(1);
    expect(z.baelle[0].x).toBe(4);
    expect(z.baelle[0].y).toBe(12);
    expect(z.baelle[0].ruht).toBe(true);
    expect(istEingefroren(z.baelle[0])).toBe(false);

    rechne(z, KISTENBAHN, 20, [schlag(z, 0, 0, -1, 0.3)]);
    expect(z.baelle[0].schlaege).toBe(2);
    expect(z.baelle[0].y).toBeLessThan(12);
  });

  it('der Schild wehrt ihn ab', () => {
    const z = aufbau();
    z.baelle[0].hand = 'schild';
    z.baelle[1].hand = 'eisblock';
    const effekte = rechne(z, KISTENBAHN, 1, [einsatz(z, 1)]);
    expect(effekte.some((e) => e.art === 'schild' && e.sitz === 0)).toBe(true);
    expect(effekte.some((e) => e.art === 'eingefroren')).toBe(false);
    expect(istEingefroren(z.baelle[0])).toBe(false);
    expect(z.baelle[0].hand).toBeNull();
    expect(z.baelle[1].hand).toBeNull();
  });

  it('der Schnappschuss nimmt Hand und Eis mit', () => {
    const z = aufbau();
    z.baelle[1].hand = 'eisblock';
    rechne(z, KISTENBAHN, 1, [einsatz(z, 1)]);
    z.baelle[2].hand = 'turbo';
    const k = kopiere(z);
    expect(k.baelle).toEqual(z.baelle);
    expect(k.aktuell.kistenBis).toEqual(z.aktuell.kistenBis);
    expect(k.aktuell.stoerGenutzt).toBe(z.aktuell.stoerGenutzt);
  });
});

describe('Bots', () => {
  it('der Schild braucht nichts, der Eisblock fliegt sofort, die Bombe nur mit Ziel', () => {
    const z = partie(KISTENBAHN, 2);
    sitzEinsLiegtZurueck(z);
    lege(z, 0, 7, 9);
    lege(z, 1, 7, 22);
    z.baelle[1].hand = 'schild';
    expect(botFaehigkeit(z, 1, KISTENBAHN)).toBeNull();
    z.baelle[1].hand = 'eisblock';
    expect(botFaehigkeit(z, 1, KISTENBAHN)?.stattSchlag).toBe(true);
    z.baelle[1].hand = 'bombe';
    const wurf = botFaehigkeit(z, 1, KISTENBAHN);
    expect(wurf?.stattSchlag).toBe(true);
    // Wer führt, hat nichts zu werfen.
    z.baelle[0].hand = 'bombe';
    expect(botFaehigkeit(z, 0, KISTENBAHN)).toBeNull();
  });

  it('Turbo für den langen Weg, Magnet nah am freien Loch, Geist vor der Mauer', () => {
    const z = partie(KISTENBAHN, 1);
    lege(z, 0, 7, 25);
    z.baelle[0].hand = 'turbo';
    expect(botFaehigkeit(z, 0, KISTENBAHN)).toEqual({ rx: 0, ry: -1, kraft: 1, stattSchlag: false });
    z.baelle[0].hand = 'magnet';
    expect(botFaehigkeit(z, 0, KISTENBAHN)).toBeNull();
    lege(z, 0, 7, 9);
    expect(botFaehigkeit(z, 0, KISTENBAHN)?.stattSchlag).toBe(false);
    z.baelle[0].hand = 'turbo';
    expect(botFaehigkeit(z, 0, KISTENBAHN)).toBeNull();

    const m = partie(MAUERBAHN, 1);
    lege(m, 0, 7, 18);
    m.baelle[0].hand = 'geist';
    expect(botFaehigkeit(m, 0, MAUERBAHN)?.stattSchlag).toBe(false);
    // Ohne Mauer dazwischen hebt er ihn auf.
    lege(m, 0, 7, 10);
    expect(botFaehigkeit(m, 0, MAUERBAHN)).toBeNull();
  });

  it('am Bot-Tisch werden Kisten eingesammelt und Fähigkeiten eingesetzt — und zwei Läufe sind derselbe', () => {
    const karten = [TESTBAHN_HOEHE, KISTENBAHN, TESTBAHN_HOEHE, KISTENBAHN];
    const lauf = (): { kisten: number; einsaetze: Set<string>; abdruck: string } => {
      let kisten = 0;
      const einsaetze = new Set<string>();
      let abdruck = '';
      for (const saat of [11, 12, 13]) {
        const gs = new Gleichschritt({ saat, sitze: 4, botSitze: [0, 1, 2, 3], loecher: 4, karten, botStufe: 'standard', modus: 'fun' });
        let takt = 0;
        while (!gs.zustand().fertig && takt < 20_000) {
          takt += 1;
          gs.rechneBis(takt);
          for (const e of gs.zustand().letzteEreignisse) {
            if (e.art === 'kiste') kisten += 1;
            if (e.art === 'einsatz') einsaetze.add(e.faehigkeit);
          }
        }
        expect(gs.zustand().fertig).toBe(true);
        abdruck += JSON.stringify(gs.zustand().ergebnis);
      }
      return { kisten, einsaetze, abdruck };
    };
    const a = lauf();
    expect(a.kisten).toBeGreaterThan(5);
    expect(a.einsaetze.size).toBeGreaterThan(0);
    expect(lauf().abdruck).toBe(a.abdruck);
  });
});
