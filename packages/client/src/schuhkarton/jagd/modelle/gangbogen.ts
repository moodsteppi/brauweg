/** Der runde Bogen an beiden Enden vom Spinnentunnel zwischen Bad und Garage, und wie hoch dieser im Bild ist. Für alle, die daran bauen: die Wände (zimmer.ts), die Fassaden, der Tunnel selbst (verbindung.ts) und die Kamera. */
import { Matrix4, Vector3 } from 'three';

import { GARAGENTIEFE, inVerbindung, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Anstrich, Bastler, P2 } from '../../modelle/stil-haus';
import { TUNNELKNICK, tunneltiefe } from '../ebene';

const V = VERBINDUNG;
/** So hoch über dem Boden fängt er an, rund zu werden: dort, wo für das Alien alles abgeschnitten ist (`SCHNITT`). Darüber ist er ein halber Kreis. Tiefer als der Kern es weiß ist er damit nur dicht an den Wänden, wo niemand mit dem Kopf hinkommt. */
export const KAEMPFER = 0.9;
/** Höhe des Bodens im Bild, und die der Decke in der Mitte: erst eben, hinter dem Knick fällt beides zugleich. */
export const gangboden = (x: number): number => -tunneltiefe(x);
export const gangdecke = (x: number): number => V.hoch + gangboden(x);
const kippung = new Matrix4(), stelle = new Vector3();
/** Was hinter dem Knick am Boden liegt, liegt schräg wie er; sonst steckte die eine Hälfte darin, und die andere schwebte. `ganz`: Null, wo es hoch darüber hängt. Ändert `m`, überall sonst lässt es sie in Ruhe. */
export function anRampe(m: Matrix4, p: Punkt, ganz = 1): Matrix4 {
  if (ganz <= 0 || p.x < TUNNELKNICK || !inVerbindung(p)) return m;
  stelle.setFromMatrixPosition(m);
  return m.premultiply(kippung.makeRotationZ(-Math.atan2(GARAGENTIEFE, V.x1 - TUNNELKNICK) * ganz)).setPosition(stelle);
}
/** Der Bogen über einer Öffnung von `a` bis `b`, von rechts nach links, Höhen ab ihrem Boden. */
export const bogenlinie = (a: number, b: number, teile = 12, ab = 0, bis = 1): P2[] =>
  Array.from({ length: teile + 1 }, (_, i): P2 => { const w = (ab + ((bis - ab) * i) / teile) * Math.PI; return [(a + b) / 2 + ((b - a) / 2) * Math.cos(w), KAEMPFER + (V.hoch - KAEMPFER) * Math.sin(w)]; });
/** Die beiden Ecken darüber: Die Wand ist rechteckig offen, sie machen sie rund. */
export function zwickel(k: Bastler, a: number, b: number, tapete: Anstrich): void {
  k.blatt([...bogenlinie(a, b, 7, 0, 0.5), [b, V.hoch]], tapete);
  k.blatt([...bogenlinie(a, b, 7, 0.5, 1), [a, V.hoch]], tapete);
}
