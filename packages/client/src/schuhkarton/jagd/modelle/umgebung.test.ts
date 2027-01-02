/** Die Welt hinter dem Zaun: Sie steht auf ihrem Boden, bleibt draußen, zeigt sich nur dem, der sie sehen kann, und kostet nicht mehr, als ein Handy trägt. */
import { PerspectiveCamera, Ray, SkinnedMesh, Vector3, type LOD, type Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { GARAGE, GARTENTORE, GRUND, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';

import { FLUCHTEN } from './flucht/ablauf';
import { kameraort } from './flucht/schneise';
import { baueHaus, type Hausmodell } from './haus';
import { bodenhoehe, LICHTUNGEN, STRASSE } from './umgebung';
import { gezeichneteEcken } from '../../modelle/stil-haus';

type Ort = readonly [number, number, number];
const haus = (guete: 'hoch' | 'niedrig' = 'niedrig', rolle: 'mensch' | 'alien' = 'mensch'): Hausmodell => { const h = baueHaus({ guete }); h.ansicht(rolle); h.aktualisieren(0); return h; };
const welt = (h: Hausmodell): LOD => h.gruppe.children.find((o) => o.name === 'umgebung') as LOD;
const flaechen = (h: Hausmodell): SkinnedMesh => { let n: SkinnedMesh | null = null; welt(h).traverse((o) => { if (o.name === 'flaechen') n = o as SkinnedMesh; }); return n!; };
const dreiecke = (o: Object3D): number => { let s = 0; o.traverse((n) => { const g = (n as Mesh).geometry; if (g?.index && n.visible) s += gezeichneteEcken(g).length / 3; }); return s; };
/** Alle Ecken der Flächen in der Welt, je Gelenk; auch die, die gerade nicht gezeichnet werden. `teil`: nur Gelenke, deren Name passt; die übrigen kosten dann nichts. */
function ecken(h: Hausmodell, teil = /./): Map<string, Vector3[]> {
  h.gruppe.updateMatrixWorld(true);
  const n = flaechen(h), ort = n.geometry.getAttribute('position'), an = n.geometry.getAttribute('skinIndex'), aus = new Map<string, Vector3[]>(), namen = n.skeleton.bones.map((b) => b.name), passt = namen.map((name) => teil.test(name));
  n.skeleton.update();
  for (let i = 0; i < ort.count; i++) {
    const nr = an.getX(i), name = namen[nr]!;
    if (!passt[nr]) continue;
    if (!aus.has(name)) aus.set(name, []);
    aus.get(name)!.push(n.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)).applyMatrix4(n.matrixWorld));
  }
  return aus;
}
/**
 * Die Ecken der Welt, so wie sie nach dem Bauen dasteht, in Zahlen: für Proben, die nur schauen. Gebaut wird beim ersten Gebrauch und nicht in `beforeAll`, denn dort gilt eine Frist von 10 s.
 * Das Haus ist danach entsorgt; jeder Aufruf gibt neue Vektoren her.
 */
let schrift: ReadonlyMap<string, Float64Array> | null = null;
function dastehend(): Map<string, Vector3[]> {
  if (!schrift) {
    const h = haus();
    schrift = new Map([...ecken(h)].map(([name, l]) => [name, Float64Array.from(l.flatMap((e) => e.toArray()))]));
    h.entsorgen();
  }
  return new Map([...schrift].map(([name, z]) => [name, Array.from({ length: z.length / 3 }, (_, i) => new Vector3().fromArray(z, 3 * i))]));
}
const kamera = (von: Ort, nach: Ort, weite = 62): PerspectiveCamera => { const k = new PerspectiveCamera(weite, 844 / 390, 0.12, 460); k.position.set(...von); k.lookAt(...nach); k.updateMatrixWorld(); return k; };
/** Ein Bild von dort: erst rechnen, dann schauen, wie in der Szene. */
const schau = (h: Hausmodell, k: PerspectiveCamera, dt = 1 / 60): void => { welt(h).update(k); h.aktualisieren(dt); welt(h).update(k); };

describe('Die Umgebung', () => {
  // An der Ecke bei 50,-8 sind es bei niedriger Güte rund 1400 mehr als früher: Dort fehlte Wald, der zu sehen ist (gartenblick.test.ts).
  it.each([['hoch', 108_000, 62_000], ['niedrig', 52_000, 32_000]] as const)('kostet bei Güte %s im Ganzen weniger als %i Dreiecke, und wer im Garten steht, zeichnet höchstens %i', (guete, ganz, blick) => {
    const h = haus(guete), w = welt(h);
    expect(dreiecke(w)).toBeLessThan(ganz);
    for (const [von, nach] of [[[26, 2.4, -6], [26, 1.5, -30]], [[-8, 2.4, 30], [-30, 1.5, 34]], [[78, 2.4, 14], [100, 1.5, 6]], [[50, 2.4, -8], [90, 1.5, -20]]] as [Ort, Ort][]) {
      schau(h, kamera(von, nach));
      expect(dreiecke(w), von.join()).toBeLessThan(blick);
    }
    h.entsorgen();
  });

  it('steht ganz hinter dem Zaun; nur Vögel dürfen darauf sitzen', () => {
    const rand = 0.6;
    for (const [name, l] of dastehend()) {
      if (/^(sitzt|vogel|auto|wolken|berge)/.test(name)) continue;
      const drin = l.filter((e) => [GRUND, GARAGE].some((g) => e.x > g.x0 + rand && e.x < g.x1 - rand && e.z > g.z0 + rand && e.z < g.z1 - rand));
      expect(drin.length, name).toBe(0);
    }
  });

  it('alles steht auf seinem Boden, nichts schwebt', () => {
    for (const [name, l] of dastehend()) {
      if (!name.startsWith('feld-')) continue;
      // Kronen und Drähte hängen hoch; irgendetwas aus jedem Quadratmeter Stamm reicht aber bis zum Boden.
      const tief = Math.min(...l.map((e) => e.y - bodenhoehe(e.x, e.z)));
      expect(tief, name).toBeLessThan(0.35);
      expect(tief, name).toBeGreaterThan(-3.5);
    }
  });

  it('Straße, Wege und Lichtungen liegen eben, dahinter steigt der Wald an', () => {
    for (let x = -60; x <= 128; x += 4) expect(Math.abs(bodenhoehe(x, STRASSE.z)), `${x}`).toBeLessThan(0.1);
    for (const l of LICHTUNGEN) expect(bodenhoehe(l.x, l.z)).toBeLessThan(0.9);
    for (const t of GARTENTORE) { const { x, z } = tormitte(t); expect(bodenhoehe(x, z)).toBeLessThan(0.05); }
    expect(bodenhoehe(34, -150)).toBeGreaterThan(8);
  });

  it('auf Fahrbahn und Gehweg steht nichts im Weg', () => {
    const g = STRASSE.gehweg;
    for (const [name, l] of dastehend()) {
      if (!name.startsWith('feld-')) continue;
      const da = l.filter((e) => e.x > -45 && e.x < 113 && e.y > 0.35 && e.y < 4 && ((Math.abs(e.z - STRASSE.z) < STRASSE.halb - 0.4) || (e.z > g.von + 0.3 && e.z < g.bis - 0.3)));
      expect(da.length, name).toBe(0);
    }
  });

  it.each(['hoch', 'niedrig'] as const)('in keinem Fluchtfilm steht etwas aus Wald und Wiese zwischen der Kamera und dem, der entkommt: Güte %s', (guete) => {
    const h = haus(guete), n = flaechen(h), ort = n.geometry.getAttribute('position'), an = n.geometry.getAttribute('skinIndex'), index = n.geometry.index!, FELD = 2;
    h.gruppe.updateMatrixWorld(true); n.skeleton.update();
    // Jedes Dreieck liegt in jedem Feld, das es berührt; gesucht wird dann nur dort, wo der Blick entlanggeht.
    const felder = new Map<string, [Vector3, Vector3, Vector3][]>();
    for (let i = 0; i < index.count; i += 3) {
      const nr = [0, 1, 2].map((e) => index.getX(i + e));
      if (!n.skeleton.bones[an.getX(nr[0]!)]!.name.startsWith('feld-')) continue;
      const d = nr.map((e) => n.applyBoneTransform(e, new Vector3().fromBufferAttribute(ort, e)).applyMatrix4(n.matrixWorld)) as [Vector3, Vector3, Vector3], grenze = (was: 'x' | 'z'): number[] => [Math.min, Math.max].map((f) => Math.floor(f(...d.map((e) => e[was])) / FELD));
      const [a, b] = grenze('x'), [c, e] = grenze('z');
      for (let x = a!; x <= b!; x++) for (let z = c!; z <= e!; z++) { const s = `${x},${z}`; if (!felder.has(s)) felder.set(s, []); felder.get(s)!.push(d); }
    }
    const davor: string[] = [], treffer = new Vector3();
    for (const [nr, f] of Object.entries(FLUCHTEN)) for (let t = 0; t < f.dauer; t += 0.2) {
      const b = f.bild(t), w = b.figur;
      // Die drei aus dem Wildgarten haben ihre eigene Kulisse, und unter der Erde sieht ihn ohnehin niemand.
      if (b.wild || !w || w.y < bodenhoehe(w.x, w.z) - 0.3) continue;
      const von = new Vector3(...kameraort(f, t)), nach = new Vector3(w.x, w.y + 0.9, w.z), blick = new Ray(von, nach.clone().sub(von).normalize()), weit = von.distanceTo(nach) - 0.8, gesehen = new Set<string>();
      for (let u = 0; u < weit; u += FELD / 4) { const p = blick.at(u, treffer); gesehen.add(`${Math.floor(p.x / FELD)},${Math.floor(p.z / FELD)}`); }
      if ([...gesehen].some((s) => felder.get(s)?.some((d) => blick.intersectTriangle(...d, false, treffer) !== null && treffer.distanceTo(von) < weit))) davor.push(`Film ${nr} bei ${t.toFixed(1)} s`);
    }
    expect(davor).toEqual([]);
    h.entsorgen();
  });

  it('was sich bewegt, bleibt, wo es heißt: Sonst fehlte der Schwarm, sobald sein Feld nicht im Bild ist', () => {
    const h = haus(), draussen = kamera([26, 3, -8], [26, 14, -58]);
    schau(h, draussen);
    for (let i = 0; i < 40; i++) {
      h.aktualisieren(1.7);
      const schwarm = ecken(h, /^vogel-#4a4550/);
      // Ohne Vögel prüfte die Schleife darunter still nichts.
      expect([...schwarm.values()].flat().length).toBeGreaterThan(0);
      for (const [name, l] of schwarm) for (const e of l) { expect(Math.hypot(e.x - 34, e.z + 58), name).toBeLessThan(60); expect(e.y, name).toBeLessThan(37); expect(e.y, name).toBeGreaterThan(18); }
    }
    h.entsorgen();
  });

  it('drinnen ist die Decke aus Papier, draußen Himmel mit Bergen; wer hinausläuft, für den klappt er auf, nach einem Schnitt steht er sofort', () => {
    const h = haus(), drin = kamera([20, 2.4, 10], [20, 1.5, 0]), berge = (): boolean => { const n = flaechen(h), s = n.geometry.getAttribute('skinIndex'), b = n.skeleton.bones.findIndex((e) => e.name === 'berge'); return gezeichneteEcken(n.geometry).some((e) => s.getX(e) === b); };
    schau(h, drin);
    expect(h.himmel()).toBe(0);
    expect(berge()).toBe(false);
    // In Schritten durch die Wand, wie die Kamera hinter einer Figur her.
    for (let z = 10; z > -4; z -= 1) { drin.position.z = z; drin.updateMatrixWorld(); schau(h, drin); }
    const gleich = h.himmel();
    expect(gleich).toBeGreaterThan(0); expect(gleich).toBeLessThan(0.5);
    for (let i = 0; i < 60; i++) schau(h, drin);
    expect(h.himmel()).toBe(1);
    expect(berge()).toBe(true);
    schau(h, kamera([20, 2.4, 10], [20, 1.5, 0]));
    schau(h, kamera([20, 2.4, 10], [20, 1.5, 0]));
    expect(h.himmel()).toBe(0);
    schau(h, kamera([26, 3, -8], [26, 14, -58]));
    schau(h, kamera([26, 3, -8], [26, 14, -58]));
    expect(h.himmel()).toBe(1);
    h.entsorgen();
  });

  it('steht das Dach der Garage offen, schaut auch dort der Himmel herein, soweit es offen ist', () => {
    const h = haus(), drin = kamera([78, 2, 26], [78, 5.5, 34]), wolken = (): boolean => welt(h).children[0]!.visible;
    const nach = (offen: number): number => { h.dach(offen, true); for (let i = 0; i < 60; i++) schau(h, drin); return h.himmel(); };
    expect(nach(0)).toBe(0); expect(wolken()).toBe(false);
    expect(nach(0.4)).toBeCloseTo(0.4, 5); expect(wolken()).toBe(true);
    expect(nach(1)).toBe(1);
    expect(nach(0)).toBe(0); expect(wolken()).toBe(false);
    h.entsorgen();
  });

  it('das Alien schaut von oben und hat keinen Himmel: Berge und Vögel stünden ihm vor dem Garten', () => {
    const h = haus('niedrig', 'alien');
    for (let i = 0; i < 90; i++) h.aktualisieren(1 / 30);
    schau(h, kamera([34, 40, 50], [34, 0, 20]));
    const n = flaechen(h), s = n.geometry.getAttribute('skinIndex'), da = new Set<string>();
    for (const e of gezeichneteEcken(n.geometry)) da.add(n.skeleton.bones[s.getX(e)]!.name);
    expect([...da].filter((e) => /^(berge|wolken|vogel)/.test(e))).toEqual([]);
    h.entsorgen();
  });
});
