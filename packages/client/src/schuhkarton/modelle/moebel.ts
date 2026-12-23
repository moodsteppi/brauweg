/**
 * Möbel und Geschenke für Schuhkarton, vollständig aus Code gebaut.
 *
 * Ursprung ist die Mitte der Unterkante, b liegt entlang x, t entlang z, die
 * Vorderseite zeigt nach +z. Ein Möbel kostet einen Zeichenaufruf, ein
 * verdecktes zwei. Alle Stücke einer Art teilen sich die Geometrie, alle
 * Möbel zusammen ein Material; beides wird mit dem letzten Stück freigegeben.
 *
 * Aufgeteilt nach Zuständigkeit:
 *   moebel/einrichtung.ts, geschenke.ts, fluchtwege.ts   die Baupläne
 *   moebel/haube.ts                                      Decke über Verdecktem
 *   moebel/bewegung.ts                                   Zustände
 *   moebel/netz.ts, werkbank.ts, stoff.ts                Formen, Linie, Farbe
 */
import { Bone, Group, Matrix4, Mesh, Skeleton, SkinnedMesh, Sphere, Vector3, type BufferGeometry } from 'three';

import { Bewegung, OHNE_HAUBE, type MoebelZustand } from './moebel/bewegung';
import * as einrichtung from './moebel/einrichtung';
import * as fluchtwege from './moebel/fluchtwege';
import * as geschenke from './moebel/geschenke';
import { baueHaube } from './moebel/haube';
import { MASSE, MOEBELARTEN, type MoebelArt } from './moebel/masse';
import { gibStoffe, nimmStoffe, type Stoffe } from './moebel/stoff';
import { Werkbank, type Bauplan, type Gelenk } from './moebel/werkbank';

export { MOEBELARTEN };
export type { MoebelArt, MoebelZustand };
export type Guete = 'hoch' | 'niedrig';

export interface Moebelmodell {
  gruppe: Group;
  masse: { b: number; t: number; h: number };
  /** Darf in jedem Bild gerufen werden; nur ein Wechsel löst etwas aus. */
  zustand: (name: MoebelZustand) => void;
  /** Je Bild einmal, Zeit in Sekunden seit dem letzten. */
  aktualisieren: (dt: number) => void;
  entsorgen: () => void;
}

const PLAENE: Record<MoebelArt, Bauplan> = { ...einrichtung, ...geschenke, ...fluchtwege };

interface Muster {
  geometrie: BufferGeometry;
  gelenke: readonly Gelenk[];
  haube: BufferGeometry | null;
  nutzer: number;
}
const lager = new Map<string, Muster>();

function nimmMuster(art: MoebelArt, guete: Guete): Muster {
  const name = `${art}|${guete}`;
  let m = lager.get(name);
  if (!m) {
    const w = new Werkbank(guete === 'hoch');
    PLAENE[art](w);
    m = { geometrie: w.netz.geometrie(w.gelenke.length > 0), gelenke: w.gelenke, haube: null, nutzer: 0 };
    lager.set(name, m);
  }
  m.nutzer++;
  return m;
}
function gibMuster(art: MoebelArt, guete: Guete, m: Muster): void {
  if (--m.nutzer > 0) return;
  m.geometrie.dispose();
  m.haube?.dispose();
  lager.delete(`${art}|${guete}`);
}

/** Netz mit eigenen Knochen auf geteilter Geometrie. Knochen 0 ist das Möbel selbst. */
function mitKnochen(geometrie: BufferGeometry, stoffe: Stoffe, orte: readonly (readonly [number, number, number])[], hoehe: number): { netz: SkinnedMesh; knochen: Bone[]; skelett: Skeleton } {
  const netz = new SkinnedMesh(geometrie, stoffe.farbe);
  const knochen = orte.map(() => new Bone());
  netz.add(...knochen);
  const skelett = new Skeleton(knochen, orte.map(([x, y, z]) => new Matrix4().makeTranslation(-x, -y, -z)));
  netz.bind(skelett, new Matrix4());
  // Großzügig vorbelegt: three rechnete die Kugel sonst je Stück über alle Knochen aus, und offene Türen fielen am Bildrand weg.
  netz.boundingSphere = new Sphere(new Vector3(0, hoehe / 2, 0), hoehe / 2 + 2);
  return { netz, knochen, skelett };
}

export function baueMoebel(art: MoebelArt, { guete }: { guete: Guete }): Moebelmodell {
  const muster = nimmMuster(art, guete), stoffe = nimmStoffe(), [b, t, h] = MASSE[art];
  const gruppe = new Group(), traeger = new Group();
  gruppe.name = `moebel-${art}`;
  gruppe.add(traeger);
  const skelette: Skeleton[] = [];

  const haengeEin = (netz: Mesh): void => {
    netz.castShadow = netz.receiveShadow = true;
    netz.customDepthMaterial = stoffe.schatten;
    traeger.add(netz);
  };

  let knochen: Bone[] = [];
  if (muster.gelenke.length > 0) {
    const teil = mitKnochen(muster.geometrie, stoffe, [[0, 0, 0], ...muster.gelenke.map((g) => g.ort)], h);
    skelette.push(teil.skelett);
    knochen = teil.knochen.slice(1);
    haengeEin(teil.netz);
  } else haengeEin(new Mesh(muster.geometrie, stoffe.farbe));

  const bewegung = new Bewegung(art, MASSE[art], {
    traeger,
    gelenke: muster.gelenke,
    knochen,
    haube: () => {
      if (OHNE_HAUBE.has(art)) return null;
      muster.haube ??= baueHaube(muster.geometrie, MASSE[art], guete === 'hoch');
      const teil = mitKnochen(muster.haube, stoffe, [[0, 0, 0], [0, 0, 0]], h);
      skelette.push(teil.skelett);
      haengeEin(teil.netz);
      return { sichtbar: (ja) => { teil.netz.visible = ja; }, oben: teil.knochen[0]!, saum: teil.knochen[1]! };
    },
  });

  let weg = false;
  return {
    gruppe,
    masse: { b, t, h },
    zustand: (name) => { if (!weg) bewegung.zustand(name); },
    aktualisieren: (dt) => { if (!weg) bewegung.aktualisieren(dt); },
    entsorgen: () => {
      // Zweimal entsorgen nähme anderen Stücken derselben Art die Geometrie weg.
      if (weg) return;
      weg = true;
      for (const s of skelette) s.dispose();
      gibMuster(art, guete, muster);
      gibStoffe();
    },
  };
}
