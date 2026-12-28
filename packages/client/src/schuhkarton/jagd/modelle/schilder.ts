/** Das grüne Fluchtschild: ein Männchen, das läuft. Es hängt über jedem Ausgang des Hauses und über jedem Gartentor. */
import { FARBE, lage, type Bastler, type P2 } from '../../modelle/stil-haus';

/** Von beiden Seiten zu lesen. Groß, denn man sucht es quer durchs Haus. */
export function fluchtmann(k: Bastler, x: number, y: number, z: number, dreh: number, g = 1.5): void {
  k.bei(lage(x, y, z, dreh), () => {
    k.quader(1.3 * g, 0.62 * g, 0.06, { farbe: FARBE.laub, muster: 'stift', linie: 1.3, licht: [0.25, 0.3] });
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
