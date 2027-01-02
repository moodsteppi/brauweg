// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { vorschau } from './eingabe';
import { Gleichschritt } from './gleichschritt';
import { bodenhoehe } from './hoehe';
import type { Karte } from './karte';
import { pruefeKarte } from './karten-pruefen';
import {
  BALL_R,
  type Effektereignis,
  type Ereignis,
  MAUER_HOCH,
  type Partiezustand,
  ballHoehe,
  imFlug,
  kopiere,
  neuePartie,
  pruefsumme,
  schlagErlaubt,
  schritt,
  starteLoch,
} from './physik';
import { TESTBAHN_FLACH, TESTBAHN_HOEHE } from './testbahnen';

/*
 * Die Höhe in der Physik (Golf neu, seit dem 28.11.2026).
 *
 * Was hier festgehalten wird, ist die Liste aus docs/GOLF-NEU-UMSETZUNG.md:
 * Rollen bergauf und zurück, Liegenbleiben am Hang, Sturz von der Stufe, Flug
 * über die Schanze, Stufe als Bande, das Loch nur am Boden, zwei Geräte
 * rechnen dieselbe Partie, die Vorschau stimmt mit dem Schlag überein — und
 * zuerst die wichtigste Zeile: Eine Bahn ohne Höhenteile merkt von alledem
 * nichts (dafür stehen daneben `klassisch-gold.test.ts` und alle alten Tests).
 */

/** Was ein einzelner Schlag auf einer Bahn tut — bis der Ball liegt. */
interface Spur {
  /** Takt, in dem der Ball zur Ruhe kam; -1, wenn er nach `takte` noch rollt. */
  ruheTakt: number;
  x: number;
  y: number;
  z: number | undefined;
  eingelocht: boolean;
  schlaege: number;
  /** Höchste und tiefste Lage unterwegs. */
  maxZ: number;
  minY: number;
  maxY: number;
  /** Takte in der Luft. */
  luftTakte: number;
  effekte: Effektereignis[];
  zustand: Partiezustand;
}

function aufgestellt(karte: Karte, x: number, y: number): Partiezustand {
  const z = neuePartie({ saat: 1, sitze: 1, botSitze: [], loecher: 1, karten: [karte] });
  starteLoch(z, 0, 0, [karte]);
  const b = z.baelle[0];
  b.x = x;
  b.y = y;
  b.letzteRuheX = x;
  b.letzteRuheY = y;
  if (b.z !== undefined) b.z = bodenhoehe(karte.hoehen, x, y);
  return z;
}

function schlage(karte: Karte, x: number, y: number, rx: number, ry: number, kraft: number, takte = 500): Spur {
  const z = aufgestellt(karte, x, y);
  const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx, ry, kraft };
  const spur: Spur = {
    ruheTakt: -1,
    x,
    y,
    z: undefined,
    eingelocht: false,
    schlaege: 0,
    maxZ: -99,
    minY: 99,
    maxY: -99,
    luftTakte: 0,
    effekte: [],
    zustand: z,
  };
  for (let t = 0; t < takte; t += 1) {
    schritt(z, t === 0 ? [e] : [], [karte]);
    const b = z.baelle[0];
    for (const ev of z.letzteEreignisse) spur.effekte.push(ev);
    if ((b.z ?? 0) > spur.maxZ) spur.maxZ = b.z ?? 0;
    if (b.y < spur.minY) spur.minY = b.y;
    if (b.y > spur.maxY) spur.maxY = b.y;
    if (b.luft === true) spur.luftTakte += 1;
    if (b.ruht && t > 1) {
      spur.ruheTakt = t;
      break;
    }
  }
  const b = z.baelle[0];
  spur.x = b.x;
  spur.y = b.y;
  spur.z = b.z;
  spur.eingelocht = b.eingelocht;
  spur.schlaege = b.schlaege;
  return spur;
}

/** Eine leere Bahn 14 × 28 mit diesen Höhenteilen — für die Fälle, die die Testbahn nicht hat. */
function bahnMit(teile: Partial<Karte>): Karte {
  return { ...TESTBAHN_FLACH, id: `test-${JSON.stringify(teile).length}`, ...teile };
}

describe('Bahn ohne Höhe', () => {
  it('führt am Ball weder z noch vz noch Hand — er sieht aus wie vor Golf neu', () => {
    const z = aufgestellt(TESTBAHN_FLACH, 7, 22);
    const b = z.baelle[0];
    expect('z' in b).toBe(false);
    expect('vz' in b).toBe(false);
    expect('luft' in b).toBe(false);
    expect('hand' in b).toBe(false);
    expect('eingefroren' in b).toBe(false);
    expect(z.aktuell.kistenBis).toBeUndefined();
    const k = kopiere(z).baelle[0];
    expect(Object.keys(k)).toEqual(Object.keys(b));
    expect(ballHoehe(b, TESTBAHN_FLACH)).toBe(0);
    expect(imFlug(b)).toBe(false);
  });

  it('rollt denselben Schlag wie dieselbe Bahn mit Höhenteilen, die der Ball nie berührt', () => {
    // Ein Hügel in der fernen Ecke: Die Bahn geht den neuen Weg, der Ball rollt über ebenen Boden.
    const fern = bahnMit({ hoehen: [{ art: 'huegel', x: 2, y: 2, r: 1.5, hoch: 0.4 }] });
    const flach = schlage(TESTBAHN_FLACH, 7, 22, 0.6, -0.8, 0.5);
    const hoch = schlage(fern, 7, 22, 0.6, -0.8, 0.5);
    expect(hoch.ruheTakt).toBe(flach.ruheTakt);
    expect(hoch.x).toBe(flach.x);
    expect(hoch.y).toBe(flach.y);
    expect(hoch.z).toBe(0);
    expect(hoch.luftTakte).toBe(0);
  });
});

describe('Rampe', () => {
  it('ein mittlerer Schlag kommt hinauf, aber deutlich kürzer als in der Ebene', () => {
    const hoch = schlage(TESTBAHN_HOEHE, 7, 22, 0, -1, 0.5);
    const flach = schlage(TESTBAHN_FLACH, 7, 22, 0, -1, 0.5);
    // Oben auf dem Plateau (y 10 bis 16, Höhe 1) liegen geblieben.
    expect(hoch.ruheTakt).toBeGreaterThan(0);
    expect(hoch.y).toBeLessThan(16);
    expect(hoch.y).toBeGreaterThan(10);
    expect(hoch.z).toBe(1);
    // Die Rampe hat ihn gebremst: in der Ebene rollt derselbe Schlag über 3 E weiter.
    expect(hoch.y - flach.y).toBeGreaterThan(3);
  });

  it('ein zu schwacher Schlag rollt zurück und bleibt unten liegen', () => {
    for (const kraft of [0.2, 0.3, 0.4]) {
      const spur = schlage(TESTBAHN_HOEHE, 7, 22, 0, -1, kraft);
      // Er war auf der Rampe (sie beginnt bei y 20) …
      expect(spur.minY).toBeLessThan(20);
      expect(spur.maxZ).toBeGreaterThan(0.05);
      // … kam nicht oben an …
      expect(spur.maxZ).toBeLessThan(1);
      // … und liegt wieder vor ihr auf Bahnnull.
      expect(spur.ruheTakt).toBeGreaterThan(0);
      expect(spur.y).toBeGreaterThan(20);
      expect(spur.z).toBe(0);
    }
  });

  it('ein Schlag bergab rollt die Rampe hinunter und hebt nicht ab', () => {
    // Vom Plateau aus läge der Ball an der Kante; hier liegt er mitten auf einer langen Rampe.
    const karte = bahnMit({ hoehen: [{ art: 'rampe', x: 0, y: 8, w: 14, h: 12, nach: 'n', von: 0, bis: 3 }] });
    const z = aufgestellt(karte, 7, 10);
    const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx: 0, ry: 1, kraft: 0.5 };
    for (let t = 0; t < 12; t += 1) {
      schritt(z, t === 0 ? [e] : [], [karte]);
      const b = z.baelle[0];
      // Solange er auf der Rampe ist (ihr Fuß liegt bei y 20), bleibt er am Boden.
      if (b.y < 20) {
        expect(b.luft, `Takt ${t}`).toBe(false);
        expect(b.z).toBe(bodenhoehe(karte.hoehen, b.x, b.y));
      }
    }
    expect(z.baelle[0].y).toBeGreaterThan(14);
    // Dasselbe nach einer Bande: Der Abpraller bergab bleibt am Boden.
    const mitBande = bahnMit({
      hoehen: [{ art: 'rampe', x: 0, y: 8, w: 14, h: 12, nach: 'n', von: 0, bis: 3 }],
      waende: [{ x: 0, y: 11, w: 14, h: 0.6 }],
    });
    const spur = schlage(mitBande, 7, 15, 0, -1, 0.6, 30);
    expect(spur.effekte.some((ev) => ev.art === 'wandtreffer')).toBe(true);
    expect(spur.luftTakte).toBe(0);
  });

  it('auf der Rampe ist z genau die Bodenhöhe unter dem Ball', () => {
    const z = aufgestellt(TESTBAHN_HOEHE, 7, 22);
    const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx: 0, ry: -1, kraft: 0.3 };
    let aufRampe = 0;
    for (let t = 0; t < 30; t += 1) {
      schritt(z, t === 0 ? [e] : [], [TESTBAHN_HOEHE]);
      const b = z.baelle[0];
      if (b.luft === true) continue;
      expect(b.z).toBe(bodenhoehe(TESTBAHN_HOEHE.hoehen, b.x, b.y));
      if ((b.z ?? 0) > 0) aufRampe += 1;
    }
    expect(aufRampe).toBeGreaterThan(5);
  });
});

describe('Haftgrenze', () => {
  // 0,6 E auf 10 E: Gefälle 6 %, unter der Haftgrenze (8 %).
  const SANFT = bahnMit({ hoehen: [{ art: 'rampe', x: 0, y: 8, w: 14, h: 10, nach: 'n', von: 0, bis: 0.6 }] });

  it('an einem sanften Hang bleibt der Ball liegen, wo er ausrollt', () => {
    const spur = schlage(SANFT, 7, 20, 0, -1, 0.3);
    expect(spur.ruheTakt).toBeGreaterThan(0);
    expect(spur.y).toBeGreaterThan(8);
    expect(spur.y).toBeLessThan(18);
    expect(spur.z).toBeGreaterThan(0);
    expect(spur.z).toBeLessThan(0.6);
    // Er liegt — und liegt auch fünf Sekunden später noch genau dort.
    const z = spur.zustand;
    const vorher = { x: z.baelle[0].x, y: z.baelle[0].y };
    for (let t = 0; t < 100; t += 1) schritt(z, [], [SANFT]);
    expect(z.baelle[0].ruht).toBe(true);
    expect(z.baelle[0].x).toBe(vorher.x);
    expect(z.baelle[0].y).toBe(vorher.y);
    expect(schlagErlaubt(z, 0)).toBe(true);
  });

  it('ein steiler Hang drückt den Ball gegen eine Bande — und er kommt trotzdem zur Ruhe', () => {
    // Rampe 2 E auf 8 E, quer darüber eine Bande: Der Ball rollt zurück und liegt an ihr an.
    const karte = bahnMit({
      hoehen: [{ art: 'rampe', x: 0, y: 10, w: 14, h: 8, nach: 'n', von: 0, bis: 2 }],
      waende: [{ x: 0, y: 16, w: 14, h: 0.6 }],
    });
    const spur = schlage(karte, 7, 14, 0, -1, 0.15);
    expect(spur.ruheTakt).toBeGreaterThan(0);
    // Oberhalb der Bande (y 16), an ihr dran.
    expect(spur.y).toBeLessThan(16 - BALL_R + 0.05);
    expect(spur.y).toBeGreaterThan(15);
    expect(schlagErlaubt(spur.zustand, 0)).toBe(true);
  });

  it('ein langsamer Ball kriecht auch quer zu einem Hang unter der Haftgrenze nicht bis an den Rand', () => {
    // 0,6 E auf 13 E: 4,6 %. Ohne Haftung pendelte sich der Ball bei (30·s − 0,9)/1,05 ≈ 0,45 E/s
    // ein — über V_STOP — und kroch 250 Takte lang bergab bis an den Rand (bis zum 29.11.2026).
    const karte = bahnMit({
      hoehen: [{ art: 'rampe', x: 0, y: 0, w: 13, h: 14, nach: 'w', von: 0.7, bis: 1.3 }],
      // Das Loch aus dem Weg: Sonst fiele der Ball bei (7, 4) hinein.
      loch: [3, 25],
    });
    const spur = schlage(karte, 7, 12.5, 0, -1, 0.6);
    expect(spur.ruheTakt).toBeGreaterThan(0);
    expect(spur.ruheTakt).toBeLessThan(150);
    expect(spur.x).toBeGreaterThan(8);
    expect(spur.x).toBeLessThan(11);
    // Auch gerade bergab angestoßen kommt er zur Ruhe, statt mit dem Gleichgewichtstempo weiterzurollen.
    const bergab = schlage(karte, 3, 7, 1, 0, 0.1);
    expect(bergab.ruheTakt).toBeGreaterThan(0);
    expect(bergab.x).toBeLessThan(8);
  });

  it('an einem Hang über der Haftgrenze rollt auch ein langsamer Ball weiter bergab', () => {
    // 1,2 E auf 12 E: 10 %, über der Haftgrenze.
    const karte = bahnMit({ hoehen: [{ art: 'rampe', x: 0, y: 4, w: 14, h: 12, nach: 'n', von: 0, bis: 1.2 }] });
    const spur = schlage(karte, 7, 8, 1, 0, 0.1);
    expect(spur.maxY).toBeGreaterThan(15);
  });

  it('die Haftgrenze der Physik ist die der Bahnprüfung: 7,5 % hält, 8,5 % nicht', () => {
    // Rampen über 22 E bis an den oberen Rand, das Loch bei (7, 4) mitten am Hang.
    const hang = (bis: number): Karte =>
      bahnMit({ id: `test-haft-${bis}`, hoehen: [{ art: 'rampe', x: 0, y: 0, w: 14, h: 22, nach: 'n', von: 0, bis }] });
    const haelt = hang(1.65);
    const rollt = hang(1.87);
    expect(pruefeKarte(haelt)).toEqual([]);
    expect(pruefeKarte(rollt).some((f) => f.startsWith('Loch liegt an einem Hang'))).toBe(true);
    // Quer angestoßen: Am flacheren Hang bleibt der Ball nach kurzem Weg liegen, am steileren rollt er bergab.
    const dort = schlage(haelt, 4, 12, 1, 0, 0.1);
    expect(dort.ruheTakt).toBeGreaterThan(0);
    expect(dort.maxY).toBeLessThan(14);
    expect(schlage(rollt, 4, 12, 1, 0, 0.1).maxY).toBeGreaterThan(22);
  });

  it('in der Kehle zwischen zwei Rampen pendelt der Ball aus und liegt', () => {
    const karte = bahnMit({
      hoehen: [
        { art: 'rampe', x: 0, y: 6, w: 14, h: 8, nach: 'n', von: 0, bis: 2 },
        { art: 'rampe', x: 0, y: 14, w: 14, h: 8, nach: 's', von: 0, bis: 2 },
      ],
    });
    const spur = schlage(karte, 7, 18, 0, -1, 0.25, 800);
    expect(spur.ruheTakt).toBeGreaterThan(0);
    expect(spur.y).toBeGreaterThan(13);
    expect(spur.y).toBeLessThan(15);
  });
});

describe('Stufe', () => {
  it('von oben: Der Ball fällt, fliegt ein Stück und landet unten', () => {
    const spur = schlage(TESTBAHN_HOEHE, 7, 14, 0, -1, 0.3);
    // Die Kante liegt bei y 10; davor Höhe 1, dahinter 0.
    expect(spur.luftTakte).toBeGreaterThan(2);
    expect(spur.z).toBe(0);
    expect(spur.y).toBeLessThan(10);
    const landung = spur.effekte.find((e) => e.art === 'landung');
    expect(landung).toBeDefined();
    if (landung?.art !== 'landung') return;
    // Er ist geflogen, nicht an der Kante heruntergefallen: Aufsetzpunkt hinter der Kante.
    expect(landung.y).toBeLessThan(10 - 0.5);
    // 1 E Fallhöhe bei Schwerkraft 30: Aufprall √60 ≈ 7,7 E/s.
    expect(landung.staerke).toBeGreaterThan(7);
    expect(landung.staerke).toBeLessThan(8.5);
  });

  it('im Flug gibt es keine Reibung, und die Landung kostet Tempo', () => {
    const z = aufgestellt(TESTBAHN_HOEHE, 7, 14);
    const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx: 0, ry: -1, kraft: 0.4 };
    let imFlugTempo: number[] = [];
    let vorLandung = 0;
    let nachLandung = 0;
    for (let t = 0; t < 60 && nachLandung === 0; t += 1) {
      schritt(z, t === 0 ? [e] : [], [TESTBAHN_HOEHE]);
      const b = z.baelle[0];
      if (b.luft === true) {
        imFlugTempo.push(-b.vy);
        vorLandung = -b.vy;
      } else if (imFlugTempo.length > 0) {
        nachLandung = -b.vy;
      }
    }
    expect(imFlugTempo.length).toBeGreaterThan(2);
    // Im Flug bleibt das Tempo, wie es ist.
    expect(new Set(imFlugTempo).size).toBe(1);
    // Danach ist es spürbar kleiner (knapp ein Viertel, dazu die Reibung des restlichen Takts).
    expect(nachLandung).toBeLessThan(vorLandung * 0.85);
    expect(nachLandung).toBeGreaterThan(vorLandung * 0.6);
    imFlugTempo = [];
  });

  it('von unten: eine Bande — der Ball prallt ab und kommt nicht hinauf', () => {
    // Bei x 2 liegt keine Rampe: Die Vorderkante des Plateaus (y 16) ist 1 E hoch.
    for (const kraft of [0.3, 0.5, 1]) {
      const spur = schlage(TESTBAHN_HOEHE, 2, 22, 0, -1, kraft);
      expect(spur.minY).toBeGreaterThan(16 + BALL_R - 0.01);
      expect(spur.maxZ).toBe(0);
      expect(spur.effekte.some((e) => e.art === 'wandtreffer')).toBe(true);
    }
  });

  it('eine Stufe unter einem Viertel des Balldurchmessers rollt der Ball hinauf', () => {
    const flachStufe = bahnMit({ hoehen: [{ art: 'plateau', x: 0, y: 10, w: 14, h: 6, hoch: 0.12 }] });
    const spur = schlage(flachStufe, 7, 20, 0, -1, 0.35);
    expect(spur.minY).toBeLessThan(15);
    expect(spur.maxZ).toBeCloseTo(0.12, 10);
    // Dieselbe Stufe knapp über der Grenze (0,16) hält ihn auf.
    const hochStufe = bahnMit({ hoehen: [{ art: 'plateau', x: 0, y: 10, w: 14, h: 6, hoch: 0.2 }] });
    expect(schlage(hochStufe, 7, 20, 0, -1, 0.35).minY).toBeGreaterThan(16);
  });

  it('die Flanke einer Rampe ist unten keine Bande und oben eine', () => {
    // Die Rampe der Testbahn: x 5 bis 9, y 20 (Höhe 0) bis 16 (Höhe 1). Von links quer hinein.
    const unten = schlage(TESTBAHN_HOEHE, 2, 19.7, 1, 0, 0.3);
    expect(unten.effekte.some((e) => e.art === 'wandtreffer' && e.x < 6)).toBe(false);
    const oben = schlage(TESTBAHN_HOEHE, 2, 17, 1, 0, 0.3);
    expect(oben.effekte.some((e) => e.art === 'wandtreffer' && e.x > 4.9 && e.x < 5.1)).toBe(true);
  });
});

describe('Schanze', () => {
  it('der Ball fliegt mit dem Tempo, das er mitbringt: schneller heißt höher und weiter', () => {
    // Die Schanze der Testbahn: x 10 bis 13, von y 13 (Höhe 1) bis y 10 (Höhe 1,8), dahinter Bahnnull.
    const landung = (kraft: number): { y: number; maxZ: number } => {
      const spur = schlage(TESTBAHN_HOEHE, 11.5, 15, 0, -1, kraft);
      const l = spur.effekte.find((e) => e.art === 'landung');
      expect(l).toBeDefined();
      return { y: l?.art === 'landung' ? l.y : 99, maxZ: spur.maxZ };
    };
    const mittel = landung(0.5);
    const fest = landung(0.7);
    // Über die Kante hinaus gestiegen.
    expect(mittel.maxZ).toBeGreaterThan(1.8);
    expect(fest.maxZ).toBeGreaterThan(mittel.maxZ);
    // Gelandet hinter der Kante (y 10), der festere deutlich weiter.
    expect(mittel.y).toBeLessThan(9);
    expect(fest.y).toBeLessThan(mittel.y - 2);
  });

  it('wer die Kante nicht erreicht, rollt die Schanze wieder hinunter', () => {
    const spur = schlage(TESTBAHN_HOEHE, 11.5, 15, 0, -1, 0.3);
    expect(spur.luftTakte).toBe(0);
    expect(spur.maxZ).toBeLessThan(1.8);
    expect(spur.z).toBe(1);
    expect(spur.y).toBeGreaterThan(13);
  });

  it('über eine Kuppe hinweg hüpft ein schneller Ball, ein langsamer rollt', () => {
    // Rampe hinauf auf ein Plateau: Oben geht der Boden waagrecht weiter, der schnelle Ball noch nicht.
    const schnell = schlage(TESTBAHN_HOEHE, 7, 22, 0, -1, 0.75);
    expect(schnell.luftTakte).toBeGreaterThan(0);
    expect(schnell.maxZ).toBeGreaterThan(1.02);
  });
});

describe('Flug und Banden', () => {
  const mitMauer = (hoch: number): Karte =>
    bahnMit({
      hoehen: [{ art: 'plateau', x: 0, y: 14, w: 14, h: 14, hoch }],
      // Eine Bahnmauer auf Bahnnull, 1 bis 1,6 E hinter der Kante.
      waende: [{ x: 0, y: 12.4, w: 14, h: 0.6 }],
    });

  it('über eine Bahnmauer fliegt, wer höher ist als ihre Oberkante', () => {
    expect(MAUER_HOCH).toBe(1);
    // Von 2 E Höhe mit Tempo: Über der Mauer ist die Ballunterseite noch über 1 E.
    const spur = schlage(mitMauer(2), 7, 17, 0, -1, 0.45);
    expect(spur.minY).toBeLessThan(12.4);
    expect(spur.effekte.some((e) => e.art === 'wandtreffer' && e.y > 12 && e.y < 13.1)).toBe(false);
  });

  it('wer tiefer fliegt, prallt an ihr ab', () => {
    const spur = schlage(mitMauer(0.5), 7, 17, 0, -1, 0.45);
    expect(spur.minY).toBeGreaterThan(13);
    expect(spur.effekte.some((e) => e.art === 'wandtreffer')).toBe(true);
  });

  it('der Bahnrand ist in jeder Höhe zu', () => {
    // Ein hohes Plateau bis an den Rand, darauf eine Schanze zum Rand hin.
    const karte = bahnMit({
      hoehen: [
        { art: 'plateau', x: 0, y: 0, w: 14, h: 28, hoch: 2 },
        { art: 'rampe', x: 4, y: 3, w: 6, h: 4, nach: 'n', von: 2, bis: 3.6 },
      ],
    });
    const z = aufgestellt(karte, 7, 12);
    const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx: 0, ry: -1, kraft: 1 };
    let geflogen = false;
    for (let t = 0; t < 200; t += 1) {
      schritt(z, t === 0 ? [e] : [], [karte]);
      const b = z.baelle[0];
      if (b.luft === true) geflogen = true;
      expect(b.x).toBeGreaterThanOrEqual(BALL_R - 1e-9);
      expect(b.x).toBeLessThanOrEqual(karte.breite - BALL_R + 1e-9);
      expect(b.y).toBeGreaterThanOrEqual(BALL_R - 1e-9);
      expect(b.y).toBeLessThanOrEqual(karte.hoehe - BALL_R + 1e-9);
    }
    expect(geflogen).toBe(true);
  });
});

describe('Loch, Wasser, Sprungfeld', () => {
  it('das Loch fängt nur einen Ball am Boden', () => {
    // Das Loch liegt 0,8 E hinter der Kante eines 1 E hohen Plateaus: Der Ball fliegt darüber weg.
    const karte = bahnMit({
      hoehen: [{ art: 'plateau', x: 0, y: 10, w: 14, h: 18, hoch: 1 }],
      loch: [7, 9.2],
    });
    const ueber = schlage(karte, 7, 14, 0, -1, 0.35);
    expect(ueber.luftTakte).toBeGreaterThan(0);
    expect(ueber.eingelocht).toBe(false);
    // Auf ebenem Boden fällt derselbe Schlag hinein.
    const eben = schlage({ ...karte, id: 'test-loch-eben', hoehen: undefined }, 7, 14, 0, -1, 0.35);
    expect(eben.eingelocht).toBe(true);
  });

  it('nach dem Wasser liegt der Ball wieder oben, wo er lag — mit seiner Höhe', () => {
    const karte = bahnMit({
      hoehen: [{ art: 'plateau', x: 0, y: 14, w: 14, h: 14, hoch: 1 }],
      zonen: [{ art: 'wasser', x: 0, y: 6, w: 14, h: 7.5 }],
    });
    const spur = schlage(karte, 7, 18, 0, -1, 0.4);
    expect(spur.effekte.some((e) => e.art === 'wasser')).toBe(true);
    const b = spur.zustand.baelle[0];
    expect(b.x).toBe(7);
    expect(b.y).toBe(18);
    expect(b.z).toBe(1);
    expect(b.vz).toBe(0);
    expect(b.luft).toBe(false);
    // Schlag plus Strafschlag.
    expect(b.schlaege).toBe(2);
    expect(b.ruht).toBe(true);
  });

  it('über einen Teich direkt hinter der Kante fliegt der Ball — nass wird er erst, wenn er darin landet', () => {
    // Die Schanze endet bei y 13 in 1 E Höhe, genau dort beginnt das Wasser (y 10 bis 13).
    // Bis zum 29.11.2026 fing es den Ball in dem Unterschritt, in dem er über die Kante rollte.
    const karte = bahnMit({
      hoehen: [{ art: 'rampe', x: 5, y: 13, w: 3, h: 3, nach: 'n', von: 0, bis: 1 }],
      zonen: [{ art: 'wasser', x: 0, y: 10, w: 14, h: 3 }],
      loch: [12, 3],
    });
    const sprung = schlage(karte, 7, 21, 0, -1, 0.8);
    expect(sprung.effekte.some((e) => e.art === 'wasser')).toBe(false);
    expect(sprung.luftTakte).toBeGreaterThan(3);
    expect(sprung.y).toBeLessThan(10);
    // Wer zu kurz fliegt, landet im Teich.
    const kurz = schlage(karte, 7, 21, 0, -1, 0.7);
    expect(kurz.luftTakte).toBeGreaterThan(3);
    expect(kurz.effekte.some((e) => e.art === 'wasser')).toBe(true);
  });

  it('ein Sprungfeld trägt wie an flachen Bahnen, und z zeigt den Bogen dazu', () => {
    const zone = { art: 'sprungfeld' as const, x: 6, y: 19, w: 2, h: 1.5, rx: 0, ry: -1, weite: 8 };
    const hoch = bahnMit({ hoehen: [{ art: 'huegel', x: 2, y: 2, r: 1.5, hoch: 0.4 }], zonen: [zone] });
    const flach = bahnMit({ zonen: [zone] });
    const a = schlage(hoch, 7, 23, 0, -1, 0.3);
    const b = schlage(flach, 7, 23, 0, -1, 0.3);
    expect(a.effekte.some((e) => e.art === 'sprung')).toBe(true);
    // Dieselbe Bahn über den Boden …
    expect(a.x).toBe(b.x);
    expect(a.y).toBe(b.y);
    expect(a.ruheTakt).toBe(b.ruheTakt);
    // … und dabei über dem Boden, danach wieder darauf.
    expect(a.maxZ).toBeGreaterThan(1);
    expect(a.z).toBe(0);
  });
});

describe('Schnappschuss und Vorschau', () => {
  it('kopiere nimmt z, vz und luft mit — mitten im Flug', () => {
    const z = aufgestellt(TESTBAHN_HOEHE, 7, 14);
    const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx: 0, ry: -1, kraft: 0.4 };
    let t = 0;
    while (z.baelle[0].luft !== true && t < 60) {
      schritt(z, t === 0 ? [e] : [], [TESTBAHN_HOEHE]);
      t += 1;
    }
    expect(z.baelle[0].luft).toBe(true);
    const k = kopiere(z);
    expect(k.baelle[0]).toEqual(z.baelle[0]);
    expect(k.baelle[0]).not.toBe(z.baelle[0]);
    // Beide rechnen von hier dasselbe weiter.
    for (let i = 0; i < 80; i += 1) {
      schritt(z, [], [TESTBAHN_HOEHE]);
      schritt(k, [], [TESTBAHN_HOEHE]);
    }
    expect(k.baelle[0]).toEqual(z.baelle[0]);
  });

  it('die Vorschau zeigt genau die Bahn, die der Schlag dann rollt und fliegt', () => {
    for (const [x, y, kraft] of [
      [7, 22, 0.5],
      [7, 14, 0.4],
      [11.5, 15, 0.6],
    ] as const) {
      const z = aufgestellt(TESTBAHN_HOEHE, x, y);
      const orte: number[] = [];
      const hoehen: number[] = [];
      vorschau(z, 0, 0, -1, kraft, [TESTBAHN_HOEHE], orte, 40, hoehen);
      expect(orte.length).toBeGreaterThan(20);
      expect(hoehen.length).toBe(orte.length / 2);
      // Die Vorschau hat den Zustand nicht angefasst.
      expect(z.takt).toBe(0);
      expect(z.baelle[0].ruht).toBe(true);
      const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx: 0, ry: -1, kraft };
      for (let i = 0; i < hoehen.length; i += 1) {
        schritt(z, i === 0 ? [e] : [], [TESTBAHN_HOEHE]);
        expect(z.baelle[0].x).toBe(orte[i * 2]);
        expect(z.baelle[0].y).toBe(orte[i * 2 + 1]);
        expect(z.baelle[0].z).toBe(hoehen[i]);
      }
    }
  });

  it('an einer flachen Bahn füllt die Vorschau die Höhen mit Nullen und die Orte wie immer', () => {
    const z = aufgestellt(TESTBAHN_FLACH, 7, 22);
    const mit: number[] = [];
    const ohne: number[] = [];
    const hoehen: number[] = [];
    vorschau(z, 0, 0, -1, 0.5, [TESTBAHN_FLACH], mit, 20, hoehen);
    vorschau(z, 0, 0, -1, 0.5, [TESTBAHN_FLACH], ohne);
    expect(mit).toEqual(ohne);
    expect(hoehen.every((h) => h === 0)).toBe(true);
  });
});

describe('Gleichschritt', () => {
  const KARTEN = [TESTBAHN_HOEHE, TESTBAHN_HOEHE, TESTBAHN_HOEHE];

  /** Der ganze Ball, Feld für Feld — auch Höhe, Flug und Hand. */
  function abdruck(z: Partiezustand): string {
    return JSON.stringify([z.takt, z.aktuell.loch, z.aktuell.kistenBis, z.baelle, z.ergebnis]);
  }

  function spiele(spaet: boolean, modus: 'klassisch' | 'fun'): { abdruck: string; pruef: string; rueck: number } {
    const gs = new Gleichschritt({ saat: 20261128, sitze: 4, botSitze: [1, 2, 3], loecher: 3, karten: KARTEN, botStufe: 'experte', modus });
    // Sitz 0 ist ein Mensch: zwei Schläge und zwischendurch ein Einsatz.
    const zuege: Ereignis[] = [
      { art: 'schlag', takt: 30, sitz: 0, nr: 0, rx: 0, ry: -1, kraft: 0.5 },
      { art: 'ausloesen', takt: 60, sitz: 0, nr: 1, rx: 0, ry: -1, kraft: 0.5 },
      { art: 'schlag', takt: 140, sitz: 0, nr: 2, rx: 0, ry: -1, kraft: 0.45 },
      { art: 'schlag', takt: 260, sitz: 0, nr: 3, rx: 0.1, ry: -0.995, kraft: 0.3 },
    ];
    let takt = 0;
    while (!gs.zustand().fertig && takt < 12_000) {
      takt += 1;
      for (const e of zuege) {
        // Pünktlich: zwei Takte vorher. Verspätet: vierzig Takte danach — das Gerät spult zurück.
        if (takt === (spaet ? e.takt + 40 : e.takt - 2)) gs.fuegeHinzu(e);
      }
      gs.rechneBis(takt);
    }
    const z = gs.zustand();
    expect(z.fertig).toBe(true);
    return { abdruck: abdruck(z), pruef: pruefsumme(z.ergebnis), rueck: gs.rueckspulungen };
  }

  it.each(['klassisch', 'fun'] as const)('zwei Geräte rechnen dieselbe Partie, auch mit Rückspulen (%s)', (modus) => {
    const a = spiele(false, modus);
    const b = spiele(true, modus);
    expect(a.rueck).toBe(0);
    expect(b.rueck).toBeGreaterThan(0);
    expect(b.pruef).toBe(a.pruef);
    expect(b.abdruck).toBe(a.abdruck);
    // Und ein zweiter Lauf desselben Geräts ist derselbe.
    expect(spiele(false, modus).abdruck).toBe(a.abdruck);
  });
});

describe('Befunde aus dem Codex-Review (29.11.2026)', () => {
  /** Ebene Fläche um die Mitte; der Hügel in der Ecke macht sie nur zu einer Bahn mit Höhe. */
  const EBEN_HOCH = bahnMit({ id: 'test-review-eben', hoehen: [{ art: 'huegel', x: 2, y: 2, r: 1.5, hoch: 0.4 }] });

  /** Zwei geschlagene Bälle: 0 liegt bei (7, 20), 1 fliegt 0,52 E östlich in Höhe `hoch` auf ihn zu. */
  function stossProbe(hoch: number): { treffer: boolean; schild: boolean; hand: unknown } {
    const z = neuePartie({ saat: 1, sitze: 2, botSitze: [], loecher: 1, karten: [EBEN_HOCH] });
    starteLoch(z, 0, 0, [EBEN_HOCH]);
    const [a, b] = z.baelle;
    a.x = 7;
    a.y = 20;
    a.z = 0;
    a.ruht = true;
    a.geschlagen = true;
    a.hand = 'schild';
    b.x = 7.52;
    b.y = 20;
    b.z = hoch;
    // Leicht nach oben: Über einen Takt (0,05 s) bleibt die Höhe so fast genau, wo sie war.
    b.vz = 0.75;
    b.luft = true;
    b.vx = -0.5;
    b.vy = 0;
    b.ruht = false;
    b.geschlagen = true;
    // Geschlagen von hier, nicht vom Abschlag — sonst wäre er Geist (`istImmun`, Golf neu).
    b.letzteRuheX = b.x;
    b.letzteRuheY = b.y;
    schritt(z, [], [EBEN_HOCH]);
    return {
      treffer: z.letzteEreignisse.some((e) => e.art === 'balltreffer'),
      schild: z.letzteEreignisse.some((e) => e.art === 'schild'),
      hand: a.hand,
    };
  }

  it('Bälle stoßen sich als Kugeln: 0,52 E daneben und 0,5 E darüber ist kein Kontakt', () => {
    // Räumlich 0,72 E auseinander, mehr als ein Durchmesser (0,64). Bis zum 29.11.2026
    // galten Abstand und Höhe getrennt (je unter 0,64), und der Schild war weg.
    const hoch = stossProbe(0.5);
    expect(hoch.treffer).toBe(false);
    expect(hoch.schild).toBe(false);
    expect(hoch.hand).toBe('schild');
    // Gegenprobe: 0,2 E darüber sind es räumlich 0,56 E — das ist ein Stoß, und der Schild hält ihn.
    const tief = stossProbe(0.2);
    expect(tief.schild).toBe(true);
    expect(tief.hand).toBe(null);
  });

  it('wer knapp im Wasser landet, ist nass — auch wenn er im nächsten Unterschritt hinausrollen würde', () => {
    const karte = bahnMit({
      id: 'test-review-teich',
      hoehen: [{ art: 'huegel', x: 2, y: 2, r: 1.5, hoch: 0.4 }],
      zonen: [{ art: 'wasser', x: 0, y: 10, w: 14, h: 3 }],
    });
    const z = aufgestellt(karte, 7, 20);
    const b = z.baelle[0];
    // Knapp über dem Boden, 0,1 E südlich des Nordufers, mit 8 E/s nach Norden: Er landet
    // bei y 10,02 im Wasser und wäre einen Unterschritt (0,01 s) später draußen.
    b.y = 10.1;
    b.z = 0.004;
    b.vz = -1;
    b.luft = true;
    b.vx = 0;
    b.vy = -8;
    b.ruht = false;
    b.geschlagen = true;
    const effekte: Effektereignis[] = [];
    for (let t = 0; t < 3; t += 1) {
      schritt(z, [], [karte]);
      for (const e of z.letzteEreignisse) effekte.push(e);
    }
    expect(effekte.some((e) => e.art === 'wasser')).toBe(true);
    expect(b.x).toBe(7);
    expect(b.y).toBe(20);
  });
});
