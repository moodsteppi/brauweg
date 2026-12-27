/** Maße und Zuschnitte, die Haus, Möbel, Dinge und Tisch teilen. Hier steht keine Spielregel: Was Regel ist, kommt aus jagd/arena.ts. */
import { INNEN, TIEFE, WAND, type Fleck } from '@brauweg/schuhkarton-kern/jagd/arena';

import { FARBE, type Anstrich, type P2 } from '../../modelle/stil-haus';

export interface Kanten { x0: number; x1: number; z0: number; z1: number }
/** Das Haus steht auf einem hohlen Podest aus Pappe; darin liegen die Kriechgänge. So weit ragt es über das Haus hinaus: der Garten. */
export const PODEST: Kanten = { x0: INNEN.x0 - 4, x1: INNEN.x1 + 5.2, z0: INNEN.z0 - 4.6, z1: INNEN.z1 + 1.4 };
/** So tief liegt die Tischplatte unter dem Fußboden. */
export const TISCHTIEFE = TIEFE + 0.25;
/** So hoch bleiben die Wände für das Alien stehen. Katzenklappe, Gitter und Mauseloch enden genau hier. */
export const SCHNITT = 0.9;
/** Oberkante der Türen. Darüber geht die Wand weiter; dort kommt niemand hin. */
export const STURZ = 2.5;
export const HALB = WAND.dicke / 2;

export const LEISTE: Anstrich = { farbe: FARBE.creme, muster: 'stift' };
export const HOLZ: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1.1 };
/** Was in den Lachen schwimmt und was davon an den Schuhen klebt; die Stelle ist `farbe` aus dem Kern, 0 ist ein Abdruck im Schnee. */
export const SPURFARBEN = ['#8fb0c4', '#c8432f', '#2f6f9e', '#fffdf4'] as const;

export type Zufall = () => number;
export const kreis = (r: number, ecken: number): P2[] => Array.from({ length: ecken }, (_, i): P2 => [Math.cos((i / ecken) * 2 * Math.PI) * r, Math.sin((i / ecken) * 2 * Math.PI) * r]);
export const kasten = (b: number, h: number): P2[] => [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];
/** Umriss einer Bodenfläche in der Zeichenebene von `amBoden`, die nach hinten zählt. */
export const alsUmriss = (f: Kanten): P2[] => [[f.x0, -f.z1], [f.x1, -f.z1], [f.x1, -f.z0], [f.x0, -f.z0]];
/** Ein verlaufener Fleck um seine Mitte. Er bleibt innerhalb der Ellipse aus dem Kern: Wo keine Farbe liegt, darf keine kleben bleiben, und umgekehrt nur knapp. */
export const klecks = (f: Fleck, anteil: number, ecken: number, z: Zufall, zacken = 0.1): P2[] =>
  Array.from({ length: ecken }, (_, i): P2 => { const w = (i / ecken) * 2 * Math.PI, r = anteil * (1 - z() * zacken); return [Math.cos(w) * f.rx * r, Math.sin(w) * f.rz * r]; });
