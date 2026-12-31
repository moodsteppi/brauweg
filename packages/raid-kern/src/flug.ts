// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/flug.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Flieger zum Absprung (21.12., Robin: „es gibt keinen fliegenden Bus, der quer über die Map fliegt – man ist direkt in der Mitte oben und kann
// kaum kontrollieren, wo man hinfliegt; alle sind rund um die Mitte“): eine Maschine zieht in einer geraden Linie über das Spielgebiet.
// Alle sitzen drin (Koerper.luft = 4) und springen ab, wo sie wollen. Server und Client rechnen dieselbe Linie.
import { SPIELGEBIET } from './welt.js';

/** x0, y0 = Lage zur Rundenzeit 0 (vor der Stadt), Richtung (Einheitsvektor), Höhe z (absolut), auf/zu = Rundenzeit, in der die Tür offen ist */
export interface Flug { x0: number; y0: number; dx: number; dy: number; z: number; auf: number; zu: number }
export const FLUG_TEMPO = 55, FLUG_HOEHE = 240, FLUG_RAND = 60, FLUG_ANLAUF = 220;

/** Abschnitt einer Geraden im Spielgebiet (um rand verkleinert): Weg bis zum Eintritt und Austritt */
function abschnitt(x: number, y: number, dx: number, dy: number, rand: number): [number, number] {
  let a = -1e9, b = 1e9;
  for (const [p, d, lo, hi] of [[x, dx, SPIELGEBIET[0] + rand, SPIELGEBIET[2] - rand], [y, dy, SPIELGEBIET[1] + rand, SPIELGEBIET[3] - rand]]) {
    if (Math.abs(d) < 1e-6) continue;
    const t0 = (lo - p) / d, t1 = (hi - p) / d;
    a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
  }
  return [a, b];
}

/** Linie durch die Nähe der Kartenmitte, jede Runde andere Richtung; mitte = Punkt, an dem sie höchstens 260 m vorbeiführt */
export function flugPlanen(zufall: () => number, mitte: { x: number; y: number }, hoehe: (x: number, y: number) => number): Flug {
  const w = zufall() * Math.PI * 2, dx = Math.sin(w), dy = Math.cos(w), quer = (zufall() - 0.5) * 520;
  const px = mitte.x + dy * quer, py = mitte.y - dx * quer;
  const [ein, aus] = abschnitt(px, py, dx, dy, FLUG_RAND);
  const s0 = ein - FLUG_ANLAUF;
  let z = -1e9;
  for (let s = ein; s <= aus; s += 40) z = Math.max(z, hoehe(px + dx * s, py + dy * s));
  return { x0: px + dx * s0, y0: py + dy * s0, dx, dy, z: z + FLUG_HOEHE, auf: FLUG_ANLAUF / FLUG_TEMPO, zu: (aus - s0) / FLUG_TEMPO };
}
export const flugLage = (f: Flug, zeit: number) => ({ x: f.x0 + f.dx * FLUG_TEMPO * zeit, y: f.y0 + f.dy * FLUG_TEMPO * zeit });

/** Tür offen? Aus der Lage allein (so braucht die Vorhersage des Clients keine Uhr): erst über dem Spielgebiet */
export function ueberGebiet(x: number, y: number, rand = FLUG_RAND) {
  return x >= SPIELGEBIET[0] + rand && x <= SPIELGEBIET[2] - rand && y >= SPIELGEBIET[1] + rand && y <= SPIELGEBIET[3] - rand;
}
/** hinter dem Gebiet: raus und entfernt sich – hier wirft der Flieger alle ab, die noch sitzen */
export function vorbei(x: number, y: number, vx: number, vy: number, rand = FLUG_RAND) {
  return (x > SPIELGEBIET[2] - rand && vx > 0) || (x < SPIELGEBIET[0] + rand && vx < 0) || (y > SPIELGEBIET[3] - rand && vy > 0) || (y < SPIELGEBIET[1] + rand && vy < 0);
}
