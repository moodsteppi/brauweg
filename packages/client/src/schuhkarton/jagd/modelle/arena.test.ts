/**
 * Wacht über das, was man der Arena im Bild erst spät ansieht: ob die Maße zum Regelwerk passen, ob die Flächen
 * wirklich dort liegen, wo die Regel sie später annimmt, ob Zug und Wand sich verhalten und was alles kostet.
 */
import { Vector3, type SkinnedMesh } from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import type { Guete, Modell } from '../../modelle/schnittstellen';
import { ARENA, baueArena, E1, E2, EBENE, GLAESER, KLETTERMOEBEL, KLETTERWEGE, SIMS, STUETZE, TISCHTIEFE, type Flaeche } from './arena';
import { AUTOMAT, BAHNHOF, baueNachschub, GLEIS, GLEISLAENGE, gleisort, KLAPPEN, WAGENMASS, zugorte } from './nachschub';
import { ABLAGE, baueTisch, TISCH } from './tisch';

const GUETEN: Guete[] = ['hoch', 'niedrig'];
const offen: Modell[] = [];
const merke = <M extends Modell>(m: M): M => { offen.push(m); return m; };
afterEach(() => { for (const m of offen.splice(0)) m.entsorgen(); });

const netze = (m: Modell): SkinnedMesh[] => m.gruppe.children.filter((o): o is SkinnedMesh => 'isMesh' in o);
const dreiecke = (m: Modell): number => netze(m).reduce((n, o) => n + o.geometry.getIndex()!.count / 3, 0);
const laufe = (m: Modell, sekunden: number): void => { for (let i = 0; i < Math.round(sekunden * 60); i++) m.aktualisieren(1 / 60); };

/** Ecken der Flächen in Weltmaßen, wahlweise nur die eines Gelenks. */
function ecken(m: Modell, gelenk?: string): Vector3[] {
  m.gruppe.updateMatrixWorld(true);
  const n = netze(m)[0]!, g = n.geometry, knochen = n.skeleton, aus: Vector3[] = [];
  knochen?.update();
  const nr = gelenk === undefined ? -1 : knochen.bones.findIndex((b) => b.name === gelenk);
  if (gelenk !== undefined && nr < 0) throw new Error(`kein Gelenk ${gelenk}`);
  for (let i = 0; i < g.getAttribute('position').count; i++) {
    if (nr < 0 || g.getAttribute('skinIndex').getX(i) === nr) aus.push(n.getVertexPosition(i, new Vector3()));
  }
  return aus;
}
/** Höhen aller waagerechten Flächen senkrecht über und unter einem Punkt. */
function flaechenBei(m: Modell, x: number, z: number, alle = ecken(m)): number[] {
  const index = netze(m)[0]!.geometry.getIndex()!, aus: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [alle[index.getX(i)]!, alle[index.getX(i + 1)]!, alle[index.getX(i + 2)]!];
    if (Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y) > 1e-3) continue;
    const s = (p: Vector3, q: Vector3): number => (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x);
    const [u, v, w] = [s(a, b), s(b, c), s(c, a)];
    if ((u > 0 && v > 0 && w > 0) || (u < 0 && v < 0 && w < 0)) aus.push(a.y);
  }
  return aus;
}
const abstand = (x: number, z: number, m: { x: number; z: number; b: number; t: number }): number =>
  Math.hypot(Math.max(0, Math.abs(x - m.x) - m.b / 2), Math.max(0, Math.abs(z - m.z) - m.t / 2));
const luecke = (a: (typeof KLETTERMOEBEL)[number], b: (typeof KLETTERMOEBEL)[number]): number =>
  Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (a.b + b.b) / 2), Math.max(0, Math.abs(a.z - b.z) - (a.t + b.t) / 2));
const drin = (x: number, z: number, f: Flaeche): boolean => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1;

describe('Maße nach dem Regelwerk', () => {
  it('Karton, Ebenen und Plattformen', () => {
    expect(ARENA).toEqual({ b: 24, t: 12, h: 7.5 });
    expect(EBENE).toEqual({ e0: 0, e1: 2.5, e2: 5, rand: 7.5 });
    expect(SIMS).toBe(0.6);
    expect(E1).toEqual({ hinten: { x0: 0, x1: 24, z0: 0, z1: 2.6 }, links: { x0: 0, x1: 3, z0: 2.6, z1: 9 }, rechts: { x0: 21, x1: 24, z0: 2.6, z1: 9 }, insel: { x0: 9.5, x1: 14.5, z0: 5, z1: 8.5 } });
    expect(E2).toEqual({ links: { x0: 0, x1: 5, z0: 0, z1: 3 }, rechts: { x0: 19, x1: 24, z0: 0, z1: 3 }, mitte: { x0: 10, x1: 14, z0: 0, z1: 2.2 } });
    expect(TISCH).toEqual({ x0: -11, x1: 35, z0: -8, z1: 24 });
  });

  it('drei Leitern und ein Netz, keiner davon auf den Rand', () => {
    expect(KLETTERWEGE.map(({ art, x, z, von, bis }) => [art, x, z, von, bis])).toEqual([
      ['leiter', 3.2, 6, 0, 2.5], ['leiter', 20.8, 6, 0, 2.5], ['netz', 12, 8.5, 0, 2.5], ['leiter', 12, 2.4, 2.5, 5],
    ]);
    expect(KLETTERWEGE.filter((w) => w.bis >= EBENE.rand)).toEqual([]);
  });

  it('Klappen, Gleis, Bahnhof und Automat', () => {
    expect(KLAPPEN.map(({ x, y, z }) => [x, y, z])).toEqual([[6, 2.5, 0], [18, 2.5, 0], [0, 0, 6], [24, 0, 6]]);
    expect(GLEIS).toMatchObject({ x0: 2, x1: 22, z0: 3.5, z1: 9 });
    expect(BAHNHOF).toEqual({ x: 12, z: 9 });
    expect(AUTOMAT).toMatchObject({ x: 23, y: 2.5, z: 4 });
  });
});

describe('Klettermöbel', () => {
  it('zehn Stück, jede Art in ihrer Höhe', () => {
    expect(KLETTERMOEBEL).toHaveLength(10);
    const hoehen = { buecher: 1, streichholz: 0.8, garnrolle: 1.2, radiergummi: 0.6, wuerfel: 1.4 };
    for (const m of KLETTERMOEBEL) expect(m.h, m.art).toBe(hoehen[m.art]);
    expect(new Set(KLETTERMOEBEL.map((m) => m.art)).size).toBe(5);
  });

  it('lassen Gleis, Gläser, Aufstiege und Stützen frei', () => {
    const halb = WAGENMASS.b / 2;
    for (const m of KLETTERMOEBEL) {
      expect(m.x - m.b / 2, m.art).toBeGreaterThan(0);
      expect(m.x + m.b / 2, m.art).toBeLessThan(ARENA.b);
      expect(m.z + m.t / 2, m.art).toBeLessThan(ARENA.t);
      for (let s = 0; s < GLEISLAENGE; s += 0.1) { const o = gleisort(s); expect(abstand(o.x, o.z, m), `${m.art} am Gleis`).toBeGreaterThan(halb); }
      for (const g of GLAESER) expect(abstand(g.x, g.z, m), `${m.art} am Glas`).toBeGreaterThan(g.r);
      for (const w of KLETTERWEGE.filter((k) => k.von === 0)) expect(abstand(w.x + Math.sin(w.dreh) * 0.4, w.z + Math.cos(w.dreh) * 0.4, m), `${m.art} vor ${w.art}`).toBeGreaterThan(0.3);
      for (const x of [E1.insel.x0 + 0.3, E1.insel.x1 - 0.3]) for (const z of [E1.insel.z0 + 0.3, E1.insel.z1 - 0.3]) expect(abstand(x, z, m)).toBeGreaterThan(STUETZE);
    }
    for (const g of GLAESER) for (let s = 0; s < GLEISLAENGE; s += 0.1) { const o = gleisort(s); expect(Math.hypot(o.x - g.x, o.z - g.z)).toBeGreaterThan(g.r + halb); }
    for (const [i, a] of KLETTERMOEBEL.entries()) for (const b of KLETTERMOEBEL.slice(i + 1)) expect(luecke(a, b), `${a.art} und ${b.art}`).toBeGreaterThan(0.6);
  });

  it('höchstens 6 m freies Feld von einer Deckung zur nächsten', () => {
    // Deckung ist, wohinter oder worunter man verschwindet: Möbel, Gläser, Plattformen.
    const deckungen = [
      ...KLETTERMOEBEL, ...GLAESER.map((g) => ({ x: g.x, z: g.z, b: 2 * g.r, t: 2 * g.r })),
      ...Object.values(E1).map((f) => ({ x: (f.x0 + f.x1) / 2, z: (f.z0 + f.z1) / 2, b: f.x1 - f.x0, t: f.z1 - f.z0 })),
    ];
    // Steht nirgends jemand weiter als 3 m von einer Deckung, sind es zwischen zweien nie mehr als 6.
    let weiteste = 0;
    for (let x = 0.1; x < 24; x += 0.2) for (let z = 0.1; z < 12; z += 0.2) weiteste = Math.max(weiteste, Math.min(...deckungen.map((m) => abstand(x, z, m))));
    expect(weiteste).toBeLessThanOrEqual(3);
  });
});

describe.each(GUETEN)('Arenamodell in Güte %s', (guete) => {
  it('bleibt unter 14 Aufrufen und 35.000 Dreiecken', () => {
    const m = merke(baueArena({ guete }));
    // Hoch kommt die Schattenkarte dazu, sie zeichnet nur die Flächen noch einmal.
    expect(netze(m).length + (guete === 'hoch' ? 1 : 0)).toBeLessThanOrEqual(14);
    expect(dreiecke(m)).toBeLessThanOrEqual(35_000);
    for (const n of netze(m)) expect([...n.geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true);
  });

  it('trägt genau dort, wo das Regelwerk Flächen nennt', () => {
    const m = merke(baueArena({ guete })), alle = ecken(m), nah = (hoehen: number[], y: number): boolean => hoehen.some((h) => Math.abs(h - y) < 0.03);
    const pruefe = (y: number, flaechen: Flaeche[]): void => {
      for (let x = 0.75; x < 24; x += 0.93) for (let z = 0.75; z < 11.3; z += 0.61) {
        const soll = flaechen.some((f) => drin(x, z, f));
        // Am Rand der Fläche liegt das Griffband ein paar Zentimeter über; dort nicht messen.
        if (flaechen.some((f) => drin(x, z, { x0: f.x0 - 0.1, x1: f.x1 + 0.1, z0: f.z0 - 0.1, z1: f.z1 + 0.1 })) !== soll) continue;
        expect(nah(flaechenBei(m, x, z, alle), y), `E bei ${y}, x ${x.toFixed(2)}, z ${z.toFixed(2)}`).toBe(soll);
      }
    };
    pruefe(EBENE.e1, Object.values(E1));
    pruefe(EBENE.e2, Object.values(E2));
    for (const [x, z] of [[12, 0.3], [0.3, 6], [23.7, 6], [12, 11.7]] as const) expect(nah(flaechenBei(m, x, z, alle), EBENE.rand), `Rand bei ${x}, ${z}`).toBe(true);
    for (const k of KLETTERMOEBEL) expect(nah(flaechenBei(m, k.x + 0.03, k.z + 0.04, alle), k.h), `${k.art} oben`).toBe(true);
  });

  it('nimmt andere Orte für die Möbel an', () => {
    const m = merke(baueArena({ guete, moebel: [{ art: 'wuerfel', x: 12, z: 10.5, b: 1.4, t: 1.4, h: 1.4 }] })), alle = ecken(m);
    expect(flaechenBei(m, 12.03, 10.54, alle).some((h) => Math.abs(h - 1.4) < 0.03)).toBe(true);
    const alt = KLETTERMOEBEL[0]!;
    expect(Math.max(...flaechenBei(m, alt.x + 0.03, alt.z + 0.04, alle))).toBeLessThan(0.1);
  });
});

describe('Vorderwand', () => {
  const oben = (m: Modell): number => Math.max(...ecken(m, 'vorn').map((p) => p.y));
  const weg = (m: Modell, gelenk: string): boolean => ecken(m, gelenk).every((p) => p.length() < 1e-6);

  it('steht für Menschen und liegt für das Alien', () => {
    const mensch = merke(baueArena({ guete: 'niedrig' })), alien = merke(baueArena({ guete: 'niedrig' }));
    mensch.ansicht('mensch');
    alien.ansicht('alien');
    expect(oben(mensch)).toBeCloseTo(ARENA.h, 1);
    expect(weg(mensch, 'simsVorn')).toBe(false);
    // Liegt flach auf dem Tisch und ganz auf der freigehaltenen Fläche.
    expect(oben(alien)).toBeLessThan(0.15);
    for (const p of ecken(alien, 'vorn')) {
      expect(p.y).toBeGreaterThan(-TISCHTIEFE - 0.01);
      expect(drin(p.x, p.z, ABLAGE)).toBe(true);
    }
    expect(weg(alien, 'simsVorn')).toBe(true);
  });

  it('klappt beim Wechsel sichtbar um, nicht mit einem Sprung', () => {
    const m = merke(baueArena({ guete: 'niedrig' }));
    m.ansicht('mensch');
    m.ansicht('alien');
    expect(oben(m)).toBeCloseTo(ARENA.h, 1);
    laufe(m, 0.3);
    expect(oben(m)).toBeGreaterThan(1);
    expect(oben(m)).toBeLessThan(7);
    laufe(m, 0.4);
    expect(oben(m)).toBeLessThan(0.15);
    m.ansicht('mensch');
    laufe(m, 0.7);
    expect(oben(m)).toBeCloseTo(ARENA.h, 1);
  });
});

describe('Nachschub', () => {
  const mitte = (m: Modell, gelenk: string): Vector3 => { const e = ecken(m, gelenk); return e.reduce((s, p) => s.add(p), new Vector3()).divideScalar(e.length); };

  /** Die Strecke des Kerns mit scharfen Ecken, hier noch einmal hingeschrieben: Fahren beide auseinander, steht man neben dem Wagen. */
  function scharf(s: number): { x: number; z: number } {
    if (s <= 10) return { x: 12 + s, z: 9 };
    if (s <= 15.5) return { x: 22, z: 19 - s };
    if (s <= 35.5) return { x: 37.5 - s, z: 3.5 };
    if (s <= 41) return { x: 2, z: s - 32 };
    return { x: s - 39, z: 9 };
  }

  it('das Gleis folgt dem Kern, ist geschlossen und in Fahrtrichtung ausgerichtet', () => {
    expect(GLEISLAENGE).toBe(51);
    for (let s = 0; s < GLEISLAENGE; s += 0.05) {
      const a = gleisort(s), b = gleisort(s + 0.001), dx = (b.x - a.x) / 0.001, dz = (b.z - a.z) / 0.001, tempo = Math.hypot(dx, dz), soll = scharf(s), wo = `bei ${s.toFixed(2)}`;
      // In der Kurve kürzt der Zug ab und fährt dafür langsamer; springen darf er nie.
      expect(tempo, wo).toBeGreaterThan(0.75);
      expect(tempo, wo).toBeLessThan(1.01);
      expect(Math.sin(a.dreh), wo).toBeCloseTo(dx / tempo, 1);
      expect(Math.cos(a.dreh), wo).toBeCloseTo(dz / tempo, 1);
      const daneben = Math.hypot(a.x - soll.x, a.z - soll.z);
      expect(daneben, wo).toBeLessThan(0.26);
      if ([10, 15.5, 35.5, 41].every((e) => Math.abs(s - e) > GLEIS.r + 1e-6)) expect(daneben, wo).toBeLessThan(1e-9);
    }
    expect(gleisort(-1).x).toBeCloseTo(11, 6);
  });

  it('auf dem Wagen steht man dort, wo der Kern es sagt', () => {
    const m = merke(baueNachschub({ guete: 'niedrig' }));
    m.zug(zugorte(5));
    for (const i of [0, 1, 2]) {
      const e = ecken(m, `zug${i + 1}`), x = 17 - i * 0.95, oben = e.filter((p) => p.y > 0.48);
      expect(Math.max(...e.map((p) => p.y))).toBeCloseTo(0.5, 1);
      expect(Math.min(...oben.map((p) => p.x))).toBeCloseTo(x - 0.4, 1);
      expect(Math.max(...oben.map((p) => p.x))).toBeCloseTo(x + 0.4, 1);
    }
    // Die Lok steht frei davor, statt im ersten Wagen zu stecken.
    expect(Math.min(...ecken(m, 'zug0').filter((p) => p.y > 0.2).map((p) => p.x))).toBeGreaterThan(17.4);
  });

  it('der Automat bleibt in seinem Körper', () => {
    const m = merke(baueNachschub({ guete: 'hoch' })), e = ecken(m, 'automat');
    expect(Math.max(...e.map((p) => p.y))).toBeCloseTo(AUTOMAT.y + AUTOMAT.h, 1);
    for (const p of e) expect(Math.hypot(p.x - AUTOMAT.x, p.z - AUTOMAT.z)).toBeLessThan(AUTOMAT.b * 0.62);
  });

  it('Klappen gehen in 0,8 s auf und wieder zu', () => {
    const m = merke(baueNachschub({ guete: 'niedrig' })), hoehe = (): number => Math.max(...ecken(m, 'klappe2').map((p) => p.y));
    const zu = hoehe();
    m.klappe(2, 'auf');
    laufe(m, 0.4);
    expect(hoehe()).toBeGreaterThan(0.5);
    laufe(m, 0.45);
    expect(hoehe()).toBeLessThan(0.35);
    // Die Rampe liegt in der Arena, nicht dahinter.
    expect(mitte(m, 'klappe2').x).toBeGreaterThan(0.4);
    m.klappe(2, 'zu');
    laufe(m, 0.85);
    expect(hoehe()).toBeCloseTo(zu, 5);
  });

  it('Klappern leuchtet, zu ist dunkel', () => {
    const m = merke(baueNachschub({ guete: 'niedrig' })), hell = (): boolean => ecken(m, 'licht0').some((p) => p.length() > 1e-6);
    laufe(m, 0.2);
    expect(hell()).toBe(false);
    m.klappe(0, 'klappert');
    let an = 0, aus = 0;
    for (let i = 0; i < 60; i++) { m.aktualisieren(1 / 60); if (hell()) an++; else aus++; }
    expect(an).toBeGreaterThan(20);
    expect(aus).toBeGreaterThan(10);
    m.klappe(0, 'zu');
    expect(hell()).toBe(false);
  });

  it('Zug, Ladung, Päckchen und Knöpfe erscheinen am gesagten Ort und verschwinden wieder', () => {
    const m = merke(baueNachschub({ guete: 'niedrig' })), da = (g: string): boolean => ecken(m, g).some((p) => p.length() > 1e-6);
    for (const g of ['zug0', 'zug3', 'fracht1', 'paeckchen0', 'leer0', 'knopf0']) expect(da(g), g).toBe(false);
    m.zug(zugorte(20));
    m.ladung(0, true);
    const ort = gleisort(20);
    for (const g of ['zug1', 'fracht1']) { expect(mitte(m, g).x).toBeCloseTo(ort.x, 0); expect(mitte(m, g).z).toBeCloseTo(ort.z, 0); }
    expect(da('fracht2')).toBe(false);
    m.paeckchen(0, { x: 8, y: 2.5, z: 1 });
    expect([da('paeckchen0'), da('leer0')]).toEqual([true, false]);
    expect(Math.min(...ecken(m, 'paeckchen0').map((p) => p.y))).toBeCloseTo(2.5, 2);
    m.paeckchen(0, { x: 8, y: 2.5, z: 1 }, true);
    expect([da('paeckchen0'), da('leer0')]).toEqual([false, true]);
    m.knopf(0, { x: 5, y: 0, z: 10 });
    laufe(m, 0.5);
    expect(mitte(m, 'knopf0').x).toBeCloseTo(5, 1);
    m.zug(null); m.paeckchen(0, null); m.knopf(0, null);
    laufe(m, 0.1);
    for (const g of ['zug0', 'zug1', 'fracht1', 'achse1', 'paeckchen0', 'leer0', 'knopf0', 'knopfschatten0']) {
      const e = netze(m)[0]!.skeleton.bones.filter((b) => b.name === g);
      for (const b of e) expect(b.matrix.elements[0], g).toBe(0);
    }
  });

  it('der Automat wirft erst aus, wenn es heißt', () => {
    const m = merke(baueNachschub({ guete: 'niedrig' })), kapsel = (): boolean => ecken(m, 'kapsel').some((p) => p.length() > 1e-6);
    m.automat('rattert');
    laufe(m, 2);
    expect(kapsel()).toBe(false);
    m.automat('wirft');
    laufe(m, 1);
    expect(kapsel()).toBe(true);
    expect(mitte(m, 'kapsel').distanceTo(new Vector3(AUTOMAT.x, AUTOMAT.y + 0.4, AUTOMAT.z))).toBeLessThan(0.7);
    m.automat('steht');
    expect(kapsel()).toBe(false);
  });

  it('kostet drei Aufrufe für alles und lässt Nummern außerhalb des Vorrats in Ruhe', () => {
    const m = merke(baueNachschub({ guete: 'niedrig' }));
    expect(netze(m)).toHaveLength(3);
    expect(dreiecke(m)).toBeLessThanOrEqual(20_000);
    expect(() => { m.klappe(9, 'auf'); m.paeckchen(99, { x: 0, y: 0, z: 0 }); m.knopf(-1, null); m.ladung(3, true); m.zug([]); }).not.toThrow();
  });
});

describe('Tisch', () => {
  it('hält die Ablage der Vorderwand frei und liegt unter dem Kartonboden', () => {
    const m = merke(baueTisch({ guete: 'niedrig' }));
    let hoechste = -Infinity;
    for (const p of ecken(m)) if (p.x > ABLAGE.x0 && p.x < ABLAGE.x1 && p.z > ABLAGE.z0 && p.z < ABLAGE.z1) hoechste = Math.max(hoechste, p.y);
    expect(hoechste).toBeLessThan(-TISCHTIEFE + 0.03);
    expect(flaechenBei(m, 12.3, 22.7).some((y) => Math.abs(y + TISCHTIEFE) < 0.03)).toBe(true);
    expect(netze(m)).toHaveLength(3);
    expect(dreiecke(m)).toBeLessThanOrEqual(20_000);
  });
});

it('gibt alles frei, auch wenn zweimal aufgeräumt wird', () => {
  for (const m of [baueArena({ guete: 'niedrig' }), baueNachschub({ guete: 'niedrig' }), baueTisch({ guete: 'niedrig' })]) {
    let frei = 0;
    for (const n of netze(m)) n.geometry.addEventListener('dispose', () => { frei++; });
    m.entsorgen();
    m.entsorgen();
    expect(frei).toBe(3);
  }
});
