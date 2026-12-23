/**
 * Farben des Aliens. Die acht Grundfarben stehen im Auftrag aller
 * Schuhkarton-Aufgaben; was hier dazukommt, sind nur hellere und dunklere
 * Stufen der Pflaume, damit Kopf, Lid und Wange sich ohne Textur trennen.
 */
import { Color } from 'three';

export const FARBE = {
  papier: '#efe6d2',
  tinte: '#2d2a32',
  blaugrau: '#5f97a8',
  blattgruen: '#a9cf8f',
  terrakotta: '#c2604f',
  senf: '#dba63c',
  pflaume: '#7a3358',
  creme: '#fbf7ec',
  pflaumeHell: '#a65c80',
  pflaumeTief: '#5d2545',
  tupfen: '#bb7d99',
  wange: '#d0707a',
  rachen: '#3b1830',
} as const;

const merker = new Map<string, Color>();

/** Farbe einmal umrechnen und danach teilen — die Teile lesen nur. */
export function farbe(hex: string): Color {
  let c = merker.get(hex);
  if (!c) {
    c = new Color(hex);
    merker.set(hex, c);
  }
  return c;
}
