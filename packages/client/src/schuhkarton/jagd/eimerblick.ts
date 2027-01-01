/** Wohin die Kamera schaut, wenn jemand oben neben dem großen Farbeimer steht: hinaus und steil hinab, damit man sieht, wen er gleich trifft. */
import { aufEimerbrett, EIMERKNALL, EIMERROHR } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Blickziel } from './kamera';

/** Hinaus geht es nach Osten, in die Garage hinein. Weit genug vor dem Brett, dass sich die Richtung kaum ändert, während man darauf herumläuft. */
const HINAB: Blickziel = { x: EIMERKNALL.x + 9, z: EIMERKNALL.z, steiler: 0.34 };
/** Schon wer das letzte Stück im Rohr klettert, schaut hinaus: Sonst schwenkte das Bild erst, wenn er oben steht. Wer selbst dreht, hat Vorrang (kamera.ts). */
export const eimerblick = (f: Punkt3): Blickziel | null => (aufEimerbrett(f) || (f.y > EIMERROHR.knick + 0.8 && Math.abs(f.x - EIMERROHR.x) < 0.2 && Math.abs(f.z - EIMERROHR.z) < 0.2) ? HINAB : null);
