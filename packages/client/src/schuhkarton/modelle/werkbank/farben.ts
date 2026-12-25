/** Farben des Marmeladenglases: Grundfarben und Abstufungen aus der gemeinsamen Farbreihe (farben.ts). */
import { Color } from 'three';

export const FARBE = {
  tinte: '#2d2a32',
  terrakotta: '#c2604f',
  creme: '#fbf7ec',
} as const;

const merker = new Map<string, Color>();

/** Farbe einmal umrechnen und danach teilen — die Teile lesen nur. */
export function farbe(hex: string): Color {
  let c = merker.get(hex);
  if (!c) merker.set(hex, (c = new Color(hex)));
  return c;
}
