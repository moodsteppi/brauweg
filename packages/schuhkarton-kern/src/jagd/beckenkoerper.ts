/**
 * Was im großen Aquarium fest steht und woran man sich stößt: die beiden Scheiben mit den Wasserhäuten darin, die Höhle im Riff, der Sims darüber und das Wrack. Nur Flächen, gebaut aus
 * den Maßen in aquarium.ts; ihre Reihe in FEST und das Schwimmen dazwischen stehen anderswo (arena.ts, tauchen.ts).
 *
 * Alles ist `spitz`: Im Wasser zieht sich niemand an einer Kante hinauf, man schwimmt darüber.
 */
import { BECKEN, RIFFHOEHLE, RIFFSIMS, STEGBRETT, WASSERHAUT, WRACK } from './aquarium.js';
import { SPACARIUM } from './terrarienraum.js';
import type { Flaeche, Punkt3 } from './typen.js';

const block = (id: string, x0: number, x1: number, z0: number, z1: number, unten: number, oben: number, mehr: Partial<Flaeche> = {}): Flaeche =>
  ({ id: `aquarium-${id}`, x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0, y: oben, dicke: oben - unten, spitz: true, ...mehr });
const { x0, x1, z0, z1, hoehe, glas } = BECKEN, { unten, oben } = WASSERHAUT, INNEN = z0 + glas;
const { mund, hoch, dach } = RIFFHOEHLE, WAND = 0.4;

export const BECKENKOERPER: readonly Flaeche[] = [
  // Die Nordscheibe, mit einem Loch auf dem Boden und einem auf Höhe der Tische. Unter dem oberen ist das Glas der Boden, auf dem man hindurchgeht.
  block('glas-a', x0, oben.x0, z0, INNEN, 0, hoehe), block('glas-b', oben.x0, oben.x1, z0, INNEN, 0, oben.y0), block('glas-c', oben.x0, oben.x1, z0, INNEN, oben.y1, hoehe),
  block('glas-d', oben.x1, unten.x0, z0, INNEN, 0, hoehe), block('glas-e', unten.x0, unten.x1, z0, INNEN, unten.y1, hoehe), block('glas-f', unten.x1, x1, z0, INNEN, 0, hoehe),
  block('glas-west', x0, x0 + glas, INNEN, z1, 0, hoehe),
  // Die Höhle, dicht an Glas und Südwand: eine Wand nach Norden, die nach Osten mit dem Mund darin, und das Dach.
  block('hoehle-nord', x0 + glas, RIFFHOEHLE.x1, RIFFHOEHLE.z0, RIFFHOEHLE.z0 + WAND, 0, dach), block('hoehle-sued', x0 + glas, RIFFHOEHLE.x1, RIFFHOEHLE.z1, z1, 0, dach),
  block('hoehle-ost-a', RIFFHOEHLE.x1 - WAND, RIFFHOEHLE.x1, RIFFHOEHLE.z0 + WAND, mund.z0, 0, dach), block('hoehle-ost-b', RIFFHOEHLE.x1 - WAND, RIFFHOEHLE.x1, mund.z1, RIFFHOEHLE.z1, 0, dach),
  block('hoehle-sturz', RIFFHOEHLE.x1 - WAND, RIFFHOEHLE.x1, mund.z0, mund.z1, mund.hoch, dach), block('hoehle-dach', x0 + glas, RIFFHOEHLE.x1 - WAND, RIFFHOEHLE.z0 + WAND, RIFFHOEHLE.z1, hoch, dach),
  // Darüber das Riff bis zum Sims, auf dem eine Kiste steht.
  block('sims', x0 + glas, RIFFSIMS.x1, RIFFSIMS.z0, z1, dach, RIFFSIMS.hoehe),
  { ...block('wrack', WRACK.x - WRACK.r, WRACK.x + WRACK.r, WRACK.z - WRACK.r, WRACK.z + WRACK.r, 0, WRACK.hoehe), rund: true },
];
/** Außen davor: das Brett vom Tisch zur oberen Wasserhaut. Es stößt an beide, dazwischen ist kein Spalt. */
export const STEG: Flaeche = { ...block('steg', STEGBRETT.x0, STEGBRETT.x1, STEGBRETT.z0, STEGBRETT.z1, STEGBRETT.hoehe - 0.2, STEGBRETT.hoehe), spitz: false };
/** Das Stück Weltall auf dem Futtertisch: ein Glasklotz, in den niemand hineinkommt. */
export const SPACARIUMGLAS: Flaeche = { ...block('spacarium', SPACARIUM.x0, SPACARIUM.x1, SPACARIUM.z0, SPACARIUM.z1, SPACARIUM.boden, SPACARIUM.hoehe), id: 'spacarium' };

/** In der Höhle. Dort sieht das Alien niemanden, solange die Hand nicht dicht davor ist; hineingreifen kann sie. */
export const inRiffhoehle = (p: Punkt3): boolean => p.x > RIFFHOEHLE.x0 && p.x < RIFFHOEHLE.x1 && p.z > RIFFHOEHLE.z0 && p.z < RIFFHOEHLE.z1 && p.y > -0.5 && p.y < hoch;
