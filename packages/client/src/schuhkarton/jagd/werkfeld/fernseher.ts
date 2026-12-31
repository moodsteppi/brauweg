/** Jemand hat den Fernseher angemacht. Das Werkfeld liegt unten links auf dem Gerät: der rote Knopf, so groß, dass ihn kein Finger verfehlt, und rechts daneben läuft der Film weiter. */
import { FARBE } from '../../farben';
import { SCHEIBE } from '../modelle/sabotage/fernseher';
import { werklage, type Ort } from './lage';
import type { Modell, Teil } from './modell';
import { eckig, oval } from './pfad';

/** Mitte des Knopfs. Sie liegt genau auf dem Knopf vom Gerät (STATION in lage.ts). */
export const QUER: Ort = { x: 238, y: 260 }, HOCH: Ort = { x: 330, y: 260 };
/** Halbmesser des Knopfs, und so weit (Einheiten) geht er hinein. */
export const KNOPF = 48, TIEF = 15;

/** Wo die Mattscheibe im Feld liegt. */
export function scheibe(hoch: boolean): Ort & { b: number; h: number } {
  const l = werklage('fernseher', hoch);
  return { x: l.um.x + (l.mitte.x - SCHEIBE.x) / l.mass, y: l.um.y + (l.mitte.y - SCHEIBE.y) / l.mass, b: SCHEIBE.b / l.mass, h: SCHEIBE.h / l.mass };
}

export interface Fernsehteile { knopf: Teil; ring: Teil; ufo: Teil; strahl: Teil; oben: Teil; unten: Teil; strich: Teil }
export function baueFernseher(m: Modell, hoch: boolean): Fernsehteile {
  const { x, y } = hoch ? HOCH : QUER, s = scheibe(hoch), leuchtet = [0.35, 0.8] as const, dunkel = { farbe: '#2b3340', linie: 0 };
  m.stueck(() => {
    m.schatten(x + 5, y + 8, 0.5, KNOPF + 22, KNOPF + 22, 0.5);
    m.rund(x, y, 0, [[KNOPF + 16, 0], [KNOPF + 16, 6], [KNOPF + 9, 12], [KNOPF + 4, 12], [KNOPF + 3, 3], [0, 3]], FARBE.creme, { ecken: 28 });
  });
  return {
    knopf: m.teil('knopf', () => {
      m.rund(0, 0, 0, [[KNOPF, 0], [KNOPF, 18], [KNOPF - 8, 27], [0, 29]], { farbe: '#e2331c', licht: [0.12, 0.2] }, { ecken: 28 });
      // Das Zeichen für An und Aus.
      m.strich('M-11 -13A17 17 0 1 0 11 -13', FARBE.creme, 6, 30); m.strich('M0 -21V-3', FARBE.creme, 6, 30);
    }),
    ring: m.teil('ring', () => m.blatt(oval(0, 0, KNOPF + 26) + oval(0, 0, KNOPF + 19), { farbe: '#ffd23f', licht: [0.5, 0.6] }, 13)),
    ufo: m.teil('ufo', () => { m.blatt(oval(0, 0, 124, 24), { farbe: '#c9c2d4', licht: leuchtet }, 3, 1.6); m.blatt('M-52 -14A52 46 0 0 1 52 -14Z', { farbe: '#a9cf8f', licht: leuchtet }, 4, 1.6); }),
    strahl: m.teil('strahl', () => m.blatt('M-58 0H58L122 188H-122Z', { farbe: '#dff0b0', licht: [0.5, 0.9] }, 2)),
    // Aus: Von oben und unten wird es dunkel, bis nur ein Strich bleibt.
    oben: m.teil('dunkel', () => m.blatt(eckig(-s.b / 2, 0, s.b, s.h / 2), dunkel, 6)), unten: m.teil('dunkel', () => m.blatt(eckig(-s.b / 2, -s.h / 2, s.b, s.h / 2), dunkel, 6)),
    strich: m.teil('strich', () => m.blatt(eckig(-s.b / 2, -3, s.b, 6, 3), { farbe: '#ffffff', licht: [0.9, 1] }, 8)),
  };
}
