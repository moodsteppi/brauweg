/**
 * Oben im Haus, unten im Tunnel oder in den Rohren: Von einer Ebene sieht man nicht auf die andere. Für die Regeln liegen die Rohre tief unter dem Haus
 * (rohre.ts im Kern), im Bild aber genau da, wo sie wirklich sind, in Mauern und Möbeln, ihr Boden auf Höhe der Dielen. So bleibt man beim Hineinlaufen auf
 * derselben Höhe, und die Kamera springt nicht. Tropfstadt (stadt.ts im Kern) liegt im Bild wirklich da, wo sie hingehört, im Hohlraum unter der Wanne: Der Torplatz ist auf Höhe
 * der Fliesen, alles andere darunter. Von dort nach hier läuft man in einem Zug, und beides steht gleichzeitig im Bild.
 *
 * Und die Garage liegt tiefer als das Haus. Auch das gibt es nur im Bild: Für die Regeln ist ihr Boden wie überall 0. Was aus dem Kern kommt und eine Höhe hat, geht
 * deshalb hier hindurch, ehe es gezeichnet wird, ehe die Kamera darauf zielt und ehe der Finger darauf trifft; zurück muss nie etwas, denn wohin jemand will, sagt
 * das Gerät dem Kern ohne Höhe. Das Haus selbst baut sie in ihrem Bauplan und stellt sie als Ganzes an ihren Platz (modelle/garagenlage.ts).
 *
 * Genauso hat der Fluss im Wildgarten nur im Bild ein Bett (wildgarten/fluss.ts): Wer darin watet, steht tiefer; auf Stein, Steg und Stamm nicht.
 */
import { AUSSENWAND, GARAGE, GARAGENTIEFE, GARAGENTOR, GARAGENTREPPE, drinnen, INNEN, treppenhoehe, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import { torhub } from '@brauweg/schuhkarton-kern/jagd/ritt';
import { imRohr, ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { imStadt, STADTHUB } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { flusstiefe, TRITTHOCH } from './modelle/wildgarten/fluss';

export type Ebene = 'oben' | 'tunnel' | 'rohr' | 'stadt';
export const ebeneVon = (y: number): Ebene => (imStadt(y) ? 'stadt' : imRohr(y) ? 'rohr' : untenDrin(y) ? 'tunnel' : 'oben');

const zwischen = (w: number): number => Math.max(0, Math.min(1, w));
/** Gehört dieses Stück zur Garage, samt der Mauer zur Küche und ihren eigenen Wänden? */
const beiDerGarage = ({ x, z }: Punkt): boolean => x > INNEN.x1 && x <= GARAGE.x1 + AUSSENWAND && z >= GARAGE.z0 - AUSSENWAND && z <= GARAGE.z1 + AUSSENWAND;
/**
 * Um so viel liegt das Bild hier unter den Regeln. In der Mauer zur Küche geht es schräg hinab, da fallen Bretterloch und Rutsche ab; in der Tür des Alien nicht: Dort
 * beginnt gleich dahinter das Podest, und das ist im Kern gerade so hoch, dass es im Bild auf Höhe der Küche liegt.
 */
export function tiefe(p: Punkt): number {
  if (!beiDerGarage(p)) return p.x < INNEN.x1 && p.z > INNEN.z1 ? flusstiefe(p) : 0;
  if (p.z > GARAGENTOR.von && p.z < GARAGENTOR.bis) return p.x < GARAGE.x0 ? 0 : GARAGENTIEFE;
  return GARAGENTIEFE * zwischen((p.x - INNEN.x1) / (GARAGE.x0 - INNEN.x1));
}
/** Die Leitung bleibt auf Höhe der Küche; erst das letzte Stück zur Öffnung in der Garage fällt ab. Darin läuft niemand, wer so weit kommt, ist schon auf dem Weg hinaus. */
export const ABFALL = 68.75;
export const rohrtiefe = (p: Punkt): number => (p.z > GARAGE.z0 ? GARAGENTIEFE * zwischen((p.x - ABFALL) / (GARAGE.x0 - ABFALL)) : 0);
/**
 * Wer durch das Loch im Rolltor hinausfliegt, käme gleich hinter der Mauer um die Tiefe der Garage höher heraus. Statt dieser Stufe gleitet er im Bild ein Stück flacher:
 * Auf `weit` Metern verliert sich der Unterschied, und je tiefer er fliegt, desto früher. Unter `ab` ist nichts mehr davon da, dort liegt die Wiese für alle gleich.
 */
const HINAUSFLUG = { weit: 16, ab: 3.2, ganz: 5.6 } as const;
function hinausflug({ x, y, z }: Punkt3): number {
  if (y <= HINAUSFLUG.ab || (z <= UMRISS.z1 && x > INNEN.x0 && x < INNEN.x1) || drinnen({ x, z })) return 0;
  const dx = Math.max(0, GARAGE.x0 - x, x - GARAGE.x1 - AUSSENWAND), dz = Math.max(0, GARAGE.z0 - AUSSENWAND - z, z - GARAGE.z1 - AUSSENWAND);
  // In den Mauern gilt schon `tiefe`.
  return dx === 0 && dz === 0 ? 0 : GARAGENTIEFE * zwischen(1 - Math.hypot(dx, dz) / HINAUSFLUG.weit) * zwischen((y - HINAUSFLUG.ab) / (HINAUSFLUG.ganz - HINAUSFLUG.ab));
}
/** Im Flussbett steht nur tiefer, wer wirklich darin watet: Ab der Höhe der Trittsteine zählt es nicht mehr, dazwischen gleitet es, damit ein Sprung hinein keine Stufe hat. An der Garage ist kein Wasser. */
const watet = (p: Punkt3): number => (beiDerGarage(p) ? 1 : Math.max(0, 1 - Math.max(0, p.y) / TRITTHOCH));
/** So hoch steht im Bild, wer für die Regeln hier steht. */
export const bildhoehe = (p: Punkt3): number => (imStadt(p.y) ? p.y - STADTHUB : imRohr(p.y) ? p.y - ROHREBENE - rohrtiefe(p) : p.y - tiefe(p) * watet(p) - hinausflug(p));
export const insBild = <P extends Punkt3>(p: P): P => ({ ...p, y: bildhoehe(p) });
/**
 * Dieselbe Stelle, ihre Höhe aber auf der Ebene gezählt, auf der `wie` liegt. Auf der Schwelle von Tropfstadt springt die Zahl um vierzig Meter, im Bild rührt sich nichts:
 * Wer zwischen zwei Takten gleitet oder den Abstand zweier Orte misst, fragt deshalb zuerst hier.
 */
export const hoeheWie = (y: number, wie: number): number => (imStadt(wie) === imStadt(y) ? y : imStadt(wie) ? y + STADTHUB : y - STADTHUB);
/**
 * Wer durch die Tür des Alien reitet, dem springt die Zahl für die Höhe auf der Schwelle um die Tiefe der Garage, im Bild rührt sich nichts (`tiefe` oben). Wer zwischen zwei Takten gleitet, zählt deshalb beide Enden so, als lägen
 * sie schon auf der Seite, auf der er gerade ist.
 */
export const hoeheHier = (p: Punkt3, hier: Punkt): number => p.y + torhub(p, hier);
export const gleite = (a: Punkt3, b: Punkt3, t: number): Punkt3 => { const o = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, y = hoeheHier(a, o); return { ...o, y: y + (hoeheHier(b, o) - y) * t }; };
/** So hoch ist im Bild der bloße Boden: überall 0, in der Garage tiefer, auf ihrer Treppe dazwischen. Darauf läuft das Alien. */
export const bodenhoehe = (p: Punkt): number => treppenhoehe(p) - tiefe(p);

const zahl = (w: number): string => w.toFixed(4);
/** Dasselbe für ein Programm auf der Grafikkarte, dessen Netz sich über mehrere Räume legt: `boden(xz)`. Die Stufen sind dort eine Schräge. */
export const BODEN_GLSL = /* glsl */ `
      float boden(vec2 p) {
        if (p.x <= ${zahl(INNEN.x1)} || p.x > ${zahl(GARAGE.x1 + AUSSENWAND)} || p.y < ${zahl(GARAGE.z0 - AUSSENWAND)} || p.y > ${zahl(GARAGE.z1 + AUSSENWAND)}) return 0.0;
        bool treppe = p.y > ${zahl(GARAGENTOR.von)} && p.y < ${zahl(GARAGENTOR.bis)};
        return -${zahl(GARAGENTIEFE)} * (treppe ? clamp((p.x - ${zahl(GARAGE.x0 + GARAGENTREPPE.podest)}) / ${zahl(GARAGENTREPPE.stufen * GARAGENTREPPE.tritt)}, 0.0, 1.0) : clamp((p.x - ${zahl(INNEN.x1)}) / ${zahl(GARAGE.x0 - INNEN.x1)}, 0.0, 1.0));
      }`;
