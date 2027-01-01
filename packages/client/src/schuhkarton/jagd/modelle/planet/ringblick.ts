/**
 * Der Sternring wird in der Welt gestellt, wie die Kurbel am Damm: Die Kamera tritt schräg hinter den, der davorsteht, und schaut über seinen Kopf auf die Scheibe. Hier steht, wohin sie schaut, wo der Ring dann
 * auf dem Bildschirm ist (dort dreht der Finger) und wie er gerade steht. Nur Rechnen.
 */
import { WURMLOCHRING } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { MarkenAufgabe, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Kameralage } from '../../kamera';

const O = WURMLOCHRING;
export const markenaufgabe = (s: Sicht): MarkenAufgabe | null => (s.ich.knack?.aufgabe.art === 'marken' ? s.ich.knack.aufgabe : null);
/**
 * Die Karte (knackspiel/Marken.tsx) schreibt es hinein, das Bild liest es: So folgt der Ring dem Finger im selben Bild. `winkel`: wohin die erste Marke zeigt, im Uhrzeigersinn ab oben. `sterne`: und wohin der
 * erste Stern, `null`: Gerade stellt ihn hier niemand.
 */
export const EIGENER_RING: { winkel: number; sterne: number | null; sitzt: boolean; summtUm: number | null } = { winkel: 0, sterne: null, sitzt: false, summtUm: null };

/** Quer liegt die Karte rechts, hochkant unten: Danach richtet sich, wohin sie schaut. */
const BLICK = {
  hoch: { von: { x: O.x + 0.5, y: 4.85, z: 47.5 }, auf: { x: O.x + 0.06, y: 3.34, z: O.z }, oeffnung: 65 },
  quer: { von: { x: O.x + 0.5, y: 4.75, z: 47.8 }, auf: { x: O.x - 1.0, y: 3.93, z: O.z }, oeffnung: 46 },
} as const;
export function ringlage(seiten: number): Kameralage {
  const { von, auf, oeffnung } = BLICK[seiten <= 1 ? 'hoch' : 'quer'], x = auf.x - von.x, y = auf.y - von.y, z = auf.z - von.z;
  return { ort: { ...von }, gier: Math.atan2(x, z), neigung: -Math.atan2(y, Math.hypot(x, z)), oeffnung };
}
/** Wo seine Mitte auf dem Bildschirm liegt, als Anteil von links und oben, und wie groß sein Halbmesser ist, als Anteil der Höhe. */
export function ringmitte(seiten: number): { x: number; y: number; r: number } {
  const l = ringlage(seiten), halb = Math.tan((l.oeffnung * Math.PI) / 360), dx = O.x - l.ort.x, dy = O.y - l.ort.y, dz = O.z - l.ort.z;
  const vor = dx * Math.sin(l.gier) + dz * Math.cos(l.gier), tief = vor * Math.cos(l.neigung) - dy * Math.sin(l.neigung), hoch = vor * Math.sin(l.neigung) + dy * Math.cos(l.neigung), quer = -dx * Math.cos(l.gier) + dz * Math.sin(l.gier);
  return { x: (1 + quer / (tief * halb * seiten)) / 2, y: (1 - hoch / (tief * halb)) / 2, r: O.r / (tief * halb) / 2 };
}
