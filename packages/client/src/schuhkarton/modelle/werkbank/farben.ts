/**
 * Farben der Schachtel und der Bauteile. Die acht Grundfarben stehen im Auftrag aller
 * Schuhkarton-Aufgaben; dazu kommen nur Abstufungen und die Holz- und
 * Papptöne, ohne die Holz und Karton gleich aussähen.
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
  terrakottaTief: '#9c4638',
  terrakottaHell: '#d98775',
  pflaumeHell: '#a65c80',
  pflaumeTief: '#56223f',
  holz: '#c88b4e',
  holzHell: '#e2b97e',
  holzTief: '#8d5b38',
  pappe: '#cfa673',
  pappeHell: '#e3c295',
  pappeTief: '#a57d4f',
  metall: '#b7c3c5',
  metallTief: '#87979b',
} as const;

const merker = new Map<string, Color>();

/** Farbe einmal umrechnen und danach teilen — die Teile lesen nur. */
export function farbe(hex: string): Color {
  let c = merker.get(hex);
  if (!c) merker.set(hex, (c = new Color(hex)));
  return c;
}
