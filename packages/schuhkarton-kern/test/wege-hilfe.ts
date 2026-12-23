/**
 * Attrappen für die Wege: Was moebel.ts, geschenke.ts und alien-hand.ts sonst täten (tragen, liefern,
 * greifen), wird hier von Hand in die Welt geschrieben. So hängen die Tests an den Typen, nicht an den anderen.
 */
import type { Runde } from '../src/runde.js';
import type { Ereignis, Mensch, Moebel, MoebelArt, Tag } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { ZEITEN } from '../src/werte.js';
import { takte } from './hilfe.js';

export const ALIEN_SITZ = 0;
export const figur = (r: Runde, i = 0): Mensch => r.welt.menschen[i]!;
export const setze = (f: Mensch, x: number, z: number): Mensch => Object.assign(f, { x, z });
export const ereignisse = (r: Runde, sitz = 1): Ereignis['art'][] => r.sichtFuer(sitz).ereignisse.map((e) => e.art);
export const zahl = (r: Runde, art: Ereignis['art'], sitz = 1): number => ereignisse(r, sitz).filter((a) => a === art).length;

/** Drückt der Figur ein kleines Möbel in die Arme. */
export function gib(r: Runde, f: Mensch, art: MoebelArt): Moebel {
  const m = stelleMoebel(r.welt, art, f.x, f.z);
  m.getragenVon = f.id;
  f.traegt = m.id;
  return m;
}

/** Springt an den Anfang eines Tages oder einer Nacht, ohne die Zeit dazwischen zu spielen. */
export function springe(r: Runde, phase: 'tag' | 'nacht', tag: Tag): void {
  // Der erste Takt einer Runde stellt immer auf Tag 1.
  if (r.welt.takt === 0) takte(r, 1);
  const { uhr } = r.welt;
  const davor = phase === 'nacht' ? { phase: 'tag' as const, tag, dauer: ZEITEN.tag } : { phase: 'nacht' as const, tag: (tag - 1) as Tag, dauer: ZEITEN.nacht };
  Object.assign(uhr, davor, { seit: davor.dauer });
  takte(r, 1);
}

/** Drei Stufen an der linken Wand samt Seil. Die Figur steht danach daneben. */
export function baueTurm(r: Runde, f: Mensch = figur(r)): Moebel[] {
  const unten = stelleMoebel(r.welt, 'kommode', 0.3, 3.8, { viertel: 1 });
  setze(f, 1, 3.8);
  const reihe = [unten];
  for (let i = 0; i < 2; i++) {
    reihe.push(gib(r, f, 'hocker'));
    r.handeln(f.sitz, { art: 'benutzen' });
  }
  f.material.push('seil');
  r.handeln(f.sitz, { art: 'benutzen' });
  return reihe;
}
