/** Die Schilder an den Ausgängen: das mit dem laufenden Männchen, im Haus in der Farbe des Ausgangs und grün über jedem Gartentor, und das gelbe mit dem Fragezeichen. */
import { Matrix4 } from 'three';

import type { WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, lage, type Bastler, type P2 } from '../../modelle/stil-haus';
import { werkzeugform } from './werkzeug';

/** Von beiden Seiten zu lesen. Groß, denn man sucht es quer durchs Haus. */
export function fluchtmann(k: Bastler, x: number, y: number, z: number, dreh: number, g = 1.5, farbe: string = FARBE.laub): void {
  k.bei(lage(x, y, z, dreh), () => {
    k.quader(1.3 * g, 0.62 * g, 0.06, { farbe, muster: 'stift', linie: 1.3, licht: [0.25, 0.3] });
    const zug = (punkte: P2[], breite: number): void => k.zug(punkte.map(([a, b]): P2 => [a * g, b * g]), FARBE.creme, breite);
    for (const s of [1, -1]) k.bei(lage(0, 0.31 * g, s * 0.036, s > 0 ? 0 : Math.PI), () => {
      k.bogen(-0.2 * g, 0.17 * g, 0.06 * g, FARBE.creme, 6, 0, 7, 8);
      zug([[-0.24, 0.08], [-0.3, -0.06], [-0.42, -0.2]], 6);
      zug([[-0.3, -0.06], [-0.16, -0.1], [-0.14, -0.22]], 6);
      zug([[-0.4, 0.02], [-0.24, 0.06], [-0.1, -0.01]], 6);
      zug([[0.06, 0], [0.42, 0]], 7);
      zug([[0.28, 0.13], [0.44, 0], [0.28, -0.13]], 7);
    });
  });
}

/** Hier könnte es hinausgehen: Es war noch niemand da, um nachzusehen. So groß wie das andere, denn es wird dagegen getauscht. */
export function fragezeichen(k: Bastler, x: number, y: number, z: number, dreh: number, g = 1.5): void {
  k.bei(lage(x, y, z, dreh), () => {
    k.quader(0.86 * g, 0.62 * g, 0.06, { farbe: FARBE.senf, muster: 'stift', linie: 1.3, licht: [0.25, 0.3] });
    for (const s of [1, -1]) k.bei(lage(0, 0.31 * g, s * 0.036, s > 0 ? 0 : Math.PI), () => {
      k.zug(([[-0.12, 0.09], [-0.08, 0.18], [0.02, 0.21], [0.12, 0.16], [0.12, 0.06], [0.01, -0.02], [0.01, -0.09]] as P2[]).map(([a, b]): P2 => [a * g, b * g]), FARBE.tinte, 9);
      k.zug([[0.01 * g, -0.18 * g], [0.01 * g, -0.2 * g]], FARBE.tinte, 11);
    });
  });
}
/** Der farbige Rand um die Tafel mit dem Werkzeug. */
export function tafelrahmen(k: Bastler, x: number, y: number, z: number, dreh: number, farbe: string): void {
  k.bei(lage(x, y, z, dreh), () => k.bei(lage(0, -0.6, -0.055), () => k.quader(1.54, 1.2, 0.04, { farbe, muster: 'stift', linie: 1.3, licht: [0.25, 0.3] })));
}
/** Daneben hängt, was man dafür braucht. (x, y) ist die Mitte der Tafel. */
export function werkzeugtafel(k: Bastler, art: WerkzeugArt, x: number, y: number, z: number, dreh: number): void {
  k.bei(lage(x, y, z, dreh), () => {
    k.bei(lage(0, -0.46, -0.02), () => k.quader(1.24, 0.92, 0.05, { farbe: FARBE.creme, muster: 'papier', linie: 1.4 }));
    k.bei(lage(0, 0, 0.08, 0, 0, 0.42).multiply(new Matrix4().makeScale(0.76, 0.76, 0.4)), () => werkzeugform(k, art));
  });
}
