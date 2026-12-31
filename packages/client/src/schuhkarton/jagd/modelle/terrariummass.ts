/** Maße am Glaskasten der Kreatur und in ihrer Höhle, in Metern im Haus, nach denen sich mehrere richten: die Modelle (terrarium.ts, biosphaere.ts), die Kreatur darin (kreaturfuehrung.ts) und die drei Aufgaben (werkfeld/lage.ts). Kein three.js. */
import { TERRARIUM } from '@brauweg/schuhkarton-kern/jagd/arena';
import { HOEHLE, VERSATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

const JE: Readonly<Record<string, number>> = { x: VERSATZ.x, x0: VERSATZ.x, x1: VERSATZ.x, z: VERSATZ.z, z0: VERSATZ.z, z1: VERSATZ.z };
/** Orte im Haus, zurückgerechnet in das eigene Maß des großen Terrariums (VERSATZ im Regelkern). Darin sind seine Modelle gezeichnet; erst ihre Gruppe rückt sie ins Zimmer. */
export function eigenmass<T>(was: T): T {
  if (Array.isArray(was)) return was.map(eigenmass) as T;
  if (typeof was !== 'object' || was === null) return was;
  return Object.fromEntries(Object.entries(was).map(([name, wert]: [string, unknown]) => [name, typeof wert === 'number' ? wert - (JE[name] ?? 0) : eigenmass(wert)])) as T;
}

const { x: X, y: FUSS_Y, z: Z, t: T, h: H } = TERRARIUM;
/** Darauf steht der Glaskasten: der Boden im Schacht. */
export const FUSS = FUSS_Y;
/** So viele Meter misst eine Einheit der Aufgaben. */
const MASS = 0.0064;
/** Mitte und Halbmesser des Lochs in der Scheibe: Genau dort liegt die Linie der ersten Aufgabe. */
export const LOCH = { x: X, y: FUSS + 1.3, rx: KNACK.schnitt.radius.x * MASS, ry: KNACK.schnitt.radius.y * MASS, mass: MASS } as const;
/** Die Scheibe, hinter der sie wohnt, und die Oberkante des Deckels. */
export const SCHEIBE_Z = Z + T / 2, DECKEL_Y = FUSS + H;
/** Die Schale mit der Glöckchenkugel, die auf dem Deckel steht: Boden und Halbmesser. */
export const SCHALE = { x: X - 1.1, y: DECKEL_Y, z: Z, r: 0.78 } as const;
/** Der Ast, an dem sie gern kopfüber hängt: hier. */
export const ASTPLATZ = { x: X + 0.62, y: FUSS + 1.86, z: Z - 0.1 } as const;
/** Die Mulde im Moos, in der sie schläft. */
export const NEST = { x: X + 0.75, y: FUSS + 0.42, z: Z + 0.05 } as const;
/** In der Höhle, hinten rechts, tropft es von der Decke: alle `takt` Sekunden, und nach diesem Anteil davon schlägt der Tropfen auf. */
export const TROPFEN = { takt: 2.8, trifft: 0.82 } as const;
export const TROPFSTELLE = { x: HOEHLE.x1 - 0.9, z: HOEHLE.z0 + 1.7 } as const;
