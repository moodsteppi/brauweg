/**
 * Gleich hinter der Öffnung der Garage geht das Rohr auch nach oben (FARBWEG im Kern). Von innen, wo man alles aufgeschnitten sieht (rohrbau.ts), steht dort ein Kragen im Blech,
 * dahinter ein Stück Schacht mit Sprossen und ein Pfeil: Wer dagegenläuft, klettert hinauf. Er steht am Rand der Kreuzung, damit der gewohnte Weg frei bleibt.
 */
import { Group } from 'three';

import { EIMERROHR_MASS as EIMERROHR } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { ortImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Guete } from '../../modelle/schnittstellen';
import { Bastler, FARBE, lage, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { eimerton } from './eimerfarben';
import { mantel } from './fliegerecke';
import { ROHRFARBE } from './formen';
import { AUS_DEM_PLAN } from './garagenlage';

export interface Aufstiegmodell { gruppe: Group; /** Hier steht die Kamera. */ stelle(kamera: Punkt): void; entsorgen(): void }
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
/** Der Schacht hinter der Rückwand: halb rund, so weit wie das Rohr draußen. Er ragt so weit (m) über den Schnitt, dass man ihn von weitem sieht und nichts dahinter verdeckt. Gebaut wird im Plan der Garage (garagenlage.ts). */
const SCHACHT = { r: EIMERROHR.radius, z: 45.86, hoch: 2.35, unten: 0.12 } as const;
/** Steht die Kamera dahinter, verdeckte er die Figur: Dann ragt er nur noch so weit (Anteil) heraus. Zwischen diesen beiden Stellen (z) sinkt er. */
const GESENKT = { rest: 0.42, ab: 46.6, bis: 45 } as const;

export function baueAufstieg(guete: Guete): Aufstiegmodell {
  const k = new Bastler(), gruppe = new Group(), { r, hoch, unten } = SCHACHT;
  gruppe.name = 'rohraufstieg';
  gruppe.applyMatrix4(AUS_DEM_PLAN);
  k.bei(lage(EIMERROHR.x, 0, SCHACHT.z), () => {
    // Eine halbe Röhre, zum Rohr hin offen.
    k.bei(lage(0, 0, 0, Math.PI), () => k.stueck(() => { mantel(k, unten, hoch - 0.2, Math.PI / 2, papp(ROHRFARBE)); mantel(k, hoch - 0.2, hoch, Math.PI / 2, papp('#5cc9ba'), 0.14); }));
    for (const s of [-1, 1]) k.schlauch([[s * (r + 0.05), unten, 0.02], [s * (r + 0.05), hoch, 0.02]], 0.06, 6, papp('#5cc9ba', 1));
    for (let y = 0.42; y < hoch - 0.1; y += 0.42) k.schlauch([[-r * 0.62, y, -r * 0.62], [r * 0.62, y, -r * 0.62]], 0.045, 6, papp('#a9b3bd', 1.1));
    // Der Pfeil hinauf, auf einem Schild, und darunter ein Klecks: Dort oben steht Farbe.
    k.bei(lage(0, hoch - 0.72, -r * 0.42), () => {
      const pfeil: P2[] = [[-0.13, -0.42], [0.13, -0.42], [0.13, 0.04], [0.34, 0.04], [0, 0.46], [-0.34, 0.04], [-0.13, 0.04]];
      k.platte(pfeil, 0.05, papp(FARBE.creme, 1.6), papp(FARBE.creme), papp(FARBE.creme));
    });
    for (const [i, [x, y, g]] of ([[-0.36, 1.02, 0.1], [0.38, 1.3, 0.08], [0.3, 0.86, 0.12]] as const).entries()) k.bei(lage(x, y, -Math.sqrt(r * r - x * x) + 0.05), () => k.kugel(g, 8, papp(eimerton(i + 1), 0.9), g * 1.2));
  });
  const fertig = k.fertig(gruppe, guete, 0.8);
  return { gruppe, stelle(kamera) { gruppe.scale.y = GESENKT.rest + (1 - GESENKT.rest) * Math.max(0, Math.min(1, (ortImPlan(kamera).z - GESENKT.bis) / (GESENKT.ab - GESENKT.bis))); }, entsorgen() { fertig.entsorgen(); } };
}
