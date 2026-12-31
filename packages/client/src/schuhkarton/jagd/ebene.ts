/**
 * Oben im Haus, unten im Tunnel oder in den Rohren: Von einer Ebene sieht man nicht auf die andere. Für die Regeln liegen die Rohre tief unter dem Haus
 * (rohre.ts im Kern), im Bild aber genau da, wo sie wirklich sind, in Mauern und Möbeln, ihr Boden auf Höhe der Dielen. So bleibt man beim Hineinlaufen auf
 * derselben Höhe, und die Kamera springt nicht. Tropfstadt (stadt.ts im Kern) hängt genauso unter dem Loch in der Wannenfront: Der Torplatz liegt auf Höhe der Fliesen, alles andere darunter.
 *
 * Und die Garage liegt tiefer als das Haus. Auch das gibt es nur im Bild: Für die Regeln ist ihr Boden wie überall 0. Was aus dem Kern kommt und eine Höhe hat, geht
 * deshalb hier hindurch, ehe es gezeichnet wird, ehe die Kamera darauf zielt und ehe der Finger darauf trifft; zurück muss nie etwas, denn wohin jemand will, sagt
 * das Gerät dem Kern ohne Höhe. Das Haus selbst baut sie in den Maßen des Kerns und rückt sie als Ganzes hinunter (haus.ts).
 */
import { AUSSENWAND, GARAGE, GARAGENTIEFE, GARAGENTOR, GARAGENTREPPE, INNEN, treppenhoehe } from '@brauweg/schuhkarton-kern/jagd/grund';
import { imRohr, ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { imStadt, STADTEBENE, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

export type Ebene = 'oben' | 'tunnel' | 'rohr' | 'stadt';
export const ebeneVon = (y: number): Ebene => (imStadt(y) ? 'stadt' : imRohr(y) ? 'rohr' : untenDrin(y) ? 'tunnel' : 'oben');

const zwischen = (w: number): number => Math.max(0, Math.min(1, w));
/**
 * Um so viel liegt das Bild hier unter den Regeln. In der Mauer zur Küche geht es schräg hinab, da fallen Bretterloch und Rutsche ab; in der Tür des Alien nicht: Dort
 * beginnt gleich dahinter das Podest, und das ist im Kern gerade so hoch, dass es im Bild auf Höhe der Küche liegt.
 */
export function tiefe({ x, z }: Punkt): number {
  if (z <= INNEN.z1 || x < GARAGE.x0 - AUSSENWAND || x > GARAGE.x1 + AUSSENWAND) return 0;
  if (x > GARAGENTOR.von && x < GARAGENTOR.bis) return z < GARAGE.z0 ? 0 : GARAGENTIEFE;
  return GARAGENTIEFE * zwischen((z - INNEN.z1) / (GARAGE.z0 - INNEN.z1));
}
/** Die Leitung bleibt auf Höhe der Küche; erst das letzte Stück zur Öffnung in der Garage fällt ab. Darin läuft niemand, wer so weit kommt, ist schon auf dem Weg hinaus. */
export const ABFALL = 46.75;
export const rohrtiefe = ({ z }: Punkt): number => GARAGENTIEFE * zwischen((z - ABFALL) / (GARAGE.z0 - ABFALL));
/** So hoch steht im Bild, wer für die Regeln hier steht. */
export const bildhoehe = (p: Punkt3): number => (imStadt(p.y) ? p.y - STADTEBENE - TORHOEHE : imRohr(p.y) ? p.y - ROHREBENE - rohrtiefe(p) : p.y - tiefe(p));
export const insBild = <P extends Punkt3>(p: P): P => ({ ...p, y: bildhoehe(p) });
/** So hoch ist im Bild der bloße Boden: überall 0, in der Garage tiefer, auf ihrer Treppe dazwischen. Darauf läuft das Alien. */
export const bodenhoehe = (p: Punkt): number => treppenhoehe(p) - tiefe(p);

const zahl = (w: number): string => w.toFixed(4);
/** Dasselbe für ein Programm auf der Grafikkarte, dessen Netz sich über mehrere Räume legt: `boden(xz)`. Die Stufen sind dort eine Schräge. */
export const BODEN_GLSL = /* glsl */ `
      float boden(vec2 p) {
        if (p.y <= ${zahl(INNEN.z1)} || p.x < ${zahl(GARAGE.x0 - AUSSENWAND)} || p.x > ${zahl(GARAGE.x1 + AUSSENWAND)}) return 0.0;
        bool treppe = p.x > ${zahl(GARAGENTOR.von)} && p.x < ${zahl(GARAGENTOR.bis)};
        return -${zahl(GARAGENTIEFE)} * (treppe ? clamp((p.y - ${zahl(GARAGE.z0 + GARAGENTREPPE.podest)}) / ${zahl(GARAGENTREPPE.stufen * GARAGENTREPPE.tritt)}, 0.0, 1.0) : clamp((p.y - ${zahl(INNEN.z1)}) / ${zahl(GARAGE.z0 - INNEN.z1)}, 0.0, 1.0));
      }`;
