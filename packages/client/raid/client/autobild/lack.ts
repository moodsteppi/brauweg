// Lackfarben der Autos (Index = `farbe` aus dem Fuhrpark, FARBEN in raid-kern/fahrzeuge.ts). Gedeckte Töne, wie sie auf deutschen
// Parkplätzen stehen; der zweite Wert ist der Anteil Metallflitter.
import * as THREE from 'three';

const TOENE: [number, number][] = [
  [0x0e0f11, 0.35], [0xd2d2cd, 0], [0x7e848a, 1], [0x2b2f35, 0.9], [0x0e1f44, 0.7],
  [0x6e090d, 0.15], [0x153224, 0.5], [0x7d705a, 0.8], [0x3f6a89, 0.6], [0x74400f, 0.4],
];
export const LACK = TOENE.map(([hex, flitter]) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b, flitter] as const; });
