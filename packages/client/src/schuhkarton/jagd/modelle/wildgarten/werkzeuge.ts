/**
 * Die drei Werkzeuge aus dem Wildgarten, wie sie herumliegen, an den Tafeln hängen und getragen werden: die Nuss für das Eichhörnchen, die Energiezelle für den Mäher und die
 * Kurbel für den Damm. Jedes liegt längs auf x, die Mitte im Ursprung, die flache Seite nach z, rund 1,3 m lang (modelle/werkzeug.ts).
 */
import { Matrix4 } from 'three';

import { FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { haselnuss } from './eichhorn';
import { energiezelle } from './maeher';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie }), EISEN = papp('#6f7f8a', 1.4);

/** Die Kurbel, wie sie auf der Welle steckt: Die Achse läuft längs z durch den Ursprung, der Arm geht nach +y, der Griff steht nach −z ab, zu dem hin, der dreht. */
export function kurbelform(k: Bastler): void {
  k.bei(lage(0, 0, -0.1, 0, R), () => k.drehkoerper([[0.075, 0], [0.15, 0], [0.16, 0.05], [0.15, 0.2], [0.075, 0.2]], 9, papp('#c8313c', 1.3), 0.4));
  const arm: P2[] = [[-0.09, -0.08], [0.09, -0.08], [0.065, 0.3], [0.09, 0.66], [-0.09, 0.66], [-0.065, 0.3]];
  k.bei(lage(0, 0, -0.02), () => k.platte(arm, 0.09, EISEN, EISEN, EISEN)); k.bei(lage(0, 0, 0.004), () => k.blatt(kreis(0.05, 6), { farbe: FARBE.tinte }));
  k.bei(lage(0, 0.58, -0.05, 0, -R), () => { k.drehkoerper([[0.05, 0], [0.05, 0.1]], 7, EISEN); k.drehkoerper([[0, 0.08], [0.08, 0.1], [0.105, 0.24], [0.08, 0.42], [0.1, 0.5], [0, 0.54]], 9, { farbe: '#4a9ac0', muster: 'dielen', linie: 1.3 }, 0.1); });
}
export function nussform(k: Bastler): void {
  k.bei(lage(0.06, 0, 0, 0, 0, -R + 0.35), () => haselnuss(k, 0.42, 11));
}
export const zellenform = (k: Bastler): void => k.bei(lage(0, 0, 0, 0, 0, -R), () => energiezelle(k, 1.32, 11));
/** Zum Hinlegen: der Arm längs auf x, der Griff zum Betrachter. */
export const kurbelflach = (k: Bastler): void => k.bei(lage(-0.42, -0.04, 0.02, Math.PI, 0, 0), () => k.bei(lage(0, 0, 0, 0, 0, R), () => { k.bei(lage(0, 0, 0), () => kurbelgross(k)); }));
function kurbelgross(k: Bastler): void { const g = 1.5; k.bei(new Matrix4().makeScale(g, g, g), () => kurbelform(k)); }
