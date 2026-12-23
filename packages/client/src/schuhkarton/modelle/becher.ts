/**
 * Der Becher, mit dem das Alien auf dem Tisch fängt: umgestülpt, durchsichtig wie das Glas über einer Spinne.
 * So sieht jeder, wer darunter sitzt. Ursprung in der Mitte des Rands, der auf dem Tisch aufsetzt.
 */
import { BackSide, Color, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector2 } from 'three';

import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { FARBE } from '../farben';
import type { Bauart, Modell } from './schnittstellen';

/** Halbmesser am Rand und Höhe in Hausmetern: Eine Figur (1,7) passt aufrecht hinein. */
const RAND = 0.72, BODEN = 0.56, HOEHE = 2.1;

export function baueBecher({ guete }: Bauart): Modell {
  const ecken = guete === 'hoch' ? 28 : 16, gruppe = new Group();
  gruppe.name = 'becher';
  const p = (...orte: [r: number, y: number][]): Vector2[] => orte.map(([r, y]) => new Vector2(r, y));
  const wand = new LatheGeometry(p([RAND, 0], [BODEN, HOEHE - 0.08], [BODEN - 0.08, HOEHE], [0, HOEHE]), ecken);
  // Rand und zwei Streifen sind undurchsichtig: An ihnen erkennt man auch von oben, wo der Becher steht.
  const ring = (y: number, h: number, r: number): LatheGeometry => new LatheGeometry(p([r, y], [r + 0.05, y + 0.02], [r + 0.05 - h * 0.08, y + h], [r - h * 0.08, y + h + 0.01]), ecken);
  const einzeln = [ring(0, 0.16, RAND), ring(1.2, 0.1, RAND - 0.09), ring(1.42, 0.1, RAND - 0.11)], ringe = mergeGeometries(einzeln);
  for (const g of einzeln) g.dispose();
  const huelle = new LatheGeometry(p([RAND + 0.1, -0.02], [RAND + 0.1, 0.2], [BODEN + 0.04, HOEHE - 0.06], [BODEN - 0.05, HOEHE + 0.045], [0, HOEHE + 0.045]), ecken);
  const glas = new MeshLambertMaterial({ color: FARBE.creme, transparent: true, opacity: 0.38, side: DoubleSide, depthWrite: false });
  const farbe = new MeshLambertMaterial({ color: FARBE.terrakotta, side: DoubleSide, emissive: new Color(FARBE.terrakotta), emissiveIntensity: 0.18 });
  const linie = new MeshBasicMaterial({ color: FARBE.tinte, side: BackSide, transparent: true, opacity: 0.3, depthWrite: false });
  const koerper = new Mesh(wand, glas), umriss = new Mesh(huelle, linie);
  koerper.renderOrder = 3;
  umriss.renderOrder = 2;
  const streifen = new Mesh(ringe, farbe);
  streifen.castShadow = true;
  gruppe.add(umriss, koerper, streifen);
  return {
    gruppe,
    aktualisieren: () => undefined,
    entsorgen: () => {
      for (const g of [wand, huelle, ringe]) g.dispose();
      for (const m of [glas, farbe, linie]) m.dispose();
    },
  };
}
