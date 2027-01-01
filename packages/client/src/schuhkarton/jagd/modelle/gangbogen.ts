/** Der runde Bogen an beiden Enden vom Spinnentunnel zwischen Bad und Terrarienraum. Für alle, die daran bauen: die Wände (zimmer.ts), der Tunnel selbst (verbindung.ts) und die Kamera. */
import { VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';

import type { Anstrich, Bastler, P2 } from '../../modelle/stil-haus';

const V = VERBINDUNG;
/** So hoch über dem Boden fängt er an, rund zu werden: dort, wo für das Alien alles abgeschnitten ist (`SCHNITT`). Darüber ist er ein halber Kreis. Tiefer als der Kern es weiß ist er damit nur dicht an den Wänden, wo niemand mit dem Kopf hinkommt. */
export const KAEMPFER = 0.9;
/** Der Bogen über einer Öffnung von `a` bis `b`, von rechts nach links, Höhen ab ihrem Boden. */
export const bogenlinie = (a: number, b: number, teile = 12, ab = 0, bis = 1): P2[] =>
  Array.from({ length: teile + 1 }, (_, i): P2 => { const w = (ab + ((bis - ab) * i) / teile) * Math.PI; return [(a + b) / 2 + ((b - a) / 2) * Math.cos(w), KAEMPFER + (V.hoch - KAEMPFER) * Math.sin(w)]; });
/** Die beiden Ecken darüber: Die Wand ist rechteckig offen, sie machen sie rund. */
export function zwickel(k: Bastler, a: number, b: number, tapete: Anstrich): void {
  k.blatt([...bogenlinie(a, b, 7, 0, 0.5), [b, V.hoch]], tapete);
  k.blatt([...bogenlinie(a, b, 7, 0.5, 1), [a, V.hoch]], tapete);
}
