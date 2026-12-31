/**
 * Das Dach der Garage: zwei große Klappen über dem Raumschiff, durch die es sonst hinausfliegt. Ein dicker Knopf auf einem Pult klappt sie auf und wieder zu.
 *
 * Das ist nur schön und sonst nichts: kein Ausgang, denn hinauf kommt niemand, keine Panne, und das Alien hört nichts davon. Darum meldet es keinen Lärm, setzt
 * `lautBis` nicht, und das Ereignis bekommt ein Alien nur, wenn es das Pult gerade sieht.
 *
 * Aktionen: { art: 'tun' } am Pult. Das Alien greift nach dem Knopf (alien-hand.ts, drueckeDach).
 * Schreibt: welt.dach. Meldet: dach. Bis die Klappen stehen, und noch einen Augenblick (DACH.sperre), rührt sich der Knopf nicht.
 */
import { DACHPULT } from './arena.js';
import { dachFrei, vorDach } from './tun.js';
import type { Aktion, Kontext, MenschId, RegelteilFabrik } from './typen.js';
import { menschAnSitz } from './welt.js';

/** `mensch`: null, wenn die Hand gedrückt hat. false: Er rührt sich gerade nicht. */
export function drueckeDach({ welt, melde }: Kontext, mensch: MenschId | null): boolean {
  if (!dachFrei(welt.dach, welt.zeit)) return false;
  welt.dach = { auf: !welt.dach.auf, seit: welt.zeit };
  melde({ art: 'dach', auf: welt.dach.auf, mensch, x: DACHPULT.x, y: DACHPULT.h, z: DACHPULT.z });
  return true;
}

export const dach: RegelteilFabrik = () => ({
  name: 'dach',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
    const f = menschAnSitz(k.welt, sitz);
    return aktion.art === 'tun' && f !== undefined && vorDach(f) && drueckeDach(k, f.id);
  },
  // Der Stand vom Dach steht in Sicht.dach, für alle gleich.
  sicht: () => null,
});
