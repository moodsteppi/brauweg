/**
 * Wacht über das, was man der Arena im Bild erst spät ansieht: ob die gebauten Ecken dort liegen, wo der Regelkern Flächen,
 * Körper und Griffe hat, ob Zug und Wand sich verhalten und was alles kostet. Verglichen wird die fertige Geometrie mit dem
 * Kern und nie eine Zahl mit einer Zahl: Eine Abschrift bliebe grün, während man an Unsichtbares stößt.
 */
import { Box3, SkinnedMesh, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import {
  AUTOMAT, EBENE, GLAESER, GLASMASS, GLEIS_LAENGE, gleisOrt, INNEN, KLAPPEN, KLETTERSTELLEN, LOKMASS, MOEBEL_FEST, PLATTFORMEN, SIMS, STUETZEN, TISCH, WAGENMASS, zugFlaechen,
} from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Flaeche, Kletterstelle, Rechteck, Zug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KLETTERN, ZUG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { KLETTERABSTAND, SPROSSE } from '../../modelle/mensch/klettern';
import type { Guete, Modell } from '../../modelle/schnittstellen';
import { griffversatz } from '../figuren';
import { baueArena, TISCHTIEFE } from './arena';
import { baueGlas } from './glas';
import { baueNachschub, gleisort, zugorte } from './nachschub';
import { ABLAGE, baueTisch } from './tisch';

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
const abstand = (x: number, z: number, m: Rechteck): number =>
  Math.hypot(Math.max(0, Math.abs(x - m.x) - m.b / 2), Math.max(0, Math.abs(z - m.z) - m.t / 2));
const luecke = (a: Rechteck, b: Rechteck): number =>
  Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (a.b + b.b) / 2), Math.max(0, Math.abs(a.z - b.z) - (a.t + b.t) / 2));
/** Von einer Kletterstelle aus gemessen: `x` quer, `y` ab ihrem Fuß, `z` von der Wand weg. */
const weltAus = ({ x, z, viertel }: Kletterstelle, quer: number, vor: number): [number, number] => {
  const [sx, sz] = [[0, -1], [-1, 0], [0, 1], [1, 0]][viertel]!;
  return [x + sx! * vor + sz! * quer, z + sz! * vor - sx! * quer];
};
function alsStelle(w: Kletterstelle, p: Vector3): Vector3 {
  const [vx, vz] = weltAus(w, 0, 1), [qx, qz] = weltAus(w, 1, 0), dx = p.x - w.x, dz = p.z - w.z;
  return new Vector3(dx * (qx - w.x) + dz * (qz - w.z), p.y - w.y0, dx * (vx - w.x) + dz * (vz - w.z));
}
/** Fasst Ecken zusammen, die in der Höhe dicht beieinander liegen, und nennt je Haufen die Mitte. */
function haeufe(p: Vector3[], weit = 0.1): Vector3[] {
  const aus: Vector3[][] = [];
  for (const q of [...p].sort((a, b) => a.y - b.y)) { const l = aus.at(-1); if (l && q.y - l.at(-1)!.y < weit) l.push(q); else aus.push([q]); }
  return aus.map((l) => huelle(l).getCenter(new Vector3()));
}
/** Der größte Abstand zweier Kästen, Seite gegen Seite. */
const daneben = (ist: Box3, soll: Box3): number => Math.max(...(['min', 'max'] as const).flatMap((e) => (['x', 'y', 'z'] as const).map((a) => Math.abs(ist[e][a] - soll[e][a]))));
const alsKasten = (f: Flaeche): Box3 => new Box3(new Vector3(f.x - f.b / 2, f.y - f.dicke, f.z - f.t / 2), new Vector3(f.x + f.b / 2, f.y, f.z + f.t / 2));
const huelle = (p: Vector3[]): Box3 => new Box3().setFromPoints(p);
/** Fragt schnell nach Flächen in dieser Höhe, für viele Punkte hintereinander. */
function flaechenAuf(m: Modell, y: number, alle: Vector3[]): (x: number, z: number) => boolean {
  const index = netze(m)[0]!.geometry.getIndex()!, dreieck: [Vector3, Vector3, Vector3][] = [];
  for (let i = 0; i < index.count; i += 3) {
    const d = [0, 1, 2].map((k) => alle[index.getX(i + k)]!) as [Vector3, Vector3, Vector3];
    // Etwas Luft in der Höhe: Der Radiergummi ist an einem Ende drei Zentimeter abgerieben.
    if (d.every((p) => Math.abs(p.y - y) < 0.035)) dreieck.push(d);
  }
  return (x, z) => dreieck.some(([a, b, c]) => {
    const s = (p: Vector3, q: Vector3): number => (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x), [u, v, w] = [s(a, b), s(b, c), s(c, a)];
    return (u > 0 && v > 0 && w > 0) || (u < 0 && v < 0 && w < 0);
  });
}

describe('Klettermöbel', () => {
  it('lassen Gleis, Gläser, Aufstiege und Stützen frei', () => {
    const halb = WAGENMASS.b / 2;
    for (const m of MOEBEL_FEST) {
      expect(m.x - m.b / 2, m.art).toBeGreaterThan(0);
      expect(m.x + m.b / 2, m.art).toBeLessThan(INNEN.x1);
      expect(m.z + m.t / 2, m.art).toBeLessThan(INNEN.z1);
      for (let s = 0; s < GLEIS_LAENGE; s += 0.1) { const o = gleisort(s); expect(abstand(o.x, o.z, m), `${m.art} am Gleis`).toBeGreaterThan(halb); }
      for (const g of GLAESER) expect(abstand(g.x, g.z, m), `${m.art} am Glas`).toBeGreaterThan(GLASMASS.radius);
      for (const w of KLETTERSTELLEN.filter((k) => k.y0 === EBENE.e0)) expect(abstand(...weltAus(w, 0, 0.4), m), `${m.art} vor ${w.art}`).toBeGreaterThan(0.3);
      for (const s of STUETZEN) expect(abstand(s.x, s.z, m)).toBeGreaterThan(s.b / 2);
    }
    for (const g of GLAESER) for (let s = 0; s < GLEIS_LAENGE; s += 0.1) { const o = gleisort(s); expect(Math.hypot(o.x - g.x, o.z - g.z)).toBeGreaterThan(GLASMASS.radius + halb); }
    for (const [i, a] of MOEBEL_FEST.entries()) for (const b of MOEBEL_FEST.slice(i + 1)) expect(luecke(a, b), `${a.art} und ${b.art}`).toBeGreaterThan(0.6);
  });

  it('höchstens 6 m freies Feld von einer Deckung zur nächsten', () => {
    // Deckung ist, wohinter oder worunter man verschwindet: Möbel, Gläser, Plattformen.
    const deckungen = [
      ...MOEBEL_FEST, ...GLAESER.map((g) => ({ x: g.x, z: g.z, b: 2 * GLASMASS.radius, t: 2 * GLASMASS.radius })),
      ...PLATTFORMEN.filter((f) => f.y === EBENE.e1),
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

  // Plattformen stoßen auf gleicher Höhe aneinander, und der Sims liegt über Eck. Einzeln geprüft wäre jede gemeinsame Kante falsch.
  it.each([['E1', EBENE.e1], ['E2', EBENE.e2], ['Rand', EBENE.rand]] as const)('trägt auf %s genau dort, wo der Kern Flächen hat', (_, y) => {
    const m = merke(baueArena({ guete }));
    // Der vordere Sims hängt an einem eigenen Gelenk und steht nur für Menschen.
    m.ansicht('mensch');
    const traegt = flaechenAuf(m, y, ecken(m)), flaechen = [...PLATTFORMEN, ...SIMS].filter((f) => f.y === y), im = (x: number, z: number, luft: number): boolean => flaechen.some((f) => abstand(x, z, f) <= luft);
    let innen = 0, aussen = 0;
    expect(flaechen.length).toBeGreaterThan(0);
    for (const f of flaechen) for (let i = 0; i <= 12; i++) for (const s of [-1, 1]) {
      // Krumme Bruchteile, sonst träfe ein Punkt genau auf die Naht zweier Dreiecke.
      const u = (i / 12 - 0.5) * 0.973 + 0.0031;
      for (const [vor, soll] of [[-0.05, true], [0.15, false]] as const) for (const [x, z] of [[f.x + u * f.b, f.z + s * (f.t / 2 + vor)], [f.x + s * (f.b / 2 + vor), f.z + u * f.t]] as const) {
        // Außen zählt nur, was von jeder Fläche weg ist, und nur in der Arena: Dahinter steht die Wand.
        if (!soll && (im(x, z, 0.14) || x < INNEN.x0 || x > INNEN.x1 || z < INNEN.z0 || z > INNEN.z1)) continue;
        if (soll) innen++; else aussen++;
        expect(traegt(x, z), `${f.id} ${soll ? 'innen' : 'außen'} bei ${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(soll);
      }
      expect(traegt(f.x + u * f.b, f.z + (u * 0.83 + 0.0117) * f.t * s), `${f.id} Mitte`).toBe(true);
    }
    expect(innen).toBeGreaterThan(100);
    expect(aussen).toBeGreaterThan(40);
  });

  it('baut jedes Möbel so groß und dort, wo es im Weg steht', () => {
    const m = merke(baueArena({ guete })), alle = ecken(m);
    expect(MOEBEL_FEST.length).toBeGreaterThan(0);
    for (const k of MOEBEL_FEST) {
      const nah = alle.filter((p) => p.y > 0.05 && p.y < k.y + 0.1 && abstand(p.x, p.z, k) < 0.25), ist = huelle(nah), soll = alsKasten(k);
      ist.min.y = 0;
      // Hülle und Schublade der Streichholzschachtel sind gegeneinander verschoben, die Buchrücken stehen einen Hauch vor: So wirkt es hingelegt.
      expect(daneben(ist, soll), k.id).toBeLessThan(k.art === 'streichholz' ? 0.07 : 0.03);
      // Die Bücher liegen versetzt gestapelt, das oberste ist kleiner; bei den Streichhölzern liegt die Schublade etwas tiefer als die Hülle. Getragen wird man trotzdem fast bis zur Kante.
      const traegt = flaechenAuf(m, k.y, alle), rand = k.art === 'buecher' ? 0.25 : k.art === 'streichholz' ? 0.17 : k.rund ? 0.15 : 0.12;
      for (const [i, j] of k.rund ? [[0.7, 0.71], [-0.7, 0.71], [0.7, -0.71], [-0.7, -0.71]] as const : [[1, 0.93], [-1, 0.93], [1, -0.93], [-1, -0.93]] as const) {
        expect(traegt(k.x + i * (k.b / 2 - rand), k.z + j * (k.t / 2 - rand)), `${k.id} oben`).toBe(true);
      }
    }
  });

  it('stellt die Stützen der Insel in ihre Körper', () => {
    const alle = ecken(merke(baueArena({ guete })));
    expect(STUETZEN).toHaveLength(4);
    for (const s of STUETZEN) {
      const nah = alle.filter((p) => Math.hypot(p.x - s.x, p.z - s.z) < 0.3 && p.y > 0.05 && p.y < s.y + 0.02), weit = Math.max(...nah.map((p) => Math.hypot(p.x - s.x, p.z - s.z)));
      expect(weit, s.id).toBeCloseTo(s.b / 2, 2);
      expect(Math.max(...nah.map((p) => p.y)), s.id).toBeCloseTo(s.y, 2);
    }
  });

  it('hängt Leitern und Netz an die Griffe', () => {
    const alle = ecken(merke(baueArena({ guete })));
    // Dort halten die Hände: Der Kern stellt die Figur davor, das Bild rückt sie zurück, und das Modell greift nach vorn.
    const griff = KLETTERN.abstand - griffversatz(0).z - KLETTERABSTAND;
    expect(griff).toBeCloseTo(0, 6);
    expect(new Set(KLETTERSTELLEN.map((w) => w.art))).toEqual(new Set(['leiter', 'netz']));
    for (const w of KLETTERSTELLEN) {
      const h = w.y1 - w.y0, netz = w.art === 'netz', halb = w.breite / 2;
      // Auch in der richtigen Richtung: Die Figur blickt zur Wand, zurück heißt von ihr weg.
      const blick = (w.viertel * Math.PI) / 2, [x, z] = weltAus(w, 0, KLETTERN.abstand), rueck = griffversatz(blick);
      expect(Math.hypot(x + rueck.x + Math.sin(blick) * KLETTERABSTAND - w.x, z + rueck.z + Math.cos(blick) * KLETTERABSTAND - w.z), w.id).toBeLessThan(1e-6);
      const hier = alle.map((p) => alsStelle(w, p)).filter((p) => p.y > 0.1 && p.y < h + 0.1 && p.z > -0.075 && p.z < 0.6);
      // Die Enden der Sprossen stehen seitlich über, dort liegt nichts anderes.
      const enden = hier.filter((p) => Math.abs(p.x) > halb + (netz ? 0.045 : 0.03) && Math.abs(p.x) < halb + (netz ? 0.25 : 0.08)), stufen = haeufe(enden);
      const griffe = Array.from({ length: Math.round(h / SPROSSE) - (netz ? 1 : 0) }, (_, i) => (i + 1) * SPROSSE);
      expect(stufen.length, w.id).toBe(griffe.length + (netz ? 1 : 0));
      for (const [i, y] of griffe.entries()) {
        expect(Math.abs(stufen[i]!.y - y), `${w.id} Sprosse ${i + 1}`).toBeLessThan(0.02);
        expect(Math.abs(stufen[i]!.z - griff), `${w.id} Sprosse ${i + 1} vor der Hand`).toBeLessThan(0.08);
      }
      for (const [i, s] of stufen.slice(1).entries()) expect(Math.abs(s.y - stufen[i]!.y - SPROSSE), `${w.id} Abstand ${i + 1}`).toBeLessThan(0.02);
      if (!netz) continue;
      // Ein Netz ist überall Griff, nicht nur an den Enden. Unten halten es zwei Knöpfe am Boden, die sind Zierde.
      const tuch = hier.filter((p) => Math.abs(p.x) < halb + 0.3);
      expect(tuch.length).toBeGreaterThan(100);
      for (const p of tuch) expect(Math.abs(p.z), `Netz bei ${p.y.toFixed(2)}`).toBeLessThan(0.06);
    }
  });
});

describe('Vorderwand', () => {
  const oben = (m: Modell): number => Math.max(...ecken(m, 'vorn').map((p) => p.y));
  const weg = (m: Modell, gelenk: string): boolean => ecken(m, gelenk).every((p) => p.length() < 1e-6);

  it('steht für Menschen und liegt für das Alien', () => {
    const mensch = merke(baueArena({ guete: 'niedrig' })), alien = merke(baueArena({ guete: 'niedrig' }));
    mensch.ansicht('mensch');
    alien.ansicht('alien');
    expect(oben(mensch)).toBeCloseTo(EBENE.rand, 1);
    expect(weg(mensch, 'simsVorn')).toBe(false);
    // Liegt flach auf dem Tisch und ganz auf der freigehaltenen Fläche.
    expect(oben(alien)).toBeLessThan(0.15);
    for (const p of ecken(alien, 'vorn')) {
      expect(p.y).toBeGreaterThan(-TISCHTIEFE - 0.01);
      expect(p.x >= ABLAGE.x0 && p.x <= ABLAGE.x1 && p.z >= ABLAGE.z0 && p.z <= ABLAGE.z1).toBe(true);
    }
    expect(weg(alien, 'simsVorn')).toBe(true);
  });

  it('klappt beim Wechsel sichtbar um, nicht mit einem Sprung', () => {
    const m = merke(baueArena({ guete: 'niedrig' }));
    m.ansicht('mensch');
    m.ansicht('alien');
    expect(oben(m)).toBeCloseTo(EBENE.rand, 1);
    laufe(m, 0.3);
    expect(oben(m)).toBeGreaterThan(1);
    expect(oben(m)).toBeLessThan(7);
    laufe(m, 0.4);
    expect(oben(m)).toBeLessThan(0.15);
    m.ansicht('mensch');
    laufe(m, 0.7);
    expect(oben(m)).toBeCloseTo(EBENE.rand, 1);
  });
});

describe('Nachschub', () => {
  const mitte = (m: Modell, gelenk: string): Vector3 => { const e = ecken(m, gelenk); return e.reduce((s, p) => s.add(p), new Vector3()).divideScalar(e.length); };

  it('das Gleis folgt dem Kern, ist geschlossen und in Fahrtrichtung ausgerichtet', () => {
    const ecke = 0.6;
    for (let s = 0; s < GLEIS_LAENGE; s += 0.05) {
      const a = gleisort(s), b = gleisort(s + 0.001), dx = (b.x - a.x) / 0.001, dz = (b.z - a.z) / 0.001, tempo = Math.hypot(dx, dz), soll = gleisOrt(s), wo = `bei ${s.toFixed(2)}`;
      // In der Kurve kürzt der Zug ab und fährt dafür langsamer; springen darf er nie.
      expect(tempo, wo).toBeGreaterThan(0.75);
      expect(tempo, wo).toBeLessThan(1.01);
      expect(Math.sin(a.dreh), wo).toBeCloseTo(dx / tempo, 1);
      expect(Math.cos(a.dreh), wo).toBeCloseTo(dz / tempo, 1);
      const weg = Math.hypot(a.x - soll.x, a.z - soll.z), gerade = gleisOrt(s - ecke - 1e-6).winkel === gleisOrt(s + ecke + 1e-6).winkel;
      // Mit Absicht: In den Ecken biegt der Zug sichtbar um die Kurve, der Kern knickt. Auf den Geraden gibt es keinen Grund für Abstand.
      expect(weg, wo).toBeLessThan(gerade ? 1e-9 : 0.26);
    }
    expect(gleisort(-1).x).toBeCloseTo(11, 6);
  });

  const fahrend = (strecke: number): Zug => ({ strecke, vorher: strecke, zustand: 'faehrt', bis: 0, wagen: Array.from({ length: ZUG.wagen }, () => ({ teil: null, gehoben: false })) }) as unknown as Zug;

  it.each([5, 13, 25, 38])('Wagen und Lok füllen ihre Körper (%i m ab dem Bahnhof)', (strecke) => {
    const m = merke(baueNachschub({ guete: 'niedrig' }));
    m.zug(zugorte(strecke));
    for (const k of zugFlaechen(fahrend(strecke))) {
      const lok = k.id === 'lok', ist = huelle(ecken(m, lok ? 'zug0' : `zug${Number(k.id.split('-')[1]) + 1}`)), soll = alsKasten(k);
      // Unten tragen ihn die Räder, die an eigenen Gelenken hängen.
      ist.min.y = soll.min.y;
      if (lok) {
        // Nur der Schlot ragt mit Absicht über den Körper: Wäre er so hoch, käme man von der Lok auf E1 oder E2.
        expect(ist.max.y - soll.max.y).toBeGreaterThan(0.2);
        expect(ist.max.y - soll.max.y).toBeLessThan(0.31);
        expect(soll.max.y).toBe(LOKMASS.h);
        ist.max.y = soll.max.y;
      }
      expect(daneben(ist, soll), k.id).toBeLessThan(0.03);
    }
  });

  it.each(GUETEN)('auf Lok und Wagen steht man auf dem Modell: Überall ist seine Oberseite so hoch wie der Kern (%s)', (guete) => {
    const m = merke(baueNachschub({ guete })), strecke = 5;
    m.zug(zugorte(strecke));
    for (const k of zugFlaechen(fahrend(strecke))) {
      const { min, max } = alsKasten(k), rand = 0.04, lok = k.id === 'lok', vorn = gleisOrt(strecke + LOKMASS.abstand + LOKMASS.laengs / 2);
      let geprueft = 0, schlot = 0;
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
        // Leicht versetzt, damit kein Punkt genau auf der Kante zweier Dreiecke liegt: Dort träfe er keines.
        const x = min.x + rand + ((max.x - min.x - 2 * rand) * (i + 0.013)) / 12.05, z = min.z + rand + ((max.z - min.z - 2 * rand) * (j + 0.031)) / 12.05;
        geprueft++;
        // Allein der Schlot steht im Weg: vorn in der Mitte und nirgends sonst.
        if (lok && Math.hypot(x - vorn.x, z - vorn.z) < 0.24) { schlot++; continue; }
        const hier = flaechenBei(m, x, z);
        expect(Math.max(...hier), `${k.id} bei ${x.toFixed(2)} / ${z.toFixed(2)}`).toBeGreaterThan(k.y - 0.02);
        expect(Math.max(...hier), `${k.id} bei ${x.toFixed(2)} / ${z.toFixed(2)}`).toBeLessThan(k.y + 0.02);
      }
      expect(schlot / geprueft).toBeLessThan(lok ? 0.13 : 0.001);
    }
  });

  it('Klappen sitzen in der Wand, wo der Kern sie öffnet', () => {
    const m = merke(baueNachschub({ guete: 'niedrig' }));
    for (const k of KLAPPEN) {
      const { min, max } = huelle(ecken(m, `klappe${k.nr}`)), quer = k.viertel % 2 ? 'z' : 'x', tief = k.viertel % 2 ? 'x' : 'z';
      expect((min[quer] + max[quer]) / 2, `Klappe ${k.nr}`).toBeCloseTo(k[quer], 2);
      expect(min.y, `Klappe ${k.nr}`).toBeCloseTo(k.y + 0.1, 2);
      expect(Math.max(Math.abs(min[tief] - k[tief]), Math.abs(max[tief] - k[tief])), `Klappe ${k.nr}`).toBeLessThan(0.16);
    }
  });

  it('der Automat bleibt in seinem Körper', () => {
    const m = merke(baueNachschub({ guete: 'hoch' })), e = ecken(m, 'automat');
    expect(Math.max(...e.map((p) => p.y))).toBeCloseTo(AUTOMAT.y + AUTOMAT.h, 1);
    for (const p of e) expect(Math.hypot(p.x - AUTOMAT.x, p.z - AUTOMAT.z)).toBeLessThan(AUTOMAT.b * 0.62);
  });

  it.each(GUETEN)('das Glas ist kleiner gezeichnet als sein Körper, damit niemand mit dem Bauch in der Folie steckt (%s)', (guete) => {
    const m = merke(baueGlas({ guete })), alle: Vector3[] = [];
    // Geschlossen: Aufgeklappt ragt der Deckel mit Absicht hinten über den Rand.
    m.zustand('besetzt');
    m.gruppe.updateMatrixWorld(true);
    m.gruppe.traverse((o) => {
      if (o instanceof SkinnedMesh) for (let i = 0; i < o.geometry.getAttribute('position').count; i++) alle.push(o.getVertexPosition(i, new Vector3()).applyMatrix4(o.matrixWorld));
    });
    // Am weitesten draußen ist die breite Rippe am Deckel, am höchsten der Klebestreifen darauf.
    expect(GLASMASS.radius - Math.max(...alle.map((p) => Math.hypot(p.x, p.z)))).toBeCloseTo(0.085, 2);
    expect(GLASMASS.hoehe - Math.max(...alle.map((p) => p.y))).toBeCloseTo(0.374, 2);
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
  it('die Platte ist so groß wie die Fläche, über der die Kamera bleibt', () => {
    const m = merke(baueTisch({ guete: 'niedrig' })), traegt = flaechenAuf(m, -TISCHTIEFE, ecken(m));
    for (const x of [TISCH.x0, TISCH.x1]) for (const z of [TISCH.z0 + 0.7, TISCH.z1 - 0.7]) for (const [vor, soll] of [[0.05, true], [-0.15, false]] as const) expect(traegt(x + (x < 0 ? vor : -vor), z), `x ${x}`).toBe(soll);
    for (const z of [TISCH.z0, TISCH.z1]) for (const x of [TISCH.x0 + 0.7, TISCH.x1 - 0.7]) for (const [vor, soll] of [[0.05, true], [-0.15, false]] as const) expect(traegt(x, z + (z < 0 ? vor : -vor)), `z ${z}`).toBe(soll);
  });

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
