/**
 * Farben des Aliens. Die acht Grundfarben stehen im Auftrag aller
 * Schuhkarton-Aufgaben; was hier dazukommt, sind nur hellere und dunklere
 * Stufen der Pflaume, damit Kopf, Lid und Wange sich ohne Textur trennen.
 */
import { Color } from 'three';

import { ZWEITES } from './palette';

export { ALIENFARBEN, FARBE } from './palette';

const merker = new Map<string, Color>();
let tausch: Readonly<Record<string, string>> | null = null;

/** Was `tu` baut, bekommt die Farben des soundsovielten Aliens. Farben stehen im Netz und nicht im Werkstoff, also zählt nur, was beim Bauen gilt. */
export function inFarben<T>(nr: number, tu: () => T): T {
  tausch = nr === 0 ? null : ZWEITES;
  try { return tu(); } finally { tausch = null; }
}

/** Farbe einmal umrechnen und danach teilen — die Teile lesen nur. */
export function farbe(vorlage: string): Color {
  const hex = tausch?.[vorlage] ?? vorlage;
  let c = merker.get(hex);
  if (!c) {
    c = new Color(hex);
    merker.set(hex, c);
  }
  return c;
}
