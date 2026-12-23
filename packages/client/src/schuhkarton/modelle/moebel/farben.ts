/**
 * Farben der Möbel. Die acht Grundfarben stehen im Auftrag aller
 * Schuhkarton-Aufgaben; dazu kommen nur Abstufungen und die Holz- und
 * Papptöne, ohne die Tisch, Kiste und Karton gleich aussähen.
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
  blaugrauTief: '#477786',
  blaugrauHell: '#8fbac6',
  gruenTief: '#86b06e',
  terrakottaTief: '#9c4638',
  terrakottaHell: '#d98775',
  senfHell: '#ecc877',
  senfTief: '#b88425',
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
  innen: '#3d3038',
  erde: '#6b4836',
  haut: '#f2cda6',
  schirm: '#cfe9ec',
  /** Haar, Hose und Haut von Mensch 0, damit die Pappfigur ihm gleicht. */
  haar: '#5b3a2c',
  hose: '#2d3a4a',
} as const;

/** Der Stoff der Decke nach Abstand vom Saum; `haube.ts` hängt denselben über andere Möbel, damit man ihn wiedererkennt. */
export const deckenton = (rand: number): string => (rand > 0.09 && rand < 0.2 ? FARBE.creme : FARBE.blattgruen);

const merker = new Map<string, Color>();

/** Farbe einmal umrechnen und danach teilen — die Teile lesen nur. */
export function farbe(hex: string): Color {
  let c = merker.get(hex);
  if (!c) merker.set(hex, (c = new Color(hex)));
  return c;
}
