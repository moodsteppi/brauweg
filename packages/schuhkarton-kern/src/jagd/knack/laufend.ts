/** Was von allein weitergeht, sobald man es angefasst hat: Haken und Glöckchen. Gerechnet wird in festen Schritten, damit Gerät und Server dasselbe herausbekommen. */
import { KNACKEN } from '../werte.js';
import type { Knackurteil } from './index.js';

const EPS = 1e-6;
/** Lang vor jeder Runde: Da ging noch nichts daneben. */
export const NIE = -9;

/** Rechnet bis zu dieser Zeit. `tu` macht einen Schritt und sagt, ob es danebenging; dann setzt `vorn` es ein Stück zurück, und bis zum nächsten Griff steht es still. */
export function rechne<A extends { ab: number | null; schritt: number; patzerUm: number }>(a: A, zeit: number, dt: number, fertig: (a: A) => boolean, tu: (a: A) => boolean, vorn: (a: A) => void): Knackurteil {
  if (a.ab === null) return 'nichts';
  const bis = Math.floor((zeit - a.ab) / dt + EPS);
  while (a.schritt < bis && !fertig(a)) {
    a.schritt++;
    if (tu(a)) continue;
    a.patzerUm = a.ab + a.schritt * dt;
    a.ab = null;
    a.schritt = 0;
    vorn(a);
    return 'falsch';
  }
  return fertig(a) ? 'gut' : 'nichts';
}
/** Zählt ein Griff jetzt, oder steckt einem der letzte Fehler noch in den Gliedern? Ein Zug, der noch unterwegs war, soll das nächste Mal nicht schon beginnen. */
export const greift = (a: { patzerUm: number }, um: number): boolean => um >= a.patzerUm + KNACKEN.sperre - EPS;
