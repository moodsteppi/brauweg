import { appendFileSync } from 'node:fs';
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

function altEcken(h: Hausmodell): Map<string, Vector3[]> {
  h.gruppe.updateMatrixWorld(true);
  const n = flaechen(h), ort = n.geometry.getAttribute('position'), an = n.geometry.getAttribute('skinIndex'), aus = new Map<string, Vector3[]>();
  n.skeleton.update();
  for (let i = 0; i < ort.count; i++) {
    const name = n.skeleton.bones[an.getX(i)]!.name;
    if (!aus.has(name)) aus.set(name, []);
    aus.get(name)!.push(n.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)).applyMatrix4(n.matrixWorld));
  }
  return aus;
}

const flach = (m: Map<string, Vector3[]>): string => JSON.stringify([...m].map(([n, v]) => [n, v.map((e) => e.toArray())]));
it('gleich', () => {
  const h = haus(), alt = altEcken(h), zahl = [...alt.values()].flat().length, da = flach(dastehend()) === flach(alt), f = /^vogel-#4a4550/, vogel = new Map([...alt].filter(([n]) => n.startsWith('vogel-#4a4550'))), filter = flach(ecken(h, f)) === flach(vogel), vogelecken = [...vogel.values()].flat().length;
  appendFileSync(process.env.MESSDATEI!, JSON.stringify({ was: 'umgebung', zahl, gelenke: alt.size, da, filter, vogelecken }) + '\n');
  expect([da, filter]).toEqual([true, true]); h.entsorgen();
}, 1_000_000);
