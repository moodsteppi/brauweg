/**
 * Wie das Papierflugzeug samt seinem Piloten in der Luft liegt: In der Kurve legt es sich auf die Seite, die Nase zeigt dorthin, wohin es sinkt oder steigt. Gerechnet aus
 * dem Weg, den man sieht, damit es für einen selbst und für alle anderen gleich aussieht; deren Stick kennt das Gerät nicht.
 */
import type { Group } from 'three';

import { FLUG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { kurz } from '../kamera';

/** Ganz im Kreis liegt es so schräg (Bogenmaß), und so schnell folgt es (je Sekunde). */
const SCHRAEG = 0.85, FOLGT = 7;
const klemme = (w: number, a: number, b: number): number => Math.max(a, Math.min(b, w));

export interface Schwebelage { x: number; y: number; z: number; winkel: number; neigt: number; rollt: number }
export const neueSchwebelage = (x: number, y: number, z: number, winkel: number): Schwebelage => ({ x, y, z, winkel, neigt: -FLUG.gleitet, rollt: 0 });
/** Ein Bild weiter. `neigt` > 0: Nase hoch; `rollt` > 0: nach rechts. */
export function schwebe(l: Schwebelage, x: number, y: number, z: number, winkel: number, dt: number): void {
  if (dt > 0) {
    const vor = Math.hypot(x - l.x, z - l.z), k = 1 - Math.exp(-FOLGT * dt);
    // Ein Sprung im Ort (neue Leitung) ist kein Sturzflug.
    if (vor < 2 && vor > 1e-4) l.neigt += (klemme(Math.atan2(y - l.y, vor), -0.7, 0.6) - l.neigt) * k;
    l.rollt += (klemme(-kurz(winkel - l.winkel) / dt / FLUG.kurve, -1, 1) * SCHRAEG - l.rollt) * k;
  }
  Object.assign(l, { x, y, z, winkel });
}
/** Stellt eine Gruppe so hin, deren Nase nach +z zeigt. */
export const legeSich = (g: Pick<Group, 'rotation'>, { winkel, neigt, rollt }: Pick<Schwebelage, 'winkel' | 'neigt' | 'rollt'>): void => { g.rotation.set(-neigt, winkel, rollt, 'YXZ'); };
